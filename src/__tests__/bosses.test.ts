import { describe, expect, it } from 'vitest';
import { BIOME_LIST, WORLD_CONFIG } from '../config/biomes';
import {
  BIOME_BOSS_MAP,
  BOSS_DEFS,
  BOSS_MAP,
  ENDLESS_BOSS_ORDER,
  computeBossEncounterStats,
  getBossDefForEncounter,
  type BossId,
} from '../config/bosses';
import { BOSS_CONFIG, FIXED_DT } from '../config/params';
import {
  computeDamageToBoss,
  createBossEncounterRuntime,
  damageBossTotem,
  isCellSafeInLightningGrid,
  stepBossAi,
} from '../game/bossAi';
import type { BossState } from '../game/types';

function makeBossState(bossId: BossId, overrides: Partial<BossState> = {}): BossState {
  const def = BOSS_MAP[bossId];
  const stats = computeBossEncounterStats(def, def.biomeId, 1);
  return {
    active: true,
    x: 640,
    y: 520,
    targetX: 640,
    targetY: 520,
    radius: def.radius,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    stagger: 0,
    maxStagger: stats.maxStagger,
    weakFrames: 0,
    hitFlashFrames: 0,
    patternIndex: 0,
    patternTimer: 0,
    beamTelegraphFrames: 0,
    beamActiveFrames: 0,
    beamAngle: Math.PI / 2,
    castPoseFrames: 0,
    lockedByRing: false,
    scaleWave: 1,
    phase2: false,
    hazardCooldownSec: 3.2,
    breakCount: 0,
    ...overrides,
  };
}

