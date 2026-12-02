import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FRENZY_DURATION_SEC,
  FORGE_REALMS,
  FRENZY_HAMMER_COOLDOWN_SEC,
  MAX_ANVIL_LEVEL,
  THUNDER_ANVIL_FRENZY_DURATION_SEC,
  TRIBUTE_ORDER_TEMPLATES,
  getForgeRealmForLevel,
  type AnvilStrikeOutcomeType,
} from '../config/forgeTax';
import { REALM_TIERS, computePowerBreakdown, getArtifactPower } from '../config/artifacts';
import { AnvilStageRenderer } from '../game/anvilStageRenderer';
import { getArtifactCombatStats } from '../game/forge';
import {
  cashOutKeepArtifact,
  cashOutTribute,
  computeSessionValuation,
  computeTicketBoard,
  executeAnvilStrike,
  isAnvilInFrenzy,
  startAnvilSession,
  tickAnvilFrenzy,
  unlockOrToggleForgeRelic,
} from '../game/forgeSession';
import { createDefaultSave } from '../game/storage';

function rollForOutcome(
  board: ReturnType<typeof computeTicketBoard>,
  target: AnvilStrikeOutcomeType,
): number {
  let acc = 0;
  for (const entry of board) {
    if (entry.outcome === target) {
      return acc + entry.probability * 0.5;
    }
    acc += entry.probability;
  }
  return 0.5;
}

