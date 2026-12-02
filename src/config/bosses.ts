import { BIOME_MAP, type BiomeId } from './biomes';
import { BOSS_CONFIG } from './params';
import type { GameMode } from '../game/types';

export type BossId =
  | 'boss_xuanming'
  | 'boss_haihuang'
  | 'boss_zhenmu'
  | 'boss_rongyan'
  | 'boss_jielei';

export type BossSpriteKey = BossId;

export interface BossCallouts {
  intro: string;
  signature: string;
  phase2: string;
  break: string;
}

export interface BossDef {
  id: BossId;
  biomeId: BiomeId;
  spriteKey: BossSpriteKey;
  spritePath: string;
  name: string;
  title: string;
  subtitle: string;
  baseHpMult: number;
  baseStaggerMult: number;
  radius: number;
  scoreMult: number;
  stonesMult: number;
  primaryColor: string;
  accentColor: string;
  callouts: BossCallouts;
}

export const BOSS_DEFS: readonly BossDef[] = [
  {
    id: 'boss_xuanming',
    biomeId: 'land',
    spriteKey: 'boss_xuanming',
    spritePath: 'assets/sprites/boss-xuanming.png',
    name: '玄冥魔尊',
    title: '镇狱妖王',
    subtitle: '聚煞吐息、玄冥魔光扫射与妖卫召阵',
    baseHpMult: 1.0,
    baseStaggerMult: 1.0,
    radius: BOSS_CONFIG.radius,
    scoreMult: 1.0,
    stonesMult: 1.0,
    primaryColor: '#5c266e',
    accentColor: '#eb6ad2',
    callouts: {
      intro: '青崖封魔裂，玄冥魔尊现身!',
      signature: '玄冥魔光 · 避其锋芒!',
      phase2: '魔尊狂化 · 暗雷降世!',
      break: '魔尊破防 · 速攻!',
    },
  },
  {
    id: 'boss_haihuang',
    biomeId: 'sea',
    spriteKey: 'boss_haihuang',
    spritePath: 'assets/sprites/boss-haihuang.png',
    name: '归墟海皇',
    title: '沉渊龙神',
    subtitle: '掀海怒涛推击、深渊漩涡牵引与触须重砸',
    baseHpMult: 1.12,
    baseStaggerMult: 1.05,
    radius: 36,
    scoreMult: 1.15,
    stonesMult: 1.15,
    primaryColor: '#176b94',
    accentColor: '#6ce6c1',
    callouts: {
      intro: '归墟海眼翻涌，沉渊龙神降临!',
      signature: '怒涛排空 · 借岩躲避潮汐!',
      phase2: '深渊涡流狂啸 · 慎防卷入!',
      break: '海皇破甲 · 趁潮退强攻!',
    },
  },
  {
    id: 'boss_zhenmu',
    biomeId: 'crypt',
    spriteKey: 'boss_zhenmu',
    spritePath: 'assets/sprites/boss-zhenmu.png',
    name: '青铜镇墓尊',
    title: '幽冥守陵',
    subtitle: '三面青铜旋盾护体与双联咒灯图腾共振',
    baseHpMult: 1.18,
    baseStaggerMult: 1.15,
    radius: 36,
    scoreMult: 1.25,
    stonesMult: 1.25,
    primaryColor: '#4a6b5d',
    accentColor: '#d8b366',
    callouts: {
      intro: '地宫铜门轰鸣，青铜镇墓尊苏醒!',
      signature: '玄铜护盾旋起 · 寻隙击灯破阵!',
      phase2: '双联咒灯重燃 · 斩灯夺势!',
      break: '铜盾崩裂 · 重伤镇墓尊!',
    },
  },
  {
    id: 'boss_rongyan',
    biomeId: 'volcano',
    spriteKey: 'boss_rongyan',
    spritePath: 'assets/sprites/boss-rongyan.png',
    name: '焚天熔岩龙',
    title: '黑曜炎帝',
    subtitle: '三段蓄力俯冲龙撞与熔岩灼地余烬池',
    baseHpMult: 1.24,
    baseStaggerMult: 1.2,
    radius: 38,
    scoreMult: 1.35,
    stonesMult: 1.35,
    primaryColor: '#8c2419',
    accentColor: '#ff964f',
    callouts: {
      intro: '地火冲霄，焚天熔岩龙破岩而出!',
      signature: '三连龙冲 · 引其撞击黑曜石柱!',
      phase2: '炎帝暴走 · 熔浆漫野!',
      break: '龙角震碎 · 趁晕狂攻!',
    },
  },
  {
    id: 'boss_jielei',
    biomeId: 'heaven',
    spriteKey: 'boss_jielei',
    spritePath: 'assets/sprites/boss-jielei.png',
    name: '太虚劫雷尊',
    title: '九霄天罚',
    subtitle: '棋盘天劫雷阵与阴阳相克轮转法盾',
    baseHpMult: 1.32,
    baseStaggerMult: 1.25,
    radius: 38,
    scoreMult: 1.5,
    stonesMult: 1.5,
    primaryColor: '#2d3b87',
    accentColor: '#ffd463',
    callouts: {
      intro: '九天劫云合拢，太虚劫雷尊降罚!',
      signature: '天劫棋盘 · 踏入安全雷格!',
      phase2: '阴阳倒转 · 满月合鸣或异相破盾!',
      break: '雷盾尽碎 · 天罚反噬!',
    },
  },
];

export const BOSS_MAP: Record<BossId, BossDef> = BOSS_DEFS.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<BossId, BossDef>,
);

export const BIOME_BOSS_MAP: Record<BiomeId, BossDef> = BOSS_DEFS.reduce(
  (acc, def) => {
    acc[def.biomeId] = def;
    return acc;
  },
  {} as Record<BiomeId, BossDef>,
);

export const ENDLESS_BOSS_ORDER: readonly BossId[] = [
  'boss_xuanming',
  'boss_haihuang',
  'boss_zhenmu',
  'boss_rongyan',
  'boss_jielei',
];

/**
 * Resolve which Boss leads a given encounter:
 * - Chapter mode always spawns that biome's signature Boss.
 * - Endless mode deterministically rotates through all 5 Bosses every 5 waves
 *   (waves 5 -> xuanming, 10 -> haihuang, 15 -> zhenmu, 20 -> rongyan, 25 -> jielei, 30 -> xuanming).
 */
export function getBossDefForEncounter(
  biomeId: BiomeId,
  wave: number,
  mode: GameMode,
): BossDef {
  if (mode === 'endless') {
    const safeWave = Math.max(1, Math.floor(wave));
    const cycleIndex = Math.floor((safeWave - 1) / 5) % ENDLESS_BOSS_ORDER.length;
    const bossId = ENDLESS_BOSS_ORDER[cycleIndex];
    return BOSS_MAP[bossId];
  }
  return BIOME_BOSS_MAP[biomeId] ?? BOSS_MAP.boss_xuanming;
}

export function computeBossEncounterStats(
  def: BossDef,
  biomeId: BiomeId,
  scaleWave: number,
): { maxHp: number; maxStagger: number } {
  const biomeCfg = BIOME_MAP[biomeId];
  const hpMult = biomeCfg ? biomeCfg.hpMult : 1.0;
  const maxHp = Math.round(BOSS_CONFIG.baseHp * def.baseHpMult * scaleWave * hpMult);
  const maxStagger = Math.round(
    BOSS_CONFIG.baseStagger * def.baseStaggerMult * (1 + (scaleWave - 1) * 0.4),
  );
  return { maxHp, maxStagger };
}
