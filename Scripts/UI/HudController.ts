import type {
  GameStateId,
  GraphicsPresetId,
  MatchStats,
  PerformanceSnapshot,
  UserSettings,
  WeaponsConfig,
} from '../Core/types';
import type { GameSimulation } from '../Simulation/GameSimulation';

export interface HudCallbacks {
  onStartMatch: () => void;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnMenu: () => void;
  onSettingsChange: (partial: Partial<UserSettings>) => void;
  onDismissOnboarding: () => void;
}

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required UI element: #${id}`);
  return el as T;
}

export class HudController {
  private readonly callbacks: HudCallbacks;
  private readonly weapons: WeaponsConfig;
  private cleanups: Array<() => void> = [];

  // Screens
  private readonly loadingScreen = getEl('loading-screen');
  private readonly menuScreen = getEl('menu-screen');
  private readonly hudLayer = getEl('hud-layer');
  private readonly pauseScreen = getEl('pause-screen');
  private readonly resultScreen = getEl('result-screen');
  private readonly errorScreen = getEl('error-screen');
  private readonly settingsModal = getEl('settings-modal');
  private readonly onboardingCard = getEl('onboarding-card');
  private readonly touchControls = getEl('touch-controls');

  // HUD readouts
  private readonly hpBarFill = getEl('hp-bar-fill');
  private readonly hpValue = getEl('hp-value');
  private readonly armorBarFill = getEl('armor-bar-fill');
  private readonly armorValue = getEl('armor-value');
  private readonly ammoCurrent = getEl('ammo-current');
  private readonly ammoReserve = getEl('ammo-reserve');
  private readonly weaponName = getEl('weapon-name');
  private readonly reloadIndicator = getEl('reload-indicator');
  private readonly reloadFill = getEl('reload-fill');
  private readonly waveLabel = getEl('wave-label');
  private readonly enemiesLabel = getEl('enemies-label');
  private readonly timerLabel = getEl('timer-label');
  private readonly bannerEl = getEl('event-banner');
  private readonly hitMarker = getEl('hit-marker');
  private readonly damageVignette = getEl('damage-vignette');
  private readonly damageArc = getEl('damage-arc');
  private readonly crosshair = getEl('crosshair');
  private readonly radarCanvas = getEl<HTMLCanvasElement>('radar-canvas');
  private readonly radarCtx: CanvasRenderingContext2D | null;
  private readonly perfBadge = getEl('perf-badge');

  // Menu / Result / Error fields
  private readonly bestTimeEl = getEl('menu-best-time');
  private readonly totalKillsEl = getEl('menu-total-kills');
  private readonly resultTitle = getEl('result-title');
  private readonly resultSubtitle = getEl('result-subtitle');
  private readonly resultKills = getEl('result-kills');
  private readonly resultAcc = getEl('result-accuracy');
  private readonly resultHeadshots = getEl('result-headshots');
  private readonly resultTime = getEl('result-time');
  private readonly errorText = getEl('error-message');

  // Settings inputs
  private readonly sensInput = getEl<HTMLInputElement>('set-sensitivity');
  private readonly sensVal = getEl('val-sensitivity');
  private readonly adsInput = getEl<HTMLInputElement>('set-ads-sens');
  private readonly adsVal = getEl('val-ads-sens');
  private readonly aimAssistInput = getEl<HTMLInputElement>('set-aim-assist');
  private readonly aimAssistVal = getEl('val-aim-assist');
  private readonly btnScaleInput = getEl<HTMLInputElement>('set-btn-scale');
  private readonly btnScaleVal = getEl('val-btn-scale');
  private readonly volInput = getEl<HTMLInputElement>('set-volume');
  private readonly volVal = getEl('val-volume');
  private readonly presetSelect = getEl<HTMLSelectElement>('set-preset');
  private readonly invertCheck = getEl<HTMLInputElement>('set-invert-y');
  private readonly leftHandCheck = getEl<HTMLInputElement>('set-left-handed');
  private readonly hapticsCheck = getEl<HTMLInputElement>('set-haptics');
  private readonly muteCheck = getEl<HTMLInputElement>('set-muted');

  private hitMarkerTimer = 0;
  private bannerTimer = 0;
  private returnToSettingsParent: 'MENU' | 'PAUSED' = 'MENU';

  constructor(weapons: WeaponsConfig, callbacks: HudCallbacks) {
    this.weapons = weapons;
    this.callbacks = callbacks;
    this.radarCtx = this.radarCanvas.getContext('2d');
    this.bindEvents();
  }

