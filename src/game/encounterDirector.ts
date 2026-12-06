import type { BiomeId } from '../config/biomes';
import type { EnemyArchetypeId } from '../config/params';
import type { GameMode } from './types';

export type EnemySpecialKind = 'keg' | 'treasure_imp' | 'elite';
export type EliteAffixId = 'swift' | 'nova' | 'aegis';
export type RushFormationId = 'ring' | 'phalanx' | 'crescent';

export interface EncounterBanner {
  text: string;
  color: string;
  kind: 'rush_warn' | 'rush_go' | 'imp' | 'elite';
}

export interface EncounterSpawnSpec {
  archetype: EnemyArchetypeId;
  x: number;
  y: number;
  specialKind?: EnemySpecialKind;
  affix?: EliteAffixId;
  hpMult: number;
  speedMult: number;
  radiusMult: number;
  telegraphBonusFrames?: number;
  fleeTimerSec?: number;
  impChipsLeft?: number;
}

export interface EncounterState {
  waveNumber: number;
  biomeId: BiomeId;
  mode: GameMode;
  kegTimerSec: number;
  chapterImpTargetWave: 3 | 5;
  impSpawnedThisRun: boolean;
  impSpawnedThisWave: boolean;
  rushEnabledThisWave: boolean;
  rushFormation: RushFormationId;
  rushAngle: number;
  rushWarned: boolean;
  rushWarnTimerSec: number;
  rushSpawned: boolean;
  eliteEnabledThisWave: boolean;
  eliteSpawned: boolean;
}

export interface EncounterStepContext {
  dt: number;
  waveProgress: number; // 0..1 elapsed fraction of current wave
  isBossWave: boolean;
  inActiveTribulation: boolean;
  /** Sentinel guard: values > 10 pause spawns (preserves deterministic Vitest setups). */
  spawnCooldown: number;
  enemyCount: number;
  maxConcurrent: number;
  activeKegCount: number;
  activeImpCount: number;
  playerX: number;
  playerY: number;
  worldWidth: number;
  worldHeight: number;
  worldPadding?: number;
  /** Optional daily-decree overrides (e.g. 0.5 interval / 4 max for 万雷引爆日). */
  kegIntervalMult?: number;
  kegMaxConcurrent?: number;
  rand?: () => number;
}

export interface EncounterStepResult {
  banner: EncounterBanner | null;
  warningDirAngle: number | null;
  spawns: readonly EncounterSpawnSpec[];
}

export const RUSH_WARNING_SEC = 1.4;
export const RUSH_CONCURRENT_HEADROOM = 6;
export const SPAWN_SENTINEL_THRESHOLD = 10;

export const KEG_EXPLOSION_CONFIG = {
  radius: 155,
  chainDmgMult: 2.2,
  comboDepthBonus: 2,
  bossStaggerScale: 0.25,
  hitStopFrames: 5,
  erasesBullets: true,
  breaksArmor: true,
  hpMult: 0.8,
  speedMult: 0.65,
  firstSpawnSec: 6.0,
  intervalSec: 11.0,
  maxConcurrent: 2,
  clusterSteerRange: 260,
  ringColor: '#ff6b4a',
  coreColor: '#ffd463',
} as const;

export const TREASURE_IMP_REWARD = {
  fleeDurationSec: 12.0,
  fleeTargetDist: 220,
  hpMultOfMoth: 3.2,
  speedMultOfMoth: 1.18,
  radiusMult: 1.08,
  maxHitChips: 3,
  stonesPerChip: 1,
  killStones: 12,
  killCrystal: 2,
  killIron: 3,
  killXp: 25,
  bonusSkillDrafts: 1,
  guaranteedMinRarity: 'treasure' as const,
  contactDamage: false,
  color: '#ffd463',
} as const;

export const ELITE_STAT_CONFIG = {
  hpMult: 2.1,
  radiusMult: 1.28,
  dropStones: 4,
  dropCrystal: 1,
  dropXp: 18,
} as const;

export const ELITE_AFFIX_META: Record<
  EliteAffixId,
  {
    id: EliteAffixId;
    label: string;
    color: string;
    shortDesc: string;
    speedMult: number;
    deathBoostSec?: number;
    deathBoostSpeedMult?: number;
    novaRadius?: number;
    novaDmgMult?: number;
    novaBossStaggerScale?: number;
    auraRadius?: number;
    nonGoldenReduction?: number;
  }
