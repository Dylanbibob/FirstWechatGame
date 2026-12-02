import type { SaveData } from '../game/types';
import { ARTIFACT_VARIANT_MAP, type ArtifactVariantId } from './forgeTax';

export type ArtifactSlot = 'disk' | 'robe' | 'orb';
export type ArtifactRarity = 'common' | 'spirit' | 'treasure' | 'immortal';
export type AwakenedAffixId = 'blast' | 'charge' | 'crit' | 'yield' | 'vitality';
export type FurnaceTierId = 'mortal' | 'crimson' | 'celestial';

export interface RarityMeta {
  id: ArtifactRarity;
  label: string;
  color: string;
  bg: string;
  powerMult: number;
}

export const RARITY_META: Record<ArtifactRarity, RarityMeta> = {
  common: {
    id: 'common',
    label: '凡品',
    color: '#b7b3a8',
    bg: 'rgba(183, 179, 168, 0.12)',
    powerMult: 1.0,
  },
  spirit: {
    id: 'spirit',
    label: '灵品',
    color: '#59d2b0',
    bg: 'rgba(89, 210, 176, 0.14)',
    powerMult: 1.65,
  },
  treasure: {
    id: 'treasure',
    label: '宝品',
    color: '#c28bff',
    bg: 'rgba(194, 139, 255, 0.15)',
    powerMult: 2.6,
  },
  immortal: {
    id: 'immortal',
    label: '仙品',
    color: '#ffd463',
    bg: 'rgba(255, 212, 99, 0.18)',
    powerMult: 4.2,
  },
};

export const SLOT_LABELS: Record<ArtifactSlot, string> = {
  disk: '阵盘',
  robe: '道袍',
  orb: '灵珠',
};

export interface AwakenedAffixDef {
  id: AwakenedAffixId;
  name: string;
  desc: string;
  blastPct?: number;
  chargePct?: number;
  critBonus?: number;
  yieldPct?: number;
  hpBonus?: number;
  powerBonus: number;
}

export const AWAKENED_AFFIXES: Record<AwakenedAffixId, AwakenedAffixDef> = {
  blast: {
    id: 'blast',
    name: '破煞',
    desc: '阵爆伤害 +12%',
    blastPct: 0.12,
    powerBonus: 120,
  },
  charge: {
    id: 'charge',
    name: '迅捷',
    desc: '聚灵速度 +10%',
    chargePct: 0.1,
    powerBonus: 110,
  },
  crit: {
    id: 'crit',
    name: '暴鸣',
    desc: '天人合一暴击 +0.25x',
    critBonus: 0.25,
    powerBonus: 130,
  },
  yield: {
    id: 'yield',
    name: '聚宝',
    desc: '灵石与材料收益 +20%',
    yieldPct: 0.2,
    powerBonus: 100,
  },
  vitality: {
    id: 'vitality',
    name: '护道',
    desc: '气血上限 +1',
    hpBonus: 1,
    powerBonus: 125,
  },
};

export const AWAKENED_AFFIX_IDS: AwakenedAffixId[] = [
  'blast',
  'charge',
  'crit',
  'yield',
  'vitality',
];

export interface ArtifactDef {
  id: string;
  name: string;
  slot: ArtifactSlot;
  rarity: ArtifactRarity;
  basePower: number;
  codexPower: number;
  lore: string;
  traitText: string;
  // Quantitative combat bonuses (scale with temper level: 1 + lv * 0.14)
  blastPct?: number;
  chargePct?: number;
  movePct?: number;
  chargeMobilityBonus?: number;
  hpBonus?: number;
  waveShield?: number;
  sweetSpotShift?: number;
  critBonus?: number;
  chainRadiusPct?: number;
  burstSwords?: number;
  staggerPct?: number;
  yieldPct?: number;
  magnetPct?: number;
  hitCounterBlast?: boolean;
}

export interface OwnedArtifact {
  id: string;
  level: number; // 0..200
  affix: AwakenedAffixId | null;
  variant?: ArtifactVariantId | null;
  secondaryVariant?: ArtifactVariantId | null;
}

