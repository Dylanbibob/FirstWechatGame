import type { AudioContextLike, PlatformAdapter } from '../platform/types';

// Pentatonic Guofeng scale (C4..A5)
const PENTATONIC_HZ = [
  261.63, 293.66, 329.63, 392.0, 440.0,
  523.25, 587.33, 659.25, 783.99, 880.0,
];

/**
 * Procedural Web Audio synthesizer adhering to Sakurai sound principles:
 * - #032 Priority-tiered gain (kill/crit > burst > hit > pickup > UI)
 * - #165 Sharp attack transient + controlled tail so dense chains stay crisp
 */
export class SynthAudio {
  private ctx: AudioContextLike | null = null;
  private platform: PlatformAdapter;
  private muted = false;
  private lastTickTime = 0;
  private lastChainTime = 0;
  private lastXpTime = 0;
  private lastEraseTime = 0;
  private activeVoices = 0;
  private readonly maxVoices = 14;
  /** Optional ducking callback invoked on prominent SFX triggers (duration in ms). */
  onSfxTrigger?: (duckMs: number) => void;

  constructor(platform: PlatformAdapter, muted = false) {
    this.platform = platform;
    this.muted = muted;
  }

  getAudioContext(): AudioContextLike | null {
    return this.ctx;
  }

  private notifySfxDuck(duckMs: number): void {
    if (!this.muted) {
      this.onSfxTrigger?.(duckMs);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      this.ctx = this.platform.createAudioContext();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        void this.ctx.resume?.();
      } catch {
        // Ignore resume failure
      }
    }
  }

  private tone(
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    peakGain: number,
    delay = 0,
  ): void {
    if (this.muted) return;
    if (this.activeVoices >= this.maxVoices) return;
    if (!this.ctx) this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;

    try {
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;

      osc.frequency.setValueAtTime(Math.max(40, freqStart), t0);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
      }

      // Sharp 4ms attack, clean exponential decay (#165)
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      this.activeVoices += 1;
      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        this.activeVoices = Math.max(0, this.activeVoices - 1);
        try {
          osc.disconnect?.();
          gain.disconnect?.();
        } catch {
          // Ignore already disconnected nodes
        }
      };
      osc.onended = cleanup;
      globalThis.setTimeout?.(cleanup, Math.ceil((delay + duration + 0.15) * 1000));
      osc.start(t0);
      osc.stop(t0 + duration + 0.01);
    } catch {
      // Keep gameplay resilient if audio context drops
    }
  }

  playUiClick(): void {
    this.tone('triangle', 587.33, 659.25, 0.06, 0.08);
  }

  playChargeStep(ratio: number): void {
    if (this.muted) return;
    const now = this.platform.now();
    if (now - this.lastTickTime < 120) return;
    this.lastTickTime = now;
    const freq = 220 + ratio * 240;
    this.tone('sine', freq, freq * 1.06, 0.06, 0.032);
  }

  playSweetSpotCue(): void {
    // Crisp bronze chime entering 天人合一
    this.tone('sine', 783.99, 1046.5, 0.16, 0.13);
    this.tone('triangle', 1174.66, 1174.66, 0.11, 0.07, 0.02);
  }

  playBurstLight(): void {
    this.tone('triangle', 290, 140, 0.11, 0.13);
    this.tone('sine', 523.25, 392.0, 0.09, 0.07);
  }

  playBurstMid(): void {
    this.notifySfxDuck(200);
    this.tone('triangle', 340, 110, 0.18, 0.19);
    this.tone('sawtooth', 523.25, 261.63, 0.1, 0.09);
  }

  playBurstGolden(): void {
    this.notifySfxDuck(320);
    // High-priority punch: sub-thump + metallic crack + pentatonic chord (#032, #165)
    this.tone('sawtooth', 190, 65, 0.24, 0.24);
    this.tone('square', 920, 280, 0.07, 0.14);
    this.tone('triangle', 523.25, 783.99, 0.22, 0.16, 0.015);
    this.tone('sine', 1046.5, 1318.5, 0.26, 0.12, 0.03);
  }

  playMisfire(): void {
    this.notifySfxDuck(220);
    // Generic error / insufficient-funds / blocked-action audio cue
    this.tone('sawtooth', 160, 72, 0.22, 0.16);
    this.tone('square', 110, 65, 0.16, 0.09, 0.03);
  }

  playChainPop(comboIndex: number): void {
    const now = this.platform.now();
    if (now - this.lastChainTime < 38) return;
    this.lastChainTime = now;
    const idx = Math.min(PENTATONIC_HZ.length - 1, Math.max(0, comboIndex));
    const freq = PENTATONIC_HZ[idx];
    this.tone('triangle', freq, freq * 1.03, 0.12, 0.13);
    this.tone('sine', freq * 2, freq * 1.5, 0.09, 0.055);
  }

  playBulletErase(): void {
    const now = this.platform.now();
    if (now - this.lastEraseTime < 48) return;
    this.lastEraseTime = now;
    this.tone('sine', 880, 1174.66, 0.045, 0.04);
  }

  playXpPickup(): void {
    const now = this.platform.now();
    if (now - this.lastXpTime < 58) return;
    this.lastXpTime = now;
    this.tone('sine', 659.25, 783.99, 0.05, 0.045);
  }

  playPlayerHit(): void {
    this.notifySfxDuck(320);
    this.tone('sawtooth', 240, 68, 0.28, 0.26);
    this.tone('square', 150, 58, 0.24, 0.16, 0.02);
  }

  playLevelUp(): void {
    this.notifySfxDuck(300);
    this.tone('triangle', 392.0, 392.0, 0.12, 0.13, 0);
    this.tone('triangle', 523.25, 523.25, 0.12, 0.14, 0.08);
    this.tone('sine', 659.25, 783.99, 0.24, 0.16, 0.16);
  }

  playBossWarning(): void {
    this.notifySfxDuck(450);
    this.tone('sawtooth', 130, 110, 0.3, 0.18, 0);
    this.tone('sawtooth', 130, 110, 0.32, 0.2, 0.34);
  }

  playBossBreak(): void {
    this.notifySfxDuck(420);
    this.tone('sawtooth', 320, 75, 0.34, 0.26);
    this.tone('triangle', 783.99, 1046.5, 0.32, 0.18, 0.03);
  }

  playVictory(): void {
    this.notifySfxDuck(600);
    const notes = [392.0, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.tone('triangle', f, f, 0.28, 0.15, i * 0.09);
    });
  }

  playForgeStrike(step: number): void {
    const base = 420 + step * 110;
    this.tone('square', base * 1.6, base * 0.85, 0.09, 0.14);
    this.tone('triangle', base, base * 0.72, 0.14, 0.16);
  }

  playForgeSuccess(): void {
    this.tone('triangle', 523.25, 523.25, 0.18, 0.16, 0);
    this.tone('triangle', 659.25, 659.25, 0.2, 0.15, 0.06);
    this.tone('sine', 783.99, 1046.5, 0.28, 0.18, 0.12);
  }

  playForgeGreat(): void {
    this.notifySfxDuck(340);
    this.tone('sawtooth', 320, 110, 0.22, 0.2);
    this.tone('triangle', 659.25, 659.25, 0.22, 0.17, 0.03);
    this.tone('sine', 1046.5, 1318.5, 0.34, 0.2, 0.08);
    this.tone('sine', 1567.98, 1567.98, 0.3, 0.14, 0.14);
  }

  playForgeFail(): void {
    this.notifySfxDuck(300);
    this.tone('sawtooth', 145, 52, 0.3, 0.24);
    this.tone('square', 96, 48, 0.24, 0.14, 0.04);
  }

  playTribulationStart(): void {
    this.notifySfxDuck(380);
    this.tone('sawtooth', 110, 146.83, 0.32, 0.18, 0);
    this.tone('triangle', 392.0, 523.25, 0.26, 0.14, 0.08);
  }

  playTribulationBolt(): void {
    this.notifySfxDuck(240);
    this.tone('sawtooth', 260, 72, 0.18, 0.19, 0);
    this.tone('square', 980, 220, 0.09, 0.11, 0);
  }

  playAscension(): void {
    this.notifySfxDuck(520);
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      this.tone('triangle', f, f * 1.04, 0.28, 0.16, i * 0.055);
    });
    this.tone('sine', 261.63, 130.81, 0.28, 0.16, 0);
  }

  playAnvilClang(combo: number, tier: number): void {
    const pitchBoost = Math.min(8, Math.max(0, combo)) * 34;
    const tierMult = 1 + Math.max(0, tier) * 0.08;
    const root = (440 + pitchBoost) * tierMult;
    this.tone('square', root * 1.5, root * 0.9, 0.08, 0.14);
    this.tone('triangle', root, root * 0.78, 0.16, 0.17);
    this.tone('sine', root * 2.0, root * 1.98, 0.18, 0.07, 0.01);
  }

  playAnvilMegaCrit(): void {
    this.notifySfxDuck(340);
    this.tone('sawtooth', 240, 88, 0.24, 0.22);
    this.tone('triangle', 659.25, 659.25, 0.22, 0.17, 0.02);
    this.tone('sine', 1046.5, 1567.98, 0.36, 0.2, 0.06);
    this.tone('triangle', 1318.5, 1318.5, 0.3, 0.14, 0.12);
  }

  playAnvilMutate(): void {
    this.notifySfxDuck(260);
    const notes = [523.25, 622.25, 783.99, 1174.66];
    notes.forEach((f, i) => {
      this.tone('sine', f, f * 1.08, 0.14, 0.13, i * 0.04);
    });
  }

  playAnvilFrenzyIgnite(): void {
    this.notifySfxDuck(360);
    this.tone('sawtooth', 180, 520, 0.26, 0.18, 0);
    this.tone('triangle', 783.99, 1046.5, 0.28, 0.18, 0.08);
    this.tone('sine', 1567.98, 1567.98, 0.25, 0.12, 0.15);
  }

  playAnvilShatter(): void {
    this.notifySfxDuck(380);
    this.tone('sawtooth', 190, 50, 0.34, 0.25);
    this.tone('square', 420, 68, 0.18, 0.15, 0.02);
    this.tone('triangle', 110, 44, 0.28, 0.16, 0.05);
  }

  /** Four-note golden pentatonic arpeggio announcing an immortal skill draft card. */
  playLegendaryChime(): void {
    this.notifySfxDuck(340);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.tone('triangle', f, f * 1.02, 0.24, 0.14, i * 0.055);
    });
    this.tone('sine', 2093.0, 2093.0, 0.24, 0.07, 0.165);
  }
}
