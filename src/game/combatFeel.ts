import type { HapticTier } from '../platform/types';

/**
 * Pure DOM-free Sakurai combat game-feel state & helpers:
 * - P1 擦弹蓄灵: Bullet & dash graze charge jump + streak + Fever feed
 * - P2 剑意狂潮: Combat Fever overdrive gauge, decay, kill extend & multipliers
 * - P3 Impact scaling: Magnitude-scaled burst hit-stop, cascade kill index & chain pop juice
 * - P4 刹那破弹: Manual close-range Just-Parry & smart drag-lift sweet-spot snap
 */
export const COMBAT_FEEL_CONFIG = {
  // P1 Graze
  bulletGrazePad: 24,
  dashGrazePad: 28,
  grazeAudioThrottleFrames: 5,
  grazeChargeJump: 0.08,
  grazeChargeInsideSweetCap: 0.99,
  grazeFeverGain: 12,
  grazeStreakWindowSec: 2.8,
  grazeBaseScore: 15,
  grazeMaxScoreMult: 4,
  grazeMilestoneStep: 10,
  grazeMilestoneStones: 1,
  grazeSpeedBoostSec: 0.8,
  grazeSpeedBoostBonus: 0.15,
  grazeHapticStep: 3,

  // P2 Fever (剑意狂潮)
  feverMax: 100,
  feverDecayGraceSec: 2.6,
  feverDecayPerSec: 4.5,
  feverDurationSec: 5.5,
  feverKillExtendSec: 0.18,
  feverMaxExtendSec: 2.5,
  feverHitGaugeLoss: 25,
  feverHitTimerLossSec: 1.0,
  feverChargeSpeedBonus: 0.45,
  feverRingRadiusBonus: 0.18,
  feverRecoveryReductionFrames: 2,
  feverMinRecoveryFrames: 4,
  feverDamageBonus: 0.3,
  feverMagnetMult: 2.0,
  feverEndShockwaveRadiusMult: 1.15,
  feverIgniteHitStopFrames: 4,

  // P3 Impact scaling
  burstHitStopCap: 8,
  shieldHitStopFrames: 3,
  chainShakeMinDepth: 3,
  chainShakeMax: 11,

  // P4 Just-Parry (刹那破弹) & Drag-lift snap
  parryRangePad: 38,
  parryCooldownSec: 1.5,
  parryMaxReflect: 4,
  parryChargeCarryover: 0.3,
  parryRecoveryFrames: 4,
  parryInvulnFrames: 21,
  parryHitStopFrames: 4,
  parryBaseDmgMult: 0.65,
  parryNeedleOwnedBonus: 0.35,
  parryBossStaggerScale: 0.25,
  parryNeedleColor: '#ffe27a',
  dragSnapMinAccum: 12,
  sweetSpotCoyoteGrace: 0.02,
} as const;

export const FEVER_GAINS = {
  graze: 12,
  bulletErase: 2.5,
  chainBulletErase: 1.5,
  parryBullet: 8,
  parryBulletCap: 24,
  goldenBurst: 10,
  manualSweetSpotBurst: 18,
  kill: 4,
  chainKillBase: 6,
  chainKillDepthStep: 1.5,
  chainKillDepthCap: 6,
  bossBreak: 45,
} as const;

export interface CombatFeelState {
  grazeStreak: number;
  grazeDecayTimerSec: number;
  grazeThrottleFrames: number;
  grazeSpeedTimerSec: number;
  grazedThisCycle: boolean;
  totalGrazes: number;
  feverGauge: number;
  feverActive: boolean;
  feverTimerSec: number;
  feverExtendedSec: number;
  feverIdleGraceSec: number;
  feverCount: number;
  feverEndedShockwave: boolean;
  cascadeKills: number;
  parryCooldownSec: number;
  nextChargeCarryover: number;
  totalParries: number;
}

export interface GrazableBullet {
  x: number;
  y: number;
  radius: number;
  grazed?: boolean;
}

export interface GrazableDashEnemy {
  x: number;
  y: number;
  radius: number;
  dashingFrames: number;
  dashGrazed?: boolean;
}

export interface GrazeEventResult {
  streak: number;
  scoreGain: number;
  nextChargeRatio: number;
  bonusStones: number;
  speedSparkTriggered: boolean;
  playCue: boolean;
  haptic: boolean;
  feverIgnited: boolean;
  midX: number;
  midY: number;
}

