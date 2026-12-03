import { describe, expect, it } from 'vitest';
import { ARTIFACT_MAP, computePowerBreakdown, getArtifactPower } from '../config/artifacts';
import { EVOLUTION_STAGES, TRIBULATION_CONFIG } from '../config/evolution';
import {
  ARTIFACT_VARIANTS,
  ARTIFACT_VARIANT_MAP,
  FORGE_CALLOUTS,
  FORGE_REALMS,
  FORGE_RELICS,
  FORGE_RELIC_MAP,
  FURNACE_BOARD_PRESETS,
  MAX_ANVIL_LEVEL,
  TRIBUTE_ORDER_TEMPLATES,
  rollTributeOrder,
} from '../config/forgeTax';
import { getArtifactCombatStats } from '../game/forge';
import {
  cashOutKeepArtifact,
  cashOutTribute,
  computeSessionValuation,
  computeTicketBoard,
  executeAnvilStrike,
  startAnvilSession,
  tickAnvilFrenzy,
  unlockOrToggleForgeRelic,
} from '../game/forgeSession';
import { SaveManager, createDefaultSave } from '../game/storage';
import type { AnvilStrikeOutcomeType } from '../config/forgeTax';
import type {
  AudioContextLike,
  PlatformAdapter,
  PlatformCanvas,
  ViewportMetrics,
} from '../platform/types';

