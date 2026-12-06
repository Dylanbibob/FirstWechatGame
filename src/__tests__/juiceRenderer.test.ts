import { describe, expect, it } from 'vitest';
import { COMPLIANCE_FORBIDDEN_STRINGS } from '../config/compliance';
import {
  DAMAGE_POP_CAPACITY,
  NORMAL_POP_MAX_PER_TICK,
  STREAK_DECAY_SEC,
  computeCountUpValue,
  computeHitSquash,
  computeHitStopJitter,
  computeStaggerSlideOffset,
  createDamagePopPool,
  createStreakBannerState,
  drawBossIntroOverlay,
  drawCalloutBanner,
  drawCardRarityGleam,
  drawChargeRingJuice,
  drawDamagePopPool,
  drawEdgeVignette,
  drawFeverGaugePill,
  drawGroundShadow,
  drawStreakHudPill,
  drawTalismanLockBrackets,
  fillChainArcPoints,
  formatDamageValue,
  recordStreakKill,
  resetDamagePopPool,
  resetStreakBannerState,
  spawnDamagePop,
  stepDamagePopPool,
  stepStreakBanner,
  stepTrailingValue,
  stepZoomPunch,
  triggerCalloutBanner,
} from '../game/juiceRenderer';

function createMockCanvasCtx(): {
  ctx: CanvasRenderingContext2D;
  shadowBlurWrites: number[];
  drawOps: number;
} {
  const shadowBlurWrites: number[] = [];
  let drawOps = 0;
  const noop = () => {
    drawOps += 1;
  };
  const raw: Record<string, unknown> = {
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    arcTo: noop,
    ellipse: noop,
    clip: noop,
    fill: noop,
    stroke: noop,
    fillRect: noop,
    strokeRect: noop,
    fillText: noop,
    strokeText: noop,
    measureText: (t: string) => ({ width: t.length * 8 }),
  };
  Object.defineProperty(raw, 'shadowBlur', {
    get: () => 0,
    set: (v: number) => {
      shadowBlurWrites.push(v);
    },
    enumerable: true,
  });
  return {
    ctx: raw as unknown as CanvasRenderingContext2D,
    shadowBlurWrites,
    get drawOps() {
      return drawOps;
    },
  };
}

