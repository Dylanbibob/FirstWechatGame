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
  MAX_ANVIL_LEVEL,
  getForgeRealmForLevel,
} from '../config/forgeTax';
import type { GameEngine } from './engine';
import {
  computeSessionValuation,
  computeTicketBoard,
  getAnvilFrenzyState,
} from './forgeSession';
import {
  drawArtifactWithInlays,
  drawRoundRect,
  type ButtonAddFn,
  type EngineForgeView,
} from './forgeUiRenderer';
import { drawPlaqueRect, drawRecessedWell } from './uiPrimitives';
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
  const realm = getForgeRealmForLevel(session.level);
  return `${prefix}${def.name} +${session.level}/${MAX_ANVIL_LEVEL} [${realm.label}·${rarityLabel}]`;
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
    const frenzy = getAnvilFrenzyState(session);
    const inFrenzy = frenzy.inFrenzy;
    const realm = getForgeRealmForLevel(session.level);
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
      ? '轰隆裂炉 · 跌级保底'
      : session.cracked
        ? '裂炉跌级'
        : session.cashedOut
          ? '封炉已毕'
          : inFrenzy
            ? '狂暴打铁'
            : session.heat >= 70
              ? '炉火纯青'
              : '开炉锻打';
    ctx.fillText(
      `${recipe.name} · +${session.level}/${MAX_ANVIL_LEVEL} · ${stateTag}`,
      18,
      safeTop + 20,
      headerMaxW,
    );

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

    if (inFrenzy) {
      // Pulsing crimson-gold outer frame (zero shadowBlur)
      drawRoundRect(
        ctx,
        { x: meterRect.x - 2, y: meterRect.y - 2, w: meterRect.w + 4, h: meterRect.h + 4 },
        16,
        'rgba(255, 59, 48, 0.14)',
        frenzyPulse > 0.5 ? '#ff3b30' : '#ffd463',
        1.4,
      );
    }

    drawRoundRect(
      ctx,
      meterRect,
      14,
      inFrenzy ? '#230d10' : '#1a1614',
      inFrenzy ? (frenzyPulse > 0.5 ? '#ffd463' : '#ff3b30') : 'rgba(255, 150, 79, 0.55)',
      inFrenzy ? 2.2 : 1.4,
    );

    const frenzyDuration = Math.max(0.01, frenzy.frenzyDurationSec || 5.0);
    const barPct = inFrenzy
      ? Math.max(0, Math.min(1, frenzy.frenzyTimeLeftSec / frenzyDuration))
      : Math.max(0, Math.min(1, session.heat / 100));

    if (barPct > 0) {
      const fillW = Math.max(16, (meterRect.w - 4) * barPct);
      if (inFrenzy) {
        drawRoundRect(
          ctx,
          { x: meterRect.x + 2, y: meterRect.y + 2, w: fillW, h: meterRect.h - 4 },
          12,
          frenzyPulse > 0.5 ? 'rgba(220, 44, 38, 0.78)' : 'rgba(255, 93, 52, 0.72)',
        );
        drawRoundRect(
          ctx,
          {
            x: meterRect.x + 3,
            y: meterRect.y + 3,
            w: Math.max(12, fillW - 2),
            h: Math.max(6, (meterRect.h - 6) * 0.48),
          },
          8,
          `rgba(255, 212, 99, ${(0.28 + frenzyPulse * 0.28).toFixed(2)})`,
        );
      } else {
        drawRoundRect(
          ctx,
          { x: meterRect.x + 2, y: meterRect.y + 2, w: fillW, h: meterRect.h - 4 },
          12,
          'rgba(255, 134, 62, 0.36)',
        );
      }
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = inFrenzy ? '#fff4c2' : '#ffd463';
    ctx.font = 'bold 12.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      inFrenzy
        ? `🔥 狂暴打铁 ${frenzy.frenzyTimeLeftSec.toFixed(1)}s · 免碎连敲 · 峰值+${frenzy.frenzyPeakLevel}`
        : `炉温 ${Math.round(session.heat)}/100 · 满百开启狂暴免碎期`,
      meterRect.x + meterRect.w / 2,
      meterRect.y + meterRect.h / 2,
      meterRect.w - 14,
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

    // 3. Focused Risk-Reward Duo Capsules + 48x44 '?' 7-Outcome Detail Toggle
    const boardY = meterY + 34;
    const board = computeTicketBoard(session, save);
    const getProb = (outcome: string) =>
      board.find((e) => e.outcome === outcome)?.probability ?? 0;
    const successTotalPct = Math.round(
      (getProb('mega_success') + getProb('great_success') + getProb('success') + getProb('mutate')) * 100,
    );
    const mutatePct = Math.round(getProb('mutate') * 100);
    const slipPct = Math.round(getProb('slip') * 100);
    const shatterPct = inFrenzy ? 0 : Math.round(getProb('shatter') * 100);
    const riskTotalPct = slipPct + shatterPct;
    const detailOpen = Boolean(eng.anvilOddsDetailOpen);

    const toggleBtnW = 48;
    const duoGap = 8;
    const duoAreaW = width - 36 - toggleBtnW - duoGap;
    const leftPillW = Math.floor((duoAreaW - duoGap) * 0.52);
    const rightPillW = duoAreaW - duoGap - leftPillW;
    const pillH = 44;

    drawRecessedWell(ctx, { x: 18, y: boardY, w: leftPillW, h: pillH }, {
      radius: 10,
      fill: 'rgba(14, 24, 20, 0.9)',
      stroke: 'rgba(108, 230, 193, 0.55)',
      lineWidth: 1.3,
    });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#6ce6c1';
    ctx.font = 'bold 14px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      `成器升阶 ${successTotalPct}%`,
      18 + leftPillW / 2,
      boardY + 15,
      leftPillW - 10,
    );
    ctx.fillStyle = mutatePct >= 5 ? '#c28bff' : 'rgba(229, 212, 178, 0.72)';
    ctx.font = '13px "PingFang SC", sans-serif';
    ctx.fillText(
      mutatePct >= 5 ? `含天外奇变 ${mutatePct}%` : `稳火守炉 ${Math.round(getProb('steady') * 100)}%`,
      18 + leftPillW / 2,
      boardY + 33,
      leftPillW - 10,
    );

    const rightPillX = 18 + leftPillW + duoGap;
    const hasHighShatter = !inFrenzy && shatterPct >= 15;
    drawRecessedWell(ctx, { x: rightPillX, y: boardY, w: rightPillW, h: pillH }, {
      radius: 10,
      fill: inFrenzy
        ? 'rgba(18, 42, 32, 0.92)'
        : hasHighShatter
          ? 'rgba(46, 16, 16, 0.92)'
          : 'rgba(22, 18, 16, 0.9)',
      stroke: inFrenzy
        ? '#6ce6c1'
        : hasHighShatter
          ? '#ff5d47'
          : 'rgba(255, 150, 79, 0.5)',
      lineWidth: 1.3,
    });
    ctx.fillStyle = inFrenzy ? '#6ce6c1' : hasHighShatter ? '#ff6e54' : '#ff964f';
    ctx.font = 'bold 14px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      inFrenzy ? '🛡 免碎连敲' : riskTotalPct === 0 ? '🛡 稳健无碎' : `风险总计 ${riskTotalPct}%`,
      rightPillX + rightPillW / 2,
      boardY + 15,
      rightPillW - 10,
    );
    ctx.fillStyle = inFrenzy ? '#d7fff2' : 'rgba(235, 218, 192, 0.78)';
    ctx.font = '13px "PingFang SC", sans-serif';
    ctx.fillText(
      inFrenzy ? `裂炉0% · 滑锤${slipPct}%` : `滑锤${slipPct}% · 裂炉${shatterPct}%`,
      rightPillX + rightPillW / 2,
      boardY + 33,
      rightPillW - 10,
    );

    addButton(
      'anvil_toggle_odds',
      { x: 18 + duoAreaW + duoGap, y: boardY, w: toggleBtnW, h: pillH },
      '',
      {
        icon: 'guide_q',
        variant: detailOpen ? 'primary' : 'secondary',
        stroke: detailOpen ? '#ffd463' : 'rgba(216, 179, 102, 0.55)',
        textColor: '#ffd463',
      },
    );

    const boardBottom = boardY + pillH;

    // 4. Bottom zones layout calculations
    const actionZoneY = height - safeBottom - 122;
    const showCharmRow = !session.shattered && !session.cashedOut;
    const charmStripH = showCharmRow ? 44 : 0;
    const charmStripY = actionZoneY - charmStripH - (showCharmRow ? 8 : 0);
    const valStripH = 70;
    const valStripY = (showCharmRow ? charmStripY : actionZoneY) - valStripH - 6;
    const stageTop = boardBottom + 6;
    const stageH = Math.max(156, valStripY - stageTop - 6);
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

    // Forge Realm badge (top-right of stage) & Combo Badge (top-left of stage)
    const realmBadgeText = `${realm.label} +${session.level}/${MAX_ANVIL_LEVEL}`;
    const realmBadgeW = Math.min(168, Math.max(122, realmBadgeText.length * 10.5 + 20));
    const realmBadgeX = width - 18 - realmBadgeW;
    drawRoundRect(
      ctx,
      { x: realmBadgeX, y: stageTop + 4, w: realmBadgeW, h: 28 },
      14,
      'rgba(20, 17, 24, 0.9)',
      realm.color,
      1.6,
    );
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = realm.color;
    ctx.font = 'bold 12.5px "PingFang SC", sans-serif';
    ctx.fillText(realmBadgeText, realmBadgeX + realmBadgeW / 2, stageTop + 18, realmBadgeW - 12);

    if (session.combo >= 2 && !session.shattered) {
      const praise = FORGE_CALLOUTS.comboPraise.find((p) => session.combo >= p.minCombo);
      const comboText = praise ? `连成 x${session.combo} · ${praise.label}` : `连成 x${session.combo}!`;
      const comboColor = praise?.color || '#59d2b0';
      const maxComboW = Math.max(96, realmBadgeX - 24);
      const badgeW = Math.min(maxComboW, comboText.length * 12 + 22);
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
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(comboText, 18 + badgeW / 2, stageTop + 18, badgeW - 10);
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

    // 6. Artifact Name & Live Valuation Strip (recessed panel contrasting convex action buttons)
    const val = computeSessionValuation(session, save);
    const valBorder = session.shattered
      ? '#ff5d47'
      : val.orderMatched
        ? '#ffd463'
        : RARITY_META[def.rarity].color;
    drawRecessedWell(ctx, { x: 18, y: valStripY, w: width - 36, h: valStripH }, {
      radius: 12,
      fill: val.orderMatched ? 'rgba(40, 30, 14, 0.94)' : 'rgba(13, 12, 16, 0.94)',
      stroke: valBorder,
      lineWidth: val.orderMatched ? 1.8 : 1.3,
    });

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
      ctx.fillText('轰隆裂炉 · 跌级保底（炉渣回返）', width / 2, valStripY + 57, width - 56);
    } else if (session.cracked) {
      ctx.fillStyle = '#ffae52';
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      ctx.fillText(
        `轰隆裂炉 · 跌级保底（估值 灵石+${val.stones} · 贡+${val.tributePoints}）`,
        width / 2,
        valStripY + 57,
        width - 56,
      );
    } else if (val.orderMatched) {
      const flashGold = Math.sin(nowSec * 9) > 0 ? '#ffd463' : '#fff2b2';
      ctx.fillStyle = flashGold;
      ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
      const crys = val.orderBonusCrystal > 0 ? ` · 赤晶+${val.orderBonusCrystal}` : '';
      ctx.fillText(
        `悬赏命中! 灵石+${val.stones} · 贡+${val.tributePoints}${crys}`,
        width / 2,
        valStripY + 57,
        width - 56,
      );
    } else {
      ctx.fillStyle = '#6ce6c1';
      ctx.font = 'bold 13.5px "PingFang SC", sans-serif';
      ctx.fillText(
        `实时纳贡估值：灵石+${val.stones} · 天工贡+${val.tributePoints}`,
        width / 2,
        valStripY + 57,
        width - 56,
      );
    }

    if (showCharmRow) {
      const hasCharm = save.materials.charms > 0;
      const charmOn = Boolean(session.charmProtected);
      const canAdCharm = engine.isRewardedAdAvailable?.('forge_charm') ?? true;
      if (hasCharm || charmOn || !canAdCharm) {
        addButton(
          'anvil_toggle_charm',
          { x: 18, y: charmStripY, w: width - 36, h: 44 },
          hasCharm || charmOn
            ? `护炉符 (${save.materials.charms}) · ${charmOn ? '已开启防裂保级' : '点击开启防裂保级'}`
            : '护炉符 (0) · 未保护',
          {
            fontSize: 13.5,
            variant: charmOn ? 'primary' : hasCharm ? 'secondary' : 'subtle',
            topFill: charmOn ? '#4f3b16' : hasCharm ? '#1d1b20' : undefined,
            bottomFill: charmOn ? '#2d200a' : hasCharm ? '#131216' : undefined,
            stroke: charmOn
              ? '#ffd463'
              : hasCharm
                ? 'rgba(216, 179, 102, 0.42)'
                : 'rgba(255, 255, 255, 0.2)',
            textColor: charmOn ? '#ffd463' : hasCharm ? '#e8dcc2' : '#b7b3a8',
          },
        );
      } else {
        const adW = Math.min(132, Math.floor((width - 44) * 0.44));
        const toggleW = width - 36 - 8 - adW;
        addButton(
          'anvil_toggle_charm',
          { x: 18, y: charmStripY, w: toggleW, h: 44 },
          `护炉符 (0) · 未保护`,
          {
            fontSize: 13,
            variant: 'subtle',
            stroke: 'rgba(255, 255, 255, 0.2)',
            textColor: '#b7b3a8',
          },
        );
        addButton(
          'anvil_ad_charm',
          { x: 18 + toggleW + 8, y: charmStripY, w: adW, h: 44 },
          '观影领护符+1',
          {
            fontSize: 13,
            variant: 'primary',
            topFill: '#4f3b16',
            bottomFill: '#2d200a',
            stroke: '#ffd463',
            textColor: '#ffd463',
          },
        );
      }
    }

    // 7. Bottom Anti-Misclick Action Zone (y >= height - safeBottom - 122)
    this.drawBottomActionZone(ctx, width, actionZoneY, session, inFrenzy, val, fx?.cashOutNotice || '', addButton);

    // Optional expanded 7-outcome probability drawer (on-demand via 48x44 '?')
    if (detailOpen) {
      const popRect: Rect = { x: 18, y: boardBottom + 6, w: width - 36, h: 78 };
      drawPlaqueRect(ctx, popRect, {
        radius: 10,
        topFill: 'rgba(28, 25, 32, 0.98)',
        bottomFill: 'rgba(16, 14, 20, 0.98)',
        plinthColor: '#08070a',
        plinthDepth: 3,
        stroke: '#ffd463',
        lineWidth: 1.4,
      });
      const shortLabels: Record<string, string> = {
        mega_success: '神成',
        great_success: '大成',
        success: '成器',
        mutate: '奇变',
        steady: '稳火',
        slip: '滑锤',
        shatter: '裂炉',
      };
      board.forEach((entry, idx) => {
        const row = idx < 4 ? 0 : 1;
        const colsInRow = row === 0 ? 4 : 3;
        const col = row === 0 ? idx : idx - 4;
        const chipGap = 6;
        const innerW = popRect.w - 16;
        const chipW = (innerW - chipGap * (colsInRow - 1)) / colsInRow;
        const cx = popRect.x + 8 + col * (chipW + chipGap);
        const cy = popRect.y + 8 + row * 32;
        const pct = Math.round(entry.probability * 100);
        const isZeroShatter = inFrenzy && entry.outcome === 'shatter';
        drawRoundRect(
          ctx,
          { x: cx, y: cy, w: chipW, h: 26 },
          6,
          isZeroShatter ? 'rgba(30, 58, 44, 0.9)' : 'rgba(12, 11, 15, 0.88)',
          isZeroShatter ? '#6ce6c1' : entry.color,
          1,
        );
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isZeroShatter ? '#6ce6c1' : entry.color;
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.fillText(
          `${shortLabels[entry.outcome] ?? entry.label}${isZeroShatter ? '0%' : `${pct}%`}`,
          cx + chipW / 2,
          cy + 13,
          chipW - 4,
        );
      });
    }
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
    inFrenzy: boolean,
    val: ReturnType<typeof computeSessionValuation>,
    cashOutNotice: string,
    addButton: ButtonAddFn,
  ): void {
    const gap = 10;
    drawRecessedWell(ctx, { x: 12, y: zoneY - 5, w: width - 24, h: 109 }, {
      radius: 14,
      fill: 'rgba(10, 9, 14, 0.82)',
      stroke: 'rgba(216, 179, 102, 0.22)',
      lineWidth: 1,
    });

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
          : `轰隆裂炉 · 跌级保底（返还 灵石+${session.refundedStones} · 玄铁+${session.refundedIron}）`,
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
          variant: 'primary',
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
          variant: 'primary',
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
      inFrenzy ? 'rgba(72, 22, 18, 0.92)' : 'rgba(46, 33, 18, 0.88)',
      inFrenzy ? '#ff5d47' : '#ffd463',
      inFrenzy ? 1.8 : 1.4,
    );
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = inFrenzy ? '#fff2b2' : '#ffd463';
    ctx.font = 'bold 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      inFrenzy
        ? '⚡ 狂暴打铁期！狂点上方极速连敲 · 随时可点下方收手！'
        : '👆 点击上方打铁台任意处 · 哐哐抡锤！',
      width / 2,
      zoneY + 19,
      width - 52,
    );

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
        inFrenzy ? '见好收手·封炉' : '封炉收宝',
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
          variant: 'primary',
          fill: '#4b3719',
          stroke: '#ffd463',
          textColor: '#ffd463',
        },
      );
    }
  }
}