> = {
  swift: {
    id: 'swift',
    label: '疾风',
    color: '#68e0f5',
    shortDesc: '移速+25%，击破后赠3秒身法+20%',
    speedMult: 1.25,
    deathBoostSec: 3.0,
    deathBoostSpeedMult: 1.2,
  },
  nova: {
    id: 'nova',
    label: '聚煞',
    color: '#ff8a5c',
    shortDesc: '伏诛触发85px震波清弹，金爆终结反伤妖群',
    speedMult: 1.0,
    novaRadius: 85,
    novaDmgMult: 1.35,
    novaBossStaggerScale: 0.15,
  },
  aegis: {
    id: 'aegis',
    label: '玄盾',
    color: '#c28bff',
    shortDesc: '90px内友妖非金爆减伤25%，金爆瞬破连线',
    speedMult: 0.96,
    auraRadius: 90,
    nonGoldenReduction: 0.25,
  },
};

const RUSH_LABELS: Record<RushFormationId, string> = {
  ring: '妖潮突袭 · 合围花环!',
  phalanx: '妖潮突袭 · 疾锋横阵!',
  crescent: '妖潮突袭 · 天羽箭雨!',
};

const BIOME_RUSH_POOL: Record<BiomeId, readonly RushFormationId[]> = {
  land: ['ring', 'phalanx', 'ring'],
  sea: ['crescent', 'ring', 'crescent'],
  crypt: ['phalanx', 'ring', 'phalanx'],
  volcano: ['phalanx', 'ring', 'phalanx'],
  heaven: ['crescent', 'phalanx', 'ring'],
};

const BIOME_ELITE_ARCHETYPES: Record<BiomeId, readonly EnemyArchetypeId[]> = {
  land: ['iron', 'bolt', 'wisp'],
  sea: ['wisp', 'iron', 'feather'],
  crypt: ['iron', 'wisp', 'iron'],
  volcano: ['bolt', 'iron', 'bolt'],
  heaven: ['bolt', 'wisp', 'iron'],
};

const AFFIX_LIST: readonly EliteAffixId[] = ['swift', 'nova', 'aegis'];

/** Matches ENDLESS_BOSS_ORDER cycle in src/config/bosses.ts (every 5 waves). */
const ENDLESS_BIOME_CYCLE: readonly BiomeId[] = ['land', 'sea', 'crypt', 'volcano', 'heaven'];

const ENDLESS_BIOME_WEIGHTS: Record<BiomeId, Partial<Record<EnemyArchetypeId, number>>> = {
  land: { moth: 34, feather: 20, iron: 16, bolt: 16, wisp: 14 },
  sea: { moth: 20, feather: 34, iron: 14, bolt: 12, wisp: 20 },
  crypt: { moth: 16, feather: 14, iron: 30, bolt: 14, wisp: 26 },
  volcano: { moth: 24, feather: 14, iron: 14, bolt: 34, wisp: 14 },
  heaven: { moth: 16, feather: 22, iron: 20, bolt: 22, wisp: 20 },
};

const EMPTY_SPAWNS: readonly EncounterSpawnSpec[] = Object.freeze([]);
const NOOP_RESULT: EncounterStepResult = Object.freeze({
  banner: null,
  warningDirAngle: null,
  spawns: EMPTY_SPAWNS,
});

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function pickIndex(len: number, rand: () => number): number {
  const r = rand();
  const safe = Number.isFinite(r) ? clamp(r, 0, 0.999999) : 0;
  return Math.floor(safe * len);
}

/** Rotates endless wave archetype weights every 5 waves in lockstep with ENDLESS_BOSS_ORDER. */
export function getEndlessBiomeWeights(waveNumber: number): {
  biomeId: BiomeId;
  weights: Partial<Record<EnemyArchetypeId, number>>;
} {
  const safeWave = Math.max(1, Math.floor(waveNumber));
  const idx = Math.floor((safeWave - 1) / 5) % ENDLESS_BIOME_CYCLE.length;
  const biomeId = ENDLESS_BIOME_CYCLE[idx];
  return {
    biomeId,
    weights: { ...ENDLESS_BIOME_WEIGHTS[biomeId] },
  };
}