describe('juiceRenderer', () => {
  describe('DamagePopPool', () => {
    it('enforces 36-slot fixed ring-buffer without unbounded growth', () => {
      const pool = createDamagePopPool();
      expect(pool.slots.length).toBe(DAMAGE_POP_CAPACITY);
      expect(DAMAGE_POP_CAPACITY).toBe(36);

      for (let i = 1; i <= 50; i++) {
        const ok = spawnDamagePop(pool, i * 2, i, i * 10, 'golden');
        expect(ok).toBe(true);
      }
      expect(pool.slots.length).toBe(36);
      const texts = pool.slots.map((s) => s.text);
      expect(texts).not.toContain('10');
      expect(texts).not.toContain('140');
      expect(texts).toContain('500');
      expect(texts).toContain('150');
    });

    it('throttles same-tick normal/resisted popups to 6 while always allowing golden, boss_weak, and chain', () => {
      const pool = createDamagePopPool();
      let normalAccepted = 0;
      for (let i = 0; i < 12; i++) {
        if (spawnDamagePop(pool, 0, 0, 15, i % 2 === 0 ? 'normal' : 'resisted')) {
          normalAccepted += 1;
        }
      }
      expect(normalAccepted).toBe(NORMAL_POP_MAX_PER_TICK);
      expect(spawnDamagePop(pool, 10, 10, 120, 'golden')).toBe(true);
      expect(spawnDamagePop(pool, 20, 20, 280, 'boss_weak')).toBe(true);
      expect(spawnDamagePop(pool, 30, 30, 55, 'chain', { chainDepth: 3 })).toBe(true);

      // Stepping resets per-tick throttle
      stepDamagePopPool(pool, 1 / 60);
      expect(spawnDamagePop(pool, 0, 0, 18, 'normal')).toBe(true);
    });

    it('protects active golden/boss_weak slots from eviction by normal pops', () => {
      const pool = createDamagePopPool();
      for (let i = 0; i < 36; i++) {
        spawnDamagePop(pool, 0, 0, 999, i === 0 ? 'boss_weak' : 'golden');
      }
      stepDamagePopPool(pool, 0.01);
      expect(spawnDamagePop(pool, 0, 0, 5, 'normal')).toBe(false);
      expect(pool.slots.every((s) => s.highlight)).toBe(true);

      resetDamagePopPool(pool);
      expect(pool.slots.every((s) => !s.active)).toBe(true);
    });

    it('simulates arc gravity physics and expires slots', () => {
      const pool = createDamagePopPool();
      spawnDamagePop(pool, 100, 100, 42, 'golden', { rand: () => 0.25 });
      const slot = pool.slots[0];
      const vy0 = slot.vy;
      expect(vy0).toBeLessThan(0);
      stepDamagePopPool(pool, 0.1);
      expect(slot.vy).toBeGreaterThan(vy0);
      expect(slot.y).toBeLessThan(100);

      stepDamagePopPool(pool, 2.0);
      expect(slot.active).toBe(false);
      expect(formatDamageValue(12500)).toBe('1.3万');
    });
  });

  describe('StreakBannerState', () => {
    it('fires milestone callouts at 5, 10, 20 and decays cleanly after window', () => {
      const st = createStreakBannerState();
      const seen: string[] = [];
      for (let i = 1; i <= 20; i++) {
        const msg = recordStreakKill(st, 1);
        if (msg) seen.push(msg);
      }
      expect(seen).toEqual(['连破五煞!', '连破十煞!', '一念封魔!']);
      expect(st.peakStreak).toBe(20);

      for (const msg of seen) {
        for (const forbidden of COMPLIANCE_FORBIDDEN_STRINGS) {
          expect(msg).not.toContain(forbidden);
        }
      }

      stepStreakBanner(st, STREAK_DECAY_SEC + 0.1);
      expect(st.streak).toBe(0);
      expect(st.lastMilestone).toBe(0);
      expect(st.bannerTimer).toBe(0);
    });

    it('respects callout priority overrides', () => {
      const st = createStreakBannerState();
      expect(triggerCalloutBanner(st, '剑意狂潮!', { priority: 5, durationSec: 1.0 })).toBe(true);
      expect(triggerCalloutBanner(st, '连破五煞!', { priority: 2, durationSec: 0.8 })).toBe(false);
      expect(st.bannerText).toBe('剑意狂潮!');

      expect(triggerCalloutBanner(st, '破防斩机!', { priority: 5, durationSec: 0.9 })).toBe(true);
      expect(st.bannerText).toBe('破防斩机!');

      resetStreakBannerState(st);
      expect(st.bannerText).toBe('');
      expect(st.bannerPriority).toBe(0);
    });
  });

  describe('Motion, squash & zero-GC helpers', () => {
    it('computes hit squash at rest, peak, and rebound without aliasing', () => {
      expect(computeHitSquash(0, 5)).toEqual({ sx: 1, sy: 1 });
      const peak = computeHitSquash(5, 5);
      expect(peak.sx).toBeCloseTo(1.28, 3);
      expect(peak.sy).toBeCloseTo(0.76, 3);
      const rebound = computeHitSquash(2, 5);
      expect(rebound.sx).toBeLessThan(1);
      expect(rebound.sy).toBeGreaterThan(1);

      const scratch = { sx: 0, sy: 0 };
      expect(computeHitSquash(0, 5, scratch)).toBe(scratch);
      expect(scratch).toEqual({ sx: 1, sy: 1 });
    });

    it('reuses a single Float32Array(12) for chain arc points', () => {
      const a = fillChainArcPoints(0, 0, 100, 0, 12.3, 1);
      const b = fillChainArcPoints(10, 20, 50, 80, 4.5, 0.5);
      expect(a).toBe(b);
      expect(a.length).toBe(12);
      expect(a[0]).toBe(10);
      expect(a[1]).toBe(20);
      expect(a[10]).toBe(50);
      expect(a[11]).toBe(80);
    });

    it('computes stagger slide, count-up, jitter, trailing bar, and zoom punch cleanly', () => {
      const c0 = computeStaggerSlideOffset(0, 0);
      expect(c0.offsetY).toBe(24);
      expect(c0.interactive).toBe(false);
      expect(computeStaggerSlideOffset(0, 85).interactive).toBe(true);
      expect(computeStaggerSlideOffset(2, 400).offsetY).toBe(0);

      expect(computeCountUpValue(1000, 0)).toBe(0);
      expect(computeCountUpValue(1000, 225)).toBeGreaterThan(500);
      expect(computeCountUpValue(1000, 500)).toBe(1000);

      expect(Math.abs(computeHitStopJitter(5, 5, 4, 1))).toBeCloseTo(4, 3);
      expect(Math.abs(computeHitStopJitter(1, 5, 4, 1))).toBeCloseTo(0.8, 3);
      expect(stepTrailingValue(1, 0.5, 0.1)).toBeLessThan(1);
      expect(stepTrailingValue(0.4, 0.5, 0.1)).toBe(0.5);
      expect(stepZoomPunch(0.05)).toBeCloseTo(0.042, 4);
      expect(stepZoomPunch(0.0005)).toBe(0);
    });
  });

  describe('Canvas 2D smoke rendering (zero throws, zero shadowBlur)', () => {
    it('renders every draw helper cleanly without touching shadowBlur', () => {
      const mock = createMockCanvasCtx();
      const { ctx } = mock;
      const pool = createDamagePopPool();
      spawnDamagePop(pool, 50, 60, 25, 'normal');
      spawnDamagePop(pool, 60, 60, 12, 'resisted');
      spawnDamagePop(pool, 70, 60, 88, 'chain', { chainDepth: 4 });
      spawnDamagePop(pool, 80, 60, 210, 'golden');
      spawnDamagePop(pool, 90, 60, 320, 'boss_weak');

      const streak = createStreakBannerState();
      recordStreakKill(streak, 10);

      expect(() => {
        drawDamagePopPool(ctx, pool, { camX: 0, camY: 0, viewW: 400, viewH: 800 });
        drawStreakHudPill(ctx, streak, 18, 90);
        drawCalloutBanner(ctx, streak, 195, 110, 300);
        drawGroundShadow(ctx, 100, 120, 18, 7);
        drawTalismanLockBrackets(ctx, 100, 100, 16, false, 1.2);
        drawTalismanLockBrackets(ctx, 100, 100, 16, true, 1.2);
        drawChargeRingJuice(ctx, 150, 200, 92, 0.88, 0.72, true, 6, 5, 2.3);
        drawEdgeVignette(ctx, 390, 844, {
          lowHpAlpha: 0.9,
          bossWeakAlpha: 0.8,
          perilAlpha: 0.5,
          feverAlpha: 1,
          timeSec: 1.5,
        });
        drawBossIntroOverlay(ctx, 390, 844, 100, '幽冥之主', '玄冥魔尊', '#eb6ad2');
        drawCardRarityGleam(ctx, { x: 20, y: 120, w: 340, h: 100 }, 12, 'common', 100);
        drawCardRarityGleam(ctx, { x: 20, y: 120, w: 340, h: 100 }, 12, 'treasure', 250);
        drawCardRarityGleam(ctx, { x: 20, y: 240, w: 340, h: 100 }, 12, 'immortal', 250);
        drawFeverGaugePill(ctx, 18, 82, 130, 0.82, false, 1.1);
        drawFeverGaugePill(ctx, 18, 82, 130, 0.65, true, 1.1);
      }).not.toThrow();

      expect(mock.shadowBlurWrites).toEqual([]);
      expect(mock.drawOps).toBeGreaterThan(50);
    });
  });
});
