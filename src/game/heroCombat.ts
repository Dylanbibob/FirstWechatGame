import { WECHAT_COMPLIANCE } from '../config/compliance';
import type { EvolutionStage } from '../config/evolution';
import type { HeroId } from '../config/heroes';
import type { Enemy, EnemyBullet } from './types';

export type YmcaLetter = 'Y' | 'M' | 'C' | 'A' | '宫' | '商' | '角' | '徵';
export const YMCA_LETTERS: readonly YmcaLetter[] = WECHAT_COMPLIANCE
  ? ['宫', '商', '角', '徵']
  : ['Y', 'M', 'C', 'A'];

export const TEYOUPU_CONE_SPREAD_DEG = 75;
export const TEYOUPU_CONE_SPREAD_RAD = (TEYOUPU_CONE_SPREAD_DEG * Math.PI) / 180;
export const TEYOUPU_BOOGIE_STUN_FRAMES = 45; // 0.75s @ 60fps
export const TEYOUPU_SPOTLIGHT_REACH_MULT = 1.25;

export const KAPIBULA_PUDDLE_DURATION_SEC = 4.5;
export const KAPIBULA_PUDDLE_SLOW_RATIO = 0.3;

export const MANONG_BSOD_SLOW_FRAMES = 54; // 0.9s @ 60fps

export type MahjongCritTag = '碰' | '杠' | '自摸';

export interface HeroConeWave {
  x: number;
  y: number;
  angle: number;
  spreadRad: number;
  reach: number;
  spotlightSurge: boolean;
  lifeFrames: number;
  maxLifeFrames: number;
}

export interface HeroLandingSlam {
  id: number;
  x: number;
  y: number;
  radius: number;
  damage: number;
  delayFrames: number;
  maxDelayFrames: number;
  isOrbitalLaser: boolean;
}

export interface HeroOnsenPuddle {
  id: number;
  x: number;
  y: number;
  radius: number;
  lifeSec: number;
  maxLifeSec: number;
  slowRatio: number;
  dps: number;
  dotAccumSec: number;
}

export interface HeroMahjongTsunami {
  id: number;
  x: number;
  y: number;
  originX: number;
  originY: number;
  vx: number;
  vy: number;
  angle: number;
  halfWidth: number;
  damage: number;
  critChance: number;
  lifeFrames: number;
  maxLifeFrames: number;
  hitEnemyIds: number[];
  clearedBullets: number;
}

export interface HeroMarqueeRect {
  x: number;
  y: number;
  halfW: number;
  halfH: number;
}

export interface HeroGlitchSliceFx {
  x: number;
  y: number;
  halfW: number;
  halfH: number;
  lifeFrames: number;
  maxLifeFrames: number;
}

export interface HeroCombatState {
  heroId: HeroId;
  headingAngle: number;
  burstCount: number;
  nextEffectId: number;
  // Te Youpu: MAGA rally hype & YMCA dance phase
  rallyHype: number;
  ymcaIndex: 0 | 1 | 2 | 3;
  ymcaLetter: YmcaLetter;
  ymcaDistAccum: number;
  activeConeWaves: HeroConeWave[];
  // Ma Tela: Starship landing pad & orbital laser
  landingCrosshair: {
    active: boolean;
    x: number;
    y: number;
    radius: number;
  };
  pendingSlams: HeroLandingSlam[];
  // Kapibula: Hot-spring puddles & citrus heal
  onsenPuddles: HeroOnsenPuddle[];
  // Fa Cai Jun: Tile-shuffle cadence & mahjong tsunami
  shuffleCadence: number;
  shuffleDistAccum: number;
  tileTsunamis: HeroMahjongTsunami[];
  // Ma Nong Jun: Rectangular terminal marquee box & glitch slices
  marqueeBox: {
    active: boolean;
    x: number;
    y: number;
    halfW: number;
    halfH: number;
  };
  glitchSlices: HeroGlitchSliceFx[];
}

