import { describe, expect, it, vi } from 'vitest';
import { SynthAudio } from '../audio/SynthAudio';
import { ARTIFACT_DEFS } from '../config/artifacts';
import { ARTIFACT_VARIANTS, FORGE_RELICS } from '../config/forgeTax';
import { META_UPGRADES } from '../config/metaUpgrades';
import { ENEMY_ARCHETYPES } from '../config/params';
import { SKILL_DEFS } from '../config/skills';
import { GameEngine } from '../game/engine';
import {
  ARCHETYPE_TO_SPRITE,
  ARTIFACT_INDEX,
  ATLAS_META,
  FORGE_RELIC_INDEX,
  FORGE_TOOL_INDEX,
  META_INDEX,
  SKILL_INDEX,
  SPRITE_META,
  SpriteBank,
  VARIANT_INLAY_INDEX,
  resolveBossFrame,
  resolveEnemyFrame,
  resolvePlayerFrame,
} from '../game/sprites';
import { SaveManager } from '../game/storage';
import { resolveBrowserAssetSrc } from '../platform/browserAdapter';
import type {
  AudioContextLike,
  PlatformAdapter,
  PlatformCanvas,
  PlatformImage,
  ViewportMetrics,
} from '../platform/types';

function createSpriteTestPlatform(imageSizes: Record<string, { w: number; h: number }>): {
  adapter: PlatformAdapter;
  createdMasks: Array<{ w: number; h: number }>;
} {
  const storage = new Map<string, string>();
  const createdMasks: Array<{ w: number; h: number }> = [];
  const mainCanvas: PlatformCanvas = {
    width: 780,
    height: 1688,
    getContext: () => null,
  };
  const metrics: ViewportMetrics = {
    width: 390,
    height: 844,
    dpr: 2,
    safeTop: 20,
    safeBottom: 20,
    capsuleLeft: 280,
    capsuleBottom: 60,
  };

  const adapter: PlatformAdapter = {
    kind: 'headless',
    debugEnabled: false,
    getViewport: () => metrics,
    getMainCanvas: () => mainCanvas,
    createOffscreenCanvas: (w, h) => {
      createdMasks.push({ w, h });
      return {
        width: w,
        height: h,
        getContext: () =>
          ({
            globalCompositeOperation: 'source-over',
            fillStyle: '#000',
            clearRect: () => undefined,
            drawImage: () => undefined,
            fillRect: () => undefined,
          }) as unknown as CanvasRenderingContext2D,
      };
    },
    loadImage: async (src: string): Promise<PlatformImage | null> => {
      const dim = imageSizes[src];
      if (!dim) return null;
      return { width: dim.w, height: dim.h };
    },
    onResize: () => undefined,
    onPointer: () => undefined,
    storageGet: (k) => storage.get(k) ?? null,
    storageSet: (k, v) => {
      storage.set(k, v);
    },
    createAudioContext: () => null as AudioContextLike | null,
    vibrate: () => undefined,
    showRewardedAd: async () => true,
    shareScore: () => undefined,
    uploadScore: () => undefined,
    postOpenData: () => undefined,
    getSharedCanvas: () => null,
    onLifecycle: () => undefined,
    requestFrame: () => 1,
    cancelFrame: () => undefined,
    now: () => 1000,
    getToast: () => null,
  };

  return { adapter, createdMasks };
}

