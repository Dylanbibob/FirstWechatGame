import { computePowerBreakdown } from '../config/artifacts';
import { BIOME_MAP, type BiomeId } from '../config/biomes';
import type { MetaUpgradeId } from '../config/metaUpgrades';
import type { PlatformAdapter } from '../platform/types';
import type { MaterialsBag, SaveData } from './types';

const STORAGE_KEY = 'lingzhen_posha_save_v1';

export function createDefaultSave(): SaveData {
  const base: SaveData = {
    version: 3,
    spiritStones: 20,
    bestScore: 0,
    bestWave: 0,
    bestPower: 0,
    chapter1Cleared: false,
    endlessUnlocked: false,
    selectedBiome: 'land',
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
      disk_bamboo: { id: 'disk_bamboo', level: 0, affix: null },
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
      const meta: Record<MetaUpgradeId, number> = {
        ...fallback.metaLevels,
        ...(parsed.metaLevels || {}),
      };
      const isV1 = !parsed.version || parsed.version < 2;
      const materials: MaterialsBag = parsed.materials
        ? {
            iron: Math.max(0, Number(parsed.materials.iron) || 0),
            crystal: Math.max(0, Number(parsed.materials.crystal) || 0),
            core: Math.max(0, Number(parsed.materials.core) || 0),
            charms: Math.max(0, Number(parsed.materials.charms) || 0),
          }
        : { ...fallback.materials };

      const ownedArtifacts =
        parsed.ownedArtifacts && Object.keys(parsed.ownedArtifacts).length > 0
          ? { ...parsed.ownedArtifacts }
          : { ...fallback.ownedArtifacts };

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

      const migrated: SaveData = {
        version: 3,
        spiritStones: Math.max(0, Number(parsed.spiritStones) || (isV1 ? fallback.spiritStones : 0)),
        bestScore: Math.max(0, Number(parsed.bestScore) || 0),
        bestWave: Math.max(0, Number(parsed.bestWave) || 0),
        bestPower: Math.max(0, Number(parsed.bestPower) || 0),
        chapter1Cleared: Boolean(parsed.chapter1Cleared),
        endlessUnlocked: Boolean(parsed.endlessUnlocked),
        selectedBiome,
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
      };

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

  addSpiritStones(amount: number): void {
    if (amount <= 0) return;
    this.data.spiritStones += Math.round(amount);
    this.save();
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
    this.platform.uploadScore(this.data.bestScore, this.data.bestWave, power);
    return power;
  }

  recordRun(
    score: number,
    wave: number,
    clearedChapter: boolean,
    biomeId: BiomeId = 'land',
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
    this.syncPowerRecord();
    return isFirstBiomeClear;
  }
}