  private on(el: HTMLElement, type: string, handler: EventListener): void {
    el.addEventListener(type, handler);
    this.cleanups.push(() => el.removeEventListener(type, handler));
  }

  private bindEvents(): void {
    this.on(getEl('btn-play'), 'click', () => this.callbacks.onStartMatch());
    this.on(getEl('btn-menu-settings'), 'click', () => this.openSettings('MENU'));
    this.on(getEl('btn-pause'), 'click', () => this.callbacks.onPause());
    this.on(getEl('btn-resume'), 'click', () => this.callbacks.onResume());
    this.on(getEl('btn-pause-restart'), 'click', () => this.callbacks.onRestart());
    this.on(getEl('btn-pause-settings'), 'click', () => this.openSettings('PAUSED'));
    this.on(getEl('btn-pause-menu'), 'click', () => this.callbacks.onReturnMenu());
    this.on(getEl('btn-result-restart'), 'click', () => this.callbacks.onRestart());
    this.on(getEl('btn-result-menu'), 'click', () => this.callbacks.onReturnMenu());
    this.on(getEl('btn-error-retry'), 'click', () => this.callbacks.onReturnMenu());
    this.on(getEl('btn-close-settings'), 'click', () => this.closeSettings());
    this.on(getEl('btn-dismiss-onboarding'), 'click', () => {
      this.onboardingCard.classList.add('is-hidden');
      this.callbacks.onDismissOnboarding();
    });

    this.on(this.sensInput, 'input', () => {
      const v = Number(this.sensInput.value);
      this.sensVal.textContent = v.toFixed(2);
      this.callbacks.onSettingsChange({ lookSensitivity: v });
    });
    this.on(this.adsInput, 'input', () => {
      const v = Number(this.adsInput.value);
      this.adsVal.textContent = v.toFixed(2);
      this.callbacks.onSettingsChange({ adsSensitivityRatio: v });
    });
    this.on(this.aimAssistInput, 'input', () => {
      const v = Number(this.aimAssistInput.value);
      this.aimAssistVal.textContent = `${Math.round(v * 100)}%`;
      this.callbacks.onSettingsChange({ autoAimAssistStrength: v });
    });
    this.on(this.btnScaleInput, 'input', () => {
      const v = Number(this.btnScaleInput.value);
      this.btnScaleVal.textContent = `${Math.round(v * 100)}%`;
      this.callbacks.onSettingsChange({ buttonScale: v });
    });
    this.on(this.volInput, 'input', () => {
      const v = Number(this.volInput.value);
      this.volVal.textContent = `${Math.round(v * 100)}%`;
      this.callbacks.onSettingsChange({ masterVolume: v });
    });
    this.on(this.presetSelect, 'change', () => {
      this.callbacks.onSettingsChange({ graphicsPreset: this.presetSelect.value as GraphicsPresetId });
    });
    this.on(this.invertCheck, 'change', () => {
      this.callbacks.onSettingsChange({ invertY: this.invertCheck.checked });
    });
    this.on(this.leftHandCheck, 'change', () => {
      this.callbacks.onSettingsChange({ leftHanded: this.leftHandCheck.checked });
    });
    this.on(this.hapticsCheck, 'change', () => {
      this.callbacks.onSettingsChange({ hapticsEnabled: this.hapticsCheck.checked });
    });
    this.on(this.muteCheck, 'change', () => {
      this.callbacks.onSettingsChange({ muted: this.muteCheck.checked });
    });
  }

  private openSettings(parent: 'MENU' | 'PAUSED'): void {
    this.returnToSettingsParent = parent;
    this.settingsModal.classList.remove('is-hidden');
  }

  private closeSettings(): void {
    this.settingsModal.classList.add('is-hidden');
    void this.returnToSettingsParent;
  }

