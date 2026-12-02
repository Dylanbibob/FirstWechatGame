export type SkillId =
  | 'sword_echo'
  | 'spirit_vortex'
  | 'bullet_needle'
  | 'thunder_chain'
  | 'golden_window'
  | 'swift_step'
  | 'blood_tribulation'
  | 'golden_bell'
  | 'ink_decoy'
  | 'armor_pierce'
  | 'quick_gather'
  | 'stone_magnet'
  | 'myriad_swords'
  | 'heaven_thunder'
  | 'taiji_stasis'
  | 'dragon_stride';

export type SkillRarity = 'common' | 'spirit' | 'treasure' | 'immortal';

export const SKILL_RARITY_META: Record<
  SkillRarity,
  { id: SkillRarity; label: string; shortLabel: string; color: string; border: string; bg: string }
> = {
  common: {
    id: 'common',
    label: '凡品',
    shortLabel: '凡',
    color: '#c9c4b8',
    border: 'rgba(201, 196, 184, 0.55)',
    bg: 'rgba(201, 196, 184, 0.14)',
  },
  spirit: {
    id: 'spirit',
    label: '灵品',
    shortLabel: '灵',
    color: '#59d2b0',
    border: 'rgba(89, 210, 176, 0.7)',
    bg: 'rgba(89, 210, 176, 0.16)',
  },
  treasure: {
    id: 'treasure',
    label: '宝品',
    shortLabel: '宝',
    color: '#c28bff',
    border: 'rgba(194, 139, 255, 0.78)',
    bg: 'rgba(194, 139, 255, 0.18)',
  },
  immortal: {
    id: 'immortal',
    label: '仙品',
    shortLabel: '仙',
    color: '#ffd463',
    border: 'rgba(255, 212, 99, 0.92)',
    bg: 'rgba(255, 212, 99, 0.2)',
  },
};

export interface SkillDef {
  id: SkillId;
  name: string;
  tag: string;
  rarity: SkillRarity;
  maxRank: number;
  accent: string;
  describe: (nextRank: number) => string;
}

