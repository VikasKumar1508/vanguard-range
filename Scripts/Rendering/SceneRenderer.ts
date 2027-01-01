import * as THREE from 'three';
import charactersData from '../../Data/characters.json';
import { createCharacterRig, type CharacterRigVisual } from '../../Prefabs/CharacterRig';
import { createWeaponViewVisual, type WeaponViewVisual } from '../../Prefabs/WeaponViewPrefab';
import { buildArenaScene, type ArenaBuildResult } from '../../Scenes/ArenaScene';
import { ObjectPool } from '../Core/ObjectPool';
import type {
  ArenaConfig,
  AtmosphereId,
  CharacterId,
  CharactersConfig,
  EnemiesConfig,
  EnemyEntity,
  GraphicsPresetDef,
  PerformanceSnapshot,
  ShotEvent,
  SquadAlly,
  Vec3,
  WeaponsConfig,
} from '../Core/types';
import type { GameSimulation } from '../Simulation/GameSimulation';
import { createProceduralTextures, disposeTextureBundle, type TextureBundle } from './TextureFactory';

const charactersConfig = charactersData as CharactersConfig;

interface TracerItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

interface ParticleItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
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

  private enemyVisuals = new Map<number, CharacterRigVisual>();
  private allyVisuals = new Map<number, CharacterRigVisual>();
  private pickupMeshes = new Map<number, THREE.Mesh>();
  private playerAvatar: CharacterRigVisual | null = null;
  private playerAvatarCharId: CharacterId | null = null;
  private auraRing: THREE.Mesh;
  private auraRingMat: THREE.MeshBasicMaterial;

  private tracerPool: ObjectPool<TracerItem>;
  private particlePool: ObjectPool<ParticleItem>;
  private sharedTracerGeo: THREE.BoxGeometry;
  private sharedParticleGeo: THREE.BoxGeometry;
  private sharedPickupGeo: THREE.BoxGeometry;
  private sharedMedMat: THREE.MeshBasicMaterial;
  private sharedAmmoMat: THREE.MeshBasicMaterial;

  private bloodEnabled = true;
  private currentFov = 68;
  private frameTimesMs: number[] = [];
  private disposed = false;
  private animTimeSec = 0;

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
    atmosphere: AtmosphereId = 'dusk',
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
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = preset.enableShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio));
    this.renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const aspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(68, aspect, 0.1, 220);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.textures = createProceduralTextures(preset.textureSize);
    this.arenaBuild = buildArenaScene(arena, this.textures, preset, atmosphere);
    this.arenaBuild.applyAtmosphere(atmosphere, this.scene, preset.fogFar);
    this.scene.add(this.arenaBuild.group);

    this.weaponView = createWeaponViewVisual();
    this.camera.add(this.weaponView.root);

    // Expanding Aura / Overdrive skill ring
    const ringGeo = new THREE.RingGeometry(2.6, 3.05, 32);
    this.auraRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.auraRing = new THREE.Mesh(ringGeo, this.auraRingMat);
    this.auraRing.rotation.x = -Math.PI / 2;
    this.auraRing.visible = false;
    this.scene.add(this.auraRing);

    this.sharedTracerGeo = new THREE.BoxGeometry(0.036, 0.036, 1);
    this.tracerPool = new ObjectPool<TracerItem>(
      preset.maxTracers,
      () => {
        const mat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 });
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

    this.sharedParticleGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
    this.particlePool = new ObjectPool<ParticleItem>(
      preset.maxParticles,
      () => {
        const mat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
        const mesh = new THREE.Mesh(this.sharedParticleGeo, mat);
        mesh.visible = false;
        this.scene.add(mesh);
        return { mesh, mat, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.34 };
      },
      (item) => {
        item.mesh.visible = false;
        item.life = 0;
      },
    );

    this.sharedPickupGeo = new THREE.BoxGeometry(0.65, 0.45, 0.65);
    this.sharedMedMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    this.sharedAmmoMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

    this.renderer.compile(this.scene, this.camera);
  }

  setBloodEffects(enabled: boolean): void {
    this.bloodEnabled = enabled;
  }

  applyAtmosphere(atmo: AtmosphereId): void {
    this.arenaBuild.applyAtmosphere(atmo, this.scene, this.preset.fogFar);
  }

  applyPreset(preset: GraphicsPresetDef): void {
    this.preset = preset;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio));
    this.renderer.shadowMap.enabled = preset.enableShadows;
    this.arenaBuild.sunLight.castShadow = preset.enableShadows;
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.far = preset.fogFar;
    }
    for (const v of this.enemyVisuals.values()) v.contactShadow.visible = preset.enableContactShadow;
    for (const v of this.allyVisuals.values()) v.contactShadow.visible = preset.enableContactShadow;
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
      if (shot.shooter === 'player') this.tmpStart.y -= 0.14;
      this.tmpEnd.set(shot.end.x, shot.end.y, shot.end.z);
      const dist = this.tmpStart.distanceTo(this.tmpEnd);
      if (dist > 0.2) {
        const clampedLen = Math.min(dist, 24);
        this.tmpDir.subVectors(this.tmpEnd, this.tmpStart).normalize();
        this.tmpMid.copy(this.tmpStart).addScaledVector(this.tmpDir, dist * 0.5);
        t.mesh.position.copy(this.tmpMid);
        t.mesh.scale.set(1, 1, clampedLen);
        this.tmpQuat.setFromUnitVectors(this.tmpFwd, this.tmpDir);
        t.mesh.quaternion.copy(this.tmpQuat);
        t.mat.color.setHex(
          shot.shooter === 'player' ? 0xfef08a : shot.shooter === 'ally' ? 0x38bdf8 : 0xfb7185,
        );
        t.mat.opacity = 0.88;
        t.life = 0.085;
        t.maxLife = 0.085;
        t.mesh.visible = true;
      } else {
        this.tracerPool.release(acquired.index);
      }
    }

    if (shot.hitType !== 'none' && shot.hitNormal) {
      const isBlood =
        this.bloodEnabled &&
        (shot.hitType === 'enemy_body' || shot.hitType === 'enemy_head');
      const color = isBlood
        ? shot.isZombieHit
          ? 0x7f1d1d
          : 0xb91c1c
        : shot.hitType === 'enemy_head'
          ? 0xfbbf24
          : 0xf59e0b;
      this.spawnParticles(shot.end, shot.hitNormal, shot.hitType === 'enemy_head' ? 7 : 4, color);
    }
  }

  private spawnParticles(pos: Vec3, normal: Vec3, count: number, colorHex: number): void {
    for (let i = 0; i < count; i++) {
      const acquired = this.particlePool.acquire();
      if (!acquired) break;
      const p = acquired.item;
      p.mat.color.setHex(colorHex);
      p.mesh.position.set(pos.x, pos.y, pos.z);
      p.vx = normal.x * 2.4 + (Math.random() - 0.5) * 4.8;
      p.vy = normal.y * 2.8 + Math.random() * 2.8;
      p.vz = normal.z * 2.4 + (Math.random() - 0.5) * 4.8;
      p.life = 0.28 + Math.random() * 0.16;
      p.maxLife = p.life;
      p.mesh.visible = true;
    }
  }

  resetEffects(): void {
    this.tracerPool.releaseAll();
    this.particlePool.releaseAll();
    for (const v of this.enemyVisuals.values()) {
      this.scene.remove(v.root);
      v.dispose();
    }
    this.enemyVisuals.clear();
    for (const v of this.allyVisuals.values()) {
      this.scene.remove(v.root);
      v.dispose();
    }
    this.allyVisuals.clear();
    for (const m of this.pickupMeshes.values()) this.scene.remove(m);
    this.pickupMeshes.clear();
    this.auraRing.visible = false;
  }

  private ensurePlayerAvatar(charId: CharacterId): CharacterRigVisual {
    if (this.playerAvatar && this.playerAvatarCharId === charId) {
      return this.playerAvatar;
    }
    if (this.playerAvatar) {
      this.scene.remove(this.playerAvatar.root);
      this.playerAvatar.dispose();
    }
    const def = charactersConfig.characters[charId] ?? charactersConfig.characters.aura;
    this.playerAvatar = createCharacterRig(
      {
        id: def.id,
        isZombie: false,
        isBoss: false,
        isAlly: true,
        height: 1.8,
        radius: 0.44,
        armorHex: def.armorColor,
        accentHex: def.accentColor,
        skinHex: def.skinColor,
        eyeHex: def.accentColor,
        hasWeapon: true,
      },
      this.textures.contactShadow,
      this.preset.enableShadows,
      true,
    );
    this.playerAvatarCharId = charId;
    this.scene.add(this.playerAvatar.root);
    return this.playerAvatar;
  }

  private syncEnemies(enemies: readonly EnemyEntity[]): void {
    const ids = new Set<number>();
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      ids.add(e.id);
      let visual = this.enemyVisuals.get(e.id);
      if (!visual) {
        const arch = this.enemiesConfig.archetypes[e.archetypeId];
        if (!arch) continue;
        visual = createCharacterRig(
          {
            id: arch.id,
            isZombie: arch.kind === 'zombie',
            isBoss: arch.kind === 'boss',
            isAlly: false,
            height: arch.height,
            radius: arch.radius,
            armorHex: arch.colorHex,
            accentHex: arch.visorHex,
            skinHex: arch.skinHex,
            eyeHex: arch.visorHex,
            hasWeapon: !arch.isMelee,
          },
          this.textures.contactShadow,
          this.preset.enableShadows,
          this.preset.enableContactShadow,
        );
        this.enemyVisuals.set(e.id, visual);
        this.scene.add(visual.root);
      }

      const arch = this.enemiesConfig.archetypes[e.archetypeId];
      visual.root.position.set(e.x, e.y, e.z);
      visual.root.rotation.y = e.yaw;

      if (e.alive) {
        visual.bodyPivot.rotation.x = 0;
        visual.bodyPivot.position.y = 0;
        visual.root.visible = true;
        visual.muzzleFlash.visible = e.muzzleFlashTimer > 0;
        visual.armorMat.color.copy(e.hitFlashTimer > 0 ? visual.flashColor : visual.baseColor);

        visual.animate(
          e.walkPhase,
          e.aiState === 'ENGAGE' || e.aiState === 'PATROL' || e.aiState === 'TAKE_COVER' ? 1 : 0,
          arch?.kind === 'zombie',
          e.attackSwingTimer > 0 ? e.attackSwingTimer / 0.42 : 0,
          'none',
          this.animTimeSec,
        );
        visual.setExpression(
          e.hitFlashTimer > 0 ? 'hurt' : e.aiState === 'ENGAGE' ? 'angry' : 'neutral',
          this.bloodEnabled ? e.bloodLevel : 0,
        );

        const hpRatio = Math.max(0, Math.min(1, e.hp / e.maxHp));
        const showBar = hpRatio < 0.999;
        visual.hpBarBg.visible = showBar;
        visual.hpBarFill.visible = showBar;
        if (showBar) {
          visual.hpBarFill.scale.x = 0.86 * hpRatio;
          visual.hpBarBg.lookAt(this.camera.position);
          visual.hpBarFill.lookAt(this.camera.position);
        }
      } else {
        visual.muzzleFlash.visible = false;
        visual.hpBarBg.visible = false;
        visual.hpBarFill.visible = false;
        visual.setExpression('dead', this.bloodEnabled ? Math.max(0.55, e.bloodLevel) : 0);
        const dropT = Math.min(1, e.deathTimer / 0.45);
        visual.bodyPivot.rotation.x = -dropT * (Math.PI * 0.48);
        visual.bodyPivot.position.y = -dropT * 0.22;
        visual.root.visible = e.deathTimer < 2.2;
      }
    }

    for (const [id, visual] of this.enemyVisuals.entries()) {
      if (!ids.has(id)) {
        this.scene.remove(visual.root);
        visual.dispose();
        this.enemyVisuals.delete(id);
      }
    }
  }

  private syncAllies(allies: readonly SquadAlly[]): void {
    const ids = new Set<number>();
    for (const a of allies) {
      ids.add(a.id);
      let visual = this.allyVisuals.get(a.id);
      if (!visual) {
        visual = createCharacterRig(
          {
            id: a.callsign,
            isZombie: false,
            isBoss: false,
            isAlly: true,
            height: 1.78,
            radius: 0.42,
            armorHex: '#1e3a8a',
            accentHex: '#38bdf8',
            skinHex: '#c99067',
            eyeHex: '#38bdf8',
            hasWeapon: true,
          },
          this.textures.contactShadow,
          this.preset.enableShadows,
          this.preset.enableContactShadow,
        );
        this.allyVisuals.set(a.id, visual);
        this.scene.add(visual.root);
      }
      visual.root.visible = a.alive;
      if (!a.alive) continue;
      visual.root.position.set(a.x, a.y, a.z);
      visual.root.rotation.y = a.yaw;
      visual.muzzleFlash.visible = a.muzzleFlashTimer > 0;
      visual.armorMat.color.copy(a.hitFlashTimer > 0 ? visual.flashColor : visual.baseColor);
      visual.animate(a.walkPhase, 0.7, false, 0, 'none', this.animTimeSec);
      const hpRatio = Math.max(0, Math.min(1, a.hp / a.maxHp));
      visual.hpBarBg.visible = hpRatio < 0.99;
      visual.hpBarFill.visible = hpRatio < 0.99;
      if (visual.hpBarBg.visible) {
        visual.hpBarFill.scale.x = 0.86 * hpRatio;
        visual.hpBarBg.lookAt(this.camera.position);
        visual.hpBarFill.lookAt(this.camera.position);
      }
    }

    for (const [id, visual] of this.allyVisuals.entries()) {
      if (!ids.has(id)) {
        this.scene.remove(visual.root);
        visual.dispose();
        this.allyVisuals.delete(id);
      }
    }
  }

  private syncPickups(sim: GameSimulation): void {
    const activeIds = new Set<number>();
    for (const pk of sim.pickups) {
      if (!pk.active) continue;
      activeIds.add(pk.id);
      let mesh = this.pickupMeshes.get(pk.id);
      if (!mesh) {
        mesh = new THREE.Mesh(
          this.sharedPickupGeo,
          pk.kind === 'medkit' ? this.sharedMedMat : this.sharedAmmoMat,
        );
        this.pickupMeshes.set(pk.id, mesh);
        this.scene.add(mesh);
      }
      mesh.position.set(pk.x, 0.36 + Math.sin(pk.bobPhase) * 0.14, pk.z);
      mesh.rotation.y = pk.bobPhase * 0.8;
    }
    for (const [id, mesh] of this.pickupMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(mesh);
        this.pickupMeshes.delete(id);
      }
    }
  }

  private updateParticles(dt: number): void {
    this.tracerPool.forEachActive((item, idx) => {
      item.life -= dt;
      if (item.life <= 0) this.tracerPool.release(idx);
      else item.mat.opacity = (item.life / item.maxLife) * 0.88;
    });

    this.particlePool.forEachActive((p, idx) => {
      p.life -= dt;
      if (p.life <= 0) this.particlePool.release(idx);
      else {
        p.vy -= 14 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y = Math.max(0.03, p.mesh.position.y + p.vy * dt);
        p.mesh.position.z += p.vz * dt;
        p.mesh.scale.setScalar(Math.max(0.15, p.life / p.maxLife));
      }
    });
  }

  renderFrame(sim: GameSimulation, dt: number, rawFrameMs: number): void {
    if (this.disposed) return;
    this.animTimeSec += dt;

    const p = sim.player;
    const isThirdPerson = p.emote !== 'none' || p.flipTimer > 0 || p.inVehicle;

    // World dynamic props: Moving Train, Drivable SUV, Patrol Helicopter
    this.arenaBuild.trainGroup.position.z = sim.train.z;
    this.arenaBuild.suvGroup.position.set(sim.vehicle.x, 0, sim.vehicle.z);
    this.arenaBuild.suvGroup.rotation.y = sim.vehicle.yaw;
    this.arenaBuild.heliGroup.position.set(sim.helicopter.x, sim.helicopter.y, sim.helicopter.z);
    this.arenaBuild.heliGroup.rotation.y = sim.helicopter.yaw;
    this.arenaBuild.mainRotor.rotation.y = sim.helicopter.rotorAngle;
    this.arenaBuild.tailRotor.rotation.x = sim.helicopter.rotorAngle * 1.4;
    this.arenaBuild.heliStrobe.visible = Math.floor(this.animTimeSec * 4) % 2 === 0;

    // Hero Skill Aura Ring
    if (p.skillActiveTimer > 0) {
      const def = charactersConfig.characters[p.characterId] ?? charactersConfig.characters.aura;
      this.auraRing.visible = true;
      this.auraRing.position.set(p.x, 0.08, p.z);
      const pulse = 0.85 + Math.sin(this.animTimeSec * 7) * 0.25;
      this.auraRing.scale.setScalar(pulse);
      this.auraRingMat.color.set(def.auraColor);
      this.auraRingMat.opacity = 0.48 + Math.sin(this.animTimeSec * 7) * 0.2;
    } else {
      this.auraRing.visible = false;
    }

    // Camera handling: 1st-person combat vs 3rd-person Emote/Backflip/Vehicle chase!
    if (isThirdPerson) {
      this.weaponView.root.visible = false;
      const dist = p.inVehicle ? 7.6 : 4.2;
      const heightOff = p.inVehicle ? 3.5 : 2.15;
      const camX = p.x + Math.sin(p.yaw) * dist;
      const camZ = p.z + Math.cos(p.yaw) * dist;
      this.camera.position.set(camX, p.y + heightOff, camZ);
      this.camera.lookAt(p.x, p.y + (p.inVehicle ? 1.2 : 1.15), p.z);

      if (!p.inVehicle) {
        const av = this.ensurePlayerAvatar(p.characterId);
        av.root.visible = true;
        av.root.position.set(p.x, p.y, p.z);
        av.root.rotation.y = p.yaw + (p.emote !== 'none' ? Math.PI : 0);
        if (p.flipTimer > 0) {
          const flipT = 1 - p.flipTimer / p.flipDuration;
          av.bodyPivot.rotation.x = flipT * Math.PI * 2;
        } else {
          av.bodyPivot.rotation.x = 0;
        }
        av.animate(p.walkCyclePhase, p.moveMagnitude, false, 0, p.emote, this.animTimeSec);
      } else if (this.playerAvatar) {
        this.playerAvatar.root.visible = false;
      }
    } else {
      this.weaponView.root.visible = true;
      if (this.playerAvatar) this.playerAvatar.root.visible = false;
      const eyeH = p.crouching ? this.arena.player.crouchEyeHeight : this.arena.player.standEyeHeight;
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

      const reloadProg = p.reloadDurationSec > 0 ? 1 - p.reloadRemainingSec / p.reloadDurationSec : 0;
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
    }

    this.syncEnemies(sim.enemies);
    this.syncAllies(sim.allies);
    this.syncPickups(sim);
    this.updateParticles(dt);

    this.renderer.render(this.scene, this.camera);

    if (rawFrameMs > 0 && Number.isFinite(rawFrameMs)) {
      this.frameTimesMs.push(rawFrameMs);
      if (this.frameTimesMs.length > FRAME_SAMPLES) this.frameTimesMs.shift();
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
      sparksActive: this.particlePool.activeCount,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resetEffects();
    if (this.playerAvatar) {
      this.scene.remove(this.playerAvatar.root);
      this.playerAvatar.dispose();
    }
    this.arenaBuild.dispose();
    this.weaponView.dispose();
    disposeTextureBundle(this.textures);
    this.auraRing.geometry.dispose();
    this.auraRingMat.dispose();
    this.sharedTracerGeo.dispose();
    this.sharedParticleGeo.dispose();
    this.sharedPickupGeo.dispose();
    this.sharedMedMat.dispose();
    this.sharedAmmoMat.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
