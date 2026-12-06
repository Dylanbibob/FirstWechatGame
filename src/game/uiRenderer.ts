import { SECT_RIVALS, computePowerBreakdown } from '../config/artifacts';
import { getPartnerAwakeningHint } from '../config/awakenings';
import { BIOME_MAP } from '../config/biomes';
import { BOSS_MAP } from '../config/bosses';
import { WECHAT_COMPLIANCE } from '../config/compliance';
import { getLocalDateKey } from '../config/dailyAndFeats';
import { EVOLUTION_MAP } from '../config/evolution';
import { HERO_DEFS, getHeroDef, type HeroDef } from '../config/heroes';
import { META_UPGRADES, getMetaUpgradeCost } from '../config/metaUpgrades';
import { TUNING } from '../config/params';
import {
  SHRINE_DECLINE_DESC,
  SHRINE_DECLINE_LABEL,
  SHRINE_PACT_MAP,
} from '../config/shrines';
import { SKILL_MAP, SKILL_RARITY_META, SYNERGY_MAP, computeSkillSynergies } from '../config/skills';
import { getFeverRatio } from './combatFeel';
import type { GameEngine } from './engine';
import { getCodexCount } from './forge';
import { ForgeUiRenderer, drawRoundRect, type ButtonAddFn } from './forgeUiRenderer';
import {
  computeCountUpValue,
  computeStaggerSlideOffset,
  drawBossIntroOverlay,
  drawCalloutBanner,
  drawCardRarityGleam,
  drawFeverGaugePill,
  drawStreakHudPill,
} from './juiceRenderer';
import {
  FORGE_TOOL_INDEX,
  META_INDEX,
  SKILL_INDEX,
  VARIANT_INLAY_INDEX,
  WORLD_OBJECT_INDEX,
  drawAtlasIcon,
  type SpriteBank,
  type SpriteKey,
} from './sprites';
import type { AnvilSessionState, GroundHazard, Rect, UiButtonHitbox } from './types';
import {
  computeGameplayHudLayout,
  computeLeaderboardCardRect,
  drawPlaqueRect,
  drawRecessedWell,
  drawVectorUiIcon,
  type UiVectorIconKind,
} from './uiPrimitives';

type EngineUiExt = GameEngine & {
  guideModalOpen?: boolean;
  heroModalOpen?: boolean;
  tutorialPraiseText?: string;
  tutorialPraiseTimer?: number;
  seenBankedSkillTip?: boolean;
  seenTribulationTip?: boolean;
  anvilSession?: AnvilSessionState | null;
  groundHazards?: GroundHazard[];
  qiVeinAnchorX?: number;
  qiVeinAnchorY?: number;
  qiVeinTier?: 0 | 1 | 2;
  qiVeinDepleted?: boolean;
  qiVeinBoostTimer?: number;
  dragonComboStacks?: number;
  afkLockedActive?: boolean;
  springSurgeTimerSec?: number;
  bulletSlowTimer?: number;
  dragonStrideReady?: boolean;
};

type ForgeUiExt = ForgeUiRenderer & {
  drawAnvilOverlay?: (
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    addButton: ButtonAddFn,
  ) => void;
};

export class UiRenderer {
  private hitboxes: UiButtonHitbox[] = [];
  private sprites: SpriteBank | null;
  private forgeUi: ForgeUiRenderer;
  private suppressButtons = false;
  private draftOpenMs = 0;
  private lastDraftRef: unknown = null;
  private resultOpenMs = 0;
  private lastSummaryRef: unknown = null;

  constructor(sprites: SpriteBank | null = null) {
    this.sprites = sprites;
    this.forgeUi = new ForgeUiRenderer(sprites);
  }

  render(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    this.hitboxes = [];
    const ext = engine as EngineUiExt;
    const guideOpen = Boolean(ext.guideModalOpen);
    const heroOpen = Boolean(ext.heroModalOpen);
    const anvilOpen = engine.phase === 'FORGE' && Boolean(ext.anvilSession);
    const realAddBtn: ButtonAddFn = (id, rect, label, opts) =>
      this.addButton(ctx, engine, id, rect, label, opts);
    const noopAddBtn: ButtonAddFn = () => {};

    this.suppressButtons = guideOpen || heroOpen;

    if (engine.phase === 'TITLE_PLAYABLE') {
      this.drawTitleUi(ctx, engine);
    } else if (engine.phase === 'PLAYING' || engine.phase === 'TRANSITION_TO_PLAY') {
      this.drawGameplayHud(ctx, engine);
    } else if (engine.phase === 'SKILL_DRAFT') {
      this.drawGameplayHud(ctx, engine);
      this.drawSkillDraft(ctx, engine);
    } else if (engine.phase === 'SHRINE_DRAFT') {
      this.drawGameplayHud(ctx, engine);
      this.drawShrineDraft(ctx, engine);
    } else if (engine.phase === 'PAUSED') {
      this.drawGameplayHud(ctx, engine);
      this.drawPauseModal(ctx, engine);
    } else if (engine.phase === 'REVIVE_OFFER') {
      this.drawGameplayHud(ctx, engine);
      this.drawReviveModal(ctx, engine);
    } else if (engine.phase === 'RESULT') {
      this.drawResultScreen(ctx, engine);
    } else if (engine.phase === 'META_SHOP') {
      this.drawMetaShop(ctx, engine);
    } else if (engine.phase === 'FORGE') {
      this.forgeUi.drawForgePage(
        ctx,
        engine,
        anvilOpen || guideOpen || heroOpen ? noopAddBtn : realAddBtn,
      );
      if (anvilOpen) {
        (this.forgeUi as ForgeUiExt).drawAnvilOverlay?.(
          ctx,
          engine,
          guideOpen || heroOpen ? noopAddBtn : realAddBtn,
        );
      }
    } else if (engine.phase === 'CODEX') {
      this.forgeUi.drawCodexPage(ctx, engine, guideOpen || heroOpen ? noopAddBtn : realAddBtn);
    } else if (engine.phase === 'LEADERBOARD') {
      this.drawLeaderboard(ctx, engine);
    }

    this.suppressButtons = false;

    if (heroOpen) {
      this.drawHeroSelectModal(ctx, engine);
    } else if (guideOpen) {
      this.drawGuideModal(ctx, engine);
    }

    if (!WECHAT_COMPLIANCE && engine.adSim.active) {
      this.drawAdSimulationOverlay(ctx, engine);
    }

    const toast = engine.platform.getToast() ?? engine.toastNoticeText;
    if (toast) {
      this.drawToast(ctx, engine, toast);
    }

    if (!WECHAT_COMPLIANCE && engine.platform.debugEnabled) {
      this.drawDebugOverlay(ctx, engine);
    }

    engine.uiButtons = this.hitboxes;
  }

