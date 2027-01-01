/**
 * Phase 1 Bus-Architected Web Audio Engine (Master / Music / SFX / Ambience)
 * with ducking, layered weapon SFX, footsteps, zombie snarls, train horn,
 * helicopter rotor thump, low-HP heartbeat, and an original synthesized
 * tactical-horror theme song sequencer.
 */
export class AudioCuePlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private masterVolume = 0.78;
  private musicVolume = 0.36;
  private sfxVolume = 0.9;
  private ambienceVolume = 0.4;
  private muted = false;

  private musicTimer: number | null = null;
  private musicStep = 0;
  private themeMap: 'mumbai_rail' | 'agra_monument' | 'frost_valley' = 'mumbai_rail';
  private heartbeatTimer = 0;
  private rotorTimer = 0;
  private engineTimer = 0;
  private duckTimer = 0;
  private playingMusic = false;

  setThemeMap(mapId: 'mumbai_rail' | 'agra_monument' | 'frost_valley'): void {
    this.themeMap = mapId;
  }

  configure(
    masterVolume: number,
    sfxVolume: number,
    muted: boolean,
    musicVolume = 0.36,
    ambienceVolume = 0.4,
  ): void {
    this.masterVolume = Math.max(0, Math.min(1, masterVolume));
    this.musicVolume = Math.max(0, Math.min(1, musicVolume));
    this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    this.ambienceVolume = Math.max(0, Math.min(1, ambienceVolume));
    this.muted = muted;
    this.syncBusGains();
  }

  private syncBusGains(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain || !this.ambienceGain) return;
    const now = this.ctx.currentTime;
    const duckFactor = this.duckTimer > 0 ? 0.55 : 1.0;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.musicVolume * duckFactor, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.03);
    this.ambienceGain.gain.setTargetAtTime(this.ambienceVolume * duckFactor, now, 0.1);
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.ambienceGain = this.ctx.createGain();
      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.ambienceGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      const len = Math.floor(this.ctx.sampleRate * 1.2);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.syncBusGains();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        /* autoplay policy */
      });
    }
    if (!this.playingMusic) {
      this.startThemeMusic();
    }
  }

  private startThemeMusic(): void {
    if (this.playingMusic || typeof window === 'undefined') return;
    this.playingMusic = true;

    const themes = {
      mumbai_rail: {
        bass: [73.42, 73.42, 87.31, 73.42, 65.41, 65.41, 58.27, 65.41],
        arp: [293.66, 349.23, 440.0, 349.23, 261.63, 329.63, 392.0, 329.63],
        wave: 'triangle' as OscillatorType,
      },
      agra_monument: {
        // Phrygian / Raag Bhairav-inspired cinematic golden-hour minor motif
        bass: [65.41, 65.41, 69.3, 65.41, 82.41, 69.3, 65.41, 58.27],
        arp: [261.63, 277.18, 329.63, 349.23, 392.0, 415.3, 329.63, 277.18],
        wave: 'sawtooth' as OscillatorType,
      },
      frost_valley: {
        // Glacial ambient minor pulse
        bass: [55.0, 55.0, 65.41, 55.0, 49.0, 49.0, 58.27, 49.0],
        arp: [440.0, 523.25, 659.25, 523.25, 392.0, 493.88, 587.33, 440.0],
        wave: 'sine' as OscillatorType,
      },
    };

    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.ctx.state !== 'running' || this.muted || this.musicVolume <= 0.01) return;
      const now = this.ctx.currentTime;
      const theme = themes[this.themeMap] ?? themes.mumbai_rail;
      const step = this.musicStep % 8;
      const bar = Math.floor(this.musicStep / 8) % 4;
      this.musicStep++;

      const bass = this.ctx.createOscillator();
      const bFilter = this.ctx.createBiquadFilter();
      const bGain = this.ctx.createGain();
      bass.type = 'sawtooth';
      bass.frequency.setValueAtTime(theme.bass[step] * (bar === 3 ? 1.122 : 1), now);
      bFilter.type = 'lowpass';
      bFilter.frequency.setValueAtTime(step % 2 === 0 ? 360 : 190, now);
      bGain.gain.setValueAtTime(step % 2 === 0 ? 0.16 : 0.09, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      bass.connect(bFilter); bFilter.connect(bGain); bGain.connect(this.musicGain);
      bass.start(now); bass.stop(now + 0.25);

      if (step === 0 || step === 4 || (bar % 2 === 1 && step === 6) || (this.themeMap === 'mumbai_rail' && step === 3)) {
        const kick = this.ctx.createOscillator();
        const kGain = this.ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(step === 3 ? 175 : 128, now);
        kick.frequency.exponentialRampToValueAtTime(step === 3 ? 68 : 36, now + 0.14);
        kGain.gain.setValueAtTime(step === 3 ? 0.14 : 0.28, now);
        kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        kick.connect(kGain); kGain.connect(this.musicGain);
        kick.start(now); kick.stop(now + 0.19);
      }

      if (step % 2 === 0 && bar >= 1) {
        const lead = this.ctx.createOscillator();
        const lGain = this.ctx.createGain();
        lead.type = theme.wave;
        lead.frequency.setValueAtTime(theme.arp[(step + bar) % theme.arp.length], now);
        lGain.gain.setValueAtTime(this.themeMap === 'frost_valley' ? 0.036 : 0.048, now);
        lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
        lead.connect(lGain); lGain.connect(this.musicGain);
        lead.start(now); lead.stop(now + 0.46);
      }

      if (this.noiseBuffer && step % 2 === 1) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(6800, now);
        const hGain = this.ctx.createGain();
        hGain.gain.setValueAtTime(0.025, now);
        hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        src.connect(hp); hp.connect(hGain); hGain.connect(this.musicGain);
        src.start(now); src.stop(now + 0.05);
      }
    }, 264);
  }

  private playNoiseBurst(
    bus: GainNode,
    duration: number,
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    gainVal: number,
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(q, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  private triggerDuck(sec = 0.45): void {
    this.duckTimer = Math.max(this.duckTimer, sec);
    this.syncBusGains();
  }

  updateAmbience(dt: number, hpRatio: number, inVehicle: boolean, vehicleSpeed: number): void {
    if (this.duckTimer > 0) {
      this.duckTimer = Math.max(0, this.duckTimer - dt);
      if (this.duckTimer <= 0) this.syncBusGains();
    }
    if (!this.ctx || !this.ambienceGain || this.ctx.state !== 'running' || this.muted) return;

    // Subtle overhead helicopter rotor chop
    this.rotorTimer -= dt;
    if (this.rotorTimer <= 0) {
      this.rotorTimer = 0.16;
      this.playNoiseBurst(this.ambienceGain, 0.09, 'lowpass', 180, 1.5, 0.05);
    }

    // Low-HP horror heartbeat thump
    if (hpRatio > 0 && hpRatio < 0.35) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = 0.65 + hpRatio * 0.6;
        const now = this.ctx.currentTime;
        [0, 0.18].forEach((offset, idx) => {
          if (!this.ctx || !this.ambienceGain) return;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(idx === 0 ? 58 : 48, now + offset);
          osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.12);
          g.gain.setValueAtTime(idx === 0 ? 0.25 : 0.18, now + offset);
          g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);
          osc.connect(g);
          g.connect(this.ambienceGain);
          osc.start(now + offset);
          osc.stop(now + offset + 0.15);
        });
      }
    }

    // SUV engine rumble while driving
    if (inVehicle) {
      this.engineTimer -= dt;
      if (this.engineTimer <= 0) {
        this.engineTimer = 0.08;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        const rpmFreq = 48 + Math.abs(vehicleSpeed) * 5.2;
        osc.frequency.setValueAtTime(rpmFreq, now);
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(210, now);
        g.gain.setValueAtTime(0.09, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.connect(lp);
        lp.connect(g);
        g.connect(this.ambienceGain);
        osc.start(now);
        osc.stop(now + 0.095);
      }
    }
  }

  playShot(shooter: 'player' | 'enemy' | 'ally', weaponId = 'carbine_mk1'): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    const isPlayer = shooter === 'player';
    const isShotgun = weaponId === 'shotgun_k88';
    const volScale = isPlayer ? 1.0 : shooter === 'ally' ? 0.35 : 0.45;

    // Punchy sub-body thump
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isShotgun ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(isShotgun ? 150 : weaponId === 'sidearm_p9' ? 280 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(isShotgun ? 34 : 50, now + (isShotgun ? 0.22 : 0.09));
    g.gain.setValueAtTime((isShotgun ? 0.28 : 0.16) * volScale, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isShotgun ? 0.24 : 0.1));
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (isShotgun ? 0.25 : 0.11));

    // Supersonic crack noise burst
    this.playNoiseBurst(
      this.sfxGain,
      isShotgun ? 0.28 : 0.11,
      'bandpass',
      isShotgun ? 950 : 1850,
      0.8,
      (isShotgun ? 0.3 : 0.18) * volScale,
    );
    if (isPlayer && isShotgun) this.triggerDuck(0.32);
  }

  playFootstep(sprinting: boolean, onPlatform: boolean): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.muted) return;
    this.playNoiseBurst(
      this.sfxGain,
      0.065,
      'bandpass',
      onPlatform ? 780 : sprinting ? 460 : 340,
      1.6,
      sprinting ? 0.1 : 0.06,
    );
  }

  playZombieSnarl(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118 + Math.random() * 28, now);
    osc.frequency.linearRampToValueAtTime(84, now + 0.32);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.Q.setValueAtTime(3.2, now);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  playHit(isHeadshot: boolean): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isHeadshot ? 1480 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(isHeadshot ? 1960 : 500, now + 0.065);
    g.gain.setValueAtTime(isHeadshot ? 0.18 : 0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playKill(isZombie = false): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isZombie ? 360 : 540, now);
    osc.frequency.exponentialRampToValueAtTime(isZombie ? 780 : 1080, now + 0.11);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);
    this.triggerDuck(0.2);
  }

  playReload(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    // Mag eject click + rack charge
    [0, 0.35].forEach((offset, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(idx === 0 ? 320 : 540, now + offset);
      osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 180 : 820, now + offset + 0.08);
      g.gain.setValueAtTime(0.07, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.09);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.1);
    });
  }

  playSkill(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    [330, 440, 659.25].forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.05);
      osc.frequency.exponentialRampToValueAtTime(f * 1.15, now + 0.45);
      g.gain.setValueAtTime(0.11, now + idx * 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + idx * 0.05);
      osc.stop(now + 0.58);
    });
    this.triggerDuck(0.5);
  }

  playWhoosh(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.muted) return;
    this.playNoiseBurst(this.sfxGain, 0.34, 'bandpass', 620, 1.4, 0.2);
  }

  playMedkit(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.07);
      g.gain.setValueAtTime(0.1, now + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.24);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.26);
    });
  }

  playTrainHorn(): void {
    if (!this.ctx || !this.ambienceGain || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    [155.56, 196.0].forEach((freq) => {
      if (!this.ctx || !this.ambienceGain) return;
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(520, now);
      g.gain.setValueAtTime(0.12, now);
      g.gain.setValueAtTime(0.12, now + 0.75);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.ambienceGain);
      osc.start(now);
      osc.stop(now + 1.2);
    });
  }

  playPlayerHurt(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);
    this.triggerDuck(0.3);
  }

  playBulletImpact(kind: 'flesh' | 'head' | 'world' | 'gloo'): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.muted) return;
    if (kind === 'flesh') {
      // Wet low-mid punch + crisp snap
      this.playNoiseBurst(this.sfxGain, 0.08, 'bandpass', 420, 2.0, 0.24);
    } else if (kind === 'head') {
      // Crisp metallic helmet crack + flesh punch
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1680, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.09);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(g); g.connect(this.sfxGain);
      osc.start(now); osc.stop(now + 0.11);
      this.playNoiseBurst(this.sfxGain, 0.09, 'bandpass', 1200, 1.4, 0.22);
    } else if (kind === 'gloo') {
      this.playNoiseBurst(this.sfxGain, 0.09, 'bandpass', 2400, 3.0, 0.16);
    } else {
      // Subtle concrete/steel ricochet ping
      this.playNoiseBurst(this.sfxGain, 0.06, 'highpass', 3200, 1.5, 0.08);
    }
  }

  playExplosion(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.55);
    g.gain.setValueAtTime(0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.62);
    this.playNoiseBurst(this.sfxGain, 0.72, 'lowpass', 780, 0.9, 0.38);
    this.triggerDuck(0.8);
  }

  playGlooDeploy(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.muted) return;
    this.playNoiseBurst(this.sfxGain, 0.22, 'bandpass', 1100, 2.2, 0.22);
  }

  dispose(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.playingMusic = false;
    if (this.ctx) {
      void this.ctx.close().catch(() => {
        /* ignore */
      });
      this.ctx = null;
    }
  }
}
