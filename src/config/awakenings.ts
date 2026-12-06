import type { SkillId } from './skills';

export type AwakeningId =
  | 'thunder_sword_echo'
  | 'vortex_needle_storm'
  | 'decoy_bell_bomb'
  | 'stride_gather_flash'
  | 'crimson_magnet_feast'
  | 'thunder_armor_break'
  | 'myriad_golden_window'
  | 'dragon_focus_cleave';

export interface AwakeningDef {
  id: AwakeningId;
  name: string;
  shortName: string;
  skills: readonly [SkillId, SkillId];
  /** Both partners must be >= rank 1 and rankA + rankB >= minCombinedRank. */
  minCombinedRank: number;
  hasImmortalPartner: boolean;
  color: string;
  bannerText: string;
  desc: string;
}

export interface PartnerAwakeningHint {
  awakening: AwakeningDef;
  partnerId: SkillId;
  nextCombinedRank: number;
  requiredCombinedRank: number;
  /** True when drafting `candidateId` immediately activates the Dual-Awakening. */
  unlocksOnPick: boolean;
  badgeText: string;
}

/** Externalized Boss-safe tuning knobs (all secondary procs keep staggerScale <= 0.20). */
export const AWAKENING_TUNING = {
  // 雷剑惊鸿
  echoArcCount: 2,
  echoArcDmgRatio: 0.45,
  echoArcRangeMult: 1.4,
  echoArcBossStaggerScale: 0.15,
  echoChainDepthBonus: 1,
  // 归墟剑涡
  vortexBulletPullSpeed: 42,
  vortexBulletRangeMult: 1.35,
  vortexBulletSafeBufferPx: 24,
  vortexMinErasedBullets: 4,
  vortexBonusNeedles: 3,
  vortexNeedleDmgMult: 1.35,
  vortexNeedleBossStaggerScale: 0.15,
  // 金钟爆影
  decoyBlastRadius: 96,
  decoyBlastDmgMult: 1.15,
  decoyBlastBossStaggerScale: 0.2,
  shieldBreakDecoySec: 1.8,
  // 缩地迅雷
  strideChargePerPx: 0.0012,
  strideChargeCapPerCycle: 0.28,
  strideMidRadiusBonus: 0.22,
  strideMiniBoltDmgMult: 0.75,
  strideMiniBoltBossStaggerScale: 0.15,
  // 回春聚宝
  feastMagnetRadius: 460,
  feastOverflowShieldPip: 1,
  // 破穹劫雷
  pierceThunderSplashRadius: 72,
  pierceThunderBossWeakMult: 1.25,
  // 万剑天人
  myriadBonusSwords: 2,
  myriadChargeRefundPerHit: 0.1,
  myriadChargeRefundCap: 0.3,
  // 游龙裂空
  dragonEchoDmgMult: 0.55,
  dragonEchoDelayFrames: 10,
  dragonEchoOffsetPx: 44,
  dragonEchoBossStaggerScale: 0.15,
} as const;

/**
 * 8 disjoint Dual-Skill Awakenings ("合道绝技") covering 16/17 skills.
 * Deliberately excludes immortal+immortal pairings so single-rank immortal
 * test fixtures (e.g. balanceV2.test.ts) never trigger unintended fusions,
 * and lives outside SKILL_DEFS / SKILL_INDEX to keep icon atlas indices intact.
 */
export const AWAKENING_DEFS: readonly AwakeningDef[] = [
  {
    id: 'thunder_sword_echo',
    name: '雷剑惊鸿',
    shortName: '雷剑',
    skills: ['sword_echo', 'thunder_chain'],
    minCombinedRank: 3,
    hasImmortalPartner: false,
    color: '#d4a6ff',
    bannerText: '合道绝技 · 雷剑惊鸿!',
    desc: '余波激射2道连锁电弧(45%伤)，连爆深度+1',
  },
  {
    id: 'vortex_needle_storm',
    name: '归墟剑涡',
    shortName: '剑涡',
    skills: ['spirit_vortex', 'bullet_needle'],
    minCombinedRank: 3,
    hasImmortalPartner: false,
    color: '#59e6d2',
    bannerText: '合道绝技 · 归墟剑涡!',
    desc: '蓄力安全牵引敌弹，消弹≥4额外射出3道金剑(1.35倍伤)',
  },
  {
    id: 'decoy_bell_bomb',
    name: '金钟爆影',
    shortName: '爆影',
    skills: ['ink_decoy', 'golden_bell'],
    minCombinedRank: 3,
    hasImmortalPartner: false,
    color: '#f5c75c',
    bannerText: '合道绝技 · 金钟爆影!',
    desc: '替身消散或触金爆引爆96px清弹震波；破盾赠1.8秒替身',
  },
  {
    id: 'stride_gather_flash',
    name: '缩地迅雷',
    shortName: '迅雷',
    skills: ['swift_step', 'quick_gather'],
    minCombinedRank: 3,
    hasImmortalPartner: false,
    color: '#68e0f5',
    bannerText: '合道绝技 · 缩地迅雷!',
    desc: '移步蓄灵加速；满3层游龙势成阵半径+22%并落小雷',
  },
  {
    id: 'crimson_magnet_feast',
    name: '回春聚宝',
    shortName: '聚宝',
    skills: ['blood_tribulation', 'stone_magnet'],
    minCombinedRank: 3,
    hasImmortalPartner: false,
    color: '#76e88a',
    bannerText: '合道绝技 · 回春聚宝!',
    desc: '回春吸取460px灵气灵石；满气血触发转为+1护盾',
  },
  {
    id: 'thunder_armor_break',
    name: '破穹劫雷',
    shortName: '破穹',
    skills: ['armor_pierce', 'heaven_thunder'],
    minCombinedRank: 2,
    hasImmortalPartner: true,
    color: '#ffba66',
    bannerText: '合道绝技 · 破穹劫雷!',
    desc: '九霄神雷溅射72px碎铁甲，妖王破防期伤害+25%',
  },
  {
    id: 'myriad_golden_window',
    name: '万剑天人',
    shortName: '万剑',
    skills: ['golden_window', 'myriad_swords'],
    minCombinedRank: 2,
    hasImmortalPartner: true,
    color: '#ffd966',
    bannerText: '合道绝技 · 万剑天人!',
    desc: '天人合一额外唤2道神剑，命中返还聚气(+10%/剑，上限30%)',
  },
  {
    id: 'dragon_focus_cleave',
    name: '游龙裂空',
    shortName: '裂空',
    skills: ['spirit_focus', 'dragon_stride'],
    minCombinedRank: 2,
    hasImmortalPartner: true,
    color: '#ff9f5a',
    bannerText: '合道绝技 · 游龙裂空!',
    desc: '游龙踏虚沿移步方向追加一道55%伤害延时震波',
  },
];

