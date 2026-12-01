import type { EnemyArchetypeId } from './params';

export type BiomeId = 'land' | 'sea' | 'crypt' | 'volcano' | 'heaven';

export interface BiomeConfig {
  id: BiomeId;
  index: number;
  name: string;
  shortName: string;
  elementTag: string;
  subtitle: string;
  recommendPower: number;
  recommendRealm: string;
  hpMult: number;
  speedMult: number;
  rewardMult: number;
  fallbackBg: string;
  borderColor: string;
  accentColor: string;
  tilePath: string;
  propPaths: [string, string];
  enemyWeightBias: Partial<Record<EnemyArchetypeId, number>>;
  firstClearBonus: {
    stones: number;
    crystal: number;
    core: number;
  };
}

export const WORLD_CONFIG = {
  width: 1280,
  height: 1560,
  padding: 36,
  tileSize: 256,
  combatCameraZoom: 1.24,
} as const;

export const BIOME_LIST: BiomeConfig[] = [
  {
    id: 'land',
    index: 1,
    name: '青崖古坛',
    shortName: '青崖',
    elementTag: '陆',
    subtitle: '山门玄石八卦坛，聚灵启阵之始',
    recommendPower: 0,
    recommendRealm: '炼气期',
    hpMult: 1.0,
    speedMult: 1.0,
    rewardMult: 1.0,
    fallbackBg: '#14171d',
    borderColor: '#d8b366',
    accentColor: '#59d2b0',
    tilePath: 'assets/biomes/tile-land.jpg',
    propPaths: ['assets/biomes/prop-land-a.png', 'assets/biomes/prop-land-b.png'],
    enemyWeightBias: { moth: 1.2, feather: 1.0, iron: 1.0, bolt: 0.95, wisp: 0.9 },
    firstClearBonus: { stones: 30, crystal: 2, core: 1 },
  },
  {
    id: 'sea',
    index: 2,
    name: '归墟沧海',
    shortName: '归墟',
    elementTag: '海',
    subtitle: '沉渊龙宫残阶，潮涌暗流妖群四伏',
    recommendPower: 380,
    recommendRealm: '筑基期',
    hpMult: 1.22,
    speedMult: 1.04,
    rewardMult: 1.25,
    fallbackBg: '#0d1824',
    borderColor: '#5cb8e6',
    accentColor: '#6ce6c1',
    tilePath: 'assets/biomes/tile-sea.jpg',
    propPaths: ['assets/biomes/prop-sea-a.png', 'assets/biomes/prop-sea-b.png'],
    enemyWeightBias: { moth: 1.0, feather: 1.35, iron: 0.95, bolt: 1.05, wisp: 1.25 },
    firstClearBonus: { stones: 50, crystal: 3, core: 1 },
  },
  {
    id: 'crypt',
    index: 3,
    name: '幽冥地宫',
    shortName: '幽冥',
    elementTag: '地宫',
    subtitle: '玄铜镇狱古墓，铁甲魔傀与咒灯林立',
    recommendPower: 900,
    recommendRealm: '金丹期',
    hpMult: 1.48,
    speedMult: 1.08,
    rewardMult: 1.55,
    fallbackBg: '#16111e',
    borderColor: '#c28bff',
    accentColor: '#eb6ad2',
    tilePath: 'assets/biomes/tile-crypt.jpg',
    propPaths: ['assets/biomes/prop-crypt-a.png', 'assets/biomes/prop-crypt-b.png'],
    enemyWeightBias: { moth: 0.9, feather: 0.95, iron: 1.35, bolt: 1.05, wisp: 1.4 },
    firstClearBonus: { stones: 80, crystal: 4, core: 2 },
  },
  {
    id: 'volcano',
    index: 4,
    name: '焚天熔窟',
    shortName: '焚天',
    elementTag: '火山',
    subtitle: '黑曜余烬炼狱，奔雷猛扑连爆酣畅',
    recommendPower: 1700,
    recommendRealm: '元婴期',
    hpMult: 1.78,
    speedMult: 1.13,
    rewardMult: 1.9,
    fallbackBg: '#1c1212',
    borderColor: '#ff7b5c',
    accentColor: '#ff964f',
    tilePath: 'assets/biomes/tile-volcano.jpg',
    propPaths: ['assets/biomes/prop-volcano-a.png', 'assets/biomes/prop-volcano-b.png'],
    enemyWeightBias: { moth: 1.0, feather: 1.1, iron: 1.15, bolt: 1.45, wisp: 1.05 },
    firstClearBonus: { stones: 120, crystal: 5, core: 2 },
  },
  {
    id: 'heaven',
    index: 5,
    name: '九重天阙',
    shortName: '九天',
    elementTag: '天',
    subtitle: '星夜玉阶凌霄殿，万仙渡劫终极试炼',
    recommendPower: 2900,
    recommendRealm: '化神期',
    hpMult: 2.15,
    speedMult: 1.18,
    rewardMult: 2.35,
    fallbackBg: '#101627',
    borderColor: '#ffd463',
    accentColor: '#fff3b8',
    tilePath: 'assets/biomes/tile-heaven.jpg',
    propPaths: ['assets/biomes/prop-heaven-a.png', 'assets/biomes/prop-heaven-b.png'],
    enemyWeightBias: { moth: 0.85, feather: 1.2, iron: 1.25, bolt: 1.3, wisp: 1.3 },
    firstClearBonus: { stones: 180, crystal: 6, core: 3 },
  },
];

export const BIOME_MAP: Record<BiomeId, BiomeConfig> = BIOME_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<BiomeId, BiomeConfig>,
);
