import {
  ARTIFACT_DEFS,
  ARTIFACT_MAP,
  AWAKENED_AFFIXES,
  CODEX_MILESTONES,
  FURNACE_RECIPES,
  MAX_TEMPER_LEVEL,
  RARITY_META,
  SLOT_LABELS,
  computePowerBreakdown,
  getArtifactPower,
  type ArtifactDef,
  type ArtifactSlot,
  type OwnedArtifact,
} from '../config/artifacts';
import {
  ARTIFACT_VARIANTS,
  ARTIFACT_VARIANT_MAP,
  FORGE_RELICS,
  FORGE_RELIC_MAP,
  FURNACE_BOARD_PRESETS,
  type ArtifactVariantId,
} from '../config/forgeTax';
import { AnvilStageRenderer } from './anvilStageRenderer';
import type { GameEngine } from './engine';
import { canAffordCraft, getCodexCount, previewTemperOdds } from './forge';
import {
  ARTIFACT_INDEX,
  FORGE_RELIC_INDEX,
  FURNACE_INDEX,
  MATERIAL_INDEX,
  VARIANT_INLAY_INDEX,
  drawAtlasIcon,
  type SpriteBank,
} from './sprites';
import type { AnvilSessionState, AnvilVfxState, Rect } from './types';
import {
  drawRecessedWell,
  drawRoundRect,
  type UiVectorIconKind,
} from './uiPrimitives';

export { drawRoundRect } from './uiPrimitives';

export interface AnvilStageFxState {
  hitStopFrames: number;
  hammerPhase: 'idle' | 'windup' | 'snap' | 'rebound';
  hammerProgress: number;
  embryoSquashX: number;
  embryoSquashY: number;
  weldSlamTimer: number;
  stampScale: number;
  flashColor: string;
  flashFrames: number;
  pendingHammerClick: boolean;
  sparks: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    vy0?: number;
    life: number;
    maxLife: number;
    size: number;
    color: string;
  }>;
  rings: Array<{ r: number; maxR: number; life: number; maxLife: number; color: string }>;
  shards: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    rot: number;
    vrot: number;
    life: number;
    maxLife: number;
    color: string;
  }>;
  smokes: Array<{ x: number; y: number; vx: number; vy: number; r: number; life: number; maxLife: number }>;
  cashOutNotice: string;
}

export type EngineForgeView = Omit<GameEngine, 'forgeTab' | 'codexFilter'> & {
  forgeTab: 'craft' | 'relics' | 'temper';
  codexFilter: 'all' | ArtifactSlot | 'variants';
  anvilSession?: AnvilSessionState | null;
  anvilOddsDetailOpen?: boolean;
  anvilVfx?: AnvilVfxState;
  anvilStageFx?: AnvilStageFxState;
  forgeNoticeText?: string;
  forgeNoticeTimer?: number;
};

export type ButtonAddFn = (
  id: string,
  rect: Rect,
  label: string,
  opts?: {
    fill?: string;
    topFill?: string;
    bottomFill?: string;
    plinthColor?: string;
    stroke?: string;
    textColor?: string;
    subColor?: string;
    fontSize?: number;
    subLabel?: string;
    variant?: 'primary' | 'secondary' | 'subtle';
    icon?: UiVectorIconKind;
    radius?: number;
    innerGlowStroke?: string;
  },
) => void;

export interface ArtifactInlayVariants {
  variant?: ArtifactVariantId | null;
  secondaryVariant?: ArtifactVariantId | null;
}

export interface DrawArtifactWithInlaysOpts {
  useFlash?: boolean;
  weldSlamTimer?: number;
  squashX?: number;
  squashY?: number;
  alpha?: number;
}

// Re-exported from ./uiPrimitives for callers importing forgeUiRenderer

export function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 3,
): number {
  let line = '';
  let curY = y;
  let linesDrawn = 0;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const candidate = line + ch;
    if (ctx.measureText(candidate).width > maxWidth && line.length > 0) {
      if (linesDrawn + 1 >= maxLines) {
        const trimmed = line.slice(0, Math.max(1, line.length - 1)) + '…';
        ctx.fillText(trimmed, x, curY);
        return curY + lineHeight;
      }
      ctx.fillText(line, x, curY);
      curY += lineHeight;
      linesDrawn += 1;
      line = ch;
    } else {
      line = candidate;
    }
  }

  if (line.length > 0 && linesDrawn < maxLines) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

