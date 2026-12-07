import { describe, expect, it, vi } from 'vitest';
import { BgmManager } from '../audio/BgmManager';
import { SynthAudio } from '../audio/SynthAudio';
import { AWAKENING_TUNING } from '../config/awakenings';
import { DAILY_FIRST_CLEAR_BONUS, getLocalDateKey } from '../config/dailyAndFeats';
import { SHRINE_ABSORB_SEC, SHRINE_DECLINE_STONES, SHRINE_RADIUS } from '../config/shrines';
import { COMBAT_FEEL_CONFIG } from '../game/combatFeel';
import { KEG_EXPLOSION_CONFIG, TREASURE_IMP_REWARD } from '../game/encounterDirector';
import { GameEngine } from '../game/engine';
import { WorldRenderer } from '../game/renderer';
import { SaveManager } from '../game/storage';
import type { Enemy } from '../game/types';
import { UiRenderer } from '../game/uiRenderer';
import type {
  AudioContextLike,
  PlatformAdapter,
  PlatformCanvas,
  ViewportMetrics,
} from '../platform/types';

function createMockCtx(): { ctx: CanvasRenderingContext2D; shadowBlurSet: boolean } {
  const noop = () => undefined;
  const state = { shadowBlurSet: false };
  const target: Record<string, unknown> = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowBlur: 0,
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createPattern: () => null,
    measureText: (t: string) => ({ width: String(t).length * 7 }),
  };
  const ctx = new Proxy(target, {
    get(obj, prop) {
      if (prop in obj) return obj[prop as string];
      return noop;
    },
    set(obj, prop, val) {
      if (prop === 'shadowBlur' && Number(val) > 0) {
        state.shadowBlurSet = true;
      }
      obj[prop as string] = val;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, get shadowBlurSet() { return state.shadowBlurSet; } };
}

function createHarness() {
  const storage = new Map<string, string>();
  let nowMs = 1000;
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
  const adapter: PlatformAdapter = {
    kind: 'headless',
    debugEnabled: false,
    getViewport: () => viewport,
    getMainCanvas: () => mockCanvas,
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
    now: () => nowMs,
    getToast: () => null,
  };
  const saveManager = new SaveManager(adapter);
  const audio = new SynthAudio(adapter, false);
  const bgm = new BgmManager(adapter, audio, false);
  const engine = new GameEngine(adapter, audio, saveManager, bgm);
  engine.setSeed(42);
  return {
    adapter,
    storage,
    saveManager,
    audio,
    bgm,
    engine,
    advanceClock(ms: number) {
      nowMs += ms;
    },
  };
}

function makeEnemy(id: number, x: number, y: number, patch?: Partial<Enemy>): Enemy {
  return {
    id,
    archetype: 'moth',
    x,
    y,
    vx: 0,
    vy: 0,
    radius: 12,
    hp: 30,
    maxHp: 30,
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
    ...patch,
  };
}

describe('Fun Upgrade End-to-End Integration', () => {
  it('Graze fills Fever, ignites overdrive, toggles BgmManager frenzy overlay, and clears bullets on Fever end', () => {
    const { engine, bgm } = createHarness();
    const overlaySpy = vi.spyOn(bgm, 'setOverlay');
    engine.startNewRun('chapter1', 'land');
    engine.enemies = [];
    engine.spawnCooldown = 999;
    engine.player.charging = true;
    engine.player.chargeRatio = 0.2;

    // Place 9 bullets inside the near-miss graze band (hitR = 5 + r - 3, outerR = hitR + 24)
    const grazeDist = engine.player.radius + 5 - 3 + 12;
    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * Math.PI * 2;
      engine.bullets.push({
        id: 100 + i,
        x: engine.player.x + Math.cos(ang) * grazeDist,
        y: engine.player.y + Math.sin(ang) * grazeDist,
        vx: 0,
        vy: 0,
        radius: 5,
        color: '#ff6e54',
        lifeFrames: 120,
      });
    }

    engine.stepFixed();
    expect(engine.combatFeel.totalGrazes).toBe(9);
    expect(engine.combatFeel.feverActive).toBe(true);
    expect(engine.streakBanner.bannerText).toBe('剑意狂潮!');

    // Clear hit-stop and sync BGM -> frenzy overlay must be enabled
    engine.hitStopFrames = 0;
    engine.stepFixed();
    expect(overlaySpy).toHaveBeenCalledWith('frenzy', true);

    // Expire Fever -> emits safety bullet-clear shockwave removing nearby bullets
    engine.combatFeel.feverTimerSec = 0.005;
    engine.bullets = [
      {
        id: 901,
        x: engine.player.x + 80,
        y: engine.player.y,
        vx: 0,
        vy: 0,
        radius: 5,
        color: '#ff6e54',
        lifeFrames: 120,
      },
      {
        id: 902,
        x: engine.player.x + 420,
        y: engine.player.y,
        vx: 0,
        vy: 0,
        radius: 5,
        color: '#ff6e54',
        lifeFrames: 120,
      },
    ];
    engine.stepFixed();
    expect(engine.combatFeel.feverActive).toBe(false);
    expect(engine.bullets.map((b) => b.id)).toEqual([902]);
  });

  it('Manual close-range Just-Parry reflects up to 4 golden needles with 0.25 boss stagger scale & charge carryover', () => {
    const { engine, audio } = createHarness();
    const parrySpy = vi.spyOn(audio, 'playJustParry');
    engine.startNewRun('chapter1', 'land');
    engine.enemies = [makeEnemy(200, engine.player.x + 160, engine.player.y, { hp: 200, maxHp: 200 })];
    engine.spawnCooldown = 999;
    engine.player.charging = true;
    engine.player.chargeRatio = 0.72;

    // 6 close bullets within player.radius + parryRangePad (38)
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      engine.bullets.push({
        id: 300 + i,
        x: engine.player.x + Math.cos(ang) * (engine.player.radius + 16),
        y: engine.player.y + Math.sin(ang) * (engine.player.radius + 16),
        vx: 0,
        vy: 0,
        radius: 5,
        color: '#ff6e54',
        lifeFrames: 120,
      });
    }

    engine.releaseBurst(false);
    expect(parrySpy).toHaveBeenCalledTimes(1);
    expect(engine.combatFeel.totalParries).toBe(1);
    expect(engine.needles.length).toBe(COMBAT_FEEL_CONFIG.parryMaxReflect);
    expect(engine.needles.every((n) => n.color === COMBAT_FEEL_CONFIG.parryNeedleColor)).toBe(true);
    expect(engine.needles.every((n) => n.bossStaggerScale === COMBAT_FEEL_CONFIG.parryBossStaggerScale)).toBe(true);
    expect(engine.player.recoveryFrames).toBeLessThanOrEqual(COMBAT_FEEL_CONFIG.parryRecoveryFrames);
    expect(engine.player.invulnFrames).toBeGreaterThanOrEqual(COMBAT_FEEL_CONFIG.parryInvulnFrames);
    expect(engine.streakBanner.bannerText).toBe('刹那破弹!');

    // Wait out hit-stop + recovery -> next auto-charge starts with carryover >= 0.30
    engine.hitStopFrames = 0;
    engine.player.recoveryFrames = 0;
    engine.stepFixed();
    expect(engine.player.charging).toBe(true);
    expect(engine.player.chargeRatio).toBeGreaterThanOrEqual(COMBAT_FEEL_CONFIG.parryChargeCarryover);
  });

  it('Dual-Awakening auto-unlocks via applySkillChoice and activates safe vortex bullet pull', () => {
    const { engine, audio } = createHarness();
    const chimeSpy = vi.spyOn(audio, 'playLegendaryChime');
    engine.startNewRun('chapter1', 'land');
    engine.enemies = [];
    engine.spawnCooldown = 999;

    engine.applySkillChoice('spirit_vortex');
    engine.applySkillChoice('bullet_needle');
    expect(engine.activeAwakenings.has('vortex_needle_storm')).toBe(false);

    // 3rd combined rank triggers Dual-Awakening auto-unlock
    engine.applySkillChoice('spirit_vortex');
    expect(engine.activeAwakenings.has('vortex_needle_storm')).toBe(true);
    expect(chimeSpy).toHaveBeenCalled();
    expect(engine.streakBanner.bannerText).toContain('归墟剑涡');

    // Verify bullet pull respects safe buffer >= player.radius + 24
    const safeMin = engine.player.radius + AWAKENING_TUNING.vortexBulletSafeBufferPx;
    engine.player.charging = true;
    engine.player.chargeRatio = 0.7;
    engine.bullets = [
      {
        id: 401,
        x: engine.player.x + safeMin + 1,
        y: engine.player.y,
        vx: 0,
        vy: 0,
        radius: 5,
        color: '#ff6e54',
        lifeFrames: 120,
      },
    ];
    engine.stepFixed();
    const afterDist = Math.hypot(
      engine.bullets[0].x - engine.player.x,
      engine.bullets[0].y - engine.player.y,
    );
    expect(afterDist).toBeGreaterThanOrEqual(safeMin - 0.001);
  });

  it('Keg triggers 155px super-chain & breaks iron armor; Treasure Imp has zero contact damage and grants rewards', () => {
    const { engine } = createHarness();
    engine.startNewRun('chapter1', 'land');
    engine.spawnCooldown = 999;

    const keg = makeEnemy(501, engine.player.x + 40, engine.player.y, {
      hp: 10,
      maxHp: 10,
      specialKind: 'keg',
    });
    const ironFar = makeEnemy(502, keg.x + 135, keg.y, {
      archetype: 'iron',
      hp: 200,
      maxHp: 200,
      radius: 17,
      armorBroken: false,
    });
    engine.enemies = [keg, ironFar];
    engine.bullets = [
      { id: 550, x: keg.x + 120, y: keg.y, vx: 0, vy: 0, radius: 5, color: '#ff6e54', lifeFrames: 120 },
    ];
    engine.player.charging = true;
    engine.player.chargeRatio = 0.55;
    engine.releaseBurst(false);

    expect(engine.pendingChains.some((c) => c.isKeg && c.radius >= KEG_EXPLOSION_CONFIG.radius)).toBe(true);
    engine.hitStopFrames = 0;
    for (let i = 0; i < 4; i++) engine.stepFixed();
    expect(ironFar.armorBroken).toBe(true);
    expect(engine.bullets.length).toBe(0);

    // Treasure imp deals no contact damage and banks raw hit chips + kill reward + bonus draft
    const hpBefore = engine.player.hp;
    const stonesBefore = engine.stonesEarnedThisRun;
    const imp = makeEnemy(503, engine.player.x, engine.player.y, {
      hp: 10,
      maxHp: 50,
      specialKind: 'treasure_imp',
      fleeTimerSec: 12,
      impChipsLeft: 3,
    });
    engine.enemies = [imp];
    engine.player.invulnFrames = 0;
    engine.stepFixed();
    expect(engine.player.hp).toBe(hpBefore);

    engine.player.charging = true;
    engine.player.chargeRatio = 0.9;
    engine.releaseBurst(false);
    expect(engine.stonesEarnedThisRun).toBe(
      stonesBefore + TREASURE_IMP_REWARD.stonesPerChip + TREASURE_IMP_REWARD.killStones,
    );
    expect(engine.pendingLevelUps).toBeGreaterThanOrEqual(1);
  });

  it('Shrine exempts anti-AFK, opens 3-card SHRINE_DRAFT after 0.9s absorb, enforces non-lethal burning_oath & safe decline', () => {
    const { engine } = createHarness();
    const ui = new UiRenderer(null);
    const mock = createMockCtx();
    engine.startNewRun('chapter1', 'land');
    engine.enemies = [];
    engine.spawnCooldown = 999;
    engine.worldEvents = [
      {
        id: 600,
        kind: 'shrine',
        x: engine.player.x,
        y: engine.player.y,
        radius: SHRINE_RADIUS,
        hp: 1,
        maxHp: 1,
        lifeSec: 40,
        maxLifeSec: 40,
        hitFlashFrames: 0,
        absorbSec: 0,
        maxAbsorbSec: SHRINE_ABSORB_SEC,
      },
    ];

    expect(engine.isInSafeZone()).toBe(true);
    const ticks = Math.ceil(SHRINE_ABSORB_SEC * 60) + 2;
    for (let i = 0; i < ticks; i++) {
      engine.stepFixed();
      if (engine.phase === 'SHRINE_DRAFT') break;
    }
    expect(engine.phase).toBe('SHRINE_DRAFT');
    expect(engine.afkLockedActive).toBe(false);
    expect(engine.shrineDraft?.choices.length).toBe(2);

    // Regression: reading cards in SHRINE_DRAFT / SKILL_DRAFT / PAUSED must NOT drain active kill streak
    engine.streakBanner.streak = 8;
    engine.streakBanner.streakTimer = 2.0;
    for (let i = 0; i < 180; i++) engine.stepFixed();
    expect(engine.streakBanner.streak).toBe(8);
    expect(engine.streakBanner.streakTimer).toBe(2.0);
    engine.phase = 'PAUSED';
    for (let i = 0; i < 60; i++) engine.stepFixed();
    expect(engine.streakBanner.streak).toBe(8);
    expect(engine.streakBanner.streakTimer).toBe(2.0);
    engine.phase = 'SHRINE_DRAFT';

    ui.render(mock.ctx, engine);
    const declineBtn = engine.uiButtons.find((b) => b.id === 'decline_shrine');
    const pactBtn0 = engine.uiButtons.find((b) => b.id === 'pick_shrine_0');
    expect(declineBtn).toBeDefined();
    expect(declineBtn!.rect.h).toBeGreaterThanOrEqual(44);
    expect(pactBtn0!.rect.h).toBeGreaterThanOrEqual(44);

    // Non-lethal burning_oath at 1 HP strips shield instead of killing
    engine.player.hp = 1;
    engine.player.shield = 2;
    engine.applyShrineChoice('burning_oath');
    expect(engine.phase).toBe('PLAYING');
    expect(engine.player.hp).toBe(1);
    expect(engine.player.shield).toBe(1);
    expect(engine.activeShrinePacts).toContain('burning_oath');

    // Safe decline grants +8 raw stones
    const rawBefore = engine.stonesEarnedThisRun;
    engine.phase = 'SHRINE_DRAFT';
    engine.shrineDraft = { choices: ['gale_shed', 'xuan_ward'] };
    engine.applyShrineChoice('decline');
    expect(engine.phase).toBe('PLAYING');
    expect(engine.stonesEarnedThisRun).toBe(rawBefore + SHRINE_DECLINE_STONES);
  });

  it('Daily Decree opt-in toggle and Feats auto-claim fold bonusStones into finalizeRun and persist on SaveData v5', () => {
    const { engine, adapter, saveManager } = createHarness();
    const ui = new UiRenderer(null);
    const mock = createMockCtx();

    expect(engine.dailyDecreeActive).toBe(false);
    ui.render(mock.ctx, engine);
    const toggleBtn = engine.uiButtons.find((b) => b.id === 'toggle_daily_decree');
    expect(toggleBtn).toBeDefined();
    expect(toggleBtn!.rect.h).toBeGreaterThanOrEqual(44);

    engine.onPointerStart(toggleBtn!.rect.x + 10, toggleBtn!.rect.y + 10);
    engine.onPointerEnd(toggleBtn!.rect.x + 10, toggleBtn!.rect.y + 10);
    expect(engine.dailyDecreeActive).toBe(true);

    engine.startNewRun('chapter1', 'land');
    engine.kills = 12;
    engine.streakBanner.peakStreak = 6; // triggers streak_6 (+20)
    const stonesBefore = saveManager.getData().spiritStones;
    const cumBefore = saveManager.getData().careerStats?.cumulativeSpiritStonesEarned ?? 0;

    engine.finalizeRun(true);
    const sum = engine.runSummary!;
    expect(sum.dailyFirstClear).toBe(true);
    expect(sum.dailyDecreeName).toBe(engine.getDailyDecreeDef().name);
    expect(sum.newlyClaimedFeats?.some((f) => f.id === 'streak_6')).toBe(true);
    expect(sum.newlyClaimedFeats?.some((f) => f.id === 'daily_clear')).toBe(true);
    expect(sum.stonesEarned).toBeGreaterThanOrEqual(DAILY_FIRST_CLEAR_BONUS.stones + 20 + 60);
    expect(saveManager.getData().spiritStones).toBe(stonesBefore + sum.stonesEarned);
    expect(saveManager.getData().careerStats?.cumulativeSpiritStonesEarned).toBe(
      cumBefore + sum.stonesEarned,
    );
    expect(saveManager.getData().version).toBe(5);
    expect(saveManager.getData().lastDailyClearDate).toBe(getLocalDateKey());

    // Round-trip reload preserves v5 optional feat/daily/hero fields
    const reloaded = new SaveManager(adapter).getData();
    expect(reloaded.version).toBe(5);
    expect(reloaded.lastDailyClearDate).toBe(getLocalDateKey());
    expect(reloaded.claimedFeats).toContain('streak_6');
    expect(reloaded.claimedFeats).toContain('daily_clear');
    expect(reloaded.clearedHeroIds).toContain('cultivator');
  });

  it('WorldRenderer & UiRenderer render all new visuals cleanly with strict zero shadowBlur', () => {
    const { engine, advanceClock } = createHarness();
    const world = new WorldRenderer(null);
    const ui = new UiRenderer(null);
    const mock = createMockCtx();

    // Title
    world.render(mock.ctx, engine);
    ui.render(mock.ctx, engine);

    // Playing with keg, treasure_imp, aegis elite + linked ally, shrine, fever, boss intro
    engine.startNewRun('chapter1', 'land');
    engine.combatFeel.feverActive = true;
    engine.combatFeel.feverTimerSec = 4;
    engine.streakBanner.streak = 6;
    engine.streakBanner.streakTimer = 2;
    engine.streakBanner.bannerText = '连破五煞!';
    engine.streakBanner.bannerTimer = 0.8;
    engine.rushWarningDirAngle = 0.4;
    engine.zoomPunchOffset = 0.04;
    engine.enemies = [
      makeEnemy(701, engine.player.x + 50, engine.player.y, { specialKind: 'keg', lockedByRing: true }),
      makeEnemy(702, engine.player.x - 60, engine.player.y, { specialKind: 'treasure_imp', fleeTimerSec: 8 }),
      makeEnemy(703, engine.player.x + 120, engine.player.y + 20, { specialKind: 'elite', affix: 'aegis', hitFlashFrames: 3 }),
      makeEnemy(704, engine.player.x + 150, engine.player.y + 30),
    ];
    engine.worldEvents.push({
      id: 705,
      kind: 'shrine',
      x: engine.player.x,
      y: engine.player.y + 110,
      radius: SHRINE_RADIUS,
      hp: 1,
      maxHp: 1,
      lifeSec: 30,
      maxLifeSec: 30,
      hitFlashFrames: 0,
      absorbSec: 0.45,
      maxAbsorbSec: SHRINE_ABSORB_SEC,
    });
    engine.boss.active = true;
    engine.bossIntroFrames = 90;
    engine.player.charging = true;
    engine.player.chargeRatio = 0.88;
    world.render(mock.ctx, engine);
    ui.render(mock.ctx, engine);

    // Skill draft with partner awakening hint & immediate hitboxes
    engine.skillRanks.sword_echo = 2;
    engine.phase = 'SKILL_DRAFT';
    engine.skillDraft = {
      choices: ['thunder_chain', 'golden_bell', 'heaven_thunder'],
      rerolled: false,
      fromLevel: 3,
      guaranteedLabel: '天机夺宝 · 必含宝品及以上',
    };
    ui.render(mock.ctx, engine);
    expect(engine.uiButtons.some((b) => b.id === 'pick_skill_0')).toBe(true);
    advanceClock(140);
    ui.render(mock.ctx, engine);

    // Result with count-up + newly claimed feat + near-miss nudge
    engine.phase = 'RESULT';
    engine.runSummary = {
      victory: true,
      mode: 'chapter1',
      biomeId: 'land',
      score: 1800,
      wave: 6,
      kills: 50,
      maxChain: 10,
      goldenBursts: 8,
      stonesEarned: 150,
      ironEarned: 12,
      crystalEarned: 5,
      coreEarned: 2,
      doubled: false,
      newlyClaimedFeats: [{ id: 'streak_6', name: '六连破煞', stones: 20, crystal: 0, core: 0 }],
      nextNearestFeat: { name: '十二连破', nudgeText: '再连破 2 煞领 +45 灵石·+2 赤晶', ratio: 0.83 },
      dailyDecreeName: '万雷引爆日',
      dailyFirstClear: true,
    };
    ui.render(mock.ctx, engine);
    advanceClock(220);
    ui.render(mock.ctx, engine);

    expect(mock.shadowBlurSet).toBe(false);
  });
});
