/**
 * Externalized game-feel & balance parameters (Sakurai #tech: keep knobs outside code).
 * All frame counts assume FIXED_FPS = 60.
 */
export const FIXED_FPS = 60;
export const FIXED_DT = 1 / FIXED_FPS;

/** Leave empty during tourist debugging; set your real WeChat adUnitId before release. */
export const WECHAT_REWARDED_AD_UNIT_ID = '';

export const TUNING = {
  // Arena & Player
  arenaPadding: 18,
  playerRadius: 13,
  playerBaseSpeed: 248,
  playerChargeSpeedMult: 0.64,
  playerOverchargeSpeedMult: 0.42,
  playerBaseMaxHp: 4,
  playerInvulnFrames: 105, // ~1.75s post-hit or revive grace
  dragSensitivity: 1.05,

  // Charge & Risk-Reward Curve
  chargeDurationSec: 1.25, // Time to reach 100% base charge
  overchargeGraceSec: 0.55, // Tension window above 100% before misfire
  minRingRadius: 34,
  maxRingRadius: 108,
  lightThreshold: 0.35, // <35% = 轻破
  sweetSpotStart: 0.82, // 82%~97% = 天人合一
  sweetSpotEnd: 0.97,
  baseBlastDamage: 14,
  lightDamageMult: 0.45,
  midDamageMult: 1.0,
  autoStandardDamageMult: 1.05,
  goldenDamageMult: 2.0,
  misfireDamageMult: 0.38,
  misfireRadius: 64,

  // Recovery & Input Buffering (#104, #191)
  lightRecoveryFrames: 13, // ~0.22s
  midRecoveryFrames: 9,
  goldenRecoveryFrames: 7,
  misfireRecoveryFrames: 27, // ~0.45s punish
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
    color: '#4f244d',
    accent: '#eb6ad2',
  },
};

export const BOSS_CONFIG = {
  name: '玄冥魔尊',
  title: '镇狱妖王',
  baseHp: 1500,
  baseStagger: 165,
  radius: 34,
  score: 1200,
  stones: 60,
  nonWeakDamageMult: 0.65,
  weakDurationSec: 4.2,
  weakDamageMult: 1.8,
  maxSingleHitRatio: 0.16,
  phase2Threshold: 0.5,
} as const;