export const SKILL_DEFS: SkillDef[] = [
  {
    id: 'sword_echo',
    name: '剑意余波',
    tag: '双重阵波',
    rarity: 'treasure',
    maxRank: 3,
    accent: '#e8c368',
    describe: (r) => `破阵后 0.24 秒再震一次内环，造成 ${25 + r * 20}% 伤害`,
  },
  {
    id: 'spirit_vortex',
    name: '吸灵漩涡',
    tag: '聚怪控场',
    rarity: 'spirit',
    maxRank: 3,
    accent: '#59d2b0',
    describe: (r) => `蓄力时牵引阵外妖邪向内聚拢（牵引力 +${r * 45}%）`,
  },
  {
    id: 'bullet_needle',
    name: '破弹化刃',
    tag: '以彼之道',
    rarity: 'treasure',
    maxRank: 3,
    accent: '#ff7b5c',
    describe: (r) => `消除敌弹时化为飞剑追刺妖邪（每剑 ${9 + r * 5} 伤）`,
  },
  {
    id: 'thunder_chain',
    name: '雷劫连锁',
    tag: '连爆清屏',
    rarity: 'treasure',
    maxRank: 3,
    accent: '#a985ff',
    describe: (r) => `连环爆破半径 +${r * 22}%，连锁伤害额外提升`,
  },
  {
    id: 'golden_window',
    name: '临界延展',
    tag: '天人合一',
    rarity: 'spirit',
    maxRank: 3,
    accent: '#ffd463',
    describe: (r) => `「天人合一」门槛提前 ${r * 5}% 且暴击倍率提升`,
  },
  {
    id: 'swift_step',
    name: '缩地成寸',
    tag: '身法灵动',
    rarity: 'common',
    maxRank: 3,
    accent: '#68d5e8',
    describe: (r) => `常规与蓄力期间移动速度 +${r * 14}%`,
  },
  {
    id: 'blood_tribulation',
    name: '渡劫回春',
    tag: '连杀续航',
    rarity: 'spirit',
    maxRank: 3,
    accent: '#76e07f',
    describe: (r) => `单次破阵连杀满 ${Math.max(3, 6 - r)} 敌时回复 1 点气血（10秒冷却）`,
  },
  {
    id: 'golden_bell',
    name: '护体金钟',
    tag: '免伤保命',
    rarity: 'treasure',
    maxRank: 3,
    accent: '#f5be49',
    describe: (r) => `每波开始凝聚 ${r >= 3 ? 2 : 1} 层金钟护盾抵御一次伤害`,
  },
  {
    id: 'ink_decoy',
    name: '残影替身',
    tag: '诱敌脱身',
    rarity: 'spirit',
    maxRank: 3,
    accent: '#c29bff',
    describe: (r) => `松手破阵在原地留下 ${(1.2 + r * 0.6).toFixed(1)} 秒替身吸引敌群`,
  },
  {
    id: 'armor_pierce',
    name: '破甲真伤',
    tag: '克制妖王',
    rarity: 'common',
    maxRank: 3,
    accent: '#ff964f',
    describe: (r) => `对铁甲护盾与妖王破防条削减 +${r * 35}%`,
  },
  {
    id: 'quick_gather',
    name: '聚灵提速',
    tag: '快意连发',
    rarity: 'common',
    maxRank: 3,
    accent: '#6be6c1',
    describe: (r) => `聚灵阵扩张与蓄力速度提升 +${r * 14}%`,
  },
  {
    id: 'stone_magnet',
    name: '灵石磁场',
    tag: '收益倍增',
    rarity: 'common',
    maxRank: 3,
    accent: '#f0cf7b',
    describe: (r) => `灵气拾取范围 +${r * 55}%，本局灵石收益 +${r * 25}%`,
  },
  {
    id: 'myriad_swords',
    name: '万剑归宗',
    tag: '仙法剑雨',
    rarity: 'immortal',
    maxRank: 2,
    accent: '#ffd463',
    describe: (r) => `天人合一唤出 ${3 + r * 2} 道追踪神剑优先锁刺妖王与精英`,
  },
  {
    id: 'heaven_thunder',
    name: '九霄神雷',
    tag: '仙法天劫',
    rarity: 'immortal',
    maxRank: 2,
    accent: '#ffe07a',
    describe: (r) => `天人合一必降 ${r + 1} 道九霄神雷重创高危妖邪并大幅削减妖王破防`,
  },
  {
    id: 'taiji_stasis',
    name: '太极化煞',
    tag: '仙法缓弹',
    rarity: 'immortal',
    maxRank: 2,
    accent: '#7ef3ff',
    describe: (r) => `破阵消弹≥3颗时令敌弹减速60%持续 ${(1.2 + r * 0.5).toFixed(1)} 秒，且下击伤害+25%`,
  },
  {
    id: 'dragon_stride',
    name: '游龙踏虚',
    tag: '仙法走位',
    rarity: 'immortal',
    maxRank: 2,
    accent: '#ffae52',
    describe: (r) => `累计移步110px蓄满游龙势，下次破阵半径+${18 + r * 6}%、伤害+${30 + r * 15}%`,
  },
];

export const SKILL_MAP: Record<SkillId, SkillDef> = SKILL_DEFS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<SkillId, SkillDef>,
);

const RARITY_ORDER: readonly SkillRarity[] = ['common', 'spirit', 'treasure', 'immortal'];

/** Compute rarity sampling weights for skill drafts across run progression and jiyuan meta level. */
export function getSkillRarityWeights(
  playerLevel: number,
  waveNumber: number,
  jiyuanLevel = 0,
): Record<SkillRarity, number> {
  let weights: Record<SkillRarity, number>;
  if (playerLevel <= 3 && waveNumber <= 2) {
    weights = { common: 54, spirit: 32, treasure: 12, immortal: 2 };
  } else if (playerLevel <= 6 && waveNumber <= 4) {
    weights = { common: 34, spirit: 36, treasure: 23, immortal: 7 };
  } else {
    weights = { common: 18, spirit: 32, treasure: 34, immortal: 16 };
  }

  if (jiyuanLevel > 0) {
    const immortalBonus = 1.5 * jiyuanLevel;
    const treasureBonus = 2 * jiyuanLevel;
    weights.immortal += immortalBonus;
    weights.treasure += treasureBonus;
    weights.common = Math.max(8, weights.common - (immortalBonus + treasureBonus));
  }

  return weights;
}

function clampRand(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1) return 0.999999999;
  return value;
}