export interface HeroMoveStepResult {
  movedDist: number;
  headingAngle: number;
  rallyHype: number;
  ymcaLetter: YmcaLetter;
  ymcaAdvanced: boolean;
  shuffleCadence: number;
}

export interface HeroChargeGeometry {
  shape: 'ring' | 'rally_cone' | 'landing_pad' | 'marquee_aabb';
  radius: number;
  cone?: {
    x: number;
    y: number;
    angle: number;
    spreadRad: number;
    reach: number;
    spotlightSurge: boolean;
  };
  landingPad?: {
    x: number;
    y: number;
    radius: number;
  };
  aabb?: HeroMarqueeRect;
}

export interface HeroBurstInput {
  playerX: number;
  playerY: number;
  blastRadius: number;
  blastDamage: number;
  chargeRatio: number;
  isGolden: boolean;
  stage: EvolutionStage;
  enemies: Enemy[];
  bullets: EnemyBullet[];
  playerHp?: number;
  playerMaxHp?: number;
}

export interface HeroBurstResult {
  callout: string | null;
  healHp: number;
  damagedEnemyIds: number[];
  stunnedEnemyIds: number[];
  stunFrames: number;
  slowedEnemyIds: number[];
  slowFrames: number;
  clearedBulletCount: number;
  spawnedSlamCount: number;
  spawnedOrbitalLaser: boolean;
  spawnedOnsenPuddle: boolean;
  spawnedTsunami: boolean;
  spotlightSurge: boolean;
}

export interface HeroCombatTickResult {
  slamsResolved: Array<{
    x: number;
    y: number;
    radius: number;
    isOrbitalLaser: boolean;
    hitEnemyIds: number[];
    clearedBullets: number;
  }>;
  onsenTickedEnemyIds: number[];
  enemySpeedMultipliers: Record<number, number>;
  tsunamiClearedBullets: number;
  tsunamiHitEnemyIds: number[];
  mahjongCrits: Array<{
    enemyId: number;
    tag: MahjongCritTag;
    damage: number;
  }>;
}

function normalizeAngleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

function isPointInCone(
  originX: number,
  originY: number,
  headingAngle: number,
  halfSpreadRad: number,
  reach: number,
  targetX: number,
  targetY: number,
  targetRadius: number,
): boolean {
  const dx = targetX - originX;
  const dy = targetY - originY;
  const dist = Math.hypot(dx, dy);
  if (dist > reach + targetRadius) return false;
  if (dist <= 20 + targetRadius) return true;
  const angleToTarget = Math.atan2(dy, dx);
  return normalizeAngleDiff(angleToTarget, headingAngle) <= halfSpreadRad;
}

function isCircleInAabb(
  cx: number,
  cy: number,
  cr: number,
  box: HeroMarqueeRect,
): boolean {
  return (
    Math.abs(cx - box.x) <= box.halfW + cr &&
    Math.abs(cy - box.y) <= box.halfH + cr
  );
}

function computeMatelaCrosshair(
  playerX: number,
  playerY: number,
  headingAngle: number,
  chargeRatio: number,
  stage: EvolutionStage,
): { x: number; y: number; radius: number } {
  const offset = Math.min(130, 42 + Math.max(0, chargeRatio) * 72);
  return {
    x: playerX + Math.cos(headingAngle) * offset,
    y: playerY + Math.sin(headingAngle) * offset,
    radius: 56 + stage * 4,
  };
}

function computeManongMarquee(
  playerX: number,
  playerY: number,
  headingAngle: number,
  baseRadius: number,
  stage: EvolutionStage,
): HeroMarqueeRect {
  const halfW = Math.round(Math.max(48, baseRadius * (0.95 + stage * 0.06)));
  const halfH = Math.max(30, Math.round(halfW * 0.68));
  return {
    x: playerX + Math.cos(headingAngle) * 16,
    y: playerY + Math.sin(headingAngle) * 16,
    halfW,
    halfH,
  };
}

