import { describe, expect, it } from 'vitest';
import { SynthAudio } from '../audio/SynthAudio';
import {
  ARTIFACT_DEFS,
  CODEX_MILESTONES,
  MAX_TEMPER_LEVEL,
  computePowerBreakdown,
  getArtifactPower,
  getRealmForPower,
} from '../config/artifacts';
import { GameEngine } from '../game/engine';
import {
  claimCodexMilestone,
  craftArtifact,
  equipArtifact,
  getArtifactCombatStats,
  getCodexCount,
  previewTemperOdds,
  temperArtifact,
} from '../game/forge';
import { SaveManager } from '../game/storage';
import type {
  AdPlacement,
  AudioContextLike,
  HapticTier,
  PlatformAdapter,
  PlatformCanvas,
  PointerHandlers,
  ShareSummary,
  ViewportMetrics,
} from '../platform/types';

function createMockPlatform(initialRaw?: string): {
  adapter: PlatformAdapter;
  storage: Map<string, string>;
} {
  const storage = new Map<string, string>();
  if (initialRaw) storage.set('lingzhen_posha_save_v1', initialRaw);
  const metrics: ViewportMetrics = {
    width: 390,
    height: 844,
    dpr: 2,
    safeTop: 20,
    safeBottom: 20,
    capsuleLeft: 280,
    capsuleBottom: 60,
  };
  const adapter: PlatformAdapter = {
    kind: 'headless',
    debugEnabled: false,
    getViewport: () => metrics,
    getMainCanvas: () => ({ width: 780, height: 1688, getContext: () => null }) as PlatformCanvas,
    onResize: () => undefined,
    onPointer: (_h: PointerHandlers) => undefined,
    storageGet: (k) => storage.get(k) ?? null,
    storageSet: (k, v) => {
      storage.set(k, v);
    },
    createAudioContext: () => null as AudioContextLike | null,
    vibrate: (_t: HapticTier) => undefined,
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
  return { adapter, storage };
}

describe('《灵阵破煞》炼器坊、仙器图鉴与战力系统测试', () => {
  it('v1 旧存档向后兼容迁移为 v4，保留灵石记录、赠送初始阵盘并初始化五境进度', () => {
    const legacyV1 = JSON.stringify({
      version: 1,
      spiritStones: 120,
      bestScore: 3400,
      bestWave: 5,
      chapter1Cleared: true,
      endlessUnlocked: true,
      muted: true,
      hapticsEnabled: false,
      metaLevels: { qihai: 2, juling: 1, zhenwei: 0, shenfa: 0, lingmai: 0, jiyuan: 0 },
    });
    const { adapter } = createMockPlatform(legacyV1);
    const save = new SaveManager(adapter).getData();

    expect(save.version).toBe(4);
    expect(save.spiritStones).toBe(120);
    expect(save.bestScore).toBe(3400);
    expect(save.endlessUnlocked).toBe(true);
    expect(save.equipped.disk).toBe('disk_bamboo');
    expect(save.codexUnlocked.disk_bamboo).toBe(true);
    expect(save.materials.iron).toBeGreaterThanOrEqual(6);
    expect(save.selectedBiome).toBe('land');
    expect(save.clearedBiomes.land).toBe(true);
    expect(save.tutorial.completed).toBe(true);
  });

  it('开炉铸器：炸炉返还玄铁并累积保底，满 100 保底必成且收录图鉴', () => {
    const { adapter } = createMockPlatform();
    const save = new SaveManager(adapter).getData();
    save.spiritStones = 200;
    save.materials.iron = 30;

    // Force failure with roll = 0.99
    const failOutcome = craftArtifact(save, 'robe', 'mortal', () => 0.99);
    expect(failOutcome?.status).toBe('fail_craft');
    expect(save.craftPity).toBe(35);
    // 4 spent + 1 refunded = 27
    expect(save.materials.iron).toBe(27);

    // Reach pity 100 -> even roll 0.99 must succeed!
    save.craftPity = 100;
    const pityOutcome = craftArtifact(save, 'robe', 'mortal', () => 0.99);
    expect(pityOutcome).not.toBeNull();
    expect(pityOutcome?.status).not.toBe('fail_craft');
    expect(pityOutcome?.artifactId).toBeTruthy();
    expect(pityOutcome?.isNewCodex).toBe(true);
    expect(save.craftPity).toBe(0);
    expect(save.equipped.robe).toBe(pityOutcome?.artifactId);
  });

  it('淬炼强化：+4前不掉级，+4起无护符失败降1级（绝不碎装），有护符保级并可大成+觉醒', () => {
    const { adapter } = createMockPlatform();
    const save = new SaveManager(adapter).getData();
    save.spiritStones = 500;
    save.materials = { iron: 100, crystal: 10, core: 10, charms: 2 };
    save.ownedArtifacts.disk_celestial = { id: 'disk_celestial', level: 3, affix: null };
    save.equipped.disk = 'disk_celestial';

    // +3 failure never downgrades
    const failAt3 = temperArtifact(
      save,
      'disk_celestial',
      { useCrystal: false, useCore: false, useCharm: false },
      () => 0.99,
    );
    expect(failAt3?.status).toBe('fail_protected');
    expect(save.ownedArtifacts.disk_celestial.level).toBe(3);

    // Set to +5 -> unprotected failure drops 1 level to +4
    save.ownedArtifacts.disk_celestial.level = 5;
    const failAt5 = temperArtifact(
      save,
      'disk_celestial',
      { useCrystal: false, useCore: false, useCharm: false },
      () => 0.99,
    );
    expect(failAt5?.status).toBe('fail_downgrade');
    expect(save.ownedArtifacts.disk_celestial.level).toBe(4);
    expect(save.temperPity).toBe(50);

    // +4 with charm -> protected on fail!
    const protectedFail = temperArtifact(
      save,
      'disk_celestial',
      { useCrystal: false, useCore: false, useCharm: true },
      () => 0.99,
    );
    expect(protectedFail?.status).toBe('fail_protected');
    expect(save.ownedArtifacts.disk_celestial.level).toBe(4);
    expect(save.materials.charms).toBe(1);

    // Pity 100 + Core + roll 0.01 -> guaranteed success + great jump (+2) + affix awaken!
    save.temperPity = 100;
    const preview = previewTemperOdds(save, 'disk_celestial', {
      useCrystal: true,
      useCore: true,
      useCharm: false,
    });
    expect(preview.guaranteedByPity).toBe(true);
    expect(preview.successRate).toBe(1.0);

    const greatOutcome = temperArtifact(
      save,
      'disk_celestial',
      { useCrystal: true, useCore: true, useCharm: false },
      () => 0.01,
    );
    expect(greatOutcome?.status).toBe('great');
    expect(greatOutcome?.toLevel).toBe(6);
    expect(greatOutcome?.awakenedAffix).not.toBeNull();
    expect(greatOutcome!.powerDelta).toBeGreaterThan(0);

    // Cannot exceed MAX_TEMPER_LEVEL (9)
    save.ownedArtifacts.disk_celestial.level = MAX_TEMPER_LEVEL;
    expect(
      previewTemperOdds(save, 'disk_celestial', {
        useCrystal: false,
        useCore: false,
        useCharm: false,
      }).maxed,
    ).toBe(true);
  });

  it('仙器图鉴收集里程碑领奖与战力/境界同步增长', () => {
    const { adapter } = createMockPlatform();
    const save = new SaveManager(adapter).getData();
    const initialPower = computePowerBreakdown(save).totalPower;
    expect(getRealmForPower(initialPower).name).toBe('炼气期');

    // Unlock 3 artifacts -> claim milestone 3
    ARTIFACT_DEFS.slice(0, 3).forEach((d) => {
      save.codexUnlocked[d.id] = true;
      save.ownedArtifacts[d.id] = { id: d.id, level: 2, affix: null };
    });
    expect(getCodexCount(save)).toBe(3);

    const claimed = claimCodexMilestone(save, CODEX_MILESTONES[0].target);
    expect(claimed).toBe(true);
    // Double claim rejected
    expect(claimCodexMilestone(save, CODEX_MILESTONES[0].target)).toBe(false);

    equipArtifact(save, 'disk_sword');
    const boostedPower = computePowerBreakdown(save).totalPower;
    expect(boostedPower).toBeGreaterThan(initialPower);
  });

  it('穿戴法宝在局内真实生效，且局内自动产材与结算双倍正确', () => {
    const { adapter } = createMockPlatform();
    const saveMgr = new SaveManager(adapter);
    const save = saveMgr.getData();
    save.ownedArtifacts.disk_sword = { id: 'disk_sword', level: 0, affix: null };
    save.ownedArtifacts.robe_bell = { id: 'robe_bell', level: 0, affix: null };
    save.ownedArtifacts.orb_crimson = { id: 'orb_crimson', level: 0, affix: null };
    save.equipped.disk = 'disk_sword';
    save.equipped.robe = 'robe_bell';
    save.equipped.orb = 'orb_crimson';

    const stats = getArtifactCombatStats(save);
    expect(stats.burstSwords).toBe(2);
    expect(stats.waveShield).toBe(1);
    expect(stats.sweetSpotShift).toBe(0.08);

    const engine = new GameEngine(adapter, new SynthAudio(adapter, true), saveMgr);
    engine.setSeed(7);
    engine.startNewRun('chapter1');
    // Wave 1 grants robe_bell shield + robe_bell +2 maxHp capped cleanly at 6
    expect(engine.player.shield).toBe(1);
    expect(engine.player.maxHp).toBe(6);
    expect(engine.getSweetSpotThreshold()).toBeCloseTo(0.72, 2);

    // Mid/Golden release spawns disk_sword homing needles automatically!
    engine.player.charging = true;
    engine.player.chargeRatio = 0.5;
    engine.releaseBurst();
    expect(engine.needles.length).toBe(2);

    // Advance wave -> auto awards 玄铁 without picking up anything!
    engine.waveTimer = 0.01;
    engine.stepFixed();
    expect(engine.waveNumber).toBe(2);
    expect(engine.ironEarnedThisRun).toBeGreaterThanOrEqual(3);

    const ironBefore = save.materials.iron;
    engine.finalizeRun(true);
    expect(engine.runSummary?.ironEarned).toBeGreaterThanOrEqual(3);
    expect(save.materials.iron).toBeGreaterThan(ironBefore);
  });

  it('0..200 对数战力与属性缩放曲线平稳增长且不突破境界上限', () => {
    const { adapter } = createMockPlatform();
    const save = new SaveManager(adapter).getData();
    save.ownedArtifacts.disk_celestial = { id: 'disk_celestial', level: 0, affix: null };
    save.equipped.disk = 'disk_celestial';

    const p0 = getArtifactPower(save.ownedArtifacts.disk_celestial);
    const s0 = getArtifactCombatStats(save).blastPct;

    save.ownedArtifacts.disk_celestial.level = 50;
    const p50 = getArtifactPower(save.ownedArtifacts.disk_celestial);
    const s50 = getArtifactCombatStats(save).blastPct;

    save.ownedArtifacts.disk_celestial.level = 200;
    const p200 = getArtifactPower(save.ownedArtifacts.disk_celestial);
    const s200 = getArtifactCombatStats(save).blastPct;

    expect(p0).toBe(420);
    expect(p50).toBeGreaterThan(p0);
    expect(p200).toBeGreaterThan(p50);
    // Logarithmic curve: p200 - p50 < p50 - p0 (diminishing returns)
    expect(p200 - p50).toBeLessThan(p50 - p0);
    // Expected formula: 420 * (1 + Math.log2(1 + 200 / 4) * 1.15)
    expect(p200).toBe(Math.round(420 * (1 + Math.log2(1 + 200 / 4) * 1.15)));

    expect(s50).toBeGreaterThan(s0);
    expect(s200).toBeGreaterThan(s50);
    expect(s200).toBeCloseTo(0.38 * (1 + Math.log2(1 + 200 / 8) * 0.42), 5);
  });
});