  applySettingsToUI(settings: UserSettings): void {
    this.sensInput.value = String(settings.lookSensitivity);
    this.sensVal.textContent = settings.lookSensitivity.toFixed(2);
    this.adsInput.value = String(settings.adsSensitivityRatio);
    this.adsVal.textContent = settings.adsSensitivityRatio.toFixed(2);
    this.aimAssistInput.value = String(settings.autoAimAssistStrength);
    this.aimAssistVal.textContent = `${Math.round(settings.autoAimAssistStrength * 100)}%`;
    this.btnScaleInput.value = String(settings.buttonScale);
    this.btnScaleVal.textContent = `${Math.round(settings.buttonScale * 100)}%`;
    this.volInput.value = String(settings.masterVolume);
    this.volVal.textContent = `${Math.round(settings.masterVolume * 100)}%`;
    this.presetSelect.value = settings.graphicsPreset;
    this.invertCheck.checked = settings.invertY;
    this.leftHandCheck.checked = settings.leftHanded;
    this.hapticsCheck.checked = settings.hapticsEnabled;
    this.muteCheck.checked = settings.muted;

    document.documentElement.style.setProperty('--touch-scale', String(settings.buttonScale));
    this.touchControls.classList.toggle('is-left-handed', settings.leftHanded);
  }

  setState(
    state: GameStateId,
    stats?: MatchStats,
    bestTimeSec?: number | null,
    totalKills?: number,
    showOnboarding?: boolean,
  ): void {
    this.loadingScreen.classList.toggle('is-hidden', state !== 'BOOT' && state !== 'LOADING');
    this.menuScreen.classList.toggle('is-hidden', state !== 'MENU');
    this.hudLayer.classList.toggle('is-hidden', state !== 'PLAYING');
    this.pauseScreen.classList.toggle('is-hidden', state !== 'PAUSED');
    this.resultScreen.classList.toggle('is-hidden', state !== 'VICTORY' && state !== 'DEFEAT');
    this.errorScreen.classList.toggle('is-hidden', state !== 'ERROR');

    if (state !== 'MENU' && state !== 'PAUSED') {
      this.settingsModal.classList.add('is-hidden');
    }

    if (state === 'MENU') {
      this.bestTimeEl.textContent =
        bestTimeSec !== null && bestTimeSec !== undefined ? `${bestTimeSec.toFixed(1)}s` : '--';
      this.totalKillsEl.textContent = String(totalKills ?? 0);
    }

    if (state === 'PLAYING') {
      this.onboardingCard.classList.toggle('is-hidden', !showOnboarding);
    }

    if ((state === 'VICTORY' || state === 'DEFEAT') && stats) {
      const won = state === 'VICTORY';
      this.resultTitle.textContent = won ? 'SECTOR CLEARED' : 'OPERATOR DOWN';
      this.resultTitle.className = won ? 'result-title is-win' : 'result-title is-loss';
      this.resultSubtitle.textContent = won
        ? 'All hostile waves neutralized.'
        : 'Regroup and re-engage the proving ground.';
      this.resultKills.textContent = String(stats.kills);
      const acc =
        stats.shotsFired > 0 ? Math.round((stats.shotsHit / stats.shotsFired) * 100) : 0;
      this.resultAcc.textContent = `${acc}%`;
      this.resultHeadshots.textContent = String(stats.headshots);
      this.resultTime.textContent = `${stats.elapsedSec.toFixed(1)}s`;
    }
  }

  showError(message: string): void {
    this.errorText.textContent = message;
  }

  triggerHitMarker(kind: 'normal' | 'headshot' | 'kill'): void {
    this.hitMarkerTimer = kind === 'kill' ? 0.24 : 0.14;
    this.hitMarker.classList.remove('is-normal', 'is-headshot', 'is-kill');
    this.hitMarker.classList.add(`is-${kind}`, 'is-visible');
  }

  showBanner(text: string, durationSec = 1.6): void {
    this.bannerEl.textContent = text;
    this.bannerEl.classList.add('is-visible');
    this.bannerTimer = durationSec;
  }

