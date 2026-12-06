import type { AdPlacement } from '../platform/types';

/**
 * Externalized game-feel & balance parameters (Sakurai #tech: keep knobs outside code).
 * All frame counts assume FIXED_FPS = 60.
 */
export const FIXED_FPS = 60;
export const FIXED_DT = 1 / FIXED_FPS;

/** Keep global/full-server leaderboard hidden until TCB / backend + privacy review are ready. */
export const ENABLE_GLOBAL_LEADERBOARD = false;

declare const __WX_AD_UNIT_DEFAULT__: string | undefined;
declare const __WX_AD_UNIT_REVIVE__: string | undefined;
declare const __WX_AD_UNIT_REROLL__: string | undefined;
declare const __WX_AD_UNIT_DOUBLE_STONES__: string | undefined;
declare const __WX_AD_UNIT_FORGE_CHARM__: string | undefined;

const readAdDefine = (val: string | undefined): string =>
  typeof val === 'string' ? val.trim() : '';

/** Leave empty during first review / unmonetized phase; set real WeChat adUnitIds via env vars or here after Traffic Host activation. */
export const WECHAT_REWARDED_AD_UNIT_ID = readAdDefine(
  typeof __WX_AD_UNIT_DEFAULT__ !== 'undefined' ? __WX_AD_UNIT_DEFAULT__ : '',
);

export const WECHAT_REWARDED_AD_UNITS: Record<AdPlacement, string> = {
  revive: readAdDefine(typeof __WX_AD_UNIT_REVIVE__ !== 'undefined' ? __WX_AD_UNIT_REVIVE__ : ''),
  reroll: readAdDefine(typeof __WX_AD_UNIT_REROLL__ !== 'undefined' ? __WX_AD_UNIT_REROLL__ : ''),
  double_stones: readAdDefine(
    typeof __WX_AD_UNIT_DOUBLE_STONES__ !== 'undefined' ? __WX_AD_UNIT_DOUBLE_STONES__ : '',
  ),
  forge_charm: readAdDefine(
    typeof __WX_AD_UNIT_FORGE_CHARM__ !== 'undefined' ? __WX_AD_UNIT_FORGE_CHARM__ : '',
  ),
};

export function getWeChatRewardedAdUnitId(placement: AdPlacement): string {
  return (WECHAT_REWARDED_AD_UNITS[placement] || '').trim() || WECHAT_REWARDED_AD_UNIT_ID.trim();
}

export const TUNING = {
  // Arena & Player
  arenaPadding: 18,
  playerRadius: 13,
  playerBaseSpeed: 248,
  playerBaseMaxHp: 4,
  playerInvulnFrames: 105, // ~1.75s post-hit or revive grace
  dragSensitivity: 1.05,

  // Charge & Risk-Reward Curve
  chargeDurationSec: 1.25, // Time to reach 100% base charge
  minRingRadius: 34,
  maxRingRadius: 108,
  lightThreshold: 0.35, // <35% = 轻破
  sweetSpotStart: 0.82, // 82%~97% = 天人合一
  sweetSpotEnd: 0.97,
  baseBlastDamage: 16,
  lightDamageMult: 0.45,
  midDamageMult: 1.0,
  autoStandardDamageMult: 1.0,
  goldenDamageMult: 2.0,
  manualSweetSpotBonusMult: 0.3,

  // Recovery & Input Buffering (#104, #191)
  lightRecoveryFrames: 13, // ~0.22s
  midRecoveryFrames: 9,
  goldenRecoveryFrames: 7,
  inputBufferFrames: 6, // Captures touch start/end during hit-stop or recovery
  recoilFrames: 14, // Follow-through pose frames (#077)

  // Domino Chain Detonation
  baseChainRadius: 72,
  goldenChainRadiusMult: 1.35,
  chainDelayFrames: 4,
  chainDamageBase: 26,
  chainComboStepMult: 0.14,

  // Sakurai Hit-Stop & Screen Shake (#003, #047, #103)
  hitStopLight: 2,
  hitStopMid: 3,
  hitStopGolden: 5,
  hitStopBossBreak: 9,
  hitStopBossKill: 14,
  hitStopPlayerHit: 7,
  hitStopTitleShatter: 6,
  shakeLight: 3.5,
  shakeMid: 6.5,
  shakeGolden: 11.5,
  shakeBossBreak: 14,
  shakePlayerHit: 12,

  // Progression & Economy
  xpMagnetRadius: 88,
  baseXpToLevel: 20,
  xpPerLevelGrowth: 14,
  springChargeBonus: 0.45,
  springRadius: 62,
  springAbsorbDurationSec: 1.2,
  springSurgeDurationSec: 6.0,
  springSurgeChargeBonus: 0.35,
  springRespawnCooldownSec: 6.0,
  oreRadius: 24,
  waveClearHealChance: false,
  transitionDurationSec: 0.45, // #244 fast transition from title seal shatter -> wave 1
  maxPlayerHpCap: 6,
  maxWaveShield: 3,
  maxActiveBullets: 60,
  bloodTribulationCooldownSec: 10,
  qiVeinAnchorRadius: 72,
  qiVeinDepleteAfterBursts: 2,
  qiVeinDryAfterBursts: 3,
  qiVeinDepletedChargeMult: 0.75,
  qiVeinDepletedDamageMult: 0.70,
  qiVeinDryChargeMult: 0.35,
  qiVeinDryDamageMult: 0.40,
  qiVeinMoveBoostSec: 1.5,
  qiVeinMoveBoostChargeMult: 1.22,
  afkWindowSec: 6.5,
  afkWarnLeadSec: 2.0,
  afkMinDisplacement: 60,
  afkSpawnIntervalSec: 2.4,
  afkEnrageRadius: 360,
  afkEnrageSpeedMult: 1.35,
  dragonComboMaxStacks: 3,
  dragonComboStepDist: 55,
  dragonComboBonusPerStack: 0.08,
  dragonComboIdleGraceSec: 1.6,
  dragonComboDecaySec: 1.2,
  hazardWarnFrames: 68,
  hazardFlashFrames: 14,
  hazardRadius: 46,
  dragonStrideTriggerDist: 110,
} as const;

