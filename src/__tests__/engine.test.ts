import { describe, expect, it } from 'vitest';
import { SynthAudio } from '../audio/SynthAudio';
import { WORLD_CONFIG } from '../config/biomes';
import { ENEMY_ARCHETYPES, TUNING } from '../config/params';
import { SKILL_DEFS, SKILL_MAP } from '../config/skills';
import { GameEngine } from '../game/engine';
import { SaveManager } from '../game/storage';
import type {
  AdPlacement,
  AudioContextLike,
  HapticTier,
  PlatformAdapter,
  PlatformCanvas,
  PointerHandlers,
  ShareSummary,
  ViewportMetrics,
} from '../platform/types';

function createHeadlessAdapter(): {
  adapter: PlatformAdapter;
  haptics: HapticTier[];
  storage: Map<string, string>;
} {
  const storage = new Map<string, string>();
  const haptics: HapticTier[] = [];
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
    onPointer: (_h: PointerHandlers) => undefined,
    storageGet: (k) => storage.get(k) ?? null,
    storageSet: (k, v) => {
      storage.set(k, v);
    },
    createAudioContext: () => null as AudioContextLike | null,
    vibrate: (t) => {
      haptics.push(t);
    },
    showRewardedAd: async (_p: AdPlacement) => true,
    shareScore: (_s: ShareSummary) => undefined,
    uploadScore: () => undefined,
    postOpenData: () => undefined,
    getSharedCanvas: () => null,
    onLifecycle: () => undefined,
    requestFrame: () => 1,
    cancelFrame: () => undefined,
    now: () => 1000,
    getToast: () => null,
  };

  return { adapter, haptics, storage };
}

function createTestEngine(): { engine: GameEngine; haptics: HapticTier[] } {
  const { adapter, haptics } = createHeadlessAdapter();
  const save = new SaveManager(adapter);
  const audio = new SynthAudio(adapter, true);
  const engine = new GameEngine(adapter, audio, save);
  engine.setSeed(42);
  return { engine, haptics };
}