export function createHeroCombatState(heroId: HeroId): HeroCombatState {
  return {
    heroId,
    headingAngle: 0,
    burstCount: 0,
    nextEffectId: 1,
    rallyHype: 0,
    ymcaIndex: 0,
    ymcaLetter: YMCA_LETTERS[0],
    ymcaDistAccum: 0,
    activeConeWaves: [],
    landingCrosshair: { active: false, x: 0, y: 0, radius: 60 },
    pendingSlams: [],
    onsenPuddles: [],
    shuffleCadence: 0,
    shuffleDistAccum: 0,
    tileTsunamis: [],
    marqueeBox: { active: false, x: 0, y: 0, halfW: 54, halfH: 36 },
    glitchSlices: [],
  };
}

export function onHeroMoveStep(
  state: HeroCombatState,
  dx: number,
  dy: number,
  _dtSec: number,
): HeroMoveStepResult {
  const movedDist = Math.hypot(dx, dy);
  if (movedDist > 0.5) {
    state.headingAngle = Math.atan2(dy, dx);
  }

  let ymcaAdvanced = false;
  if (state.heroId === 'teyoupu' && movedDist > 0) {
    state.rallyHype = Math.min(100, state.rallyHype + movedDist * 0.45);
    state.ymcaDistAccum += movedDist;
    while (state.ymcaDistAccum >= 26) {
      state.ymcaDistAccum -= 26;
      state.ymcaIndex = ((state.ymcaIndex + 1) % 4) as 0 | 1 | 2 | 3;
      state.ymcaLetter = YMCA_LETTERS[state.ymcaIndex];
      ymcaAdvanced = true;
    }
  } else if (state.heroId === 'facai' && movedDist > 0) {
    state.shuffleDistAccum += movedDist;
    while (state.shuffleDistAccum >= 30) {
      state.shuffleDistAccum -= 30;
      state.shuffleCadence = (state.shuffleCadence + 1) % 4;
    }
  }

  return {
    movedDist,
    headingAngle: state.headingAngle,
    rallyHype: state.rallyHype,
    ymcaLetter: state.ymcaLetter,
    ymcaAdvanced,
    shuffleCadence: state.shuffleCadence,
  };
}

export function resolveHeroChargeGeometry(
  state: HeroCombatState,
  playerX: number,
  playerY: number,
  baseRadius: number,
  chargeRatio: number,
  stage: EvolutionStage,
): HeroChargeGeometry {
  switch (state.heroId) {
    case 'teyoupu': {
      const spotlightSurge = state.rallyHype >= 100;
      const reach =
        Math.max(96, baseRadius * 1.55) *
        (spotlightSurge ? TEYOUPU_SPOTLIGHT_REACH_MULT : 1);
      return {
        shape: 'rally_cone',
        radius: baseRadius,
        cone: {
          x: playerX,
          y: playerY,
          angle: state.headingAngle,
          spreadRad: TEYOUPU_CONE_SPREAD_RAD,
          reach,
          spotlightSurge,
        },
      };
    }
    case 'matela': {
      const pad = computeMatelaCrosshair(
        playerX,
        playerY,
        state.headingAngle,
        chargeRatio,
        stage,
      );
      state.landingCrosshair = { active: true, ...pad };
      return {
        shape: 'landing_pad',
        radius: baseRadius,
        landingPad: pad,
      };
    }
    case 'manong': {
      const aabb = computeManongMarquee(
        playerX,
        playerY,
        state.headingAngle,
        baseRadius,
        stage,
      );
      state.marqueeBox = { active: true, ...aabb };
      return {
        shape: 'marquee_aabb',
        radius: baseRadius,
        aabb,
      };
    }
    case 'cultivator':
    case 'kapibula':
    case 'facai':
      return {
        shape: 'ring',
        radius: baseRadius,
      };
  }
}

