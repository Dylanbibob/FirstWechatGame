import { describe, expect, it } from 'vitest';
import {
  AWAKENING_DEFS,
  AWAKENING_MAP,
  AWAKENING_TUNING,
  computeActiveAwakenings,
  getNewlyUnlockedAwakenings,
  getPartnerAwakeningHint,
  type AwakeningId,
} from '../config/awakenings';
import { ENDLESS_BOSS_ORDER, BOSS_MAP } from '../config/bosses';
import { COMPLIANCE_FORBIDDEN_STRINGS } from '../config/compliance';
import { SKILL_DEFS, SKILL_MAP, type SkillId } from '../config/skills';
import {
  ELITE_AFFIX_META,
  ELITE_STAT_CONFIG,
  KEG_EXPLOSION_CONFIG,
  RUSH_CONCURRENT_HEADROOM,
  RUSH_WARNING_SEC,
  TREASURE_IMP_REWARD,
  createEncounterState,
  getEndlessBiomeWeights,
  resetWaveEncounterState,
  stepWaveEncounters,
  type EncounterStepContext,
} from '../game/encounterDirector';

function makeEncounterCtx(
  overrides: Partial<EncounterStepContext> = {},
): EncounterStepContext {
  return {
    dt: 0.1,
    waveProgress: 0.1,
    isBossWave: false,
    inActiveTribulation: false,
    spawnCooldown: 1.0,
    enemyCount: 4,
    maxConcurrent: 20,
    activeKegCount: 0,
    activeImpCount: 0,
    playerX: 640,
    playerY: 780,
    worldWidth: 1280,
    worldHeight: 1560,
    worldPadding: 36,
    rand: () => 0.2,
    ...overrides,
  };
}

