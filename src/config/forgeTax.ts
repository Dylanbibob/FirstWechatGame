import type { ArtifactRarity, ArtifactSlot, FurnaceTierId } from './artifacts';
import { WECHAT_COMPLIANCE } from './compliance';
import type { TributeOrderState } from '../game/types';

export type ArtifactVariantId =
  | 'ufo_spaceship'
  | 'kraken_octopus'
  | 'iron_gate'
  | 'bbq_skewer'
  | 'wok_bottom'
  | 'rgb_turbine'
  | 'spicy_hotpot'
  | 'lucky_cat'
  | 'gold_ingot_chain'
  | 'gatling_swords'
  | 'rubber_duck'
  | 'traffic_cone';

export type ForgeRelicId =
  | 'phoenix_ash'
  | 'sky_ruler'
  | 'blazing_charcoal'
  | 'midas_seal'
  | 'thunder_anvil'
  | 'scrap_alchemist';

export type AnvilStrikeOutcomeType =
  | 'mega_success'
  | 'great_success'
  | 'success'
  | 'mutate'
  | 'steady'
  | 'slip'
  | 'shatter';

export type VariantAnimMode = 'bob' | 'pulse' | 'spin' | 'glint' | 'steam';

export const MAX_ANVIL_LEVEL = 200;

export const DEFAULT_FRENZY_DURATION_SEC = 5.0;
export const THUNDER_ANVIL_FRENZY_DURATION_SEC = 6.5;
export const FRENZY_HAMMER_COOLDOWN_SEC = 0.06;
export const NORMAL_HAMMER_COOLDOWN_SEC = 0.2;

export type ForgeRealmId =
  | 'mortal_iron'
  | 'hundred_refined'
  | 'spirit_pattern'
  | 'mythril_treasure'
  | 'violet_saint'
  | 'primordial_immortal'
  | 'taichu_divine';

export interface ForgeRealmDef {
  id: ForgeRealmId;
  minLevel: number;
  label: string;
  color: string;
  tributeMult: number;
}

export const FORGE_REALMS: ForgeRealmDef[] = [
  { id: 'mortal_iron', minLevel: 0, label: '凡铁胚', color: '#b7b3a8', tributeMult: 1.0 },
  { id: 'hundred_refined', minLevel: 20, label: '百炼钢', color: '#68d5e8', tributeMult: 1.35 },
  { id: 'spirit_pattern', minLevel: 50, label: '灵纹器', color: '#59d2b0', tributeMult: 1.85 },
  { id: 'mythril_treasure', minLevel: 90, label: '秘银宝', color: '#c28bff', tributeMult: 2.6 },
  { id: 'violet_saint', minLevel: 135, label: '紫霄圣', color: '#ff964f', tributeMult: 3.6 },
  { id: 'primordial_immortal', minLevel: 175, label: '鸿蒙仙', color: '#ffd463', tributeMult: 5.0 },
  { id: 'taichu_divine', minLevel: 200, label: '太初神器', color: '#ff6b8b', tributeMult: 7.5 },
];

export function getForgeRealmForLevel(level: number): ForgeRealmDef {
  const clamped = Math.max(0, Math.min(MAX_ANVIL_LEVEL, level));
  let current = FORGE_REALMS[0];
  for (const realm of FORGE_REALMS) {
    if (clamped >= realm.minLevel) {
      current = realm;
    }
  }
  return current;
}

export interface ArtifactVariantDef {
  id: ArtifactVariantId;
  atlasIndex: number;
  prefix: string;
  name: string;
  badge: string;
  tintColor: string;
  flavorText: string;
  effectText: string;
  tributeMult: number;
  powerBonus: number;
  animMode: VariantAnimMode;
  mountOffset: { x: number; y: number };
  mountScale: number;
  mountRotation: number;
  blastPct?: number;
  chargePct?: number;
  movePct?: number;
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
  tribulationBonus?: number;
}

