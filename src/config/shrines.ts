import type { GameMode } from '../game/types';

/**
 * P3 「天机奇遇」风险-收益祭坛誓约配置（纯数据与纯函数，无副作用）。
 * 严守 pip-scale 数值与微信合规规范（零赌博/燃血/广告用语）。
 */
export type ShrinePactId =
  | 'burning_oath'
  | 'gale_shed'
  | 'lure_fortune'
  | 'focused_array'
  | 'vast_array'
  | 'xuan_ward';

export interface ShrineImmediateEffect {
  /** 扣除当前生命点数（配合 nonLethal=true，余 1 时改扣护盾，绝不致死）。 */
  costCurrentHp?: number;
  /** 显式非致死护栏元数据。 */
  nonLethal?: boolean;
  /** 当前生命仅为 1 时改扣的护盾层数。 */
  fallbackStripShield?: number;
  /** 回复生命点数；若已满生命则转为护盾（调用方钳制 <= maxWaveShield）。 */
  healOrShieldPip?: number;
  /** 赋予便携灵泉涌动持续秒数（springSurgeTimerSec）。 */
  springSurgeSec?: number;
  /** 额外赠送保底「珍品+」技能选牌次数。 */
  bonusTreasureDrafts?: number;
}

export interface ShrineModifiers {
  blastDamageMult: number;
  goldenDamageBonus: number;
  waveShieldCapDelta: number;
  moveSpeedMult: number;
  chargeSpeedMult: number;
  chargeDurationMult: number;
  maxRingRadiusMult: number;
  chainRadiusMult: number;
  bossStaggerMult: number;
  enemySpeedMult: number;
  spawnIntervalMult: number;
  yieldMult: number;
}

export interface ShrinePactDef {
  id: ShrinePactId;
  name: string;
  tag: '誓约' | '赐福';
  isSafeBlessing: boolean;
  boonText: string;
  costText: string;
  accentColor: string;
  immediate?: ShrineImmediateEffect;
  mods?: Partial<ShrineModifiers>;
}

export const SHRINE_DECLINE_STONES = 8;
export const SHRINE_DECLINE_LABEL = '拂袖而去';
export const SHRINE_DECLINE_DESC = '不立誓约，稳得 +8 灵石';
export const SHRINE_ABSORB_SEC = 0.9;
export const SHRINE_RADIUS = 78;

export const SHRINE_PACTS: readonly ShrinePactDef[] = [
  {
    id: 'burning_oath',
    name: '焚元剑誓',
    tag: '誓约',
    isSafeBlessing: false,
    boonText: '基础破阵伤害 +32% · 天人合一倍率 +0.30',
    costText: '损耗 1 点当前生命（余 1 改扣护盾，不致死）',
    accentColor: '#ff7a59',
    immediate: {
      costCurrentHp: 1,
      nonLethal: true,
      fallbackStripShield: 1,
    },
    mods: {
      blastDamageMult: 1.32,
      goldenDamageBonus: 0.3,
    },
  },
  {
    id: 'gale_shed',
    name: '疾风弃甲',
    tag: '誓约',
    isSafeBlessing: false,
    boonText: '移动速度 +18% · 聚气速度 +22%',
    costText: '波次护盾上限 -1（最低 0）',
    accentColor: '#66dce8',
    mods: {
      waveShieldCapDelta: -1,
      moveSpeedMult: 1.18,
      chargeSpeedMult: 1.22,
    },
  },
  {
    id: 'lure_fortune',
    name: '引煞聚宝',
    tag: '誓约',
    isSafeBlessing: false,
    boonText: '本局灵石与材料收益 +35% · 赠 1 次珍品以上选技',
    costText: '妖煞移速 +14% · 刷怪间隔 -12%',
    accentColor: '#f2c14e',
    immediate: {
      bonusTreasureDrafts: 1,
    },
    mods: {
      enemySpeedMult: 1.14,
      spawnIntervalMult: 0.88,
      yieldMult: 1.35,
    },
  },
  {
    id: 'focused_array',
    name: '极意缩阵',
    tag: '誓约',
    isSafeBlessing: false,
    boonText: '破阵伤害 +28% · 妖王破韧 +28%',
    costText: '最大灵阵半径 -14%',
    accentColor: '#d99bff',
    mods: {
      maxRingRadiusMult: 0.86,
      blastDamageMult: 1.28,
      bossStaggerMult: 1.28,
    },
  },
  {
    id: 'vast_array',
    name: '巨阵连绵',
    tag: '誓约',
    isSafeBlessing: false,
    boonText: '灵阵半径 +24% · 连爆半径 +28%',
    costText: '蓄力耗时 +15%',
    accentColor: '#76b5ff',
    mods: {
      chargeDurationMult: 1.15,
      maxRingRadiusMult: 1.24,
      chainRadiusMult: 1.28,
    },
  },
  {
    id: 'xuan_ward',
    name: '玄元护道',
    tag: '赐福',
    isSafeBlessing: true,
    boonText: '恢复 1 点生命（满则转 1 层护盾）· 8 秒灵泉涌动',
    costText: '无代价',
    accentColor: '#62e0a8',
    immediate: {
      healOrShieldPip: 1,
      springSurgeSec: 8,
    },
  },
] as const;

