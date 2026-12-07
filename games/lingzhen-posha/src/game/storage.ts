import { computePowerBreakdown, type OwnedArtifact } from '../config/artifacts';
import { BIOME_MAP, type BiomeId } from '../config/biomes';
import {
  HERO_DEFS,
  HERO_MAP,
  getHeroDef,
  isHeroMilestoneSatisfied,
  type HeroId,
} from '../config/heroes';
import {
  ARTIFACT_VARIANT_MAP,
  FORGE_RELIC_MAP,
  MAX_ANVIL_LEVEL,
  rollTributeOrder,
  type ArtifactVariantId,
  type ForgeRelicId,
} from '../config/forgeTax';
import { FEAT_MAP, type FeatId } from '../config/dailyAndFeats';
import { META_UPGRADES, type MetaUpgradeId } from '../config/metaUpgrades';
import type { PlatformAdapter } from '../platform/types';
import type {
  CareerStats,
  MaterialsBag,
  SaveData,
  TributeOrderState,
  TutorialProgress,
} from './types';

const STORAGE_KEY = 'lingzhen_posha_save_v1';

function createDefaultTutorial(completed = false): TutorialProgress {
  return {
    completed,
    moved: completed,
    charged: completed,
    goldenReleased: completed,
    forgeVisited: completed,
  };
}

export function createDefaultCareerStats(): CareerStats {
  return {
    cumulativeGoldenBursts: 0,
    cumulativeForgeStrikes: 0,
    highestForgeLevel: 0,
    cumulativeSpiritStonesEarned: 0,
    cumulativeTribulationsCleared: 0,
  };
}

function ensureCareerStats(data: SaveData): CareerStats {
  if (!data.careerStats) {
    data.careerStats = createDefaultCareerStats();
  }
  return data.careerStats;
}

function ensureUnlockedHeroes(data: SaveData): HeroId[] {
  if (!Array.isArray(data.unlockedHeroes)) {
    data.unlockedHeroes = ['cultivator'];
  } else {
    data.unlockedHeroes = data.unlockedHeroes.filter((id): id is HeroId => id in HERO_MAP);
    if (!data.unlockedHeroes.includes('cultivator')) {
      data.unlockedHeroes = ['cultivator', ...data.unlockedHeroes];
    }
  }
  return data.unlockedHeroes;
}

export function createDefaultSave(): SaveData {
  const base: SaveData = {
    version: 5,
    spiritStones: 20,
    bestScore: 0,
    bestWave: 0,
    bestPower: 0,
    chapter1Cleared: false,
    endlessUnlocked: false,
    selectedBiome: 'land',
    selectedHero: 'cultivator',
    unlockedHeroes: ['cultivator'],
    careerStats: createDefaultCareerStats(),
    clearedBiomes: {},
    muted: false,
    hapticsEnabled: true,
    metaLevels: {
      qihai: 0,
      juling: 0,
      zhenwei: 0,
      shenfa: 0,
      lingmai: 0,
      jiyuan: 0,
    },
    materials: {
      iron: 6,
      crystal: 1,
      core: 0,
      charms: 1,
    },
    ownedArtifacts: {
      disk_bamboo: { id: 'disk_bamboo', level: 0, affix: null, variant: null, secondaryVariant: null },
    },
    equipped: {
      disk: 'disk_bamboo',
      robe: null,
      orb: null,
    },
    codexUnlocked: {
      disk_bamboo: true,
    },
    claimedMilestones: [],
    craftPity: 0,
    temperPity: 0,
    tutorial: createDefaultTutorial(false),
    tributePoints: 0,
    unlockedForgeRelics: [],
    equippedForgeRelics: [],
    unlockedVariants: {},
    tributeOrder: rollTributeOrder(() => 0, 0),
  };
  base.bestPower = computePowerBreakdown(base).totalPower;
  return base;
}

export class SaveManager {
  private platform: PlatformAdapter;
  private data: SaveData;

  constructor(platform: PlatformAdapter) {
    this.platform = platform;
    this.data = this.load();
  }

