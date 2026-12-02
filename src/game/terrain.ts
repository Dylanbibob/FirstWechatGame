import { WORLD_CONFIG, type BiomeId } from '../config/biomes';
import type { Enemy, WorldProp } from './types';

export type PropRole = 'anchor' | 'stele' | 'cauldron' | 'pillar' | 'pylon' | 'decor';

export interface PropColliderInfo {
  solid: boolean;
  colliderRadius: number;
  role: PropRole;
}

export interface ReservedCircle {
  x: number;
  y: number;
  radius: number;
}

export interface TerrainCollisionResult {
  x: number;
  y: number;
  collided: boolean;
  hitPropIds: number[];
}

export interface BulletTerrainHit {
  hit: true;
  propId: number;
  impactX: number;
  impactY: number;
}

export interface DashBonkResult {
  bonked: true;
  propId: number;
  stunFrames: number;
  impactDamage: number;
  pushX: number;
  pushY: number;
}

export interface BossPillarImpact {
  hit: true;
  propId: number;
  propX: number;
  propY: number;
  stunFrames: number;
  staggerDamage: number;
  impactX: number;
  impactY: number;
}

export interface ResonantCauldronPulse {
  propId: number;
  x: number;
  y: number;
  pulseRadius: number;
  colliderRadius: number;
}

export const MIN_PROP_CORRIDOR_CLEARANCE = 84;
export const DEFAULT_CENTER_RESERVE_RADIUS = 135;
export const BOLT_TERRAIN_BONK_STUN_FRAMES = 55;
export const BOSS_PILLAR_BONK_STUN_FRAMES = 120;
export const BOSS_PILLAR_BONK_STAGGER = 100;

interface PropRegistryEntry {
  solid: boolean;
  radiusFactor: number;
  role: PropRole;
}

/**
 * Matches public/assets/biomes/prop-{biome}-{a,b}.png silhouettes:
 * - land:    [0] stone lantern (decor), [1] stone stele (solid landmark)
 * - sea:     [0] coral tuft (decor),    [1] sunken anchor (solid landmark)
 * - crypt:   [0] chained post (decor),  [1] bronze cauldron (solid landmark)
 * - volcano: [0] obsidian pillar (solid), [1] magma tuft (decor)
 * - heaven:  [0] star pylon (solid),    [1] sundial pedestal (decor)
 */
const BIOME_PROP_REGISTRY: Record<BiomeId, readonly [PropRegistryEntry, PropRegistryEntry]> = {
  land: [
    { solid: false, radiusFactor: 0, role: 'decor' },
    { solid: true, radiusFactor: 0.32, role: 'stele' },
  ],
  sea: [
    { solid: false, radiusFactor: 0, role: 'decor' },
    { solid: true, radiusFactor: 0.34, role: 'anchor' },
  ],
  crypt: [
    { solid: false, radiusFactor: 0, role: 'decor' },
    { solid: true, radiusFactor: 0.34, role: 'cauldron' },
  ],
  volcano: [
    { solid: true, radiusFactor: 0.35, role: 'pillar' },
    { solid: false, radiusFactor: 0, role: 'decor' },
  ],
  heaven: [
    { solid: true, radiusFactor: 0.33, role: 'pylon' },
    { solid: false, radiusFactor: 0, role: 'decor' },
  ],
};