export const ARTIFACT_DEFS: ArtifactDef[] = [
  // ---- 阵盘 (5) ----
  {
    id: 'disk_bamboo',
    name: '青竹阵盘',
    slot: 'disk',
    rarity: 'common',
    basePower: 80,
    codexPower: 25,
    lore: '山门弟子入门所刻，虽朴拙却蕴一丝清灵。',
    traitText: '阵爆伤害 +10%',
    blastPct: 0.1,
  },
  {
    id: 'disk_jade',
    name: '翠玉八卦盘',
    slot: 'disk',
    rarity: 'spirit',
    basePower: 145,
    codexPower: 45,
    lore: '温玉雕成八门阵纹，灵气流转顺畅倍增。',
    traitText: '阵爆伤害 +18%，聚灵速度 +8%',
    blastPct: 0.18,
    chargePct: 0.08,
  },
  {
    id: 'disk_sword',
    name: '七星剑阵盘',
    slot: 'disk',
    rarity: 'treasure',
    basePower: 240,
    codexPower: 80,
    lore: '阵成之时剑鸣自起，破煞余威化作飞剑追敌。',
    traitText: '阵爆伤害 +24%，每次破阵额外放出 2 道追踪飞剑',
    blastPct: 0.24,
    burstSwords: 2,
  },
  {
    id: 'disk_thunder',
    name: '紫霄引雷盘',
    slot: 'disk',
    rarity: 'treasure',
    basePower: 250,
    codexPower: 85,
    lore: '引九霄天雷入阵，连环渡劫波及更广妖群。',
    traitText: '阵爆伤害 +22%，连环爆破半径 +25%',
    blastPct: 0.22,
    chainRadiusPct: 0.25,
  },
  {
    id: 'disk_celestial',
    name: '太虚万象盘',
    slot: 'disk',
    rarity: 'immortal',
    basePower: 420,
    codexPower: 150,
    lore: '上古仙宗镇派至宝，一念聚虚空，破阵化万剑。',
    traitText: '阵爆 +38%，临界暴击 +0.45x，破阵放出 3 道飞剑',
    blastPct: 0.38,
    critBonus: 0.45,
    burstSwords: 3,
  },

  // ---- 道袍 (5) ----
  {
    id: 'robe_linen',
    name: '玄青道衣',
    slot: 'robe',
    rarity: 'common',
    basePower: 75,
    codexPower: 25,
    lore: '粗麻织就，缀以护心符印，可抵微末煞气。',
    traitText: '气血上限 +1',
    hpBonus: 1,
  },
  {
    id: 'robe_cloud',
    name: '流云鹤氅',
    slot: 'robe',
    rarity: 'spirit',
    basePower: 140,
    codexPower: 45,
    lore: '轻若烟霞，步履间自带御风之势。',
    traitText: '气血 +1，移速 +12%',
    hpBonus: 1,
    movePct: 0.12,
  },
  {
    id: 'robe_bell',
    name: '金钟护法袍',
    slot: 'robe',
    rarity: 'treasure',
    basePower: 245,
    codexPower: 80,
    lore: '以古刹梵钟金粉浸染，每波起手自生护体金钟。',
    traitText: '气血 +2，每波开始额外 +1 层金钟护盾',
    hpBonus: 2,
    waveShield: 1,
  },
  {
    id: 'robe_shadow',
    name: '幽影御风衣',
    slot: 'robe',
    rarity: 'treasure',
    basePower: 240,
    codexPower: 80,
    lore: '蓄力行阵仍可踏步如飞，妖邪难测身形。',
    traitText: '气血 +1，移速 +18%，蓄力期间移速惩罚大幅减轻',
    hpBonus: 1,
    movePct: 0.18,
    chargeMobilityBonus: 0.14,
  },
  {
    id: 'robe_dragon',
    name: '九霄龙鳞仙袍',
    slot: 'robe',
    rarity: 'immortal',
    basePower: 410,
    codexPower: 150,
    lore: '真龙逆鳞织就，受创之际自动反震清散周遭妖弹。',
    traitText: '气血 +3，每波 +1 护盾，受击反震清弹并震伤近敌',
    hpBonus: 3,
    waveShield: 1,
    hitCounterBlast: true,
  },

  // ---- 灵珠 (5) ----
  {
    id: 'orb_dew',
    name: '清露灵珠',
    slot: 'orb',
    rarity: 'common',
    basePower: 75,
    codexPower: 25,
    lore: '朝露凝结而成，可稳固吐纳聚灵节奏。',
    traitText: '聚灵速度 +8%',
    chargePct: 0.08,
  },
  {
    id: 'orb_amber',
    name: '赤珀聚灵珠',
    slot: 'orb',
    rarity: 'spirit',
    basePower: 145,
    codexPower: 45,
    lore: '千年松脂化珀，蕴含温热火灵，加速灵阵成形。',
    traitText: '聚灵速度 +15%，灵气拾取范围 +25%',
    chargePct: 0.15,
    magnetPct: 0.25,
  },
  {
    id: 'orb_crimson',
    name: '朱雀破煞珠',
    slot: 'orb',
    rarity: 'treasure',
    basePower: 255,
    codexPower: 85,
    lore: '朱雀心火炼就，令「天人合一」来得更快更猛烈。',
    traitText: '临界门槛提前 8%，对妖王破防条伤害 +35%',
    sweetSpotShift: 0.08,
    staggerPct: 0.35,
  },
  {
    id: 'orb_magnet',
    name: '乾坤吸灵珠',
    slot: 'orb',
    rarity: 'treasure',
    basePower: 235,
    codexPower: 80,
    lore: '珠内自成小乾坤，广纳四方灵石玄铁。',
    traitText: '拾取范围 +60%，灵石与锻材收益 +25%',
    magnetPct: 0.6,
    yieldPct: 0.25,
  },
  {
    id: 'orb_taiji',
    name: '混元太极仙珠',
    slot: 'orb',
    rarity: 'immortal',
    basePower: 430,
    codexPower: 155,
    lore: '阴阳二气抱守归一，乃炼器一道梦寐以求的仙珠。',
    traitText: '聚灵 +24%，阵爆 +20%，临界暴击 +0.3x，收益 +25%',
    chargePct: 0.24,
    blastPct: 0.2,
    critBonus: 0.3,
    yieldPct: 0.25,
  },
];

