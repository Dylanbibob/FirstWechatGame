import { TRIBULATION_CONFIG, type EvolutionStage } from '../config/evolution';
import type { HeroId } from '../config/heroes';
import { FIXED_DT, FIXED_FPS, TUNING } from '../config/params';
import type { TribulationMode, TribulationStrike } from './types';

export type TribulationGrade = 'perfect' | 'spirit' | 'mortal';

export interface HeartDemonState {
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  heroId: HeroId;
  stage: EvolutionStage;
  chargeRatio: number;
  telegraphFrames: number;
  attackCooldownSec: number;
  facing: 1 | -1;
  hitFlashFrames: number;
  auraStyle: 'purple_flame';
  auraColor: string;
  auraSecondaryColor: string;
  telegraphAngle: number;
  dashingFrames: number;
  dashVx: number;
  dashVy: number;
  slowFrames: number;
}

export interface TribulationCompletionReward {
  grade: TribulationGrade;
  label: string;
  targetStage: EvolutionStage;
  elapsedSec: number;
  hitsTaken: number;
  clearAllBullets: boolean;
  healHp: number;
  grantShield: number;
  bonusSkillDrafts: number;
  bonusStones: number;
  invulnFrames: number;
}

export interface TribulationTrialState {
  mode: TribulationMode;
  active: boolean;
  targetStage: EvolutionStage;
  heroId: HeroId;
  currentStage: EvolutionStage;
  wave: number;
  altarX: number;
  altarY: number;
  altarRadius: number;
  altarHoldSec: number;
  elapsedSec: number;
  durationSec: number;
  remainingSec: number;
  retryCooldownSec: number;
  hitsTaken: number;
  volleyIndex: number;
  volleyScheduleSec: readonly number[];
  strikes: TribulationStrike[];
  heartDemon: HeartDemonState | null;
  completed: boolean;
  reward: TribulationCompletionReward | null;
  timedOut: boolean;
  nextStrikeId: number;
  tribulationBonus: number;
}

export interface TribulationPlayerContext {
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  shield: number;
  invulnFrames?: number;
  worldWidth?: number;
  worldHeight?: number;
  worldPadding?: number;
}

export interface TribulationSpawnedBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
}

export interface TribulationRecoilResult {
  hpAfter: number;
  shieldAfter: number;
  retryCooldownSec: number;
  knockbackVx: number;
  knockbackVy: number;
}

export interface TribulationTickEvents {
  trialStarted: boolean;
  volleysSpawned: number[];
  strikesSpawned: TribulationStrike[];
  strikesDetonated: TribulationStrike[];
  playerHitByLightning: boolean;
  playerHitByDemon: boolean;
  heartDemonTelegraphStarted: boolean;
  heartDemonAttacked: boolean;
  demonBulletsSpawned: TribulationSpawnedBullet[];
  timedOut: boolean;
  recoilResult: TribulationRecoilResult | null;
  cooldownExpired: boolean;
  completedReward: TribulationCompletionReward | null;
}

export interface DamageHeartDemonResult {
  hit: boolean;
  damageApplied: number;
  defeated: boolean;
  interruptedTelegraph: boolean;
  reward: TribulationCompletionReward | null;
}

export interface CreateTribulationTrialOptions {
  targetStage: EvolutionStage;
  heroId: HeroId;
  currentStage?: EvolutionStage;
  wave: number;
  altarX: number;
  altarY: number;
  altarRadius?: number;
  worldWidth?: number;
  worldHeight?: number;
  worldPadding?: number;
  startMode?: TribulationMode;
  tribulationBonus?: number;
}

const DEFAULT_WORLD_SIZE = 1120;
const DEMON_SPAWN_OFFSET = 138;
const DEMON_ENGAGE_DIST = 82;
const DEMON_BULLET_SPEED = 185;
const DEMON_DASH_FRAMES = 12;
const DEMON_DASH_SPEED_MULT = 2.45;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

function createEmptyEvents(): TribulationTickEvents {
  return {
    trialStarted: false,
    volleysSpawned: [],
    strikesSpawned: [],
    strikesDetonated: [],
    playerHitByLightning: false,
    playerHitByDemon: false,
    heartDemonTelegraphStarted: false,
    heartDemonAttacked: false,
    demonBulletsSpawned: [],
    timedOut: false,
    recoilResult: null,
    cooldownExpired: false,
    completedReward: null,
  };
}

/**
 * Deterministic Heart-Demon HP scaling based on target evolution stage and wave.
 */
