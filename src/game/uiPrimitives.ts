import type { ViewportMetrics } from '../platform/types';
import type { Rect } from './types';

export type UiVectorIconKind =
  | 'guide_q'
  | 'sound_on'
  | 'sound_off'
  | 'haptic_on'
  | 'haptic_off'
  | 'pause'
  | 'forge'
  | 'codex'
  | 'meta'
  | 'rank';

export interface PlaqueRectOptions {
  radius?: number;
  topFill: string;
  bottomFill?: string;
  plinthColor?: string;
  plinthDepth?: number;
  pressed?: boolean;
  stroke?: string;
  lineWidth?: number;
  rimColor?: string;
  innerGlowStroke?: string;
}

export interface RecessedWellOptions {
  radius?: number;
  fill?: string;
  stroke?: string;
  lineWidth?: number;
  innerShadowColor?: string;
  bottomLipColor?: string;
}

export interface BossHudLayout {
  panelRect: Rect;
  barX: number;
  barY: number;
  barW: number;
  titleY: number;
  bottomY: number;
}

export interface GameplayHudLayout {
  hasCapsule: boolean;
  pauseRect: Rect;
  miniMapRect: Rect;
  rightClusterLeft: number;
  rightClusterBottom: number;
  boss: BossHudLayout;
}

export function traceRoundRectPath(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  radius: number,
): void {
  const rad = Math.max(0, Math.min(radius, r.w / 2, r.h / 2));
  ctx.beginPath();
  ctx.moveTo(r.x + rad, r.y);
  ctx.lineTo(r.x + r.w - rad, r.y);
  ctx.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + rad, rad);
  ctx.lineTo(r.x + r.w, r.y + r.h - rad);
  ctx.arcTo(r.x + r.w, r.y + r.h, r.x + r.w - rad, r.y + r.h, rad);
  ctx.lineTo(r.x + rad, r.y + r.h);
  ctx.arcTo(r.x, r.y + r.h, r.x, r.y + r.h - rad, rad);
  ctx.lineTo(r.x, r.y + rad);
  ctx.arcTo(r.x, r.y, r.x + rad, r.y, rad);
  ctx.closePath();
}

