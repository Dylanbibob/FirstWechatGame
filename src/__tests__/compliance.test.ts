import { describe, expect, it, vi } from 'vitest';
import { BgmManager } from '../audio/BgmManager';
import { SynthAudio } from '../audio/SynthAudio';
import {
  COMPLIANCE_BLOCKED_HERO_IDS,
  COMPLIANCE_FORBIDDEN_STRINGS,
  isHeroBlockedInCompliance,
} from '../config/compliance';
import { buildHeroDefsForCompliance, getHeroDef } from '../config/heroes';
import { ENABLE_GLOBAL_LEADERBOARD, getWeChatRewardedAdUnitId } from '../config/params';
import { GameEngine } from '../game/engine';
import { createNoopGlobalLeaderboardProvider, generateDaoistAlias } from '../game/globalLeaderboard';
import { SaveManager, createDefaultSave } from '../game/storage';
import { computeLeaderboardCardRect } from '../game/uiPrimitives';
import { UiRenderer } from '../game/uiRenderer';
import type {
  AdPlacement,
  AudioContextLike,
  PlatformAdapter,
  PlatformCanvas,
  ViewportMetrics,
} from '../platform/types';
import { WeChatAdapter } from '../platform/wechatAdapter';

const TEST_STORAGE_KEY = 'lingzhen_posha_save_v1';

