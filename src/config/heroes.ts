import type { BiomeId } from './biomes';
import { WECHAT_COMPLIANCE } from './compliance';
import { EVOLUTION_MAP, type EvolutionStage, type PlayerSpriteKey } from './evolution';
import type { CareerStats } from '../game/types';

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

export type HeroStageSpriteKey =
  | PlayerSpriteKey
  | HeroSpriteKey
  | `${HeroSpriteKey}_s2`
  | `${HeroSpriteKey}_s3`
  | `${HeroSpriteKey}_s4`;

export type HeroRingStyle =
  | 'bagua'
  | 'rally_cone'
  | 'starlink'
  | 'onsen'
  | 'mahjong'
  | 'matrix';

export interface HeroStageForm {
  stage: EvolutionStage;
  name: string;
  shortName: string;
  tribulationTitle: string;
  perkSummary: string;
  spriteKey: HeroStageSpriteKey;
}

export type HeroMilestoneRequirement =
  | { kind: 'default' }
  | { kind: 'clear_biome'; biomeId: BiomeId }
  | { kind: 'golden_bursts'; count: number }
  | { kind: 'forge_mastery'; minForgeLevel: number; minForgeStrikes: number }
  | { kind: 'spirit_stones_earned'; count: number }
  | { kind: 'tribulations_cleared'; count: number };

export interface HeroUnlockCondition {
  milestone: HeroMilestoneRequirement;
  milestoneText: string;
  stoneCost: number | null;
  tributeCost: number | null;
}

export interface HeroDef {
  id: HeroId;
  name: string;
  title: string;
  tagline: string;
  passiveSummary: string;
  signatureSummary: string;
  spriteKey: HeroSpriteKey | null;
  stageSpriteKeys: Record<EvolutionStage, HeroStageSpriteKey>;
  stageForms: Record<EvolutionStage, HeroStageForm>;
  unlockCondition: HeroUnlockCondition;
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
  /** Whether evolution stages 3-4 grant cultivator flying swords (false/omitted for crossover kits). */
  overrideStageSwords?: boolean;
  calloutTag: string;
}

function buildCrossoverStageSprites(
  baseKey: HeroSpriteKey,
): Record<EvolutionStage, HeroStageSpriteKey> {
  return {
    1: baseKey,
    2: `${baseKey}_s2`,
    3: `${baseKey}_s3`,
    4: `${baseKey}_s4`,
  };
}

function buildStageForms(
  sprites: Record<EvolutionStage, HeroStageSpriteKey>,
  defs: Record<
    EvolutionStage,
    { name: string; shortName: string; tribulationTitle: string; perkSummary: string }
  >,
): Record<EvolutionStage, HeroStageForm> {
  return {
    1: { stage: 1, ...defs[1], spriteKey: sprites[1] },
    2: { stage: 2, ...defs[2], spriteKey: sprites[2] },
    3: { stage: 3, ...defs[3], spriteKey: sprites[3] },
    4: { stage: 4, ...defs[4], spriteKey: sprites[4] },
  };
}

const CULTIVATOR_STAGE_SPRITES: Record<EvolutionStage, HeroStageSpriteKey> = {
  1: EVOLUTION_MAP[1].spriteKey,
  2: EVOLUTION_MAP[2].spriteKey,
  3: EVOLUTION_MAP[3].spriteKey,
  4: EVOLUTION_MAP[4].spriteKey,
};

const TEYOUPU_STAGE_SPRITES = buildCrossoverStageSprites('hero_teyoupu');
const MATELA_STAGE_SPRITES = buildCrossoverStageSprites('hero_matela');
const KAPIBULA_STAGE_SPRITES = buildCrossoverStageSprites('hero_kapibula');
const FACAI_STAGE_SPRITES = buildCrossoverStageSprites('hero_facai');
const MANONG_STAGE_SPRITES = buildCrossoverStageSprites('hero_manong');

