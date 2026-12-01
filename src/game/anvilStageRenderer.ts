import {
  ARTIFACT_DEFS,
  ARTIFACT_MAP,
  AWAKENED_AFFIXES,
  FURNACE_RECIPES,
  RARITY_META,
} from '../config/artifacts';
import {
  ARTIFACT_VARIANT_MAP,
  FORGE_CALLOUTS,
  FORGE_RELIC_MAP,
} from '../config/forgeTax';
import type { GameEngine } from './engine';
import { computeSessionValuation, computeTicketBoard } from './forgeSession';
import {
  drawArtifactWithInlays,
  drawRoundRect,
  type ButtonAddFn,
  type EngineForgeView,
} from './forgeUiRenderer';
import {
  FORGE_RELIC_INDEX,
  FORGE_TOOL_INDEX,
  drawAtlasIcon,
  type SpriteBank,
} from './sprites';
import type { AnvilSessionState, Rect } from './types';

function formatSessionArtifactTitle(session: AnvilSessionState): string {
  const def = ARTIFACT_MAP[session.artifactId] || ARTIFACT_DEFS[0];
  const p1 = session.variant ? ARTIFACT_VARIANT_MAP[session.variant]?.prefix.replace(/·$/, '') : '';
  const p2 =
    session.secondaryVariant && session.secondaryVariant !== session.variant
      ? ARTIFACT_VARIANT_MAP[session.secondaryVariant]?.prefix.replace(/·$/, '')
      : '';
  const prefix = p1 && p2 ? `${p1}×${p2}·` : p1 ? `${p1}·` : p2 ? `${p2}·` : '';
  const rarityLabel = RARITY_META[def.rarity].label;
  return `${prefix}${def.name} +${session.level} [${rarityLabel}]`;
}

export class AnvilStageRenderer {
  private sprites: SpriteBank | null;

  constructor(sprites: SpriteBank | null = null) {
    this.sprites = sprites;
  }

  render(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    addButton: ButtonAddFn,
  ): void {
    const eng = engine as unknown as EngineForgeView;
    const session = eng.anvilSession;
    if (!session) return;

    const { width, height, safeTop, safeBottom, capsuleLeft, capsuleBottom } = engine.viewport;
    const save = engine.saveManager.getData();
    const vfx = eng.anvilVfx;
    const fx = eng.anvilStageFx;
    const nowSec = engine.platform.now() * 0.001;
    const recipe = FURNACE_RECIPES.find((f) => f.id === session.furnaceId) || FURNACE_RECIPES[0];
    const def = ARTIFACT_MAP[session.artifactId] || ARTIFACT_DEFS[0];
    const inFrenzy = session.frenzyStrikesLeft > 0;
    const frenzyPulse = 0.5 + 0.5 * Math.sin(nowSec * 14 + (vfx?.frenzyPulsePhase ?? 0));

    // 1. Fullscreen dark backdrop + layered vignette border (zero shadowBlur)
    ctx.fillStyle = 'rgba(8, 7, 11, 0.94)';
    ctx.fillRect(0, 0, width, height);

    const borderAccent = session.shattered
      ? '#ff5d47'
      : inFrenzy
        ? frenzyPulse > 0.5
          ? '#ffd463'
          : '#ff5d47'
        : '#ff964f';

    ctx.save();
    ctx.strokeStyle = borderAccent;
    ctx.globalAlpha = inFrenzy ? 0.16 + frenzyPulse * 0.14 : 0.09;
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, width - 14, height - 14);

    ctx.globalAlpha = inFrenzy ? 0.85 : 0.45;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(3, 3, width - 6, height - 6);
    ctx.restore();

