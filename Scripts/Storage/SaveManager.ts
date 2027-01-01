import controlsData from '../../Data/controls.json';
import type {
  AtmosphereId,
  CharacterId,
  DifficultyId,
  GameModeId,
  GraphicsPresetId,
  MapId,
  UserSettings,
} from '../Core/types';

export const SAVE_KEY = 'vanguard_range_save_v3';
export const CURRENT_SAVE_VERSION = 3;

export interface SaveDataV3 {
  schemaVersion: number;
  settings: UserSettings;
  bestTimeSec: number | null;
  totalVictories: number;
  totalKills: number;
  totalXp: number;
  onboardingDismissed: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const VALID_PRESETS: ReadonlySet<GraphicsPresetId> = new Set(['low', 'medium', 'high', 'ultra']);
const VALID_ATMO: ReadonlySet<AtmosphereId> = new Set(['day', 'dusk']);
const VALID_CHARS: ReadonlySet<CharacterId> = new Set(['aura', 'blitz', 'iron', 'shade']);
const VALID_MAPS: ReadonlySet<MapId> = new Set(['mumbai_rail', 'agra_monument', 'frost_valley']);
const VALID_MODES: ReadonlySet<GameModeId> = new Set(['br', 'clash', 'rescue', 'training']);
const VALID_DIFF: ReadonlySet<DifficultyId> = new Set(['easy', 'moderate', 'hard', 'tough', 'extreme']);

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export function createDefaultSettings(): UserSettings {
  const d = controlsData.defaults;
  return {
    lookSensitivity: d.lookSensitivity,
    adsSensitivityRatio: d.adsSensitivityRatio,
    invertY: d.invertY,
    buttonScale: d.buttonScale,
    hudOpacity: d.hudOpacity,
    leftHanded: d.leftHanded,
    autoAimAssistStrength: d.autoAimAssistStrength,
    hapticsEnabled: d.hapticsEnabled,
    masterVolume: d.masterVolume,
    musicVolume: d.musicVolume,
    sfxVolume: d.sfxVolume,
    ambienceVolume: d.ambienceVolume,
    muted: d.muted,
    graphicsPreset: d.graphicsPreset as GraphicsPresetId,
    bloodEffects: d.bloodEffects,
    atmosphere: d.atmosphere as AtmosphereId,
    squadMode: d.squadMode,
    selectedCharacter: d.selectedCharacter as CharacterId,
    selectedMap: d.selectedMap as MapId,
    gameMode: d.gameMode as GameModeId,
    difficulty: d.difficulty as DifficultyId,
  };
}

export function createDefaultSave(defaultPreset?: GraphicsPresetId): SaveDataV3 {
  const settings = createDefaultSettings();
  if (defaultPreset && VALID_PRESETS.has(defaultPreset)) settings.graphicsPreset = defaultPreset;
  return {
    schemaVersion: CURRENT_SAVE_VERSION,
    settings,
    bestTimeSec: null,
    totalVictories: 0,
    totalKills: 0,
    totalXp: 0,
    onboardingDismissed: false,
  };
}

export function sanitizeSave(raw: unknown, fallbackPreset?: GraphicsPresetId): SaveDataV3 {
  const base = createDefaultSave(fallbackPreset);
  if (!raw || typeof raw !== 'object') return base;

  const obj = raw as Record<string, unknown>;
  const s = (obj.settings && typeof obj.settings === 'object' ? obj.settings : {}) as Record<string, unknown>;
  const ranges = controlsData.ranges;

  return {
    schemaVersion: CURRENT_SAVE_VERSION,
    settings: {
      lookSensitivity: clamp(s.lookSensitivity, ranges.lookSensitivity.min, ranges.lookSensitivity.max, base.settings.lookSensitivity),
      adsSensitivityRatio: clamp(s.adsSensitivityRatio, ranges.adsSensitivityRatio.min, ranges.adsSensitivityRatio.max, base.settings.adsSensitivityRatio),
      invertY: typeof s.invertY === 'boolean' ? s.invertY : base.settings.invertY,
      buttonScale: clamp(s.buttonScale, ranges.buttonScale.min, ranges.buttonScale.max, base.settings.buttonScale),
      hudOpacity: clamp(s.hudOpacity, ranges.hudOpacity.min, ranges.hudOpacity.max, base.settings.hudOpacity),
      leftHanded: typeof s.leftHanded === 'boolean' ? s.leftHanded : base.settings.leftHanded,
      autoAimAssistStrength: clamp(s.autoAimAssistStrength, ranges.autoAimAssistStrength.min, ranges.autoAimAssistStrength.max, base.settings.autoAimAssistStrength),
      hapticsEnabled: typeof s.hapticsEnabled === 'boolean' ? s.hapticsEnabled : base.settings.hapticsEnabled,
      masterVolume: clamp(s.masterVolume, ranges.masterVolume.min, ranges.masterVolume.max, base.settings.masterVolume),
      musicVolume: clamp(s.musicVolume, ranges.musicVolume.min, ranges.musicVolume.max, base.settings.musicVolume),
      sfxVolume: clamp(s.sfxVolume, ranges.sfxVolume.min, ranges.sfxVolume.max, base.settings.sfxVolume),
      ambienceVolume: clamp(s.ambienceVolume, ranges.ambienceVolume.min, ranges.ambienceVolume.max, base.settings.ambienceVolume),
      muted: typeof s.muted === 'boolean' ? s.muted : base.settings.muted,
      graphicsPreset: VALID_PRESETS.has(s.graphicsPreset as GraphicsPresetId) ? (s.graphicsPreset as GraphicsPresetId) : base.settings.graphicsPreset,
      bloodEffects: typeof s.bloodEffects === 'boolean' ? s.bloodEffects : base.settings.bloodEffects,
      atmosphere: VALID_ATMO.has(s.atmosphere as AtmosphereId) ? (s.atmosphere as AtmosphereId) : base.settings.atmosphere,
      squadMode: typeof s.squadMode === 'boolean' ? s.squadMode : base.settings.squadMode,
      selectedCharacter: VALID_CHARS.has(s.selectedCharacter as CharacterId) ? (s.selectedCharacter as CharacterId) : base.settings.selectedCharacter,
      selectedMap: VALID_MAPS.has(s.selectedMap as MapId) ? (s.selectedMap as MapId) : base.settings.selectedMap,
      gameMode: VALID_MODES.has(s.gameMode as GameModeId) ? (s.gameMode as GameModeId) : base.settings.gameMode,
      difficulty: VALID_DIFF.has(s.difficulty as DifficultyId) ? (s.difficulty as DifficultyId) : base.settings.difficulty,
    },
    bestTimeSec: typeof obj.bestTimeSec === 'number' && Number.isFinite(obj.bestTimeSec) && obj.bestTimeSec > 0 ? obj.bestTimeSec : null,
    totalVictories: typeof obj.totalVictories === 'number' && Number.isFinite(obj.totalVictories) && obj.totalVictories >= 0 ? Math.floor(obj.totalVictories) : 0,
    totalKills: typeof obj.totalKills === 'number' && Number.isFinite(obj.totalKills) && obj.totalKills >= 0 ? Math.floor(obj.totalKills) : 0,
    totalXp: typeof obj.totalXp === 'number' && Number.isFinite(obj.totalXp) && obj.totalXp >= 0 ? Math.floor(obj.totalXp) : 0,
    onboardingDismissed: typeof obj.onboardingDismissed === 'boolean' ? obj.onboardingDismissed : false,
  };
}

export class SaveManager {
  private readonly storage: StorageLike | null;
  private data: SaveDataV3;
  private recoveredFromCorruption = false;

