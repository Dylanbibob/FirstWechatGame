import { WECHAT_COMPLIANCE, isHeroBlockedInCompliance } from './compliance';
import type { HeroId } from './heroes';
import type { SkillId } from './skills';

/**
 * P4 「今日天象」（离线确定性每日词条）与「破煞功绩」（12 项一次性局内功绩）。
 * 严守 SaveData v5 兼容（仅使用可选字段）及微信合规措辞（连破/誓约/焚元，零广告/赌博词）。
 */
export type DailyDecreeId =
  | 'thunder_blast'
  | 'bullet_swords'
  | 'gale_dragon'
  | 'double_omen'
  | 'armor_surge'
  | 'immortal_descent'
  | 'boss_rush';

export interface DailyDecreeModifiers {
  chainRadiusMult: number;
  kegSpawnMult: number;
  enemyHpMult: number;
  bulletSpeedMult: number;
  moveSpeedMult: number;
  chargeSpeedMult: number;
  maxHpDelta: number;
  minMaxHp: number;
  maxConcurrentMult: number;
  ironWeightMult: number;
  armorBreakNovaRadius: number;
  tribulationLevelDelta: number;
  tribulationDemonHpMult: number;
  waveDurationMult: number;
  bossHpMult: number;
  startingSkill: SkillId | null;
  startingTreasureDrafts: number;
  startWithShrine: boolean;
  stoneYieldMult: number;
  crystalYieldMult: number;
  clearBonusCore: number;
}

export interface DailyDecreeDef {
  id: DailyDecreeId;
  name: string;
  shortTag: string;
  boonText: string;
  curseText: string;
  rewardText: string;
  accentColor: string;
  mods: DailyDecreeModifiers;
}

export const DAILY_FIRST_CLEAR_BONUS = {
  stones: 60,
  crystal: 3,
  core: 1,
} as const;

export function getNeutralDailyModifiers(): DailyDecreeModifiers {
  return {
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
  };
}

function makeDecreeMods(patch: Partial<DailyDecreeModifiers>): DailyDecreeModifiers {
  return { ...getNeutralDailyModifiers(), ...patch };
}

export const DAILY_DECREES: readonly DailyDecreeDef[] = [
  {
    id: 'thunder_blast',
    name: '万雷引爆日',
    shortTag: '万雷',
    boonText: '连爆半径 +40% · 爆裂妖丹出现率 ×2',
    curseText: '妖煞生命 +20%',
    rewardText: '灵石收益 +30%',
    accentColor: '#a985ff',
    mods: makeDecreeMods({
      chainRadiusMult: 1.4,
      kegSpawnMult: 2,
      enemyHpMult: 1.2,
      stoneYieldMult: 1.3,
    }),
  },
  {
    id: 'bullet_swords',
    name: '弹幕化剑日',
    shortTag: '化剑',
    boonText: '开局获赠 Lv.1 消弹飞针',
    curseText: '敌方弹幕速度 +18%',
    rewardText: '灵石收益 +30%',
    accentColor: '#f2c864',
    mods: makeDecreeMods({
      startingSkill: 'bullet_needle',
      bulletSpeedMult: 1.18,
      stoneYieldMult: 1.3,
    }),
  },
  {
    id: 'gale_dragon',
    name: '疾风游龙日',
    shortTag: '疾风',
    boonText: '移速与聚气速度 +22%',
    curseText: '生命上限 -1（最低 3）',
    rewardText: '灵石收益 +35%',
    accentColor: '#62dde8',
    mods: makeDecreeMods({
      moveSpeedMult: 1.22,
      chargeSpeedMult: 1.22,
      maxHpDelta: -1,
      minMaxHp: 3,
      stoneYieldMult: 1.35,
    }),
  },
  {
    id: 'double_omen',
    name: '双倍奇遇日',
    shortTag: '奇遇',
    boonText: '开局伴生 1 座天机坛 · 赠 1 次珍品选技',
    curseText: '同屏妖煞上限 +25%',
    rewardText: '灵石收益 +35%',
    accentColor: '#66e3a8',
    mods: makeDecreeMods({
      startWithShrine: true,
      startingTreasureDrafts: 1,
      maxConcurrentMult: 1.25,
      stoneYieldMult: 1.35,
    }),
  },
  {
    id: 'armor_surge',
    name: '破甲狂潮日',
    shortTag: '破甲',
    boonText: '击碎护甲触发 120px 震荡新星',
    curseText: '铁甲妖出现权重提升',
    rewardText: '赤晶收益 +40%',
    accentColor: '#ff965a',
    mods: makeDecreeMods({
      ironWeightMult: 1.85,
      armorBreakNovaRadius: 120,
      crystalYieldMult: 1.4,
    }),
  },
  {
    id: 'immortal_descent',
    name: '仙尊降世日',
    shortTag: '仙尊',
    boonText: '渡劫解锁等级 -1',
    curseText: '心魔生命 +25%',
    rewardText: '灵石收益 +30%',
    accentColor: '#ffe07d',
    mods: makeDecreeMods({
      tribulationLevelDelta: -1,
      tribulationDemonHpMult: 1.25,
      stoneYieldMult: 1.3,
    }),
  },
  {
    id: 'boss_rush',
    name: '极速首领战',
    shortTag: '速战',
    boonText: '波次时长 -35%（约 95 秒直面妖王）',
    curseText: '妖王生命 +15%',
    rewardText: '通关额外 +1 妖王内丹',
    accentColor: '#ff6f78',
    mods: makeDecreeMods({
      waveDurationMult: 0.65,
      bossHpMult: 1.15,
      clearBonusCore: 1,
    }),
  },
] as const;