export const ARTIFACT_MAP: Record<string, ArtifactDef> = ARTIFACT_DEFS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<string, ArtifactDef>,
);

// ---- Forging (开炉铸器) ----

export interface FurnaceRecipe {
  id: FurnaceTierId;
  name: string;
  subtitle: string;
  stoneCost: number;
  ironCost: number;
  crystalCost: number;
  coreCost: number;
  successRate: number;
  awakenChance: number;
  rarityWeights: Record<ArtifactRarity, number>;
  accent: string;
}

export const FURNACE_RECIPES: FurnaceRecipe[] = [
  {
    id: 'mortal',
    name: '凡火炉',
    subtitle: '78% 成器 · 凡/灵品为主',
    stoneCost: 15,
    ironCost: 4,
    crystalCost: 0,
    coreCost: 0,
    successRate: 0.78,
    awakenChance: 0.04,
    rarityWeights: { common: 52, spirit: 38, treasure: 9, immortal: 1 },
    accent: '#c9a65b',
  },
  {
    id: 'crimson',
    name: '赤炎炉',
    subtitle: '70% 成器 · 灵/宝品高概率',
    stoneCost: 30,
    ironCost: 6,
    crystalCost: 2,
    coreCost: 0,
    successRate: 0.7,
    awakenChance: 0.14,
    rarityWeights: { common: 12, spirit: 48, treasure: 34, immortal: 6 },
    accent: '#ff7b5c',
  },
  {
    id: 'celestial',
    name: '仙雷炉',
    subtitle: '65% 成器 · 宝/仙品并伴高觉醒',
    stoneCost: 55,
    ironCost: 8,
    crystalCost: 3,
    coreCost: 1,
    successRate: 0.65,
    awakenChance: 0.35,
    rarityWeights: { common: 0, spirit: 22, treasure: 50, immortal: 28 },
    accent: '#ffd463',
  },
];

// ---- Tempering (淬炼强化 +0 -> +9) ----

export const MAX_TEMPER_LEVEL = 9;
export const TEMPER_BASE_RATES = [1.0, 0.9, 0.8, 0.68, 0.56, 0.45, 0.36, 0.28, 0.22];

export function getTemperBaseCost(level: number): { stones: number; iron: number } {
  return {
    stones: 12 + level * 10,
    iron: 2 + Math.floor(level * 1.2),
  };
}

// ---- Codex Milestones (仙器图鉴收集奖励) ----

export interface CodexMilestone {
  target: number;
  title: string;
  rewardText: string;
  stones: number;
  crystal: number;
  core: number;
  charms: number;
  powerBonus: number;
}

export const CODEX_MILESTONES: CodexMilestone[] = [
  {
    target: 3,
    title: '初窥门径',
    rewardText: '灵石+40 赤晶+2 护炉符+1 (永久战力+60)',
    stones: 40,
    crystal: 2,
    core: 0,
    charms: 1,
    powerBonus: 60,
  },
  {
    target: 6,
    title: '藏器于身',
    rewardText: '灵石+80 赤晶+4 护炉符+2 (永久战力+140)',
    stones: 80,
    crystal: 4,
    core: 0,
    charms: 2,
    powerBonus: 140,
  },
  {
    target: 10,
    title: '百宝宗师',
    rewardText: '灵石+140 内丹+2 护炉符+2 (永久战力+260)',
    stones: 140,
    crystal: 3,
    core: 2,
    charms: 2,
    powerBonus: 260,
  },
  {
    target: 15,
    title: '万器朝宗',
    rewardText: '灵石+260 内丹+4 护炉符+3 (永久战力+500)',
    stones: 260,
    crystal: 6,
    core: 4,
    charms: 3,
    powerBonus: 500,
  },
];

// ---- Cultivation Realms & Combat Power ----

export interface RealmInfo {
  name: string;
  minPower: number;
  color: string;
}

