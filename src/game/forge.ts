import {
  ARTIFACT_DEFS,
  ARTIFACT_MAP,
  AWAKENED_AFFIXES,
  AWAKENED_AFFIX_IDS,
  CODEX_MILESTONES,
  FURNACE_RECIPES,
  MAX_TEMPER_LEVEL,
  RARITY_META,
  TEMPER_BASE_RATES,
  computePowerBreakdown,
  getTemperBaseCost,
  type ArtifactDef,
  type ArtifactRarity,
  type ArtifactSlot,
  type AwakenedAffixId,
  type FurnaceRecipe,
  type FurnaceTierId,
} from '../config/artifacts';
import { ARTIFACT_VARIANT_MAP, type ArtifactVariantId } from '../config/forgeTax';
import type { ForgeOutcome, SaveData } from './types';

export interface ArtifactCombatStats {
  blastPct: number;
  chargePct: number;
  movePct: number;
  chargeMobilityBonus: number;
  hpBonus: number;
  waveShield: number;
  sweetSpotShift: number;
  critBonus: number;
  chainRadiusPct: number;
  burstSwords: number;
  staggerPct: number;
  yieldPct: number;
  magnetPct: number;
  hitCounterBlast: boolean;
  tribulationBonus: number;
}

function applyVariantStats(
  stats: ArtifactCombatStats,
  variantId: ArtifactVariantId | null | undefined,
): void {
  if (!variantId) return;
  const v = ARTIFACT_VARIANT_MAP[variantId];
  if (!v) return;
  if (v.blastPct) stats.blastPct += v.blastPct;
  if (v.chargePct) stats.chargePct += v.chargePct;
  if (v.movePct) stats.movePct += v.movePct;
  if (v.chargeMobilityBonus) stats.chargeMobilityBonus += v.chargeMobilityBonus;
  if (v.hpBonus) stats.hpBonus += v.hpBonus;
  if (v.waveShield) stats.waveShield += v.waveShield;
  if (v.sweetSpotShift) stats.sweetSpotShift += v.sweetSpotShift;
  if (v.critBonus) stats.critBonus += v.critBonus;
  if (v.chainRadiusPct) stats.chainRadiusPct += v.chainRadiusPct;
  if (v.burstSwords) stats.burstSwords += v.burstSwords;
  if (v.staggerPct) stats.staggerPct += v.staggerPct;
  if (v.yieldPct) stats.yieldPct += v.yieldPct;
  if (v.magnetPct) stats.magnetPct += v.magnetPct;
  if (v.hitCounterBlast) stats.hitCounterBlast = true;
  if (v.tribulationBonus) stats.tribulationBonus += v.tribulationBonus;
}

export function getArtifactCombatStats(save: SaveData): ArtifactCombatStats {
  const stats: ArtifactCombatStats = {
    blastPct: 0,
    chargePct: 0,
    movePct: 0,
    chargeMobilityBonus: 0,
    hpBonus: 0,
    waveShield: 0,
    sweetSpotShift: 0,
    critBonus: 0,
    chainRadiusPct: 0,
    burstSwords: 0,
    staggerPct: 0,
    yieldPct: 0,
    magnetPct: 0,
    hitCounterBlast: false,
    tribulationBonus: 0,
  };

  const slots: ArtifactSlot[] = ['disk', 'robe', 'orb'];
  for (const slot of slots) {
    const id = save.equipped[slot];
    if (!id) continue;
    const owned = save.ownedArtifacts[id];
    const def = ARTIFACT_MAP[id];
    if (!owned || !def) continue;

    const clampedLv = Math.max(0, Math.min(200, owned.level));
    const scale = 1 + Math.log2(1 + clampedLv / 8) * 0.42;
    if (def.blastPct) stats.blastPct += def.blastPct * scale;
    if (def.chargePct) stats.chargePct += def.chargePct * scale;
    if (def.movePct) stats.movePct += def.movePct * scale;
    if (def.chargeMobilityBonus) stats.chargeMobilityBonus += def.chargeMobilityBonus;
    if (def.hpBonus) stats.hpBonus += def.hpBonus + Math.floor(Math.log2(1 + clampedLv / 12));
    if (def.waveShield) {
      stats.waveShield += def.waveShield + (clampedLv >= 7 ? 1 : 0) + (clampedLv >= 90 ? 1 : 0);
    }
    if (def.sweetSpotShift) stats.sweetSpotShift += def.sweetSpotShift;
    if (def.critBonus) stats.critBonus += def.critBonus * scale;
    if (def.chainRadiusPct) stats.chainRadiusPct += def.chainRadiusPct * scale;
    if (def.burstSwords) {
      stats.burstSwords +=
        def.burstSwords + (clampedLv >= 6 ? 1 : 0) + (clampedLv >= 90 ? 1 : 0);
    }
    if (def.staggerPct) stats.staggerPct += def.staggerPct * scale;
    if (def.yieldPct) stats.yieldPct += def.yieldPct * scale;
    if (def.magnetPct) stats.magnetPct += def.magnetPct * scale;
    if (def.hitCounterBlast) stats.hitCounterBlast = true;

    if (owned.affix) {
      const af = AWAKENED_AFFIXES[owned.affix];
      if (af.blastPct) stats.blastPct += af.blastPct;
      if (af.chargePct) stats.chargePct += af.chargePct;
      if (af.critBonus) stats.critBonus += af.critBonus;
      if (af.yieldPct) stats.yieldPct += af.yieldPct;
      if (af.hpBonus) stats.hpBonus += af.hpBonus;
    }

    applyVariantStats(stats, owned.variant);
    if (owned.secondaryVariant && owned.secondaryVariant !== owned.variant) {
      applyVariantStats(stats, owned.secondaryVariant);
    }
  }

  return stats;
}

