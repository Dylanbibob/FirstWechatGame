export type HeroId =
  | 'cultivator'
  | 'teyoupu'
  | 'matela'
  | 'kapibula'
  | 'facai'
  | 'manong';

export type HeroSpriteKey =
  | 'hero_teyoupu'
  | 'hero_matela'
  | 'hero_kapibula'
  | 'hero_facai'
  | 'hero_manong';

export type HeroRingStyle =
  | 'bagua'
  | 'gold_wall'
  | 'starlink'
  | 'onsen'
  | 'mahjong'
  | 'matrix';

export interface HeroDef {
  id: HeroId;
  name: string;
  title: string;
  tagline: string;
  passiveSummary: string;
  signatureSummary: string;
  spriteKey: HeroSpriteKey | null;
  ringStyle: HeroRingStyle;
  primaryColor: string;
  accentColor: string;
  ringRadiusMult: number;
  damageMult: number;
  chargeSpeedMult: number;
  moveSpeedMult: number;
  hpBonus: number;
  shieldBonus: number;
  critChanceBonus: number;
  stoneDropBonus: number;
  calloutTag: string;
}

export const HERO_DEFS: readonly HeroDef[] = [
  {
    id: 'cultivator',
    name: '灵阵剑修',
    title: '太初古宗',
    tagline: '八卦正统 · 随阶化形破万煞',
    passiveSummary: '均衡属性 · 随灵阶演化御剑形态',
    signatureSummary: '太初八卦：均衡蓄灵与引爆半径',
    spriteKey: null,
    ringStyle: 'bagua',
    primaryColor: '#4df3cf',
    accentColor: '#ffd463',
    ringRadiusMult: 1,
    damageMult: 1,
    chargeSpeedMult: 1,
    moveSpeedMult: 1,
    hpBonus: 0,
    shieldBonus: 0,
    critChanceBonus: 0,
    stoneDropBonus: 0,
    calloutTag: '太初正统',
  },
  {
    id: 'teyoupu',
    name: '特有谱',
    title: '砌墙大亨',
    tagline: '西装红领带手捧金砖与泥瓦刀 · 砌墙护盾即正义',
    passiveSummary: '每波+1护盾 · 阵域+12% · 伤+6%',
    signatureSummary: '没人比我更懂筑墙：引爆立起3面金砖墙挡弹撞伤',
    spriteKey: 'hero_teyoupu',
    ringStyle: 'gold_wall',
    primaryColor: '#ffd447',
    accentColor: '#ff7043',
    ringRadiusMult: 1.12,
    damageMult: 1.06,
    chargeSpeedMult: 0.96,
    moveSpeedMult: 0.96,
    hpBonus: 0,
    shieldBonus: 1,
    critChanceBonus: 0,
    stoneDropBonus: 0,
    calloutTag: '金砖筑墙!',
  },
  {
    id: 'matela',
    name: '马特拉',
    title: '星舰狂人',
    tagline: '怀抱星舰模型手握红钮遥控盒 · 一键召唤天基炮',
    passiveSummary: '移速+14% · 蓄灵+12% · 阵域-6%',
    signatureSummary: '可回收火箭：引爆降星舰导弹；每3发召天基激光',
    spriteKey: 'hero_matela',
    ringStyle: 'starlink',
    primaryColor: '#48e5ff',
    accentColor: '#d9f8ff',
    ringRadiusMult: 0.94,
    damageMult: 1,
    chargeSpeedMult: 1.12,
    moveSpeedMult: 1.14,
    hpBonus: 0,
    shieldBonus: 0,
    critChanceBonus: 0,
    stoneDropBonus: 0,
    calloutTag: '星舰回收!',
  },
  {
    id: 'kapibula',
    name: '卡皮不拉',
    title: '情绪稳定大师',
    tagline: '披白毛巾端搪瓷缸泡木桶 · 头顶橘子阵内减速',
    passiveSummary: '生命上限+2 · 移速-8% · 阵域+10%',
    signatureSummary: '禅意泡汤：阵内妖邪降速32%；每4爆回1血吐橘针',
    spriteKey: 'hero_kapibula',
    ringStyle: 'onsen',
    primaryColor: '#ffa84c',
    accentColor: '#fff1d0',
    ringRadiusMult: 1.1,
    damageMult: 0.98,
    chargeSpeedMult: 1,
    moveSpeedMult: 0.92,
    hpBonus: 2,
    shieldBonus: 0,
    critChanceBonus: 0,
    stoneDropBonus: 0,
    calloutTag: '情绪稳定',
  },
  {
    id: 'facai',
    name: '發财君',
    title: '国粹麻将仙',
    tagline: '花衬衫大裤衩挂钥匙手搓麻将 · 东西南北风杠花连爆',
    passiveSummary: '暴击+15% · 灵石掉率+25% · 伤+5%',
    signatureSummary: '大四喜杠花：4枚风牌护身撞敌；引爆35%触发二次震荡',
    spriteKey: 'hero_facai',
    ringStyle: 'mahjong',
    primaryColor: '#44e69b',
    accentColor: '#ffd463',
    ringRadiusMult: 1,
    damageMult: 1.05,
    chargeSpeedMult: 1,
    moveSpeedMult: 1,
    hpBonus: 0,
    shieldBonus: 0,
    critChanceBonus: 0.15,
    stoneDropBonus: 0.25,
    calloutTag: '杠上开花!',
  },
  {
    id: 'manong',
    name: '码农君',
    title: 'Bug召唤师',
    tagline: '格子衫发际线配工牌手抱过热笔记本 · 404代码针令敌卡顿',
    passiveSummary: '蓄灵+14% · 移速+6% · 生命-1',
    signatureSummary: '404穿刺弹：引爆溅射代码针；消弹令敌卡顿减速',
    spriteKey: 'hero_manong',
    ringStyle: 'matrix',
    primaryColor: '#3cff7e',
    accentColor: '#7af7ff',
    ringRadiusMult: 1.04,
    damageMult: 0.96,
    chargeSpeedMult: 1.14,
    moveSpeedMult: 1.06,
    hpBonus: -1,
    shieldBonus: 0,
    critChanceBonus: 0.05,
    stoneDropBonus: 0,
    calloutTag: '404 NotFound!',
  },
] as const;

export const HERO_MAP: Record<HeroId, HeroDef> = Object.fromEntries(
  HERO_DEFS.map((h) => [h.id, h]),
) as Record<HeroId, HeroDef>;

export function getHeroDef(id?: string | null): HeroDef {
  if (id && id in HERO_MAP) {
    return HERO_MAP[id as HeroId];
  }
  return HERO_MAP.cultivator;
}
