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
  FORGE_CALLOUTS,
  FORGE_RELIC_MAP,
  FURNACE_BOARD_PRESETS,
  MAX_ANVIL_LEVEL,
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
  shatter: { label: '轰隆炸炉', color: '#ff5d47' },
};

const OUTCOME_ORDER: AnvilStrikeOutcomeType[] = [
  'mega_success',
  'great_success',
  'success',
  'mutate',
  'steady',
  'shatter',
];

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
  if (level >= 9) return 'immortal';
  if (level >= 6) return 'treasure';
  if (level >= 3) return 'spirit';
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
  const lv = Math.max(0, session.level);
  const inFrenzy = session.frenzyStrikesLeft > 0;
  const hasSkyRuler = hasRelic(save, 'sky_ruler');

  const rawWeights: Record<AnvilStrikeOutcomeType, number> = {
    mega_success: preset.weights.mega_success,
    great_success: preset.weights.great_success * Math.max(0.7, 1 - lv * 0.02),
    success: preset.weights.success * Math.max(0.55, 1 - lv * 0.035),
    mutate: preset.weights.mutate * (1 + lv * 0.02),
    steady: preset.weights.steady * Math.max(0.6, 1 - lv * 0.02),
    shatter: preset.weights.shatter + lv * 2.2,
  };

  if (hasSkyRuler) {
    rawWeights.shatter *= 0.55;
    rawWeights.great_success *= 1.25;
    rawWeights.mutate *= 1.2;
  }

  if (inFrenzy) {
    rawWeights.shatter = 0;
    rawWeights.mega_success *= 1.65;
    rawWeights.great_success *= 1.35;
    rawWeights.mutate *= 1.3;
    rawWeights.steady *= 0.4;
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
): AnvilSessionState | null {
  const recipe = FURNACE_RECIPES.find((r) => r.id === furnaceId);
  const preset = FURNACE_BOARD_PRESETS[furnaceId];
  if (!recipe || !preset || !canAffordCraft(save, recipe)) {
    return null;
  }

  save.spiritStones -= recipe.stoneCost;
  save.materials.iron -= recipe.ironCost;
  save.materials.crystal -= recipe.crystalCost;
  save.materials.core -= recipe.coreCost;

  const startId = pickSlotArtifactByRarity(slot, preset.startRarity, rand);

  return {
    active: true,
    finished: false,
    shattered: false,
    cashedOut: false,
    slot,
    furnaceId,
    artifactId: startId,
    baseRarity: preset.startRarity,
    level: 0,
    affix: null,
    variant: null,
    secondaryVariant: null,
    strikesCount: 0,
    combo: 0,
    maxCombo: 0,
    heat: 0,
    frenzyStrikesLeft: 0,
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
  const levelMult = 1 + session.level * 0.35;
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
      (1 + session.level * 0.16) *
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

  const preset = FURNACE_BOARD_PRESETS[session.furnaceId];
  const wasInFrenzy = session.frenzyStrikesLeft > 0;
  const board = computeTicketBoard(session, save);
  const outcome = rollOutcomeFromBoard(board, rand);

  const fromLevel = session.level;
  const artifactIdBefore = session.artifactId;
  let evolvedRarity: ArtifactRarity | null = null;
  let addedVariant: ArtifactVariantId | null = null;
  let frenzyTriggered = false;
  let phoenixRescued = false;
  let shattered = false;
  let refundedStones = 0;
  let refundedIron = 0;
  let heatGain = preset.heatPerStrike;

  switch (outcome) {
    case 'mega_success': {
      session.level = Math.min(MAX_ANVIL_LEVEL, session.level + 3);
      session.combo += 2;
      heatGain += 12;
      if (!session.affix) {
        session.affix = rollRandomAffix(rand);
      }
      break;
    }
    case 'great_success': {
      session.level = Math.min(MAX_ANVIL_LEVEL, session.level + 2);
      session.combo += 1;
      heatGain += 6;
      if (!session.affix && rand() < 0.4) {
        session.affix = rollRandomAffix(rand);
      }
      break;
    }
    case 'success': {
      session.level = Math.min(MAX_ANVIL_LEVEL, session.level + 1);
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
      session.level = Math.min(MAX_ANVIL_LEVEL, session.level + 1);
      session.combo += 1;
      heatGain += 4;
      break;
    }
    case 'steady': {
      heatGain = Math.round(heatGain * 0.65);
      break;
    }
    case 'shatter': {
      if (hasRelic(save, 'phoenix_ash') && !session.phoenixRescueUsed) {
        phoenixRescued = true;
        session.phoenixRescueUsed = true;
        heatGain += 10;
      } else {
        shattered = true;
        session.shattered = true;
        session.finished = true;
        session.active = false;
        session.combo = 0;
        if (hasRelic(save, 'scrap_alchemist')) {
          refundedStones = Math.max(2, Math.ceil(session.investedStones * 0.35));
          refundedIron = Math.max(1, Math.ceil(session.investedIron * 0.5));
        } else {
          refundedIron = 1;
        }
        save.spiritStones += refundedStones;
        save.materials.iron += refundedIron;
        session.refundedStones += refundedStones;
        session.refundedIron += refundedIron;
      }
      break;
    }
  }

  if (!shattered) {
    // Evolve artifact rarity & ID up slot tier at +3 / +6 / +9
    const currentDef = ARTIFACT_MAP[session.artifactId];
    const currentRarity = currentDef ? currentDef.rarity : session.baseRarity;
    const goalRarity = targetRarityForLevel(session.level);
    if (RARITY_RANK[goalRarity] > RARITY_RANK[currentRarity]) {
      session.artifactId = pickSlotArtifactByRarity(session.slot, goalRarity, rand);
      evolvedRarity = goalRarity;
    }

    // Update frenzy & heat meter
    if (wasInFrenzy) {
      session.frenzyStrikesLeft = Math.max(0, session.frenzyStrikesLeft - 1);
    } else {
      if (hasRelic(save, 'blazing_charcoal')) {
        heatGain += 16;
      }
      session.heat += heatGain;
      if (session.heat >= 100) {
        session.heat = 0;
        frenzyTriggered = true;
        session.frenzyStrikesLeft = hasRelic(save, 'thunder_anvil') ? 4 : 3;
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
  } else if (addedVariant) {
    const vDef = ARTIFACT_VARIANT_MAP[addedVariant];
    headline = `奇变 · ${vDef.prefix.replace('·', '')}！`;
    subline = `${vDef.name}焊上器胚：${vDef.effectText}`;
  } else if (evolvedRarity) {
    headline = `器胚升阶 · ${RARITY_META[evolvedRarity].label}！`;
    subline = `蜕变为「${ARTIFACT_MAP[session.artifactId]?.name ?? session.artifactId}」`;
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

export function cashOutKeepArtifact(
  session: AnvilSessionState,
  save: SaveData,
): KeepCashOutResult | null {
  if (session.shattered || session.cashedOut) return null;

  const powerBefore = computePowerBreakdown(save).totalPower;
  session.cashedOut = true;
  session.finished = true;
  session.active = false;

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

  const val = computeSessionValuation(session, save);
  session.cashedOut = true;
  session.finished = true;
  session.active = false;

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
