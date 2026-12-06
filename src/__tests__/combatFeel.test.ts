import { describe, expect, it } from 'vitest';
import { SynthAudio } from '../audio/SynthAudio';
import { TUNING } from '../config/params';
import {
  COMBAT_FEEL_CONFIG,
  FEVER_GAINS,
  addFever,
  computeBurstHitStop,
  computeChainPopImpact,
  computeFeverRecoveryFrames,
  consumeChargeCarryover,
  consumeCycleGraze,
  createCombatFeelState,
  evaluateBulletGraze,
  evaluateDashGraze,
  evaluateJustParry,
  getCombatFeelMultipliers,
  getFeverRatio,
  isCloseParryBullet,
  isInsideManualSweetSpot,
  nextCascadeIndex,
  onFeverKill,
  onFeverPlayerHit,
  resetCascadeKills,
  resetCombatFeel,
  shouldSnapDragLiftRelease,
  stepCombatFeel,
} from '../game/combatFeel';
import type {
  AudioContextLike,
  AudioParamLike,
  GainLike,
  OscillatorLike,
  PlatformAdapter,
  PlatformCanvas,
} from '../platform/types';

interface RecordedOsc {
  type: OscillatorType;
  startFreq: number;
  stoppedAt: number[];
  disconnected: boolean;
  triggerEnd: () => void;
}

function createAudioTestHarness() {
  let nowMs = 1000;
  const createdOscs: RecordedOsc[] = [];

  const makeParam = (initial: number, onSet?: (v: number) => void): AudioParamLike => ({
    value: initial,
    setValueAtTime(v: number) {
      this.value = v;
      onSet?.(v);
    },
    linearRampToValueAtTime(v: number) {
      this.value = v;
    },
    exponentialRampToValueAtTime(v: number) {
      this.value = v;
    },
  });

  const audioCtx: AudioContextLike = {
    currentTime: 1,
    state: 'running',
    destination: { connect() {} },
    createOscillator(): OscillatorLike {
      const rec: RecordedOsc = {
        type: 'sine',
        startFreq: 0,
        stoppedAt: [],
        disconnected: false,
        triggerEnd: () => {
          osc.onended?.();
        },
      };
      const osc: OscillatorLike = {
        type: 'sine',
        frequency: makeParam(440, (v) => {
          if (rec.startFreq === 0) rec.startFreq = v;
        }),
        onended: null,
        connect() {},
        disconnect() {
          rec.disconnected = true;
        },
        start() {
          rec.type = osc.type;
        },
        stop(when = 0) {
          rec.stoppedAt.push(when);
        },
      };
      createdOscs.push(rec);
      return osc;
    },
    createGain(): GainLike {
      return {
        gain: makeParam(1),
        connect() {},
        disconnect() {},
      };
    },
  };

  const stubCanvas: PlatformCanvas = {
    width: 390,
    height: 844,
    getContext: () => null,
  };

  const adapter: PlatformAdapter = {
    kind: 'headless',
    debugEnabled: false,
    getViewport: () => ({
      width: 390,
      height: 844,
      dpr: 1,
      safeTop: 0,
      safeBottom: 0,
      capsuleLeft: 300,
      capsuleBottom: 40,
    }),
    getMainCanvas: () => stubCanvas,
    onResize() {},
    onPointer() {},
    storageGet: () => null,
    storageSet() {},
    createAudioContext: () => audioCtx,
    vibrate() {},
    showRewardedAd: async () => false,
    shareScore() {},
    uploadScore() {},
    postOpenData() {},
    getSharedCanvas: () => stubCanvas,
    onLifecycle() {},
    requestFrame: () => 0,
    cancelFrame() {},
    now: () => nowMs,
    getToast: () => null,
  };

  return {
    adapter,
    createdOscs,
    advanceMs(delta: number) {
      nowMs += delta;
    },
  };
}

