import { ARTIFACT_DEFS } from '../config/artifacts';
import { BIOME_LIST, type BiomeId } from '../config/biomes';
import { BIOME_BOSS_MAP, BOSS_DEFS, type BossSpriteKey } from '../config/bosses';
import { WECHAT_COMPLIANCE } from '../config/compliance';
import {
  ARTIFACT_VARIANTS,
  FORGE_RELICS,
  type ArtifactVariantId,
  type ForgeRelicId,
} from '../config/forgeTax';
import { HERO_DEFS, HERO_MAP, type HeroId, type HeroSpriteKey } from '../config/heroes';
import { META_UPGRADES, type MetaUpgradeId } from '../config/metaUpgrades';
import type { EnemyArchetypeId } from '../config/params';
import type { SkillId } from '../config/skills';
import type { PlatformAdapter, PlatformCanvas, PlatformImage } from '../platform/types';
import type { BossState, Enemy, PlayerState } from './types';

export type AtlasKey =
  | 'world_objects'
  | 'forge_furnaces'
  | 'materials'
  | 'artifacts'
  | 'skills_meta'
  | 'variant_inlays'
  | 'forge_tools'
  | 'forge_relics'
  | 'vfx_heroes';

export interface AtlasMeta {
  path: string;
  cols: number;
  rows: number;
  cellSize: number;
}

export const ATLAS_META: Record<AtlasKey, AtlasMeta> = {
  world_objects: { path: 'assets/sprites/world-objects.png', cols: 6, rows: 1, cellSize: 128 },
  forge_furnaces: { path: 'assets/ui/forge-furnaces.png', cols: 3, rows: 1, cellSize: 128 },
  materials: { path: 'assets/ui/materials.png', cols: 5, rows: 1, cellSize: 96 },
  artifacts: { path: 'assets/ui/artifacts.png', cols: 5, rows: 3, cellSize: 96 },
  skills_meta: { path: 'assets/ui/skills-meta.png', cols: 6, rows: 3, cellSize: 96 },
  variant_inlays: { path: 'assets/ui/variant-inlays.png', cols: 4, rows: 3, cellSize: 96 },
  forge_tools: { path: 'assets/ui/forge-tools.png', cols: 2, rows: 1, cellSize: 128 },
  forge_relics: { path: 'assets/ui/forge-relics.png', cols: 3, rows: 2, cellSize: 96 },
  vfx_heroes: { path: 'assets/ui/vfx-heroes.png', cols: 8, rows: 7, cellSize: 96 },
};

export const VFX_HERO_ROW = {
  mana_burst: 0,
  crit_hit: 1,
  plasma_explosion: 2,
  fire_breath: 3,
  whirlpool: 4,
  heal_aoe: 5,
  heavy_cleave: 6,
} as const;

export interface AtlasEntry {
  image: PlatformImage;
  flashMask: PlatformCanvas | null;
  cols: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
}

export const WORLD_OBJECT_INDEX = {
  seal: 0,
  spring: 1,
  ore_full: 2,
  ore_cracked: 3,
  sword: 4,
  decoy: 5,
} as const;

export const FURNACE_INDEX = {
  mortal: 0,
  crimson: 1,
  celestial: 2,
} as const;

export const MATERIAL_INDEX = {
  stone: 0,
  iron: 1,
  crystal: 2,
  core: 3,
  charm: 4,
} as const;

export const ARTIFACT_INDEX: Record<string, number> = ARTIFACT_DEFS.reduce(
  (acc, def, idx) => {
    acc[def.id] = idx;
    return acc;
  },
  {} as Record<string, number>,
);

export const SKILL_INDEX: Record<SkillId, number> = {
  sword_echo: 0,
  spirit_vortex: 1,
  bullet_needle: 2,
  thunder_chain: 3,
  golden_window: 4,
  swift_step: 5,
  blood_tribulation: 6,
  golden_bell: 7,
  ink_decoy: 8,
  armor_pierce: 9,
  quick_gather: 10,
  stone_magnet: 11,
  spirit_focus: 0,
  myriad_swords: 2,
  heaven_thunder: 3,
  taiji_stasis: 4,
  dragon_stride: 5,
};

