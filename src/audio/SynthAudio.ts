import type { AudioContextLike, PlatformAdapter } from '../platform/types';

// 15-note 2-octave+ pentatonic Guofeng scale (C4..A6)
const PENTATONIC_HZ = [
  261.63, 293.66, 329.63, 392.0, 440.0,
  523.25, 587.33, 659.25, 783.99, 880.0,
  1046.5, 1174.66, 1318.51, 1567.98, 1760.0,
];

/** Voice priority tiers per Sakurai #032: 0=critical, 1=high, 2=medium, 3=low tick. */
export type VoicePriority = 0 | 1 | 2 | 3;

interface ActiveVoice {
  priority: VoicePriority;
  stop: () => void;
}

const STREAK_RESET_MS = 450;

/**
 * Procedural Web Audio synthesizer adhering to Sakurai sound principles:
 * - #032 Priority-tiered gain & voice preemption (kill/hit/parry > burst > chain > pickup/tick)
 * - #165 Sharp attack transient + controlled tail so dense chains stay crisp
 */
export class SynthAudio {
  private ctx: AudioContextLike | null = null;
  private platform: PlatformAdapter;
  private muted = false;
  private suspended = false;
  private lastTickTime = 0;
  private lastChainTime = 0;
  private lastXpTime = 0;
  private lastEraseTime = 0;
  private lastGrazeTime = 0;
  private xpStreak = 0;
  private eraseStreak = 0;
  private voices: ActiveVoice[] = [];
  private readonly maxVoices = 16;
  private readonly softCapP2 = 12;
  private readonly softCapP3 = 10;
  /** Optional ducking callback invoked on prominent SFX triggers (duration in ms). */
  onSfxTrigger?: (duckMs: number) => void;

  constructor(platform: PlatformAdapter, muted = false) {
    this.platform = platform;
    this.muted = muted;
  }

  getAudioContext(): AudioContextLike | null {
    return this.ctx;
  }

  getActiveVoiceCount(): number {
    return this.voices.length;
  }

  private preemptOldest(minPriority: VoicePriority): boolean {
    for (let p = 3; p >= minPriority; p--) {
      for (let i = 0; i < this.voices.length; i++) {
        if (this.voices[i].priority === p) {
          this.voices[i].stop();
          return true;
        }
      }
    }
    return false;
  }

  private reserveVoiceSlot(priority: VoicePriority): boolean {
    const count = this.voices.length;
    if (priority === 3) {
      return count < this.softCapP3;
    }
    if (priority === 2) {
      if (count < this.softCapP2) return true;
      return this.preemptOldest(3);
    }
    if (count < this.maxVoices) return true;
    return this.preemptOldest(priority === 0 ? 2 : 3);
  }

  private notifySfxDuck(duckMs: number): void {
    if (!this.muted && !this.suspended) {
      this.onSfxTrigger?.(duckMs);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setSuspended(suspended: boolean): void {
    if (this.suspended === suspended) return;
    this.suspended = suspended;
    if (suspended) {
      try {
        void this.ctx?.suspend?.();
      } catch {
        // Ignore suspend failure
      }
      return;
    }
    if (!this.muted && this.ctx && this.ctx.state === 'suspended') {
      try {
        void this.ctx.resume?.();
      } catch {
        // Ignore resume failure
      }
    }
  }

  onHide(): void {
    this.setSuspended(true);
  }

  onShow(): void {
    this.setSuspended(false);
  }

  unlock(): void {
    if (this.muted || this.suspended) return;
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
    priority: VoicePriority = 2,
  ): void {
    if (this.muted || this.suspended) return;
    if (!this.reserveVoiceSlot(priority)) return;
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

      let cleaned = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const entry: ActiveVoice = {
        priority,
        stop: () => {
          try {
            osc.stop(ctx.currentTime);
          } catch {
            // Ignore already stopped oscillator
          }
          cleanup();
        },
      };
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        if (timer !== undefined) {
          globalThis.clearTimeout?.(timer);
          timer = undefined;
        }
        const idx = this.voices.indexOf(entry);
        if (idx !== -1) this.voices.splice(idx, 1);
        try {
          osc.disconnect?.();
          gain.disconnect?.();
        } catch {
          // Ignore already disconnected nodes
        }
      };
      this.voices.push(entry);
      osc.onended = cleanup;
      timer = globalThis.setTimeout?.(cleanup, Math.ceil((delay + duration + 0.15) * 1000));
      osc.start(t0);
      osc.stop(t0 + duration + 0.01);
    } catch {
      // Keep gameplay resilient if audio context drops
    }
  }

