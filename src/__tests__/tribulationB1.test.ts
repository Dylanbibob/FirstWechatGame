import { describe, expect, it } from 'vitest';
import { TRIBULATION_CONFIG } from '../config/evolution';
import { FIXED_DT } from '../config/params';
import {
  computeHeartDemonMaxHp,
  createTribulationTrial,
  damageHeartDemon,
  evaluateTribulationGrade,
  recordTribulationPlayerHit,
  tickTribulationTrial,
  type TribulationPlayerContext,
} from '../game/tribulation';

function makePlayer(overrides?: Partial<TribulationPlayerContext>): TribulationPlayerContext {
  return {
    x: 400,
    y: 400,
    radius: 13,
    hp: 4,
    maxHp: 4,
    shield: 0,
    invulnFrames: 0,
    worldWidth: 1120,
    worldHeight: 1120,
    worldPadding: 18,
    ...overrides,
  };
}

describe('Deterministic Tribulation Scheme B1', () => {
  it('configures Scheme B1 parameters in TRIBULATION_CONFIG', () => {
    expect(TRIBULATION_CONFIG.durationSec).toBe(18);
    expect(TRIBULATION_CONFIG.warnFrames).toBe(54);
    expect(TRIBULATION_CONFIG.volleyCounts).toEqual([3, 4, 5]);
    expect(TRIBULATION_CONFIG.altarActivateSec).toBe(0.6);
    expect(TRIBULATION_CONFIG.retryCooldownSec).toBe(10);
    expect(TRIBULATION_CONFIG.perfectMaxSec).toBe(10);
    expect(TRIBULATION_CONFIG.heartDemonBaseHp).toBeGreaterThan(0);
    expect(TRIBULATION_CONFIG.heartDemonHpPerStage).toBeGreaterThan(0);
    expect(TRIBULATION_CONFIG.heartDemonHpPerWave).toBeGreaterThan(0);
    expect(TRIBULATION_CONFIG.heartDemonSpeed).toBeGreaterThan(0);
    expect(TRIBULATION_CONFIG.heartDemonRadius).toBeGreaterThan(0);
  });

  it('activates trial after 0.6s altar hold and spawns Heart-Demon Elite mirroring hero/stage', () => {
    const trial = createTribulationTrial({
      targetStage: 3,
      currentStage: 2,
      heroId: 'matela',
      wave: 4,
      altarX: 400,
      altarY: 400,
    });

    expect(trial.mode).toBe('altar_wait');
    expect(trial.active).toBe(false);
    expect(trial.heartDemon).toBeNull();

    // Stand outside altar -> no activation
    const outsidePlayer = makePlayer({ x: 650, y: 400 });
    tickTribulationTrial(trial, outsidePlayer, 0.5);
    expect(trial.altarHoldSec).toBe(0);
    expect(trial.active).toBe(false);

    // Stand inside altar for 0.3s, then leave -> hold decays
    const insidePlayer = makePlayer({ x: 410, y: 405 });
    tickTribulationTrial(trial, insidePlayer, 0.3);
    expect(trial.altarHoldSec).toBeCloseTo(0.3, 4);
    tickTribulationTrial(trial, outsidePlayer, 0.15);
    expect(trial.altarHoldSec).toBeLessThan(0.3);

    // Hold full 0.6s inside altar -> trial activates deterministically
    trial.altarHoldSec = 0;
    let started = false;
    for (let i = 0; i < 36; i++) {
      const ev = tickTribulationTrial(trial, insidePlayer, FIXED_DT);
      if (ev.trialStarted) started = true;
    }

    expect(started).toBe(true);
    expect(trial.mode).toBe('active');
    expect(trial.active).toBe(true);
    expect(trial.heartDemon).not.toBeNull();

    const demon = trial.heartDemon!;
    expect(demon.name).toBe('心魔化身');
    expect(demon.heroId).toBe('matela');
    expect(demon.stage).toBe(2);
    expect(demon.auraStyle).toBe('purple_flame');
    expect(demon.auraColor).toBe(TRIBULATION_CONFIG.heartDemonAuraColor);
    expect(demon.hp).toBe(computeHeartDemonMaxHp(3, 4));
    expect(demon.maxHp).toBe(demon.hp);
  });

  it('spawns 3 escalating lightning volleys (3 / 4 / 5) with 54F warn telegraph and detects player hit', () => {
    const trial = createTribulationTrial({
      targetStage: 2,
      heroId: 'cultivator',
      wave: 2,
      altarX: 400,
      altarY: 400,
      startMode: 'active',
    });

    // Place player far away from altar first to count volley sizes cleanly
    const safePlayer = makePlayer({ x: 980, y: 980 });
    const spawnedCounts: number[] = [];
    let firstVolleyWarn = 0;

    // Step across 13s at 60Hz -> all 3 volleys must spawn (at 1.2s, 5.8s, 10.6s)
    for (let f = 0; f < 13 * 60; f++) {
      const ev = tickTribulationTrial(trial, safePlayer, FIXED_DT, () => 0.5);
      if (ev.volleysSpawned.length > 0) {
        spawnedCounts.push(ev.strikesSpawned.length);
        if (firstVolleyWarn === 0) {
          firstVolleyWarn = ev.strikesSpawned[0].warnFrames;
        }
      }
    }

    expect(firstVolleyWarn).toBe(54);
    expect(spawnedCounts).toEqual([3, 4, 5]);

    // Verify lightning strike hit detection when player stands inside strike radius on detonation
    const hitTrial = createTribulationTrial({
      targetStage: 2,
      heroId: 'cultivator',
      wave: 2,
      altarX: 400,
      altarY: 400,
      startMode: 'active',
    });
    const player = makePlayer({ x: 400, y: 400 });
    let hitDetected = false;
    for (let f = 0; f < 180; f++) {
      const ev = tickTribulationTrial(hitTrial, player, FIXED_DT, () => 0.2);
      if (ev.strikesSpawned.length > 0) {
        // Move player directly onto the first spawned strike center
        player.x = ev.strikesSpawned[0].x;
        player.y = ev.strikesSpawned[0].y;
      }
      if (ev.playerHitByLightning) {
        hitDetected = true;
        break;
      }
    }

    expect(hitDetected).toBe(true);
    expect(hitTrial.hitsTaken).toBeGreaterThanOrEqual(1);
  });

  it('runs Heart-Demon telegraph & dark-qi volley, and interrupts telegraph on golden burst', () => {
    const trial = createTribulationTrial({
      targetStage: 2,
      heroId: 'facai',
      wave: 3,
      altarX: 400,
      altarY: 400,
      startMode: 'active',
    });
    const player = makePlayer({ x: 250, y: 400 });

    let sawTelegraphStart = false;
    let sawChargeRise = false;
    let sawAttack = false;
    let bulletCount = 0;

    for (let f = 0; f < 180; f++) {
      const ev = tickTribulationTrial(trial, player, FIXED_DT, () => 0.5);
      if (ev.heartDemonTelegraphStarted) sawTelegraphStart = true;
      if (trial.heartDemon && trial.heartDemon.telegraphFrames > 0 && trial.heartDemon.chargeRatio > 0) {
        sawChargeRise = true;
      }
      if (ev.heartDemonAttacked) {
        sawAttack = true;
        bulletCount += ev.demonBulletsSpawned.length;
        break;
      }
    }

    expect(sawTelegraphStart).toBe(true);
    expect(sawChargeRise).toBe(true);
    expect(sawAttack).toBe(true);
    expect(bulletCount).toBe(3);

    // Advance until next telegraph starts, then interrupt it with a golden burst
    let interrupting = false;
    for (let f = 0; f < 240; f++) {
      const ev = tickTribulationTrial(trial, player, FIXED_DT, () => 0.5);
      if (ev.heartDemonTelegraphStarted) {
        interrupting = true;
        break;
      }
    }
    expect(interrupting).toBe(true);
    expect(trial.heartDemon!.telegraphFrames).toBeGreaterThan(0);

    const dmgRes = damageHeartDemon(trial, 30, true);
    expect(dmgRes.hit).toBe(true);
    expect(dmgRes.interruptedTelegraph).toBe(true);
    expect(trial.heartDemon!.telegraphFrames).toBe(0);
    expect(trial.heartDemon!.chargeRatio).toBe(0);
  });

  it('guarantees 100% deterministic ascension graded into perfect / spirit / mortal tiers', () => {
    // 1) Perfect: hitsTaken === 0 && elapsedSec < 10
    const perfectTrial = createTribulationTrial({
      targetStage: 2,
      heroId: 'cultivator',
      wave: 2,
      altarX: 400,
      altarY: 400,
      startMode: 'active',
    });
    perfectTrial.elapsedSec = 7.4;
    perfectTrial.hitsTaken = 0;

    const perfectRes = damageHeartDemon(perfectTrial, perfectTrial.heartDemon!.hp, true);
    expect(perfectRes.defeated).toBe(true);
    expect(perfectRes.reward).toEqual({
      grade: 'perfect',
      label: '完美渡劫',
      targetStage: 2,
      elapsedSec: 7.4,
      hitsTaken: 0,
      clearAllBullets: true,
      healHp: 1,
      grantShield: 1,
      bonusSkillDrafts: 1,
      bonusStones: 35,
      invulnFrames: 90,
    });
    expect(perfectTrial.completed).toBe(true);
    expect(perfectTrial.active).toBe(false);

    // 2a) Spirit via 1 hit taken
    const spiritTrial1 = createTribulationTrial({
      targetStage: 3,
      heroId: 'teyoupu',
      wave: 4,
      altarX: 400,
      altarY: 400,
      startMode: 'active',
    });
    spiritTrial1.elapsedSec = 8.0;
    recordTribulationPlayerHit(spiritTrial1);
    const spiritRes1 = damageHeartDemon(spiritTrial1, spiritTrial1.heartDemon!.hp, false);
    expect(spiritRes1.defeated).toBe(true);
    expect(spiritRes1.reward?.grade).toBe('spirit');
    expect(spiritRes1.reward?.label).toBe('灵阶渡劫');
    expect(spiritRes1.reward?.grantShield).toBe(1);
    expect(spiritRes1.reward?.bonusStones).toBe(20);
    expect(spiritRes1.reward?.clearAllBullets).toBe(false);
    expect(spiritRes1.reward?.healHp).toBe(0);
    expect(spiritRes1.reward?.bonusSkillDrafts).toBe(0);

    // 2b) Spirit via 0 hits taken but >= 10s
    expect(evaluateTribulationGrade(0, 10)).toBe('spirit');
    expect(evaluateTribulationGrade(0, 14.5)).toBe('spirit');

    // 3) Mortal via 2+ hits taken within 18s (still 100% deterministic ascension!)
    const mortalTrial = createTribulationTrial({
      targetStage: 4,
      heroId: 'manong',
      wave: 6,
      altarX: 400,
      altarY: 400,
      startMode: 'active',
    });
    mortalTrial.elapsedSec = 15.2;
    recordTribulationPlayerHit(mortalTrial);
    recordTribulationPlayerHit(mortalTrial);
    const mortalRes = damageHeartDemon(mortalTrial, mortalTrial.heartDemon!.hp, false);
    expect(mortalRes.defeated).toBe(true);
    expect(mortalRes.reward).toEqual({
      grade: 'mortal',
      label: '凡阶渡劫',
      targetStage: 4,
      elapsedSec: 15.2,
      hitsTaken: 2,
      clearAllBullets: false,
      healHp: 0,
      grantShield: 0,
      bonusSkillDrafts: 0,
      bonusStones: 0,
      invulnFrames: 90,
    });
  });

  it('applies non-lethal recoil (never kills player) + 10s retryCooldown on 18s timeout and resets cleanly', () => {
    const trial = createTribulationTrial({
      targetStage: 2,
      heroId: 'kapibula',
      wave: 2,
      altarX: 400,
      altarY: 400,
      startMode: 'active',
    });

    // Player at 1 HP and 0 shield -> MUST survive recoil with hpAfter === 1!
    const lowHpPlayer = makePlayer({ x: 960, y: 960, hp: 1, shield: 0 });
    const timeoutEvents = tickTribulationTrial(trial, lowHpPlayer, 18.0, () => 0.5);

    expect(timeoutEvents.timedOut).toBe(true);
    expect(trial.timedOut).toBe(true);
    expect(trial.completed).toBe(false);
    expect(trial.active).toBe(false);
    expect(trial.mode).toBe('cooldown');
    expect(trial.retryCooldownSec).toBe(10);
    expect(trial.heartDemon).toBeNull();
    expect(timeoutEvents.recoilResult).not.toBeNull();
    expect(timeoutEvents.recoilResult!.hpAfter).toBe(1);
    expect(timeoutEvents.recoilResult!.shieldAfter).toBe(0);
    expect(timeoutEvents.recoilResult!.retryCooldownSec).toBe(10);

    // Advance 10s cooldown -> returns to altar_wait for retry
    const cooldownEv = tickTribulationTrial(trial, lowHpPlayer, 10.0, () => 0.5);
    expect(cooldownEv.cooldownExpired).toBe(true);
    expect(trial.mode).toBe('altar_wait');
    expect(trial.retryCooldownSec).toBe(0);
    expect(trial.timedOut).toBe(false);

    // Also verify recoil with hp=3, shield=0 -> reduces to hp=2
    const trial2 = createTribulationTrial({
      targetStage: 2,
      heroId: 'cultivator',
      wave: 2,
      altarX: 400,
      altarY: 400,
      startMode: 'active',
    });
    const healthyPlayer = makePlayer({ x: 960, y: 960, hp: 3, shield: 0 });
    const ev2 = tickTribulationTrial(trial2, healthyPlayer, 18.0, () => 0.5);
    expect(ev2.recoilResult!.hpAfter).toBe(2);
    expect(ev2.recoilResult!.shieldAfter).toBe(0);
  });
});