const CULTIVATOR_DEF: HeroDef = {
  id: 'cultivator',
  name: '灵阵剑修',
  title: '太初古宗',
  tagline: '八卦正统 · 随阶化形破万煞',
  passiveSummary: '均衡属性 · 随灵阶演化御剑形态',
  signatureSummary: '太初八卦：均衡蓄灵与引爆半径',
  spriteKey: null,
  stageSpriteKeys: CULTIVATOR_STAGE_SPRITES,
  stageForms: buildStageForms(CULTIVATOR_STAGE_SPRITES, {
    1: {
      name: EVOLUTION_MAP[1].name,
      shortName: EVOLUTION_MAP[1].shortName,
      tribulationTitle: EVOLUTION_MAP[1].tribulationTitle,
      perkSummary: EVOLUTION_MAP[1].perkSummary,
    },
    2: {
      name: EVOLUTION_MAP[2].name,
      shortName: EVOLUTION_MAP[2].shortName,
      tribulationTitle: EVOLUTION_MAP[2].tribulationTitle,
      perkSummary: EVOLUTION_MAP[2].perkSummary,
    },
    3: {
      name: EVOLUTION_MAP[3].name,
      shortName: EVOLUTION_MAP[3].shortName,
      tribulationTitle: EVOLUTION_MAP[3].tribulationTitle,
      perkSummary: EVOLUTION_MAP[3].perkSummary,
    },
    4: {
      name: EVOLUTION_MAP[4].name,
      shortName: EVOLUTION_MAP[4].shortName,
      tribulationTitle: EVOLUTION_MAP[4].tribulationTitle,
      perkSummary: EVOLUTION_MAP[4].perkSummary,
    },
  }),
  unlockCondition: {
    milestone: { kind: 'default' },
    milestoneText: '初始解锁',
    stoneCost: null,
    tributeCost: null,
  },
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
  overrideStageSwords: true,
  calloutTag: '太初正统',
};

function buildTeyoupuDef(): HeroDef {
  return {
    id: 'teyoupu',
    name: '特有谱',
    title: 'MAGA 集会舞王',
    tagline: '红帽金喇叭配 Y-M-C-A 舞步 · 集会声浪震慑全场',
    passiveSummary: '阵域+5% · 移速+4% · 蓄灵+2% · 伤-4%',
    signatureSummary: '集会声浪：走位攒热度(0~100)；引爆喷射75°金喇叭扇形震波晕敌0.75秒，满热度触发+25%聚光强袭',
    spriteKey: 'hero_teyoupu',
    stageSpriteKeys: TEYOUPU_STAGE_SPRITES,
    stageForms: buildStageForms(TEYOUPU_STAGE_SPRITES, {
      1: {
        name: '街角演讲客',
        shortName: '演讲客',
        tribulationTitle: '街头开麦劫',
        perkSummary: '集会热身 · 走位攒热度，金喇叭75°扇形震波',
      },
      2: {
        name: '迪斯科舞王',
        shortName: '舞王',
        tribulationTitle: '霓虹舞池劫',
        perkSummary: 'Y-M-C-A 节拍渐强 · 声浪晕眩与聚光更稳',
      },
      3: {
        name: '巡演巨星',
        shortName: '巨星',
        tribulationTitle: '全境巡演劫',
        perkSummary: '万人齐舞 · 扇形声浪清弹兼震慑群妖',
      },
      4: {
        name: '宇宙大统领',
        shortName: '大统领',
        tribulationTitle: '星海加冕劫',
        perkSummary: '聚光灯全开 · 100热度声浪射程+25%震天动地',
      },
    }),
    unlockCondition: {
      milestone: { kind: 'clear_biome', biomeId: 'land' },
      milestoneText: '通关「青崖古坛」',
      stoneCost: 120,
      tributeCost: null,
    },
    ringStyle: 'rally_cone',
    primaryColor: '#ffd447',
    accentColor: '#ff5252',
    ringRadiusMult: 1.05,
    damageMult: 0.96,
    chargeSpeedMult: 1.02,
    moveSpeedMult: 1.04,
    hpBonus: 0,
    shieldBonus: 0,
    critChanceBonus: 0,
    stoneDropBonus: 0,
    calloutTag: 'BIG! HUGE!',
  };
}

