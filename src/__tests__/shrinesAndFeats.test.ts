import { describe, expect, it } from 'vitest';
import { COMPLIANCE_FORBIDDEN_STRINGS } from '../config/compliance';
import {
  DAILY_DECREES,
  DAILY_DECREE_MAP,
  DAILY_FIRST_CLEAR_BONUS,
  FEAT_DEFS,
  FEAT_MAP,
  evaluateRunFeats,
  getDailyDecree,
  getLocalDateKey,
  getNeutralDailyModifiers,
  type RunFeatStats,
} from '../config/dailyAndFeats';
import {
  SHRINE_ABSORB_SEC,
  SHRINE_DECLINE_DESC,
  SHRINE_DECLINE_LABEL,
  SHRINE_DECLINE_STONES,
  SHRINE_PACTS,
  SHRINE_PACT_MAP,
  SHRINE_RADIUS,
  applyNonLethalHpCost,
  computeShrineModifiers,
  rollShrineChoices,
  shouldSpawnShrineForWave,
  type ShrinePactId,
} from '../config/shrines';

function makeEmptyRunStats(overrides: Partial<RunFeatStats> = {}): RunFeatStats {
  return {
    kills: 0,
    victory: false,
    maxStreak: 0,
    maxErasedSingleBurst: 0,
    tribulationPerfect: false,
    awakeningsCount: 0,
    treasureImpKilled: false,
    kegsDetonated: 0,
    bossNoHit: false,
    shrinePactsTaken: 0,
    dailyDecreeActive: false,
    heroId: 'cultivator',
    ...overrides,
  };
}

describe('P3 天机奇遇 (shrines.ts)', () => {
  it('defines all 6 pacts & core constants matching approved spec', () => {
    expect(SHRINE_PACTS).toHaveLength(6);
    expect(SHRINE_PACTS.map((p) => p.name)).toEqual([
      '焚元剑誓',
      '疾风弃甲',
      '引煞聚宝',
      '极意缩阵',
      '巨阵连绵',
      '玄元护道',
    ]);
    expect(SHRINE_DECLINE_STONES).toBe(8);
    expect(SHRINE_ABSORB_SEC).toBe(0.9);
    expect(SHRINE_RADIUS).toBe(78);
    expect(SHRINE_PACT_MAP.xuan_ward.isSafeBlessing).toBe(true);
    expect(SHRINE_PACTS.filter((p) => !p.isSafeBlessing)).toHaveLength(5);
  });

  it('returns exact identity modifiers when activePacts is empty', () => {
    expect(computeShrineModifiers([])).toEqual({
      blastDamageMult: 1,
      goldenDamageBonus: 0,
      waveShieldCapDelta: 0,
      moveSpeedMult: 1,
      chargeSpeedMult: 1,
      chargeDurationMult: 1,
      maxRingRadiusMult: 1,
      chainRadiusMult: 1,
      bossStaggerMult: 1,
      enemySpeedMult: 1,
      spawnIntervalMult: 1,
      yieldMult: 1,
    });
  });

  it('stacks pact modifiers multiplicatively/additively and deduplicates repeated ids', () => {
    const mods = computeShrineModifiers(['burning_oath', 'focused_array', 'burning_oath']);
    expect(mods.blastDamageMult).toBeCloseTo(1.32 * 1.28, 6);
    expect(mods.goldenDamageBonus).toBeCloseTo(0.3, 6);
    expect(mods.maxRingRadiusMult).toBeCloseTo(0.86, 6);
    expect(mods.bossStaggerMult).toBeCloseTo(1.28, 6);

    const gale = computeShrineModifiers(['gale_shed', 'vast_array', 'lure_fortune']);
    expect(gale.waveShieldCapDelta).toBe(-1);
    expect(gale.moveSpeedMult).toBeCloseTo(1.18, 6);
    expect(gale.chargeSpeedMult).toBeCloseTo(1.22, 6);
    expect(gale.chargeDurationMult).toBeCloseTo(1.15, 6);
    expect(gale.maxRingRadiusMult).toBeCloseTo(1.24, 6);
    expect(gale.chainRadiusMult).toBeCloseTo(1.28, 6);
    expect(gale.enemySpeedMult).toBeCloseTo(1.14, 6);
    expect(gale.spawnIntervalMult).toBeCloseTo(0.88, 6);
    expect(gale.yieldMult).toBeCloseTo(1.35, 6);
  });

  it('marks HP sacrifice pacts as strictly non-lethal and strips shield when hp === 1', () => {
    const oath = SHRINE_PACT_MAP.burning_oath;
    expect(oath.immediate?.costCurrentHp).toBe(1);
    expect(oath.immediate?.nonLethal).toBe(true);
    expect(oath.immediate?.fallbackStripShield).toBe(1);

    expect(applyNonLethalHpCost(4, 2, 1)).toEqual({ hp: 3, shield: 2 });
    expect(applyNonLethalHpCost(2, 1, 1)).toEqual({ hp: 1, shield: 1 });
    expect(applyNonLethalHpCost(1, 2, 1)).toEqual({ hp: 1, shield: 1 });
    expect(applyNonLethalHpCost(1, 0, 1)).toEqual({ hp: 1, shield: 0 });
  });

  it('rolls 2 distinct unowned pacts and degrades cleanly near exhaustion', () => {
    let seed = 0.13;
    const seqRand = () => {
      seed = (seed * 1.7 + 0.31) % 1;
      return seed;
    };
    const pair = rollShrineChoices([], seqRand);
    expect(pair).toHaveLength(2);
    expect(pair[0].id).not.toBe(pair[1].id);

    const clamped = rollShrineChoices(['burning_oath', 'xuan_ward'], () => 1);
    expect(clamped).toHaveLength(2);
    expect(clamped[0].id).not.toBe(clamped[1].id);
    expect(clamped.map((c) => c.id)).not.toContain('burning_oath');
    expect(clamped.map((c) => c.id)).not.toContain('xuan_ward');

    const almostAll: ShrinePactId[] = [
      'burning_oath',
      'gale_shed',
      'lure_fortune',
      'focused_array',
      'vast_array',
    ];
    expect(rollShrineChoices(almostAll, seqRand).map((c) => c.id)).toEqual(['xuan_ward']);
    expect(rollShrineChoices([...almostAll, 'xuan_ward'], seqRand)).toEqual([]);
  });

  it('enforces chapter (W2, W4) and endless (every 3rd non-boss wave) spawn rules', () => {
    const ch = [0, 1, 2, 3, 4, 5, 6].filter((w) => shouldSpawnShrineForWave(w, 'chapter1'));
    expect(ch).toEqual([2, 4]);

    // Endless bosses are multiples of 5; non-boss wave #3, #6, #9, #12, #15 -> waves 3, 7, 11, 14, 18
    const endless = Array.from({ length: 20 }, (_, i) => i + 1).filter((w) =>
      shouldSpawnShrineForWave(w, 'endless'),
    );
    expect(endless).toEqual([3, 7, 11, 14, 18]);
    expect(shouldSpawnShrineForWave(5, 'endless')).toBe(false);
    expect(shouldSpawnShrineForWave(15, 'endless')).toBe(false);
    expect(shouldSpawnShrineForWave(2.5, 'chapter1')).toBe(false);
  });
});