function createPlatformWithRawSave(raw?: string): PlatformAdapter {
  const storage = new Map<string, string>();
  if (raw) storage.set('lingzhen_posha_save_v1', raw);
  const metrics: ViewportMetrics = {
    width: 390,
    height: 844,
    dpr: 2,
    safeTop: 20,
    safeBottom: 20,
    capsuleLeft: 280,
    capsuleBottom: 60,
  };
  return {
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
}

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

describe('ForgeTax 炼器铁砧、奇变词条、仙具与 v4 迁移测试', () => {
  it('配置表契约：200 级锻造上限、7 大锻造境界、12 奇变、6 炼器仙具与渡劫参数完整对齐', () => {
    expect(MAX_ANVIL_LEVEL).toBe(200);
    expect(FORGE_REALMS.map((r) => [r.minLevel, r.label])).toEqual([
      [0, '凡铁胚'],
      [20, '百炼钢'],
      [50, '灵纹器'],
      [90, '秘银宝'],
      [135, '紫霄圣'],
      [175, '鸿蒙仙'],
      [200, '太初神器'],
    ]);
    expect(ARTIFACT_VARIANTS.length).toBe(12);
    expect(ARTIFACT_VARIANTS.map((v, _i) => [v.atlasIndex, v.id])).toEqual([
      [0, 'ufo_spaceship'],
      [1, 'kraken_octopus'],
      [2, 'iron_gate'],
      [3, 'bbq_skewer'],
      [4, 'wok_bottom'],
      [5, 'rgb_turbine'],
      [6, 'spicy_hotpot'],
      [7, 'lucky_cat'],
      [8, 'gold_ingot_chain'],
      [9, 'gatling_swords'],
      [10, 'rubber_duck'],
      [11, 'traffic_cone'],
    ]);

    for (const v of ARTIFACT_VARIANTS) {
      expect(ARTIFACT_VARIANT_MAP[v.id]).toBe(v);
      expect(v.tributeMult).toBeGreaterThanOrEqual(1.6);
      expect(v.tributeMult).toBeLessThanOrEqual(2.5);
      expect(v.powerBonus).toBeGreaterThanOrEqual(110);
      expect(v.powerBonus).toBeLessThanOrEqual(240);
    }

    expect(FORGE_RELICS.length).toBe(6);
    expect(FORGE_RELICS.map((r) => [r.atlasIndex, r.id, r.cost])).toEqual([
      [0, 'phoenix_ash', 35],
      [1, 'sky_ruler', 30],
      [2, 'blazing_charcoal', 40],
      [3, 'midas_seal', 55],
      [4, 'thunder_anvil', 70],
      [5, 'scrap_alchemist', 25],
    ]);
    for (const r of FORGE_RELICS) {
      expect(FORGE_RELIC_MAP[r.id]).toBe(r);
    }

    expect(FORGE_CALLOUTS.comboPraise.map((c) => c.minCombo)).toEqual([9, 6, 3]);
    expect(Object.keys(FURNACE_BOARD_PRESETS)).toEqual(['mortal', 'crimson', 'celestial']);
    expect(TRIBUTE_ORDER_TEMPLATES.length).toBeGreaterThan(0);
    expect(rollTributeOrder(() => 0.25, 2).completedCount).toBe(2);

    expect(EVOLUTION_STAGES.map((s) => s.scaleVisual)).toEqual([3.45, 4.05, 4.4, 4.75]);
    expect(TRIBULATION_CONFIG.altarRadius).toBe(92);
    expect(TRIBULATION_CONFIG.baseSuccessByStage).toEqual({ 2: 0.72, 3: 0.62, 4: 0.52 });
  });

  it('SaveData v5 默认存档与 v1/v2/v3 迁移规则正确区分新老玩家教程标志', () => {
    const fresh = createDefaultSave();
    expect(fresh.version).toBe(5);
    expect(fresh.tributePoints).toBe(0);
    expect(fresh.tutorial).toEqual({
      completed: false,
      moved: false,
      charged: false,
      goldenReleased: false,
      forgeVisited: false,
    });

    // Veteran v3 save (bestWave >= 2) -> tutorial.completed = true
    const veteranV3 = JSON.stringify({
      version: 3,
      spiritStones: 50,
      bestScore: 0,
      bestWave: 2,
    });
    const vetSave = new SaveManager(createPlatformWithRawSave(veteranV3)).getData();
    expect(vetSave.version).toBe(5);
    expect(vetSave.tutorial.completed).toBe(true);

    // Low-progress v3 save (bestScore === 0 && bestWave < 2) -> tutorial flags remain false
    const rookieV3 = JSON.stringify({
      version: 3,
      spiritStones: 20,
      bestScore: 0,
      bestWave: 1,
    });
    const rookieSave = new SaveManager(createPlatformWithRawSave(rookieV3)).getData();
    expect(rookieSave.version).toBe(5);
    expect(rookieSave.tutorial.completed).toBe(false);
    expect(rookieSave.tutorial.moved).toBe(false);
  });

  it('铁砧开炉、签位概率计算、天工戒尺与三昧狂热零炸炉', () => {
    const save = createDefaultSave();
    // Insufficient funds -> null
    save.spiritStones = 0;
    expect(startAnvilSession(save, 'disk', 'mortal', () => 0)).toBeNull();

    save.spiritStones = 300;
    save.materials = { iron: 50, crystal: 10, core: 5, charms: 3 };
    const session = startAnvilSession(save, 'disk', 'mortal', () => 0);
    expect(session).not.toBeNull();
    expect(session!.artifactId).toBe('disk_bamboo');

    const baseBoard = computeTicketBoard(session!, save);
    const totalProb = baseBoard.reduce((s, e) => s + e.probability, 0);
    expect(totalProb).toBeCloseTo(1.0, 6);
    const baseShatter = baseBoard.find((e) => e.outcome === 'shatter')!.probability;

    // Equip sky_ruler -> shrinks shatter probability
    save.tributePoints = 200;
    expect(unlockOrToggleForgeRelic(save, 'sky_ruler').ok).toBe(true);
    const rulerBoard = computeTicketBoard(session!, save);
    const rulerShatter = rulerBoard.find((e) => e.outcome === 'shatter')!.probability;
    expect(rulerShatter).toBeLessThan(baseShatter);

    // Build heat into Timed Wild Frenzy (5.0s default, 6.5s with thunder_anvil)
    expect(unlockOrToggleForgeRelic(save, 'blazing_charcoal').ok).toBe(true);
    expect(unlockOrToggleForgeRelic(save, 'thunder_anvil').ok).toBe(true);

    // Strike with mega_success until Frenzy triggers
    let frenzyTriggered = false;
    for (let i = 0; i < 4 && !frenzyTriggered; i++) {
      const b = computeTicketBoard(session!, save);
      const roll = rollForOutcome(b, 'mega_success');
      const res = executeAnvilStrike(session!, save, () => roll);
      expect(res).not.toBeNull();
      if (res!.frenzyTriggered) frenzyTriggered = true;
    }
    expect(frenzyTriggered).toBe(true);
    expect(session!.frenzyDurationSec).toBe(6.5);
    expect(session!.frenzyTimeLeftSec).toBe(6.5);
    expect(session!.hammerCooldownSec).toBe(0.06);

    // During Frenzy, shatter weight & probability must be strictly 0!
    for (let i = 0; i < 4; i++) {
      const frenzyBoard = computeTicketBoard(session!, save);
      const shatterEntry = frenzyBoard.find((e) => e.outcome === 'shatter')!;
      expect(shatterEntry.weight).toBe(0);
      expect(shatterEntry.probability).toBe(0);

      const roll = rollForOutcome(frenzyBoard, 'success');
      executeAnvilStrike(session!, save, () => roll);
    }
    expect(session!.frenzyTimeLeftSec).toBeGreaterThan(0);

    // Tick Wild Frenzy down to expiration
    const midTick = tickAnvilFrenzy(session!, 3.0);
    expect(midTick.inFrenzy).toBe(true);
    expect(midTick.frenzyTimeLeftSec).toBeCloseTo(3.5, 4);
    expect(midTick.hammerCooldownSec).toBe(0);

    const endTick = tickAnvilFrenzy(session!, 3.6);
    expect(endTick.inFrenzy).toBe(false);
    expect(endTick.justEnded).toBe(true);
    expect(session!.frenzyTimeLeftSec).toBe(0);
    expect(session!.frenzyStrikesLeft).toBe(0);
  });

  it('铁砧进化：+20/+50/+90 沿槽位自动升品阶、双奇变词条、滑锤、凤凰余烬救场与废铁炼金壶退款', () => {
    const save = createDefaultSave();
    save.spiritStones = 500;
    save.materials = { iron: 50, crystal: 10, core: 5, charms: 2 };
    save.tributePoints = 200;
    unlockOrToggleForgeRelic(save, 'phoenix_ash');
    unlockOrToggleForgeRelic(save, 'scrap_alchemist');

    const session = startAnvilSession(save, 'robe', 'mortal', () => 0)!;
    expect(ARTIFACT_MAP[session.artifactId].rarity).toBe('common');

    // Reach +20 -> spirit (robe_cloud)
    session.level = 19;
    {
      const b = computeTicketBoard(session, save);
      executeAnvilStrike(session, save, () => rollForOutcome(b, 'success'));
    }
    expect(session.level).toBe(20);
    expect(ARTIFACT_MAP[session.artifactId].rarity).toBe('spirit');

    // Reach +50 -> treasure
    session.level = 47;
    {
      const b = computeTicketBoard(session, save);
      executeAnvilStrike(session, save, () => rollForOutcome(b, 'mega_success'));
    }
    expect(session.level).toBe(50);
    expect(ARTIFACT_MAP[session.artifactId].rarity).toBe('treasure');

    // Reach +90 -> immortal (robe_dragon)
    session.level = 87;
    {
      const b = computeTicketBoard(session, save);
      executeAnvilStrike(session, save, () => rollForOutcome(b, 'mega_success'));
    }
    expect(session.level).toBe(90);
    expect(ARTIFACT_MAP[session.artifactId].rarity).toBe('immortal');
    expect(session.artifactId).toBe('robe_dragon');

    // Slip outcome drops 1..3 levels without shattering
    {
      const b = computeTicketBoard(session, save);
      const slipRoll = rollForOutcome(b, 'slip');
      let c = 0;
      const res = executeAnvilStrike(session, save, () => {
        c += 1;
        return c === 1 ? slipRoll : 0.5; // -2 levels
      })!;
      expect(res.outcome).toBe('slip');
      expect(res.shattered).toBe(false);
      expect(session.level).toBe(88);
    }

    // Dual variant mutation -> primary then secondary
    for (let m = 0; m < 2; m++) {
      const b = computeTicketBoard(session, save);
      const mutRoll = rollForOutcome(b, 'mutate');
      let call = 0;
      const res = executeAnvilStrike(session, save, () => {
        call += 1;
        if (call === 1) return mutRoll;
        return m === 0 ? 0.0 : 0.5;
      });
      expect(res?.addedVariant).not.toBeNull();
    }
    expect(session.variant).not.toBeNull();
    expect(session.secondaryVariant).not.toBeNull();
    expect(session.secondaryVariant).not.toBe(session.variant);

    // Ensure not in Wild Frenzy before testing normal shatter rescue & refund
    tickAnvilFrenzy(session, 10);

    // First shatter rescued by phoenix_ash!
    const levelBeforePhoenix = session.level;
    {
      const b = computeTicketBoard(session, save);
      const res = executeAnvilStrike(session, save, () => rollForOutcome(b, 'shatter'))!;
      expect(res.phoenixRescued).toBe(true);
      expect(res.shattered).toBe(false);
      expect(session.shattered).toBe(false);
      expect(session.level).toBe(levelBeforePhoenix);
    }

    // Second shatter is rescued by charmProtected (consumes 1 charm, 0 level loss)
    const charmsBefore = save.materials.charms;
    {
      const b = computeTicketBoard(session, save);
      const res = executeAnvilStrike(session, save, () => rollForOutcome(b, 'shatter'))!;
      expect(res.shattered).toBe(false);
      expect(save.materials.charms).toBe(charmsBefore - 1);
      expect(session.level).toBe(levelBeforePhoenix);
    }

    // Turn off charm protection -> next shatter cracks (-12 levels), preserves item & triggers scrap_alchemist refund
    session.charmProtected = false;
    const stonesBeforeShatter = save.spiritStones;
    const ironBeforeShatter = save.materials.iron;
    {
      const b = computeTicketBoard(session, save);
      const res = executeAnvilStrike(session, save, () => rollForOutcome(b, 'shatter'))!;
      expect(res.shattered).toBe(true);
      expect(res.cracked).toBe(true);
      expect(res.crackPenalty).toBe(12);
      expect(session.level).toBe(levelBeforePhoenix - 12);
      expect(save.ownedArtifacts[session.artifactId]?.level).toBe(session.level);
      expect(res.refundedStones).toBeGreaterThan(0);
      expect(res.refundedIron).toBeGreaterThan(0);
      expect(save.spiritStones).toBe(stonesBeforeShatter + res.refundedStones);
      expect(save.materials.iron).toBe(ironBeforeShatter + res.refundedIron);
      expect(computeSessionValuation(session, save).stones).toBe(0);
    }
  });

  it('兑现保留法宝、上贡天界贡单、战力加成与奇变战斗属性生效', () => {
    const save = createDefaultSave();
    save.spiritStones = 300;
    save.materials = { iron: 30, crystal: 5, core: 2, charms: 1 };
    save.tributeOrder = {
      templateId: 'order_disk_3',
      title: '测试贡单',
      slot: 'disk',
      minLevel: 3,
      requiredVariant: null,
      bonusTributePoints: 20,
      bonusStones: 50,
      bonusCrystal: 2,
      completedCount: 0,
    };

    const s1 = startAnvilSession(save, 'disk', 'mortal', () => 0)!;
    for (let i = 0; i < 3; i++) {
      const b = computeTicketBoard(s1, save);
      executeAnvilStrike(s1, save, () => rollForOutcome(b, 'success'));
    }
    const bMut = computeTicketBoard(s1, save);
    let idx = 0;
    executeAnvilStrike(s1, save, () => {
      idx += 1;
      if (idx === 1) return rollForOutcome(bMut, 'mutate');
      return 0.95; // picks traffic_cone (index 11)
    });

    const val = computeSessionValuation(s1, save);
    expect(val.orderMatched).toBe(true);
    expect(val.stones).toBeGreaterThan(50);
    expect(val.tributePoints).toBeGreaterThan(20);

    // Cash out as tribute -> earns stones + tributePoints + crystal + rerolls order
    const tributeRes = cashOutTribute(s1, save, () => 0.4)!;
    expect(tributeRes.orderMatched).toBe(true);
    expect(tributeRes.crystalEarned).toBe(2);
    expect(save.tributePoints).toBe(tributeRes.tributePointsEarned);
    expect(save.tributeOrder.completedCount).toBe(1);

    // Keep artifact flow -> updates ownedArtifacts, codex, unlockedVariants, power & combat stats
    const s2 = startAnvilSession(save, 'disk', 'crimson', () => 0)!;
    for (let i = 0; i < 2; i++) {
      const b = computeTicketBoard(s2, save);
      let c = 0;
      executeAnvilStrike(s2, save, () => {
        c += 1;
        if (c === 1) return rollForOutcome(b, 'mutate');
        return i === 0 ? 0.99 : 0.68; // traffic_cone + lucky_cat
      });
    }
    expect(s2.variant).toBe('traffic_cone');
    expect(s2.secondaryVariant).toBe('lucky_cat');
    const powerBeforeKeep = computePowerBreakdown(save).totalPower;
    const keepRes = cashOutKeepArtifact(s2, save)!;
    expect(keepRes.equipped).toBe(true);
    expect(keepRes.powerAfter).toBeGreaterThan(powerBeforeKeep);

    const owned = save.ownedArtifacts[keepRes.artifactId];
    expect(getArtifactPower(owned)).toBeGreaterThan(ARTIFACT_MAP[owned.id].basePower);

    const combatStats = getArtifactCombatStats(save);
    expect(combatStats.tribulationBonus).toBeGreaterThan(0);
    expect(combatStats.sweetSpotShift).toBeGreaterThan(0);
    expect(combatStats.yieldPct).toBeGreaterThan(0);

    // Relic unlock & toggle flow
    const insufficient = unlockOrToggleForgeRelic(save, 'thunder_anvil');
    if (save.tributePoints < FORGE_RELIC_MAP.thunder_anvil.cost) {
      expect(insufficient.ok).toBe(false);
      expect(insufficient.action).toBe('insufficient');
    }
    save.tributePoints = 100;
    const unlocked = unlockOrToggleForgeRelic(save, 'midas_seal');
    expect(unlocked).toEqual({ ok: true, action: 'unlocked', equipped: true });
    const unequipped = unlockOrToggleForgeRelic(save, 'midas_seal');
    expect(unequipped).toEqual({ ok: true, action: 'unequipped', equipped: false });
    const reequipped = unlockOrToggleForgeRelic(save, 'midas_seal');
    expect(reequipped).toEqual({ ok: true, action: 'equipped', equipped: true });
  });
});