export const ARTIFACT_VARIANTS: ArtifactVariantDef[] = [
  {
    id: 'ufo_spaceship',
    atlasIndex: 0,
    prefix: '飞碟劫持·',
    name: '天外飞碟',
    badge: '星际奇变',
    tintColor: '#68f0ff',
    flavorText: '炼器炉温度过高引来仙界巡天飞碟，竟一头扎进阵胚焊死在上面，顺手连带牵引光束一起封入器灵。',
    effectText: '聚灵速度 +16%，连爆扩散半径 +18%',
    tributeMult: 2.0,
    powerBonus: 185,
    animMode: 'bob',
    mountOffset: { x: 0, y: -0.36 },
    mountScale: 0.58,
    mountRotation: 0,
    chargePct: 0.16,
    chainRadiusPct: 0.18,
  },
  {
    id: 'kraken_octopus',
    atlasIndex: 1,
    prefix: '章鱼缠身·',
    name: '深渊巨章',
    badge: '克系奇变',
    tintColor: '#c28bff',
    flavorText: '归墟海眼偷溜上岸的千年章鱼精，死死抱住法宝不撒触手，倒是很擅长顺手把方圆十里的灵石全捞回来。',
    effectText: '拾取磁吸 +65%，妖王破防效率 +25%',
    tributeMult: 1.9,
    powerBonus: 175,
    animMode: 'pulse',
    mountOffset: { x: 0.12, y: 0.06 },
    mountScale: 0.64,
    mountRotation: 0,
    magnetPct: 0.65,
    staggerPct: 0.25,
  },
  {
    id: 'iron_gate',
    atlasIndex: 2,
    prefix: '防盗铁门·',
    name: '玄铁防盗门',
    badge: '硬核奇变',
    tintColor: '#9fb0c4',
    flavorText: '炼歪后不知为何长出了九道防盗暗锁与猫眼，妖魔鬼怪想近身先问过物业大爷的铁门答不答应。',
    effectText: '气血上限 +2，每波开始额外 +1 护盾',
    tributeMult: 1.8,
    powerBonus: 165,
    animMode: 'glint',
    mountOffset: { x: -0.18, y: 0.04 },
    mountScale: 0.6,
    mountRotation: 0,
    hpBonus: 2,
    waveShield: 1,
  },
  {
    id: 'bbq_skewer',
    atlasIndex: 3,
    prefix: '滋滋烤串·',
    name: '炭火烤串',
    badge: '烟火奇变',
    tintColor: '#ff964f',
    flavorText: '炉火刚猛过头把玄铁烤出孜然焦香，挥舞法宝时火星四溅，连路过的妖王都忍不住多看两眼。',
    effectText: '阵爆伤害 +18%，临界暴击倍率 +0.20x',
    tributeMult: 1.6,
    powerBonus: 135,
    animMode: 'steam',
    mountOffset: { x: 0.24, y: -0.16 },
    mountScale: 0.56,
    mountRotation: 0.1,
    blastPct: 0.18,
    critBonus: 0.2,
  },
  {
    id: 'wok_bottom',
    atlasIndex: 4,
    prefix: '祖传锅底·',
    name: '天雷黑锅底',
    badge: '护身奇变',
    tintColor: '#ffd463',
    flavorText: '经九重天雷劈出金纹的灶台祖传铁锅底，虽卖相粗犷，挨打时却能嗡嗡作响反震出半丈神威。',
    effectText: '气血上限 +1，受击自动反震清弹并震伤近敌',
    tributeMult: 1.7,
    powerBonus: 155,
    animMode: 'glint',
    mountOffset: { x: 0, y: 0.12 },
    mountScale: 0.6,
    mountRotation: 0,
    hpBonus: 1,
    hitCounterBlast: true,
  },
  {
    id: 'rgb_turbine',
    atlasIndex: 5,
    prefix: '超频涡轮·',
    name: '霓虹灵涡轮',
    badge: '赛博奇变',
    tintColor: '#59f2d6',
    flavorText: '不知哪位飞升失败的理工散修把跑马灯风扇焊进器灵核心，开启后转速拉满、聚气狂飙且自带电音嗡鸣。',
    effectText: '聚灵速度 +22%，移动速度 +12%',
    tributeMult: 1.8,
    powerBonus: 168,
    animMode: 'spin',
    mountOffset: { x: 0.26, y: 0.18 },
    mountScale: 0.52,
    mountRotation: 0,
    chargePct: 0.22,
    movePct: 0.12,
  },
  {
    id: 'spicy_hotpot',
    atlasIndex: 6,
    prefix: '九宫火锅·',
    name: '红油九宫锅',
    badge: '沸腾奇变',
    tintColor: '#ff5d47',
    flavorText: '九格老汤在灵阵中心咕嘟沸腾，阵爆一响犹如热油泼辣，溅射出的红油波纹能把半屏妖群一锅端。',
    effectText: '连爆扩散半径 +30%，阵爆伤害 +15%',
    tributeMult: 1.8,
    powerBonus: 170,
    animMode: 'steam',
    mountOffset: { x: 0, y: -0.08 },
    mountScale: 0.58,
    mountRotation: 0,
    chainRadiusPct: 0.3,
    blastPct: 0.15,
  },
  {
    id: 'lucky_cat',
    atlasIndex: 7,
    prefix: '招财仙喵·',
    name: '金爪招财喵',
    badge: '福缘奇变',
    tintColor: '#ffe078',
    flavorText: WECHAT_COMPLIANCE
      ? '一只专蹲炼器坊窗台蹭灵气的胖橘化入器魂，左爪疯狂招财、右爪替宿主顺走天劫几分煞意。'
      : '一只专蹲炼器坊窗台蹭灵气的胖橘化入器魂，左爪疯狂招财、右爪替宿主顺走天劫几分杀意。',
    effectText: '渡劫成功率 +10%，灵石与锻材收益 +25%',
    tributeMult: 2.2,
    powerBonus: 205,
    animMode: 'bob',
    mountOffset: { x: -0.26, y: -0.28 },
    mountScale: 0.54,
    mountRotation: 0,
    tribulationBonus: 0.1,
    yieldPct: 0.25,
  },
  {
    id: 'gold_ingot_chain',
    atlasIndex: 8,
    prefix: '纯金暴富·',
    name: '足金大元宝链',
    badge: '豪横奇变',
    tintColor: '#ffd463',
    flavorText: '俗不可耐却重得要命的二十四K仙金大链子，往脖子上一挂，方圆十里散落灵石都得喊一声大哥主动飞过来。',
    effectText: '灵石与锻材收益 +38%，拾取范围 +30%',
    tributeMult: 2.3,
    powerBonus: 215,
    animMode: 'glint',
    mountOffset: { x: 0, y: 0.28 },
    mountScale: 0.62,
    mountRotation: 0,
    yieldPct: 0.38,
    magnetPct: 0.3,
  },
  {
    id: 'gatling_swords',
    atlasIndex: 9,
    prefix: '剑筒加特林·',
    name: '六管飞剑筒',
    badge: '火力奇变',
    tintColor: '#68d5e8',
    flavorText: '剑修长老连夜痛哭并悄悄下单的神器——把传统御剑术改造成六管转轮齐射，贫道今天只讲物理超度。',
    effectText: '每次破阵额外放出 2 道追踪飞剑，阵爆伤害 +12%',
    tributeMult: 2.1,
    powerBonus: 210,
    animMode: 'glint',
    mountOffset: { x: 0.3, y: -0.04 },
    mountScale: 0.58,
    mountRotation: -0.14,
    burstSwords: 2,
    blastPct: 0.12,
  },
  {
    id: 'rubber_duck',
    atlasIndex: 10,
    prefix: '道冠黄鸭·',
    name: '仙界小黄鸭',
    badge: '萌道奇变',
    tintColor: '#ffea70',
    flavorText: '头戴太极小金冠的洗澡黄鸭意外吸收了一缕太乙真水，走起路来嘎嘎生风，连天道雷公都不忍心劈太狠。',
    effectText: '移速 +20%，聚灵速度 +6%，渡劫成功率 +6%',
    tributeMult: 1.7,
    powerBonus: 145,
    animMode: 'bob',
    mountOffset: { x: -0.22, y: -0.32 },
    mountScale: 0.52,
    mountRotation: 0,
    movePct: 0.2,
    chargePct: 0.06,
    tribulationBonus: 0.06,
  },
  {
    id: 'traffic_cone',
    atlasIndex: 11,
    prefix: '渡劫路障·',
    name: '天道施工雪糕筒',
    badge: '天机奇变',
    tintColor: '#ff8a3d',
    flavorText: '天庭基建队遗落的橘白反光雪糕筒，往头顶一扣仿佛自带「前方施工天雷绕行」结界，堪称渡劫最强玄学护符。',
    effectText: '临界门槛提前 8%，渡劫成功率 +12%，妖王破防 +20%',
    tributeMult: 2.5,
    powerBonus: 240,
    animMode: 'glint',
    mountOffset: { x: 0, y: -0.42 },
    mountScale: 0.52,
    mountRotation: 0,
    sweetSpotShift: 0.08,
    tribulationBonus: 0.12,
    staggerPct: 0.2,
  },
];