describe('P1 · 合道绝技 (Dual-Skill Awakenings)', () => {
  it('defines 8 strictly disjoint skill pairs without altering SKILL_DEFS (17)', () => {
    expect(SKILL_DEFS).toHaveLength(17);
    expect(AWAKENING_DEFS).toHaveLength(8);

    const seenSkills = new Set<SkillId>();
    for (const def of AWAKENING_DEFS) {
      expect(AWAKENING_MAP[def.id]).toBe(def);
      const [a, b] = def.skills;
      expect(a).not.toBe(b);
      expect(SKILL_MAP[a]).toBeDefined();
      expect(SKILL_MAP[b]).toBeDefined();
      expect(seenSkills.has(a)).toBe(false);
      expect(seenSkills.has(b)).toBe(false);
      seenSkills.add(a);
      seenSkills.add(b);

      const immortalCount =
        (SKILL_MAP[a].rarity === 'immortal' ? 1 : 0) +
        (SKILL_MAP[b].rarity === 'immortal' ? 1 : 0);
      // Zero immortal+immortal pairings
      expect(immortalCount).toBeLessThanOrEqual(1);
      expect(def.hasImmortalPartner).toBe(immortalCount === 1);
      expect(def.minCombinedRank).toBe(immortalCount === 1 ? 2 : 3);
    }
    expect(seenSkills.size).toBe(16);
  });

  it('keeps balanceV2.test.ts:431 single-rank immortal setup at 0 active awakenings', () => {
    const active = computeActiveAwakenings({
      myriad_swords: 1,
      heaven_thunder: 1,
      taiji_stasis: 1,
      dragon_stride: 1,
    });
    expect(active).toEqual([]);
  });

  it('evaluates non-immortal (>=3) and single-immortal (1+1) unlock thresholds & deltas', () => {
    // Only one partner owned at max rank must NOT unlock
    expect(computeActiveAwakenings({ sword_echo: 3 })).toEqual([]);
    // Both at rank 1 -> sum 2 < 3 for non-immortal pair -> NOT unlocked
    expect(computeActiveAwakenings({ sword_echo: 1, thunder_chain: 1 })).toEqual([]);
    // 2 + 1 = 3 -> unlocked!
    const after1 = computeActiveAwakenings({ sword_echo: 2, thunder_chain: 1 });
    expect(after1).toEqual(['thunder_sword_echo']);

    // Single-immortal pair unlocks at 1 + 1 = 2
    const delta = getNewlyUnlockedAwakenings(new Set<AwakeningId>(after1), {
      sword_echo: 2,
      thunder_chain: 1,
      golden_window: 1,
      myriad_swords: 1,
    });
    expect(delta.map((d) => d.id)).toEqual(['myriad_golden_window']);

    // Also accepts readonly array for prevActive and returns empty if unchanged
    expect(
      getNewlyUnlockedAwakenings(['thunder_sword_echo', 'myriad_golden_window'], {
        sword_echo: 2,
        thunder_chain: 1,
        golden_window: 1,
        myriad_swords: 1,
      }),
    ).toEqual([]);
  });

  it('produces accurate partner draft hints (progress vs instant unlock vs hidden)', () => {
    // Unpaired skill returns null
    expect(getPartnerAwakeningHint('taiji_stasis', { myriad_swords: 2 })).toBeNull();
    // Partner unowned returns null
    expect(getPartnerAwakeningHint('thunder_chain', {})).toBeNull();

    // Non-immortal partner at rank 1, candidate at 0 -> 2/3 progress badge
    const progressHint = getPartnerAwakeningHint('thunder_chain', { sword_echo: 1 });
    expect(progressHint).not.toBeNull();
    expect(progressHint!.awakening.id).toBe('thunder_sword_echo');
    expect(progressHint!.partnerId).toBe('sword_echo');
    expect(progressHint!.unlocksOnPick).toBe(false);
    expect(progressHint!.nextCombinedRank).toBe(2);
    expect(progressHint!.badgeText).toContain('2/3');

    // Non-immortal partner at rank 1, candidate at 1 -> picking hits 3/3 instant unlock!
    const instantHint = getPartnerAwakeningHint('thunder_chain', {
      sword_echo: 1,
      thunder_chain: 1,
    });
    expect(instantHint?.unlocksOnPick).toBe(true);
    expect(instantHint?.badgeText).toContain('即刻合道');

    // Immortal pair: partner at rank 1, candidate at 0 -> instant unlock at 1+1
    const immortalHint = getPartnerAwakeningHint('myriad_swords', { golden_window: 1 });
    expect(immortalHint?.unlocksOnPick).toBe(true);

    // Already active -> null (keeps draft cards clean)
    expect(
      getPartnerAwakeningHint('thunder_chain', { sword_echo: 2, thunder_chain: 1 }),
    ).toBeNull();
  });

  it('keeps Boss secondary staggerScale conservative (<= 0.20) and zero compliance-forbidden text', () => {
    expect(AWAKENING_TUNING.echoArcBossStaggerScale).toBeLessThanOrEqual(0.2);
    expect(AWAKENING_TUNING.vortexNeedleBossStaggerScale).toBeLessThanOrEqual(0.2);
    expect(AWAKENING_TUNING.decoyBlastBossStaggerScale).toBeLessThanOrEqual(0.2);
    expect(AWAKENING_TUNING.strideMiniBoltBossStaggerScale).toBeLessThanOrEqual(0.2);
    expect(AWAKENING_TUNING.dragonEchoBossStaggerScale).toBeLessThanOrEqual(0.2);

    const extraBlocked = ['赌', '连杀', '鬼'];
    for (const def of AWAKENING_DEFS) {
      const fields = [def.name, def.shortName, def.bannerText, def.desc];
      for (const text of fields) {
        for (const bad of [...COMPLIANCE_FORBIDDEN_STRINGS, ...extraBlocked]) {
          expect(text).not.toContain(bad);
        }
      }
    }
  });
});