  private drawWrappedText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    lineHeight: number,
    maxLines = 3,
  ): number {
    const lines: string[] = [];
    let current = '';
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '\n') {
        lines.push(current);
        current = '';
        continue;
      }
      const next = current + ch;
      if (ctx.measureText(next).width > maxWidth && current.length > 0) {
        lines.push(current);
        current = ch;
      } else {
        current = next;
      }
    }
    if (current.length > 0) {
      lines.push(current);
    }

    const count = Math.min(maxLines, lines.length);
    for (let i = 0; i < count; i++) {
      let line = lines[i];
      if (i === count - 1 && lines.length > maxLines) {
        while (line.length > 1 && ctx.measureText(`${line}…`).width > maxWidth) {
          line = line.slice(0, -1);
        }
        line = `${line}…`;
      }
      ctx.fillText(line, x, y + i * lineHeight);
    }
    return count;
  }

  private addButton(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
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
  ): void {
    const isPressed = !this.suppressButtons && engine.getPressedButtonId() === id;
    const variant = opts?.variant ?? 'secondary';
    const plinthDepth = variant === 'primary' ? 4 : variant === 'subtle' ? 2 : 3;

    if (!this.suppressButtons) {
      this.hitboxes.push({ id, rect });
    }

    const defaultTop =
      variant === 'primary'
        ? '#4e391b'
        : variant === 'subtle'
          ? 'rgba(26, 25, 29, 0.94)'
          : 'rgba(38, 34, 30, 0.96)';
    const defaultBottom =
      variant === 'primary'
        ? '#281c0c'
        : variant === 'subtle'
          ? 'rgba(17, 16, 20, 0.94)'
          : 'rgba(22, 20, 18, 0.96)';

    const faceRect = drawPlaqueRect(ctx, rect, {
      radius: opts?.radius ?? 10,
      topFill: opts?.topFill || opts?.fill || defaultTop,
      bottomFill: opts?.bottomFill || (opts?.fill ? undefined : defaultBottom),
      plinthColor:
        opts?.plinthColor ||
        (variant === 'primary' ? '#120b05' : 'rgba(7, 6, 10, 0.92)'),
      plinthDepth,
      pressed: isPressed,
      stroke:
        opts?.stroke ||
        (variant === 'primary'
          ? '#ffd463'
          : variant === 'subtle'
            ? 'rgba(216, 179, 102, 0.28)'
            : 'rgba(216, 179, 102, 0.5)'),
      lineWidth: variant === 'primary' ? 2 : 1.5,
      rimColor:
        variant === 'primary'
          ? 'rgba(255, 246, 218, 0.34)'
          : variant === 'subtle'
            ? 'rgba(255, 246, 218, 0.12)'
            : 'rgba(255, 246, 218, 0.22)',
      innerGlowStroke: opts?.innerGlowStroke,
    });

    const textColor = opts?.textColor || '#f2e6cf';
    const subColor = opts?.subColor || 'rgba(229, 212, 178, 0.72)';
    const cx = faceRect.x + faceRect.w / 2;
    const cy = faceRect.y + faceRect.h / 2;

    ctx.fillStyle = textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (opts?.icon && !label) {
      drawVectorUiIcon(ctx, opts.icon, cx, cy, Math.min(22, faceRect.h * 0.48), textColor);
      return;
    }

    if (opts?.icon && !opts?.subLabel && faceRect.w < 105) {
      drawVectorUiIcon(ctx, opts.icon, cx, faceRect.y + 15, 16, textColor);
      ctx.font = `bold ${opts?.fontSize || 13}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.fillText(label, cx, faceRect.y + faceRect.h - 14, Math.max(24, faceRect.w - 8));
      return;
    }

    let textCenterX = cx;
    if (opts?.icon) {
      const iconX = faceRect.x + 19;
      drawVectorUiIcon(ctx, opts.icon, iconX, cy, 18, textColor);
      textCenterX = cx + 8;
    }
    const maxTextW = Math.max(28, faceRect.w - (opts?.icon ? 36 : 12));

    ctx.font = `bold ${opts?.fontSize || 15}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    if (opts?.subLabel) {
      ctx.fillText(label, textCenterX, cy - 9, maxTextW);
      ctx.fillStyle = subColor;
      ctx.font = '13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(opts.subLabel, textCenterX, cy + 12, maxTextW);
    } else {
      ctx.fillText(label, textCenterX, cy, maxTextW);
    }
  }

  private drawManualBurstButton(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    rect: Rect,
  ): void {
    const p = engine.player;
    const isPressed = !this.suppressButtons && engine.getPressedButtonId() === 'manual_burst_now';
    if (!this.suppressButtons) {
      this.hitboxes.push({ id: 'manual_burst_now', rect });
    }

    const ratio = p.charging ? Math.max(0, Math.min(1, p.chargeRatio)) : 0;
    const sweet = engine.getSweetSpotThreshold();
    const ready = p.charging && p.chargeRatio >= TUNING.lightThreshold;
    const isGolden =
      p.charging &&
      (p.chargeRatio >= sweet && engine.isGoldenEarnedNow());

    const accent = isGolden
      ? '#ffd463'
      : ready
        ? '#6ce6c1'
        : 'rgba(188, 180, 164, 0.45)';
    const fill = isGolden
      ? 'rgba(66, 46, 14, 0.94)'
      : ready
        ? 'rgba(16, 44, 36, 0.94)'
        : 'rgba(22, 22, 26, 0.76)';
    const textColor = isGolden
      ? '#ffd463'
      : ready
        ? '#c7fff0'
        : 'rgba(214, 206, 190, 0.52)';

    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2;
    const r = (rect.w / 2 - 4) - (isPressed ? 2 : 0);

    ctx.save();
    // Subtle outer backing + progress track
    ctx.fillStyle = fill;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner rim
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
    ctx.stroke();

    // Outer charge progress arc
    if (ratio > 0) {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = textColor;
    ctx.font = 'bold 14px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('提前', cx, cy - 9);
    ctx.fillText('破阵', cx, cy + 9);
    ctx.restore();
  }

  private drawTitleUi(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { width, height, safeTop, safeBottom, capsuleLeft, capsuleBottom } = engine.viewport;
    const save = engine.saveManager.getData();
    const powerInfo = computePowerBreakdown(save);

    // Top header (left-aligned to keep WeChat top-right capsule clear!)
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd463';
    ctx.font = 'bold 32px serif';
    ctx.fillText('灵阵破煞', 22, safeTop + 31, Math.max(120, capsuleLeft - 32));

    const summaryText = `战力 ${powerInfo.totalPower} · ${powerInfo.realm.name} · ${save.spiritStones}石`;
    ctx.font = 'bold 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    const summaryW = Math.min(
      Math.max(160, capsuleLeft - 24),
      Math.ceil(ctx.measureText(summaryText).width) + 20,
    );
    drawRecessedWell(ctx, { x: 20, y: safeTop + 49, w: summaryW, h: 24 }, {
      radius: 12,
      fill: 'rgba(11, 10, 14, 0.86)',
      stroke: 'rgba(216, 179, 102, 0.25)',
    });
    ctx.fillStyle = powerInfo.realm.color;
    ctx.fillText(summaryText, 30, safeTop + 61, summaryW - 18);

    // Hero selector pill + Vector icon toggles (>= 44px touch targets)
    const toggleY = Math.max(safeTop + 80, capsuleBottom + 8);
    const toggleX = Math.max(18, width - 160);
    const activeHero = engine.getSelectedHero();
    this.addButton(
      ctx,
      engine,
      'open_heroes',
      { x: 18, y: toggleY, w: Math.min(194, Math.max(118, toggleX - 26)), h: 44 },
      `角色 · ${activeHero.name}`,
      {
        fontSize: 13.5,
        variant: 'secondary',
        topFill: '#242731',
        bottomFill: '#15171e',
        stroke: activeHero.primaryColor,
        textColor: activeHero.primaryColor,
      },
    );
    this.addButton(ctx, engine, 'open_guide', { x: toggleX, y: toggleY, w: 44, h: 44 }, '', {
      icon: 'guide_q',
      variant: 'secondary',
      stroke: '#ffd463',
      textColor: '#ffd463',
    });
    this.addButton(ctx, engine, 'toggle_mute', { x: toggleX + 49, y: toggleY, w: 44, h: 44 }, '', {
      icon: save.muted ? 'sound_off' : 'sound_on',
      variant: 'subtle',
      textColor: save.muted ? '#c8a69a' : '#e8dcc2',
    });
    this.addButton(ctx, engine, 'toggle_haptics', { x: toggleX + 98, y: toggleY, w: 44, h: 44 }, '', {
      icon: save.hapticsEnabled ? 'haptic_on' : 'haptic_off',
      variant: 'subtle',
      textColor: save.hapticsEnabled ? '#e8dcc2' : '#9c927d',
    });

    // Opt-in 今日天象 toggle pill (top-left under hero pill, >= 44px touch target, clear of capsule & thumb zone)
    const decree = engine.getDailyDecreeDef();
    const dailyClearedToday = save.lastDailyClearDate === getLocalDateKey();
    const dailyOn = engine.dailyDecreeActive;
    const dailyW =
      height < 670
        ? Math.min(180, Math.max(82, Math.floor(width * 0.5 - 74)))
        : Math.min(204, Math.max(142, width - 36));
    this.addButton(
      ctx,
      engine,
      'toggle_daily_decree',
      { x: 18, y: toggleY + 49, w: dailyW, h: 44 },
      `天象 · ${decree.name}${dailyOn ? ' ✓' : ''}`,
      {
        fontSize: 12.5,
        subLabel: dailyOn
          ? `已启 · ${decree.rewardText}`
          : dailyClearedToday
            ? '今日已首通 · 点击切换'
            : '首通+60石 · 点击开启',
        variant: dailyOn ? 'primary' : 'subtle',
        topFill: dailyOn ? '#3b2c1a' : '#1b1d26',
        bottomFill: dailyOn ? '#22190e' : '#12131a',
        stroke: dailyOn ? decree.accentColor : 'rgba(216, 179, 102, 0.36)',
        textColor: dailyOn ? decree.accentColor : '#d9ccb2',
        subColor: dailyOn ? '#ffd463' : 'rgba(217, 204, 178, 0.7)',
      },
    );

    if (engine.titleHintBannerTimer > 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd463';
      ctx.font = 'bold 15px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('单指拖动靠近「破阵开局」，等灵阵套住即可破阵！', width / 2, height * 0.52);
    }

    // Bottom navigation bar: weighted hierarchy (#145, #132)
    const compact = height < 640;
    const totalPower = powerInfo.totalPower;
    const btnH = compact ? 48 : 54;
    const forgeH = compact ? 52 : 58;
    const btnY = height - safeBottom - (compact ? 54 : 62);
    const endlessH = compact ? 44 : 46;
    const endlessY = btnY - (compact ? 50 : 58);
    const selH = compact ? 54 : 58;
    const selY = save.endlessUnlocked
      ? endlessY - selH - (compact ? 6 : 10)
      : btnY - selH - (compact ? 8 : 16);
    const biomeCfg = BIOME_MAP[save.selectedBiome];
    const isCleared = Boolean(save.clearedBiomes[biomeCfg.id]);
    const clearedCount = Object.values(save.clearedBiomes).filter(Boolean).length;
    const meetsPower = totalPower >= biomeCfg.recommendPower;
    const powerColor = meetsPower
      ? biomeCfg.recommendPower > 0
        ? '#6ce6c1'
        : '#ffd463'
      : '#ffae52';

    this.addButton(ctx, engine, 'biome_prev', { x: 18, y: selY, w: 44, h: selH }, '◀', {
      fontSize: 15,
      variant: 'secondary',
      stroke: biomeCfg.borderColor,
    });
    const centerRect: Rect = { x: 68, y: selY, w: width - 136, h: selH };
    drawRecessedWell(ctx, centerRect, {
      radius: 10,
      fill: 'rgba(13, 13, 18, 0.9)',
      stroke: meetsPower ? biomeCfg.borderColor : '#ffae52',
      lineWidth: 1.3,
    });
    if (!this.suppressButtons) {
      this.hitboxes.push({ id: 'biome_next', rect: centerRect });
    }
    const multTag = `${biomeCfg.rewardMult.toFixed(2).replace(/0$/, '')}x`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = biomeCfg.borderColor;
    ctx.font = `bold ${compact ? 14 : 15}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillText(
      `[${biomeCfg.elementTag}] ${biomeCfg.name}${isCleared ? ' ✓' : ''}`,
      centerRect.x + 10,
      centerRect.y + (compact ? 14 : 15),
      centerRect.w - 58,
    );
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd463';
    ctx.font = 'bold 12.5px "PingFang SC", sans-serif';
    ctx.fillText(multTag, centerRect.x + centerRect.w - 10, centerRect.y + (compact ? 14 : 15));

    ctx.textAlign = 'center';
    ctx.fillStyle = powerColor;
    ctx.font = `bold ${compact ? 11.5 : 12.5}px "PingFang SC", sans-serif`;
    ctx.fillText(
      `战力 ${totalPower}/${biomeCfg.recommendPower} · ${biomeCfg.recommendRealm}`,
      centerRect.x + centerRect.w / 2,
      centerRect.y + (compact ? 30 : 33),
      centerRect.w - 16,
    );

    ctx.fillStyle = meetsPower ? 'rgba(229, 212, 178, 0.72)' : '#ffae52';
    ctx.font = `${meetsPower ? '' : 'bold '}${compact ? 11 : 12}px "PingFang SC", sans-serif`;
    ctx.fillText(
      meetsPower ? `已破 ${clearedCount}/5 界 · 推荐${biomeCfg.recommendRealm}` : '战力不足·越阶挑战',
      centerRect.x + centerRect.w / 2,
      centerRect.y + (compact ? 45 : 48),
      centerRect.w - 16,
    );
    this.addButton(ctx, engine, 'biome_next', { x: width - 62, y: selY, w: 44, h: selH }, '▶', {
      fontSize: 15,
      variant: 'secondary',
      stroke: biomeCfg.borderColor,
    });

    if (save.endlessUnlocked) {
      this.addButton(
        ctx,
        engine,
        'start_endless',
        { x: (width - 204) / 2, y: endlessY, w: 204, h: endlessH },
        '无尽渡劫挑战',
        {
          fontSize: compact ? 14 : 15,
          variant: 'primary',
          topFill: '#4f2861',
          bottomFill: '#2c1538',
          plinthColor: '#16091c',
          stroke: '#eb6ad2',
          textColor: '#f6d8ff',
        },
      );
    }

    const gap = 7;
    const totalW = width - 36 - gap * 3;
    const forgeW = Math.round(totalW * 0.34);
    const otherW = Math.floor((totalW - forgeW) / 3);
    const codexCount = getCodexCount(save);
    const forgeReady =
      !save.tutorial.forgeVisited || (save.materials.iron >= 4 && save.spiritStones >= 15);

    this.addButton(
      ctx,
      engine,
      'open_forge',
      { x: 18, y: btnY - (compact ? 2 : 4), w: forgeW, h: forgeH },
      '炼器坊',
      {
        fontSize: compact ? 14 : 15,
        subLabel: `玄铁 ${save.materials.iron}`,
        icon: 'forge',
        variant: forgeReady ? 'primary' : 'secondary',
        topFill: forgeReady ? '#563c1a' : '#2d251d',
        bottomFill: forgeReady ? '#2f200d' : '#1b1713',
        stroke: forgeReady ? '#ffd463' : 'rgba(216, 179, 102, 0.58)',
        textColor: '#ffd463',
      },
    );
    this.addButton(
      ctx,
      engine,
      'open_codex',
      { x: 18 + forgeW + gap, y: btnY, w: otherW, h: btnH },
      `图鉴 ${codexCount}/15`,
      {
        fontSize: compact ? 12.5 : 13,
        icon: 'codex',
        variant: 'secondary',
        topFill: '#242731',
        bottomFill: '#16181f',
        stroke: 'rgba(216, 179, 102, 0.36)',
      },
    );
    this.addButton(
      ctx,
      engine,
      'open_meta',
      { x: 18 + forgeW + gap + (otherW + gap), y: btnY, w: otherW, h: btnH },
      `灵根 ${save.spiritStones}石`,
      {
        fontSize: compact ? 12.5 : 13,
        icon: 'meta',
        variant: 'secondary',
        topFill: '#242731',
        bottomFill: '#16181f',
        stroke: 'rgba(216, 179, 102, 0.36)',
      },
    );
    this.addButton(
      ctx,
      engine,
      'open_rank',
      { x: 18 + forgeW + gap + (otherW + gap) * 2, y: btnY, w: otherW, h: btnH },
      '战力榜',
      {
        fontSize: compact ? 12.5 : 13,
        icon: 'rank',
        variant: 'secondary',
        topFill: '#242731',
        bottomFill: '#16181f',
        stroke: 'rgba(216, 179, 102, 0.36)',
      },
    );

    // Beat 4 Forge Badge
    if (
      !save.tutorial.completed &&
      !save.tutorial.forgeVisited &&
      save.bestWave >= 1 &&
      save.materials.iron >= 4 &&
      save.spiritStones >= 15
    ) {
      const bounce = Math.sin(engine.platform.now() * 0.007) * 3.5;
      const badgeRect: Rect = {
        x: 18 + Math.max(0, (forgeW - 72) / 2),
        y: (save.endlessUnlocked ? btnY - 12 : btnY - 27) + bounce,
        w: 72,
        h: 22,
      };
      drawRoundRect(ctx, badgeRect, 12, '#4f3611', '#ffd463', 1.6);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd463';
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      ctx.fillText('去打铁!', badgeRect.x + badgeRect.w / 2, badgeRect.y + badgeRect.h / 2);
    }
  }

  private drawGameplayHud(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { width, height, safeTop, safeBottom, capsuleBottom } = engine.viewport;
    const p = engine.player;
    const biomeCfg = BIOME_MAP[engine.activeBiome];
    const save = engine.saveManager.getData();
    const ext = engine as EngineUiExt;

    const hudLayout = computeGameplayHudLayout(
      engine.viewport,
      engine.camera.worldWidth,
      engine.camera.worldHeight,
    );
    const rightSafeX = hudLayout.rightClusterLeft - 10;

    // Left: HP pips + shield (kept clear of Pause & MiniMap cluster)
    const hx = 18;
    const hy = safeTop + 16;
    for (let i = 0; i < p.maxHp; i++) {
      ctx.fillStyle = i < p.hp ? '#e05347' : 'rgba(255, 255, 255, 0.14)';
      ctx.strokeStyle = 'rgba(255, 212, 99, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(hx + i * 21, hy, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (p.shield > 0) {
      const shieldX = hx + p.maxHp * 21 + 4;
      const shieldMaxW = rightSafeX - shieldX;
      if (shieldMaxW > 24) {
        ctx.fillStyle = '#f5be49';
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`金钟x${p.shield}`, shieldX, hy + 4, shieldMaxW);
      }
    }

    // Left row 2: Biome, Wave & Score
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e8dcc2';
    ctx.font = 'bold 15px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      `${biomeCfg.shortName} · 第${engine.waveNumber}波  ·  分 ${engine.score}`,
      18,
      safeTop + 40,
      Math.max(120, rightSafeX - 18),
    );

    // XP Bar anchored to left cluster so top-center & MiniMap remain clear (#252 HUD)
    const barW = Math.min(180, Math.max(96, rightSafeX - 18));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(18, safeTop + 50, barW, 5);
    ctx.fillStyle = engine.pendingLevelUps > 0 ? '#ffd463' : '#59d2b0';
    ctx.fillRect(18, safeTop + 50, barW * Math.min(1, p.xp / Math.max(1, p.xpToNext)), 5);

    // Left row 3: Evolution Stage tag
    const stageCfg = engine.getEvolutionConfig();
    const nextEvoLv = engine.getNextEvolutionLevel();
    const stageSub = nextEvoLv ? `Lv.${nextEvoLv}引劫` : '已臻圆满';
    const bossHudBottom = engine.boss.active ? hudLayout.boss.bottomY : 0;
    let hudExtraY = safeTop + 65;
    ctx.fillStyle = stageCfg.accentColor;
    ctx.font = 'bold 13px "PingFang SC", sans-serif';
    ctx.fillText(
      `${stageCfg.tag}·${stageCfg.name} · ${stageSub}`,
      18,
      hudExtraY,
      Math.max(120, rightSafeX - 18),
    );

    // Push extra status lines below Boss HUD when Boss is active (#252)
    if (engine.boss.active) {
      hudExtraY = Math.max(hudExtraY, bossHudBottom + 4);
    }

    const nowSec = engine.platform.now() * 0.001;
    if (engine.phase === 'PLAYING') {
      const feverW = Math.min(148, Math.max(96, rightSafeX - 18));
      drawFeverGaugePill(
        ctx,
        18,
        hudExtraY + 9,
        feverW,
        getFeverRatio(engine.combatFeel),
        engine.combatFeel.feverActive,
        nowSec,
      );
      hudExtraY += 24;
      if (engine.streakBanner.streak >= 2 && engine.streakBanner.streakTimer > 0) {
        drawStreakHudPill(ctx, engine.streakBanner, 18, hudExtraY + 4, Math.min(114, rightSafeX - 18));
        hudExtraY += 29;
      }
    }

    if (!engine.boss.active) {
      if (engine.playerInSpring && engine.phase === 'PLAYING') {
        hudExtraY += 18;
        ctx.fillStyle = '#6ce6c1';
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.fillText('聚灵泉汲取中 · 聚气 +45%', 18, hudExtraY, Math.max(120, rightSafeX - 18));
      } else if ((ext.springSurgeTimerSec ?? 0) > 0 && engine.phase === 'PLAYING') {
        hudExtraY += 18;
        ctx.fillStyle = '#6ce6c1';
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.fillText(
          `✦ 汲泉化灵 ${(ext.springSurgeTimerSec ?? 0).toFixed(1)}s · 随身聚气+35%`,
          18,
          hudExtraY,
          Math.max(120, rightSafeX - 18),
        );
      }
    }

    if (engine.phase === 'PLAYING') {
      let statusText = '';
      let statusColor = '';
      if (ext.afkLockedActive) {
        statusText = '⚠ 煞气锁身 · 快移步脱离!';
        statusColor = '#ff4d6d';
      } else if ((ext.qiVeinTier ?? 0) >= 2) {
        statusText = '⚠ 灵脉焦枯 · 金爆连破失效';
        statusColor = '#ff4d6d';
      } else if (ext.qiVeinDepleted) {
        statusText = '⚠ 灵脉渐衰 · 移步恢复';
        statusColor = '#ff964f';
      } else if (ext.dragonStrideReady) {
        statusText = '✦ 游龙势满 · 下击范围威力UP';
        statusColor = '#ffae52';
      } else if ((ext.dragonComboStacks ?? 0) > 0) {
        const stacks = ext.dragonComboStacks ?? 0;
        statusText = `⚡ 游龙连步 x${stacks} · 聚气/伤+${stacks * 8}%`;
        statusColor = '#6ce6c1';
      } else if ((ext.qiVeinBoostTimer ?? 0) > 0) {
        statusText = '⚡ 游龙聚气 · 蓄力+22%';
        statusColor = '#6ce6c1';
      } else if ((ext.bulletSlowTimer ?? 0) > 0) {
        statusText = '❄ 太极缓弹 · 敌弹减速60%';
        statusColor = '#7ef3ff';
      } else if (engine.boss.active && engine.playerInSpring) {
        statusText = '聚灵泉汲取中 · 聚气 +45%';
        statusColor = '#6ce6c1';
      }
      if (statusText) {
        hudExtraY += 16;
        ctx.fillStyle = statusColor;
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.fillText(statusText, 18, hudExtraY, Math.max(120, rightSafeX - 18));
      }
    }

    // Spatial Tribulation HUD banner (guaranteed clear of Boss HUD, Pause & MiniMap)
    const bannerBaseY = Math.max(
      safeTop + 84,
      hudLayout.hasCapsule ? capsuleBottom + 8 : safeTop + 84,
      bossHudBottom + 8,
      hudExtraY + 14,
    );
    const placeTopBanner = (desiredW: number, y: number): { x: number; w: number } => {
      const clearRight = y <= hudLayout.rightClusterBottom + 6 ? rightSafeX : width - 14;
      const bw = Math.min(desiredW, Math.max(160, clearRight - 14));
      const bx = Math.max(14, Math.min(Math.round((width - bw) / 2), clearRight - bw));
      return { x: bx, w: bw };
    };
    let topBannerBottom = bannerBaseY + 2;
    if (engine.phase === 'PLAYING') {
      const t = engine.tribulation;
      if (t.mode === 'altar_wait' && t.altarX > 0) {
        const { x: bannerX, w: bannerW } = placeTopBanner(324, bannerBaseY);
        const bannerY = bannerBaseY;
        drawRoundRect(
          ctx,
          { x: bannerX, y: bannerY, w: bannerW, h: 36 },
          10,
          'rgba(28, 22, 12, 0.92)',
          '#ffd463',
          1.5,
        );
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffd463';
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.fillText(
          '⚡ 心魔劫坛已现 · 循金箭站入引雷 (斩心魔即稳渡)',
          bannerX + bannerW / 2,
          bannerY + 18,
          bannerW - 16,
        );
        topBannerBottom = bannerY + 42;
      } else if (t.mode === 'active') {
        const demon = t.heartDemon;
        const demonHpPct = demon ? Math.max(0, Math.round((demon.hp / Math.max(1, demon.maxHp)) * 100)) : 0;
        const gradeTip =
          t.hitsTaken === 0 && t.elapsedSec < 10
            ? '无伤<10s可拿完美渡劫(+1悟道)'
            : t.hitsTaken <= 1
              ? '当前灵阶评定(胜即晋升)'
              : '斩灭心魔即成(100%稳渡)';
        const { x: bannerX, w: bannerW } = placeTopBanner(312, bannerBaseY);
        const bannerY = bannerBaseY;
        drawRoundRect(
          ctx,
          { x: bannerX, y: bannerY, w: bannerW, h: 52 },
          10,
          'rgba(30, 16, 36, 0.92)',
          '#b44cff',
          1.6,
        );
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffd463';
        ctx.font = 'bold 14.5px "PingFang SC", sans-serif';
        ctx.fillText(
          `⚡ 心魔试炼 · 剩余${Math.max(0, t.remainingSec).toFixed(1)}s · 心魔${demonHpPct}%`,
          bannerX + bannerW / 2,
          bannerY + 15,
          bannerW - 16,
        );
        ctx.fillStyle = '#e5b8ff';
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.fillText(gradeTip, bannerX + bannerW / 2, bannerY + 34, bannerW - 16);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.fillRect(bannerX + 12, bannerY + 44, bannerW - 24, 4);
        ctx.fillStyle = '#b44cff';
        ctx.fillRect(
          bannerX + 12,
          bannerY + 44,
          (bannerW - 24) * Math.max(0, Math.min(1, t.remainingSec / Math.max(1, t.durationSec))),
          4,
        );
        topBannerBottom = bannerY + 58;
      } else if (t.mode === 'cooldown' && t.retryCooldownSec > 0) {
        const { x: bannerX, w: bannerW } = placeTopBanner(266, bannerBaseY);
        const bannerY = bannerBaseY;
        drawRoundRect(
          ctx,
          { x: bannerX, y: bannerY, w: bannerW, h: 34 },
          12,
          'rgba(24, 22, 30, 0.9)',
          'rgba(216, 179, 102, 0.6)',
          1.4,
        );
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#e8dcc2';
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.fillText(
          `道心沉淀 · 灵坛重凝倒计时 ${Math.ceil(t.retryCooldownSec)}s`,
          bannerX + bannerW / 2,
          bannerY + 17,
          bannerW - 16,
        );
        topBannerBottom = bannerY + 40;
      } else if (engine.ascensionBannerTimer > 0) {
        const alpha = Math.min(1, engine.ascensionBannerTimer);
        ctx.save();
        ctx.globalAlpha = alpha;
        const { x: bx, w: bw } = placeTopBanner(294, bannerBaseY);
        const by = bannerBaseY;
        drawRoundRect(ctx, { x: bx, y: by, w: bw, h: 46 }, 10, 'rgba(18, 22, 30, 0.92)', '#ffd463', 1.4);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffd463';
        ctx.font = 'bold 15px serif';
        ctx.fillText(engine.ascensionBannerTitle, bx + bw / 2, by + 15, bw - 16);
        ctx.fillStyle = '#9ef5dd';
        ctx.font = '13px "PingFang SC", sans-serif';
        ctx.fillText(engine.ascensionBannerSub, bx + bw / 2, by + 34, bw - 16);
        ctx.restore();
        topBannerBottom = by + 52;
      }
    }

    if (engine.phase === 'PLAYING') {
      this.addButton(ctx, engine, 'pause', hudLayout.pauseRect, '', {
        icon: 'pause',
        variant: 'secondary',
        textColor: '#f2e6cf',
      });

      // Bottom-right dedicated circular manual early-burst button
      this.drawManualBurstButton(ctx, engine, {
        x: width - 92,
        y: height - safeBottom - 92,
        w: 74,
        h: 74,
      });

      // Mid-left edge banked level-up badge (clear of top-left hero status, Boss HUD & bottom thumb zone)
      if (engine.pendingLevelUps > 0) {
        const draftBtnH = 44;
        const minDraftY = Math.max(safeTop + 148, bossHudBottom + 12);
        const maxDraftY = Math.max(minDraftY, height - safeBottom - 120);
        const draftBtnY = Math.max(
          minDraftY,
          Math.min(maxDraftY, Math.round(height * 0.5 - draftBtnH / 2)),
        );
        const draftBtnRect: Rect = {
          x: 12,
          y: draftBtnY,
          w: 114,
          h: draftBtnH,
        };
        this.addButton(
          ctx,
          engine,
          'open_skill_draft',
          draftBtnRect,
          `悟道 +${engine.pendingLevelUps}`,
          {
            fontSize: 15,
            fill: 'rgba(68, 46, 15, 0.94)',
            stroke: '#ffd463',
            textColor: '#ffd463',
          },
        );

        if (!ext.seenBankedSkillTip) {
          const bounce = Math.sin(engine.platform.now() * 0.008) * 2.5;
          const tipRect: Rect = {
            x: draftBtnRect.x + draftBtnRect.w + 8,
            y: draftBtnRect.y + 10 + bounce,
            w: 96,
            h: 24,
          };
          drawRoundRect(ctx, tipRect, 10, '#3e2b10', '#ffd463', 1.4);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#ffd463';
          ctx.font = 'bold 13px "PingFang SC", sans-serif';
          ctx.fillText('← 点此悟道!', tipRect.x + tipRect.w / 2, tipRect.y + tipRect.h / 2);
        }
      }

      // Tutorial praise pill OR non-blocking Beat 2 & Beat 3 tutorial banner (top HUD slot, clear of thumb zone)
      if ((ext.tutorialPraiseTimer ?? 0) > 0 && ext.tutorialPraiseText) {
        const { x: px, w: pw } = placeTopBanner(300, topBannerBottom + 8);
        const pr: Rect = { x: px, y: topBannerBottom + 8, w: pw, h: 36 };
        drawRoundRect(ctx, pr, 14, 'rgba(30, 48, 36, 0.94)', '#6ce6c1', 1.6);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffd463';
        ctx.font = 'bold 14px "PingFang SC", sans-serif';
        ctx.fillText(ext.tutorialPraiseText, pr.x + pr.w / 2, pr.y + pr.h / 2, pr.w - 16);
        topBannerBottom = pr.y + pr.h + 4;
      } else if (!save.tutorial.completed && (!save.tutorial.charged || !save.tutorial.goldenReleased)) {
        const tutY = topBannerBottom + 8;
        const tutH = 52;
        const { x: tutX, w: tutW } = placeTopBanner(336, tutY);
        const tutRect: Rect = { x: tutX, y: tutY, w: tutW, h: tutH };
        drawRoundRect(ctx, tutRect, 10, 'rgba(20, 18, 16, 0.9)', '#ffd463', 1.4);

        const skipW = 76;
        const textMaxW = Math.max(92, tutW - skipW - 18);
        const tutMsg = !save.tutorial.goldenReleased
          ? '单指走位躲弹 · 满金自动破阵 · 松手随时瞬爆'
          : '灵阵自动聚灵 · 走位聚怪触发连环金爆！';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffd463';
        ctx.font = 'bold 12.5px "PingFang SC", sans-serif';
        this.drawWrappedText(ctx, tutMsg, tutRect.x + 10, tutRect.y + 17, textMaxW, 17, 2);

        this.addButton(
          ctx,
          engine,
          'skip_tutorial',
          { x: tutRect.x + tutRect.w - skipW - 6, y: tutRect.y + 4, w: skipW, h: 44 },
          '跳过指引',
          { fontSize: 13, stroke: 'rgba(255,255,255,0.28)', textColor: '#d8cfb8' },
        );
        topBannerBottom = tutRect.y + tutRect.h + 4;
      }
    }

    // Wave banner announcement (keep clear of MiniMap on top-right)
    if (engine.waveBannerTimer > 0 && engine.phase === 'PLAYING') {
      const alpha = Math.min(1, engine.waveBannerTimer);
      const waveY = topBannerBottom + 24;
      const waveCenter = waveY <= hudLayout.rightClusterBottom + 10 ? rightSafeX / 2 + 7 : width / 2;
      const waveMaxW = waveY <= hudLayout.rightClusterBottom + 10 ? Math.max(160, rightSafeX - 18) : width - 36;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd463';
      ctx.font = 'bold 22px serif';
      ctx.fillText(engine.waveBannerText, waveCenter, waveY, waveMaxW);
      ctx.restore();
      topBannerBottom = waveY + 18;
    }

    // Guofeng ink-brush callout banner (streak / fever / parry / awakening / rush)
    if (engine.phase === 'PLAYING' && engine.streakBanner.bannerTimer > 0) {
      const callY = topBannerBottom + 4;
      const { x: cxLeft, w: cw } = placeTopBanner(252, callY);
      drawCalloutBanner(ctx, engine.streakBanner, cxLeft + cw * 0.5, callY, cw);
    }

    // Cinematic Boss intro letterbox overlay during 120F grace
    if (engine.phase === 'PLAYING' && engine.boss.active && engine.bossIntroFrames > 0) {
      const bDef = BOSS_MAP[engine.boss.bossId ?? 'boss_xuanming'];
      drawBossIntroOverlay(
        ctx,
        width,
        height,
        engine.bossIntroFrames,
        bDef.title,
        bDef.name,
        bDef.accentColor,
        120,
      );
    }
  }

  private drawSkillDraft(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const draft = engine.skillDraft;
    if (!draft) return;
    const { width, height, safeTop, safeBottom } = engine.viewport;

    ctx.fillStyle = 'rgba(8, 8, 12, 0.84)';
    ctx.fillRect(0, 0, width, height);

    const compact = height < 700;
    const titleY = Math.max(safeTop + 28, Math.min(height * 0.11, safeTop + 54));
    const subY = titleY + (compact ? 25 : 28);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd463';
    ctx.font = 'bold 24px serif';
    ctx.fillText(`境界突破 · Lv.${draft.fromLevel}`, width / 2, titleY);

    ctx.fillStyle = 'rgba(235, 223, 196, 0.84)';
    ctx.font = '14px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('择一门功法精进（仙品至多两重）', width / 2, subY);

    const cardW = Math.min(348, width - 32);
    const cardX = (width - cardW) / 2;
    let cardsTop = subY + (compact ? 18 : 24);
    if (draft.guaranteedLabel) {
      const bannerY = subY + (compact ? 16 : 20);
      ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      const bannerW = Math.min(
        cardW,
        Math.max(210, Math.ceil(ctx.measureText(draft.guaranteedLabel).width) + 28),
      );
      drawRoundRect(
        ctx,
        { x: (width - bannerW) / 2, y: bannerY, w: bannerW, h: 24 },
        12,
        'rgba(68, 48, 14, 0.94)',
        '#ffd463',
        1.4,
      );
      ctx.fillStyle = '#ffd463';
      ctx.fillText(draft.guaranteedLabel, width / 2, bannerY + 12.5);
      cardsTop = bannerY + 32;
    }

    const canReroll = !draft.rerolled && (engine.isRewardedAdAvailable?.('reroll') ?? true);
    const rerollReserve = canReroll ? 62 : 14;
    const availForCards = Math.max(296, height - safeBottom - rerollReserve - cardsTop);
    const cardGap = availForCards >= 324 ? 12 : 8;
    const cardH = Math.max(96, Math.min(104, Math.floor((availForCards - cardGap * 2) / 3)));
    const startY = cardsTop;
    const synergies = computeSkillSynergies(engine.skillRanks);
    const nowMs = engine.platform.now();
    if (this.lastDraftRef !== draft) {
      this.lastDraftRef = draft;
      this.draftOpenMs = nowMs;
    }
    const elapsedMs = Math.max(0, nowMs - this.draftOpenMs);

    draft.choices.forEach((skillId, idx) => {
      const def = SKILL_MAP[skillId];
      const rarityMeta = SKILL_RARITY_META[def.rarity];
      const isImmortal = def.rarity === 'immortal';
      const nextRank = (engine.skillRanks[skillId] || 0) + 1;
      const rect: Rect = {
        x: cardX,
        y: startY + idx * (cardH + cardGap),
        w: cardW,
        h: cardH,
      };
      const isPressed = !this.suppressButtons && engine.getPressedButtonId() === `pick_skill_${idx}`;
      // Keep hitboxes active immediately so quick taps & tests stay responsive
      if (!this.suppressButtons) {
        this.hitboxes.push({ id: `pick_skill_${idx}`, rect });
      }
      const slide = computeStaggerSlideOffset(idx, elapsedMs);
      const animRect: Rect = { x: rect.x, y: rect.y + slide.offsetY, w: rect.w, h: rect.h };
      ctx.save();
      ctx.globalAlpha = Math.max(0.32, slide.alpha);
      const drawRect = drawPlaqueRect(ctx, animRect, {
        radius: 12,
        topFill: rarityMeta.bg,
        bottomFill: '#131218',
        plinthColor: '#09080c',
        plinthDepth: isImmortal ? 4 : 3,
        pressed: isPressed,
        stroke: isImmortal ? rarityMeta.color : rarityMeta.border,
        lineWidth: isImmortal ? 2.4 : 1.7,
        rimColor: isImmortal ? 'rgba(255, 243, 184, 0.42)' : 'rgba(255, 246, 218, 0.18)',
        innerGlowStroke: isImmortal ? 'rgba(255, 243, 184, 0.55)' : undefined,
      });
      drawCardRarityGleam(ctx, drawRect, 12, def.rarity, elapsedMs);

      const skillAtlas = this.sprites?.getAtlas('skills_meta');
      const textX = skillAtlas ? drawRect.x + 82 : drawRect.x + 14;
      if (skillAtlas) {
        const iconY = drawRect.y + Math.round((drawRect.h - 60) / 2);
        drawRecessedWell(ctx, { x: drawRect.x + 12, y: iconY, w: 60, h: 60 }, {
          radius: 10,
          fill: 'rgba(10, 11, 16, 0.92)',
          stroke: rarityMeta.color,
          lineWidth: 1.3,
        });
        drawAtlasIcon(ctx, skillAtlas, SKILL_INDEX[skillId], drawRect.x + 42, iconY + 30, 48);
      }

      const row1Y = drawRect.y + 23;
      const rightEdge = drawRect.x + drawRect.w - 12;

      ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      const pillW = Math.ceil(ctx.measureText(rarityMeta.label).width) + 12;
      const pillH = 20;
      const pillRect: Rect = { x: textX, y: row1Y - pillH / 2, w: pillW, h: pillH };
      drawRoundRect(
        ctx,
        pillRect,
        6,
        isImmortal ? 'rgba(72, 50, 12, 0.92)' : 'rgba(14, 14, 18, 0.85)',
        rarityMeta.color,
        1.2,
      );
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = rarityMeta.color;
      ctx.fillText(rarityMeta.label, pillRect.x + pillRect.w / 2, row1Y + 0.5);

      const nameX = textX + pillW + 7;
      ctx.font = 'bold 16.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      const nameW = ctx.measureText(def.name).width;

      const rankText = `第${nextRank}重/${def.maxRank}`;
      ctx.textAlign = 'left';
      ctx.fillStyle = isImmortal ? '#ffe89c' : '#f7f1e3';
      ctx.fillText(def.name, nameX, row1Y, Math.max(60, rightEdge - nameX - 58));

      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(229, 212, 178, 0.65)';
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      ctx.fillText(rankText, rightEdge, row1Y + 0.5);
      void nameW;

      ctx.textAlign = 'left';
      ctx.fillStyle = '#ebe1cc';
      ctx.font = '13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      const maxDescW = rightEdge - textX;
      this.drawWrappedText(ctx, def.describe(nextRank), textX, drawRect.y + 44, maxDescW, 17, 2);

      // Compact Synergy Bond chip on card bottom row (>= 13px, highlight only real spikes)
      const syn = SYNERGY_MAP[def.synergy];
      const curSynCount = synergies.counts[def.synergy];
      const isNewSkill = (engine.skillRanks[skillId] || 0) === 0;
      const nextSynCount = curSynCount + (isNewSkill ? 1 : 0);
      const triggersBond = isNewSkill && (nextSynCount === 2 || nextSynCount === 3);
      const synLabel = triggersBond
        ? `羁绊·${syn.shortName} ${curSynCount}→${nextSynCount}/3 ★${nextSynCount}件激活`
        : `羁绊·${syn.shortName} ${curSynCount}/3`;
      const awHint = getPartnerAwakeningHint(skillId, engine.skillRanks);
      let synMaxW = maxDescW;
      if (awHint) {
        ctx.font = 'bold 11px "PingFang SC", sans-serif';
        const awW = Math.min(
          Math.floor(maxDescW * 0.56),
          Math.ceil(ctx.measureText(awHint.badgeText).width) + 12,
        );
        const awX = rightEdge - awW;
        drawRoundRect(
          ctx,
          { x: awX, y: drawRect.y + drawRect.h - 23, w: awW, h: 19 },
          6,
          awHint.unlocksOnPick ? 'rgba(72, 48, 12, 0.96)' : 'rgba(26, 22, 38, 0.92)',
          awHint.unlocksOnPick ? '#ffd463' : awHint.awakening.color,
          awHint.unlocksOnPick ? 1.4 : 1,
        );
        ctx.textAlign = 'center';
        ctx.fillStyle = awHint.unlocksOnPick ? '#ffd463' : awHint.awakening.color;
        ctx.fillText(awHint.badgeText, awX + awW * 0.5, drawRect.y + drawRect.h - 13.5, awW - 8);
        synMaxW = Math.max(54, maxDescW - awW - 6);
      }

      ctx.font = triggersBond ? 'bold 13px "PingFang SC", sans-serif' : '13px "PingFang SC", sans-serif';
      if (triggersBond) {
        const badgeW = Math.min(synMaxW, Math.ceil(ctx.measureText(synLabel).width) + 14);
        drawRoundRect(
          ctx,
          { x: textX, y: drawRect.y + drawRect.h - 23, w: badgeW, h: 19 },
          6,
          'rgba(62, 42, 12, 0.92)',
          '#ffd463',
          1,
        );
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffd463';
        ctx.fillText(synLabel, textX + 7, drawRect.y + drawRect.h - 13.5, badgeW - 10);
      } else {
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(229, 212, 178, 0.58)';
        ctx.fillText(synLabel, textX, drawRect.y + drawRect.h - 13, synMaxW);
      }
      ctx.restore();
    });

    if (canReroll) {
      const cardsBottom =
        startY +
        draft.choices.length * cardH +
        Math.max(0, draft.choices.length - 1) * cardGap;
      const rerollY = Math.min(height - safeBottom - 50, cardsBottom + 12);
      const rerollW = Math.min(260, width - 36);
      this.addButton(
        ctx,
        engine,
        'reroll_skill',
        { x: (width - rerollW) / 2, y: rerollY, w: rerollW, h: 46 },
        '观影重随（保底宝品+）',
        {
          fill: 'rgba(65, 45, 20, 0.94)',
          stroke: '#ffd463',
          textColor: '#ffd463',
          fontSize: 15,
        },
      );
    }
  }

  private drawShrineDraft(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const draft = engine.shrineDraft;
    if (!draft) return;
    const { width, height, safeTop, safeBottom } = engine.viewport;

    ctx.fillStyle = 'rgba(10, 8, 16, 0.86)';
    ctx.fillRect(0, 0, width, height);

    const compact = height < 680;
    const titleY = Math.max(safeTop + 34, Math.min(height * 0.14, safeTop + 68));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e8c7ff';
    ctx.font = 'bold 24px serif';
    ctx.fillText('天机奇遇 · 择一立誓', width / 2, titleY);

    ctx.fillStyle = 'rgba(232, 220, 194, 0.82)';
    ctx.font = '13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('高风高报誓约，或稳取灵石拂袖而去', width / 2, titleY + 28);

    const cardW = Math.min(344, width - 32);
    const cardX = (width - cardW) / 2;
    const cardGap = compact ? 10 : 14;
    const pactH = compact ? 96 : 108;
    const declineH = 60;
    const totalH = draft.choices.length * (pactH + cardGap) + declineH;
    let cy = Math.max(titleY + 52, Math.floor((height - safeBottom - totalH) * 0.52));

    draft.choices.forEach((pactId, idx) => {
      const pact = SHRINE_PACT_MAP[pactId];
      if (!pact) return;
      const rect: Rect = { x: cardX, y: cy, w: cardW, h: pactH };
      const btnId = `pick_shrine_${idx}`;
      const isPressed = !this.suppressButtons && engine.getPressedButtonId() === btnId;
      if (!this.suppressButtons) this.hitboxes.push({ id: btnId, rect });

      const drawRect = drawPlaqueRect(ctx, rect, {
        radius: 12,
        topFill: pact.isSafeBlessing ? '#192f26' : '#291c26',
        bottomFill: '#121017',
        plinthColor: '#08070c',
        plinthDepth: 3,
        pressed: isPressed,
        stroke: pact.accentColor,
        lineWidth: 2,
      });

      const tx = drawRect.x + 14;
      const maxW = drawRect.w - 28;
      drawRoundRect(
        ctx,
        { x: tx, y: drawRect.y + 12, w: 42, h: 20 },
        6,
        'rgba(12, 10, 16, 0.9)',
        pact.accentColor,
        1.2,
      );
      ctx.textAlign = 'center';
      ctx.fillStyle = pact.accentColor;
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(pact.tag, tx + 21, drawRect.y + 22.5);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#fff5dc';
      ctx.font = 'bold 17px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(pact.name, tx + 50, drawRect.y + 22, maxW - 52);

      ctx.fillStyle = '#9ef5dd';
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      this.drawWrappedText(ctx, `▲ ${pact.boonText}`, tx, drawRect.y + 49, maxW, 17, 2);

      ctx.fillStyle = pact.isSafeBlessing ? '#8ae6b8' : '#ff9f87';
      ctx.font = '12.5px "PingFang SC", sans-serif';
      ctx.fillText(`▼ ${pact.costText}`, tx, drawRect.y + drawRect.h - 15, maxW);
      cy += pactH + cardGap;
    });

    this.addButton(
      ctx,
      engine,
      'decline_shrine',
      { x: cardX, y: cy, w: cardW, h: declineH },
      SHRINE_DECLINE_LABEL,
      {
        subLabel: SHRINE_DECLINE_DESC,
        variant: 'secondary',
        topFill: '#242731',
        bottomFill: '#16181f',
        stroke: 'rgba(216, 179, 102, 0.55)',
        textColor: '#ffd463',
        subColor: '#d9ccb2',
        fontSize: 16,
      },
    );
  }

  private drawPauseModal(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { width, height, safeTop } = engine.viewport;
    ctx.fillStyle = 'rgba(8, 8, 12, 0.78)';
    ctx.fillRect(0, 0, width, height);

    const box: Rect = {
      x: (width - 288) / 2,
      y: Math.max(safeTop + 32, height * 0.2),
      w: 288,
      h: 336,
    };
    drawPlaqueRect(ctx, box, {
      radius: 14,
      topFill: '#211d19',
      bottomFill: '#141210',
      plinthColor: '#08070a',
      plinthDepth: 4,
      stroke: '#d8b366',
      lineWidth: 2,
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f2e6cf';
    ctx.font = 'bold 22px serif';
    ctx.fillText('暂息调息', width / 2, box.y + 36);

    this.addButton(
      ctx,
      engine,
      'resume',
      { x: box.x + 24, y: box.y + 64, w: box.w - 48, h: 52 },
      '继续破阵',
      {
        variant: 'primary',
        topFill: '#335240',
        bottomFill: '#1f362a',
        plinthColor: '#0e1a14',
        stroke: '#6ce6c1',
        textColor: '#e8fff7',
        fontSize: 16,
      },
    );
    this.addButton(
      ctx,
      engine,
      'open_guide',
      { x: box.x + 24, y: box.y + 126, w: box.w - 48, h: 46 },
      '玩法速览',
      { icon: 'guide_q', stroke: '#ffd463', textColor: '#ffd463', fontSize: 15 },
    );
    this.addButton(
      ctx,
      engine,
      'restart',
      { x: box.x + 24, y: box.y + 182, w: box.w - 48, h: 46 },
      '重开本局',
      { fontSize: 15 },
    );
    this.addButton(
      ctx,
      engine,
      'back_title',
      { x: box.x + 24, y: box.y + 238, w: box.w - 48, h: 46 },
      '返回山门',
      { variant: 'subtle', fontSize: 15 },
    );

    ctx.fillStyle = 'rgba(229, 212, 178, 0.58)';
    ctx.font = '13px "PingFang SC", sans-serif';
    ctx.fillText('暂离时保留本局境界与聚灵进度', width / 2, box.y + box.h - 22);
  }

  private drawReviveModal(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { width, height } = engine.viewport;
    ctx.fillStyle = 'rgba(8, 8, 12, 0.84)';
    ctx.fillRect(0, 0, width, height);

    const box: Rect = { x: (width - 308) / 2, y: height * 0.25, w: 308, h: 274 };
    drawPlaqueRect(ctx, box, {
      radius: 14,
      topFill: '#241b18',
      bottomFill: '#151110',
      plinthColor: '#08070a',
      plinthDepth: 4,
      stroke: '#ffd463',
      lineWidth: 2,
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ff7b5c';
    ctx.font = 'bold 24px serif';
    ctx.fillText('灵力枯竭', width / 2, box.y + 42);

    ctx.fillStyle = '#e8dcc2';
    ctx.font = '15px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(`已坚持至第 ${engine.waveNumber} 波 · 当前 ${engine.score} 分`, width / 2, box.y + 80);
    ctx.fillStyle = 'rgba(232, 220, 194, 0.72)';
    ctx.font = '13px "PingFang SC", sans-serif';
    ctx.fillText('续命将立即清屏并赋予 2 秒无敌金身', width / 2, box.y + 108);

    const canReviveAd = engine.isRewardedAdAvailable?.('revive') ?? true;
    if (canReviveAd) {
      this.addButton(
        ctx,
        engine,
        'revive_ad',
        { x: box.x + 24, y: box.y + 138, w: box.w - 48, h: 52 },
        '观影续命（限 1 次）',
        { variant: 'primary', fontSize: 15.5, textColor: '#ffd463' },
      );
    }
    this.addButton(
      ctx,
      engine,
      'revive_skip',
      { x: box.x + 24, y: box.y + (canReviveAd ? 204 : 162), w: box.w - 48, h: canReviveAd ? 46 : 50 },
      '直接结算',
      { variant: 'subtle', fontSize: 14, textColor: '#c9c1b0' },
    );
  }

  private drawResultScreen(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const s = engine.runSummary;
    if (!s) return;
    const { width, height, safeTop, safeBottom } = engine.viewport;

    ctx.fillStyle = 'rgba(10, 10, 14, 0.92)';
    ctx.fillRect(0, 0, width, height);

    const nextBiomeId = s.victory && s.mode === 'chapter1' ? s.nextBiomeId ?? null : null;
    const nextBiomeCfg = nextBiomeId ? BIOME_MAP[nextBiomeId] : null;
    const hasEndlessUnlockCta = s.victory && !nextBiomeId && s.mode === 'chapter1';
    const hasExtraPrimaryCta = Boolean(nextBiomeCfg || hasEndlessUnlockCta);
    const hasDoubleBtn =
      !s.doubled && s.stonesEarned > 0 && (engine.isRewardedAdAvailable?.('double_stones') ?? true);
    const buttonRowsCount = (hasDoubleBtn ? 1 : 0) + 2;

    const nowMs = engine.platform.now();
    if (this.lastSummaryRef !== s) {
      this.lastSummaryRef = s;
      this.resultOpenMs = nowMs;
    }
    const elapsedMs = Math.max(0, nowMs - this.resultOpenMs);
    const shownScore = elapsedMs === 0 ? s.score : computeCountUpValue(s.score, elapsedMs, 450);
    const shownStones =
      elapsedMs === 0 ? s.stonesEarned : computeCountUpValue(s.stonesEarned, elapsedMs, 450);

    const rows: [string, string][] = [
      ['本局战绩 / 破劫', `${shownScore} · ${s.tribulationsCleared ?? 0}劫`],
      ['斩妖 / 连破', `${s.kills} 妖 · x${Math.max(1, s.maxChain)}`],
      ['天人合一', `${s.goldenBursts} 次`],
      ['收获灵石', `+${shownStones}${s.doubled ? ' (双倍)' : ''}`],
      [
        '锻材进账',
        `铁+${s.ironEarned} 晶+${s.crystalEarned} 丹+${s.coreEarned}`,
      ],
    ];

    const availH = Math.max(360, height - safeTop - safeBottom - 66);
    const tight = availH < 500;
    const primaryH = tight ? 48 : 50;
    const btnH = 44;
    const btnGap = tight ? 6 : 8;
    const rowGap = tight ? 22 : 28;
    const praiseH = 26;
    const headerH = tight ? 88 : 106;
    const wellPad = tight ? 11 : 14;
    const wellH = (rows.length - 1) * rowGap + wellPad * 2 + 4;
    const buttonsBlockH =
      primaryH +
      btnGap +
      (hasDoubleBtn ? btnH + btnGap : 0) +
      btnH;
    const cardPadBottom = tight ? 10 : 14;

    const neededCardH = headerH + wellH + (tight ? 8 : 12) + buttonsBlockH + cardPadBottom;
    const cardH = Math.max(neededCardH, Math.min(availH, tight ? 380 : 440));
    const cardY =
      safeTop + Math.max(6, Math.floor((height - safeTop - safeBottom - (cardH + 54)) / 2));
    const card: Rect = { x: 18, y: cardY, w: width - 36, h: cardH };
    drawPlaqueRect(ctx, card, {
      radius: 16,
      topFill: '#201c17',
      bottomFill: '#141210',
      plinthColor: '#070609',
      plinthDepth: 4,
      stroke: s.victory ? '#ffd463' : '#d8b366',
      lineWidth: 2,
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = s.victory ? '#ffd463' : '#f2e6cf';
    ctx.font = `bold ${tight ? 24 : 28}px serif`;
    ctx.fillText(s.victory ? '伏魔圆满!' : '历劫归来', width / 2, card.y + (tight ? 24 : 28));

    const biomeCfg = BIOME_MAP[s.biomeId];
    const peakCfg = EVOLUTION_MAP[s.peakStage ?? 1];
    const dailyTag = s.dailyDecreeName ? ` · 天象:${s.dailyDecreeName}` : '';
    ctx.fillStyle = 'rgba(232, 220, 194, 0.78)';
    ctx.font = '13px "PingFang SC", sans-serif';
    ctx.fillText(
      s.victory
        ? `[${biomeCfg.elementTag}] ${biomeCfg.name} · ${peakCfg.name}${dailyTag}`
        : `[${biomeCfg.elementTag}] ${biomeCfg.name} · 第${s.wave}波 · ${peakCfg.name}${dailyTag}`,
      width / 2,
      card.y + (tight ? 48 : 54),
      card.w - 28,
    );

    // Sakurai #095 praise highlight chip + newly claimed feats / near-miss nudge hook
    const newFeats = s.newlyClaimedFeats ?? [];
    const featStoneSum = newFeats.reduce((acc, f) => acc + f.stones, 0);
    const featLabel =
      newFeats.length === 1
        ? `✦ 功绩达成「${newFeats[0].name}」+${featStoneSum}石`
        : newFeats.length > 1
          ? `✦ 达成 ${newFeats.length} 项功绩 · +${featStoneSum}石`
          : null;
    const praiseText =
      featLabel ??
      (s.dailyFirstClear
        ? '✦ 今日天象首通 · 重赏已入账'
        : s.firstClearBonusApplied
          ? '✦ 首破大捷 · 额外重赏已入账'
          : s.nextNearestFeat
            ? `✦ 下个功绩：${s.nextNearestFeat.nudgeText}`
            : s.maxChain >= 8
              ? `✦ 破煞连爆大师 · 连破 x${s.maxChain}`
              : s.goldenBursts >= 5
                ? `✦ 天人合一 ${s.goldenBursts} 次 · 气韵浑成`
                : `✦ 已聚灵石 ${engine.saveManager.getData().spiritStones} · 炉鼎与灵根可再精进`);
    const showNudgeSub = Boolean(
      s.nextNearestFeat && (featLabel || s.dailyFirstClear || s.firstClearBonusApplied) && !tight,
    );
    const praiseRect: Rect = {
      x: card.x + 18,
      y: card.y + (tight ? 60 : showNudgeSub ? 64 : 70),
      w: card.w - 36,
      h: praiseH,
    };
    const goldChip = s.victory || newFeats.length > 0 || Boolean(s.dailyFirstClear);
    drawRecessedWell(ctx, praiseRect, {
      radius: 8,
      fill: goldChip ? 'rgba(66, 46, 14, 0.6)' : 'rgba(14, 15, 20, 0.86)',
      stroke: goldChip ? 'rgba(255, 212, 99, 0.55)' : 'rgba(108, 230, 193, 0.3)',
    });
    ctx.fillStyle = goldChip ? '#ffd463' : '#9ef5dd';
    ctx.font = 'bold 12.5px "PingFang SC", sans-serif';
    ctx.fillText(praiseText, width / 2, praiseRect.y + praiseH / 2, praiseRect.w - 14);

    if (showNudgeSub && s.nextNearestFeat) {
      ctx.fillStyle = 'rgba(158, 245, 221, 0.86)';
      ctx.font = '11px "PingFang SC", sans-serif';
      ctx.fillText(
        `下步目标：${s.nextNearestFeat.nudgeText}`,
        width / 2,
        praiseRect.y + praiseH + 8,
        card.w - 32,
      );
    }

    // Recessed ledger well (#018 figure-ground separation from CTA buttons)
    const wellRect: Rect = { x: card.x + 14, y: card.y + headerH, w: card.w - 28, h: wellH };
    drawRecessedWell(ctx, wellRect, {
      radius: 12,
      fill: 'rgba(10, 9, 13, 0.88)',
      stroke: 'rgba(216, 179, 102, 0.2)',
    });

    const rowStart = wellRect.y + wellPad + 2;
    rows.forEach(([k, v], i) => {
      const ry = rowStart + i * rowGap;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(229, 212, 178, 0.76)';
      ctx.font = '14.5px "PingFang SC", sans-serif';
      ctx.fillText(k, wellRect.x + 14, ry);

      ctx.textAlign = 'right';
      ctx.fillStyle = i >= 3 ? '#ffd463' : '#f5ebd6';
      ctx.font = 'bold 15px "PingFang SC", sans-serif';
      ctx.fillText(v, wellRect.x + wellRect.w - 14, ry);
    });

    // Primary CTA ALWAYS first and tallest (#116 instant retry, #145 size priority)
    let by = wellRect.y + wellRect.h + (tight ? 8 : 12);
    if (nextBiomeCfg) {
      this.addButton(
        ctx,
        engine,
        'next_biome',
        { x: card.x + 14, y: by, w: card.w - 28, h: primaryH },
        `直入下一关 · ${nextBiomeCfg.name} →`,
        { variant: 'primary', textColor: '#ffd463', fontSize: 16 },
      );
      by += primaryH + btnGap;
    } else if (hasEndlessUnlockCta) {
      this.addButton(
        ctx,
        engine,
        'start_endless_from_result',
        { x: card.x + 14, y: by, w: card.w - 28, h: primaryH },
        '五界已破 · 开启无尽渡劫 →',
        { variant: 'primary', textColor: '#ffd463', fontSize: 16 },
      );
      by += primaryH + btnGap;
    } else {
      this.addButton(
        ctx,
        engine,
        'retry_run',
        { x: card.x + 14, y: by, w: card.w - 28, h: primaryH },
        '再战一局',
        {
          variant: 'primary',
          topFill: '#335240',
          bottomFill: '#1f362a',
          plinthColor: '#0e1a14',
          stroke: '#6ce6c1',
          textColor: '#e8fff7',
          fontSize: 16.5,
        },
      );
      by += primaryH + btnGap;
    }

    if (hasDoubleBtn) {
      this.addButton(
        ctx,
        engine,
        'double_stones',
        { x: card.x + 14, y: by, w: card.w - 28, h: btnH },
        '观影双倍收获（灵石+锻材）',
        {
          variant: 'secondary',
          topFill: '#3f3016',
          bottomFill: '#241b0c',
          stroke: '#ffd463',
          textColor: '#ffd463',
          fontSize: 14.5,
        },
      );
      by += btnH + btnGap;
    }

    if (hasExtraPrimaryCta) {
      const tGap = 8;
      const thirdW = (card.w - 28 - tGap * 2) / 3;
      this.addButton(
        ctx,
        engine,
        'retry_run',
        { x: card.x + 14, y: by, w: thirdW, h: btnH },
        '重打本关',
        { fontSize: 14, stroke: '#6ce6c1', textColor: '#e8fff7' },
      );
      this.addButton(
        ctx,
        engine,
        'goto_forge',
        { x: card.x + 14 + (thirdW + tGap), y: by, w: thirdW, h: btnH },
        '炼器坊',
        { fontSize: 14, stroke: '#ffd463', textColor: '#ffd463' },
      );
      this.addButton(
        ctx,
        engine,
        'goto_meta',
        { x: card.x + 14 + (thirdW + tGap) * 2, y: by, w: thirdW, h: btnH },
        '灵根修炼',
        { fontSize: 14 },
      );
    } else {
      const halfGap = 8;
      const halfW = (card.w - 28 - halfGap) / 2;
      this.addButton(
        ctx,
        engine,
        'goto_forge',
        { x: card.x + 14, y: by, w: halfW, h: btnH },
        '炼器坊',
        { fontSize: 14.5, icon: 'forge', stroke: '#ffd463', textColor: '#ffd463' },
      );
      this.addButton(
        ctx,
        engine,
        'goto_meta',
        { x: card.x + 14 + halfW + halfGap, y: by, w: halfW, h: btnH },
        '灵根修炼',
        { fontSize: 14.5, icon: 'meta' },
      );
    }
    void buttonRowsCount;

    // Footer row: spacious 返回山门 | 炫耀战绩
    const footerY = Math.min(height - safeBottom - 48, card.y + card.h + 10);
    const footerGap = 10;
    const footerW = (Math.min(340, width - 36) - footerGap) / 2;
    const footerX = (width - (footerW * 2 + footerGap)) / 2;
    this.addButton(
      ctx,
      engine,
      'back_title',
      { x: footerX, y: footerY, w: footerW, h: 44 },
      '返回山门',
      { variant: 'subtle', fontSize: 14 },
    );
    this.addButton(
      ctx,
      engine,
      'share_result',
      { x: footerX + footerW + footerGap, y: footerY, w: footerW, h: 44 },
      '炫耀战绩',
      { variant: 'secondary', fontSize: 14 },
    );
  }

  private drawMetaShop(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { width, height, safeTop, safeBottom } = engine.viewport;
    const save = engine.saveManager.getData();

    ctx.fillStyle = '#111013';
    ctx.fillRect(0, 0, width, height);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd463';
    ctx.font = 'bold 24px serif';
    ctx.fillText('灵根修炼', 20, safeTop + 32);

    const totalLv = META_UPGRADES.reduce((sum, def) => sum + (save.metaLevels[def.id] || 0), 0);
    const totalMaxLv = META_UPGRADES.reduce((sum, def) => sum + def.maxLevel, 0);

    ctx.fillStyle = '#e8dcc2';
    ctx.font = '15px "PingFang SC", sans-serif';
    ctx.fillText(`可用灵石：${save.spiritStones}`, 20, safeTop + 56);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#a7d6c7';
    ctx.font = '13px "PingFang SC", sans-serif';
    ctx.fillText(`总修为 ${totalLv}/${totalMaxLv}`, width - 20, safeTop + 56);

    const startY = safeTop + 76;
    const footerSpace = safeBottom + 66;
    const availH = Math.max(300, height - startY - footerSpace);
    const gap = 8;
    const rowH = Math.min(76, Math.floor((availH - gap * (META_UPGRADES.length - 1)) / META_UPGRADES.length));
    const rowW = width - 36;

    const formatStoneCost = (cost: number): string =>
      cost >= 10000 ? `${(cost / 10000).toFixed(1)}万石` : `${cost}灵石`;

    META_UPGRADES.forEach((def, idx) => {
      const lv = save.metaLevels[def.id] || 0;
      const maxed = lv >= def.maxLevel;
      const cost = getMetaUpgradeCost(def, lv);
      const canBuy = !maxed && save.spiritStones >= cost;
      const y = startY + idx * (rowH + gap);

      drawRoundRect(
        ctx,
        { x: 18, y, w: rowW, h: rowH },
        10,
        '#1b1916',
        canBuy ? 'rgba(255, 212, 99, 0.55)' : 'rgba(255, 255, 255, 0.14)',
      );

      const metaAtlas = this.sprites?.getAtlas('skills_meta');
      const textX = metaAtlas ? 74 : 30;
      if (metaAtlas) {
        const iconSz = Math.min(44, rowH - 10);
        drawAtlasIcon(ctx, metaAtlas, META_INDEX[def.id], 46, y + rowH / 2, iconSz);
      }

      const btnW = 96;
      const btnH = Math.max(44, Math.min(46, rowH - 8));
      const textMaxW = Math.max(100, width - textX - btnW - 36);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f2e6cf';
      ctx.font = 'bold 16px "PingFang SC", sans-serif';
      ctx.fillText(`${def.name} (${lv}/${def.maxLevel})`, textX, y + Math.round(rowH * 0.28));

      // Progress track bar showing partial progress across expanded meta levels
      const barW = Math.min(132, textMaxW);
      const barY = y + Math.round(rowH * 0.5);
      const fillRatio = def.maxLevel > 0 ? Math.min(1, Math.max(0, lv / def.maxLevel)) : 0;
      drawRoundRect(ctx, { x: textX, y: barY - 2, w: barW, h: 4 }, 2, 'rgba(255,255,255,0.12)');
      if (fillRatio > 0) {
        drawRoundRect(
          ctx,
          { x: textX, y: barY - 2, w: Math.max(4, Math.round(barW * fillRatio)), h: 4 },
          2,
          maxed ? '#6ce6c1' : '#ffd463',
        );
      }

      ctx.fillStyle = 'rgba(229, 212, 178, 0.8)';
      ctx.font = '12.5px "PingFang SC", sans-serif';
      const conciseText = `${def.subtitle} · ${def.effectText(lv)}`;
      this.drawWrappedText(ctx, conciseText, textX, y + Math.round(rowH * 0.76), textMaxW, 15, 1);

      this.addButton(
        ctx,
        engine,
        `buy_meta_${def.id}`,
        { x: width - 18 - btnW - 8, y: y + Math.round((rowH - btnH) / 2), w: btnW, h: btnH },
        maxed ? '已圆满' : formatStoneCost(cost),
        {
          fontSize: 13.5,
          fill: maxed ? '#252528' : canBuy ? '#4b3719' : '#252220',
          stroke: maxed ? 'rgba(255,255,255,0.2)' : canBuy ? '#ffd463' : 'rgba(255,255,255,0.2)',
          textColor: canBuy ? '#ffd463' : '#9c927d',
        },
      );
    });

    this.addButton(
      ctx,
      engine,
      'close_subpage',
      { x: (width - 170) / 2, y: height - safeBottom - 52, w: 170, h: 44 },
      '返回山门',
      { fontSize: 15 },
    );
  }

  private drawLeaderboard(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { width, height, safeTop, safeBottom } = engine.viewport;
    const save = engine.saveManager.getData();
    const powerInfo = computePowerBreakdown(save);

    ctx.fillStyle = '#111013';
    ctx.fillRect(0, 0, width, height);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd463';
    ctx.font = 'bold 24px serif';
    ctx.fillText('宗门排行榜', 20, safeTop + 30);

    // Optional scope toggle stays completely hidden until global leaderboard backend is enabled
    if (engine.isGlobalLeaderboardEnabled()) {
      const scopeW = 74;
      this.addButton(
        ctx,
        engine,
        'rank_scope_friends',
        { x: width - 20 - scopeW * 2 - 6, y: safeTop + 8, w: scopeW, h: 44 },
        '好友榜',
        {
          fontSize: 12.5,
          fill: engine.leaderboardScope === 'friends' ? '#3a2b18' : '#181614',
          stroke: engine.leaderboardScope === 'friends' ? '#ffd463' : 'rgba(255,255,255,0.16)',
          textColor: engine.leaderboardScope === 'friends' ? '#ffd463' : '#9c927d',
        },
      );
      this.addButton(
        ctx,
        engine,
        'rank_scope_global',
        { x: width - 20 - scopeW, y: safeTop + 8, w: scopeW, h: 44 },
        '全服榜',
        {
          fontSize: 12.5,
          fill: engine.leaderboardScope === 'global' ? '#243a33' : '#181614',
          stroke: engine.leaderboardScope === 'global' ? '#6ce6c1' : 'rgba(255,255,255,0.16)',
          textColor: engine.leaderboardScope === 'global' ? '#6ce6c1' : '#9c927d',
        },
      );
    }

    // Power summary card
    const summaryY = safeTop + 46;
    drawRoundRect(
      ctx,
      { x: 20, y: summaryY, w: width - 40, h: 68 },
      12,
      '#1a1815',
      powerInfo.realm.color,
      1.4,
    );
    ctx.textAlign = 'left';
    ctx.fillStyle = powerInfo.realm.color;
    ctx.font = 'bold 17px "PingFang SC", sans-serif';
    ctx.fillText(`综合战力 ${powerInfo.totalPower} · ${powerInfo.realm.name}`, 34, summaryY + 24);

    ctx.fillStyle = 'rgba(229, 212, 178, 0.8)';
    ctx.font = '13px "PingFang SC", sans-serif';
    ctx.fillText(
      `法宝+${powerInfo.equipPower} 图鉴+${powerInfo.codexPower} 灵根+${powerInfo.metaPower} 战绩+${powerInfo.recordPower}`,
      34,
      summaryY + 48,
    );

    // Dual tabs: 战力榜 | 破煞榜 (>= 44px touch target)
    const tabY = summaryY + 76;
    const tabW = (width - 50) / 2;
    this.addButton(
      ctx,
      engine,
      'rank_tab_power',
      { x: 20, y: tabY, w: tabW, h: 44 },
      '道行战力榜',
      {
        fontSize: 14,
        fill: engine.leaderboardTab === 'power' ? '#3a2b18' : '#181614',
        stroke: engine.leaderboardTab === 'power' ? '#ffd463' : 'rgba(255,255,255,0.16)',
        textColor: engine.leaderboardTab === 'power' ? '#ffd463' : '#b7b3a8',
      },
    );
    this.addButton(
      ctx,
      engine,
      'rank_tab_score',
      { x: 30 + tabW, y: tabY, w: tabW, h: 44 },
      '破煞积分榜',
      {
        fontSize: 14,
        fill: engine.leaderboardTab === 'score' ? '#243a33' : '#181614',
        stroke: engine.leaderboardTab === 'score' ? '#6ce6c1' : 'rgba(255,255,255,0.16)',
        textColor: engine.leaderboardTab === 'score' ? '#6ce6c1' : '#b7b3a8',
      },
    );

    const cardRect = computeLeaderboardCardRect(engine.viewport);
    const footerY = height - safeBottom - 50;
    const shared = engine.platform.getSharedCanvas();
    if (
      engine.platform.kind === 'wechat' &&
      engine.leaderboardScope === 'friends' &&
      engine.leaderboardAuthStatus === 'denied'
    ) {
      drawRoundRect(ctx, cardRect, 12, '#181613', 'rgba(243, 155, 109, 0.5)');
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f39b6d';
      ctx.font = 'bold 16px "PingFang SC", sans-serif';
      ctx.fillText('需授权微信好友关系后方可查看好友榜', cardRect.x + cardRect.w / 2, cardRect.y + cardRect.h * 0.36);
      ctx.fillStyle = 'rgba(229, 212, 178, 0.75)';
      ctx.font = '13px "PingFang SC", sans-serif';
      ctx.fillText('点击下方按钮开启「使用我的微信朋友关系」即可同步', cardRect.x + cardRect.w / 2, cardRect.y + cardRect.h * 0.48);
      this.addButton(
        ctx,
        engine,
        'rank_open_setting',
        {
          x: cardRect.x + (cardRect.w - 176) / 2,
          y: Math.round(cardRect.y + cardRect.h * 0.6),
          w: 176,
          h: 44,
        },
        '去设置开启授权',
        {
          fontSize: 14,
          fill: '#4b3719',
          stroke: '#ffd463',
          textColor: '#ffd463',
        },
      );
    } else if (shared && engine.platform.kind === 'wechat' && engine.leaderboardScope === 'friends') {
      try {
        ctx.drawImage(
          shared as unknown as CanvasImageSource,
          cardRect.x,
          cardRect.y,
          cardRect.w,
          cardRect.h,
        );
      } catch {
        this.drawLocalRankFallback(
          ctx,
          cardRect,
          engine.leaderboardTab,
          powerInfo.totalPower,
          powerInfo.realm.name,
          save.bestScore,
        );
      }
    } else {
      this.drawLocalRankFallback(
        ctx,
        cardRect,
        engine.leaderboardTab,
        powerInfo.totalPower,
        powerInfo.realm.name,
        save.bestScore,
      );
    }

    this.addButton(
      ctx,
      engine,
      'close_subpage',
      { x: (width - 170) / 2, y: footerY, w: 170, h: 44 },
      '返回山门',
      { fontSize: 15 },
    );
  }

  private drawLocalRankFallback(
    ctx: CanvasRenderingContext2D,
    cardRect: Rect,
    tab: 'power' | 'score',
    playerPower: number,
    playerRealm: string,
    bestScore: number,
  ): void {
    drawRoundRect(ctx, cardRect, 12, '#181613', 'rgba(216,179,102,0.4)');

    const entries = [
      ...SECT_RIVALS.map((r) => ({
        name: r.name,
        title: r.title,
        val: tab === 'power' ? r.power : r.score,
        isPlayer: false,
      })),
      {
        name: '我（本座）',
        title: playerRealm,
        val: tab === 'power' ? playerPower : bestScore,
        isPlayer: true,
      },
    ].sort((a, b) => b.val - a.val);

    const playerIdx = entries.findIndex((e) => e.isPlayer);
    const rowH = 34;
    const maxRows = Math.min(entries.length, Math.floor((cardRect.h - 42) / (rowH + 2)));
    // Keep player's slice visible if near bottom
    let startIdx = 0;
    if (playerIdx >= maxRows) {
      startIdx = Math.min(entries.length - maxRows, playerIdx - Math.floor(maxRows / 2));
    }

    const unit = tab === 'power' ? '战力' : '分';
    for (let i = 0; i < maxRows; i++) {
      const rankIdx = startIdx + i;
      const item = entries[rankIdx];
      const ry = cardRect.y + 12 + i * (rowH + 2);

      if (item.isPlayer) {
        drawRoundRect(
          ctx,
          { x: cardRect.x + 10, y: ry, w: cardRect.w - 20, h: rowH },
          7,
          'rgba(255, 212, 99, 0.16)',
          '#ffd463',
          1.2,
        );
      } else if (i % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
        ctx.fillRect(cardRect.x + 10, ry, cardRect.w - 20, rowH);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = rankIdx < 3 ? '#ffd463' : '#9c927d';
      ctx.font = 'bold 14px "PingFang SC", sans-serif';
      ctx.fillText(`#${rankIdx + 1}`, cardRect.x + 20, ry + 17);

      ctx.fillStyle = item.isPlayer ? '#ffd463' : '#efe5d0';
      ctx.font = item.isPlayer ? 'bold 14px "PingFang SC", sans-serif' : '14px "PingFang SC", sans-serif';
      ctx.fillText(`${item.name} · ${item.title}`, cardRect.x + 56, ry + 17);

      ctx.textAlign = 'right';
      ctx.fillStyle = tab === 'power' ? '#ffd463' : '#6ce6c1';
      ctx.font = 'bold 14px "PingFang SC", sans-serif';
      ctx.fillText(`${item.val} ${unit}`, cardRect.x + cardRect.w - 20, ry + 17);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(229, 212, 178, 0.72)';
    ctx.font = '13px "PingFang SC", sans-serif';
    const nextAbove = playerIdx > 0 ? entries[playerIdx - 1] : null;
    const footerTip = nextAbove
      ? `距「${nextAbove.name}」差 ${nextAbove.val - entries[playerIdx].val} ${unit}`
      : '已登顶宗门榜首！真机同步好友排行';
    ctx.fillText(footerTip, cardRect.x + cardRect.w / 2, cardRect.y + cardRect.h - 15);
  }

  private drawGuideModal(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { width, height, safeTop, safeBottom } = engine.viewport;
    ctx.fillStyle = 'rgba(6, 7, 11, 0.86)';
    ctx.fillRect(0, 0, width, height);

    const cardW = Math.min(362, width - 26);
    const maxCardH = Math.max(420, height - safeTop - safeBottom - 24);
    const cardH = Math.min(548, maxCardH);
    const cardX = (width - cardW) / 2;
    const cardY = Math.max(safeTop + 12, (height - cardH) / 2);
    const card: Rect = { x: cardX, y: cardY, w: cardW, h: cardH };
    drawRoundRect(ctx, card, 16, '#171513', '#ffd463', 2);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd463';
    ctx.font = 'bold 22px serif';
    ctx.fillText('灵阵破煞 · 玩法速览', width / 2, card.y + 30);

    const items: Array<{
      atlas: 'world_objects' | 'skills_meta' | 'forge_tools' | 'variant_inlays';
      idx: number;
      accent: string;
      title: string;
      desc: string;
    }> = [
      {
        atlas: 'world_objects',
        idx: WORLD_OBJECT_INDEX.seal,
        accent: '#6ce6c1',
        title: '① 自动聚灵 · 单指走位',
        desc: '单指走位躲弹，灵阵自动蓄满金爆；松手或点「提前破阵」随时瞬爆清弹！',
      },
      {
        atlas: 'skills_meta',
        idx: SKILL_INDEX.thunder_chain,
        accent: '#ffd463',
        title: '② 心魔渡劫 · 四阶飞升',
        desc: '升级灵阶必现渡劫心魔，18 秒试炼内击败心魔即刻飞升；金阵震敌更快破韧！',
      },
      {
        atlas: 'forge_tools',
        idx: FORGE_TOOL_INDEX.hammer,
        accent: '#ff964f',
        title: '③ 百炼神砧 · 狂暴连敲',
        desc: '炼器坊开炉上砧，200 级冲顶；满温开启免碎狂暴连敲，见好可「封炉」或「纳贡」！',
      },
      {
        atlas: 'variant_inlays',
        idx: VARIANT_INLAY_INDEX.ufo_spaceship,
        accent: '#c28bff',
        title: '④ 奇珍焊器 · 魔性特效',
        desc: '炉火奇变将焊上飞碟、章鱼、防盗门等奇珍配件，战力飙升且环绕法身出战！',
      },
    ];

    const listTop = card.y + 54;
    const footerH = 68;
    const availH = card.h - 54 - footerH;
    const rowGap = 8;
    const rowH = Math.floor((availH - rowGap * (items.length - 1)) / items.length);

    items.forEach((item, i) => {
      const ry = listTop + i * (rowH + rowGap);
      const rowRect: Rect = { x: card.x + 14, y: ry, w: card.w - 28, h: rowH };
      drawRoundRect(ctx, rowRect, 10, '#1f1c19', 'rgba(216, 179, 102, 0.35)', 1.2);

      const iconBoxSize = Math.min(54, rowH - 12);
      const iconBoxX = rowRect.x + 10;
      const iconBoxY = rowRect.y + (rowH - iconBoxSize) / 2;
      drawRoundRect(
        ctx,
        { x: iconBoxX, y: iconBoxY, w: iconBoxSize, h: iconBoxSize },
        10,
        'rgba(10, 11, 15, 0.9)',
        item.accent,
        1.2,
      );

      const atlasEntry = this.sprites?.getAtlas(item.atlas);
      if (atlasEntry) {
        drawAtlasIcon(
          ctx,
          atlasEntry,
          item.idx,
          iconBoxX + iconBoxSize / 2,
          iconBoxY + iconBoxSize / 2,
          iconBoxSize * 0.82,
        );
      }

      const tx = iconBoxX + iconBoxSize + 10;
      const tw = rowRect.x + rowRect.w - 10 - tx;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = item.accent;
      ctx.font = 'bold 15px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(item.title, tx, rowRect.y + Math.min(20, rowH * 0.25));

      ctx.fillStyle = '#efe5d0';
      ctx.font = '13px "PingFang SC", "Microsoft YaHei", sans-serif';
      this.drawWrappedText(
        ctx,
        item.desc,
        tx,
        rowRect.y + Math.min(42, rowH * 0.54),
        tw,
        17,
        2,
      );
    });

    this.addButton(
      ctx,
      engine,
      'close_guide',
      { x: card.x + 28, y: card.y + card.h - 58, w: card.w - 56, h: 48 },
      '明白！开始破阵',
      {
        fontSize: 16,
        fill: '#2e4637',
        stroke: '#6ce6c1',
        textColor: '#e8fff7',
      },
    );
  }

  private formatHeroMilestoneProgress(hero: HeroDef, engine: GameEngine): string {
    const save = engine.saveManager.getData();
    const stats = save.careerStats;
    const m = hero.unlockCondition.milestone;
    switch (m.kind) {
      case 'default':
        return '初始已解锁';
      case 'clear_biome':
        return `${hero.unlockCondition.milestoneText} (${save.clearedBiomes[m.biomeId] ? '1/1' : '0/1'})`;
      case 'golden_bursts':
        return `金阵数 ${Math.min(m.count, stats?.cumulativeGoldenBursts ?? 0)}/${m.count}`;
      case 'forge_mastery':
        return `锻造 +${stats?.highestForgeLevel ?? 0}/+${m.minForgeLevel} 或 锤${stats?.cumulativeForgeStrikes ?? 0}/${m.minForgeStrikes}`;
      case 'spirit_stones_earned':
        return `累计灵石 ${Math.min(m.count, stats?.cumulativeSpiritStonesEarned ?? 0)}/${m.count}`;
      case 'tribulations_cleared':
        return `渡劫成功 ${Math.min(m.count, stats?.cumulativeTribulationsCleared ?? 0)}/${m.count}`;
    }
  }

  private drawHeroSelectModal(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { width, height, safeTop, safeBottom } = engine.viewport;
    const activeHero = engine.getSelectedHero();
    const inspectedHero = getHeroDef(engine.previewHeroId ?? activeHero.id);
    const save = engine.saveManager.getData();

    for (const h of HERO_DEFS) {
      this.sprites?.ensureHeroLoaded(h.id);
    }

    ctx.fillStyle = 'rgba(6, 7, 11, 0.88)';
    ctx.fillRect(0, 0, width, height);

    const cardW = Math.min(368, width - 24);
    const maxCardH = Math.max(460, height - safeTop - safeBottom - 16);
    const pad = 12;
    const gap = 8;
    const cols = 2;
    const rows = Math.max(1, Math.ceil(HERO_DEFS.length / cols));
    const inspectedUnlocked = engine.saveManager.isHeroUnlocked(inspectedHero.id);
    const detailH = inspectedUnlocked ? 122 : 164;
    const footerH = 60;
    const maxCardForRows = rows <= 2 ? Math.min(540, maxCardH) : Math.min(620, maxCardH);
    const maxGridH = Math.max(120, maxCardForRows - 44 - detailH - footerH - 12);
    const cellW = Math.floor((cardW - pad * 2 - gap) / cols);
    const cellH = Math.min(
      96,
      Math.max(54, Math.floor((maxGridH - gap * Math.max(0, rows - 1)) / rows)),
    );
    const actualGridH = rows * cellH + gap * Math.max(0, rows - 1);
    const cardH = Math.min(maxCardH, 44 + actualGridH + 8 + detailH + footerH + 6);
    const cardX = (width - cardW) / 2;
    const cardY = Math.max(safeTop + 8, (height - cardH) / 2);
    const card: Rect = { x: cardX, y: cardY, w: cardW, h: cardH };
    drawPlaqueRect(ctx, card, {
      radius: 16,
      topFill: '#1c1e26',
      bottomFill: '#121318',
      plinthColor: '#07070a',
      plinthDepth: 4,
      stroke: '#ffd463',
      lineWidth: 2,
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd463';
    ctx.font = 'bold 20px serif';
    ctx.fillText('灵阵角色 · 四阶化形择将', width / 2, card.y + 24);

    const gridTop = card.y + 44;
    const gridH = actualGridH;
    const nowSec = engine.platform.now() * 0.001;

    HERO_DEFS.forEach((hero: HeroDef, idx: number) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const rx = card.x + pad + col * (cellW + gap);
      const ry = gridTop + row * (cellH + gap);
      const rect: Rect = { x: rx, y: ry, w: cellW, h: cellH };
      const selected = hero.id === activeHero.id;
      const inspected = hero.id === inspectedHero.id;
      const unlocked = engine.saveManager.isHeroUnlocked(hero.id);

      this.addButton(ctx, engine, `select_hero_${hero.id}`, rect, '', {
        variant: selected || inspected ? 'secondary' : 'subtle',
        topFill: selected
          ? '#263a37'
          : inspected
            ? '#262835'
            : '#1c1e26',
        bottomFill: selected
          ? '#182624'
          : inspected
            ? '#171922'
            : '#14151b',
        stroke: selected || inspected ? hero.primaryColor : unlocked ? 'rgba(216, 179, 102, 0.32)' : 'rgba(130, 136, 150, 0.22)',
      });

      const spriteKey = (hero.spriteKey ?? 'player') as SpriteKey;
      const entry = this.sprites?.get(spriteKey) ?? null;
      const thumbSize = Math.min(48, cellH - 12);
      const thumbX = rx + 8 + thumbSize / 2;
      const thumbY = ry + cellH / 2 + (inspected ? Math.sin(nowSec * 4) * 1.5 : 0);

      if (entry) {
        ctx.save();
        if (!unlocked) ctx.globalAlpha = 0.45;
        const idleFrames = Math.min(2, Math.max(1, entry.frames || 1));
        const animFrame = inspected ? Math.floor(nowSec * 3.2) % idleFrames : 0;
        ctx.drawImage(
          entry.image as unknown as CanvasImageSource,
          animFrame * entry.frameWidth,
          0,
          entry.frameWidth,
          entry.frameHeight,
          thumbX - thumbSize / 2,
          thumbY - thumbSize / 2,
          thumbSize,
          thumbSize,
        );
        ctx.restore();
      } else {
        ctx.fillStyle = unlocked ? hero.primaryColor : '#666c7a';
        ctx.beginPath();
        ctx.arc(thumbX, thumbY, 15, 0, Math.PI * 2);
        ctx.fill();
      }

      const tx = rx + thumbSize + 12;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = selected ? hero.primaryColor : unlocked ? '#f7f1e3' : '#9ca3b4';
      ctx.font = 'bold 14px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(hero.name, tx, ry + cellH * 0.33, cellW - thumbSize - 16);

      ctx.fillStyle = selected ? '#ffd463' : unlocked ? '#6ce6c1' : '#ff964f';
      ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(
        selected ? '出战中' : unlocked ? '已解锁' : '未解锁',
        tx,
        ry + cellH * 0.7,
        cellW - thumbSize - 16,
      );
    });

    const detailY = gridTop + gridH + 6;
    const detailRect: Rect = { x: card.x + pad, y: detailY, w: card.w - pad * 2, h: detailH };
    drawRecessedWell(ctx, detailRect, {
      radius: 10,
      fill: '#101218',
      stroke: inspectedUnlocked ? inspectedHero.primaryColor : '#ff964f',
      lineWidth: 1.4,
    });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = inspectedHero.primaryColor;
    ctx.font = 'bold 14px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      `${inspectedHero.name} · ${inspectedHero.title} [${inspectedHero.passiveSummary}]`,
      detailRect.x + 10,
      detailRect.y + 18,
      detailRect.w - 20,
    );

    // Compact 4-stage visual chips (>= 13px font per #033, clear progression #180)
    const chipGap = 4;
    const chipW = Math.floor((detailRect.w - 20 - chipGap * 3) / 4);
    const chipY = detailRect.y + 31;
    for (let sIdx = 1; sIdx <= 4; sIdx++) {
      const stageNum = sIdx as 1 | 2 | 3 | 4;
      const cx = detailRect.x + 10 + (sIdx - 1) * (chipW + chipGap);
      drawRoundRect(
        ctx,
        { x: cx, y: chipY, w: chipW, h: 20 },
        5,
        'rgba(28, 30, 38, 0.9)',
        sIdx === 4 ? 'rgba(255, 212, 99, 0.55)' : 'rgba(255, 255, 255, 0.14)',
        1,
      );
      ctx.textAlign = 'center';
      ctx.fillStyle = sIdx === 4 ? '#ffd463' : '#d7d0be';
      ctx.font = '13px "PingFang SC", sans-serif';
      ctx.fillText(
        `${stageNum}.${inspectedHero.stageForms[stageNum].shortName}`,
        cx + chipW / 2,
        chipY + 10.5,
        chipW - 6,
      );
    }

    ctx.textAlign = 'left';
    if (inspectedUnlocked) {
      ctx.fillStyle = '#efe5d0';
      ctx.font = '13px "PingFang SC", "Microsoft YaHei", sans-serif';
      this.drawWrappedText(
        ctx,
        inspectedHero.signatureSummary,
        detailRect.x + 10,
        detailRect.y + 68,
        detailRect.w - 20,
        17,
        3,
      );
    } else {
      ctx.fillStyle = '#ff964f';
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      ctx.fillText(
        `解锁条件: ${this.formatHeroMilestoneProgress(inspectedHero, engine)}`,
        detailRect.x + 10,
        detailRect.y + 66,
        detailRect.w - 20,
      );
      ctx.fillStyle = '#d7d0be';
      ctx.font = '13px "PingFang SC", sans-serif';
      this.drawWrappedText(
        ctx,
        inspectedHero.signatureSummary,
        detailRect.x + 10,
        detailRect.y + 88,
        detailRect.w - 20,
        16,
        2,
      );

      const cond = inspectedHero.unlockCondition;
      const ctaY = detailRect.y + detailH - 50;
      const ctaH = 44;
      if (cond.stoneCost !== null && cond.tributeCost !== null) {
        const halfW = (detailRect.w - 26) / 2;
        const canStones = save.spiritStones >= cond.stoneCost;
        const canTribute = save.tributePoints >= cond.tributeCost;
        this.addButton(
          ctx,
          engine,
          `unlock_hero_stones_${inspectedHero.id}`,
          { x: detailRect.x + 8, y: ctaY, w: halfW, h: ctaH },
          `${cond.stoneCost}灵石解锁`,
          {
            fontSize: 13.5,
            variant: canStones ? 'primary' : 'subtle',
            stroke: canStones ? '#ffd463' : 'rgba(255,255,255,0.2)',
            textColor: canStones ? '#ffd463' : '#9c927d',
          },
        );
        this.addButton(
          ctx,
          engine,
          `unlock_hero_tribute_${inspectedHero.id}`,
          { x: detailRect.x + 18 + halfW, y: ctaY, w: halfW, h: ctaH },
          `${cond.tributeCost}仙贡解锁`,
          {
            fontSize: 13.5,
            variant: canTribute ? 'primary' : 'subtle',
            topFill: canTribute ? '#2a4a3f' : undefined,
            bottomFill: canTribute ? '#182b24' : undefined,
            stroke: canTribute ? '#6ce6c1' : 'rgba(255,255,255,0.2)',
            textColor: canTribute ? '#6ce6c1' : '#9c927d',
          },
        );
      } else if (cond.stoneCost !== null) {
        const canStones = save.spiritStones >= cond.stoneCost;
        this.addButton(
          ctx,
          engine,
          `unlock_hero_stones_${inspectedHero.id}`,
          { x: detailRect.x + 8, y: ctaY, w: detailRect.w - 16, h: ctaH },
          `立即解锁（${cond.stoneCost}灵石 / 当前${save.spiritStones}）`,
          {
            fontSize: 13.5,
            variant: canStones ? 'primary' : 'subtle',
            stroke: canStones ? '#ffd463' : 'rgba(255,255,255,0.2)',
            textColor: canStones ? '#ffd463' : '#9c927d',
          },
        );
      }
    }

    this.addButton(
      ctx,
      engine,
      'close_heroes',
      { x: card.x + 28, y: card.y + card.h - 54, w: card.w - 56, h: 48 },
      '确定出战',
      {
        fontSize: 16,
        variant: 'primary',
        topFill: '#335240',
        bottomFill: '#1f362a',
        plinthColor: '#0e1a14',
        stroke: '#6ce6c1',
        textColor: '#e8fff7',
      },
    );
  }

  private drawAdSimulationOverlay(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    if (WECHAT_COMPLIANCE) return;
    const { width, height } = engine.viewport;
    ctx.fillStyle = 'rgba(5, 5, 8, 0.92)';
    ctx.fillRect(0, 0, width, height);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd463';
    ctx.font = 'bold 18px "PingFang SC", sans-serif';
    ctx.fillText('模拟激励视频播放中（游客/开发模式）', width / 2, height * 0.42);

    ctx.fillStyle = '#f2e6cf';
    ctx.font = '14px "PingFang SC", sans-serif';
    ctx.fillText(engine.adSim.placementLabel, width / 2, height * 0.49);

    ctx.fillStyle = '#6ce6c1';
    ctx.font = 'bold 28px serif';
    ctx.fillText(`${engine.adSim.secondsLeft} 秒`, width / 2, height * 0.58);
  }

  private drawToast(ctx: CanvasRenderingContext2D, engine: GameEngine, msg: string): void {
    const { width, height } = engine.viewport;
    const rect: Rect = { x: 26, y: height - 114, w: width - 52, h: 42 };
    drawRoundRect(ctx, rect, 18, 'rgba(20, 19, 22, 0.92)', '#ffd463');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8ecd0';
    ctx.font = '14px "PingFang SC", sans-serif';
    ctx.fillText(msg, width / 2, rect.y + rect.h / 2);
  }

  private drawDebugOverlay(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const p = engine.player;
    const pacing = engine.getWavePacing();
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.68)';
    ctx.fillRect(8, engine.viewport.height - 66, 324, 58);
    ctx.fillStyle = '#6ce6c1';
    ctx.font = '13px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(
      `Phase:${engine.phase} E:${engine.enemies.length} B:${engine.bullets.length} Stg:${p.evolutionStage}`,
      14,
      engine.viewport.height - 46,
    );
    ctx.fillText(
      `Chg:${p.chargeRatio.toFixed(2)} HS:${engine.hitStopFrames} Spd:${pacing.enemySpeedMult.toFixed(2)}x Int:${pacing.spawnIntervalSec.toFixed(2)}`,
      14,
      engine.viewport.height - 24,
    );
    ctx.restore();
  }
}
