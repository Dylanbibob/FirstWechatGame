import type {
  GlobalLeaderboardProvider,
  GlobalLeaderboardSnapshot,
  LeaderboardTab,
} from '../platform/types';

const DAOIST_PREFIXES = [
  '青崖',
  '玄溟',
  '紫霄',
  '太微',
  '凌云',
  '玉衡',
  '丹霞',
  '沧澜',
  '天枢',
  '扶摇',
  '星河',
  '鹤唳',
] as const;

const DAOIST_TITLES = [
  '散人',
  '真人',
  '剑修',
  '道子',
  '灵尊',
  '居士',
  '行者',
  '清客',
] as const;

/**
 * Generates a deterministic Xianxia Daoist alias from a player identifier seed
 * so future global leaderboards can display flavorful anonymized callsigns.
 */
export function generateDaoistAlias(seed: string): string {
  const clean = (seed || '').trim() || 'lingzhen';
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unsigned = hash >>> 0;
  const prefix = DAOIST_PREFIXES[unsigned % DAOIST_PREFIXES.length];
  const title = DAOIST_TITLES[(unsigned >>> 8) % DAOIST_TITLES.length];
  const tag = String((unsigned >>> 16) % 100).padStart(2, '0');
  return `${prefix}${title}·${tag}`;
}

/**
 * Placeholder global leaderboard provider used when ENABLE_GLOBAL_LEADERBOARD is false
 * or before CloudBase / backend APIs are provisioned.
 */
export function createNoopGlobalLeaderboardProvider(): GlobalLeaderboardProvider {
  return {
    isEnabled(): boolean {
      return false;
    },
    async submitScore(): Promise<boolean> {
      return false;
    },
    async fetchBoard(tab: LeaderboardTab): Promise<GlobalLeaderboardSnapshot> {
      return {
        enabled: false,
        tab,
        entries: [],
        selfRank: null,
        updatedAtMs: Date.now(),
      };
    },
  };
}
