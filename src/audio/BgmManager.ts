import type {
  AudioContextLike,
  BgmPlayerLike,
  GainLike,
  PlatformAdapter,
} from '../platform/types';
import type { SynthAudio } from './SynthAudio';

export type BgmMode = 'hub' | 'combat' | 'boss';
export type BgmOverlay = 'frenzy' | 'tribulation';

const CROSSFADE_SEC = 0.45;
const PROCEDURAL_HALF_FADE_SEC = CROSSFADE_SEC * 0.5;
const DUCK_GAIN_FLOOR = 0.52;
const DEFAULT_DUCK_MS = 260;
const DEFAULT_BASE_VOLUME = 0.42;

// D-major / B-minor Guofeng pentatonic (D4..F#5)
const HUB_GUZHENG_HZ = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99];
const HUB_FLUTE_HZ = [440.0, 493.88, 587.33, 493.88, 440.0, 369.99, 329.63, 293.66];
const HUB_DRONE_HZ = [73.42, 110.0, 82.41, 73.42]; // D2, A2, E2, D2

// D-minor Guofeng pentatonic (D4..F5) for combat & boss
const COMBAT_OSTINATO_HZ = [293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 440.0, 392.0];
const COMBAT_MELODY_HZ = [587.33, 523.25, 440.0, 523.25, 659.25, 587.33, 440.0, 349.23];
const BOSS_RIFF_HZ = [293.66, 440.0, 466.16, 440.0, 349.23, 329.63, 293.66, 261.63];
const BOSS_BELL_HZ = [587.33, 880.0, 932.33, 783.99];

const FRENZY_ARPEGGIO_HZ = [587.33, 659.25, 783.99, 880.0, 1046.5, 880.0, 783.99, 659.25];

interface PlayerTrack {
  mode: BgmMode;
  player: BgmPlayerLike;
  fade: number;
  playable: boolean;
  awaitingUnlock: boolean;
  destroyed: boolean;
}

/**
 * Hybrid A3 Background Music Manager for 《灵阵破煞》:
 * 1. Primary playback via platform MP3 player (`assets/audio/bgm-<mode>.mp3`) with 450ms crossfade.
 * 2. Automatic seamless fallback to a procedural Guofeng Web Audio sequencer sharing
 *    `SynthAudio`'s `AudioContextLike` whenever MP3 assets are absent, fail, or await unlock.
 * 3. Real-time procedural dynamic overlays (`'frenzy'`, `'tribulation'`) + SFX ducking (`0.52x`).
 */
export class BgmManager {
  private readonly platform: PlatformAdapter;
  private readonly synthAudio?: SynthAudio;
  private readonly baseVolume: number;

  private mode: BgmMode = 'hub';
  private started = false;
  private muted = false;
  private hidden = false;
  private unlocked = false;

  private ownedCtx: AudioContextLike | null = null;
  private procGain: GainLike | null = null;
  private overlayGain: GainLike | null = null;
  private boundCtx: AudioContextLike | null = null;

  private activeTrack: PlayerTrack | null = null;
  private outgoingTrack: PlayerTrack | null = null;
  private readonly failedModes = new Set<BgmMode>();

  // Crossfade & ducking envelopes
  private proceduralMix = 0;
  private seqDisplayMode: BgmMode = 'hub';
  private seqModeGain = 1;
  private seqFadingOut = false;

  private duckGain = 1;
  private duckDurationSec = 0;
  private duckElapsedSec = 0;

  // Dynamic overlays
  private readonly overlays = new Set<BgmOverlay>();

  // Procedural sequencer timing accumulators
  private seqAccumSec = 0;
  private seqStep = 0;
  private frenzyAccumSec = 0;
  private frenzyStep = 0;
  private tribAccumSec = 0;
  private tribStep = 0;

  private activeVoices = 0;
  private readonly maxVoices = 12;
  private readonly scheduledCleanups: Array<{ endTime: number; cleanup: () => void }> = [];