describe('P4 今日天象 & 破煞功绩 (dailyAndFeats.ts)', () => {
  it('hashes 2026-12-06 deterministically and covers all 7 decrees without back-to-back repeats', () => {
    expect(DAILY_DECREES).toHaveLength(7);
    expect(DAILY_FIRST_CLEAR_BONUS).toEqual({ stones: 60, crystal: 3, core: 1 });
    expect(DAILY_DECREES.map((d) => d.name)).toEqual([
      '万雷引爆日',
      '弹幕化剑日',
      '疾风游龙日',
      '双倍奇遇日',
      '破甲狂潮日',
      '仙尊降世日',
      '极速首领战',
    ]);

    const first = getDailyDecree('2026-12-06');
    const second = getDailyDecree('2026-12-06');
    expect(first).toBe(second);
    expect(DAILY_DECREE_MAP[first.id]).toBe(first);

    // Every 7-day calendar run covers all 7 decrees; 35 consecutive days never repeat adjacent days
    const seen = new Set<string>();
    let prevId: string | null = null;
    for (let i = 0; i < 35; i++) {
      const dt = new Date(2026, 11, 1 + i);
      const key = getLocalDateKey(dt);
      expect(key).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const decree = getDailyDecree(key);
      seen.add(decree.id);
      expect(decree.id).not.toBe(prevId);
      prevId = decree.id;
    }
    expect(seen.size).toBe(7);

    // Arbitrary fallback string is also deterministic
    expect(getDailyDecree('custom-seed')).toBe(getDailyDecree('custom-seed'));
  });

  it('returns neutral daily modifiers by default', () => {
    expect(getNeutralDailyModifiers()).toEqual({
      chainRadiusMult: 1,
      kegSpawnMult: 1,
      enemyHpMult: 1,
      bulletSpeedMult: 1,
      moveSpeedMult: 1,
      chargeSpeedMult: 1,
      maxHpDelta: 0,
      minMaxHp: 1,
      maxConcurrentMult: 1,
      ironWeightMult: 1,
      armorBreakNovaRadius: 0,
      tribulationLevelDelta: 0,
      tribulationDemonHpMult: 1,
      waveDurationMult: 1,
      bossHpMult: 1,
      startingSkill: null,
      startingTreasureDrafts: 0,
      startWithShrine: false,
      stoneYieldMult: 1,
      crystalYieldMult: 1,
      clearBonusCore: 0,
    });
  });

  it('returns 0 feats and 0 bonus rewards on a zero-activity run (preserves overhaul invariant)', () => {
    const res = evaluateRunFeats(makeEmptyRunStats(), [], []);
    expect(res.newlyClaimed).toEqual([]);
    expect(res.bonusStones).toBe(0);
    expect(res.bonusCrystal).toBe(0);
    expect(res.bonusCore).toBe(0);
    expect(res.nextNearest).toBeNull();

    // Even with previously cleared heroes, a 0-kill defeat must yield 0 newly claimed feats
    const resWithHistory = evaluateRunFeats(makeEmptyRunStats(), [], ['cultivator', 'kapibula']);
    expect(resWithHistory.newlyClaimed).toEqual([]);
    expect(resWithHistory.bonusStones).toBe(0);
    expect(resWithHistory.bonusCrystal).toBe(0);
    expect(resWithHistory.bonusCore).toBe(0);
  });

  it('evaluates all 12 feats, deduplicates alreadyClaimed, and supports the 4 compliant heroes', () => {
    expect(FEAT_DEFS).toHaveLength(12);

    const allDone = evaluateRunFeats(
      makeEmptyRunStats({
        kills: 80,
        victory: true,
        maxStreak: 15,
        maxErasedSingleBurst: 12,
        tribulationPerfect: true,
        awakeningsCount: 2,
        treasureImpKilled: true,
        kegsDetonated: 5,
        bossNoHit: true,
        shrinePactsTaken: 1,
        dailyDecreeActive: true,
        heroId: 'manong',
      }),
      ['streak_6', 'erase_10'],
      ['facai'],
    );

    expect(allDone.newlyClaimed).toHaveLength(10);
    expect(allDone.newlyClaimed.map((f) => f.id)).not.toContain('streak_6');
    expect(allDone.newlyClaimed.map((f) => f.id)).not.toContain('erase_10');
    expect(allDone.newlyClaimed.map((f) => f.id)).toContain('two_heroes_clear');
    expect(allDone.nextNearest).toBeNull();

    const expectedStones = FEAT_DEFS.filter((f) => f.id !== 'streak_6' && f.id !== 'erase_10').reduce(
      (sum, f) => sum + f.reward.stones,
      0,
    );
    expect(allDone.bonusStones).toBe(expectedStones);
    expect(allDone.bonusCrystal).toBe(4);
    expect(allDone.bonusCore).toBe(1);

    // Re-running with all claimed returns empty & null nudge
    const allClaimed = evaluateRunFeats(
      makeEmptyRunStats({ kills: 99, victory: true, maxStreak: 20 }),
      FEAT_DEFS.map((f) => f.id),
      ['cultivator', 'kapibula'],
    );
    expect(allClaimed.newlyClaimed).toEqual([]);
    expect(allClaimed.bonusStones).toBe(0);
    expect(allClaimed.nextNearest).toBeNull();
    expect(FEAT_MAP.streak_12.reward).toEqual({ stones: 45, crystal: 2, core: 0 });
  });

  it('picks the highest-ratio unclaimed feat for nextNearest nudge', () => {
    const res = evaluateRunFeats(
      makeEmptyRunStats({
        kills: 24,
        maxStreak: 10, // claims streak_6; streak_12 at 10/12 = 0.833
        kegsDetonated: 3, // kegs_4 at 3/4 = 0.75
        maxErasedSingleBurst: 6, // erase_10 at 6/10 = 0.60
      }),
      [],
      [],
    );
    expect(res.newlyClaimed.map((f) => f.id)).toEqual(['streak_6']);
    expect(res.bonusStones).toBe(20);
    expect(res.nextNearest?.feat.id).toBe('streak_12');
    expect(res.nextNearest?.remaining).toBe(2);
    expect(res.nextNearest?.ratio).toBeCloseTo(10 / 12, 6);
    expect(res.nextNearest?.nudgeText).toContain('再连破 2 煞');
    expect(res.nextNearest?.nudgeText).toContain('+45 灵石');
  });

  it('contains zero compliance-forbidden, gambling, blood-burn, or ad strings across all texts', () => {
    const extraBanned = ['赌', '燃血', '广告', '看视频', '激励视频', '连杀', '抽奖', '盲盒'];
    const allBanned = [...COMPLIANCE_FORBIDDEN_STRINGS, ...extraBanned];

    const texts: string[] = [
      SHRINE_DECLINE_LABEL,
      SHRINE_DECLINE_DESC,
      ...SHRINE_PACTS.flatMap((p) => [p.name, p.tag, p.boonText, p.costText]),
      ...DAILY_DECREES.flatMap((d) => [d.name, d.shortTag, d.boonText, d.curseText, d.rewardText]),
      ...FEAT_DEFS.flatMap((f) => [
        f.name,
        f.desc,
        f.measure(makeEmptyRunStats({ maxStreak: 3, kegsDetonated: 1 }), 1).nudgePrefix,
      ]),
    ];

    for (const text of texts) {
      for (const word of allBanned) {
        expect(text, `"${text}" must not contain "${word}"`).not.toContain(word);
      }
    }
  });
});
