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

export function getQihaiHpBonus(level: number): number {
  const lv = Math.max(0, Math.floor(level));
  return lv <= 5 ? lv : 5 + Math.ceil((lv - 5) / 2);
}

export function getQihaiVitalBlastBonus(level: number): number {
  const lv = Math.max(0, Math.floor(level));
  return lv <= 5 ? 0 : (lv - 5) * 0.02;
}

export function getJulingChargeBonus(level: number): number {
  const lv = Math.max(0, Math.floor(level));
  return lv <= 5 ? lv * 0.07 : 0.35 + (lv - 5) * 0.03;
}

export function getZhenweiBlastBonus(level: number): number {
  const lv = Math.max(0, Math.floor(level));
  return lv <= 5 ? lv * 0.1 : 0.5 + (lv - 5) * 0.05;
}

export function getZhenweiChainFlatBonus(level: number): number {
  const lv = Math.max(0, Math.floor(level));
  return lv <= 5 ? lv * 3 : 15 + (lv - 5) * 1.5;
}

export function getShenfaMoveBonus(level: number): number {
  const lv = Math.max(0, Math.floor(level));
  return lv <= 5 ? lv * 0.05 : 0.25 + (lv - 5) * 0.025;
}

export function getLingmaiXpBonus(level: number): number {
  const lv = Math.max(0, Math.floor(level));
  return lv <= 5 ? lv * 0.12 : 0.6 + (lv - 5) * 0.05;
}

export function getJiyuanStoneBonus(level: number): number {
  const lv = Math.max(0, Math.floor(level));
  return lv <= 3 ? lv * 0.15 : 0.45 + (lv - 3) * 0.05;
}

export const META_UPGRADES: MetaUpgradeDef[] = [
  {
    id: 'qihai',
    name: '气海灵根',
    subtitle: '气血与浑元阵威',
    maxLevel: 15,
    baseCost: 25,
    costStep: 25,
    effectText: (lv) => {
      const hp = getQihaiHpBonus(lv);
      const blast = Math.round(getQihaiVitalBlastBonus(lv) * 100);
      return blast > 0 ? `气血+${hp} · 阵威+${blast}%` : `气血 +${hp}`;
    },
  },
  {
    id: 'juling',
    name: '聚灵灵根',
    subtitle: '蓄力速度提升',
    maxLevel: 20,
    baseCost: 20,
    costStep: 22,
    effectText: (lv) => `蓄力 +${Math.round(getJulingChargeBonus(lv) * 100)}%`,
  },
  {
    id: 'zhenwei',
    name: '阵威灵根',
    subtitle: '阵爆与连锁伤害',
    maxLevel: 25,
    baseCost: 25,
    costStep: 25,
    effectText: (lv) => `阵威 +${Math.round(getZhenweiBlastBonus(lv) * 100)}%`,
  },
  {
    id: 'shenfa',
    name: '身法灵根',
    subtitle: '移动速度提升',
    maxLevel: 15,
    baseCost: 20,
    costStep: 20,
    effectText: (lv) => `身法 +${Math.round(getShenfaMoveBonus(lv) * 100)}%`,
  },
  {
    id: 'lingmai',
    name: '灵脉灵根',
    subtitle: '灵气经验获取',
    maxLevel: 20,
    baseCost: 20,
    costStep: 22,
    effectText: (lv) => `经验 +${Math.round(getLingmaiXpBonus(lv) * 100)}%`,
  },
  {
    id: 'jiyuan',
    name: '机缘灵根',
    subtitle: '开局赠功法·灵石加成',
    maxLevel: 12,
    baseCost: 45,
    costStep: 45,
    effectText: (lv) =>
      lv === 0
        ? '未开启'
        : `灵石+${Math.round(getJiyuanStoneBonus(lv) * 100)}%${lv >= 1 ? ' · 初始功法' : ''}`,
  },
];

export function getMetaUpgradeCost(def: MetaUpgradeDef, currentLevel: number): number {
  if (currentLevel < 5) {
    return def.baseCost + currentLevel * def.costStep;
  }
  const lv5Base = def.baseCost + 5 * def.costStep;
  const over = currentLevel - 5;
  return Math.round(lv5Base + over * def.costStep * 1.6 + Math.pow(over, 1.45) * 18);
}
