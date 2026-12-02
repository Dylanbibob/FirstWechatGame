import { describe, expect, it } from 'vitest';
import { WORLD_CONFIG } from '../config/biomes';
import { ENEMY_ARCHETYPES } from '../config/params';
import {
  BOLT_TERRAIN_BONK_STUN_FRAMES,
  BOSS_PILLAR_BONK_STAGGER,
  BOSS_PILLAR_BONK_STUN_FRAMES,
  MIN_PROP_CORRIDOR_CLEARANCE,
  bulletHitsTerrain,
  checkBossChargeHitProp,
  checkDashBonkTerrain,
  ensureSafePropLayout,
  findResonantCauldrons,
  isShelteredByProp,
  resolveCircleTerrainCollision,
  resolvePropCollider,
} from '../game/terrain';
import type { Enemy, WorldProp } from '../game/types';

function makeProp(
  overrides: Partial<WorldProp> & Pick<WorldProp, 'id' | 'biomeId' | 'variant'>,
): WorldProp {
  return {
    x: 300,
    y: 300,
    size: 60,
    ...overrides,
  };
}

function makeEnemy(overrides: Partial<Enemy> = {}): Enemy {
  const cfg = ENEMY_ARCHETYPES.bolt;
  return {
    id: 101,
    archetype: 'bolt',
    x: 300,
    y: 300,
    vx: 0,
    vy: 0,
    radius: cfg.radius,
    hp: cfg.hp,
    maxHp: cfg.hp,
    speed: cfg.speed,
    armorBroken: false,
    hitFlashFrames: 0,
    aiTimer: 0,
    telegraphFrames: 0,
    telegraphAngle: 0,
    dashingFrames: 12,
    dashVx: 320,
    dashVy: 0,
    lockedByRing: false,
    ...overrides,
  };
}

