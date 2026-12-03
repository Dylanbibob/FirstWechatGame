import { describe, expect, it } from 'vitest';
import { SynthAudio } from '../audio/SynthAudio';
import {
  ANTI_LULL_COOLDOWN_SEC,
  CHAPTER_1_WAVES,
  computeWavePacing,
} from '../config/chapters';
import {
  EVOLUTION_MAP,
  TRIBULATION_CONFIG,
  getStageUnlockLevels,
  getTitleAvatarStage,
} from '../config/evolution';
import { TUNING } from '../config/params';
import { GameEngine } from '../game/engine';
import { SaveManager } from '../game/storage';
import type {
  AudioContextLike,
  PlatformAdapter,
  PlatformCanvas,
  ViewportMetrics,
} from '../platform/types';

function createPhase2Platform(): PlatformAdapter {
  const storage = new Map<string, string>();
  const metrics: ViewportMetrics = {
    width: 390,
    height: 844,
    dpr: 2,
    safeTop: 20,
    safeBottom: 20,
    capsuleLeft: 280,
    capsuleBottom: 60,
  };
  return {
    kind: 'headless',
    debugEnabled: false,
    getViewport: () => metrics,
    getMainCanvas: () => ({ width: 780, height: 1688, getContext: () => null }) as PlatformCanvas,
    onResize: () => undefined,
    onPointer: () => undefined,
    storageGet: (k) => storage.get(k) ?? null,
    storageSet: (k, v) => {
      storage.set(k, v);
    },
    createAudioContext: () => null as AudioContextLike | null,
    vibrate: () => undefined,
    showRewardedAd: async () => true,
    shareScore: () => undefined,
    uploadScore: () => undefined,
    postOpenData: () => undefined,
    getSharedCanvas: () => null,
    onLifecycle: () => undefined,
    requestFrame: () => 1,
    cancelFrame: () => undefined,
    now: () => 1000,
    getToast: () => null,
  };
}

function createPhase2Engine(): GameEngine {
  const adapter = createPhase2Platform();
  const engine = new GameEngine(adapter, new SynthAudio(adapter, true), new SaveManager(adapter));
  engine.setSeed(123);
  return engine;
}