export function drawArtifactIcon(
  ctx: CanvasRenderingContext2D,
  def: ArtifactDef,
  cx: number,
  cy: number,
  size: number,
  unlocked: boolean,
  sprites: SpriteBank | null = null,
): void {
  const atlas = sprites?.getAtlas('artifacts');
  const iconIdx = ARTIFACT_INDEX[def.id];
  if (atlas && iconIdx !== undefined) {
    drawAtlasIcon(ctx, atlas, iconIdx, cx, cy, size * 1.18, {
      alpha: unlocked ? 1 : 0.24,
    });
    return;
  }

  const meta = RARITY_META[def.rarity];
  const color = unlocked ? meta.color : 'rgba(130, 126, 118, 0.35)';
  const r = size * 0.44;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = unlocked ? meta.bg : 'rgba(255, 255, 255, 0.04)';
  ctx.lineWidth = unlocked ? 1.8 : 1.2;

  if (def.slot === 'disk') {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
    ctx.stroke();
  } else if (def.slot === 'robe') {
    ctx.beginPath();
    ctx.moveTo(-r * 0.45, -r * 0.85);
    ctx.lineTo(0, -r * 0.45);
    ctx.lineTo(r * 0.45, -r * 0.85);
    ctx.lineTo(r * 0.95, -r * 0.15);
    ctx.lineTo(r * 0.55, r * 0.15);
    ctx.lineTo(r * 0.72, r * 0.9);
    ctx.lineTo(-r * 0.72, r * 0.9);
    ctx.lineTo(-r * 0.55, r * 0.15);
    ctx.lineTo(-r * 0.95, -r * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.05, r * 0.36, -0.45, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawSingleInlay(
  ctx: CanvasRenderingContext2D,
  variantId: ArtifactVariantId,
  isSecondary: boolean,
  isNewestWelded: boolean,
  size: number,
  unlocked: boolean,
  sprites: SpriteBank | null,
  nowSec: number,
  opts?: DrawArtifactWithInlaysOpts,
): void {
  const vDef = ARTIFACT_VARIANT_MAP[variantId];
  if (!vDef) return;

  const inlayAtlas = sprites?.getAtlas('variant_inlays') ?? null;
  const baseAlpha = unlocked ? (opts?.alpha ?? 1) : 0.28;

  const ox = isSecondary
    ? (Math.abs(vDef.mountOffset.x) < 0.04 ? 0.24 : -vDef.mountOffset.x * 0.85) * size
    : vDef.mountOffset.x * size;
  const oy = (isSecondary ? vDef.mountOffset.y * 0.9 : vDef.mountOffset.y) * size;
  let rot = isSecondary
    ? vDef.mountRotation + (vDef.mountOffset.x >= 0 ? -0.18 : 0.18)
    : vDef.mountRotation;
  let scale = vDef.mountScale * (isSecondary ? 0.92 : 1);

  let floatY = 0;
  let pulseX = 1;
  let pulseY = 1;

  switch (vDef.animMode) {
    case 'bob': {
      floatY = Math.sin(nowSec * 3.8 + (isSecondary ? 1.4 : 0)) * size * 0.045;
      break;
    }
    case 'pulse': {
      const wave = Math.sin(nowSec * 5.2 + (isSecondary ? 1.1 : 0));
      pulseX = 1 + wave * 0.085;
      pulseY = 1 - wave * 0.075;
      break;
    }
    case 'spin': {
      rot += nowSec * 6;
      break;
    }
    case 'steam':
    case 'glint':
      break;
  }

  const slamTimer = isNewestWelded ? (opts?.weldSlamTimer ?? 0) : 0;
  if (slamTimer > 0) {
    const t = 1 - Math.max(0, Math.min(1, slamTimer / 0.4));
    const slamScale =
      t < 0.35
        ? 2.05 - (t / 0.35) * 1.15
        : 0.9 + Math.sin(((t - 0.35) / 0.65) * Math.PI) * 0.22 + ((t - 0.35) / 0.65) * 0.1;
    scale *= slamScale;
  }

  const inlaySize = size * scale;

  ctx.save();
  ctx.translate(ox, oy + floatY);

  // UFO tractor beam cone glow (pure translucent polygon, zero shadowBlur)
  if (vDef.id === 'ufo_spaceship' && unlocked) {
    const coneAlpha = (0.14 + 0.09 * Math.sin(nowSec * 5.4)) * baseAlpha;
    ctx.save();
    ctx.fillStyle = '#68f0ff';
    ctx.globalAlpha = coneAlpha;
    ctx.beginPath();
    ctx.moveTo(-inlaySize * 0.16, inlaySize * 0.08);
    ctx.lineTo(inlaySize * 0.16, inlaySize * 0.08);
    ctx.lineTo(inlaySize * 0.46, inlaySize * 0.78);
    ctx.lineTo(-inlaySize * 0.46, inlaySize * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Rising ember/steam puffs for steam mode (pure circles, zero shadowBlur)
  if (vDef.animMode === 'steam' && unlocked) {
    for (let i = 0; i < 3; i++) {
      const cycle = (nowSec * 1.45 + i * 0.33 + (isSecondary ? 0.2 : 0)) % 1;
      const px = Math.sin(cycle * 6 + i * 2) * inlaySize * 0.16;
      const py = -inlaySize * 0.18 - cycle * inlaySize * 0.56;
      const pr = Math.max(1.8, inlaySize * 0.09 * (1 - cycle * 0.45));
      ctx.save();
      ctx.globalAlpha = (1 - cycle) * 0.48 * baseAlpha;
      ctx.fillStyle = i % 2 === 0 ? vDef.tintColor : '#ffe3b8';
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Weld impact ring while slamming
  if (slamTimer > 0) {
    const p = Math.max(0, Math.min(1, slamTimer / 0.4));
    ctx.save();
    ctx.strokeStyle = '#ffd463';
    ctx.globalAlpha = p * 0.85;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, inlaySize * (0.48 + (1 - p) * 0.45), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.rotate(rot);
  ctx.scale(pulseX, pulseY);
  if (inlayAtlas && VARIANT_INLAY_INDEX[variantId] !== undefined) {
    drawAtlasIcon(ctx, inlayAtlas, VARIANT_INLAY_INDEX[variantId], 0, 0, inlaySize, {
      useFlash: opts?.useFlash,
      alpha: baseAlpha,
    });
  } else {
    ctx.globalAlpha = baseAlpha;
    ctx.fillStyle = 'rgba(20, 18, 24, 0.9)';
    ctx.strokeStyle = vDef.tintColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, inlaySize * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Periodic diagonal glint tick
  if (vDef.animMode === 'glint' && unlocked) {
    const phase = (nowSec * 1.45 + (isSecondary ? 0.65 : 0)) % 2.4;
    if (phase < 0.42) {
      const t = phase / 0.42;
      const gOffset = (t - 0.5) * inlaySize * 0.55;
      ctx.save();
      ctx.globalAlpha = Math.sin(t * Math.PI) * 0.72 * baseAlpha;
      ctx.strokeStyle = '#fff7d1';
      ctx.lineWidth = Math.max(1.5, inlaySize * 0.08);
      ctx.beginPath();
      ctx.moveTo(gOffset - inlaySize * 0.22, -inlaySize * 0.24);
      ctx.lineTo(gOffset + inlaySize * 0.14, inlaySize * 0.22);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}

export function drawArtifactWithInlays(
  ctx: CanvasRenderingContext2D,
  def: ArtifactDef,
  ownedOrVariants: OwnedArtifact | ArtifactInlayVariants | null | undefined,
  cx: number,
  cy: number,
  size: number,
  unlocked: boolean,
  sprites: SpriteBank | null,
  nowSec: number,
  opts?: DrawArtifactWithInlaysOpts,
): void {
  const baseAlpha = unlocked ? (opts?.alpha ?? 1) : 0.24;
  const sx = opts?.squashX ?? 1;
  const sy = opts?.squashY ?? 1;

  ctx.save();
  ctx.translate(cx, cy);
  if (sx !== 1 || sy !== 1) {
    ctx.scale(sx, sy);
  }

  const atlas = sprites?.getAtlas('artifacts');
  const iconIdx = ARTIFACT_INDEX[def.id];
  if (atlas && iconIdx !== undefined) {
    drawAtlasIcon(ctx, atlas, iconIdx, 0, 0, size * 1.18, {
      alpha: baseAlpha,
      useFlash: opts?.useFlash,
    });
  } else {
    ctx.save();
    ctx.globalAlpha = baseAlpha;
    drawArtifactIcon(ctx, def, 0, 0, size, unlocked, null);
    if (opts?.useFlash) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const primaryVariant = ownedOrVariants?.variant ?? null;
  const secondaryVariant =
    ownedOrVariants?.secondaryVariant && ownedOrVariants.secondaryVariant !== primaryVariant
      ? ownedOrVariants.secondaryVariant
      : null;

  if (primaryVariant) {
    drawSingleInlay(
      ctx,
      primaryVariant,
      false,
      !secondaryVariant,
      size,
      unlocked,
      sprites,
      nowSec,
      opts,
    );
  }
  if (secondaryVariant) {
    drawSingleInlay(
      ctx,
      secondaryVariant,
      true,
      true,
      size,
      unlocked,
      sprites,
      nowSec,
      opts,
    );
  }

  ctx.restore();
}

export function drawAnvilOverlay(
  ctx: CanvasRenderingContext2D,
  engine: GameEngine,
  addButton: ButtonAddFn,
  sprites: SpriteBank | null = null,
): void {
  const stage = new AnvilStageRenderer(sprites);
  stage.render(ctx, engine, addButton);
}

export class ForgeUiRenderer {
  private sprites: SpriteBank | null;
  private anvilStage: AnvilStageRenderer;

  constructor(sprites: SpriteBank | null = null) {
    this.sprites = sprites;
    this.anvilStage = new AnvilStageRenderer(sprites);
  }

  drawAnvilOverlay(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    addButton: ButtonAddFn,
  ): void {
    this.anvilStage.render(ctx, engine, addButton);
  }

  drawForgePage(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    addButton: ButtonAddFn,
  ): void {
    const eng = engine as unknown as EngineForgeView;
    const { width, height, safeTop, safeBottom, capsuleLeft, capsuleBottom } = engine.viewport;
    const save = engine.saveManager.getData();
    const powerInfo = computePowerBreakdown(save);
    const hasCapsule = capsuleLeft < width - 40;
    const compactPage = height < 640;

    ctx.fillStyle = '#111013';
    ctx.fillRect(0, 0, width, height);

    // Header (clear of WeChat top-right capsule)
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd463';
    ctx.font = `bold ${compactPage ? 20 : 22}px serif`;
    ctx.fillText('炼器坊', 20, safeTop + (compactPage ? 18 : 24));

    ctx.fillStyle = powerInfo.realm.color;
    ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(`道行战力 ${powerInfo.totalPower} · ${powerInfo.realm.name}`, 20, safeTop + (compactPage ? 38 : 48));

    // Material strip in recessed well so non-clickable counters recede cleanly
    const matY = hasCapsule
      ? Math.max(safeTop + (compactPage ? 48 : 60), capsuleBottom + 4)
      : safeTop + (compactPage ? 50 : 60);
    drawRecessedWell(ctx, { x: 18, y: matY, w: width - 36, h: 34 }, {
      radius: 9,
      fill: '#0c0b0f',
      stroke: 'rgba(216,179,102,0.28)',
      lineWidth: 1.1,
    });
    const matAtlas = this.sprites?.getAtlas('materials');
    if (matAtlas) {
      const items = [
        { idx: MATERIAL_INDEX.stone, val: save.spiritStones, color: '#ffd463' },
        { idx: MATERIAL_INDEX.iron, val: save.materials.iron, color: '#d0d7de' },
        { idx: MATERIAL_INDEX.crystal, val: save.materials.crystal, color: '#ff7b5c' },
        { idx: MATERIAL_INDEX.core, val: save.materials.core, color: '#c28bff' },
        { idx: MATERIAL_INDEX.charm, val: save.materials.charms, color: '#ffe38f' },
      ];
      const colW = (width - 40) / 5;
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      ctx.textBaseline = 'middle';
      items.forEach((it, i) => {
        const x0 = 20 + i * colW;
        drawAtlasIcon(ctx, matAtlas, it.idx, x0 + 16, matY + 17, 22);
        ctx.textAlign = 'left';
        ctx.fillStyle = it.color;
        ctx.fillText(`${it.val}`, x0 + 30, matY + 17.5);
      });
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#efe5d0';
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      ctx.fillText(
        `石${save.spiritStones} 铁${save.materials.iron} 晶${save.materials.crystal} 丹${save.materials.core} 符${save.materials.charms}`,
        width / 2,
        matY + 17,
      );
    }

    // 3 Forge Tabs (14px bold)
    const tabY = matY + (compactPage ? 38 : 42);
    const tabGap = 6;
    const tabW = (width - 36 - tabGap * 2) / 3;
    const tabs: Array<{ id: 'craft' | 'relics' | 'temper'; label: string }> = [
      { id: 'craft', label: '开炉打铁' },
      { id: 'relics', label: '天工秘宝' },
      { id: 'temper', label: '淬炼旧器' },
    ];
    tabs.forEach((t, idx) => {
      const active = eng.forgeTab === t.id;
      addButton(
        `forge_tab_${t.id}`,
        { x: 18 + idx * (tabW + tabGap), y: tabY, w: tabW, h: 44 },
        t.label,
        {
          fontSize: 14,
          variant: active ? 'primary' : 'subtle',
          topFill: active ? '#4a3619' : '#1b191d',
          bottomFill: active ? '#2b1e0d' : '#121115',
          stroke: active ? '#ffd463' : 'rgba(255,255,255,0.16)',
          textColor: active ? '#ffd463' : '#b7b3a8',
        },
      );
    });

    const bodyY = tabY + (compactPage ? 48 : 50);
    const footerY = height - safeBottom - (compactPage ? 50 : 54);
    const bodyBottom = footerY - 8;

    if (eng.forgeTab === 'craft') {
      this.drawCraftBody(ctx, engine, addButton, bodyY, bodyBottom);
    } else if (eng.forgeTab === 'relics') {
      this.drawRelicsBody(ctx, engine, addButton, bodyY, bodyBottom);
    } else {
      this.drawTemperBody(ctx, engine, addButton, bodyY, bodyBottom);
    }

    // Footer nav (>= 44px touch floor)
    const fw = (width - 46) / 2;
    addButton('close_subpage', { x: 18, y: footerY, w: fw, h: 46 }, '返回山门', { fontSize: 14 });
    addButton(
      'goto_codex',
      { x: 28 + fw, y: footerY, w: fw, h: 46 },
      `仙器图鉴 (${getCodexCount(save)}/15)`,
      {
        fontSize: 14,
        stroke: '#6ce6c1',
        textColor: '#d7fff2',
      },
    );

    if ((eng.forgeNoticeTimer ?? 0) > 0 && eng.forgeNoticeText) {
      const noticeRect: Rect = { x: 24, y: footerY - 46, w: width - 48, h: 38 };
      drawRoundRect(
        ctx,
        noticeRect,
        19,
        'rgba(28, 21, 18, 0.95)',
        '#ff964f',
        1.8,
      );
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd463';
      ctx.font = 'bold 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(eng.forgeNoticeText, width / 2, noticeRect.y + noticeRect.h / 2, noticeRect.w - 20);
    }
  }

  private drawCraftBody(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    addButton: ButtonAddFn,
    topY: number,
    bottomY: number,
  ): void {
    const { width } = engine.viewport;
    const save = engine.saveManager.getData();
    const compactCraft = bottomY - topY < 350;

    // Today's tributeOrder condensed into 1 crisp recessed line to open breathing room
    const bannerH = compactCraft ? 30 : 34;
    const order = save.tributeOrder;
    drawRecessedWell(ctx, { x: 18, y: topY, w: width - 36, h: bannerH }, {
      radius: 9,
      fill: 'rgba(28, 21, 14, 0.9)',
      stroke: 'rgba(255, 212, 99, 0.45)',
      lineWidth: 1.2,
    });
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd463';
    ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      `悬赏: ${order.title}`,
      28,
      topY + bannerH / 2,
      Math.max(120, (width - 56) * 0.56),
    );
    ctx.textAlign = 'right';
    ctx.fillStyle = '#6ce6c1';
    ctx.font = 'bold 13px "PingFang SC", sans-serif';
    ctx.fillText(
      `+${order.bonusStones}石 +${order.bonusCrystal}晶 · 已兑${order.completedCount}`,
      width - 28,
      topY + bannerH / 2,
      Math.max(110, (width - 56) * 0.44),
    );

    // Slot pills (14px)
    const slotY = topY + bannerH + (compactCraft ? 5 : 8);
    const slots: ArtifactSlot[] = ['disk', 'robe', 'orb'];
    const pillW = (width - 52) / 3;
    slots.forEach((slot, idx) => {
      const selected = engine.forgeSlot === slot;
      addButton(
        `forge_slot_${slot}`,
        { x: 18 + idx * (pillW + 8), y: slotY, w: pillW, h: 44 },
        `铸${SLOT_LABELS[slot]}`,
        {
          fontSize: 14,
          variant: selected ? 'secondary' : 'subtle',
          topFill: selected ? '#31493f' : '#1b191d',
          bottomFill: selected ? '#1d2d26' : '#131216',
          stroke: selected ? '#6ce6c1' : 'rgba(255,255,255,0.14)',
          textColor: selected ? '#d7fff2' : '#b7b3a8',
        },
      );
    });

    // 3 Furnace Recipe cards + equipped relic strip + giant forge_open_anvil
    const cardTop = slotY + (compactCraft ? 49 : 52);
    const relicStripH = compactCraft ? 28 : 34;
    const openBtnH = compactCraft ? 48 : 56;
    const availForCards = Math.max(144, bottomY - cardTop - relicStripH - openBtnH - (compactCraft ? 14 : 18));
    const gap = compactCraft ? 6 : 10;
    const cardH = Math.max(44, Math.min(78, Math.floor((availForCards - gap * 2) / 3)));

    FURNACE_RECIPES.forEach((rec, idx) => {
      const y = cardTop + idx * (cardH + gap);
      const selected = engine.forgeFurnace === rec.id;
      const affordable = canAffordCraft(save, rec);
      const preset = FURNACE_BOARD_PRESETS[rec.id];
      const rect: Rect = { x: 18, y, w: width - 36, h: cardH };

      addButton(`forge_furnace_${rec.id}`, rect, '', {
        variant: selected ? 'secondary' : 'subtle',
        topFill: selected ? '#352a1d' : '#18161a',
        bottomFill: selected ? '#211910' : '#121115',
        stroke: selected ? rec.accent : 'rgba(255,255,255,0.14)',
      });

      const fAtlas = this.sprites?.getAtlas('forge_furnaces');
      const textX = fAtlas ? rect.x + 58 : rect.x + 14;
      if (fAtlas) {
        drawAtlasIcon(ctx, fAtlas, FURNACE_INDEX[rec.id], rect.x + 31, rect.y + cardH / 2, 42);
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = selected ? rec.accent : '#ddd3be';
      ctx.font = 'bold 14.5px "PingFang SC", sans-serif';
      ctx.fillText(
        `${rec.name} (${RARITY_META[preset.startRarity].label}胚起)`,
        textX,
        rect.y + Math.round(cardH * 0.34),
      );

      ctx.fillStyle = selected ? 'rgba(235, 224, 198, 0.85)' : 'rgba(210, 200, 180, 0.6)';
      ctx.font = '13px "PingFang SC", sans-serif';
      ctx.fillText(
        `纳贡基数 ${preset.baseTributeStones}石/${preset.baseTributePoints}贡`,
        textX,
        rect.y + Math.round(cardH * 0.7),
      );

      const costParts = [`${rec.stoneCost}石`, `${rec.ironCost}铁`];
      if (rec.crystalCost > 0) costParts.push(`${rec.crystalCost}晶`);
      if (rec.coreCost > 0) costParts.push(`${rec.coreCost}丹`);
      ctx.textAlign = 'right';
      ctx.fillStyle = affordable ? '#ffd463' : '#ff7b5c';
      ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
      ctx.fillText(costParts.join(' '), rect.x + rect.w - 12, rect.y + Math.round(cardH * 0.5));
    });

    // Equipped relic icon strip (recessed well)
    const relicStripY = cardTop + 3 * (cardH + gap);
    drawRecessedWell(ctx, { x: 18, y: relicStripY, w: width - 36, h: relicStripH }, {
      radius: 9,
      fill: '#0e0d11',
      stroke: 'rgba(255, 212, 99, 0.2)',
      lineWidth: 1,
    });
    const eqRelics = save.equippedForgeRelics.slice(0, 3);
    const relicAtlas = this.sprites?.getAtlas('forge_relics');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#c9bfae';
    ctx.font = 'bold 13px "PingFang SC", sans-serif';
    ctx.fillText('携带秘宝:', 28, relicStripY + relicStripH / 2);

    if (eqRelics.length === 0) {
      ctx.fillStyle = 'rgba(229, 212, 178, 0.65)';
      ctx.font = '13px "PingFang SC", sans-serif';
      ctx.fillText('暂无（可于「天工秘宝」解锁装配）', 94, relicStripY + relicStripH / 2, width - 120);
    } else {
      let rx = 96;
      const maxSlotW = Math.floor((width - 116) / eqRelics.length);
      eqRelics.forEach((rid) => {
        const rDef = FORGE_RELIC_MAP[rid];
        if (!rDef) return;
        if (relicAtlas && FORGE_RELIC_INDEX[rid] !== undefined) {
          drawAtlasIcon(ctx, relicAtlas, FORGE_RELIC_INDEX[rid], rx + 12, relicStripY + relicStripH / 2, 24);
        }
        ctx.fillStyle = rDef.accentColor;
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.fillText(rDef.name, rx + 26, relicStripY + relicStripH / 2, Math.max(48, maxSlotW - 30));
        rx += maxSlotW;
      });
    }

    // Giant forge_open_anvil primary button
    const selectedRecipe = FURNACE_RECIPES.find((f) => f.id === engine.forgeFurnace) || FURNACE_RECIPES[0];
    const canForge = canAffordCraft(save, selectedRecipe);
    const openBtnY = Math.min(bottomY - openBtnH, relicStripY + relicStripH + 8);
    addButton(
      'forge_open_anvil',
      { x: 18, y: openBtnY, w: width - 36, h: openBtnH },
      canForge ? '上砧开锤！（全屏打铁）' : '材料或灵石不足（闯关可自动获取）',
      {
        fontSize: canForge ? 16.5 : 14,
        variant: canForge ? 'primary' : 'subtle',
        topFill: canForge ? '#5c4119' : '#1e1c20',
        bottomFill: canForge ? '#34220a' : '#141317',
        stroke: canForge ? '#ffd463' : 'rgba(255,255,255,0.18)',
        textColor: canForge ? '#ffd463' : '#9c927d',
      },
    );
  }

  private drawRelicsBody(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    addButton: ButtonAddFn,
    topY: number,
    bottomY: number,
  ): void {
    const { width } = engine.viewport;
    const save = engine.saveManager.getData();

    // Tribute points recessed header
    drawRecessedWell(ctx, { x: 18, y: topY, w: width - 36, h: 32 }, {
      radius: 9,
      fill: '#0e0d12',
      stroke: 'rgba(255, 212, 99, 0.28)',
      lineWidth: 1.1,
    });
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd463';
    ctx.font = 'bold 14px "PingFang SC", sans-serif';
    ctx.fillText(`天工贡点: ${save.tributePoints}`, 28, topY + 16);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#6ce6c1';
    ctx.font = 'bold 13px "PingFang SC", sans-serif';
    ctx.fillText(`已装配 ${save.equippedForgeRelics.length}/3 件`, width - 28, topY + 16);

    const listTop = topY + 38;
    const gap = 5;
    const availH = Math.max(300, bottomY - listTop);
    const cardH = Math.min(78, Math.floor((availH - gap * (FORGE_RELICS.length - 1)) / FORGE_RELICS.length));
    const relicAtlas = this.sprites?.getAtlas('forge_relics');

    FORGE_RELICS.forEach((relic, idx) => {
      const y = listTop + idx * (cardH + gap);
      const unlocked = save.unlockedForgeRelics.includes(relic.id);
      const equipped = save.equippedForgeRelics.includes(relic.id);
      const canAfford = save.tributePoints >= relic.cost;

      const cardRect: Rect = { x: 18, y, w: width - 36, h: cardH };
      drawRoundRect(
        ctx,
        cardRect,
        10,
        equipped ? '#1d2823' : '#181614',
        equipped ? '#6ce6c1' : unlocked ? relic.accentColor : 'rgba(255,255,255,0.16)',
        equipped ? 1.6 : 1.2,
      );

      const iconCx = cardRect.x + 30;
      const iconCy = cardRect.y + cardH / 2;
      if (relicAtlas && FORGE_RELIC_INDEX[relic.id] !== undefined) {
        drawAtlasIcon(ctx, relicAtlas, FORGE_RELIC_INDEX[relic.id], iconCx, iconCy, 44, {
          alpha: unlocked ? 1 : 0.65,
        });
      } else {
        ctx.fillStyle = relic.accentColor;
        ctx.beginPath();
        ctx.arc(iconCx, iconCy, 18, 0, Math.PI * 2);
        ctx.fill();
      }

      const btnW = 86;
      const btnH = Math.max(44, Math.min(48, cardH - 8));
      const textX = cardRect.x + 58;
      const textMaxW = cardRect.w - 58 - btnW - 14;

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = relic.accentColor;
      ctx.font = 'bold 14px "PingFang SC", sans-serif';
      ctx.fillText(relic.name, textX, cardRect.y + 15, textMaxW);

      ctx.textBaseline = 'top';
      ctx.fillStyle = '#e8dcc2';
      ctx.font = '13px "PingFang SC", sans-serif';
      drawWrappedText(ctx, relic.desc, textX, cardRect.y + 25, textMaxW, 15, 2);

      const btnLabel = equipped ? '已装配' : unlocked ? '装配' : `${relic.cost}贡`;
      addButton(
        `forge_relic_${relic.id}`,
        {
          x: cardRect.x + cardRect.w - btnW - 8,
          y: cardRect.y + (cardH - btnH) / 2,
          w: btnW,
          h: btnH,
        },
        btnLabel,
        {
          fontSize: 13,
          fill: equipped ? '#1f352e' : unlocked ? '#2a241b' : canAfford ? '#4b3719' : '#221f1d',
          stroke: equipped ? '#6ce6c1' : unlocked ? '#ffd463' : canAfford ? '#ffd463' : 'rgba(255,255,255,0.2)',
          textColor: equipped ? '#6ce6c1' : unlocked || canAfford ? '#ffd463' : '#9c927d',
        },
      );
    });
  }

  private drawTemperBody(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    addButton: ButtonAddFn,
    topY: number,
    bottomY: number,
  ): void {
    const { width } = engine.viewport;
    const save = engine.saveManager.getData();
    const nowSec = engine.platform.now() * 0.001;

    // Compact temper status / outcome bar
    const statusH = 48;
    const anim = engine.forgeAnim;
    const outcome = anim.lastOutcome;
    const statusStroke = anim.active
      ? '#ff964f'
      : outcome?.status === 'great'
        ? '#ffd463'
        : outcome?.status === 'success'
          ? '#6ce6c1'
          : outcome
            ? '#ff6e54'
            : 'rgba(216,179,102,0.32)';
    drawRecessedWell(ctx, { x: 18, y: topY, w: width - 36, h: statusH }, {
      radius: 10,
      fill: '#0d0c10',
      stroke: statusStroke,
      lineWidth: 1.3,
    });
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    if (anim.active) {
      ctx.fillStyle = '#ffd463';
      ctx.font = 'bold 14px "PingFang SC", sans-serif';
      ctx.fillText('炉火正旺 · 正在淬炼旧器...', 30, topY + 18);
      const prog = Math.min(1, anim.elapsed / Math.max(0.01, anim.duration));
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(30, topY + 34, width - 60, 6);
      ctx.fillStyle = '#ff964f';
      ctx.fillRect(30, topY + 34, (width - 60) * prog, 6);
    } else if (outcome) {
      ctx.fillStyle = outcome.status === 'great' ? '#ffd463' : outcome.status === 'success' ? '#6ce6c1' : '#ff7b5c';
      ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
      ctx.fillText(outcome.message, 30, topY + 24, width - 60);
    } else {
      ctx.fillStyle = '#e8dcc2';
      ctx.font = '13px "PingFang SC", sans-serif';
      ctx.fillText(
        `淬炼器韵保底: ${save.temperPity}/100（+4起用护炉符防跌级）`,
        30,
        topY + 24,
        width - 60,
      );
    }

    // Owned selector strip (show up to 4 top owned items prioritizing equipped)
    const ownedList = Object.values(save.ownedArtifacts).sort((a, b) => {
      const aEq = Object.values(save.equipped).includes(a.id) ? 1 : 0;
      const bEq = Object.values(save.equipped).includes(b.id) ? 1 : 0;
      if (aEq !== bEq) return bEq - aEq;
      return getArtifactPower(b) - getArtifactPower(a);
    });

    const chipY = topY + statusH + 8;
    const visibleOwned = ownedList.slice(0, 4);
    const chipW = (width - 36 - 6 * Math.max(0, visibleOwned.length - 1)) / Math.max(1, visibleOwned.length);
    visibleOwned.forEach((item, idx) => {
      const def = ARTIFACT_MAP[item.id];
      const selected = engine.temperTargetId === item.id;
      const equipped = save.equipped[def.slot] === item.id;
      addButton(
        `temper_select_${item.id}`,
        { x: 18 + idx * (chipW + 6), y: chipY, w: chipW, h: 44 },
        `${def.name.slice(0, 3)}+${item.level}`,
        {
          fontSize: 13,
          subLabel: equipped ? '穿戴' : RARITY_META[def.rarity].label,
          fill: selected ? '#2d2419' : '#191714',
          stroke: selected ? '#ffd463' : RARITY_META[def.rarity].color,
          textColor: selected ? '#ffd463' : '#e8dcc2',
        },
      );
    });

    const target = save.ownedArtifacts[engine.temperTargetId] || ownedList[0];
    if (!target) return;
    const def = ARTIFACT_MAP[target.id];
    const isEquipped = save.equipped[def.slot] === def.id;

    // Selected artifact card (with drawArtifactWithInlays 48px!)
    const cardY = chipY + 52;
    const cardH = 84;
    drawRoundRect(
      ctx,
      { x: 18, y: cardY, w: width - 36, h: cardH },
      10,
      '#1a1815',
      RARITY_META[def.rarity].color,
      1.5,
    );
    drawArtifactWithInlays(ctx, def, target, 52, cardY + cardH / 2, 48, true, this.sprites, nowSec);

    const vPrefix = target.variant ? ARTIFACT_VARIANT_MAP[target.variant]?.prefix ?? '' : '';
    const anvilBtnW = 78;
    const equipBtnW = 54;
    const anvilBtnX = width - 24 - anvilBtnW;
    const equipBtnX = anvilBtnX - 6 - equipBtnW;
    const leftStopX = isEquipped ? anvilBtnX : equipBtnX;
    const infoMaxW = Math.max(58, leftStopX - 90);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = RARITY_META[def.rarity].color;
    ctx.font = 'bold 14.5px "PingFang SC", sans-serif';
    ctx.fillText(
      `${vPrefix}${def.name} +${target.level}`,
      84,
      cardY + 20,
      infoMaxW,
    );

    ctx.fillStyle = '#ffd463';
    ctx.font = 'bold 13px "PingFang SC", sans-serif';
    ctx.fillText(
      `${SLOT_LABELS[def.slot]} · 战力 ${getArtifactPower(target)}`,
      84,
      cardY + 42,
      infoMaxW,
    );

    ctx.fillStyle = '#efe5d0';
    ctx.font = '13px "PingFang SC", sans-serif';
    const affixLabel = target.affix
      ? `觉醒「${AWAKENED_AFFIXES[target.affix].name}」${AWAKENED_AFFIXES[target.affix].desc}`
      : def.traitText;
    ctx.fillText(affixLabel, 84, cardY + 66, width - 116);

    if (!isEquipped) {
      addButton(
        'forge_equip_selected',
        { x: equipBtnX, y: cardY + 10, w: equipBtnW, h: 44 },
        '穿戴',
        { fontSize: 13, fill: '#2a3d34', stroke: '#6ce6c1' },
      );
    }
    addButton(
      `forge_open_anvil_existing_${target.id}`,
      { x: anvilBtnX, y: cardY + 10, w: anvilBtnW, h: 44 },
      '上砧续锻',
      {
        fontSize: 13,
        variant: 'primary',
        topFill: '#563e1a',
        bottomFill: '#32220c',
        stroke: '#ffd463',
        textColor: '#ffd463',
      },
    );

    // Additives row (enlarged 13px)
    const addY = cardY + cardH + 8;
    const addW = (width - 48) / 3;
    const hasCrystal = save.materials.crystal > 0;
    const hasCore = save.materials.core > 0;
    const hasCharm = save.materials.charms > 0;

    addButton(
      'temper_toggle_crystal',
      { x: 18, y: addY, w: addW, h: 46 },
      `赤晶 (${save.materials.crystal})`,
      {
        fontSize: 13,
        subLabel: '+16%成 +8%大',
        fill: engine.temperUseCrystal && hasCrystal ? '#3d2420' : '#181614',
        stroke: engine.temperUseCrystal && hasCrystal ? '#ff7b5c' : 'rgba(255,255,255,0.16)',
      },
    );
    addButton(
      'temper_toggle_core',
      { x: 24 + addW, y: addY, w: addW, h: 46 },
      `内丹 (${save.materials.core})`,
      {
        fontSize: 13,
        subLabel: '+22%大成 觉醒',
        fill: engine.temperUseCore && hasCore ? '#35203d' : '#181614',
        stroke: engine.temperUseCore && hasCore ? '#c28bff' : 'rgba(255,255,255,0.16)',
      },
    );
    if (hasCharm || !(engine.isRewardedAdAvailable?.('forge_charm') ?? true)) {
      addButton(
        'temper_toggle_charm',
        { x: 30 + addW * 2, y: addY, w: addW, h: 46 },
        `护符 (${save.materials.charms})`,
        {
          fontSize: 13,
          subLabel: '失败不掉级',
          fill: hasCharm && engine.temperUseCharm ? '#3a3019' : '#181614',
          stroke: hasCharm && engine.temperUseCharm ? '#ffd463' : 'rgba(255,255,255,0.16)',
        },
      );
    } else {
      addButton(
        'temper_ad_charm',
        { x: 30 + addW * 2, y: addY, w: addW, h: 46 },
        '领护符',
        {
          fontSize: 13,
          subLabel: '观影免费+1',
          fill: '#3c2e19',
          stroke: '#ffd463',
          textColor: '#ffd463',
        },
      );
    }

    const preview = previewTemperOdds(save, target.id, {
      useCrystal: engine.temperUseCrystal && hasCrystal,
      useCore: engine.temperUseCore && hasCore,
      useCharm: engine.temperUseCharm && hasCharm,
    });

    const infoY = addY + 56;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = preview.downgradeRisk ? '#ff8b6e' : '#6ce6c1';
    ctx.font = 'bold 13px "PingFang SC", sans-serif';
    if (preview.maxed) {
      ctx.fillText('已淬炼至 +9 仙器绝巅！', width / 2, infoY + 8);
    } else {
      ctx.fillText(
        `成功 ${Math.round(preview.successRate * 100)}% · 大成 ${Math.round(preview.greatRate * 100)}% · ${preview.downgradeRisk ? '失败降1级' : '失败保级'}`,
        width / 2,
        infoY + 8,
      );
    }

    const btnY = Math.min(bottomY - 54, infoY + 24);
    const btnLabel = engine.forgeAnim.active
      ? '淬炼中...（点按跳过）'
      : preview.maxed
        ? '已圆满 (+9)'
        : preview.canAfford
          ? `一键淬炼 (+${target.level} → +${Math.min(MAX_TEMPER_LEVEL, target.level + 1)}) · ${preview.costStones}石 ${preview.costIron}铁`
          : `消耗不足（需 ${preview.costStones}灵石 ${preview.costIron}玄铁）`;
    addButton(
      'forge_do_temper',
      { x: 18, y: btnY, w: width - 36, h: 54 },
      btnLabel,
      {
        fontSize: 15,
        variant: preview.canAfford ? 'primary' : 'subtle',
        topFill: preview.canAfford ? '#563e1a' : '#1e1c20',
        bottomFill: preview.canAfford ? '#32220c' : '#141317',
        stroke: preview.canAfford ? '#ffd463' : 'rgba(255,255,255,0.2)',
        textColor: preview.canAfford ? '#ffd463' : '#9c927d',
      },
    );
  }

  drawCodexPage(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    addButton: ButtonAddFn,
  ): void {
    const eng = engine as unknown as EngineForgeView;
    const { width, height, safeTop, safeBottom, capsuleBottom } = engine.viewport;
    const save = engine.saveManager.getData();
    const powerInfo = computePowerBreakdown(save);
    const unlockedCount = getCodexCount(save);
    const nowSec = engine.platform.now() * 0.001;

    ctx.fillStyle = '#111013';
    ctx.fillRect(0, 0, width, height);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd463';
    ctx.font = 'bold 22px serif';
    ctx.fillText(`仙器图鉴 (${unlockedCount}/15)`, 20, safeTop + 24);

    ctx.fillStyle = '#6ce6c1';
    ctx.font = 'bold 13px "PingFang SC", sans-serif';
    ctx.fillText(`图鉴永久加成：战力 +${powerInfo.codexPower}`, 20, safeTop + 48);

    // Milestones strip (3 / 6 / 10 / 15)
    const msY = Math.max(safeTop + 60, capsuleBottom + 6);
    const msW = (width - 36 - 18) / 4;
    CODEX_MILESTONES.forEach((ms, idx) => {
      const claimed = save.claimedMilestones.includes(ms.target);
      const ready = !claimed && unlockedCount >= ms.target;
      addButton(
        `codex_claim_${ms.target}`,
        { x: 18 + idx * (msW + 6), y: msY, w: msW, h: 44 },
        `${ms.target}件奖`,
        {
          fontSize: 13,
          subLabel: claimed ? '已领' : ready ? '领取!' : `+${ms.powerBonus}`,
          fill: ready ? '#4b3719' : claimed ? '#233229' : '#181614',
          stroke: ready ? '#ffd463' : claimed ? '#59d2b0' : 'rgba(255,255,255,0.16)',
          textColor: ready ? '#ffd463' : claimed ? '#6ce6c1' : '#9c927d',
        },
      );
    });

    // 5 Filter tabs (including codex_filter_variants)
    const filterY = msY + 50;
    const filters: { id: 'all' | ArtifactSlot | 'variants'; label: string }[] = [
      { id: 'all', label: '全部' },
      { id: 'disk', label: '阵盘' },
      { id: 'robe', label: '道袍' },
      { id: 'orb', label: '灵珠' },
      { id: 'variants', label: '奇珍变体' },
    ];
    const fGap = 5;
    const fw = (width - 36 - fGap * (filters.length - 1)) / filters.length;
    filters.forEach((f, idx) => {
      const active = eng.codexFilter === f.id;
      addButton(
        `codex_filter_${f.id}`,
        { x: 18 + idx * (fw + fGap), y: filterY, w: fw, h: 44 },
        f.label,
        {
          fontSize: 13,
          fill: active ? '#2b2419' : '#181614',
          stroke: active ? (f.id === 'variants' ? '#68f0ff' : '#ffd463') : 'rgba(255,255,255,0.14)',
          textColor: active ? (f.id === 'variants' ? '#68f0ff' : '#ffd463') : '#b7b3a8',
        },
      );
    });

    const footerY = height - safeBottom - 54;
    const inspectorH = 114;
    const inspY = footerY - inspectorH - 8;

    if (eng.codexFilter === 'variants') {
      this.drawVariantsCodexBody(ctx, engine, addButton, filterY + 52, inspY, inspectorH, nowSec);
    } else {
      this.drawArtifactsCodexBody(ctx, engine, addButton, filterY + 52, inspY, inspectorH, nowSec);
    }

    // Footer (>= 44px touch floor)
    const botW = (width - 46) / 2;
    addButton('close_subpage', { x: 18, y: footerY, w: botW, h: 46 }, '返回山门', { fontSize: 14 });
    addButton('goto_forge', { x: 28 + botW, y: footerY, w: botW, h: 46 }, '前往炼器坊', {
      fontSize: 14,
      fill: '#3d2f18',
      stroke: '#ffd463',
      textColor: '#ffd463',
    });
  }

  private drawArtifactsCodexBody(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    addButton: ButtonAddFn,
    gridTop: number,
    inspY: number,
    inspectorH: number,
    nowSec: number,
  ): void {
    const eng = engine as unknown as EngineForgeView;
    const { width } = engine.viewport;
    const save = engine.saveManager.getData();

    const list =
      eng.codexFilter === 'all'
        ? ARTIFACT_DEFS
        : ARTIFACT_DEFS.filter((d) => d.slot === eng.codexFilter);

    const gridMaxH = Math.max(120, inspY - gridTop - 8);
    const cols = 5;
    const rows = Math.ceil(list.length / cols);
    const cellGap = 6;
    const cellW = Math.floor((width - 36 - cellGap * (cols - 1)) / cols);
    const cellH = Math.min(82, Math.floor((gridMaxH - cellGap * Math.max(0, rows - 1)) / Math.max(1, rows)));

    list.forEach((def, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = 18 + col * (cellW + cellGap);
      const y = gridTop + row * (cellH + cellGap);
      const unlocked = Boolean(save.codexUnlocked[def.id]);
      const owned = save.ownedArtifacts[def.id];
      const equipped = save.equipped[def.slot] === def.id;
      const selected = engine.codexSelectedId === def.id;

      addButton(`codex_pick_${def.id}`, { x, y, w: cellW, h: cellH }, '', {
        fill: selected ? '#2a2218' : '#181614',
        stroke: selected
          ? '#ffffff'
          : unlocked
            ? RARITY_META[def.rarity].color
            : 'rgba(255,255,255,0.12)',
      });

      drawArtifactWithInlays(
        ctx,
        def,
        owned,
        x + cellW / 2,
        y + cellH * 0.39,
        Math.min(cellW, cellH) * 0.56,
        unlocked,
        this.sprites,
        nowSec,
      );

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = unlocked ? '#f2e6cf' : 'rgba(255,255,255,0.38)';
      ctx.font = '13px "PingFang SC", sans-serif';
      const label = unlocked ? def.name.slice(0, 4) : '???';
      ctx.fillText(label, x + cellW / 2, y + cellH - 12, cellW - 4);

      if (owned) {
        ctx.textAlign = 'right';
        ctx.fillStyle = equipped ? '#6ce6c1' : '#ffd463';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(equipped ? '装' : `+${owned.level}`, x + cellW - 4, y + 12);
      }
    });

    // Bottom Inspector Card (116px high, >= 13.5px text)
    const selectedArtifactId =
      engine.codexSelectedId && ARTIFACT_MAP[engine.codexSelectedId]
        ? engine.codexSelectedId
        : list[0]?.id ?? ARTIFACT_DEFS[0].id;
    const selDef = ARTIFACT_MAP[selectedArtifactId] || ARTIFACT_DEFS[0];
    const selUnlocked = Boolean(save.codexUnlocked[selDef.id]);
    const selOwned = save.ownedArtifacts[selDef.id];
    const selEquipped = save.equipped[selDef.slot] === selDef.id;
    const inspRect: Rect = { x: 18, y: inspY, w: width - 36, h: inspectorH };

    drawRecessedWell(ctx, inspRect, {
      radius: 12,
      fill: '#0f0e13',
      stroke: selUnlocked ? RARITY_META[selDef.rarity].color : 'rgba(255,255,255,0.16)',
      lineWidth: 1.4,
    });
    drawArtifactWithInlays(
      ctx,
      selDef,
      selOwned,
      inspRect.x + 38,
      inspRect.y + inspRect.h / 2,
      48,
      selUnlocked,
      this.sprites,
      nowSec,
    );

    const vPrefix = selOwned?.variant ? ARTIFACT_VARIANT_MAP[selOwned.variant]?.prefix ?? '' : '';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = selUnlocked ? RARITY_META[selDef.rarity].color : '#9c927d';
    ctx.font = 'bold 15px "PingFang SC", sans-serif';
    ctx.fillText(
      selUnlocked
        ? `[${RARITY_META[selDef.rarity].label}] ${vPrefix}${selDef.name}${selOwned ? ` +${selOwned.level}` : ''}`
        : `[${RARITY_META[selDef.rarity].label}] 未收录${SLOT_LABELS[selDef.slot]}`,
      inspRect.x + 72,
      inspRect.y + 20,
      inspRect.w - 84,
    );

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#e8dcc2';
    ctx.font = '13.5px "PingFang SC", sans-serif';
    drawWrappedText(
      ctx,
      selUnlocked ? selDef.traitText : selDef.lore,
      inspRect.x + 72,
      inspRect.y + 34,
      inspRect.w - 84,
      17,
      2,
    );

    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(229, 212, 178, 0.78)';
    ctx.font = '13px "PingFang SC", sans-serif';
    const subInfo = selUnlocked
      ? `图鉴+战力${selDef.codexPower}${selOwned?.affix ? ` · 觉醒「${AWAKENED_AFFIXES[selOwned.affix].name}」` : ''}`
      : '前往「炼器坊」开炉铸器即可收录';
    const subMaxW = selOwned ? inspRect.w - 222 : inspRect.w - 84;
    ctx.fillText(subInfo, inspRect.x + 72, inspRect.y + inspRect.h - 24, subMaxW);

    if (selOwned) {
      if (!selEquipped) {
        addButton(
          'codex_equip',
          { x: inspRect.x + inspRect.w - 144, y: inspRect.y + inspRect.h - 48, w: 64, h: 44 },
          '穿戴',
          { fontSize: 13.5, fill: '#2a3d34', stroke: '#6ce6c1' },
        );
      }
      addButton(
        'codex_goto_temper',
        { x: inspRect.x + inspRect.w - 72, y: inspRect.y + inspRect.h - 48, w: 64, h: 44 },
        '淬炼',
        { fontSize: 13.5, variant: 'primary', fill: '#3d2f18', stroke: '#ffd463', textColor: '#ffd463' },
      );
    }
  }

  private drawVariantsCodexBody(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    addButton: ButtonAddFn,
    topY: number,
    inspY: number,
    inspectorH: number,
    nowSec: number,
  ): void {
    const { width } = engine.viewport;
    const save = engine.saveManager.getData();

    const unlockedVarCount = ARTIFACT_VARIANTS.reduce(
      (sum, v) => sum + (save.unlockedVariants?.[v.id] ? 1 : 0),
      0,
    );

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#68f0ff';
    ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
    ctx.fillText(
      `奇珍变体图鉴 (${unlockedVarCount}/12 · 永久战力 +${unlockedVarCount * 35})`,
      20,
      topY + 8,
      width - 40,
    );

    const gridTop = topY + 24;
    const gridMaxH = Math.max(180, inspY - gridTop - 8);
    const cols = 3;
    const rows = 4;
    const cellGap = 6;
    const cellW = Math.floor((width - 36 - cellGap * (cols - 1)) / cols);
    const cellH = Math.min(76, Math.floor((gridMaxH - cellGap * (rows - 1)) / rows));

    const inlayAtlas = this.sprites?.getAtlas('variant_inlays') ?? null;

    const selectedVariantId: ArtifactVariantId =
      engine.codexSelectedId && engine.codexSelectedId.startsWith('variant:')
        ? (engine.codexSelectedId.slice('variant:'.length) as ArtifactVariantId)
        : ARTIFACT_VARIANTS[0].id;

    ARTIFACT_VARIANTS.forEach((vDef, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = 18 + col * (cellW + cellGap);
      const y = gridTop + row * (cellH + cellGap);
      const unlocked = Boolean(save.unlockedVariants?.[vDef.id]);
      const selected = selectedVariantId === vDef.id;

      addButton(`codex_pick_variant:${vDef.id}`, { x, y, w: cellW, h: cellH }, '', {
        fill: selected ? '#232833' : '#181619',
        stroke: selected ? '#ffffff' : unlocked ? vDef.tintColor : 'rgba(255,255,255,0.14)',
      });

      const iconCx = x + 24;
      const iconCy = y + cellH / 2;
      if (inlayAtlas && VARIANT_INLAY_INDEX[vDef.id] !== undefined) {
        const bob = unlocked && vDef.animMode === 'bob' ? Math.sin(nowSec * 3.6 + idx) * 2 : 0;
        const rot = unlocked && vDef.animMode === 'spin' ? nowSec * 4 : 0;
        drawAtlasIcon(ctx, inlayAtlas, VARIANT_INLAY_INDEX[vDef.id], iconCx, iconCy + bob, 36, {
          alpha: unlocked ? 1 : 0.25,
          rotation: rot,
        });
      } else {
        ctx.fillStyle = unlocked ? vDef.tintColor : 'rgba(255,255,255,0.18)';
        ctx.beginPath();
        ctx.arc(iconCx, iconCy, 13, 0, Math.PI * 2);
        ctx.fill();
      }

      const tx = x + 46;
      const tw = cellW - 50;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = unlocked ? vDef.tintColor : 'rgba(255,255,255,0.42)';
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      ctx.fillText(unlocked ? vDef.name : '未奇变', tx, y + cellH * 0.34, tw);

      ctx.fillStyle = unlocked ? '#ffd463' : 'rgba(255,255,255,0.3)';
      ctx.font = '13px "PingFang SC", sans-serif';
      ctx.fillText(
        unlocked ? `贡${vDef.tributeMult.toFixed(1)}x` : vDef.badge,
        tx,
        y + cellH * 0.7,
        tw,
      );
    });

    // Variant Bottom Inspector (116px high, 13.5px text)
    const selVar = ARTIFACT_VARIANT_MAP[selectedVariantId] || ARTIFACT_VARIANTS[0];
    const selUnlocked = Boolean(save.unlockedVariants?.[selVar.id]);
    const inspRect: Rect = { x: 18, y: inspY, w: width - 36, h: inspectorH };

    drawRecessedWell(ctx, inspRect, {
      radius: 12,
      fill: '#0f0e14',
      stroke: selUnlocked ? selVar.tintColor : 'rgba(255,255,255,0.16)',
      lineWidth: 1.4,
    });

    if (inlayAtlas && VARIANT_INLAY_INDEX[selVar.id] !== undefined) {
      drawAtlasIcon(
        ctx,
        inlayAtlas,
        VARIANT_INLAY_INDEX[selVar.id],
        inspRect.x + 38,
        inspRect.y + inspRect.h / 2,
        54,
        { alpha: selUnlocked ? 1 : 0.3 },
      );
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = selUnlocked ? selVar.tintColor : '#9c927d';
    ctx.font = 'bold 15px "PingFang SC", sans-serif';
    ctx.fillText(
      `[${selVar.badge}] ${selVar.name} · 贡值${selVar.tributeMult.toFixed(1)}x · 战力+${selVar.powerBonus}`,
      inspRect.x + 74,
      inspRect.y + 20,
      inspRect.w - 84,
    );

    ctx.fillStyle = '#6ce6c1';
    ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
    ctx.fillText(
      selUnlocked ? `奇变效果：${selVar.effectText}` : '在全屏打铁台触发【天外奇变】即可收录此词条',
      inspRect.x + 74,
      inspRect.y + 42,
      inspRect.w - 84,
    );

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#e5dcc8';
    ctx.font = '13px "PingFang SC", sans-serif';
    drawWrappedText(
      ctx,
      selVar.flavorText,
      inspRect.x + 74,
      inspRect.y + 56,
      inspRect.w - 84,
      16,
      3,
    );
  }
}