export function onHeroBurst(
  state: HeroCombatState,
  input: HeroBurstInput,
): HeroBurstResult {
  state.burstCount += 1;

  const result: HeroBurstResult = {
    callout: null,
    healHp: 0,
    damagedEnemyIds: [],
    stunnedEnemyIds: [],
    stunFrames: 0,
    slowedEnemyIds: [],
    slowFrames: 0,
    clearedBulletCount: 0,
    spawnedSlamCount: 0,
    spawnedOrbitalLaser: false,
    spawnedOnsenPuddle: false,
    spawnedTsunami: false,
    spotlightSurge: false,
  };

  switch (state.heroId) {
    case 'cultivator': {
      if (!input.isGolden) return result;
      const reach = input.blastRadius * 1.15;
      const bonusDmg = input.blastDamage * 0.25;
      const baguaAngles = [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5];
      for (const angle of baguaAngles) {
        state.activeConeWaves.push({
          x: input.playerX,
          y: input.playerY,
          angle,
          spreadRad: Math.PI / 9,
          reach,
          spotlightSurge: false,
          lifeFrames: 16,
          maxLifeFrames: 16,
        });
      }
      for (const enemy of input.enemies) {
        const d = Math.hypot(enemy.x - input.playerX, enemy.y - input.playerY);
        if (d <= reach + enemy.radius) {
          enemy.hp = Math.max(0, enemy.hp - bonusDmg);
          enemy.hitFlashFrames = Math.max(enemy.hitFlashFrames, 6);
          result.damagedEnemyIds.push(enemy.id);
        }
      }
      result.callout = '太初八卦 · 四象破煞!';
      return result;
    }

    case 'teyoupu': {
      const spotlightSurge = state.rallyHype >= 100;
      const reach =
        Math.max(110, input.blastRadius * 1.55) *
        (spotlightSurge ? TEYOUPU_SPOTLIGHT_REACH_MULT : 1);
      const halfSpread = TEYOUPU_CONE_SPREAD_RAD * 0.5;
      const coneDmg = input.blastDamage * (input.isGolden ? 0.65 : 0.45);

      state.activeConeWaves.push({
        x: input.playerX,
        y: input.playerY,
        angle: state.headingAngle,
        spreadRad: TEYOUPU_CONE_SPREAD_RAD,
        reach,
        spotlightSurge,
        lifeFrames: 18,
        maxLifeFrames: 18,
      });

      for (const enemy of input.enemies) {
        if (
          isPointInCone(
            input.playerX,
            input.playerY,
            state.headingAngle,
            halfSpread,
            reach,
            enemy.x,
            enemy.y,
            enemy.radius,
          )
        ) {
          enemy.hp = Math.max(0, enemy.hp - coneDmg);
          enemy.hitFlashFrames = Math.max(enemy.hitFlashFrames, 6);
          enemy.telegraphFrames = 0;
          enemy.dashingFrames = 0;
          enemy.slowFrames = Math.max(enemy.slowFrames ?? 0, TEYOUPU_BOOGIE_STUN_FRAMES);
          result.damagedEnemyIds.push(enemy.id);
          result.stunnedEnemyIds.push(enemy.id);
        }
      }
      result.stunFrames = TEYOUPU_BOOGIE_STUN_FRAMES;

      for (let i = input.bullets.length - 1; i >= 0; i--) {
        const b = input.bullets[i];
        if (
          isPointInCone(
            input.playerX,
            input.playerY,
            state.headingAngle,
            halfSpread,
            reach,
            b.x,
            b.y,
            b.radius,
          )
        ) {
          input.bullets.splice(i, 1);
          result.clearedBulletCount += 1;
        }
      }

      result.spotlightSurge = spotlightSurge;
      if (spotlightSurge) {
        state.rallyHype = 0;
        result.callout = WECHAT_COMPLIANCE ? '聚光强袭!' : 'BIG! HUGE! 聚光强袭!';
      } else {
        result.callout = WECHAT_COMPLIANCE ? '金声破煞!' : 'BIG! HUGE!';
      }
      return result;
    }

    case 'matela': {
      const target = state.landingCrosshair.active
        ? state.landingCrosshair
        : computeMatelaCrosshair(
            input.playerX,
            input.playerY,
            state.headingAngle,
            input.chargeRatio,
            input.stage,
          );
      state.pendingSlams.push({
        id: state.nextEffectId++,
        x: target.x,
        y: target.y,
        radius: target.radius + 8,
        damage: input.blastDamage * 1.15,
        delayFrames: 14,
        maxDelayFrames: 14,
        isOrbitalLaser: false,
      });
      result.spawnedSlamCount = 1;

      if (state.burstCount % 3 === 0) {
        state.pendingSlams.push({
          id: state.nextEffectId++,
          x: target.x,
          y: target.y,
          radius: 96,
          damage: input.blastDamage * 1.9,
          delayFrames: 22,
          maxDelayFrames: 22,
          isOrbitalLaser: true,
        });
        result.spawnedSlamCount += 1;
        result.spawnedOrbitalLaser = true;
        result.callout = '星舰回收 · 天基轨道激光!';
      } else {
        result.callout = '星舰着陆冲击!';
      }
      state.landingCrosshair.active = false;
      return result;
    }

    case 'kapibula': {
      const lobDist = 36;
      const puddleX = input.playerX + Math.cos(state.headingAngle) * lobDist;
      const puddleY = input.playerY + Math.sin(state.headingAngle) * lobDist;
      const puddleRadius = Math.max(76, input.blastRadius * 0.92);

      state.onsenPuddles.push({
        id: state.nextEffectId++,
        x: puddleX,
        y: puddleY,
        radius: puddleRadius,
        lifeSec: KAPIBULA_PUDDLE_DURATION_SEC,
        maxLifeSec: KAPIBULA_PUDDLE_DURATION_SEC,
        slowRatio: KAPIBULA_PUDDLE_SLOW_RATIO,
        dps: Math.max(10, input.blastDamage * 0.45),
        dotAccumSec: 0,
      });
      if (state.onsenPuddles.length > 3) {
        state.onsenPuddles.shift();
      }
      result.spawnedOnsenPuddle = true;

      if (state.burstCount % 4 === 0) {
        const canHeal =
          input.playerHp === undefined ||
          input.playerMaxHp === undefined ||
          input.playerHp < input.playerMaxHp;
        result.healHp = canHeal ? 1 : 0;
        result.callout = '禅意汤池 · 橘香回春!';
      } else {
        result.callout = '情绪稳定 · 蒸汽汤池!';
      }
      return result;
    }

    case 'facai': {
      state.shuffleCadence = (state.shuffleCadence + 1) % 4;
      const speed = 360;
      const vx = Math.cos(state.headingAngle) * speed;
      const vy = Math.sin(state.headingAngle) * speed;
      state.tileTsunamis.push({
        id: state.nextEffectId++,
        x: input.playerX + Math.cos(state.headingAngle) * 20,
        y: input.playerY + Math.sin(state.headingAngle) * 20,
        originX: input.playerX,
        originY: input.playerY,
        vx,
        vy,
        angle: state.headingAngle,
        halfWidth: 52,
        damage: input.blastDamage * 0.9,
        critChance: Math.min(0.85, 0.1 + (input.isGolden ? 0.15 : 0) + state.shuffleCadence * 0.04),
        lifeFrames: 36,
        maxLifeFrames: 36,
        hitEnemyIds: [],
        clearedBullets: 0,
      });
      result.spawnedTsunami = true;
      result.callout = '推牌胡了!';
      return result;
    }

    case 'manong': {
      const box = state.marqueeBox.active
        ? {
            x: state.marqueeBox.x,
            y: state.marqueeBox.y,
            halfW: state.marqueeBox.halfW,
            halfH: state.marqueeBox.halfH,
          }
        : computeManongMarquee(
            input.playerX,
            input.playerY,
            state.headingAngle,
            input.blastRadius,
            input.stage,
          );

      const sliceDmg = input.blastDamage * 0.85;
      for (const enemy of input.enemies) {
        if (isCircleInAabb(enemy.x, enemy.y, enemy.radius, box)) {
          enemy.hp = Math.max(0, enemy.hp - sliceDmg);
          enemy.hitFlashFrames = Math.max(enemy.hitFlashFrames, 6);
          enemy.slowFrames = Math.max(enemy.slowFrames ?? 0, MANONG_BSOD_SLOW_FRAMES);
          result.damagedEnemyIds.push(enemy.id);
          result.slowedEnemyIds.push(enemy.id);
        }
      }
      result.slowFrames = MANONG_BSOD_SLOW_FRAMES;

      for (let i = input.bullets.length - 1; i >= 0; i--) {
        const b = input.bullets[i];
        if (isCircleInAabb(b.x, b.y, b.radius, box)) {
          input.bullets.splice(i, 1);
          result.clearedBulletCount += 1;
        }
      }

      state.glitchSlices.push({
        x: box.x,
        y: box.y,
        halfW: box.halfW,
        halfH: box.halfH,
        lifeFrames: 18,
        maxLifeFrames: 18,
      });
      state.marqueeBox.active = false;
      result.callout = WECHAT_COMPLIANCE ? '进程清零 · 终端蓝屏!' : 'kill -9 · 404 BSOD!';
      return result;
    }
  }
}