export function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  radius: number,
  fill: string,
  stroke?: string,
  lineWidth = 1.5,
): void {
  traceRoundRectPath(ctx, r, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

/**
 * 3-layer tactile plaque primitive (zero shadowBlur):
 * 1) Hard bottom plinth lip
 * 2) Vertical 2-stop lit body face
 * 3) Crisp 1px top inner rim highlight
 */
export function drawPlaqueRect(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  opts: PlaqueRectOptions,
): Rect {
  const radius = opts.radius ?? 10;
  const pressed = Boolean(opts.pressed);
  const baseDepth = Math.max(0, opts.plinthDepth ?? 3);
  const activeDepth = pressed ? Math.min(1, baseDepth) : baseDepth;
  const yOffset = pressed ? Math.max(0, baseDepth - activeDepth) : 0;

  const faceRect: Rect = {
    x: r.x,
    y: r.y + yOffset,
    w: r.w,
    h: Math.max(8, r.h - (baseDepth > 0 ? Math.min(2, baseDepth - 1) : 0)),
  };

  if (activeDepth > 0) {
    const plinthRect: Rect = {
      x: faceRect.x,
      y: faceRect.y + activeDepth,
      w: faceRect.w,
      h: faceRect.h,
    };
    traceRoundRectPath(ctx, plinthRect, radius);
    ctx.fillStyle = opts.plinthColor || 'rgba(7, 6, 10, 0.92)';
    ctx.fill();
  }

  traceRoundRectPath(ctx, faceRect, radius);
  if (opts.bottomFill && typeof ctx.createLinearGradient === 'function') {
    const grad = ctx.createLinearGradient(0, faceRect.y, 0, faceRect.y + faceRect.h);
    grad.addColorStop(0, opts.topFill);
    grad.addColorStop(1, opts.bottomFill);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = opts.topFill;
  }
  ctx.fill();

  // Top inner bevel highlight
  const rimInset = Math.min(radius, 8);
  if (faceRect.w > rimInset * 2 + 4 && opts.rimColor !== 'none') {
    ctx.save();
    ctx.strokeStyle = opts.rimColor || 'rgba(255, 246, 218, 0.24)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(faceRect.x + rimInset, faceRect.y + 1.5);
    ctx.lineTo(faceRect.x + faceRect.w - rimInset, faceRect.y + 1.5);
    ctx.stroke();
    ctx.restore();
  }

  if (opts.stroke) {
    traceRoundRectPath(ctx, faceRect, radius);
    ctx.strokeStyle = opts.stroke;
    ctx.lineWidth = opts.lineWidth ?? 1.6;
    ctx.stroke();
  }

  if (opts.innerGlowStroke && faceRect.w > 10 && faceRect.h > 10) {
    traceRoundRectPath(
      ctx,
      {
        x: faceRect.x + 3,
        y: faceRect.y + 3,
        w: faceRect.w - 6,
        h: faceRect.h - 6,
      },
      Math.max(4, radius - 2.5),
    );
    ctx.strokeStyle = opts.innerGlowStroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  return faceRect;
}

/**
 * Recessed dark well primitive (zero shadowBlur) for read-only displays
 * so non-interactive containers visually recede behind clickable plaques.
 */
export function drawRecessedWell(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  opts: RecessedWellOptions = {},
): void {
  const radius = opts.radius ?? 10;
  traceRoundRectPath(ctx, r, radius);
  ctx.fillStyle = opts.fill || 'rgba(11, 10, 14, 0.88)';
  ctx.fill();

  const inset = Math.min(radius, 8);
  if (r.w > inset * 2 + 4) {
    ctx.save();
    ctx.strokeStyle = opts.innerShadowColor || 'rgba(0, 0, 0, 0.56)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(r.x + inset, r.y + 1.4);
    ctx.lineTo(r.x + r.w - inset, r.y + 1.4);
    ctx.stroke();

    ctx.strokeStyle = opts.bottomLipColor || 'rgba(255, 244, 214, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(r.x + inset, r.y + r.h - 1);
    ctx.lineTo(r.x + r.w - inset, r.y + r.h - 1);
    ctx.stroke();
    ctx.restore();
  }

  if (opts.stroke) {
    traceRoundRectPath(ctx, r, radius);
    ctx.strokeStyle = opts.stroke;
    ctx.lineWidth = opts.lineWidth ?? 1.1;
    ctx.stroke();
  }
}

/**
 * Unified HUD safe-zone geometry across Pause, MiniMap, Boss Bar, and WeChat capsule.
 * Guarantees 0px overlap between Pause, MiniMap, Boss HUD, and top-left status on 320..430px viewports.
 */
export function computeGameplayHudLayout(
  viewport: ViewportMetrics,
  worldWidth = 1280,
  worldHeight = 1560,
): GameplayHudLayout {
  const hasCapsule = viewport.capsuleLeft < viewport.width - 40;
  const pauseW = 46;
  const pauseH = 46;
  const pauseX = viewport.width - pauseW - 14;
  const pauseY = hasCapsule
    ? Math.max(viewport.safeTop + 8, viewport.capsuleBottom + 4)
    : viewport.safeTop + 8;
  const pauseRect: Rect = { x: pauseX, y: pauseY, w: pauseW, h: pauseH };

  const mapW = 68;
  const mapH = Math.round((mapW * Math.max(1, worldHeight)) / Math.max(1, worldWidth));
  const mapX = viewport.width - mapW - 14;
  const mapY = pauseRect.y + pauseRect.h + 10;
  const miniMapRect: Rect = { x: mapX, y: mapY, w: mapW, h: mapH };

  const rightClusterLeft = Math.min(pauseRect.x, miniMapRect.x);
  const rightClusterBottom = miniMapRect.y + miniMapRect.h;

  // Boss panel sits strictly below Left Core HUD (safeTop + 74) and strictly left of right cluster
  const bossPanelY = hasCapsule
    ? Math.max(viewport.safeTop + 80, viewport.capsuleBottom + 6)
    : viewport.safeTop + 80;
  const maxRight = rightClusterLeft - 10;
  const panelW = Math.min(236, Math.max(168, maxRight - 18));
  const centeredX = Math.round((viewport.width - panelW) / 2);
  const panelX = Math.max(18, Math.min(centeredX, maxRight - panelW));
  const barW = panelW - 16;
  const barX = panelX + 8;
  const panelRect: Rect = {
    x: panelX,
    y: bossPanelY,
    w: panelW,
    h: 40,
  };

  return {
    hasCapsule,
    pauseRect,
    miniMapRect,
    rightClusterLeft,
    rightClusterBottom,
    boss: {
      panelRect,
      barX,
      barY: bossPanelY + 22,
      barW,
      titleY: bossPanelY + 11,
      bottomY: bossPanelY + panelRect.h,
    },
  };
}

/**
 * Shared Boss HUD safe geometry so WorldRenderer and UiRenderer never overlap.
 */
export function computeBossHudLayout(viewport: ViewportMetrics): BossHudLayout {
  return computeGameplayHudLayout(viewport).boss;
}

/**
 * Crisp DOM-free vector icons for buttons/tabs (#238 language-agnostic affordances).
 */
export function drawVectorUiIcon(
  ctx: CanvasRenderingContext2D,
  kind: UiVectorIconKind,
  cx: number,
  cy: number,
  size: number,
  color: string,
): void {
  const r = size * 0.45;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'pause') {
    const bw = Math.max(2.6, r * 0.34);
    const bh = r * 1.18;
    const gap = r * 0.3;
    ctx.fillRect(-gap - bw, -bh * 0.5, bw, bh);
    ctx.fillRect(gap, -bh * 0.5, bw, bh);
  } else if (kind === 'guide_q') {
    ctx.lineWidth = Math.max(2, size * 0.11);
    ctx.beginPath();
    ctx.arc(0, -r * 0.24, r * 0.42, Math.PI * 0.9, Math.PI * 2.18);
    ctx.quadraticCurveTo(r * 0.36, r * 0.08, 0, r * 0.28);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, r * 0.64, Math.max(1.4, size * 0.07), 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'sound_on' || kind === 'sound_off') {
    ctx.lineWidth = Math.max(1.7, size * 0.09);
    // Speaker body
    ctx.beginPath();
    ctx.moveTo(-r * 0.68, -r * 0.28);
    ctx.lineTo(-r * 0.32, -r * 0.28);
    ctx.lineTo(r * 0.08, -r * 0.64);
    ctx.lineTo(r * 0.08, r * 0.64);
    ctx.lineTo(-r * 0.32, r * 0.28);
    ctx.lineTo(-r * 0.68, r * 0.28);
    ctx.closePath();
    ctx.fill();

    if (kind === 'sound_on') {
      ctx.beginPath();
      ctx.arc(r * 0.16, 0, r * 0.38, -0.72, 0.72);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.16, 0, r * 0.68, -0.68, 0.68);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#ff7b5c';
      ctx.beginPath();
      ctx.moveTo(r * 0.28, -r * 0.32);
      ctx.lineTo(r * 0.76, r * 0.32);
      ctx.moveTo(r * 0.76, -r * 0.32);
      ctx.lineTo(r * 0.28, r * 0.32);
      ctx.stroke();
    }
  } else if (kind === 'haptic_on' || kind === 'haptic_off') {
    ctx.lineWidth = Math.max(1.6, size * 0.09);
    // Center device rectangle
    const pw = r * 0.56;
    const ph = r * 1.08;
    ctx.strokeRect(-pw * 0.5, -ph * 0.5, pw, ph);
    if (kind === 'haptic_on') {
      // Vibration waves on both sides
      ctx.beginPath();
      ctx.moveTo(-r * 0.56, -r * 0.35);
      ctx.lineTo(-r * 0.76, 0);
      ctx.lineTo(-r * 0.56, r * 0.35);
      ctx.moveTo(r * 0.56, -r * 0.35);
      ctx.lineTo(r * 0.76, 0);
      ctx.lineTo(r * 0.56, r * 0.35);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#ff7b5c';
      ctx.beginPath();
      ctx.moveTo(-r * 0.68, -r * 0.68);
      ctx.lineTo(r * 0.68, r * 0.68);
      ctx.stroke();
    }
  } else if (kind === 'forge') {
    // Hammer head + tilted handle
    ctx.rotate(-0.52);
    ctx.fillRect(-r * 0.12, -r * 0.1, r * 0.24, r * 0.92);
    ctx.fillRect(-r * 0.52, -r * 0.55, r * 1.04, r * 0.44);
  } else if (kind === 'codex') {
    // Open scroll / tome
    ctx.lineWidth = Math.max(1.6, size * 0.085);
    ctx.strokeRect(-r * 0.62, -r * 0.7, r * 1.24, r * 1.4);
    ctx.beginPath();
    ctx.moveTo(-r * 0.32, -r * 0.3);
    ctx.lineTo(r * 0.34, -r * 0.3);
    ctx.moveTo(-r * 0.32, 0);
    ctx.lineTo(r * 0.34, 0);
    ctx.moveTo(-r * 0.32, r * 0.3);
    ctx.lineTo(r * 0.18, r * 0.3);
    ctx.stroke();
  } else if (kind === 'meta') {
    // Lotus / meridian spark
    ctx.lineWidth = Math.max(1.6, size * 0.09);
    ctx.beginPath();
    ctx.moveTo(0, r * 0.75);
    ctx.lineTo(0, -r * 0.72);
    ctx.moveTo(0, r * 0.3);
    ctx.quadraticCurveTo(-r * 0.72, r * 0.15, -r * 0.62, -r * 0.35);
    ctx.quadraticCurveTo(-r * 0.1, -r * 0.2, 0, r * 0.3);
    ctx.moveTo(0, r * 0.3);
    ctx.quadraticCurveTo(r * 0.72, r * 0.15, r * 0.62, -r * 0.35);
    ctx.quadraticCurveTo(r * 0.1, -r * 0.2, 0, r * 0.3);
    ctx.stroke();
  } else if (kind === 'rank') {
    // Trophy cup
    ctx.lineWidth = Math.max(1.6, size * 0.09);
    ctx.beginPath();
    ctx.moveTo(-r * 0.52, -r * 0.65);
    ctx.lineTo(r * 0.52, -r * 0.65);
    ctx.lineTo(r * 0.34, r * 0.05);
    ctx.lineTo(-r * 0.34, r * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, r * 0.05);
    ctx.lineTo(0, r * 0.56);
    ctx.moveTo(-r * 0.44, r * 0.58);
    ctx.lineTo(r * 0.44, r * 0.58);
    ctx.stroke();
  }

  ctx.restore();
}

/** Shared card bounds for WeChat Friend Leaderboard sharedCanvas & fallback list. */
export function computeLeaderboardCardRect(
  viewport: Pick<ViewportMetrics, 'width' | 'height' | 'safeTop' | 'safeBottom'>,
): Rect {
  const summaryY = viewport.safeTop + 46;
  const tabY = summaryY + 76;
  const cardTop = tabY + 52;
  const footerY = viewport.height - viewport.safeBottom - 50;
  return {
    x: 20,
    y: cardTop,
    w: viewport.width - 40,
    h: Math.max(220, footerY - cardTop - 12),
  };
}