export function getCodexCount(save: SaveData): number {
  return ARTIFACT_DEFS.reduce(
    (sum, def) => sum + (save.codexUnlocked[def.id] ? 1 : 0),
    0,
  );
}

export function canAffordCraft(save: SaveData, recipe: FurnaceRecipe): boolean {
  return (
    save.spiritStones >= recipe.stoneCost &&
    save.materials.iron >= recipe.ironCost &&
    save.materials.crystal >= recipe.crystalCost &&
    save.materials.core >= recipe.coreCost
  );
}

function pickWeightedRarity(
  weights: Record<ArtifactRarity, number>,
  rand: () => number,
): ArtifactRarity {
  const entries = Object.entries(weights) as [ArtifactRarity, number][];
  let total = 0;
  for (const [, w] of entries) total += w;
  let r = rand() * Math.max(1, total);
  for (const [rarity, w] of entries) {
    r -= w;
    if (r <= 0) return rarity;
  }
  return 'common';
}

function pickArtifactForSlot(
  slot: ArtifactSlot,
  rarity: ArtifactRarity,
  rand: () => number,
): ArtifactDef {
  const exact = ARTIFACT_DEFS.filter((d) => d.slot === slot && d.rarity === rarity);
  if (exact.length > 0) {
    return exact[Math.floor(rand() * exact.length)];
  }
  const bySlot = ARTIFACT_DEFS.filter((d) => d.slot === slot);
  return bySlot[Math.floor(rand() * bySlot.length)];
}

function rollRandomAffix(rand: () => number): AwakenedAffixId {
  return AWAKENED_AFFIX_IDS[Math.floor(rand() * AWAKENED_AFFIX_IDS.length)];
}