    if ((fx?.flashFrames ?? 0) > 0 && fx) {
      ctx.save();
      ctx.fillStyle = fx.flashColor || '#ffd463';
      ctx.globalAlpha = Math.min(0.22, fx.flashFrames * 0.04);
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    // 2. Top Header (clear of WeChat capsule)
    const headerMaxW = Math.max(160, capsuleLeft - 24);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = inFrenzy ? '#ffd463' : recipe.accent;
    ctx.font = 'bold 18px serif';
    const stateTag = session.shattered
      ? '炉毁胚碎'
      : session.cashedOut
        ? '封炉已毕'
        : inFrenzy
          ? '三昧狂热'
          : session.heat >= 70
            ? '炉火纯青'
            : '开炉锻打';
    ctx.fillText(`${recipe.name} · +${session.level} · ${stateTag}`, 18, safeTop + 20, headerMaxW);

    // Heat meter + equipped forge relics row below capsule
    const meterY = Math.max(safeTop + 40, capsuleBottom + 6);
    const equippedRelics = save.equippedForgeRelics.slice(0, 3);
    const relicAtlas = this.sprites?.getAtlas('forge_relics') ?? null;
    const relicSlotSize = 26;
    const relicGap = 5;
    const relicStripW =
      equippedRelics.length > 0
        ? equippedRelics.length * relicSlotSize + (equippedRelics.length - 1) * relicGap + 8
        : 0;
    const meterW = width - 36 - relicStripW;
    const meterRect: Rect = { x: 18, y: meterY, w: meterW, h: 28 };

    drawRoundRect(
      ctx,
      meterRect,
      14,
      '#1a1614',
      inFrenzy ? (frenzyPulse > 0.5 ? '#ffd463' : '#ff5d47') : 'rgba(255, 150, 79, 0.55)',
      inFrenzy ? 2 : 1.4,
    );

    const heatPct = inFrenzy ? 1 : Math.max(0, Math.min(1, session.heat / 100));
    if (heatPct > 0) {
      const fillW = Math.max(20, (meterRect.w - 4) * heatPct);
      drawRoundRect(
        ctx,
        { x: meterRect.x + 2, y: meterRect.y + 2, w: fillW, h: meterRect.h - 4 },
        12,
        inFrenzy
          ? frenzyPulse > 0.5
            ? 'rgba(255, 195, 72, 0.42)'
            : 'rgba(255, 93, 71, 0.44)'
          : 'rgba(255, 134, 62, 0.36)',
      );
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = inFrenzy ? '#fff2b2' : '#ffd463';
    ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      inFrenzy
        ? `🔥 炉火纯青·免碎狂热 剩${session.frenzyStrikesLeft}锤!`
        : `炉温 ${Math.round(session.heat)}/100 · 满百免碎狂热`,
      meterRect.x + meterRect.w / 2,
      meterRect.y + meterRect.h / 2,
    );

    if (equippedRelics.length > 0) {
      const rx0 = meterRect.x + meterRect.w + 8;
      equippedRelics.forEach((relicId, idx) => {
        const rx = rx0 + idx * (relicSlotSize + relicGap);
        const rDef = FORGE_RELIC_MAP[relicId];
        drawRoundRect(
          ctx,
          { x: rx, y: meterY + 1, w: relicSlotSize, h: relicSlotSize },
          7,
          '#211c18',
          rDef?.accentColor || '#ffd463',
          1.2,
        );
        if (relicAtlas && FORGE_RELIC_INDEX[relicId] !== undefined) {
          drawAtlasIcon(
            ctx,
            relicAtlas,
            FORGE_RELIC_INDEX[relicId],
            rx + relicSlotSize / 2,
            meterY + 1 + relicSlotSize / 2,
            22,
          );
        } else if (rDef) {
          ctx.fillStyle = rDef.accentColor;
          ctx.font = 'bold 13px "PingFang SC", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(rDef.name.slice(0, 1), rx + relicSlotSize / 2, meterY + 14);
        }
      });
    }

    // 3. Live Ticket Board (天机签盘, 6 crisp probability chips)
    const boardY = meterY + 34;
    const board = computeTicketBoard(session, save);
    const chipCols = 3;
    const chipGap = 6;
    const chipW = (width - 36 - chipGap * (chipCols - 1)) / chipCols;
    const chipH = 28;
    const shortLabels: Record<string, string> = {
      mega_success: '神成',
      great_success: '大成',
      success: '成器',
      mutate: '奇变',
      steady: '稳火',
      shatter: '炸炉',
    };

    board.forEach((entry, idx) => {
      const col = idx % chipCols;
      const row = Math.floor(idx / chipCols);
      const cx = 18 + col * (chipW + chipGap);
      const cy = boardY + row * (chipH + chipGap);
      const pct = Math.round(entry.probability * 100);
      const isFrenzyZeroShatter = inFrenzy && entry.outcome === 'shatter';

      const chipFill = isFrenzyZeroShatter ? 'rgba(42, 74, 58, 0.85)' : 'rgba(22, 20, 25, 0.9)';
      const chipStroke = isFrenzyZeroShatter ? '#6ce6c1' : entry.color;
      drawRoundRect(ctx, { x: cx, y: cy, w: chipW, h: chipH }, 8, chipFill, chipStroke, isFrenzyZeroShatter ? 1.8 : 1.2);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isFrenzyZeroShatter ? '#6ce6c1' : entry.color;
      ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      const label = shortLabels[entry.outcome] ?? entry.label.slice(0, 2);
      ctx.fillText(isFrenzyZeroShatter ? '炸炉 0%!' : `${label}${pct}%`, cx + chipW / 2, cy + chipH / 2);
    });

    const boardBottom = boardY + chipH * 2 + chipGap;

    // 4. Bottom zones layout calculations
    const actionZoneY = height - safeBottom - 122;
    const valStripH = 72;
    const valStripY = actionZoneY - valStripH - 8;
    const stageTop = boardBottom + 6;
    const stageH = Math.max(170, valStripY - stageTop - 6);
    const stageScale = Math.min(1, stageH / 256);

    const shakeX = vfx?.anvilShakeX ?? 0;
    const shakeY = vfx?.anvilShakeY ?? 0;
    const centerX = width / 2 + shakeX;
    const centerY = stageTop + stageH * 0.56 + shakeY;

    // 5. Center Giant Forging Stage
    this.drawEmberHearth(ctx, centerX, centerY + 50 * stageScale, stageScale, nowSec, inFrenzy, session.shattered);

    // Massive forge_tools Anvil sprite (140px)
    const toolAtlas = this.sprites?.getAtlas('forge_tools') ?? null;
    const anvilSize = 140 * stageScale;
    const anvilY = centerY + 42 * stageScale;
    if (toolAtlas) {
      drawAtlasIcon(ctx, toolAtlas, FORGE_TOOL_INDEX.anvil, centerX, anvilY, anvilSize, {
        useFlash: (vfx?.anvilFlashFrames ?? 0) > 0,
      });
    } else {
      this.drawFallbackAnvil(ctx, centerX, anvilY, anvilSize);
    }

    // 136px Hero Artifact + Welded Inlays floating above anvil face
    const artifactSize = 136 * stageScale;
    const floatOffset = session.shattered ? 0 : Math.sin(nowSec * 3.2) * 3.5;
    const artifactX = centerX;
    const artifactY = centerY - 24 * stageScale + floatOffset;

    drawArtifactWithInlays(
      ctx,
      def,
      { variant: session.variant, secondaryVariant: session.secondaryVariant },
      artifactX,
      artifactY,
      artifactSize,
      !session.shattered,
      this.sprites,
      nowSec,
      {
        useFlash: (vfx?.anvilFlashFrames ?? 0) > 0,
        weldSlamTimer: fx?.weldSlamTimer ?? 0,
        squashX: fx?.embryoSquashX ?? 1,
        squashY: fx?.embryoSquashY ?? 1,
        alpha: session.shattered ? 0.34 : 1,
      },
    );

    if (session.shattered) {
      this.drawShatterCracks(ctx, artifactX, artifactY, artifactSize * 0.42);
    }

    // Animated forge_tools 玄铁神锤 (112px) above-right of artifact
    const hammerSize = 112 * stageScale;
    const hammerBaseX = centerX + 74 * stageScale;
    const hammerBaseY = centerY - 56 * stageScale;
    this.drawAnimatedHammer(ctx, toolAtlas, hammerBaseX, hammerBaseY, hammerSize, nowSec, fx, vfx);

    // Stage VFX: shockwaves, sparks, shatter shards, comic smokes (local to artifact center)
    if (fx) {
      this.drawStageParticles(ctx, artifactX, artifactY, fx);
    }

    // Giant Earthy/Chuunibyou Calligraphy Stamp & Combo Badge
    if (session.combo >= 2 && !session.shattered) {
      const praise = FORGE_CALLOUTS.comboPraise.find((p) => session.combo >= p.minCombo);
      const comboText = praise ? `连成 x${session.combo} · ${praise.label}` : `连成 x${session.combo}!`;
      const comboColor = praise?.color || '#59d2b0';
      const badgeW = Math.min(width - 40, comboText.length * 13 + 26);
      drawRoundRect(
        ctx,
        { x: 18, y: stageTop + 4, w: badgeW, h: 28 },
        14,
        'rgba(20, 17, 24, 0.88)',
        comboColor,
        1.4,
      );
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = comboColor;
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      ctx.fillText(comboText, 18 + badgeW / 2, stageTop + 18);
    }

    if ((vfx?.calloutTimer ?? 0) > 0 && vfx && vfx.calloutHeadline) {
      const stampScale = Math.max(0.85, Math.min(2.1, fx?.stampScale ?? 1));
      const stampY = stageTop + Math.min(54, stageH * 0.24);
      const baseFontSize = width < 370 ? 25 : 28;
      const scaledSize = Math.round(Math.min(44, baseFontSize * Math.min(1.55, stampScale)));

      ctx.save();
      ctx.translate(width / 2, stampY);
      ctx.rotate(-0.075);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `bold ${scaledSize}px serif`;
      ctx.strokeStyle = '#0c0c10';
      ctx.lineWidth = 6;
      ctx.strokeText(vfx.calloutHeadline, 0, 0, width - 36);
      ctx.fillStyle = vfx.calloutColor || '#ffd463';
      ctx.fillText(vfx.calloutHeadline, 0, 0, width - 36);
      ctx.restore();

      if (vfx.calloutSubline) {
        const subPillW = Math.min(width - 36, Math.max(210, vfx.calloutSubline.length * 14 + 28));
        const subY = stampY + 26;
        drawRoundRect(
          ctx,
          { x: (width - subPillW) / 2, y: subY, w: subPillW, h: 26 },
          13,
          'rgba(12, 11, 16, 0.86)',
          'rgba(255, 212, 99, 0.35)',
          1,
        );
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#f8ecd0';
        ctx.font = 'bold 14px "PingFang SC", sans-serif';
        ctx.fillText(vfx.calloutSubline, width / 2, subY + 13, subPillW - 16);
      }
    }

    // 6. Artifact Name & Live Valuation Strip
    const val = computeSessionValuation(session, save);
    const valBorder = session.shattered
      ? '#ff5d47'
      : val.orderMatched
        ? '#ffd463'
        : RARITY_META[def.rarity].color;
    drawRoundRect(
      ctx,
      { x: 18, y: valStripY, w: width - 36, h: valStripH },
      12,
      val.orderMatched ? 'rgba(46, 36, 18, 0.92)' : 'rgba(20, 18, 22, 0.92)',
      valBorder,
      val.orderMatched ? 2 : 1.5,
    );

    const titleText = formatSessionArtifactTitle(session);
    const affixTag = session.affix ? ` · 觉醒「${AWAKENED_AFFIXES[session.affix].name}」` : '';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = session.shattered ? '#ff7b5c' : RARITY_META[def.rarity].color;
    ctx.font = 'bold 15px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(`${titleText}${affixTag}`, width / 2, valStripY + 17, width - 56);

    const v1 = session.variant ? ARTIFACT_VARIANT_MAP[session.variant] : null;
    const v2 =
      session.secondaryVariant && session.secondaryVariant !== session.variant
        ? ARTIFACT_VARIANT_MAP[session.secondaryVariant]
        : null;
    const effectLine = v1 && v2
      ? `${v1.name}: ${v1.effectText} | ${v2.name}: ${v2.effectText}`
      : v1
        ? `${v1.name}: ${v1.effectText}`
        : def.traitText;
    ctx.fillStyle = '#dfd5c0';
    ctx.font = '13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(effectLine, width / 2, valStripY + 38, width - 56);

    if (session.shattered) {
      ctx.fillStyle = '#ff8b6e';
      ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
      ctx.fillText('器胚炸毁 · 回收炉渣后再战一炉', width / 2, valStripY + 58, width - 56);
    } else if (val.orderMatched) {
      const flashGold = Math.sin(nowSec * 9) > 0 ? '#ffd463' : '#fff2b2';
      ctx.fillStyle = flashGold;
      ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
      const crys = val.orderBonusCrystal > 0 ? ` · 赤晶+${val.orderBonusCrystal}` : '';
      ctx.fillText(
        `悬赏命中! 灵石+${val.stones} · 贡+${val.tributePoints}${crys}`,
        width / 2,
        valStripY + 58,
        width - 56,
      );
    } else {
      ctx.fillStyle = '#6ce6c1';
      ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
      ctx.fillText(
        `实时纳贡估值：灵石+${val.stones} · 天工贡+${val.tributePoints}`,
        width / 2,
        valStripY + 58,
        width - 56,
      );
    }

    // 7. Bottom Anti-Misclick Action Zone (y >= height - safeBottom - 122)
    this.drawBottomActionZone(ctx, width, actionZoneY, session, val, fx?.cashOutNotice || '', addButton);
  }