export interface CombatFeelMultipliers {
  readonly chargeSpeedBonus: number;
  readonly ringRadiusBonus: number;
  readonly damageBonus: number;
  readonly magnetMult: number;
  readonly moveSpeedBonus: number;
  readonly recoveryReductionFrames: number;
  readonly autoGolden: boolean;
}

export interface ChainPopImpact {
  shakeMag: number;
  hitStopFrames: number;
  haptic: HapticTier | null;
}

export interface JustParryInput {
  autoTriggered: boolean;
  closeErasedCount: number;
  baseRecoveryFrames: number;
  baseBlastDamage: number;
  hasBulletNeedle: boolean;
}

export interface JustParryResult {
  reflectCount: number;
  needleDamage: number;
  recoveryFrames: number;
  chargeCarryover: number;
  invulnFrames: number;
  hitStopFrames: number;
  bossStaggerScale: number;
  feverGain: number;
  feverIgnited: boolean;
  color: string;
}

export interface DragLiftSnapInput {
  pointerDragAccum: number;
  draggedFromButton: boolean;
  charging: boolean;
  chargeRatio: number;
  sweetThreshold: number;
  sweetSpotEnd: number;
  targetsInRing: number;
}

const MULT_NORMAL: CombatFeelMultipliers = {
  chargeSpeedBonus: 0,
  ringRadiusBonus: 0,
  damageBonus: 0,
  magnetMult: 1,
  moveSpeedBonus: 0,
  recoveryReductionFrames: 0,
  autoGolden: false,
};

const MULT_SPEED: CombatFeelMultipliers = {
  ...MULT_NORMAL,
  moveSpeedBonus: COMBAT_FEEL_CONFIG.grazeSpeedBoostBonus,
};

const MULT_FEVER: CombatFeelMultipliers = {
  chargeSpeedBonus: COMBAT_FEEL_CONFIG.feverChargeSpeedBonus,
  ringRadiusBonus: COMBAT_FEEL_CONFIG.feverRingRadiusBonus,
  damageBonus: COMBAT_FEEL_CONFIG.feverDamageBonus,
  magnetMult: COMBAT_FEEL_CONFIG.feverMagnetMult,
  moveSpeedBonus: 0,
  recoveryReductionFrames: COMBAT_FEEL_CONFIG.feverRecoveryReductionFrames,
  autoGolden: true,
};

const MULT_FEVER_SPEED: CombatFeelMultipliers = {
  ...MULT_FEVER,
  moveSpeedBonus: COMBAT_FEEL_CONFIG.grazeSpeedBoostBonus,
};

export function createCombatFeelState(): CombatFeelState {
  return {
    grazeStreak: 0,
    grazeDecayTimerSec: 0,
    grazeThrottleFrames: 0,
    grazeSpeedTimerSec: 0,
    grazedThisCycle: false,
    totalGrazes: 0,
    feverGauge: 0,
    feverActive: false,
    feverTimerSec: 0,
    feverExtendedSec: 0,
    feverIdleGraceSec: 0,
    feverCount: 0,
    feverEndedShockwave: false,
    cascadeKills: 0,
    parryCooldownSec: 0,
    nextChargeCarryover: 0,
    totalParries: 0,
  };
}

export function resetCombatFeel(state: CombatFeelState): void {
  state.grazeStreak = 0;
  state.grazeDecayTimerSec = 0;
  state.grazeThrottleFrames = 0;
  state.grazeSpeedTimerSec = 0;
  state.grazedThisCycle = false;
  state.totalGrazes = 0;
  state.feverGauge = 0;
  state.feverActive = false;
  state.feverTimerSec = 0;
  state.feverExtendedSec = 0;
  state.feverIdleGraceSec = 0;
  state.feverCount = 0;
  state.feverEndedShockwave = false;
  state.cascadeKills = 0;
  state.parryCooldownSec = 0;
  state.nextChargeCarryover = 0;
  state.totalParries = 0;
}

function computeGrazeCharge(chargeRatio: number, sweetThreshold: number, charging: boolean): number {
  if (!charging) return chargeRatio;
  const jump = COMBAT_FEEL_CONFIG.grazeChargeJump;
  if (chargeRatio < sweetThreshold) {
    return Math.min(sweetThreshold, chargeRatio + jump);
  }
  const cap = COMBAT_FEEL_CONFIG.grazeChargeInsideSweetCap;
  return chargeRatio < cap ? Math.min(cap, chargeRatio + jump) : chargeRatio;
}

