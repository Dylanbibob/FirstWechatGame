import { WORLD_CONFIG } from '../config/biomes';
import { BOSS_MAP, type BossDef, type BossId } from '../config/bosses';
import { BOSS_CONFIG, FIXED_DT, type EnemyArchetypeId } from '../config/params';
import type { BossState } from './types';

export interface CurseLanternTotem {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  radius: number;
  hitFlashFrames: number;
}

export type DiveChargePhase = 'idle' | 'telegraph' | 'dashing' | 'recover' | 'stunned';

export interface DiveChargeState {
  phase: DiveChargePhase;
  step: number;
  totalSteps: number;
  dirX: number;
  dirY: number;
  speed: number;
  phaseFrames: number;
  stunFrames: number;
}

export interface LightningGridState {
  active: boolean;
  warnFrames: number;
  maxWarnFrames: number;
  flashFrames: number;
  cols: number;
  rows: number;
  safeParity: 0 | 1;
  cellWidth: number;
  cellHeight: number;
}

export type PolarityPhase = 'yin' | 'yang';

export interface YinYangPolarityState {
  active: boolean;
  phase: PolarityPhase;
  hp: number;
  maxHp: number;
  broken: boolean;
  switchTimerFrames: number;
}

export interface TidalPushState {
  active: boolean;
  warnFrames: number;
  activeFrames: number;
  dirX: number;
  dirY: number;
  force: number;
}

export interface VortexPullState {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  pullStrength: number;
  remainingFrames: number;
}

export interface TentacleConeState {
  active: boolean;
  warnFrames: number;
  angle: number;
  halfArcRad: number;
  range: number;
}

export interface BossLavaPool {
  id: number;
  x: number;
  y: number;
  radius: number;
  lifeFrames: number;
  maxLifeFrames: number;
  tickCooldownFrames: number;
}

export interface BossEncounterRuntime {
  bossId: BossId;
  def: BossDef;
  elapsedSec: number;
  nextSubId: number;
  /** 青铜镇墓尊: 3 orbiting shield angles in radians */
  shieldAngles: number[];
  shieldArcHalfRad: number;
  /** 青铜镇墓尊: 2 linked curse-lantern totems */
  totems: CurseLanternTotem[];
  totemsReSummonedPhase2: boolean;
  /** 焚天熔岩龙: 3-step telegraphed dive state */
  dive: DiveChargeState;
  lavaPools: BossLavaPool[];
  /** 太虚劫雷尊: checkerboard lightning grid + yin/yang barrier */
  lightningGrid: LightningGridState;
  polarity: YinYangPolarityState;
  /** 归墟海皇: tidal push, abyssal vortex pull, tentacle cone slam */
  tidalPush: TidalPushState;
  vortex: VortexPullState;
  tentacleCone: TentacleConeState;
}

export interface BossSpawnBulletEvent {
  x: number;
  y: number;
  angle: number;
  speed: number;
  radius: number;
  color: string;
}

export interface BossSpawnHazardEvent {
  x: number;
  y: number;
  radius: number;
  warnFrames: number;
  kind: 'lava' | 'lightning_cell' | 'tentacle' | 'dark_rune';
}

export interface BossSpawnMinionEvent {
  archetype: EnemyArchetypeId;
  x: number;
  y: number;
}

export interface BossCalloutEvent {
  text: string;
  color: string;
}

export interface BossStepResult {
  bullets: BossSpawnBulletEvent[];
  hazards: BossSpawnHazardEvent[];
  minions: BossSpawnMinionEvent[];
  pushVelocity: { vx: number; vy: number };
  directPlayerHit: boolean;
  callout: BossCalloutEvent | null;
  staggerDelta: number;
  selfStunFrames: number;
  shockwave: { x: number; y: number; radius: number; color: string } | null;
  shakeIntensity: number;
}

export interface BossStepContext {
  boss: BossState;
  runtime: BossEncounterRuntime;
  playerX: number;
  playerY: number;
  playerRadius: number;
  worldWidth: number;
  worldHeight: number;
  worldPadding?: number;
  simTimeSec: number;
  enemyCount: number;
  dt?: number;
  rand?: () => number;
  /** Sea biome shelter check: true if player (px,py) is behind cover relative to boss (bx,by). */
  isSheltered?: (px: number, py: number, bx: number, by: number) => boolean;
  /** Volcano biome obsidian pillar collision check: true if boss dive collides with a pillar. */
  hitsObsidianPillar?: (bx: number, by: number, radius: number) => boolean;
}

export interface BossDamageFilterOptions {
  attackPolarity?: PolarityPhase;
  bypassShield?: boolean;
}

export interface BossDamageFilterResult {
  finalDamage: number;
  blocked: boolean;
  blockReason: 'bronze_shield' | 'yin_yang_barrier' | null;
  barrierShattered: boolean;
  staggerBonus: number;
  callout: string | null;
}