describe('《灵阵破煞》核心引擎与樱井机制测试', () => {
  it('可游玩标题画面：按住拖动靠近封印，松手停步后极速蓄满自动破阵进入第1波', () => {
    const { engine } = createTestEngine();
    expect(engine.phase).toBe('TITLE_PLAYABLE');

    // Drag up to cover title seal at 100% speed (no charging while actively dragging)
    engine.onPointerStart(195, 540);
    engine.onPointerMove(195, 450);
    expect(engine.player.charging).toBe(false);
    engine.onPointerEnd(195, 450);

    // Standing still auto-charges at 1.72x speed (~44 frames) and auto-shatters seal
    for (let i = 0; i < 50; i++) engine.stepFixed();

    expect(engine.titleSeal.shattering).toBe(true);
    expect(engine.phase).toBe('TRANSITION_TO_PLAY');

    for (let i = 0; i < 35; i++) engine.stepFixed();
    expect(engine.phase).toBe('PLAYING');
    expect(engine.waveNumber).toBe(1);
    expect(engine.enemies.length).toBeGreaterThan(0);
  });

  it('走A流机制：停步1.72x极速自动金爆循环且无走火，移动全速取消(<0.35)或自动甩爆(>=0.35)', () => {
    const { engine } = createTestEngine();
    engine.startNewRun('chapter1');
    engine.enemies = [];
    engine.spawnCooldown = 999;

    // 1. Standing still auto-starts charge & auto-detonates golden at 1.0 (~44 frames, vs 75 frames before)
    engine.stepFixed();
    expect(engine.player.charging).toBe(true);
    for (let i = 0; i < 46; i++) engine.stepFixed();
    expect(engine.goldenBursts).toBe(1);
    expect(engine.player.charging).toBe(false);
    expect(engine.player.hurtFrames).toBe(0);

    // 2. Continue standing still -> seamlessly starts next rapid cycle & auto-detonates 2nd golden burst (zero misfire!)
    for (let i = 0; i < 120; i++) engine.stepFixed();
    expect(engine.goldenBursts).toBeGreaterThanOrEqual(3);
    expect(engine.player.hurtFrames).toBe(0);
    expect(engine.player.recoveryFrames).toBeLessThanOrEqual(TUNING.goldenRecoveryFrames);

    // 3. Moving while chargeRatio < 0.35 cleanly cancels charge & moves at 100% full speed
    for (let i = 0; i < 60 && (!engine.player.charging || engine.player.chargeRatio >= TUNING.lightThreshold); i++) {
      engine.stepFixed();
    }
    expect(engine.player.charging).toBe(true);
    expect(engine.player.chargeRatio).toBeLessThan(TUNING.lightThreshold);

    const startX = engine.player.x;
    engine.onPointerStart(100, 400);
    engine.onPointerMove(162, 400);
    expect(engine.player.charging).toBe(false);
    expect(engine.player.chargeRatio).toBe(0);
    expect(engine.player.recoveryFrames).toBe(0);
    expect(engine.player.x - startX).toBeCloseTo(
      (62 / WORLD_CONFIG.combatCameraZoom) * TUNING.dragSensitivity,
      3,
    );
    engine.onPointerEnd(162, 400);

    // 4. Moving while chargeRatio >= 0.35 automatically flick-releases burst!
    for (let i = 0; i < 22; i++) engine.stepFixed();
    expect(engine.player.charging).toBe(true);
    expect(engine.player.chargeRatio).toBeGreaterThanOrEqual(TUNING.lightThreshold);
    expect(engine.player.chargeRatio).toBeLessThan(engine.getSweetSpotThreshold());

    const flickStartX = engine.player.x;
    engine.onPointerStart(100, 400);
    engine.onPointerMove(150, 400);
    expect(engine.player.charging).toBe(false);
    expect(engine.player.recoveryFrames).toBe(TUNING.midRecoveryFrames);
    expect(engine.player.x - flickStartX).toBeCloseTo(
      (50 / WORLD_CONFIG.combatCameraZoom) * TUNING.dragSensitivity,
      3,
    );
    engine.onPointerEnd(150, 400);
  });

  it('停步金爆命中顿帧冻结实体，且静止 0.06s 衰减后自动续爆', () => {
    const { engine } = createTestEngine();
    engine.startNewRun('chapter1');
    engine.spawnCooldown = 999;
    engine.enemies = [
      {
        id: 901,
        archetype: 'moth',
        x: engine.player.x + 80,
        y: engine.player.y,
        vx: 0,
        vy: 0,
        radius: 12,
        hp: 200,
        maxHp: 200,
        speed: 20,
        armorBroken: false,
        hitFlashFrames: 0,
        aiTimer: 1,
        telegraphFrames: 0,
        telegraphAngle: 0,
        dashingFrames: 0,
        dashVx: 0,
        dashVy: 0,
        lockedByRing: false,
      },
    ];

    // Stand still until auto-golden burst strikes enemy -> triggers hitStopGolden
    for (let i = 0; i < 50 && engine.hitStopFrames === 0; i++) {
      engine.stepFixed();
    }

    expect(engine.hitStopFrames).toBe(TUNING.hitStopGolden);
    const frozenX = engine.enemies[0].x;
    engine.stepFixed();
    // During hit-stop, enemy must remain frozen
    expect(engine.enemies[0].x).toBe(frozenX);

    // Move briefly while holding pointer, then stop moving without lifting -> decays after 0.06s and resumes charging
    while (engine.hitStopFrames > 0 || engine.player.recoveryFrames > 0) engine.stepFixed();
    engine.onPointerStart(200, 400);
    engine.onPointerMove(220, 400);
    expect(engine.isActivelyMoving).toBe(true);
    expect(engine.player.charging).toBe(false);
    for (let i = 0; i < 4; i++) engine.stepFixed(); // 4 * 1/60 = 0.0667s >= 0.06s
    expect(engine.isActivelyMoving).toBe(false);
    expect(engine.player.charging).toBe(true);
  });

  it('消弹 + 破弹化刃 + 多米诺连环爆破 + 铁甲妖破甲逻辑正确', () => {
    const { engine } = createTestEngine();
    engine.startNewRun('chapter1');
    engine.spawnCooldown = 999;
    engine.skillRanks.bullet_needle = 1;
    engine.enemies = [
      {
        id: 1,
        archetype: 'moth',
        x: engine.player.x + 120,
        y: engine.player.y,
        vx: 0,
        vy: 0,
        radius: 12,
        hp: 10,
        maxHp: 10,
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
      {
        id: 2,
        archetype: 'moth',
        x: engine.player.x + 190,
        y: engine.player.y,
        vx: 0,
        vy: 0,
        radius: 12,
        hp: 12,
        maxHp: 12,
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
      {
        id: 3,
        archetype: 'iron',
        x: engine.player.x - 45,
        y: engine.player.y,
        vx: 0,
        vy: 0,
        radius: ENEMY_ARCHETYPES.iron.radius,
        hp: 74,
        maxHp: 74,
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
    engine.bullets = [
      {
        id: 50,
        x: engine.player.x + 15,
        y: engine.player.y + 10,
        vx: 0,
        vy: 0,
        radius: 5,
        color: '#ff6e54',
        lifeFrames: 100,
      },
    ];

    engine.player.charging = true;
    engine.player.chargeRatio = 0.85; // Golden tier (radius ~139px)
    engine.releaseBurst();

    // Bullet erased and converted to homing needle
    expect(engine.bullets.length).toBe(0);
    expect(engine.needles.length).toBe(1);
    // 铁甲妖 armor broken by golden burst!
    const iron = engine.enemies.find((e) => e.id === 3);
    expect(iron?.armorBroken).toBe(true);

    // Step past hit-stop (10F) + 4-frame domino chain delay
    for (let i = 0; i < 20; i++) engine.stepFixed();
    expect(engine.kills).toBeGreaterThanOrEqual(2);
    expect(engine.maxChain).toBeGreaterThanOrEqual(2);
  });

  it('悟道暂存零打断：蓄力期间升级不弹窗，波间自动弹出并推进至妖王伏诛', () => {
    const { engine } = createTestEngine();
    engine.startNewRun('chapter1');
    engine.enemies = [];
    engine.spawnCooldown = 999;

    // Grant XP while player is actively charging -> MUST NOT interrupt charge!
    engine.player.charging = true;
    engine.player.chargeRatio = 0.55;
    engine.pickups.push({
      x: engine.player.x,
      y: engine.player.y,
      vx: 0,
      vy: 0,
      xp: 65,
      stones: 2,
      lifeFrames: 100,
    });
    engine.stepFixed();
    expect(engine.phase).toBe('PLAYING');
    expect(engine.player.charging).toBe(true);
    expect(engine.pendingLevelUps).toBeGreaterThanOrEqual(2);

    // Manual trigger opens banked draft cleanly
    expect(engine.openPendingSkillDraft()).toBe(true);
    expect(engine.phase).toBe('SKILL_DRAFT');
    expect(engine.skillDraft?.choices.length).toBe(3);

    const chosen = engine.skillDraft!.choices[0];
    engine.applySkillChoice(chosen);
    expect(engine.phase).toBe('PLAYING');
    expect(engine.skillRank(chosen)).toBe(1);

    // Remaining banked level-up opens seamlessly when wave ends and current burst finishes, advancing to Wave 6 after pick
    engine.waveNumber = 5;
    engine.waveTimer = 0.01;
    for (let i = 0; i < 60 && engine.phase === 'PLAYING'; i++) engine.stepFixed();
    expect(engine.phase).toBe('SKILL_DRAFT');
    while (engine.phase === 'SKILL_DRAFT' && engine.skillDraft) {
      engine.applySkillChoice(engine.skillDraft.choices[0]);
    }
    expect(engine.phase).toBe('PLAYING');
    expect(engine.waveNumber).toBe(6);
    expect(engine.boss.active).toBe(true);

    // Defeat Boss
    engine.boss.hp = 10;
    engine.player.charging = true;
    engine.player.chargeRatio = 0.9;
    engine.player.x = engine.boss.x;
    engine.player.y = engine.boss.y + 40;
    engine.releaseBurst();

    expect(engine.phase).toBe('RESULT');
    expect(engine.runSummary?.victory).toBe(true);
    expect(engine.saveManager.getData().endlessUnlocked).toBe(true);
    expect(engine.saveManager.getData().clearedBiomes.land).toBe(true);
    expect(engine.saveManager.getData().spiritStones).toBeGreaterThan(0);
  });

  it('局外灵根升级扣减灵石并持久化保存', () => {
    const { engine } = createTestEngine();
    const initialStones = engine.saveManager.getData().spiritStones;
    engine.saveManager.addSpiritStones(100);
    const bought = engine.buyMetaUpgrade('qihai');
    expect(bought).toBe(true);
    expect(engine.metaLevel('qihai')).toBe(1);
    expect(engine.saveManager.getData().spiritStones).toBe(initialStones + 75);

    // New run reflects +1 maxHP from qihai Lv1
    engine.startNewRun('chapter1');
    expect(engine.player.maxHp).toBe(TUNING.playerBaseMaxHp + 1);
  });

  it('单局仅限1次观影续命（复活清弹并给无敌帧）', () => {
    const { engine } = createTestEngine();
    engine.startNewRun('chapter1');
    engine.player.hp = 1;
    engine.bullets.push({
      id: 777,
      x: engine.player.x,
      y: engine.player.y,
      vx: 0,
      vy: 0,
      radius: 6,
      color: '#ff6e54',
      lifeFrames: 60,
    });
    engine.stepFixed();
    expect(engine.phase).toBe('REVIVE_OFFER');

    engine.performRevive();
    expect(engine.phase).toBe('PLAYING');
    expect(engine.revivedThisRun).toBe(true);
    expect(engine.player.invulnFrames).toBeGreaterThanOrEqual(100);
    expect(engine.bullets.length).toBe(0);

    // Second fatal hit goes straight to RESULT
    engine.player.invulnFrames = 0;
    engine.player.hp = 1;
    engine.bullets.push({
      id: 778,
      x: engine.player.x,
      y: engine.player.y,
      vx: 0,
      vy: 0,
      radius: 6,
      color: '#ff6e54',
      lifeFrames: 60,
    });
    engine.stepFixed();
    expect(engine.phase).toBe('RESULT');
    expect(engine.runSummary?.victory).toBe(false);
  });

  it('全部功法描述数值不出现浮点尾数（残影替身时间精确显示一位小数）', () => {
    for (const def of SKILL_DEFS) {
      for (let rank = 1; rank <= def.maxRank; rank++) {
        expect(def.describe(rank)).not.toMatch(/\d+\.\d{3,}/);
      }
    }
    expect(SKILL_MAP.ink_decoy.describe(1)).toContain('1.8 秒');
    expect(SKILL_MAP.ink_decoy.describe(2)).toContain('2.4 秒');
    expect(SKILL_MAP.ink_decoy.describe(3)).toContain('3.0 秒');
  });

  it('镜头缩放与 1:1 拖拽映射：标题 zoom=1.0/seal=48，战斗 zoom=1.24 且拖拽位移按 zoom 缩放', () => {
    const { engine } = createTestEngine();
    expect(engine.camera.zoom).toBe(1.0);
    expect(engine.titleSeal.radius).toBe(48);

    // Drag on title (zoom = 1) at 100% full speed
    const titleStartX = engine.player.x;
    engine.onPointerStart(100, 500);
    engine.onPointerMove(162, 500);
    const titleMoved = engine.player.x - titleStartX;
    engine.onPointerEnd(162, 500);
    expect(titleMoved).toBeCloseTo(62 * TUNING.dragSensitivity, 3);

    // Start combat run -> zoom = 1.24
    engine.startNewRun('chapter1');
    expect(engine.camera.zoom).toBe(WORLD_CONFIG.combatCameraZoom);

    // Verify camera bounds respect viewW/viewH
    const viewW = engine.viewport.width / engine.camera.zoom;
    const viewH = engine.viewport.height / engine.camera.zoom;
    expect(engine.camera.x).toBeGreaterThanOrEqual(0);
    expect(engine.camera.x).toBeLessThanOrEqual(engine.camera.worldWidth - viewW + 0.01);
    expect(engine.camera.y).toBeLessThanOrEqual(engine.camera.worldHeight - viewH + 0.01);

    // Drag on combat (zoom = 1.24) -> world delta divided by zoom at 100% full speed
    const combatStartX = engine.player.x;
    engine.onPointerStart(100, 400);
    engine.onPointerMove(162, 400);
    const combatMoved = engine.player.x - combatStartX;
    engine.onPointerEnd(162, 400);
    expect(combatMoved).toBeCloseTo((62 / WORLD_CONFIG.combatCameraZoom) * TUNING.dragSensitivity, 3);
    expect(combatMoved).toBeLessThan(titleMoved);
  });

  it('四步新手指引推进、速览弹窗屏蔽底层蓄力与一键跳过指引', () => {
    const { engine } = createTestEngine();
    const save = engine.saveManager.getData();
    expect(save.tutorial).toEqual({
      completed: false,
      moved: false,
      charged: false,
      goldenReleased: false,
      forgeVisited: false,
    });

    // Open guide modal -> blocks underlying charge until closed
    engine.uiButtons = [
      { id: 'open_guide', rect: { x: 200, y: 20, w: 42, h: 38 } },
      { id: 'close_guide', rect: { x: 100, y: 700, w: 180, h: 46 } },
    ];
    engine.onPointerStart(210, 30);
    engine.onPointerEnd(210, 30);
    expect(engine.guideModalOpen).toBe(true);

    // Tapping empty space must NOT start charge while modal is open
    engine.onPointerStart(150, 400);
    expect(engine.player.charging).toBe(false);
    engine.onPointerEnd(150, 400);

    // Close modal via close_guide button
    engine.onPointerStart(150, 720);
    engine.onPointerEnd(150, 720);
    expect(engine.guideModalOpen).toBe(false);

    // Beat 1 & 2: drag & release on title -> stopping auto-starts charge
    engine.uiButtons = [];
    engine.onPointerStart(195, 540);
    engine.onPointerMove(195, 500);
    expect(save.tutorial.moved).toBe(true);
    engine.onPointerEnd(195, 500);
    engine.stepFixed();
    expect(save.tutorial.charged).toBe(true);

    // Beat 3: golden burst in PLAYING sets goldenReleased + praise text
    engine.startNewRun('chapter1');
    engine.enemies = [];
    engine.spawnCooldown = 999;
    engine.player.charging = true;
    engine.player.chargeRatio = 0.88;
    engine.releaseBurst();
    expect(save.tutorial.goldenReleased).toBe(true);
    expect(engine.tutorialPraiseText).toBe('天人合一！清弹连爆太帅了！');
    expect(engine.tutorialPraiseTimer).toBeGreaterThan(0);
    expect(save.tutorial.completed).toBe(false);

    // Beat 4: visiting forge completes tutorial
    engine.openForgePage('craft');
    expect(save.tutorial.forgeVisited).toBe(true);
    expect(save.tutorial.completed).toBe(true);

    // Also verify skip_tutorial button directly completes tutorial
    save.tutorial.completed = false;
    engine.resetToTitle();
    engine.uiButtons = [{ id: 'skip_tutorial', rect: { x: 20, y: 120, w: 80, h: 32 } }];
    engine.onPointerStart(40, 130);
    engine.onPointerEnd(40, 130);
    expect(save.tutorial.completed).toBe(true);
  });

  it('炼器坊全屏打铁台：开炉抡锤、取消退款、封炉收宝、宗门纳贡与秘宝最多装配3件', () => {
    const { engine } = createTestEngine();
    const save = engine.saveManager.getData();
    save.spiritStones = 400;
    save.materials = { iron: 40, crystal: 10, core: 4, charms: 2 };
    save.tributePoints = 300;

    engine.openForgePage('craft');
    expect(engine.phase).toBe('FORGE');
    expect(engine.forgeTab).toBe('craft');

    // Switch to relics tab & unlock 4 relics -> max 3 equipped enforced
    engine.uiButtons = [
      { id: 'forge_tab_relics', rect: { x: 10, y: 10, w: 80, h: 30 } },
      { id: 'forge_relic_phoenix_ash', rect: { x: 10, y: 50, w: 80, h: 30 } },
      { id: 'forge_relic_sky_ruler', rect: { x: 10, y: 90, w: 80, h: 30 } },
      { id: 'forge_relic_blazing_charcoal', rect: { x: 10, y: 130, w: 80, h: 30 } },
      { id: 'forge_relic_midas_seal', rect: { x: 10, y: 170, w: 80, h: 30 } },
    ];
    for (const y of [20, 60, 100, 140, 180]) {
      engine.onPointerStart(30, y);
      engine.onPointerEnd(30, y);
    }
    expect(save.unlockedForgeRelics.length).toBe(4);
    expect(save.equippedForgeRelics.length).toBe(3);

    // Open Anvil & test cancel refund before any strike
    const stonesBefore = save.spiritStones;
    const ironBefore = save.materials.iron;
    engine.uiButtons = [
      { id: 'forge_open_anvil', rect: { x: 20, y: 600, w: 200, h: 50 } },
      { id: 'anvil_cancel', rect: { x: 20, y: 700, w: 200, h: 50 } },
    ];
    engine.onPointerStart(50, 620);
    engine.onPointerEnd(50, 620);
    expect(engine.anvilSession).not.toBeNull();
    expect(save.spiritStones).toBeLessThan(stonesBefore);

    engine.onPointerStart(50, 720);
    engine.onPointerEnd(50, 720);
    expect(engine.anvilSession).toBeNull();
    expect(save.spiritStones).toBe(stonesBefore);
    expect(save.materials.iron).toBe(ironBefore);

    // Open Anvil, tap stage to hammer, step 6 frames to land strike, then Keep artifact
    engine.uiButtons = [{ id: 'forge_open_anvil', rect: { x: 20, y: 600, w: 200, h: 50 } }];
    engine.onPointerStart(50, 620);
    engine.onPointerEnd(50, 620);
    expect(engine.anvilSession).not.toBeNull();

    engine.uiButtons = [
      { id: 'anvil_keep', rect: { x: 20, y: 720, w: 140, h: 50 } },
      { id: 'anvil_tribute', rect: { x: 180, y: 720, w: 140, h: 50 } },
      { id: 'anvil_close', rect: { x: 180, y: 720, w: 140, h: 50 } },
    ];
    // Tap upper stage (outside bottom buttons) -> triggers hammer windup
    engine.onPointerStart(195, 340);
    engine.onPointerEnd(195, 340);
    expect(engine.anvilStageFx.hammerPhase).toBe('windup');

    for (let i = 0; i < 6; i++) engine.stepFixed();
    expect(engine.anvilSession!.strikesCount).toBe(1);
    expect(engine.anvilVfx.calloutTimer).toBeGreaterThan(0);
    expect(engine.anvilSession!.shattered).toBe(false);

    const keptId = engine.anvilSession!.artifactId;
    engine.onPointerStart(60, 740);
    engine.onPointerEnd(60, 740);
    expect(engine.anvilSession!.cashedOut).toBe(true);
    expect(save.ownedArtifacts[keptId]).toBeDefined();
    expect(engine.anvilStageFx.cashOutNotice).toContain('封炉收宝成功');

    // Close overlay and start another session to test Tribute cashout
    engine.onPointerStart(220, 740);
    engine.onPointerEnd(220, 740);
    expect(engine.anvilSession).toBeNull();

    engine.setSeed(999);
    engine.uiButtons = [{ id: 'forge_open_anvil', rect: { x: 20, y: 600, w: 200, h: 50 } }];
    engine.onPointerStart(50, 620);
    engine.onPointerEnd(50, 620);
    engine.uiButtons = [{ id: 'anvil_tribute', rect: { x: 180, y: 720, w: 140, h: 50 } }];
    engine.onPointerStart(195, 340);
    engine.onPointerEnd(195, 340);
    for (let i = 0; i < 6; i++) engine.stepFixed();

    expect(engine.anvilSession!.shattered).toBe(false);
    const stonesPreTribute = save.spiritStones;
    const pointsPreTribute = save.tributePoints;
    engine.onPointerStart(220, 740);
    engine.onPointerEnd(220, 740);
    expect(engine.anvilSession!.cashedOut).toBe(true);
    expect(save.spiritStones).toBeGreaterThan(stonesPreTribute);
    expect(save.tributePoints).toBeGreaterThan(pointsPreTribute);
    expect(engine.anvilStageFx.cashOutNotice).toContain('宗门纳贡成功');
  });

  it('史诗特效池与聚灵泉提示：金阵生成斩击光束与天雷柱、连爆生电弧、飞剑留尾迹、入泉播报加成', () => {
    const { engine } = createTestEngine();
    engine.startNewRun('chapter1');
    engine.enemies = [];
    engine.spawnCooldown = 999;

    // 1. Golden burst populates slashBeams, heavenStrikes, styled shockwaves & talisman/streak particles
    engine.player.charging = true;
    engine.player.chargeRatio = 0.9;
    expect(engine.releaseBurst()).toBe('golden');
    expect(engine.slashBeams.length).toBeGreaterThanOrEqual(15);
    expect(engine.heavenStrikes.length).toBe(1);
    expect(engine.shockwaves.some((s) => s.style === 'golden_nova')).toBe(true);
    expect(engine.shockwaves.some((s) => s.style === 'bagua')).toBe(true);
    expect(engine.particles.some((pt) => pt.kind === 'streak')).toBe(true);
    expect(engine.particles.some((pt) => pt.kind === 'talisman')).toBe(true);

    // 2. Chain blast populates chainArcs when striking enemies
    engine.enemies = [
      {
        id: 801,
        archetype: 'moth',
        x: engine.player.x + 40,
        y: engine.player.y,
        vx: 0,
        vy: 0,
        radius: 12,
        hp: 50,
        maxHp: 50,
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
    engine.pendingChains.push({
      x: engine.player.x,
      y: engine.player.y,
      radius: 90,
      damage: 12,
      delayFrames: 1,
      comboDepth: 2,
    });
    engine.stepFixed();
    expect(engine.chainArcs.length).toBe(1);
    expect(engine.chainArcs[0].color).toBe('#ffd463');

    // 3. Homing needles accumulate trail points (capped at 5)
    engine.enemies = [];
    engine.needles.push({
      x: engine.player.x,
      y: engine.player.y,
      vx: 240,
      vy: 0,
      damage: 10,
      lifeFrames: 40,
    });
    for (let i = 0; i < 7; i++) engine.stepFixed();
    expect(engine.needles.length).toBe(1);
    expect(engine.needles[0].trail?.length).toBe(5);

    // 4. Stepping into a spring emits the floating buff callout once on entry
    engine.floatingTexts = [];
    engine.worldEvents = [
      {
        id: 9001,
        kind: 'spring',
        x: engine.player.x + 200,
        y: engine.player.y,
        radius: 36,
        hp: 0,
        maxHp: 0,
        lifeSec: 30,
        maxLifeSec: 30,
        hitFlashFrames: 0,
      },
    ];
    engine.stepFixed();
    expect(engine.playerInSpring).toBe(false);

    engine.player.x = engine.worldEvents[0].x;
    engine.player.y = engine.worldEvents[0].y;
    engine.stepFixed();
    expect(engine.playerInSpring).toBe(true);
    expect(
      engine.floatingTexts.filter((ft) => ft.text === '聚灵泉加持 · 聚气+45%!').length,
    ).toBe(1);

    // Staying inside does not duplicate the callout
    engine.stepFixed();
    expect(
      engine.floatingTexts.filter((ft) => ft.text === '聚灵泉加持 · 聚气+45%!').length,
    ).toBe(1);
  });
});