export const REALM_TIERS: RealmInfo[] = [
  { name: '炼气期', minPower: 0, color: '#b7b3a8' },
  { name: '筑基期', minPower: 380, color: '#59d2b0' },
  { name: '金丹期', minPower: 900, color: '#68d5e8' },
  { name: '元婴期', minPower: 1700, color: '#c28bff' },
  { name: '化神期', minPower: 2900, color: '#ff964f' },
  { name: '合体期', minPower: 4600, color: '#ff6e54' },
  { name: '大乘期', minPower: 7000, color: '#ffd463' },
  { name: '飞升仙尊', minPower: 10500, color: '#fff3b8' },
];

export function getRealmForPower(power: number): RealmInfo {
  let current = REALM_TIERS[0];
  for (const tier of REALM_TIERS) {
    if (power >= tier.minPower) current = tier;
  }
  return current;
}

export interface PowerBreakdown {
  basePower: number;
  metaPower: number;
  equipPower: number;
  codexPower: number;
  recordPower: number;
  totalPower: number;
  realm: RealmInfo;
}

export function getArtifactPower(owned: OwnedArtifact): number {
  const def = ARTIFACT_MAP[owned.id];
  if (!def) return 0;
  const clampedLv = Math.max(0, Math.min(200, owned.level));
  const levelMult = 1 + Math.log2(1 + clampedLv / 4) * 1.15;
  const affixBonus = owned.affix ? AWAKENED_AFFIXES[owned.affix].powerBonus : 0;
  const primaryVariantBonus =
    owned.variant && ARTIFACT_VARIANT_MAP[owned.variant]
      ? ARTIFACT_VARIANT_MAP[owned.variant].powerBonus
      : 0;
  const secondaryVariantBonus =
    owned.secondaryVariant &&
    owned.secondaryVariant !== owned.variant &&
    ARTIFACT_VARIANT_MAP[owned.secondaryVariant]
      ? ARTIFACT_VARIANT_MAP[owned.secondaryVariant].powerBonus
      : 0;
  return Math.round(
    def.basePower * levelMult + affixBonus + primaryVariantBonus + secondaryVariantBonus,
  );
}

export function computePowerBreakdown(save: SaveData): PowerBreakdown {
  const basePower = 100;

  let metaSum = 0;
  for (const lv of Object.values(save.metaLevels)) {
    metaSum += lv || 0;
  }
  const metaPower = metaSum * 42;

  let equipPower = 0;
  const slots: ArtifactSlot[] = ['disk', 'robe', 'orb'];
  for (const slot of slots) {
    const id = save.equipped[slot];
    if (id && save.ownedArtifacts[id]) {
      equipPower += getArtifactPower(save.ownedArtifacts[id]);
    }
  }

  let codexPower = 0;
  for (const [id, unlocked] of Object.entries(save.codexUnlocked)) {
    if (unlocked && ARTIFACT_MAP[id]) {
      codexPower += ARTIFACT_MAP[id].codexPower;
    }
  }
  if (save.unlockedVariants) {
    for (const [vid, unlocked] of Object.entries(save.unlockedVariants)) {
      if (unlocked && ARTIFACT_VARIANT_MAP[vid as ArtifactVariantId]) {
        codexPower += 35;
      }
    }
  }
  for (const ms of CODEX_MILESTONES) {
    if (save.claimedMilestones.includes(ms.target)) {
      codexPower += ms.powerBonus;
    }
  }

  const recordPower =
    Math.min(1800, Math.floor(save.bestScore / 18)) + save.bestWave * 35;

  const totalPower = basePower + metaPower + equipPower + codexPower + recordPower;
  return {
    basePower,
    metaPower,
    equipPower,
    codexPower,
    recordPower,
    totalPower,
    realm: getRealmForPower(totalPower),
  };
}

export interface SectRival {
  name: string;
  power: number;
  score: number;
  title: string;
}

export const SECT_RIVALS: SectRival[] = [
  { name: '太虚散人', power: 9200, score: 18500, title: '大乘尊者' },
  { name: '剑阁冷月', power: 6100, score: 13200, title: '合体剑首' },
  { name: '紫霄真君', power: 4100, score: 9400, title: '化神雷修' },
  { name: '玄灵子', power: 2650, score: 6800, title: '元婴长老' },
  { name: '青莲居士', power: 1550, score: 4500, title: '元婴散修' },
  { name: '墨羽真人', power: 980, score: 2900, title: '金丹执事' },
  { name: '赤阳师兄', power: 620, score: 1850, title: '筑基真传' },
  { name: '云溪师妹', power: 410, score: 1100, title: '筑基弟子' },
  { name: '山门守阵人', power: 260, score: 620, title: '炼气高阶' },
];
