import {
  ARTIFACT_DEFS,
  ARTIFACT_MAP,
  AWAKENED_AFFIX_IDS,
  FURNACE_RECIPES,
  RARITY_META,
  computePowerBreakdown,
  getArtifactPower,
  type ArtifactRarity,
  type ArtifactSlot,
  type AwakenedAffixId,
  type FurnaceTierId,
} from '../config/artifacts';
import {
  ARTIFACT_VARIANTS,
  ARTIFACT_VARIANT_MAP,
  DEFAULT_FRENZY_DURATION_SEC,
  FORGE_CALLOUTS,
  FORGE_RELIC_MAP,
  FRENZY_HAMMER_COOLDOWN_SEC,
  FURNACE_BOARD_PRESETS,
  MAX_ANVIL_LEVEL,
  NORMAL_HAMMER_COOLDOWN_SEC,
  THUNDER_ANVIL_FRENZY_DURATION_SEC,
  getForgeRealmForLevel,
  rollTributeOrder,
  type AnvilStrikeOutcomeType,
  type ArtifactVariantId,
  type ForgeRelicId,
} from '../config/forgeTax';
import { canAffordCraft } from './forge';
import type {
  AnvilSessionState,
  AnvilStrikeResult,
  SaveData,
  TicketBoardEntry,
  TributeOrderState,
} from './types';

export interface AnvilSession200 extends AnvilSessionState {
  frenzyTimeLeftSec: number;
  frenzyDurationSec: number;
  frenzyPeakLevel: number;
  hammerCooldownSec: number;
}

export interface FrenzyTickResult {
  inFrenzy: boolean;
  justEnded: boolean;
  frenzyTimeLeftSec: number;
  hammerCooldownSec: number;
}

const RARITY_RANK: Record<ArtifactRarity, number> = {
  common: 0,
  spirit: 1,
  treasure: 2,
  immortal: 3,
};

const OUTCOME_META: Record<AnvilStrikeOutcomeType, { label: string; color: string }> = {
  mega_success: { label: '鸿蒙神成', color: '#ffd463' },
  great_success: { label: '紫金大成', color: '#c28bff' },
  success: { label: '成器淬锋', color: '#59d2b0' },
  mutate: { label: '天外奇变', color: '#68f0ff' },
  steady: { label: '稳火养气', color: '#9fb0c4' },
  slip: { label: '滑锤走火', color: '#ff964f' },
  shatter: { label: '轰隆炸炉', color: '#ff5d47' },
};

const OUTCOME_ORDER: AnvilStrikeOutcomeType[] = [
  'mega_success',
  'great_success',
  'success',
  'mutate',
  'steady',
  'slip',
  'shatter',
];

const FRENZY_SURGE_DELTAS = [4, 8, 12] as const;
const FRENZY_SMALL_DIPS = [-1, -3] as const;
const FRENZY_BIG_DIPS = [-4, -6] as const;

export function isAnvilInFrenzy(session: AnvilSessionState): boolean {
  const ext = session as Partial<AnvilSession200>;
  if (typeof ext.frenzyTimeLeftSec === 'number') {
    return ext.frenzyTimeLeftSec > 0;
  }
  return session.frenzyStrikesLeft > 0;
}

export function getAnvilFrenzyState(session: AnvilSessionState): {
  inFrenzy: boolean;
  frenzyTimeLeftSec: number;
  frenzyDurationSec: number;
  frenzyPeakLevel: number;
  hammerCooldownSec: number;
} {
  const ext = session as Partial<AnvilSession200>;
  const timeLeft = Math.max(0, ext.frenzyTimeLeftSec ?? 0);
  const duration = Math.max(0, ext.frenzyDurationSec ?? 0);
  const peak = Math.max(0, ext.frenzyPeakLevel ?? session.level);
  const cooldown = Math.max(0, ext.hammerCooldownSec ?? 0);
  return {
    inFrenzy: isAnvilInFrenzy(session),
    frenzyTimeLeftSec: timeLeft,
    frenzyDurationSec: duration,
    frenzyPeakLevel: peak,
    hammerCooldownSec: cooldown,
  };
}