  playUiClick(): void {
    this.tone('triangle', 587.33, 659.25, 0.06, 0.08, 0, 2);
  }

  playChargeStep(ratio: number): void {
    if (this.muted || this.suspended) return;
    const now = this.platform.now();
    if (now - this.lastTickTime < 120) return;
    this.lastTickTime = now;
    const freq = 220 + ratio * 240;
    this.tone('sine', freq, freq * 1.06, 0.06, 0.032, 0, 3);
  }

  playSweetSpotCue(): void {
    // Crisp bronze chime entering 天人合一
    this.tone('sine', 783.99, 1046.5, 0.16, 0.13, 0, 1);
    this.tone('triangle', 1174.66, 1174.66, 0.11, 0.07, 0.02, 1);
  }

  playBurstLight(): void {
    this.tone('triangle', 290, 140, 0.11, 0.13, 0, 2);
    this.tone('sine', 523.25, 392.0, 0.09, 0.07, 0, 2);
  }

  playBurstMid(): void {
    this.notifySfxDuck(200);
    this.tone('triangle', 340, 110, 0.18, 0.19, 0, 2);
    this.tone('sawtooth', 523.25, 261.63, 0.1, 0.09, 0, 2);
  }

  playBurstGolden(): void {
    this.notifySfxDuck(320);
    // High-priority punch: sub-thump + metallic crack + pentatonic chord (#032, #165)
    this.tone('sawtooth', 190, 65, 0.24, 0.24, 0, 1);
    this.tone('square', 920, 280, 0.07, 0.14, 0, 1);
    this.tone('triangle', 523.25, 783.99, 0.22, 0.16, 0.015, 1);
    this.tone('sine', 1046.5, 1318.5, 0.26, 0.12, 0.03, 1);
  }

  playMisfire(): void {
    this.notifySfxDuck(220);
    // Generic error / insufficient-funds / blocked-action audio cue
    this.tone('sawtooth', 160, 72, 0.22, 0.16, 0, 1);
    this.tone('square', 110, 65, 0.16, 0.09, 0.03, 1);
  }

  playChainPop(comboIndex: number): void {
    if (this.muted || this.suspended) return;
    const now = this.platform.now();
    if (now - this.lastChainTime < 32) return;
    this.lastChainTime = now;
    const safeCombo = Math.max(0, Math.floor(comboIndex));
    const idx = Math.min(PENTATONIC_HZ.length - 1, safeCombo);
    const freq = PENTATONIC_HZ[idx];
    this.tone('triangle', freq, freq * 1.03, 0.11, 0.13, 0, 2);
    this.tone('sine', Math.min(3600, freq * 2), freq * 1.5, 0.08, 0.055, 0, 2);
    if (safeCombo >= 5) {
      this.tone('triangle', Math.min(3520, freq * 1.5), Math.min(3520, freq * 1.52), 0.095, 0.065, 0.012, 2);
    }
    if (safeCombo >= 10) {
      this.tone('triangle', Math.min(4186, freq * 2), Math.min(4186, freq * 2.02), 0.1, 0.06, 0.022, 2);
    }
  }

  playBulletErase(count?: number): void {
    if (this.muted || this.suspended) return;
    const now = this.platform.now();
    if (now - this.lastEraseTime < 48) return;
    this.eraseStreak = now - this.lastEraseTime <= STREAK_RESET_MS ? Math.min(7, this.eraseStreak + 1) : 0;
    this.lastEraseTime = now;
    const step = count !== undefined ? Math.min(7, Math.max(0, Math.floor(count) - 1)) : this.eraseStreak;
    const freq = PENTATONIC_HZ[Math.min(PENTATONIC_HZ.length - 1, 7 + step)];
    this.tone('sine', freq, freq * 1.18, 0.05, 0.042, 0, 3);
  }

