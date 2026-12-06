import type { SkillRarity } from '../config/skills';
import type { Rect } from './types';
import { traceRoundRectPath } from './uiPrimitives';

export type DamagePopTier = 'normal' | 'resisted' | 'chain' | 'golden' | 'boss_weak';

export const DAMAGE_POP_CAPACITY = 36;
export const NORMAL_POP_MAX_PER_TICK = 6;
export const STREAK_DECAY_SEC = 2.2;

const FONT_SANS = '"PingFang SC", "Microsoft YaHei", sans-serif';
const CHAIN_ARC_SCRATCH = new Float32Array(12);
const MILESTONES: readonly [number, string, string, number, number][] = [
  [20, '一念封魔!', '#ffae52', 4, 1.0],
  [10, '连破十煞!', '#ffd463', 3, 0.95],
  [5, '连破五煞!', '#6ce6c1', 2, 0.85],
];

const clamp01 = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 1 : v);

function nextPoolRand(pool: DamagePopPool, rand?: () => number): number {
  if (rand) return rand();
  pool.seed = (Math.imul(pool.seed, 1664525) + 1013904223) >>> 0;
  return pool.seed / 4294967296;
}

function strokeFillText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fill: string,
  stroke: string,
  lw: number,
  maxW?: number,
): void {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lw;
  ctx.strokeText(text, x, y, maxW);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y, maxW);
}

function drawSlantedBand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  skew: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w - skew, y + h);
  ctx.lineTo(x - skew, y + h);
  ctx.closePath();
  ctx.fill();
}

// ---- 1. Preallocated 36-Slot Damage Number Ring Buffer (Zero GC) ----

export interface DamagePopSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  text: string;
  tier: DamagePopTier;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  strokeColor: string;
  highlight: boolean;
}

export interface DamagePopPool {
  slots: DamagePopSlot[];
  cursor: number;
  normalThisTick: number;
  seed: number;
}

export function createDamagePopPool(): DamagePopPool {
  const slots: DamagePopSlot[] = new Array(DAMAGE_POP_CAPACITY);
  for (let i = 0; i < DAMAGE_POP_CAPACITY; i++) {
    slots[i] = {
      active: false, x: 0, y: 0, vx: 0, vy: 0, text: '', tier: 'normal',
      life: 0, maxLife: 0.56, size: 12, color: '#f5ebd6', strokeColor: '#09080c', highlight: false,
    };
  }
  return { slots, cursor: 0, normalThisTick: 0, seed: 0x9e3779b9 };
}

export function resetDamagePopPool(pool: DamagePopPool): void {
  for (let i = 0; i < pool.slots.length; i++) pool.slots[i].active = false;
  pool.cursor = 0;
  pool.normalThisTick = 0;
}

export function formatDamageValue(amount: number): string {
  const n = Math.max(1, Math.round(amount));
  return n >= 10000 ? `${(n / 10000).toFixed(1)}万` : String(n);
}