export function tickAnvilFrenzy(
  session: AnvilSessionState,
  dtSec: number,
): FrenzyTickResult {
  const ext = session as AnvilSession200;
  const safeDt = Number.isFinite(dtSec) && dtSec > 0 ? dtSec : 0;

  ext.hammerCooldownSec = Math.max(0, (ext.hammerCooldownSec ?? 0) - safeDt);
  const prevTimeLeft = Math.max(0, ext.frenzyTimeLeftSec ?? 0);

  if (!session.active || session.finished || session.shattered) {
    ext.frenzyTimeLeftSec = 0;
    session.frenzyStrikesLeft = 0;
    return {
      inFrenzy: false,
      justEnded: prevTimeLeft > 0,
      frenzyTimeLeftSec: 0,
      hammerCooldownSec: ext.hammerCooldownSec,
    };
  }

  if (prevTimeLeft > 0) {
    const nextTimeLeft = Math.max(0, prevTimeLeft - safeDt);
    ext.frenzyTimeLeftSec = nextTimeLeft;
    if (nextTimeLeft > 0) {
      session.frenzyStrikesLeft = Math.max(
        1,
        Math.ceil(nextTimeLeft / FRENZY_HAMMER_COOLDOWN_SEC),
      );
      return {
        inFrenzy: true,
        justEnded: false,
        frenzyTimeLeftSec: nextTimeLeft,
        hammerCooldownSec: ext.hammerCooldownSec,
      };
    }

    session.frenzyStrikesLeft = 0;
    return {
      inFrenzy: false,
      justEnded: true,
      frenzyTimeLeftSec: 0,
      hammerCooldownSec: ext.hammerCooldownSec,
    };
  }

  session.frenzyStrikesLeft = 0;
  return {
    inFrenzy: false,
    justEnded: false,
    frenzyTimeLeftSec: 0,
    hammerCooldownSec: ext.hammerCooldownSec,
  };
}

function clampUnit(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(0.999999, n));
}

function pickFrom<T>(arr: readonly T[], rand: () => number): T {
  return arr[Math.floor(clampUnit(rand()) * arr.length)];
}

function hasRelic(save: SaveData, relicId: ForgeRelicId): boolean {
  return save.equippedForgeRelics.includes(relicId);
}

function pickSlotArtifactByRarity(
  slot: ArtifactSlot,
  rarity: ArtifactRarity,
  rand: () => number,
): string {
  const exact = ARTIFACT_DEFS.filter((d) => d.slot === slot && d.rarity === rarity);
  if (exact.length > 0) {
    return pickFrom(exact, rand).id;
  }
  const bySlot = ARTIFACT_DEFS.filter((d) => d.slot === slot);
  return bySlot[0]?.id ?? ARTIFACT_DEFS[0].id;
}

function targetRarityForLevel(level: number): ArtifactRarity {
  if (level >= 90) return 'immortal';
  if (level >= 50) return 'treasure';
  if (level >= 20) return 'spirit';
  return 'common';
}

function rollRandomAffix(rand: () => number): AwakenedAffixId {
  return pickFrom(AWAKENED_AFFIX_IDS, rand);
}

