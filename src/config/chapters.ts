import type { EnemyArchetypeId } from './params';

export interface WaveDefinition {
  wave: number;
  title: string;
  durationSec: number;
  spawnIntervalSec: number;
  batchSize: number;
  maxConcurrent: number;
  weights: Partial<Record<EnemyArchetypeId, number>>;
  isBossWave?: boolean;
}

export const CHAPTER_1_WAVES: WaveDefinition[] = [
  {
    wave: 1,
    title: '第一波 · 墨煞初涌',
    durationSec: 22,
    spawnIntervalSec: 1.55,
    batchSize: 2,
    maxConcurrent: 12,
    weights: { moth: 85, feather: 15 },
  },
  {
    wave: 2,
    title: '第二波 · 朱羽穿云',
    durationSec: 26,
    spawnIntervalSec: 1.45,
    batchSize: 3,
    maxConcurrent: 15,
    weights: { moth: 60, feather: 30, iron: 10 },
  },
  {
    wave: 3,
    title: '第三波 · 铁甲压境',
    durationSec: 28,
    spawnIntervalSec: 1.35,
    batchSize: 3,
    maxConcurrent: 18,
    weights: { moth: 42, feather: 22, iron: 20, bolt: 16 },
  },
  {
    wave: 4,
    title: '第四波 · 奔雷裂阵',
    durationSec: 30,
    spawnIntervalSec: 1.25,
    batchSize: 3,
    maxConcurrent: 20,
    weights: { moth: 32, feather: 20, iron: 18, bolt: 18, wisp: 12 },
  },
  {
    wave: 5,
    title: '第五波 · 万妖合围',
    durationSec: 32,
    spawnIntervalSec: 1.15,
    batchSize: 4,
    maxConcurrent: 24,
    weights: { moth: 28, feather: 20, iron: 18, bolt: 18, wisp: 16 },
  },
  {
    wave: 6,
    title: '劫关 · 玄冥魔尊降临',
    durationSec: 999,
    spawnIntervalSec: 4.5,
    batchSize: 2,
    maxConcurrent: 8,
    weights: { moth: 65, wisp: 35 },
    isBossWave: true,
  },
];

export function buildEndlessWave(waveNumber: number): WaveDefinition {
  const isBoss = waveNumber % 5 === 0;
  return {
    wave: waveNumber,
    title: isBoss ? `渡劫第 ${waveNumber} 重 · 魔尊再临` : `渡劫第 ${waveNumber} 重`,
    durationSec: isBoss ? 999 : 26 + Math.min(12, waveNumber),
    spawnIntervalSec: Math.max(0.72, 1.35 - waveNumber * 0.045),
    batchSize: Math.min(6, 3 + Math.floor(waveNumber / 4)),
    maxConcurrent: Math.min(34, 16 + waveNumber * 2),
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
