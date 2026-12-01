export type MetaUpgradeId =
  | 'qihai'
  | 'juling'
  | 'zhenwei'
  | 'shenfa'
  | 'lingmai'
  | 'jiyuan';

export interface MetaUpgradeDef {
  id: MetaUpgradeId;
  name: string;
  subtitle: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  effectText: (level: number) => string;
}

export const META_UPGRADES: MetaUpgradeDef[] = [
  {
    id: 'qihai',
    name: '气海灵根',
    subtitle: '气血上限 +1/级',
    maxLevel: 5,
    baseCost: 25,
    costStep: 25,
    effectText: (lv) => `气血 +${lv}`,
  },
  {
    id: 'juling',
    name: '聚灵灵根',
    subtitle: '蓄力速度 +7%/级',
    maxLevel: 5,
    baseCost: 20,
    costStep: 22,
    effectText: (lv) => `蓄力 +${lv * 7}%`,
  },
  {
    id: 'zhenwei',
    name: '阵威灵根',
    subtitle: '阵爆伤害 +10%/级',
    maxLevel: 5,
    baseCost: 25,
    costStep: 25,
    effectText: (lv) => `阵威 +${lv * 10}%`,
  },
  {
    id: 'shenfa',
    name: '身法灵根',
    subtitle: '移动速度 +5%/级',
    maxLevel: 5,
    baseCost: 20,
    costStep: 20,
    effectText: (lv) => `身法 +${lv * 5}%`,
  },
  {
    id: 'lingmai',
    name: '灵脉灵根',
    subtitle: '灵气经验 +12%/级',
    maxLevel: 5,
    baseCost: 20,
    costStep: 22,
    effectText: (lv) => `经验 +${lv * 12}%`,
  },
  {
    id: 'jiyuan',
    name: '机缘灵根',
    subtitle: '开局赠1重功法(满3级额外加灵石)',
    maxLevel: 3,
    baseCost: 45,
    costStep: 45,
    effectText: (lv) => (lv === 0 ? '未开启' : `灵石+${lv * 15}%${lv >= 1 ? ' · 初始功法' : ''}`),
  },
];

export function getMetaUpgradeCost(def: MetaUpgradeDef, currentLevel: number): number {
  return def.baseCost + currentLevel * def.costStep;
}