export function computeTicketBoard(
  session: AnvilSessionState,
  save: SaveData,
): TicketBoardEntry[] {
  const preset = FURNACE_BOARD_PRESETS[session.furnaceId];
  const lv = Math.max(0, Math.min(MAX_ANVIL_LEVEL, session.level));
  const p = lv / MAX_ANVIL_LEVEL;
  const inFrenzy = isAnvilInFrenzy(session);
  const hasSkyRuler = hasRelic(save, 'sky_ruler');

  const rawWeights: Record<AnvilStrikeOutcomeType, number> = {
    mega_success: preset.weights.mega_success * Math.max(0.28, 1 - p * 0.72),
    great_success: preset.weights.great_success * Math.max(0.25, 1 - p * 0.75),
    success: preset.weights.success * Math.max(0.22, 1 - p * 0.78),
    mutate: preset.weights.mutate * (0.88 + Math.sin(p * Math.PI) * 0.35),
    steady: preset.weights.steady * Math.max(0.3, 1 - p * 0.7),
    slip: preset.weights.slip + lv * 0.16,
    shatter: preset.weights.shatter + lv * 0.24 + Math.max(0, lv - 90) * 0.14,
  };

  if (hasSkyRuler) {
    rawWeights.shatter *= 0.55;
    rawWeights.slip *= 0.8;
    rawWeights.great_success *= 1.25;
    rawWeights.mutate *= 1.2;
  }

  if (inFrenzy) {
    rawWeights.shatter = 0;
    rawWeights.mega_success = Math.max(4.5, rawWeights.mega_success * 2.2);
    rawWeights.great_success = Math.max(7.0, rawWeights.great_success * 1.45);
    rawWeights.success = Math.max(12.0, rawWeights.success * 1.15);
    rawWeights.mutate = Math.max(8.0, rawWeights.mutate * 1.4);
    rawWeights.steady = 0;
    rawWeights.slip = 20 + p * 14;
  }

  let totalWeight = 0;
  for (const key of OUTCOME_ORDER) {
    rawWeights[key] = Math.max(0, rawWeights[key]);
    totalWeight += rawWeights[key];
  }
  const safeTotal = totalWeight > 0 ? totalWeight : 1;

  return OUTCOME_ORDER.map((outcome) => ({
    outcome,
    label: OUTCOME_META[outcome].label,
    color: OUTCOME_META[outcome].color,
    weight: rawWeights[outcome],
    probability: rawWeights[outcome] / safeTotal,
  }));
}

export function startAnvilSession(
  save: SaveData,
  slot: ArtifactSlot,
  furnaceId: FurnaceTierId,
  rand: () => number,
  existingArtifactId?: string | null,
): AnvilSession200 | null {
  const recipe = FURNACE_RECIPES.find((r) => r.id === furnaceId);
  const preset = FURNACE_BOARD_PRESETS[furnaceId];
  if (!recipe || !preset || !canAffordCraft(save, recipe)) {
    return null;
  }

  const existing = existingArtifactId ? save.ownedArtifacts[existingArtifactId] : undefined;
  const existingDef = existing ? ARTIFACT_MAP[existing.id] : undefined;
  const resolvedSlot = existingDef ? existingDef.slot : slot;
  const resolvedBaseRarity = existingDef ? existingDef.rarity : preset.startRarity;
  const startId = existing
    ? existing.id
    : pickSlotArtifactByRarity(resolvedSlot, preset.startRarity, rand);
  const startLevel = existing ? Math.max(0, Math.min(MAX_ANVIL_LEVEL, existing.level)) : 0;

  save.spiritStones -= recipe.stoneCost;
  save.materials.iron -= recipe.ironCost;
  save.materials.crystal -= recipe.crystalCost;
  save.materials.core -= recipe.coreCost;

  return {
    active: true,
    finished: false,
    shattered: false,
    cracked: false,
    cashedOut: false,
    slot: resolvedSlot,
    furnaceId,
    artifactId: startId,
    existingArtifactId: existing ? existing.id : null,
    baseLevel: startLevel,
    charmProtected: save.materials.charms > 0,
    baseRarity: resolvedBaseRarity,
    level: startLevel,
    affix: existing ? existing.affix : null,
    variant: existing ? (existing.variant ?? null) : null,
    secondaryVariant: existing ? (existing.secondaryVariant ?? null) : null,
    strikesCount: 0,
    combo: 0,
    maxCombo: 0,
    heat: 0,
    frenzyStrikesLeft: 0,
    frenzyTimeLeftSec: 0,
    frenzyDurationSec: 0,
    frenzyPeakLevel: startLevel,
    hammerCooldownSec: 0,
    phoenixRescueUsed: false,
    investedStones: recipe.stoneCost,
    investedIron: recipe.ironCost,
    investedCrystal: recipe.crystalCost,
    investedCore: recipe.coreCost,
    refundedStones: 0,
    refundedIron: 0,
    lastResult: null,
    history: [],
  };
}