  constructor(
    platform: PlatformAdapter,
    synthAudio?: SynthAudio,
    muted = false,
    baseVolume = DEFAULT_BASE_VOLUME,
  ) {
    this.platform = platform;
    this.synthAudio = synthAudio;
    this.muted = muted;
    this.baseVolume = Math.max(0.05, Math.min(1, baseVolume));

    if (synthAudio && !synthAudio.onSfxTrigger) {
      synthAudio.onSfxTrigger = (duckMs: number) => {
        this.duck(duckMs);
      };
    }
  }

  getMode(): BgmMode {
    return this.mode;
  }

  isMuted(): boolean {
    return this.muted;
  }

  hasOverlay(overlay: BgmOverlay): boolean {
    return this.overlays.has(overlay);
  }

  getOverlays(): ReadonlySet<BgmOverlay> {
    return this.overlays;
  }

  getDuckMultiplier(): number {
    return this.duckGain;
  }

  isUsingProceduralFallback(): boolean {
    return (
      !this.activeTrack ||
      !this.activeTrack.playable ||
      this.activeTrack.awaitingUnlock ||
      this.proceduralMix > 0.05
    );
  }

  getEffectiveVolume(): number {
    if (this.muted || this.hidden || !this.unlocked) return 0;
    const overlayTrim = this.overlays.size > 0 ? 0.88 : 1;
    return this.baseVolume * this.duckGain * overlayTrim;
  }

  setMode(mode: BgmMode): void {
    const modeChanged = this.mode !== mode;
    this.mode = mode;

    if (!this.started) {
      this.seqDisplayMode = mode;
      if (this.unlocked) {
        this.startMode(mode, false);
      }
      return;
    }

    if (!modeChanged) return;
    this.startMode(mode, true);
  }

  setOverlay(overlay: BgmOverlay, active: boolean): void {
    if (active) {
      if (!this.overlays.has(overlay)) {
        this.overlays.add(overlay);
        if (overlay === 'frenzy') {
          this.frenzyAccumSec = 0;
          this.frenzyStep = 0;
        } else if (overlay === 'tribulation') {
          this.tribAccumSec = 0;
          this.tribStep = 0;
        }
      }
    } else {
      this.overlays.delete(overlay);
    }
  }

  clearOverlays(): void {
    this.overlays.clear();
  }

  setMuted(muted: boolean): void {
    if (this.muted === muted) return;
    this.muted = muted;

    if (muted) {
      this.pauseActivePlayers();
      this.applyAudioGains(0);
    } else if (!this.hidden && this.unlocked) {
      this.resumePlayback();
    }
  }

  onHide(): void {
    this.hidden = true;
    if (this.outgoingTrack) {
      this.destroyTrack(this.outgoingTrack);
      this.outgoingTrack = null;
    }
    this.pauseActivePlayers();
    this.applyAudioGains(0);
  }

  onShow(): void {
    this.hidden = false;
    if (!this.muted && this.unlocked) {
      this.resumePlayback();
    }
  }

  unlock(): void {
    this.unlocked = true;
    const ctx = this.ensureAudioContext();
    if (ctx && ctx.state === 'suspended') {
      try {
        void ctx.resume?.();
      } catch {
        // Ignore resume failure
      }
    }

    if (!this.started) {
      this.startMode(this.mode, false);
      return;
    }

    if (!this.muted && !this.hidden) {
      if (this.activeTrack && this.activeTrack.awaitingUnlock && !this.activeTrack.destroyed) {
        this.tryPlayTrack(this.activeTrack);
      }
    }
  }

  duck(durationMs = DEFAULT_DUCK_MS): void {
    if (this.muted || this.hidden) return;
    const sec = Math.max(0.05, durationMs / 1000);
    this.duckDurationSec = Math.max(this.duckDurationSec - this.duckElapsedSec, sec);
    this.duckElapsedSec = 0;
    this.duckGain = DUCK_GAIN_FLOOR;
  }

