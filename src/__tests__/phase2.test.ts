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
    expect(startPacing.enemySpeedMult).toBeCloseTo(0.56, 2);
    expect(endPacing.enemySpeedMult).toBeCloseTo(0.76, 2);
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

  it('零打断渡劫突破：升级触发天劫不弹窗，黄金满蓄一击破劫清弹化形', () => {
    const engine = createPhase2Engine();
    engine.startNewRun('chapter1', 'land');
    engine.enemies = [];
    engine.spawnCooldown = 999;

    expect(engine.player.evolutionStage).toBe(1);
    expect(engine.peakEvolutionStage).toBe(1);

    // Grant enough XP to reach Lv 3 -> starts Stage 2 tribulation while staying in PLAYING!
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
    expect(engine.tribulation.active).toBe(true);
    expect(engine.tribulation.targetStage).toBe(2);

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

    // Release a golden burst to break the tribulation!
    engine.player.charging = true;
    engine.player.chargeRatio = 0.88;
    engine.releaseBurst();

    expect(engine.tribulation.active).toBe(false);
    expect(engine.player.evolutionStage).toBe(2);
    expect(engine.peakEvolutionStage).toBe(2);
    expect(engine.tribulationsCleared).toBe(1);
    expect(engine.bullets.length).toBe(0);
    expect(engine.phase).toBe('PLAYING');
  });

  it('渡劫倒计时结束若未打出黄金蓄力，触发顺阶晋升兜底绝不卡关或暴毙', () => {
    const engine = createPhase2Engine();
    engine.startNewRun('chapter1', 'land');
    engine.enemies = [];
    engine.spawnCooldown = 999;

    // Trigger Stage 2 tribulation cleanly
    engine.player.level = 3;
    engine.stepFixed();
    expect(engine.tribulation.active).toBe(true);

    // Fast-forward tribulation timer while avoiding lightning strikes
    engine.tribulation.timerSec = 0.01;
    engine.tribulation.strikes = [];
    engine.stepFixed();

    expect(engine.phase).toBe('PLAYING');
    expect(engine.tribulation.active).toBe(false);
    expect(engine.player.evolutionStage).toBe(2);
    expect(engine.tribulationsCleared).toBe(0);
    expect(TRIBULATION_CONFIG.durationSec).toBe(12);
  });

  it('四阶形态实际加成：灵珠高蓄力移速、御剑追击飞剑、仙尊高聚灵速与最大阵半径', () => {
    const engine = createPhase2Engine();
    engine.startNewRun('chapter1', 'land');
    engine.enemies = [];
    engine.spawnCooldown = 999;

    // Stage 1: faster charge mobility & smaller hitbox
    engine.player.charging = true;
    engine.player.chargeRatio = 0.5;
    const orbChargeMove = engine.getPlayerMoveSpeed();
    const orbChargeSec = engine.getChargeDurationSec();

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

    expect(immortalMaxRing).toBeGreaterThan(150); // 134 * 1.16 = 155.44
    expect(immortalChargeSec).toBeLessThan(orbChargeSec);
    expect(orbChargeMove).toBeGreaterThan(immortalChargeMove);

    engine.finalizeRun(true);
    expect(engine.runSummary?.peakStage).toBeDefined();
  });
});