/**
 * Toggles charm protection on the active anvil session.
 * Turning protection on requires at least 1 charm in `save.materials.charms`.
 */
export function toggleAnvilCharmProtection(
  session: AnvilSessionState,
  save: SaveData,
): boolean {
  if (session.charmProtected) {
    session.charmProtected = false;
    return false;
  }
  if (save.materials.charms <= 0) {
    session.charmProtected = false;
    return false;
  }
  session.charmProtected = true;
  return true;
}

function rollOutcomeFromBoard(
  board: TicketBoardEntry[],
  rand: () => number,
): AnvilStrikeOutcomeType {
  let cursor = clampUnit(rand());
  for (const entry of board) {
    cursor -= entry.probability;
    if (cursor <= 0 && entry.weight > 0) {
      return entry.outcome;
    }
  }
  const fallback = board.find((e) => e.weight > 0);
  return fallback ? fallback.outcome : 'steady';
}

export interface SessionValuation {
  stones: number;
  tributePoints: number;
  orderMatched: boolean;
  orderBonusStones: number;
  orderBonusTributePoints: number;
  orderBonusCrystal: number;
}

export function doesSessionMatchOrder(
  session: AnvilSessionState,
  order: TributeOrderState,
): boolean {
  if (session.shattered) return false;
  if (order.slot !== 'any' && order.slot !== session.slot) return false;
  if (session.level < order.minLevel) return false;
  if (
    order.requiredVariant &&
    session.variant !== order.requiredVariant &&
    session.secondaryVariant !== order.requiredVariant
  ) {
    return false;
  }
  return true;
}

export function computeSessionValuation(
  session: AnvilSessionState,
  save: SaveData,
): SessionValuation {
  if (session.shattered) {
    return {
      stones: 0,
      tributePoints: 0,
      orderMatched: false,
      orderBonusStones: 0,
      orderBonusTributePoints: 0,
      orderBonusCrystal: 0,
    };
  }

  const preset = FURNACE_BOARD_PRESETS[session.furnaceId];
  const def = ARTIFACT_MAP[session.artifactId];
  const rarityMult = def ? RARITY_META[def.rarity].powerMult : 1;
  const realm = getForgeRealmForLevel(session.level);
  const levelMult = (1 + Math.log2(1 + session.level / 6) * 0.85) * realm.tributeMult;
  const pointLevelMult =
    1 + Math.log2(1 + session.level / 8) * 0.72 + (realm.tributeMult - 1) * 0.45;
  const primaryMult =
    session.variant && ARTIFACT_VARIANT_MAP[session.variant]
      ? ARTIFACT_VARIANT_MAP[session.variant].tributeMult
      : 1;
  const secondaryMult =
    session.secondaryVariant && ARTIFACT_VARIANT_MAP[session.secondaryVariant]
      ? 1 + (ARTIFACT_VARIANT_MAP[session.secondaryVariant].tributeMult - 1) * 0.6
      : 1;
  const affixMult = session.affix ? 1.2 : 1;
  const hasMidas = hasRelic(save, 'midas_seal');
  const midasStoneMult = hasMidas ? 1.25 : 1;
  const midasPointMult = hasMidas ? 1.15 : 1;

  const baseStones = Math.round(
    preset.baseTributeStones *
      rarityMult *
      levelMult *
      primaryMult *
      secondaryMult *
      affixMult *
      midasStoneMult,
  );
  const basePoints = Math.round(
    preset.baseTributePoints *
      (0.75 + rarityMult * 0.35) *
      pointLevelMult *
      (0.75 + primaryMult * 0.25) *
      (session.secondaryVariant ? 1.25 : 1) *
      midasPointMult,
  );

  const orderMatched = doesSessionMatchOrder(session, save.tributeOrder);
  const orderBonusStones = orderMatched ? save.tributeOrder.bonusStones : 0;
  const orderBonusTributePoints = orderMatched
    ? Math.round(save.tributeOrder.bonusTributePoints * midasPointMult)
    : 0;
  const orderBonusCrystal = orderMatched ? save.tributeOrder.bonusCrystal : 0;

  return {
    stones: baseStones + orderBonusStones,
    tributePoints: basePoints + orderBonusTributePoints,
    orderMatched,
    orderBonusStones,
    orderBonusTributePoints,
    orderBonusCrystal,
  };
}