export function craftArtifact(
  save: SaveData,
  slot: ArtifactSlot,
  furnaceId: FurnaceTierId,
  rand: () => number,
): ForgeOutcome | null {
  const recipe = FURNACE_RECIPES.find((f) => f.id === furnaceId);
  if (!recipe || !canAffordCraft(save, recipe)) return null;

  const powerBefore = computePowerBreakdown(save).totalPower;

  // Deduct costs
  save.spiritStones -= recipe.stoneCost;
  save.materials.iron -= recipe.ironCost;
  save.materials.crystal -= recipe.crystalCost;
  save.materials.core -= recipe.coreCost;

  const guaranteed = save.craftPity >= 100;
  const succeeded = guaranteed || rand() < recipe.successRate;

  if (!succeeded) {
    // 炸炉失败：退还1块玄铁并积累器韵保底
    save.materials.iron += 1;
    save.craftPity = Math.min(100, save.craftPity + 35);
    const powerAfter = computePowerBreakdown(save).totalPower;
    return {
      kind: 'craft',
      status: 'fail_craft',
      artifactId: null,
      fromLevel: 0,
      toLevel: 0,
      isNewCodex: false,
      isDuplicate: false,
      awakenedAffix: null,
      powerBefore,
      powerAfter,
      powerDelta: powerAfter - powerBefore,
      message: `炸炉了！回收玄铁+1，器韵保底升至 ${save.craftPity}/100`,
    };
  }

  // Success!
  save.craftPity = 0;
  const rarity = pickWeightedRarity(recipe.rarityWeights, rand);
  const picked = pickArtifactForSlot(slot, rarity, rand);
  const isNewCodex = !save.codexUnlocked[picked.id];
  save.codexUnlocked[picked.id] = true;

  const awakenedAffix = rand() < recipe.awakenChance ? rollRandomAffix(rand) : null;
  const existing = save.ownedArtifacts[picked.id];
  let isDuplicate = false;
  let fromLevel = 0;
  let toLevel = 0;
  let isGreat = false;

  if (!existing) {
    save.ownedArtifacts[picked.id] = {
      id: picked.id,
      level: 0,
      affix: awakenedAffix,
    };
    if (!save.equipped[slot]) {
      save.equipped[slot] = picked.id;
    }
    isGreat = Boolean(awakenedAffix) || rarity === 'immortal' || rarity === 'treasure';
  } else {
    isDuplicate = true;
    fromLevel = existing.level;
    if (existing.level < MAX_TEMPER_LEVEL) {
      existing.level = Math.min(MAX_TEMPER_LEVEL, existing.level + 1);
      toLevel = existing.level;
    } else {
      toLevel = existing.level;
      save.spiritStones += 25;
      save.temperPity = Math.min(100, save.temperPity + 15);
    }
    if (awakenedAffix && !existing.affix) {
      existing.affix = awakenedAffix;
    }
    isGreat = Boolean(awakenedAffix);
  }

  const powerAfter = computePowerBreakdown(save).totalPower;
  const powerDelta = powerAfter - powerBefore;
  const rarityLabel = RARITY_META[picked.rarity].label;

  let message = isDuplicate
    ? `重铸融灵！${picked.name} 升至 +${toLevel}`
    : `${isNewCodex ? '收录新图鉴 · ' : ''}炼成 [${rarityLabel}] ${picked.name}`;
  if (awakenedAffix) {
    message += `（觉醒·${AWAKENED_AFFIXES[awakenedAffix].name}）`;
  }

  return {
    kind: 'craft',
    status: isGreat ? 'great' : 'success',
    artifactId: picked.id,
    fromLevel,
    toLevel,
    isNewCodex,
    isDuplicate,
    awakenedAffix,
    powerBefore,
    powerAfter,
    powerDelta,
    message,
  };
}

export interface TemperPreview {
  level: number;
  maxed: boolean;
  costStones: number;
  costIron: number;
  crystalCost: number;
  coreCost: number;
  charmCost: number;
  successRate: number;
  greatRate: number;
  awakenRate: number;
  downgradeRisk: boolean;
  guaranteedByPity: boolean;
  canAfford: boolean;
}

export interface TemperOptions {
  useCrystal: boolean;
  useCore: boolean;
  useCharm: boolean;
}

export function previewTemperOdds(
  save: SaveData,
  artifactId: string,
  opts: TemperOptions,
): TemperPreview {
  const owned = save.ownedArtifacts[artifactId];
  const level = owned ? owned.level : 0;
  const maxed = !owned || level >= MAX_TEMPER_LEVEL;
  const baseCost = getTemperBaseCost(level);
  const crystalCost = opts.useCrystal ? 1 : 0;
  const coreCost = opts.useCore ? 1 : 0;
  const charmCost = opts.useCharm ? 1 : 0;

  const baseRate = maxed ? 0 : TEMPER_BASE_RATES[level] ?? 0.22;
  const guaranteedByPity = !maxed && save.temperPity >= 100;
  const rawSuccess =
    baseRate + (opts.useCrystal ? 0.16 : 0) + (opts.useCore ? 0.12 : 0);
  const successRate = guaranteedByPity ? 1.0 : Math.min(0.98, rawSuccess);
  const greatRate = maxed
    ? 0
    : Math.min(0.55, 0.06 + (opts.useCrystal ? 0.08 : 0) + (opts.useCore ? 0.22 : 0));
  const awakenRate = maxed
    ? 0
    : Math.min(0.75, 0.08 + (opts.useCore ? 0.35 : 0) + (level >= 4 ? 0.12 : 0));

  const downgradeRisk = !maxed && level >= 4 && !opts.useCharm && !guaranteedByPity;

  const canAfford =
    !maxed &&
    save.spiritStones >= baseCost.stones &&
    save.materials.iron >= baseCost.iron &&
    save.materials.crystal >= crystalCost &&
    save.materials.core >= coreCost &&
    save.materials.charms >= charmCost;

  return {
    level,
    maxed,
    costStones: baseCost.stones,
    costIron: baseCost.iron,
    crystalCost,
    coreCost,
    charmCost,
    successRate,
    greatRate,
    awakenRate,
    downgradeRisk,
    guaranteedByPity,
    canAfford,
  };
}

