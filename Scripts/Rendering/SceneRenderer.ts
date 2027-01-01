import * as THREE from 'three';
import { ObjectPool } from '../Core/ObjectPool';
import type {
  ArenaConfig,
  EnemiesConfig,
  EnemyEntity,
  GraphicsPresetDef,
  PerformanceSnapshot,
  ShotEvent,
  Vec3,
  WeaponsConfig,
} from '../Core/types';
import { createEnemyVisual, type EnemyVisual } from '../../Prefabs/EnemyPrefab';
import { createWeaponViewVisual, type WeaponViewVisual } from '../../Prefabs/WeaponViewPrefab';
import { buildArenaScene, type ArenaBuildResult } from '../../Scenes/ArenaScene';
import type { GameSimulation } from '../Simulation/GameSimulation';
import {
  createProceduralTextures,
  disposeTextureBundle,
  type TextureBundle,
} from './TextureFactory';

interface TracerItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

interface SparkItem {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const FRAME_SAMPLES = 90;

export class SceneRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;

  private preset: GraphicsPresetDef;
  private arena: ArenaConfig;
  private weapons: WeaponsConfig;
  private enemiesConfig: EnemiesConfig;
  private textures: TextureBundle;
  private arenaBuild: ArenaBuildResult;
  private weaponView: WeaponViewVisual;

  private enemyVisuals = new Map<number, EnemyVisual>();
  private tracerPool: ObjectPool<TracerItem>;
  private sparkPool: ObjectPool<SparkItem>;
  private sharedTracerGeo: THREE.BoxGeometry;
  private sharedSparkGeo: THREE.BoxGeometry;
  private sharedSparkMat: THREE.MeshBasicMaterial;

  private currentFov = 68;
  private frameTimesMs: number[] = [];
  private disposed = false;

  // Reusable scratch objects (zero per-frame heap allocation)
  private readonly tmpStart = new THREE.Vector3();
  private readonly tmpEnd = new THREE.Vector3();
  private readonly tmpMid = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpFwd = new THREE.Vector3(0, 0, 1);
  private readonly tmpQuat = new THREE.Quaternion();

  constructor(
    container: HTMLElement,
    arena: ArenaConfig,
    weapons: WeaponsConfig,
    enemiesConfig: EnemiesConfig,
    preset: GraphicsPresetDef,
  ) {
    this.arena = arena;
    this.weapons = weapons;
    this.enemiesConfig = enemiesConfig;
    this.preset = preset;

    this.renderer = new THREE.WebGLRenderer({
      antialias: preset.antialias,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = preset.enableShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio));
    this.renderer.setSize(
      Math.max(1, container.clientWidth),
      Math.max(1, container.clientHeight),
    );
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc8dcf0);
    this.scene.fog = new THREE.Fog(0xd5e2ec, 28, preset.fogFar);

    const aspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(68, aspect, 0.1, 180);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.textures = createProceduralTextures(preset.textureSize);
    this.arenaBuild = buildArenaScene(arena, this.textures, preset);
    this.scene.add(this.arenaBuild.group);

    this.weaponView = createWeaponViewVisual();
    this.camera.add(this.weaponView.root);

