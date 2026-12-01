import { BIOME_LIST, type BiomeId } from '../config/biomes';
import type { EnemyArchetypeId } from '../config/params';
import type { PlatformAdapter, PlatformCanvas, PlatformImage } from '../platform/types';
import type { BossState, Enemy, PlayerState } from './types';

export type SpriteKey =
  | 'player_orb'
  | 'player'
  | 'player_sword'
  | 'player_immortal'
  | 'enemy_moth'
  | 'enemy_feather'
  | 'enemy_iron'
  | 'enemy_bolt'
  | 'enemy_wisp'
  | 'boss_xuanming';

export interface SpriteSheetMeta {
  path: string;
  frames: number;
  cellSize: number;
}

export const SPRITE_META: Record<SpriteKey, SpriteSheetMeta> = {
  player_orb: { path: 'assets/sprites/player-orb.png', frames: 3, cellSize: 128 },
  player: { path: 'assets/sprites/player.png', frames: 5, cellSize: 128 },
  player_sword: { path: 'assets/sprites/player-sword.png', frames: 4, cellSize: 128 },
  player_immortal: { path: 'assets/sprites/player-immortal.png', frames: 4, cellSize: 128 },
  enemy_moth: { path: 'assets/sprites/enemy-moth.png', frames: 2, cellSize: 128 },
  enemy_feather: { path: 'assets/sprites/enemy-feather.png', frames: 3, cellSize: 128 },
  enemy_iron: { path: 'assets/sprites/enemy-iron.png', frames: 3, cellSize: 128 },
  enemy_bolt: { path: 'assets/sprites/enemy-bolt.png', frames: 3, cellSize: 128 },
  enemy_wisp: { path: 'assets/sprites/enemy-wisp.png', frames: 3, cellSize: 128 },
  boss_xuanming: { path: 'assets/sprites/boss-xuanming.png', frames: 4, cellSize: 192 },
};

export const SPRITE_PATHS: Record<SpriteKey, string> = {
  player_orb: SPRITE_META.player_orb.path,
  player: SPRITE_META.player.path,
  player_sword: SPRITE_META.player_sword.path,
  player_immortal: SPRITE_META.player_immortal.path,
  enemy_moth: SPRITE_META.enemy_moth.path,
  enemy_feather: SPRITE_META.enemy_feather.path,
  enemy_iron: SPRITE_META.enemy_iron.path,
  enemy_bolt: SPRITE_META.enemy_bolt.path,
  enemy_wisp: SPRITE_META.enemy_wisp.path,
  boss_xuanming: SPRITE_META.boss_xuanming.path,
};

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

const LOAD_ORDER: readonly SpriteKey[] = [
  'player_orb',
  'player',
  'player_sword',
  'player_immortal',
  'enemy_moth',
  'enemy_feather',
  'enemy_iron',
  'enemy_bolt',
  'enemy_wisp',
  'boss_xuanming',
];

const RETRY_DELAYS_MS = [600, 1400, 2800] as const;

export class SpriteBank {
  private entries: Partial<Record<SpriteKey, SpriteEntry>> = {};
  private biomeAssets: Partial<Record<BiomeId, BiomeAssetSet>> = {};
  private preloaded = false;

  preload(platform: PlatformAdapter): void {
    if (this.preloaded || typeof platform.loadImage !== 'function') return;
    this.preloaded = true;

    for (const key of LOAD_ORDER) {
      const meta = SPRITE_META[key];
      this.loadImageWithRetry(platform, meta.path, 0, (img) => {
        const multi = meta.frames > 1 && img.width >= img.height * meta.frames;
        const frames = multi ? meta.frames : 1;
        const frameWidth = multi ? Math.floor(img.width / meta.frames) : img.width;
        const frameHeight = img.height;
        const flashMask = this.buildFlashMask(platform, img);
        this.entries[key] = { image: img, flashMask, frames, frameWidth, frameHeight };
      });
    }

    for (const biome of BIOME_LIST) {
      const assetSet: BiomeAssetSet = { tile: null, props: [null, null] };
      this.biomeAssets[biome.id] = assetSet;
      this.loadImageWithRetry(platform, biome.tilePath, 0, (img) => {
        assetSet.tile = img;
      });
      biome.propPaths.forEach((propPath, idx) => {
        this.loadImageWithRetry(platform, propPath, 0, (img) => {
          assetSet.props[idx as 0 | 1] = img;
        });
      });
    }
  }

  private loadImageWithRetry(
    platform: PlatformAdapter,
    path: string,
    attempt: number,
    onLoaded: (img: PlatformImage) => void,
  ): void {
    if (typeof platform.loadImage !== 'function') return;

    const scheduleRetry = () => {
      if (attempt < RETRY_DELAYS_MS.length) {
        setTimeout(
          () => this.loadImageWithRetry(platform, path, attempt + 1, onLoaded),
          RETRY_DELAYS_MS[attempt],
        );
      }
    };

    void platform
      .loadImage(path)
      .then((img) => {
        if (!img || img.width <= 0 || img.height <= 0) {
          scheduleRetry();
          return;
        }
        onLoaded(img);
      })
      .catch(() => {
        scheduleRetry();
      });
  }

  get(key: SpriteKey): SpriteEntry | null {
    return this.entries[key] ?? null;
  }

  getBiomeAssets(id: BiomeId): BiomeAssetSet {
    return this.biomeAssets[id] ?? { tile: null, props: [null, null] };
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
