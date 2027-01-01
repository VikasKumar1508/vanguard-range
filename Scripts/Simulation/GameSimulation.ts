import charactersData from '../../Data/characters.json';
import type {
  AABB,
  ArenaConfig,
  CharacterId,
  CharactersConfig,
  EmoteId,
  EnemiesConfig,
  EnemyEntity,
  HelicopterState,
  InputFrame,
  MatchStats,
  PickupEntity,
  PlayerState,
  ShotEvent,
  SimEvent,
  SquadAlly,
  TrainState,
  Vec3,
  VehicleState,
  WeaponsConfig,
} from '../Core/types';
import {
  buildArenaColliders,
  getGroundHeightAt,
  hasLineOfSight,
  raycastEnemyHit,
  raycastSphere,
  raycastWorld,
  resolveCircleXZ,
} from './ArenaCollision';
import { stepEnemyAI, type CombatTarget } from './EnemyAI';
import {
  completeReload,
  computeFalloffDamage,
  computeWeaponSpreadRad,
  getNextWeaponId,
  getWeaponDef,
  initPlayerAmmo,
  startReload,
} from './WeaponSystem';

const charactersConfig = charactersData as CharactersConfig;
const EMOTE_CYCLE: ReadonlyArray<EmoteId> = ['salute', 'victory', 'wave'];

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class GameSimulation {
  readonly arena: ArenaConfig;
  readonly weapons: WeaponsConfig;
  readonly enemiesConfig: EnemiesConfig;
  readonly colliders: AABB[];

  player: PlayerState;
  enemies: EnemyEntity[] = [];
  allies: SquadAlly[] = [];
  pickups: PickupEntity[] = [];
  train: TrainState;
  vehicle: VehicleState;
  helicopter: HelicopterState;
  stats: MatchStats;
  outcome: 'PLAYING' | 'VICTORY' | 'DEFEAT' = 'PLAYING';
  recentShotHeardTimer = 0;

  private squadMode: boolean;
  private characterId: CharacterId;
  private nextEnemyId = 1;
  private nextPickupId = 1;
  private emoteIndex = 0;
  private rng: () => number;
  private eventQueue: SimEvent[] = [];
  private waveClearDelayTimer = 0;

  constructor(
    arena: ArenaConfig,
    weapons: WeaponsConfig,
    enemiesConfig: EnemiesConfig,
    seed = 20270101,
    options?: { squadMode?: boolean; characterId?: CharacterId },
  ) {
    this.arena = arena;
    this.weapons = weapons;
    this.enemiesConfig = enemiesConfig;
    this.colliders = buildArenaColliders(arena);
    this.squadMode = options?.squadMode ?? false;
    this.characterId = options?.characterId ?? 'aura';
    this.rng = createSeededRng(seed);
    this.player = this.createInitialPlayer();
    this.train = this.createInitialTrain();
    this.vehicle = this.createInitialVehicle();
    this.helicopter = this.createInitialHelicopter();
    this.stats = this.createInitialStats();
    this.spawnInitialSquad();
    this.spawnWave(1);
  }

  setModeOptions(squadMode: boolean, characterId: CharacterId): void {
    this.squadMode = squadMode;
    this.characterId = characterId;
    this.player.characterId = characterId;
  }

  private createInitialPlayer(): PlayerState {
    const p = this.arena.player;
    const { ammoInMag, reserveAmmo } = initPlayerAmmo(this.weapons);
    return {
      x: p.spawn.x,
      y: p.spawn.y,
      z: p.spawn.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: p.spawnYawRad,
      pitch: 0,
      grounded: true,
      crouching: false,
      sprinting: false,
      ads: false,
      hp: p.maxHp,
      maxHp: p.maxHp,
      armor: p.maxArmor,
      maxArmor: p.maxArmor,
      recoilPitchOffset: 0,
      recoilYawOffset: 0,
      activeWeaponId: this.weapons.defaultWeaponId,
      ammoInMag,
      reserveAmmo,
      fireCooldownSec: 0,
      reloadRemainingSec: 0,
      reloadDurationSec: 0,
      damageFlashTimer: 0,
      bloodOverlayIntensity: 0,
      lastDamageSourceAngleRad: null,
      damageDirTimer: 0,
      walkCyclePhase: 0,
      moveMagnitude: 0,
      footstepAccum: 0,
      characterId: this.characterId,
      skillActiveTimer: 0,
      skillCooldownTimer: 0,
      flipTimer: 0,
      flipDuration: 0.62,
      flipCooldownTimer: 0,
      emote: 'none',
      emoteTimer: 0,
      medkits: 2,
      healChannelTimer: 0,
      healChannelDuration: 1.5,
      reviveGraceTimer: 0,
      inVehicle: false,
    };
  }

  private createInitialTrain(): TrainState {
    return {
      z: -24,
      dir: 1,
      speed: this.arena.railLine.trainSpeed,
      stopTimer: 0,
      hornTriggered: false,
    };
  }

  private createInitialVehicle(): VehicleState {
    return {
      x: this.arena.vehicle.spawnX,
      z: this.arena.vehicle.spawnZ,
      yaw: this.arena.vehicle.spawnYawRad,
      speed: 0,
      occupied: false,
    };
  }

  private createInitialHelicopter(): HelicopterState {
    return {
      x: 20,
      y: 20,
      z: -20,
      yaw: 0,
      angle: 0,
      rotorAngle: 0,
    };
  }

  private createInitialStats(): MatchStats {
    return {
      wave: 1,
      totalWaves: this.enemiesConfig.waves.length,
      kills: 0,
      zombieKills: 0,
      shotsFired: 0,
      shotsHit: 0,
      headshots: 0,
      damageDealt: 0,
      damageTaken: 0,
      revivesUsed: 0,
      elapsedSec: 0,
      enemiesRemaining: 0,
    };
  }

  private spawnInitialSquad(): void {
    this.allies = [];
    if (!this.squadMode) return;
    const defs = [
      { callsign: 'VIPER', ox: -3.4, oz: 1.2 },
      { callsign: 'KESTREL', ox: 3.4, oz: 1.2 },
      { callsign: 'NOVA', ox: -2.2, oz: -2.4 },
    ];
    defs.forEach((d, idx) => {
      this.allies.push({
        id: 100 + idx,
        callsign: d.callsign,
        x: this.player.x + d.ox,
        y: 0,
        z: this.player.z + d.oz,
        yaw: 0,
        hp: 100,
        maxHp: 100,
        alive: true,
        fireCooldownSec: 0.5 + idx * 0.2,
        walkPhase: 0,
        muzzleFlashTimer: 0,
        hitFlashTimer: 0,
        formationOffsetX: d.ox,
        formationOffsetZ: d.oz,
      });
    });
  }

  reset(seed = 20270101, options?: { squadMode?: boolean; characterId?: CharacterId }): void {
    if (options) {
      this.squadMode = options.squadMode ?? this.squadMode;
      this.characterId = options.characterId ?? this.characterId;
    }
    this.rng = createSeededRng(seed);
    this.nextEnemyId = 1;
    this.nextPickupId = 1;
    this.emoteIndex = 0;
    this.enemies = [];
    this.pickups = [];
    this.eventQueue = [];
    this.waveClearDelayTimer = 0;
    this.recentShotHeardTimer = 0;
    this.outcome = 'PLAYING';
    this.player = this.createInitialPlayer();
    this.train = this.createInitialTrain();
    this.vehicle = this.createInitialVehicle();
    this.helicopter = this.createInitialHelicopter();
    this.stats = this.createInitialStats();
    this.spawnInitialSquad();
    this.spawnWave(1);
  }

  private spawnWave(waveNumber: number): void {
    const waveDef = this.enemiesConfig.waves.find((w) => w.wave === waveNumber);
    if (!waveDef) return;
    this.enemies = [];
    this.stats.wave = waveNumber;

    waveDef.enemies.forEach((archId, index) => {
      const arch = this.enemiesConfig.archetypes[archId];
      if (!arch) return;
      const spawn = this.arena.enemySpawns[index % this.arena.enemySpawns.length];
      const wpIndex = index % this.arena.patrolWaypoints.length;
      const wp = this.arena.patrolWaypoints[wpIndex];
      const entity: EnemyEntity = {
        id: this.nextEnemyId++,
        archetypeId: archId,
        x: spawn.x + (index >= this.arena.enemySpawns.length ? (index % 2 === 0 ? -1.4 : 1.4) : 0),
        y: 0,
        z: spawn.z,
        yaw: Math.PI,
        hp: arch.maxHp,
        maxHp: arch.maxHp,
        alive: true,
        aiState: 'PATROL',
        stateTimer: 0,
        reactionTimer: arch.reactionLatencySec,
        aiTickAccum: (index % 3) * 0.03,
        ammoInMag: arch.magazineSize,
        reloadTimer: 0,
        burstRemaining: 0,
        shotTimer: 0,
        cooldownTimer: 0.4 + index * 0.14,
        targetX: wp.x,
        targetZ: wp.z,
        lastKnownPlayerX: null,
        lastKnownPlayerZ: null,
        waypointIndex: wpIndex,
        stuckTimer: 0,
        lastCheckX: spawn.x,
        lastCheckZ: spawn.z,
        hitFlashTimer: 0,
        deathTimer: 0,
        muzzleFlashTimer: 0,
        seesPlayer: false,
        walkPhase: index * 0.9,
        attackSwingTimer: 0,
        bloodLevel: 0,
      };
      this.enemies.push(entity);
    });

    this.stats.enemiesRemaining = this.countAliveEnemies();
    this.eventQueue.push({
      type: 'WAVE_START',
      payload: { wave: waveNumber, label: waveDef.label ?? `WAVE ${waveNumber}` },
    });
  }

  countAliveEnemies(): number {
    let count = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].alive) count++;
    }
    return count;
  }

  getPlayerEyePosition(): Vec3 {
    if (this.player.inVehicle) {
      return { x: this.player.x, y: 2.05, z: this.player.z };
    }
    const eyeH = this.player.crouching
      ? this.arena.player.crouchEyeHeight
      : this.arena.player.standEyeHeight;
    return {
      x: this.player.x,
      y: this.player.y + eyeH,
      z: this.player.z,
    };
  }

  getPlayerAimDirection(spreadYaw = 0, spreadPitch = 0): Vec3 {
    const yaw = this.player.yaw + this.player.recoilYawOffset + spreadYaw;
    const pitch = this.player.pitch + this.player.recoilPitchOffset + spreadPitch;
    const cp = Math.cos(pitch);
    return {
      x: -Math.sin(yaw) * cp,
      y: Math.sin(pitch),
      z: -Math.cos(yaw) * cp,
    };
  }

  drainEvents(): SimEvent[] {
    if (this.eventQueue.length === 0) return [];
    const out = this.eventQueue;
    this.eventQueue = [];
    return out;
  }

  step(dt: number, input: InputFrame): SimEvent[] {
    if (this.outcome !== 'PLAYING') {
      return this.drainEvents();
    }

    this.stats.elapsedSec += dt;
    this.recentShotHeardTimer = Math.max(0, this.recentShotHeardTimer - dt);

    this.updateTrain(dt);
    this.updateHelicopter(dt);
    this.updatePlayer(dt, input);
    this.updatePickups(dt);
    this.updateSquadAllies(dt);
    this.updateEnemies(dt);
    this.checkMatchProgression(dt);

    return this.drainEvents();
  }

  private updateTrain(dt: number): void {
    const rail = this.arena.railLine;
    const tr = this.train;

    if (tr.stopTimer > 0) {
      tr.stopTimer -= dt;
      if (tr.stopTimer <= 0) {
        tr.hornTriggered = false;
      }
      return;
    }

    const prevZ = tr.z;
    tr.z += tr.dir * tr.speed * dt;

    // Horn when approaching central station zone
    if (!tr.hornTriggered && ((prevZ < 0 && tr.z >= -8 && tr.dir === 1) || (prevZ > 0 && tr.z <= 8 && tr.dir === -1))) {
      tr.hornTriggered = true;
      this.eventQueue.push({ type: 'TRAIN_HORN', payload: { z: tr.z } });
    }

    // Reverse at track ends with brief pause
    if (tr.z >= 29) {
      tr.z = 29;
      tr.dir = -1;
      tr.stopTimer = 2.6;
    } else if (tr.z <= -29) {
      tr.z = -29;
      tr.dir = 1;
      tr.stopTimer = 2.6;
    }

    // Push/knock anyone standing directly in the moving train path
    const halfW = rail.trainWidth * 0.55;
    const halfL = rail.trainLength * 0.52;
    if (
      !this.player.inVehicle &&
      Math.abs(this.player.x - rail.centerX) < halfW &&
      Math.abs(this.player.z - tr.z) < halfL
    ) {
      const pushSide = this.player.x >= rail.centerX ? 1 : -1;
      this.player.x = rail.centerX + pushSide * (halfW + 0.8);
      this.applyDamageToPlayer(12, rail.centerX, tr.z);
    }

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      if (Math.abs(enemy.x - rail.centerX) < halfW && Math.abs(enemy.z - tr.z) < halfL) {
        this.applyDamageToEnemy(enemy, 120, false);
      }
    }
  }

  private updateHelicopter(dt: number): void {
    const h = this.helicopter;
    h.angle += dt * 0.24;
    h.rotorAngle += dt * 26.0;
    const radius = 25;
    const nx = Math.cos(h.angle) * radius;
    const nz = Math.sin(h.angle) * radius;
    h.yaw = Math.atan2(-(nx - h.x), -(nz - h.z));
    h.x = nx;
    h.z = nz;
    h.y = 19.5 + Math.sin(h.angle * 2) * 1.1;
  }

  private updatePlayer(dt: number, input: InputFrame): void {
    const p = this.player;
    const cfg = this.arena.player;
    const charDef = charactersConfig.characters[p.characterId] ?? charactersConfig.characters.aura;

    // Timers
    p.skillActiveTimer = Math.max(0, p.skillActiveTimer - dt);
    p.skillCooldownTimer = Math.max(0, p.skillCooldownTimer - dt);
    p.flipCooldownTimer = Math.max(0, p.flipCooldownTimer - dt);
    p.reviveGraceTimer = Math.max(0, p.reviveGraceTimer - dt);
    p.damageFlashTimer = Math.max(0, p.damageFlashTimer - dt);
    p.damageDirTimer = Math.max(0, p.damageDirTimer - dt);
    p.bloodOverlayIntensity = Math.max(0, p.bloodOverlayIntensity - dt * 0.22);

    // Camera look
    p.yaw -= input.lookDeltaYaw;
    p.pitch = Math.max(-1.32, Math.min(1.32, p.pitch - input.lookDeltaPitch));

    // Vehicle enter / exit toggle
    if (input.vehicleTogglePressed) {
      if (p.inVehicle) {
        p.inVehicle = false;
        this.vehicle.occupied = false;
        p.x = this.vehicle.x + Math.cos(this.vehicle.yaw) * 2.1;
        p.z = this.vehicle.z - Math.sin(this.vehicle.yaw) * 2.1;
        p.y = 0;
        this.eventQueue.push({ type: 'VEHICLE_EXIT' });
      } else if (Math.hypot(p.x - this.vehicle.x, p.z - this.vehicle.z) <= 4.6) {
        p.inVehicle = true;
        p.emote = 'none';
        p.emoteTimer = 0;
        p.ads = false;
        this.vehicle.occupied = true;
        this.eventQueue.push({ type: 'VEHICLE_ENTER' });
      }
    }

    // Active Vehicle Driving physics
    if (p.inVehicle) {
      const vCfg = this.arena.vehicle;
      const v = this.vehicle;
      const throttle = input.moveZ;
      if (throttle > 0.05) {
        v.speed = Math.min(vCfg.maxSpeed, v.speed + vCfg.accel * throttle * dt);
      } else if (throttle < -0.05) {
        v.speed = Math.max(-vCfg.reverseSpeed, v.speed + vCfg.accel * throttle * dt);
      } else {
        v.speed *= Math.max(0, 1 - dt * 4.5);
      }

      if (Math.abs(v.speed) > 0.4) {
        const steerSign = v.speed >= 0 ? 1 : -1;
        v.yaw -= input.moveX * vCfg.turnRate * steerSign * dt;
      }

      const nextX = v.x - Math.sin(v.yaw) * v.speed * dt;
      const nextZ = v.z - Math.cos(v.yaw) * v.speed * dt;
      const res = resolveCircleXZ(
        nextX,
        0,
        nextZ,
        vCfg.width * 0.65,
        vCfg.height,
        this.colliders,
        this.arena.halfWidthX,
        this.arena.halfDepthZ,
      );
      if (res.collided) {
        v.speed *= 0.35;
      }
      v.x = res.x;
      v.z = res.z;
      p.x = v.x;
      p.y = 0;
      p.z = v.z;
      p.yaw = v.yaw;
      p.moveMagnitude = Math.min(1, Math.abs(v.speed) / vCfg.maxSpeed);

      // Ram zombies/enemies with armored SUV!
      if (Math.abs(v.speed) > 4.0) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          const d = Math.hypot(e.x - v.x, e.z - v.z);
          if (d < 2.2) {
            this.applyDamageToEnemy(e, 95, false);
            const nx = (e.x - v.x) / (d || 1);
            const nz = (e.z - v.z) / (d || 1);
            e.x += nx * 1.8;
            e.z += nz * 1.8;
          }
        }
      }
      return;
    }

    // Hero Skill activation (Aura Pulse / Overdrive)
    if (input.skillPressed && p.skillCooldownTimer <= 0) {
      p.skillActiveTimer = charDef.skillDurationSec;
      p.skillCooldownTimer = charDef.skillCooldownSec;
      this.eventQueue.push({
        type: 'SKILL_START',
        payload: { characterId: charDef.id, skillName: charDef.skillName },
      });
    }

    // Skill passive ticks (healing)
    if (p.skillActiveTimer > 0 && charDef.healPerSec > 0) {
      p.hp = Math.min(p.maxHp, p.hp + charDef.healPerSec * dt);
    }

    // Medkit / Heal channel
    if (input.medkitPressed && p.medkits > 0 && p.hp < p.maxHp && p.healChannelTimer <= 0) {
      p.healChannelTimer = p.healChannelDuration;
      p.ads = false;
      this.eventQueue.push({ type: 'MEDKIT_START' });
    }
    if (p.healChannelTimer > 0) {
      p.healChannelTimer -= dt;
      if (p.healChannelTimer <= 0 && p.medkits > 0) {
        p.medkits--;
        p.hp = Math.min(p.maxHp, p.hp + 55);
        p.bloodOverlayIntensity = Math.max(0, p.bloodOverlayIntensity - 0.6);
        this.eventQueue.push({ type: 'MEDKIT_COMPLETE', payload: { hp: p.hp, medkits: p.medkits } });
      }
    }

    // Emote activation (3rd person showcase; cancels on move/fire)
    if (input.emotePressed && p.flipTimer <= 0) {
      const nextEmote = EMOTE_CYCLE[this.emoteIndex % EMOTE_CYCLE.length];
      this.emoteIndex++;
      p.emote = nextEmote;
      p.emoteTimer = 2.6;
      p.ads = false;
      this.eventQueue.push({ type: 'EMOTE_START', payload: { emote: nextEmote } });
    }
    if (p.emoteTimer > 0) {
      p.emoteTimer -= dt;
      if (input.fireHeld || input.adsHeld || Math.hypot(input.moveX, input.moveZ) > 0.25) {
        p.emoteTimer = 0;
        p.emote = 'none';
      } else if (p.emoteTimer <= 0) {
        p.emote = 'none';
      }
    }

    // Backflip dodge action
    if (input.flipPressed && p.flipCooldownTimer <= 0 && p.grounded) {
      p.flipTimer = p.flipDuration;
      p.flipCooldownTimer = 3.0;
      p.vy = cfg.jumpVelocity * 1.15;
      p.grounded = false;
      p.emote = 'none';
      p.emoteTimer = 0;
      const sinY = Math.sin(p.yaw);
      const cosY = Math.cos(p.yaw);
      // Launch backward-and-slightly-strafe like an acrobatic combat backflip
      p.vx = sinY * 10.2 + input.moveX * cosY * 4.5;
      p.vz = cosY * 10.2 - input.moveX * sinY * 4.5;
      this.eventQueue.push({ type: 'FLIP_START' });
    }
    if (p.flipTimer > 0) {
      p.flipTimer = Math.max(0, p.flipTimer - dt);
    }

    // Weapon switch
    if (input.switchWeaponPressed) {
      const nextId = getNextWeaponId(this.weapons, p.activeWeaponId);
      if (nextId !== p.activeWeaponId) {
        p.activeWeaponId = nextId;
        p.reloadRemainingSec = 0;
        p.reloadDurationSec = 0;
        p.fireCooldownSec = 0.18;
        this.eventQueue.push({ type: 'WEAPON_SWITCH', payload: { weaponId: nextId } });
      }
    }

    const activeWeapon = getWeaponDef(this.weapons, p.activeWeaponId);
    const skillReloadMult = p.skillActiveTimer > 0 ? charDef.reloadBoost : 1.0;

    // Reload timer
    if (p.reloadRemainingSec > 0) {
      p.reloadRemainingSec -= dt * skillReloadMult;
      if (p.reloadRemainingSec <= 0) {
        completeReload(p, activeWeapon);
        this.eventQueue.push({ type: 'RELOAD_COMPLETE', payload: { weaponId: activeWeapon.id } });
      }
    } else if (input.reloadPressed) {
      if (startReload(p, activeWeapon)) {
        this.eventQueue.push({ type: 'RELOAD_START', payload: { weaponId: activeWeapon.id } });
      }
    }

    // Movement speed with skill boost
    p.crouching = input.crouchHeld && p.flipTimer <= 0;
    p.ads = input.adsHeld && p.reloadRemainingSec <= 0 && p.flipTimer <= 0 && p.emote === 'none';
    const moveMagRaw = Math.hypot(input.moveX, input.moveZ);
    const moveNorm = moveMagRaw > 1 ? 1 / moveMagRaw : 1;
    const mx = input.moveX * moveNorm;
    const mz = input.moveZ * moveNorm;
    p.moveMagnitude = Math.min(1, moveMagRaw);
    p.sprinting = input.sprintHeld && mz > 0.2 && !p.ads && !p.crouching && !input.fireHeld;

    const skillSpeedMult = p.skillActiveTimer > 0 ? charDef.speedBoost : 1.0;
    let speed = cfg.walkSpeed * skillSpeedMult;
    if (p.crouching) speed = cfg.crouchSpeed * skillSpeedMult;
    else if (p.sprinting) speed = cfg.sprintSpeed * skillSpeedMult;
    if (p.ads) speed *= cfg.adsSpeedFactor;

    const sinY = Math.sin(p.yaw);
    const cosY = Math.cos(p.yaw);
    if (p.flipTimer <= 0) {
      const wishVx = (mx * cosY - mz * sinY) * speed;
      const wishVz = (-mx * sinY - mz * cosY) * speed;
      const accel = p.grounded ? 16 : 6;
      const blend = Math.min(1, accel * dt);
      p.vx += (wishVx - p.vx) * blend;
      p.vz += (wishVz - p.vz) * blend;
    }

    if (input.jumpPressed && p.grounded && p.flipTimer <= 0) {
      p.vy = cfg.jumpVelocity;
      p.grounded = false;
      p.crouching = false;
    }
    p.vy -= cfg.gravity * dt;

    const height = p.crouching ? cfg.crouchHeight : cfg.standHeight;
    const nextXZ = resolveCircleXZ(
      p.x + p.vx * dt,
      p.y,
      p.z + p.vz * dt,
      cfg.radius,
      height,
      this.colliders,
      this.arena.halfWidthX,
      this.arena.halfDepthZ,
    );
    p.x = nextXZ.x;
    p.z = nextXZ.z;

    const groundY = getGroundHeightAt(p.x, p.z, cfg.radius, p.y, this.colliders);
    p.y += p.vy * dt;
    if (p.y <= groundY) {
      p.y = groundY;
      p.vy = 0;
      p.grounded = true;
    } else {
      p.grounded = false;
    }

    if (p.grounded && p.moveMagnitude > 0.12) {
      const strideRate = p.sprinting ? 12.5 : p.crouching ? 6 : 8.8;
      p.walkCyclePhase += dt * strideRate;
      p.footstepAccum += dt * (p.sprinting ? 3.2 : p.crouching ? 1.5 : 2.2);
      if (p.footstepAccum >= 1.0) {
        p.footstepAccum = 0;
        this.eventQueue.push({
          type: 'FOOTSTEP',
          payload: { sprinting: p.sprinting, onPlatform: p.x < -18 },
        });
      }
    }

    // Recoil recovery
    const recover = (activeWeapon.recoilRecoveryDegPerSec * Math.PI) / 180 * dt;
    if (p.recoilPitchOffset > 0) p.recoilPitchOffset = Math.max(0, p.recoilPitchOffset - recover);
    if (Math.abs(p.recoilYawOffset) > 0) {
      const sign = Math.sign(p.recoilYawOffset);
      p.recoilYawOffset -= sign * Math.min(Math.abs(p.recoilYawOffset), recover);
    }

    // Weapon firing
    p.fireCooldownSec = Math.max(0, p.fireCooldownSec - dt);
    const wantsFire = activeWeapon.autoFire ? input.fireHeld : input.firePressed;
    if (wantsFire && p.fireCooldownSec <= 0 && p.reloadRemainingSec <= 0 && p.flipTimer <= 0.15) {
      const currentAmmo = p.ammoInMag[activeWeapon.id] ?? 0;
      if (currentAmmo > 0) {
        this.firePlayerWeapon(activeWeapon.id);
      } else if (startReload(p, activeWeapon)) {
        this.eventQueue.push({ type: 'RELOAD_START', payload: { weaponId: activeWeapon.id } });
      }
    }
  }

  private firePlayerWeapon(weaponId: string): void {
    const p = this.player;
    const weapon = getWeaponDef(this.weapons, weaponId);
    const charDef = charactersConfig.characters[p.characterId] ?? charactersConfig.characters.aura;
    const skillRecoilMult = p.skillActiveTimer > 0 ? charDef.recoilFactor : 1.0;

    p.ammoInMag[weaponId] = Math.max(0, (p.ammoInMag[weaponId] ?? 0) - 1);
    p.fireCooldownSec = 60 / weapon.fireRateRpm;
    this.stats.shotsFired++;
    this.recentShotHeardTimer = 0.7;

    const pellets = Math.max(1, weapon.pellets || 1);
    const origin = this.getPlayerEyePosition();
    let anyHit = false;

    for (let k = 0; k < pellets; k++) {
      const spreadRad = computeWeaponSpreadRad(
        weapon,
        p.ads,
        p.moveMagnitude,
        (Math.abs(p.recoilPitchOffset) * 180) / Math.PI,
      );
      const spreadYaw = (this.rng() - 0.5) * 2 * spreadRad;
      const spreadPitch = (this.rng() - 0.5) * 2 * spreadRad;
      const dir = this.getPlayerAimDirection(spreadYaw, spreadPitch);

      const worldHit = raycastWorld(origin, dir, weapon.rangeMeters, this.colliders);
      let bestDist = worldHit.distance;
      let hitType: ShotEvent['hitType'] = worldHit.hit ? 'world' : 'none';
      let targetEnemy: EnemyEntity | null = null;
      let hitPoint: Vec3 = worldHit.point;
      let hitNormal: Vec3 | null = worldHit.hit ? worldHit.normal : null;

      for (let i = 0; i < this.enemies.length; i++) {
        const enemy = this.enemies[i];
        if (!enemy.alive) continue;
        const arch = this.enemiesConfig.archetypes[enemy.archetypeId];
        if (!arch) continue;
        const enemyHit = raycastEnemyHit(origin, dir, bestDist, enemy, arch.radius, arch.height);
        if (enemyHit && enemyHit.distance < bestDist) {
          bestDist = enemyHit.distance;
          targetEnemy = enemy;
          hitType = enemyHit.isHead ? 'enemy_head' : 'enemy_body';
          hitPoint = {
            x: origin.x + dir.x * bestDist,
            y: origin.y + dir.y * bestDist,
            z: origin.z + dir.z * bestDist,
          };
          hitNormal = enemyHit.normal;
        }
      }

      let damageDealt = 0;
      let isZombieHit = false;
      if (targetEnemy) {
        const arch = this.enemiesConfig.archetypes[targetEnemy.archetypeId];
        isZombieHit = arch?.kind === 'zombie';
        const isHead = hitType === 'enemy_head';
        damageDealt = computeFalloffDamage(weapon, bestDist, isHead);
        this.applyDamageToEnemy(targetEnemy, damageDealt, isHead);
        anyHit = true;
        if (isHead) this.stats.headshots++;
        this.stats.damageDealt += damageDealt;
      }

      this.eventQueue.push({
        type: 'SHOT',
        payload: {
          shooter: 'player',
          shooterId: 0,
          weaponId,
          origin,
          end: hitPoint,
          hitType,
          targetId: targetEnemy?.id ?? null,
          damage: damageDealt,
          hitNormal,
          isZombieHit,
        } satisfies ShotEvent,
      });
    }

    if (anyHit) this.stats.shotsHit++;

    const kickPitch = (weapon.recoilPitchDeg * Math.PI) / 180 * (p.ads ? 0.72 : 1.0) * skillRecoilMult;
    const kickYaw = ((this.rng() - 0.5) * 2 * weapon.recoilYawMaxDeg * Math.PI) / 180 * skillRecoilMult;
    p.recoilPitchOffset = Math.min(0.2, p.recoilPitchOffset + kickPitch);
    p.recoilYawOffset = Math.max(-0.09, Math.min(0.09, p.recoilYawOffset + kickYaw));

    if ((p.ammoInMag[weaponId] ?? 0) === 0 && (p.reserveAmmo[weaponId] ?? 0) > 0) {
      if (startReload(p, weapon)) {
        this.eventQueue.push({ type: 'RELOAD_START', payload: { weaponId } });
      }
    }
  }

  private applyDamageToEnemy(enemy: EnemyEntity, damage: number, isHead: boolean): void {
    if (!enemy.alive) return;
    enemy.hp -= damage;
    enemy.hitFlashTimer = 0.14;
    enemy.bloodLevel = Math.min(1, enemy.bloodLevel + 0.35);
    enemy.lastKnownPlayerX = this.player.x;
    enemy.lastKnownPlayerZ = this.player.z;
    if (enemy.aiState === 'PATROL' || enemy.aiState === 'INVESTIGATE') {
      enemy.aiState = 'ENGAGE';
      enemy.reactionTimer = Math.min(enemy.reactionTimer, 0.22);
      enemy.stateTimer = 0;
    }

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.alive = false;
      enemy.aiState = 'DEAD';
      enemy.deathTimer = 0;
      this.stats.kills++;
      const arch = this.enemiesConfig.archetypes[enemy.archetypeId];
      if (arch?.kind === 'zombie') this.stats.zombieKills++;
      this.stats.enemiesRemaining = this.countAliveEnemies();

      // Drop medkit or ammo pickup (35% chance or guaranteed from boss)
      if (arch?.kind === 'boss' || this.rng() < 0.38) {
        this.pickups.push({
          id: this.nextPickupId++,
          kind: this.rng() < 0.6 ? 'medkit' : 'ammo',
          x: enemy.x,
          z: enemy.z,
          active: true,
          bobPhase: 0,
        });
      }

      this.eventQueue.push({
        type: 'ENEMY_KILLED',
        payload: {
          enemyId: enemy.id,
          archetypeId: enemy.archetypeId,
          headshot: isHead,
          isZombie: arch?.kind === 'zombie',
        },
      });
    }
  }

  private applyDamageToPlayer(damage: number, sourceX: number, sourceZ: number): void {
    const p = this.player;
    if (p.hp <= 0 || this.outcome !== 'PLAYING' || p.reviveGraceTimer > 0) return;

    // Backflip grants brief dodge mitigation against melee/shots
    const finalDmg = p.flipTimer > 0.2 ? Math.max(1, Math.round(damage * 0.35)) : damage;
    const armorAbsorb = p.inVehicle
      ? Math.round(finalDmg * 0.7)
      : Math.min(p.armor, Math.round(finalDmg * this.arena.player.armorAbsorbRatio));
    if (!p.inVehicle) p.armor -= armorAbsorb;
    const hpDamage = Math.max(1, finalDmg - armorAbsorb);
    p.hp = Math.max(0, p.hp - hpDamage);
    this.stats.damageTaken += hpDamage;

    p.damageFlashTimer = 0.3;
    p.damageDirTimer = 0.9;
    p.bloodOverlayIntensity = Math.min(1, p.bloodOverlayIntensity + 0.42);
    const dx = sourceX - p.x;
    const dz = sourceZ - p.z;
    const worldAngle = Math.atan2(-dx, -dz);
    p.lastDamageSourceAngleRad = p.yaw - worldAngle;

    this.eventQueue.push({
      type: 'PLAYER_DAMAGED',
      payload: { damage: hpDamage, armorAbsorbed: armorAbsorb, hpRemaining: p.hp },
    });

    if (p.hp <= 0) {
      // Automatic SELF-REVIVE if player holds a Revive/Med Kit!
      if (p.medkits > 0) {
        p.medkits--;
        p.hp = 45;
        p.reviveGraceTimer = 2.2;
        p.bloodOverlayIntensity = 0.45;
        this.stats.revivesUsed++;
        this.eventQueue.push({
          type: 'PLAYER_REVIVED',
          payload: { hp: p.hp, medkitsLeft: p.medkits },
        });
      } else {
        this.outcome = 'DEFEAT';
        this.eventQueue.push({ type: 'DEFEAT', payload: { stats: { ...this.stats } } });
      }
    }
  }

  private updatePickups(dt: number): void {
    for (const pk of this.pickups) {
      if (!pk.active) continue;
      pk.bobPhase += dt * 3.0;
      if (Math.hypot(this.player.x - pk.x, this.player.z - pk.z) < 1.9) {
        pk.active = false;
        if (pk.kind === 'medkit') {
          this.player.medkits = Math.min(5, this.player.medkits + 1);
        } else {
          for (const [id, def] of Object.entries(this.weapons.weapons)) {
            this.player.reserveAmmo[id] = (this.player.reserveAmmo[id] ?? 0) + def.magazineSize;
          }
        }
        this.eventQueue.push({ type: 'PICKUP', payload: { kind: pk.kind } });
      }
    }
  }

  private updateSquadAllies(dt: number): void {
    const cosY = Math.cos(this.player.yaw);
    const sinY = Math.sin(this.player.yaw);

    for (const ally of this.allies) {
      if (!ally.alive) continue;
      ally.muzzleFlashTimer = Math.max(0, ally.muzzleFlashTimer - dt);
      ally.hitFlashTimer = Math.max(0, ally.hitFlashTimer - dt);
      ally.fireCooldownSec = Math.max(0, ally.fireCooldownSec - dt);

      // Follow formation around player
      const goalX = this.player.x + ally.formationOffsetX * cosY - ally.formationOffsetZ * sinY;
      const goalZ = this.player.z + ally.formationOffsetX * sinY + ally.formationOffsetZ * cosY;
      const dx = goalX - ally.x;
      const dz = goalZ - ally.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1.2) {
        const speed = Math.min(6.4, 2.5 + dist * 0.7);
        const res = resolveCircleXZ(
          ally.x + (dx / dist) * speed * dt,
          0,
          ally.z + (dz / dist) * speed * dt,
          0.42,
          1.78,
          this.colliders,
          this.arena.halfWidthX,
          this.arena.halfDepthZ,
        );
        ally.x = res.x;
        ally.z = res.z;
        ally.walkPhase += dt * speed * 2.0;
      }

      // Engage closest visible enemy
      let closest: EnemyEntity | null = null;
      let bestDist = 30;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const ed = Math.hypot(e.x - ally.x, e.z - ally.z);
        if (ed < bestDist) {
          if (hasLineOfSight({ x: ally.x, y: 1.5, z: ally.z }, { x: e.x, y: 1.3, z: e.z }, this.colliders)) {
            bestDist = ed;
            closest = e;
          }
        }
      }

      if (closest) {
        ally.yaw = Math.atan2(-(closest.x - ally.x), -(closest.z - ally.z));
        if (ally.fireCooldownSec <= 0) {
          ally.fireCooldownSec = 0.72 + this.rng() * 0.35;
          ally.muzzleFlashTimer = 0.08;
          const hitRoll = this.rng() < 0.62;
          const end: Vec3 = { x: closest.x, y: closest.y + 1.15, z: closest.z };
          if (hitRoll) this.applyDamageToEnemy(closest, 11, false);
          this.eventQueue.push({
            type: 'SHOT',
            payload: {
              shooter: 'ally',
              shooterId: ally.id,
              origin: { x: ally.x, y: 1.45, z: ally.z },
              end,
              hitType: hitRoll ? 'enemy_body' : 'none',
              targetId: hitRoll ? closest.id : null,
              damage: hitRoll ? 11 : 0,
              hitNormal: null,
            } satisfies ShotEvent,
          });
        }
      } else {
        ally.yaw = this.player.yaw;
      }
    }
  }

  private pickEnemyTarget(enemy: EnemyEntity): CombatTarget {
    let best: CombatTarget = {
      isPlayer: true,
      id: 0,
      x: this.player.x,
      y: this.player.y,
      z: this.player.z,
      eyeHeight: this.player.crouching ? this.arena.player.crouchEyeHeight : this.arena.player.standEyeHeight,
    };
    let bestDist = Math.hypot(this.player.x - enemy.x, this.player.z - enemy.z);

    for (const ally of this.allies) {
      if (!ally.alive) continue;
      const d = Math.hypot(ally.x - enemy.x, ally.z - enemy.z);
      if (d < bestDist * 0.85) {
        bestDist = d;
        best = { isPlayer: false, id: ally.id, x: ally.x, y: 0, z: ally.z, eyeHeight: 1.55 };
      }
    }
    return best;
  }

  private updateEnemies(dt: number): void {
    const heard = this.recentShotHeardTimer > 0;
    const playerCfg = this.arena.player;

    for (let i = 0; i < this.enemies.length; i++) {
      const enemy = this.enemies[i];
      const target = this.pickEnemyTarget(enemy);
      stepEnemyAI(
        enemy,
        dt,
        this.player,
        target,
        this.arena,
        this.enemiesConfig,
        this.colliders,
        this.rng,
        (req) => {
          if (req.isMelee) {
            if (target.isPlayer) {
              this.applyDamageToPlayer(req.archetype.damagePerShot, req.enemy.x, req.enemy.z);
            } else {
              const ally = this.allies.find((a) => a.id === target.id);
              if (ally && ally.alive) {
                ally.hp = Math.max(0, ally.hp - req.archetype.damagePerShot * 0.6);
                ally.hitFlashTimer = 0.2;
                if (ally.hp <= 0) ally.alive = false;
              }
            }
            return;
          }

          const worldHit = raycastWorld(req.origin, req.aimDir, 68, this.colliders);
          if (target.isPlayer) {
            const pCenterY = this.player.y + (this.player.crouching ? playerCfg.crouchHeight * 0.55 : playerCfg.standHeight * 0.55);
            const playerHitT = raycastSphere(req.origin, req.aimDir, worldHit.distance, this.player.x, pCenterY, this.player.z, playerCfg.radius * 1.15);
            const didHit = playerHitT !== null;
            const endPoint: Vec3 = didHit
              ? {
                  x: req.origin.x + req.aimDir.x * playerHitT,
                  y: req.origin.y + req.aimDir.y * playerHitT,
                  z: req.origin.z + req.aimDir.z * playerHitT,
                }
              : worldHit.point;
            if (didHit) this.applyDamageToPlayer(req.archetype.damagePerShot, req.enemy.x, req.enemy.z);
            this.eventQueue.push({
              type: 'SHOT',
              payload: {
                shooter: 'enemy',
                shooterId: req.enemy.id,
                origin: req.origin,
                end: endPoint,
                hitType: didHit ? 'player' : worldHit.hit ? 'world' : 'none',
                targetId: didHit ? 0 : null,
                damage: didHit ? req.archetype.damagePerShot : 0,
                hitNormal: didHit ? null : worldHit.hit ? worldHit.normal : null,
              } satisfies ShotEvent,
            });
          } else {
            const ally = this.allies.find((a) => a.id === target.id);
            if (ally && ally.alive && this.rng() < 0.35) {
              ally.hp = Math.max(0, ally.hp - req.archetype.damagePerShot * 0.5);
              ally.hitFlashTimer = 0.2;
              if (ally.hp <= 0) ally.alive = false;
            }
            this.eventQueue.push({
              type: 'SHOT',
              payload: {
                shooter: 'enemy',
                shooterId: req.enemy.id,
                origin: req.origin,
                end: worldHit.point,
                hitType: worldHit.hit ? 'world' : 'none',
                targetId: null,
                damage: 0,
                hitNormal: worldHit.hit ? worldHit.normal : null,
              } satisfies ShotEvent,
            });
          }
        },
        (e) => {
          this.eventQueue.push({ type: 'ZOMBIE_SNARL', payload: { enemyId: e.id } });
        },
        heard,
      );
    }
  }

  private checkMatchProgression(dt: number): void {
    if (this.outcome !== 'PLAYING') return;
    const alive = this.countAliveEnemies();
    this.stats.enemiesRemaining = alive;

    if (alive === 0) {
      if (this.stats.wave >= this.stats.totalWaves) {
        this.outcome = 'VICTORY';
        this.eventQueue.push({ type: 'VICTORY', payload: { stats: { ...this.stats } } });
      } else {
        if (this.waveClearDelayTimer <= 0) {
          this.eventQueue.push({ type: 'WAVE_CLEAR', payload: { wave: this.stats.wave } });
          this.waveClearDelayTimer = 2.0;
        } else {
          this.waveClearDelayTimer -= dt;
          if (this.waveClearDelayTimer <= 0) {
            this.spawnWave(this.stats.wave + 1);
          }
        }
      }
    }
  }

  getAimAssistTargetOffset(): { yawOffset: number; pitchOffset: number } | null {
    const eye = this.getPlayerEyePosition();
    const fwd = this.getPlayerAimDirection();
    let bestDot = Math.cos((7.5 * Math.PI) / 180);
    let bestOffset: { yawOffset: number; pitchOffset: number } | null = null;

    for (const enemy of this.enemies) {
      if (!enemy.alive || !enemy.seesPlayer) continue;
      const arch = this.enemiesConfig.archetypes[enemy.archetypeId];
      if (!arch) continue;
      const tx = enemy.x - eye.x;
      const ty = enemy.y + arch.height * 0.65 - eye.y;
      const tz = enemy.z - eye.z;
      const dist = Math.hypot(tx, ty, tz);
      if (dist < 1 || dist > 42) continue;
      const nx = tx / dist;
      const ny = ty / dist;
      const nz = tz / dist;
      const dot = nx * fwd.x + ny * fwd.y + nz * fwd.z;
      if (dot > bestDot) {
        bestDot = dot;
        const targetYaw = Math.atan2(-nx, -nz);
        const targetPitch = Math.asin(Math.max(-1, Math.min(1, ny)));
        let dy = targetYaw - this.player.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        bestOffset = { yawOffset: dy, pitchOffset: targetPitch - this.player.pitch };
      }
    }
    return bestOffset;
  }
}