export function computeXpToNext(level: number): number {
  const safeLv = Math.max(1, level);
  return (
    TUNING.baseXpToLevel +
    (safeLv - 1) * TUNING.xpPerLevelGrowth +
    Math.max(0, safeLv - 2) * (safeLv - 1) * 2
  );
}

export type EnemyArchetypeId = 'moth' | 'feather' | 'iron' | 'bolt' | 'wisp';

export interface EnemyArchetypeConfig {
  id: EnemyArchetypeId;
  name: string;
  hp: number;
  speed: number;
  radius: number;
  score: number;
  xp: number;
  armorReduction: number; // 0..1 damage reduction against non-golden/non-pierce hits
  desiredDist?: number; // preferred kiting distance for ranged archetypes (feather/wisp)
  color: string;
  accent: string;
}

export const ENEMY_ARCHETYPES: Record<EnemyArchetypeId, EnemyArchetypeConfig> = {
  moth: {
    id: 'moth',
    name: '墨煞',
    hp: 26,
    speed: 82,
    radius: 12,
    score: 25,
    xp: 2,
    armorReduction: 0,
    color: '#2d333d',
    accent: '#e05347',
  },
  feather: {
    id: 'feather',
    name: '朱羽妖',
    hp: 40,
    speed: 58,
    radius: 13,
    score: 45,
    xp: 3,
    armorReduction: 0,
    desiredDist: 155,
    color: '#6e2324',
    accent: '#ff6e54',
  },
  iron: {
    id: 'iron',
    name: '铁甲妖',
    hp: 98,
    speed: 44,
    radius: 17,
    score: 85,
    xp: 5,
    armorReduction: 0.72,
    color: '#3c524b',
    accent: '#c9a65b',
  },
  bolt: {
    id: 'bolt',
    name: '奔雷精',
    hp: 46,
    speed: 74,
    radius: 13,
    score: 60,
    xp: 4,
    armorReduction: 0,
    color: '#342c5c',
    accent: '#9a7bff',
  },
  wisp: {
    id: 'wisp',
    name: '裂阵魅',
    hp: 54,
    speed: 50,
    radius: 14,
    score: 70,
    xp: 4,
    armorReduction: 0,
    desiredDist: 132,
    color: '#4f244d',
    accent: '#eb6ad2',
  },
};

export const BOSS_CONFIG = {
  name: '玄冥魔尊',
  title: '镇狱妖王',
  baseHp: 2600,
  baseStagger: 235,
  radius: 34,
  score: 1200,
  stones: 75,
  nonWeakDamageMult: 0.5,
  weakDurationSec: 3.4,
  weakDamageMult: 1.75,
  maxSingleHitRatio: 0.1,
  phase2Threshold: 0.5,
} as const;