export function computeHeartDemonMaxHp(
  targetStage: EvolutionStage,
  wave: number,
): number {
  const stageSteps = Math.max(0, targetStage - 2);
  const waveSteps = Math.max(0, wave - 1);
  return Math.round(
    TRIBULATION_CONFIG.heartDemonBaseHp +
      stageSteps * TRIBULATION_CONFIG.heartDemonHpPerStage +
      waveSteps * TRIBULATION_CONFIG.heartDemonHpPerWave,
  );
}

/**
 * Evaluates Scheme B1 deterministic completion tier.
 * Defeating the Heart Demon within 18s always succeeds with 0% RNG fail chance.
 */
export function evaluateTribulationGrade(
  hitsTaken: number,
  elapsedSec: number,
  tribulationBonus = 0,
): TribulationGrade {
  const perfectMaxSec =
    TRIBULATION_CONFIG.perfectMaxSec * (1 + Math.max(0, tribulationBonus) * 1.5);
  if (hitsTaken === 0 && elapsedSec < perfectMaxSec) {
    return 'perfect';
  }
  if (hitsTaken <= 1) {
    return 'spirit';
  }
  return 'mortal';
}

/**
 * Builds the graded reward payload for a cleared Heart-Demon trial.
 */
export function buildTribulationReward(
  grade: TribulationGrade,
  targetStage: EvolutionStage,
  elapsedSec: number,
  hitsTaken: number,
): TribulationCompletionReward {
  if (grade === 'perfect') {
    return {
      grade,
      label: '完美渡劫',
      targetStage,
      elapsedSec,
      hitsTaken,
      clearAllBullets: true,
      healHp: 1,
      grantShield: 1,
      bonusSkillDrafts: 1,
      bonusStones: 35,
      invulnFrames: 90,
    };
  }
  if (grade === 'spirit') {
    return {
      grade,
      label: '灵阶渡劫',
      targetStage,
      elapsedSec,
      hitsTaken,
      clearAllBullets: false,
      healHp: 0,
      grantShield: 1,
      bonusSkillDrafts: 0,
      bonusStones: 20,
      invulnFrames: 90,
    };
  }
  return {
    grade,
    label: '凡阶渡劫',
    targetStage,
    elapsedSec,
    hitsTaken,
    clearAllBullets: false,
    healHp: 0,
    grantShield: 0,
    bonusSkillDrafts: 0,
    bonusStones: 0,
    invulnFrames: 90,
  };
}

/**
 * Creates the Heart-Demon Elite (心魔化身) mirroring the current hero and form.
 */
export function createHeartDemon(opts: {
  x: number;
  y: number;
  heroId: HeroId;
  stage: EvolutionStage;
  targetStage: EvolutionStage;
  wave: number;
}): HeartDemonState {
  const maxHp = computeHeartDemonMaxHp(opts.targetStage, opts.wave);
  return {
    name: '心魔化身',
    x: opts.x,
    y: opts.y,
    vx: 0,
    vy: 0,
    radius: TRIBULATION_CONFIG.heartDemonRadius,
    hp: maxHp,
    maxHp,
    heroId: opts.heroId,
    stage: opts.stage,
    chargeRatio: 0,
    telegraphFrames: 0,
    attackCooldownSec: 1.4,
    facing: -1,
    hitFlashFrames: 0,
    auraStyle: 'purple_flame',
    auraColor: TRIBULATION_CONFIG.heartDemonAuraColor,
    auraSecondaryColor: TRIBULATION_CONFIG.heartDemonAuraSecondaryColor,
    telegraphAngle: 0,
    dashingFrames: 0,
    dashVx: 0,
    dashVy: 0,
    slowFrames: 0,
  };
}

function resolveDemonSpawnPoint(
  trial: TribulationTrialState,
  playerCtx: TribulationPlayerContext,
): { x: number; y: number } {
  const w = playerCtx.worldWidth ?? DEFAULT_WORLD_SIZE;
  const h = playerCtx.worldHeight ?? DEFAULT_WORLD_SIZE;
  const pad = (playerCtx.worldPadding ?? TUNING.arenaPadding) + TRIBULATION_CONFIG.heartDemonRadius + 8;

  const dx = trial.altarX - playerCtx.x;
  const dy = trial.altarY - playerCtx.y;
  const angle = Math.hypot(dx, dy) > 8 ? Math.atan2(dy, dx) : -Math.PI * 0.25;
  return {
    x: clamp(trial.altarX + Math.cos(angle) * DEMON_SPAWN_OFFSET, pad, w - pad),
    y: clamp(trial.altarY + Math.sin(angle) * DEMON_SPAWN_OFFSET, pad, h - pad),
  };
}