export const AWAKENING_MAP: Record<AwakeningId, AwakeningDef> = AWAKENING_DEFS.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<AwakeningId, AwakeningDef>,
);

const SKILL_TO_AWAKENING: Partial<Record<SkillId, AwakeningDef>> = {};
for (const def of AWAKENING_DEFS) {
  SKILL_TO_AWAKENING[def.skills[0]] = def;
  SKILL_TO_AWAKENING[def.skills[1]] = def;
}

function isAwakeningSatisfied(
  def: AwakeningDef,
  ranks: Partial<Record<SkillId, number>>,
): boolean {
  const rankA = Math.max(0, Math.floor(ranks[def.skills[0]] ?? 0));
  const rankB = Math.max(0, Math.floor(ranks[def.skills[1]] ?? 0));
  return rankA >= 1 && rankB >= 1 && rankA + rankB >= def.minCombinedRank;
}

/** Returns all currently unlocked Dual-Awakening IDs in deterministic declaration order. */
export function computeActiveAwakenings(
  ranks: Partial<Record<SkillId, number>>,
): AwakeningId[] {
  const active: AwakeningId[] = [];
  for (let i = 0; i < AWAKENING_DEFS.length; i++) {
    const def = AWAKENING_DEFS[i];
    if (isAwakeningSatisfied(def, ranks)) {
      active.push(def.id);
    }
  }
  return active;
}

/** Returns AwakeningDefs active under `ranks` that were not yet present in `prevActive`. */
export function getNewlyUnlockedAwakenings(
  prevActive: ReadonlySet<AwakeningId> | readonly AwakeningId[],
  ranks: Partial<Record<SkillId, number>>,
): AwakeningDef[] {
  const isPrev = (id: AwakeningId): boolean =>
    prevActive instanceof Set ? prevActive.has(id) : (prevActive as readonly AwakeningId[]).includes(id);

  const unlocked: AwakeningDef[] = [];
  for (let i = 0; i < AWAKENING_DEFS.length; i++) {
    const def = AWAKENING_DEFS[i];
    if (!isPrev(def.id) && isAwakeningSatisfied(def, ranks)) {
      unlocked.push(def);
    }
  }
  return unlocked;
}

/**
 * Returns a draft-card synergy badge when the player already owns `candidateId`'s
 * awakening partner and the awakening is not yet unlocked; otherwise `null`.
 */
export function getPartnerAwakeningHint(
  candidateId: SkillId,
  ranks: Partial<Record<SkillId, number>>,
): PartnerAwakeningHint | null {
  const def = SKILL_TO_AWAKENING[candidateId];
  if (!def || isAwakeningSatisfied(def, ranks)) return null;

  const partnerId = def.skills[0] === candidateId ? def.skills[1] : def.skills[0];
  const partnerRank = Math.max(0, Math.floor(ranks[partnerId] ?? 0));
  if (partnerRank < 1) return null;

  const curRank = Math.max(0, Math.floor(ranks[candidateId] ?? 0));
  const nextCombinedRank = curRank + 1 + partnerRank;
  const unlocksOnPick = nextCombinedRank >= def.minCombinedRank;

  return {
    awakening: def,
    partnerId,
    nextCombinedRank,
    requiredCombinedRank: def.minCombinedRank,
    unlocksOnPick,
    badgeText: unlocksOnPick
      ? `即刻合道 · ${def.name}`
      : `可合道 · ${def.name} (${nextCombinedRank}/${def.minCombinedRank})`,
  };
}
