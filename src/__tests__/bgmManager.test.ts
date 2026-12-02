import { afterEach, describe, expect, it } from 'vitest';
import { BgmManager } from '../audio/BgmManager';
import { SynthAudio } from '../audio/SynthAudio';
import { WeChatAdapter } from '../platform/wechatAdapter';
import type {
  AdPlacement,
  AudioContextLike,
  AudioNodeLike,
  AudioParamLike,
  BgmPlayerLike,
  GainLike,
  OscillatorLike,
  PlatformAdapter,
  PlatformCanvas,
  PointerHandlers,
  ShareSummary,
  ViewportMetrics,
} from '../platform/types';

interface MockGain extends GainLike {
  connectedTo: AudioNodeLike[];
  disconnected: boolean;
}

interface MockOsc extends OscillatorLike {
  startedAt: number | null;
  stoppedAt: number | null;
  disconnected: boolean;
}

function makeParam(initial: number): AudioParamLike {
  return {
    value: initial,
    setValueAtTime(v: number) {
      this.value = v;
    },
    linearRampToValueAtTime(v: number) {
      this.value = v;
    },
    exponentialRampToValueAtTime(v: number) {
      this.value = v;
    },
  };
}

function createMockAudioContext() {
  const gains: MockGain[] = [];
  const oscillators: MockOsc[] = [];
  let state = 'suspended';
  let resumeCalls = 0;

  const destination: AudioNodeLike = {
    connect: () => undefined,
  };

  const ctx: AudioContextLike = {
    currentTime: 10,
    get state() {
      return state;
    },
    destination,
    resume: () => {
      resumeCalls += 1;
      state = 'running';
    },
    createOscillator: (): OscillatorLike => {
      const osc: MockOsc = {
        type: 'sine',
        frequency: makeParam(440),
        onended: null,
        startedAt: null,
        stoppedAt: null,
        disconnected: false,
        connect: () => undefined,
        disconnect: () => {
          osc.disconnected = true;
        },
        start: (when = 0) => {
          osc.startedAt = when;
        },
        stop: (when = 0) => {
          osc.stoppedAt = when;
        },
      };
      oscillators.push(osc);
      return osc;
    },
    createGain: (): GainLike => {
      const g: MockGain = {
        gain: makeParam(1),
        connectedTo: [],
        disconnected: false,
        connect: (dest) => {
          g.connectedTo.push(dest);
        },
        disconnect: () => {
          g.disconnected = true;
        },
      };
      gains.push(g);
      return g;
    },
  };

  return {
    ctx,
    gains,
    oscillators,
    getResumeCalls: () => resumeCalls,
    advanceTime: (dt: number) => {
      (ctx as { currentTime: number }).currentTime += dt;
    },
  };
}

interface MockBgmPlayer extends BgmPlayerLike {
  src: string;
  playCalls: number;
  pauseCalls: number;
  stopCalls: number;
  destroyCalls: number;
  triggerCanPlay: () => void;
  triggerError: (err?: unknown) => void;
}

function createMockBgmPlayer(
  src: string,
  playResult?: () => Promise<void> | void,
): MockBgmPlayer {
  let canPlayCb: (() => void) | undefined;
  let errorCb: ((err?: unknown) => void) | undefined;
  let isPaused = true;

  const player: MockBgmPlayer = {
    src,
    loop: false,
    volume: 1,
    playCalls: 0,
    pauseCalls: 0,
    stopCalls: 0,
    destroyCalls: 0,
    get paused() {
      return isPaused;
    },
    play: () => {
      player.playCalls += 1;
      isPaused = false;
      return playResult ? playResult() : undefined;
    },
    pause: () => {
      player.pauseCalls += 1;
      isPaused = true;
    },
    stop: () => {
      player.stopCalls += 1;
      isPaused = true;
    },
    destroy: () => {
      player.destroyCalls += 1;
    },
    onCanPlay: (cb) => {
      canPlayCb = cb;
    },
    onError: (cb) => {
      errorCb = cb;
    },
    triggerCanPlay: () => canPlayCb?.(),
    triggerError: (err) => errorCb?.(err),
  };
  return player;
}

