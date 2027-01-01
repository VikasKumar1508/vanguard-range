import controlsData from '../../Data/controls.json';
import type { GraphicsPresetId, UserSettings } from '../Core/types';

export const SAVE_KEY = 'vanguard_range_save_v1';
export const CURRENT_SAVE_VERSION = 1;

export interface SaveDataV1 {
  schemaVersion: number;
  settings: UserSettings;
  bestTimeSec: number | null;
  totalVictories: number;
  totalKills: number;
  onboardingDismissed: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const VALID_PRESETS: ReadonlySet<GraphicsPresetId> = new Set(['low', 'medium', 'high']);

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
    leftHanded: d.leftHanded,
    autoAimAssistStrength: d.autoAimAssistStrength,
    hapticsEnabled: d.hapticsEnabled,
    masterVolume: d.masterVolume,
    sfxVolume: d.sfxVolume,
    muted: d.muted,
    graphicsPreset: d.graphicsPreset as GraphicsPresetId,
  };
}

export function createDefaultSave(defaultPreset?: GraphicsPresetId): SaveDataV1 {
  const settings = createDefaultSettings();
  if (defaultPreset && VALID_PRESETS.has(defaultPreset)) {
    settings.graphicsPreset = defaultPreset;
  }
  return {
    schemaVersion: CURRENT_SAVE_VERSION,
    settings,
    bestTimeSec: null,
    totalVictories: 0,
    totalKills: 0,
    onboardingDismissed: false,
  };
}

export function sanitizeSave(raw: unknown, fallbackPreset?: GraphicsPresetId): SaveDataV1 {
  const base = createDefaultSave(fallbackPreset);
  if (!raw || typeof raw !== 'object') return base;

  const obj = raw as Record<string, unknown>;
  const s = (obj.settings && typeof obj.settings === 'object'
    ? obj.settings
    : {}) as Record<string, unknown>;
  const ranges = controlsData.ranges;

  const presetCandidate = s.graphicsPreset as GraphicsPresetId;
  const graphicsPreset = VALID_PRESETS.has(presetCandidate)
    ? presetCandidate
    : base.settings.graphicsPreset;

  return {
    schemaVersion: CURRENT_SAVE_VERSION,
    settings: {
      lookSensitivity: clamp(
        s.lookSensitivity,
        ranges.lookSensitivity.min,
        ranges.lookSensitivity.max,
        base.settings.lookSensitivity,
      ),
      adsSensitivityRatio: clamp(
        s.adsSensitivityRatio,
        ranges.adsSensitivityRatio.min,
        ranges.adsSensitivityRatio.max,
        base.settings.adsSensitivityRatio,
      ),
      invertY: typeof s.invertY === 'boolean' ? s.invertY : base.settings.invertY,
      buttonScale: clamp(
        s.buttonScale,
        ranges.buttonScale.min,
        ranges.buttonScale.max,
        base.settings.buttonScale,
      ),
      leftHanded: typeof s.leftHanded === 'boolean' ? s.leftHanded : base.settings.leftHanded,
      autoAimAssistStrength: clamp(
        s.autoAimAssistStrength,
        ranges.autoAimAssistStrength.min,
        ranges.autoAimAssistStrength.max,
        base.settings.autoAimAssistStrength,
      ),
      hapticsEnabled:
        typeof s.hapticsEnabled === 'boolean' ? s.hapticsEnabled : base.settings.hapticsEnabled,
      masterVolume: clamp(
        s.masterVolume,
        ranges.masterVolume.min,
        ranges.masterVolume.max,
        base.settings.masterVolume,
      ),
      sfxVolume: clamp(
        s.sfxVolume,
        ranges.sfxVolume.min,
        ranges.sfxVolume.max,
        base.settings.sfxVolume,
      ),
      muted: typeof s.muted === 'boolean' ? s.muted : base.settings.muted,
      graphicsPreset,
    },
    bestTimeSec:
      typeof obj.bestTimeSec === 'number' && Number.isFinite(obj.bestTimeSec) && obj.bestTimeSec > 0
        ? obj.bestTimeSec
        : null,
    totalVictories:
      typeof obj.totalVictories === 'number' && Number.isFinite(obj.totalVictories) && obj.totalVictories >= 0
        ? Math.floor(obj.totalVictories)
        : 0,
    totalKills:
      typeof obj.totalKills === 'number' && Number.isFinite(obj.totalKills) && obj.totalKills >= 0
        ? Math.floor(obj.totalKills)
        : 0,
    onboardingDismissed:
      typeof obj.onboardingDismissed === 'boolean' ? obj.onboardingDismissed : false,
  };
}

export class SaveManager {
  private readonly storage: StorageLike | null;
  private data: SaveDataV1;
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

  wasRecoveredFromCorruption(): boolean {
    return this.recoveredFromCorruption;
  }

  getData(): SaveDataV1 {
    return this.data;
  }

  getSettings(): UserSettings {
    return this.data.settings;
  }

  private load(fallbackPreset?: GraphicsPresetId): SaveDataV1 {
    if (!this.storage) return createDefaultSave(fallbackPreset);
    try {
      const raw = this.storage.getItem(SAVE_KEY);
      if (!raw) return createDefaultSave(fallbackPreset);
      const parsed = JSON.parse(raw) as unknown;
      return sanitizeSave(parsed, fallbackPreset);
    } catch {
      this.recoveredFromCorruption = true;
      const fallback = createDefaultSave(fallbackPreset);
      this.persist(fallback);
      return fallback;
    }
  }

  private persist(next: SaveDataV1): boolean {
    this.data = next;
    if (!this.storage) return false;
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify(next));
      return true;
    } catch {
      return false;
    }
  }

  updateSettings(partial: Partial<UserSettings>): SaveDataV1 {
    const next = sanitizeSave({
      ...this.data,
      settings: {
        ...this.data.settings,
        ...partial,
      },
    });
    this.persist(next);
    return next;
  }

  recordVictory(elapsedSec: number, kills: number): SaveDataV1 {
    const best =
      this.data.bestTimeSec === null
        ? elapsedSec
        : Math.min(this.data.bestTimeSec, elapsedSec);
    const next: SaveDataV1 = {
      ...this.data,
      bestTimeSec: Math.round(best * 100) / 100,
      totalVictories: this.data.totalVictories + 1,
      totalKills: this.data.totalKills + kills,
    };
    this.persist(next);
    return next;
  }

  recordDefeatKills(kills: number): SaveDataV1 {
    const next: SaveDataV1 = {
      ...this.data,
      totalKills: this.data.totalKills + kills,
    };
    this.persist(next);
    return next;
  }

  dismissOnboarding(): void {
    this.persist({
      ...this.data,
      onboardingDismissed: true,
    });
  }
}
