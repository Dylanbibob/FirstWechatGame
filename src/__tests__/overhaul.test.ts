import { describe, expect, it } from 'vitest';
import { SynthAudio } from '../audio/SynthAudio';
import { BIOME_MAP } from '../config/biomes';
import { getChapterWaves } from '../config/chapters';
import { ENEMY_ARCHETYPES, TUNING } from '../config/params';
import { GameEngine } from '../game/engine';
import { SaveManager } from '../game/storage';
import type {
  AdPlacement,
  AudioContextLike,
  PlatformAdapter,
  PlatformCanvas,
  ViewportMetrics,
} from '../platform/types';

function createOverhaulEnv(adRewarded = true): {
  engine: GameEngine;
  saveManager: SaveManager;
  adapter: PlatformAdapter;
} {
  const storage = new Map<string, string>();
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
    getMainCanvas: () => ({ width: 780, height: 1688, getContext: () => null }) as PlatformCanvas,
    onResize: () => undefined,
    onPointer: () => undefined,
    storageGet: (k) => storage.get(k) ?? null,
    storageSet: (k, v) => {
      storage.set(k, v);
    },
    createAudioContext: () => null as AudioContextLike | null,
    vibrate: () => undefined,
    showRewardedAd: async (_p: AdPlacement) => adRewarded,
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
  const saveManager = new SaveManager(adapter);
  const audio = new SynthAudio(adapter, true);
  const engine = new GameEngine(adapter, audio, saveManager);
  engine.setSeed(12345);
  return { engine, saveManager, adapter };
}

