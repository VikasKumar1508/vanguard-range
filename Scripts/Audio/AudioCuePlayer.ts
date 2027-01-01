/**
 * Minimal Phase 0 Web Audio SFX cue synthesizer (fire, hit, headshot, kill, reload, damage).
 * Note: Full Phase 1 bus architecture (Music/SFX/VO/UI, ducking, 3D spatial attenuation, voice pool)
 * is scheduled for Phase 1 and intentionally deferred.
 */
export class AudioCuePlayer {
  private ctx: AudioContext | null = null;
  private masterVolume = 0.7;
  private sfxVolume = 0.85;
  private muted = false;

  configure(masterVolume: number, sfxVolume: number, muted: boolean): void {
    this.masterVolume = Math.max(0, Math.min(1, masterVolume));
    this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    this.muted = muted;
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        /* Autoplay policy may block resume until next gesture */
      });
    }
  }

  private getGain(): number {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return 0;
    return this.masterVolume * this.sfxVolume;
  }

  playShot(isPlayer: boolean): void {
    const g = this.getGain();
    if (g <= 0 || !this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isPlayer ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(isPlayer ? 220 : 155, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.085);

    gain.gain.setValueAtTime((isPlayer ? 0.14 : 0.07) * g, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  playHit(isHeadshot: boolean): void {
    const g = this.getGain();
    if (g <= 0 || !this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isHeadshot ? 1320 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(isHeadshot ? 1760 : 520, now + 0.055);
    gain.gain.setValueAtTime(0.11 * g, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playKill(): void {
    const g = this.getGain();
    if (g <= 0 || !this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(1040, now + 0.09);
    gain.gain.setValueAtTime(0.12 * g, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.145);
  }

  playReload(): void {
    const g = this.getGain();
    if (g <= 0 || !this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.setValueAtTime(480, now + 0.06);
    gain.gain.setValueAtTime(0.045 * g, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.125);
  }

  playPlayerHurt(): void {
    const g = this.getGain();
    if (g <= 0 || !this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    gain.gain.setValueAtTime(0.16 * g, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.155);
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {
        /* ignore close errors */
      });
      this.ctx = null;
    }
  }
}