describe('角色静态关键帧雪碧图与状态映射测试', () => {
  it('主角关键帧按 hurt > recoil > charging > idle 优先级映射', () => {
    // Idle alternation (~4.2 FPS)
    const f0 = resolvePlayerFrame({ hurtFrames: 0, recoilFrames: 0, charging: false }, 0.0);
    const f1 = resolvePlayerFrame({ hurtFrames: 0, recoilFrames: 0, charging: false }, 0.25);
    expect([f0, f1]).toEqual([0, 1]);

    // Charging pose
    expect(resolvePlayerFrame({ hurtFrames: 0, recoilFrames: 0, charging: true }, 0.0)).toBe(2);

    // Release follow-through overrides charging
    expect(resolvePlayerFrame({ hurtFrames: 0, recoilFrames: 8, charging: true }, 0.0)).toBe(3);

    // Hurt recoil overrides everything
    expect(resolvePlayerFrame({ hurtFrames: 12, recoilFrames: 8, charging: true }, 0.0)).toBe(4);

    // 4-frame evolution strip (Sword Lord / Celestial Sovereign)
    expect(resolvePlayerFrame({ hurtFrames: 0, recoilFrames: 0, charging: true }, 0.0, 4)).toBe(2);
    expect(resolvePlayerFrame({ hurtFrames: 0, recoilFrames: 5, charging: false }, 0.0, 4)).toBe(3);

    // 3-frame evolution strip (Spirit Orb)
    expect(resolvePlayerFrame({ hurtFrames: 0, recoilFrames: 0, charging: true }, 0.0, 3)).toBe(2);
    expect(resolvePlayerFrame({ hurtFrames: 0, recoilFrames: 0, charging: false }, 0.25, 3)).toBe(1);
  });

  it('5 类妖物关键帧覆盖平时 2 帧循环与蓄势/出招/破甲关键帧', () => {
    // moth: 2-frame flap
    const mA = resolveEnemyFrame(
      { id: 0, archetype: 'moth', armorBroken: false, telegraphFrames: 0, dashingFrames: 0 },
      0,
    );
    const mB = resolveEnemyFrame(
      { id: 0, archetype: 'moth', armorBroken: false, telegraphFrames: 0, dashingFrames: 0 },
      0.13,
    );
    expect(mA).toBe(0);
    expect(mB).toBe(1);

    // feather: fly_a / fly_b vs aim on telegraph or attackPoseFrames
    expect(
      resolveEnemyFrame(
        { id: 0, archetype: 'feather', armorBroken: false, telegraphFrames: 12, dashingFrames: 0 },
        0,
      ),
    ).toBe(2);
    expect(
      resolveEnemyFrame(
        {
          id: 0,
          archetype: 'feather',
          armorBroken: false,
          telegraphFrames: 0,
          dashingFrames: 0,
          attackPoseFrames: 10,
        },
        0,
      ),
    ).toBe(2);

    // iron: march vs armorBroken -> broken shield frame 2
    expect(
      resolveEnemyFrame(
        { id: 0, archetype: 'iron', armorBroken: false, telegraphFrames: 0, dashingFrames: 0 },
        0.27,
      ),
    ).toBe(1);
    expect(
      resolveEnemyFrame(
        { id: 0, archetype: 'iron', armorBroken: true, telegraphFrames: 0, dashingFrames: 0 },
        0.27,
      ),
    ).toBe(2);

    // bolt: prowl vs telegraph/dashing lunge frame 2
    expect(
      resolveEnemyFrame(
        { id: 0, archetype: 'bolt', armorBroken: false, telegraphFrames: 0, dashingFrames: 8 },
        0,
      ),
    ).toBe(2);
    expect(
      resolveEnemyFrame(
        { id: 0, archetype: 'bolt', armorBroken: false, telegraphFrames: 5, dashingFrames: 0 },
        0,
      ),
    ).toBe(2);

    // wisp: float vs telegraph/attackPose cast flare frame 2
    expect(
      resolveEnemyFrame(
        { id: 0, archetype: 'wisp', armorBroken: false, telegraphFrames: 10, dashingFrames: 0 },
        0,
      ),
    ).toBe(2);
    expect(
      resolveEnemyFrame(
        {
          id: 0,
          archetype: 'wisp',
          armorBroken: false,
          telegraphFrames: 0,
          dashingFrames: 0,
          attackPoseFrames: 6,
        },
        0,
      ),
    ).toBe(2);
  });

  it('玄冥魔尊关键帧按 weak > cast/beam > hover 优先级切换', () => {
    expect(
      resolveBossFrame(
        { weakFrames: 0, beamTelegraphFrames: 0, beamActiveFrames: 0, castPoseFrames: 0 },
        0.0,
      ),
    ).toBe(0);
    expect(
      resolveBossFrame(
        { weakFrames: 0, beamTelegraphFrames: 0, beamActiveFrames: 0, castPoseFrames: 0 },
        0.4,
      ),
    ).toBe(1);
    expect(
      resolveBossFrame(
        { weakFrames: 0, beamTelegraphFrames: 20, beamActiveFrames: 0, castPoseFrames: 0 },
        0,
      ),
    ).toBe(2);
    expect(
      resolveBossFrame(
        { weakFrames: 0, beamTelegraphFrames: 0, beamActiveFrames: 0, castPoseFrames: 15 },
        0,
      ),
    ).toBe(2);
    expect(
      resolveBossFrame(
        { weakFrames: 60, beamTelegraphFrames: 20, beamActiveFrames: 10, castPoseFrames: 15 },
        0,
      ),
    ).toBe(3);
  });

  it('SpriteBank 正确解析横向雪碧图切片尺寸与单帧回退，且按需惰性构建白闪蒙版', async () => {
    const { adapter, createdMasks } = createSpriteTestPlatform({
      [SPRITE_META.player_orb.path]: { w: 384, h: 128 },
      [SPRITE_META.player.path]: { w: 640, h: 128 },
      [SPRITE_META.player_sword.path]: { w: 512, h: 128 },
      [SPRITE_META.player_immortal.path]: { w: 512, h: 128 },
      [SPRITE_META.enemy_moth.path]: { w: 256, h: 128 },
      [SPRITE_META.enemy_feather.path]: { w: 384, h: 128 },
      [SPRITE_META.enemy_iron.path]: { w: 384, h: 128 },
      [SPRITE_META.enemy_bolt.path]: { w: 384, h: 128 },
      [SPRITE_META.enemy_wisp.path]: { w: 384, h: 128 },
      // Single square image should degrade gracefully to 1 frame
      [SPRITE_META.boss_xuanming.path]: { w: 192, h: 192 },
    });

    const bank = new SpriteBank();
    bank.preload(adapter);
    for (let i = 0; i < 40; i++) await Promise.resolve();

    // Flash masks must be built lazily on first read, avoiding mid-combat decode hitches
    expect(createdMasks.length).toBe(0);

    expect(bank.get('player_orb')?.frames).toBe(3);
    expect(bank.get('player_sword')?.frames).toBe(4);
    expect(bank.get('player_immortal')?.frames).toBe(4);

    const pEntry = bank.get('player');
    expect(pEntry).not.toBeNull();
    expect(pEntry?.frames).toBe(5);
    expect(pEntry?.frameWidth).toBe(128);
    expect(pEntry?.frameHeight).toBe(128);
    expect(pEntry?.flashMask?.width).toBe(640);
    // Repeated reads reuse memoized flashMask
    expect(pEntry?.flashMask?.width).toBe(640);
    expect(createdMasks.length).toBe(1);

    const mothEntry = bank.get(ARCHETYPE_TO_SPRITE.moth);
    expect(mothEntry?.frames).toBe(2);
    expect(mothEntry?.frameWidth).toBe(128);

    const bossFallback = bank.get('boss_xuanming');
    expect(bossFallback?.frames).toBe(1);
    expect(bossFallback?.frameWidth).toBe(192);

    // Triggering flashMask getter on all 10 character sprites yields exactly 10 cached masks
    for (const key of Object.keys(SPRITE_META) as Array<keyof typeof SPRITE_META>) {
      void bank.get(key)?.flashMask;
    }
    expect(createdMasks.length).toBe(10);
  });

  it('SpriteBank 限制并发请求不超过 4 路并按需懒加载其他界域', async () => {
    const requested: string[] = [];
    let inFlight = 0;
    let maxInFlight = 0;
    const pendingResolvers: Array<() => void> = [];

    const { adapter } = createSpriteTestPlatform({});
    adapter.loadImage = (src: string) => {
      requested.push(src);
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      return new Promise((resolve) => {
        pendingResolvers.push(() => {
          inFlight -= 1;
          resolve({ width: 256, height: 128 });
        });
      });
    };

    const drainQueue = async () => {
      for (let round = 0; round < 20; round++) {
        if (pendingResolvers.length > 0) {
          expect(maxInFlight).toBeLessThanOrEqual(4);
          const batch = pendingResolvers.splice(0, pendingResolvers.length);
          batch.forEach((fn) => fn());
        }
        await new Promise((r) => setTimeout(r, 0));
        if (pendingResolvers.length === 0) break;
      }
    };

    const bank = new SpriteBank();
    bank.preload(adapter, 'land');
    await drainQueue();

    expect(maxInFlight).toBe(4);
    expect(requested.some((p) => p.includes('tile-land'))).toBe(true);
    expect(requested.some((p) => p.includes('tile-sea'))).toBe(false);

    // Accessing another biome triggers its lazy fetch
    bank.getBiomeAssets('sea');
    await drainQueue();
    expect(requested.some((p) => p.includes('tile-sea'))).toBe(true);
  });

  it('GameEngine 在移动转向、过载受击、妖物出手与 Boss 破防时同步更新动作状态位', () => {
    const { adapter } = createSpriteTestPlatform({});
    const save = new SaveManager(adapter);
    const audio = new SynthAudio(adapter, true);
    const engine = new GameEngine(adapter, audio, save);
    engine.setSeed(77);
    engine.startNewRun('chapter1');
    engine.spawnCooldown = 999;

    // Horizontal facing flip via drag
    engine.onPointerStart(195, 500);
    engine.onPointerMove(165, 500);
    expect(engine.player.facing).toBe(-1);
    engine.onPointerMove(215, 500);
    expect(engine.player.facing).toBe(1);
    engine.onPointerEnd(215, 500);

    // Enemy feather firing triggers attackPoseFrames
    engine.enemies = [
      {
        id: 101,
        archetype: 'feather',
        x: engine.player.x + 120,
        y: engine.player.y - 60,
        vx: 0,
        vy: 0,
        radius: ENEMY_ARCHETYPES.feather.radius,
        hp: 40,
        maxHp: 40,
        speed: 45,
        armorBroken: false,
        hitFlashFrames: 0,
        aiTimer: 10,
        telegraphFrames: 1,
        telegraphAngle: Math.PI,
        dashingFrames: 0,
        dashVx: 0,
        dashVy: 0,
        lockedByRing: false,
        facing: 1,
        attackPoseFrames: 0,
      },
    ];
    engine.stepFixed();
    expect(engine.enemies[0].attackPoseFrames).toBeGreaterThan(0);
    expect(engine.enemies[0].facing).toBe(-1);
  });

  it('SpriteBank 在首轮加载失败或返回空图像时按退避延迟自动重试并成功恢复', async () => {
    vi.useFakeTimers();
    try {
      const calls: Record<string, number> = {};
      const { adapter } = createSpriteTestPlatform({});
      adapter.loadImage = async (src: string) => {
        calls[src] = (calls[src] || 0) + 1;
        if (src === SPRITE_META.player.path && calls[src] === 1) {
          return null;
        }
        return src === SPRITE_META.player.path
          ? { width: 640, height: 128 }
          : { width: 128, height: 128 };
      };

      const bank = new SpriteBank();
      bank.preload(adapter);

      // Flush initial loadImage promises before timers fire
      await vi.advanceTimersByTimeAsync(0);
      expect(bank.get('player')).toBeNull();
      expect(calls[SPRITE_META.player.path]).toBe(1);

      // Advance past first backoff delay (600ms) -> retry succeeds
      await vi.advanceTimersByTimeAsync(600);
      expect(calls[SPRITE_META.player.path]).toBe(2);
      expect(bank.get('player')?.frames).toBe(5);
    } finally {
      vi.useRealTimers();
    }
  });

  it('SpriteBank 加载 8 套界面与世界实体图集并对齐法宝 / 功法 / 灵根 / 奇变 / 仙具索引', async () => {
    expect(ARTIFACT_DEFS.map((d) => ARTIFACT_INDEX[d.id])).toEqual(
      ARTIFACT_DEFS.map((_, i) => i),
    );
    expect(SKILL_DEFS.map((d) => SKILL_INDEX[d.id])).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 2, 3, 4, 5,
    ]);
    expect(
      Object.values(SKILL_INDEX).every((idx) => idx >= 0 && idx < 12),
    ).toBe(true);
    expect(META_UPGRADES.map((d) => META_INDEX[d.id])).toEqual([12, 13, 14, 15, 16, 17]);
    expect(ARTIFACT_VARIANTS.map((v) => VARIANT_INLAY_INDEX[v.id])).toEqual(
      ARTIFACT_VARIANTS.map((_, i) => i),
    );
    expect(FORGE_RELICS.map((r) => FORGE_RELIC_INDEX[r.id])).toEqual(
      FORGE_RELICS.map((_, i) => i),
    );
    expect(FORGE_TOOL_INDEX).toEqual({ hammer: 0, anvil: 1 });

    const { adapter } = createSpriteTestPlatform({
      [ATLAS_META.world_objects.path]: { w: 768, h: 128 },
      [ATLAS_META.forge_furnaces.path]: { w: 384, h: 128 },
      [ATLAS_META.materials.path]: { w: 480, h: 96 },
      [ATLAS_META.artifacts.path]: { w: 480, h: 288 },
      [ATLAS_META.skills_meta.path]: { w: 576, h: 288 },
      [ATLAS_META.variant_inlays.path]: { w: 384, h: 288 },
      [ATLAS_META.forge_tools.path]: { w: 256, h: 128 },
      [ATLAS_META.forge_relics.path]: { w: 288, h: 192 },
      [ATLAS_META.vfx_heroes.path]: { w: 768, h: 672 },
    });

    const bank = new SpriteBank();
    bank.preload(adapter);
    for (let i = 0; i < 40; i++) await Promise.resolve();

    const wo = bank.getAtlas('world_objects');
    expect(wo?.cols).toBe(6);
    expect(wo?.cellWidth).toBe(128);
    expect(wo?.flashMask).not.toBeNull();

    const ff = bank.getAtlas('forge_furnaces');
    expect(ff?.cols).toBe(3);
    expect(ff?.cellWidth).toBe(128);

    const mat = bank.getAtlas('materials');
    expect(mat?.cols).toBe(5);
    expect(mat?.cellWidth).toBe(96);

    const art = bank.getAtlas('artifacts');
    expect(art?.cols).toBe(5);
    expect(art?.rows).toBe(3);
    expect(art?.cellWidth).toBe(96);
    expect(art?.cellHeight).toBe(96);
    expect(art?.flashMask).not.toBeNull();

    const sm = bank.getAtlas('skills_meta');
    expect(sm?.cols).toBe(6);
    expect(sm?.rows).toBe(3);
    expect(sm?.cellWidth).toBe(96);

    const vi = bank.getAtlas('variant_inlays');
    expect(vi?.cols).toBe(4);
    expect(vi?.rows).toBe(3);
    expect(vi?.cellWidth).toBe(96);
    expect(vi?.cellHeight).toBe(96);
    expect(vi?.flashMask).not.toBeNull();

    const ft = bank.getAtlas('forge_tools');
    expect(ft?.cols).toBe(2);
    expect(ft?.rows).toBe(1);
    expect(ft?.cellWidth).toBe(128);
    expect(ft?.cellHeight).toBe(128);
    expect(ft?.flashMask).not.toBeNull();

    const fr = bank.getAtlas('forge_relics');
    expect(fr?.cols).toBe(3);
    expect(fr?.rows).toBe(2);
    expect(fr?.cellWidth).toBe(96);
    expect(fr?.cellHeight).toBe(96);

    const vh = bank.getAtlas('vfx_heroes');
    expect(vh?.cols).toBe(8);
    expect(vh?.rows).toBe(7);
    expect(vh?.cellWidth).toBe(96);
    expect(vh?.cellHeight).toBe(96);
  });

  it('BrowserAdapter 对同名覆盖贴图 hero-teyoupu.png 附加版本查询以防浏览器旧图缓存，且不污染小游戏路径', () => {
    expect(SPRITE_META.hero_teyoupu.path).toBe('assets/sprites/hero-teyoupu.png');
    expect(resolveBrowserAssetSrc('assets/sprites/hero-teyoupu.png')).toBe(
      'assets/sprites/hero-teyoupu.png?v=20261203',
    );
    expect(resolveBrowserAssetSrc('assets/sprites/hero-teyoupu.png?r=1')).toBe(
      'assets/sprites/hero-teyoupu.png?r=1&v=20261203',
    );
    expect(resolveBrowserAssetSrc('assets/sprites/hero-teyoupu.png', '../')).toBe(
      '../assets/sprites/hero-teyoupu.png?v=20261203',
    );
    expect(resolveBrowserAssetSrc('assets/sprites/hero-teyoupu-s2.png')).toBe(
      'assets/sprites/hero-teyoupu-s2.png',
    );
  });

  it('SpriteBank 在四轮重试耗尽后冷却复活、浏览器重试加防缓存参数，并支持按需插队提权', async () => {
    vi.useFakeTimers();
    try {
      const requested: string[] = [];
      let forgeCalls = 0;
      const { adapter } = createSpriteTestPlatform({});
      const baseAdapter: PlatformAdapter = {
        ...adapter,
        kind: 'browser',
        now: () => Date.now(),
        loadImage: async (src: string) => {
          requested.push(src);
          if (src.startsWith(ATLAS_META.forge_tools.path)) {
            forgeCalls += 1;
            // Fail first 4 attempts (initial + 3 retries), succeed on 5th cooldown revival
            return forgeCalls <= 4 ? null : { width: 256, height: 128 };
          }
          return { width: 256, height: 128 };
        },
      };

      const bank = new SpriteBank();
      bank.preload(baseAdapter, 'land');

      // Touch forge_tools immediately while queue still holds Priority-1 items so it promotes to slot 5
      expect(bank.getAtlas('forge_tools')).toBeNull();

      // Unstarted lazy sprite lookup must not enqueue unsolicited load
      const beforeCount = requested.length;
      expect(bank.get('hero_kapibula')).toBeNull();
      expect(requested.length).toBe(beforeCount);

      // Flush first concurrent batch -> promoted forge_tools starts right after initial 4 Priority-0 slots
      await vi.advanceTimersByTimeAsync(0);
      const toolsIdx = requested.findIndex((s) => s.startsWith(ATLAS_META.forge_tools.path));
      expect(toolsIdx).toBeGreaterThanOrEqual(4);
      expect(toolsIdx).toBeLessThan(10);

      // Flush initial load + 3 quick retries (max jitter 400ms per retry)
      await vi.advanceTimersByTimeAsync(7500);
      expect(forgeCalls).toBe(4);
      expect(bank.getAtlas('forge_tools')).toBeNull();
      expect(requested.some((s) => s === `${ATLAS_META.forge_tools.path}?r=1`)).toBe(true);
      expect(requested.some((s) => s === `${ATLAS_META.forge_tools.path}?r=3`)).toBe(true);

      // Before 5000ms cooldown expires, reading does not revive yet
      await vi.advanceTimersByTimeAsync(3000);
      expect(bank.getAtlas('forge_tools')).toBeNull();
      expect(forgeCalls).toBe(4);

      // Past 5000ms cooldown, next getAtlas('forge_tools') call revives and loads it
      await vi.advanceTimersByTimeAsync(2500);
      expect(bank.getAtlas('forge_tools')).toBeNull();
      await vi.advanceTimersByTimeAsync(100);
      expect(forgeCalls).toBe(5);
      expect(bank.getAtlas('forge_tools')?.cols).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