function createMockPlatform(options?: {
  audioCtx?: AudioContextLike | null;
  playerFactory?: (src: string) => BgmPlayerLike | null;
}) {
  const metrics: ViewportMetrics = {
    width: 390,
    height: 844,
    dpr: 2,
    safeTop: 20,
    safeBottom: 20,
    capsuleLeft: 280,
    capsuleBottom: 60,
  };
  const createdPlayers: MockBgmPlayer[] = [];
  let createAudioCtxCalls = 0;

  const adapter: PlatformAdapter = {
    kind: 'headless',
    debugEnabled: false,
    getViewport: () => metrics,
    getMainCanvas: () => ({ width: 780, height: 1688, getContext: () => null }) as PlatformCanvas,
    onResize: () => undefined,
    onPointer: (_h: PointerHandlers) => undefined,
    storageGet: () => null,
    storageSet: () => undefined,
    createAudioContext: () => {
      createAudioCtxCalls += 1;
      return options?.audioCtx ?? null;
    },
    createBgmPlayer: options?.playerFactory
      ? (src: string) => {
          const p = options.playerFactory!(src);
          if (p) createdPlayers.push(p as MockBgmPlayer);
          return p;
        }
      : undefined,
    vibrate: () => undefined,
    showRewardedAd: async (_p: AdPlacement) => true,
    shareScore: (_s: ShareSummary) => undefined,
    uploadScore: () => undefined,
    postOpenData: () => undefined,
    getSharedCanvas: () => null,
    onLifecycle: () => undefined,
    requestFrame: () => 1,
    cancelFrame: () => undefined,
    now: () => 1000,
    getToast: () => null,
  };

  return {
    adapter,
    createdPlayers,
    getCreateAudioCtxCalls: () => createAudioCtxCalls,
  };
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe('Hybrid A3 BgmManager', () => {
  const originalWx = (globalThis as Record<string, unknown>).wx;

  afterEach(() => {
    if (originalWx === undefined) {
      delete (globalThis as Record<string, unknown>).wx;
    } else {
      (globalThis as Record<string, unknown>).wx = originalWx;
    }
  });

  it('plays primary MP3 tracks and crossfades smoothly over 450ms between hub, combat, and boss', () => {
    const mockAudio = createMockAudioContext();
    const { adapter, createdPlayers } = createMockPlatform({
      audioCtx: mockAudio.ctx,
      playerFactory: (src) => createMockBgmPlayer(src),
    });
    const synth = new SynthAudio(adapter, false);
    const bgm = new BgmManager(adapter, synth, false, 0.5);

    bgm.unlock();
    bgm.update(0.016);

    expect(createdPlayers).toHaveLength(1);
    expect(createdPlayers[0].src).toBe('assets/audio/bgm-hub.mp3');
    expect(createdPlayers[0].loop).toBe(true);
    expect(createdPlayers[0].playCalls).toBe(1);
    expect(createdPlayers[0].volume).toBeCloseTo(0.5, 4);
    expect(bgm.isUsingProceduralFallback()).toBe(false);

    // Switch to combat -> 450ms crossfade from hub to combat
    bgm.setMode('combat');
    expect(createdPlayers).toHaveLength(2);
    expect(createdPlayers[1].src).toBe('assets/audio/bgm-combat.mp3');

    for (let i = 0; i < 5; i++) bgm.update(0.045); // 225ms
    expect(createdPlayers[0].volume).toBeCloseTo(0.25, 2);
    expect(createdPlayers[1].volume).toBeCloseTo(0.25, 2);
    expect(createdPlayers[0].destroyCalls).toBe(0);

    for (let i = 0; i < 5; i++) bgm.update(0.046); // +230ms (> 450ms)
    expect(createdPlayers[0].destroyCalls).toBe(1);
    expect(createdPlayers[1].volume).toBeCloseTo(0.5, 4);

    // Switch to boss
    bgm.setMode('boss');
    expect(createdPlayers).toHaveLength(3);
    expect(createdPlayers[2].src).toBe('assets/audio/bgm-boss.mp3');
    for (let i = 0; i < 6; i++) bgm.update(0.08);
    expect(createdPlayers[1].destroyCalls).toBe(1);
    expect(createdPlayers[2].volume).toBeCloseTo(0.5, 4);

    bgm.destroy();
  });

  it('falls back seamlessly to procedural Guofeng Web Audio sequencer when MP3 fails or is missing', () => {
    const mockAudio = createMockAudioContext();
    const { adapter, createdPlayers, getCreateAudioCtxCalls } = createMockPlatform({
      audioCtx: mockAudio.ctx,
      playerFactory: (src) => createMockBgmPlayer(src),
    });
    const synth = new SynthAudio(adapter, false);
    const bgm = new BgmManager(adapter, synth, false, 0.42);

    bgm.unlock();
    expect(getCreateAudioCtxCalls()).toBe(1); // Shares SynthAudio's single AudioContextLike

    // Simulate missing MP3 triggering onError
    createdPlayers[0].triggerError(new Error('404 Not Found'));
    expect(createdPlayers[0].destroyCalls).toBe(1);
    expect(bgm.isUsingProceduralFallback()).toBe(true);

    // Advance sequencer across hub, combat, and boss steps -> schedules Guofeng notes
    for (let i = 0; i < 20; i++) {
      mockAudio.advanceTime(0.05);
      bgm.update(0.05);
    }
    const hubOscCount = mockAudio.oscillators.length;
    expect(hubOscCount).toBeGreaterThan(6);

    // Switching back to failed 'hub' won't re-request broken MP3
    bgm.setMode('combat');
    expect(createdPlayers).toHaveLength(2);
    createdPlayers[1].triggerError(new Error('404 Not Found'));

    for (let i = 0; i < 20; i++) {
      mockAudio.advanceTime(0.05);
      bgm.update(0.05);
    }
    expect(mockAudio.oscillators.length).toBeGreaterThan(hubOscCount);

    bgm.setMode('hub');
    expect(createdPlayers).toHaveLength(2); // Cached failure for 'hub'

    bgm.destroy();
  });

  it('runs procedural fallback while MP3 awaits browser unlock and retries MP3 on unlock()', async () => {
    const mockAudio = createMockAudioContext();
    let allowPlay = false;
    const { adapter, createdPlayers } = createMockPlatform({
      audioCtx: mockAudio.ctx,
      playerFactory: (src) =>
        createMockBgmPlayer(src, () => {
          if (!allowPlay) {
            const err = new Error('Autoplay blocked');
            err.name = 'NotAllowedError';
            return Promise.reject(err);
          }
          return Promise.resolve();
        }),
    });
    const synth = new SynthAudio(adapter, false);
    const bgm = new BgmManager(adapter, synth);

    bgm.unlock();
    await flushMicrotasks();

    expect(createdPlayers[0].playCalls).toBe(1);
    expect(bgm.isUsingProceduralFallback()).toBe(true);

    // Procedural fallback plays smoothly while MP3 awaits unlock
    for (let i = 0; i < 12; i++) {
      mockAudio.advanceTime(0.05);
      bgm.update(0.05);
    }
    expect(mockAudio.oscillators.length).toBeGreaterThan(0);

    // User interacts again -> MP3 unlock succeeds & crossfades out procedural fallback
    allowPlay = true;
    bgm.unlock();
    await flushMicrotasks();
    expect(createdPlayers[0].playCalls).toBe(2);

    for (let i = 0; i < 10; i++) {
      bgm.update(0.05);
    }
    expect(bgm.isUsingProceduralFallback()).toBe(false);

    bgm.destroy();
  });

  it('layers dynamic frenzy and tribulation overlays on top of active BGM', () => {
    const mockAudio = createMockAudioContext();
    const { adapter } = createMockPlatform({
      audioCtx: mockAudio.ctx,
      playerFactory: (src) => createMockBgmPlayer(src),
    });
    const synth = new SynthAudio(adapter, false);
    const bgm = new BgmManager(adapter, synth, false, 0.5);

    bgm.unlock();
    for (let i = 0; i < 10; i++) bgm.update(0.05);
    expect(bgm.isUsingProceduralFallback()).toBe(false);
    const baseOscCount = mockAudio.oscillators.length;

    bgm.setOverlay('frenzy', true);
    expect(bgm.hasOverlay('frenzy')).toBe(true);
    for (let i = 0; i < 6; i++) {
      mockAudio.advanceTime(0.05);
      bgm.update(0.05);
    }
    const afterFrenzy = mockAudio.oscillators.length;
    expect(afterFrenzy).toBeGreaterThan(baseOscCount);

    bgm.setOverlay('frenzy', false);
    bgm.setOverlay('tribulation', true);
    for (let i = 0; i < 6; i++) {
      mockAudio.advanceTime(0.08);
      bgm.update(0.08);
    }
    expect(mockAudio.oscillators.length).toBeGreaterThan(afterFrenzy);

    bgm.clearOverlays();
    expect(bgm.getOverlays().size).toBe(0);
    bgm.destroy();
  });

  it('ducks BGM to 0.52x on prominent SynthAudio SFX and recovers smoothly', () => {
    const mockAudio = createMockAudioContext();
    const { adapter, createdPlayers } = createMockPlatform({
      audioCtx: mockAudio.ctx,
      playerFactory: (src) => createMockBgmPlayer(src),
    });
    const synth = new SynthAudio(adapter, false);
    const bgm = new BgmManager(adapter, synth, false, 0.5);

    bgm.unlock();
    bgm.update(0.016);
    expect(createdPlayers[0].volume).toBeCloseTo(0.5, 4);

    // Prominent SFX fires onSfxTrigger -> ducks BGM to 0.52x
    synth.playBurstGolden();
    expect(bgm.getDuckMultiplier()).toBeCloseTo(0.52, 4);

    bgm.update(0.016);
    expect(createdPlayers[0].volume).toBeCloseTo(0.5 * 0.52, 3);

    // Mid-recovery
    for (let i = 0; i < 4; i++) bgm.update(0.05);
    expect(bgm.getDuckMultiplier()).toBeGreaterThan(0.52);
    expect(bgm.getDuckMultiplier()).toBeLessThan(1);

    // Full recovery after 320ms
    for (let i = 0; i < 4; i++) bgm.update(0.05);
    expect(bgm.getDuckMultiplier()).toBeCloseTo(1, 4);
    expect(createdPlayers[0].volume).toBeCloseTo(0.5, 4);

    bgm.destroy();
  });

  it('handles mute and lifecycle (onHide / onShow) cleanly without leaking audio', () => {
    const mockAudio = createMockAudioContext();
    const { adapter, createdPlayers } = createMockPlatform({
      audioCtx: mockAudio.ctx,
      playerFactory: (src) => createMockBgmPlayer(src),
    });
    const synth = new SynthAudio(adapter, false);
    const bgm = new BgmManager(adapter, synth, false, 0.4);

    bgm.unlock();
    bgm.update(0.02);
    expect(createdPlayers[0].paused).toBe(false);

    bgm.setMuted(true);
    expect(bgm.isMuted()).toBe(true);
    expect(createdPlayers[0].paused).toBe(true);
    expect(bgm.getEffectiveVolume()).toBe(0);

    bgm.setMuted(false);
    bgm.update(0.02);
    expect(createdPlayers[0].paused).toBe(false);
    expect(createdPlayers[0].volume).toBeCloseTo(0.4, 4);

    bgm.onHide();
    expect(createdPlayers[0].paused).toBe(true);
    expect(bgm.getEffectiveVolume()).toBe(0);

    bgm.onShow();
    bgm.update(0.02);
    expect(createdPlayers[0].paused).toBe(false);
    expect(createdPlayers[0].volume).toBeCloseTo(0.4, 4);

    bgm.destroy();
  });

  it('configures WeChatAdapter InnerAudioContext with obeyMuteSwitch: true', () => {
    const createdInner: Array<Record<string, unknown>> = [];
    (globalThis as Record<string, unknown>).wx = {
      createCanvas: () => ({ width: 375, height: 667, getContext: () => null }),
      getWindowInfo: () => ({
        windowWidth: 375,
        windowHeight: 667,
        pixelRatio: 2,
        safeArea: { top: 20, bottom: 667 },
      }),
      createInnerAudioContext: () => {
        const ctx: Record<string, unknown> = {
          obeyMuteSwitch: false,
          autoplay: true,
          loop: false,
          volume: 1,
          paused: true,
          src: '',
          play: () => {
            ctx.paused = false;
          },
          pause: () => {
            ctx.paused = true;
          },
          stop: () => {
            ctx.paused = true;
          },
          destroy: () => undefined,
          onCanplay: () => undefined,
          offCanplay: () => undefined,
          onError: () => undefined,
          offError: () => undefined,
        };
        createdInner.push(ctx);
        return ctx;
      },
    };

    const wxAdapter = new WeChatAdapter();
    const player = wxAdapter.createBgmPlayer('assets/audio/bgm-hub.mp3');
    expect(player).not.toBeNull();
    expect(createdInner).toHaveLength(1);
    expect(createdInner[0].obeyMuteSwitch).toBe(true);
    expect(createdInner[0].src).toBe('assets/audio/bgm-hub.mp3');

    player!.loop = true;
    player!.volume = 0.65;
    player!.play();
    expect(createdInner[0].loop).toBe(true);
    expect(createdInner[0].volume).toBe(0.65);
    expect(player!.paused).toBe(false);

    player!.pause();
    expect(player!.paused).toBe(true);
    player!.destroy?.();
  });
});
