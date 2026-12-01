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
  | 'stone_magnet';

export interface SkillDef {
  id: SkillId;
  name: string;
  tag: string;
  maxRank: number;
  accent: string;
  describe: (nextRank: number) => string;
}

export const SKILL_DEFS: SkillDef[] = [
  {
    id: 'sword_echo',
    name: '剑意余波',
    tag: '双重阵波',
    maxRank: 3,
    accent: '#e8c368',
    describe: (r) => `破阵后 0.24 秒再震一次内环，造成 ${25 + r * 20}% 伤害`,
  },
  {
    id: 'spirit_vortex',
    name: '吸灵漩涡',
    tag: '聚怪控场',
    maxRank: 3,
    accent: '#59d2b0',
    describe: (r) => `蓄力时牵引阵外妖邪向内聚拢（牵引力 +${r * 45}%）`,
  },
  {
    id: 'bullet_needle',
    name: '破弹化刃',
    tag: '以彼之道',
    maxRank: 3,
    accent: '#ff7b5c',
    describe: (r) => `消除敌弹时化为飞剑追刺妖邪（每剑 ${9 + r * 5} 伤）`,
  },
  {
    id: 'thunder_chain',
    name: '雷劫连锁',
    tag: '连爆清屏',
    maxRank: 3,
    accent: '#a985ff',
    describe: (r) => `连环爆破半径 +${r * 22}%，连锁伤害额外提升`,
  },
  {
    id: 'golden_window',
    name: '临界延展',
    tag: '天人合一',
    maxRank: 3,
    accent: '#ffd463',
    describe: (r) => `「天人合一」门槛提前 ${r * 5}% 且暴击倍率提升`,
  },
  {
    id: 'swift_step',
    name: '缩地成寸',
    tag: '身法灵动',
    maxRank: 3,
    accent: '#68d5e8',
    describe: (r) => `常规与蓄力期间移动速度 +${r * 14}%`,
  },
  {
    id: 'blood_tribulation',
    name: '渡劫回春',
    tag: '连杀续航',
    maxRank: 3,
    accent: '#76e07f',
    describe: (r) => `单次破阵连杀满 ${Math.max(3, 6 - r)} 敌时回复 1 点气血`,
  },
  {
    id: 'golden_bell',
    name: '护体金钟',
    tag: '免伤保命',
    maxRank: 3,
    accent: '#f5be49',
    describe: (r) => `每波开始凝聚 ${r >= 3 ? 2 : 1} 层金钟护盾抵御一次伤害`,
  },
  {
    id: 'ink_decoy',
    name: '残影替身',
    tag: '诱敌脱身',
    maxRank: 3,
    accent: '#c29bff',
    describe: (r) => `松手破阵在原地留下 ${(1.2 + r * 0.6).toFixed(1)} 秒替身吸引敌群`,
  },
  {
    id: 'armor_pierce',
    name: '破甲真伤',
    tag: '克制妖王',
    maxRank: 3,
    accent: '#ff964f',
    describe: (r) => `对铁甲护盾与妖王破防条伤害额外 +${r * 35}%`,
  },
  {
    id: 'quick_gather',
    name: '聚灵提速',
    tag: '快意连发',
    maxRank: 3,
    accent: '#6be6c1',
    describe: (r) => `聚灵阵扩张与蓄力速度提升 +${r * 16}%`,
  },
  {
    id: 'stone_magnet',
    name: '灵石磁场',
    tag: '收益倍增',
    maxRank: 3,
    accent: '#f0cf7b',
    describe: (r) => `灵气拾取范围 +${r * 55}%，本局灵石收益 +${r * 25}%`,
  },
];

export const SKILL_MAP: Record<SkillId, SkillDef> = SKILL_DEFS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<SkillId, SkillDef>,
);
