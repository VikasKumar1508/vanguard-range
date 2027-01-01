import arenaData from '../Data/arena.json';
import enemiesData from '../Data/enemies.json';
import presetsData from '../Data/graphics_presets.json';
import weaponsData from '../Data/weapons.json';
import { AudioCuePlayer } from './Audio/AudioCuePlayer';
import { detectDeviceCapabilities } from './Core/CapabilityDetector';
import { FixedLoop } from './Core/FixedLoop';
import { GameStateMachine } from './Core/GameStateMachine';
import { logger } from './Core/Logger';
import type { ArenaConfig, EnemiesConfig, GraphicsPresetsConfig, ShotEvent, SimEvent, UserSettings, WeaponsConfig } from './Core/types';
import { InputSystem } from './Input/InputSystem';
import { SceneRenderer } from './Rendering/SceneRenderer';
import { GameSimulation } from './Simulation/GameSimulation';
import { SaveManager } from './Storage/SaveManager';
import { HudController } from './UI/HudController';

const arenaConfig = arenaData as ArenaConfig;
const enemiesConfig = enemiesData as EnemiesConfig;
const presetsConfig = presetsData as GraphicsPresetsConfig;
const weaponsConfig = weaponsData as WeaponsConfig;

export class GameApp {
  private readonly fsm = new GameStateMachine();
  private readonly loop = new FixedLoop(1 / 60, 0.05, 4);
  private readonly audio = new AudioCuePlayer();
  private readonly viewport: HTMLElement;

  private readonly save: SaveManager;
  private readonly sim: GameSimulation;
  private readonly renderer: SceneRenderer;
  private readonly input: InputSystem;
  private readonly hud: HudController;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private cleanups: Array<() => void> = [];
  private disposed = false;

  constructor(viewport: HTMLElement) {
    this.viewport = viewport;
    const caps = detectDeviceCapabilities();
    if (!caps.webglSupported) throw new Error('WebGL is not supported on this device/browser.');

    this.save = new SaveManager(undefined, caps.recommendedPreset);
    const settings = this.save.getSettings();
    const preset = presetsConfig.presets[settings.graphicsPreset] ?? presetsConfig.presets.medium;
    this.audio.configure(settings.masterVolume, settings.sfxVolume, settings.muted, settings.musicVolume, settings.ambienceVolume);
    this.audio.setThemeMap(settings.selectedMap);

    this.fsm.transition('LOADING');
    this.sim = new GameSimulation(arenaConfig, weaponsConfig, enemiesConfig, 20270101, {
      squadMode: settings.squadMode,
      characterId: settings.selectedCharacter,
      gameMode: settings.gameMode,
      difficulty: settings.difficulty,
    });
    this.renderer = new SceneRenderer(viewport, arenaConfig, weaponsConfig, enemiesConfig, preset, settings.atmosphere, settings.selectedMap);
    this.renderer.setBloodEffects(settings.bloodEffects);

    const g = <T extends HTMLElement>(id: string): T => {
      const el = document.getElementById(id);
      if (!el) throw new Error(`Missing DOM element #${id}`);
      return el as T;
    };

    this.input = new InputSystem(
      {
        joystickZone: g('joystick-zone'), joystickKnob: g('joystick-knob'), lookZone: g('look-zone'),
        fireBtn: g('btn-fire'), adsBtn: g('btn-ads'), reloadBtn: g('btn-reload'),
        jumpBtn: g('btn-jump'), crouchBtn: g('btn-crouch'), proneBtn: g('btn-prone'),
        swapBtn: g('btn-swap'), skillBtn: g('btn-skill'), flipBtn: g('btn-flip'),
        emoteBtn: g('btn-emote'), medBtn: g('btn-med'), vehicleBtn: g('btn-vehicle'),
        glooBtn: g('btn-gloo'), grenadeBtn: g('btn-grenade'), scopeBtn: g('btn-scope'),
        canvas: this.renderer.renderer.domElement,
      },
      settings,
    );

    this.hud = new HudController(weaponsConfig, {
      onStartMatch: () => { this.renderer.setFaceShowcase(false); this.startNewMatch(); },
      onPause: () => this.pauseMatch(),
      onResume: () => this.resumeMatch(),
      onRestart: () => this.startNewMatch(),
      onReturnMenu: () => { this.renderer.setFaceShowcase(false); this.returnToMenu(); },
      onSettingsChange: (partial) => this.handleSettingsChange(partial),
      onDismissOnboarding: () => this.save.dismissOnboarding(),
      onFaceShowcaseChange: (active, charId, expr) => {
        this.audio.unlock();
        this.renderer.setFaceShowcase(active, charId, expr);
      },
    });
    this.hud.applySettingsToUI(settings);

    this.attachLifecycleListeners();
    this.fsm.transition('MENU');
    this.syncUiToState();
    this.renderer.renderFrame(this.sim, 1 / 60, 16.6);
    this.startLoop();

    logger.info('GameApp', 'Vanguard Range v3.0 initialized', {
      map: settings.selectedMap, mode: settings.gameMode, diff: settings.difficulty, char: settings.selectedCharacter,
    });
  }