describe('combatFeel pure module', () => {
  it('P1 擦弹蓄灵：判定区间、防重复、5F音效节流、蓄力封顶与每10次里程碑', () => {
    const state = createCombatFeelState();
    const pr = TUNING.playerRadius; // 13
    // hitR = 5 + 13 - 3 = 15; outerR = 15 + 24 = 39
    expect(evaluateBulletGraze(state, { x: 10, y: 0, radius: 5 }, 0, 0, pr, 0.5, 0.82)).toBeNull();
    expect(evaluateBulletGraze(state, { x: 40, y: 0, radius: 5 }, 0, 0, pr, 0.5, 0.82)).toBeNull();

    // Valid graze inside band [15, 39]
    const b1 = { x: 25, y: 0, radius: 5 };
    const r1 = evaluateBulletGraze(state, b1, 0, 0, pr, 0.5, 0.82);
    expect(r1).not.toBeNull();
    expect(r1!.streak).toBe(1);
    expect(r1!.scoreGain).toBe(15);
    expect(r1!.nextChargeRatio).toBeCloseTo(0.58, 5);
    expect(r1!.playCue).toBe(true);
    expect(r1!.haptic).toBe(false);
    expect(r1!.midX).toBe(12.5);
    expect(state.feverGauge).toBe(COMBAT_FEEL_CONFIG.grazeFeverGain);
    expect(state.grazedThisCycle).toBe(true);

    // Same bullet cannot graze twice
    expect(evaluateBulletGraze(state, b1, 0, 0, pr, 0.58, 0.82)).toBeNull();

    // Charge below sweetThreshold clamps cleanly TO sweetThreshold (never skips past sweet)
    const rCapLow = evaluateBulletGraze(state, { x: 24, y: 0, radius: 5 }, 0, 0, pr, 0.79, 0.82);
    expect(rCapLow!.nextChargeRatio).toBeCloseTo(0.82, 5);
    expect(rCapLow!.playCue).toBe(false); // throttled within 5F

    // Inside sweet spot clamps at 0.99 (preserves manual timing before 1.0 auto-burst)
    const rCapSweet = evaluateBulletGraze(state, { x: 24, y: 0, radius: 5 }, 0, 0, pr, 0.95, 0.82);
    expect(rCapSweet!.nextChargeRatio).toBeCloseTo(0.99, 5);
    expect(rCapSweet!.haptic).toBe(true); // 3rd graze haptic

    // After 5 ticks throttle clears
    for (let i = 0; i < 5; i++) stepCombatFeel(state, 1 / 60, false);
    const rAfterThrottle = evaluateBulletGraze(
      state,
      { x: 22, y: 0, radius: 5 },
      0,
      0,
      pr,
      0.4,
      0.82,
      false, // not charging -> no charge jump
    );
    expect(rAfterThrottle!.playCue).toBe(true);
    expect(rAfterThrottle!.nextChargeRatio).toBe(0.4);

    // Reach 10th graze -> +1 raw stone + 0.8s +15% speed spark
    let r10 = null;
    for (let i = state.grazeStreak; i < 10; i++) {
      r10 = evaluateBulletGraze(state, { x: 26, y: 0, radius: 5 }, 0, 0, pr, 0.2, 0.82);
    }
    expect(r10!.streak).toBe(10);
    expect(r10!.bonusStones).toBe(1);
    expect(r10!.speedSparkTriggered).toBe(true);
    expect(getCombatFeelMultipliers(state).moveSpeedBonus).toBeCloseTo(0.15, 5);

    // Cycle consume clears flag
    expect(consumeCycleGraze(state)).toBe(true);
    expect(consumeCycleGraze(state)).toBe(false);

    // Streak decays after 2.8s without graze
    stepCombatFeel(state, 2.85, false);
    expect(state.grazeStreak).toBe(0);
    expect(state.grazeSpeedTimerSec).toBe(0);
  });

  it('P1 奔雷精冲刺擦弹：仅冲刺帧生效，结束冲刺自动重置可再次擦弹', () => {
    const state = createCombatFeelState();
    const bolt = { x: 38, y: 0, radius: 13, dashingFrames: 0 };
    expect(evaluateDashGraze(state, bolt, 0, 0, 13, 0.3, 0.82)).toBeNull();

    // contactR = 13 + 13 - 2 = 24; outerR = 24 + 28 = 52
    bolt.dashingFrames = 12;
    const hit1 = evaluateDashGraze(state, bolt, 0, 0, 13, 0.3, 0.82);
    expect(hit1).not.toBeNull();
    expect(evaluateDashGraze(state, bolt, 0, 0, 13, 0.38, 0.82)).toBeNull();

    // Dash ends -> resets dashGrazed
    bolt.dashingFrames = 0;
    expect(evaluateDashGraze(state, bolt, 0, 0, 13, 0.38, 0.82)).toBeNull();

    // Next dash can graze again
    bolt.dashingFrames = 10;
    const hit2 = evaluateDashGraze(state, bolt, 0, 0, 13, 0.38, 0.82);
    expect(hit2!.streak).toBe(2);
  });

  it('P2 剑意狂潮：安全区暂停衰减、点燃、击杀延长封顶、受击扣减（护盾不扣）与结束清弹波', () => {
    const state = createCombatFeelState();
    expect(addFever(state, 60)).toBe(false);
    expect(getFeverRatio(state)).toBeCloseTo(0.6, 5);

    // Inside safe zone: grace & gauge NEVER decay
    stepCombatFeel(state, 5.0, true);
    expect(state.feverGauge).toBe(60);
    expect(state.feverIdleGraceSec).toBeCloseTo(COMBAT_FEEL_CONFIG.feverDecayGraceSec, 5);

    // Outside safe zone: 2.6s grace first, then 4.5/s decay
    stepCombatFeel(state, 2.6, false);
    expect(state.feverGauge).toBe(60);
    stepCombatFeel(state, 2.0, false);
    expect(state.feverGauge).toBeCloseTo(51, 5);

    // Shield absorb loses 0
    onFeverPlayerHit(state, true);
    expect(state.feverGauge).toBeCloseTo(51, 5);

    // HP hit loses 25 gauge & clears graze streak
    state.grazeStreak = 7;
    onFeverPlayerHit(state, false);
    expect(state.feverGauge).toBeCloseTo(26, 5);
    expect(state.grazeStreak).toBe(0);

    // Chain kill gains more than normal kill
    onFeverKill(state, 0);
    expect(state.feverGauge).toBeCloseTo(26 + FEVER_GAINS.kill, 5);
    onFeverKill(state, 2);
    expect(state.feverGauge).toBeCloseTo(26 + 4 + (6 + 3), 5);

    // Boss break + extra ignites Fever
    expect(addFever(state, FEVER_GAINS.bossBreak)).toBe(false); // 84
    expect(addFever(state, 20)).toBe(true); // >=100 -> ignite!
    expect(state.feverActive).toBe(true);
    expect(state.feverTimerSec).toBeCloseTo(5.5, 5);
    expect(state.feverCount).toBe(1);

    // Verify exact overdrive multipliers & recovery floor
    const m = getCombatFeelMultipliers(state);
    expect(m.chargeSpeedBonus).toBeCloseTo(0.45, 5);
    expect(m.ringRadiusBonus).toBeCloseTo(0.18, 5);
    expect(m.damageBonus).toBeCloseTo(0.3, 5);
    expect(m.magnetMult).toBeCloseTo(2.0, 5);
    expect(m.autoGolden).toBe(true);
    expect(computeFeverRecoveryFrames(TUNING.midRecoveryFrames, true)).toBe(7);
    expect(computeFeverRecoveryFrames(5, true)).toBe(4);
    expect(computeFeverRecoveryFrames(9, false)).toBe(9);

    // Kills extend active Fever capped strictly at +2.5s
    for (let i = 0; i < 30; i++) onFeverKill(state, 1);
    expect(state.feverExtendedSec).toBeCloseTo(2.5, 5);
    expect(state.feverTimerSec).toBeCloseTo(8.0, 5);

    // HP hit during active Fever removes 1.0s; shield removes 0
    onFeverPlayerHit(state, true);
    expect(state.feverTimerSec).toBeCloseTo(8.0, 5);
    onFeverPlayerHit(state, false);
    expect(state.feverTimerSec).toBeCloseTo(7.0, 5);

    // Running out sets feverEndedShockwave for exactly one tick
    const ended = stepCombatFeel(state, 7.1, false);
    expect(ended).toBe(true);
    expect(state.feverEndedShockwave).toBe(true);
    expect(state.feverActive).toBe(false);
    expect(state.feverGauge).toBe(0);

    const nextTick = stepCombatFeel(state, 1 / 60, false);
    expect(nextTick).toBe(false);
    expect(state.feverEndedShockwave).toBe(false);

    resetCombatFeel(state);
    expect(state.feverCount).toBe(0);
  });

  it('P3 打击感与连爆阶梯：严格守住 engine.test.ts:203 单敌金爆精确顿帧不变量', () => {
    // Exact invariant: killedCount < 3 && erasedBullets < 6 MUST return exact baseFrames
    expect(computeBurstHitStop(TUNING.hitStopGolden, 0, 0)).toBe(TUNING.hitStopGolden);
    expect(computeBurstHitStop(TUNING.hitStopGolden, 1, 0)).toBe(TUNING.hitStopGolden);
    expect(computeBurstHitStop(TUNING.hitStopGolden, 2, 5)).toBe(TUNING.hitStopGolden);
    expect(computeBurstHitStop(TUNING.hitStopMid, 2, 5)).toBe(TUNING.hitStopMid);

    // Threshold +1F / +2F and capped at 8F (< Boss Break 9F)
    expect(computeBurstHitStop(TUNING.hitStopGolden, 3, 0)).toBe(6);
    expect(computeBurstHitStop(TUNING.hitStopGolden, 0, 6)).toBe(6);
    expect(computeBurstHitStop(TUNING.hitStopGolden, 6, 0)).toBe(7);
    expect(computeBurstHitStop(TUNING.hitStopGolden, 0, 10)).toBe(7);
    expect(computeBurstHitStop(7, 10, 12)).toBe(8);
    expect(computeBurstHitStop(TUNING.hitStopBossBreak, 10, 12)).toBe(TUNING.hitStopBossBreak);

    // Cascade index counter
    const state = createCombatFeelState();
    expect(nextCascadeIndex(state)).toBe(0);
    expect(nextCascadeIndex(state)).toBe(1);
    expect(nextCascadeIndex(state)).toBe(2);
    resetCascadeKills(state);
    expect(nextCascadeIndex(state)).toBe(0);

    // Chain pop impact milestones
    expect(computeChainPopImpact(2)).toBeNull();
    expect(computeChainPopImpact(3)).toEqual({ shakeMag: 6.3, hitStopFrames: 0, haptic: null });
    expect(computeChainPopImpact(4)).toEqual({ shakeMag: 7.4, hitStopFrames: 1, haptic: 'light' });
    expect(computeChainPopImpact(8)).toEqual({ shakeMag: 11, hitStopFrames: 2, haptic: 'heavy' });
    expect(computeChainPopImpact(12)).toEqual({ shakeMag: 11, hitStopFrames: 2, haptic: 'heavy' });
  });

  it('P4 刹那破弹与单指拖抬临界快释：冷却、反制飞剑、破弹化刃加成与防误触', () => {
    const state = createCombatFeelState();
    const pr = 13; // parry range = 13 + 38 = 51
    expect(isCloseParryBullet(51, 0, 0, 0, pr)).toBe(true);
    expect(isCloseParryBullet(52, 0, 0, 0, pr)).toBe(false);

    // Auto-burst never triggers parry
    expect(
      evaluateJustParry(state, {
        autoTriggered: true,
        closeErasedCount: 3,
        baseRecoveryFrames: 9,
        baseBlastDamage: 20,
        hasBulletNeedle: false,
      }),
    ).toBeNull();

    // 0 close bullets never triggers parry (preserves engine.test.ts:138 recovery exactness)
    expect(
      evaluateJustParry(state, {
        autoTriggered: false,
        closeErasedCount: 0,
        baseRecoveryFrames: 9,
        baseBlastDamage: 20,
        hasBulletNeedle: false,
      }),
    ).toBeNull();

    // Valid manual Just-Parry on 5 close bullets -> caps at 4 reflected, +24 Fever
    const p1 = evaluateJustParry(state, {
      autoTriggered: false,
      closeErasedCount: 5,
      baseRecoveryFrames: 9,
      baseBlastDamage: 20,
      hasBulletNeedle: false,
    });
    expect(p1).not.toBeNull();
    expect(p1!.reflectCount).toBe(4);
    expect(p1!.needleDamage).toBe(Math.round(20 * 0.65));
    expect(p1!.recoveryFrames).toBe(4);
    expect(p1!.chargeCarryover).toBeCloseTo(0.3, 5);
    expect(p1!.invulnFrames).toBe(21);
    expect(p1!.hitStopFrames).toBe(4);
    expect(p1!.bossStaggerScale).toBe(0.25);
    expect(p1!.feverGain).toBe(24);
    expect(state.feverGauge).toBe(24);
    expect(consumeChargeCarryover(state)).toBeCloseTo(0.3, 5);
    expect(consumeChargeCarryover(state)).toBeCloseTo(0.04, 5);

    // Blocked during 1.5s cooldown
    expect(
      evaluateJustParry(state, {
        autoTriggered: false,
        closeErasedCount: 2,
        baseRecoveryFrames: 9,
        baseBlastDamage: 20,
        hasBulletNeedle: true,
      }),
    ).toBeNull();

    // Cooldown clears -> bullet_needle gives +35% needle damage bonus
    stepCombatFeel(state, 1.55, false);
    const p2 = evaluateJustParry(state, {
      autoTriggered: false,
      closeErasedCount: 2,
      baseRecoveryFrames: 9,
      baseBlastDamage: 20,
      hasBulletNeedle: true,
    });
    expect(p2!.reflectCount).toBe(2);
    expect(p2!.needleDamage).toBe(Math.round(20 * 0.65 * 1.35));
    expect(p2!.feverGain).toBe(16);

    // Smart drag-lift sweet-spot snap (+0.02 coyote grace)
    expect(isInsideManualSweetSpot(0.985, 0.82, 0.97)).toBe(true);
    expect(isInsideManualSweetSpot(0.995, 0.82, 0.97)).toBe(false);
    expect(
      shouldSnapDragLiftRelease({
        pointerDragAccum: 30,
        draggedFromButton: false,
        charging: true,
        chargeRatio: 0.9,
        sweetThreshold: 0.82,
        sweetSpotEnd: 0.97,
        targetsInRing: 1,
      }),
    ).toBe(true);
    // Reject drag-off button, empty air, short tap (<12 handled by legacy path), or outside sweet
    expect(
      shouldSnapDragLiftRelease({
        pointerDragAccum: 30,
        draggedFromButton: true,
        charging: true,
        chargeRatio: 0.9,
        sweetThreshold: 0.82,
        sweetSpotEnd: 0.97,
        targetsInRing: 2,
      }),
    ).toBe(false);
    expect(
      shouldSnapDragLiftRelease({
        pointerDragAccum: 30,
        draggedFromButton: false,
        charging: true,
        chargeRatio: 0.9,
        sweetThreshold: 0.82,
        sweetSpotEnd: 0.97,
        targetsInRing: 0,
      }),
    ).toBe(false);
    expect(
      shouldSnapDragLiftRelease({
        pointerDragAccum: 30,
        draggedFromButton: false,
        charging: true,
        chargeRatio: 0.5,
        sweetThreshold: 0.82,
        sweetSpotEnd: 0.97,
        targetsInRing: 3,
      }),
    ).toBe(false);
  });
});

