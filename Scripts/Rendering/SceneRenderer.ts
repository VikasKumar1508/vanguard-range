import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import charactersData from '../../Data/characters.json';
import { createCharacterRig, type CharacterRigVisual } from '../../Prefabs/CharacterRig';
import type { FaceExpressionId } from '../../Prefabs/SculptedFaceFactory';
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
  MapId,
  PerformanceSnapshot,
  ShotEvent,
  SquadAlly,
  Vec3,
  WeaponsConfig,
} from '../Core/types';
import type { GameSimulation } from '../Simulation/GameSimulation';
import { createProceduralTextures, disposeTextureBundle, type TextureBundle } from './TextureFactory';

const charactersConfig = charactersData as CharactersConfig;

interface TracerItem { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; life: number; maxLife: number; }
interface ParticleItem { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; vx: number; vy: number; vz: number; life: number; maxLife: number; }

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
  private currentMapId: MapId;
  private currentAtmo: AtmosphereId;
  private weaponView: WeaponViewVisual;

  private enemyVisuals = new Map<number, CharacterRigVisual>();
  private allyVisuals = new Map<number, CharacterRigVisual>();
  private pickupMeshes = new Map<number, THREE.Mesh>();
  private glooMeshes = new Map<number, THREE.Mesh>();
  private grenadeMeshes = new Map<number, THREE.Mesh>();
  private playerAvatar: CharacterRigVisual | null = null;
  private playerAvatarCharId: CharacterId | null = null;
  private rescueVisual: CharacterRigVisual | null = null;
  private extractPad: THREE.Mesh;
  private zoneRing: THREE.Mesh;
  private auraRing: THREE.Mesh;
  private auraRingMat: THREE.MeshBasicMaterial;

  private tracerPool: ObjectPool<TracerItem>;
  private particlePool: ObjectPool<ParticleItem>;
  private sharedTracerGeo: THREE.BoxGeometry;
  private sharedParticleGeo: THREE.BoxGeometry;
  private sharedPickupGeo: THREE.BoxGeometry;
  private sharedWallGeo: THREE.BoxGeometry;
  private sharedGrenadeGeo: THREE.SphereGeometry;
  private sharedMedMat: THREE.MeshBasicMaterial;
  private sharedAmmoMat: THREE.MeshBasicMaterial;
  private sharedGlooPickupMat: THREE.MeshBasicMaterial;
  private sharedGrenadeMat: THREE.MeshBasicMaterial;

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

  private sceneEnvTarget: THREE.WebGLRenderTarget | null = null;
  private faceShowcaseActive = false;
  private faceShowcaseCharId: CharacterId | 'zombie' = 'aura';
  private faceShowcaseExpr: FaceExpressionId = 'neutral';
  private showcaseRig: CharacterRigVisual | null = null;
  private showcaseRigKey = '';
  private showcaseKeyLight: THREE.PointLight | null = null;

  constructor(
    container: HTMLElement,
    arena: ArenaConfig,
    weapons: WeaponsConfig,
    enemiesConfig: EnemiesConfig,
    preset: GraphicsPresetDef,
    atmosphere: AtmosphereId = 'dusk',
    mapId: MapId = 'mumbai_rail',
  ) {
    this.arena = arena;
    this.weapons = weapons;
    this.enemiesConfig = enemiesConfig;
    this.preset = preset;
    this.currentMapId = mapId;
    this.currentAtmo = atmosphere;

    this.renderer = new THREE.WebGLRenderer({
      antialias: preset.antialias,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = preset.enableShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio));
    this.renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    // Instant built-in AAA PBR metallic & skin environment reflections (MIT, zero download!)
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new RoomEnvironment();
      this.sceneEnvTarget = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = this.sceneEnvTarget.texture;
      envScene.dispose();
      pmrem.dispose();
    } catch {
      /* fallback cleanly if WebGL env unavailable */
    }
    const aspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(68, aspect, 0.1, 240);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.textures = createProceduralTextures(preset.textureSize);
    this.arenaBuild = buildArenaScene(arena, this.textures, preset, mapId);
    this.arenaBuild.applyAtmosphere(atmosphere, mapId, this.scene, preset.fogFar);
    this.scene.add(this.arenaBuild.group);

    this.weaponView = createWeaponViewVisual();
    this.camera.add(this.weaponView.root);

    // 3D Shrinking Safe Zone wall
    const zoneGeo = new THREE.CylinderGeometry(1, 1, 26, 40, 1, true);
    const zoneMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.zoneRing = new THREE.Mesh(zoneGeo, zoneMat);
    this.zoneRing.position.y = 13;
    this.scene.add(this.zoneRing);

    // Extraction Helipad marker (visible in Rescue Ops)
    const padGeo = new THREE.RingGeometry(3.2, 4.1, 28);
    const padMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide, transparent: true, opacity: 0.72 });
    this.extractPad = new THREE.Mesh(padGeo, padMat);
    this.extractPad.rotation.x = -Math.PI / 2;
    this.extractPad.position.y = 0.06;
    this.extractPad.visible = false;
    this.scene.add(this.extractPad);

    // Hero Skill Aura ring
    const ringGeo = new THREE.RingGeometry(2.6, 3.05, 32);
    this.auraRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.72, depthWrite: false,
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
      (item) => { item.mesh.visible = false; item.life = 0; },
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
      (item) => { item.mesh.visible = false; item.life = 0; },
    );

    this.sharedPickupGeo = new THREE.BoxGeometry(0.65, 0.45, 0.65);
    this.sharedWallGeo = new THREE.BoxGeometry(1, 1, 1);
    this.sharedGrenadeGeo = new THREE.SphereGeometry(0.18, 10, 8);
    this.sharedMedMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    this.sharedAmmoMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    this.sharedGlooPickupMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.sharedGrenadeMat = new THREE.MeshStandardMaterial({ color: 0x3f4a3c, roughness: 0.6 }) as unknown as THREE.MeshBasicMaterial;

    this.renderer.compile(this.scene, this.camera);
  }

  setBloodEffects(enabled: boolean): void { this.bloodEnabled = enabled; }

  setFaceShowcase(active: boolean, charId: CharacterId | 'zombie' = 'aura', expr: FaceExpressionId = 'neutral'): void {
    const wasActive = this.faceShowcaseActive;
    this.faceShowcaseActive = active;
    this.faceShowcaseCharId = charId;
    this.faceShowcaseExpr = expr;
    if (!active) {
      if (this.showcaseRig) this.showcaseRig.root.visible = false;
      if (this.showcaseKeyLight) this.showcaseKeyLight.visible = false;
      if (wasActive) {
        this.currentFov = 68;
        this.camera.fov = 68;
        this.camera.updateProjectionMatrix();
      }
    }
  }

  private ensureShowcaseRig(key: CharacterId | 'zombie'): CharacterRigVisual {
    if (this.showcaseRig && this.showcaseRigKey === key) return this.showcaseRig;
    if (this.showcaseRig) {
      this.scene.remove(this.showcaseRig.root);
      this.showcaseRig.dispose();
    }
    if (key === 'zombie') {
      this.showcaseRig = createCharacterRig(
        {
          id: 'showcase_zombie',
          isZombie: true,
          isBoss: false,
          isAlly: false,
          height: 1.8,
          radius: 0.45,
          armorHex: '#4d5e48',
          accentHex: '#bef264',
          skinHex: '#7f8b75',
          eyeHex: '#facc15',
          hasWeapon: false,
        },
        this.textures.contactShadow,
        this.preset.enableShadows,
        true,
      );
    } else {
      const def = charactersConfig.characters[key] ?? charactersConfig.characters.aura;
      this.showcaseRig = createCharacterRig(
        {
          id: def.id,
          gender: def.gender,
          build: def.build,
          isZombie: false,
          isBoss: false,
          isAlly: true,
          height: 1.8 * def.heightScale,
          radius: 0.44,
          armorHex: def.armorColor,
          accentHex: def.accentColor,
          skinHex: def.skinColor,
          hairHex: def.hairColor,
          eyeHex: '#5b341c',
          hasWeapon: true,
        },
        this.textures.contactShadow,
        this.preset.enableShadows,
        true,
      );
    }
    this.showcaseRigKey = key;
    this.scene.add(this.showcaseRig.root);
    return this.showcaseRig;
  }

  applyAtmosphere(atmo: AtmosphereId, mapId?: MapId): void {
    this.currentAtmo = atmo;
    if (mapId && mapId !== this.currentMapId) {
      this.currentMapId = mapId;
      this.scene.remove(this.arenaBuild.group);
      this.arenaBuild.dispose();
      this.arenaBuild = buildArenaScene(this.arena, this.textures, this.preset, mapId);
      this.scene.add(this.arenaBuild.group);
    }
    this.arenaBuild.applyAtmosphere(this.currentAtmo, this.currentMapId, this.scene, this.preset.fogFar);
  }

  applyPreset(preset: GraphicsPresetDef): void {
    this.preset = preset;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio));
    this.renderer.shadowMap.enabled = preset.enableShadows;
    this.arenaBuild.sunLight.castShadow = preset.enableShadows;
    if (this.scene.fog instanceof THREE.Fog) this.scene.fog.far = preset.fogFar;
    for (const v of this.enemyVisuals.values()) v.contactShadow.visible = preset.enableContactShadow;
    for (const v of this.allyVisuals.values()) v.contactShadow.visible = preset.enableContactShadow;
  }

  resize(width: number, height: number): void {
    const w = Math.max(1, width), h = Math.max(1, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  spawnExplosionVfx(x: number, y: number, z: number): void {
    this.spawnParticles({ x, y: Math.max(0.2, y), z }, { x: 0, y: 1, z: 0 }, 20, 0xf97316);
    this.spawnParticles({ x, y: Math.max(0.2, y), z }, { x: 0, y: 1, z: 0 }, 10, 0xfef08a);
  }

  spawnShotVfx(shot: ShotEvent): void {
    if (shot.shooter === 'player') this.weaponView.triggerFlash();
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
        t.mat.color.setHex(shot.shooter === 'player' ? 0xfef08a : shot.shooter === 'ally' ? 0x38bdf8 : 0xfb7185);
        t.mat.opacity = 0.88;
        t.life = 0.085; t.maxLife = 0.085;
        t.mesh.visible = true;
      } else this.tracerPool.release(acquired.index);
    }

    if (shot.hitType !== 'none' && shot.hitNormal) {
      const isBlood = this.bloodEnabled && (shot.hitType === 'enemy_body' || shot.hitType === 'enemy_head');
      const color = shot.hitType === 'gloo' ? 0x7dd3fc : isBlood ? (shot.isZombieHit ? 0x7f1d1d : 0xb91c1c) : shot.hitType === 'enemy_head' ? 0xfbbf24 : 0xf59e0b;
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
      p.vx = normal.x * 2.6 + (Math.random() - 0.5) * 5.2;
      p.vy = normal.y * 3.2 + Math.random() * 3.2;
      p.vz = normal.z * 2.6 + (Math.random() - 0.5) * 5.2;
      p.life = 0.3 + Math.random() * 0.18;
      p.maxLife = p.life;
      p.mesh.visible = true;
    }
  }

  resetEffects(): void {
    this.tracerPool.releaseAll();
    this.particlePool.releaseAll();
    for (const v of this.enemyVisuals.values()) { this.scene.remove(v.root); v.dispose(); }
    this.enemyVisuals.clear();
    for (const v of this.allyVisuals.values()) { this.scene.remove(v.root); v.dispose(); }
    this.allyVisuals.clear();
    for (const m of this.pickupMeshes.values()) this.scene.remove(m);
    this.pickupMeshes.clear();
    for (const m of this.glooMeshes.values()) this.scene.remove(m);
    this.glooMeshes.clear();
    for (const m of this.grenadeMeshes.values()) this.scene.remove(m);
    this.grenadeMeshes.clear();
    this.auraRing.visible = false;
  }

  private ensurePlayerAvatar(charId: CharacterId): CharacterRigVisual {
    if (this.playerAvatar && this.playerAvatarCharId === charId) return this.playerAvatar;
    if (this.playerAvatar) { this.scene.remove(this.playerAvatar.root); this.playerAvatar.dispose(); }
    const def = charactersConfig.characters[charId] ?? charactersConfig.characters.aura;
    this.playerAvatar = createCharacterRig(
      {
        id: def.id, gender: def.gender, build: def.build, isZombie: false, isBoss: false, isAlly: true,
        height: 1.8 * def.heightScale, radius: 0.44, armorHex: def.armorColor, accentHex: def.accentColor,
        skinHex: def.skinColor, hairHex: def.hairColor, eyeHex: def.accentColor, hasWeapon: true,
      },
      this.textures.contactShadow, this.preset.enableShadows, true,
    );
    this.playerAvatarCharId = charId;
    this.scene.add(this.playerAvatar.root);
    return this.playerAvatar;
  }

  private syncEnemies(enemies: readonly EnemyEntity[]): void {
    const ids = new Set<number>();
    for (const e of enemies) {
      ids.add(e.id);
      let visual = this.enemyVisuals.get(e.id);
      if (!visual) {
        const arch = this.enemiesConfig.archetypes[e.archetypeId];
        if (!arch) continue;
        visual = createCharacterRig(
          {
            id: arch.id, build: arch.kind === 'boss' ? 1.24 : 0.98, isZombie: arch.kind === 'zombie',
            isBoss: arch.kind === 'boss', isAlly: false, height: arch.height, radius: arch.radius,
            armorHex: arch.colorHex, accentHex: arch.visorHex, skinHex: arch.skinHex, eyeHex: arch.visorHex,
            hasWeapon: !arch.isMelee,
          },
          this.textures.contactShadow, this.preset.enableShadows, this.preset.enableContactShadow,
        );
        this.enemyVisuals.set(e.id, visual);
        this.scene.add(visual.root);
      }
      const arch = this.enemiesConfig.archetypes[e.archetypeId];
      visual.root.position.set(e.x, e.y, e.z);
      visual.root.rotation.y = e.yaw;
      if (e.alive) {
        visual.bodyPivot.rotation.x = 0; visual.root.visible = true;
        visual.muzzleFlash.visible = e.muzzleFlashTimer > 0;
        visual.armorMat.color.copy(e.hitFlashTimer > 0 ? visual.flashColor : visual.baseColor);
        visual.animate(e.walkPhase, e.aiState === 'ENGAGE' || e.aiState === 'PATROL' || e.aiState === 'TAKE_COVER' ? 1 : 0, arch?.kind === 'zombie', e.attackSwingTimer > 0 ? e.attackSwingTimer / 0.42 : 0, 'none', this.animTimeSec);
        visual.setExpression(e.hitFlashTimer > 0 ? 'hurt' : e.aiState === 'ENGAGE' ? 'angry' : 'neutral', this.bloodEnabled ? e.bloodLevel : 0);
        const hpRatio = Math.max(0, Math.min(1, e.hp / e.maxHp));
        visual.hpBarBg.visible = hpRatio < 0.999; visual.hpBarFill.visible = hpRatio < 0.999;
        if (visual.hpBarBg.visible) {
          visual.hpBarFill.scale.x = 0.88 * hpRatio;
          visual.hpBarBg.lookAt(this.camera.position);
          visual.hpBarFill.lookAt(this.camera.position);
        }
      } else {
        visual.muzzleFlash.visible = false; visual.hpBarBg.visible = false; visual.hpBarFill.visible = false;
        visual.setExpression('dead', this.bloodEnabled ? Math.max(0.55, e.bloodLevel) : 0);
        const dropT = Math.min(1, e.deathTimer / 0.45);
        visual.bodyPivot.rotation.x = -dropT * (Math.PI * 0.48);
        visual.bodyPivot.position.y = -dropT * 0.22;
        visual.root.visible = e.deathTimer < 2.2;
      }
    }
    for (const [id, visual] of this.enemyVisuals.entries()) {
      if (!ids.has(id)) { this.scene.remove(visual.root); visual.dispose(); this.enemyVisuals.delete(id); }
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
            id: a.callsign, isZombie: false, isBoss: false, isAlly: true, height: 1.78, radius: 0.42,
            armorHex: '#1e3a8a', accentHex: '#38bdf8', skinHex: '#c99067', eyeHex: '#38bdf8', hasWeapon: true,
          },
          this.textures.contactShadow, this.preset.enableShadows, this.preset.enableContactShadow,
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
    }
    for (const [id, visual] of this.allyVisuals.entries()) {
      if (!ids.has(id)) { this.scene.remove(visual.root); visual.dispose(); this.allyVisuals.delete(id); }
    }
  }

  private syncGlooAndGrenadesAndPickups(sim: GameSimulation): void {
    // Gloo walls
    const wIds = new Set<number>();
    for (const w of sim.glooWalls) {
      if (!w.active) continue;
      wIds.add(w.id);
      let mesh = this.glooMeshes.get(w.id);
      if (!mesh) {
        const mat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78, roughness: 0.25, metalness: 0.15 });
        mesh = new THREE.Mesh(this.sharedWallGeo, mat);
        mesh.scale.set(w.width, w.height, w.thickness);
        this.glooMeshes.set(w.id, mesh);
        this.scene.add(mesh);
      }
      mesh.position.set(w.x, w.height * 0.5, w.z);
      mesh.rotation.y = w.yaw;
      (mesh.material as THREE.MeshStandardMaterial).opacity = 0.35 + (w.hp / w.maxHp) * 0.48;
    }
    for (const [id, m] of this.glooMeshes.entries()) {
      if (!wIds.has(id)) { this.scene.remove(m); (m.material as THREE.Material).dispose(); this.glooMeshes.delete(id); }
    }

    // Grenades
    const gIds = new Set<number>();
    for (const g of sim.grenades) {
      if (!g.active) continue;
      gIds.add(g.id);
      let mesh = this.grenadeMeshes.get(g.id);
      if (!mesh) {
        mesh = new THREE.Mesh(this.sharedGrenadeGeo, this.sharedGrenadeMat);
        this.grenadeMeshes.set(g.id, mesh);
        this.scene.add(mesh);
      }
      mesh.position.set(g.x, g.y, g.z);
    }
    for (const [id, m] of this.grenadeMeshes.entries()) {
      if (!gIds.has(id)) { this.scene.remove(m); this.grenadeMeshes.delete(id); }
    }

    // Pickups
    const pIds = new Set<number>();
    for (const pk of sim.pickups) {
      if (!pk.active) continue;
      pIds.add(pk.id);
      let mesh = this.pickupMeshes.get(pk.id);
      if (!mesh) {
        const mat = pk.kind === 'medkit' ? this.sharedMedMat : pk.kind === 'gloo' ? this.sharedGlooPickupMat : pk.kind === 'grenade' ? this.sharedGrenadeMat : this.sharedAmmoMat;
        mesh = new THREE.Mesh(this.sharedPickupGeo, mat);
        this.pickupMeshes.set(pk.id, mesh);
        this.scene.add(mesh);
      }
      mesh.position.set(pk.x, 0.36 + Math.sin(pk.bobPhase) * 0.14, pk.z);
      mesh.rotation.y = pk.bobPhase * 0.8;
    }
    for (const [id, m] of this.pickupMeshes.entries()) {
      if (!pIds.has(id)) { this.scene.remove(m); this.pickupMeshes.delete(id); }
    }

    // Rescue Civilian & Helipad
    this.extractPad.visible = sim.rescue.active;
    if (sim.rescue.active) {
      this.extractPad.position.set(sim.rescue.extractX, 0.06, sim.rescue.extractZ);
      if (!this.rescueVisual) {
        this.rescueVisual = createCharacterRig(
          { id: 'civilian', isZombie: false, isBoss: false, isAlly: true, isCivilian: true, height: 1.72, radius: 0.4, armorHex: '#e2e8f0', accentHex: '#22c55e', skinHex: '#d9a278', eyeHex: '#334155', hasWeapon: false },
          this.textures.contactShadow, this.preset.enableShadows, true,
        );
        this.scene.add(this.rescueVisual.root);
      }
      this.rescueVisual.root.visible = true;
      this.rescueVisual.root.position.set(sim.rescue.x, 0, sim.rescue.z);
      this.rescueVisual.animate(sim.rescue.rescued ? this.animTimeSec * 8 : 0, sim.rescue.rescued ? 0.6 : 0, false, 0, 'none', this.animTimeSec);
    } else if (this.rescueVisual) {
      this.rescueVisual.root.visible = false;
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

    // Wind sway on trees, palms, cypress, and pines
    const sway = this.arenaBuild.floraSwayTargets;
    for (let i = 0; i < sway.length; i++) {
      sway[i].rotation.z = Math.sin(this.animTimeSec * 1.3 + i * 0.9) * 0.03;
    }

    // Close-up Interactive Character Face Screen showcase (clear south courtyard lane)
    if (this.faceShowcaseActive) {
      const rig = this.ensureShowcaseRig(this.faceShowcaseCharId);
      const scaleH =
        this.faceShowcaseCharId === 'zombie'
          ? 1.0
          : (charactersConfig.characters[this.faceShowcaseCharId]?.heightScale ?? 1.0);
      const headY = 1.57 * scaleH;
      if (!this.showcaseKeyLight) {
        this.showcaseKeyLight = new THREE.PointLight(0xfff1dd, 4.2, 7.5, 1.5);
        this.scene.add(this.showcaseKeyLight);
      }
      this.showcaseKeyLight.visible = true;
      this.showcaseKeyLight.position.set(0.7, headY + 0.35, 23.75);
      rig.root.visible = true;
      rig.root.position.set(0, 0, 25.5);
      rig.root.rotation.y = Math.sin(this.animTimeSec * 0.55) * 0.28;
      rig.setExpression(this.faceShowcaseExpr, this.faceShowcaseCharId === 'zombie' ? 0.92 : 0);
      rig.animate(this.animTimeSec * 1.4, 0, this.faceShowcaseCharId === 'zombie', 0, 'none', this.animTimeSec, true);
      this.weaponView.root.visible = false;
      this.camera.fov = 38;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(0, headY + 0.03, 23.82);
      this.camera.lookAt(0, headY - 0.06, 25.5);
      this.renderer.render(this.scene, this.camera);
      return;
    }
    if (this.showcaseRig) this.showcaseRig.root.visible = false;
    if (this.showcaseKeyLight) this.showcaseKeyLight.visible = false;

    // Snowfall animation on Frost Valley
    if (this.arenaBuild.snowPoints) {
      const arr = this.arenaBuild.snowPoints.geometry.attributes.position.array as Float32Array;
      for (let i = 1; i < arr.length; i += 3) {
        arr[i] -= dt * 4.5;
        if (arr[i] < 0) arr[i] = 24;
      }
      this.arenaBuild.snowPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Dynamic world
    this.arenaBuild.trainGroup.position.z = sim.train.z;
    this.arenaBuild.suvGroup.position.set(sim.vehicle.x, 0, sim.vehicle.z);
    this.arenaBuild.suvGroup.rotation.y = sim.vehicle.yaw;
    this.arenaBuild.heliGroup.position.set(sim.helicopter.x, sim.helicopter.y, sim.helicopter.z);
    this.arenaBuild.heliGroup.rotation.y = sim.helicopter.yaw;
    this.arenaBuild.mainRotor.rotation.y = sim.helicopter.rotorAngle;
    this.arenaBuild.tailRotor.rotation.x = sim.helicopter.rotorAngle * 1.4;
    this.arenaBuild.heliStrobe.visible = Math.floor(this.animTimeSec * 4) % 2 === 0;

    // 3D Shrinking Safe Zone cylinder
    this.zoneRing.position.set(sim.safeZone.centerX, 13, sim.safeZone.centerZ);
    this.zoneRing.scale.set(sim.safeZone.radius, 1, sim.safeZone.radius);

    // Aura / Skill ring
    if (p.skillActiveTimer > 0) {
      const def = charactersConfig.characters[p.characterId] ?? charactersConfig.characters.aura;
      this.auraRing.visible = true;
      this.auraRing.position.set(p.x, 0.08, p.z);
      this.auraRing.scale.setScalar(0.85 + Math.sin(this.animTimeSec * 7) * 0.25);
      this.auraRingMat.color.set(def.auraColor);
      this.auraRingMat.opacity = 0.48 + Math.sin(this.animTimeSec * 7) * 0.2;
    } else this.auraRing.visible = false;

    if (isThirdPerson) {
      this.weaponView.root.visible = false;
      const dist = p.inVehicle ? 7.6 : 4.1;
      const hOff = p.inVehicle ? 3.5 : 2.25;
      this.camera.position.set(p.x + Math.sin(p.yaw) * dist, p.y + hOff, p.z + Math.cos(p.yaw) * dist);
      this.camera.lookAt(p.x, p.y + (p.inVehicle ? 1.2 : 1.15), p.z);
      if (!p.inVehicle) {
        const av = this.ensurePlayerAvatar(p.characterId);
        av.root.visible = true;
        av.root.position.set(p.x, p.y, p.z);
        av.root.rotation.y = p.yaw + (p.emote !== 'none' ? Math.PI : 0);
        av.bodyPivot.rotation.x = p.flipTimer > 0 ? (1 - p.flipTimer / p.flipDuration) * Math.PI * 2 : 0;
        av.animate(p.walkCyclePhase, p.moveMagnitude, false, 0, p.emote, this.animTimeSec);
      } else if (this.playerAvatar) this.playerAvatar.root.visible = false;
    } else {
      this.weaponView.root.visible = true;
      if (this.playerAvatar) this.playerAvatar.root.visible = false;
      const eyeH = p.prone ? 0.55 : p.crouching ? this.arena.player.crouchEyeHeight : this.arena.player.standEyeHeight;
      const walkBobY = p.grounded ? Math.sin(p.walkCyclePhase * 2) * 0.03 * p.moveMagnitude : 0;
      this.camera.position.set(p.x, p.y + eyeH + walkBobY, p.z);
      this.camera.rotation.y = p.yaw + p.recoilYawOffset;
      this.camera.rotation.x = p.pitch + p.recoilPitchOffset;

      const activeWeapon = this.weapons.weapons[p.activeWeaponId];
      const baseAdsFov = activeWeapon ? activeWeapon.adsFovDeg : 50;
      const targetFov = p.ads ? Math.max(16, baseAdsFov / (p.scopeZoom === 4 ? 2.4 : p.scopeZoom === 2 ? 1.5 : 1)) : 68;
      if (Math.abs(targetFov - this.currentFov) > 0.05) {
        this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 14);
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }
      this.weaponView.update(
        dt, p.activeWeaponId, p.ads, p.reloadRemainingSec > 0,
        p.reloadDurationSec > 0 ? 1 - p.reloadRemainingSec / p.reloadDurationSec : 0,
        p.walkCyclePhase, p.moveMagnitude, p.recoilPitchOffset,
      );
    }

    this.syncEnemies(sim.enemies);
    this.syncAllies(sim.allies);
    this.syncGlooAndGrenadesAndPickups(sim);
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
    let avgMs = 16.6, p95Ms = 16.6, oneLowFps = 60;
    if (samples.length > 0) {
      let sum = 0; for (let i = 0; i < samples.length; i++) sum += samples[i];
      avgMs = sum / samples.length;
      const sorted = [...samples].sort((a, b) => a - b);
      p95Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
      const p99Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))];
      oneLowFps = p99Ms > 0 ? 1000 / p99Ms : 0;
    }
    const perfMem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    return {
      fps: avgMs > 0 ? Math.round(1000 / avgMs) : 0,
      frameTimeMs: Math.round(avgMs * 10) / 10,
      p95FrameTimeMs: Math.round(p95Ms * 10) / 10,
      onePercentLowFps: Math.round(oneLowFps),
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      jsHeapMb: perfMem ? Math.round((perfMem.usedJSHeapSize / (1024 * 1024)) * 10) / 10 : null,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resetEffects();
    if (this.playerAvatar) { this.scene.remove(this.playerAvatar.root); this.playerAvatar.dispose(); }
    if (this.showcaseRig) { this.scene.remove(this.showcaseRig.root); this.showcaseRig.dispose(); }
    if (this.showcaseKeyLight) { this.scene.remove(this.showcaseKeyLight); this.showcaseKeyLight.dispose(); this.showcaseKeyLight = null; }
    if (this.rescueVisual) { this.scene.remove(this.rescueVisual.root); this.rescueVisual.dispose(); }
    if (this.sceneEnvTarget) { this.sceneEnvTarget.dispose(); this.sceneEnvTarget = null; }
    this.arenaBuild.dispose();
    this.weaponView.dispose();
    disposeTextureBundle(this.textures);
    this.zoneRing.geometry.dispose();
    this.extractPad.geometry.dispose();
    this.auraRing.geometry.dispose();
    this.sharedTracerGeo.dispose();
    this.sharedParticleGeo.dispose();
    this.sharedPickupGeo.dispose();
    this.sharedWallGeo.dispose();
    this.sharedGrenadeGeo.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