export function executeAnvilStrike(
  session: AnvilSessionState,
  save: SaveData,
  rand: () => number,
): AnvilStrikeResult | null {
  if (!session.active || session.finished || session.shattered) {
    return null;
  }

  const ext = session as AnvilSession200;
  const preset = FURNACE_BOARD_PRESETS[session.furnaceId];
  const wasInFrenzy = isAnvilInFrenzy(session);
  const board = computeTicketBoard(session, save);
  const outcome = rollOutcomeFromBoard(board, rand);

  const fromLevel = session.level;
  const artifactIdBefore = session.artifactId;
  let evolvedRarity: ArtifactRarity | null = null;
  let addedVariant: ArtifactVariantId | null = null;
  let frenzyTriggered = false;
  let phoenixRescued = false;
  let charmRescued = false;
  let shattered = false;
  let cracked = false;
  let crackPenalty = 0;
  let refundedStones = 0;
  let refundedIron = 0;
  let heatGain = preset.heatPerStrike;
  let levelDelta = 0;

  switch (outcome) {
    case 'mega_success': {
      levelDelta = wasInFrenzy ? pickFrom(FRENZY_SURGE_DELTAS, rand) : 3;
      session.level = Math.min(MAX_ANVIL_LEVEL, session.level + levelDelta);
      session.combo += 2;
      heatGain += 12;
      if (!session.affix) {
        session.affix = rollRandomAffix(rand);
      }
      break;
    }
    case 'great_success': {
      levelDelta = wasInFrenzy ? 3 : 2;
      session.level = Math.min(MAX_ANVIL_LEVEL, session.level + levelDelta);
      session.combo += 1;
      heatGain += 6;
      if (!session.affix && rand() < 0.4) {
        session.affix = rollRandomAffix(rand);
      }
      break;
    }
    case 'success': {
      levelDelta = wasInFrenzy ? 2 : 1;
      session.level = Math.min(MAX_ANVIL_LEVEL, session.level + levelDelta);
      session.combo += 1;
      break;
    }
    case 'mutate': {
      const pool = ARTIFACT_VARIANTS.filter(
        (v) => v.id !== session.variant && v.id !== session.secondaryVariant,
      );
      const picked = pickFrom(pool.length > 0 ? pool : ARTIFACT_VARIANTS, rand);
      addedVariant = picked.id;
      if (!session.variant) {
        session.variant = picked.id;
      } else {
        session.secondaryVariant = picked.id;
      }
      save.unlockedVariants[picked.id] = true;
      levelDelta = wasInFrenzy ? 2 : 1;
      session.level = Math.min(MAX_ANVIL_LEVEL, session.level + levelDelta);
      session.combo += 1;
      heatGain += 4;
      break;
    }
    case 'steady': {
      heatGain = Math.round(heatGain * 0.65);
      break;
    }
    case 'slip': {
      if (wasInFrenzy) {
        const isSmallDip = rand() < 0.6;
        levelDelta = isSmallDip
          ? pickFrom(FRENZY_SMALL_DIPS, rand)
          : pickFrom(FRENZY_BIG_DIPS, rand);
      } else {
        levelDelta = -(1 + Math.floor(clampUnit(rand()) * 3));
      }
      session.level = Math.max(0, Math.min(MAX_ANVIL_LEVEL, session.level + levelDelta));
      session.combo = 0;
      heatGain = Math.round(heatGain * 0.5);
      break;
    }
    case 'shatter': {
      if (hasRelic(save, 'phoenix_ash') && !session.phoenixRescueUsed) {
        phoenixRescued = true;
        session.phoenixRescueUsed = true;
        heatGain += 10;
      } else if (session.charmProtected && save.materials.charms > 0) {
        save.materials.charms -= 1;
        charmRescued = true;
        if (save.materials.charms <= 0) {
          session.charmProtected = false;
        }
      } else {
        const floorLevel = session.baseLevel ?? 0;
        crackPenalty = Math.min(Math.max(0, session.level - floorLevel), 12);
        session.level = Math.max(floorLevel, session.level - 12);
        cracked = true;
        shattered = true;
        session.cracked = true;
        session.shattered = true;
        session.finished = true;
        session.active = false;
        session.combo = 0;
        session.frenzyStrikesLeft = 0;
        ext.frenzyTimeLeftSec = 0;
        if (hasRelic(save, 'scrap_alchemist')) {
          refundedStones = Math.max(4, Math.ceil(session.investedStones * 0.5));
          refundedIron = Math.max(2, Math.ceil(session.investedIron * 0.6));
        } else {
          refundedStones = Math.max(4, Math.ceil(session.investedStones * 0.25));
          refundedIron = Math.max(2, Math.ceil(session.investedIron * 0.35));
        }
        save.spiritStones += refundedStones;
        save.materials.iron += refundedIron;
        session.refundedStones += refundedStones;
        session.refundedIron += refundedIron;
        if (session.level > 0 || session.existingArtifactId) {
          preserveSessionArtifactToSave(session, save);
        }
      }
      break;
    }
  }

  if (!shattered) {
    // Evolve artifact rarity & ID up slot tier at +20 / +50 / +90
    const currentDef = ARTIFACT_MAP[session.artifactId];
    const currentRarity = currentDef ? currentDef.rarity : session.baseRarity;
    const goalRarity = targetRarityForLevel(session.level);
    if (RARITY_RANK[goalRarity] > RARITY_RANK[currentRarity]) {
      session.artifactId = pickSlotArtifactByRarity(session.slot, goalRarity, rand);
      evolvedRarity = goalRarity;
    }

    // Update timed Wild Frenzy & heat meter
    if (wasInFrenzy) {
      ext.frenzyPeakLevel = Math.max(ext.frenzyPeakLevel ?? 0, session.level);
      ext.hammerCooldownSec = FRENZY_HAMMER_COOLDOWN_SEC;
    } else {
      if (hasRelic(save, 'blazing_charcoal')) {
        heatGain += 16;
      }
      session.heat += heatGain;
      if (session.heat >= 100) {
        session.heat = 0;
        frenzyTriggered = true;
        const duration = hasRelic(save, 'thunder_anvil')
          ? THUNDER_ANVIL_FRENZY_DURATION_SEC
          : DEFAULT_FRENZY_DURATION_SEC;
        ext.frenzyDurationSec = duration;
        ext.frenzyTimeLeftSec = duration;
        ext.frenzyPeakLevel = Math.max(ext.frenzyPeakLevel ?? 0, session.level);
        ext.hammerCooldownSec = FRENZY_HAMMER_COOLDOWN_SEC;
        session.frenzyStrikesLeft = Math.max(
          1,
          Math.ceil(duration / FRENZY_HAMMER_COOLDOWN_SEC),
        );
      } else {
        ext.hammerCooldownSec = NORMAL_HAMMER_COOLDOWN_SEC;
      }
    }
  }

  session.strikesCount += 1;
  if (session.combo > session.maxCombo) {
    session.maxCombo = session.combo;
  }

  const calloutPool = FORGE_CALLOUTS.outcomes[outcome];
  const pickedCallout = pickFrom(calloutPool, rand);
  let headline = pickedCallout.headline;
  let subline = pickedCallout.subline;
  if (phoenixRescued) {
    headline = '凤凰涅槃救炉！';
    subline = '余烬替你挡下一劫，法宝安然无恙！';
  } else if (charmRescued) {
    headline = '护炉符显威 · 挡下重创！';
    subline = '消耗 1 枚护炉符护住器胚，品阶丝毫无损！';
  } else if (cracked) {
    headline = '炉火失控 · 裂纹跌级';
    subline = '器胚跌落并保留当前品阶，同时返还部分灵石玄铁！';
  } else if (addedVariant) {
    const vDef = ARTIFACT_VARIANT_MAP[addedVariant];
    headline = `奇变 · ${vDef.prefix.replace('·', '')}！`;
    subline = `${vDef.name}焊上器胚：${vDef.effectText}`;
  } else if (evolvedRarity) {
    headline = `器胚升阶 · ${RARITY_META[evolvedRarity].label}！`;
    subline = `蜕变为「${ARTIFACT_MAP[session.artifactId]?.name ?? session.artifactId}」`;
  } else if (wasInFrenzy && outcome === 'mega_success') {
    headline = `狂暴暴涨 +${levelDelta}！`;
    subline = `炉火冲天直飙 +${session.level}，注意见好就收！`;
  } else if (outcome === 'slip') {
    if (wasInFrenzy && levelDelta <= -4) {
      headline = `暴跌震荡 ${levelDelta}！`;
      subline = `狂暴炉火反噬，品阶急坠至 +${session.level}（未碎炉）`;
    } else {
      headline = `滑锤回落 ${levelDelta}！`;
      subline = `品阶从 +${fromLevel} 滑至 +${session.level}，未碎炉可继续敲！`;
    }
  }

  const valuation = computeSessionValuation(session, save);
  const result: AnvilStrikeResult = {
    strikeIndex: session.strikesCount,
    outcome,
    fromLevel,
    toLevel: session.level,
    artifactIdBefore,
    artifactIdAfter: session.artifactId,
    evolvedRarity,
    addedVariant,
    frenzyTriggered,
    phoenixRescued,
    shattered,
    cracked,
    crackPenalty,
    refundedStones,
    refundedIron,
    headline,
    subline,
    combo: session.combo,
    valuationAfter: {
      stones: valuation.stones,
      tributePoints: valuation.tributePoints,
      orderMatched: valuation.orderMatched,
    },
  };

  session.lastResult = result;
  session.history.push(result);
  return result;
}

