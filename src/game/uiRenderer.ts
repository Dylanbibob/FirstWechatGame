import { SECT_RIVALS, computePowerBreakdown } from '../config/artifacts';
import { BIOME_MAP } from '../config/biomes';
import { EVOLUTION_MAP } from '../config/evolution';
import { HERO_DEFS, getHeroDef, type HeroDef } from '../config/heroes';
import { META_UPGRADES, getMetaUpgradeCost } from '../config/metaUpgrades';
import { TUNING } from '../config/params';
import { SKILL_MAP, SKILL_RARITY_META, SYNERGY_MAP, computeSkillSynergies } from '../config/skills';
import type { GameEngine } from './engine';
import { getCodexCount } from './forge';
import { ForgeUiRenderer, drawRoundRect, type ButtonAddFn } from './forgeUiRenderer';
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

    if (engine.adSim.active) {
      this.drawAdSimulationOverlay(ctx, engine);
    }

    const toast = engine.platform.getToast() ?? engine.toastNoticeText;
    if (toast) {
      this.drawToast(ctx, engine, toast);
    }

    if (engine.platform.debugEnabled) {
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
      stroke?: string;
      textColor?: string;
      fontSize?: number;
      subLabel?: string;
    },
  ): void {
    const isPressed = !this.suppressButtons && engine.getPressedButtonId() === id;
    const drawRect: Rect = isPressed
      ? { x: rect.x + 2, y: rect.y + 2, w: rect.w - 4, h: rect.h - 4 }
      : rect;

    if (!this.suppressButtons) {
      this.hitboxes.push({ id, rect });
    }
    drawRoundRect(
      ctx,
      drawRect,
      10,
      opts?.fill || 'rgba(30, 27, 23, 0.92)',
      opts?.stroke || 'rgba(216, 179, 102, 0.55)',
      1.6,
    );

    ctx.fillStyle = opts?.textColor || '#f2e6cf';
    ctx.font = `bold ${opts?.fontSize || 15}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (opts?.subLabel) {
      ctx.fillText(label, drawRect.x + drawRect.w / 2, drawRect.y + drawRect.h / 2 - 9);
      ctx.fillStyle = 'rgba(229, 212, 178, 0.78)';
      ctx.font = '13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(opts.subLabel, drawRect.x + drawRect.w / 2, drawRect.y + drawRect.h / 2 + 12);
    } else {
      ctx.fillText(label, drawRect.x + drawRect.w / 2, drawRect.y + drawRect.h / 2);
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
    ctx.fillStyle = '#e8c373';
    ctx.font = 'bold 32px serif';
    ctx.fillText('灵阵破煞', 22, safeTop + 34, Math.max(120, capsuleLeft - 32));

    ctx.fillStyle = powerInfo.realm.color;
    ctx.font = 'bold 14px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      `战力 ${powerInfo.totalPower} · ${powerInfo.realm.name} · ${save.spiritStones}石`,
      22,
      safeTop + 60,
      Math.max(180, width - 44),
    );

    // Hero selector pill + Guide (?), Sound & Haptic quick toggles kept cleanly below BOTH subtitle and WeChat capsule
    const toggleY = Math.max(safeTop + 76, capsuleBottom + 8);
    const toggleX = Math.max(18, width - 152);
    const activeHero = engine.getSelectedHero();
    this.addButton(
      ctx,
      engine,
      'open_heroes',
      { x: 18, y: toggleY, w: Math.min(188, Math.max(120, toggleX - 28)), h: 38 },
      `角色 · ${activeHero.name}`,
      {
        fontSize: 13,
        fill: 'rgba(20, 22, 29, 0.92)',
        stroke: activeHero.primaryColor,
        textColor: activeHero.primaryColor,
      },
    );
    this.addButton(
      ctx,
      engine,
      'open_guide',
      { x: toggleX, y: toggleY, w: 42, h: 38 },
      '?',
      { fontSize: 16, stroke: '#ffd463', textColor: '#ffd463' },
    );
    this.addButton(
      ctx,
      engine,
      'toggle_mute',
      { x: toggleX + 48, y: toggleY, w: 42, h: 38 },
      save.muted ? '静' : '音',
      { fontSize: 14, stroke: 'rgba(216,179,102,0.4)' },
    );
    this.addButton(
      ctx,
      engine,
      'toggle_haptics',
      { x: toggleX + 96, y: toggleY, w: 42, h: 38 },
      save.hapticsEnabled ? '震' : '无',
      { fontSize: 14, stroke: 'rgba(216,179,102,0.4)' },
    );

    if (engine.titleHintBannerTimer > 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd463';
      ctx.font = 'bold 15px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('单指拖动靠近「破阵开局」，等灵阵套住即可破阵！', width / 2, height * 0.52);
    }

    // Bottom navigation bar: 炼器坊 / 仙器图鉴 / 灵根修炼 / 战力榜
    const btnY = height - safeBottom - 64;
    const selY = btnY - (save.endlessUnlocked ? 108 : 56);
    const biomeCfg = BIOME_MAP[save.selectedBiome];
    const isCleared = Boolean(save.clearedBiomes[biomeCfg.id]);
    const clearedCount = Object.values(save.clearedBiomes).filter(Boolean).length;

    this.addButton(ctx, engine, 'biome_prev', { x: 18, y: selY, w: 42, h: 48 }, '◀', {
      fontSize: 15,
      stroke: biomeCfg.borderColor,
    });
    const centerRect: Rect = { x: 66, y: selY, w: width - 132, h: 48 };
    drawRoundRect(
      ctx,
      centerRect,
      10,
      'rgba(18, 18, 24, 0.88)',
      biomeCfg.borderColor,
      1.4,
    );
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = biomeCfg.borderColor;
    ctx.font = 'bold 15px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      `[${biomeCfg.elementTag}] ${biomeCfg.name}${isCleared ? ' ✓已破' : ''}`,
      centerRect.x + centerRect.w / 2,
      centerRect.y + 16,
    );
    ctx.fillStyle = 'rgba(229, 212, 178, 0.78)';
    ctx.font = '13px "PingFang SC", sans-serif';
    ctx.fillText(
      `推荐:${biomeCfg.recommendRealm} · 收益${biomeCfg.rewardMult.toFixed(2).replace(/0$/, '')}x (${clearedCount}/5)`,
      centerRect.x + centerRect.w / 2,
      centerRect.y + 36,
    );
    this.addButton(ctx, engine, 'biome_next', { x: width - 60, y: selY, w: 42, h: 48 }, '▶', {
      fontSize: 15,
      stroke: biomeCfg.borderColor,
    });

    if (save.endlessUnlocked) {
      this.addButton(
        ctx,
        engine,
        'start_endless',
        { x: (width - 196) / 2, y: btnY - 52, w: 196, h: 44 },
        '无尽渡劫挑战',
        {
          fontSize: 15,
          fill: 'rgba(60, 34, 72, 0.92)',
          stroke: '#eb6ad2',
          textColor: '#f6d8ff',
        },
      );
    }

    const gap = 8;
    const bw = (width - 36 - gap * 3) / 4;
    const codexCount = getCodexCount(save);
    this.addButton(ctx, engine, 'open_forge', { x: 18, y: btnY, w: bw, h: 56 }, '炼器坊', {
      fontSize: 15,
      subLabel: `玄铁 ${save.materials.iron}`,
      fill: 'rgba(48, 34, 20, 0.94)',
      stroke: '#ffd463',
      textColor: '#ffd463',
    });
    this.addButton(
      ctx,
      engine,
      'open_codex',
      { x: 18 + (bw + gap), y: btnY, w: bw, h: 56 },
      '仙器图鉴',
      {
        fontSize: 15,
        subLabel: `${codexCount}/15`,
      },
    );
    this.addButton(
      ctx,
      engine,
      'open_meta',
      { x: 18 + (bw + gap) * 2, y: btnY, w: bw, h: 56 },
      '灵根修炼',
      {
        fontSize: 15,
        subLabel: `${save.spiritStones}石`,
      },
    );
    this.addButton(
      ctx,
      engine,
      'open_rank',
      { x: 18 + (bw + gap) * 3, y: btnY, w: bw, h: 56 },
      '战力榜',
      {
        fontSize: 15,
        subLabel: '双榜',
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
        x: 18 + Math.max(0, (bw - 72) / 2),
        y: btnY - 24 + bounce,
        w: 72,
        h: 24,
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
    const { width, height, safeTop, safeBottom, capsuleLeft, capsuleBottom } = engine.viewport;
    const p = engine.player;
    const biomeCfg = BIOME_MAP[engine.activeBiome];
    const save = engine.saveManager.getData();
    const ext = engine as EngineUiExt;

    // Left: HP pips + shield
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
      ctx.fillStyle = '#f5be49';
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`金钟x${p.shield}`, hx + p.maxHp * 21 + 4, hy + 4);
    }

    // Left row 2: Biome, Wave & Score
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e8dcc2';
    ctx.font = 'bold 15px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      `${biomeCfg.shortName} · 第${engine.waveNumber}波  ·  分 ${engine.score}`,
      18,
      safeTop + 40,
    );

    // XP Bar across top edge (kept left of WeChat capsule!)
    const barW = Math.max(120, capsuleLeft - 28);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(18, safeTop + 50, barW, 5);
    ctx.fillStyle = engine.pendingLevelUps > 0 ? '#ffd463' : '#59d2b0';
    ctx.fillRect(18, safeTop + 50, barW * Math.min(1, p.xp / Math.max(1, p.xpToNext)), 5);

    // Pause button placed safely below WeChat capsule
    const pauseY = Math.max(safeTop + 8, capsuleBottom + 4);
    const pauseX = width - 64;

    // Left row 3+: Evolution Stage tag + Spring status (no longer collides with open_skill_draft)
    const stageCfg = engine.getEvolutionConfig();
    const nextEvoLv = engine.getNextEvolutionLevel();
    const stageSub = nextEvoLv ? `Lv.${nextEvoLv}引劫` : '已臻圆满';
    let hudExtraY = safeTop + 68;
    ctx.fillStyle = stageCfg.accentColor;
    ctx.font = 'bold 13px "PingFang SC", sans-serif';
    ctx.fillText(
      `${stageCfg.tag}·${stageCfg.name} · ${stageSub}`,
      18,
      hudExtraY,
      Math.max(140, capsuleLeft - 24),
    );

    if (engine.playerInSpring && engine.phase === 'PLAYING') {
      hudExtraY += 18;
      ctx.fillStyle = '#6ce6c1';
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      ctx.fillText('聚灵泉汲取中 · 聚气 +45%', 18, hudExtraY);
    } else if ((ext.springSurgeTimerSec ?? 0) > 0 && engine.phase === 'PLAYING') {
      hudExtraY += 18;
      ctx.fillStyle = '#6ce6c1';
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      ctx.fillText(
        `✦ 汲泉化灵 ${(ext.springSurgeTimerSec ?? 0).toFixed(1)}s · 随身聚气+35%`,
        18,
        hudExtraY,
      );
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
      }
      if (statusText) {
        hudExtraY += 18;
        ctx.fillStyle = statusColor;
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.fillText(statusText, 18, hudExtraY, Math.max(180, pauseX - 24));
      }
    }

    // Spatial Tribulation HUD banner (altar_wait / active / cooldown)
    const bannerBaseY = Math.max(safeTop + 84, capsuleBottom + 8, hudExtraY + 14);
    let topBannerBottom = bannerBaseY + 2;
    if (engine.phase === 'PLAYING') {
      const t = engine.tribulation;
      if (t.mode === 'altar_wait' && t.altarX > 0) {
        const bannerW = Math.min(324, width - 28);
        const bannerX = (width - bannerW) / 2;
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
          width / 2,
          bannerY + 18,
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
        const bannerW = Math.min(312, width - 28);
        const bannerX = (width - bannerW) / 2;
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
        ctx.font = 'bold 15px "PingFang SC", sans-serif';
        ctx.fillText(
          `⚡ 心魔试炼 · 剩余${Math.max(0, t.remainingSec).toFixed(1)}s · 心魔${demonHpPct}%`,
          width / 2,
          bannerY + 15,
        );
        ctx.fillStyle = '#e5b8ff';
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.fillText(gradeTip, width / 2, bannerY + 34);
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
        const bannerW = Math.min(266, width - 36);
        const bannerX = (width - bannerW) / 2;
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
          width / 2,
          bannerY + 17,
        );
        topBannerBottom = bannerY + 40;
      } else if (engine.ascensionBannerTimer > 0) {
        const alpha = Math.min(1, engine.ascensionBannerTimer);
        ctx.save();
        ctx.globalAlpha = alpha;
        const bw = Math.min(294, width - 28);
        const bx = (width - bw) / 2;
        const by = bannerBaseY;
        drawRoundRect(ctx, { x: bx, y: by, w: bw, h: 46 }, 10, 'rgba(18, 22, 30, 0.92)', '#ffd463', 1.4);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffd463';
        ctx.font = 'bold 15px serif';
        ctx.fillText(engine.ascensionBannerTitle, width / 2, by + 15);
        ctx.fillStyle = '#9ef5dd';
        ctx.font = '13px "PingFang SC", sans-serif';
        ctx.fillText(engine.ascensionBannerSub, width / 2, by + 34);
        ctx.restore();
        topBannerBottom = by + 52;
      }
    }

    if (engine.phase === 'PLAYING') {
      this.addButton(ctx, engine, 'pause', { x: pauseX, y: pauseY, w: 48, h: 40 }, '停', {
        fontSize: 15,
      });

      // Bottom-right dedicated circular manual early-burst button
      this.drawManualBurstButton(ctx, engine, {
        x: width - 92,
        y: height - safeBottom - 92,
        w: 74,
        h: 74,
      });

      // Mid-left edge banked level-up badge (clear of top-left hero status, WeChat capsule & bottom thumb zone)
      if (engine.pendingLevelUps > 0) {
        const draftBtnH = 44;
        const minDraftY = safeTop + 148;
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

      // Tutorial praise pill OR non-blocking Beat 2 & Beat 3 tutorial banner
      if ((ext.tutorialPraiseTimer ?? 0) > 0 && ext.tutorialPraiseText) {
        const pw = Math.min(300, width - 32);
        const pr: Rect = { x: (width - pw) / 2, y: topBannerBottom + 8, w: pw, h: 36 };
        drawRoundRect(ctx, pr, 14, 'rgba(30, 48, 36, 0.94)', '#6ce6c1', 1.6);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffd463';
        ctx.font = 'bold 14px "PingFang SC", sans-serif';
        ctx.fillText(ext.tutorialPraiseText, width / 2, pr.y + pr.h / 2);
      } else if (!save.tutorial.completed && (!save.tutorial.charged || !save.tutorial.goldenReleased)) {
        const rightMargin = 106;
        const availW = Math.max(180, width - 14 - rightMargin);
        const tutH = 54;
        const tutY = height - safeBottom - 74;
        const tutRect: Rect = { x: 14, y: tutY, w: availW, h: tutH };
        drawRoundRect(ctx, tutRect, 10, 'rgba(20, 18, 16, 0.9)', '#ffd463', 1.4);

        const skipW = 78;
        const textMaxW = Math.max(96, availW - skipW - 18);
        const tutMsg = !save.tutorial.goldenReleased
          ? '单指走位躲弹 · 满金自动破阵 · 松手随时瞬爆'
          : '灵阵自动聚灵 · 走位聚怪触发连环金爆！';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffd463';
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        this.drawWrappedText(ctx, tutMsg, tutRect.x + 10, tutRect.y + 18, textMaxW, 18, 2);

        this.addButton(
          ctx,
          engine,
          'skip_tutorial',
          { x: tutRect.x + tutRect.w - skipW - 6, y: tutRect.y + 10, w: skipW, h: 34 },
          '跳过指引',
          { fontSize: 13, stroke: 'rgba(255,255,255,0.28)', textColor: '#d8cfb8' },
        );
      }
    }

    // Wave banner announcement
    if (engine.waveBannerTimer > 0 && engine.phase === 'PLAYING') {
      const alpha = Math.min(1, engine.waveBannerTimer);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd463';
      ctx.font = 'bold 22px serif';
      ctx.fillText(engine.waveBannerText, width / 2, topBannerBottom + 24);
      ctx.restore();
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

    const rerollReserve = !draft.rerolled ? 62 : 14;
    const availForCards = Math.max(296, height - safeBottom - rerollReserve - cardsTop);
    const cardGap = availForCards >= 324 ? 12 : 8;
    const cardH = Math.max(96, Math.min(104, Math.floor((availForCards - cardGap * 2) / 3)));
    const startY = cardsTop;
    const synergies = computeSkillSynergies(engine.skillRanks);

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
      const drawRect = isPressed
        ? { x: rect.x + 2, y: rect.y + 2, w: rect.w - 4, h: rect.h - 4 }
        : rect;

      if (!this.suppressButtons) {
        this.hitboxes.push({ id: `pick_skill_${idx}`, rect });
      }
      drawRoundRect(ctx, drawRect, 12, '#18161a');
      drawRoundRect(
        ctx,
        drawRect,
        12,
        rarityMeta.bg,
        isImmortal ? rarityMeta.color : rarityMeta.border,
        isImmortal ? 2.4 : 1.8,
      );
      if (isImmortal) {
        drawRoundRect(
          ctx,
          { x: drawRect.x + 3, y: drawRect.y + 3, w: drawRect.w - 6, h: drawRect.h - 6 },
          9.5,
          'rgba(255, 212, 99, 0.04)',
          'rgba(255, 243, 184, 0.55)',
          1,
        );
      }

      const skillAtlas = this.sprites?.getAtlas('skills_meta');
      const textX = skillAtlas ? drawRect.x + 82 : drawRect.x + 14;
      if (skillAtlas) {
        const iconY = drawRect.y + Math.round((drawRect.h - 60) / 2);
        drawRoundRect(
          ctx,
          { x: drawRect.x + 12, y: iconY, w: 60, h: 60 },
          10,
          'rgba(12, 13, 18, 0.9)',
          rarityMeta.color,
          1.4,
        );
        drawAtlasIcon(ctx, skillAtlas, SKILL_INDEX[skillId], drawRect.x + 42, iconY + 30, 48);
      }

      const row1Y = drawRect.y + 24;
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

      const nameX = textX + pillW + 6;
      ctx.font = 'bold 16px "PingFang SC", "Microsoft YaHei", sans-serif';
      const nameW = ctx.measureText(def.name).width;

      const rankText = `[第${nextRank}重/${def.maxRank}]`;
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      const rankW = ctx.measureText(rankText).width;

      ctx.font = '13px "PingFang SC", sans-serif';
      const tagW = ctx.measureText(def.tag).width;

      ctx.textAlign = 'left';
      ctx.fillStyle = isImmortal ? '#ffe89c' : def.accent;
      ctx.font = 'bold 16px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(def.name, nameX, row1Y);

      const rankX = nameX + nameW + 5;
      if (rankX + rankW + 8 + tagW <= rightEdge) {
        ctx.fillStyle = rarityMeta.color;
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.fillText(rankText, rankX, row1Y + 0.5);

        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
        ctx.font = '13px "PingFang SC", sans-serif';
        ctx.fillText(def.tag, rightEdge, row1Y + 0.5);
      } else {
        ctx.textAlign = 'right';
        ctx.fillStyle = rarityMeta.color;
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.fillText(rankText, rightEdge, row1Y + 0.5);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = '#ebe1cc';
      ctx.font = '13px "PingFang SC", "Microsoft YaHei", sans-serif';
      const maxDescW = rightEdge - textX;
      this.drawWrappedText(ctx, def.describe(nextRank), textX, drawRect.y + 45, maxDescW, 16, 2);

      // Compact Synergy Bond chip on card bottom row
      const syn = SYNERGY_MAP[def.synergy];
      const curSynCount = synergies.counts[def.synergy];
      const isNewSkill = (engine.skillRanks[skillId] || 0) === 0;
      const nextSynCount = curSynCount + (isNewSkill ? 1 : 0);
      const triggersBond = isNewSkill && (nextSynCount === 2 || nextSynCount === 3);
      const synLabel = triggersBond
        ? `羁绊·${syn.shortName} ${curSynCount}→${nextSynCount}/3 ★${nextSynCount}件激活`
        : `羁绊·${syn.shortName} ${curSynCount}/3`;
      ctx.textAlign = 'left';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillStyle = triggersBond ? '#ffd463' : syn.color;
      ctx.fillText(synLabel, textX, drawRect.y + drawRect.h - 13, maxDescW);
    });

    if (!draft.rerolled) {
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

  private drawPauseModal(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { width, height, safeTop } = engine.viewport;
    ctx.fillStyle = 'rgba(8, 8, 12, 0.78)';
    ctx.fillRect(0, 0, width, height);

    const box: Rect = {
      x: (width - 284) / 2,
      y: Math.max(safeTop + 36, height * 0.22),
      w: 284,
      h: 310,
    };
    drawRoundRect(ctx, box, 14, '#1a1815', '#d8b366', 2);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2e6cf';
    ctx.font = 'bold 22px serif';
    ctx.fillText('暂息调息', width / 2, box.y + 38);

    this.addButton(
      ctx,
      engine,
      'resume',
      { x: box.x + 26, y: box.y + 68, w: box.w - 52, h: 48 },
      '继续破阵',
      { fill: '#314536', stroke: '#6ce6c1', fontSize: 16 },
    );
    this.addButton(
      ctx,
      engine,
      'open_guide',
      { x: box.x + 26, y: box.y + 128, w: box.w - 52, h: 46 },
      '? 玩法速览',
      { stroke: '#ffd463', textColor: '#ffd463', fontSize: 15 },
    );
    this.addButton(
      ctx,
      engine,
      'restart',
      { x: box.x + 26, y: box.y + 186, w: box.w - 52, h: 46 },
      '重开本局',
      { fontSize: 15 },
    );
    this.addButton(
      ctx,
      engine,
      'back_title',
      { x: box.x + 26, y: box.y + 244, w: box.w - 52, h: 46 },
      '返回山门',
      { fontSize: 15 },
    );
  }

  private drawReviveModal(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { width, height } = engine.viewport;
    ctx.fillStyle = 'rgba(8, 8, 12, 0.82)';
    ctx.fillRect(0, 0, width, height);

    const box: Rect = { x: (width - 304) / 2, y: height * 0.27, w: 304, h: 266 };
    drawRoundRect(ctx, box, 14, '#1d1715', '#ffd463', 2);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff7b5c';
    ctx.font = 'bold 24px serif';
    ctx.fillText('灵力枯竭', width / 2, box.y + 44);

    ctx.fillStyle = '#e8dcc2';
    ctx.font = '15px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(`已坚持至第 ${engine.waveNumber} 波 · 当前 ${engine.score} 分`, width / 2, box.y + 82);
    ctx.fillStyle = 'rgba(232, 220, 194, 0.78)';
    ctx.font = '13px "PingFang SC", sans-serif';
    ctx.fillText('观影续命可清屏并获 2 秒金身再战', width / 2, box.y + 110);

    this.addButton(
      ctx,
      engine,
      'revive_ad',
      { x: box.x + 26, y: box.y + 138, w: box.w - 52, h: 50 },
      '观影续命（限 1 次）',
      { fill: '#4b3719', stroke: '#ffd463', textColor: '#ffd463', fontSize: 15 },
    );
    this.addButton(
      ctx,
      engine,
      'revive_skip',
      { x: box.x + 26, y: box.y + 202, w: box.w - 52, h: 44 },
      '直接结算',
      { fontSize: 14, stroke: 'rgba(255,255,255,0.2)' },
    );
  }

  private drawResultScreen(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const s = engine.runSummary;
    if (!s) return;
    const { width, height, safeTop, safeBottom } = engine.viewport;

    ctx.fillStyle = 'rgba(10, 10, 14, 0.9)';
    ctx.fillRect(0, 0, width, height);

    const nextBiomeId = s.victory && s.mode === 'chapter1' ? s.nextBiomeId ?? null : null;
    const nextBiomeCfg = nextBiomeId ? BIOME_MAP[nextBiomeId] : null;
    const hasEndlessUnlockCta = s.victory && !nextBiomeId && s.mode === 'chapter1';
    const hasExtraPrimaryCta = Boolean(nextBiomeCfg || hasEndlessUnlockCta);
    const hasDoubleBtn = !s.doubled && s.stonesEarned > 0;
    const buttonRowsCount = (hasDoubleBtn ? 1 : 0) + (hasExtraPrimaryCta ? 2 : 1) + 1;

    const rows: [string, string][] = [
      ['本局战绩 / 破劫', `${s.score} · ${s.tribulationsCleared ?? 0}劫`],
      ['斩妖 / 连破', `${s.kills} 妖 · x${Math.max(1, s.maxChain)}`],
      ['天人合一', `${s.goldenBursts} 次`],
      ['收获灵石', `+${s.stonesEarned}${s.doubled ? ' (双倍)' : ''}`],
      [
        '锻材进账',
        `铁+${s.ironEarned} 晶+${s.crystalEarned} 丹+${s.coreEarned}`,
      ],
    ];

    const availH = Math.max(360, height - safeTop - safeBottom - 62);
    const tight = availH < 495;
    const btnH = tight ? 38 : 44;
    const btnGap = tight ? 7 : 9;
    const btnStep = btnH + btnGap;
    const rowGap = tight ? 27 : 32;
    const headerH = tight ? 84 : 102;
    const statsToBtnsGap = tight ? 8 : 12;
    const cardPadBottom = tight ? 12 : 16;

    const neededCardH =
      headerH +
      (rows.length - 1) * rowGap +
      14 +
      statsToBtnsGap +
      buttonRowsCount * btnH +
      Math.max(0, buttonRowsCount - 1) * btnGap +
      cardPadBottom;
    const cardH = Math.min(availH, Math.max(neededCardH, tight ? 360 : 420));
    const cardY =
      safeTop + Math.max(8, Math.floor((height - safeTop - safeBottom - (cardH + 54)) / 2));
    const card: Rect = { x: 20, y: cardY, w: width - 40, h: cardH };
    drawRoundRect(
      ctx,
      card,
      16,
      '#191714',
      s.victory ? '#ffd463' : '#d8b366',
      2,
    );

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = s.victory ? '#ffd463' : '#f2e6cf';
    ctx.font = `bold ${tight ? 24 : 28}px serif`;
    ctx.fillText(s.victory ? '伏魔圆满!' : '历劫归来', width / 2, card.y + (tight ? 28 : 34));

    const biomeCfg = BIOME_MAP[s.biomeId];
    const peakCfg = EVOLUTION_MAP[s.peakStage ?? 1];
    ctx.fillStyle = s.firstClearBonusApplied ? '#ffd463' : 'rgba(232, 220, 194, 0.84)';
    ctx.font = '13px "PingFang SC", sans-serif';
    ctx.fillText(
      s.victory
        ? `[${biomeCfg.elementTag}] ${biomeCfg.name} · ${s.firstClearBonusApplied ? '首破重赏!' : '伏魔圆满'} · ${peakCfg.name}`
        : `[${biomeCfg.elementTag}] ${biomeCfg.name} · 第${s.wave}波 · ${peakCfg.name}`,
      width / 2,
      card.y + (tight ? 54 : 64),
    );

    const rowStart = card.y + headerH;
    rows.forEach(([k, v], i) => {
      const ry = rowStart + i * rowGap;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(229, 212, 178, 0.78)';
      ctx.font = '15px "PingFang SC", sans-serif';
      ctx.fillText(k, card.x + 22, ry);

      ctx.textAlign = 'right';
      ctx.fillStyle = i >= 3 ? '#ffd463' : '#f5ebd6';
      ctx.font = 'bold 15px "PingFang SC", sans-serif';
      ctx.fillText(v, card.x + card.w - 22, ry);
    });

    let by = rowStart + (rows.length - 1) * rowGap + 14 + statsToBtnsGap;
    if (hasDoubleBtn) {
      this.addButton(
        ctx,
        engine,
        'double_stones',
        { x: card.x + 16, y: by, w: card.w - 32, h: btnH },
        '观影双倍收获（灵石+锻材）',
        { fill: '#4b3719', stroke: '#ffd463', textColor: '#ffd463', fontSize: 15 },
      );
      by += btnStep;
    }

    if (nextBiomeCfg) {
      this.addButton(
        ctx,
        engine,
        'next_biome',
        { x: card.x + 16, y: by, w: card.w - 32, h: btnH },
        `直入下一关 · ${nextBiomeCfg.name} →`,
        { fill: '#473615', stroke: '#ffd463', textColor: '#ffd463', fontSize: 15.5 },
      );
      by += btnStep;
    } else if (hasEndlessUnlockCta) {
      this.addButton(
        ctx,
        engine,
        'start_endless_from_result',
        { x: card.x + 16, y: by, w: card.w - 32, h: btnH },
        '五界已破 · 开启无尽渡劫 →',
        { fill: '#473615', stroke: '#ffd463', textColor: '#ffd463', fontSize: 15.5 },
      );
      by += btnStep;
    } else {
      // Instant retry button (#116)
      this.addButton(
        ctx,
        engine,
        'retry_run',
        { x: card.x + 16, y: by, w: card.w - 32, h: btnH },
        '再战一局',
        { fill: '#2c4637', stroke: '#6ce6c1', textColor: '#e8fff7', fontSize: 16 },
      );
      by += btnStep;
    }

    if (hasExtraPrimaryCta) {
      const qGap = 6;
      const qW = (card.w - 32 - qGap * 3) / 4;
      this.addButton(
        ctx,
        engine,
        'retry_run',
        { x: card.x + 16, y: by, w: qW, h: btnH },
        '重打本关',
        { fontSize: 13.5, fill: '#2c4637', stroke: '#6ce6c1', textColor: '#e8fff7' },
      );
      this.addButton(
        ctx,
        engine,
        'goto_forge',
        { x: card.x + 16 + (qW + qGap), y: by, w: qW, h: btnH },
        '炼器坊',
        { fontSize: 13.5, stroke: '#ffd463', textColor: '#ffd463' },
      );
      this.addButton(
        ctx,
        engine,
        'goto_meta',
        { x: card.x + 16 + (qW + qGap) * 2, y: by, w: qW, h: btnH },
        '灵根',
        { fontSize: 13.5 },
      );
      this.addButton(
        ctx,
        engine,
        'share_result',
        { x: card.x + 16 + (qW + qGap) * 3, y: by, w: qW, h: btnH },
        '炫耀',
        { fontSize: 13.5 },
      );
    } else {
      const tGap = 8;
      const thirdW = (card.w - 32 - tGap * 2) / 3;
      this.addButton(
        ctx,
        engine,
        'goto_forge',
        { x: card.x + 16, y: by, w: thirdW, h: btnH },
        '炼器坊',
        { fontSize: 14, stroke: '#ffd463', textColor: '#ffd463' },
      );
      this.addButton(
        ctx,
        engine,
        'goto_meta',
        { x: card.x + 16 + (thirdW + tGap), y: by, w: thirdW, h: btnH },
        '灵根修炼',
        { fontSize: 14 },
      );
      this.addButton(
        ctx,
        engine,
        'share_result',
        { x: card.x + 16 + (thirdW + tGap) * 2, y: by, w: thirdW, h: btnH },
        '炫耀战绩',
        { fontSize: 14 },
      );
    }

    this.addButton(
      ctx,
      engine,
      'back_title',
      {
        x: (width - 156) / 2,
        y: Math.min(height - safeBottom - 44, card.y + card.h + 10),
        w: 156,
        h: 42,
      },
      '返回山门',
      { fontSize: 14 },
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

    ctx.fillStyle = '#e8dcc2';
    ctx.font = '15px "PingFang SC", sans-serif';
    ctx.fillText(`可用灵石：${save.spiritStones}`, 20, safeTop + 56);

    const startY = safeTop + 76;
    const footerSpace = safeBottom + 66;
    const availH = Math.max(300, height - startY - footerSpace);
    const gap = 8;
    const rowH = Math.min(76, Math.floor((availH - gap * (META_UPGRADES.length - 1)) / META_UPGRADES.length));
    const rowW = width - 36;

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

      const btnW = 92;
      const btnH = Math.min(42, rowH - 12);
      const textMaxW = Math.max(100, width - textX - btnW - 34);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f2e6cf';
      ctx.font = 'bold 16px "PingFang SC", sans-serif';
      ctx.fillText(`${def.name} (${lv}/${def.maxLevel})`, textX, y + Math.round(rowH * 0.32));

      ctx.fillStyle = 'rgba(229, 212, 178, 0.8)';
      ctx.font = '13px "PingFang SC", sans-serif';
      const conciseText = `${def.subtitle} · ${def.effectText(lv)}`;
      this.drawWrappedText(ctx, conciseText, textX, y + Math.round(rowH * 0.68), textMaxW, 16, 1);

      this.addButton(
        ctx,
        engine,
        `buy_meta_${def.id}`,
        { x: width - 18 - btnW - 8, y: y + Math.round((rowH - btnH) / 2), w: btnW, h: btnH },
        maxed ? '已圆满' : `${cost}灵石`,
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

    // Dual tabs: 战力榜 | 破煞榜
    const tabY = summaryY + 76;
    const tabW = (width - 50) / 2;
    this.addButton(
      ctx,
      engine,
      'rank_tab_power',
      { x: 20, y: tabY, w: tabW, h: 40 },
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
      { x: 30 + tabW, y: tabY, w: tabW, h: 40 },
      '破煞积分榜',
      {
        fontSize: 14,
        fill: engine.leaderboardTab === 'score' ? '#243a33' : '#181614',
        stroke: engine.leaderboardTab === 'score' ? '#6ce6c1' : 'rgba(255,255,255,0.16)',
        textColor: engine.leaderboardTab === 'score' ? '#6ce6c1' : '#b7b3a8',
      },
    );

    const cardTop = tabY + 48;
    const footerY = height - safeBottom - 50;
    const cardRect: Rect = {
      x: 20,
      y: cardTop,
      w: width - 40,
      h: Math.max(220, footerY - cardTop - 12),
    };
    const shared = engine.platform.getSharedCanvas();
    if (shared && engine.platform.kind === 'wechat') {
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
        title: '② 灵坛渡劫 · 四阶飞升',
        desc: '升级出现渡劫灵坛，循金箭站入金圈引雷；金阵破敌可不断抬高渡劫成功率！',
      },
      {
        atlas: 'forge_tools',
        idx: FORGE_TOOL_INDEX.hammer,
        accent: '#ff964f',
        title: '③ 上砧抡锤 · 见好就收',
        desc: '炼器坊开炉上砧，每锤升阶涨估值，但贪锤可能炸炉！随时可「封炉收宝」或「宗门纳贡」。',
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
    const cardH = Math.min(608, maxCardH);
    const cardX = (width - cardW) / 2;
    const cardY = Math.max(safeTop + 8, (height - cardH) / 2);
    const card: Rect = { x: cardX, y: cardY, w: cardW, h: cardH };
    drawRoundRect(ctx, card, 16, '#15171c', '#ffd463', 2);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd463';
    ctx.font = 'bold 20px serif';
    ctx.fillText('灵阵角色 · 四阶化形择将', width / 2, card.y + 24);

    const pad = 12;
    const gap = 8;
    const cols = 2;
    const rows = 3;
    const gridTop = card.y + 44;
    const inspectedUnlocked = engine.saveManager.isHeroUnlocked(inspectedHero.id);
    const detailH = inspectedUnlocked ? 108 : 138;
    const footerH = 56;
    const gridH = Math.max(180, card.h - 44 - detailH - footerH - 12);
    const cellW = Math.floor((card.w - pad * 2 - gap) / cols);
    const cellH = Math.floor((gridH - gap * (rows - 1)) / rows);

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
        fill: selected
          ? 'rgba(34, 48, 46, 0.96)'
          : inspected
            ? 'rgba(34, 34, 44, 0.96)'
            : '#1c1f27',
        stroke: selected || inspected ? hero.primaryColor : unlocked ? 'rgba(216, 179, 102, 0.35)' : 'rgba(130, 136, 150, 0.25)',
      });

      const spriteKey = (hero.spriteKey ?? 'player') as SpriteKey;
      const entry = this.sprites?.get(spriteKey) ?? null;
      const thumbSize = Math.min(48, cellH - 12);
      const thumbX = rx + 6 + thumbSize / 2;
      const thumbY = ry + cellH / 2;

      if (entry) {
        ctx.save();
        if (!unlocked) ctx.globalAlpha = 0.45;
        ctx.drawImage(
          entry.image as unknown as CanvasImageSource,
          0,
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

      const tx = rx + thumbSize + 10;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = selected ? hero.primaryColor : unlocked ? '#f7f1e3' : '#9ca3b4';
      ctx.font = 'bold 14px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(hero.name, tx, ry + cellH * 0.32, cellW - thumbSize - 14);

      ctx.fillStyle = selected ? '#ffd463' : unlocked ? '#6ce6c1' : '#ff964f';
      ctx.font = '11.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(
        selected ? '出战中' : unlocked ? '已解锁' : '未解锁',
        tx,
        ry + cellH * 0.7,
        cellW - thumbSize - 14,
      );
    });

    const detailY = gridTop + gridH + 6;
    const detailRect: Rect = { x: card.x + pad, y: detailY, w: card.w - pad * 2, h: detailH };
    drawRoundRect(
      ctx,
      detailRect,
      10,
      '#1c1f27',
      inspectedUnlocked ? inspectedHero.primaryColor : '#ff964f',
      1.4,
    );

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = inspectedHero.primaryColor;
    ctx.font = 'bold 13.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      `${inspectedHero.name} · ${inspectedHero.title} [${inspectedHero.passiveSummary}]`,
      detailRect.x + 10,
      detailRect.y + 18,
      detailRect.w - 20,
    );

    const formsLine = `四阶: 1.${inspectedHero.stageForms[1].shortName} → 2.${inspectedHero.stageForms[2].shortName} → 3.${inspectedHero.stageForms[3].shortName} → 4.${inspectedHero.stageForms[4].shortName}`;
    ctx.fillStyle = '#ffd463';
    ctx.font = '12px "PingFang SC", sans-serif';
    ctx.fillText(formsLine, detailRect.x + 10, detailRect.y + 37, detailRect.w - 20);

    if (inspectedUnlocked) {
      ctx.fillStyle = '#efe5d0';
      ctx.font = '12.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      this.drawWrappedText(
        ctx,
        inspectedHero.signatureSummary,
        detailRect.x + 10,
        detailRect.y + 58,
        detailRect.w - 20,
        16,
        3,
      );
    } else {
      ctx.fillStyle = '#ff964f';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(
        `解锁条件: ${this.formatHeroMilestoneProgress(inspectedHero, engine)}`,
        detailRect.x + 10,
        detailRect.y + 57,
        detailRect.w - 20,
      );
      ctx.fillStyle = '#d7d0be';
      ctx.font = '12px "PingFang SC", sans-serif';
      ctx.fillText(
        inspectedHero.signatureSummary,
        detailRect.x + 10,
        detailRect.y + 76,
        detailRect.w - 20,
      );

      const cond = inspectedHero.unlockCondition;
      const ctaY = detailRect.y + 92;
      const ctaH = 38;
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
            fontSize: 13,
            fill: canStones ? '#473615' : '#262320',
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
            fontSize: 13,
            fill: canTribute ? '#283e36' : '#262320',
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
            fontSize: 13,
            fill: canStones ? '#473615' : '#262320',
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
      { x: card.x + 28, y: card.y + card.h - 50, w: card.w - 56, h: 42 },
      '确定出战',
      {
        fontSize: 16,
        fill: '#2e4637',
        stroke: '#6ce6c1',
        textColor: '#e8fff7',
      },
    );
  }

  private drawAdSimulationOverlay(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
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