export const ARTIFACT_VARIANT_MAP: Record<ArtifactVariantId, ArtifactVariantDef> =
  ARTIFACT_VARIANTS.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<ArtifactVariantId, ArtifactVariantDef>,
  );

export interface ForgeRelicDef {
  id: ForgeRelicId;
  atlasIndex: number;
  name: string;
  cost: number;
  desc: string;
  flavorText: string;
  accentColor: string;
}

export const FORGE_RELICS: ForgeRelicDef[] = [
  {
    id: 'phoenix_ash',
    atlasIndex: 0,
    name: '凤凰余烬',
    cost: 35,
    desc: '每炉首次炸炉碎裂时涅槃重燃，保住法宝不碎并保留当前品阶',
    flavorText: '神鸟褪下的最后一撮暖灰，专治铁匠上头猛敲不收手。',
    accentColor: '#ff7b5c',
  },
  {
    id: 'sky_ruler',
    atlasIndex: 1,
    name: '天工戒尺',
    cost: 30,
    desc: '缩减 45% 炸炉签位占比，显著提高大成与奇变落签概率',
    flavorText: '尺分毫厘，敲歪了它还会自己微微挪半寸救场。',
    accentColor: '#59d2b0',
  },
  {
    id: 'blazing_charcoal',
    atlasIndex: 2,
    name: '聚炎灵炭',
    cost: 40,
    desc: '每次落锤额外积攒 +16 点炉温，极速点燃三昧狂热状态',
    flavorText: '添一铲红莲炭，铁砧烫得妖魂都想往外蹦。',
    accentColor: '#ff964f',
  },
  {
    id: 'midas_seal',
    atlasIndex: 3,
    name: '点金仙印',
    cost: 55,
    desc: '法宝上贡估值 +25%，兑付仙界贡单额外获赠 15% 仙贡点',
    flavorText: '往废铁胚上一盖印，天庭采购部立刻当成孤品抢着签收。',
    accentColor: '#ffd463',
  },
  {
    id: 'thunder_anvil',
    atlasIndex: 4,
    name: '奔雷神砧',
    cost: 70,
    desc: '狂暴打铁期持续时间延长至 6.5 秒（默认 5.0 秒），期间 0% 炸炉且极速连敲',
    flavorText: '雷光缠砧狂暴延绵，天劫都得排队等它打完再劈。',
    accentColor: '#c28bff',
  },
  {
    id: 'scrap_alchemist',
    atlasIndex: 5,
    name: '废铁炼金壶',
    cost: 25,
    desc: '不幸炸炉时自动回炉炼金，返还本炉投入 35% 灵石与 50% 玄铁',
    flavorText: '哪怕敲成一地渣滓，倒进壶里摇两下照样吐出半袋灵石。',
    accentColor: '#68d5e8',
  },
];