function buildMatelaDef(): HeroDef {
  return {
    id: 'matela',
    name: '马特拉',
    title: '星舰狂人',
    tagline: '怀抱星舰模型手握红钮遥控盒 · 一键回收天基打击',
    passiveSummary: '移速+10% · 蓄灵+6% · 阵域-10% · 伤-4%',
    signatureSummary: '星舰回收：蓄力锁定前方落点十字标；引爆召星舰垂降重砸，每3爆触发天基轨道激光',
    spriteKey: 'hero_matela',
    stageSpriteKeys: MATELA_STAGE_SPRITES,
    stageForms: buildStageForms(MATELA_STAGE_SPRITES, {
      1: {
        name: '车库模型手',
        shortName: '模型手',
        tribulationTitle: '初号试飞劫',
        perkSummary: '车库点火 · 前方落点预判星舰垂降',
      },
      2: {
        name: '发射总监',
        shortName: '总监',
        tribulationTitle: '轨道发射劫',
        perkSummary: '遥控指令 · 每3次引爆唤醒天基轨道激光',
      },
      3: {
        name: '火星拓荒王',
        shortName: '拓荒王',
        tribulationTitle: '红星着陆劫',
        perkSummary: '星际机动 · 高速走位精确覆盖弹幕区',
      },
      4: {
        name: '星际殖民帝',
        shortName: '殖民帝',
        tribulationTitle: '天基终局劫',
        perkSummary: '卫星矩阵 · 星舰垂降与激光交替清场',
      },
    }),
    unlockCondition: {
      milestone: { kind: 'golden_bursts', count: 30 },
      milestoneText: '累计触发 30 次天人合一',
      stoneCost: 180,
      tributeCost: null,
    },
    ringStyle: 'starlink',
    primaryColor: '#48e5ff',
    accentColor: '#d9f8ff',
    ringRadiusMult: 0.9,
    damageMult: 0.96,
    chargeSpeedMult: 1.06,
    moveSpeedMult: 1.1,
    hpBonus: 0,
    shieldBonus: 0,
    critChanceBonus: 0,
    stoneDropBonus: 0,
    calloutTag: '星舰回收!',
  };
}

function buildKapibulaDef(compliance: boolean): HeroDef {
  return {
    id: 'kapibula',
    name: '卡皮不拉',
    title: '情绪稳定大师',
    tagline: '披白毛巾端搪瓷缸泡木桶 · 头顶橘子留汤降速',
    passiveSummary: '生命+1 · 阵域+6% · 移速-10% · 伤-8% · 蓄灵-4%',
    signatureSummary: '禅意汤池：引爆抛橘砸出4.5秒蒸汽温泉池(30%减速+持续灼疗)；每4爆恢复1点生命',
    spriteKey: 'hero_kapibula',
    stageSpriteKeys: KAPIBULA_STAGE_SPRITES,
    stageForms: buildStageForms(KAPIBULA_STAGE_SPRITES, {
      1: {
        name: '浴盆小豚',
        shortName: '小豚',
        tribulationTitle: '初入汤池劫',
        perkSummary: '情绪稳定 · 抛橘生成持续蒸汽减速汤池',
      },
      2: {
        name: '顶橘汤客',
        shortName: '汤客',
        tribulationTitle: '双橘养神劫',
        perkSummary: '双橘护顶 · 汤池灼烧与减速稳控节奏',
      },
      3: {
        name: '温泉住持',
        shortName: '住持',
        tribulationTitle: '禅泉悟道劫',
        perkSummary: '秘汤加持 · 每4次引爆稳步回血续战',
      },
      4: {
        name: compliance ? '蓬莱大橘仙' : '万佛大橘仙',
        shortName: '大橘仙',
        tribulationTitle: '浮桶飞升劫',
        perkSummary: '百邪不侵 · 蒸汽温泉弥漫镇压四方妖煞',
      },
    }),
    unlockCondition: {
      milestone: { kind: 'forge_mastery', minForgeLevel: 25, minForgeStrikes: 15 },
      milestoneText: '铁砧强化达 +25 或累计锻锤 15 次',
      stoneCost: 150,
      tributeCost: 40,
    },
    ringStyle: 'onsen',
    primaryColor: '#ffa84c',
    accentColor: '#fff1d0',
    ringRadiusMult: 1.06,
    damageMult: 0.92,
    chargeSpeedMult: 0.96,
    moveSpeedMult: 0.9,
    hpBonus: 1,
    shieldBonus: 0,
    critChanceBonus: 0,
    stoneDropBonus: 0,
    calloutTag: '情绪稳定',
  };
}

