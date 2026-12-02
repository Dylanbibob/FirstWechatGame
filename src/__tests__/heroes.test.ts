import { describe, expect, it } from 'vitest';
import {
  HERO_DEFS,
  HERO_MAP,
  getHeroDef,
  getHeroStageForm,
  type HeroId,
} from '../config/heroes';
import {
  KAPIBULA_PUDDLE_DURATION_SEC,
  MANONG_BSOD_SLOW_FRAMES,
  TEYOUPU_BOOGIE_STUN_FRAMES,
  TEYOUPU_CONE_SPREAD_DEG,
  createHeroCombatState,
  onHeroBurst,
  onHeroMoveStep,
  resolveHeroChargeGeometry,
  tickHeroCombatEffects,
} from '../game/heroCombat';
import { SPRITE_META, SpriteBank } from '../game/sprites';
import { SaveManager, createDefaultSave } from '../game/storage';
import type { Enemy, EnemyBullet } from '../game/types';
import type {
  AudioContextLike,
  PlatformAdapter,
  PlatformCanvas,
  PlatformImage,
  PointerHandlers,
  ViewportMetrics,
} from '../platform/types';

const TEST_STORAGE_KEY = 'lingzhen_posha_save_v1';

function createTestPlatform(options?: {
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
  return { adapter, save, storage, loadedPaths };
}

function makeEnemy(id: number, x: number, y: number, hp = 200): Enemy {
  return {
    id,
    archetype: 'moth',
    x,
    y,
    vx: 0,
    vy: 0,
    radius: 14,
    hp,
    maxHp: hp,
    speed: 60,
    armorBroken: false,
    hitFlashFrames: 0,
    aiTimer: 1,
    telegraphFrames: 18,
    telegraphAngle: 0,
    dashingFrames: 0,
    dashVx: 0,
    dashVy: 0,
    lockedByRing: false,
  };
}

function makeBullet(id: number, x: number, y: number): EnemyBullet {
  return {
    id,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: 5,
    color: '#ff6e54',
    lifeFrames: 90,
  };
}

describe('Hero Roster, Zero-Sum Rebalance & 4-Stage Forms', () => {
  it('defines 6 zero-sum balanced heroes with pip-scale hp/shield and clean YMCA theme for Te Youpu', () => {
    expect(HERO_DEFS).toHaveLength(6);
    expect(HERO_DEFS.map((h) => h.id)).toEqual([
      'cultivator',
      'teyoupu',
      'matela',
      'kapibula',
      'facai',
      'manong',
    ]);

    for (const hero of HERO_DEFS) {
      expect(HERO_MAP[hero.id]).toBe(hero);
      expect(hero.hpBonus).toBeGreaterThanOrEqual(-1);
      expect(hero.hpBonus).toBeLessThanOrEqual(1);
      expect(hero.shieldBonus).toBeGreaterThanOrEqual(0);
      expect(hero.shieldBonus).toBeLessThanOrEqual(1);
      if (hero.spriteKey) {
        expect(SPRITE_META[hero.spriteKey]).toBeDefined();
        expect(SPRITE_META[hero.spriteKey].frames).toBe(4);
      }
    }

    const teyoupu = HERO_MAP.teyoupu;
    expect(teyoupu.ringStyle).toBe('rally_cone');
    expect(teyoupu.ringRadiusMult).toBe(1.05);
    expect(teyoupu.damageMult).toBe(0.96);
    expect(teyoupu.chargeSpeedMult).toBe(1.02);
    expect(teyoupu.moveSpeedMult).toBe(1.04);
    expect(teyoupu.hpBonus).toBe(0);
    expect(teyoupu.shieldBonus).toBe(0);
    const teyoupuCopy = `${teyoupu.title} ${teyoupu.tagline} ${teyoupu.passiveSummary} ${teyoupu.signatureSummary} ${teyoupu.calloutTag}`;
    expect(teyoupuCopy).not.toMatch(/砖|墙|砌/);

    expect(HERO_MAP.matela.moveSpeedMult).toBe(1.1);
    expect(HERO_MAP.matela.chargeSpeedMult).toBe(1.06);
    expect(HERO_MAP.matela.ringRadiusMult).toBe(0.9);
    expect(HERO_MAP.matela.damageMult).toBe(0.96);
    expect(HERO_MAP.matela.hpBonus).toBe(0);

    expect(HERO_MAP.kapibula.hpBonus).toBe(1);
    expect(HERO_MAP.kapibula.ringRadiusMult).toBe(1.06);
    expect(HERO_MAP.kapibula.moveSpeedMult).toBe(0.9);
    expect(HERO_MAP.kapibula.damageMult).toBe(0.92);
    expect(HERO_MAP.kapibula.chargeSpeedMult).toBe(0.96);

    expect(HERO_MAP.facai.critChanceBonus).toBe(0.1);
    expect(HERO_MAP.facai.stoneDropBonus).toBe(0.18);
    expect(HERO_MAP.facai.damageMult).toBe(0.95);
    expect(HERO_MAP.facai.ringRadiusMult).toBe(0.96);

    expect(HERO_MAP.manong.chargeSpeedMult).toBe(1.1);
    expect(HERO_MAP.manong.moveSpeedMult).toBe(1.04);
    expect(HERO_MAP.manong.damageMult).toBe(0.94);
    expect(HERO_MAP.manong.hpBonus).toBe(-1);

    expect(getHeroDef('invalid_hero_id').id).toBe('cultivator');
    expect(getHeroDef(null).id).toBe('cultivator');
  });

  it('provides 4-stage sprite keys and approved form names for every hero', () => {
    const expectedNames: Record<HeroId, [string, string, string, string]> = {
      cultivator: ['太初灵珠', '问道少年', '御剑道君', '九天仙尊'],
      teyoupu: ['街角演讲客', '迪斯科舞王', '巡演巨星', '宇宙大统领'],
      matela: ['车库模型手', '发射总监', '火星拓荒王', '星际殖民帝'],
      kapibula: ['浴盆小豚', '顶橘汤客', '温泉住持', '万佛大橘仙'],
      facai: ['巷口雀友', '茶馆雀霸', '赌城雀圣', '天胡财神'],
      manong: ['实习牛马', '全栈通宵侠', '架构头发仙', '赛博造物主'],
    };

    for (const hero of HERO_DEFS) {
      const names = [1, 2, 3, 4].map((s) => getHeroStageForm(hero.id, s as 1 | 2 | 3 | 4).name);
      expect(names).toEqual(expectedNames[hero.id]);

      if (hero.id !== 'cultivator') {
        expect(hero.stageSpriteKeys).toEqual({
          1: `hero_${hero.id}`,
          2: `hero_${hero.id}_s2`,
          3: `hero_${hero.id}_s3`,
          4: `hero_${hero.id}_s4`,
        });
      }
    }
  });

  it('loads meme hero sprites lazily on browser and preloads all 5 on WeChat', async () => {
    const browserPaths: string[] = [];
    const browserEnv = createTestPlatform({ kind: 'browser', loadedPaths: browserPaths });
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
    const wechatEnv = createTestPlatform({ kind: 'wechat', loadedPaths: wechatPaths });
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
});

describe('SaveData v5 Hero Unlocks & Migration', () => {
  it('defaults to version 5 with only cultivator unlocked and blocks locked hero selection', () => {
    const fresh = createDefaultSave();
    expect(fresh.version).toBe(5);
    expect(fresh.unlockedHeroes).toEqual(['cultivator']);
    expect(fresh.selectedHero).toBe('cultivator');

    const { save } = createTestPlatform();
    expect(save.isHeroUnlocked('cultivator')).toBe(true);
    expect(save.isHeroUnlocked('teyoupu')).toBe(false);
    expect(save.selectHero('teyoupu')).toBe(false);
    expect(save.getData().selectedHero).toBe('cultivator');
  });

  it('supports dual-path unlocks via milestones and Spirit Stone / Tribute purchases', () => {
    const { save, storage } = createTestPlatform();

    // Milestone path: clear 'land' -> unlocks teyoupu
    save.recordRun(1200, 5, true, 'land');
    expect(save.isHeroUnlocked('teyoupu')).toBe(true);

    // Milestone path: 30 golden bursts -> unlocks matela
    save.recordCareerProgress({ goldenBursts: 29 });
    expect(save.isHeroUnlocked('matela')).toBe(false);
    const unlockedMatela = save.recordCareerProgress({ goldenBursts: 1 });
    expect(unlockedMatela).toContain('matela');
    expect(save.isHeroUnlocked('matela')).toBe(true);

    // Milestone path: 15 forge strikes -> unlocks kapibula
    save.recordCareerProgress({ forgeStrikes: 15 });
    expect(save.isHeroUnlocked('kapibula')).toBe(true);

    // Purchase path: facai via Tribute Points, manong via Spirit Stones
    expect(save.purchaseHeroUnlock('teyoupu', 'stones')).toBe(false); // already unlocked
    expect(save.purchaseHeroUnlock('facai', 'tribute')).toBe(false); // insufficient tribute
    save.getData().tributePoints = 60;
    expect(save.purchaseHeroUnlock('facai', 'tribute')).toBe(true);
    expect(save.getData().tributePoints).toBe(0);
    expect(save.isHeroUnlocked('facai')).toBe(true);

    save.getData().spiritStones = 240;
    expect(save.purchaseHeroUnlock('manong', 'stones')).toBe(true);
    expect(save.getData().spiritStones).toBe(0);
    expect(save.isHeroUnlocked('manong')).toBe(true);

    // Select & persist unlocked hero
    expect(save.selectHero('facai')).toBe(true);
    const reloaded = createTestPlatform({ initialRawSave: storage.get(TEST_STORAGE_KEY) ?? '' });
    expect(reloaded.save.getData().selectedHero).toBe('facai');
    expect(reloaded.save.isHeroUnlocked('manong')).toBe(true);
  });

  it('migrates v4 saves safely: auto-unlocks satisfied milestones and falls back locked selectedHero', () => {
    const v4Veteran = JSON.stringify({
      version: 4,
      selectedHero: 'manong', // locked in v5 since bestWave < 15 and no tribulations
      spiritStones: 450,
      bestWave: 6,
      clearedBiomes: { land: true },
      ownedArtifacts: {
        disk_bamboo: { id: 'disk_bamboo', level: 25, affix: null, variant: null, secondaryVariant: null },
      },
    });
    const vetEnv = createTestPlatform({ initialRawSave: v4Veteran });
    const vetData = vetEnv.save.getData();
    expect(vetData.version).toBe(5);
    expect(vetEnv.save.isHeroUnlocked('cultivator')).toBe(true);
    expect(vetEnv.save.isHeroUnlocked('teyoupu')).toBe(true);
    expect(vetEnv.save.isHeroUnlocked('kapibula')).toBe(true);
    expect(vetEnv.save.isHeroUnlocked('facai')).toBe(true);
    expect(vetEnv.save.isHeroUnlocked('manong')).toBe(false);
    expect(vetData.selectedHero).toBe('cultivator');

    const v4Low = JSON.stringify({
      version: 4,
      selectedHero: 'teyoupu',
      spiritStones: 30,
      bestWave: 2,
      clearedBiomes: {},
    });
    const lowEnv = createTestPlatform({ initialRawSave: v4Low });
    expect(lowEnv.save.getUnlockedHeroes()).toEqual(['cultivator']);
    expect(lowEnv.save.getData().selectedHero).toBe('cultivator');
  });
});

describe('Distinct Hero Combat Kits (heroCombat.ts)', () => {
  it('Te Youpu: builds Rally Hype & YMCA rhythm, fires 75° cone stun, and surges at 100 Hype', () => {
    const state = createHeroCombatState('teyoupu');
    expect(TEYOUPU_CONE_SPREAD_DEG).toBe(75);
    expect(state.ymcaLetter).toBe('Y');

    // Move right in steps to advance YMCA letters and reach 100 Hype
    for (let i = 0; i < 9; i++) {
      onHeroMoveStep(state, 26, 0, 0.1);
    }
    expect(state.ymcaLetter).toBe('M');
    expect(state.rallyHype).toBe(100);

    const chargeGeo = resolveHeroChargeGeometry(state, 100, 100, 90, 0.9, 2);
    expect(chargeGeo.shape).toBe('rally_cone');
    expect(chargeGeo.cone?.spotlightSurge).toBe(true);

    const ahead = makeEnemy(1, 240, 100, 200);
    const behind = makeEnemy(2, 20, 100, 200);
    const coneBullet = makeBullet(10, 160, 100);
    const bullets = [coneBullet];

    const res = onHeroBurst(state, {
      playerX: 100,
      playerY: 100,
      blastRadius: 90,
      blastDamage: 20,
      chargeRatio: 0.9,
      isGolden: true,
      stage: 2,
      enemies: [ahead, behind],
      bullets,
    });

    expect(res.spotlightSurge).toBe(true);
    expect(res.callout).toContain('BIG! HUGE!');
    expect(res.stunnedEnemyIds).toEqual([1]);
    expect(res.stunFrames).toBe(TEYOUPU_BOOGIE_STUN_FRAMES);
    expect(ahead.hp).toBeLessThan(200);
    expect(ahead.slowFrames).toBe(45);
    expect(behind.hp).toBe(200);
    expect(bullets).toHaveLength(0);
    expect(state.rallyHype).toBe(0);
  });

  it('Ma Tela: paints landing-pad crosshair, drops Starship slam, and triggers orbital laser every 3rd burst', () => {
    const state = createHeroCombatState('matela');
    onHeroMoveStep(state, 10, 0, 0.05);

    const geo = resolveHeroChargeGeometry(state, 100, 100, 80, 0.75, 2);
    expect(geo.shape).toBe('landing_pad');
    expect(geo.landingPad!.x).toBeGreaterThan(100);

    const target = makeEnemy(11, geo.landingPad!.x, geo.landingPad!.y, 300);
    const bullets = [makeBullet(12, geo.landingPad!.x, geo.landingPad!.y)];

    for (let burst = 1; burst <= 3; burst++) {
      resolveHeroChargeGeometry(state, 100, 100, 80, 0.75, 2);
      const res = onHeroBurst(state, {
        playerX: 100,
        playerY: 100,
        blastRadius: 80,
        blastDamage: 22,
        chargeRatio: 0.75,
        isGolden: false,
        stage: 2,
        enemies: [target],
        bullets,
      });
      expect(res.spawnedOrbitalLaser).toBe(burst === 3);
    }

    expect(state.pendingSlams.some((s) => s.isOrbitalLaser)).toBe(true);

    let sawLaserResolve = false;
    for (let f = 0; f < 30; f++) {
      const tick = tickHeroCombatEffects(state, [target], bullets, 1 / 60, 100, 100);
      if (tick.slamsResolved.some((s) => s.isOrbitalLaser)) {
        sawLaserResolve = true;
      }
    }
    expect(sawLaserResolve).toBe(true);
    expect(target.hp).toBeLessThan(300);
    expect(bullets).toHaveLength(0);
  });

  it('Kapibula: spawns 4.5s steaming onsen puddle with 30% slow + DoT and heals +1 HP on 4th burst', () => {
    const state = createHeroCombatState('kapibula');
    const enemy = makeEnemy(21, 130, 100, 150);

    for (let b = 1; b <= 3; b++) {
      const res = onHeroBurst(state, {
        playerX: 100,
        playerY: 100,
        blastRadius: 90,
        blastDamage: 20,
        chargeRatio: 0.6,
        isGolden: false,
        stage: 1,
        enemies: [enemy],
        bullets: [],
        playerHp: 3,
        playerMaxHp: 5,
      });
      expect(res.spawnedOnsenPuddle).toBe(true);
      expect(res.healHp).toBe(0);
    }

    const fourth = onHeroBurst(state, {
      playerX: 100,
      playerY: 100,
      blastRadius: 90,
      blastDamage: 20,
      chargeRatio: 0.6,
      isGolden: false,
      stage: 1,
      enemies: [enemy],
      bullets: [],
      playerHp: 3,
      playerMaxHp: 5,
    });
    expect(fourth.healHp).toBe(1);
    expect(state.onsenPuddles[0].lifeSec).toBe(KAPIBULA_PUDDLE_DURATION_SEC);

    const tick = tickHeroCombatEffects(state, [enemy], [], 0.3, 100, 100);
    expect(tick.enemySpeedMultipliers[enemy.id]).toBeCloseTo(0.7, 5);
    expect(tick.onsenTickedEnemyIds).toContain(enemy.id);
    expect(enemy.hp).toBeLessThan(150);

    // Puddles expire cleanly after 4.5s
    tickHeroCombatEffects(state, [enemy], [], 4.6, 100, 100);
    expect(state.onsenPuddles).toHaveLength(0);
  });

  it('Fa Cai Jun: shuffles tiles and fires directional Mahjong tsunami clearing bullets with crits', () => {
    const state = createHeroCombatState('facai');
    onHeroMoveStep(state, 35, 0, 0.1);
    expect(state.shuffleCadence).toBe(1);

    const enemy = makeEnemy(31, 140, 100, 200);
    const bullets = [makeBullet(32, 130, 105), makeBullet(33, 155, 95)];

    const burst = onHeroBurst(state, {
      playerX: 100,
      playerY: 100,
      blastRadius: 85,
      blastDamage: 24,
      chargeRatio: 0.85,
      isGolden: true,
      stage: 2,
      enemies: [enemy],
      bullets,
    });
    expect(burst.spawnedTsunami).toBe(true);
    expect(burst.callout).toBe('推牌胡了!');

    // Deterministic RNG forcing 自摸 crit
    let step = 0;
    const critRng = () => (step++ === 0 ? 0.01 : 0.9);
    let sawCrit = false;
    for (let f = 0; f < 20; f++) {
      const tick = tickHeroCombatEffects(state, [enemy], bullets, 1 / 60, 100, 100, critRng);
      if (tick.mahjongCrits.length > 0) {
        sawCrit = true;
        expect(['碰', '杠', '自摸']).toContain(tick.mahjongCrits[0].tag);
      }
    }
    expect(sawCrit).toBe(true);
    expect(enemy.hp).toBeLessThan(200);
    expect(bullets).toHaveLength(0);
  });

  it('Ma Nong Jun: drags non-circular AABB marquee box and triggers kill -9 + 0.9s BSOD slow inside box', () => {
    const state = createHeroCombatState('manong');
    onHeroMoveStep(state, 20, 0, 0.05);

    const geo = resolveHeroChargeGeometry(state, 100, 100, 90, 0.85, 2);
    expect(geo.shape).toBe('marquee_aabb');
    expect(geo.aabb).toBeDefined();
    expect(geo.aabb!.halfW).not.toBe(geo.aabb!.halfH);

    const inside = makeEnemy(41, geo.aabb!.x + geo.aabb!.halfW - 5, geo.aabb!.y, 180);
    const outside = makeEnemy(42, geo.aabb!.x, geo.aabb!.y + geo.aabb!.halfH + 40, 180);
    const bullets = [
      makeBullet(43, geo.aabb!.x, geo.aabb!.y),
      makeBullet(44, geo.aabb!.x, geo.aabb!.y + geo.aabb!.halfH + 40),
    ];

    const res = onHeroBurst(state, {
      playerX: 100,
      playerY: 100,
      blastRadius: 90,
      blastDamage: 20,
      chargeRatio: 0.85,
      isGolden: true,
      stage: 2,
      enemies: [inside, outside],
      bullets,
    });

    expect(res.callout).toContain('kill -9');
    expect(res.damagedEnemyIds).toEqual([41]);
    expect(res.slowedEnemyIds).toEqual([41]);
    expect(res.slowFrames).toBe(MANONG_BSOD_SLOW_FRAMES);
    expect(inside.hp).toBeLessThan(180);
    expect(inside.slowFrames).toBe(54);
    expect(outside.hp).toBe(180);
    expect(bullets.map((b) => b.id)).toEqual([44]);
  });
});