function applyGrazeReward(
  state: CombatFeelState,
  px: number,
  py: number,
  tx: number,
  ty: number,
  chargeRatio: number,
  sweetThreshold: number,
  charging: boolean,
): GrazeEventResult {
  const cfg = COMBAT_FEEL_CONFIG;
  state.grazeStreak += 1;
  state.totalGrazes += 1;
  state.grazeDecayTimerSec = cfg.grazeStreakWindowSec;
  state.grazedThisCycle = true;

  const mult = Math.min(cfg.grazeMaxScoreMult, 1 + Math.floor(state.grazeStreak / 4));
  const scoreGain = cfg.grazeBaseScore * mult;
  const nextChargeRatio = computeGrazeCharge(chargeRatio, sweetThreshold, charging);
  const milestone = state.grazeStreak % cfg.grazeMilestoneStep === 0;
  if (milestone) {
    state.grazeSpeedTimerSec = Math.max(state.grazeSpeedTimerSec, cfg.grazeSpeedBoostSec);
  }
  const playCue = state.grazeThrottleFrames <= 0;
  if (playCue) {
    state.grazeThrottleFrames = cfg.grazeAudioThrottleFrames;
  }
  const feverIgnited = addFever(state, cfg.grazeFeverGain);

  return {
    streak: state.grazeStreak,
    scoreGain,
    nextChargeRatio,
    bonusStones: milestone ? cfg.grazeMilestoneStones : 0,
    speedSparkTriggered: milestone,
    playCue,
    haptic: state.grazeStreak % cfg.grazeHapticStep === 0,
    feverIgnited,
    midX: (px + tx) * 0.5,
    midY: (py + ty) * 0.5,
  };
}

/** Evaluates bullet near-miss graze; returns null with zero allocation when outside band. */
export function evaluateBulletGraze(
  state: CombatFeelState,
  bullet: GrazableBullet,
  playerX: number,
  playerY: number,
  playerRadius: number,
  chargeRatio: number,
  sweetThreshold: number,
  charging = true,
): GrazeEventResult | null {
  if (bullet.grazed) return null;
  const dx = bullet.x - playerX;
  const dy = bullet.y - playerY;
  const hitR = Math.max(0, bullet.radius + playerRadius - 3);
  const outerR = hitR + COMBAT_FEEL_CONFIG.bulletGrazePad;
  const dSq = dx * dx + dy * dy;
  if (dSq < hitR * hitR || dSq > outerR * outerR) return null;
  bullet.grazed = true;
  return applyGrazeReward(
    state,
    playerX,
    playerY,
    bullet.x,
    bullet.y,
    chargeRatio,
    sweetThreshold,
    charging,
  );
}

/** Evaluates dashing enemy (`bolt`) near-miss graze; resets `dashGrazed` once dash ends. */
export function evaluateDashGraze(
  state: CombatFeelState,
  enemy: GrazableDashEnemy,
  playerX: number,
  playerY: number,
  playerRadius: number,
  chargeRatio: number,
  sweetThreshold: number,
  charging = true,
): GrazeEventResult | null {
  if (enemy.dashingFrames <= 0) {
    if (enemy.dashGrazed) enemy.dashGrazed = false;
    return null;
  }
  if (enemy.dashGrazed) return null;
  const dx = enemy.x - playerX;
  const dy = enemy.y - playerY;
  const contactR = Math.max(0, enemy.radius + playerRadius - 2);
  const outerR = contactR + COMBAT_FEEL_CONFIG.dashGrazePad;
  const dSq = dx * dx + dy * dy;
  if (dSq < contactR * contactR || dSq > outerR * outerR) return null;
  enemy.dashGrazed = true;
  return applyGrazeReward(
    state,
    playerX,
    playerY,
    enemy.x,
    enemy.y,
    chargeRatio,
    sweetThreshold,
    charging,
  );
}

export function consumeCycleGraze(state: CombatFeelState): boolean {
  const had = state.grazedThisCycle;
  state.grazedThisCycle = false;
  return had;
}

/** Adds Fever gauge; returns true on the exact tick `剑意狂潮` ignites. */
export function addFever(state: CombatFeelState, amount: number): boolean {
  if (amount <= 0 || state.feverActive) return false;
  const cfg = COMBAT_FEEL_CONFIG;
  state.feverIdleGraceSec = cfg.feverDecayGraceSec;
  state.feverGauge = Math.min(cfg.feverMax, state.feverGauge + amount);
  if (state.feverGauge >= cfg.feverMax) {
    state.feverActive = true;
    state.feverGauge = cfg.feverMax;
    state.feverTimerSec = cfg.feverDurationSec;
    state.feverExtendedSec = 0;
    state.feverCount += 1;
    state.feverEndedShockwave = false;
    return true;
  }
  return false;
}