export const FORGE_RELIC_MAP: Record<ForgeRelicId, ForgeRelicDef> = FORGE_RELICS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ForgeRelicId, ForgeRelicDef>,
);

export interface CalloutLine {
  headline: string;
  subline: string;
}

export const FORGE_CALLOUTS: {
  outcomes: Record<AnvilStrikeOutcomeType, CalloutLine[]>;
  comboPraise: Array<{ minCombo: number; label: string; color: string }>;
} = {
  outcomes: {
    mega_success: [
      { headline: '鸿蒙神成！', subline: '器灵当场跪地拜师，火候直接封神！' },
      { headline: '天道点赞！', subline: '这一锤把九霄紫气全砸进器胚里了！' },
      { headline: '仙尊手艺！', subline: '铁砧颤鸣三里地，老祖连夜来学艺！' },
    ],
    great_success: [
      { headline: '紫金大成！', subline: '灵纹自己长出来了，稳得一批！' },
      { headline: '神锤开锋！', subline: '火星溅成八卦阵，品阶蹭蹭往上涨！' },
      { headline: '炉火纯青！', subline: '这波手感炸裂，继续加码还是收手？' },
    ],
    success: [
      { headline: '叮当成器！', subline: '火候刚巧卡在点上，法宝又硬了一分。' },
      { headline: '稳步淬锋！', subline: '灵气顺着锤印往里钻，成色越来越亮。' },
      { headline: '百炼添灵！', subline: '一锤下去纹丝不乱，器魂精神抖擞。' },
    ],
    mutate: [
      { headline: '画风突变！', subline: '炉烟里好像混进了奇怪但超强的东西……' },
      { headline: '天外歪才！', subline: '炼歪了一毫米，结果觉醒离谱神技！' },
      { headline: '万物皆可焊！', subline: '器灵表示这波新配件真香，战力狂飙！' },
    ],
    steady: [
      { headline: '凝神稳火！', subline: '锤势回旋收劲，没升阶但炉温更厚实了。' },
      { headline: '蓄势待发！', subline: '这一锤专门用来压惊，下次必出好货！' },
      { headline: '千锤养气！', subline: '虽未破阶，器胚底子已经热得发红。' },
    ],
    slip: [
      { headline: '滑锤走火！', subline: '锤头打滑刮掉几道灵纹，幸好器胚没有炸毁！' },
      { headline: '火候微泻！', subline: '手抖震散了几成灵气，品阶小退但底盘尚稳！' },
      { headline: '刮花灵纹！', subline: '叮的一声偏了半寸，赶紧趁热稳住锤回来！' },
    ],
    shatter: [
      { headline: '轰隆炸炉！', subline: '敲太嗨了！铁渣飞上房梁，连猫都吓秃了……' },
      { headline: '当场报废！', subline: '炉盖飞出二里地，天庭验货员连夜撤回订单！' },
      { headline: '火候崩盘！', subline: '差一毫米就成仙器了，可惜贪心没收手！' },
    ],
  },
  comboPraise: [
    { minCombo: 9, label: '九锤入圣 · 器道通玄', color: '#ffd463' },
    { minCombo: 6, label: '六连神工 · 炉火狂飙', color: '#ff964f' },
    { minCombo: 3, label: '三连顺手 · 渐入佳境', color: '#59d2b0' },
  ],
};

