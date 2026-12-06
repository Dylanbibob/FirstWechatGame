import { describe, expect, it, vi } from 'vitest';
import { SynthAudio } from '../audio/SynthAudio';
import { getBossDefForEncounter } from '../config/bosses';
import { CHAPTER_1_WAVES } from '../config/chapters';
import {
  META_UPGRADES,
  getJiyuanStoneBonus,
  getJulingChargeBonus,
  getLingmaiXpBonus,
  getMetaUpgradeCost,
  getQihaiHpBonus,
  getShenfaMoveBonus,
  getZhenweiBlastBonus,
} from '../config/metaUpgrades';
import { BOSS_CONFIG, ENEMY_ARCHETYPES, TUNING } from '../config/params';
import {
  SKILL_DEFS,
  SKILL_MAP,
  computeSkillSynergies,
  getArmorPierceBonus,
  getSkillRarityWeights,
  rollWeightedSkillChoices,
  type SkillId,
} from '../config/skills';
import { GameEngine } from '../game/engine';
import { SKILL_INDEX } from '../game/sprites';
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
    // +48% armor_pierce => 38 * 1.48 = 56.24
    expect(engine.boss.stagger).toBeCloseTo(38 * (1 + getArmorPierceBonus(3)), 2);

    // Boss stagger break escalates breakCount and multiplies maxStagger by 1.35x
    const initialMaxStagger = engine.boss.maxStagger;
    engine.boss.stagger = initialMaxStagger - 5;
    dmgFn(50, 'golden', engine.player.x, engine.player.y);
    expect(engine.boss.breakCount).toBe(1);
    expect(engine.boss.maxStagger).toBe(Math.round(initialMaxStagger * 1.35));
    expect(engine.boss.weakFrames).toBeGreaterThan(0);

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

  it('Phase 1 核心调优：初始数值下调、主动触发天人合一、功法羁绊、三阶灵脉与煞气锁身 (#1, #4, #9)', () => {
    // 1. Initial stats & Wave 1-5 speed scaling (#1)
    expect(TUNING.playerBaseMaxHp).toBe(4);
    expect(TUNING.baseBlastDamage).toBe(16);
    expect(TUNING.maxRingRadius).toBe(108);
    expect(ENEMY_ARCHETYPES.moth.hp).toBe(26);
    expect(ENEMY_ARCHETYPES.feather.hp).toBe(40);
    expect(ENEMY_ARCHETYPES.bolt.hp).toBe(46);
    expect(ENEMY_ARCHETYPES.wisp.hp).toBe(54);
    expect(ENEMY_ARCHETYPES.iron.hp).toBe(98);
    expect(CHAPTER_1_WAVES[0].enemySpeedStartMult).toBe(0.78);

    const { engine } = createBalanceTestEnv();
    engine.startNewRun('chapter1', 'land');
    engine.spawnCooldown = 999;

    // 2. Stationary auto-burst at 100% -> standard 成阵 (1.05x, NO armor break)
    const iron = {
      id: 501,
      archetype: 'iron' as const,
      x: engine.player.x + 60,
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
    };
    engine.enemies = [iron];
    engine.player.charging = true;
    engine.player.chargeRatio = 1.0;
    const autoTier = (engine as unknown as { releaseBurst: (auto?: boolean) => string | null }).releaseBurst(true);
    expect(autoTier).toBe('mid');
    expect(iron.armorBroken).toBe(false);

    // 3. Actively earned Golden Burst via >= 3 enemies inside ring -> 2.0x + armor break
    engine.enemies = [
      { ...iron, id: 502, armorBroken: false, hp: 200 },
      { ...iron, id: 503, archetype: 'moth', x: engine.player.x - 40, hp: 50 },
      { ...iron, id: 504, archetype: 'moth', x: engine.player.x, y: engine.player.y + 40, hp: 50 },
    ];
    engine.player.charging = true;
    engine.player.chargeRatio = 1.0;
    const crowdTier = (engine as unknown as { releaseBurst: (auto?: boolean) => string | null }).releaseBurst(true);
    expect(crowdTier).toBe('golden');
    expect(engine.enemies.find((e) => e.id === 502)?.armorBroken).toBe(true);

    // 4. Skill rarity, spirit_focus & 4 Synergy Bonds (#4)
    expect(SKILL_MAP.armor_pierce.rarity).toBe('treasure');
    expect(SKILL_MAP.spirit_focus.rarity).toBe('common');
    expect(SKILL_INDEX.spirit_focus).toBeGreaterThanOrEqual(0);

    // armor_pierce rank 2 must NOT auto-shatter armor on light/mid bursts
    engine.skillRanks = { armor_pierce: 2 };
    const iron2 = { ...iron, id: 505, armorBroken: false, hp: 200 };
    engine.enemies = [iron2];
    engine.player.charging = true;
    engine.player.chargeRatio = 0.5;
    expect(engine.releaseBurst()).toBe('mid');
    expect(iron2.armorBroken).toBe(false);

    const syn3 = computeSkillSynergies({
      sword_echo: 1,
      bullet_needle: 1,
      spirit_focus: 1,
      thunder_chain: 1,
      quick_gather: 1,
      swift_step: 1,
      spirit_vortex: 1,
      golden_bell: 1,
      ink_decoy: 1,
    });
    expect(syn3.tiers.sword).toBe(3);
    expect(syn3.extraBurstSwords).toBe(2);
    expect(syn3.tiers.thunder).toBe(2);
    expect(syn3.tiers.stride).toBe(2);
    expect(syn3.tiers.ward).toBe(2);

    // 5. 3-tier Qi Vein depletion & Dragon Combo stacks & Global AFK Hunter (#9)
    engine.startNewRun('chapter1', 'land');
    engine.spawnCooldown = 999;
    engine.enemies = [
      {
        ...iron,
        id: 601,
        archetype: 'moth',
        x: engine.player.x + 40,
        y: engine.player.y,
        hp: 1,
        maxHp: 26,
        speed: 40,
      },
    ];
    // Burst 1 -> normal, Burst 2 -> mild (0.75x charge), Burst 3 -> dry (0.35x charge, disables golden & chains)
    const normalCharge = engine.getChargeDurationSec();
    engine.player.charging = true;
    engine.player.chargeRatio = 0.88;
    expect(engine.releaseBurst()).toBe('golden');
    expect(engine.qiVeinTier).toBe(0);

    engine.player.charging = true;
    engine.player.chargeRatio = 0.88;
    engine.releaseBurst();
    expect(engine.qiVeinTier).toBe(1);
    expect(engine.getChargeDurationSec()).toBeCloseTo(normalCharge / 0.75, 2);

    engine.pendingChains = [];
    engine.enemies = [
      {
        ...iron,
        id: 605,
        archetype: 'moth',
        x: engine.player.x + 40,
        y: engine.player.y,
        hp: 1,
        maxHp: 26,
        speed: 40,
      },
    ];
    engine.player.charging = true;
    engine.player.chargeRatio = 0.88;
    const dryTier = engine.releaseBurst();
    expect(engine.qiVeinTier).toBe(2);
    expect(dryTier).toBe('mid'); // Golden Crit disabled!
    expect(engine.pendingChains.length).toBeGreaterThan(0); // Domino Chains stay active at 0.5x damage!
    expect(engine.pendingChains[0].damage).toBeCloseTo(
      TUNING.chainDamageBase * 0.5 * (1 + engine.getGearStats().blastPct * 0.5),
      4,
    );
    expect(engine.getChargeDurationSec()).toBeCloseTo(normalCharge / 0.35, 2);

    // Sustained movement builds 游龙连步 stacks (1..3) and clears Qi Vein depletion
    (engine as unknown as { movePlayerBy: (dx: number, dy: number) => void }).movePlayerBy(175, 0);
    expect(engine.qiVeinTier).toBe(0);
    expect(engine.dragonComboStacks).toBe(3);

    // Standing idle decays 游龙连步 gently without premature AFK at 3.5s, then triggers AFK hunter after 6.5s
    engine.enemies = [
      {
        ...iron,
        id: 602,
        archetype: 'moth',
        x: engine.player.x + 120,
        y: engine.player.y,
        hp: 220,
        maxHp: 220,
        speed: 40,
      },
    ];
    engine.groundHazards = [];
    engine.player.invulnFrames = 999;
    for (let f = 0; f < 210; f++) {
      engine.stepFixed();
    }
    expect(engine.afkLockedActive).toBe(false);
    for (let f = 0; f < 210; f++) {
      engine.stepFixed();
    }
    expect(engine.dragonComboStacks).toBeLessThan(3);
    expect(engine.afkLockedActive).toBe(true);
    expect(engine.groundHazards.some((h) => h.source === 'afk')).toBe(true);
    expect((engine.enemies[0]?.enragedFrames ?? 0) > 0).toBe(true);
  });

  it('聚灵泉方案B：泉眼内豁免灵脉衰败与挂机锁身，吸满1.2秒转化为6秒随身聚气增益', () => {
    const { engine } = createBalanceTestEnv();
    engine.startNewRun('chapter1');
    engine.phase = 'PLAYING';
    engine.enemies = [];
    engine.spawnCooldown = 999;

    const baselineCharge = engine.getChargeDurationSec();
    engine.worldEvents = [
      {
        id: 8080,
        kind: 'spring',
        x: engine.player.x,
        y: engine.player.y,
        radius: TUNING.springRadius,
        hp: 1,
        maxHp: 1,
        lifeSec: 30,
        maxLifeSec: 30,
        hitFlashFrames: 0,
        absorbSec: 0,
        maxAbsorbSec: TUNING.springAbsorbDurationSec,
      },
    ];
    engine.stepFixed();
    expect(engine.playerInSpring).toBe(true);

    // Repeating 3 bursts inside the spring does NOT trigger Qi Vein depletion
    for (let b = 0; b < 3; b++) {
      engine.player.charging = true;
      engine.player.chargeRatio = 0.9;
      expect(engine.releaseBurst(true)).toBe('golden');
      expect(engine.qiVeinTier).toBe(0);
    }

    // Absorbing through 1.2s consumes the spring into portable 6s surge buff
    for (let f = 0; f < 80; f++) {
      engine.stepFixed();
      if (engine.springSurgeTimerSec > 0) break;
    }
    expect(engine.springSurgeTimerSec).toBeGreaterThan(5.0);
    expect(engine.playerInSpring).toBe(false);
    expect(engine.afkLockedActive).toBe(false);
    expect(engine.dragonComboStacks).toBe(TUNING.dragonComboMaxStacks);
    expect(engine.getChargeDurationSec()).toBeLessThan(baselineCharge);
    expect(
      engine.floatingTexts.some((ft) => ft.text.includes('汲泉化灵')),
    ).toBe(true);
  });

  it('空地挂机前2秒先展示警示进度并随后触发锁身', () => {
    const { engine } = createBalanceTestEnv();
    engine.startNewRun('chapter1');
    engine.phase = 'PLAYING';
    engine.enemies = [];
    engine.worldEvents = [];
    engine.spawnCooldown = 999;

    expect(engine.getAfkWarnProgress()).toBe(0);
    // Advance 5.0 seconds (~300 frames) -> inside the 2s warning window (4.5s..6.5s)
    for (let f = 0; f < 300; f++) {
      engine.stepFixed();
    }
    expect(engine.afkLockedActive).toBe(false);
    expect(engine.getAfkWarnProgress()).toBeGreaterThan(0);
    expect(engine.floatingTexts.some((ft) => ft.text.includes('煞气聚拢'))).toBe(true);
  });

  it('灵根修炼扩展至 107 级并保持前 5 级平滑等价，后段渐进消耗与收益递减', () => {
    const totalLevels = META_UPGRADES.reduce((sum, d) => sum + d.maxLevel, 0);
    expect(totalLevels).toBe(107);

    // Lv 1..5 preserve original linear baseline values
    expect(getQihaiHpBonus(5)).toBe(5);
    expect(getJulingChargeBonus(5)).toBeCloseTo(0.35, 5);
    expect(getZhenweiBlastBonus(5)).toBeCloseTo(0.5, 5);
    expect(getShenfaMoveBonus(5)).toBeCloseTo(0.25, 5);
    expect(getLingmaiXpBonus(5)).toBeCloseTo(0.6, 5);
    expect(getJiyuanStoneBonus(3)).toBeCloseTo(0.45, 5);

    // Expanded max levels grant strictly stronger endgame stats without runaway
    expect(getQihaiHpBonus(15)).toBe(10);
    expect(getZhenweiBlastBonus(25)).toBeCloseTo(1.5, 5);
    expect(getJiyuanStoneBonus(12)).toBeCloseTo(0.9, 5);

    const zhenwei = META_UPGRADES.find((d) => d.id === 'zhenwei')!;
    expect(getMetaUpgradeCost(zhenwei, 0)).toBe(25);
    expect(getMetaUpgradeCost(zhenwei, 4)).toBe(125);
    expect(getMetaUpgradeCost(zhenwei, 10)).toBeGreaterThan(400);
  });

  it('Boss 次级多段伤害不锁死破防条，且高界域 Boss 血量拉开档次', () => {
    const { engine } = createBalanceTestEnv();
    engine.startNewRun('chapter1', 'land');
    engine.waveNumber = 6;
    engine.spawnCooldown = 999;
    (engine as unknown as { spawnBoss: (s: number) => void }).spawnBoss(1);

    const landHp = engine.boss.maxHp;
    const heavenDef = getBossDefForEncounter('heaven', 6, 'chapter1');
    expect(heavenDef.baseHpMult).toBeGreaterThanOrEqual(2.4);
    expect(landHp).toBe(BOSS_CONFIG.baseHp);

    // Homing needle secondary hits apply reduced staggerScale (0.2x) instead of full 16 stagger
    engine.boss.stagger = 0;
    engine.needles.push({
      x: engine.boss.x,
      y: engine.boss.y,
      vx: 0,
      vy: 0,
      damage: 40,
      lifeFrames: 30,
    });
    (engine as unknown as { updateNeedles: () => void }).updateNeedles();
    expect(engine.boss.stagger).toBeCloseTo(16 * 0.2, 2);
  });
});