describe('Phase 2 #7: Biome Terrain Collision & Tactical Interactions', () => {
  it('resolves per-biome primary landmark colliders and keeps decorative tufts walkable', () => {
    const landmarks: Array<[WorldProp['biomeId'], 0 | 1, string]> = [
      ['land', 1, 'stele'],
      ['sea', 1, 'anchor'],
      ['crypt', 1, 'cauldron'],
      ['volcano', 0, 'pillar'],
      ['heaven', 0, 'pylon'],
    ];

    for (const [biomeId, solidVariant, expectedRole] of landmarks) {
      const solidProp = makeProp({ id: 1, biomeId, variant: solidVariant, size: 60 });
      const col = resolvePropCollider(solidProp);
      expect(col.solid).toBe(true);
      expect(col.role).toBe(expectedRole);
      expect(col.colliderRadius).toBeGreaterThanOrEqual(60 * 0.30);
      expect(col.colliderRadius).toBeLessThanOrEqual(60 * 0.36);

      const decorVariant = (solidVariant === 0 ? 1 : 0) as 0 | 1;
      const decorProp = makeProp({ id: 2, biomeId, variant: decorVariant, size: 60 });
      const decorCol = resolvePropCollider(decorProp);
      expect(decorCol).toEqual({ solid: false, colliderRadius: 0, role: 'decor' });
    }

    expect(
      resolvePropCollider(makeProp({ id: 3, biomeId: 'volcano', variant: 0, size: 0 })),
    ).toEqual({ solid: false, colliderRadius: 0, role: 'decor' });
  });

  it('ensureSafePropLayout clears center/spawn, Tribulation altar, and guarantees >=84px corridors without mutating inputs', () => {
    const w = WORLD_CONFIG.width;
    const h = WORLD_CONFIG.height;
    const altar = { x: w * 0.5 + 260, y: h * 0.5 - 180, radius: 74 };

    const rawProps: WorldProp[] = [
      makeProp({ id: 1, biomeId: 'sea', variant: 1, x: w / 2, y: h / 2, size: 64 }),
      makeProp({ id: 2, biomeId: 'sea', variant: 1, x: w / 2 + 8, y: h / 2 + 6, size: 62 }),
      makeProp({ id: 3, biomeId: 'sea', variant: 1, x: altar.x + 10, y: altar.y - 8, size: 66 }),
      makeProp({ id: 4, biomeId: 'sea', variant: 1, x: altar.x + 18, y: altar.y + 4, size: 60 }),
      makeProp({ id: 5, biomeId: 'sea', variant: 1, x: 420, y: 420, size: 64 }),
      makeProp({ id: 6, biomeId: 'sea', variant: 1, x: 445, y: 430, size: 64 }),
      makeProp({ id: 7, biomeId: 'sea', variant: 0, x: w / 2, y: h / 2, size: 58 }), // decor stays walkable
    ];
    const snapshot = rawProps.map((p) => ({ ...p }));

    const laidOut = ensureSafePropLayout(rawProps, w, h, [altar]);
    expect(rawProps).toEqual(snapshot);
    expect(laidOut).toHaveLength(rawProps.length);

    const solid = laidOut.filter((p) => resolvePropCollider(p).solid);
    expect(solid).toHaveLength(6);

    for (const p of solid) {
      const r = resolvePropCollider(p).colliderRadius;
      // Clear of center/spawn
      expect(Math.hypot(p.x - w / 2, p.y - h / 2)).toBeGreaterThanOrEqual(135 + r);
      // Clear of Tribulation altar
      expect(Math.hypot(p.x - altar.x, p.y - altar.y)).toBeGreaterThanOrEqual(altar.radius + r);
    }

    // Minimum 84px walkable corridor clearance between every solid pair
    for (let i = 0; i < solid.length; i++) {
      for (let j = i + 1; j < solid.length; j++) {
        const a = solid[i]!;
        const b = solid[j]!;
        const rA = resolvePropCollider(a).colliderRadius;
        const rB = resolvePropCollider(b).colliderRadius;
        const edgeGap = Math.hypot(a.x - b.x, a.y - b.y) - (rA + rB);
        expect(edgeGap).toBeGreaterThanOrEqual(MIN_PROP_CORRIDOR_CLEARANCE - 0.01);
      }
    }
  });

  it('resolveCircleTerrainCollision produces smooth tangent sliding without sticking or jitter', () => {
    const pillar = makeProp({ id: 10, biomeId: 'volcano', variant: 0, x: 400, y: 400, size: 64 });
    const decor = makeProp({ id: 11, biomeId: 'volcano', variant: 1, x: 350, y: 400, size: 64 });
    const props = [pillar, decor];
    const pillarR = resolvePropCollider(pillar).colliderRadius;
    const playerR = 13;

    // Passing straight through decor does not collide
    const decorRes = resolveCircleTerrainCollision(350, 400, playerR, props);
    expect(decorRes.collided).toBe(false);
    expect(decorRes.x).toBe(350);
    expect(decorRes.y).toBe(400);

    // Slide diagonally down-right along the upper-left face of the pillar across 5 frames
    let px = 400 - (pillarR + playerR) * 0.9;
    let py = 400 - (pillarR + playerR) * 0.43;
    const startY = py;
    for (let frame = 0; frame < 5; frame++) {
      const res = resolveCircleTerrainCollision(px + 2, py + 3, playerR, props);
      expect(res.collided).toBe(true);
      expect(res.hitPropIds).toEqual([10]);
      const distFromCenter = Math.hypot(res.x - pillar.x, res.y - pillar.y);
      expect(distFromCenter).toBeGreaterThanOrEqual(pillarR + playerR - 1e-4);
      expect(res.y).toBeGreaterThan(py); // Smooth positive tangential progress
      px = res.x;
      py = res.y;
    }
    expect(py).toBeGreaterThan(startY + 6);

    // Wedge between two close solid props resolves without penetrating either
    const leftProp = makeProp({ id: 12, biomeId: 'volcano', variant: 0, x: 200, y: 200, size: 60 });
    const rightProp = makeProp({ id: 13, biomeId: 'volcano', variant: 0, x: 260, y: 200, size: 60 });
    const wedge = resolveCircleTerrainCollision(230, 212, playerR, [leftProp, rightProp], 12);
    expect(wedge.collided).toBe(true);
    expect(Math.hypot(wedge.x - leftProp.x, wedge.y - leftProp.y)).toBeGreaterThanOrEqual(
      resolvePropCollider(leftProp).colliderRadius + playerR - 1e-4,
    );
    expect(Math.hypot(wedge.x - rightProp.x, wedge.y - rightProp.y)).toBeGreaterThanOrEqual(
      resolvePropCollider(rightProp).colliderRadius + playerR - 1e-4,
    );

    // Exact center overlap resolves deterministically without NaN
    const exactOverlap = resolveCircleTerrainCollision(400, 400, playerR, [pillar]);
    expect(Number.isFinite(exactOverlap.x)).toBe(true);
    expect(Number.isFinite(exactOverlap.y)).toBe(true);
    expect(Math.hypot(exactOverlap.x - 400, exactOverlap.y - 400)).toBeCloseTo(
      pillarR + playerR,
      4,
    );
  });

  it('bulletHitsTerrain detects hits on solid props and ignores decorative tufts', () => {
    const stele = makeProp({ id: 21, biomeId: 'land', variant: 1, x: 500, y: 500, size: 60 });
    const lantern = makeProp({ id: 22, biomeId: 'land', variant: 0, x: 650, y: 500, size: 60 });
    const steleR = resolvePropCollider(stele).colliderRadius;

    // Misses far away
    expect(bulletHitsTerrain(400, 500, 5, [stele, lantern])).toBeNull();
    // Passes through decor
    expect(bulletHitsTerrain(650, 500, 5, [stele, lantern])).toBeNull();

    // Hits solid stele
    const hit = bulletHitsTerrain(500 - steleR - 3, 500, 5, [stele, lantern]);
    expect(hit).not.toBeNull();
    expect(hit?.hit).toBe(true);
    expect(hit?.propId).toBe(21);
    expect(hit?.impactX).toBeCloseTo(500 - steleR, 4);
    expect(hit?.impactY).toBeCloseTo(500, 4);
  });

  it('checkDashBonkTerrain stops dashing bolt enemies and inflicts 55F stun + impact damage', () => {
    const pylon = makeProp({ id: 31, biomeId: 'heaven', variant: 0, x: 300, y: 300, size: 60 });
    const pylonR = resolvePropCollider(pylon).colliderRadius;
    const decor = makeProp({ id: 32, biomeId: 'heaven', variant: 1, x: 500, y: 300, size: 60 });

    const dashingBolt = makeEnemy({
      archetype: 'bolt',
      x: 300 - pylonR - 6,
      y: 300,
      dashingFrames: 14,
      dashVx: 320,
      dashVy: 0,
    });
    const bonk = checkDashBonkTerrain(dashingBolt, [decor, pylon]);
    expect(bonk).not.toBeNull();
    expect(bonk?.bonked).toBe(true);
    expect(bonk?.propId).toBe(31);
    expect(bonk?.stunFrames).toBe(BOLT_TERRAIN_BONK_STUN_FRAMES);
    expect(BOLT_TERRAIN_BONK_STUN_FRAMES).toBe(55);
    expect(bonk?.impactDamage).toBeGreaterThan(0);
    expect(dashingBolt.dashingFrames).toBe(0);
    expect(dashingBolt.dashVx).toBe(0);
    expect(dashingBolt.dashVy).toBe(0);
    expect(Math.hypot(dashingBolt.x - pylon.x, dashingBolt.y - pylon.y)).toBeGreaterThanOrEqual(
      pylonR + dashingBolt.radius - 1e-4,
    );

    // Non-dashing bolt or moth enemy does not bonk
    const walkingBolt = makeEnemy({
      archetype: 'bolt',
      x: 300 - pylonR - 6,
      y: 300,
      dashingFrames: 0,
    });
    expect(checkDashBonkTerrain(walkingBolt, [pylon])).toBeNull();

    const dashingMoth = makeEnemy({
      archetype: 'moth',
      x: 300 - pylonR - 6,
      y: 300,
      dashingFrames: 10,
    });
    expect(checkDashBonkTerrain(dashingMoth, [pylon])).toBeNull();
  });

  it('isShelteredByProp evaluates geometric shadow cones behind sea anchors against directional waves', () => {
    const anchor = makeProp({ id: 41, biomeId: 'sea', variant: 1, x: 200, y: 0, size: 60 });
    const coralDecor = makeProp({ id: 42, biomeId: 'sea', variant: 0, x: -200, y: 0, size: 60 });
    const landStele = makeProp({ id: 43, biomeId: 'land', variant: 1, x: 0, y: 200, size: 60 });
    const props = [anchor, coralDecor, landStele];

    // Source (boss_haihuang) at origin (0, 0)
    // Directly behind sea anchor -> sheltered
    expect(isShelteredByProp(320, 0, 0, 0, props, 'sea')).toBe(true);
    // Slightly off-axis but still inside tangent shadow cone (R = 20.4, dp = 200 -> tan ~ 0.1025 -> at x=320 half-width ~32.8)
    expect(isShelteredByProp(320, 22, 0, 0, props, 'sea')).toBe(true);
    // Outside shadow cone -> exposed
    expect(isShelteredByProp(320, 55, 0, 0, props, 'sea')).toBe(false);
    // In front of anchor (between boss and anchor) -> exposed
    expect(isShelteredByProp(120, 0, 0, 0, props, 'sea')).toBe(false);
    // Behind walkable coral decor -> NOT sheltered
    expect(isShelteredByProp(-320, 0, 0, 0, props, 'sea')).toBe(false);
    // Behind land stele when checking sea anchors -> NOT sheltered, unless shelterBiome is 'land' or 'any'
    expect(isShelteredByProp(0, 320, 0, 0, props, 'sea')).toBe(false);
    expect(isShelteredByProp(0, 320, 0, 0, props, 'land')).toBe(true);
    expect(isShelteredByProp(0, 320, 0, 0, props, 'any')).toBe(true);
  });

  it('checkBossChargeHitProp detects boss_rongyan slamming volcano obsidian pillars', () => {
    const pillar = makeProp({ id: 51, biomeId: 'volcano', variant: 0, x: 700, y: 400, size: 64 });
    const magmaDecor = makeProp({ id: 52, biomeId: 'volcano', variant: 1, x: 500, y: 400, size: 64 });
    const landStele = makeProp({ id: 53, biomeId: 'land', variant: 1, x: 300, y: 400, size: 64 });
    const props = [magmaDecor, landStele, pillar];
    const pillarR = resolvePropCollider(pillar).colliderRadius;

    // Colliding with magma decor or land stele does not trigger pillar slam by default
    expect(checkBossChargeHitProp(500, 400, 34, props)).toBeNull();
    expect(checkBossChargeHitProp(300, 400, 34, props)).toBeNull();
    expect(checkBossChargeHitProp(300, 400, 34, props, true)?.propId).toBe(53);

    // Slamming into volcano obsidian pillar triggers 120F self-stun & massive stagger
    const slam = checkBossChargeHitProp(700 - pillarR - 20, 400, 34, props);
    expect(slam).not.toBeNull();
    expect(slam?.hit).toBe(true);
    expect(slam?.propId).toBe(51);
    expect(slam?.stunFrames).toBe(BOSS_PILLAR_BONK_STUN_FRAMES);
    expect(slam?.staggerDamage).toBe(BOSS_PILLAR_BONK_STAGGER);
    expect(slam?.stunFrames).toBe(120);
    expect(slam?.staggerDamage).toBeGreaterThanOrEqual(80);
  });

  it('findResonantCauldrons detects crypt bronze cauldrons inside golden bursts', () => {
    const c1 = makeProp({ id: 61, biomeId: 'crypt', variant: 1, x: 400, y: 400, size: 60 });
    const c2 = makeProp({ id: 62, biomeId: 'crypt', variant: 1, x: 480, y: 420, size: 64 });
    const cFar = makeProp({ id: 63, biomeId: 'crypt', variant: 1, x: 720, y: 400, size: 60 });
    const cryptDecor = makeProp({ id: 64, biomeId: 'crypt', variant: 0, x: 420, y: 410, size: 60 });
    const seaAnchor = makeProp({ id: 65, biomeId: 'sea', variant: 1, x: 410, y: 390, size: 60 });

    const pulses = findResonantCauldrons(430, 400, 108, [c1, c2, cFar, cryptDecor, seaAnchor]);
    expect(pulses.map((p) => p.propId)).toEqual([61, 62]);
    expect(pulses[0]!.x).toBe(400);
    expect(pulses[0]!.y).toBe(400);
    expect(pulses[0]!.pulseRadius).toBeGreaterThanOrEqual(84);
  });
});
