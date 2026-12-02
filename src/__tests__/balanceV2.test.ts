import { describe, expect, it, vi } from 'vitest';
import { SynthAudio } from '../audio/SynthAudio';
import { BOSS_CONFIG, ENEMY_ARCHETYPES, TUNING } from '../config/params';
import {
  SKILL_DEFS,
  SKILL_MAP,
  getSkillRarityWeights,
  rollWeightedSkillChoices,
  type SkillId,
} from '../config/skills';
import { GameEngine } from '../game/engine';
import { SaveManager } from '../game/storage';
import type {
  AudioContextLike,
  PlatformAdapter,
  PlatformCanvas,
  PointerHandlers,
  ViewportMetrics,
} from '../platform/types';

function createBalanceTestEnv() {
  const storage = new Map<string, string>();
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
    onPointer: (_h: PointerHandlers) => undefined,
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
  const save = new SaveManager(adapter);
  const audio = new SynthAudio(adapter, true);
  const engine = new GameEngine(adapter, audio, save);
  engine.setSeed(202612);
  return { adapter, save, audio, engine };
}

describe('Balance V2 · 崩溃回归、Boss 二阶段、无缝下一关、防挂机与四阶技能测试', () => {
  it('P0 崩溃回归：多发子弹同时命中与龙鳞反震连杀敌群均不得抛出越界异常', () => {
    const { engine } = createBalanceTestEnv();
    engine.startNewRun('chapter1');
    engine.spawnCooldown = 999;

    // 3 overlapping bullets hit player on the same step (damagePlayer filters bullets mid-loop)
    engine.bullets = [
      { id: 1, x: engine.player.x, y: engine.player.y, vx: 0, vy: 0, radius: 6, color: '#eb6ad2', lifeFrames: 120 },
      { id: 2, x: engine.player.x, y: engine.player.y, vx: 0, vy: 0, radius: 6, color: '#eb6ad2', lifeFrames: 120 },
      { id: 3, x: engine.player.x, y: engine.player.y, vx: 0, vy: 0, radius: 6, color: '#eb6ad2', lifeFrames: 120 },
    ];
    expect(() => engine.stepFixed()).not.toThrow();
    expect(engine.player.hp).toBe(engine.player.maxHp - 1);
    expect(engine.bullets.length).toBe(0);

    // 龙鳞道袍 hitCounterBlast killing multiple enemies on contact must not corrupt enemy loop
    const saveData = engine.saveManager.getData();
    saveData.ownedArtifacts.robe_dragon = { id: 'robe_dragon', level: 0, affix: null };
    saveData.equipped.robe = 'robe_dragon';
    engine.startNewRun('chapter1');
    engine.spawnCooldown = 999;
    engine.player.shield = 0;
    engine.enemies = [1, 2, 3].map((id, idx) => ({
      id,
      archetype: 'moth' as const,
      x: engine.player.x + idx * 4,
      y: engine.player.y,
      vx: 0,
      vy: 0,
      radius: ENEMY_ARCHETYPES.moth.radius,
      hp: 5,
      maxHp: 5,
      speed: 40,
      armorBroken: false,
      hitFlashFrames: 0,
      aiTimer: 2,
      telegraphFrames: 0,
      telegraphAngle: 0,
      dashingFrames: 0,
      dashVx: 0,
      dashVy: 0,
      lockedByRing: false,
    }));
    expect(() => engine.stepFixed()).not.toThrow();
    expect(engine.enemies.length).toBe(0);
  });

  it('Boss 重做：未破防减伤、破甲真伤仅加破防条、单次伤害封顶与半血二阶段狂化', () => {
    const { engine } = createBalanceTestEnv();
    engine.startNewRun('chapter1', 'land');
    engine.waveNumber = 6;
    engine.spawnCooldown = 999;
    (engine as unknown as { spawnBoss: (s: number) => void }).spawnBoss(1);

    expect(engine.boss.active).toBe(true);
    expect(engine.boss.maxHp).toBe(BOSS_CONFIG.baseHp);
    expect(engine.boss.phase2).toBe(false);

    // armor_pierce must increase stagger gain without bypassing Boss non-weak reduction / HP cap
    engine.skillRanks.armor_pierce = 3;
    const hpBefore = engine.boss.hp;
    const dmgFn = (engine as unknown as {
      damageBoss: (raw: number, tier: 'golden' | 'mid', x: number, y: number) => void;
    }).damageBoss.bind(engine);
    dmgFn(100, 'golden', engine.player.x, engine.player.y);
    const nonWeakLoss = hpBefore - engine.boss.hp;
    expect(nonWeakLoss).toBeCloseTo(100 * BOSS_CONFIG.nonWeakDamageMult, 1);
    expect(engine.boss.stagger).toBeGreaterThan(38);

    // Enormous single hit must be capped by maxSingleHitRatio (16% of maxHp)
    const hpBeforeBigHit = engine.boss.hp;
    dmgFn(99999, 'golden', engine.player.x, engine.player.y);
    expect(hpBeforeBigHit - engine.boss.hp).toBeLessThanOrEqual(
      Math.round(engine.boss.maxHp * BOSS_CONFIG.maxSingleHitRatio) + 1,
    );

    // Drop below 50% -> enters Phase 2 and spawns 2 un-erasable Boss GroundHazards
    engine.boss.hp = Math.round(engine.boss.maxHp * 0.51);
    dmgFn(60, 'golden', engine.player.x, engine.player.y);
    expect(engine.boss.phase2).toBe(true);
    expect(engine.groundHazards.some((h) => h.source === 'boss')).toBe(true);
  });

  it('通关无缝进入下一界域：结算页生成 nextBiomeId 并可一键直入下一关', () => {
    const { engine } = createBalanceTestEnv();
    engine.startNewRun('chapter1', 'land');
    engine.finalizeRun(true);

    expect(engine.phase).toBe('RESULT');
    expect(engine.runSummary?.nextBiomeId).toBe('sea');
    expect(engine.saveManager.getData().selectedBiome).toBe('sea');

    engine.uiButtons = [{ id: 'next_biome', rect: { x: 20, y: 500, w: 200, h: 50 } }];
    engine.onPointerStart(60, 520);
    engine.onPointerEnd(60, 520);

    expect(engine.phase).toBe('PLAYING');
    expect(engine.activeBiome).toBe('sea');
    expect(engine.waveNumber).toBe(1);

    // Clearing the final biome ('heaven') leaves nextBiomeId null and allows direct endless entry
    engine.startNewRun('chapter1', 'heaven');
    engine.finalizeRun(true);
    expect(engine.runSummary?.nextBiomeId).toBeNull();
    engine.uiButtons = [
      { id: 'start_endless_from_result', rect: { x: 20, y: 500, w: 200, h: 50 } },
    ];
    engine.onPointerStart(60, 520);
    engine.onPointerEnd(60, 520);
    expect(engine.phase).toBe('PLAYING');
    expect(engine.mode).toBe('endless');
  });

  it('双防挂机机制：灵脉枯竭与移步加速、不可消地面红圈点名、6血上限与回血冷却', () => {
    const { engine } = createBalanceTestEnv();
    // HP cap check even with max qihai + robe_dragon
    const saveData = engine.saveManager.getData();
    saveData.metaLevels.qihai = 5;
    saveData.ownedArtifacts.robe_dragon = { id: 'robe_dragon', level: 0, affix: null };
    saveData.equipped.robe = 'robe_dragon';

    engine.startNewRun('chapter1');
    engine.spawnCooldown = 999;
    expect(engine.player.maxHp).toBe(TUNING.maxPlayerHpCap);

    // Stationary bursts twice -> Qi Vein depletes (slows charge speed & lowers burst dmg)
    const normalChargeSec = engine.getChargeDurationSec();
    engine.player.charging = true;
    engine.player.chargeRatio = 1.0;
    engine.releaseBurst();
    expect(engine.qiVeinDepleted).toBe(false);

    engine.player.charging = true;
    engine.player.chargeRatio = 1.0;
    engine.releaseBurst();
    expect(engine.qiVeinDepleted).toBe(true);
    expect(engine.getChargeDurationSec()).toBeGreaterThan(normalChargeSec * 1.3);

    // Moving >= 72px clears depletion and grants qiVeinBoostTimer charge boost
    (engine as unknown as { movePlayerBy: (dx: number, dy: number) => void }).movePlayerBy(90, 0);
    expect(engine.qiVeinDepleted).toBe(false);
    expect(engine.qiVeinBoostTimer).toBeCloseTo(TUNING.qiVeinMoveBoostSec, 2);
    expect(engine.getChargeDurationSec()).toBeLessThan(normalChargeSec);

    // Ground hazard spawned from Wave 3+ wisp is NOT erased by golden burst and damages stationary player
    engine.waveNumber = 3;
    engine.enemies = [
      {
        id: 77,
        archetype: 'wisp',
        x: engine.player.x + 150,
        y: engine.player.y,
        vx: 0,
        vy: 0,
        radius: 14,
        hp: 40,
        maxHp: 40,
        speed: 45,
        armorBroken: false,
        hitFlashFrames: 0,
        aiTimer: 2,
        telegraphFrames: 1,
        telegraphAngle: Math.PI,
        dashingFrames: 0,
        dashVx: 0,
        dashVy: 0,
        lockedByRing: false,
      },
    ];
    engine.stepFixed(); // wisp fires and plants hazard at player pos
    expect(engine.groundHazards.length).toBe(1);

    engine.player.charging = true;
    engine.player.chargeRatio = 1.0;
    engine.releaseBurst();
    expect(engine.groundHazards.length).toBe(1); // Cannot be erased by burst!

    engine.enemies = [];
    engine.bullets = [];
    engine.player.shield = 0;
    engine.hitStopFrames = 0;
    const hpBeforeHazard = engine.player.hp;
    for (let f = 0; f < TUNING.hazardWarnFrames + 4; f++) {
      engine.stepFixed();
    }
    expect(engine.player.hp).toBe(hpBeforeHazard - 1);

    // blood_tribulation heals once then enters 10s cooldown
    engine.skillRanks.blood_tribulation = 3; // minKills = 3
    for (let k = 0; k < 4; k++) {
      engine.enemies.push({
        id: 200 + k,
        archetype: 'moth',
        x: engine.player.x + 12,
        y: engine.player.y,
        vx: 0,
        vy: 0,
        radius: 12,
        hp: 1,
        maxHp: 20,
        speed: 40,
        armorBroken: false,
        hitFlashFrames: 0,
        aiTimer: 2,
        telegraphFrames: 0,
        telegraphAngle: 0,
        dashingFrames: 0,
        dashVx: 0,
        dashVy: 0,
        lockedByRing: false,
      });
    }
    engine.player.invulnFrames = 0;
    engine.player.charging = true;
    engine.player.chargeRatio = 1.0;
    engine.releaseBurst();
    expect(engine.player.hp).toBe(hpBeforeHazard); // Healed +1

    engine.player.hp = hpBeforeHazard - 1;
    for (let k = 0; k < 4; k++) {
      engine.enemies.push({
        id: 300 + k,
        archetype: 'moth',
        x: engine.player.x + 12,
        y: engine.player.y,
        vx: 0,
        vy: 0,
        radius: 12,
        hp: 1,
        maxHp: 20,
        speed: 40,
        armorBroken: false,
        hitFlashFrames: 0,
        aiTimer: 2,
        telegraphFrames: 0,
        telegraphAngle: 0,
        dashingFrames: 0,
        dashVx: 0,
        dashVy: 0,
        lockedByRing: false,
      });
    }
    engine.player.charging = true;
    engine.player.chargeRatio = 1.0;
    engine.releaseBurst();
    expect(engine.player.hp).toBe(hpBeforeHazard - 1); // On 10s CD, does not heal immediately
  });

  it('四阶技能权重、仙品上限 1、两空保底与 4 个仙品技能机制生效', () => {
    const early = getSkillRarityWeights(2, 1, 0);
    const mid = getSkillRarityWeights(5, 3, 0);
    const late = getSkillRarityWeights(7, 5, 0);
    const jiyuanLate = getSkillRarityWeights(7, 5, 4);
    expect(early.immortal).toBe(2);
    expect(mid.immortal).toBe(7);
    expect(late.immortal).toBe(16);
    expect(jiyuanLate.immortal).toBe(22);
    expect(jiyuanLate.common).toBeGreaterThanOrEqual(8);

    // Sampling 60 drafts never returns >1 immortal skill in the same 3-card draft
    let seed = 17;
    const detRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 60; i++) {
      const choices = rollWeightedSkillChoices({
        ranks: {},
        count: 3,
        playerLevel: 8,
        waveNumber: 6,
        jiyuanLevel: 4,
        rand: detRand,
      });
      expect(new Set(choices).size).toBe(3);
      const immortalCount = choices.filter((id) => SKILL_MAP[id].rarity === 'immortal').length;
      expect(immortalCount).toBeLessThanOrEqual(1);
    }

    // Soft pity + ad-reroll guarantee + playLegendaryChime
    const { engine, audio } = createBalanceTestEnv();
    const chimeSpy = vi.spyOn(audio, 'playLegendaryChime');
    engine.startNewRun('chapter1');
    engine.spawnCooldown = 999;

    // Force only common/spirit on first 2 drafts via mocked rand returning 0.0 -> 3rd draft must guarantee treasure+
    const commonOnlyRand = () => 0.0;
    const engineDyn = engine as unknown as { rand: () => number };
    const origRand = engineDyn.rand.bind(engine);
    let forceCommon = true;
    engineDyn.rand = () => (forceCommon ? commonOnlyRand() : origRand());

    engine.pendingLevelUps = 1;
    engine.openPendingSkillDraft();
    expect(engine.skillDraft?.choices.every((c) => SKILL_MAP[c].rarity === 'common' || SKILL_MAP[c].rarity === 'spirit')).toBe(true);
    engine.applySkillChoice(engine.skillDraft!.choices[0]);

    engine.pendingLevelUps = 1;
    engine.openPendingSkillDraft();
    engine.applySkillChoice(engine.skillDraft!.choices[0]);

    // 3rd draft triggers soft pity even if rand stays 0.0!
    engine.pendingLevelUps = 1;
    engine.openPendingSkillDraft();
    expect(engine.skillDraft?.guaranteedLabel).toContain('保底');
    expect(
      engine.skillDraft?.choices.some((c) => {
        const r = SKILL_MAP[c].rarity;
        return r === 'treasure' || r === 'immortal';
      }),
    ).toBe(true);

    // Guaranteed legendary chime triggers when any immortal skill rolls
    const choicesWithImmortal = rollWeightedSkillChoices({
      ranks: {
        swift_step: 3,
        stone_magnet: 3,
        quick_gather: 3,
        armor_pierce: 3,
        spirit_vortex: 3,
        ink_decoy: 3,
        golden_window: 3,
        blood_tribulation: 3,
        thunder_chain: 3,
        bullet_needle: 3,
        sword_echo: 3,
        golden_bell: 3,
      } as Partial<Record<SkillId, number>>,
      count: 3,
      playerLevel: 8,
      waveNumber: 5,
      rand: detRand,
    });
    expect(choicesWithImmortal.filter((c) => SKILL_MAP[c].rarity === 'immortal').length).toBe(1);

    // Verify all 4 new Legendary skills execute in combat cleanly
    engine.phase = 'PLAYING';
    engine.skillDraft = null;
    engine.skillRanks = {
      myriad_swords: 1,
      heaven_thunder: 1,
      taiji_stasis: 1,
      dragon_stride: 1,
    };
    engine.enemies = [
      {
        id: 901,
        archetype: 'iron',
        x: engine.player.x + 120,
        y: engine.player.y,
        vx: 0,
        vy: 0,
        radius: 17,
        hp: 200,
        maxHp: 200,
        speed: 40,
        armorBroken: false,
        hitFlashFrames: 0,
        aiTimer: 2,
        telegraphFrames: 0,
        telegraphAngle: 0,
        dashingFrames: 0,
        dashVx: 0,
        dashVy: 0,
        lockedByRing: false,
      },
    ];
    engine.bullets = [1, 2, 3].map((id) => ({
      id,
      x: engine.player.x + 30,
      y: engine.player.y,
      vx: 0,
      vy: 0,
      radius: 5,
      color: '#eb6ad2',
      lifeFrames: 120,
    }));

    // Charge dragon_stride by moving >= 110px
    (engine as unknown as { movePlayerBy: (dx: number, dy: number) => void }).movePlayerBy(120, 0);
    expect(engine.dragonStrideReady).toBe(true);

    // Move bullets back onto new player position to trigger taiji_stasis
    engine.bullets.forEach((b) => {
      b.x = engine.player.x + 10;
      b.y = engine.player.y;
    });

    engine.player.charging = true;
    engine.player.chargeRatio = 1.0;
    engine.releaseBurst();

    expect(engine.needles.length).toBe(5); // myriad_swords rank 1 => 3 + 2 = 5 needles
    expect(engine.heavenStrikes.length).toBeGreaterThanOrEqual(3); // golden strike + 2 heaven_thunder
    expect(engine.bulletSlowTimer).toBeGreaterThan(0); // taiji_stasis slow field
    expect(engine.dragonStrideReady).toBe(false); // consumed on release

    // Also test playLegendaryChime when drafting an immortal choice directly
    for (const id of SKILL_DEFS.map((d) => d.id)) {
      if (SKILL_MAP[id].rarity !== 'immortal') engine.skillRanks[id] = SKILL_MAP[id].maxRank;
    }
    forceCommon = false;
    engine.pendingLevelUps = 1;
    engine.openPendingSkillDraft();
    expect(chimeSpy).toHaveBeenCalled();
  });
});