/** Feeds Fever gauge on kill, or extends active Fever up to `+2.5s` cap. */
export function onFeverKill(state: CombatFeelState, chainDepth = 0): boolean {
  const cfg = COMBAT_FEEL_CONFIG;
  if (state.feverActive) {
    const room = cfg.feverMaxExtendSec - state.feverExtendedSec;
    if (room > 0) {
      const ext = Math.min(cfg.feverKillExtendSec, room);
      state.feverTimerSec += ext;
      state.feverExtendedSec += ext;
    }
    return false;
  }
  const gain =
    chainDepth >= 1
      ? FEVER_GAINS.chainKillBase +
        Math.min(FEVER_GAINS.chainKillDepthCap, chainDepth * FEVER_GAINS.chainKillDepthStep)
      : FEVER_GAINS.kill;
  return addFever(state, gain);
}

/** Penalizes Fever & graze streak on HP damage; shield absorbs lose 0. */
export function onFeverPlayerHit(state: CombatFeelState, absorbedByShield: boolean): void {
  if (absorbedByShield) return;
  state.grazeStreak = 0;
  state.grazeDecayTimerSec = 0;
  if (state.feverActive) {
    state.feverTimerSec = Math.max(0, state.feverTimerSec - COMBAT_FEEL_CONFIG.feverHitTimerLossSec);
  } else {
    state.feverGauge = Math.max(0, state.feverGauge - COMBAT_FEEL_CONFIG.feverHitGaugeLoss);
  }
}

/** Advances timers per fixed tick. Returns true (and sets `state.feverEndedShockwave`) when Fever ends. */
export function stepCombatFeel(state: CombatFeelState, dt: number, inSafeZone = false): boolean {
  state.feverEndedShockwave = false;
  if (state.grazeThrottleFrames > 0) state.grazeThrottleFrames -= 1;
  if (state.grazeSpeedTimerSec > 0) {
    state.grazeSpeedTimerSec = Math.max(0, state.grazeSpeedTimerSec - dt);
  }
  if (state.parryCooldownSec > 0) {
    state.parryCooldownSec = Math.max(0, state.parryCooldownSec - dt);
  }
  if (state.grazeStreak > 0) {
    state.grazeDecayTimerSec -= dt;
    if (state.grazeDecayTimerSec <= 0) {
      state.grazeStreak = 0;
      state.grazeDecayTimerSec = 0;
    }
  }

  if (state.feverActive) {
    state.feverTimerSec -= dt;
    if (state.feverTimerSec <= 0) {
      state.feverActive = false;
      state.feverTimerSec = 0;
      state.feverExtendedSec = 0;
      state.feverGauge = 0;
      state.feverIdleGraceSec = 0;
      state.feverEndedShockwave = true;
    }
  } else if (!inSafeZone && state.feverGauge > 0) {
    if (state.feverIdleGraceSec > 0) {
      state.feverIdleGraceSec = Math.max(0, state.feverIdleGraceSec - dt);
    } else {
      state.feverGauge = Math.max(0, state.feverGauge - COMBAT_FEEL_CONFIG.feverDecayPerSec * dt);
    }
  }
  return state.feverEndedShockwave;
}

export function getFeverRatio(state: CombatFeelState): number {
  const raw = state.feverActive
    ? state.feverTimerSec / COMBAT_FEEL_CONFIG.feverDurationSec
    : state.feverGauge / COMBAT_FEEL_CONFIG.feverMax;
  return raw < 0 ? 0 : raw > 1 ? 1 : raw;
}

export function getCombatFeelMultipliers(state: CombatFeelState): CombatFeelMultipliers {
  const hasSpeed = state.grazeSpeedTimerSec > 0;
  if (state.feverActive) return hasSpeed ? MULT_FEVER_SPEED : MULT_FEVER;
  return hasSpeed ? MULT_SPEED : MULT_NORMAL;
}

export function computeFeverRecoveryFrames(baseFrames: number, feverActive: boolean): number {
  if (!feverActive) return baseFrames;
  return Math.max(
    COMBAT_FEEL_CONFIG.feverMinRecoveryFrames,
    baseFrames - COMBAT_FEEL_CONFIG.feverRecoveryReductionFrames,
  );
}

/**
 * Scales burst hit-stop on big clears while returning EXACT `baseFrames`
 * when `killedCount < 3 && erasedBullets < 6` (preserves `engine.test.ts:203`).
 */