describe('P2 · 劫潮奇变 (Wave Encounter Director)', () => {
  it('strictly no-ops on boss wave, active tribulation, or spawnCooldown > 10 sentinel', () => {
    const state = createEncounterState();
    resetWaveEncounterState(state, 5, 'land', 'chapter1', () => 0.1);

    const bossRes = stepWaveEncounters(
      state,
      makeEncounterCtx({ dt: 20, waveProgress: 0.6, isBossWave: true }),
    );
    expect(bossRes.spawns).toHaveLength(0);
    expect(bossRes.banner).toBeNull();

    const tribRes = stepWaveEncounters(
      state,
      makeEncounterCtx({ dt: 20, waveProgress: 0.6, inActiveTribulation: true }),
    );
    expect(tribRes.spawns).toHaveLength(0);
    expect(tribRes.banner).toBeNull();

    const sentinelRes = stepWaveEncounters(
      state,
      makeEncounterCtx({ dt: 20, waveProgress: 0.6, spawnCooldown: 999 }),
    );
    expect(sentinelRes.spawns).toHaveLength(0);
    expect(sentinelRes.banner).toBeNull();
    expect(state.rushWarned).toBe(false);
    expect(state.eliteSpawned).toBe(false);
    expect(state.impSpawnedThisWave).toBe(false);
  });

  it('spawns powder-keg on Wave 2+, skips Wave 1, enforces max 2 concurrent, and supports daily override', () => {
    const state = createEncounterState();
    resetWaveEncounterState(state, 1, 'land', 'chapter1');
    const w1 = stepWaveEncounters(state, makeEncounterCtx({ dt: 15, waveProgress: 0.2 }));
    expect(w1.spawns.some((s) => s.specialKind === 'keg')).toBe(false);

    resetWaveEncounterState(state, 2, 'land', 'chapter1');
    // Respects max 2 live kegs
    const capped = stepWaveEncounters(
      state,
      makeEncounterCtx({ dt: KEG_EXPLOSION_CONFIG.firstSpawnSec + 0.1, activeKegCount: 2 }),
    );
    expect(capped.spawns.some((s) => s.specialKind === 'keg')).toBe(false);

    // With room, spawns a keg
    const ok = stepWaveEncounters(state, makeEncounterCtx({ dt: 2.0, activeKegCount: 1 }));
    const keg = ok.spawns.find((s) => s.specialKind === 'keg');
    expect(keg).toBeDefined();
    expect(keg?.hpMult).toBe(KEG_EXPLOSION_CONFIG.hpMult);
    expect(keg?.speedMult).toBe(KEG_EXPLOSION_CONFIG.speedMult);

    // Daily decree override: kegIntervalMult=0.5 spawns in half the time, kegMaxConcurrent=4 lifts cap
    resetWaveEncounterState(state, 2, 'land', 'chapter1');
    const boosted = stepWaveEncounters(
      state,
      makeEncounterCtx({
        dt: KEG_EXPLOSION_CONFIG.firstSpawnSec * 0.5 + 0.05,
        activeKegCount: 2,
        kegIntervalMult: 0.5,
        kegMaxConcurrent: 4,
      }),
    );
    expect(boosted.spawns.some((s) => s.specialKind === 'keg')).toBe(true);
  });

  it('spawns treasure imp once per chapter run (W3 or W5) and every 3rd non-boss endless wave', () => {
    const state = createEncounterState();
    // rand < 0.5 chooses Wave 3
    resetWaveEncounterState(state, 1, 'sea', 'chapter1', () => 0.1);
    expect(state.chapterImpTargetWave).toBe(3);

    resetWaveEncounterState(state, 3, 'sea', 'chapter1', () => 0.2);
    const r3 = stepWaveEncounters(state, makeEncounterCtx({ dt: 0.1, waveProgress: 0.35 }));
    const imp = r3.spawns.find((s) => s.specialKind === 'treasure_imp');
    expect(imp).toBeDefined();
    expect(imp?.fleeTimerSec).toBe(TREASURE_IMP_REWARD.fleeDurationSec);
    expect(imp?.impChipsLeft).toBe(TREASURE_IMP_REWARD.maxHitChips);
    expect(r3.banner?.kind).toBe('imp');

    // Already spawned this run -> Wave 5 does NOT spawn a 2nd imp
    resetWaveEncounterState(state, 5, 'sea', 'chapter1', () => 0.2);
    const r5 = stepWaveEncounters(state, makeEncounterCtx({ dt: 0.1, waveProgress: 0.35 }));
    expect(r5.spawns.some((s) => s.specialKind === 'treasure_imp')).toBe(false);

    // rand >= 0.5 defers chapter imp to Wave 5
    resetWaveEncounterState(state, 1, 'sea', 'chapter1', () => 0.8);
    expect(state.chapterImpTargetWave).toBe(5);
    resetWaveEncounterState(state, 3, 'sea', 'chapter1', () => 0.2);
    expect(
      stepWaveEncounters(state, makeEncounterCtx({ waveProgress: 0.35 })).spawns.some(
        (s) => s.specialKind === 'treasure_imp',
      ),
    ).toBe(false);
    resetWaveEncounterState(state, 5, 'sea', 'chapter1', () => 0.2);
    expect(
      stepWaveEncounters(state, makeEncounterCtx({ waveProgress: 0.35 })).spawns.some(
        (s) => s.specialKind === 'treasure_imp',
      ),
    ).toBe(true);

    // Endless mode: Wave 3 and Wave 6 both spawn imps
    resetWaveEncounterState(state, 3, 'land', 'endless', () => 0.2);
    expect(
      stepWaveEncounters(state, makeEncounterCtx({ waveProgress: 0.35 })).spawns.some(
        (s) => s.specialKind === 'treasure_imp',
      ),
    ).toBe(true);
    resetWaveEncounterState(state, 6, 'land', 'endless', () => 0.2);
    expect(
      stepWaveEncounters(state, makeEncounterCtx({ waveProgress: 0.35 })).spawns.some(
        (s) => s.specialKind === 'treasure_imp',
      ),
    ).toBe(true);
  });

  it('triggers mid-wave formation rush with 1.4s warning, then spawns clamped to concurrent headroom', () => {
    const state = createEncounterState();
    resetWaveEncounterState(state, 2, 'land', 'chapter1', () => 0.0); // picks 'ring'

    const warn = stepWaveEncounters(state, makeEncounterCtx({ dt: 0.1, waveProgress: 0.5 }));
    expect(warn.banner?.kind).toBe('rush_warn');
    expect(warn.spawns).toHaveLength(0);
    expect(state.rushWarned).toBe(true);
    expect(state.rushSpawned).toBe(false);

    // Halfway through 1.4s warning: still no formation spawn
    const mid = stepWaveEncounters(
      state,
      makeEncounterCtx({ dt: RUSH_WARNING_SEC * 0.5, waveProgress: 0.52 }),
    );
    expect(mid.spawns).toHaveLength(0);

    // Finish warning -> spawns ring (8 moths on W2), respected against maxConcurrent + headroom
    const fire = stepWaveEncounters(
      state,
      makeEncounterCtx({
        dt: RUSH_WARNING_SEC * 0.6,
        waveProgress: 0.55,
        enemyCount: 22,
        maxConcurrent: 20, // cap = 26 -> budget = 4
      }),
    );
    expect(state.rushSpawned).toBe(true);
    expect(fire.spawns).toHaveLength(Math.min(8, 20 + RUSH_CONCURRENT_HEADROOM - 22));
    for (const s of fire.spawns) {
      expect(s.x).toBeGreaterThanOrEqual(54);
      expect(s.x).toBeLessThanOrEqual(1226);
      expect(s.y).toBeGreaterThanOrEqual(54);
      expect(s.y).toBeLessThanOrEqual(1506);
    }

    // Volcano phalanx includes 2 powder-kegs when budget permits
    resetWaveEncounterState(state, 5, 'volcano', 'chapter1', () => 0.0); // 'phalanx'
    const phalWarn = stepWaveEncounters(state, makeEncounterCtx({ dt: 0.1, waveProgress: 0.5 }));
    expect(phalWarn.warningDirAngle).not.toBeNull();
    const volcFire = stepWaveEncounters(
      state,
      makeEncounterCtx({ dt: RUSH_WARNING_SEC + 0.1, waveProgress: 0.56, enemyCount: 0, maxConcurrent: 28 }),
    );
    expect(volcFire.spawns.filter((s) => s.specialKind === 'keg')).toHaveLength(2);

    // Sea crescent spawns 5 feathers with +10F telegraph grace for bullet-erase harvest
    resetWaveEncounterState(state, 2, 'sea', 'chapter1', () => 0.0); // 'crescent'
    const seaWarn = stepWaveEncounters(state, makeEncounterCtx({ dt: 0.1, waveProgress: 0.5 }));
    expect(seaWarn.warningDirAngle).not.toBeNull();
    const seaFire = stepWaveEncounters(
      state,
      makeEncounterCtx({ dt: RUSH_WARNING_SEC + 0.1, waveProgress: 0.56, enemyCount: 0, maxConcurrent: 20 }),
    );
    expect(seaFire.spawns).toHaveLength(5);
    expect(seaFire.spawns.every((s) => s.archetype === 'feather' && s.telegraphBonusFrames === 10)).toBe(true);
  });

  it('spawns 1 mini-elite with valid affix on W4 and W5 only (not W2/W3)', () => {
    const state = createEncounterState();
    resetWaveEncounterState(state, 3, 'crypt', 'chapter1', () => 0.0);
    expect(
      stepWaveEncounters(state, makeEncounterCtx({ waveProgress: 0.28 })).spawns.some(
        (s) => s.specialKind === 'elite',
      ),
    ).toBe(false);

    resetWaveEncounterState(state, 4, 'crypt', 'chapter1', () => 0.4);
    const res = stepWaveEncounters(state, makeEncounterCtx({ waveProgress: 0.28 }));
    const elite = res.spawns.find((s) => s.specialKind === 'elite');
    expect(elite).toBeDefined();
    expect(elite?.hpMult).toBe(ELITE_STAT_CONFIG.hpMult);
    expect(elite?.radiusMult).toBe(ELITE_STAT_CONFIG.radiusMult);
    expect(elite?.affix && ELITE_AFFIX_META[elite.affix]).toBeDefined();
    expect(res.banner?.kind).toBe('elite');
  });

  it('rotates endless biome weights every 5 waves matching ENDLESS_BOSS_ORDER', () => {
    const expectedBiomes = ENDLESS_BOSS_ORDER.map((id) => BOSS_MAP[id].biomeId);
    const waves = [1, 6, 11, 16, 21];
    expect(waves.map((w) => getEndlessBiomeWeights(w).biomeId)).toEqual(expectedBiomes);
    // Wraps cleanly at wave 26
    expect(getEndlessBiomeWeights(26).biomeId).toBe(expectedBiomes[0]);
    // Every biome returns positive total weight
    for (const w of waves) {
      const total = Object.values(getEndlessBiomeWeights(w).weights).reduce(
        (sum, v) => sum + (v ?? 0),
        0,
      );
      expect(total).toBeGreaterThan(0);
    }
  });

  it('contains zero compliance-forbidden strings across elite affixes and banners', () => {
    const extraBlocked = ['赌', '连杀', '鬼'];
    for (const meta of Object.values(ELITE_AFFIX_META)) {
      for (const text of [meta.label, meta.shortDesc]) {
        for (const bad of [...COMPLIANCE_FORBIDDEN_STRINGS, ...extraBlocked]) {
          expect(text).not.toContain(bad);
        }
      }
    }
    expect(TREASURE_IMP_REWARD.contactDamage).toBe(false);
    expect(KEG_EXPLOSION_CONFIG.bossStaggerScale).toBeLessThanOrEqual(0.25);
  });
});