  playXpPickup(streak?: number): void {
    if (this.muted || this.suspended) return;
    const now = this.platform.now();
    if (now - this.lastXpTime < 58) return;
    this.xpStreak = now - this.lastXpTime <= STREAK_RESET_MS ? Math.min(9, this.xpStreak + 1) : 0;
    this.lastXpTime = now;
    const step = streak !== undefined ? Math.max(0, Math.floor(streak)) % 10 : this.xpStreak;
    const freq = PENTATONIC_HZ[Math.min(PENTATONIC_HZ.length - 1, 5 + step)];
    this.tone('sine', freq, freq * 1.12, 0.05, 0.045, 0, 3);
  }

  /** Crisp rising electric spark tick on bullet/dash graze (`擦弹蓄灵`). */
  playGrazeTick(streak: number): void {
    if (this.muted || this.suspended) return;
    const now = this.platform.now();
    if (now - this.lastGrazeTime < 42) return;
    this.lastGrazeTime = now;
    const s = Math.max(1, Math.floor(streak));
    const idx = Math.min(PENTATONIC_HZ.length - 1, 6 + (s - 1));
    const freq = PENTATONIC_HZ[idx];
    this.tone('triangle', freq * 1.15, Math.min(3800, freq * 1.45), 0.04, 0.058, 0, 3);
    if (s % 5 === 0) {
      this.tone('sine', Math.min(4186, freq * 2), Math.min(4186, freq * 2.04), 0.055, 0.04, 0, 3);
    }
  }

  /** High-priority metallic blade ring on manual close-range Just-Parry (`刹那破弹`). */
  playJustParry(): void {
    this.notifySfxDuck(260);
    this.tone('square', 1567.98, 783.99, 0.045, 0.15, 0, 1);
    this.tone('triangle', 1046.5, 1318.51, 0.18, 0.18, 0.008, 1);
    this.tone('sine', 2093.0, 2637.02, 0.16, 0.1, 0.018, 1);
  }

  playPlayerHit(): void {
    this.notifySfxDuck(320);
    this.tone('sawtooth', 240, 68, 0.28, 0.26, 0, 0);
    this.tone('square', 150, 58, 0.24, 0.16, 0.02, 0);
  }

  playLevelUp(): void {
    this.notifySfxDuck(300);
    this.tone('triangle', 392.0, 392.0, 0.12, 0.13, 0, 1);
    this.tone('triangle', 523.25, 523.25, 0.12, 0.14, 0.08, 1);
    this.tone('sine', 659.25, 783.99, 0.24, 0.16, 0.16, 1);
  }

  playBossWarning(): void {
    this.notifySfxDuck(450);
    this.tone('sawtooth', 130, 110, 0.3, 0.18, 0, 0);
    this.tone('sawtooth', 130, 110, 0.32, 0.2, 0.34, 0);
  }

  playBossBreak(): void {
    this.notifySfxDuck(420);
    this.tone('sawtooth', 320, 75, 0.34, 0.26, 0, 0);
    this.tone('triangle', 783.99, 1046.5, 0.32, 0.18, 0.03, 0);
  }