export function spawnDamagePop(
  pool: DamagePopPool,
  x: number,
  y: number,
  amount: number,
  tier: DamagePopTier,
  opts?: { prefix?: string; chainDepth?: number; rand?: () => number },
): boolean {
  const isLow = tier === 'normal' || tier === 'resisted';
  if (isLow) {
    if (pool.normalThisTick >= NORMAL_POP_MAX_PER_TICK) return false;
    pool.normalThisTick += 1;
  }

  const cap = pool.slots.length;
  let idx = pool.cursor;
  if (isLow && pool.slots[idx].active && pool.slots[idx].highlight) {
    for (let k = 1; k < cap; k++) {
      const probe = (idx + k) % cap;
      if (!pool.slots[probe].active || !pool.slots[probe].highlight) {
        idx = probe;
        break;
      }
    }
    if (pool.slots[idx].active && pool.slots[idx].highlight) return false;
  }

  pool.cursor = (idx + 1) % cap;
  const s = pool.slots[idx];
  const r1 = nextPoolRand(pool, opts?.rand);
  const r2 = nextPoolRand(pool, opts?.rand);
  const sign = r1 < 0.5 ? -1 : 1;
  const fracX = (r1 * 2) % 1;
  const depth = Math.max(1, opts?.chainDepth ?? 1);
  const hi = tier === 'golden' || tier === 'boss_weak';

  s.active = true;
  s.x = x + sign * (3 + fracX * 5);
  s.y = y - 6;
  s.vx = sign * (32 + fracX * 23);
  s.vy = -(hi ? 112 + r2 * 28 : 95 + r2 * 40);
  s.text = (opts?.prefix ?? '') + formatDamageValue(amount);
  s.tier = tier;
  s.highlight = hi;
  s.strokeColor = tier === 'boss_weak' ? '#9e1f2d' : '#09080c';

  if (tier === 'boss_weak') {
    s.size = amount >= 260 ? 24 : 21; s.color = '#fff3b8'; s.maxLife = 0.8;
  } else if (tier === 'golden') {
    s.size = amount >= 200 ? 22 : amount >= 100 ? 19 : 17; s.color = '#ffd463'; s.maxLife = 0.72;
  } else if (tier === 'chain') {
    s.size = Math.min(18, 13 + depth); s.color = depth >= 3 ? '#68d5e8' : '#a985ff'; s.maxLife = 0.64;
  } else if (tier === 'resisted') {
    s.size = 11; s.color = '#9ea3b0'; s.maxLife = 0.48;
  } else {
    s.size = 12; s.color = '#f5ebd6'; s.maxLife = 0.56;
  }
  s.life = s.maxLife;
  return true;
}

export function stepDamagePopPool(pool: DamagePopPool, dt: number): void {
  pool.normalThisTick = 0;
  if (dt <= 0) return;
  for (let i = 0; i < pool.slots.length; i++) {
    const s = pool.slots[i];
    if (!s.active) continue;
    s.life -= dt;
    if (s.life <= 0) { s.active = false; continue; }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 320 * dt;
    s.vx *= 0.985;
  }
}

