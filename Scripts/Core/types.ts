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

export type CharacterId = 'aura' | 'blitz' | 'iron' | 'shade';
export type AtmosphereId = 'day' | 'dusk';
export type MapId = 'mumbai_rail' | 'agra_monument' | 'frost_valley';
export type GameModeId = 'br' | 'clash' | 'rescue' | 'training';
export type DifficultyId = 'easy' | 'moderate' | 'hard' | 'tough' | 'extreme';
export type EmoteId = 'none' | 'salute' | 'victory' | 'wave';
export type EnemyKind = 'human' | 'zombie' | 'boss';

export interface CharacterDef {
  id: CharacterId;
  displayName: string;
  gender: 'm' | 'f';
  build: number;
  heightScale: number;
  role: string;
  skillName: string;
  skillDesc: string;
  skillDurationSec: number;
  skillCooldownSec: number;
  healPerSec: number;
  speedBoost: number;
  reloadBoost: number;
  recoilFactor: number;
  armorColor: string;
  accentColor: string;
  skinColor: string;
  hairColor: string;
  auraColor: string;
}

export interface CharactersConfig {
  schemaVersion: number;
  defaultCharacterId: CharacterId;
  characters: Record<CharacterId, CharacterDef>;
}

export interface WeaponDef {
  id: string;
  displayName: string;
  category: string;
  damage: number;
  pellets: number;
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
  kind: EnemyKind;
  isMelee: boolean;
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
  meleeRangeM: number;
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
  skinHex: string;
}

export interface WaveDef {
  wave: number;
  label?: string;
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

export interface RailLineConfig {
  centerX: number;
  halfWidth: number;
  trainLength: number;
  trainWidth: number;
  trainHeight: number;
  trainSpeed: number;
  stationNorthZ: number;
  stationSouthZ: number;
}

export interface VehicleConfig {
  spawnX: number;
  spawnZ: number;
  spawnYawRad: number;
  width: number;
  length: number;
  height: number;
  maxSpeed: number;
  reverseSpeed: number;
  accel: number;
  turnRate: number;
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
  railLine: RailLineConfig;
  vehicle: VehicleConfig;
  player: PlayerConfig;
  covers: CoverDef[];
  enemySpawns: Vec2[];
  patrolWaypoints: Vec2[];
  coverNodes: Vec2[];
}

export type GraphicsPresetId = 'low' | 'medium' | 'high' | 'ultra';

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
  hudOpacity: number;
  leftHanded: boolean;
  autoAimAssistStrength: number;
  hapticsEnabled: boolean;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  ambienceVolume: number;
  muted: boolean;
  graphicsPreset: GraphicsPresetId;
  bloodEffects: boolean;
  atmosphere: AtmosphereId;
  squadMode: boolean;
  selectedCharacter: CharacterId;
  selectedMap: MapId;
  gameMode: GameModeId;
  difficulty: DifficultyId;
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
  proneHeld: boolean;
  sprintHeld: boolean;
  switchWeaponPressed: boolean;
  skillPressed: boolean;
  flipPressed: boolean;
  emotePressed: boolean;
  medkitPressed: boolean;
  vehicleTogglePressed: boolean;
  glooWallPressed: boolean;
  grenadePressed: boolean;
  scopeCyclePressed: boolean;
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
  prone: boolean;
  sprinting: boolean;
  ads: boolean;
  scopeZoom: 1 | 2 | 4;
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
  bloodOverlayIntensity: number;
  lastDamageSourceAngleRad: number | null;
  damageDirTimer: number;
  walkCyclePhase: number;
  moveMagnitude: number;
  footstepAccum: number;
  characterId: CharacterId;
  skillActiveTimer: number;
  skillCooldownTimer: number;
  flipTimer: number;
  flipDuration: number;
  flipCooldownTimer: number;
  emote: EmoteId;
  emoteTimer: number;
  medkits: number;
  glooWalls: number;
  grenades: number;
  healChannelTimer: number;
  healChannelDuration: number;
  reviveGraceTimer: number;
  inVehicle: boolean;
}

export interface GlooWallEntity {
  id: number;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  width: number;
  height: number;
  thickness: number;
  active: boolean;
}

export interface GrenadeEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuseSec: number;
  active: boolean;
}

export interface SafeZoneState {
  centerX: number;
  centerZ: number;
  radius: number;
  targetRadius: number;
  stage: number;
  maxStages: number;
  timerSec: number;
  shrinking: boolean;
  damagePerSec: number;
  outsideWarning: boolean;
}

export interface RescueCivilianState {
  active: boolean;
  x: number;
  z: number;
  rescued: boolean;
  extractX: number;
  extractZ: number;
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
  walkPhase: number;
  attackSwingTimer: number;
  bloodLevel: number;
}

export interface SquadAlly {
  id: number;
  callsign: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  fireCooldownSec: number;
  walkPhase: number;
  muzzleFlashTimer: number;
  hitFlashTimer: number;
  formationOffsetX: number;
  formationOffsetZ: number;
}

export interface PickupEntity {
  id: number;
  kind: 'medkit' | 'ammo' | 'gloo' | 'grenade';
  x: number;
  z: number;
  active: boolean;
  bobPhase: number;
}

export interface TrainState {
  z: number;
  dir: 1 | -1;
  speed: number;
  stopTimer: number;
  hornTriggered: boolean;
}

export interface VehicleState {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  occupied: boolean;
}

export interface HelicopterState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  angle: number;
  rotorAngle: number;
}

export interface ShotEvent {
  shooter: 'player' | 'enemy' | 'ally';
  shooterId: number;
  weaponId?: string;
  origin: Vec3;
  end: Vec3;
  hitType: 'none' | 'world' | 'enemy_body' | 'enemy_head' | 'player' | 'ally' | 'gloo';
  targetId: number | null;
  damage: number;
  hitNormal: Vec3 | null;
  isZombieHit?: boolean;
}

export interface MatchStats {
  wave: number;
  totalWaves: number;
  kills: number;
  zombieKills: number;
  shotsFired: number;
  shotsHit: number;
  headshots: number;
  damageDealt: number;
  damageTaken: number;
  revivesUsed: number;
  elapsedSec: number;
  enemiesRemaining: number;
  xpEarned: number;
}

export interface SimEvent {
  type:
    | 'SHOT'
    | 'ENEMY_KILLED'
    | 'PLAYER_DAMAGED'
    | 'PLAYER_REVIVED'
    | 'FOOTSTEP'
    | 'ZOMBIE_SNARL'
    | 'RELOAD_START'
    | 'RELOAD_COMPLETE'
    | 'SKILL_START'
    | 'FLIP_START'
    | 'EMOTE_START'
    | 'MEDKIT_START'
    | 'MEDKIT_COMPLETE'
    | 'GLOO_PLACED'
    | 'GRENADE_THROW'
    | 'GRENADE_EXPLODE'
    | 'ZONE_WARNING'
    | 'RESCUE_FOLLOW'
    | 'PICKUP'
    | 'TRAIN_HORN'
    | 'VEHICLE_ENTER'
    | 'VEHICLE_EXIT'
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