describe('5 大秘境专属 Boss 与无尽 5 波轮换机制测试', () => {
  it('5 大 Boss 与 5 大秘境一一对应，无尽模式每 5 波确定性轮换', () => {
    expect(BOSS_DEFS).toHaveLength(5);
    expect(BIOME_LIST.map((b) => BIOME_BOSS_MAP[b.id].id)).toEqual([
      'boss_xuanming',
      'boss_haihuang',
      'boss_zhenmu',
      'boss_rongyan',
      'boss_jielei',
    ]);

    for (const def of BOSS_DEFS) {
      expect(def.spriteKey).toBe(def.id);
      expect(def.spritePath).toBe(`assets/sprites/${def.id.replace('_', '-')}.png`);
      expect(def.name.length).toBeGreaterThan(0);
      expect(def.title.length).toBeGreaterThan(0);
      expect(def.callouts.intro.length).toBeGreaterThan(0);
      expect(def.callouts.signature.length).toBeGreaterThan(0);
      expect(getBossDefForEncounter(def.biomeId, 6, 'chapter1').id).toBe(def.id);

      const stats = computeBossEncounterStats(def, def.biomeId, 1);
      expect(stats.maxHp).toBeGreaterThanOrEqual(BOSS_CONFIG.baseHp);
      expect(stats.maxStagger).toBeGreaterThanOrEqual(BOSS_CONFIG.baseStagger);
    }

    // Endless mode rotates deterministically across all 5 Bosses every 5 waves
    const endlessWaves = [5, 10, 15, 20, 25];
    expect(
      endlessWaves.map((w) => getBossDefForEncounter('land', w, 'endless').id),
    ).toEqual([...ENDLESS_BOSS_ORDER]);
    // Wraps cleanly at wave 30 back to boss_xuanming
    expect(getBossDefForEncounter('heaven', 30, 'endless').id).toBe('boss_xuanming');
    expect(getBossDefForEncounter('sea', 35, 'endless').id).toBe('boss_haihuang');
  });

  it('玄冥魔尊 (land): 螺旋弹幕、预警扫射魔光与召唤小怪生效', () => {
    const boss = makeBossState('boss_xuanming');
    const runtime = createBossEncounterRuntime('boss_xuanming', boss);

    // Pattern 0: spiral ring
    const p0 = stepBossAi({
      boss,
      runtime,
      playerX: 640,
      playerY: 760,
      playerRadius: 13,
      worldWidth: WORLD_CONFIG.width,
      worldHeight: WORLD_CONFIG.height,
      simTimeSec: 1,
      enemyCount: 0,
    });
    expect(p0.bullets).toHaveLength(10);

    // Pattern 1: sweeping beam telegraph -> active hit check
    boss.patternTimer = 0;
    const p1 = stepBossAi({
      boss,
      runtime,
      playerX: 640,
      playerY: 760,
      playerRadius: 13,
      worldWidth: WORLD_CONFIG.width,
      worldHeight: WORLD_CONFIG.height,
      simTimeSec: 2,
      enemyCount: 0,
    });
    expect(boss.beamTelegraphFrames).toBe(54);
    expect(p1.callout?.text).toContain('玄冥魔光');

    let beamHitObserved = false;
    for (let f = 0; f < 75; f++) {
      const r = stepBossAi({
        boss,
        runtime,
        playerX: boss.x + Math.cos(boss.beamAngle) * 180,
        playerY: boss.y + Math.sin(boss.beamAngle) * 180,
        playerRadius: 13,
        worldWidth: WORLD_CONFIG.width,
        worldHeight: WORLD_CONFIG.height,
        simTimeSec: 2 + f * FIXED_DT,
        enemyCount: 0,
      });
      if (r.directPlayerHit) beamHitObserved = true;
    }
    expect(beamHitObserved).toBe(true);

    // Pattern 2: minion summon
    boss.beamActiveFrames = 0;
    boss.patternTimer = 0;
    const p2 = stepBossAi({
      boss,
      runtime,
      playerX: 640,
      playerY: 760,
      playerRadius: 13,
      worldWidth: WORLD_CONFIG.width,
      worldHeight: WORLD_CONFIG.height,
      simTimeSec: 4,
      enemyCount: 2,
    });
    expect(p2.minions).toHaveLength(2);
  });

  it('归墟海皇 (sea): 全屏怒涛尊重岩石掩体判定、深渊漩涡牵引与触须扇形重砸', () => {
    const boss = makeBossState('boss_haihuang');
    const runtime = createBossEncounterRuntime('boss_haihuang', boss);

    // Pattern 0: tidal push telegraph -> active push
    stepBossAi({
      boss,
      runtime,
      playerX: 640,
      playerY: 780,
      playerRadius: 13,
      worldWidth: WORLD_CONFIG.width,
      worldHeight: WORLD_CONFIG.height,
      simTimeSec: 1,
      enemyCount: 0,
    });
    expect(runtime.tidalPush.active).toBe(true);

    // Advance past telegraph (36F)
    for (let f = 0; f < 36; f++) {
      stepBossAi({
        boss,
        runtime,
        playerX: 640,
        playerY: 780,
        playerRadius: 13,
        worldWidth: WORLD_CONFIG.width,
        worldHeight: WORLD_CONFIG.height,
        simTimeSec: 1 + f * FIXED_DT,
        enemyCount: 0,
      });
    }

    // Exposed player gets pushed
    const exposedRes = stepBossAi({
      boss,
      runtime,
      playerX: 640,
      playerY: 780,
      playerRadius: 13,
      worldWidth: WORLD_CONFIG.width,
      worldHeight: WORLD_CONFIG.height,
      simTimeSec: 2,
      enemyCount: 0,
      isSheltered: () => false,
    });
    expect(Math.hypot(exposedRes.pushVelocity.vx, exposedRes.pushVelocity.vy)).toBeGreaterThan(200);

    // Sheltered player behind rock receives zero tidal push!
    const shelteredRes = stepBossAi({
      boss,
      runtime,
      playerX: 640,
      playerY: 780,
      playerRadius: 13,
      worldWidth: WORLD_CONFIG.width,
      worldHeight: WORLD_CONFIG.height,
      simTimeSec: 2.02,
      enemyCount: 0,
      isSheltered: () => true,
    });
    expect(shelteredRes.pushVelocity).toEqual({ vx: 0, vy: 0 });

    // Clear tidal push and trigger Pattern 1: abyssal vortex pull
    runtime.tidalPush.active = false;
    boss.patternTimer = 0;
    stepBossAi({
      boss,
      runtime,
      playerX: 640,
      playerY: 780,
      playerRadius: 13,
      worldWidth: WORLD_CONFIG.width,
      worldHeight: WORLD_CONFIG.height,
      simTimeSec: 3,
      enemyCount: 0,
    });
    expect(runtime.vortex.active).toBe(true);
    const pullRes = stepBossAi({
      boss,
      runtime,
      playerX: runtime.vortex.x + 160,
      playerY: runtime.vortex.y,
      playerRadius: 13,
      worldWidth: WORLD_CONFIG.width,
      worldHeight: WORLD_CONFIG.height,
      simTimeSec: 3.1,
      enemyCount: 0,
    });
    expect(pullRes.pushVelocity.vx).toBeLessThan(-50);

    // Clear vortex and trigger Pattern 2: tentacle cone slam
    runtime.vortex.active = false;
    boss.patternTimer = 0;
    stepBossAi({
      boss,
      runtime,
      playerX: boss.x,
      playerY: boss.y + 180,
      playerRadius: 13,
      worldWidth: WORLD_CONFIG.width,
      worldHeight: WORLD_CONFIG.height,
      simTimeSec: 4,
      enemyCount: 0,
    });
    expect(runtime.tentacleCone.active).toBe(true);

    let slamHit = false;
    for (let f = 0; f < 50; f++) {
      const r = stepBossAi({
        boss,
        runtime,
        playerX: boss.x + Math.cos(runtime.tentacleCone.angle) * 160,
        playerY: boss.y + Math.sin(runtime.tentacleCone.angle) * 160,
        playerRadius: 13,
        worldWidth: WORLD_CONFIG.width,
        worldHeight: WORLD_CONFIG.height,
        simTimeSec: 4 + f * FIXED_DT,
        enemyCount: 0,
      });
      if (r.directPlayerHit) slamHit = true;
    }
    expect(slamHit).toBe(true);
  });

  it('青铜镇墓尊 (crypt): 3 面旋盾按角度格挡正面攻击，击碎 2 盏咒灯图腾造成重度失衡与破绽', () => {
    const boss = makeBossState('boss_zhenmu');
    const runtime = createBossEncounterRuntime('boss_zhenmu', boss);

    expect(runtime.shieldAngles).toHaveLength(3);
    expect(runtime.totems).toHaveLength(2);

    // Hit directly into shield 0 angle -> blocked!
    const shieldAngle = runtime.shieldAngles[0];
    const blocked = computeDamageToBoss(
      runtime,
      boss,
      boss.x + Math.cos(shieldAngle) * 120,
      boss.y + Math.sin(shieldAngle) * 120,
      60,
      false,
    );
    expect(blocked.blocked).toBe(true);
    expect(blocked.blockReason).toBe('bronze_shield');
    expect(blocked.finalDamage).toBe(0);

    // Hit through unshielded gap (between shield 0 and shield 1: +PI/3) -> lands cleanly!
    const gapAngle = shieldAngle + Math.PI / 3;
    const landed = computeDamageToBoss(
      runtime,
      boss,
      boss.x + Math.cos(gapAngle) * 120,
      boss.y + Math.sin(gapAngle) * 120,
      60,
      false,
    );
    expect(landed.blocked).toBe(false);
    expect(landed.finalDamage).toBeGreaterThan(0);

    // Shields orbit over time
    const prevAngle = runtime.shieldAngles[0];
    stepBossAi({
      boss,
      runtime,
      playerX: 640,
      playerY: 780,
      playerRadius: 13,
      worldWidth: WORLD_CONFIG.width,
      worldHeight: WORLD_CONFIG.height,
      simTimeSec: 1,
      enemyCount: 0,
    });
    expect(runtime.shieldAngles[0]).not.toBeCloseTo(prevAngle, 4);

    // Destroy 1st linked curse-lantern totem -> heavy stagger + weak opening
    const totem1 = runtime.totems[0];
    const totemRes = damageBossTotem(runtime, boss, totem1.id, totem1.maxHp + 50, true);
    expect(totemRes.destroyed).toBe(true);
    expect(totemRes.staggerDelta).toBeGreaterThanOrEqual(55);
    expect(boss.stagger).toBeGreaterThanOrEqual(totemRes.staggerDelta);
    expect(boss.weakFrames).toBeGreaterThanOrEqual(120);
    expect(totemRes.remainingTotems).toBe(1);

    // During weakFrames opening, even hitting a shield angle bypasses shield!
    const weakHit = computeDamageToBoss(
      runtime,
      boss,
      boss.x + Math.cos(runtime.shieldAngles[0]) * 120,
      boss.y + Math.sin(runtime.shieldAngles[0]) * 120,
      60,
      true,
    );
    expect(weakHit.blocked).toBe(false);
    expect(weakHit.finalDamage).toBeGreaterThan(0);
  });

  it('焚天熔岩龙 (volcano): 3 段蓄力俯冲、残留熔岩池与撞击黑曜石柱自晕 120F 机制', () => {
    const boss = makeBossState('boss_rongyan');
    const runtime = createBossEncounterRuntime('boss_rongyan', boss);

    // Pattern 0 starts 3-step dive charge
    stepBossAi({
      boss,
      runtime,
      playerX: 640,
      playerY: 820,
      playerRadius: 13,
      worldWidth: WORLD_CONFIG.width,
      worldHeight: WORLD_CONFIG.height,
      simTimeSec: 1,
      enemyCount: 0,
    });
    expect(runtime.dive.phase).toBe('telegraph');
    expect(runtime.dive.step).toBe(1);
    expect(runtime.dive.totalSteps).toBe(3);

    // Run full 3-step dive without pillar collision -> drops lava pools and cycles step 1 -> 2 -> 3 -> recover -> idle
    const seenSteps = new Set<number>();
    for (let f = 0; f < 240; f++) {
      seenSteps.add(runtime.dive.step);
      stepBossAi({
        boss,
        runtime,
        playerX: 640,
        playerY: 960,
        playerRadius: 13,
        worldWidth: WORLD_CONFIG.width,
        worldHeight: WORLD_CONFIG.height,
        simTimeSec: 1 + f * FIXED_DT,
        enemyCount: 0,
        hitsObsidianPillar: () => false,
      });
      if (runtime.dive.phase === 'idle') break;
    }
    expect(seenSteps.has(1)).toBe(true);
    expect(seenSteps.has(2)).toBe(true);
    expect(seenSteps.has(3)).toBe(true);
    expect(runtime.lavaPools.length).toBeGreaterThan(0);

    // Trigger another dive and collide with an obsidian pillar during dash -> 120F self-stun & huge stagger!
    boss.patternIndex = 0;
    boss.patternTimer = 0;
    const prevStagger = boss.stagger;
    let stunnedOnPillar = false;
    let stunResultFrames = 0;
    let staggerGain = 0;

    for (let f = 0; f < 80; f++) {
      const r = stepBossAi({
        boss,
        runtime,
        playerX: 640,
        playerY: 960,
        playerRadius: 13,
        worldWidth: WORLD_CONFIG.width,
        worldHeight: WORLD_CONFIG.height,
        simTimeSec: 6 + f * FIXED_DT,
        enemyCount: 0,
        hitsObsidianPillar: () => runtime.dive.phase === 'dashing',
      });
      if (r.selfStunFrames === 120) {
        stunnedOnPillar = true;
        stunResultFrames = r.selfStunFrames;
        staggerGain = r.staggerDelta;
        break;
      }
    }
    expect(stunnedOnPillar).toBe(true);
    expect(stunResultFrames).toBe(120);
    expect(runtime.dive.phase).toBe('stunned');
    expect(runtime.dive.stunFrames).toBe(120);
    expect(boss.weakFrames).toBeGreaterThanOrEqual(120);
    expect(staggerGain).toBeGreaterThanOrEqual(80);
    expect(boss.stagger).toBe(prevStagger + staggerGain);
  });

  it('太虚劫雷尊 (heaven): 全屏棋盘天劫安全格判定与阴阳极性护盾破防机制', () => {
    const boss = makeBossState('boss_jielei');
    const runtime = createBossEncounterRuntime('boss_jielei', boss);

    expect(runtime.polarity.active).toBe(true);
    expect(runtime.polarity.phase).toBe('yin');
    expect(runtime.polarity.broken).toBe(false);

    // Standard non-golden / same-phase strike deals 25% chip-through without breaking barrier
    const chipped = computeDamageToBoss(runtime, boss, 640, 680, 75, false, {
      attackPolarity: 'yin',
    });
    expect(chipped.blocked).toBe(false);
    expect(chipped.blockReason).toBeNull();
    expect(chipped.finalDamage).toBeGreaterThan(0);
    expect(chipped.finalDamage).toBeLessThan(Math.round(75 * 0.65));
    expect(runtime.polarity.broken).toBe(false);

    // Opposite-phase strike ('yang' vs 'yin') shatters barrier!
    const oppositeBreak = computeDamageToBoss(runtime, boss, 640, 680, 75, false, {
      attackPolarity: 'yang',
    });
    expect(oppositeBreak.blocked).toBe(false);
    expect(oppositeBreak.barrierShattered).toBe(true);
    expect(runtime.polarity.broken).toBe(true);
    expect(oppositeBreak.finalDamage).toBeGreaterThan(0);

    // Wait for polarity timer switch -> flips to 'yang' and reforms barrier, then golden burst shatters it
    runtime.polarity.switchTimerFrames = 1;
    stepBossAi({
      boss,
      runtime,
      playerX: 100,
      playerY: 100,
      playerRadius: 13,
      worldWidth: WORLD_CONFIG.width,
      worldHeight: WORLD_CONFIG.height,
      simTimeSec: 1,
      enemyCount: 0,
    });
    expect(runtime.polarity.phase).toBe('yang');
    expect(runtime.polarity.broken).toBe(false);

    const goldenBreak = computeDamageToBoss(runtime, boss, 640, 680, 90, true);
    expect(goldenBreak.blocked).toBe(false);
    expect(goldenBreak.barrierShattered).toBe(true);
    expect(runtime.polarity.broken).toBe(true);

    // Checkerboard lightning grid: safeParity cell avoids hit, danger cell gets hit!
    boss.patternIndex = 0;
    boss.patternTimer = 0;
    stepBossAi({
      boss,
      runtime,
      playerX: 100,
      playerY: 100,
      playerRadius: 13,
      worldWidth: WORLD_CONFIG.width,
      worldHeight: WORLD_CONFIG.height,
      simTimeSec: 2,
      enemyCount: 0,
    });
    expect(runtime.lightningGrid.active).toBe(true);

    const grid = runtime.lightningGrid;
    const safeCol = grid.safeParity; // row 0, col === safeParity -> (col+0)%2 === safeParity
    const dangerCol = grid.safeParity === 0 ? 1 : 0;
    const safeX = (safeCol + 0.5) * grid.cellWidth;
    const dangerX = (dangerCol + 0.5) * grid.cellWidth;
    const cellY = 0.5 * grid.cellHeight;

    expect(isCellSafeInLightningGrid(grid, safeX, cellY)).toBe(true);
    expect(isCellSafeInLightningGrid(grid, dangerX, cellY)).toBe(false);

    // Advance until 1 frame before detonation, test safe cell
    const savedWarn = grid.warnFrames;
    for (let f = 0; f < savedWarn - 1; f++) {
      stepBossAi({
        boss,
        runtime,
        playerX: safeX,
        playerY: cellY,
        playerRadius: 13,
        worldWidth: WORLD_CONFIG.width,
        worldHeight: WORLD_CONFIG.height,
        simTimeSec: 2.1 + f * FIXED_DT,
        enemyCount: 0,
      });
    }
    const safeResult = stepBossAi({
      boss,
      runtime,
      playerX: safeX,
      playerY: cellY,
      playerRadius: 13,
      worldWidth: WORLD_CONFIG.width,
      worldHeight: WORLD_CONFIG.height,
      simTimeSec: 3.5,
      enemyCount: 0,
    });
    expect(safeResult.directPlayerHit).toBe(false);

    // Trigger another grid and stand in a danger cell on detonation frame -> directPlayerHit = true
    boss.patternIndex = 0;
    boss.patternTimer = 0;
    stepBossAi({
      boss,
      runtime,
      playerX: dangerX,
      playerY: cellY,
      playerRadius: 13,
      worldWidth: WORLD_CONFIG.width,
      worldHeight: WORLD_CONFIG.height,
      simTimeSec: 4,
      enemyCount: 0,
    });
    const nextDangerX = ((runtime.lightningGrid.safeParity === 0 ? 1 : 0) + 0.5) * grid.cellWidth;
    let dangerHit = false;
    for (let f = 0; f < runtime.lightningGrid.maxWarnFrames + 2; f++) {
      const r = stepBossAi({
        boss,
        runtime,
        playerX: nextDangerX,
        playerY: cellY,
        playerRadius: 13,
        worldWidth: WORLD_CONFIG.width,
        worldHeight: WORLD_CONFIG.height,
        simTimeSec: 4.1 + f * FIXED_DT,
        enemyCount: 0,
      });
      if (r.directPlayerHit) dangerHit = true;
    }
    expect(dangerHit).toBe(true);
  });
});