export function drawDamagePopPool(
  ctx: CanvasRenderingContext2D,
  pool: DamagePopPool,
  view?: { camX: number; camY: number; viewW: number; viewH: number },
): void {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    const wantHi = pass === 1;
    for (let i = 0; i < pool.slots.length; i++) {
      const s = pool.slots[i];
      if (!s.active || s.highlight !== wantHi) continue;
      if (view && (s.x + 42 < view.camX || s.x - 42 > view.camX + view.viewW ||
        s.y + 32 < view.camY || s.y - 32 > view.camY + view.viewH)) continue;
      const elapsed = s.maxLife - s.life;
      const t = elapsed < 0.12 ? elapsed / 0.12 : 1;
      const scale = t < 1 ? 1.55 - 0.55 * (1 - (1 - t) * (1 - t)) : 1;
      ctx.save();
      ctx.translate(s.x, s.y);
      if (scale !== 1) ctx.scale(scale, scale);
      ctx.globalAlpha = clamp01(s.life / Math.max(0.05, s.maxLife * 0.34));
      ctx.font = `bold ${s.size}px ${FONT_SANS}`;
      if (s.tier === 'boss_weak') {
        ctx.strokeStyle = '#09080c';
        ctx.lineWidth = Math.max(4.6, s.size * 0.26);
        ctx.strokeText(s.text, 0, 0);
        strokeFillText(ctx, s.text, 0, 0, s.color, s.strokeColor, Math.max(2.6, s.size * 0.14));
      } else {
        strokeFillText(ctx, s.text, 0, 0, s.color, s.strokeColor, s.highlight ? Math.max(3.2, s.size * 0.2) : 2.1);
      }
      if (s.highlight) {
        const cy = -s.size * 0.62;
        const r = s.tier === 'boss_weak' ? 3.2 : 2.5;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, cy - r); ctx.lineTo(r * 0.7, cy);
        ctx.lineTo(0, cy + r); ctx.lineTo(-r * 0.7, cy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

// ---- 2. Streak HUD Pill & Guofeng Ink-Brush Callout Banner ----

export interface StreakBannerState {
  streak: number;
  peakStreak: number;
  streakTimer: number;
  streakPopTimer: number;
  lastMilestone: number;
  bannerText: string;
  bannerSub: string;
  bannerColor: string;
  bannerPriority: number;
  bannerTimer: number;
  bannerDuration: number;
}

export function resetStreakBannerState(state: StreakBannerState): void {
  state.streak = 0; state.peakStreak = 0; state.streakTimer = 0;
  state.streakPopTimer = 0; state.lastMilestone = 0;
  state.bannerText = ''; state.bannerSub = ''; state.bannerColor = '#ffd463';
  state.bannerPriority = 0; state.bannerTimer = 0; state.bannerDuration = 0.9;
}

export function createStreakBannerState(): StreakBannerState {
  const s = {} as StreakBannerState;
  resetStreakBannerState(s);
  return s;
}

export function triggerCalloutBanner(
  state: StreakBannerState,
  text: string,
  opts?: { sub?: string; color?: string; durationSec?: number; priority?: number },
): boolean {
  const priority = opts?.priority ?? 2;
  if (state.bannerTimer > 0 && priority < state.bannerPriority) return false;
  const dur = Math.max(0.25, opts?.durationSec ?? 0.92);
  state.bannerText = text;
  state.bannerSub = opts?.sub ?? '';
  state.bannerColor = opts?.color ?? '#ffd463';
  state.bannerPriority = priority;
  state.bannerTimer = dur;
  state.bannerDuration = dur;
  return true;
}

export function recordStreakKill(state: StreakBannerState, count = 1): string | null {
  state.streak += Math.max(1, Math.floor(count));
  if (state.streak > state.peakStreak) state.peakStreak = state.streak;
  state.streakTimer = STREAK_DECAY_SEC;
  state.streakPopTimer = 0.16;

  const n = state.streak;
  const decade = Math.floor(n / 10) * 10;
  if (n >= 30 && decade > state.lastMilestone) {
    state.lastMilestone = decade;
    triggerCalloutBanner(state, '万煞俱灭!', { sub: `连破 x${n}`, color: '#ff5c8a', priority: 4, durationSec: 1.05 });
    return '万煞俱灭!';
  }
  for (let i = 0; i < MILESTONES.length; i++) {
    const [th, msg, color, priority, durationSec] = MILESTONES[i];
    if (n >= th && state.lastMilestone < th) {
      state.lastMilestone = th;
      triggerCalloutBanner(state, msg, { sub: `连破 x${n}`, color, priority, durationSec });
      return msg;
    }
  }
  return null;
}

export function stepStreakBanner(state: StreakBannerState, dt: number): void {
  if (dt <= 0) return;
  if (state.streakPopTimer > 0) state.streakPopTimer = Math.max(0, state.streakPopTimer - dt);
  if (state.streakTimer > 0 && (state.streakTimer -= dt) <= 0) {
    state.streakTimer = 0; state.streak = 0; state.lastMilestone = 0;
  }
  if (state.bannerTimer > 0 && (state.bannerTimer -= dt) <= 0) {
    state.bannerTimer = 0; state.bannerPriority = 0; state.bannerText = ''; state.bannerSub = '';
  }
}

export function drawStreakHudPill(
  ctx: CanvasRenderingContext2D,
  state: StreakBannerState,
  x: number,
  y: number,
  maxW = 114,
): void {
  if (state.streak < 2 || state.streakTimer <= 0) return;
  const color = state.streak >= 20 ? '#ff6b7a' : state.streak >= 10 ? '#ffd463' : state.streak >= 5 ? '#6ce6c1' : '#f5ebd6';
  const w = Math.max(72, Math.min(maxW, 108));
  const h = 25;
  const pop = 1 + (state.streakPopTimer / 0.16) * 0.2;

  ctx.save();
  ctx.translate(x + w * 0.5, y + h * 0.5);
  if (pop > 1.001) ctx.scale(pop, pop);
  const rx = -w * 0.5;
  const ry = -h * 0.5;
  traceRoundRectPath(ctx, { x: rx, y: ry, w, h }, 6);
  ctx.fillStyle = 'rgba(11, 10, 15, 0.88)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = state.streak >= 10 ? 1.8 : 1.3;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.font = `bold 13px ${FONT_SANS}`;
  ctx.fillText(`连破 x${state.streak}`, 0, -1, w - 12);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(rx + 6, ry + h - 4.5, w - 12, 2.5);
  ctx.fillStyle = color;
  ctx.fillRect(rx + 6, ry + h - 4.5, (w - 12) * clamp01(state.streakTimer / STREAK_DECAY_SEC), 2.5);
  ctx.restore();
}

export function drawCalloutBanner(
  ctx: CanvasRenderingContext2D,
  state: StreakBannerState,
  centerX: number,
  topBannerY: number,
  maxW: number,
): void {
  if (state.bannerTimer <= 0 || !state.bannerText) return;
  const slamT = clamp01((state.bannerDuration - state.bannerTimer) / 0.12);
  const scale = 1.35 - 0.35 * (1 - (1 - slamT) * (1 - slamT));
  const hasSub = state.bannerSub.length > 0;
  const h = hasSub ? 42 : 30;
  const bw = Math.max(140, Math.min(maxW, 248));
  const hw = bw * 0.5;
  const hh = h * 0.5;

  ctx.save();
  ctx.translate(centerX, topBannerY + hh);
  ctx.scale(scale, scale);
  ctx.globalAlpha = clamp01(state.bannerTimer / 0.22);
  ctx.fillStyle = 'rgba(10, 9, 14, 0.9)';
  drawSlantedBand(ctx, -hw + 14, -hh, bw - 14, h, 14);

  ctx.strokeStyle = state.bannerColor;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-hw + 14, -hh); ctx.lineTo(hw, -hh);
  ctx.moveTo(-hw, hh); ctx.lineTo(hw - 14, hh);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.font = 'bold 18px serif';
  strokeFillText(ctx, state.bannerText, 0, hasSub ? -6.5 : 0.5, state.bannerColor, '#09080c', 3.2, bw - 28);
  if (hasSub) {
    ctx.font = `bold 11.5px ${FONT_SANS}`;
    ctx.fillStyle = '#f5ebd6';
    ctx.fillText(state.bannerSub, 0, 11.5, bw - 32);
  }
  ctx.restore();
}

// ---- 3. Zero-GC Chain Arc Scratch & Motion Helpers ----

export function fillChainArcPoints(
  x1: number, y1: number, x2: number, y2: number, seed: number, lifeRatio: number,
): Float32Array {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const amp = Math.min(18, len * 0.18) * lifeRatio;
  CHAIN_ARC_SCRATCH[0] = x1;
  CHAIN_ARC_SCRATCH[1] = y1;
  for (let k = 1; k <= 4; k++) {
    const j = Math.sin(seed * 13.7 + k * 4.3) * amp;
    CHAIN_ARC_SCRATCH[k * 2] = x1 + dx * k * 0.2 - (dy / len) * j;
    CHAIN_ARC_SCRATCH[k * 2 + 1] = y1 + dy * k * 0.2 + (dx / len) * j;
  }
  CHAIN_ARC_SCRATCH[10] = x2;
  CHAIN_ARC_SCRATCH[11] = y2;
  return CHAIN_ARC_SCRATCH;
}

export function drawGroundShadow(
  ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, alpha = 0.42,
): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = '#05060a';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function computeHitSquash(
  hitFlashFrames: number,
  maxFlashFrames: number,
  out?: { sx: number; sy: number },
): { sx: number; sy: number } {
  let sx = 1;
  let sy = 1;
  if (hitFlashFrames > 0 && maxFlashFrames > 0) {
    const u = 1 - clamp01(hitFlashFrames / maxFlashFrames);
    if (u < 0.55) {
      const k = u / 0.55;
      sx = 1.28 - 0.34 * k;
      sy = 0.76 + 0.31 * k;
    } else {
      const k = (u - 0.55) / 0.45;
      sx = 0.94 + 0.06 * k;
      sy = 1.07 - 0.07 * k;
    }
  }
  if (out) { out.sx = sx; out.sy = sy; return out; }
  return { sx, sy };
}

export function computeHitStopJitter(
  hitStopFrames: number, hitStopMaxFrames: number, baseAmp: number, seed: number,
): number {
  if (hitStopFrames <= 0) return 0;
  return (Math.sin(hitStopFrames * 47 + seed) >= 0 ? 1 : -1) * baseAmp * clamp01(hitStopFrames / Math.max(1, hitStopMaxFrames));
}

export function stepTrailingValue(current: number, target: number, dt: number, speed = 2.6): number {
  return current <= target ? target : Math.max(target, current - (current - target) * Math.min(1, dt * speed) - dt * 0.02);
}

export function stepZoomPunch(offset: number, decayPerFrame = 0.84): number {
  const next = offset * decayPerFrame;
  return Math.abs(next) < 0.0008 ? 0 : next;
}

// ---- 4. Stateless Combat & UI Spectacle Helpers (Zero shadowBlur) ----

export function drawTalismanLockBrackets(
  ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, isGolden: boolean, timeSec: number,
): void {
  const r = radius + (isGolden ? 4 + Math.sin(timeSec * 16) * 1.1 : 9 + Math.sin(timeSec * 8) * 1.2);
  const arm = Math.max(5, Math.min(11, radius * 0.45));
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(-r, -r + arm); ctx.lineTo(-r, -r); ctx.lineTo(-r + arm, -r);
  ctx.moveTo(r - arm, -r); ctx.lineTo(r, -r); ctx.lineTo(r, -r + arm);
  ctx.moveTo(r, r - arm); ctx.lineTo(r, r); ctx.lineTo(r - arm, r);
  ctx.moveTo(-r + arm, r); ctx.lineTo(-r, r); ctx.lineTo(-r, r - arm);
  ctx.strokeStyle = 'rgba(9, 8, 12, 0.8)';
  ctx.lineWidth = isGolden ? 4.2 : 3.2;
  ctx.stroke();
  ctx.strokeStyle = isGolden ? '#ffd463' : '#f0d27a';
  ctx.lineWidth = isGolden ? 2.2 : 1.6;
  ctx.stroke();
  ctx.restore();
}

export function drawChargeRingJuice(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  chargeRatio: number,
  sweetRatio: number,
  isGolden: boolean,
  lockFlashFrames: number,
  lockedCount: number,
  timeSec: number,
): void {
  const cRatio = clamp01(chargeRatio);
  const sweep = clamp01(chargeRatio / Math.max(0.05, sweetRatio)) * Math.PI;
  const arcColor = isGolden ? '#ffd463' : '#6ce6c1';

  ctx.save();
  ctx.translate(x, y);
  if (sweep > 0.04) {
    ctx.strokeStyle = arcColor;
    ctx.globalAlpha = isGolden ? 0.92 : 0.65;
    ctx.lineWidth = isGolden ? 2.6 : 1.9;
    for (let k = 0; k < 2; k++) {
      const a0 = k === 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      ctx.beginPath();
      ctx.arc(0, 0, radius + 4.5, a0, a0 + sweep);
      ctx.stroke();
    }
  }

  const count = isGolden ? 10 : 6;
  const spd = 2.4 + cRatio * 3.1;
  ctx.strokeStyle = isGolden ? '#ffe68a' : '#88f5d6';
  ctx.lineCap = 'round';
  ctx.lineWidth = isGolden ? 1.8 : 1.3;
  for (let i = 0; i < count; i++) {
    const ph = (timeSec * spd + i * 0.37) % 1;
    const ang = (i / count) * Math.PI * 2 + timeSec * (isGolden ? 0.9 : 0.45);
    const headR = radius + 22 - ph * (radius * 0.65 + 22);
    const tailR = headR + 10 + cRatio * 8;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    ctx.globalAlpha = Math.sin(ph * Math.PI) * (isGolden ? 0.72 : 0.44);
    ctx.beginPath();
    ctx.moveTo(ca * tailR, sa * tailR);
    ctx.lineTo(ca * headR, sa * headR);
    ctx.stroke();
  }

  if (lockFlashFrames > 0) {
    const f = clamp01(lockFlashFrames / 8);
    ctx.globalAlpha = f * 0.9;
    ctx.strokeStyle = '#fff8dc';
    ctx.lineWidth = 3.8 * f;
    ctx.beginPath(); ctx.arc(0, 0, radius + (1 - f) * 14, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = f * 0.65;
    ctx.strokeStyle = '#ffd463';
    ctx.lineWidth = 2.2 * f;
    ctx.beginPath(); ctx.arc(0, 0, Math.max(8, radius - (1 - f) * 8), 0, Math.PI * 2); ctx.stroke();
  }

  if (lockedCount >= 3) {
    const by = -radius - 14;
    const pw = lockedCount >= 10 ? 40 : 34;
    ctx.globalAlpha = 0.95;
    traceRoundRectPath(ctx, { x: -pw * 0.5, y: by - 9, w: pw, h: 18 }, 9);
    ctx.fillStyle = 'rgba(10, 10, 14, 0.9)'; ctx.fill();
    ctx.strokeStyle = arcColor; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = arcColor;
    ctx.font = `bold 12px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`×${lockedCount}`, 0, by + 0.5);
  }
  ctx.restore();
}

export interface EdgeVignetteOptions {
  lowHpAlpha?: number;
  bossWeakAlpha?: number;
  perilAlpha?: number;
  feverAlpha?: number;
  timeSec: number;
}

function strokeVignetteBand(ctx: CanvasRenderingContext2D, w: number, h: number, color: string, s: number): void {
  if (s <= 0.01) return;
  ctx.strokeStyle = color;
  ctx.globalAlpha = s * 0.16; ctx.lineWidth = 26; ctx.strokeRect(13, 13, w - 26, h - 26);
  ctx.globalAlpha = s * 0.28; ctx.lineWidth = 11; ctx.strokeRect(5.5, 5.5, w - 11, h - 11);
  ctx.globalAlpha = s * 0.72; ctx.lineWidth = 2.4; ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
}

export function drawEdgeVignette(
  ctx: CanvasRenderingContext2D, width: number, height: number, opts: EdgeVignetteOptions,
): void {
  const t = opts.timeSec;
  const lowHp = clamp01(opts.lowHpAlpha ?? 0);
  const bossWeak = clamp01(opts.bossWeakAlpha ?? 0);
  const peril = clamp01(opts.perilAlpha ?? 0);
  const fever = clamp01(opts.feverAlpha ?? 0);
  if (lowHp + bossWeak + peril + fever <= 0.01) return;
  ctx.save();
  if (fever > 0.01) {
    const p = 0.7 + 0.3 * Math.sin(t * 13);
    strokeVignetteBand(ctx, width, height, p > 0.85 ? '#ffd463' : '#ff7b47', fever * p);
  } else if (bossWeak > 0.01) {
    strokeVignetteBand(ctx, width, height, '#ffd463', bossWeak * (0.72 + 0.28 * Math.sin(t * 8)));
  } else if (peril > 0.01) {
    strokeVignetteBand(ctx, width, height, '#ff5c8a', peril * (0.65 + 0.35 * Math.sin(t * 6.5)) * 0.75);
  }
  if (lowHp > 0.01) {
    strokeVignetteBand(ctx, width, height, '#ff3b5c', lowHp * (0.55 + 0.45 * Math.abs(Math.sin(t * 4.8))));
  }
  ctx.restore();
}

export function drawBossIntroOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  introFrames: number,
  title: string,
  name: string,
  accentColor: string,
  maxIntroFrames = 120,
): void {
  if (introFrames <= 0) return;
  const elapsed = Math.max(0, maxIntroFrames - introFrames);
  const inT = clamp01(elapsed / 10);
  const barT = Math.min(inT, clamp01(introFrames / 18));
  const barH = 22 * barT;

  ctx.save();
  ctx.fillStyle = 'rgba(8, 7, 12, 0.92)';
  ctx.fillRect(0, 0, width, barH);
  ctx.fillRect(0, height - barH, width, barH);
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = 0.75 * barT;
  ctx.fillRect(0, Math.max(0, barH - 1.5), width, 1.5);
  ctx.fillRect(0, height - barH, width, 1.5);

  if (elapsed < 88) {
    const slideX = (1 - inT) * 28;
    const cy = Math.round(height * 0.27);
    ctx.globalAlpha = Math.min(clamp01(elapsed / 8), clamp01((88 - elapsed) / 14));
    ctx.fillStyle = 'rgba(10, 9, 14, 0.86)';
    ctx.beginPath();
    ctx.moveTo(0, cy - 31); ctx.lineTo(width, cy - 27);
    ctx.lineTo(width, cy + 31); ctx.lineTo(0, cy + 27);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = accentColor; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, cy - 31); ctx.lineTo(width, cy - 27);
    ctx.moveTo(0, cy + 27); ctx.lineTo(width, cy + 31);
    ctx.stroke();

    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.fillStyle = accentColor;
    ctx.font = `bold 12.5px ${FONT_SANS}`;
    ctx.fillText(`— ${title} —`, width * 0.5 - slideX, cy - 15, width - 36);
    ctx.font = 'bold 26px serif';
    strokeFillText(ctx, name, width * 0.5 + slideX, cy + 10, '#fff5dc', '#09080c', 4, width - 36);
  }
  ctx.restore();
}

export function drawCardRarityGleam(
  ctx: CanvasRenderingContext2D, rect: Rect, radius: number, rarity: SkillRarity, elapsedMs: number,
): void {
  if (rarity !== 'treasure' && rarity !== 'immortal') return;
  const imm = rarity === 'immortal';
  const ph = Math.max(0, elapsedMs) % (imm ? 2200 : 2900);
  if (ph > 620) return;
  const t = ph / 620;
  const gx = rect.x - rect.h * 0.7 + (rect.w + rect.h * 1.4) * t;
  const skew = rect.h * 0.55;
  const wave = Math.sin(t * Math.PI);

  ctx.save();
  traceRoundRectPath(ctx, rect, radius);
  ctx.clip();
  ctx.fillStyle = imm ? '#fff8dc' : '#e6d2ff';
  ctx.globalAlpha = (imm ? 0.28 : 0.17) * wave;
  drawSlantedBand(ctx, gx, rect.y, imm ? 34 : 24, rect.h, skew);
  if (imm) {
    ctx.fillStyle = '#ffd463';
    ctx.globalAlpha = 0.22 * wave;
    drawSlantedBand(ctx, gx - 12, rect.y, 8, rect.h, skew);
  }
  ctx.restore();
}

export function computeStaggerSlideOffset(
  cardIndex: number,
  elapsedMs: number,
  opts?: { staggerMs?: number; durationMs?: number; distancePx?: number },
): { offsetY: number; alpha: number; interactive: boolean } {
  const local = Math.max(0, elapsedMs - cardIndex * (opts?.staggerMs ?? 55));
  const ease = 1 - Math.pow(1 - clamp01(local / Math.max(1, opts?.durationMs ?? 185)), 3);
  return {
    offsetY: Math.round((1 - ease) * (opts?.distancePx ?? 24) * 10) / 10,
    alpha: ease,
    interactive: elapsedMs >= 80,
  };
}

export function computeCountUpValue(target: number, elapsedMs: number, durationMs = 450): number {
  if (elapsedMs <= 0) return 0;
  return Math.round(target * (1 - Math.pow(1 - clamp01(elapsedMs / Math.max(1, durationMs)), 3)));
}

export function drawFeverGaugePill(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, ratio: number, active: boolean, timeSec: number,
): void {
  const r = clamp01(ratio);
  const h = 14;
  const fill = active ? (Math.sin(timeSec * 14) > 0 ? '#ffd463' : '#ff6e4a') : r >= 0.75 ? '#ffae52' : '#6ce6c1';
  ctx.save();
  traceRoundRectPath(ctx, { x, y, w, h }, 7);
  ctx.fillStyle = active ? 'rgba(54, 24, 12, 0.92)' : 'rgba(11, 12, 16, 0.86)';
  ctx.fill();
  ctx.strokeStyle = active ? '#ffd463' : 'rgba(216, 179, 102, 0.42)';
  ctx.lineWidth = active ? 1.5 : 1;
  ctx.stroke();

  if (r > 0.01) {
    traceRoundRectPath(ctx, { x: x + 2, y: y + 2, w: Math.max(6, (w - 4) * r), h: h - 4 }, 5);
    ctx.fillStyle = fill;
    ctx.globalAlpha = active ? 0.92 : 0.78;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `bold 10.5px ${FONT_SANS}`;
  const label = active ? '剑意狂潮!' : `剑意 ${Math.round(r * 100)}%`;
  strokeFillText(ctx, label, x + w * 0.5, y + h * 0.5 + 0.5, active ? '#fff8dc' : '#f2e6cf', '#09080c', 2.4, w - 8);
  ctx.restore();
}
