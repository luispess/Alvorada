/**
 * Lightweight zero-dependency Web Audio synthesizer for gentle magical chimes.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(flag: boolean): void {
    this.enabled = flag;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(freq: number, duration: number, type: OscillatorType, gainVal: number, delay = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  public playStep(): void {
    this.playTone(210 + Math.random() * 35, 0.06, 'triangle', 0.025);
  }

  public playPortal(): void {
    this.playTone(392, 0.22, 'sine', 0.06, 0);
    this.playTone(523.25, 0.25, 'sine', 0.055, 0.08);
    this.playTone(659.25, 0.35, 'triangle', 0.05, 0.16);
  }

  public playChat(): void {
    this.playTone(520, 0.09, 'sine', 0.04, 0);
    this.playTone(660, 0.11, 'sine', 0.035, 0.05);
  }

  public playCoin(): void {
    this.playTone(784, 0.14, 'triangle', 0.06, 0);
    this.playTone(1046.5, 0.24, 'sine', 0.06, 0.07);
  }

  public playSpell(): void {
    this.playTone(440, 0.18, 'sine', 0.055, 0);
    this.playTone(554.37, 0.2, 'triangle', 0.05, 0.07);
    this.playTone(659.25, 0.26, 'sine', 0.055, 0.14);
    this.playTone(880, 0.38, 'sine', 0.05, 0.22);
  }
}

export const soundEngine = new SoundEngine();