export interface KeepCashOutResult {
  artifactId: string;
  level: number;
  variant: ArtifactVariantId | null;
  secondaryVariant: ArtifactVariantId | null;
  isNewCodex: boolean;
  equipped: boolean;
  powerBefore: number;
  powerAfter: number;
}

function preserveSessionArtifactToSave(
  session: AnvilSessionState,
  save: SaveData,
): {
  isNewCodex: boolean;
  equipped: boolean;
  powerBefore: number;
  powerAfter: number;
} {
  const powerBefore = computePowerBreakdown(save).totalPower;
  const isNewCodex = !save.codexUnlocked[session.artifactId];
  save.codexUnlocked[session.artifactId] = true;
  if (session.variant) save.unlockedVariants[session.variant] = true;
  if (session.secondaryVariant) save.unlockedVariants[session.secondaryVariant] = true;

  const existing = save.ownedArtifacts[session.artifactId];
  if (!existing) {
    save.ownedArtifacts[session.artifactId] = {
      id: session.artifactId,
      level: session.level,
      affix: session.affix,
      variant: session.variant,
      secondaryVariant: session.secondaryVariant,
    };
  } else {
    existing.level = Math.max(existing.level, session.level);
    if (session.affix && !existing.affix) {
      existing.affix = session.affix;
    }
    if (session.variant) {
      if (!existing.variant) {
        existing.variant = session.variant;
      } else if (existing.variant !== session.variant && !existing.secondaryVariant) {
        existing.secondaryVariant = session.variant;
      }
    }
    if (session.secondaryVariant && existing.variant !== session.secondaryVariant) {
      existing.secondaryVariant = session.secondaryVariant;
    }
  }

  const currentEquippedId = save.equipped[session.slot];
  const currentEquippedPower =
    currentEquippedId && save.ownedArtifacts[currentEquippedId]
      ? getArtifactPower(save.ownedArtifacts[currentEquippedId])
      : -1;
  const candidatePower = getArtifactPower(save.ownedArtifacts[session.artifactId]);
  let equipped = false;
  if (!currentEquippedId || candidatePower >= currentEquippedPower) {
    save.equipped[session.slot] = session.artifactId;
    equipped = true;
  }

  const powerAfter = computePowerBreakdown(save).totalPower;
  if (powerAfter > save.bestPower) {
    save.bestPower = powerAfter;
  }

  return { isNewCodex, equipped, powerBefore, powerAfter };
}