  update(dtSec: number): void {
    const dt = Math.min(0.1, Math.max(0, Number.isFinite(dtSec) ? dtSec : 0));

    this.pruneExpiredVoices();
    this.updateDuckEnvelope(dt);

    if (this.muted || this.hidden || !this.unlocked) {
      this.applyAudioGains(0);
      return;
    }

    const master = this.getEffectiveVolume();

    // Update outgoing MP3 player crossfade
    if (this.outgoingTrack) {
      this.outgoingTrack.fade = Math.max(0, this.outgoingTrack.fade - dt / CROSSFADE_SEC);
      this.setPlayerVolume(this.outgoingTrack.player, this.outgoingTrack.fade * master);
      if (this.outgoingTrack.fade <= 0) {
        this.destroyTrack(this.outgoingTrack);
        this.outgoingTrack = null;
      }
    }

    // Update active MP3 player vs procedural fallback crossfade
    const mp3Active =
      this.activeTrack !== null &&
      !this.activeTrack.destroyed &&
      this.activeTrack.playable &&
      !this.activeTrack.awaitingUnlock;

    if (mp3Active && this.activeTrack) {
      this.activeTrack.fade = Math.min(1, this.activeTrack.fade + dt / CROSSFADE_SEC);
      this.setPlayerVolume(this.activeTrack.player, this.activeTrack.fade * master);
      this.proceduralMix = Math.max(0, this.proceduralMix - dt / CROSSFADE_SEC);
    } else {
      this.proceduralMix = Math.min(1, this.proceduralMix + dt / CROSSFADE_SEC);
    }

    // Update procedural mode transition envelope (450ms total: 225ms out + 225ms in)
    if (this.seqDisplayMode !== this.mode) {
      this.seqFadingOut = true;
    }
    if (this.seqFadingOut) {
      this.seqModeGain = Math.max(0, this.seqModeGain - dt / PROCEDURAL_HALF_FADE_SEC);
      if (this.seqModeGain <= 0) {
        this.seqFadingOut = false;
        this.seqDisplayMode = this.mode;
        this.seqStep = 0;
        this.seqAccumSec = 0;
      }
    } else if (this.seqModeGain < 1) {
      this.seqModeGain = Math.min(1, this.seqModeGain + dt / PROCEDURAL_HALF_FADE_SEC);
    }

    this.ensureAudioContext();
    this.applyAudioGains(master);

    if (this.proceduralMix > 0.005) {
      this.stepProceduralSequencer(dt);
    }
    if (this.overlays.size > 0) {
      this.stepDynamicOverlays(dt);
    }
  }

  destroy(): void {
    this.started = false;
    this.overlays.clear();
    while (this.scheduledCleanups.length > 0) {
      this.scheduledCleanups.pop()?.cleanup();
    }
    this.activeVoices = 0;
    if (this.activeTrack) {
      this.destroyTrack(this.activeTrack);
      this.activeTrack = null;
    }
    if (this.outgoingTrack) {
      this.destroyTrack(this.outgoingTrack);
      this.outgoingTrack = null;
    }
    try {
      this.procGain?.disconnect?.();
      this.overlayGain?.disconnect?.();
    } catch {
      // Ignore disconnect failures
    }
    this.procGain = null;
    this.overlayGain = null;
    this.boundCtx = null;
  }

  private updateDuckEnvelope(dt: number): void {
    if (this.duckDurationSec <= 0) {
      this.duckGain = 1;
      return;
    }
    this.duckElapsedSec += dt;
    if (this.duckElapsedSec >= this.duckDurationSec) {
      this.duckDurationSec = 0;
      this.duckElapsedSec = 0;
      this.duckGain = 1;
      return;
    }

    const holdRatio = 0.3;
    const progress = this.duckElapsedSec / this.duckDurationSec;
    if (progress <= holdRatio) {
      this.duckGain = DUCK_GAIN_FLOOR;
    } else {
      const t = (progress - holdRatio) / (1 - holdRatio);
      // Smoothstep recovery from 0.52x back to 1.0x
      const eased = t * t * (3 - 2 * t);
      this.duckGain = DUCK_GAIN_FLOOR + (1 - DUCK_GAIN_FLOOR) * eased;
    }
  }