export function computeBurstHitStop(
  baseFrames: number,
  killedCount: number,
  erasedBullets: number,
): number {
  const bonus =
    killedCount >= 6 || erasedBullets >= 10
      ? 2
      : killedCount >= 3 || erasedBullets >= 6
        ? 1
        : 0;
  if (bonus === 0) return baseFrames;
  return Math.max(baseFrames, Math.min(COMBAT_FEEL_CONFIG.burstHitStopCap, baseFrames + bonus));
}

export function resetCascadeKills(state: CombatFeelState): void {
  state.cascadeKills = 0;
}

export function nextCascadeIndex(state: CombatFeelState): number {
  const idx = state.cascadeKills;
  state.cascadeKills = idx + 1;
  return idx;
}

/** Returns micro shake/hit-stop/haptic for domino chain pops; null below depth 3 (zero alloc). */
export function computeChainPopImpact(comboDepth: number): ChainPopImpact | null {
  if (comboDepth < COMBAT_FEEL_CONFIG.chainShakeMinDepth) return null;
  const shakeMag = Math.min(
    COMBAT_FEEL_CONFIG.chainShakeMax,
    Math.round((3 + comboDepth * 1.1) * 10) / 10,
  );
  if (comboDepth === 4) {
    return { shakeMag, hitStopFrames: 1, haptic: 'light' };
  }
  if (comboDepth >= 8 && comboDepth % 4 === 0) {
    return { shakeMag, hitStopFrames: 2, haptic: 'heavy' };
  }
  return { shakeMag, hitStopFrames: 0, haptic: null };
}

export function isCloseParryBullet(
  bulletX: number,
  bulletY: number,
  playerX: number,
  playerY: number,
  playerRadius: number,
): boolean {
  const dx = bulletX - playerX;
  const dy = bulletY - playerY;
  const r = playerRadius + COMBAT_FEEL_CONFIG.parryRangePad;
  return dx * dx + dy * dy <= r * r;
}

/** Evaluates manual close-range bullet erase Just-Parry (`刹那破弹`). */
export function evaluateJustParry(
  state: CombatFeelState,
  input: JustParryInput,
): JustParryResult | null {
  if (input.autoTriggered || input.closeErasedCount <= 0 || state.parryCooldownSec > 0) {
    return null;
  }
  const cfg = COMBAT_FEEL_CONFIG;
  state.parryCooldownSec = cfg.parryCooldownSec;
  state.nextChargeCarryover = Math.max(state.nextChargeCarryover, cfg.parryChargeCarryover);
  state.totalParries += 1;

  const feverGain = Math.min(
    FEVER_GAINS.parryBulletCap,
    input.closeErasedCount * FEVER_GAINS.parryBullet,
  );
  const feverIgnited = addFever(state, feverGain);
  const needleMult = input.hasBulletNeedle ? 1 + cfg.parryNeedleOwnedBonus : 1;

  return {
    reflectCount: Math.min(cfg.parryMaxReflect, input.closeErasedCount),
    needleDamage: Math.round(input.baseBlastDamage * cfg.parryBaseDmgMult * needleMult),
    recoveryFrames: Math.min(input.baseRecoveryFrames, cfg.parryRecoveryFrames),
    chargeCarryover: cfg.parryChargeCarryover,
    invulnFrames: cfg.parryInvulnFrames,
    hitStopFrames: cfg.parryHitStopFrames,
    bossStaggerScale: cfg.parryBossStaggerScale,
    feverGain,
    feverIgnited,
    color: cfg.parryNeedleColor,
  };
}

export function consumeChargeCarryover(state: CombatFeelState, defaultStartRatio = 0.04): number {
  const start = Math.max(defaultStartRatio, state.nextChargeCarryover);
  state.nextChargeCarryover = 0;
  return start;
}

export function isInsideManualSweetSpot(
  chargeRatio: number,
  sweetThreshold: number,
  sweetSpotEnd: number,
): boolean {
  return (
    chargeRatio >= sweetThreshold &&
    chargeRatio <= sweetSpotEnd + COMBAT_FEEL_CONFIG.sweetSpotCoyoteGrace
  );
}

/** Allows single-thumb drag-lift inside the golden sweet spot when >= 1 target/bullet is locked. */
export function shouldSnapDragLiftRelease(input: DragLiftSnapInput): boolean {
  return (
    input.charging &&
    !input.draggedFromButton &&
    input.pointerDragAccum >= COMBAT_FEEL_CONFIG.dragSnapMinAccum &&
    input.targetsInRing >= 1 &&
    isInsideManualSweetSpot(input.chargeRatio, input.sweetThreshold, input.sweetSpotEnd)
  );
}