function pickWeightedSkill(
  candidates: readonly SkillDef[],
  weights: Record<SkillRarity, number>,
  rand: () => number,
): SkillDef | null {
  if (candidates.length === 0) return null;
  const buckets: Record<SkillRarity, SkillDef[]> = {
    common: [],
    spirit: [],
    treasure: [],
    immortal: [],
  };
  for (const skill of candidates) {
    buckets[skill.rarity].push(skill);
  }

  const activeRarities = RARITY_ORDER.filter((r) => buckets[r].length > 0);
  if (activeRarities.length === 0) return null;

  let totalWeight = 0;
  for (const r of activeRarities) {
    totalWeight += Math.max(0, weights[r]);
  }

  let chosenRarity = activeRarities[activeRarities.length - 1];
  if (totalWeight <= 0) {
    const rIdx = Math.min(
      activeRarities.length - 1,
      Math.floor(clampRand(rand()) * activeRarities.length),
    );
    chosenRarity = activeRarities[rIdx];
  } else {
    let cursor = clampRand(rand()) * totalWeight;
    for (const r of activeRarities) {
      const w = Math.max(0, weights[r]);
      if (cursor < w) {
        chosenRarity = r;
        break;
      }
      cursor -= w;
    }
  }

  const bucket = buckets[chosenRarity];
  const idx = Math.min(bucket.length - 1, Math.floor(clampRand(rand()) * bucket.length));
  return bucket[idx] ?? null;
}

/** Roll distinct non-maxed skill choices weighted by rarity tier, capping immortal cards at 1 per draft. */
export function rollWeightedSkillChoices(opts: {
  ranks: Partial<Record<SkillId, number>>;
  count: number;
  exclude?: SkillId[];
  playerLevel: number;
  waveNumber: number;
  jiyuanLevel?: number;
  guaranteedMinRarity?: 'treasure' | null;
  rand: () => number;
}): SkillId[] {
  const count = Math.max(0, Math.floor(opts.count));
  if (count === 0) return [];

  const nonMaxed = SKILL_DEFS.filter((s) => (opts.ranks[s.id] ?? 0) < s.maxRank);
  if (nonMaxed.length === 0) return [];

  const excludeSet = new Set<SkillId>(opts.exclude ?? []);
  const unexcluded = nonMaxed.filter((s) => !excludeSet.has(s.id));

  const maxDraftableFrom = (list: readonly SkillDef[]): number => {
    let nonImmortal = 0;
    let immortal = 0;
    for (const s of list) {
      if (s.rarity === 'immortal') immortal += 1;
      else nonImmortal += 1;
    }
    return nonImmortal + Math.min(1, immortal);
  };

  const useUnexcludedOnly = maxDraftableFrom(unexcluded) >= count;
  const effectivePool = useUnexcludedOnly ? unexcluded : nonMaxed;
  const weights = getSkillRarityWeights(
    opts.playerLevel,
    opts.waveNumber,
    opts.jiyuanLevel ?? 0,
  );

  const chosen: SkillDef[] = [];
  const chosenIds = new Set<SkillId>();
  let hasImmortal = false;

  const pickNextFrom = (sourcePool: readonly SkillDef[]): boolean => {
    const candidates = sourcePool.filter(
      (s) => !chosenIds.has(s.id) && (!hasImmortal || s.rarity !== 'immortal'),
    );
    const picked = pickWeightedSkill(candidates, weights, opts.rand);
    if (!picked) return false;
    chosen.push(picked);
    chosenIds.add(picked.id);
    if (picked.rarity === 'immortal') hasImmortal = true;
    return true;
  };

  while (chosen.length < count) {
    if (!pickNextFrom(unexcluded)) break;
  }
  if (!useUnexcludedOnly) {
    while (chosen.length < count) {
      if (!pickNextFrom(nonMaxed)) break;
    }
  }

  if (
    opts.guaranteedMinRarity === 'treasure' &&
    chosen.length > 0 &&
    !chosen.some((s) => s.rarity === 'treasure' || s.rarity === 'immortal')
  ) {
    const highPool = effectivePool.filter(
      (s) =>
        !chosenIds.has(s.id) &&
        (s.rarity === 'treasure' || s.rarity === 'immortal') &&
        (!hasImmortal || s.rarity !== 'immortal'),
    );
    const guaranteed = pickWeightedSkill(highPool, weights, opts.rand);
    if (guaranteed) {
      let replaceIdx = chosen.length - 1;
      for (let i = chosen.length - 1; i >= 0; i--) {
        if (excludeSet.has(chosen[i].id)) {
          replaceIdx = i;
          break;
        }
      }
      chosen[replaceIdx] = guaranteed;
    }
  }

  return chosen.map((s) => s.id);
}