export const DAILY_DECREE_MAP: Record<DailyDecreeId, DailyDecreeDef> = DAILY_DECREES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<DailyDecreeId, DailyDecreeDef>,
);

export function getLocalDateKey(date: Date = new Date()): string {
  const y = String(date.getFullYear()).padStart(4, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function hashDateKeyToIndex(dateKey: string, count: number): number {
  const match = DATE_KEY_RE.exec(dateKey);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const utcDay = Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY);
    const week = Math.floor(utcDay / count);
    const dayInWeek = ((utcDay % count) + count) % count;
    // 每周遍历全部 7 条天象且跨周不连重，同时星期对应逐周轮转
    return (((dayInWeek + week * 3) % count) + count) % count;
  }
  // FNV-1a 32-bit 兜底哈希
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % count;
}

export function getDailyDecree(dateKey: string = getLocalDateKey()): DailyDecreeDef {
  const idx = hashDateKeyToIndex(dateKey, DAILY_DECREES.length);
  return DAILY_DECREES[idx];
}

// ---------------------------------------------------------------------------
// 破煞功绩（12 项一次性局内功绩，结算自动领取）
// ---------------------------------------------------------------------------

export type FeatId =
  | 'streak_6'
  | 'streak_12'
  | 'erase_10'
  | 'tribulation_perfect'
  | 'awakening_1'
  | 'awakening_2'
  | 'treasure_imp'
  | 'boss_no_hit'
  | 'pact_clear'
  | 'kegs_4'
  | 'daily_clear'
  | 'two_heroes_clear';

export interface FeatReward {
  stones: number;
  crystal: number;
  core: number;
}

export interface RunFeatStats {
  kills: number;
  victory: boolean;
  maxStreak: number;
  maxErasedSingleBurst: number;
  tribulationPerfect: boolean;
  awakeningsCount: number;
  treasureImpKilled: boolean;
  kegsDetonated: number;
  bossNoHit: boolean;
  shrinePactsTaken: number;
  dailyDecreeActive: boolean;
  heroId?: HeroId;
}

interface FeatProgress {
  done: boolean;
  current: number;
  target: number;
  nudgePrefix: string;
}

export interface FeatDef {
  id: FeatId;
  name: string;
  desc: string;
  target: number;
  reward: FeatReward;
  /** 内部进度计算器（纯函数）。 */
  measure: (stats: RunFeatStats, clearedHeroCount: number) => FeatProgress;
}

export interface FeatNearMiss {
  feat: FeatDef;
  current: number;
  target: number;
  remaining: number;
  ratio: number;
  nudgeText: string;
}

export interface FeatEvalResult {
  newlyClaimed: FeatDef[];
  bonusStones: number;
  bonusCrystal: number;
  bonusCore: number;
  nextNearest: FeatNearMiss | null;
}

function formatRewardTag(reward: FeatReward): string {
  const parts: string[] = [];
  if (reward.stones > 0) parts.push(`+${reward.stones} 灵石`);
  if (reward.crystal > 0) parts.push(`+${reward.crystal} 赤晶`);
  if (reward.core > 0) parts.push(`+${reward.core} 内丹`);
  return parts.join('·');
}

