import type { EnemyArchetypeId } from './params';

export interface WaveDefinition {
  wave: number;
  title: string;
  durationSec: number;
  spawnIntervalSec: number;
  spawnIntervalStartSec?: number;
  batchSize: number;
  batchSizeStart?: number;
  maxConcurrent: number;
  maxConcurrentStart?: number;
  enemySpeedStartMult?: number;
  enemySpeedEndMult?: number;
  bulletSpeedMult?: number;
  telegraphBonusFrames?: number;
  openingCount?: number;
  weights: Partial<Record<EnemyArchetypeId, number>>;
  isBossWave?: boolean;
}

export const ANTI_LULL_COOLDOWN_SEC = 0.45;
export const WAVE_INTRO_GRACE_SEC = 1.6;

export interface WavePacingSnapshot {
  spawnIntervalSec: number;
  batchSize: number;
  maxConcurrent: number;
  enemySpeedMult: number;
  bulletSpeedMult: number;
  telegraphBonusFrames: number;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function computeWavePacing(
  def: WaveDefinition,
  waveProgress: number,
  biomeIndex = 1,
  isEndless = false,
): WavePacingSnapshot {
  const progress = Math.max(0, Math.min(1, waveProgress));
  const rampFloor = isEndless ? 0.55 : Math.min(0.65, Math.max(0, biomeIndex - 1) * 0.22);
  const ep = progress + (1 - progress) * rampFloor;

  const startInt = def.spawnIntervalStartSec ?? def.spawnIntervalSec;
  const startBatch = def.batchSizeStart ?? def.batchSize;
  const startMax = def.maxConcurrentStart ?? def.maxConcurrent;
  const startSpeed = def.enemySpeedStartMult ?? 1.0;
  const endSpeed = def.enemySpeedEndMult ?? 1.0;

  return {
    spawnIntervalSec: lerpNum(startInt, def.spawnIntervalSec, ep),
    batchSize: Math.max(1, Math.round(lerpNum(startBatch, def.batchSize, ep))),
    maxConcurrent: Math.max(1, Math.round(lerpNum(startMax, def.maxConcurrent, ep))),
    enemySpeedMult: lerpNum(startSpeed, endSpeed, ep),
    bulletSpeedMult: lerpNum(def.bulletSpeedMult ?? 1.0, 1.0, rampFloor),
    telegraphBonusFrames: Math.round((def.telegraphBonusFrames ?? 0) * (1 - rampFloor)),
  };
}

export const CHAPTER_1_WAVES: WaveDefinition[] = [
  {
    wave: 1,
    title: '第一波 · 墨煞初涌',
    durationSec: 28,
    spawnIntervalStartSec: 2.6,
    spawnIntervalSec: 1.65,
    batchSizeStart: 1,
    batchSize: 2,
    maxConcurrentStart: 5,
    maxConcurrent: 10,
    enemySpeedStartMult: 0.56,
    enemySpeedEndMult: 0.76,
    bulletSpeedMult: 0.75,
    telegraphBonusFrames: 12,
    openingCount: 2,
    weights: { moth: 100 },
  },
  {
    wave: 2,
    title: '第二波 · 朱羽初现',
    durationSec: 28,
    spawnIntervalStartSec: 1.9,
    spawnIntervalSec: 1.35,
    batchSizeStart: 2,
    batchSize: 3,
    maxConcurrentStart: 10,
    maxConcurrent: 15,
    enemySpeedStartMult: 0.76,
    enemySpeedEndMult: 0.88,
    bulletSpeedMult: 0.78,
    telegraphBonusFrames: 10,
    openingCount: 2,
    weights: { moth: 78, feather: 22 },
  },
  {
    wave: 3,
    title: '第三波 · 铁甲压境',
    durationSec: 30,
    spawnIntervalStartSec: 1.5,
    spawnIntervalSec: 1.15,
    batchSizeStart: 2,
    batchSize: 3,
    maxConcurrentStart: 15,
    maxConcurrent: 20,
    enemySpeedStartMult: 0.88,
    enemySpeedEndMult: 0.96,
    bulletSpeedMult: 0.9,
    telegraphBonusFrames: 5,
    openingCount: 2,
    weights: { moth: 46, feather: 22, iron: 18, bolt: 14 },
  },
  {
    wave: 4,
    title: '第四波 · 奔雷裂阵',
    durationSec: 32,
    spawnIntervalStartSec: 1.24,
    spawnIntervalSec: 1.05,
    batchSizeStart: 3,
    batchSize: 4,
    maxConcurrentStart: 20,
    maxConcurrent: 25,
    enemySpeedStartMult: 0.96,
    enemySpeedEndMult: 1.06,
    bulletSpeedMult: 1.04,
    telegraphBonusFrames: 0,
    openingCount: 3,
    weights: { moth: 32, feather: 20, iron: 18, bolt: 18, wisp: 12 },
  },
  {
    wave: 5,
    title: '第五波 · 万妖合围',
    durationSec: 34,
    spawnIntervalStartSec: 1.12,
    spawnIntervalSec: 0.96,
    batchSizeStart: 3,
    batchSize: 4,
    maxConcurrentStart: 24,
    maxConcurrent: 28,
    enemySpeedStartMult: 1.0,
    enemySpeedEndMult: 1.12,
    bulletSpeedMult: 1.08,
    telegraphBonusFrames: 0,
    openingCount: 3,
    weights: { moth: 24, feather: 20, iron: 16, bolt: 20, wisp: 20 },
  },
  {
    wave: 6,
    title: '劫关 · 玄冥魔尊降临',
    durationSec: 999,
    spawnIntervalSec: 4.5,
    batchSize: 2,
    maxConcurrent: 8,
    enemySpeedStartMult: 0.95,
    enemySpeedEndMult: 1.0,
    bulletSpeedMult: 1.0,
    telegraphBonusFrames: 0,
    openingCount: 0,
    weights: { moth: 65, wisp: 35 },
    isBossWave: true,
  },
];

export function buildEndlessWave(waveNumber: number): WaveDefinition {
  const isBoss = waveNumber % 5 === 0;
  const endInterval = Math.max(0.72, 1.35 - waveNumber * 0.045);
  const endMax = Math.min(34, 16 + waveNumber * 2);
  const endBatch = Math.min(6, 3 + Math.floor(waveNumber / 4));
  const speedEnd = Math.min(1.24, 1.02 + (waveNumber - 1) * 0.025);
  return {
    wave: waveNumber,
    title: isBoss ? `渡劫第 ${waveNumber} 重 · 魔尊再临` : `渡劫第 ${waveNumber} 重`,
    durationSec: isBoss ? 999 : 26 + Math.min(12, waveNumber),
    spawnIntervalStartSec: isBoss ? 4.2 : endInterval + 0.28,
    spawnIntervalSec: isBoss ? 3.8 : endInterval,
    batchSizeStart: isBoss ? 2 : Math.max(2, endBatch - 1),
    batchSize: isBoss ? 2 : endBatch,
    maxConcurrentStart: isBoss ? 6 : Math.max(10, endMax - 5),
    maxConcurrent: isBoss ? 8 : endMax,
    enemySpeedStartMult: isBoss ? 0.95 : Math.max(0.92, speedEnd - 0.08),
    enemySpeedEndMult: isBoss ? 1.02 : speedEnd,
    bulletSpeedMult: 1.0,
    telegraphBonusFrames: 0,
    openingCount: isBoss ? 0 : 3,
    weights: {
      moth: 30,
      feather: 20,
      iron: 18,
      bolt: 18,
      wisp: 14,
    },
    isBossWave: isBoss,
  };
}