  private drawEmberHearth(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    scale: number,
    nowSec: number,
    inFrenzy: boolean,
    shattered: boolean,
  ): void {
    const pulse = 1 + Math.sin(nowSec * (inFrenzy ? 12 : 5)) * 0.08;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pulse, pulse * 0.52);

    const layers: Array<{ r: number; color: string; alpha: number }> = shattered
      ? [
          { r: 84 * scale, color: '#ff5d47', alpha: 0.08 },
          { r: 52 * scale, color: '#6b5e58', alpha: 0.16 },
        ]
      : inFrenzy
        ? [
            { r: 108 * scale, color: '#ff5d47', alpha: 0.18 },
            { r: 78 * scale, color: '#ff964f', alpha: 0.24 },
            { r: 48 * scale, color: '#ffd463', alpha: 0.34 },
          ]
        : [
            { r: 94 * scale, color: '#ff5d47', alpha: 0.12 },
            { r: 66 * scale, color: '#ff964f', alpha: 0.18 },
            { r: 40 * scale, color: '#ffd463', alpha: 0.24 },
          ];

    for (const layer of layers) {
      ctx.globalAlpha = layer.alpha;
      ctx.fillStyle = layer.color;
      ctx.beginPath();
      ctx.arc(0, 0, layer.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFallbackAnvil(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    size: number,
  ): void {
    const w = size * 0.82;
    const h = size * 0.45;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#2d282c';
    ctx.strokeStyle = '#c9a65b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, -h * 0.38);
    ctx.lineTo(w * 0.5, -h * 0.38);
    ctx.lineTo(w * 0.34, h * 0.1);
    ctx.lineTo(w * 0.44, h * 0.52);
    ctx.lineTo(-w * 0.44, h * 0.52);
    ctx.lineTo(-w * 0.34, h * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawShatterCracks(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = '#ff5d47';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, -r * 0.5);
    ctx.lineTo(-r * 0.1, -r * 0.05);
    ctx.lineTo(r * 0.65, r * 0.55);
    ctx.moveTo(r * 0.55, -r * 0.65);
    ctx.lineTo(0, 0);
    ctx.lineTo(-r * 0.45, r * 0.7);
    ctx.stroke();
    ctx.restore();
  }

  private drawAnimatedHammer(
    ctx: CanvasRenderingContext2D,
    toolAtlas: ReturnType<SpriteBank['getAtlas']>,
    baseX: number,
    baseY: number,
    size: number,
    nowSec: number,
    fx: EngineForgeView['anvilStageFx'],
    vfx: EngineForgeView['anvilVfx'],
  ): void {
    let dx = 0;
    let dy = 0;
    let rot = 0.28 + Math.sin(nowSec * 2.6) * 0.05;

    if (fx && fx.hammerPhase !== 'idle') {
      const p = Math.max(0, Math.min(1, fx.hammerProgress));
      if (fx.hammerPhase === 'windup') {
        rot = 0.28 + p * 0.72;
        dx = 16 * p;
        dy = -18 * p;
      } else if (fx.hammerPhase === 'snap') {
        rot = 1.0 - p * 1.48;
        dx = 16 - 58 * p;
        dy = -18 + 46 * p;
      } else if (fx.hammerPhase === 'rebound') {
        rot = -0.48 + p * 0.76;
        dx = -42 * (1 - p);
        dy = 28 * (1 - p);
      }
    } else if (vfx && vfx.hammerSwingTimer > 0) {
      const t = Math.min(1, vfx.hammerSwingTimer / 0.18);
      rot = -0.45 + (1 - t) * 0.73;
      dx = -34 * t;
      dy = 22 * t;
    }

    const hx = baseX + dx;
    const hy = baseY + dy;

    if (toolAtlas) {
      drawAtlasIcon(ctx, toolAtlas, FORGE_TOOL_INDEX.hammer, hx, hy, size, {
        rotation: rot,
      });
    } else {
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(rot);
      ctx.fillStyle = '#c9a65b';
      ctx.fillRect(-4, -10, 8, size * 0.45);
      ctx.fillStyle = '#3c3e48';
      ctx.strokeStyle = '#ffd463';
      ctx.lineWidth = 2;
      ctx.fillRect(-size * 0.22, -size * 0.22, size * 0.44, size * 0.24);
      ctx.strokeRect(-size * 0.22, -size * 0.22, size * 0.44, size * 0.24);
      ctx.restore();
    }
  }

  private drawStageParticles(
    ctx: CanvasRenderingContext2D,
    ax: number,
    ay: number,
    fx: NonNullable<EngineForgeView['anvilStageFx']>,
  ): void {
    // Shockwave rings
    for (const ring of fx.rings) {
      const alpha = Math.max(0, ring.life / Math.max(0.01, ring.maxLife));
      ctx.save();
      ctx.strokeStyle = ring.color;
      ctx.globalAlpha = alpha * 0.85;
      ctx.lineWidth = Math.max(1.5, 4 * alpha);
      ctx.beginPath();
      ctx.arc(ax, ay, ring.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Comic black smoke puffs
    for (const sm of fx.smokes) {
      const alpha = Math.max(0, sm.life / Math.max(0.01, sm.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha * 0.65;
      ctx.fillStyle = '#2b262c';
      ctx.strokeStyle = '#0c0c10';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ax + sm.x, ay + sm.y, sm.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Gravity sparks
    for (const sp of fx.sparks) {
      const alpha = Math.max(0, sp.life / Math.max(0.01, sp.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(ax + sp.x, ay + sp.y, sp.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Spinning shatter shards
    for (const sh of fx.shards) {
      const alpha = Math.max(0, sh.life / Math.max(0.01, sh.maxLife));
      ctx.save();
      ctx.translate(ax + sh.x, ay + sh.y);
      ctx.rotate(sh.rot);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = sh.color;
      ctx.strokeStyle = '#0c0c10';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-8, -5);
      ctx.lineTo(9, -2);
      ctx.lineTo(3, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawBottomActionZone(
    ctx: CanvasRenderingContext2D,
    width: number,
    zoneY: number,
    session: AnvilSessionState,
    val: ReturnType<typeof computeSessionValuation>,
    cashOutNotice: string,
    addButton: ButtonAddFn,
  ): void {
    const gap = 10;

    if (session.shattered) {
      const hasNotice = Boolean(cashOutNotice);
      drawRoundRect(
        ctx,
        { x: 18, y: zoneY, w: width - 36, h: 42 },
        10,
        'rgba(62, 22, 20, 0.85)',
        hasNotice ? '#ffd463' : '#ff5d47',
        1.4,
      );
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = hasNotice ? '#ffd463' : '#ffd4b8';
      ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
      ctx.fillText(
        hasNotice
          ? `${cashOutNotice}（返还 灵石+${session.refundedStones} · 玄铁+${session.refundedIron}）`
          : `炸炉回炉返还：灵石+${session.refundedStones} · 玄铁+${session.refundedIron}`,
        width / 2,
        zoneY + 21,
        width - 52,
      );

      const retryW = Math.floor((width - 36 - gap) * 0.6);
      const closeW = width - 36 - gap - retryW;
      addButton(
        'anvil_retry',
        { x: 18, y: zoneY + 50, w: retryW, h: 54 },
        '不服！再来一炉！',
        {
          fontSize: 15,
          fill: '#4b2c19',
          stroke: '#ff964f',
          textColor: '#ffd463',
        },
      );
      addButton(
        'anvil_close',
        { x: 18 + retryW + gap, y: zoneY + 50, w: closeW, h: 54 },
        '忍痛离开',
        {
          fontSize: 15,
          fill: '#201d22',
          stroke: 'rgba(255,255,255,0.28)',
          textColor: '#d0c8b8',
        },
      );
      return;
    }

    if (session.cashedOut) {
      drawRoundRect(
        ctx,
        { x: 18, y: zoneY, w: width - 36, h: 42 },
        10,
        'rgba(22, 46, 38, 0.88)',
        '#6ce6c1',
        1.4,
      );
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#d7fff2';
      ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
      ctx.fillText(cashOutNotice || '已封炉结宝！', width / 2, zoneY + 21, width - 52);

      const retryW = Math.floor((width - 36 - gap) * 0.58);
      const closeW = width - 36 - gap - retryW;
      addButton(
        'anvil_retry',
        { x: 18, y: zoneY + 50, w: retryW, h: 54 },
        '趁热打铁 · 再开一炉',
        {
          fontSize: 15,
          fill: '#4b3719',
          stroke: '#ffd463',
          textColor: '#ffd463',
        },
      );
      addButton(
        'anvil_close',
        { x: 18 + retryW + gap, y: zoneY + 50, w: closeW, h: 54 },
        '返回炼器坊',
        {
          fontSize: 15,
          fill: '#202b27',
          stroke: '#6ce6c1',
          textColor: '#d7fff2',
        },
      );
      return;
    }

    // Active forging state: prompt above + anti-misclick bottom buttons
    drawRoundRect(
      ctx,
      { x: 18, y: zoneY, w: width - 36, h: 38 },
      19,
      'rgba(46, 33, 18, 0.88)',
      '#ffd463',
      1.4,
    );
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd463';
    ctx.font = 'bold 14px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('👆 点击上方打铁台任意处 · 哐哐抡锤！', width / 2, zoneY + 19);

    if (session.strikesCount === 0) {
      addButton(
        'anvil_cancel',
        { x: 18, y: zoneY + 46, w: width - 36, h: 54 },
        '暂不开锤 · 退回全部材料',
        {
          fontSize: 14,
          fill: '#211f24',
          stroke: 'rgba(255,255,255,0.28)',
          textColor: '#dcd3c2',
        },
      );
    } else {
      const keepW = Math.floor((width - 36 - gap) * 0.36);
      const tribW = width - 36 - gap - keepW;
      addButton(
        'anvil_keep',
        { x: 18, y: zoneY + 46, w: keepW, h: 54 },
        '封炉收宝',
        {
          fontSize: 15,
          fill: '#1f352e',
          stroke: '#6ce6c1',
          textColor: '#d7fff2',
        },
      );
      addButton(
        'anvil_tribute',
        { x: 18 + keepW + gap, y: zoneY + 46, w: tribW, h: 54 },
        `宗门纳贡 +${val.stones}石/+${val.tributePoints}贡`,
        {
          fontSize: 14,
          fill: '#4b3719',
          stroke: '#ffd463',
          textColor: '#ffd463',
        },
      );
    }
  }
}
