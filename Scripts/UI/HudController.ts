import charactersData from '../../Data/characters.json';
import type {
  AtmosphereId,
  CharacterId,
  CharactersConfig,
  GameStateId,
  GraphicsPresetId,
  MatchStats,
  PerformanceSnapshot,
  UserSettings,
  WeaponsConfig,
} from '../Core/types';
import type { GameSimulation } from '../Simulation/GameSimulation';

const charactersConfig = charactersData as CharactersConfig;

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

  private readonly loadingScreen = getEl('loading-screen');
  private readonly menuScreen = getEl('menu-screen');
  private readonly hudLayer = getEl('hud-layer');
  private readonly pauseScreen = getEl('pause-screen');
  private readonly resultScreen = getEl('result-screen');
  private readonly errorScreen = getEl('error-screen');
  private readonly settingsModal = getEl('settings-modal');
  private readonly onboardingCard = getEl('onboarding-card');
  private readonly touchControls = getEl('touch-controls');

  // Menu selectors
  private readonly charAuraBtn = getEl('btn-char-aura');
  private readonly charBlitzBtn = getEl('btn-char-blitz');
  private readonly squadToggleBtn = getEl('btn-mode-squad');
  private readonly soloToggleBtn = getEl('btn-mode-solo');
  private readonly atmoDuskBtn = getEl('btn-atmo-dusk');
  private readonly atmoDayBtn = getEl('btn-atmo-day');
  private readonly charSkillHint = getEl('char-skill-hint');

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
  private readonly bloodOverlay = getEl('blood-overlay');
  private readonly damageArc = getEl('damage-arc');
  private readonly crosshair = getEl('crosshair');
  private readonly radarCanvas = getEl<HTMLCanvasElement>('radar-canvas');
  private readonly radarCtx: CanvasRenderingContext2D | null;
  private readonly perfBadge = getEl('perf-badge');
  private readonly skillBtn = getEl('btn-skill');
  private readonly flipBtn = getEl('btn-flip');
  private readonly medBtn = getEl('btn-med');
  private readonly vehicleBtn = getEl('btn-vehicle');
  private readonly squadStrip = getEl('squad-strip');

  // Menu / Result / Error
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
  private readonly musicVolInput = getEl<HTMLInputElement>('set-music-volume');
  private readonly musicVolVal = getEl('val-music-volume');
  private readonly ambVolInput = getEl<HTMLInputElement>('set-amb-volume');
  private readonly ambVolVal = getEl('val-amb-volume');
  private readonly presetSelect = getEl<HTMLSelectElement>('set-preset');
  private readonly atmoSelect = getEl<HTMLSelectElement>('set-atmosphere');
  private readonly invertCheck = getEl<HTMLInputElement>('set-invert-y');
  private readonly leftHandCheck = getEl<HTMLInputElement>('set-left-handed');
  private readonly hapticsCheck = getEl<HTMLInputElement>('set-haptics');
  private readonly bloodCheck = getEl<HTMLInputElement>('set-blood');
  private readonly muteCheck = getEl<HTMLInputElement>('set-muted');

  private hitMarkerTimer = 0;
  private bannerTimer = 0;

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
    this.on(getEl('btn-menu-settings'), 'click', () => this.settingsModal.classList.remove('is-hidden'));
    this.on(getEl('btn-pause'), 'click', () => this.callbacks.onPause());
    this.on(getEl('btn-resume'), 'click', () => this.callbacks.onResume());
    this.on(getEl('btn-pause-restart'), 'click', () => this.callbacks.onRestart());
    this.on(getEl('btn-pause-settings'), 'click', () => this.settingsModal.classList.remove('is-hidden'));
    this.on(getEl('btn-pause-menu'), 'click', () => this.callbacks.onReturnMenu());
    this.on(getEl('btn-result-restart'), 'click', () => this.callbacks.onRestart());
    this.on(getEl('btn-result-menu'), 'click', () => this.callbacks.onReturnMenu());
    this.on(getEl('btn-error-retry'), 'click', () => this.callbacks.onReturnMenu());
    this.on(getEl('btn-close-settings'), 'click', () => this.settingsModal.classList.add('is-hidden'));
    this.on(getEl('btn-dismiss-onboarding'), 'click', () => {
      this.onboardingCard.classList.add('is-hidden');
      this.callbacks.onDismissOnboarding();
    });

    // Main menu selectors
    this.on(this.charAuraBtn, 'click', () => this.callbacks.onSettingsChange({ selectedCharacter: 'aura' }));
    this.on(this.charBlitzBtn, 'click', () => this.callbacks.onSettingsChange({ selectedCharacter: 'blitz' }));
    this.on(this.squadToggleBtn, 'click', () => this.callbacks.onSettingsChange({ squadMode: true }));
    this.on(this.soloToggleBtn, 'click', () => this.callbacks.onSettingsChange({ squadMode: false }));
    this.on(this.atmoDuskBtn, 'click', () => this.callbacks.onSettingsChange({ atmosphere: 'dusk' }));
    this.on(this.atmoDayBtn, 'click', () => this.callbacks.onSettingsChange({ atmosphere: 'day' }));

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
    this.on(this.musicVolInput, 'input', () => {
      const v = Number(this.musicVolInput.value);
      this.musicVolVal.textContent = `${Math.round(v * 100)}%`;
      this.callbacks.onSettingsChange({ musicVolume: v });
    });
    this.on(this.ambVolInput, 'input', () => {
      const v = Number(this.ambVolInput.value);
      this.ambVolVal.textContent = `${Math.round(v * 100)}%`;
      this.callbacks.onSettingsChange({ ambienceVolume: v });
    });
    this.on(this.presetSelect, 'change', () => {
      this.callbacks.onSettingsChange({ graphicsPreset: this.presetSelect.value as GraphicsPresetId });
    });
    this.on(this.atmoSelect, 'change', () => {
      this.callbacks.onSettingsChange({ atmosphere: this.atmoSelect.value as AtmosphereId });
    });
    this.on(this.invertCheck, 'change', () => this.callbacks.onSettingsChange({ invertY: this.invertCheck.checked }));
    this.on(this.leftHandCheck, 'change', () => this.callbacks.onSettingsChange({ leftHanded: this.leftHandCheck.checked }));
    this.on(this.hapticsCheck, 'change', () => this.callbacks.onSettingsChange({ hapticsEnabled: this.hapticsCheck.checked }));
    this.on(this.bloodCheck, 'change', () => this.callbacks.onSettingsChange({ bloodEffects: this.bloodCheck.checked }));
    this.on(this.muteCheck, 'change', () => this.callbacks.onSettingsChange({ muted: this.muteCheck.checked }));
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
    this.musicVolInput.value = String(settings.musicVolume);
    this.musicVolVal.textContent = `${Math.round(settings.musicVolume * 100)}%`;
    this.ambVolInput.value = String(settings.ambienceVolume);
    this.ambVolVal.textContent = `${Math.round(settings.ambienceVolume * 100)}%`;
    this.presetSelect.value = settings.graphicsPreset;
    this.atmoSelect.value = settings.atmosphere;
    this.invertCheck.checked = settings.invertY;
    this.leftHandCheck.checked = settings.leftHanded;
    this.hapticsCheck.checked = settings.hapticsEnabled;
    this.bloodCheck.checked = settings.bloodEffects;
    this.muteCheck.checked = settings.muted;

    this.charAuraBtn.classList.toggle('is-selected', settings.selectedCharacter === 'aura');
    this.charBlitzBtn.classList.toggle('is-selected', settings.selectedCharacter === 'blitz');
    this.squadToggleBtn.classList.toggle('is-selected', settings.squadMode);
    this.soloToggleBtn.classList.toggle('is-selected', !settings.squadMode);
    this.atmoDuskBtn.classList.toggle('is-selected', settings.atmosphere === 'dusk');
    this.atmoDayBtn.classList.toggle('is-selected', settings.atmosphere === 'day');

    const cDef = charactersConfig.characters[settings.selectedCharacter as CharacterId] ?? charactersConfig.characters.aura;
    this.charSkillHint.textContent = `${cDef.displayName} · ${cDef.skillName}: ${cDef.skillDesc}`;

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
      this.bestTimeEl.textContent = bestTimeSec !== null && bestTimeSec !== undefined ? `${bestTimeSec.toFixed(1)}s` : '--';
      this.totalKillsEl.textContent = String(totalKills ?? 0);
    }

    if (state === 'PLAYING') {
      this.onboardingCard.classList.toggle('is-hidden', !showOnboarding);
    }

    if ((state === 'VICTORY' || state === 'DEFEAT') && stats) {
      const won = state === 'VICTORY';
      this.resultTitle.textContent = won ? 'DISTRICT CLEARED' : 'SQUAD DOWN';
      this.resultTitle.className = won ? 'result-title is-win' : 'result-title is-loss';
      this.resultSubtitle.textContent = won
        ? `Neutralized ${stats.kills} hostiles (${stats.zombieKills} zombies) · Revives used: ${stats.revivesUsed}.`
        : 'Regroup and re-deploy to Kestrel Rail District.';
      this.resultKills.textContent = String(stats.kills);
      const acc = stats.shotsFired > 0 ? Math.round((stats.shotsHit / stats.shotsFired) * 100) : 0;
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

  showBanner(text: string, durationSec = 1.9): void {
    this.bannerEl.textContent = text;
    this.bannerEl.classList.add('is-visible');
    this.bannerTimer = durationSec;
  }

  update(sim: GameSimulation, dt: number, perf: PerformanceSnapshot, bloodEnabled: boolean): void {
    const p = sim.player;
    const weapon = this.weapons.weapons[p.activeWeaponId];
    const inMag = p.ammoInMag[p.activeWeaponId] ?? 0;
    const reserve = p.reserveAmmo[p.activeWeaponId] ?? 0;

    // HP & Armor
    const hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
    this.hpBarFill.style.width = `${hpPct.toFixed(1)}%`;
    this.hpBarFill.classList.toggle('is-low', p.hp <= 30);
    this.hpValue.textContent = String(Math.ceil(p.hp));

    const armorPct = Math.max(0, Math.min(100, (p.armor / p.maxArmor) * 100));
    this.armorBarFill.style.width = `${armorPct.toFixed(1)}%`;
    this.armorValue.textContent = String(Math.ceil(p.armor));

    // Squad strip readout
    if (sim.allies.length > 0) {
      this.squadStrip.classList.remove('is-hidden');
      this.squadStrip.textContent = sim.allies
        .map((a) => `${a.callsign}: ${a.alive ? `${Math.ceil(a.hp)}` : 'DOWN'}`)
        .join('  ·  ');
    } else {
      this.squadStrip.classList.add('is-hidden');
    }

    // Action button live cooldown labels
    this.skillBtn.textContent = p.skillActiveTimer > 0
      ? `ON ${Math.ceil(p.skillActiveTimer)}s`
      : p.skillCooldownTimer > 0
        ? `${Math.ceil(p.skillCooldownTimer)}s`
        : p.characterId === 'aura' ? 'AURA' : 'DASH';
    this.skillBtn.classList.toggle('is-active', p.skillActiveTimer > 0);
    this.skillBtn.classList.toggle('is-cooldown', p.skillCooldownTimer > 0 && p.skillActiveTimer <= 0);

    this.flipBtn.textContent = p.flipCooldownTimer > 0 ? `${p.flipCooldownTimer.toFixed(1)}` : 'FLIP';
    this.flipBtn.classList.toggle('is-cooldown', p.flipCooldownTimer > 0);

    this.medBtn.textContent = p.healChannelTimer > 0 ? 'HEAL' : `MED ${p.medkits}`;
    this.medBtn.classList.toggle('is-active', p.healChannelTimer > 0);

    const nearVeh = Math.hypot(p.x - sim.vehicle.x, p.z - sim.vehicle.z) <= 4.8;
    this.vehicleBtn.classList.toggle('is-hidden', !p.inVehicle && !nearVeh);
    this.vehicleBtn.textContent = p.inVehicle ? 'EXIT' : 'DRV';

    // Weapon & Ammo
    this.weaponName.textContent = p.inVehicle
      ? `SUV · ${Math.abs(Math.round(sim.vehicle.speed * 3.6))} km/h`
      : weapon?.displayName ?? p.activeWeaponId;
    this.ammoCurrent.textContent = String(inMag);
    this.ammoCurrent.classList.toggle('is-low', weapon ? inMag <= Math.ceil(weapon.magazineSize * 0.25) : false);
    this.ammoReserve.textContent = `/ ${reserve}`;

    // Reload bar
    const reloading = p.reloadRemainingSec > 0 && p.reloadDurationSec > 0;
    this.reloadIndicator.classList.toggle('is-hidden', !reloading && p.healChannelTimer <= 0);
    if (reloading) {
      this.reloadFill.style.width = `${Math.max(0, Math.min(100, (1 - p.reloadRemainingSec / p.reloadDurationSec) * 100)).toFixed(1)}%`;
    } else if (p.healChannelTimer > 0) {
      this.reloadFill.style.width = `${Math.max(0, Math.min(100, (1 - p.healChannelTimer / p.healChannelDuration) * 100)).toFixed(1)}%`;
    }

    // Match counters
    this.waveLabel.textContent = `WAVE ${sim.stats.wave}/${sim.stats.totalWaves}`;
    this.enemiesLabel.textContent = `${sim.stats.enemiesRemaining} HOSTILES`;
    const mins = Math.floor(sim.stats.elapsedSec / 60);
    const secs = Math.floor(sim.stats.elapsedSec % 60);
    this.timerLabel.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    // Crosshair
    this.crosshair.classList.toggle('is-ads', p.ads);
    this.crosshair.classList.toggle('is-hidden', p.emote !== 'none' || p.flipTimer > 0 || p.inVehicle);
    const spreadGap = p.ads ? 4 : Math.round(9 + p.moveMagnitude * 7 + p.recoilPitchOffset * 90);
    this.crosshair.style.setProperty('--xh-gap', `${spreadGap}px`);

    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) this.hitMarker.classList.remove('is-visible');
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerEl.classList.remove('is-visible');
    }

    // Damage vignette + blood splatter overlay
    this.damageVignette.style.opacity = String(Math.min(0.72, p.damageFlashTimer * 2.4));
    this.bloodOverlay.style.opacity = bloodEnabled ? String(Math.min(0.85, p.bloodOverlayIntensity)) : '0';
    if (p.damageDirTimer > 0 && p.lastDamageSourceAngleRad !== null) {
      const deg = (p.lastDamageSourceAngleRad * 180) / Math.PI;
      this.damageArc.style.opacity = String(Math.min(1, p.damageDirTimer * 1.4));
      this.damageArc.style.transform = `translate(-50%, -50%) rotate(${deg.toFixed(1)}deg)`;
    } else {
      this.damageArc.style.opacity = '0';
    }

    this.perfBadge.textContent = `${perf.fps} FPS · ${perf.drawCalls} DC`;
    this.drawRadar(sim);
  }

  private drawRadar(sim: GameSimulation): void {
    const ctx = this.radarCtx;
    if (!ctx) return;
    const size = this.radarCanvas.width;
    const half = size * 0.5;
    const scale = (half - 6) / 38;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.arc(half, half, half - 1, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, half * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    const p = sim.player;
    const cosY = Math.cos(p.yaw);
    const sinY = Math.sin(p.yaw);

    const toRadar = (wx: number, wz: number): [number, number] => {
      const dx = wx - p.x;
      const dz = wz - p.z;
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
      return [px, py];
    };

    // Moving train marker
    const [tx, ty] = toRadar(sim.arena.railLine.centerX, sim.train.z);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(tx - 2.5, ty - 5, 5, 10);

    // Drivable SUV marker
    const [vx, vy] = toRadar(sim.vehicle.x, sim.vehicle.z);
    ctx.fillStyle = '#2dd4bf';
    ctx.fillRect(vx - 3, vy - 3, 6, 6);

    // Squad allies (cyan)
    for (const a of sim.allies) {
      if (!a.alive) continue;
      const [ax, ay] = toRadar(a.x, a.z);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(ax, ay, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hostiles (red ranged / lime zombies)
    for (const e of sim.enemies) {
      if (!e.alive) continue;
      const [ex, ey] = toRadar(e.x, e.z);
      ctx.fillStyle = e.archetypeId.includes('zombie') ? '#84cc16' : '#ef4444';
      ctx.beginPath();
      ctx.arc(ex, ey, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player chevron
    ctx.fillStyle = '#f8fafc';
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