function activateTrial(
  trial: TribulationTrialState,
  playerCtx: TribulationPlayerContext,
): void {
  const spawn = resolveDemonSpawnPoint(trial, playerCtx);
  trial.mode = 'active';
  trial.active = true;
  trial.elapsedSec = 0;
  trial.remainingSec = trial.durationSec;
  trial.hitsTaken = 0;
  trial.volleyIndex = 0;
  trial.strikes = [];
  trial.completed = false;
  trial.reward = null;
  trial.timedOut = false;
  trial.heartDemon = createHeartDemon({
    x: spawn.x,
    y: spawn.y,
    heroId: trial.heroId,
    stage: trial.currentStage,
    targetStage: trial.targetStage,
    wave: trial.wave,
  });
}

/**
 * Initializes a Scheme B1 Deterministic Tribulation Trial (altar wait or immediate active).
 */
export function createTribulationTrial(
  opts: CreateTribulationTrialOptions,
): TribulationTrialState {
  const currentStage = (opts.currentStage ??
    Math.max(1, opts.targetStage - 1)) as EvolutionStage;
  const startMode = opts.startMode ?? 'altar_wait';
  const durationSec = TRIBULATION_CONFIG.durationSec;

  const trial: TribulationTrialState = {
    mode: startMode,
    active: startMode === 'active',
    targetStage: opts.targetStage,
    heroId: opts.heroId,
    currentStage,
    wave: Math.max(1, opts.wave),
    altarX: opts.altarX,
    altarY: opts.altarY,
    altarRadius: opts.altarRadius ?? TRIBULATION_CONFIG.altarRadius,
    altarHoldSec: 0,
    elapsedSec: 0,
    durationSec,
    remainingSec: durationSec,
    retryCooldownSec: startMode === 'cooldown' ? TRIBULATION_CONFIG.retryCooldownSec : 0,
    hitsTaken: 0,
    volleyIndex: 0,
    volleyScheduleSec: TRIBULATION_CONFIG.volleyScheduleSec,
    strikes: [],
    heartDemon: null,
    completed: false,
    reward: null,
    timedOut: false,
    nextStrikeId: 1,
    tribulationBonus: Math.max(0, opts.tribulationBonus ?? 0),
  };

  if (startMode === 'active') {
    const pad = (opts.worldPadding ?? TUNING.arenaPadding) + TRIBULATION_CONFIG.heartDemonRadius + 8;
    const w = opts.worldWidth ?? DEFAULT_WORLD_SIZE;
    const h = opts.worldHeight ?? DEFAULT_WORLD_SIZE;
    trial.heartDemon = createHeartDemon({
      x: clamp(opts.altarX + DEMON_SPAWN_OFFSET, pad, w - pad),
      y: clamp(opts.altarY, pad, h - pad),
      heroId: opts.heroId,
      stage: currentStage,
      targetStage: opts.targetStage,
      wave: trial.wave,
    });
  }

  return trial;
}

/**
 * Records an external hit taken by the player during an active trial (e.g., stray wave bullet).
 */
export function recordTribulationPlayerHit(trial: TribulationTrialState): void {
  if (!trial.active || trial.mode !== 'active' || trial.completed) return;
  trial.hitsTaken += 1;
}

function spawnLightningVolley(
  trial: TribulationTrialState,
  count: number,
  playerCtx: TribulationPlayerContext,
  rand: () => number,
  events: TribulationTickEvents,
): void {
  const w = playerCtx.worldWidth ?? DEFAULT_WORLD_SIZE;
  const h = playerCtx.worldHeight ?? DEFAULT_WORLD_SIZE;
  const pad = (playerCtx.worldPadding ?? TUNING.arenaPadding) + TRIBULATION_CONFIG.strikeRadius + 6;
  const baseAngle = rand() * Math.PI * 2;

  for (let i = 0; i < count; i++) {
    // First strike of each volley pressures near player; remaining fan around arena/altar
    const anchorX = i === 0 ? playerCtx.x : trial.altarX;
    const anchorY = i === 0 ? playerCtx.y : trial.altarY;
    const ang = baseAngle + (i / Math.max(1, count)) * Math.PI * 2 + (rand() - 0.5) * 0.4;
    const radiusOffset = i === 0 ? 18 + rand() * 34 : 58 + rand() * 115;

    const strike: TribulationStrike = {
      id: trial.nextStrikeId++,
      x: clamp(anchorX + Math.cos(ang) * radiusOffset, pad, w - pad),
      y: clamp(anchorY + Math.sin(ang) * radiusOffset, pad, h - pad),
      radius: TRIBULATION_CONFIG.strikeRadius,
      warnFrames: TRIBULATION_CONFIG.warnFrames,
      maxWarnFrames: TRIBULATION_CONFIG.warnFrames,
      flashFrames: 0,
    };
    trial.strikes.push(strike);
    events.strikesSpawned.push({ ...strike });
  }
}

