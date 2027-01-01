export interface Vec2 {
  x: number;
  z: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AABB {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  material: string;
}

export interface CoverDef {
  id: string;
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  material: string;
}

export interface WeaponDef {
  id: string;
  displayName: string;
  category: string;
  damage: number;
  headshotMultiplier: number;
  fireRateRpm: number;
  magazineSize: number;
  reserveAmmo: number;
  reloadSeconds: number;
  rangeMeters: number;
  hipSpreadDeg: number;
  adsSpreadDeg: number;
  moveSpreadPenaltyDeg: number;
  recoilPitchDeg: number;
  recoilYawMaxDeg: number;
  recoilRecoveryDegPerSec: number;
  adsFovDeg: number;
  damageFalloffStartM: number;
  damageFalloffEndM: number;
  minDamageRatio: number;
  autoFire: boolean;
}

export interface WeaponsConfig {
  schemaVersion: number;
  defaultWeaponId: string;
  weapons: Record<string, WeaponDef>;
}

export interface EnemyArchetypeDef {
  id: string;
  displayName: string;
  maxHp: number;
  moveSpeed: number;
  patrolSpeed: number;
  radius: number;
  height: number;
  eyeHeight: number;
  detectionRangeM: number;
  fovDeg: number;
  hearingRangeM: number;
  reactionLatencySec: number;
  damagePerShot: number;
  burstSize: number;
  shotIntervalSec: number;
  burstCooldownSec: number;
  spreadDeg: number;
  magazineSize: number;
  reloadSeconds: number;
  preferredRangeMinM: number;
  preferredRangeMaxM: number;
  retreatHpRatio: number;
  colorHex: string;
  visorHex: string;
}

export interface WaveDef {
  wave: number;
  enemies: string[];
}

export interface AiLodConfig {
  nearDistanceM: number;
  midDistanceM: number;
  nearTickSec: number;
  midTickSec: number;
  farTickSec: number;
  stuckDistanceThresholdM: number;
  stuckTimeoutSec: number;
}

export interface EnemiesConfig {
  schemaVersion: number;
  waves: WaveDef[];
  archetypes: Record<string, EnemyArchetypeDef>;
  aiLod: AiLodConfig;
}

export interface PlayerConfig {
  maxHp: number;
  maxArmor: number;
  armorAbsorbRatio: number;
  walkSpeed: number;
  sprintSpeed: number;
  crouchSpeed: number;
  adsSpeedFactor: number;
  jumpVelocity: number;
  gravity: number;
  radius: number;
  standHeight: number;
  crouchHeight: number;
  standEyeHeight: number;
  crouchEyeHeight: number;
  spawn: Vec3;
  spawnYawRad: number;
}

export interface ArenaConfig {
  schemaVersion: number;
  arenaId: string;
  displayName: string;
  halfWidthX: number;
  halfDepthZ: number;
  wallHeight: number;
  wallThickness: number;
  player: PlayerConfig;
  covers: CoverDef[];
  enemySpawns: Vec2[];
  patrolWaypoints: Vec2[];
  coverNodes: Vec2[];
}

export type GraphicsPresetId = 'low' | 'medium' | 'high';

export interface GraphicsPresetDef {
  id: GraphicsPresetId;
  label: string;
  targetFps: number;
  maxPixelRatio: number;
  enableShadows: boolean;
  shadowMapSize: number;
  antialias: boolean;
  fogFar: number;
  maxParticles: number;
  maxTracers: number;
  textureSize: number;
  enableContactShadow: boolean;
}

export interface GraphicsPresetsConfig {
  schemaVersion: number;
  presets: Record<GraphicsPresetId, GraphicsPresetDef>;
}

export interface UserSettings {
  lookSensitivity: number;
  adsSensitivityRatio: number;
  invertY: boolean;
  buttonScale: number;
  leftHanded: boolean;
  autoAimAssistStrength: number;
  hapticsEnabled: boolean;
  masterVolume: number;
  sfxVolume: number;
  muted: boolean;
  graphicsPreset: GraphicsPresetId;
}

export type GameStateId =
  | 'BOOT'
  | 'LOADING'
  | 'MENU'
  | 'PLAYING'
  | 'PAUSED'
  | 'VICTORY'
  | 'DEFEAT'
  | 'ERROR';

export type EnemyAIState =
  | 'PATROL'
  | 'INVESTIGATE'
  | 'ENGAGE'
  | 'TAKE_COVER'
  | 'RELOAD'
  | 'DEAD';

export interface InputFrame {
  moveX: number;
  moveZ: number;
  lookDeltaYaw: number;
  lookDeltaPitch: number;
  fireHeld: boolean;
  firePressed: boolean;
  adsHeld: boolean;
  reloadPressed: boolean;
  jumpPressed: boolean;
  crouchHeld: boolean;
  sprintHeld: boolean;
  switchWeaponPressed: boolean;
}

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  grounded: boolean;
  crouching: boolean;
  sprinting: boolean;
  ads: boolean;
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  recoilPitchOffset: number;
  recoilYawOffset: number;
  activeWeaponId: string;
  ammoInMag: Record<string, number>;
  reserveAmmo: Record<string, number>;
  fireCooldownSec: number;
  reloadRemainingSec: number;
  reloadDurationSec: number;
  damageFlashTimer: number;
  lastDamageSourceAngleRad: number | null;
  damageDirTimer: number;
  walkCyclePhase: number;
  moveMagnitude: number;
}

export interface EnemyEntity {
  id: number;
  archetypeId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  aiState: EnemyAIState;
  stateTimer: number;
  reactionTimer: number;
  aiTickAccum: number;
  ammoInMag: number;
  reloadTimer: number;
  burstRemaining: number;
  shotTimer: number;
  cooldownTimer: number;
  targetX: number;
  targetZ: number;
  lastKnownPlayerX: number | null;
  lastKnownPlayerZ: number | null;
  waypointIndex: number;
  stuckTimer: number;
  lastCheckX: number;
  lastCheckZ: number;
  hitFlashTimer: number;
  deathTimer: number;
  muzzleFlashTimer: number;
  seesPlayer: boolean;
}

export interface ShotEvent {
  shooter: 'player' | 'enemy';
  shooterId: number;
  origin: Vec3;
  end: Vec3;
  hitType: 'none' | 'world' | 'enemy_body' | 'enemy_head' | 'player';
  targetId: number | null;
  damage: number;
  hitNormal: Vec3 | null;
}

export interface MatchStats {
  wave: number;
  totalWaves: number;
  kills: number;
  shotsFired: number;
  shotsHit: number;
  headshots: number;
  damageDealt: number;
  damageTaken: number;
  elapsedSec: number;
  enemiesRemaining: number;
}

export interface SimEvent {
  type:
    | 'SHOT'
    | 'ENEMY_KILLED'
    | 'PLAYER_DAMAGED'
    | 'RELOAD_START'
    | 'RELOAD_COMPLETE'
    | 'WAVE_START'
    | 'WAVE_CLEAR'
    | 'VICTORY'
    | 'DEFEAT'
    | 'WEAPON_SWITCH';
  payload?: unknown;
}

export interface RayHitResult {
  hit: boolean;
  distance: number;
  point: Vec3;
  normal: Vec3;
  kind: 'world' | 'enemy_body' | 'enemy_head' | 'player';
  enemyId: number | null;
}

export interface PerformanceSnapshot {
  fps: number;
  frameTimeMs: number;
  p95FrameTimeMs: number;
  onePercentLowFps: number;
  drawCalls: number;
  triangles: number;
  jsHeapMb: number | null;
}