export interface FurnaceBoardPreset {
  id: FurnaceTierId;
  startRarity: ArtifactRarity;
  heatPerStrike: number;
  baseTributePoints: number;
  baseTributeStones: number;
  weights: Record<AnvilStrikeOutcomeType, number>;
}

export const FURNACE_BOARD_PRESETS: Record<FurnaceTierId, FurnaceBoardPreset> = {
  mortal: {
    id: 'mortal',
    startRarity: 'common',
    heatPerStrike: 24,
    baseTributePoints: 8,
    baseTributeStones: 22,
    weights: {
      mega_success: 6,
      great_success: 15,
      success: 36,
      mutate: 14,
      steady: 14,
      slip: 8,
      shatter: 7,
    },
  },
  crimson: {
    id: 'crimson',
    startRarity: 'spirit',
    heatPerStrike: 28,
    baseTributePoints: 15,
    baseTributeStones: 45,
    weights: {
      mega_success: 10,
      great_success: 19,
      success: 31,
      mutate: 17,
      steady: 9,
      slip: 7,
      shatter: 7,
    },
  },
  celestial: {
    id: 'celestial',
    startRarity: 'treasure',
    heatPerStrike: 32,
    baseTributePoints: 26,
    baseTributeStones: 82,
    weights: {
      mega_success: 14,
      great_success: 22,
      success: 26,
      mutate: 19,
      steady: 5,
      slip: 7,
      shatter: 7,
    },
  },
};