  playVictory(): void {
    this.notifySfxDuck(600);
    const notes = [392.0, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.tone('triangle', f, f, 0.28, 0.15, i * 0.09, 0);
    });
  }

  playForgeStrike(step: number): void {
    const base = 420 + step * 110;
    this.tone('square', base * 1.6, base * 0.85, 0.09, 0.14, 0, 2);
    this.tone('triangle', base, base * 0.72, 0.14, 0.16, 0, 2);
  }

  playForgeSuccess(): void {
    this.tone('triangle', 523.25, 523.25, 0.18, 0.16, 0, 2);
    this.tone('triangle', 659.25, 659.25, 0.2, 0.15, 0.06, 2);
    this.tone('sine', 783.99, 1046.5, 0.28, 0.18, 0.12, 2);
  }

  playForgeGreat(): void {
    this.notifySfxDuck(340);
    this.tone('sawtooth', 320, 110, 0.22, 0.2, 0, 1);
    this.tone('triangle', 659.25, 659.25, 0.22, 0.17, 0.03, 1);
    this.tone('sine', 1046.5, 1318.5, 0.34, 0.2, 0.08, 1);
    this.tone('sine', 1567.98, 1567.98, 0.3, 0.14, 0.14, 1);
  }

  playForgeFail(): void {
    this.notifySfxDuck(300);
    this.tone('sawtooth', 145, 52, 0.3, 0.24, 0, 0);
    this.tone('square', 96, 48, 0.24, 0.14, 0.04, 0);
  }

  playTribulationStart(): void {
    this.notifySfxDuck(380);
    this.tone('sawtooth', 110, 146.83, 0.32, 0.18, 0, 0);
    this.tone('triangle', 392.0, 523.25, 0.26, 0.14, 0.08, 0);
  }

  playTribulationBolt(): void {
    this.notifySfxDuck(240);
    this.tone('sawtooth', 260, 72, 0.18, 0.19, 0, 1);
    this.tone('square', 980, 220, 0.09, 0.11, 0, 1);
  }

  playAscension(): void {
    this.notifySfxDuck(520);
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      this.tone('triangle', f, f * 1.04, 0.28, 0.16, i * 0.055, 0);
    });
    this.tone('sine', 261.63, 130.81, 0.28, 0.16, 0, 0);
  }

  playAnvilClang(combo: number, tier: number): void {
    const pitchBoost = Math.min(8, Math.max(0, combo)) * 34;
    const tierMult = 1 + Math.max(0, tier) * 0.08;
    const root = (440 + pitchBoost) * tierMult;
    this.tone('square', root * 1.5, root * 0.9, 0.08, 0.14, 0, 2);
    this.tone('triangle', root, root * 0.78, 0.16, 0.17, 0, 2);
    this.tone('sine', root * 2.0, root * 1.98, 0.18, 0.07, 0.01, 2);
  }

  playAnvilMegaCrit(): void {
    this.notifySfxDuck(340);
    this.tone('sawtooth', 240, 88, 0.24, 0.22, 0, 0);
    this.tone('triangle', 659.25, 659.25, 0.22, 0.17, 0.02, 0);
    this.tone('sine', 1046.5, 1567.98, 0.36, 0.2, 0.06, 0);
    this.tone('triangle', 1318.5, 1318.5, 0.3, 0.14, 0.12, 0);
  }

  playAnvilMutate(): void {
    this.notifySfxDuck(260);
    const notes = [523.25, 622.25, 783.99, 1174.66];
    notes.forEach((f, i) => {
      this.tone('sine', f, f * 1.08, 0.14, 0.13, i * 0.04, 1);
    });
  }

  playAnvilFrenzyIgnite(): void {
    this.notifySfxDuck(360);
    this.tone('sawtooth', 180, 520, 0.26, 0.18, 0, 0);
    this.tone('triangle', 783.99, 1046.5, 0.28, 0.18, 0.08, 0);
    this.tone('sine', 1567.98, 1567.98, 0.25, 0.12, 0.15, 0);
  }

  playAnvilShatter(): void {
    this.notifySfxDuck(380);
    this.tone('sawtooth', 190, 50, 0.34, 0.25, 0, 0);
    this.tone('square', 420, 68, 0.18, 0.15, 0.02, 0);
    this.tone('triangle', 110, 44, 0.28, 0.16, 0.05, 0);
  }

  /** Four-note golden pentatonic arpeggio announcing an immortal skill draft card. */
  playLegendaryChime(): void {
    this.notifySfxDuck(340);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.tone('triangle', f, f * 1.02, 0.24, 0.14, i * 0.055, 1);
    });
    this.tone('sine', 2093.0, 2093.0, 0.24, 0.07, 0.165, 1);
  }
}