export function createEncounterState(): EncounterState {
  return {
    waveNumber: 1,
    biomeId: 'land',
    mode: 'chapter1',
    kegTimerSec: KEG_EXPLOSION_CONFIG.firstSpawnSec,
    chapterImpTargetWave: 3,
    impSpawnedThisRun: false,
    impSpawnedThisWave: false,
    rushEnabledThisWave: false,
    rushFormation: 'ring',
    rushAngle: 0,
    rushWarned: false,
    rushWarnTimerSec: 0,
    rushSpawned: false,
    eliteEnabledThisWave: false,
    eliteSpawned: false,
  };
}

export function resetWaveEncounterState(
  state: EncounterState,
  waveNumber: number,
  biomeId: BiomeId,
  mode: GameMode,
  rand?: () => number,
): void {
  const safeWave = Math.max(1, Math.floor(waveNumber));
  if (safeWave === 1) {
    state.impSpawnedThisRun = false;
    state.chapterImpTargetWave = rand && rand() >= 0.5 ? 5 : 3;
  }
  state.waveNumber = safeWave;
  state.biomeId = mode === 'endless' ? getEndlessBiomeWeights(safeWave).biomeId : biomeId;
  state.mode = mode;
  state.kegTimerSec = KEG_EXPLOSION_CONFIG.firstSpawnSec;
  state.impSpawnedThisWave = false;
  state.rushEnabledThisWave =
    mode === 'endless'
      ? safeWave >= 2 && safeWave % 5 !== 0
      : safeWave === 2 || safeWave === 3 || safeWave === 5;
  const pool = BIOME_RUSH_POOL[state.biomeId];
  state.rushFormation = rand
    ? pool[pickIndex(pool.length, rand)]
    : pool[(safeWave - 1) % pool.length];
  state.rushAngle = rand ? rand() * Math.PI * 2 : ((safeWave * 1.37) % (Math.PI * 2));
  state.rushWarned = false;
  state.rushWarnTimerSec = 0;
  state.rushSpawned = false;
  state.eliteEnabledThisWave =
    mode === 'endless'
      ? safeWave >= 3 && safeWave % 5 !== 0
      : safeWave === 4 || safeWave === 5;
  state.eliteSpawned = false;
}

function buildFormationSpawns(
  formation: RushFormationId,
  biomeId: BiomeId,
  waveNumber: number,
  angle: number,
  px: number,
  py: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  budget: number,
): EncounterSpawnSpec[] {
  if (budget <= 0) return [];
  const list: EncounterSpawnSpec[] = [];
  const pushClamped = (spec: EncounterSpawnSpec): void => {
    if (list.length >= budget) return;
    spec.x = clamp(spec.x, minX, maxX);
    spec.y = clamp(spec.y, minY, maxY);
    list.push(spec);
  };

  if (formation === 'ring') {
    const count = Math.min(budget, waveNumber >= 5 ? 10 : 8);
    const radius = 220;
    for (let i = 0; i < count; i++) {
      const a = angle + (i / count) * Math.PI * 2;
      pushClamped({
        archetype: 'moth',
        x: px + Math.cos(a) * radius,
        y: py + Math.sin(a) * radius,
        hpMult: 0.55,
        speedMult: 1.04,
        radiusMult: 0.94,
      });
    }
    return list;
  }

  if (formation === 'phalanx') {
    const cx = px + Math.cos(angle) * 230;
    const cy = py + Math.sin(angle) * 230;
    const fx = -Math.cos(angle);
    const fy = -Math.sin(angle);
    const rx = -fy;
    const ry = fx;

    // Center volatile powder-keg inviting a single-burst domino wipe
    pushClamped({
      archetype: 'moth',
      x: cx,
      y: cy,
      specialKind: 'keg',
      hpMult: KEG_EXPLOSION_CONFIG.hpMult,
      speedMult: KEG_EXPLOSION_CONFIG.speedMult,
      radiusMult: 1.15,
    });
    // 2 armored front guards
    for (const side of [-1, 1]) {
      pushClamped({
        archetype: 'iron',
        x: cx + fx * 28 + rx * side * 38,
        y: cy + fy * 28 + ry * side * 38,
        hpMult: 0.9,
        speedMult: 1.0,
        radiusMult: 1.0,
      });
    }
    // 4 flanking moths
    for (const offset of [-78, -32, 32, 78]) {
      pushClamped({
        archetype: 'moth',
        x: cx - fx * 26 + rx * offset,
        y: cy - fy * 26 + ry * offset,
        hpMult: 0.72,
        speedMult: 1.06,
        radiusMult: 1.0,
      });
    }
    // Volcano flavor: bonus 2nd powder-keg behind formation
    if (biomeId === 'volcano') {
      pushClamped({
        archetype: 'moth',
        x: cx - fx * 54,
        y: cy - fy * 54,
        specialKind: 'keg',
        hpMult: KEG_EXPLOSION_CONFIG.hpMult,
        speedMult: KEG_EXPLOSION_CONFIG.speedMult,
        radiusMult: 1.15,
      });
    }
    return list;
  }

  // crescent (天羽箭雨)
  const count = Math.min(budget, 5);
  const radius = 240;
  const halfSpread = 0.62;
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
    const a = angle + t * halfSpread;
    pushClamped({
      archetype: 'feather',
      x: px + Math.cos(a) * radius,
      y: py + Math.sin(a) * radius,
      hpMult: 0.85,
      speedMult: 1.0,
      radiusMult: 1.0,
      telegraphBonusFrames: 10,
    });
  }
  return list;
}

