declare const __WECHAT_COMPLIANCE__: boolean | undefined;

/**
 * Compile-time WeChat review compliance flag.
 * - Enabled by default in `vite.wechat.config.ts` (`npm run build:wechat`).
 * - Disabled in browser dev/prod and Vitest unless built with `--mode compliance`.
 */
export const WECHAT_COMPLIANCE: boolean =
  typeof __WECHAT_COMPLIANCE__ === 'boolean' ? __WECHAT_COMPLIANCE__ : false;

export const COMPLIANCE_BLOCKED_HERO_IDS = ['teyoupu', 'matela'] as const;

export const COMPLIANCE_FORBIDDEN_STRINGS = [
  'MAGA',
  '特有谱',
  '马特拉',
  '宇宙大统领',
  '大统领',
  '星际殖民',
  '赌城',
  '实习牛马',
  '万佛大橘仙',
  'BIG! HUGE!',
  'Y-M-C-A',
  'kill -9',
  '404 BSOD',
] as const;

export function isHeroBlockedInCompliance(heroId: string): boolean {
  return (COMPLIANCE_BLOCKED_HERO_IDS as readonly string[]).includes(heroId);
}