function stepHeartDemon(
  demon: HeartDemonState,
  playerCtx: TribulationPlayerContext,
  dtSec: number,
  events: TribulationTickEvents,
  registerHit: () => boolean,
): void {
  if (demon.hitFlashFrames > 0) demon.hitFlashFrames = Math.max(0, demon.hitFlashFrames - 1);
  if (demon.slowFrames > 0) demon.slowFrames = Math.max(0, demon.slowFrames - 1);

  const dx = playerCtx.x - demon.x;
  const dy = playerCtx.y - demon.y;
  const d = Math.hypot(dx, dy) || 1;
  if (Math.abs(dx) > 2) {
    demon.facing = dx >= 0 ? 1 : -1;
  }

  const speedScale = demon.slowFrames > 0 ? 0.65 : 1;
  const w = playerCtx.worldWidth ?? DEFAULT_WORLD_SIZE;
  const h = playerCtx.worldHeight ?? DEFAULT_WORLD_SIZE;
  const pad = (playerCtx.worldPadding ?? TUNING.arenaPadding) + demon.radius + 4;

  if (demon.dashingFrames > 0) {
    demon.dashingFrames -= 1;
    demon.vx = demon.dashVx * speedScale;
    demon.vy = demon.dashVy * speedScale;
    demon.x = clamp(demon.x + demon.vx * dtSec, pad, w - pad);
    demon.y = clamp(demon.y + demon.vy * dtSec, pad, h - pad);

    if (
      dist(demon.x, demon.y, playerCtx.x, playerCtx.y) <= demon.radius + playerCtx.radius &&
      registerHit()
    ) {
      events.playerHitByDemon = true;
    }
    return;
  }

  if (demon.telegraphFrames > 0) {
    demon.telegraphFrames -= 1;
    demon.vx = 0;
    demon.vy = 0;
    const totalWarn = TRIBULATION_CONFIG.heartDemonTelegraphFrames;
    demon.chargeRatio = clamp(1 - demon.telegraphFrames / totalWarn, 0, 1);

    if (demon.telegraphFrames <= 0) {
      demon.chargeRatio = 0;
      demon.attackCooldownSec = TRIBULATION_CONFIG.heartDemonAttackCooldownSec;
      demon.dashingFrames = DEMON_DASH_FRAMES;
      const dashSpeed = TRIBULATION_CONFIG.heartDemonSpeed * DEMON_DASH_SPEED_MULT;
      demon.dashVx = Math.cos(demon.telegraphAngle) * dashSpeed;
      demon.dashVy = Math.sin(demon.telegraphAngle) * dashSpeed;
      events.heartDemonAttacked = true;

      // Mirror dark-qi fan volley (3 bolts)
      const spread = [-0.26, 0, 0.26];
      for (const offset of spread) {
        const ang = demon.telegraphAngle + offset;
        events.demonBulletsSpawned.push({
          x: demon.x + Math.cos(ang) * (demon.radius + 4),
          y: demon.y + Math.sin(ang) * (demon.radius + 4),
          vx: Math.cos(ang) * DEMON_BULLET_SPEED,
          vy: Math.sin(ang) * DEMON_BULLET_SPEED,
          radius: 6,
          color: TRIBULATION_CONFIG.heartDemonAuraColor,
        });
      }
    }
    return;
  }

  // Approach / orbit player cleanly
  const speed = TRIBULATION_CONFIG.heartDemonSpeed * speedScale;
  if (d > DEMON_ENGAGE_DIST) {
    demon.vx = (dx / d) * speed;
    demon.vy = (dy / d) * speed;
  } else {
    // Strafe perpendicular when close to keep pressure readable
    const strafeDir = demon.facing;
    demon.vx = (-dy / d) * speed * 0.72 * strafeDir;
    demon.vy = (dx / d) * speed * 0.72 * strafeDir;
  }
  demon.x = clamp(demon.x + demon.vx * dtSec, pad, w - pad);
  demon.y = clamp(demon.y + demon.vy * dtSec, pad, h - pad);

  demon.attackCooldownSec = Math.max(0, demon.attackCooldownSec - dtSec);
  if (demon.attackCooldownSec <= 0) {
    demon.telegraphFrames = TRIBULATION_CONFIG.heartDemonTelegraphFrames;
    demon.telegraphAngle = Math.atan2(dy, dx);
    demon.chargeRatio = 0.05;
    events.heartDemonTelegraphStarted = true;
  }

  if (
    dist(demon.x, demon.y, playerCtx.x, playerCtx.y) <= demon.radius + playerCtx.radius &&
    registerHit()
  ) {
    events.playerHitByDemon = true;
  }
}