  update(sim: GameSimulation, dt: number, perf: PerformanceSnapshot): void {
    const p = sim.player;
    const weapon = this.weapons.weapons[p.activeWeaponId];
    const inMag = p.ammoInMag[p.activeWeaponId] ?? 0;
    const reserve = p.reserveAmmo[p.activeWeaponId] ?? 0;

    // Health & Armor
    const hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
    this.hpBarFill.style.width = `${hpPct.toFixed(1)}%`;
    this.hpBarFill.classList.toggle('is-low', p.hp <= 30);
    this.hpValue.textContent = String(Math.ceil(p.hp));

    const armorPct = Math.max(0, Math.min(100, (p.armor / p.maxArmor) * 100));
    this.armorBarFill.style.width = `${armorPct.toFixed(1)}%`;
    this.armorValue.textContent = String(Math.ceil(p.armor));

    // Weapon & Ammo
    this.weaponName.textContent = weapon?.displayName ?? p.activeWeaponId;
    this.ammoCurrent.textContent = String(inMag);
    this.ammoCurrent.classList.toggle('is-low', weapon ? inMag <= Math.ceil(weapon.magazineSize * 0.25) : false);
    this.ammoReserve.textContent = `/ ${reserve}`;

    // Reload bar
    const reloading = p.reloadRemainingSec > 0 && p.reloadDurationSec > 0;
    this.reloadIndicator.classList.toggle('is-hidden', !reloading);
    if (reloading) {
      const pct = Math.max(0, Math.min(100, (1 - p.reloadRemainingSec / p.reloadDurationSec) * 100));
      this.reloadFill.style.width = `${pct.toFixed(1)}%`;
    }

    // Match counters
    this.waveLabel.textContent = `WAVE ${sim.stats.wave}/${sim.stats.totalWaves}`;
    this.enemiesLabel.textContent = `${sim.stats.enemiesRemaining} HOSTILES`;
    const mins = Math.floor(sim.stats.elapsedSec / 60);
    const secs = Math.floor(sim.stats.elapsedSec % 60);
    this.timerLabel.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    // Crosshair expansion
    this.crosshair.classList.toggle('is-ads', p.ads);
    const spreadGap = p.ads ? 4 : Math.round(9 + p.moveMagnitude * 7 + p.recoilPitchOffset * 90);
    this.crosshair.style.setProperty('--xh-gap', `${spreadGap}px`);

    // Hit marker fade
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) {
        this.hitMarker.classList.remove('is-visible');
      }
    }

    // Event banner fade
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerEl.classList.remove('is-visible');
      }
    }

    // Damage vignette & directional indicator
    this.damageVignette.style.opacity = String(Math.min(0.75, p.damageFlashTimer * 2.5));
    if (p.damageDirTimer > 0 && p.lastDamageSourceAngleRad !== null) {
      const deg = (p.lastDamageSourceAngleRad * 180) / Math.PI;
      this.damageArc.style.opacity = String(Math.min(1, p.damageDirTimer * 1.4));
      this.damageArc.style.transform = `translate(-50%, -50%) rotate(${deg.toFixed(1)}deg)`;
    } else {
      this.damageArc.style.opacity = '0';
    }

    // Compact live telemetry badge
    this.perfBadge.textContent = `${perf.fps} FPS · ${perf.drawCalls} DC`;

    this.drawRadar(sim);
  }

  private drawRadar(sim: GameSimulation): void {
    const ctx = this.radarCtx;
    if (!ctx) return;
    const size = this.radarCanvas.width;
    const half = size * 0.5;
    const scale = (half - 6) / 28;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.beginPath();
    ctx.arc(half, half, half - 1, 0, Math.PI * 2);
    ctx.fill();

    // Subtle range ring
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, half * 0.52, 0, Math.PI * 2);
    ctx.stroke();

    const p = sim.player;
    const cosY = Math.cos(p.yaw);
    const sinY = Math.sin(p.yaw);

    // Draw nearby cover markers
    ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
    for (const c of sim.arena.covers) {
      const dx = c.x - p.x;
      const dz = c.z - p.z;
      // Rotate into player frame where forward (-Z) points UP on radar
      const rx = dx * cosY - dz * sinY;
      const rz = dx * sinY + dz * cosY;
      const px = half + rx * scale;
      const py = half + rz * scale;
      if (Math.hypot(px - half, py - half) < half - 6) {
        ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
      }
    }

    // Draw alive hostiles
    for (const e of sim.enemies) {
      if (!e.alive) continue;
      const dx = e.x - p.x;
      const dz = e.z - p.z;
      const rx = dx * cosY - dz * sinY;
      const rz = dx * sinY + dz * cosY;
      let px = half + rx * scale;
      let py = half + rz * scale;
      const dist = Math.hypot(px - half, py - half);
      if (dist > half - 7) {
        const s = (half - 7) / dist;
        px = half + (px - half) * s;
        py = half + (py - half) * s;
      }
      ctx.fillStyle = e.seesPlayer ? '#ef4444' : '#f59e0b';
      ctx.beginPath();
      ctx.arc(px, py, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player chevron
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(half, half - 5);
    ctx.lineTo(half + 4, half + 4);
    ctx.lineTo(half - 4, half + 4);
    ctx.closePath();
    ctx.fill();
  }

  dispose(): void {
    for (const fn of this.cleanups) fn();
    this.cleanups = [];
  }
}