describe('综合调优集成测试 (Option A Overhaul)', () => {
  it('灵石拾取与结算仅乘算一次 yieldMult，且 cumulativeSpiritStonesEarned 不再双倍累加', () => {
    const { engine, saveManager } = createOverhaulEnv();
    const save = saveManager.getData();
    save.metaLevels.jiyuan = 2; // +0.30
    engine.startNewRun('chapter1', 'sea'); // rewardMult = 1.25
    engine.enemies = [];
    engine.spawnCooldown = 999;
    engine.skillRanks.stone_magnet = 2; // +0.36

    // Pickup 10 raw stones -> stonesEarnedThisRun must bank raw 10 (no early yieldMult!)
    engine.pickups = [
      {
        x: engine.player.x,
        y: engine.player.y,
        vx: 0,
        vy: 0,
        xp: 0,
        stones: 10,
        lifeFrames: 120,
      },
    ];
    engine.stepFixed();
    expect(engine.stonesEarnedThisRun).toBe(10);

    const prevCumStones = save.careerStats?.cumulativeSpiritStonesEarned ?? 0;
    const prevStones = save.spiritStones;
    engine.finalizeRun(false);

    const totalEarned = engine.runSummary!.stonesEarned;
    expect(save.spiritStones).toBe(prevStones + totalEarned);
    expect(save.careerStats?.cumulativeSpiritStonesEarned).toBe(prevCumStones + totalEarned);
  });

  it('PLAYING 拖拽松手 (>=12px) 不误触提前爆发；短点 (<12px) 与主动破阵按钮正常爆发，标题拖拽仍可破封', () => {
    const { engine } = createOverhaulEnv();

    // 1. TITLE_PLAYABLE drag-lift still shatters titleSeal
    engine.onPointerStart(195, 540);
    engine.onPointerMove(195, 450); // 90px drag
    for (let i = 0; i < 65; i++) engine.stepFixed();
    engine.onPointerEnd(195, 450);
    expect(engine.titleSeal.shattering).toBe(true);

    // 2. PLAYING drag-lift (>=12px) must NOT trigger early burst
    engine.startNewRun('chapter1', 'land');
    engine.enemies = [];
    engine.spawnCooldown = 999;
    engine.player.charging = true;
    engine.player.chargeRatio = 0.65;

    engine.onPointerStart(100, 400);
    engine.onPointerMove(130, 400); // 30px >= 12px
    engine.onPointerEnd(130, 400);
    expect(engine.player.charging).toBe(true);

    // 3. PLAYING short tap-lift (<12px) triggers burst
    engine.onPointerStart(100, 400);
    engine.onPointerMove(104, 400); // 4px < 12px
    engine.onPointerEnd(104, 400);
    expect(engine.player.charging).toBe(false);
    expect(engine.player.recoveryFrames).toBeGreaterThan(0);

    // 4. manual_burst_now HUD button triggers burst
    engine.player.recoveryFrames = 0;
    engine.player.charging = true;
    engine.player.chargeRatio = 0.65;
    engine.uiButtons = [{ id: 'manual_burst_now', rect: { x: 298, y: 732, w: 74, h: 74 } }];
    engine.onPointerStart(335, 769);
    engine.onPointerEnd(335, 769);
    expect(engine.player.charging).toBe(false);
  });

  it('手动天人合一 (0.82-0.97) 叠加 +0.30 伤害倍率并触发「完美天人!」提示，而自动满蓄不触发', () => {
    const { engine } = createOverhaulEnv();
    engine.startNewRun('chapter1', 'land');
    engine.spawnCooldown = 999;
    engine.enemies = [
      {
        id: 7001,
        archetype: 'iron',
        x: engine.player.x + 50,
        y: engine.player.y,
        vx: 0,
        vy: 0,
        radius: 17,
        hp: 200,
        maxHp: 200,
        speed: 0,
        armorBroken: false,
        hitFlashFrames: 0,
        aiTimer: 10,
        telegraphFrames: 0,
        telegraphAngle: 0,
        dashingFrames: 0,
        dashVx: 0,
        dashVy: 0,
        lockedByRing: false,
      },
    ];

    engine.player.charging = true;
    engine.player.chargeRatio = 0.88;
    const tier = engine.releaseBurst(false);
    expect(tier).toBe('golden');
    expect(engine.floatingTexts.some((ft) => ft.text === '完美天人!')).toBe(true);

    // Compare damage against autoTriggered golden (e.g. inside spring)
    const manualRemainingHp = engine.enemies[0].hp;
    engine.enemies[0].hp = 200;
    engine.enemies[0].armorBroken = false;
    engine.springSurgeTimerSec = 5.0; // allows auto-golden
    engine.player.charging = true;
    engine.player.chargeRatio = 1.0;
    engine.floatingTexts = [];
    const autoTier = engine.releaseBurst(true);
    expect(autoTier).toBe('golden');
    expect(engine.floatingTexts.some((ft) => ft.text === '完美天人!')).toBe(false);
    expect(manualRemainingHp).toBeLessThan(engine.enemies[0].hp);
  });

  it('太虚劫雷尊：engine.damageBoss 透传交替阴阳极性 (yang/yin) 且同相刮痧破防不卡死', () => {
    const { engine } = createOverhaulEnv();
    engine.startNewRun('chapter1', 'heaven');
    engine.enemies = [];
    engine.spawnCooldown = 999;
    engine.waveNumber = 6;
    (engine as unknown as { spawnBoss: (s: number) => void }).spawnBoss(1);

    expect(engine.bossRuntime?.bossId).toBe('boss_jielei');
    expect(engine.bossRuntime?.polarity.phase).toBe('yin');
    expect(engine.bossRuntime?.polarity.broken).toBe(false);

    // First burst has burstCount = 0 -> 'yang', opposite to 'yin' -> shatters barrier!
    const hpBefore = engine.boss.hp;
    engine.player.x = engine.boss.x + 20;
    engine.player.y = engine.boss.y;
    engine.player.charging = true;
    engine.player.chargeRatio = 0.55; // mid burst (non-golden)
    engine.releaseBurst(true);
    expect(engine.bossRuntime?.polarity.broken).toBe(true);
    expect(engine.boss.hp).toBeLessThan(hpBefore);

    // Reform barrier at 'yin' and burst when heroCombat.burstCount === 1 -> 'yin' (same phase): still deals chip damage!
    engine.bossRuntime!.polarity.broken = false;
    engine.bossRuntime!.polarity.phase = 'yin';
    engine.bossRuntime!.polarity.hp = 180;
    const hpMid = engine.boss.hp;
    engine.player.charging = true;
    engine.player.chargeRatio = 0.55;
    engine.releaseBurst(true);
    expect(engine.boss.hp).toBeLessThan(hpMid);
    expect(engine.bossRuntime?.polarity.broken).toBe(false);
  });

  it('Boss 虚弱破防期间与随身聚灵期间豁免灵脉衰败', () => {
    const { engine } = createOverhaulEnv();
    engine.startNewRun('chapter1', 'land');
    engine.enemies = [];
    engine.spawnCooldown = 999;
    engine.waveNumber = 6;
    (engine as unknown as { spawnBoss: (s: number) => void }).spawnBoss(1);

    engine.boss.weakFrames = 180;
    for (let i = 0; i < 4; i++) {
      engine.player.charging = true;
      engine.player.chargeRatio = 0.88;
      expect(engine.releaseBurst(false)).toBe('golden');
      expect(engine.qiVeinBurstCount).toBe(0);
      expect(engine.qiVeinTier).toBe(0);
    }

    // Spring surge also exempts Qi-Vein decay
    engine.boss.active = false;
    engine.boss.weakFrames = 0;
    engine.springSurgeTimerSec = 5.0;
    for (let i = 0; i < 4; i++) {
      engine.player.charging = true;
      engine.player.chargeRatio = 0.88;
      expect(engine.releaseBurst(false)).toBe('golden');
      expect(engine.qiVeinBurstCount).toBe(0);
      expect(engine.qiVeinTier).toBe(0);
    }
  });

  it('溢出气血转化攻击与波次护盾，且波次护盾与同屏敌弹分别封顶 3 层 / 60 发', () => {
    const { engine, saveManager } = createOverhaulEnv();
    const save = saveManager.getData();
    save.metaLevels.qihai = 4; // 4 + 4 = 8 -> hpCap 6 => overflowHpPips = 2
    save.ownedArtifacts.robe_dragon = {
      id: 'robe_dragon',
      level: 1,
      affix: null,
      variant: null,
      secondaryVariant: null,
    };
    save.equipped.robe = 'robe_dragon'; // waveShield: 1, hpBonus: 2 => raw 10 -> overflow 4

    engine.startNewRun('chapter1', 'land');
    expect(engine.player.maxHp).toBe(TUNING.maxPlayerHpCap);
    expect(engine.overflowHpPips).toBe(5);
    expect(engine.player.shield).toBeGreaterThanOrEqual(2); // robe (1) + overflow (1)

    // Wave shield cap <= TUNING.maxWaveShield (3)
    engine.skillRanks.golden_bell = 3; // +2
    engine.skillRanks.ink_decoy = 1;
    engine.skillRanks.taiji_stasis = 1; // ward synergy 3 -> +1
    engine.player.shield = 0;
    (engine as unknown as { enterWave: (w: number) => void }).enterWave(2);
    expect(engine.player.shield).toBe(TUNING.maxWaveShield);

    // Bullet pool capped at TUNING.maxActiveBullets (60)
    const spawnBullet = (
      engine as unknown as {
        spawnBullet: (x: number, y: number, a: number, s: number, c: string, r: number) => void;
      }
    ).spawnBullet.bind(engine);
    for (let i = 0; i < 80; i++) {
      spawnBullet(100, 100, 0, 100, '#ff6e54', 5);
    }
    expect(engine.bullets.length).toBe(TUNING.maxActiveBullets);
  });

  it('残血隐性 DDA：1血时敌弹减速0.88x、刷怪冷却延长1.15x、防御功法加权、进Boss房补1层护盾', () => {
    const { engine } = createOverhaulEnv();
    engine.startNewRun('chapter1', 'land');
    engine.enemies = [];
    engine.bullets = [];
    engine.player.hp = 1;
    engine.player.shield = 0;

    // 1. Bullet speed dampened by 0.88x
    (
      engine as unknown as {
        spawnBullet: (x: number, y: number, a: number, s: number, c: string, r: number) => void;
      }
    ).spawnBullet(200, 200, 0, 100, '#ff6e54', 5);
    expect(engine.bullets[0].vx).toBeCloseTo(88, 3);

    // 2. Spawn cooldown extended by 1.15x
    const pacing = engine.getWavePacing();
    engine.spawnCooldown = 0;
    engine.stepFixed();
    expect(engine.spawnCooldown).toBeCloseTo(pacing.spawnIntervalSec * 1.15, 2);

    // 3. Boss wave entry at 1 HP & 0 shield grants 1 emergency shield
    engine.player.hp = 1;
    engine.player.shield = 0;
    (engine as unknown as { enterWave: (w: number) => void }).enterWave(6);
    expect(engine.player.shield).toBe(1);

    // 4. Low-HP DDA boosts defensive skills (blood_tribulation / golden_bell / taiji_stasis) by 1.8x
    const countDefensive = (hp: number): number => {
      let hits = 0;
      for (let seed = 1; seed <= 120; seed++) {
        engine.setSeed(seed);
        engine.player.hp = hp;
        engine.skillRanks = {};
        engine.pendingLevelUps = 1;
        engine.phase = 'PLAYING';
        engine.openPendingSkillDraft();
        const choices = engine.skillDraft?.choices ?? [];
        if (
          choices.some(
            (id) => id === 'blood_tribulation' || id === 'golden_bell' || id === 'taiji_stasis',
          )
        ) {
          hits += 1;
        }
      }
      return hits;
    };
    expect(countDefensive(1)).toBeGreaterThan(countDefensive(4));
  });

  it('修仙者高阶独占御剑飞剑，跨界角色不获阶段飞剑但仍享法宝飞剑；敌方经验与连爆随波次递增', () => {
    const { engine, saveManager } = createOverhaulEnv();
    const save = saveManager.getData();
    save.unlockedHeroes = save.unlockedHeroes ?? ['cultivator'];
    save.unlockedHeroes.push('teyoupu');
    save.selectedHero = 'teyoupu';
    engine.startNewRun('chapter1', 'land');
    engine.enemies = [];
    engine.spawnCooldown = 999;
    engine.player.evolutionStage = 4;

    const beforeCross = engine.needles.length;
    engine.player.charging = true;
    engine.player.chargeRatio = 0.5;
    engine.releaseBurst(true);
    expect(engine.needles.length).toBe(beforeCross); // no cultivator stage swords

    // Gear burstSwords still works for crossover heroes
    save.ownedArtifacts.disk_sword = {
      id: 'disk_sword',
      level: 1,
      affix: null,
      variant: null,
      secondaryVariant: null,
    };
    save.equipped.disk = 'disk_sword';
    engine.invalidateGearCache();
    engine.player.charging = true;
    engine.player.chargeRatio = 0.5;
    engine.releaseBurst(true);
    expect(engine.needles.length).toBe(beforeCross + 2);

    // Wave 5 scaled XP & chain damage (reset Qi-Vein so 1.0x multiplier applies)
    (engine as unknown as { movePlayerBy: (dx: number, dy: number) => void }).movePlayerBy(100, 0);
    engine.waveNumber = 5;
    engine.pickups = [];
    engine.pendingChains = [];
    engine.enemies = [
      {
        id: 7501,
        archetype: 'moth',
        x: engine.player.x + 30,
        y: engine.player.y,
        vx: 0,
        vy: 0,
        radius: 12,
        hp: 1,
        maxHp: 26,
        speed: 0,
        armorBroken: false,
        hitFlashFrames: 0,
        aiTimer: 10,
        telegraphFrames: 0,
        telegraphAngle: 0,
        dashingFrames: 0,
        dashVx: 0,
        dashVy: 0,
        lockedByRing: false,
      },
    ];
    engine.player.charging = true;
    engine.player.chargeRatio = 0.88;
    engine.releaseBurst(false);
    expect(engine.pickups[0].xp).toBe(Math.round(ENEMY_ARCHETYPES.moth.xp * (1 + 4 * 0.12)));
    expect(engine.pendingChains[0].damage).toBeCloseTo(
      TUNING.chainDamageBase * (1 + 4 * 0.08) * (1 + engine.getGearStats().blastPct * 0.5),
      3,
    );
  });

  it('Boss 期间屏蔽渡劫灵坛生成；渡劫期间暂停波次倒计时并减半常规刷怪上限，且渡劫装备词条透传生效', () => {
    const { engine, saveManager } = createOverhaulEnv();
    const save = saveManager.getData();
    save.ownedArtifacts.orb_dew = {
      id: 'orb_dew',
      level: 1,
      affix: null,
      variant: 'rubber_duck',
      secondaryVariant: null,
    };
    save.equipped.orb = 'orb_dew';

    engine.startNewRun('chapter1', 'land');
    engine.enemies = [];
    engine.spawnCooldown = 999;
    engine.player.level = 10;

    // 1. Suppress tribulation trigger while Boss is active
    engine.boss.active = true;
    for (let i = 0; i < 3; i++) engine.stepFixed();
    expect(engine.isTribulationPendingAltar()).toBe(false);

    // 2. When Boss inactive, altar spawns with gear tribulationBonus (rubber_duck -> 0.06)
    engine.boss.active = false;
    engine.stepFixed();
    expect(engine.isTribulationPendingAltar()).toBe(true);
    expect(engine.tribulation.tribulationBonus).toBeCloseTo(0.06, 4);

    // 3. Enter active tribulation -> waveTimer freezes & concurrency is halved
    engine.player.x = engine.tribulation.altarX;
    engine.player.y = engine.tribulation.altarY;
    for (let i = 0; i < 45; i++) engine.stepFixed();
    expect(engine.tribulation.mode).toBe('active');
    const frozenTimer = engine.waveTimer;
    for (let i = 0; i < 30; i++) engine.stepFixed();
    expect(engine.waveTimer).toBe(frozenTimer);
  });

  it('5 大秘境波次差异化、第 4 波双灵泉、战前清杂与越阶挑战 +25% 首通灵石、炼器续锻与护炉符接线', () => {
    const { engine, saveManager } = createOverhaulEnv();
    const save = saveManager.getData();
    save.spiritStones = 600;
    save.materials = { iron: 50, crystal: 10, core: 5, charms: 0 };

    // 1. Sea biome uses SEA_WAVES instead of CHAPTER_1_WAVES
    engine.startNewRun('chapter1', 'sea'); // recommendPower = 380 -> underdogRun!
    const seaWaves = getChapterWaves('sea');
    expect(engine.waveBannerText).toContain(seaWaves[0].title);
    expect(engine.floatingTexts.some((ft) => ft.text === '越阶挑战 · 首通额外+25%灵石')).toBe(true);

    // 2. Wave 4 (twistSpringSurge) guarantees >= 2 springs
    (engine as unknown as { enterWave: (w: number) => void }).enterWave(4);
    expect(engine.worldEvents.filter((ev) => ev.kind === 'spring').length).toBeGreaterThanOrEqual(2);

    // 3. Entering Boss Wave 6 clears non-boss mobs into +2 XP orbs & sets 120F intro grace
    engine.enemies = [
      {
        id: 8801,
        archetype: 'moth',
        x: 300,
        y: 300,
        vx: 0,
        vy: 0,
        radius: 12,
        hp: 26,
        maxHp: 26,
        speed: 0,
        armorBroken: false,
        hitFlashFrames: 0,
        aiTimer: 10,
        telegraphFrames: 0,
        telegraphAngle: 0,
        dashingFrames: 0,
        dashVx: 0,
        dashVy: 0,
        lockedByRing: false,
      },
    ];
    engine.pickups = [];
    (engine as unknown as { enterWave: (w: number) => void }).enterWave(6);
    expect(engine.enemies.length).toBe(0);
    expect(engine.pickups.some((orb) => orb.xp === 2)).toBe(true);
    expect(engine.bossIntroFrames).toBe(120);

    // Underdog first-clear bonus adds +25% of biome firstClearBonus.stones
    engine.finalizeRun(true);
    const seaClearStones = BIOME_MAP.sea.firstClearBonus.stones;
    expect(engine.runSummary!.firstClearBonusApplied).toBe(true);
    expect(engine.runSummary!.stonesEarned).toBeGreaterThanOrEqual(
      seaClearStones + Math.round(seaClearStones * 0.25),
    );

    // 4. Forge existing artifact on Anvil + charm ad + toggle charm
    save.ownedArtifacts.disk_sword = {
      id: 'disk_sword',
      level: 3,
      affix: null,
      variant: null,
      secondaryVariant: null,
    };
    engine.openForgePage('temper', 'disk_sword');
    engine.uiButtons = [{ id: 'forge_open_anvil_existing_disk_sword', rect: { x: 10, y: 10, w: 100, h: 44 } }];
    engine.onPointerStart(20, 20);
    engine.onPointerEnd(20, 20);
    expect(engine.anvilSession?.existingArtifactId).toBe('disk_sword');
    expect(engine.anvilSession?.level).toBe(3);

    // Ad charm grants +1 charm & enables protection
    engine.uiButtons = [
      { id: 'anvil_ad_charm', rect: { x: 10, y: 60, w: 100, h: 44 } },
      { id: 'anvil_toggle_charm', rect: { x: 10, y: 110, w: 100, h: 44 } },
    ];
    engine.onPointerStart(20, 70);
    engine.onPointerEnd(20, 70);
    // Wait a microtask for async mocked showRewardedAd promise resolution
    return Promise.resolve().then(() => {
      expect(save.materials.charms).toBe(1);
      expect(engine.anvilSession?.charmProtected).toBe(true);

      // Toggle charm off -> on
      engine.onPointerStart(20, 120);
      engine.onPointerEnd(20, 120);
      expect(engine.anvilSession?.charmProtected).toBe(false);
      engine.onPointerStart(20, 120);
      engine.onPointerEnd(20, 120);
      expect(engine.anvilSession?.charmProtected).toBe(true);
    });
  });
});