function stepSingleFrame(
  trial: TribulationTrialState,
  playerCtx: TribulationPlayerContext,
  dtSec: number,
  rand: () => number,
  events: TribulationTickEvents,
  invulnState: { frames: number },
): void {
  if (trial.completed) return;

  if (trial.mode === 'cooldown') {
    trial.retryCooldownSec = Math.max(0, trial.retryCooldownSec - dtSec);
    if (trial.retryCooldownSec <= 1e-6) {
      trial.retryCooldownSec = 0;
      trial.mode = 'altar_wait';
      trial.active = false;
      trial.timedOut = false;
      trial.elapsedSec = 0;
      trial.remainingSec = trial.durationSec;
      trial.hitsTaken = 0;
      trial.volleyIndex = 0;
      trial.altarHoldSec = 0;
      trial.strikes = [];
      trial.heartDemon = null;
      events.cooldownExpired = true;
    }
    return;
  }

  if (trial.mode === 'altar_wait') {
    const inside = dist(playerCtx.x, playerCtx.y, trial.altarX, trial.altarY) <= trial.altarRadius;
    if (inside) {
      trial.altarHoldSec += dtSec;
      if (trial.altarHoldSec + 1e-6 >= TRIBULATION_CONFIG.altarActivateSec) {
        activateTrial(trial, playerCtx);
        events.trialStarted = true;
      }
    } else {
      trial.altarHoldSec = Math.max(0, trial.altarHoldSec - dtSec * 0.8);
    }
    return;
  }

  // Active B1 Trial
  trial.elapsedSec += dtSec;
  trial.remainingSec = Math.max(0, trial.durationSec - trial.elapsedSec);

  // Schedule 3 escalating lightning volleys (3 / 4 / 5 strikes)
  while (
    trial.volleyIndex < TRIBULATION_CONFIG.volleyCounts.length &&
    trial.elapsedSec + 1e-6 >= trial.volleyScheduleSec[trial.volleyIndex]
  ) {
    const idx = trial.volleyIndex;
    const count = TRIBULATION_CONFIG.volleyCounts[idx];
    trial.volleyIndex += 1;
    events.volleysSpawned.push(idx);
    spawnLightningVolley(trial, count, playerCtx, rand, events);
  }

  const registerHit = (): boolean => {
    if (invulnState.frames > 0) return false;
    trial.hitsTaken += 1;
    invulnState.frames = 60;
    return true;
  };

  // Step lightning strikes
  for (let i = trial.strikes.length - 1; i >= 0; i--) {
    const st = trial.strikes[i];
    if (st.flashFrames > 0) {
      st.flashFrames -= 1;
      if (st.flashFrames <= 0) {
        trial.strikes.splice(i, 1);
      }
      continue;
    }
    st.warnFrames -= 1;
    if (st.warnFrames <= 0) {
      st.flashFrames = TRIBULATION_CONFIG.flashFrames;
      events.strikesDetonated.push({ ...st });
      if (
        dist(playerCtx.x, playerCtx.y, st.x, st.y) <=
          st.radius + playerCtx.radius * 0.5 &&
        registerHit()
      ) {
        events.playerHitByLightning = true;
      }
    }
  }

  // Step Heart-Demon Elite
  if (trial.heartDemon && trial.heartDemon.hp > 0) {
    stepHeartDemon(trial.heartDemon, playerCtx, dtSec, events, registerHit);
  }

  if (invulnState.frames > 0) {
    invulnState.frames = Math.max(0, invulnState.frames - 1);
  }

  // Timeout check (18s elapsed with Heart Demon still alive -> non-lethal recoil + 10s cooldown)
  if (
    trial.elapsedSec + 1e-6 >= trial.durationSec &&
    trial.heartDemon &&
    trial.heartDemon.hp > 0 &&
    !trial.completed
  ) {
    const shieldAfter = playerCtx.shield > 0 ? playerCtx.shield - 1 : 0;
    const hpAfter =
      playerCtx.shield > 0
        ? Math.max(1, playerCtx.hp)
        : Math.max(1, playerCtx.hp - 1);

    const kx = playerCtx.x - trial.altarX;
    const ky = playerCtx.y - trial.altarY;
    const kd = Math.hypot(kx, ky) || 1;

    trial.timedOut = true;
    trial.active = false;
    trial.mode = 'cooldown';
    trial.retryCooldownSec = TRIBULATION_CONFIG.retryCooldownSec;
    trial.strikes = [];
    trial.heartDemon = null;
    trial.altarHoldSec = 0;

    events.timedOut = true;
    events.recoilResult = {
      hpAfter,
      shieldAfter,
      retryCooldownSec: trial.retryCooldownSec,
      knockbackVx: (kx / kd) * 38,
      knockbackVy: (ky / kd) * 38,
    };
  }
}