  private load(): SaveData {
    const raw = this.platform.storageGet(STORAGE_KEY);
    const fallback = createDefaultSave();
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      const rawMeta: Partial<Record<MetaUpgradeId, number>> = parsed.metaLevels || {};
      const meta: Record<MetaUpgradeId, number> = { ...fallback.metaLevels };
      for (const def of META_UPGRADES) {
        const v = Number(rawMeta[def.id]);
        if (Number.isFinite(v) && v >= 0) {
          meta[def.id] = Math.min(def.maxLevel, Math.floor(v));
        }
      }
      const isV1 = !parsed.version || parsed.version < 2;
      const isPreV5 = !parsed.version || parsed.version < 5;
      const materials: MaterialsBag = parsed.materials
        ? {
            iron: Math.max(0, Number(parsed.materials.iron) || 0),
            crystal: Math.max(0, Number(parsed.materials.crystal) || 0),
            core: Math.max(0, Number(parsed.materials.core) || 0),
            charms: Math.max(0, Number(parsed.materials.charms) || 0),
          }
        : { ...fallback.materials };

      const rawOwned =
        parsed.ownedArtifacts && Object.keys(parsed.ownedArtifacts).length > 0
          ? parsed.ownedArtifacts
          : fallback.ownedArtifacts;
      const ownedArtifacts: Record<string, OwnedArtifact> = {};
      for (const [id, entry] of Object.entries(rawOwned)) {
        if (!entry || typeof entry !== 'object') continue;
        const primaryVar =
          entry.variant && ARTIFACT_VARIANT_MAP[entry.variant] ? entry.variant : null;
        const secondaryVar =
          entry.secondaryVariant &&
          entry.secondaryVariant !== primaryVar &&
          ARTIFACT_VARIANT_MAP[entry.secondaryVariant]
            ? entry.secondaryVariant
            : null;
        ownedArtifacts[id] = {
          id: entry.id || id,
          level: Math.max(0, Math.min(MAX_ANVIL_LEVEL, Number(entry.level) || 0)),
          affix: entry.affix ?? null,
          variant: primaryVar,
          secondaryVariant: secondaryVar,
        };
      }
      if (Object.keys(ownedArtifacts).length === 0) {
        ownedArtifacts.disk_bamboo = { ...fallback.ownedArtifacts.disk_bamboo };
      }

      const equipped = parsed.equipped
        ? {
            disk: parsed.equipped.disk ?? null,
            robe: parsed.equipped.robe ?? null,
            orb: parsed.equipped.orb ?? null,
          }
        : { ...fallback.equipped };

      const codexUnlocked =
        parsed.codexUnlocked && Object.keys(parsed.codexUnlocked).length > 0
          ? { ...parsed.codexUnlocked }
          : { ...fallback.codexUnlocked };

      for (const id of Object.keys(ownedArtifacts)) {
        codexUnlocked[id] = true;
      }

      const rawBiome = parsed.selectedBiome as BiomeId | undefined;
      const selectedBiome: BiomeId = rawBiome && BIOME_MAP[rawBiome] ? rawBiome : 'land';
      const clearedBiomes: Partial<Record<BiomeId, boolean>> = parsed.clearedBiomes
        ? { ...parsed.clearedBiomes }
        : {};
      if (parsed.chapter1Cleared) {
        clearedBiomes.land = true;
      }

      const bestScore = Math.max(0, Number(parsed.bestScore) || 0);
      const bestWave = Math.max(0, Number(parsed.bestWave) || 0);
      const isPriorVersion = !parsed.version || parsed.version < 4;
      const veteranMigrated = isPriorVersion && (bestScore > 0 || bestWave >= 2);

      const tutorial: TutorialProgress = parsed.tutorial
        ? {
            completed: Boolean(parsed.tutorial.completed) || veteranMigrated,
            moved: Boolean(parsed.tutorial.moved) || veteranMigrated,
            charged: Boolean(parsed.tutorial.charged) || veteranMigrated,
            goldenReleased: Boolean(parsed.tutorial.goldenReleased) || veteranMigrated,
            forgeVisited: Boolean(parsed.tutorial.forgeVisited) || veteranMigrated,
          }
        : createDefaultTutorial(veteranMigrated);

      const unlockedForgeRelics: ForgeRelicId[] = Array.isArray(parsed.unlockedForgeRelics)
        ? Array.from(
            new Set(
              parsed.unlockedForgeRelics.filter(
                (id): id is ForgeRelicId => typeof id === 'string' && Boolean(FORGE_RELIC_MAP[id as ForgeRelicId]),
              ),
            ),
          )
        : [];

      const unlockedSet = new Set(unlockedForgeRelics);
      const equippedForgeRelics: ForgeRelicId[] = Array.isArray(parsed.equippedForgeRelics)
        ? Array.from(
            new Set(
              parsed.equippedForgeRelics.filter(
                (id): id is ForgeRelicId => typeof id === 'string' && unlockedSet.has(id as ForgeRelicId),
              ),
            ),
          )
        : [];

      const unlockedVariants: Partial<Record<ArtifactVariantId, boolean>> = {};
      if (parsed.unlockedVariants && typeof parsed.unlockedVariants === 'object') {
        for (const [vid, flag] of Object.entries(parsed.unlockedVariants)) {
          if (flag && ARTIFACT_VARIANT_MAP[vid as ArtifactVariantId]) {
            unlockedVariants[vid as ArtifactVariantId] = true;
          }
        }
      }
      for (const art of Object.values(ownedArtifacts)) {
        if (art.variant) unlockedVariants[art.variant] = true;
        if (art.secondaryVariant) unlockedVariants[art.secondaryVariant] = true;
      }

      const parsedOrder = parsed.tributeOrder as Partial<TributeOrderState> | undefined;
      const tributeOrder: TributeOrderState =
        parsedOrder &&
        typeof parsedOrder.templateId === 'string' &&
        typeof parsedOrder.title === 'string' &&
        typeof parsedOrder.minLevel === 'number'
          ? {
              templateId: parsedOrder.templateId,
              title: parsedOrder.title,
              slot: parsedOrder.slot ?? 'any',
              minLevel: Math.max(0, parsedOrder.minLevel),
              requiredVariant:
                parsedOrder.requiredVariant && ARTIFACT_VARIANT_MAP[parsedOrder.requiredVariant]
                  ? parsedOrder.requiredVariant
                  : null,
              bonusTributePoints: Math.max(0, Number(parsedOrder.bonusTributePoints) || 0),
              bonusStones: Math.max(0, Number(parsedOrder.bonusStones) || 0),
              bonusCrystal: Math.max(0, Number(parsedOrder.bonusCrystal) || 0),
              completedCount: Math.max(0, Number(parsedOrder.completedCount) || 0),
            }
          : rollTributeOrder(() => 0, 0);

      const spiritStones = Math.max(0, Number(parsed.spiritStones) || (isV1 ? fallback.spiritStones : 0));
      const maxOwnedLevel = Math.max(
        0,
        ...Object.values(ownedArtifacts).map((a) => Math.max(0, Number(a.level) || 0)),
      );
      const rawCareer = parsed.careerStats;
      const careerStats: CareerStats = {
        cumulativeGoldenBursts: Math.max(0, Math.floor(Number(rawCareer?.cumulativeGoldenBursts) || 0)),
        cumulativeForgeStrikes: Math.max(0, Math.floor(Number(rawCareer?.cumulativeForgeStrikes) || 0)),
        highestForgeLevel: Math.max(
          maxOwnedLevel,
          Math.floor(Number(rawCareer?.highestForgeLevel) || 0),
        ),
        cumulativeSpiritStonesEarned: Math.max(
          spiritStones,
          Math.floor(Number(rawCareer?.cumulativeSpiritStonesEarned) || 0),
        ),
        cumulativeTribulationsCleared: Math.max(
          0,
          Math.floor(Number(rawCareer?.cumulativeTribulationsCleared) || 0),
        ),
      };

      if (isPreV5) {
        if (bestWave >= 10 && careerStats.cumulativeGoldenBursts === 0) {
          careerStats.cumulativeGoldenBursts = bestWave * 3;
        }
        if (bestWave >= 15 && careerStats.cumulativeTribulationsCleared === 0) {
          careerStats.cumulativeTribulationsCleared = 3;
        }
      }

      const rawUnlockedHeroes = Array.isArray(parsed.unlockedHeroes)
        ? parsed.unlockedHeroes.filter(
            (id): id is HeroId => typeof id === 'string' && id in HERO_MAP,
          )
        : [];
      const unlockedHeroSet = new Set<HeroId>(['cultivator', ...rawUnlockedHeroes]);

      const migrated: SaveData = {
        version: 5,
        spiritStones,
        bestScore,
        bestWave,
        bestPower: Math.max(0, Number(parsed.bestPower) || 0),
        chapter1Cleared: Boolean(parsed.chapter1Cleared),
        endlessUnlocked: Boolean(parsed.endlessUnlocked),
        selectedBiome,
        selectedHero: 'cultivator',
        unlockedHeroes: Array.from(unlockedHeroSet),
        careerStats,
        clearedBiomes,
        muted: Boolean(parsed.muted),
        hapticsEnabled: parsed.hapticsEnabled !== undefined ? Boolean(parsed.hapticsEnabled) : true,
        metaLevels: meta,
        materials,
        ownedArtifacts,
        equipped,
        codexUnlocked,
        claimedMilestones: Array.isArray(parsed.claimedMilestones)
          ? parsed.claimedMilestones.filter((n) => typeof n === 'number')
          : [],
        craftPity: Math.max(0, Math.min(100, Number(parsed.craftPity) || 0)),
        temperPity: Math.max(0, Math.min(100, Number(parsed.temperPity) || 0)),
        tutorial,
        tributePoints: Math.max(0, Number(parsed.tributePoints) || 0),
        unlockedForgeRelics,
        equippedForgeRelics,
        unlockedVariants,
        tributeOrder,
      };

      if (Array.isArray(parsed.claimedFeats)) {
        migrated.claimedFeats = Array.from(
          new Set(
            parsed.claimedFeats.filter(
              (id): id is FeatId => typeof id === 'string' && id in FEAT_MAP,
            ),
          ),
        );
      }
      if (
        typeof parsed.lastDailyClearDate === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(parsed.lastDailyClearDate)
      ) {
        migrated.lastDailyClearDate = parsed.lastDailyClearDate;
      }
      if (Array.isArray(parsed.clearedHeroIds)) {
        migrated.clearedHeroIds = Array.from(
          new Set(
            parsed.clearedHeroIds.filter(
              (id): id is HeroId => typeof id === 'string' && id in HERO_MAP,
            ),
          ),
        );
      }

      for (const hero of HERO_DEFS) {
        if (!unlockedHeroSet.has(hero.id) && isHeroMilestoneSatisfied(hero.id, migrated)) {
          unlockedHeroSet.add(hero.id);
        }
      }
      migrated.unlockedHeroes = Array.from(unlockedHeroSet);

      const candidateHero = getHeroDef(parsed.selectedHero).id;
      migrated.selectedHero = unlockedHeroSet.has(candidateHero) ? candidateHero : 'cultivator';

      const curPower = computePowerBreakdown(migrated).totalPower;
      if (curPower > migrated.bestPower) {
        migrated.bestPower = curPower;
      }
      return migrated;
    } catch {
      return fallback;
    }
  }

  getData(): SaveData {
    return this.data;
  }

  save(): void {
    this.platform.storageSet(STORAGE_KEY, JSON.stringify(this.data));
  }

  getUnlockedHeroes(): HeroId[] {
    return [...ensureUnlockedHeroes(this.data)];
  }

  isHeroUnlocked(id: HeroId): boolean {
    if (id === 'cultivator') return true;
    if (!(id in HERO_MAP)) return false;
    return ensureUnlockedHeroes(this.data).includes(id);
  }

  selectHero(id: HeroId): boolean {
    if (!HERO_MAP[id] || !this.isHeroUnlocked(id)) {
      return false;
    }
    this.data.selectedHero = id;
    this.save();
    return true;
  }

  checkMilestoneHeroUnlocks(): HeroId[] {
    const unlocked = ensureUnlockedHeroes(this.data);
    const newlyUnlocked: HeroId[] = [];
    for (const hero of HERO_DEFS) {
      if (!unlocked.includes(hero.id) && isHeroMilestoneSatisfied(hero.id, this.data)) {
        unlocked.push(hero.id);
        newlyUnlocked.push(hero.id);
      }
    }
    if (newlyUnlocked.length > 0) {
      this.save();
    }
    return newlyUnlocked;
  }

  recordCareerProgress(delta: {
    goldenBursts?: number;
    forgeStrikes?: number;
    forgeLevel?: number;
    spiritStonesEarned?: number;
    tribulationsCleared?: number;
  }): HeroId[] {
    const stats = ensureCareerStats(this.data);
    if (delta.goldenBursts && delta.goldenBursts > 0) {
      stats.cumulativeGoldenBursts += Math.round(delta.goldenBursts);
    }
    if (delta.forgeStrikes && delta.forgeStrikes > 0) {
      stats.cumulativeForgeStrikes += Math.round(delta.forgeStrikes);
    }
    if (delta.forgeLevel && delta.forgeLevel > stats.highestForgeLevel) {
      stats.highestForgeLevel = Math.round(delta.forgeLevel);
    }
    if (delta.spiritStonesEarned && delta.spiritStonesEarned > 0) {
      stats.cumulativeSpiritStonesEarned += Math.round(delta.spiritStonesEarned);
    }
    if (delta.tribulationsCleared && delta.tribulationsCleared > 0) {
      stats.cumulativeTribulationsCleared += Math.round(delta.tribulationsCleared);
    }
    const newlyUnlocked = this.checkMilestoneHeroUnlocks();
    if (newlyUnlocked.length === 0) {
      this.save();
    }
    return newlyUnlocked;
  }

  purchaseHeroUnlock(id: HeroId, currency: 'stones' | 'tribute'): boolean {
    const hero = HERO_MAP[id];
    if (!hero || this.isHeroUnlocked(id)) return false;

    const cond = hero.unlockCondition;
    if (currency === 'stones') {
      if (cond.stoneCost === null || this.data.spiritStones < cond.stoneCost) {
        return false;
      }
      this.data.spiritStones -= cond.stoneCost;
    } else if (currency === 'tribute') {
      if (cond.tributeCost === null || this.data.tributePoints < cond.tributeCost) {
        return false;
      }
      this.data.tributePoints -= cond.tributeCost;
    } else {
      return false;
    }

    ensureUnlockedHeroes(this.data).push(id);
    this.save();
    return true;
  }

  addSpiritStones(amount: number): void {
    if (amount <= 0) return;
    const rounded = Math.round(amount);
    this.data.spiritStones += rounded;
    const stats = ensureCareerStats(this.data);
    stats.cumulativeSpiritStonesEarned += rounded;
    if (this.checkMilestoneHeroUnlocks().length === 0) {
      this.save();
    }
  }

  spendSpiritStones(amount: number): boolean {
    if (amount <= 0 || this.data.spiritStones < amount) return false;
    this.data.spiritStones -= amount;
    this.save();
    return true;
  }

  addMaterials(delta: Partial<MaterialsBag>): void {
    this.data.materials.iron += Math.max(0, Math.round(delta.iron || 0));
    this.data.materials.crystal += Math.max(0, Math.round(delta.crystal || 0));
    this.data.materials.core += Math.max(0, Math.round(delta.core || 0));
    this.data.materials.charms += Math.max(0, Math.round(delta.charms || 0));
    this.save();
  }

  syncPowerRecord(): number {
    const power = computePowerBreakdown(this.data).totalPower;
    if (power > this.data.bestPower) {
      this.data.bestPower = power;
    }
    this.save();
    void this.platform.uploadScore(this.data.bestScore, this.data.bestWave, power);
    return power;
  }

  async syncPowerRecordAsync(): Promise<{ power: number; uploaded: boolean }> {
    const power = computePowerBreakdown(this.data).totalPower;
    if (power > this.data.bestPower) {
      this.data.bestPower = power;
    }
    this.save();
    const res = this.platform.uploadScore(this.data.bestScore, this.data.bestWave, power);
    const uploaded = res ? await res : true;
    return { power, uploaded };
  }

  recordRun(
    score: number,
    wave: number,
    clearedChapter: boolean,
    biomeId: BiomeId = 'land',
    runCareer?: {
      goldenBursts?: number;
      tribulationsCleared?: number;
      stonesEarned?: number;
    },
  ): boolean {
    if (score > this.data.bestScore) {
      this.data.bestScore = score;
    }
    if (wave > this.data.bestWave) {
      this.data.bestWave = wave;
    }
    let isFirstBiomeClear = false;
    if (clearedChapter) {
      this.data.chapter1Cleared = true;
      this.data.endlessUnlocked = true;
      if (!this.data.clearedBiomes[biomeId]) {
        isFirstBiomeClear = true;
      }
      this.data.clearedBiomes[biomeId] = true;
    }
    if (runCareer) {
      const stats = ensureCareerStats(this.data);
      if (runCareer.goldenBursts && runCareer.goldenBursts > 0) {
        stats.cumulativeGoldenBursts += Math.round(runCareer.goldenBursts);
      }
      if (runCareer.tribulationsCleared && runCareer.tribulationsCleared > 0) {
        stats.cumulativeTribulationsCleared += Math.round(runCareer.tribulationsCleared);
      }
      if (runCareer.stonesEarned && runCareer.stonesEarned > 0) {
        stats.cumulativeSpiritStonesEarned += Math.round(runCareer.stonesEarned);
      }
    }
    this.checkMilestoneHeroUnlocks();
    this.syncPowerRecord();
    return isFirstBiomeClear;
  }
}