function buildFacaiDef(compliance: boolean): HeroDef {
  return {
    id: 'facai',
    name: '發财君',
    title: '国粹麻将仙',
    tagline: '花衬衫大裤衩挂钥匙手搓麻将 · 推牌胡了清弹连爆',
    passiveSummary: '暴击+10% · 灵石掉率+18% · 伤-5% · 阵域-4%',
    signatureSummary: '推牌胡了：4枚风牌环绕护身，走位洗牌蓄势；引爆沿面向推出麻将牌浪清弹扫敌，概率触发「碰/杠/自摸」暴击',
    spriteKey: 'hero_facai',
    stageSpriteKeys: FACAI_STAGE_SPRITES,
    stageForms: buildStageForms(FACAI_STAGE_SPRITES, {
      1: {
        name: '巷口雀友',
        shortName: '雀友',
        tribulationTitle: '街头摸牌劫',
        perkSummary: '手搓听牌 · 推牌牌浪沿走廊清弹追击',
      },
      2: {
        name: '茶馆雀霸',
        shortName: '雀霸',
        tribulationTitle: '茶楼连庄劫',
        perkSummary: '连庄加番 · 灵石掉落与碰杠暴击更旺',
      },
      3: {
        name: compliance ? '金殿雀圣' : '赌城雀圣',
        shortName: '雀圣',
        tribulationTitle: '金厅大四喜',
        perkSummary: compliance
          ? '妙手连阵 · 自摸暴击贯穿密集弹幕'
          : '大牌成胡 · 自摸暴击贯穿密集弹幕',
      },
      4: {
        name: '天胡财神',
        shortName: '财神',
        tribulationTitle: '九莲宝灯劫',
        perkSummary: '天胡降临 · 黄金牌浪席卷全场暴击生财',
      },
    }),
    unlockCondition: {
      milestone: { kind: 'spirit_stones_earned', count: 400 },
      milestoneText: '累计获取 400 灵石',
      stoneCost: 220,
      tributeCost: 60,
    },
    ringStyle: 'mahjong',
    primaryColor: '#44e69b',
    accentColor: '#ffd463',
    ringRadiusMult: 0.96,
    damageMult: 0.95,
    chargeSpeedMult: 1,
    moveSpeedMult: 1,
    hpBonus: 0,
    shieldBonus: 0,
    critChanceBonus: 0.1,
    stoneDropBonus: 0.18,
    calloutTag: '推牌胡了!',
  };
}

function buildManongDef(compliance: boolean): HeroDef {
  return {
    id: 'manong',
    name: '码农君',
    title: 'Bug召唤师',
    tagline: compliance
      ? '格子衫配工牌手抱过热笔记本 · 框选矩阵进程清零'
      : '格子衫配工牌手抱过热笔记本 · 框选矩阵 kill -9',
    passiveSummary: '蓄灵+10% · 移速+4% · 伤-6% · 生命-1',
    signatureSummary: compliance
      ? '终端框选：蓄力拖拽绿色矩形终端选框；引爆框内触发进程清零切片斩击并附带0.9秒终端蓝屏降速'
      : '终端框选：蓄力拖拽绿色矩形终端选框；引爆框内触发 kill -9 切片斩击并附带0.9秒 404 蓝屏降速',
    spriteKey: 'hero_manong',
    stageSpriteKeys: MANONG_STAGE_SPRITES,
    stageForms: buildStageForms(MANONG_STAGE_SPRITES, {
      1: {
        name: compliance ? '实习极客' : '实习牛马',
        shortName: compliance ? '极客' : '实习生',
        tribulationTitle: '上线排错劫',
        perkSummary: compliance
          ? '框选调试 · 矩形终端框内触发进程清零斩击'
          : '框选调试 · 矩形终端框内触发 kill -9 斩击',
      },
      2: {
        name: '全栈通宵侠',
        shortName: '通宵侠',
        tribulationTitle: '连夜发版劫',
        perkSummary: '咖啡续命 · 蓄灵加快，蓝屏降速更顺手',
      },
      3: {
        name: '架构头发仙',
        shortName: '架构师',
        tribulationTitle: '集群重构劫',
        perkSummary: '重构矩阵 · 终端矩形切片精准覆盖成群妖邪',
      },
      4: {
        name: '赛博造物主',
        shortName: '造物主',
        tribulationTitle: '奇点编译劫',
        perkSummary: compliance
          ? '根权限开 · 进程清零瞬清弹幕并强控全场'
          : '根权限开 · kill -9 瞬清弹幕并强控全场',
      },
    }),
    unlockCondition: {
      milestone: { kind: 'tribulations_cleared', count: 3 },
      milestoneText: '累计渡劫成功 3 次',
      stoneCost: 240,
      tributeCost: 70,
    },
    ringStyle: 'matrix',
    primaryColor: '#3cff7e',
    accentColor: '#7af7ff',
    ringRadiusMult: 1,
    damageMult: 0.94,
    chargeSpeedMult: 1.1,
    moveSpeedMult: 1.04,
    hpBonus: -1,
    shieldBonus: 0,
    critChanceBonus: 0,
    stoneDropBonus: 0,
    calloutTag: compliance ? '进程清零 · 蓝屏!' : 'kill -9 · 404!',
  };
}