/**
 * Advances the Scheme B1 tribulation trial simulation deterministically.
 * Sub-steps large dtSec increments at 60Hz so volley timings and 54F telegraphs remain exact.
 */
export function tickTribulationTrial(
  trial: TribulationTrialState,
  playerCtx: TribulationPlayerContext,
  dtSec: number,
  rand: () => number = Math.random,
): TribulationTickEvents {
  const events = createEmptyEvents();
  if (dtSec <= 0 || trial.completed) return events;

  const invulnState = { frames: Math.max(0, playerCtx.invulnFrames ?? 0) };
  if (dtSec <= FIXED_DT + 1e-6) {
    stepSingleFrame(trial, playerCtx, dtSec, rand, events, invulnState);
    return events;
  }

  const totalFrames = Math.max(1, Math.round(dtSec * FIXED_FPS));
  const stepDt = dtSec / totalFrames;
  const startMode = trial.mode;
  for (let i = 0; i < totalFrames; i++) {
    stepSingleFrame(trial, playerCtx, stepDt, rand, events, invulnState);
    // Stop advancing if a state boundary (timeout -> cooldown or cooldown -> altar_wait) fired
    if (events.timedOut || events.cooldownExpired) break;
    if (startMode === 'altar_wait' && trial.mode === 'active' && events.trialStarted) {
      // Allow remaining frames of this call to run inside active mode naturally
    }
  }

  return events;
}

/**
 * Applies player burst damage to the Heart-Demon Elite.
 * Defeating it within the 18s trial grants 100% deterministic ascension (zero RNG fail rolls).
 */
export function damageHeartDemon(
  trial: TribulationTrialState,
  dmg: number,
  isGolden: boolean,
): DamageHeartDemonResult {
  const demon = trial.heartDemon;
  if (!trial.active || trial.mode !== 'active' || !demon || trial.completed) {
    return {
      hit: false,
      damageApplied: 0,
      defeated: false,
      interruptedTelegraph: false,
      reward: null,
    };
  }

  const baseDmg = Math.max(0, dmg);
  if (baseDmg <= 0) {
    return {
      hit: false,
      damageApplied: 0,
      defeated: false,
      interruptedTelegraph: false,
      reward: null,
    };
  }
  const damageApplied = Math.round(baseDmg * (1 + Math.max(0, trial.tribulationBonus ?? 0)));

  demon.hp = Math.max(0, demon.hp - damageApplied);
  demon.hitFlashFrames = isGolden ? 8 : 5;

  let interruptedTelegraph = false;
  if (isGolden && demon.telegraphFrames > 0) {
    demon.telegraphFrames = 0;
    demon.chargeRatio = 0;
    demon.attackCooldownSec = Math.max(demon.attackCooldownSec, 1.2);
    interruptedTelegraph = true;
  }

  if (demon.hp <= 0) {
    const grade = evaluateTribulationGrade(
      trial.hitsTaken,
      trial.elapsedSec,
      trial.tribulationBonus,
    );
    const reward = buildTribulationReward(
      grade,
      trial.targetStage,
      trial.elapsedSec,
      trial.hitsTaken,
    );
    trial.completed = true;
    trial.active = false;
    trial.timedOut = false;
    trial.strikes = [];
    trial.reward = reward;
    return {
      hit: true,
      damageApplied,
      defeated: true,
      interruptedTelegraph,
      reward,
    };
  }

  return {
    hit: true,
    damageApplied,
    defeated: false,
    interruptedTelegraph,
    reward: null,
  };
}
