import { describe, expect, it } from 'vitest';
import { SynthAudio } from '../audio/SynthAudio';
import { HERO_DEFS, HERO_MAP, getHeroDef, type HeroId } from '../config/heroes';
import { TUNING } from '../config/params';
import { GameEngine } from '../game/engine';
import { SPRITE_META, SpriteBank } from '../game/sprites';
import { SaveManager } from '../game/storage';
import type { Enemy } from '../game/types';
import type {
  AudioContextLike,
  PlatformAdapter,
  PlatformCanvas,
  PlatformImage,
  PointerHandlers,
  ViewportMetrics,
} from '../platform/types';

const TEST_STORAGE_KEY = 'lingzhen_posha_save_v1';

function createHeroTestEnv(options?: {
  kind?: PlatformAdapter['kind'];
  loadedPaths?: string[];
  initialRawSave?: string | null;
}) {
  const storage = new Map<string, string>();
  if (options?.initialRawSave !== undefined && options.initialRawSave !== null) {
    storage.set(TEST_STORAGE_KEY, options.initialRawSave);
  }
  const mockCanvas: PlatformCanvas = {
    width: 780,
    height: 1688,
    getContext: () => null,
  };
  const viewport: ViewportMetrics = {
    width: 390,
    height: 844,
    dpr: 2,
    safeTop: 20,
    safeBottom: 20,
    capsuleLeft: 280,
    capsuleBottom: 60,
  };
  const loadedPaths = options?.loadedPaths ?? [];
  const adapter: PlatformAdapter = {
    kind: options?.kind ?? 'headless',
    debugEnabled: false,
    getViewport: () => viewport,
    getMainCanvas: () => mockCanvas,
    onResize: () => undefined,
    onPointer: (_h: PointerHandlers) => undefined,
    storageGet: (k) => storage.get(k) ?? null,
    storageSet: (k, v) => {
      storage.set(k, v);
    },
    loadImage: async (path: string) => {
      loadedPaths.push(path);
      return {
        src: path,
        width: 512,
        height: 128,
      } as PlatformImage;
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
  const save = new SaveManager(adapter);
  const audio = new SynthAudio(adapter, true);
  const engine = new GameEngine(adapter, audio, save);
  engine.setSeed(424242);
  return { adapter, save, audio, engine, storage, loadedPaths };
}

function selectHero(engine: GameEngine, heroId: HeroId): void {
  engine.uiButtons = [
    { id: `select_hero_${heroId}`, rect: { x: 10, y: 10, w: 100, h: 40 } },
  ];
  engine.onPointerStart(20, 20);
  engine.onPointerEnd(20, 20);
}

describe('Hero Roster & Skins', () => {
  it('defines all 6 heroes cleanly and falls back safely', () => {
    expect(HERO_DEFS).toHaveLength(6);
    const ids = HERO_DEFS.map((h) => h.id);
    expect(ids).toEqual(['cultivator', 'teyoupu', 'matela', 'kapibula', 'facai', 'manong']);
    for (const hero of HERO_DEFS) {
      expect(HERO_MAP[hero.id]).toBe(hero);
      if (hero.spriteKey) {
        expect(SPRITE_META[hero.spriteKey]).toBeDefined();
        expect(SPRITE_META[hero.spriteKey].frames).toBe(4);
      }
    }
    expect(getHeroDef('invalid_hero_id').id).toBe('cultivator');
    expect(getHeroDef(null).id).toBe('cultivator');
  });

  it('persists selectedHero via SaveManager and sanitizes unknown values', () => {
    const { save, engine, storage } = createHeroTestEnv();
    expect(save.getData().selectedHero).toBe('cultivator');

    selectHero(engine, 'facai');
    expect(save.getData().selectedHero).toBe('facai');

    const rawSaved = storage.get(TEST_STORAGE_KEY) ?? '';
    const reloaded = createHeroTestEnv({ initialRawSave: rawSaved });
    expect(reloaded.save.getData().selectedHero).toBe('facai');

    const corrupted = createHeroTestEnv({
      initialRawSave: JSON.stringify({ selectedHero: 'not_a_real_hero' }),
    });
    expect(corrupted.save.getData().selectedHero).toBe('cultivator');
  });

  it('loads meme hero sprites lazily on browser and preloads all 5 on WeChat', async () => {
    const browserPaths: string[] = [];
    const browserEnv = createHeroTestEnv({ kind: 'browser', loadedPaths: browserPaths });
    const browserBank = new SpriteBank();
    browserBank.preload(browserEnv.adapter, 'land', 'hero_teyoupu');
    for (let i = 0; i < 8; i++) {
      await Promise.resolve();
    }

    expect(browserPaths).toContain('assets/sprites/hero-teyoupu.png');
    expect(browserPaths).not.toContain('assets/sprites/hero-manong.png');
    expect(browserPaths).not.toContain('assets/sprites/hero-facai.png');

    browserBank.ensureHeroLoaded('hero_manong');
    for (let i = 0; i < 8; i++) {
      await Promise.resolve();
    }
    expect(browserPaths).toContain('assets/sprites/hero-manong.png');

    const wechatPaths: string[] = [];
    const wechatEnv = createHeroTestEnv({ kind: 'wechat', loadedPaths: wechatPaths });
    const wechatBank = new SpriteBank();
    wechatBank.preload(wechatEnv.adapter, 'land', null);
    for (let i = 0; i < 60; i++) {
      await Promise.resolve();
    }
    for (const hero of HERO_DEFS) {
      if (hero.spriteKey) {
        expect(wechatPaths).toContain(SPRITE_META[hero.spriteKey].path);
      }
    }
  });

  it('Te Youpu gains +1 shield, spawns 3 gold walls, and blocks enemy bullets', () => {
    const { engine } = createHeroTestEnv();
    selectHero(engine, 'teyoupu');
    engine.startNewRun('chapter1');

    expect(engine.player.shield).toBe(1);

    engine.player.charging = true;
    engine.player.chargeRatio = 0.88;
    engine.releaseBurst();

    expect(engine.goldWalls).toHaveLength(3);
    const wall = engine.goldWalls[0];
    const hpBefore = wall.hp;
    engine.bullets.push({
      id: 999,
      x: wall.x,
      y: wall.y,
      vx: 0,
      vy: 0,
      radius: 5,
      color: '#ff6e54',
      lifeFrames: 60,
    });
    engine.stepFixed();
    expect(engine.bullets).toHaveLength(0);
    expect(wall.hp).toBe(hpBefore - 1);
  });

  it('Ma Tela moves faster and fires rockets plus an orbital laser every 3rd burst', () => {
    const baseEnv = createHeroTestEnv();
    const matelaEnv = createHeroTestEnv();
    selectHero(matelaEnv.engine, 'matela');

    expect(matelaEnv.engine.getPlayerMoveSpeed()).toBeGreaterThan(
      baseEnv.engine.getPlayerMoveSpeed(),
    );
    expect(matelaEnv.engine.getChargeDurationSec()).toBeLessThan(
      baseEnv.engine.getChargeDurationSec(),
    );

    matelaEnv.engine.startNewRun('chapter1');
    const ironTarget = {
      id: 901,
      archetype: 'iron' as const,
      x: matelaEnv.engine.player.x + 90,
      y: matelaEnv.engine.player.y,
      vx: 0,
      vy: 0,
      radius: 18,
      hp: 300,
      maxHp: 300,
      speed: 20,
      armorBroken: true,
      hitFlashFrames: 0,
      aiTimer: 1,
      telegraphFrames: 0,
      telegraphAngle: 0,
      dashingFrames: 0,
      dashVx: 0,
      dashVy: 0,
      lockedByRing: false,
    };
    matelaEnv.engine.enemies = [ironTarget];

    for (let burst = 1; burst <= 3; burst++) {
      matelaEnv.engine.player.charging = true;
      matelaEnv.engine.player.chargeRatio = 0.6;
      matelaEnv.engine.releaseBurst();
    }
    expect(matelaEnv.engine.pendingRockets.some((r) => r.isLaser)).toBe(true);

    const hpBeforeRockets = ironTarget.hp;
    for (let f = 0; f < 35; f++) {
      matelaEnv.engine.stepFixed();
    }
    expect(ironTarget.hp).toBeLessThan(hpBeforeRockets);
  });

  it('Kapibula grants +2 maxHp, slows enemies inside ring, and heals + shoots tangerines on 4th burst', () => {
    const { engine } = createHeroTestEnv();
    selectHero(engine, 'kapibula');
    engine.startNewRun('chapter1');

    expect(engine.player.maxHp).toBe(TUNING.playerBaseMaxHp + 2);
    engine.player.hp = engine.player.maxHp - 2;

    const slowTarget: Enemy = {
      id: 911,
      archetype: 'moth',
      x: engine.player.x + 40,
      y: engine.player.y,
      vx: 0,
      vy: 0,
      radius: 14,
      hp: 500,
      maxHp: 500,
      speed: 55,
      armorBroken: false,
      hitFlashFrames: 0,
      aiTimer: 1,
      telegraphFrames: 0,
      telegraphAngle: 0,
      dashingFrames: 0,
      dashVx: 0,
      dashVy: 0,
      lockedByRing: false,
    };
    engine.enemies = [slowTarget];
    engine.player.charging = true;
    engine.player.chargeRatio = 0.5;
    engine.stepFixed();
    expect(slowTarget.slowFrames ?? 0).toBeGreaterThan(0);

    for (let b = 0; b < 4; b++) {
      engine.player.charging = true;
      engine.player.chargeRatio = 0.5;
      engine.releaseBurst();
    }
    expect(engine.player.hp).toBe(engine.player.maxHp - 1);
    expect(engine.needles.some((n) => n.kind === 'tangerine')).toBe(true);
  });

  it('Fa Cai Jun damages enemies with orbiting wind tiles and triggers gang-bloom echo', () => {
    const { engine } = createHeroTestEnv();
    selectHero(engine, 'facai');
    engine.startNewRun('chapter1');

    const ang = engine.heroOrbitAngle + 0.05;
    engine.enemies.push({
      id: 22,
      archetype: 'iron',
      x: engine.player.x + Math.cos(ang) * 52,
      y: engine.player.y + Math.sin(ang) * 52,
      vx: 0,
      vy: 0,
      radius: 18,
      hp: 200,
      maxHp: 200,
      speed: 0,
      armorBroken: true,
      hitFlashFrames: 0,
      aiTimer: 1,
      telegraphFrames: 0,
      telegraphAngle: 0,
      dashingFrames: 0,
      dashVx: 0,
      dashVy: 0,
      lockedByRing: false,
    });

    engine.stepFixed();
    expect(engine.enemies[0].hp).toBeLessThan(200);

    // Deterministic check: across multiple bursts, 35% echo chance queues pendingEchoes
    let sawEcho = false;
    for (let i = 0; i < 15; i++) {
      engine.player.charging = true;
      engine.player.chargeRatio = 0.6;
      engine.releaseBurst();
      if (engine.pendingEchoes.length > 0) {
        sawEcho = true;
        break;
      }
    }
    expect(sawEcho).toBe(true);
  });

  it('Ma Nong Jun launches glitch needles and slows nearby enemies on bullet erase', () => {
    const { engine } = createHeroTestEnv();
    selectHero(engine, 'manong');
    engine.startNewRun('chapter1');

    expect(engine.player.maxHp).toBe(TUNING.playerBaseMaxHp - 1);

    const slowTarget: Enemy = {
      id: 933,
      archetype: 'moth',
      x: engine.player.x + 110,
      y: engine.player.y,
      vx: 0,
      vy: 0,
      radius: 14,
      hp: 200,
      maxHp: 200,
      speed: 40,
      armorBroken: false,
      hitFlashFrames: 0,
      aiTimer: 1,
      telegraphFrames: 0,
      telegraphAngle: 0,
      dashingFrames: 0,
      dashVx: 0,
      dashVy: 0,
      lockedByRing: false,
    };
    engine.enemies = [slowTarget];
    engine.bullets.push({
      id: 501,
      x: engine.player.x + 28,
      y: engine.player.y,
      vx: 0,
      vy: 0,
      radius: 5,
      color: '#ff6e54',
      lifeFrames: 60,
    });

    engine.player.charging = true;
    engine.player.chargeRatio = 0.88;
    engine.releaseBurst();

    expect(engine.needles.filter((n) => n.kind === 'glitch').length).toBeGreaterThanOrEqual(2);
    expect(slowTarget.slowFrames ?? 0).toBeGreaterThanOrEqual(119);
  });
});