export interface TributeOrderTemplate {
  id: string;
  title: string;
  slot: ArtifactSlot | 'any';
  minLevel: number;
  requiredVariant: ArtifactVariantId | null;
  bonusTributePoints: number;
  bonusStones: number;
  bonusCrystal: number;
}

export const TRIBUTE_ORDER_TEMPLATES: TributeOrderTemplate[] = [
  {
    id: 'order_disk_15',
    title: '巡天司急购：任意 +15 及以上阵盘',
    slot: 'disk',
    minLevel: 15,
    requiredVariant: null,
    bonusTributePoints: 20,
    bonusStones: 55,
    bonusCrystal: 1,
  },
  {
    id: 'order_robe_25',
    title: '南天门安保处：+25 及以上百炼钢道袍',
    slot: 'robe',
    minLevel: 25,
    requiredVariant: null,
    bonusTributePoints: 28,
    bonusStones: 80,
    bonusCrystal: 1,
  },
  {
    id: 'order_orb_50',
    title: '太上丹房特采：+50 及以上灵纹聚灵珠',
    slot: 'orb',
    minLevel: 50,
    requiredVariant: null,
    bonusTributePoints: 42,
    bonusStones: 120,
    bonusCrystal: 2,
  },
  {
    id: 'order_bbq',
    title: '天庭夜宵摊：带【滋滋烤串】词条 +12 法宝',
    slot: 'any',
    minLevel: 12,
    requiredVariant: 'bbq_skewer',
    bonusTributePoints: 30,
    bonusStones: 75,
    bonusCrystal: 1,
  },
  {
    id: 'order_hotpot',
    title: '雷公私房订制：带【九宫火锅】词条 +30 法宝',
    slot: 'any',
    minLevel: 30,
    requiredVariant: 'spicy_hotpot',
    bonusTributePoints: 45,
    bonusStones: 110,
    bonusCrystal: 2,
  },
  {
    id: 'order_cone',
    title: '基建司特批：带【渡劫路障】词条 +50 法宝',
    slot: 'any',
    minLevel: 50,
    requiredVariant: 'traffic_cone',
    bonusTributePoints: 60,
    bonusStones: 150,
    bonusCrystal: 3,
  },
  {
    id: 'order_gatling',
    title: '剑阁军备令：带【剑筒加特林】词条 +40 阵盘',
    slot: 'disk',
    minLevel: 40,
    requiredVariant: 'gatling_swords',
    bonusTributePoints: 58,
    bonusStones: 145,
    bonusCrystal: 2,
  },
  {
    id: 'order_realm_90',
    title: '秘银宝库采买：任意 +90 秘银宝及以上法宝',
    slot: 'any',
    minLevel: 90,
    requiredVariant: null,
    bonusTributePoints: 85,
    bonusStones: 220,
    bonusCrystal: 4,
  },
  {
    id: 'order_realm_135',
    title: '紫霄圣殿大典：任意 +135 紫霄圣及以上法宝',
    slot: 'any',
    minLevel: 135,
    requiredVariant: null,
    bonusTributePoints: 130,
    bonusStones: 340,
    bonusCrystal: 5,
  },
  {
    id: 'order_realm_175',
    title: '鸿蒙仙宫御诏：任意 +175 鸿蒙仙及以上法宝',
    slot: 'any',
    minLevel: 175,
    requiredVariant: null,
    bonusTributePoints: 200,
    bonusStones: 520,
    bonusCrystal: 7,
  },
];

export function rollTributeOrder(rand: () => number, completedCount = 0): TributeOrderState {
  const idx = Math.floor(
    Math.max(0, Math.min(0.999999, rand())) * TRIBUTE_ORDER_TEMPLATES.length,
  );
  const tpl = TRIBUTE_ORDER_TEMPLATES[idx];
  return {
    templateId: tpl.id,
    title: tpl.title,
    slot: tpl.slot,
    minLevel: tpl.minLevel,
    requiredVariant: tpl.requiredVariant,
    bonusTributePoints: tpl.bonusTributePoints,
    bonusStones: tpl.bonusStones,
    bonusCrystal: tpl.bonusCrystal,
    completedCount,
  };
}