describe('Phase 3 Item #6: 200-level Forge Tax & Timed Wild Frenzy', () => {
  it('defines 7 Forge Realms spanning +0..+200 with labels, colors, and tribute multipliers', () => {
    expect(MAX_ANVIL_LEVEL).toBe(200);
    expect(FORGE_REALMS).toHaveLength(7);
    expect(FORGE_REALMS.map((r) => [r.minLevel, r.label])).toEqual([
      [0, '凡铁胚'],
      [20, '百炼钢'],
      [50, '灵纹器'],
      [90, '秘银宝'],
      [135, '紫霄圣'],
      [175, '鸿蒙仙'],
      [200, '太初神器'],
    ]);

    for (let i = 1; i < FORGE_REALMS.length; i++) {
      expect(FORGE_REALMS[i].tributeMult).toBeGreaterThan(FORGE_REALMS[i - 1].tributeMult);
      expect(FORGE_REALMS[i].color).toMatch(/^#/);
    }

    expect(getForgeRealmForLevel(-5).label).toBe('凡铁胚');
    expect(getForgeRealmForLevel(19).label).toBe('凡铁胚');
    expect(getForgeRealmForLevel(20).label).toBe('百炼钢');
    expect(getForgeRealmForLevel(89).label).toBe('灵纹器');
    expect(getForgeRealmForLevel(90).label).toBe('秘银宝');
    expect(getForgeRealmForLevel(135).label).toBe('紫霄圣');
    expect(getForgeRealmForLevel(175).label).toBe('鸿蒙仙');
    expect(getForgeRealmForLevel(200).label).toBe('太初神器');
    expect(getForgeRealmForLevel(999).label).toBe('太初神器');
  });

  it('gradually lowers base positive rate and raises slip/shatter across 0..200', () => {
    const save = createDefaultSave();
    save.spiritStones = 500;
    save.materials = { iron: 50, crystal: 10, core: 5, charms: 2 };
    const session = startAnvilSession(save, 'disk', 'mortal', () => 0)!;

    const getProb = (lv: number, outcome: AnvilStrikeOutcomeType) => {
      session.level = lv;
      const b = computeTicketBoard(session, save);
      return b.find((e) => e.outcome === outcome)!.probability;
    };

    const posAt0 =
      getProb(0, 'mega_success') +
      getProb(0, 'great_success') +
      getProb(0, 'success') +
      getProb(0, 'mutate');
    const posAt90 =
      getProb(90, 'mega_success') +
      getProb(90, 'great_success') +
      getProb(90, 'success') +
      getProb(90, 'mutate');
    const posAt180 =
      getProb(180, 'mega_success') +
      getProb(180, 'great_success') +
      getProb(180, 'success') +
      getProb(180, 'mutate');

    expect(posAt0).toBeGreaterThan(posAt90);
    expect(posAt90).toBeGreaterThan(posAt180);

    expect(getProb(180, 'slip')).toBeGreaterThan(getProb(0, 'slip'));
    expect(getProb(180, 'shatter')).toBeGreaterThan(getProb(0, 'shatter'));
  });

  it('triggers timed Wild Frenzy (5.0s default, 6.5s with thunder_anvil) with 0.06s cooldown, 0% shatter, bi-directional swings, and peak cash-out', () => {
    const save = createDefaultSave();
    save.spiritStones = 1000;
    save.materials = { iron: 80, crystal: 10, core: 5, charms: 3 };
    save.tributePoints = 300;
    unlockOrToggleForgeRelic(save, 'blazing_charcoal');

    // 1. Default duration = 5.0s
    const sDefault = startAnvilSession(save, 'disk', 'crimson', () => 0)!;
    expect(sDefault.frenzyTimeLeftSec).toBe(0);
    expect(sDefault.frenzyDurationSec).toBe(0);
    expect(sDefault.frenzyPeakLevel).toBe(0);
    expect(sDefault.hammerCooldownSec).toBe(0);

    let triggered = false;
    for (let i = 0; i < 4 && !triggered; i++) {
      const b = computeTicketBoard(sDefault, save);
      const res = executeAnvilStrike(sDefault, save, () => rollForOutcome(b, 'mega_success'))!;
      if (res.frenzyTriggered) triggered = true;
    }
    expect(triggered).toBe(true);
    expect(isAnvilInFrenzy(sDefault)).toBe(true);
    expect(sDefault.frenzyDurationSec).toBe(DEFAULT_FRENZY_DURATION_SEC);
    expect(sDefault.frenzyTimeLeftSec).toBe(5.0);
    expect(sDefault.hammerCooldownSec).toBe(FRENZY_HAMMER_COOLDOWN_SEC);

    // 2. Bi-directional volatile swings during frenzy (big surge +12, big dip -6, clamped [0, 200])
    {
      const b = computeTicketBoard(sDefault, save);
      expect(b.find((e) => e.outcome === 'shatter')!.probability).toBe(0);
      const surgeRoll = rollForOutcome(b, 'mega_success');
      let call = 0;
      const before = sDefault.level;
      executeAnvilStrike(sDefault, save, () => {
        call += 1;
        return call === 1 ? surgeRoll : 0.9; // picks +12 from [4, 8, 12]
      });
      expect(sDefault.level).toBe(Math.min(MAX_ANVIL_LEVEL, before + 12));
      expect(sDefault.frenzyPeakLevel).toBe(sDefault.level);
    }

    const peakBeforeDip = sDefault.frenzyPeakLevel;
    {
      const b = computeTicketBoard(sDefault, save);
      const slipRoll = rollForOutcome(b, 'slip');
      let call = 0;
      const before = sDefault.level;
      const res = executeAnvilStrike(sDefault, save, () => {
        call += 1;
        if (call === 1) return slipRoll;
        return 0.9; // big dip (-6)
      })!;
      expect(res.outcome).toBe('slip');
      expect(res.shattered).toBe(false);
      expect(sDefault.level).toBe(Math.max(0, before - 6));
      // Peak stays preserved!
      expect(sDefault.frenzyPeakLevel).toBe(peakBeforeDip);
    }

    // Clamp at 200 and 0
    sDefault.level = 196;
    {
      const b = computeTicketBoard(sDefault, save);
      const surgeRoll = rollForOutcome(b, 'mega_success');
      let call = 0;
      executeAnvilStrike(sDefault, save, () => (++call === 1 ? surgeRoll : 0.9));
      expect(sDefault.level).toBe(200);
      expect(sDefault.frenzyPeakLevel).toBe(200);
    }

    // Can cash out at any peak DURING Wild Frenzy!
    const keepDuringFrenzy = cashOutKeepArtifact(sDefault, save)!;
    expect(keepDuringFrenzy.level).toBe(200);
    expect(sDefault.cashedOut).toBe(true);
    expect(isAnvilInFrenzy(sDefault)).toBe(false);

    // 3. With thunder_anvil -> 6.5s duration + cash out AFTER frenzy expires
    unlockOrToggleForgeRelic(save, 'thunder_anvil');
    const sThunder = startAnvilSession(save, 'orb', 'celestial', () => 0)!;
    let trig2 = false;
    for (let i = 0; i < 4 && !trig2; i++) {
      const b = computeTicketBoard(sThunder, save);
      const res = executeAnvilStrike(sThunder, save, () => rollForOutcome(b, 'mega_success'))!;
      if (res.frenzyTriggered) trig2 = true;
    }
    expect(trig2).toBe(true);
    expect(sThunder.frenzyDurationSec).toBe(THUNDER_ANVIL_FRENZY_DURATION_SEC);
    expect(sThunder.frenzyTimeLeftSec).toBe(6.5);

    const t1 = tickAnvilFrenzy(sThunder, 0.06);
    expect(t1.hammerCooldownSec).toBe(0);
    expect(t1.inFrenzy).toBe(true);
    expect(t1.justEnded).toBe(false);

    const t2 = tickAnvilFrenzy(sThunder, 6.5);
    expect(t2.inFrenzy).toBe(false);
    expect(t2.justEnded).toBe(true);
    expect(sThunder.frenzyTimeLeftSec).toBe(0);

    const tribAfterFrenzy = cashOutTribute(sThunder, save, () => 0.5)!;
    expect(tribAfterFrenzy.stonesEarned).toBeGreaterThan(0);
    expect(tribAfterFrenzy.tributePointsEarned).toBeGreaterThan(0);
  });

  it('scales tribute orders, tribute valuation, combat stats, and power smoothly across 0..200', () => {
    expect(TRIBUTE_ORDER_TEMPLATES.some((o) => o.minLevel >= 90)).toBe(true);
    expect(TRIBUTE_ORDER_TEMPLATES.some((o) => o.minLevel >= 135)).toBe(true);

    const save = createDefaultSave();
    save.spiritStones = 1000;
    save.materials = { iron: 50, crystal: 10, core: 5, charms: 1 };
    const session = startAnvilSession(save, 'disk', 'celestial', () => 0)!;

    session.level = 0;
    const v0 = computeSessionValuation(session, save);
    session.level = 90;
    const v90 = computeSessionValuation(session, save);
    session.level = 200;
    const v200 = computeSessionValuation(session, save);

    expect(v90.stones).toBeGreaterThan(v0.stones);
    expect(v200.stones).toBeGreaterThan(v90.stones);
    expect(v200.stones).toBeLessThan(25000); // Economy stays bounded

    // All 3 immortal artifacts at +200 sit comfortably near top REALM_TIERS without overflowing
    save.ownedArtifacts.disk_celestial = { id: 'disk_celestial', level: 200, affix: 'blast' };
    save.ownedArtifacts.robe_dragon = { id: 'robe_dragon', level: 200, affix: 'vitality' };
    save.ownedArtifacts.orb_taiji = { id: 'orb_taiji', level: 200, affix: 'charge' };
    save.equipped = { disk: 'disk_celestial', robe: 'robe_dragon', orb: 'orb_taiji' };

    const power200 = getArtifactPower(save.ownedArtifacts.disk_celestial);
    expect(power200).toBe(Math.round(420 * (1 + Math.log2(1 + 200 / 4) * 1.15) + 120));

    const breakdown = computePowerBreakdown(save);
    expect(breakdown.realm.name).toBe('大乘期');
    expect(breakdown.totalPower).toBeLessThan(15000);

    // Adding variants + meta reaches top REALM_TIERS ('飞升仙尊') without overflowing
    save.ownedArtifacts.disk_celestial.variant = 'traffic_cone';
    save.ownedArtifacts.robe_dragon.variant = 'iron_gate';
    save.metaLevels.qihai = 10;
    const topBreakdown = computePowerBreakdown(save);
    expect(topBreakdown.realm.name).toBe(REALM_TIERS[REALM_TIERS.length - 1].name);
    expect(topBreakdown.totalPower).toBeLessThan(16000);

    const stats = getArtifactCombatStats(save);
    expect(stats.blastPct).toBeLessThan(2.5);
    expect(stats.hpBonus).toBeLessThanOrEqual(12);
  });

  it('renders Forge Realm badge, 0..200 level, slip chip, and pulsing crimson-gold frenzy bar without shadowBlur', () => {
    const save = createDefaultSave();
    save.spiritStones = 500;
    save.materials = { iron: 30, crystal: 5, core: 2, charms: 1 };
    const session = startAnvilSession(save, 'disk', 'mortal', () => 0)!;
    session.level = 95;
    session.frenzyDurationSec = 5.0;
    session.frenzyTimeLeftSec = 3.2;
    session.frenzyPeakLevel = 102;
    session.frenzyStrikesLeft = 54;
    session.strikesCount = 12;

    const drawnTexts: string[] = [];
    let shadowBlurAssigned = false;

    const ctx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      globalAlpha: 1,
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      set shadowBlur(_v: number) {
        shadowBlurAssigned = true;
      },
      save: () => undefined,
      restore: () => undefined,
      translate: () => undefined,
      rotate: () => undefined,
      scale: () => undefined,
      beginPath: () => undefined,
      closePath: () => undefined,
      moveTo: () => undefined,
      lineTo: () => undefined,
      arcTo: () => undefined,
      quadraticCurveTo: () => undefined,
      arc: () => undefined,
      fill: () => undefined,
      stroke: () => undefined,
      fillRect: () => undefined,
      strokeRect: () => undefined,
      fillText: (text: string) => {
        drawnTexts.push(text);
      },
      strokeText: (text: string) => {
        drawnTexts.push(text);
      },
    } as unknown as CanvasRenderingContext2D;

    const mockEngine = {
      viewport: {
        width: 390,
        height: 844,
        dpr: 2,
        safeTop: 20,
        safeBottom: 20,
        capsuleLeft: 280,
        capsuleBottom: 60,
      },
      saveManager: { getData: () => save },
      platform: { now: () => 2500 },
      anvilSession: session,
      anvilVfx: {
        hammerSwingTimer: 0,
        anvilFlashFrames: 0,
        anvilShakeX: 0,
        anvilShakeY: 0,
        frenzyPulsePhase: 0,
        calloutTimer: 0,
        calloutHeadline: '',
        calloutSubline: '',
        calloutColor: '#ffd463',
      },
      anvilStageFx: null,
    } as unknown as Parameters<AnvilStageRenderer['render']>[1];

    const buttons: Array<{ id: string; label: string }> = [];
    const renderer = new AnvilStageRenderer(null);
    renderer.render(ctx, mockEngine, (id, _rect, label) => {
      buttons.push({ id, label });
    });

    expect(shadowBlurAssigned).toBe(false);
    expect(drawnTexts.some((t) => t.includes('秘银宝') && t.includes('+95/200'))).toBe(true);
    expect(drawnTexts.some((t) => t.includes('滑锤'))).toBe(true);
    expect(drawnTexts.some((t) => t.includes('狂暴打铁') && t.includes('3.2s'))).toBe(true);
    expect(buttons.some((b) => b.id === 'anvil_keep')).toBe(true);
    expect(buttons.some((b) => b.id === 'anvil_tribute')).toBe(true);
  });
});