/**
 * Pure simulation tick for mid-wave encounters:
 * - Powder-keg enemies (W2+, max 2 concurrent by default)
 * - Treasure imp (once per chapter run on W3/W5; every 3rd non-boss wave in endless)
 * - Formation rush with 1.4s warning (W2/W3/W5 chapter; W2+ non-boss endless)
 * - Mini-elite with readable affix (W4/W5 chapter; W3+ non-boss endless)
 */
export function stepWaveEncounters(
  state: EncounterState,
  ctx: EncounterStepContext,
): EncounterStepResult {
  if (
    ctx.isBossWave ||
    ctx.inActiveTribulation ||
    ctx.spawnCooldown > SPAWN_SENTINEL_THRESHOLD ||
    ctx.dt <= 0
  ) {
    return NOOP_RESULT;
  }

  const rand = ctx.rand ?? Math.random;
  const pad = (ctx.worldPadding ?? 36) + 18;
  const minX = Math.min(ctx.worldWidth * 0.5, pad);
  const maxX = Math.max(minX, ctx.worldWidth - pad);
  const minY = Math.min(ctx.worldHeight * 0.5, pad);
  const maxY = Math.max(minY, ctx.worldHeight - pad);
  const progress = clamp(ctx.waveProgress, 0, 1);

  let spawns: EncounterSpawnSpec[] | null = null;
  let banner: EncounterBanner | null = null;
  let warningDirAngle: number | null = null;
  const addSpawn = (spec: EncounterSpawnSpec): void => {
    if (!spawns) spawns = [];
    spawns.push(spec);
  };
  const spawnedCount = (): number => (spawns ? spawns.length : 0);

  // 1. Volatile powder-keg (爆裂妖丹) on Wave 2+
  if (state.waveNumber >= 2) {
    const rateMult = Math.max(0.25, ctx.kegIntervalMult ?? 1);
    const maxKegs = Math.max(1, Math.floor(ctx.kegMaxConcurrent ?? KEG_EXPLOSION_CONFIG.maxConcurrent));
    state.kegTimerSec -= ctx.dt / rateMult;
    if (state.kegTimerSec <= 0) {
      if (ctx.activeKegCount < maxKegs && ctx.enemyCount + spawnedCount() < ctx.maxConcurrent + 2) {
        const ang = rand() * Math.PI * 2;
        addSpawn({
          archetype: 'moth',
          x: clamp(ctx.playerX + Math.cos(ang) * 205, minX, maxX),
          y: clamp(ctx.playerY + Math.sin(ang) * 205, minY, maxY),
          specialKind: 'keg',
          hpMult: KEG_EXPLOSION_CONFIG.hpMult,
          speedMult: KEG_EXPLOSION_CONFIG.speedMult,
          radiusMult: 1.15,
        });
        state.kegTimerSec = KEG_EXPLOSION_CONFIG.intervalSec;
      } else {
        state.kegTimerSec = 1.5;
      }
    }
  }

  // 2. Mini-elite (精英妖煞) around 25% wave progress on W4/W5 (endless W3+)
  if (state.eliteEnabledThisWave && !state.eliteSpawned && progress >= 0.25) {
    state.eliteSpawned = true;
    const archPool = BIOME_ELITE_ARCHETYPES[state.biomeId];
    const archetype = archPool[pickIndex(archPool.length, rand)];
    const affix = AFFIX_LIST[pickIndex(AFFIX_LIST.length, rand)];
    const meta = ELITE_AFFIX_META[affix];
    const ang = rand() * Math.PI * 2;
    addSpawn({
      archetype,
      x: clamp(ctx.playerX + Math.cos(ang) * 235, minX, maxX),
      y: clamp(ctx.playerY + Math.sin(ang) * 235, minY, maxY),
      specialKind: 'elite',
      affix,
      hpMult: ELITE_STAT_CONFIG.hpMult,
      speedMult: meta.speedMult,
      radiusMult: ELITE_STAT_CONFIG.radiusMult,
    });
    banner = {
      text: `精英降临 · ${meta.label}妖煞!`,
      color: meta.color,
      kind: 'elite',
    };
  }

  // 3. Treasure imp (聚宝灵童) around 32% wave progress
  const impEligible =
    !state.impSpawnedThisWave &&
    ctx.activeImpCount === 0 &&
    (state.mode === 'endless'
      ? state.waveNumber % 3 === 0
      : !state.impSpawnedThisRun &&
        (state.waveNumber === state.chapterImpTargetWave || state.waveNumber === 5));
  if (impEligible && progress >= 0.32) {
    state.impSpawnedThisWave = true;
    state.impSpawnedThisRun = true;
    const ang = rand() * Math.PI * 2;
    addSpawn({
      archetype: 'moth',
      x: clamp(ctx.playerX + Math.cos(ang) * 210, minX, maxX),
      y: clamp(ctx.playerY + Math.sin(ang) * 210, minY, maxY),
      specialKind: 'treasure_imp',
      hpMult: TREASURE_IMP_REWARD.hpMultOfMoth,
      speedMult: TREASURE_IMP_REWARD.speedMultOfMoth,
      radiusMult: TREASURE_IMP_REWARD.radiusMult,
      fleeTimerSec: TREASURE_IMP_REWARD.fleeDurationSec,
      impChipsLeft: TREASURE_IMP_REWARD.maxHitChips,
    });
    banner = {
      text: '聚宝灵童现身 · 速追夺宝!',
      color: TREASURE_IMP_REWARD.color,
      kind: 'imp',
    };
  }

  // 4. Mid-wave formation rush (1.4s warning -> formation spawn)
  if (state.rushEnabledThisWave && !state.rushSpawned) {
    if (!state.rushWarned && progress >= 0.46) {
      state.rushWarned = true;
      state.rushWarnTimerSec = RUSH_WARNING_SEC;
      warningDirAngle = state.rushFormation === 'ring' ? null : state.rushAngle;
      banner = {
        text: RUSH_LABELS[state.rushFormation],
        color: '#ff964f',
        kind: 'rush_warn',
      };
    } else if (state.rushWarned) {
      state.rushWarnTimerSec -= ctx.dt;
      if (state.rushWarnTimerSec <= 0) {
        state.rushSpawned = true;
        const cap = ctx.maxConcurrent + RUSH_CONCURRENT_HEADROOM;
        const budget = Math.max(0, cap - (ctx.enemyCount + spawnedCount()));
        const group = buildFormationSpawns(
          state.rushFormation,
          state.biomeId,
          state.waveNumber,
          state.rushAngle,
          ctx.playerX,
          ctx.playerY,
          minX,
          maxX,
          minY,
          maxY,
          budget,
        );
        for (let i = 0; i < group.length; i++) {
          addSpawn(group[i]);
        }
      }
    }
  }

  if (!spawns && !banner) return NOOP_RESULT;
  return {
    banner,
    warningDirAngle,
    spawns: spawns ?? EMPTY_SPAWNS,
  };
}