function clampVal(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function deterministicUnitVector(seedA: number, seedB = 0): { nx: number; ny: number } {
  const angleDeg = ((Math.abs(seedA) * 137.508 + Math.abs(seedB) * 53.1) % 360) || 45;
  const rad = (angleDeg * Math.PI) / 180;
  return { nx: Math.cos(rad), ny: Math.sin(rad) };
}

/**
 * Resolves the collision profile and tactical role of a biome prop.
 */
export function resolvePropCollider(prop: Pick<WorldProp, 'biomeId' | 'variant' | 'size'>): PropColliderInfo {
  const pair = BIOME_PROP_REGISTRY[prop.biomeId];
  const entry = pair[prop.variant];
  if (!entry || !entry.solid || prop.size <= 0) {
    return { solid: false, colliderRadius: 0, role: 'decor' };
  }
  return {
    solid: true,
    colliderRadius: prop.size * entry.radiusFactor,
    role: entry.role,
  };
}

function isSpotValidForSolidProp(
  x: number,
  y: number,
  radius: number,
  index: number,
  placed: readonly WorldProp[],
  colliders: readonly PropColliderInfo[],
  reserved: readonly ReservedCircle[],
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
): boolean {
  if (x < minX || x > maxX || y < minY || y > maxY) return false;

  for (const rc of reserved) {
    const req = rc.radius + radius + 1;
    const dx = x - rc.x;
    const dy = y - rc.y;
    if (dx * dx + dy * dy < req * req) return false;
  }

  for (let j = 0; j < placed.length; j++) {
    if (j === index) continue;
    const otherCol = colliders[j];
    if (!otherCol || !otherCol.solid || otherCol.colliderRadius <= 0) continue;
    const other = placed[j]!;
    const req = radius + otherCol.colliderRadius + MIN_PROP_CORRIDOR_CLEARANCE;
    const dx = x - other.x;
    const dy = y - other.y;
    if (dx * dx + dy * dy < req * req) return false;
  }

  return true;
}

/**
 * Purely adjusts world props so solid landmarks stay clear of center/spawn,
 * any extra reserved circles (such as the Tribulation altar), arena borders,
 * and maintain at least 84px walkable corridor clearance between solid colliders.
 */
export function ensureSafePropLayout(
  props: readonly WorldProp[],
  worldWidth: number,
  worldHeight: number,
  reservedCircles: readonly ReservedCircle[] = [],
): WorldProp[] {
  const safeW = Math.max(120, worldWidth);
  const safeH = Math.max(120, worldHeight);
  const centerReserveRadius = Math.min(
    DEFAULT_CENTER_RESERVE_RADIUS,
    Math.min(safeW, safeH) * 0.28,
  );
  const allReserved: ReservedCircle[] = [
    { x: safeW / 2, y: safeH / 2, radius: centerReserveRadius },
    ...reservedCircles.filter((rc) => rc.radius > 0),
  ];

  const out: WorldProp[] = props.map((p) => ({ ...p }));
  const colliders = out.map((p) => resolvePropCollider(p));
  const basePad = Math.min(WORLD_CONFIG.padding + 24, Math.min(safeW, safeH) * 0.12);

  const getBounds = (colliderRadius: number) => {
    const margin = basePad + colliderRadius;
    return {
      minX: Math.min(safeW / 2, margin),
      maxX: Math.max(safeW / 2, safeW - margin),
      minY: Math.min(safeH / 2, margin),
      maxY: Math.max(safeH / 2, safeH - margin),
    };
  };

  for (let i = 0; i < out.length; i++) {
    const p = out[i]!;
    const col = colliders[i]!;
    const b = getBounds(col.solid ? col.colliderRadius : p.size * 0.25);
    p.x = clampVal(p.x, b.minX, b.maxX);
    p.y = clampVal(p.y, b.minY, b.maxY);
  }

  const maxPasses = 64;
  for (let pass = 0; pass < maxPasses; pass++) {
    let moved = false;

    for (let i = 0; i < out.length; i++) {
      const colI = colliders[i]!;
      if (!colI.solid || colI.colliderRadius <= 0) continue;
      const pI = out[i]!;

      for (let j = i + 1; j < out.length; j++) {
        const colJ = colliders[j]!;
        if (!colJ.solid || colJ.colliderRadius <= 0) continue;
        const pJ = out[j]!;

        const req = colI.colliderRadius + colJ.colliderRadius + MIN_PROP_CORRIDOR_CLEARANCE;
        const dx = pJ.x - pI.x;
        const dy = pJ.y - pI.y;
        const d = Math.hypot(dx, dy);

        if (d < req) {
          const dir =
            d > 1e-4 ? { nx: dx / d, ny: dy / d } : deterministicUnitVector(pI.id + i, pJ.id + j);
          const push = (req - d) * 0.5 + 0.5;
          pI.x -= dir.nx * push;
          pI.y -= dir.ny * push;
          pJ.x += dir.nx * push;
          pJ.y += dir.ny * push;
          moved = true;
        }
      }
    }

    for (let i = 0; i < out.length; i++) {
      const col = colliders[i]!;
      if (!col.solid || col.colliderRadius <= 0) continue;
      const p = out[i]!;

      for (let rIdx = 0; rIdx < allReserved.length; rIdx++) {
        const rc = allReserved[rIdx]!;
        const req = rc.radius + col.colliderRadius + 2;
        const dx = p.x - rc.x;
        const dy = p.y - rc.y;
        const d = Math.hypot(dx, dy);
        if (d < req) {
          const dir =
            d > 1e-4 ? { nx: dx / d, ny: dy / d } : deterministicUnitVector(p.id + i, rIdx + 1);
          p.x = rc.x + dir.nx * req;
          p.y = rc.y + dir.ny * req;
          moved = true;
        }
      }

      const b = getBounds(col.colliderRadius);
      const clampedX = clampVal(p.x, b.minX, b.maxX);
      const clampedY = clampVal(p.y, b.minY, b.maxY);
      if (clampedX !== p.x || clampedY !== p.y) {
        p.x = clampedX;
        p.y = clampedY;
        moved = true;
      }
    }

    if (!moved) break;
  }

  // Fallback spiral relocation if any solid prop still violates clearance or reserved zones
  const maxSpiralRadius = Math.hypot(safeW, safeH);
  for (let i = 0; i < out.length; i++) {
    const col = colliders[i]!;
    if (!col.solid || col.colliderRadius <= 0) continue;
    const p = out[i]!;
    const b = getBounds(col.colliderRadius);
    if (isSpotValidForSolidProp(p.x, p.y, col.colliderRadius, i, out, colliders, allReserved, b.minX, b.maxX, b.minY, b.maxY)) {
      continue;
    }

    let found = false;
    const baseAngle = ((Math.abs(p.id) * 67 + i * 29) % 360) * (Math.PI / 180);
    for (let rStep = 24; rStep <= maxSpiralRadius && !found; rStep += 24) {
      for (let aStep = 0; aStep < 16; aStep++) {
        const ang = baseAngle + (aStep / 16) * Math.PI * 2;
        const cx = clampVal(p.x + Math.cos(ang) * rStep, b.minX, b.maxX);
        const cy = clampVal(p.y + Math.sin(ang) * rStep, b.minY, b.maxY);
        if (isSpotValidForSolidProp(cx, cy, col.colliderRadius, i, out, colliders, allReserved, b.minX, b.maxX, b.minY, b.maxY)) {
          p.x = cx;
          p.y = cy;
          found = true;
          break;
        }
      }
    }
  }

  return out;
}

/**
 * Iterative circle-vs-circle pushout producing smooth tangent sliding along solid props
 * without sticking or jitter.
 */
export function resolveCircleTerrainCollision(
  x: number,
  y: number,
  radius: number,
  props: readonly WorldProp[],
  iterations = 6,
): TerrainCollisionResult {
  const safeRadius = Math.max(0, radius);
  let curX = x;
  let curY = y;
  const hitPropIds: number[] = [];
  const hitSet = new Set<number>();

  const passes = Math.max(1, iterations);
  for (let pass = 0; pass < passes; pass++) {
    let anyOverlap = false;
    for (let i = 0; i < props.length; i++) {
      const prop = props[i]!;
      const col = resolvePropCollider(prop);
      if (!col.solid || col.colliderRadius <= 0) continue;

      const minDist = safeRadius + col.colliderRadius;
      const dx = curX - prop.x;
      const dy = curY - prop.y;
      const distSq = dx * dx + dy * dy;

      if (distSq < minDist * minDist) {
        anyOverlap = true;
        if (!hitSet.has(prop.id)) {
          hitSet.add(prop.id);
          hitPropIds.push(prop.id);
        }
        const d = Math.sqrt(distSq);
        const dir = d > 1e-6 ? { nx: dx / d, ny: dy / d } : deterministicUnitVector(prop.id, pass);
        curX = prop.x + dir.nx * minDist;
        curY = prop.y + dir.ny * minDist;
      }
    }
    if (!anyOverlap) break;
  }

  return {
    x: curX,
    y: curY,
    collided: hitPropIds.length > 0,
    hitPropIds,
  };
}

/**
 * Checks whether a circular projectile intersects any solid prop collider.
 */
export function bulletHitsTerrain(
  x: number,
  y: number,
  radius: number,
  props: readonly WorldProp[],
): BulletTerrainHit | null {
  const safeRadius = Math.max(0, radius);
  for (let i = 0; i < props.length; i++) {
    const prop = props[i]!;
    const col = resolvePropCollider(prop);
    if (!col.solid || col.colliderRadius <= 0) continue;

    const minDist = safeRadius + col.colliderRadius;
    const dx = x - prop.x;
    const dy = y - prop.y;
    const distSq = dx * dx + dy * dy;

    if (distSq <= minDist * minDist) {
      const d = Math.sqrt(distSq);
      const nx = d > 1e-6 ? dx / d : 1;
      const ny = d > 1e-6 ? dy / d : 0;
      return {
        hit: true,
        propId: prop.id,
        impactX: prop.x + nx * col.colliderRadius,
        impactY: prop.y + ny * col.colliderRadius,
      };
    }
  }
  return null;
}

/**
 * Detects dashing `bolt` enemies colliding with a solid prop, stops their dash,
 * snaps them clear of the collider, and returns stun + impact damage info.
 */
export function checkDashBonkTerrain(
  enemy: Enemy,
  props: readonly WorldProp[],
): DashBonkResult | null {
  if (enemy.archetype !== 'bolt' || enemy.dashingFrames <= 0) return null;

  for (let i = 0; i < props.length; i++) {
    const prop = props[i]!;
    const col = resolvePropCollider(prop);
    if (!col.solid || col.colliderRadius <= 0) continue;

    const minDist = Math.max(0, enemy.radius) + col.colliderRadius;
    const dx = enemy.x - prop.x;
    const dy = enemy.y - prop.y;
    const distSq = dx * dx + dy * dy;

    if (distSq < minDist * minDist) {
      const d = Math.sqrt(distSq);
      const dir = d > 1e-6 ? { nx: dx / d, ny: dy / d } : deterministicUnitVector(prop.id, enemy.id);
      const pushX = prop.x + dir.nx * minDist;
      const pushY = prop.y + dir.ny * minDist;

      enemy.dashingFrames = 0;
      enemy.dashVx = 0;
      enemy.dashVy = 0;
      enemy.x = pushX;
      enemy.y = pushY;

      const impactDamage = Math.max(12, Math.round(enemy.maxHp * 0.35));
      return {
        bonked: true,
        propId: prop.id,
        stunFrames: BOLT_TERRAIN_BONK_STUN_FRAMES,
        impactDamage,
        pushX,
        pushY,
      };
    }
  }

  return null;
}

/**
 * Checks whether a target lies inside the geometric shadow cone cast behind
 * a solid landmark (such as `sea` sunken anchors) relative to a directional wave source.
 */
export function isShelteredByProp(
  targetX: number,
  targetY: number,
  sourceX: number,
  sourceY: number,
  props: readonly WorldProp[],
  shelterBiome: BiomeId | 'any' = 'sea',
): boolean {
  const tx = targetX - sourceX;
  const ty = targetY - sourceY;
  const dt = Math.hypot(tx, ty);
  if (dt < 1e-6) return false;

  for (let i = 0; i < props.length; i++) {
    const prop = props[i]!;
    if (shelterBiome !== 'any' && prop.biomeId !== shelterBiome) continue;
    const col = resolvePropCollider(prop);
    if (!col.solid || col.colliderRadius <= 0) continue;

    const vx = prop.x - sourceX;
    const vy = prop.y - sourceY;
    const dp = Math.hypot(vx, vy);
    if (dp <= col.colliderRadius || dt <= dp) continue;

    const ux = vx / dp;
    const uy = vy / dp;
    const proj = tx * ux + ty * uy;
    if (proj <= dp) continue;

    const perp = Math.abs(tx * uy - ty * ux);
    const halfConeAngle = Math.asin(Math.min(1, col.colliderRadius / dp));
    const targetAngle = Math.atan2(perp, proj);
    if (targetAngle <= halfConeAngle + 1e-6) {
      return true;
    }
  }

  return false;
}

/**
 * Detects `boss_rongyan` slamming into volcano obsidian pillars during dive charges,
 * returning self-stun and massive stagger break data.
 */
export function checkBossChargeHitProp(
  bossX: number,
  bossY: number,
  bossRadius: number,
  props: readonly WorldProp[],
  anySolid = false,
): BossPillarImpact | null {
  const safeRadius = Math.max(0, bossRadius);
  for (let i = 0; i < props.length; i++) {
    const prop = props[i]!;
    const col = resolvePropCollider(prop);
    if (!col.solid || col.colliderRadius <= 0) continue;
    if (!anySolid && col.role !== 'pillar') continue;

    const minDist = safeRadius + col.colliderRadius;
    const dx = bossX - prop.x;
    const dy = bossY - prop.y;
    const distSq = dx * dx + dy * dy;

    if (distSq <= minDist * minDist) {
      const d = Math.sqrt(distSq);
      const nx = d > 1e-6 ? dx / d : 1;
      const ny = d > 1e-6 ? dy / d : 0;
      return {
        hit: true,
        propId: prop.id,
        propX: prop.x,
        propY: prop.y,
        stunFrames: BOSS_PILLAR_BONK_STUN_FRAMES,
        staggerDamage: BOSS_PILLAR_BONK_STAGGER,
        impactX: prop.x + nx * col.colliderRadius,
        impactY: prop.y + ny * col.colliderRadius,
      };
    }
  }
  return null;
}

/**
 * Detects `crypt` bronze cauldrons caught inside a golden burst and returns
 * secondary resonance pulse origins.
 */
export function findResonantCauldrons(
  burstX: number,
  burstY: number,
  burstRadius: number,
  props: readonly WorldProp[],
): ResonantCauldronPulse[] {
  const safeRadius = Math.max(0, burstRadius);
  const pulses: ResonantCauldronPulse[] = [];

  for (let i = 0; i < props.length; i++) {
    const prop = props[i]!;
    const col = resolvePropCollider(prop);
    if (!col.solid || col.role !== 'cauldron' || col.colliderRadius <= 0) continue;

    const maxDist = safeRadius + col.colliderRadius;
    const dx = prop.x - burstX;
    const dy = prop.y - burstY;
    if (dx * dx + dy * dy <= maxDist * maxDist) {
      pulses.push({
        propId: prop.id,
        x: prop.x,
        y: prop.y,
        pulseRadius: Math.max(84, Math.round(prop.size * 1.5)),
        colliderRadius: col.colliderRadius,
      });
    }
  }

  return pulses;
}