export const FEAT_DEFS: readonly FeatDef[] = [
  {
    id: 'streak_6',
    name: '六连破煞',
    desc: '单局最高连破达到 6',
    target: 6,
    reward: { stones: 20, crystal: 0, core: 0 },
    measure: (s) => {
      const cur = Math.max(0, Math.floor(s.maxStreak));
      const rem = Math.max(1, 6 - cur);
      return { done: cur >= 6, current: Math.min(cur, 6), target: 6, nudgePrefix: `再连破 ${rem} 煞` };
    },
  },
  {
    id: 'streak_12',
    name: '十二连破',
    desc: '单局最高连破达到 12',
    target: 12,
    reward: { stones: 45, crystal: 2, core: 0 },
    measure: (s) => {
      const cur = Math.max(0, Math.floor(s.maxStreak));
      const rem = Math.max(1, 12 - cur);
      return { done: cur >= 12, current: Math.min(cur, 12), target: 12, nudgePrefix: `再连破 ${rem} 煞` };
    },
  },
  {
    id: 'erase_10',
    name: '一念清弹',
    desc: '单次破阵消除弹幕 ≥ 10',
    target: 10,
    reward: { stones: 30, crystal: 0, core: 0 },
    measure: (s) => {
      const cur = Math.max(0, Math.floor(s.maxErasedSingleBurst));
      const rem = Math.max(1, 10 - cur);
      return {
        done: cur >= 10,
        current: Math.min(cur, 10),
        target: 10,
        nudgePrefix: `单破再多消 ${rem} 弹`,
      };
    },
  },
  {
    id: 'tribulation_perfect',
    name: '天劫无瑕',
    desc: '单局达成 1 次完美渡劫',
    target: 1,
    reward: { stones: 40, crystal: 2, core: 0 },
    measure: (s) => ({
      done: Boolean(s.tribulationPerfect),
      current: s.tribulationPerfect ? 1 : 0,
      target: 1,
      nudgePrefix: '达成完美渡劫',
    }),
  },
  {
    id: 'awakening_1',
    name: '初窥合道',
    desc: '单局激活 1 项合道绝技',
    target: 1,
    reward: { stones: 35, crystal: 0, core: 0 },
    measure: (s) => {
      const cur = Math.max(0, Math.floor(s.awakeningsCount));
      return {
        done: cur >= 1,
        current: Math.min(cur, 1),
        target: 1,
        nudgePrefix: '单局激活 1 项合道',
      };
    },
  },
  {
    id: 'awakening_2',
    name: '双道同修',
    desc: '单局激活 2 项合道绝技',
    target: 2,
    reward: { stones: 65, crystal: 0, core: 0 },
    measure: (s) => {
      const cur = Math.max(0, Math.floor(s.awakeningsCount));
      const rem = Math.max(1, 2 - cur);
      return {
        done: cur >= 2,
        current: Math.min(cur, 2),
        target: 2,
        nudgePrefix: `单局再激活 ${rem} 项合道`,
      };
    },
  },
  {
    id: 'treasure_imp',
    name: '灵童献宝',
    desc: '击退 1 只聚宝灵童',
    target: 1,
    reward: { stones: 30, crystal: 0, core: 0 },
    measure: (s) => ({
      done: Boolean(s.treasureImpKilled),
      current: s.treasureImpKilled ? 1 : 0,
      target: 1,
      nudgePrefix: '击退聚宝灵童',
    }),
  },
  {
    id: 'boss_no_hit',
    name: '无伤伏魔',
    desc: '妖王战无伤通关',
    target: 1,
    reward: { stones: 90, crystal: 0, core: 1 },
    measure: (s) => ({
      done: Boolean(s.victory && s.bossNoHit),
      current: s.victory && s.bossNoHit ? 1 : 0,
      target: 1,
      nudgePrefix: '妖王战无伤通关',
    }),
  },
  {
    id: 'pact_clear',
    name: '誓约破境',
    desc: '背负至少 1 项天机誓约通关',
    target: 2,
    reward: { stones: 55, crystal: 0, core: 0 },
    measure: (s) => {
      const hasPact = s.shrinePactsTaken >= 1;
      const done = Boolean(s.victory && hasPact);
      return {
        done,
        current: done ? 2 : hasPact ? 1 : 0,
        target: 2,
        nudgePrefix: '背负誓约通关',
      };
    },
  },
  {
    id: 'kegs_4',
    name: '连环丹爆',
    desc: '单局引爆 ≥ 4 枚爆裂妖丹',
    target: 4,
    reward: { stones: 25, crystal: 0, core: 0 },
    measure: (s) => {
      const cur = Math.max(0, Math.floor(s.kegsDetonated));
      const rem = Math.max(1, 4 - cur);
      return {
        done: cur >= 4,
        current: Math.min(cur, 4),
        target: 4,
        nudgePrefix: `再引爆 ${rem} 枚妖丹`,
      };
    },
  },
  {
    id: 'daily_clear',
    name: '应天而行',
    desc: '开启今日天象并通关',
    target: 2,
    reward: { stones: 60, crystal: 0, core: 0 },
    measure: (s) => {
      const active = Boolean(s.dailyDecreeActive);
      const done = Boolean(s.victory && active);
      return {
        done,
        current: done ? 2 : active ? 1 : 0,
        target: 2,
        nudgePrefix: '通关今日天象',
      };
    },
  },
  {
    id: 'two_heroes_clear',
    name: '双侠同辉',
    desc: '使用 ≥ 2 名不同角色通关',
    target: 2,
    reward: { stones: 80, crystal: 0, core: 0 },
    measure: (s, clearedHeroCount) => {
      const done = Boolean(s.victory && clearedHeroCount >= 2);
      const shownCur = done ? 2 : Math.min(1, clearedHeroCount);
      const nudgePrefix =
        clearedHeroCount >= 2 ? '任意通关 1 次' : `再用 ${2 - shownCur} 名角色通关`;
      return { done, current: shownCur, target: 2, nudgePrefix };
    },
  },
] as const;