    // Pooled tracer and spark VFX
    this.sharedTracerGeo = new THREE.BoxGeometry(0.032, 0.032, 1);
    this.tracerPool = new ObjectPool<TracerItem>(
      preset.maxTracers,
      () => {
        const mat = new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0.9,
        });
        const mesh = new THREE.Mesh(this.sharedTracerGeo, mat);
        mesh.visible = false;
        this.scene.add(mesh);
        return { mesh, mat, life: 0, maxLife: 0.09 };
      },
      (item) => {
        item.mesh.visible = false;
        item.life = 0;
      },
    );

    this.sharedSparkGeo = new THREE.BoxGeometry(0.075, 0.075, 0.075);
    this.sharedSparkMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    this.sparkPool = new ObjectPool<SparkItem>(
      preset.maxParticles,
      () => {
        const mesh = new THREE.Mesh(this.sharedSparkGeo, this.sharedSparkMat);
        mesh.visible = false;
        this.scene.add(mesh);
        return { mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.28 };
      },
      (item) => {
        item.mesh.visible = false;
        item.life = 0;
      },
    );

    // Pre-warm shaders during startup to eliminate first-shot stutter
    this.renderer.compile(this.scene, this.camera);
  }

  applyPreset(preset: GraphicsPresetDef): void {
    this.preset = preset;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio));
    this.renderer.shadowMap.enabled = preset.enableShadows;
    this.arenaBuild.sunLight.castShadow = preset.enableShadows;
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.far = preset.fogFar;
    }
    for (const visual of this.enemyVisuals.values()) {
      visual.contactShadow.visible = preset.enableContactShadow;
    }
  }

  resize(width: number, height: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  spawnShotVfx(shot: ShotEvent): void {
    if (shot.shooter === 'player') {
      this.weaponView.triggerFlash();
    }

    const acquired = this.tracerPool.acquire();
    if (acquired) {
      const t = acquired.item;
      this.tmpStart.set(shot.origin.x, shot.origin.y, shot.origin.z);
      if (shot.shooter === 'player') {
        // Offset tracer start slightly toward weapon barrel right-down
        this.tmpStart.y -= 0.14;
      }
      this.tmpEnd.set(shot.end.x, shot.end.y, shot.end.z);
      const dist = this.tmpStart.distanceTo(this.tmpEnd);
      if (dist > 0.2) {
        const clampedLen = Math.min(dist, 24);
        this.tmpDir.subVectors(this.tmpEnd, this.tmpStart).normalize();
        this.tmpMid
          .copy(this.tmpStart)
          .addScaledVector(this.tmpDir, dist * 0.5);
        t.mesh.position.copy(this.tmpMid);
        t.mesh.scale.set(1, 1, clampedLen);
        this.tmpQuat.setFromUnitVectors(this.tmpFwd, this.tmpDir);
        t.mesh.quaternion.copy(this.tmpQuat);
        t.mat.color.setHex(shot.shooter === 'player' ? 0xfef08a : 0xfb7185);
        t.mat.opacity = 0.85;
        t.life = 0.085;
        t.maxLife = 0.085;
        t.mesh.visible = true;
      } else {
        this.tracerPool.release(acquired.index);
      }
    }

    if (shot.hitType !== 'none' && shot.hitNormal) {
      this.spawnImpactSparks(shot.end, shot.hitNormal, shot.hitType === 'enemy_head' ? 6 : 3);
    }
  }

  private spawnImpactSparks(pos: Vec3, normal: Vec3, count: number): void {
    for (let i = 0; i < count; i++) {
      const acquired = this.sparkPool.acquire();
      if (!acquired) break;
      const sp = acquired.item;
      sp.mesh.position.set(pos.x, pos.y, pos.z);
      sp.vx = normal.x * 2.5 + (Math.random() - 0.5) * 4.5;
      sp.vy = normal.y * 2.8 + Math.random() * 2.5;
      sp.vz = normal.z * 2.5 + (Math.random() - 0.5) * 4.5;
      sp.life = 0.24 + Math.random() * 0.14;
      sp.maxLife = sp.life;
      sp.mesh.visible = true;
    }
  }

  resetEffects(): void {
    this.tracerPool.releaseAll();
    this.sparkPool.releaseAll();
    for (const visual of this.enemyVisuals.values()) {
      this.scene.remove(visual.root);
      visual.dispose();
    }
    this.enemyVisuals.clear();
  }

  private syncEnemies(enemies: readonly EnemyEntity[]): void {
    const aliveIds = new Set<number>();

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      aliveIds.add(e.id);
      let visual = this.enemyVisuals.get(e.id);
      if (!visual) {
        const arch = this.enemiesConfig.archetypes[e.archetypeId];
        if (!arch) continue;
        visual = createEnemyVisual(
          arch,
          this.textures.contactShadow,
          this.preset.enableShadows,
          this.preset.enableContactShadow,
        );
        this.enemyVisuals.set(e.id, visual);
        this.scene.add(visual.root);
      }

      visual.root.position.set(e.x, e.y, e.z);
      visual.root.rotation.y = e.yaw;

      if (e.alive) {
        visual.bodyGroup.rotation.x = 0;
        visual.bodyGroup.position.y = 0;
        visual.root.visible = true;
        visual.muzzleFlash.visible = e.muzzleFlashTimer > 0;
        visual.armorMat.color.copy(e.hitFlashTimer > 0 ? visual.flashColor : visual.baseColor);

        const hpRatio = Math.max(0, Math.min(1, e.hp / e.maxHp));
        const showBar = hpRatio < 0.999;
        visual.hpBarBg.visible = showBar;
        visual.hpBarFill.visible = showBar;
        if (showBar) {
          visual.hpBarFill.scale.x = 0.8 * hpRatio;
          visual.hpBarBg.lookAt(this.camera.position);
          visual.hpBarFill.lookAt(this.camera.position);
        }
      } else {
        visual.muzzleFlash.visible = false;
        visual.hpBarBg.visible = false;
        visual.hpBarFill.visible = false;
        const dropT = Math.min(1, e.deathTimer / 0.45);
        visual.bodyGroup.rotation.x = -dropT * (Math.PI * 0.48);
        visual.bodyGroup.position.y = -dropT * 0.22;
        visual.root.visible = e.deathTimer < 1.65;
      }
    }

    for (const [id, visual] of this.enemyVisuals.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(visual.root);
        visual.dispose();
        this.enemyVisuals.delete(id);
      }
    }
  }

  private updateVfx(dt: number): void {
    this.tracerPool.forEachActive((item, index) => {
      item.life -= dt;
      if (item.life <= 0) {
        this.tracerPool.release(index);
      } else {
        item.mat.opacity = (item.life / item.maxLife) * 0.88;
      }
    });

    this.sparkPool.forEachActive((sp, index) => {
      sp.life -= dt;
      if (sp.life <= 0) {
        this.sparkPool.release(index);
      } else {
        sp.vy -= 14 * dt;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y = Math.max(0.03, sp.mesh.position.y + sp.vy * dt);
        sp.mesh.position.z += sp.vz * dt;
        const s = sp.life / sp.maxLife;
        sp.mesh.scale.setScalar(s);
      }
    });
  }

  renderFrame(sim: GameSimulation, dt: number, rawFrameMs: number): void {
    if (this.disposed) return;

    const p = sim.player;
    const eyeH = p.crouching
      ? this.arena.player.crouchEyeHeight
      : this.arena.player.standEyeHeight;
    const walkBobY = p.grounded ? Math.sin(p.walkCyclePhase * 2) * 0.032 * p.moveMagnitude : 0;

    this.camera.position.set(p.x, p.y + eyeH + walkBobY, p.z);
    this.camera.rotation.y = p.yaw + p.recoilYawOffset;
    this.camera.rotation.x = p.pitch + p.recoilPitchOffset;

    const activeWeapon = this.weapons.weapons[p.activeWeaponId];
    const targetFov = p.ads && activeWeapon ? activeWeapon.adsFovDeg : 68;
    if (Math.abs(targetFov - this.currentFov) > 0.05) {
      this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 14);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    const reloadProg =
      p.reloadDurationSec > 0
        ? 1 - p.reloadRemainingSec / p.reloadDurationSec
        : 0;
    this.weaponView.update(
      dt,
      p.activeWeaponId,
      p.ads,
      p.reloadRemainingSec > 0,
      reloadProg,
      p.walkCyclePhase,
      p.moveMagnitude,
      p.recoilPitchOffset,
    );

    this.syncEnemies(sim.enemies);
    this.updateVfx(dt);

    this.renderer.render(this.scene, this.camera);

    if (rawFrameMs > 0 && Number.isFinite(rawFrameMs)) {
      this.frameTimesMs.push(rawFrameMs);
      if (this.frameTimesMs.length > FRAME_SAMPLES) {
        this.frameTimesMs.shift();
      }
    }
  }

  getPerformanceSnapshot(): PerformanceSnapshot {
    const info = this.renderer.info;
    const samples = this.frameTimesMs;
    let avgMs = 16.6;
    let p95Ms = 16.6;
    let oneLowFps = 60;
    if (samples.length > 0) {
      let sum = 0;
      for (let i = 0; i < samples.length; i++) sum += samples[i];
      avgMs = sum / samples.length;
      const sorted = [...samples].sort((a, b) => a - b);
      p95Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
      const p99Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))];
      oneLowFps = p99Ms > 0 ? 1000 / p99Ms : 0;
    }

    const perfMem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    const jsHeapMb = perfMem ? Math.round((perfMem.usedJSHeapSize / (1024 * 1024)) * 10) / 10 : null;

    return {
      fps: avgMs > 0 ? Math.round(1000 / avgMs) : 0,
      frameTimeMs: Math.round(avgMs * 10) / 10,
      p95FrameTimeMs: Math.round(p95Ms * 10) / 10,
      onePercentLowFps: Math.round(oneLowFps),
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      jsHeapMb,
    };
  }

  getPoolDiagnostics(): { tracersActive: number; sparksActive: number } {
    return {
      tracersActive: this.tracerPool.activeCount,
      sparksActive: this.sparkPool.activeCount,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resetEffects();
    this.arenaBuild.dispose();
    this.weaponView.dispose();
    disposeTextureBundle(this.textures);
    this.sharedTracerGeo.dispose();
    this.sharedSparkGeo.dispose();
    this.sharedSparkMat.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