describe('第二阶段：初期渐进出怪curves与四阶角色渡劫蜕变测试', () => {
  it('初期第1波仅刷墨煞，刷怪频率与移速随波内进度渐进递增，高境自动提速', () => {
    const wave1 = CHAPTER_1_WAVES[0];
    expect(wave1.weights).toEqual({ moth: 100 });

    const startPacing = computeWavePacing(wave1, 0, 1, false);
    const endPacing = computeWavePacing(wave1, 1, 1, false);
    expect(startPacing.enemySpeedMult).toBeCloseTo(0.78, 2);
    expect(endPacing.enemySpeedMult).toBeCloseTo(0.86, 2);
    expect(startPacing.spawnIntervalSec).toBeGreaterThan(endPacing.spawnIntervalSec);
    expect(startPacing.maxConcurrent).toBeLessThan(endPacing.maxConcurrent);
    expect(startPacing.telegraphBonusFrames).toBeGreaterThan(0);

    // High biome starts faster than Biome 1
    const heavenStart = computeWavePacing(wave1, 0, 5, false);
    expect(heavenStart.enemySpeedMult).toBeGreaterThan(startPacing.enemySpeedMult);
    expect(heavenStart.spawnIntervalSec).toBeLessThan(startPacing.spawnIntervalSec);

    // Engine Wave 1 starts with slower moths and Anti-Lull triggers when field is cleared (without breaking test sentinel 999)
    const engine = createPhase2Engine();
    engine.startNewRun('chapter1', 'land');
    expect(engine.enemies.every((e) => e.archetype === 'moth')).toBe(true);

    engine.enemies = [];
    engine.waveTimer = 10;
    engine.spawnCooldown = 2.5;
    engine.stepFixed();
    expect(engine.spawnCooldown).toBeLessThanOrEqual(ANTI_LULL_COOLDOWN_SEC + 0.001);

    // Sentinel cooldown = 999 must stay respected for unit tests
    engine.spawnCooldown = 999;
    engine.stepFixed();
    expect(engine.spawnCooldown).toBeGreaterThan(900);
  });

  it('首页形态随局外总战力进阶，且高战力可提前局内渡劫门槛', () => {
    expect(getTitleAvatarStage(150)).toBe(1);
    expect(getTitleAvatarStage(420)).toBe(2);
    expect(getTitleAvatarStage(1100)).toBe(3);
    expect(getTitleAvatarStage(3200)).toBe(4);

    const lowThresholds = getStageUnlockLevels(150);
    const highThresholds = getStageUnlockLevels(3200);
    expect(lowThresholds).toEqual({ 2: 3, 3: 6, 4: 9 });
    expect(highThresholds[2]).toBeLessThan(lowThresholds[2]);
    expect(highThresholds[4]).toBeLessThan(lowThresholds[4]);
  });

  it('空间心魔渡劫(Scheme B1)：站入灵坛唤出心魔，18s内无伤速斩触发完美渡劫并清弹加悟道', () => {
    const engine = createPhase2Engine();
    engine.startNewRun('chapter1', 'land');
    engine.enemies = [];
    engine.spawnCooldown = 999;

    expect(engine.player.evolutionStage).toBe(1);
    expect(engine.peakEvolutionStage).toBe(1);

    // Grant enough XP to reach Lv 3 -> spawns Stage 2 Tribulation Altar beacon while staying in PLAYING!
    engine.pickups.push({
      x: engine.player.x,
      y: engine.player.y,
      vx: 0,
      vy: 0,
      xp: 60,
      stones: 0,
      lifeFrames: 100,
    });
    engine.stepFixed();
    expect(engine.phase).toBe('PLAYING');
    expect(engine.player.level).toBeGreaterThanOrEqual(3);
    expect(engine.tribulation.active).toBe(false);
    expect(engine.tribulation.mode).toBe('altar_wait');
    expect(engine.isTribulationPendingAltar()).toBe(true);
    expect(engine.tribulation.targetStage).toBe(2);
    expect(engine.tribulation.altarX).toBeGreaterThan(0);

    const altarDist = Math.hypot(
      engine.tribulation.altarX - engine.player.x,
      engine.tribulation.altarY - engine.player.y,
    );
    expect(altarDist).toBeGreaterThanOrEqual(219);
    expect(altarDist).toBeLessThanOrEqual(421);

    // Move player into the altar and hold for altarActivateSec (0.6s) -> spawns Heart Demon
    engine.player.x = engine.tribulation.altarX;
    engine.player.y = engine.tribulation.altarY;
    for (let i = 0; i < 38; i++) {
      engine.stepFixed();
    }
    expect(engine.tribulation.mode).toBe('active');
    expect(engine.tribulation.active).toBe(true);
    expect(engine.isTribulationPendingAltar()).toBe(false);
    expect(engine.tribulation.heartDemon).not.toBeNull();
    expect(engine.tribulation.durationSec).toBe(TRIBULATION_CONFIG.durationSec);

    // Spawn an enemy bullet on screen to verify perfect breakthrough clears bullets
    engine.bullets.push({
      id: 888,
      x: engine.player.x + 110,
      y: engine.player.y,
      vx: 0,
      vy: 0,
      radius: 5,
      color: '#ff6e54',
      lifeFrames: 120,
    });

    // Defeat Heart Demon cleanly (< 10s, 0 hits) -> 100% deterministic perfect breakthrough!
    const demon = engine.tribulation.heartDemon!;
    const draftsBefore = engine.pendingLevelUps;
    demon.hp = 10;
    engine.player.x = demon.x;
    engine.player.y = demon.y + 30;
    engine.player.charging = true;
    engine.player.chargeRatio = 0.9;
    engine.releaseBurst();

    expect(engine.tribulation.active).toBe(false);
    expect(engine.player.evolutionStage).toBe(2);
    expect(engine.peakEvolutionStage).toBe(2);
    expect(engine.tribulationsCleared).toBe(1);
    expect(engine.pendingLevelUps).toBe(draftsBefore + 1);
    expect(engine.bullets.length).toBe(0);
    expect(engine.phase).toBe('PLAYING');
  });

  it('确定性渡劫超时机制：18s未斩心魔触发非致死雷劫反噬(HP>=1)并进入10s冷却，重入斩魔必成', () => {
    const engine = createPhase2Engine();
    engine.startNewRun('chapter1', 'land');
    engine.enemies = [];
    engine.spawnCooldown = 999;

    // Trigger Stage 2 altar beacon and activate it
    engine.player.level = 3;
    engine.stepFixed();
    expect(engine.tribulation.mode).toBe('altar_wait');

    engine.player.x = engine.tribulation.altarX;
    engine.player.y = engine.tribulation.altarY;
    for (let i = 0; i < 38; i++) {
      engine.stepFixed();
    }
    expect(engine.tribulation.active).toBe(true);

    // Force timeout with player at 1 HP, 0 shield -> MUST NOT kill player!
    engine.player.hp = 1;
    engine.player.shield = 0;
    engine.tribulation.elapsedSec = TRIBULATION_CONFIG.durationSec - 0.005;
    engine.tribulation.remainingSec = 0.005;
    engine.tribulation.strikes = [];
    engine.stepFixed();

    expect(engine.phase).toBe('PLAYING');
    expect(engine.player.hp).toBeGreaterThanOrEqual(1);
    expect(engine.player.evolutionStage).toBe(1);
    expect(engine.tribulation.active).toBe(false);
    expect(engine.tribulation.mode).toBe('cooldown');
    expect(engine.tribulation.retryCooldownSec).toBeCloseTo(TRIBULATION_CONFIG.retryCooldownSec, 2);
    expect(engine.isTribulationPendingAltar()).toBe(true);

    // Cooldown expires -> altar beacon re-spawns
    engine.tribulation.retryCooldownSec = 0.01;
    engine.stepFixed();
    expect(engine.tribulation.mode).toBe('altar_wait');

    // Re-enter altar, activate, take 2 hits, defeat Heart Demon -> deterministic mortal ascension!
    engine.player.x = engine.tribulation.altarX;
    engine.player.y = engine.tribulation.altarY;
    for (let i = 0; i < 38; i++) {
      engine.stepFixed();
    }
    expect(engine.tribulation.active).toBe(true);
    engine.tribulation.hitsTaken = 2;
    const demon = engine.tribulation.heartDemon!;
    demon.hp = 10;
    engine.player.x = demon.x;
    engine.player.y = demon.y + 30;
    engine.player.charging = true;
    engine.player.chargeRatio = 0.9;
    engine.releaseBurst();

    expect(engine.phase).toBe('PLAYING');
    expect(engine.tribulation.active).toBe(false);
    expect(engine.player.evolutionStage).toBe(2);
    expect(TRIBULATION_CONFIG.durationSec).toBe(18);
  });

  it('四阶形态实际加成：蓄力无减速满速走位、御剑追击飞剑、仙尊高聚灵速与最大阵半径', () => {
    const engine = createPhase2Engine();
    engine.startNewRun('chapter1', 'land');
    engine.enemies = [];
    engine.spawnCooldown = 999;

    // Stage 1: full movement speed even while charging!
    const orbIdleMove = engine.getPlayerMoveSpeed();
    engine.player.charging = true;
    engine.player.chargeRatio = 0.5;
    const orbChargeMove = engine.getPlayerMoveSpeed();
    const orbChargeSec = engine.getChargeDurationSec();
    expect(orbChargeMove).toBe(orbIdleMove);

    // Advance to Stage 3 Sword Lord
    engine.player.evolutionStage = 3;
    const swordNeedlesBefore = engine.needles.length;
    engine.releaseBurst(); // Mid burst -> spawns 2 homing swords!
    expect(engine.needles.length - swordNeedlesBefore).toBe(EVOLUTION_MAP[3].burstSwords);

    // Advance to Stage 4 Celestial Sovereign
    engine.player.evolutionStage = 4;
    engine.player.charging = true;
    engine.player.chargeRatio = 1.0;
    const immortalMaxRing = engine.getCurrentRingRadius();
    const immortalChargeSec = engine.getChargeDurationSec();
    const immortalChargeMove = engine.getPlayerMoveSpeed();

    expect(immortalMaxRing).toBeGreaterThan(125); // 108 * 1.16 = 125.28
    expect(immortalChargeSec).toBeLessThan(orbChargeSec);
    expect(immortalChargeMove).toBeCloseTo(
      TUNING.playerBaseSpeed * (1 + EVOLUTION_MAP[4].moveSpeedBonus),
      4,
    );

    engine.finalizeRun(true);
    expect(engine.runSummary?.peakStage).toBeDefined();
  });
});