export function temperArtifact(
  save: SaveData,
  artifactId: string,
  opts: TemperOptions,
  rand: () => number,
): ForgeOutcome | null {
  const owned = save.ownedArtifacts[artifactId];
  const def = ARTIFACT_MAP[artifactId];
  if (!owned || !def) return null;

  const preview = previewTemperOdds(save, artifactId, opts);
  if (!preview.canAfford || preview.maxed) return null;

  const powerBefore = computePowerBreakdown(save).totalPower;
  const fromLevel = owned.level;

  // Deduct costs
  save.spiritStones -= preview.costStones;
  save.materials.iron -= preview.costIron;
  save.materials.crystal -= preview.crystalCost;
  save.materials.core -= preview.coreCost;
  save.materials.charms -= preview.charmCost;

  const succeeded = preview.guaranteedByPity || rand() < preview.successRate;

  if (!succeeded) {
    save.temperPity = Math.min(100, save.temperPity + 25);
    const downgraded = fromLevel >= 4 && !opts.useCharm;
    if (downgraded) {
      owned.level = Math.max(0, fromLevel - 1);
    }
    const powerAfter = computePowerBreakdown(save).totalPower;
    return {
      kind: 'temper',
      status: downgraded ? 'fail_downgrade' : 'fail_protected',
      artifactId,
      fromLevel,
      toLevel: owned.level,
      isNewCodex: false,
      isDuplicate: false,
      awakenedAffix: null,
      powerBefore,
      powerAfter,
      powerDelta: powerAfter - powerBefore,
      message: downgraded
        ? `炉火失控！${def.name} 跌至 +${owned.level}（器韵 ${save.temperPity}/100）`
        : opts.useCharm
          ? `护炉符显灵！${def.name} 稳住 +${owned.level}（器韵 ${save.temperPity}/100）`
          : `淬炼未成，未损品阶（器韵 ${save.temperPity}/100）`,
    };
  }

  // Success!
  save.temperPity = 0;
  const isGreat = fromLevel < MAX_TEMPER_LEVEL - 1 && rand() < preview.greatRate;
  const step = isGreat ? 2 : 1;
  owned.level = Math.min(MAX_TEMPER_LEVEL, fromLevel + step);

  let awakenedAffix: AwakenedAffixId | null = null;
  if (!owned.affix && rand() < preview.awakenRate) {
    awakenedAffix = rollRandomAffix(rand);
    owned.affix = awakenedAffix;
  }

  const powerAfter = computePowerBreakdown(save).totalPower;
  const powerDelta = powerAfter - powerBefore;

  let message = isGreat
    ? `紫金大成！${def.name} 连跃 +${fromLevel} → +${owned.level}`
    : `淬炼成功！${def.name} 升至 +${owned.level}`;
  if (awakenedAffix) {
    message += ` · 觉醒「${AWAKENED_AFFIXES[awakenedAffix].name}」`;
  }

  return {
    kind: 'temper',
    status: isGreat ? 'great' : 'success',
    artifactId,
    fromLevel,
    toLevel: owned.level,
    isNewCodex: false,
    isDuplicate: false,
    awakenedAffix,
    powerBefore,
    powerAfter,
    powerDelta,
    message,
  };
}

export function equipArtifact(save: SaveData, artifactId: string): boolean {
  const def = ARTIFACT_MAP[artifactId];
  if (!def || !save.ownedArtifacts[artifactId]) return false;
  save.equipped[def.slot] = artifactId;
  return true;
}

export function claimCodexMilestone(save: SaveData, target: number): boolean {
  const ms = CODEX_MILESTONES.find((m) => m.target === target);
  if (!ms) return false;
  if (save.claimedMilestones.includes(target)) return false;
  if (getCodexCount(save) < target) return false;

  save.claimedMilestones.push(target);
  save.spiritStones += ms.stones;
  save.materials.crystal += ms.crystal;
  save.materials.core += ms.core;
  save.materials.charms += ms.charms;
  return true;
}