/** Build the hero roster for a specific compliance flag (exported for unit tests). */
export function buildHeroDefsForCompliance(compliance: boolean): readonly HeroDef[] {
  return compliance
    ? [
        CULTIVATOR_DEF,
        buildKapibulaDef(true),
        buildFacaiDef(true),
        buildManongDef(true),
      ]
    : [
        CULTIVATOR_DEF,
        buildTeyoupuDef(),
        buildMatelaDef(),
        buildKapibulaDef(false),
        buildFacaiDef(false),
        buildManongDef(false),
      ];
}

export const HERO_DEFS: readonly HeroDef[] = WECHAT_COMPLIANCE
  ? [
      CULTIVATOR_DEF,
      buildKapibulaDef(true),
      buildFacaiDef(true),
      buildManongDef(true),
    ]
  : [
      CULTIVATOR_DEF,
      buildTeyoupuDef(),
      buildMatelaDef(),
      buildKapibulaDef(false),
      buildFacaiDef(false),
      buildManongDef(false),
    ];

export const HERO_MAP: Record<HeroId, HeroDef> = Object.fromEntries(
  HERO_DEFS.map((h) => [h.id, h]),
) as Record<HeroId, HeroDef>;

export function getHeroDef(id?: string | null): HeroDef {
  if (id && id in HERO_MAP) {
    return HERO_MAP[id as HeroId];
  }
  return HERO_MAP.cultivator;
}

export function getHeroStageForm(id: HeroId | string | null | undefined, stage: EvolutionStage): HeroStageForm {
  const hero = getHeroDef(id);
  return hero.stageForms[stage];
}

export interface HeroMilestoneCheckInput {
  chapter1Cleared?: boolean;
  clearedBiomes?: Partial<Record<BiomeId, boolean>>;
  spiritStones?: number;
  ownedArtifacts?: Record<string, { level: number }>;
  careerStats?: Partial<CareerStats>;
}

export function isHeroMilestoneSatisfied(
  heroId: HeroId,
  save: HeroMilestoneCheckInput,
): boolean {
  const hero = HERO_MAP[heroId];
  if (!hero) return false;
  const req = hero.unlockCondition.milestone;
  const stats = save.careerStats;
  switch (req.kind) {
    case 'default':
      return true;
    case 'clear_biome':
      return Boolean(
        save.clearedBiomes?.[req.biomeId] ||
          (req.biomeId === 'land' && save.chapter1Cleared),
      );
    case 'golden_bursts':
      return (stats?.cumulativeGoldenBursts ?? 0) >= req.count;
    case 'forge_mastery': {
      const maxOwnedLv = save.ownedArtifacts
        ? Math.max(0, ...Object.values(save.ownedArtifacts).map((a) => Number(a?.level) || 0))
        : 0;
      const bestLv = Math.max(maxOwnedLv, stats?.highestForgeLevel ?? 0);
      return (
        bestLv >= req.minForgeLevel ||
        (stats?.cumulativeForgeStrikes ?? 0) >= req.minForgeStrikes
      );
    }
    case 'spirit_stones_earned': {
      const earned = Math.max(
        stats?.cumulativeSpiritStonesEarned ?? 0,
        save.spiritStones ?? 0,
      );
      return earned >= req.count;
    }
    case 'tribulations_cleared':
      return (stats?.cumulativeTribulationsCleared ?? 0) >= req.count;
  }
}