  private attachLifecycleListeners(): void {
    const onResize = (): void => this.renderer.resize(this.viewport.clientWidth, this.viewport.clientHeight);
    const onVisibility = (): void => { if (document.hidden && this.fsm.state === 'PLAYING') this.pauseMatch(); };
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.code === 'Escape') {
        if (this.fsm.state === 'PLAYING') this.pauseMatch();
        else if (this.fsm.state === 'PAUSED') this.resumeMatch();
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('keydown', onKeyDown);
    this.cleanups.push(() => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('keydown', onKeyDown);
    });
  }

  private handleSettingsChange(partial: Partial<UserSettings>): void {
    const updated = this.save.updateSettings(partial).settings;
    this.input.setSettings(updated);
    this.audio.configure(updated.masterVolume, updated.sfxVolume, updated.muted, updated.musicVolume, updated.ambienceVolume);
    this.hud.applySettingsToUI(updated);
    this.renderer.setBloodEffects(updated.bloodEffects);
    if (partial.graphicsPreset) {
      const preset = presetsConfig.presets[updated.graphicsPreset];
      if (preset) this.renderer.applyPreset(preset);
    }
    if (partial.atmosphere || partial.selectedMap) {
      this.renderer.applyAtmosphere(updated.atmosphere, updated.selectedMap);
    }
    if (partial.selectedMap) {
      this.audio.setThemeMap(updated.selectedMap);
    }
    if (partial.selectedCharacter !== undefined || partial.squadMode !== undefined || partial.gameMode !== undefined || partial.difficulty !== undefined) {
      this.sim.setModeOptions(updated.squadMode, updated.selectedCharacter, updated.gameMode, updated.difficulty);
    }
  }

  private triggerHaptic(ms: number): void {
    if (this.save.getSettings().hapticsEnabled && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  }

  private syncUiToState(): void {
    const d = this.save.getData();
    this.hud.setState(this.fsm.state, this.sim.stats, d.bestTimeSec, d.totalKills, d.totalXp, !d.onboardingDismissed);
  }

  startNewMatch(): void {
    this.audio.unlock();
    const s = this.save.getSettings();
    this.renderer.resetEffects();
    this.renderer.applyAtmosphere(s.atmosphere, s.selectedMap);
    this.sim.reset(Date.now() & 0xfffffff, {
      squadMode: s.squadMode, characterId: s.selectedCharacter, gameMode: s.gameMode, difficulty: s.difficulty,
    });
    this.loop.reset();
    this.input.reset();
    this.input.setActive(true);
    if (this.fsm.state !== 'PLAYING') this.fsm.transition('PLAYING');
    this.syncUiToState();
    this.hud.showBanner(
      s.gameMode === 'rescue' ? 'RESCUE THE CIVILIAN!' :
      s.gameMode === 'training' ? 'TRAINING GROUND — INFINITE AMMO' :
      s.gameMode === 'clash' ? 'CLASH SQUAD — ROUND 1' :
      'WAVE 1 — BATTLE ROYALE', 2.2,
    );
  }

  pauseMatch(): void {
    if (this.fsm.state !== 'PLAYING') return;
    document.exitPointerLock?.(); this.input.setActive(false); this.fsm.transition('PAUSED'); this.syncUiToState();
  }

  resumeMatch(): void {
    if (this.fsm.state !== 'PAUSED') return;
    this.audio.unlock(); this.loop.reset(); this.input.setActive(true); this.fsm.transition('PLAYING'); this.syncUiToState();
  }

  returnToMenu(): void {
    document.exitPointerLock?.(); this.input.setActive(false); this.renderer.resetEffects();
    const s = this.save.getSettings();
    this.sim.reset(20270101, { squadMode: s.squadMode, characterId: s.selectedCharacter, gameMode: s.gameMode, difficulty: s.difficulty });
    if (this.fsm.state !== 'MENU') this.fsm.transition('MENU');
    this.syncUiToState();
  }

  private handleSimEvents(events: SimEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'SHOT': {
          const shot = ev.payload as ShotEvent;
          this.renderer.spawnShotVfx(shot);
          this.audio.playShot(shot.shooter, shot.weaponId);
          if (shot.hitType === 'enemy_head') this.audio.playBulletImpact('head');
          else if (shot.hitType === 'enemy_body') this.audio.playBulletImpact('flesh');
          else if (shot.hitType === 'gloo') this.audio.playBulletImpact('gloo');
          else if (shot.hitType === 'world') this.audio.playBulletImpact('world');
          if (shot.shooter === 'player') {
            if (shot.hitType === 'enemy_head') { this.hud.triggerHitMarker('headshot'); this.audio.playHit(true); this.triggerHaptic(18); }
            else if (shot.hitType === 'enemy_body') { this.hud.triggerHitMarker('normal'); this.audio.playHit(false); this.triggerHaptic(10); }
          }
          break;
        }
        case 'ENEMY_KILLED': {
          const p = ev.payload as { isZombie?: boolean };
          this.hud.triggerHitMarker('kill'); this.audio.playKill(Boolean(p?.isZombie)); this.triggerHaptic(28);
          break;
        }
        case 'PLAYER_DAMAGED': this.audio.playPlayerHurt(); this.triggerHaptic(35); break;
        case 'PLAYER_REVIVED': this.audio.playMedkit(); this.hud.showBanner('SELF-REVIVE USED!', 2.0); break;
        case 'FOOTSTEP': { const f = ev.payload as { sprinting: boolean; onPlatform: boolean }; this.audio.playFootstep(f.sprinting, f.onPlatform); break; }
        case 'ZOMBIE_SNARL': this.audio.playZombieSnarl(); break;
        case 'RELOAD_START': this.audio.playReload(); break;
        case 'SKILL_START': { const sk = ev.payload as { skillName: string }; this.audio.playSkill(); this.hud.showBanner(`${sk.skillName.toUpperCase()} ACTIVE`, 1.4); break; }
        case 'FLIP_START': this.audio.playWhoosh(); break;
        case 'GLOO_PLACED': this.audio.playGlooDeploy(); this.hud.showBanner('GLOO WALL DEPLOYED', 1.0); break;
        case 'GRENADE_THROW': this.audio.playWhoosh(); break;
        case 'GRENADE_EXPLODE': {
          const g = ev.payload as { x: number; y: number; z: number };
          this.renderer.spawnExplosionVfx(g.x, g.y, g.z);
          this.audio.playExplosion(); this.triggerHaptic(60); break;
        }
        case 'ZONE_WARNING': this.hud.showBanner('SAFE ZONE SHRINKING!', 2.0); break;
        case 'RESCUE_FOLLOW': this.audio.playSkill(); this.hud.showBanner('ESCORT TO GREEN HELIPAD!', 2.4); break;
        case 'EMOTE_START': { const em = ev.payload as { emote: string }; this.hud.showBanner(`EMOTE: ${em.emote.toUpperCase()}`, 1.2); break; }
        case 'MEDKIT_START': this.hud.showBanner('APPLYING MEDKIT…', 1.2); break;
        case 'MEDKIT_COMPLETE': this.audio.playMedkit(); this.hud.showBanner('+55 HP RESTORED', 1.2); break;
        case 'PICKUP': { const pk = ev.payload as { kind: string }; this.audio.playMedkit(); this.hud.showBanner(`+${pk.kind.toUpperCase()}`, 1.2); break; }
        case 'TRAIN_HORN': this.audio.playTrainHorn(); this.hud.showBanner('TRAIN APPROACHING', 1.6); break;
        case 'VEHICLE_ENTER': this.hud.showBanner('TACTICAL SUV — DRIVE', 1.3); break;
        case 'WAVE_CLEAR': this.hud.showBanner('WAVE CLEARED — RESUPPLY', 1.6); break;
        case 'WAVE_START': { const w = ev.payload as { wave: number; label?: string }; if (w.wave > 1) this.hud.showBanner(`WAVE ${w.wave} — ${w.label ?? 'INCOMING'}`, 2.0); break; }
        case 'VICTORY':
          document.exitPointerLock?.(); this.input.setActive(false);
          this.save.recordVictory(this.sim.stats.elapsedSec, this.sim.stats.kills, this.sim.stats.xpEarned);
          this.fsm.transition('VICTORY'); this.syncUiToState(); break;
        case 'DEFEAT':
          document.exitPointerLock?.(); this.input.setActive(false);
          this.save.recordDefeatKills(this.sim.stats.kills, this.sim.stats.xpEarned);
          this.fsm.transition('DEFEAT'); this.syncUiToState(); break;
        default: break;
      }
    }
  }

  private startLoop(): void {
    this.lastTimestamp = performance.now();
    const tick = (now: number): void => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);
      const rawMs = now - this.lastTimestamp;
      this.lastTimestamp = now;
      const rawDt = Math.min(rawMs / 1000, 0.05);

      if (this.fsm.state === 'PLAYING') {
        this.input.setAdsState(this.sim.player.ads);
        const frameInput = this.input.sample();
        const assist = this.save.getSettings().autoAimAssistStrength;
        if (assist > 0 && (frameInput.fireHeld || frameInput.adsHeld) && !this.sim.player.inVehicle) {
          const target = this.sim.getAimAssistTargetOffset();
          if (target) {
            frameInput.lookDeltaYaw -= target.yawOffset * assist * rawDt * 4.5;
            frameInput.lookDeltaPitch -= target.pitchOffset * assist * rawDt * 3.5;
          }
        }
        const collected: SimEvent[] = [];
        let first = true;
        this.loop.advance(rawDt, (stepDt) => {
          const stepInput = first ? frameInput : {
            ...frameInput, lookDeltaYaw: 0, lookDeltaPitch: 0, firePressed: false, reloadPressed: false, jumpPressed: false,
            switchWeaponPressed: false, skillPressed: false, flipPressed: false, emotePressed: false, medkitPressed: false,
            vehicleTogglePressed: false, glooWallPressed: false, grenadePressed: false, scopeCyclePressed: false,
          };
          first = false;
          const evs = this.sim.step(stepDt, stepInput);
          for (let i = 0; i < evs.length; i++) collected.push(evs[i]);
        });
        this.handleSimEvents(collected);
        this.audio.updateAmbience(rawDt, this.sim.player.hp / this.sim.player.maxHp, this.sim.player.inVehicle, this.sim.vehicle.speed);
        this.renderer.renderFrame(this.sim, rawDt, rawMs);
        this.hud.update(this.sim, rawDt, this.renderer.getPerformanceSnapshot(), this.save.getSettings().bloodEffects);
      } else if (this.fsm.state === 'MENU') {
        const t = now * 0.00016;
        this.sim.train.z = Math.sin(now * 0.00028) * 24;
        this.sim.helicopter.angle = now * 0.00025;
        this.sim.helicopter.x = Math.cos(this.sim.helicopter.angle) * 25;
        this.sim.helicopter.z = Math.sin(this.sim.helicopter.angle) * 25;
        this.sim.helicopter.rotorAngle += rawDt * 24;
        this.renderer.camera.position.set(Math.sin(t) * 28, 13.5, Math.cos(t) * 28);
        this.renderer.camera.lookAt(0, 1.8, -2);
        this.renderer.renderFrame(this.sim, rawDt, rawMs);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) { cancelAnimationFrame(this.rafId); this.rafId = null; }
    for (const fn of this.cleanups) fn();
    this.cleanups = [];
    this.input.dispose(); this.hud.dispose(); this.renderer.dispose(); this.audio.dispose();
  }
}