export interface TotemDamageResult {
  hit: boolean;
  destroyed: boolean;
  staggerDelta: number;
  exposeWeakFrames: number;
  remainingTotems: number;
  callout: string | null;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function normalizeAngle(rad: number): number {
  return Math.atan2(Math.sin(rad), Math.cos(rad));
}

function pointToSegmentDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

function createEmptyResult(): BossStepResult {
  return {
    bullets: [],
    hazards: [],
    minions: [],
    pushVelocity: { vx: 0, vy: 0 },
    directPlayerHit: false,
    callout: null,
    staggerDelta: 0,
    selfStunFrames: 0,
    shockwave: null,
    shakeIntensity: 0,
  };
}

function createCryptTotems(
  boss: BossState,
  worldWidth: number,
  worldHeight: number,
  startId: number,
): CurseLanternTotem[] {
  const pad = WORLD_CONFIG.padding + 44;
  const maxHp = Math.max(85, Math.round(boss.maxHp * 0.12));
  const offsets = [-190, 190];
  return offsets.map((dx, idx) => ({
    id: startId + idx,
    x: clamp(boss.x + dx, pad, Math.max(pad, worldWidth - pad)),
    y: clamp(boss.y + 84, pad, Math.max(pad, worldHeight - pad)),
    hp: maxHp,
    maxHp,
    radius: 22,
    hitFlashFrames: 0,
  }));
}

export function createBossEncounterRuntime(
  bossId: BossId,
  boss: BossState,
  worldWidth: number = WORLD_CONFIG.width,
  worldHeight: number = WORLD_CONFIG.height,
): BossEncounterRuntime {
  const def = BOSS_MAP[bossId];
  const shieldAngles =
    bossId === 'boss_zhenmu' ? [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3] : [];
  const totems =
    bossId === 'boss_zhenmu' ? createCryptTotems(boss, worldWidth, worldHeight, 1) : [];
  const polarityMaxHp = Math.max(90, Math.round(boss.maxHp * 0.14));
  const cols = 6;
  const rows = 7;

  return {
    bossId,
    def,
    elapsedSec: 0,
    nextSubId: 10,
    shieldAngles,
    shieldArcHalfRad: 0.42,
    totems,
    totemsReSummonedPhase2: false,
    dive: {
      phase: 'idle',
      step: 0,
      totalSteps: 3,
      dirX: 0,
      dirY: 1,
      speed: 540,
      phaseFrames: 0,
      stunFrames: 0,
    },
    lavaPools: [],
    lightningGrid: {
      active: false,
      warnFrames: 0,
      maxWarnFrames: 72,
      flashFrames: 0,
      cols,
      rows,
      safeParity: 0,
      cellWidth: worldWidth / cols,
      cellHeight: worldHeight / rows,
    },
    polarity: {
      active: bossId === 'boss_jielei',
      phase: 'yin',
      hp: polarityMaxHp,
      maxHp: polarityMaxHp,
      broken: false,
      switchTimerFrames: 240,
    },
    tidalPush: {
      active: false,
      warnFrames: 0,
      activeFrames: 0,
      dirX: 0,
      dirY: 1,
      force: 260,
    },
    vortex: {
      active: false,
      x: boss.x,
      y: boss.y,
      radius: 360,
      pullStrength: 175,
      remainingFrames: 0,
    },
    tentacleCone: {
      active: false,
      warnFrames: 0,
      angle: Math.PI / 2,
      halfArcRad: 0.48,
      range: 340,
    },
  };
}

/**
 * Pure cell-safety query for 太虚劫雷尊's checkerboard lightning grid.
 * Alternating (col + row) % 2 === safeParity cells are safe; opposite parity cells strike!
 */
export function isCellSafeInLightningGrid(
  grid: LightningGridState,
  x: number,
  y: number,
): boolean {
  const col = clamp(Math.floor(x / Math.max(1, grid.cellWidth)), 0, Math.max(0, grid.cols - 1));
  const row = clamp(Math.floor(y / Math.max(1, grid.cellHeight)), 0, Math.max(0, grid.rows - 1));
  return ((col + row) & 1) === grid.safeParity;
}

export function isPointInTentacleCone(
  cone: TentacleConeState,
  bossX: number,
  bossY: number,
  px: number,
  py: number,
  playerRadius: number,
): boolean {
  const d = Math.hypot(px - bossX, py - bossY);
  if (d > cone.range + playerRadius) return false;
  if (d <= playerRadius) return true;
  const ang = Math.atan2(py - bossY, px - bossX);
  return Math.abs(normalizeAngle(ang - cone.angle)) <= cone.halfArcRad;
}

/**
 * Filters incoming player damage against Boss-specific defensive kits:
 * - 青铜镇墓尊: 3 orbiting bronze shields block frontal hits within shield arcs (bypassed during weakFrames).
 * - 太虚劫雷尊: yin/yang barrier blocks standard hits until shattered by golden burst or opposite-phase strike.
 */
export function computeDamageToBoss(
  runtime: BossEncounterRuntime,
  boss: BossState,
  attackerX: number,
  attackerY: number,
  baseDamage: number,
  isGolden: boolean,
  opts?: BossDamageFilterOptions,
): BossDamageFilterResult {
  if (!boss.active || baseDamage <= 0) {
    return {
      finalDamage: 0,
      blocked: false,
      blockReason: null,
      barrierShattered: false,
      staggerBonus: 0,
      callout: null,
    };
  }

  let barrierShattered = false;
  let staggerBonus = 0;
  let callout: string | null = null;

  // 1. 青铜镇墓尊: 3 orbiting bronze shields angled arc check
  if (
    runtime.bossId === 'boss_zhenmu' &&
    boss.weakFrames <= 0 &&
    !opts?.bypassShield &&
    runtime.shieldAngles.length > 0
  ) {
    const distToCenter = Math.hypot(attackerX - boss.x, attackerY - boss.y);
    if (distToCenter > 1) {
      const attackAngle = Math.atan2(attackerY - boss.y, attackerX - boss.x);
      const hitShield = runtime.shieldAngles.some(
        (shieldAng) =>
          Math.abs(normalizeAngle(attackAngle - shieldAng)) <= runtime.shieldArcHalfRad,
      );
      if (hitShield) {
        return {
          finalDamage: 0,
          blocked: true,
          blockReason: 'bronze_shield',
          barrierShattered: false,
          staggerBonus: 0,
          callout: '青铜旋盾挡格!',
        };
      }
    }
  }

  const weakMult = boss.weakFrames > 0 ? BOSS_CONFIG.weakDamageMult : BOSS_CONFIG.nonWeakDamageMult;
  const maxSingleHit = Math.max(45, Math.round(boss.maxHp * BOSS_CONFIG.maxSingleHitRatio));
  const rawDmg = Math.max(1, Math.min(Math.round(baseDamage * weakMult), maxSingleHit));

  // 2. 太虚劫雷尊: yin/yang polarity barrier check
  if (
    runtime.bossId === 'boss_jielei' &&
    runtime.polarity.active &&
    !runtime.polarity.broken &&
    boss.weakFrames <= 0
  ) {
    const oppositeStrike =
      opts?.attackPolarity !== undefined && opts.attackPolarity !== runtime.polarity.phase;
    if (isGolden || oppositeStrike) {
      runtime.polarity.hp = 0;
      runtime.polarity.broken = true;
      runtime.polarity.switchTimerFrames = 360;
      barrierShattered = true;
      staggerBonus = 45;
      boss.stagger += staggerBonus;
      callout = isGolden ? '天人合一 · 阴阳破盾!' : '阴阳相克 · 雷盾崩碎!';
    } else {
      runtime.polarity.hp = Math.max(0, runtime.polarity.hp - Math.round(baseDamage * 0.2));
      const chipDamage = Math.max(1, Math.round(rawDmg * 0.25));
      if (runtime.polarity.hp <= 0) {
        runtime.polarity.broken = true;
        runtime.polarity.switchTimerFrames = 360;
        barrierShattered = true;
        staggerBonus = 45;
        boss.stagger += staggerBonus;
        callout = '灵力磨碎 · 阴阳雷盾破!';
      } else {
        callout =
          runtime.polarity.phase === 'yin'
            ? '阴极减伤 · 满月或阳击破盾!'
            : '阳极减伤 · 满月或阴击破盾!';
      }
      return {
        finalDamage: chipDamage,
        blocked: false,
        blockReason: null,
        barrierShattered,
        staggerBonus,
        callout,
      };
    }
  }

  return {
    finalDamage: rawDmg,
    blocked: false,
    blockReason: null,
    barrierShattered,
    staggerBonus,
    callout,
  };
}

/**
 * Damages one of 青铜镇墓尊's linked curse-lantern totems.
 * Destroying a totem inflicts heavy stagger and exposes an immediate weak opening.
 */
export function damageBossTotem(
  runtime: BossEncounterRuntime,
  boss: BossState,
  totemId: number,
  rawDamage: number,
  isGolden: boolean,
): TotemDamageResult {
  const idx = runtime.totems.findIndex((t) => t.id === totemId);
  if (idx === -1 || rawDamage <= 0) {
    return {
      hit: false,
      destroyed: false,
      staggerDelta: 0,
      exposeWeakFrames: 0,
      remainingTotems: runtime.totems.length,
      callout: null,
    };
  }

  const totem = runtime.totems[idx];
  const dmg = Math.max(1, Math.round(rawDamage * (isGolden ? 1.5 : 1.0)));
  totem.hp = Math.max(0, totem.hp - dmg);
  totem.hitFlashFrames = 6;

  if (totem.hp <= 0) {
    runtime.totems.splice(idx, 1);
    const staggerDelta = Math.max(55, Math.round(boss.maxStagger * 0.55));
    const exposeWeakFrames = 120;
    boss.stagger += staggerDelta;
    boss.weakFrames = Math.max(boss.weakFrames, exposeWeakFrames);
    return {
      hit: true,
      destroyed: true,
      staggerDelta,
      exposeWeakFrames,
      remainingTotems: runtime.totems.length,
      callout:
        runtime.totems.length === 0
          ? '双灯尽毁 · 镇墓尊破绽大开!'
          : '咒灯碎裂 · 重挫镇墓尊!',
    };
  }

  return {
    hit: true,
    destroyed: false,
    staggerDelta: 0,
    exposeWeakFrames: 0,
    remainingTotems: runtime.totems.length,
    callout: null,
  };
}

function updateStandardTracking(
  boss: BossState,
  playerX: number,
  playerY: number,
  worldWidth: number,
  worldHeight: number,
  worldPadding: number,
  simTimeSec: number,
  speedScale = 0.038,
): void {
  const bossPad = worldPadding + boss.radius + 20;
  const anchorX = clamp(
    playerX + Math.sin(simTimeSec * 0.85) * 115,
    bossPad,
    Math.max(bossPad, worldWidth - bossPad),
  );
  const anchorY = clamp(
    playerY - 175 + Math.cos(simTimeSec * 1.25) * 32,
    bossPad,
    Math.max(bossPad, worldHeight - bossPad),
  );
  boss.targetX = anchorX;
  boss.targetY = anchorY;
  boss.x += (boss.targetX - boss.x) * speedScale;
  boss.y += (boss.targetY - boss.y) * speedScale;
}

function stepLingeringLavaPools(
  runtime: BossEncounterRuntime,
  playerX: number,
  playerY: number,
  playerRadius: number,
  res: BossStepResult,
): void {
  for (let i = runtime.lavaPools.length - 1; i >= 0; i--) {
    const pool = runtime.lavaPools[i];
    pool.lifeFrames -= 1;
    if (pool.tickCooldownFrames > 0) pool.tickCooldownFrames -= 1;
    if (Math.hypot(playerX - pool.x, playerY - pool.y) <= pool.radius + playerRadius) {
      if (pool.tickCooldownFrames <= 0) {
        pool.tickCooldownFrames = 30;
        res.directPlayerHit = true;
      }
    }
    if (pool.lifeFrames <= 0) {
      runtime.lavaPools.splice(i, 1);
    }
  }
}

function stepLightningGrid(
  runtime: BossEncounterRuntime,
  playerX: number,
  playerY: number,
  res: BossStepResult,
): void {
  const grid = runtime.lightningGrid;
  if (!grid.active) return;

  if (grid.warnFrames > 0) {
    grid.warnFrames -= 1;
    if (grid.warnFrames === 0) {
      grid.flashFrames = 14;
      res.shakeIntensity = Math.max(res.shakeIntensity, 10);
      if (!isCellSafeInLightningGrid(grid, playerX, playerY)) {
        res.directPlayerHit = true;
      }
    }
    return;
  }

  if (grid.flashFrames > 0) {
    grid.flashFrames -= 1;
    if (grid.flashFrames === 0) {
      grid.active = false;
    }
  }
}

function spawnLavaPool(
  runtime: BossEncounterRuntime,
  x: number,
  y: number,
  worldWidth: number,
  worldHeight: number,
  worldPadding: number,
  radius = 48,
): void {
  const pad = worldPadding + radius;
  const clampedX = clamp(x, pad, Math.max(pad, worldWidth - pad));
  const clampedY = clamp(y, pad, Math.max(pad, worldHeight - pad));
  if (runtime.lavaPools.length >= 6) {
    runtime.lavaPools.shift();
  }
  runtime.lavaPools.push({
    id: runtime.nextSubId++,
    x: clampedX,
    y: clampedY,
    radius,
    lifeFrames: 240,
    maxLifeFrames: 240,
    tickCooldownFrames: 12,
  });
}

function stepXuanming(ctx: BossStepContext, res: BossStepResult, dt: number): void {
  const { boss, playerX, playerY, playerRadius, worldWidth, worldHeight, simTimeSec, enemyCount } =
    ctx;
  const pad = ctx.worldPadding ?? WORLD_CONFIG.padding;
  updateStandardTracking(boss, playerX, playerY, worldWidth, worldHeight, pad, simTimeSec);

  if (boss.beamTelegraphFrames > 0) {
    boss.beamTelegraphFrames -= 1;
    if (boss.beamTelegraphFrames === 0) {
      boss.beamActiveFrames = boss.phase2 ? 30 : 24;
      res.shakeIntensity = Math.max(res.shakeIntensity, 6);
    }
    return;
  }

  if (boss.beamActiveFrames > 0) {
    boss.beamActiveFrames -= 1;
    boss.beamAngle += boss.phase2 ? 0.032 : 0.018;
    const bx2 = boss.x + Math.cos(boss.beamAngle) * 700;
    const by2 = boss.y + Math.sin(boss.beamAngle) * 700;
    if (pointToSegmentDist(playerX, playerY, boss.x, boss.y, bx2, by2) < playerRadius + 9) {
      res.directPlayerHit = true;
    }
    return;
  }

  boss.patternTimer -= dt;
  if (boss.patternTimer <= 0) {
    const pIdx = boss.patternIndex % 3;
    boss.patternIndex += 1;

    if (pIdx === 0) {
      const baseA = Math.atan2(playerY - boss.y, playerX - boss.x);
      const count = boss.phase2 ? 14 : 10;
      for (let k = 0; k < count; k++) {
        const ang = baseA + (k / count) * Math.PI * 2;
        const spd = boss.phase2 ? (k % 2 === 0 ? 135 : 185) : 145;
        res.bullets.push({ x: boss.x, y: boss.y, angle: ang, speed: spd, radius: 6, color: '#eb6ad2' });
      }
      boss.castPoseFrames = 24;
      boss.patternTimer = boss.phase2 ? 1.25 : 1.65;
    } else if (pIdx === 1) {
      boss.beamAngle = Math.atan2(playerY - boss.y, playerX - boss.x) - 0.22;
      boss.beamTelegraphFrames = 54;
      boss.patternTimer = boss.phase2 ? 1.55 : 2.0;
      res.callout = { text: ctx.runtime.def.callouts.signature, color: '#eb6ad2' };
    } else {
      if (enemyCount < 7) {
        res.minions.push({
          archetype: boss.phase2 ? 'iron' : 'moth',
          x: boss.x - 46,
          y: boss.y + 32,
        });
        res.minions.push({ archetype: 'wisp', x: boss.x + 46, y: boss.y + 32 });
      }
      boss.castPoseFrames = 24;
      boss.patternTimer = boss.phase2 ? 1.45 : 1.8;
    }
  }
}

function stepHaihuang(ctx: BossStepContext, res: BossStepResult, dt: number): void {
  const { boss, runtime, playerX, playerY, playerRadius, worldWidth, worldHeight, simTimeSec } = ctx;
  const pad = ctx.worldPadding ?? WORLD_CONFIG.padding;
  updateStandardTracking(boss, playerX, playerY, worldWidth, worldHeight, pad, simTimeSec, 0.032);

  // Active tidal push
  if (runtime.tidalPush.active) {
    if (runtime.tidalPush.warnFrames > 0) {
      runtime.tidalPush.warnFrames -= 1;
      if (runtime.tidalPush.warnFrames === 0) {
        runtime.tidalPush.activeFrames = 54;
        res.shakeIntensity = Math.max(res.shakeIntensity, 8);
        res.shockwave = { x: boss.x, y: boss.y, radius: 160, color: '#6ce6c1' };
      }
    } else if (runtime.tidalPush.activeFrames > 0) {
      runtime.tidalPush.activeFrames -= 1;
      const sheltered = ctx.isSheltered?.(playerX, playerY, boss.x, boss.y) ?? false;
      if (!sheltered) {
        res.pushVelocity.vx += runtime.tidalPush.dirX * runtime.tidalPush.force;
        res.pushVelocity.vy += runtime.tidalPush.dirY * runtime.tidalPush.force;
      }
      if (runtime.tidalPush.activeFrames === 0) {
        runtime.tidalPush.active = false;
      }
    } else {
      runtime.tidalPush.active = false;
    }
  }

  // Active abyssal vortex pull
  if (runtime.vortex.active) {
    runtime.vortex.remainingFrames -= 1;
    const dx = runtime.vortex.x - playerX;
    const dy = runtime.vortex.y - playerY;
    const distToVortex = Math.hypot(dx, dy);
    if (distToVortex > 4 && distToVortex <= runtime.vortex.radius) {
      const strength = runtime.vortex.pullStrength * (1 - (distToVortex / runtime.vortex.radius) * 0.35);
      res.pushVelocity.vx += (dx / distToVortex) * strength;
      res.pushVelocity.vy += (dy / distToVortex) * strength;
    }
    if (runtime.vortex.remainingFrames <= 0) {
      runtime.vortex.active = false;
    }
  }

  // Active tentacle cone slam
  if (runtime.tentacleCone.active) {
    runtime.tentacleCone.warnFrames -= 1;
    if (runtime.tentacleCone.warnFrames <= 0) {
      runtime.tentacleCone.active = false;
      res.shakeIntensity = Math.max(res.shakeIntensity, 9);
      res.shockwave = {
        x: boss.x + Math.cos(runtime.tentacleCone.angle) * 110,
        y: boss.y + Math.sin(runtime.tentacleCone.angle) * 110,
        radius: 135,
        color: '#6ce6c1',
      };
      if (
        isPointInTentacleCone(
          runtime.tentacleCone,
          boss.x,
          boss.y,
          playerX,
          playerY,
          playerRadius,
        )
      ) {
        res.directPlayerHit = true;
      }
    }
    return;
  }

  boss.patternTimer -= dt;
  if (boss.patternTimer <= 0) {
    const pIdx = boss.patternIndex % 3;
    boss.patternIndex += 1;

    if (pIdx === 0) {
      // Tidal push across arena away from boss
      const ang = Math.atan2(playerY - boss.y, playerX - boss.x);
      runtime.tidalPush.active = true;
      runtime.tidalPush.warnFrames = 36;
      runtime.tidalPush.activeFrames = 0;
      runtime.tidalPush.dirX = Math.cos(ang);
      runtime.tidalPush.dirY = Math.sin(ang);
      runtime.tidalPush.force = boss.phase2 ? 310 : 260;
      const count = boss.phase2 ? 9 : 6;
      for (let k = 0; k < count; k++) {
        const spread = (k - (count - 1) / 2) * 0.16;
        res.bullets.push({
          x: boss.x,
          y: boss.y,
          angle: ang + spread,
          speed: 155,
          radius: 7,
          color: '#5cb8e6',
        });
      }
      boss.castPoseFrames = 24;
      boss.patternTimer = 2.1;
      res.callout = { text: runtime.def.callouts.signature, color: '#6ce6c1' };
    } else if (pIdx === 1) {
      // Abyssal vortex pull centered slightly ahead of boss
      const ang = Math.atan2(playerY - boss.y, playerX - boss.x);
      runtime.vortex.active = true;
      runtime.vortex.x = clamp(
        boss.x + Math.cos(ang) * 90,
        pad + 60,
        Math.max(pad + 60, worldWidth - pad - 60),
      );
      runtime.vortex.y = clamp(
        boss.y + Math.sin(ang) * 90,
        pad + 60,
        Math.max(pad + 60, worldHeight - pad - 60),
      );
      runtime.vortex.pullStrength = boss.phase2 ? 215 : 175;
      runtime.vortex.remainingFrames = 110;
      const orbCount = boss.phase2 ? 10 : 7;
      for (let k = 0; k < orbCount; k++) {
        res.bullets.push({
          x: runtime.vortex.x,
          y: runtime.vortex.y,
          angle: (k / orbCount) * Math.PI * 2,
          speed: 125,
          radius: 6,
          color: '#6ce6c1',
        });
      }
      boss.castPoseFrames = 20;
      boss.patternTimer = 2.0;
      res.callout = { text: runtime.def.callouts.phase2, color: '#5cb8e6' };
    } else {
      // Tentacle cone slam aimed toward player
      runtime.tentacleCone.active = true;
      runtime.tentacleCone.warnFrames = boss.phase2 ? 36 : 45;
      runtime.tentacleCone.angle = Math.atan2(playerY - boss.y, playerX - boss.x);
      runtime.tentacleCone.range = boss.phase2 ? 370 : 340;
      boss.castPoseFrames = 26;
      boss.patternTimer = 1.9;
    }
  }
}

function stepZhenmu(ctx: BossStepContext, res: BossStepResult, dt: number): void {
  const { boss, runtime, playerX, playerY, worldWidth, worldHeight, simTimeSec, enemyCount } = ctx;
  const pad = ctx.worldPadding ?? WORLD_CONFIG.padding;
  updateStandardTracking(boss, playerX, playerY, worldWidth, worldHeight, pad, simTimeSec, 0.026);

  // Orbit 3 bronze shields
  const orbitRate = boss.phase2 ? 1.55 : 1.1;
  for (let i = 0; i < runtime.shieldAngles.length; i++) {
    runtime.shieldAngles[i] = normalizeAngle(runtime.shieldAngles[i] + orbitRate * dt);
  }
  for (const t of runtime.totems) {
    if (t.hitFlashFrames > 0) t.hitFlashFrames -= 1;
  }

  // Phase 2 totem re-summon if both were destroyed
  if (boss.phase2 && !runtime.totemsReSummonedPhase2 && runtime.totems.length === 0) {
    runtime.totemsReSummonedPhase2 = true;
    runtime.totems = createCryptTotems(boss, worldWidth, worldHeight, runtime.nextSubId);
    runtime.nextSubId += 2;
    res.callout = { text: runtime.def.callouts.phase2, color: '#d8b366' };
  }

  boss.patternTimer -= dt;
  if (boss.patternTimer <= 0) {
    const pIdx = boss.patternIndex % 3;
    boss.patternIndex += 1;

    if (pIdx === 0) {
      // Bronze ring barrage from shield gaps
      const count = boss.phase2 ? 12 : 8;
      const base = runtime.shieldAngles[0] ?? 0;
      for (let k = 0; k < count; k++) {
        res.bullets.push({
          x: boss.x,
          y: boss.y,
          angle: base + (k / count) * Math.PI * 2,
          speed: boss.phase2 ? 165 : 140,
          radius: 6,
          color: '#d8b366',
        });
      }
      boss.castPoseFrames = 20;
      boss.patternTimer = 1.75;
    } else if (pIdx === 1) {
      // Living curse-lantern totems fire aimed curse bolts + dark rune hazard
      if (runtime.totems.length > 0) {
        for (const totem of runtime.totems) {
          const baseA = Math.atan2(playerY - totem.y, playerX - totem.x);
          for (const offset of [-0.24, 0, 0.24]) {
            res.bullets.push({
              x: totem.x,
              y: totem.y,
              angle: baseA + offset,
              speed: 155,
              radius: 6,
              color: '#c28bff',
            });
          }
        }
        res.hazards.push({
          x: playerX,
          y: playerY,
          radius: 48,
          warnFrames: 64,
          kind: 'dark_rune',
        });
        res.callout = { text: runtime.def.callouts.signature, color: '#d8b366' };
      } else {
        // Fallback when totems are broken: desperate unguarded burst
        const baseA = Math.atan2(playerY - boss.y, playerX - boss.x);
        for (let k = 0; k < 6; k++) {
          res.bullets.push({
            x: boss.x,
            y: boss.y,
            angle: baseA + (k / 6) * Math.PI * 2,
            speed: 150,
            radius: 6,
            color: '#c28bff',
          });
        }
      }
      boss.castPoseFrames = 24;
      boss.patternTimer = 1.85;
    } else {
      if (enemyCount < 6) {
        res.minions.push({ archetype: 'iron', x: boss.x - 52, y: boss.y + 28 });
        if (boss.phase2) {
          res.minions.push({ archetype: 'wisp', x: boss.x + 52, y: boss.y + 28 });
        }
      }
      boss.castPoseFrames = 22;
      boss.patternTimer = 1.8;
    }
  }
}

function stepRongyan(ctx: BossStepContext, res: BossStepResult, dt: number): void {
  const { boss, runtime, playerX, playerY, playerRadius, worldWidth, worldHeight, simTimeSec } = ctx;
  const pad = ctx.worldPadding ?? WORLD_CONFIG.padding;
  const bossPad = pad + boss.radius + 16;

  // Handle active 3-step dive sequence
  if (runtime.dive.phase === 'telegraph') {
    runtime.dive.phaseFrames -= 1;
    const dx = playerX - boss.x;
    const dy = playerY - boss.y;
    const len = Math.hypot(dx, dy);
    if (len > 1 && runtime.dive.phaseFrames > 10) {
      runtime.dive.dirX = dx / len;
      runtime.dive.dirY = dy / len;
    }
    if (runtime.dive.phaseFrames <= 0) {
      runtime.dive.phase = 'dashing';
      runtime.dive.phaseFrames = 26;
      res.shakeIntensity = Math.max(res.shakeIntensity, 5);
    }
    return;
  }

  if (runtime.dive.phase === 'dashing') {
    runtime.dive.phaseFrames -= 1;
    const nextX = boss.x + runtime.dive.dirX * runtime.dive.speed * dt;
    const nextY = boss.y + runtime.dive.dirY * runtime.dive.speed * dt;
    const clampedX = clamp(nextX, bossPad, Math.max(bossPad, worldWidth - bossPad));
    const clampedY = clamp(nextY, bossPad, Math.max(bossPad, worldHeight - bossPad));
    const hitWall = clampedX !== nextX || clampedY !== nextY;
    boss.x = clampedX;
    boss.y = clampedY;

    // Check obsidian pillar collision -> self-stun 120F + huge stagger!
    if (ctx.hitsObsidianPillar?.(boss.x, boss.y, boss.radius)) {
      runtime.dive.phase = 'stunned';
      runtime.dive.stunFrames = 120;
      runtime.dive.phaseFrames = 0;
      runtime.dive.step = 0;
      boss.weakFrames = Math.max(boss.weakFrames, 120);
      const hugeStagger = Math.max(80, Math.round(boss.maxStagger * 0.75));
      boss.stagger += hugeStagger;
      res.staggerDelta += hugeStagger;
      res.selfStunFrames = 120;
      res.shakeIntensity = Math.max(res.shakeIntensity, 14);
      res.shockwave = { x: boss.x, y: boss.y, radius: 130, color: '#ff964f' };
      res.callout = { text: runtime.def.callouts.break, color: '#ff964f' };
      return;
    }

    if (Math.hypot(playerX - boss.x, playerY - boss.y) < boss.radius + playerRadius) {
      res.directPlayerHit = true;
    }

    if (runtime.dive.phaseFrames <= 0 || hitWall) {
      spawnLavaPool(runtime, boss.x, boss.y, worldWidth, worldHeight, pad, 50);
      if (runtime.dive.step < runtime.dive.totalSteps) {
        runtime.dive.step += 1;
        runtime.dive.phase = 'telegraph';
        runtime.dive.phaseFrames = boss.phase2 ? 22 : 28;
        const dx = playerX - boss.x;
        const dy = playerY - boss.y;
        const len = Math.hypot(dx, dy) || 1;
        runtime.dive.dirX = dx / len;
        runtime.dive.dirY = dy / len;
      } else {
        runtime.dive.phase = 'recover';
        runtime.dive.phaseFrames = 28;
        runtime.dive.step = 0;
      }
    }
    return;
  }

  if (runtime.dive.phase === 'recover') {
    runtime.dive.phaseFrames -= 1;
    if (runtime.dive.phaseFrames <= 0) {
      runtime.dive.phase = 'idle';
    }
    return;
  }

  updateStandardTracking(boss, playerX, playerY, worldWidth, worldHeight, pad, simTimeSec, 0.036);

  boss.patternTimer -= dt;
  if (boss.patternTimer <= 0) {
    const pIdx = boss.patternIndex % 2;
    boss.patternIndex += 1;

    if (pIdx === 0) {
      // 3-step telegraphed dive charges
      const dx = playerX - boss.x;
      const dy = playerY - boss.y;
      const len = Math.hypot(dx, dy) || 1;
      runtime.dive.phase = 'telegraph';
      runtime.dive.step = 1;
      runtime.dive.totalSteps = 3;
      runtime.dive.dirX = dx / len;
      runtime.dive.dirY = dy / len;
      runtime.dive.speed = boss.phase2 ? 600 : 540;
      runtime.dive.phaseFrames = boss.phase2 ? 28 : 36;
      boss.castPoseFrames = 26;
      boss.patternTimer = 2.1;
      res.callout = { text: runtime.def.callouts.signature, color: '#ff964f' };
    } else {
      // Magma fireball burst + lingering lava pools
      const baseA = Math.atan2(playerY - boss.y, playerX - boss.x);
      const count = boss.phase2 ? 12 : 8;
      for (let k = 0; k < count; k++) {
        res.bullets.push({
          x: boss.x,
          y: boss.y,
          angle: baseA + (k / count) * Math.PI * 2,
          speed: boss.phase2 ? 185 : 155,
          radius: 7,
          color: '#ff7b5c',
        });
      }
      spawnLavaPool(runtime, playerX, playerY, worldWidth, worldHeight, pad, 46);
      res.hazards.push({
        x: playerX,
        y: playerY,
        radius: 46,
        warnFrames: 64,
        kind: 'lava',
      });
      boss.castPoseFrames = 22;
      boss.patternTimer = 1.7;
    }
  }
}

function stepJielei(ctx: BossStepContext, res: BossStepResult, dt: number): void {
  const { boss, runtime, playerX, playerY, worldWidth, worldHeight, simTimeSec } = ctx;
  const pad = ctx.worldPadding ?? WORLD_CONFIG.padding;
  updateStandardTracking(boss, playerX, playerY, worldWidth, worldHeight, pad, simTimeSec, 0.036);

  // Polarity timer tick (switches yin <-> yang, or reforms broken barrier after cooldown)
  if (runtime.polarity.active) {
    runtime.polarity.switchTimerFrames -= 1;
    if (runtime.polarity.switchTimerFrames <= 0) {
      runtime.polarity.phase = runtime.polarity.phase === 'yin' ? 'yang' : 'yin';
      runtime.polarity.broken = false;
      runtime.polarity.hp = runtime.polarity.maxHp;
      runtime.polarity.switchTimerFrames = boss.phase2 ? 180 : 240;
      res.callout = {
        text: runtime.polarity.phase === 'yin' ? '太虚轮转 · 阴极降临!' : '太虚轮转 · 阳极降临!',
        color: runtime.polarity.phase === 'yin' ? '#9a7bff' : '#ffd463',
      };
    }
  }

  boss.patternTimer -= dt;
  if (boss.patternTimer <= 0) {
    const pIdx = boss.patternIndex % 3;
    boss.patternIndex += 1;

    if (pIdx === 0 || pIdx === 2) {
      // Checkerboard lightning grid telegraph (alternating safe/danger cells)
      const grid = runtime.lightningGrid;
      grid.active = true;
      grid.maxWarnFrames = boss.phase2 ? 58 : 72;
      grid.warnFrames = grid.maxWarnFrames;
      grid.flashFrames = 0;
      grid.safeParity = grid.safeParity === 0 ? 1 : 0;
      grid.cellWidth = worldWidth / grid.cols;
      grid.cellHeight = worldHeight / grid.rows;
      boss.castPoseFrames = 26;
      boss.patternTimer = 2.2;
      res.callout = { text: runtime.def.callouts.signature, color: '#ffd463' };
    } else {
      // Polarity-themed thunder ring + targeted lightning strikes
      const baseA = Math.atan2(playerY - boss.y, playerX - boss.x);
      const count = boss.phase2 ? 14 : 10;
      const bulletColor = runtime.polarity.phase === 'yin' ? '#9a7bff' : '#ffd463';
      for (let k = 0; k < count; k++) {
        res.bullets.push({
          x: boss.x,
          y: boss.y,
          angle: baseA + (k / count) * Math.PI * 2,
          speed: boss.phase2 ? 190 : 160,
          radius: 6,
          color: bulletColor,
        });
      }
      res.hazards.push({
        x: playerX,
        y: playerY,
        radius: 48,
        warnFrames: 56,
        kind: 'lightning_cell',
      });
      boss.castPoseFrames = 22;
      boss.patternTimer = 1.75;
    }
  }
}

/**
 * Steps pure simulation for one of the 5 biome-specific Bosses, returning spawn/velocity/hit events.
 */
export function stepBossAi(ctx: BossStepContext): BossStepResult {
  const res = createEmptyResult();
  const { boss, runtime, playerX, playerY, playerRadius } = ctx;
  if (!boss.active) return res;

  const dt = ctx.dt ?? FIXED_DT;
  runtime.elapsedSec += dt;

  if (boss.hitFlashFrames > 0) boss.hitFlashFrames -= 1;
  if (boss.castPoseFrames > 0) boss.castPoseFrames -= 1;

  // Always tick lingering arena effects even if Boss is stunned/broken
  stepLingeringLavaPools(runtime, playerX, playerY, playerRadius, res);
  stepLightningGrid(runtime, playerX, playerY, res);

  if (runtime.dive.phase === 'stunned') {
    if (runtime.dive.stunFrames > 0) {
      runtime.dive.stunFrames -= 1;
      if (runtime.dive.stunFrames === 0) {
        runtime.dive.phase = 'idle';
      }
    } else {
      runtime.dive.phase = 'idle';
    }
  }

  if (boss.weakFrames > 0) {
    boss.weakFrames -= 1;
    return res;
  }

  switch (runtime.bossId) {
    case 'boss_xuanming':
      stepXuanming(ctx, res, dt);
      break;
    case 'boss_haihuang':
      stepHaihuang(ctx, res, dt);
      break;
    case 'boss_zhenmu':
      stepZhenmu(ctx, res, dt);
      break;
    case 'boss_rongyan':
      stepRongyan(ctx, res, dt);
      break;
    case 'boss_jielei':
      stepJielei(ctx, res, dt);
      break;
  }

  // Contact collision check (for non-dashing frames; dashing check already ran above)
  if (
    runtime.dive.phase !== 'dashing' &&
    Math.hypot(boss.x - playerX, boss.y - playerY) < boss.radius + playerRadius - 3
  ) {
    res.directPlayerHit = true;
  }

  return res;
}
