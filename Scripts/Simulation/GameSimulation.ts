import type {
  AABB,
  ArenaConfig,
  EnemiesConfig,
  EnemyEntity,
  InputFrame,
  MatchStats,
  PlayerState,
  ShotEvent,
  SimEvent,
  Vec3,
  WeaponsConfig,
} from '../Core/types';
import {
  buildArenaColliders,
  getGroundHeightAt,
  raycastEnemyHit,
  raycastSphere,
  raycastWorld,
  resolveCircleXZ,
} from './ArenaCollision';
import { stepEnemyAI } from './EnemyAI';
import {
  completeReload,
  computeFalloffDamage,
  computeWeaponSpreadRad,
  getNextWeaponId,
  getWeaponDef,
  initPlayerAmmo,
  startReload,
} from './WeaponSystem';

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
  stats: MatchStats;
  outcome: 'PLAYING' | 'VICTORY' | 'DEFEAT' = 'PLAYING';
  recentShotHeardTimer = 0;

  private nextEnemyId = 1;
  private rng: () => number;
  private eventQueue: SimEvent[] = [];
  private waveClearDelayTimer = 0;

  constructor(
    arena: ArenaConfig,
    weapons: WeaponsConfig,
    enemiesConfig: EnemiesConfig,
    seed = 20270101,
  ) {
    this.arena = arena;
    this.weapons = weapons;
    this.enemiesConfig = enemiesConfig;
    this.colliders = buildArenaColliders(arena);
    this.rng = createSeededRng(seed);
    this.player = this.createInitialPlayer();
    this.stats = this.createInitialStats();
    this.spawnWave(1);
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
      lastDamageSourceAngleRad: null,
      damageDirTimer: 0,
      walkCyclePhase: 0,
      moveMagnitude: 0,
    };
  }

  private createInitialStats(): MatchStats {
    return {
      wave: 1,
      totalWaves: this.enemiesConfig.waves.length,
      kills: 0,
      shotsFired: 0,
      shotsHit: 0,
      headshots: 0,
      damageDealt: 0,
      damageTaken: 0,
      elapsedSec: 0,
      enemiesRemaining: 0,
    };
  }

  reset(seed = 20270101): void {
    this.rng = createSeededRng(seed);
    this.nextEnemyId = 1;
    this.enemies = [];
    this.eventQueue = [];
    this.waveClearDelayTimer = 0;
    this.recentShotHeardTimer = 0;
    this.outcome = 'PLAYING';
    this.player = this.createInitialPlayer();
    this.stats = this.createInitialStats();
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
        x: spawn.x,
        y: 0,
        z: spawn.z,
        yaw: Math.PI, // Facing +Z toward player spawn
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
        cooldownTimer: 0.4 + index * 0.15,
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
      };
      this.enemies.push(entity);
    });

    this.stats.enemiesRemaining = this.countAliveEnemies();
    this.eventQueue.push({ type: 'WAVE_START', payload: { wave: waveNumber } });
  }

  countAliveEnemies(): number {
    let count = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      if (this.enemies[i].alive) count++;
    }
    return count;
  }

  getPlayerEyePosition(): Vec3 {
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

    this.updatePlayer(dt, input);
    this.updateEnemies(dt);
    this.checkMatchProgression(dt);

    return this.drainEvents();
  }

  private updatePlayer(dt: number, input: InputFrame): void {
    const p = this.player;
    const cfg = this.arena.player;
    const weapon = getWeaponDef(this.weapons, p.activeWeaponId);

    // Camera look (clamp pitch strictly away from gimbal lock)
    p.yaw -= input.lookDeltaYaw;
    p.pitch = Math.max(-1.32, Math.min(1.32, p.pitch - input.lookDeltaPitch));

    // Weapon switch (cancels reload)
    if (input.switchWeaponPressed) {
      const nextId = getNextWeaponId(this.weapons, p.activeWeaponId);
      if (nextId !== p.activeWeaponId) {
        p.activeWeaponId = nextId;
        p.reloadRemainingSec = 0;
        p.reloadDurationSec = 0;
        p.fireCooldownSec = 0.2;
        this.eventQueue.push({ type: 'WEAPON_SWITCH', payload: { weaponId: nextId } });
      }
    }

    const activeWeapon = getWeaponDef(this.weapons, p.activeWeaponId);

    // Reload timer
    if (p.reloadRemainingSec > 0) {
      p.reloadRemainingSec -= dt;
      if (p.reloadRemainingSec <= 0) {
        completeReload(p, activeWeapon);
        this.eventQueue.push({ type: 'RELOAD_COMPLETE', payload: { weaponId: activeWeapon.id } });
      }
    } else if (input.reloadPressed) {
      if (startReload(p, activeWeapon)) {
        this.eventQueue.push({ type: 'RELOAD_START', payload: { weaponId: activeWeapon.id } });
      }
    }

    // Crouch / ADS / Sprint rules
    p.crouching = input.crouchHeld;
    p.ads = input.adsHeld && p.reloadRemainingSec <= 0;
    const moveMagRaw = Math.hypot(input.moveX, input.moveZ);
    const moveNorm = moveMagRaw > 1 ? 1 / moveMagRaw : 1;
    const mx = input.moveX * moveNorm;
    const mz = input.moveZ * moveNorm;
    p.moveMagnitude = Math.min(1, moveMagRaw);
    p.sprinting = input.sprintHeld && mz > 0.2 && !p.ads && !p.crouching && !input.fireHeld;

    let speed = cfg.walkSpeed;
    if (p.crouching) speed = cfg.crouchSpeed;
    else if (p.sprinting) speed = cfg.sprintSpeed;
    if (p.ads) speed *= cfg.adsSpeedFactor;

    // Move along yaw basis: forward = (-sin(yaw), -cos(yaw)), right = (cos(yaw), -sin(yaw))
    const sinY = Math.sin(p.yaw);
    const cosY = Math.cos(p.yaw);
    const wishVx = (mx * cosY - mz * sinY) * speed;
    const wishVz = (-mx * sinY - mz * cosY) * speed;

    // Ground/air velocity smoothing
    const accel = p.grounded ? 16 : 6;
    const blend = Math.min(1, accel * dt);
    p.vx += (wishVx - p.vx) * blend;
    p.vz += (wishVz - p.vz) * blend;

    // Jump & gravity
    if (input.jumpPressed && p.grounded) {
      p.vy = cfg.jumpVelocity;
      p.grounded = false;
      p.crouching = false;
    }
    p.vy -= cfg.gravity * dt;

    // Integrate XZ with collision pushout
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

    // Integrate Y with ground clamping
    const groundY = getGroundHeightAt(p.x, p.z, cfg.radius, p.y, this.colliders);
    p.y += p.vy * dt;
    if (p.y <= groundY) {
      p.y = groundY;
      p.vy = 0;
      p.grounded = true;
    } else {
      p.grounded = false;
    }

    if (p.grounded && p.moveMagnitude > 0.1) {
      p.walkCyclePhase += dt * (p.sprinting ? 12 : p.crouching ? 6 : 8.5);
    }

    // Recoil recovery
    const recover = (activeWeapon.recoilRecoveryDegPerSec * Math.PI) / 180 * dt;
    if (p.recoilPitchOffset > 0) {
      p.recoilPitchOffset = Math.max(0, p.recoilPitchOffset - recover);
    }
    if (Math.abs(p.recoilYawOffset) > 0) {
      const sign = Math.sign(p.recoilYawOffset);
      p.recoilYawOffset -= sign * Math.min(Math.abs(p.recoilYawOffset), recover);
    }

    // Damage feedback timers
    p.damageFlashTimer = Math.max(0, p.damageFlashTimer - dt);
    p.damageDirTimer = Math.max(0, p.damageDirTimer - dt);

    // Firing cooldown & trigger handling
    p.fireCooldownSec = Math.max(0, p.fireCooldownSec - dt);
    const wantsFire = activeWeapon.autoFire ? input.fireHeld : input.firePressed;
    if (wantsFire && p.fireCooldownSec <= 0 && p.reloadRemainingSec <= 0) {
      const currentAmmo = p.ammoInMag[activeWeapon.id] ?? 0;
      if (currentAmmo > 0) {
        this.firePlayerWeapon(activeWeapon.id);
      } else if (startReload(p, activeWeapon)) {
        this.eventQueue.push({ type: 'RELOAD_START', payload: { weaponId: activeWeapon.id } });
      }
    }

    // Suppress unused variable notice for initial weapon lookup if switched
    void weapon;
  }

  private firePlayerWeapon(weaponId: string): void {
    const p = this.player;
    const weapon = getWeaponDef(this.weapons, weaponId);
    p.ammoInMag[weaponId] = Math.max(0, (p.ammoInMag[weaponId] ?? 0) - 1);
    p.fireCooldownSec = 60 / weapon.fireRateRpm;
    this.stats.shotsFired++;
    this.recentShotHeardTimer = 0.6;

    const spreadRad = computeWeaponSpreadRad(
      weapon,
      p.ads,
      p.moveMagnitude,
      (Math.abs(p.recoilPitchOffset) * 180) / Math.PI,
    );
    const spreadYaw = (this.rng() - 0.5) * 2 * spreadRad;
    const spreadPitch = (this.rng() - 0.5) * 2 * spreadRad;
    const origin = this.getPlayerEyePosition();
    const dir = this.getPlayerAimDirection(spreadYaw, spreadPitch);

    // First sweep against world geometry (anti-tunneling)
    const worldHit = raycastWorld(origin, dir, weapon.rangeMeters, this.colliders);
    let bestDist = worldHit.distance;
    let hitType: ShotEvent['hitType'] = worldHit.hit ? 'world' : 'none';
    let targetEnemy: EnemyEntity | null = null;
    let hitPoint: Vec3 = worldHit.point;
    let hitNormal: Vec3 | null = worldHit.hit ? worldHit.normal : null;

    // Then sweep against active enemy hitboxes within world occlusion distance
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
    if (targetEnemy) {
      const isHead = hitType === 'enemy_head';
      damageDealt = computeFalloffDamage(weapon, bestDist, isHead);
      this.applyDamageToEnemy(targetEnemy, damageDealt, isHead);
      this.stats.shotsHit++;
      if (isHead) this.stats.headshots++;
      this.stats.damageDealt += damageDealt;
    }

    // Apply recoil kick
    const kickPitch = (weapon.recoilPitchDeg * Math.PI) / 180 * (p.ads ? 0.72 : 1.0);
    const kickYaw = ((this.rng() - 0.5) * 2 * weapon.recoilYawMaxDeg * Math.PI) / 180;
    p.recoilPitchOffset = Math.min(0.18, p.recoilPitchOffset + kickPitch);
    p.recoilYawOffset = Math.max(-0.08, Math.min(0.08, p.recoilYawOffset + kickYaw));

    const shotPayload: ShotEvent = {
      shooter: 'player',
      shooterId: 0,
      origin,
      end: hitPoint,
      hitType,
      targetId: targetEnemy?.id ?? null,
      damage: damageDealt,
      hitNormal,
    };
    this.eventQueue.push({ type: 'SHOT', payload: shotPayload });

    // Auto-reload when magazine empties if reserve remains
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
    enemy.lastKnownPlayerX = this.player.x;
    enemy.lastKnownPlayerZ = this.player.z;
    if (enemy.aiState === 'PATROL' || enemy.aiState === 'INVESTIGATE') {
      enemy.aiState = 'ENGAGE';
      enemy.reactionTimer = Math.min(enemy.reactionTimer, 0.25);
      enemy.stateTimer = 0;
    }

    if (enemy.hp <= 0) {
      enemy.hp = 0;
      enemy.alive = false;
      enemy.aiState = 'DEAD';
      enemy.deathTimer = 0;
      this.stats.kills++;
      this.stats.enemiesRemaining = this.countAliveEnemies();
      this.eventQueue.push({
        type: 'ENEMY_KILLED',
        payload: { enemyId: enemy.id, archetypeId: enemy.archetypeId, headshot: isHead },
      });
    }
  }

  private applyDamageToPlayer(damage: number, sourceX: number, sourceZ: number): void {
    const p = this.player;
    if (p.hp <= 0 || this.outcome !== 'PLAYING') return;

    const armorAbsorb = Math.min(
      p.armor,
      Math.round(damage * this.arena.player.armorAbsorbRatio),
    );
    p.armor -= armorAbsorb;
    const hpDamage = Math.max(1, damage - armorAbsorb);
    p.hp = Math.max(0, p.hp - hpDamage);
    this.stats.damageTaken += hpDamage;

    p.damageFlashTimer = 0.28;
    p.damageDirTimer = 0.85;
    // Relative angle from player forward to attacker for directional damage arc
    const dx = sourceX - p.x;
    const dz = sourceZ - p.z;
    const worldAngle = Math.atan2(-dx, -dz);
    p.lastDamageSourceAngleRad = p.yaw - worldAngle;

    this.eventQueue.push({
      type: 'PLAYER_DAMAGED',
      payload: { damage: hpDamage, armorAbsorbed: armorAbsorb, hpRemaining: p.hp },
    });

    if (p.hp <= 0) {
      this.outcome = 'DEFEAT';
      this.eventQueue.push({ type: 'DEFEAT', payload: { stats: { ...this.stats } } });
    }
  }

  private updateEnemies(dt: number): void {
    const heard = this.recentShotHeardTimer > 0;
    const playerCfg = this.arena.player;
    const playerCenterY =
      this.player.y + (this.player.crouching ? playerCfg.crouchHeight * 0.55 : playerCfg.standHeight * 0.55);

    for (let i = 0; i < this.enemies.length; i++) {
      const enemy = this.enemies[i];
      stepEnemyAI(
        enemy,
        dt,
        this.player,
        this.arena,
        this.enemiesConfig,
        this.colliders,
        this.rng,
        (req) => {
          const worldHit = raycastWorld(req.origin, req.aimDir, 65, this.colliders);
          const playerHitT = raycastSphere(
            req.origin,
            req.aimDir,
            worldHit.distance,
            this.player.x,
            playerCenterY,
            this.player.z,
            playerCfg.radius * 1.15,
          );

          const didHitPlayer = playerHitT !== null;
          const endPoint: Vec3 = didHitPlayer
            ? {
                x: req.origin.x + req.aimDir.x * playerHitT,
                y: req.origin.y + req.aimDir.y * playerHitT,
                z: req.origin.z + req.aimDir.z * playerHitT,
              }
            : worldHit.point;

          if (didHitPlayer) {
            this.applyDamageToPlayer(req.archetype.damagePerShot, req.enemy.x, req.enemy.z);
          }

          this.eventQueue.push({
            type: 'SHOT',
            payload: {
              shooter: 'enemy',
              shooterId: req.enemy.id,
              origin: req.origin,
              end: endPoint,
              hitType: didHitPlayer ? 'player' : worldHit.hit ? 'world' : 'none',
              targetId: didHitPlayer ? 0 : null,
              damage: didHitPlayer ? req.archetype.damagePerShot : 0,
              hitNormal: didHitPlayer ? null : worldHit.hit ? worldHit.normal : null,
            } satisfies ShotEvent,
          });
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
          this.waveClearDelayTimer = 1.6;
        } else {
          this.waveClearDelayTimer -= dt;
          if (this.waveClearDelayTimer <= 0) {
            this.spawnWave(this.stats.wave + 1);
          }
        }
      }
    }
  }

  /**
   * Optional gentle aim-assist magnetism helper for mobile touch players.
   * Returns adjusted deltaYaw/deltaPitch toward closest visible enemy near crosshair.
   */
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
      if (dist < 1 || dist > 38) continue;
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
        bestOffset = {
          yawOffset: dy,
          pitchOffset: targetPitch - this.player.pitch,
        };
      }
    }
    return bestOffset;
  }
}