export function cashOutKeepArtifact(
  session: AnvilSessionState,
  save: SaveData,
): KeepCashOutResult | null {
  if (session.shattered || session.cashedOut) return null;

  const ext = session as Partial<AnvilSession200>;
  session.cashedOut = true;
  session.finished = true;
  session.active = false;
  session.frenzyStrikesLeft = 0;
  ext.frenzyTimeLeftSec = 0;

  const { isNewCodex, equipped, powerBefore, powerAfter } = preserveSessionArtifactToSave(
    session,
    save,
  );

  return {
    artifactId: session.artifactId,
    level: save.ownedArtifacts[session.artifactId].level,
    variant: save.ownedArtifacts[session.artifactId].variant ?? null,
    secondaryVariant: save.ownedArtifacts[session.artifactId].secondaryVariant ?? null,
    isNewCodex,
    equipped,
    powerBefore,
    powerAfter,
  };
}

export interface TributeCashOutResult {
  stonesEarned: number;
  tributePointsEarned: number;
  crystalEarned: number;
  orderMatched: boolean;
  newOrder: TributeOrderState;
}

export function cashOutTribute(
  session: AnvilSessionState,
  save: SaveData,
  rand: () => number,
): TributeCashOutResult | null {
  if (session.shattered || session.cashedOut) return null;

  const ext = session as Partial<AnvilSession200>;
  const val = computeSessionValuation(session, save);
  session.cashedOut = true;
  session.finished = true;
  session.active = false;
  session.frenzyStrikesLeft = 0;
  ext.frenzyTimeLeftSec = 0;

  save.codexUnlocked[session.artifactId] = true;
  if (session.variant) save.unlockedVariants[session.variant] = true;
  if (session.secondaryVariant) save.unlockedVariants[session.secondaryVariant] = true;

  save.spiritStones += val.stones;
  save.tributePoints += val.tributePoints;

  let crystalEarned = 0;
  if (val.orderMatched) {
    crystalEarned = val.orderBonusCrystal;
    save.materials.crystal += crystalEarned;
    save.tributeOrder = rollTributeOrder(rand, save.tributeOrder.completedCount + 1);
  }

  const powerAfter = computePowerBreakdown(save).totalPower;
  if (powerAfter > save.bestPower) {
    save.bestPower = powerAfter;
  }

  return {
    stonesEarned: val.stones,
    tributePointsEarned: val.tributePoints,
    crystalEarned,
    orderMatched: val.orderMatched,
    newOrder: save.tributeOrder,
  };
}

export interface RelicToggleResult {
  ok: boolean;
  action: 'unlocked' | 'equipped' | 'unequipped' | 'insufficient' | 'invalid';
  equipped: boolean;
}

export function unlockOrToggleForgeRelic(
  save: SaveData,
  relicId: ForgeRelicId,
): RelicToggleResult {
  const def = FORGE_RELIC_MAP[relicId];
  if (!def) {
    return { ok: false, action: 'invalid', equipped: false };
  }

  if (!save.unlockedForgeRelics.includes(relicId)) {
    if (save.tributePoints < def.cost) {
      return { ok: false, action: 'insufficient', equipped: false };
    }
    save.tributePoints -= def.cost;
    save.unlockedForgeRelics.push(relicId);
    if (!save.equippedForgeRelics.includes(relicId)) {
      save.equippedForgeRelics.push(relicId);
    }
    return { ok: true, action: 'unlocked', equipped: true };
  }

  const idx = save.equippedForgeRelics.indexOf(relicId);
  if (idx >= 0) {
    save.equippedForgeRelics.splice(idx, 1);
    return { ok: true, action: 'unequipped', equipped: false };
  }

  save.equippedForgeRelics.push(relicId);
  return { ok: true, action: 'equipped', equipped: true };
}