  private startMode(mode: BgmMode, crossfade: boolean): void {
    this.started = true;

    // Replace any pending outgoing track cleanly so we never leak players
    if (this.outgoingTrack) {
      this.destroyTrack(this.outgoingTrack);
      this.outgoingTrack = null;
    }

    if (this.activeTrack && !this.activeTrack.destroyed) {
      if (crossfade && this.activeTrack.playable && !this.activeTrack.awaitingUnlock) {
        this.outgoingTrack = this.activeTrack;
      } else {
        this.destroyTrack(this.activeTrack);
      }
      this.activeTrack = null;
    }

    if (!crossfade) {
      this.seqDisplayMode = mode;
      this.seqModeGain = 1;
      this.seqFadingOut = false;
      this.seqStep = 0;
      this.seqAccumSec = 0;
    }

    if (this.failedModes.has(mode)) {
      if (!crossfade) this.proceduralMix = 1;
      return;
    }

    const src = `assets/audio/bgm-${mode}.mp3`;
    const player = this.platform.createBgmPlayer?.(src) ?? null;
    if (!player) {
      if (!crossfade) this.proceduralMix = 1;
      return;
    }

    player.loop = true;
    this.setPlayerVolume(player, 0);

    const track: PlayerTrack = {
      mode,
      player,
      fade: crossfade ? 0 : 1,
      playable: false,
      awaitingUnlock: false,
      destroyed: false,
    };

    player.onCanPlay?.(() => {
      if (!track.destroyed) {
        track.playable = true;
      }
    });

    player.onError?.(() => {
      this.handleTrackLoadFailure(track);
    });

    this.activeTrack = track;
    if (!this.muted && !this.hidden) {
      this.tryPlayTrack(track);
    }
  }

  private tryPlayTrack(track: PlayerTrack): void {
    if (track.destroyed) return;
    try {
      const maybePromise = track.player.play();
      if (maybePromise && typeof (maybePromise as Promise<void>).then === 'function') {
        (maybePromise as Promise<void>)
          .then(() => {
            if (track.destroyed) return;
            track.playable = true;
            track.awaitingUnlock = false;
          })
          .catch((err: unknown) => {
            if (track.destroyed) return;
            const errName =
              typeof err === 'object' && err !== null && 'name' in err
                ? String((err as { name?: unknown }).name)
                : '';
            if (errName === 'NotAllowedError') {
              track.awaitingUnlock = true;
            } else {
              this.handleTrackLoadFailure(track);
            }
          });
      } else {
        // Synchronous / WeChat InnerAudioContext play(): optimistic until onError fires
        track.playable = true;
        track.awaitingUnlock = false;
      }
    } catch {
      this.handleTrackLoadFailure(track);
    }
  }

  private handleTrackLoadFailure(track: PlayerTrack): void {
    if (track.destroyed) return;
    this.failedModes.add(track.mode);
    this.destroyTrack(track);
    if (this.activeTrack === track) {
      this.activeTrack = null;
    }
    if (this.outgoingTrack === track) {
      this.outgoingTrack = null;
    }
  }

  private destroyTrack(track: PlayerTrack): void {
    if (track.destroyed) return;
    track.destroyed = true;
    try {
      track.player.pause();
      track.player.stop?.();
      track.player.destroy?.();
    } catch {
      // Ignore cleanup errors
    }
  }

  private pauseActivePlayers(): void {
    try {
      this.activeTrack?.player.pause();
      this.outgoingTrack?.player.pause();
    } catch {
      // Ignore pause errors
    }
  }

  private resumePlayback(): void {
    const ctx = this.ensureAudioContext();
    if (ctx && ctx.state === 'suspended') {
      try {
        void ctx.resume?.();
      } catch {
        // Ignore resume failure
      }
    }
    if (this.activeTrack && !this.activeTrack.destroyed) {
      this.tryPlayTrack(this.activeTrack);
    }
  }