export const FEAT_MAP: Record<FeatId, FeatDef> = FEAT_DEFS.reduce(
  (acc, feat) => {
    acc[feat.id] = feat;
    return acc;
  },
  {} as Record<FeatId, FeatDef>,
);

function countEligibleClearedHeroes(
  clearedHeroIds: readonly HeroId[],
  victory: boolean,
  runHeroId?: HeroId,
): number {
  const unique = new Set<HeroId>();
  for (const id of clearedHeroIds) {
    if (!WECHAT_COMPLIANCE || !isHeroBlockedInCompliance(id)) {
      unique.add(id);
    }
  }
  if (victory && runHeroId && (!WECHAT_COMPLIANCE || !isHeroBlockedInCompliance(runHeroId))) {
    unique.add(runHeroId);
  }
  return unique.size;
}

/**
 * 结算本局新达成的「破煞功绩」并挑出最接近达成的未领功绩（near-miss 提示）。
 * 零行动空局严格返回 0 项新功绩与 0 奖励，保障 `overhaul.test.ts` 单次收益乘算不变量。
 */
export function evaluateRunFeats(
  stats: RunFeatStats,
  alreadyClaimed: readonly string[] = [],
  clearedHeroIds: readonly HeroId[] = [],
): FeatEvalResult {
  const isEmptyRun =
    stats.kills === 0 &&
    !stats.victory &&
    stats.maxStreak === 0 &&
    stats.maxErasedSingleBurst === 0 &&
    !stats.tribulationPerfect &&
    stats.awakeningsCount === 0 &&
    !stats.treasureImpKilled &&
    stats.kegsDetonated === 0;

  const claimedSet = new Set(alreadyClaimed);
  const clearedHeroCount = countEligibleClearedHeroes(clearedHeroIds, stats.victory, stats.heroId);

  const newlyClaimed: FeatDef[] = [];
  let bonusStones = 0;
  let bonusCrystal = 0;
  let bonusCore = 0;
  let nextNearest: FeatNearMiss | null = null;

  for (const feat of FEAT_DEFS) {
    if (claimedSet.has(feat.id)) continue;
    const progress = feat.measure(stats, clearedHeroCount);

    if (!isEmptyRun && progress.done) {
      newlyClaimed.push(feat);
      bonusStones += feat.reward.stones;
      bonusCrystal += feat.reward.crystal;
      bonusCore += feat.reward.core;
      continue;
    }

    if (progress.current > 0 && progress.current < progress.target) {
      const ratio = progress.current / progress.target;
      const remaining = progress.target - progress.current;
      const better =
        !nextNearest ||
        ratio > nextNearest.ratio ||
        (ratio === nextNearest.ratio && remaining < nextNearest.remaining) ||
        (ratio === nextNearest.ratio &&
          remaining === nextNearest.remaining &&
          feat.reward.stones > nextNearest.feat.reward.stones);
      if (better) {
        nextNearest = {
          feat,
          current: progress.current,
          target: progress.target,
          remaining,
          ratio,
          nudgeText: `${progress.nudgePrefix}领 ${formatRewardTag(feat.reward)}`,
        };
      }
    }
  }

  return { newlyClaimed, bonusStones, bonusCrystal, bonusCore, nextNearest };
}