  constructor(storage?: StorageLike | null, fallbackPreset?: GraphicsPresetId) {
    if (storage !== undefined) {
      this.storage = storage;
    } else {
      try {
        this.storage = typeof window !== 'undefined' ? window.localStorage : null;
      } catch {
        this.storage = null;
      }
    }
    this.data = this.load(fallbackPreset);
  }

  wasRecoveredFromCorruption(): boolean { return this.recoveredFromCorruption; }
  getData(): SaveDataV3 { return this.data; }
  getSettings(): UserSettings { return this.data.settings; }

  private load(fallbackPreset?: GraphicsPresetId): SaveDataV3 {
    if (!this.storage) return createDefaultSave(fallbackPreset);
    try {
      const raw =
        this.storage.getItem(SAVE_KEY) ??
        this.storage.getItem('vanguard_range_save_v2') ??
        this.storage.getItem('vanguard_range_save_v1');
      if (!raw) return createDefaultSave(fallbackPreset);
      return sanitizeSave(JSON.parse(raw) as unknown, fallbackPreset);
    } catch {
      this.recoveredFromCorruption = true;
      const fallback = createDefaultSave(fallbackPreset);
      this.persist(fallback);
      return fallback;
    }
  }

  private persist(next: SaveDataV3): boolean {
    this.data = next;
    if (!this.storage) return false;
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify(next));
      return true;
    } catch {
      return false;
    }
  }

  updateSettings(partial: Partial<UserSettings>): SaveDataV3 {
    const next = sanitizeSave({ ...this.data, settings: { ...this.data.settings, ...partial } });
    this.persist(next);
    return next;
  }

  recordVictory(elapsedSec: number, kills: number, xpEarned = 0): SaveDataV3 {
    const best = this.data.bestTimeSec === null ? elapsedSec : Math.min(this.data.bestTimeSec, elapsedSec);
    const next: SaveDataV3 = {
      ...this.data,
      bestTimeSec: Math.round(best * 100) / 100,
      totalVictories: this.data.totalVictories + 1,
      totalKills: this.data.totalKills + kills,
      totalXp: this.data.totalXp + xpEarned,
    };
    this.persist(next);
    return next;
  }

  recordDefeatKills(kills: number, xpEarned = 0): SaveDataV3 {
    const next: SaveDataV3 = {
      ...this.data,
      totalKills: this.data.totalKills + kills,
      totalXp: this.data.totalXp + xpEarned,
    };
    this.persist(next);
    return next;
  }

  dismissOnboarding(): void {
    this.persist({ ...this.data, onboardingDismissed: true });
  }
}