describe('SynthAudio P3 priority & harmonic upgrades', () => {
  it('4级声部优先级：P3 软上限10、P0/P1/P2 可抢占最旧 P3 且总声部 <= 16', () => {
    const { adapter, createdOscs, advanceMs } = createAudioTestHarness();
    const audio = new SynthAudio(adapter, false);

    // Flood 14 P3 charge ticks (without calling onended so voices stay active)
    for (let i = 0; i < 14; i++) {
      advanceMs(150);
      audio.playChargeStep(i / 14);
    }
    expect(audio.getActiveVoiceCount()).toBe(10); // P3 soft cap = 10
    expect(createdOscs.length).toBe(10);

    // P1 golden burst (4 voices) STILL succeeds up to 16 cap!
    audio.playBurstGolden();
    expect(createdOscs.length).toBe(14);
    expect(audio.getActiveVoiceCount()).toBe(14);

    // P0 player hit (2 voices) lands at 16
    audio.playPlayerHit();
    expect(createdOscs.length).toBe(16);
    expect(audio.getActiveVoiceCount()).toBe(16);

    // Another P0 boss break (2 voices) preempts the 2 oldest P3 voices rather than dropping!
    audio.playBossBreak();
    expect(createdOscs.length).toBe(18);
    expect(audio.getActiveVoiceCount()).toBe(16);
    expect(createdOscs[0].disconnected).toBe(true);
    expect(createdOscs[1].disconnected).toBe(true);
    expect(createdOscs[0].stoppedAt.length).toBeGreaterThanOrEqual(2);

    // P2 mid burst at >=12 preempts oldest remaining P3 voice
    const beforeP2 = createdOscs.length;
    audio.playBurstMid();
    expect(createdOscs.length).toBe(beforeP2 + 2);
    expect(audio.getActiveVoiceCount()).toBe(16);
  });

  it('15音五声音阶连爆和声、递增拾取/消弹、擦弹音效与刹那破弹音效', () => {
    const { adapter, createdOscs, advanceMs } = createAudioTestHarness();
    const ducks: number[] = [];
    const audio = new SynthAudio(adapter, false);
    audio.onSfxTrigger = (ms) => ducks.push(ms);

    const flushAll = () => {
      for (const o of createdOscs) o.triggerEnd();
    };

    // Chain depth 0 -> 2 oscs, depth 5 -> 3 oscs (adds 5th), depth 10 -> 4 oscs (adds octave)
    advanceMs(100);
    audio.playChainPop(0);
    expect(createdOscs.length).toBe(2);
    const root0 = createdOscs[0].startFreq;

    flushAll();
    advanceMs(100);
    const before5 = createdOscs.length;
    audio.playChainPop(5);
    expect(createdOscs.length - before5).toBe(3);
    expect(createdOscs[before5].startFreq).toBeGreaterThan(root0);

    flushAll();
    advanceMs(100);
    const before10 = createdOscs.length;
    audio.playChainPop(10);
    expect(createdOscs.length - before10).toBe(4);
    expect(createdOscs[before10].startFreq).toBeGreaterThan(createdOscs[before5].startFreq);

    // Reaching index 14 (A6 = 1760Hz) climbs past old 10-note cap (880Hz)
    flushAll();
    advanceMs(100);
    const before14 = createdOscs.length;
    audio.playChainPop(14);
    expect(createdOscs[before14].startFreq).toBeCloseTo(1760, 1);

    // Ascending XP pickup within 450ms streak window
    flushAll();
    advanceMs(600);
    const xpStart = createdOscs.length;
    audio.playXpPickup();
    advanceMs(80);
    audio.playXpPickup();
    advanceMs(80);
    audio.playXpPickup(6);
    expect(createdOscs[xpStart + 1].startFreq).toBeGreaterThan(createdOscs[xpStart].startFreq);
    expect(createdOscs[xpStart + 2].startFreq).toBeGreaterThan(createdOscs[xpStart + 1].startFreq);

    // Ascending bullet erase
    flushAll();
    advanceMs(600);
    const erStart = createdOscs.length;
    audio.playBulletErase();
    advanceMs(60);
    audio.playBulletErase();
    advanceMs(60);
    audio.playBulletErase(6);
    expect(createdOscs[erStart + 1].startFreq).toBeGreaterThan(createdOscs[erStart].startFreq);
    expect(createdOscs[erStart + 2].startFreq).toBeGreaterThan(createdOscs[erStart + 1].startFreq);

    // Graze tick ascends & adds shimmer on 5th streak
    flushAll();
    advanceMs(100);
    const gStart = createdOscs.length;
    audio.playGrazeTick(1);
    advanceMs(60);
    audio.playGrazeTick(5);
    expect(createdOscs.length - gStart).toBe(3); // 1 + 2 oscs
    expect(createdOscs[gStart + 1].startFreq).toBeGreaterThan(createdOscs[gStart].startFreq);

    // Just-Parry triggers ducking + 3 metallic P1 voices
    flushAll();
    const pStart = createdOscs.length;
    audio.playJustParry();
    expect(createdOscs.length - pStart).toBe(3);
    expect(ducks[ducks.length - 1]).toBe(260);
  });
});
