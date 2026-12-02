export type EvolutionStage = 1 | 2 | 3 | 4;

export type PlayerSpriteKey = 'player_orb' | 'player' | 'player_sword' | 'player_immortal';

export interface EvolutionStageConfig {
  stage: EvolutionStage;
  tag: string;
  name: string;
  shortName: string;
  spriteKey: PlayerSpriteKey;
  tribulationTitle: string;
  minMetaPowerForTitle: number;
  accentColor: string;
  haloColor: string;
  scaleVisual: number;
  hitboxRadiusBonus: number;
  chargeMobilityBonus: number;
  ringRadiusPct: number;
  chargeSpeedBonus: number;
  goldenCritBonus: number;
  burstSwords: number;
  chainRadiusPct: number;
  doubleShockwave: boolean;
  perkSummary: string;
}

export const EVOLUTION_STAGES: EvolutionStageConfig[] = [
  {
    stage: 1,
    tag: '一阶',
    name: '太初灵珠',
    shortName: '灵珠',
    spriteKey: 'player_orb',
    tribulationTitle: '初聚灵胎',
    minMetaPowerForTitle: 0,
    accentColor: '#6ce6c1',
    haloColor: '#6ce6c1',
    scaleVisual: 3.45,
    hitboxRadiusBonus: -1.5,
    chargeMobilityBonus: 0.1,
    ringRadiusPct: 0,
    chargeSpeedBonus: 0,
    goldenCritBonus: 0,
    burstSwords: 0,
    chainRadiusPct: 0,
    doubleShockwave: false,
    perkSummary: '灵珠轻盈 · 蓄力移速+10% · 受击判定更小',
  },
  {
    stage: 2,
    tag: '二阶',
    name: '问道少年',
    shortName: '少年',
    spriteKey: 'player',
    tribulationTitle: '化形天劫',
    minMetaPowerForTitle: 380,
    accentColor: '#e8c373',
    haloColor: '#e8c373',
    scaleVisual: 4.05,
    hitboxRadiusBonus: 0,
    chargeMobilityBonus: 0,
    ringRadiusPct: 0.1,
    chargeSpeedBonus: 0,
    goldenCritBonus: 0,
    burstSwords: 0,
    chainRadiusPct: 0,
    doubleShockwave: false,
    perkSummary: '八卦成形 · 灵阵半径+10% · 金阵外延震波',
  },
  {
    stage: 3,
    tag: '三阶',
    name: '御剑道君',
    shortName: '道君',
    spriteKey: 'player_sword',
    tribulationTitle: '引雷剑劫',
    minMetaPowerForTitle: 900,
    accentColor: '#68d5e8',
    haloColor: '#68d5e8',
    scaleVisual: 4.4,
    hitboxRadiusBonus: 0,
    chargeMobilityBonus: 0,
    ringRadiusPct: 0.12,
    chargeSpeedBonus: 0.06,
    goldenCritBonus: 0.12,
    burstSwords: 2,
    chainRadiusPct: 0.15,
    doubleShockwave: false,
    perkSummary: '剑意随阵 · 破阵追击2飞剑 · 连爆半径+15%',
  },
  {
    stage: 4,
    tag: '四阶',
    name: '九天仙尊',
    shortName: '仙尊',
    spriteKey: 'player_immortal',
    tribulationTitle: '九霄仙劫',
    minMetaPowerForTitle: 2900,
    accentColor: '#ffd463',
    haloColor: '#ffd463',
    scaleVisual: 4.75,
    hitboxRadiusBonus: 0,
    chargeMobilityBonus: 0.06,
    ringRadiusPct: 0.16,
    chargeSpeedBonus: 0.18,
    goldenCritBonus: 0.35,
    burstSwords: 3,
    chainRadiusPct: 0.22,
    doubleShockwave: true,
    perkSummary: '万法归一 · 聚气+18% · 金阵双雷爆 · 3飞剑',
  },
];

export const EVOLUTION_MAP: Record<EvolutionStage, EvolutionStageConfig> = {
  1: EVOLUTION_STAGES[0],
  2: EVOLUTION_STAGES[1],
  3: EVOLUTION_STAGES[2],
  4: EVOLUTION_STAGES[3],
};

export const TRIBULATION_CONFIG = {
  durationSec: 18,
  warnFrames: 54,
  flashFrames: 10,
  strikeRadius: 48,
  volleyCounts: [3, 4, 5] as const,
  volleyScheduleSec: [1.2, 5.8, 10.6] as const,
  altarRadius: 92,
  altarActivateSec: 0.6,
  retryCooldownSec: 10,
  perfectMaxSec: 10,
  heartDemonBaseHp: 140,
  heartDemonHpPerStage: 70,
  heartDemonHpPerWave: 25,
  heartDemonSpeed: 105,
  heartDemonRadius: 19,
  heartDemonTelegraphFrames: 42,
  heartDemonAttackCooldownSec: 2.6,
  heartDemonAuraColor: '#b44cff',
  heartDemonAuraSecondaryColor: '#5e17eb',
  // Legacy v1 RNG fields kept temporarily until Wave 3 integrator removes engine.ts references.
  // Scheme B1 uses deterministic Heart-Demon completion with zero RNG fail rolls.
  /** @deprecated Legacy v1 field pending Wave 3 engine integration */
  strikeIntervalSec: 1.55,
  /** @deprecated Legacy v1 field pending Wave 3 engine integration */
  maxActiveStrikes: 4,
  /** @deprecated Legacy v1 field pending Wave 3 engine integration */
  baseSuccessByStage: { 2: 0.72, 3: 0.62, 4: 0.52 } as Record<2 | 3 | 4, number>,
  /** @deprecated Legacy v1 field pending Wave 3 engine integration */
  goldenBurstBonus: 0.14,
  /** @deprecated Legacy v1 field pending Wave 3 engine integration */
  inAltarRatePerSec: 0.015,
  /** @deprecated Legacy v1 field pending Wave 3 engine integration */
  inAltarRateCap: 0.12,
  /** @deprecated Legacy v1 field pending Wave 3 engine integration */
  failPityBonus: 0.2,
  /** @deprecated Legacy v1 field pending Wave 3 engine integration */
  minSuccessChance: 0.15,
} as const;

export function getTitleAvatarStage(totalPower: number): EvolutionStage {
  if (totalPower >= 2900) return 4;
  if (totalPower >= 900) return 3;
  if (totalPower >= 380) return 2;
  return 1;
}

export function getStageUnlockLevels(totalPower: number): Record<2 | 3 | 4, number> {
  if (totalPower >= 2900) return { 2: 2, 3: 4, 4: 6 };
  if (totalPower >= 900) return { 2: 2, 3: 4, 4: 7 };
  if (totalPower >= 380) return { 2: 2, 3: 5, 4: 8 };
  return { 2: 3, 3: 6, 4: 9 };
}