export const SHRINE_PACT_MAP: Record<ShrinePactId, ShrinePactDef> = SHRINE_PACTS.reduce(
  (acc, pact) => {
    acc[pact.id] = pact;
    return acc;
  },
  {} as Record<ShrinePactId, ShrinePactDef>,
);

/**
 * 章节模式：第 2、4 波生成 1 座「天机坛」。
 * 无尽模式：每第 3 个非首领波生成（`buildEndlessWave` 中每 5 波为首领波 -> 3, 7, 11, 14, 18...）。
 */
export function shouldSpawnShrineForWave(waveNumber: number, mode: GameMode): boolean {
  if (!Number.isInteger(waveNumber) || waveNumber < 1) return false;
  if (mode === 'chapter1') {
    return waveNumber === 2 || waveNumber === 4;
  }
  if (waveNumber % 5 === 0) return false;
  const nonBossIndex = waveNumber - Math.floor(waveNumber / 5);
  return nonBossIndex > 0 && nonBossIndex % 3 === 0;
}

/**
 * 抽取至多 2 项尚未拥有的誓约/赐福（调用方补 render 第 3 张安全离开卡 `SHRINE_DECLINE_STONES`）。
 */
export function rollShrineChoices(
  activePacts: readonly ShrinePactId[],
  rand: () => number = Math.random,
): ShrinePactDef[] {
  const owned = new Set(activePacts);
  const pool = SHRINE_PACTS.filter((p) => !owned.has(p.id));
  const picked: ShrinePactDef[] = [];
  const targetCount = Math.min(2, pool.length);

  for (let i = 0; i < targetCount; i++) {
    const r = Math.min(0.999999, Math.max(0, rand()));
    const idx = Math.floor(r * pool.length);
    picked.push(pool[idx]);
    pool.splice(idx, 1);
  }
  return picked;
}

/**
 * 非致死生命代价结算辅助：`hp > 1` 扣生命（最低保留 1），`hp <= 1` 改扣护盾（最低 0）。
 */
export function applyNonLethalHpCost(
  hp: number,
  shield: number,
  cost = 1,
  fallbackStripShield = cost,
): { hp: number; shield: number } {
  if (cost <= 0) return { hp, shield };
  if (hp > 1) {
    return { hp: Math.max(1, hp - cost), shield };
  }
  return { hp: Math.max(1, hp), shield: Math.max(0, shield - Math.max(0, fallbackStripShield)) };
}

/**
 * 聚合当前已立誓约的修正；`activePacts` 为空时严格返回恒等值（保证基线测试零漂移）。
 */
export function computeShrineModifiers(activePacts: readonly ShrinePactId[]): ShrineModifiers {
  const out: ShrineModifiers = {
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
  };
  if (activePacts.length === 0) return out;

  const seen = new Set<ShrinePactId>();
  for (const id of activePacts) {
    if (seen.has(id)) continue;
    seen.add(id);
    const m = SHRINE_PACT_MAP[id]?.mods;
    if (!m) continue;
    if (m.blastDamageMult !== undefined) out.blastDamageMult *= m.blastDamageMult;
    if (m.goldenDamageBonus !== undefined) out.goldenDamageBonus += m.goldenDamageBonus;
    if (m.waveShieldCapDelta !== undefined) out.waveShieldCapDelta += m.waveShieldCapDelta;
    if (m.moveSpeedMult !== undefined) out.moveSpeedMult *= m.moveSpeedMult;
    if (m.chargeSpeedMult !== undefined) out.chargeSpeedMult *= m.chargeSpeedMult;
    if (m.chargeDurationMult !== undefined) out.chargeDurationMult *= m.chargeDurationMult;
    if (m.maxRingRadiusMult !== undefined) out.maxRingRadiusMult *= m.maxRingRadiusMult;
    if (m.chainRadiusMult !== undefined) out.chainRadiusMult *= m.chainRadiusMult;
    if (m.bossStaggerMult !== undefined) out.bossStaggerMult *= m.bossStaggerMult;
    if (m.enemySpeedMult !== undefined) out.enemySpeedMult *= m.enemySpeedMult;
    if (m.spawnIntervalMult !== undefined) out.spawnIntervalMult *= m.spawnIntervalMult;
    if (m.yieldMult !== undefined) out.yieldMult *= m.yieldMult;
  }
  return out;
}