  private setPlayerVolume(player: BgmPlayerLike, volume: number): void {
    try {
      player.volume = Math.max(0, Math.min(1, volume));
    } catch {
      // Ignore volume assignment error
    }
  }

  private ensureAudioContext(): AudioContextLike | null {
    const shared = this.synthAudio?.getAudioContext() ?? null;
    let ctx = shared ?? this.ownedCtx;

    if (!ctx) {
      if (this.synthAudio && !this.muted) {
        this.synthAudio.unlock();
        ctx = this.synthAudio.getAudioContext();
      }
      if (!ctx) {
        this.ownedCtx = this.platform.createAudioContext();
        ctx = this.ownedCtx;
      }
    }

    if (ctx && ctx !== this.boundCtx) {
      this.bindGainNodes(ctx);
    }
    return ctx;
  }

  private bindGainNodes(ctx: AudioContextLike): void {
    try {
      this.procGain?.disconnect?.();
      this.overlayGain?.disconnect?.();
    } catch {
      // Ignore
    }
    this.boundCtx = ctx;
    try {
      this.procGain = ctx.createGain();
      this.procGain.connect(ctx.destination);
      this.overlayGain = ctx.createGain();
      this.overlayGain.connect(ctx.destination);
      this.applyAudioGains(this.getEffectiveVolume());
    } catch {
      this.procGain = null;
      this.overlayGain = null;
    }
  }

  private applyAudioGains(master: number): void {
    const ctx = this.boundCtx;
    if (!ctx) return;

    const procVol = Math.max(0, Math.min(1, master * this.proceduralMix * this.seqModeGain));
    const overVol = Math.max(0, Math.min(1, master));

    this.writeGain(this.procGain, procVol, ctx.currentTime);
    this.writeGain(this.overlayGain, overVol, ctx.currentTime);
  }

  private writeGain(node: GainLike | null, value: number, currentTime: number): void {
    if (!node) return;
    try {
      node.gain.value = value;
      node.gain.setValueAtTime(value, currentTime);
    } catch {
      // Ignore gain update error
    }
  }

  private pruneExpiredVoices(): void {
    const ctx = this.boundCtx;
    if (!ctx || this.scheduledCleanups.length === 0) return;
    const now = ctx.currentTime;
    for (let i = this.scheduledCleanups.length - 1; i >= 0; i--) {
      if (now >= this.scheduledCleanups[i].endTime) {
        const entry = this.scheduledCleanups[i];
        this.scheduledCleanups.splice(i, 1);
        entry.cleanup();
      }
    }
  }