function createMockCtx(): CanvasRenderingContext2D {
  const noop = () => undefined;
  return new Proxy(
    {
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      globalAlpha: 1,
      font: '12px sans-serif',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop }),
      measureText: (t: string) => ({ width: String(t).length * 7 }),
    },
    {
      get(target, prop) {
        if (prop in target) return target[prop as keyof typeof target];
        return noop;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
}

function createStorageAdapter(
  initialRawSave?: string | null,
  overrides?: Partial<PlatformAdapter>,
): PlatformAdapter {
  const storage = new Map<string, string>();
  if (initialRawSave !== undefined && initialRawSave !== null) {
    storage.set(TEST_STORAGE_KEY, initialRawSave);
  }
  const mockCanvas: PlatformCanvas = {
    width: 780,
    height: 1688,
    getContext: () => null,
  };
  const viewport: ViewportMetrics = {
    width: 390,
    height: 844,
    dpr: 2,
    safeTop: 20,
    safeBottom: 20,
    capsuleLeft: 280,
    capsuleBottom: 60,
  };
  return {
    kind: 'headless',
    debugEnabled: false,
    getViewport: () => viewport,
    getMainCanvas: () => mockCanvas,
    onResize: () => undefined,
    onPointer: () => undefined,
    storageGet: (k) => storage.get(k) ?? null,
    storageSet: (k, v) => {
      storage.set(k, v);
    },
    createAudioContext: () => null as AudioContextLike | null,
    vibrate: () => undefined,
    showRewardedAd: async () => true,
    shareScore: () => undefined,
    uploadScore: () => undefined,
    postOpenData: () => undefined,
    getSharedCanvas: () => null,
    onLifecycle: () => undefined,
    requestFrame: () => 1,
    cancelFrame: () => undefined,
    now: () => 1000,
    getToast: () => null,
    ...overrides,
  };
}

describe('WeChat Compliance Release Switch', () => {
  it('excludes restricted heroes and keeps the 4 compliant heroes when compliance=true', () => {
    const compliant = buildHeroDefsForCompliance(true);
    expect(compliant.map((h) => h.id)).toEqual([
      'cultivator',
      'kapibula',
      'facai',
      'manong',
    ]);
    for (const blocked of COMPLIANCE_BLOCKED_HERO_IDS) {
      expect(compliant.some((h) => h.id === blocked)).toBe(false);
      expect(isHeroBlockedInCompliance(blocked)).toBe(true);
    }
    expect(isHeroBlockedInCompliance('cultivator')).toBe(false);
  });

  it('contains zero forbidden strings across all hero & stage text fields when compliance=true', () => {
    const compliant = buildHeroDefsForCompliance(true);
    for (const hero of compliant) {
      const fields = [
        hero.name,
        hero.title,
        hero.tagline,
        hero.passiveSummary,
        hero.signatureSummary,
        hero.calloutTag,
        hero.unlockCondition.milestoneText,
        ...Object.values(hero.stageForms).flatMap((sf) => [
          sf.name,
          sf.shortName,
          sf.tribulationTitle,
          sf.perkSummary,
        ]),
      ];
      for (const text of fields) {
        for (const forbidden of COMPLIANCE_FORBIDDEN_STRINGS) {
          expect(text).not.toContain(forbidden);
        }
      }
    }
  });

  it('preserves all 6 heroes when compliance=false (browser/full mode)', () => {
    const full = buildHeroDefsForCompliance(false);
    expect(full.map((h) => h.id)).toEqual([
      'cultivator',
      'teyoupu',
      'matela',
      'kapibula',
      'facai',
      'manong',
    ]);
  });

  it('falls back safely to cultivator when persisted save holds an unknown hero id', () => {
    const raw = JSON.stringify({
      ...createDefaultSave(),
      selectedHero: 'unknown_blocked_hero',
      unlockedHeroes: ['cultivator', 'unknown_blocked_hero'],
    });
    const save = new SaveManager(createStorageAdapter(raw));
    expect(save.getData().selectedHero).toBe('cultivator');
    expect(save.getUnlockedHeroes()).toEqual(['cultivator']);
    expect(getHeroDef('unknown_blocked_hero').id).toBe('cultivator');
  });

  it('defaults all WeChat rewarded adUnitIds to empty during unmonetized first review', () => {
    const placements: AdPlacement[] = ['revive', 'reroll', 'double_stones', 'forge_charm'];
    for (const placement of placements) {
      expect(getWeChatRewardedAdUnitId(placement)).toBe('');
    }
  });

  it('hides ad buttons, skips REVIVE_OFFER, and blocks rewarded ad clicks when ads are unavailable', () => {
    const showRewardedAd = vi.fn(async () => true);
    const adapter = createStorageAdapter(null, {
      isRewardedAdAvailable: () => false,
      showRewardedAd,
    });
    const save = new SaveManager(adapter);
    save.getData().materials.charms = 0;
    const audio = new SynthAudio(adapter, true);
    const engine = new GameEngine(adapter, audio, save);
    const ui = new UiRenderer();
    const ctx = createMockCtx();

    // 1. Player death goes directly to RESULT instead of REVIVE_OFFER
    engine.startNewRun('chapter1');
    engine.player.hp = 1;
    engine.player.shield = 0;
    engine.player.invulnFrames = 0;
    engine.bullets.push({
      id: 777,
      x: engine.player.x,
      y: engine.player.y,
      vx: 0,
      vy: 0,
      radius: 6,
      color: '#ff6e54',
      lifeFrames: 60,
    });
    engine.stepFixed();
    expect(engine.phase).toBe('RESULT');
    expect(engine.runSummary).not.toBeNull();
    ui.render(ctx, engine);
    expect(engine.uiButtons.some((b) => b.id === 'double_stones')).toBe(false);

    // Clicking double_stones does nothing
    engine.uiButtons = [{ id: 'double_stones', rect: { x: 10, y: 10, w: 100, h: 44 } }];
    engine.onPointerStart(20, 20);
    engine.onPointerEnd(20, 20);
    expect(showRewardedAd).not.toHaveBeenCalled();

    // 2. SKILL_DRAFT omits reroll_skill and ignores click
    engine.startNewRun('chapter1');
    engine.phase = 'SKILL_DRAFT';
    engine.skillDraft = {
      fromLevel: 2,
      choices: ['sword_echo', 'spirit_vortex', 'bullet_needle'],
      rerolled: false,
      guaranteedLabel: null,
    };
    ui.render(ctx, engine);
    expect(engine.uiButtons.some((b) => b.id === 'reroll_skill')).toBe(false);
    engine.uiButtons = [{ id: 'reroll_skill', rect: { x: 10, y: 10, w: 100, h: 44 } }];
    engine.onPointerStart(20, 20);
    engine.onPointerEnd(20, 20);
    expect(showRewardedAd).not.toHaveBeenCalled();

    // 3. Forge anvil_ad_charm and temper_ad_charm do not fire when unavailable
    engine.openForgePage('temper', 'disk_bamboo');
    engine.uiButtons = [
      { id: 'temper_ad_charm', rect: { x: 10, y: 10, w: 100, h: 44 } },
      { id: 'anvil_ad_charm', rect: { x: 10, y: 60, w: 100, h: 44 } },
    ];
    engine.onPointerStart(20, 20);
    engine.onPointerEnd(20, 20);
    expect(showRewardedAd).not.toHaveBeenCalled();
    expect(save.getData().materials.charms).toBe(0);
  });

  it('WeChatAdapter never creates ads or triggers fake 3s simulation when adUnitId is empty', async () => {
    const g = globalThis as unknown as { wx?: unknown };
    const prevWx = g.wx;
    const createRewardedVideoAd = vi.fn();
    g.wx = {
      createCanvas: () => ({ width: 780, height: 1688, getContext: () => null }),
      getWindowInfo: () => ({
        windowWidth: 390,
        windowHeight: 844,
        pixelRatio: 2,
        safeArea: { top: 44, bottom: 810 },
      }),
      getMenuButtonBoundingClientRect: () => ({ left: 286, bottom: 80 }),
      showShareMenu: () => undefined,
      onShareAppMessage: () => undefined,
      createRewardedVideoAd,
    };
    try {
      const adapter = new WeChatAdapter();
      expect(adapter.isRewardedAdAvailable('revive')).toBe(false);
      expect(createRewardedVideoAd).not.toHaveBeenCalled();

      const onSim = vi.fn();
      const rewarded = await adapter.showRewardedAd('revive', onSim);
      expect(rewarded).toBe(false);
      expect(onSim).not.toHaveBeenCalled();
      expect(createRewardedVideoAd).not.toHaveBeenCalled();
    } finally {
      g.wx = prevWx;
    }
  });

  it('suspends audio before rewarded ad and always restores audio on resolve or reject', async () => {
    let resolveAd: ((v: boolean) => void) | null = null;
    let rejectAd: ((err: Error) => void) | null = null;
    let callCount = 0;
    const reportEvent = vi.fn();

    const adapter = createStorageAdapter(null, {
      isRewardedAdAvailable: () => true,
      reportEvent,
      showRewardedAd: () =>
        new Promise<boolean>((res, rej) => {
          callCount += 1;
          resolveAd = res;
          rejectAd = rej;
        }),
    });

    const save = new SaveManager(adapter);
    const audio = new SynthAudio(adapter, false);
    const bgm = new BgmManager(adapter, audio, false);
    const onHideSpy = vi.spyOn(bgm, 'onHide');
    const onShowSpy = vi.spyOn(bgm, 'onShow');
    const setSuspendedSpy = vi.spyOn(audio, 'setSuspended');
    const engine = new GameEngine(adapter, audio, save, bgm);

    // 1. Resolve path
    engine.phase = 'REVIVE_OFFER';
    engine.uiButtons = [{ id: 'revive_ad', rect: { x: 10, y: 10, w: 100, h: 44 } }];
    engine.onPointerStart(20, 20);
    engine.onPointerEnd(20, 20);

    expect(callCount).toBe(1);
    expect(onHideSpy).toHaveBeenCalledTimes(1);
    expect(setSuspendedSpy).toHaveBeenCalledWith(true);
    expect(reportEvent).toHaveBeenCalledWith('ad_btn_click', { placement: 'revive' });

    resolveAd!(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(onShowSpy).toHaveBeenCalledTimes(1);
    expect(setSuspendedSpy).toHaveBeenCalledWith(false);
    expect(reportEvent).toHaveBeenCalledWith('ad_reward_ok', { placement: 'revive' });
    expect(engine.phase).toBe('PLAYING');

    // 2. Reject path resets adPending & restores audio safely
    engine.phase = 'SKILL_DRAFT';
    engine.skillDraft = {
      fromLevel: 2,
      choices: ['sword_echo', 'spirit_vortex', 'bullet_needle'],
      rerolled: false,
      guaranteedLabel: null,
    };
    engine.uiButtons = [{ id: 'reroll_skill', rect: { x: 10, y: 10, w: 100, h: 44 } }];
    engine.onPointerStart(20, 20);
    engine.onPointerEnd(20, 20);
    expect(callCount).toBe(2);

    rejectAd!(new Error('ad error'));
    await new Promise((r) => setTimeout(r, 0));
    expect(onShowSpy).toHaveBeenCalledTimes(2);
    expect(setSuspendedSpy).toHaveBeenLastCalledWith(false);

    // Subsequent ad trigger works (adPending was cleared)
    engine.onPointerStart(20, 20);
    engine.onPointerEnd(20, 20);
    expect(callCount).toBe(3);
    resolveAd!(false);
    await new Promise((r) => setTimeout(r, 0));
  });

  it('keeps global leaderboard disabled behind hook and fixes WeChat sharedCanvas + auth flow', async () => {
    expect(ENABLE_GLOBAL_LEADERBOARD).toBe(false);
    const noopGlobal = createNoopGlobalLeaderboardProvider();
    expect(noopGlobal.isEnabled()).toBe(false);
    expect(generateDaoistAlias('user-alpha')).toBe(generateDaoistAlias('user-alpha'));
    expect(generateDaoistAlias('user-alpha')).not.toBe(generateDaoistAlias('user-beta'));

    const sharedCanvas: PlatformCanvas = { width: 100, height: 100, getContext: () => null };
    const posted: Array<Record<string, unknown>> = [];
    const adapter = createStorageAdapter(null, {
      kind: 'wechat',
      globalLeaderboard: noopGlobal,
      getSharedCanvas: () => sharedCanvas,
      postOpenData: (msg) => {
        posted.push(msg);
      },
      ensureFriendRankAuth: async () => 'authorized',
      uploadScore: async () => true,
    });

    const save = new SaveManager(adapter);
    const audio = new SynthAudio(adapter, false);
    const bgm = new BgmManager(adapter, audio, false);
    const engine = new GameEngine(adapter, audio, save, bgm);
    expect(engine.isGlobalLeaderboardEnabled()).toBe(false);

    (engine as unknown as { openLeaderboardPage: () => void }).openLeaderboardPage();
    expect(engine.phase).toBe('LEADERBOARD');

    const expectedCard = computeLeaderboardCardRect(adapter.getViewport());
    expect(sharedCanvas.width).toBe(Math.round(expectedCard.w * 2));
    expect(sharedCanvas.height).toBe(Math.round(expectedCard.h * 2));
    expect(posted[0]?.dpr).toBe(2);

    // After async sync completes, openDataContext receives a second renderRank refresh
    await new Promise((r) => setTimeout(r, 10));
    expect(posted.length).toBe(2);

    // Rendering LEADERBOARD emits zero rank_scope_* buttons while disabled
    const ui = new UiRenderer();
    ui.render(createMockCtx(), engine);
    expect(engine.uiButtons.some((b) => b.id.startsWith('rank_scope_'))).toBe(false);

    // WeChatAdapter auth + Promise uploadScore coverage
    const g = globalThis as unknown as { wx?: Record<string, unknown> };
    const prevWx = g.wx;
    g.wx = {
      createCanvas: () => ({ width: 780, height: 1688, getContext: () => null }),
      getWindowInfo: () => ({
        windowWidth: 390,
        windowHeight: 844,
        pixelRatio: 2,
        safeArea: { top: 20, bottom: 824 },
      }),
      getMenuButtonBoundingClientRect: () => ({ left: 286, bottom: 80 }),
      showShareMenu: () => undefined,
      onShareAppMessage: () => undefined,
      setUserCloudStorage: ({ success }: { success?: () => void }) => success?.(),
      getSetting: ({ success }: { success?: (res: { authSetting: Record<string, boolean> }) => void }) =>
        success?.({ authSetting: { 'scope.WxFriendInteraction': false } }),
    };
    try {
      const wxAdapter = new WeChatAdapter();
      expect(await wxAdapter.uploadScore(1200, 5, 3400)).toBe(true);
      expect(await wxAdapter.ensureFriendRankAuth()).toBe('denied');
    } finally {
      g.wx = prevWx;
    }
  });
});