export function tickHeroCombatEffects(
  state: HeroCombatState,
  enemies: Enemy[],
  bullets: EnemyBullet[],
  dtSec: number,
  _playerX: number,
  _playerY: number,
  rng: () => number = Math.random,
): HeroCombatTickResult {
  const tickResult: HeroCombatTickResult = {
    slamsResolved: [],
    onsenTickedEnemyIds: [],
    enemySpeedMultipliers: {},
    tsunamiClearedBullets: 0,
    tsunamiHitEnemyIds: [],
    mahjongCrits: [],
  };

  for (let i = state.activeConeWaves.length - 1; i >= 0; i--) {
    state.activeConeWaves[i].lifeFrames -= 1;
    if (state.activeConeWaves[i].lifeFrames <= 0) {
      state.activeConeWaves.splice(i, 1);
    }
  }

  for (let i = state.glitchSlices.length - 1; i >= 0; i--) {
    state.glitchSlices[i].lifeFrames -= 1;
    if (state.glitchSlices[i].lifeFrames <= 0) {
      state.glitchSlices.splice(i, 1);
    }
  }

  // Ma Tela pending Starship slams & orbital lasers
  for (let i = state.pendingSlams.length - 1; i >= 0; i--) {
    const slam = state.pendingSlams[i];
    slam.delayFrames -= 1;
    if (slam.delayFrames <= 0) {
      const hitEnemyIds: number[] = [];
      for (const enemy of enemies) {
        const dist = Math.hypot(enemy.x - slam.x, enemy.y - slam.y);
        if (dist <= slam.radius + enemy.radius) {
          enemy.hp = Math.max(0, enemy.hp - slam.damage);
          enemy.hitFlashFrames = Math.max(enemy.hitFlashFrames, 6);
          hitEnemyIds.push(enemy.id);
        }
      }
      let clearedBullets = 0;
      for (let bi = bullets.length - 1; bi >= 0; bi--) {
        const b = bullets[bi];
        if (Math.hypot(b.x - slam.x, b.y - slam.y) <= slam.radius + b.radius) {
          bullets.splice(bi, 1);
          clearedBullets += 1;
        }
      }
      tickResult.slamsResolved.push({
        x: slam.x,
        y: slam.y,
        radius: slam.radius,
        isOrbitalLaser: slam.isOrbitalLaser,
        hitEnemyIds,
        clearedBullets,
      });
      state.pendingSlams.splice(i, 1);
    }
  }

  // Kapibula persistent steaming onsen puddles (30% slow + DoT)
  for (let i = state.onsenPuddles.length - 1; i >= 0; i--) {
    const puddle = state.onsenPuddles[i];
    puddle.lifeSec -= dtSec;
    puddle.dotAccumSec += dtSec;
    const applyDot = puddle.dotAccumSec >= 0.25;
    let dotDmg = 0;
    if (applyDot) {
      dotDmg = puddle.dps * puddle.dotAccumSec;
      puddle.dotAccumSec = 0;
    }

    for (const enemy of enemies) {
      const dist = Math.hypot(enemy.x - puddle.x, enemy.y - puddle.y);
      if (dist <= puddle.radius + enemy.radius) {
        enemy.slowFrames = Math.max(enemy.slowFrames ?? 0, 12);
        const speedMult = 1 - puddle.slowRatio;
        tickResult.enemySpeedMultipliers[enemy.id] = Math.min(
          tickResult.enemySpeedMultipliers[enemy.id] ?? 1,
          speedMult,
        );
        if (applyDot && dotDmg > 0) {
          enemy.hp = Math.max(0, enemy.hp - dotDmg);
          tickResult.onsenTickedEnemyIds.push(enemy.id);
        }
      }
    }

    if (puddle.lifeSec <= 0) {
      state.onsenPuddles.splice(i, 1);
    }
  }

  // Fa Cai Jun directional Mahjong tile tsunami corridor
  for (let i = state.tileTsunamis.length - 1; i >= 0; i--) {
    const wave = state.tileTsunamis[i];
    wave.x += wave.vx * dtSec;
    wave.y += wave.vy * dtSec;
    wave.lifeFrames -= 1;

    const dirX = Math.cos(wave.angle);
    const dirY = Math.sin(wave.angle);
    const perpX = -dirY;
    const perpY = dirX;

    for (let bi = bullets.length - 1; bi >= 0; bi--) {
      const b = bullets[bi];
      const relX = b.x - wave.x;
      const relY = b.y - wave.y;
      const along = Math.abs(relX * dirX + relY * dirY);
      const across = Math.abs(relX * perpX + relY * perpY);
      if (along <= 32 + b.radius && across <= wave.halfWidth + b.radius) {
        bullets.splice(bi, 1);
        wave.clearedBullets += 1;
        tickResult.tsunamiClearedBullets += 1;
      }
    }

    for (const enemy of enemies) {
      if (wave.hitEnemyIds.includes(enemy.id)) continue;
      const relX = enemy.x - wave.x;
      const relY = enemy.y - wave.y;
      const along = Math.abs(relX * dirX + relY * dirY);
      const across = Math.abs(relX * perpX + relY * perpY);
      if (along <= 36 + enemy.radius && across <= wave.halfWidth + enemy.radius) {
        wave.hitEnemyIds.push(enemy.id);
        let dmg = wave.damage;
        if (rng() < wave.critChance) {
          const roll = rng();
          let tag: MahjongCritTag = '碰';
          let mult = 1.35;
          if (roll >= 0.72) {
            tag = '自摸';
            mult = 2.1;
          } else if (roll >= 0.36) {
            tag = '杠';
            mult = 1.65;
          }
          dmg *= mult;
          tickResult.mahjongCrits.push({
            enemyId: enemy.id,
            tag,
            damage: dmg,
          });
        }
        enemy.hp = Math.max(0, enemy.hp - dmg);
        enemy.hitFlashFrames = Math.max(enemy.hitFlashFrames, 6);
        tickResult.tsunamiHitEnemyIds.push(enemy.id);
      }
    }

    if (wave.lifeFrames <= 0) {
      state.tileTsunamis.splice(i, 1);
    }
  }

  return tickResult;
}