  private scheduleTone(
    targetGain: GainLike | null,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    peakGain: number,
    attackSec = 0.008,
    delaySec = 0,
  ): void {
    this.pruneExpiredVoices();
    const ctx = this.boundCtx;
    if (!ctx || !targetGain) return;
    if (this.activeVoices >= this.maxVoices) return;

    try {
      const t0 = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = type;

      const f0 = Math.max(32, freqStart);
      const f1 = Math.max(32, freqEnd);
      osc.frequency.setValueAtTime(f0, t0);
      if (f1 !== f0) {
        osc.frequency.exponentialRampToValueAtTime(f1, t0 + durationSec);
      }

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(Math.max(0.0002, peakGain), t0 + attackSec);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

      osc.connect(env);
      env.connect(targetGain);
      this.activeVoices += 1;

      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        this.activeVoices = Math.max(0, this.activeVoices - 1);
        try {
          osc.disconnect?.();
          env.disconnect?.();
        } catch {
          // Ignore cleanup errors
        }
      };

      const endTime = t0 + durationSec + 0.02;
      this.scheduledCleanups.push({ endTime, cleanup });
      osc.onended = cleanup;
      globalThis.setTimeout?.(cleanup, Math.ceil((delaySec + durationSec + 0.12) * 1000));
      osc.start(t0);
      osc.stop(t0 + durationSec + 0.01);
    } catch {
      // Keep audio resilient if context fails
    }
  }

  private getStepDurationSec(mode: BgmMode): number {
    if (mode === 'hub') return 0.192; // ~78 BPM 16th/8th feel
    if (mode === 'combat') return 0.119; // ~126 BPM
    return 0.101; // ~148 BPM boss
  }

  private stepProceduralSequencer(dt: number): void {
    const stepDur = this.getStepDurationSec(this.seqDisplayMode);
    this.seqAccumSec += dt;

    let stepsRun = 0;
    while (this.seqAccumSec >= stepDur && stepsRun < 2) {
      this.seqAccumSec -= stepDur;
      this.triggerModeStep(this.seqDisplayMode, this.seqStep);
      this.seqStep = (this.seqStep + 1) % 32;
      stepsRun += 1;
    }
    if (this.seqAccumSec >= stepDur) {
      this.seqAccumSec %= stepDur;
    }
  }

  private triggerModeStep(mode: BgmMode, step: number): void {
    if (mode === 'hub') {
      // Warm bass drone on phrase roots
      if (step % 8 === 0) {
        const droneHz = HUB_DRONE_HZ[Math.floor(step / 8) % HUB_DRONE_HZ.length];
        this.scheduleTone(this.procGain, 'sine', droneHz, droneHz, 1.45, 0.24, 0.14);
        this.scheduleTone(this.procGain, 'sine', droneHz * 1.5, droneHz * 1.5, 1.25, 0.08, 0.2);
      }
      // Guzheng pentatonic arpeggio
      if (step % 2 === 0) {
        const pattern = [0, 2, 3, 5, 4, 3, 2, 1, 0, 3, 5, 7, 6, 5, 3, 2];
        const noteHz = HUB_GUZHENG_HZ[pattern[(step / 2) % pattern.length]];
        this.scheduleTone(this.procGain, 'triangle', noteHz, noteHz * 0.997, 0.44, 0.16, 0.006);
        this.scheduleTone(this.procGain, 'sine', noteHz * 2, noteHz * 2, 0.22, 0.05, 0.005);
      }
      // Bamboo flute (Dizi) lyrical motif
      if (step % 4 === 0) {
        const fluteIdx = Math.floor(step / 4) % HUB_FLUTE_HZ.length;
        const fluteHz = HUB_FLUTE_HZ[fluteIdx];
        this.scheduleTone(this.procGain, 'sine', fluteHz * 0.992, fluteHz, 0.68, 0.12, 0.055);
        this.scheduleTone(this.procGain, 'triangle', fluteHz * 1.003, fluteHz, 0.56, 0.04, 0.07);
      }
      return;
    }

    if (mode === 'combat') {
      // War-drum groove (kick + tom + woodblock accent)
      if (step % 4 === 0) {
        this.scheduleTone(this.procGain, 'sine', 118, 42, 0.17, 0.34, 0.004);
      } else if (step % 8 === 6) {
        this.scheduleTone(this.procGain, 'sine', 155, 72, 0.12, 0.22, 0.004);
      }
      if (step % 4 === 2) {
        this.scheduleTone(this.procGain, 'triangle', 540, 290, 0.035, 0.09, 0.002);
      }

      // Driving D-minor guzheng ostinato
      const ostinatoPattern = [0, 3, 2, 3, 4, 5, 4, 3, 0, 1, 2, 3, 6, 5, 4, 2];
      const ostHz = COMBAT_OSTINATO_HZ[ostinatoPattern[step % ostinatoPattern.length]];
      this.scheduleTone(this.procGain, 'triangle', ostHz, ostHz * 0.996, 0.2, 0.15, 0.005);

      // Bold bass & bamboo flute phrasing
      if (step % 8 === 0) {
        const bassHz = step % 16 === 0 ? 73.42 : 65.41;
        this.scheduleTone(this.procGain, 'sine', bassHz, bassHz, 0.72, 0.24, 0.03);
      }
      if (step % 4 === 0) {
        const melHz = COMBAT_MELODY_HZ[Math.floor(step / 4) % COMBAT_MELODY_HZ.length];
        this.scheduleTone(this.procGain, 'sine', melHz, melHz * 1.004, 0.36, 0.11, 0.03);
      }
      return;
    }

    // 'boss' — Intense thunderous war-drum pulse + bronze bell + urgent pipa riff
    if (step % 4 === 0 || step % 16 === 10 || step % 16 === 14) {
      this.scheduleTone(this.procGain, 'sine', 132, 38, 0.18, 0.38, 0.003);
    }
    if (step % 2 === 1) {
      this.scheduleTone(this.procGain, 'triangle', 720, 310, 0.03, 0.085, 0.002);
    }
    if (step % 2 === 0) {
      const riffHz = BOSS_RIFF_HZ[(step / 2) % BOSS_RIFF_HZ.length];
      this.scheduleTone(this.procGain, 'sawtooth', riffHz * 0.5, riffHz * 0.5, 0.16, 0.095, 0.004);
      this.scheduleTone(this.procGain, 'triangle', riffHz, riffHz, 0.17, 0.15, 0.004);
    }
    if (step % 8 === 0) {
      const bellHz = BOSS_BELL_HZ[Math.floor(step / 8) % BOSS_BELL_HZ.length];
      this.scheduleTone(this.procGain, 'sine', bellHz, bellHz * 0.995, 0.55, 0.14, 0.008);
      this.scheduleTone(this.procGain, 'triangle', bellHz * 1.5, bellHz * 1.5, 0.32, 0.06, 0.006);
    }
  }

  private stepDynamicOverlays(dt: number): void {
    if (this.overlays.has('frenzy')) {
      const stepDur = 0.085;
      this.frenzyAccumSec += dt;
      let steps = 0;
      while (this.frenzyAccumSec >= stepDur && steps < 2) {
        this.frenzyAccumSec -= stepDur;
        this.triggerFrenzyStep(this.frenzyStep);
        this.frenzyStep = (this.frenzyStep + 1) % 16;
        steps += 1;
      }
      if (this.frenzyAccumSec >= stepDur) this.frenzyAccumSec %= stepDur;
    }

    if (this.overlays.has('tribulation')) {
      const stepDur = 0.16;
      this.tribAccumSec += dt;
      let steps = 0;
      while (this.tribAccumSec >= stepDur && steps < 2) {
        this.tribAccumSec -= stepDur;
        this.triggerTribulationStep(this.tribStep);
        this.tribStep = (this.tribStep + 1) % 8;
        steps += 1;
      }
      if (this.tribAccumSec >= stepDur) this.tribAccumSec %= stepDur;
    }
  }

  private triggerFrenzyStep(step: number): void {
    // Rapid anvil rhythm + surging metallic ostinato
    const noteHz = FRENZY_ARPEGGIO_HZ[step % FRENZY_ARPEGGIO_HZ.length];
    this.scheduleTone(this.overlayGain, 'triangle', noteHz, noteHz * 1.01, 0.075, 0.14, 0.003);
    if (step % 2 === 0) {
      this.scheduleTone(this.overlayGain, 'square', 960, 420, 0.032, 0.065, 0.002);
    }
    if (step % 4 === 0) {
      this.scheduleTone(this.overlayGain, 'sine', 160, 58, 0.09, 0.24, 0.003);
    }
  }

  private triggerTribulationStep(step: number): void {
    // Heart-pounding lub-dub sub-bass pulse + high countdown tension shimmer
    if (step === 0) {
      this.scheduleTone(this.overlayGain, 'sine', 74, 38, 0.15, 0.34, 0.006);
    } else if (step === 1) {
      this.scheduleTone(this.overlayGain, 'sine', 86, 44, 0.13, 0.28, 0.005);
    } else if (step === 4) {
      this.scheduleTone(this.overlayGain, 'sine', 78, 40, 0.15, 0.34, 0.006);
      this.scheduleTone(this.overlayGain, 'sine', 1174.66, 1046.5, 0.22, 0.08, 0.01);
    } else if (step === 5) {
      this.scheduleTone(this.overlayGain, 'sine', 90, 46, 0.13, 0.28, 0.005);
    }
  }
}