export const META_INDEX: Record<MetaUpgradeId, number> = META_UPGRADES.reduce(
  (acc, def, idx) => {
    acc[def.id] = 12 + idx;
    return acc;
  },
  {} as Record<MetaUpgradeId, number>,
);

export const VARIANT_INLAY_INDEX: Record<ArtifactVariantId, number> = ARTIFACT_VARIANTS.reduce(
  (acc, def, idx) => {
    acc[def.id] = idx;
    return acc;
  },
  {} as Record<ArtifactVariantId, number>,
);

export const FORGE_TOOL_INDEX = {
  hammer: 0,
  anvil: 1,
} as const;

export const FORGE_RELIC_INDEX: Record<ForgeRelicId, number> = FORGE_RELICS.reduce(
  (acc, def, idx) => {
    acc[def.id] = idx;
    return acc;
  },
  {} as Record<ForgeRelicId, number>,
);

export function drawAtlasIcon(
  ctx: CanvasRenderingContext2D,
  entry: AtlasEntry,
  index: number,
  cx: number,
  cy: number,
  drawSize: number,
  opts?: { rotation?: number; alpha?: number; useFlash?: boolean },
): void {
  const safeIdx = Math.max(0, Math.min(entry.cols * entry.rows - 1, Math.floor(index)));
  const col = safeIdx % entry.cols;
  const row = Math.floor(safeIdx / entry.cols);
  const sx = col * entry.cellWidth;
  const sy = row * entry.cellHeight;
  const src = opts?.useFlash && entry.flashMask ? entry.flashMask : entry.image;

  ctx.save();
  ctx.translate(cx, cy);
  if (opts?.rotation) ctx.rotate(opts.rotation);
  if (opts?.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  ctx.drawImage(
    src as unknown as CanvasImageSource,
    sx,
    sy,
    entry.cellWidth,
    entry.cellHeight,
    -drawSize / 2,
    -drawSize / 2,
    drawSize,
    drawSize,
  );
  ctx.restore();
}

export type SpriteKey =
  | 'player_orb'
  | 'player'
  | 'player_sword'
  | 'player_immortal'
  | 'hero_teyoupu'
  | 'hero_teyoupu_s2'
  | 'hero_teyoupu_s3'
  | 'hero_teyoupu_s4'
  | 'hero_matela'
  | 'hero_matela_s2'
  | 'hero_matela_s3'
  | 'hero_matela_s4'
  | 'hero_kapibula'
  | 'hero_kapibula_s2'
  | 'hero_kapibula_s3'
  | 'hero_kapibula_s4'
  | 'hero_facai'
  | 'hero_facai_s2'
  | 'hero_facai_s3'
  | 'hero_facai_s4'
  | 'hero_manong'
  | 'hero_manong_s2'
  | 'hero_manong_s3'
  | 'hero_manong_s4'
  | 'enemy_moth'
  | 'enemy_feather'
  | 'enemy_iron'
  | 'enemy_bolt'
  | 'enemy_wisp'
  | 'boss_xuanming'
  | 'boss_haihuang'
  | 'boss_zhenmu'
  | 'boss_rongyan'
  | 'boss_jielei';

export interface SpriteSheetMeta {
  path: string;
  frames: number;
  cellSize: number;
}

const BASE_SPRITE_META = {
  player_orb: { path: 'assets/sprites/player-orb.png', frames: 3, cellSize: 128 },
  player: { path: 'assets/sprites/player.png', frames: 5, cellSize: 128 },
  player_sword: { path: 'assets/sprites/player-sword.png', frames: 4, cellSize: 128 },
  player_immortal: { path: 'assets/sprites/player-immortal.png', frames: 4, cellSize: 128 },
  hero_kapibula: { path: 'assets/sprites/hero-kapibula.png', frames: 4, cellSize: 128 },
  hero_kapibula_s2: { path: 'assets/sprites/hero-kapibula-s2.png', frames: 4, cellSize: 128 },
  hero_kapibula_s3: { path: 'assets/sprites/hero-kapibula-s3.png', frames: 4, cellSize: 128 },
  hero_kapibula_s4: { path: 'assets/sprites/hero-kapibula-s4.png', frames: 4, cellSize: 128 },
  hero_facai: { path: 'assets/sprites/hero-facai.png', frames: 4, cellSize: 128 },
  hero_facai_s2: { path: 'assets/sprites/hero-facai-s2.png', frames: 4, cellSize: 128 },
  hero_facai_s3: { path: 'assets/sprites/hero-facai-s3.png', frames: 4, cellSize: 128 },
  hero_facai_s4: { path: 'assets/sprites/hero-facai-s4.png', frames: 4, cellSize: 128 },
  hero_manong: { path: 'assets/sprites/hero-manong.png', frames: 4, cellSize: 128 },
  hero_manong_s2: { path: 'assets/sprites/hero-manong-s2.png', frames: 4, cellSize: 128 },
  hero_manong_s3: { path: 'assets/sprites/hero-manong-s3.png', frames: 4, cellSize: 128 },
  hero_manong_s4: { path: 'assets/sprites/hero-manong-s4.png', frames: 4, cellSize: 128 },
  enemy_moth: { path: 'assets/sprites/enemy-moth.png', frames: 2, cellSize: 128 },
  enemy_feather: { path: 'assets/sprites/enemy-feather.png', frames: 3, cellSize: 128 },
  enemy_iron: { path: 'assets/sprites/enemy-iron.png', frames: 3, cellSize: 128 },
  enemy_bolt: { path: 'assets/sprites/enemy-bolt.png', frames: 3, cellSize: 128 },
  enemy_wisp: { path: 'assets/sprites/enemy-wisp.png', frames: 3, cellSize: 128 },
  boss_xuanming: { path: 'assets/sprites/boss-xuanming.png', frames: 4, cellSize: 192 },
  boss_haihuang: { path: 'assets/sprites/boss-haihuang.png', frames: 4, cellSize: 192 },
  boss_zhenmu: { path: 'assets/sprites/boss-zhenmu.png', frames: 4, cellSize: 192 },
  boss_rongyan: { path: 'assets/sprites/boss-rongyan.png', frames: 4, cellSize: 192 },
  boss_jielei: { path: 'assets/sprites/boss-jielei.png', frames: 4, cellSize: 192 },
} as const;

const RESTRICTED_HERO_SPRITE_META = {
  hero_teyoupu: { path: 'assets/sprites/hero-teyoupu.png', frames: 4, cellSize: 128 },
  hero_teyoupu_s2: { path: 'assets/sprites/hero-teyoupu-s2.png', frames: 4, cellSize: 128 },
  hero_teyoupu_s3: { path: 'assets/sprites/hero-teyoupu-s3.png', frames: 4, cellSize: 128 },
  hero_teyoupu_s4: { path: 'assets/sprites/hero-teyoupu-s4.png', frames: 4, cellSize: 128 },
  hero_matela: { path: 'assets/sprites/hero-matela.png', frames: 4, cellSize: 128 },
  hero_matela_s2: { path: 'assets/sprites/hero-matela-s2.png', frames: 4, cellSize: 128 },
  hero_matela_s3: { path: 'assets/sprites/hero-matela-s3.png', frames: 4, cellSize: 128 },
  hero_matela_s4: { path: 'assets/sprites/hero-matela-s4.png', frames: 4, cellSize: 128 },
} as const;

export const SPRITE_META: Record<SpriteKey, SpriteSheetMeta> = (
  WECHAT_COMPLIANCE
    ? BASE_SPRITE_META
    : { ...BASE_SPRITE_META, ...RESTRICTED_HERO_SPRITE_META }
) as Record<SpriteKey, SpriteSheetMeta>;

export const HERO_SPRITE_KEYS: readonly SpriteKey[] = HERO_DEFS.flatMap((hero) =>
  hero.spriteKey ? (Object.values(hero.stageSpriteKeys) as SpriteKey[]) : [],
);

export const BOSS_SPRITE_KEYS: readonly BossSpriteKey[] = BOSS_DEFS.map((b) => b.spriteKey);

export const SPRITE_PATHS: Record<SpriteKey, string> = Object.fromEntries(
  (Object.keys(SPRITE_META) as SpriteKey[]).map((k) => [k, SPRITE_META[k].path]),
) as Record<SpriteKey, string>;

export const ARCHETYPE_TO_SPRITE: Record<EnemyArchetypeId, SpriteKey> = {
  moth: 'enemy_moth',
  feather: 'enemy_feather',
  iron: 'enemy_iron',
  bolt: 'enemy_bolt',
  wisp: 'enemy_wisp',
};

export interface SpriteEntry {
  image: PlatformImage;
  flashMask: PlatformCanvas | null;
  frames: number;
  frameWidth: number;
  frameHeight: number;
}

export interface BiomeAssetSet {
  tile: PlatformImage | null;
  props: [PlatformImage | null, PlatformImage | null];
}

/**
 * Resolve keyframe index across player evolution sheets:
 * - 5 frames (Disciple): 0 idle_a, 1 idle_b, 2 charge, 3 release, 4 hit
 * - 4 frames (Sword/Immortal): 0 idle_a, 1 idle_b, 2 charge, 3 release/hit
 * - 3 frames (Orb): 0 idle_a, 1 idle_b, 2 charge/release/hit
 */
export function resolvePlayerFrame(
  p: Pick<PlayerState, 'hurtFrames' | 'recoilFrames' | 'charging'>,
  nowSec: number,
  frameCount = 5,
): number {
  if (frameCount <= 2) {
    return Math.floor(Math.max(0, nowSec) * 4.2) % Math.max(1, frameCount);
  }
  if (frameCount === 3) {
    if (p.hurtFrames > 0 || p.recoilFrames > 0 || p.charging) return 2;
    return Math.floor(Math.max(0, nowSec) * 4.2) % 2;
  }
  if (frameCount === 4) {
    if (p.hurtFrames > 0 || p.recoilFrames > 0) return 3;
    if (p.charging) return 2;
    return Math.floor(Math.max(0, nowSec) * 4.2) % 2;
  }
  if (p.hurtFrames > 0) return 4;
  if (p.recoilFrames > 0) return 3;
  if (p.charging) return 2;
  return Math.floor(Math.max(0, nowSec) * 4.2) % 2;
}

/** Resolve keyframe index in enemy horizontal strip by archetype and combat state. */
export function resolveEnemyFrame(
  e: Pick<
    Enemy,
    'id' | 'archetype' | 'armorBroken' | 'telegraphFrames' | 'dashingFrames' | 'attackPoseFrames'
  >,
  nowSec: number,
): number {
  const t = Math.max(0, nowSec);
  switch (e.archetype) {
    case 'moth':
      return Math.floor(t * 8.0 + e.id * 0.37) % 2;
    case 'feather':
      if (e.telegraphFrames > 0 || (e.attackPoseFrames ?? 0) > 0) return 2;
      return Math.floor(t * 6.5 + e.id * 0.41) % 2;
    case 'iron':
      if (e.armorBroken) return 2;
      return Math.floor(t * 3.8 + e.id * 0.29) % 2;
    case 'bolt':
      if (e.telegraphFrames > 0 || e.dashingFrames > 0) return 2;
      return Math.floor(t * 6.0 + e.id * 0.33) % 2;
    case 'wisp':
      if (e.telegraphFrames > 0 || (e.attackPoseFrames ?? 0) > 0) return 2;
      return Math.floor(t * 4.5 + e.id * 0.47) % 2;
  }
}

/** Resolve keyframe index in `boss-xuanming.png` (0:hover_a, 1:hover_b, 2:cast, 3:weak). */
export function resolveBossFrame(
  b: Pick<BossState, 'weakFrames' | 'beamTelegraphFrames' | 'beamActiveFrames' | 'castPoseFrames'>,
  nowSec: number,
): number {
  if (b.weakFrames > 0) return 3;
  if (b.beamTelegraphFrames > 0 || b.beamActiveFrames > 0 || b.castPoseFrames > 0) return 2;
  return Math.floor(Math.max(0, nowSec) * 2.8) % 2;
}

const PRIORITY0_SPRITES: readonly SpriteKey[] = [
  'player_orb',
  'player',
  'enemy_moth',
  'enemy_feather',
];

const PRIORITY1_SPRITES: readonly SpriteKey[] = [
  'enemy_iron',
  'enemy_bolt',
  'enemy_wisp',
  'boss_xuanming',
  'player_sword',
  'player_immortal',
];

const PRIORITY0_ATLASES: readonly AtlasKey[] = ['world_objects', 'materials'];
const PRIORITY1_ATLASES: readonly AtlasKey[] = ['skills_meta', 'variant_inlays', 'vfx_heroes'];
const PRIORITY2_ATLASES: readonly AtlasKey[] = [
  'artifacts',
  'forge_furnaces',
  'forge_tools',
  'forge_relics',
];

const RETRY_DELAYS_MS = [600, 1600, 3600] as const;
const REVIVE_COOLDOWN_MS = 5000;
const MAX_CONCURRENT = 4;

interface QueuedLoadItem {
  priority: number;
  path: string;
  attempt: number;
  retrySeq: number;
  onLoaded: (img: PlatformImage) => void;
}

export class SpriteBank {
  private entries: Partial<Record<SpriteKey, SpriteEntry>> = {};
  private atlases: Partial<Record<AtlasKey, AtlasEntry>> = {};
  private biomeAssets: Partial<Record<BiomeId, BiomeAssetSet>> = {};
  private preloaded = false;
  private platform: PlatformAdapter | null = null;
  private startedSprites = new Set<SpriteKey>();
  private startedAtlases = new Set<AtlasKey>();
  private startedBiomes = new Set<BiomeId>();
  private queue: QueuedLoadItem[] = [];
  private failedItems = new Map<string, { item: QueuedLoadItem; failedAt: number }>();
  private inFlight = 0;

  preload(
    platform: PlatformAdapter,
    initialBiome: BiomeId = 'land',
    initialHeroOrSprite: HeroId | HeroSpriteKey | SpriteKey | null = null,
  ): void {
    if (this.preloaded || typeof platform.loadImage !== 'function') return;
    this.preloaded = true;
    this.platform = platform;

    for (const key of PRIORITY0_SPRITES) this.loadSpriteKey(key, 0);
    if (initialHeroOrSprite) {
      if (initialHeroOrSprite in HERO_MAP) {
        const heroDef = HERO_MAP[initialHeroOrSprite as HeroId];
        if (heroDef?.spriteKey) {
          this.loadSpriteKey(heroDef.spriteKey, 0);
          for (const stageKey of Object.values(heroDef.stageSpriteKeys)) {
            this.loadSpriteKey(stageKey as SpriteKey, 1);
          }
        }
      } else if (initialHeroOrSprite in SPRITE_META) {
        this.loadSpriteKey(initialHeroOrSprite as SpriteKey, 0);
      }
    }
    for (const atlasKey of PRIORITY0_ATLASES) this.loadAtlasKey(atlasKey, 0);
    this.ensureBiomeLoaded(initialBiome, 0);

    for (const key of PRIORITY1_SPRITES) this.loadSpriteKey(key, 1);
    const biomeBoss = BIOME_BOSS_MAP[initialBiome]?.spriteKey;
    if (biomeBoss) this.loadSpriteKey(biomeBoss, 1);
    for (const atlasKey of PRIORITY1_ATLASES) this.loadAtlasKey(atlasKey, 1);

    for (const atlasKey of PRIORITY2_ATLASES) this.loadAtlasKey(atlasKey, 2);

    if (platform.kind === 'wechat') {
      for (const biome of BIOME_LIST) {
        if (biome.id !== initialBiome) {
          this.ensureBiomeLoaded(biome.id, 3);
        }
      }
      for (const heroKey of HERO_SPRITE_KEYS) {
        this.loadSpriteKey(heroKey, 3);
      }
      for (const bossKey of BOSS_SPRITE_KEYS) {
        this.loadSpriteKey(bossKey, 3);
      }
    }
  }

  ensureHeroLoaded(heroIdOrKey: HeroId | SpriteKey): void {
    if (!this.platform) return;
    if (heroIdOrKey in HERO_MAP) {
      const heroDef = HERO_MAP[heroIdOrKey as HeroId];
      if (!heroDef) return;
      for (const stageKey of Object.values(heroDef.stageSpriteKeys)) {
        this.loadSpriteKey(stageKey as SpriteKey, 1);
      }
      return;
    }
    if (heroIdOrKey in SPRITE_META) {
      this.loadSpriteKey(heroIdOrKey as SpriteKey, 1);
    }
  }

  ensureBossLoaded(bossKey: BossSpriteKey): void {
    if (this.platform && bossKey in SPRITE_META) {
      this.loadSpriteKey(bossKey, 1);
    }
  }

  private loadSpriteKey(key: SpriteKey, priority: number): void {
    const meta = SPRITE_META[key];
    if (!meta || this.startedSprites.has(key)) return;
    this.startedSprites.add(key);
    this.enqueueLoad(priority, meta.path, 0, (img) => {
      const multi = meta.frames > 1 && img.width >= img.height * meta.frames;
      const frames = multi ? meta.frames : 1;
      const frameWidth = multi ? Math.floor(img.width / meta.frames) : img.width;
      const frameHeight = img.height;
      const buildMask = () =>
        this.platform ? this.buildFlashMask(this.platform, img) : null;
      let cachedMask: PlatformCanvas | null | undefined;
      this.entries[key] = {
        image: img,
        get flashMask(): PlatformCanvas | null {
          if (cachedMask === undefined) {
            cachedMask = buildMask();
          }
          return cachedMask;
        },
        frames,
        frameWidth,
        frameHeight,
      };
    });
  }

  private loadAtlasKey(atlasKey: AtlasKey, priority: number): void {
    if (this.startedAtlases.has(atlasKey)) return;
    this.startedAtlases.add(atlasKey);
    const meta = ATLAS_META[atlasKey];
    const needsFlashMask =
      atlasKey === 'world_objects' ||
      atlasKey === 'artifacts' ||
      atlasKey === 'variant_inlays' ||
      atlasKey === 'forge_tools';
    this.enqueueLoad(priority, meta.path, 0, (img) => {
      const cellWidth = Math.max(1, Math.floor(img.width / meta.cols));
      const cellHeight = Math.max(1, Math.floor(img.height / meta.rows));
      const buildMask = () =>
        this.platform ? this.buildFlashMask(this.platform, img) : null;
      let cachedMask: PlatformCanvas | null | undefined = needsFlashMask ? undefined : null;
      this.atlases[atlasKey] = {
        image: img,
        get flashMask(): PlatformCanvas | null {
          if (cachedMask === undefined) {
            cachedMask = buildMask();
          }
          return cachedMask;
        },
        cols: meta.cols,
        rows: meta.rows,
        cellWidth,
        cellHeight,
      };
    });
  }

  private ensureBiomeLoaded(id: BiomeId, priority: number): BiomeAssetSet {
    let assetSet = this.biomeAssets[id];
    if (!assetSet) {
      assetSet = { tile: null, props: [null, null] };
      this.biomeAssets[id] = assetSet;
    }
    if (this.platform && !this.startedBiomes.has(id)) {
      const biome = BIOME_LIST.find((b) => b.id === id);
      if (biome) {
        this.startedBiomes.add(id);
        this.enqueueLoad(priority, biome.tilePath, 0, (img) => {
          assetSet!.tile = img;
        });
        biome.propPaths.forEach((propPath, idx) => {
          this.enqueueLoad(priority, propPath, 0, (img) => {
            assetSet!.props[idx as 0 | 1] = img;
          });
        });
      }
    }
    return assetSet;
  }

  private enqueueLoad(
    priority: number,
    path: string,
    attempt: number,
    onLoaded: (img: PlatformImage) => void,
    retrySeq = 0,
  ): void {
    this.queue.push({ priority, path, attempt, retrySeq, onLoaded });
    this.pumpQueue();
  }

  private touchPath(path: string): void {
    for (let i = 0; i < this.queue.length; i++) {
      if (this.queue[i].path === path && this.queue[i].priority > -1) {
        this.queue[i].priority = -1;
        return;
      }
    }
    const failed = this.failedItems.get(path);
    if (failed && this.platform && this.platform.now() - failed.failedAt >= REVIVE_COOLDOWN_MS) {
      this.failedItems.delete(path);
      this.enqueueLoad(-1, failed.item.path, 0, failed.item.onLoaded, failed.item.retrySeq);
    }
  }

  private pumpQueue(): void {
    const platform = this.platform;
    if (!platform || typeof platform.loadImage !== 'function') return;

    while (this.inFlight < MAX_CONCURRENT && this.queue.length > 0) {
      let bestIdx = 0;
      for (let i = 1; i < this.queue.length; i++) {
        if (this.queue[i].priority < this.queue[bestIdx].priority) {
          bestIdx = i;
        }
      }
      const [item] = this.queue.splice(bestIdx, 1);
      this.inFlight += 1;

      const scheduleRetry = () => {
        const nextSeq = item.retrySeq + 1;
        if (item.attempt < RETRY_DELAYS_MS.length) {
          const jitter =
            platform.kind === 'browser' ? Math.floor(Math.random() * 400) : 0;
          setTimeout(
            () =>
              this.enqueueLoad(
                item.priority,
                item.path,
                item.attempt + 1,
                item.onLoaded,
                nextSeq,
              ),
            RETRY_DELAYS_MS[item.attempt] + jitter,
          );
        } else {
          this.failedItems.set(item.path, {
            item: { ...item, attempt: 0, retrySeq: nextSeq },
            failedAt: platform.now(),
          });
        }
      };

      const reqSrc =
        platform.kind === 'browser' && item.retrySeq > 0
          ? `${item.path}${item.path.includes('?') ? '&' : '?'}r=${item.retrySeq}`
          : item.path;

      void platform
        .loadImage(reqSrc)
        .then((img) => {
          if (!img || img.width <= 0 || img.height <= 0) {
            scheduleRetry();
            return;
          }
          this.failedItems.delete(item.path);
          item.onLoaded(img);
        })
        .catch(() => {
          scheduleRetry();
        })
        .finally(() => {
          this.inFlight = Math.max(0, this.inFlight - 1);
          this.pumpQueue();
        });
    }
  }

  get(key: SpriteKey): SpriteEntry | null {
    const entry = this.entries[key];
    if (entry) return entry;
    const meta = SPRITE_META[key];
    if (meta) this.touchPath(meta.path);
    return null;
  }

  getAtlas(key: AtlasKey): AtlasEntry | null {
    const entry = this.atlases[key];
    if (entry) return entry;
    const meta = ATLAS_META[key];
    if (meta) this.touchPath(meta.path);
    return null;
  }

  getBiomeAssets(id: BiomeId): BiomeAssetSet {
    const assetSet = this.ensureBiomeLoaded(id, 0);
    if (!assetSet.tile || !assetSet.props[0] || !assetSet.props[1]) {
      const biome = BIOME_LIST.find((b) => b.id === id);
      if (biome) {
        if (!assetSet.tile) this.touchPath(biome.tilePath);
        if (!assetSet.props[0]) this.touchPath(biome.propPaths[0]);
        if (!assetSet.props[1]) this.touchPath(biome.propPaths[1]);
      }
    }
    return assetSet;
  }

  private buildFlashMask(
    platform: PlatformAdapter,
    img: PlatformImage,
  ): PlatformCanvas | null {
    const offscreen = platform.createOffscreenCanvas?.(img.width, img.height) ?? null;
    if (!offscreen || offscreen === platform.getMainCanvas()) return null;
    const octx = offscreen.getContext('2d');
    if (!octx) return null;

    try {
      octx.clearRect(0, 0, img.width, img.height);
      octx.drawImage(img as unknown as CanvasImageSource, 0, 0, img.width, img.height);
      octx.globalCompositeOperation = 'source-in';
      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, img.width, img.height);
      octx.globalCompositeOperation = 'source-over';
      return offscreen;
    } catch {
      return null;
    }
  }
}
