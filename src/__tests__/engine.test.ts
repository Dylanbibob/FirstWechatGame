import { describe, expect, it } from 'vitest';
import { SynthAudio } from '../audio/SynthAudio';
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
  it('可游玩标题画面：蓄力并套住封印松手后碎裂进入第1波', () => {
    const { engine } = createTestEngine();
    expect(engine.phase).toBe('TITLE_PLAYABLE');

    // Drag up slightly while holding to cover title seal
    engine.onPointerStart(195, 540);
    engine.onPointerMove(195, 450);
    for (let i = 0; i < 65; i++) engine.stepFixed();
    engine.onPointerEnd(195, 450);

    expect(engine.titleSeal.shattering).toBe(true);
    expect(engine.phase).toBe('TRANSITION_TO_PLAY');

    for (let i = 0; i < 35; i++) engine.stepFixed();
    expect(engine.phase).toBe('PLAYING');
    expect(engine.waveNumber).toBe(1);
    expect(engine.enemies.length).toBeGreaterThan(0);
  });

  it('蓄力分段（轻破 / 成阵 / 天人合一）与过载走火惩罚生效', () => {
    const { engine } = createTestEngine();
    engine.startNewRun('chapter1');
    engine.enemies = [];
    engine.spawnCooldown = 999;

    // Light burst (< 35%)
    engine.onPointerStart(100, 400);
    for (let i = 0; i < 8; i++) engine.stepFixed();
    expect(engine.releaseBurst()).toBe('light');
    expect(engine.player.recoveryFrames).toBe(TUNING.lightRecoveryFrames);

    // Clear recovery
    for (let i = 0; i < 15; i++) engine.stepFixed();

    // Mid burst (35%..79%)
    engine.onPointerStart(100, 400);
    for (let i = 0; i < 36; i++) engine.stepFixed();
    expect(engine.releaseBurst()).toBe('mid');

    for (let i = 0; i < 12; i++) engine.stepFixed();

    // Golden sweet-spot (80%..100%)
    engine.onPointerStart(100, 400);
    for (let i = 0; i < 66; i++) engine.stepFixed();
    expect(engine.player.sweetSpotAnnounced).toBe(true);
    expect(engine.releaseBurst()).toBe('golden');
    expect(engine.goldenBursts).toBe(1);

    for (let i = 0; i < 12; i++) engine.stepFixed();

    // Overcharge misfire (> 100% + 0.55s = ~105 frames)
    engine.onPointerStart(100, 400);
    for (let i = 0; i < 107; i++) engine.stepFixed();
    expect(engine.player.charging).toBe(false);
    expect(engine.player.recoveryFrames).toBeGreaterThan(20);
  });

  it('命中顿帧冻结实体并在 6 帧输入缓冲期内保留松手操作', () => {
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
        hp: 100,
        maxHp: 100,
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

    engine.onPointerStart(200, 400);
    for (let i = 0; i < 65; i++) engine.stepFixed();
    engine.onPointerEnd(200, 400);

    expect(engine.hitStopFrames).toBe(TUNING.hitStopGolden);
    const frozenX = engine.enemies[0].x;
    engine.stepFixed();
    // During hit-stop, enemy must remain frozen
    expect(engine.enemies[0].x).toBe(frozenX);

    // Simulate release input buffered during hit-stop
    engine.hitStopFrames = 2;
    engine.player.charging = true;
    engine.player.chargeRatio = 0.5;
    engine.onPointerEnd(200, 400);
    expect(engine.player.charging).toBe(true); // Waiting for hit-stop to end
    engine.stepFixed();
    engine.stepFixed();
    expect(engine.player.charging).toBe(false); // Executed automatically!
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

    // Remaining banked level-up opens seamlessly when wave ends and advances to Wave 6 after pick
    engine.waveNumber = 5;
    engine.waveTimer = 0.01;
    engine.stepFixed();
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
});
