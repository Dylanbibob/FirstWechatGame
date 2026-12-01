import { SECT_RIVALS, computePowerBreakdown } from '../config/artifacts';
import { BIOME_MAP } from '../config/biomes';
import { EVOLUTION_MAP } from '../config/evolution';
import { META_UPGRADES, getMetaUpgradeCost } from '../config/metaUpgrades';
import { SKILL_MAP } from '../config/skills';
import type { GameEngine } from './engine';
import { getCodexCount } from './forge';
import { ForgeUiRenderer, drawRoundRect } from './forgeUiRenderer';
import { META_INDEX, SKILL_INDEX, drawAtlasIcon, type SpriteBank } from './sprites';
import type { Rect, UiButtonHitbox } from './types';

export class UiRenderer {
  private hitboxes: UiButtonHitbox[] = [];
  private sprites: SpriteBank | null;
  private forgeUi: ForgeUiRenderer;

  constructor(sprites: SpriteBank | null = null) {
    this.sprites = sprites;
    this.forgeUi = new ForgeUiRenderer(sprites);
  }

  render(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    this.hitboxes = [];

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
      this.forgeUi.drawForgePage(ctx, engine, (id, rect, label, opts) =>
        this.addButton(ctx, engine, id, rect, label, opts),
      );
    } else if (engine.phase === 'CODEX') {
      this.forgeUi.drawCodexPage(ctx, engine, (id, rect, label, opts) =>
        this.addButton(ctx, engine, id, rect, label, opts),
      );
    } else if (engine.phase === 'LEADERBOARD') {
      this.drawLeaderboard(ctx, engine);
    }

    if (engine.adSim.active) {
      this.drawAdSimulationOverlay(ctx, engine);
    }

    const toast = engine.platform.getToast();
    if (toast) {
      this.drawToast(ctx, engine, toast);
    }

    if (engine.platform.debugEnabled) {
      this.drawDebugOverlay(ctx, engine);
    }

    engine.uiButtons = this.hitboxes;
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
    const isPressed = engine.getPressedButtonId() === id;
    const drawRect: Rect = isPressed
      ? { x: rect.x + 2, y: rect.y + 2, w: rect.w - 4, h: rect.h - 4 }
      : rect;

    this.hitboxes.push({ id, rect });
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
      ctx.fillText(label, drawRect.x + drawRect.w / 2, drawRect.y + drawRect.h / 2 - 8);
      ctx.fillStyle = 'rgba(229, 212, 178, 0.72)';
      ctx.font = '11px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(opts.subLabel, drawRect.x + drawRect.w / 2, drawRect.y + drawRect.h / 2 + 11);
    } else {
      ctx.fillText(label, drawRect.x + drawRect.w / 2, drawRect.y + drawRect.h / 2);
    }
  }

  private drawTitleUi(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { width, height, safeTop, safeBottom, capsuleLeft } = engine.viewport;
    const save = engine.saveManager.getData();
    const powerInfo = computePowerBreakdown(save);

    // Top header (left-aligned to keep WeChat top-right capsule clear!)
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e8c373';
    ctx.font = 'bold 28px serif';
    ctx.fillText('灵阵破煞', 22, safeTop + 34);

    const stageCfg = engine.getEvolutionConfig();
    ctx.fillStyle = powerInfo.realm.color;
    ctx.font = 'bold 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      `战力 ${powerInfo.totalPower} (${powerInfo.realm.name} · 化身:${stageCfg.name}) · 灵石 ${save.spiritStones}`,
      22,
      safeTop + 56,
    );

    // Sound & haptic quick toggles kept below capsule line
    const toggleY = Math.max(safeTop + 14, engine.viewport.capsuleBottom + 6);
    const toggleX = Math.min(width - 96, capsuleLeft - 88);
    this.addButton(
      ctx,
      engine,
      'toggle_mute',
      { x: toggleX, y: toggleY, w: 40, h: 36 },
      save.muted ? '静' : '音',
      { fontSize: 13, stroke: 'rgba(216,179,102,0.4)' },
    );
    this.addButton(
      ctx,
      engine,
      'toggle_haptics',
      { x: toggleX + 46, y: toggleY, w: 40, h: 36 },
      save.hapticsEnabled ? '震' : '无',
      { fontSize: 13, stroke: 'rgba(216,179,102,0.4)' },
    );

    if (engine.titleHintBannerTimer > 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd463';
      ctx.font = 'bold 14px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText('请按住久一点，让灵阵套住「破阵开局」再松手！', width / 2, height * 0.52);
    }

    // Bottom navigation bar: 炼器坊 / 仙器图鉴 / 灵根修炼 / 排行榜
    const btnY = height - safeBottom - 56;
    const selY = btnY - (save.endlessUnlocked ? 92 : 46);
    const biomeCfg = BIOME_MAP[save.selectedBiome];
    const isCleared = Boolean(save.clearedBiomes[biomeCfg.id]);
    const clearedCount = Object.values(save.clearedBiomes).filter(Boolean).length;

    this.addButton(ctx, engine, 'biome_prev', { x: 18, y: selY, w: 38, h: 38 }, '◀', {
      fontSize: 13,
      stroke: biomeCfg.borderColor,
    });
    const centerRect: Rect = { x: 62, y: selY, w: width - 124, h: 38 };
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
    ctx.font = 'bold 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      `[${biomeCfg.elementTag}] ${biomeCfg.name}${isCleared ? ' ✓已破' : ''}`,
      centerRect.x + centerRect.w / 2,
      centerRect.y + 13,
    );
    ctx.fillStyle = 'rgba(229, 212, 178, 0.72)';
    ctx.font = '10px "PingFang SC", sans-serif';
    ctx.fillText(
      `推荐:${biomeCfg.recommendRealm} · 收益${biomeCfg.rewardMult.toFixed(2).replace(/0$/, '')}x (${clearedCount}/5境)`,
      centerRect.x + centerRect.w / 2,
      centerRect.y + 28,
    );
    this.addButton(ctx, engine, 'biome_next', { x: width - 56, y: selY, w: 38, h: 38 }, '▶', {
      fontSize: 13,
      stroke: biomeCfg.borderColor,
    });

    if (save.endlessUnlocked) {
      this.addButton(
        ctx,
        engine,
        'start_endless',
        { x: (width - 170) / 2, y: btnY - 48, w: 170, h: 38 },
        '无尽渡劫挑战',
        {
          fontSize: 13,
          fill: 'rgba(60, 34, 72, 0.92)',
          stroke: '#eb6ad2',
          textColor: '#f6d8ff',
        },
      );
    }

    const gap = 8;
    const bw = (width - 36 - gap * 3) / 4;
    const codexCount = getCodexCount(save);
    this.addButton(ctx, engine, 'open_forge', { x: 18, y: btnY, w: bw, h: 48 }, '炼器坊', {
      fontSize: 13,
      subLabel: `玄铁 ${save.materials.iron}`,
      fill: 'rgba(48, 34, 20, 0.94)',
      stroke: '#ffd463',
      textColor: '#ffd463',
    });
    this.addButton(
      ctx,
      engine,
      'open_codex',
      { x: 18 + (bw + gap), y: btnY, w: bw, h: 48 },
      '仙器图鉴',
      {
        fontSize: 13,
        subLabel: `${codexCount}/15`,
      },
    );
    this.addButton(
      ctx,
      engine,
      'open_meta',
      { x: 18 + (bw + gap) * 2, y: btnY, w: bw, h: 48 },
      '灵根修炼',
      {
        fontSize: 13,
        subLabel: `${save.spiritStones} 灵石`,
      },
    );
    this.addButton(
      ctx,
      engine,
      'open_rank',
      { x: 18 + (bw + gap) * 3, y: btnY, w: bw, h: 48 },
      '战力榜',
      {
        fontSize: 13,
        subLabel: `双榜`,
      },
    );
  }

  private drawGameplayHud(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { width, height, safeTop, safeBottom, capsuleLeft, capsuleBottom } = engine.viewport;
    const p = engine.player;
    const biomeCfg = BIOME_MAP[engine.activeBiome];

    // Left: HP pips + shield
    let hx = 18;
    const hy = safeTop + 16;
    for (let i = 0; i < p.maxHp; i++) {
      ctx.fillStyle = i < p.hp ? '#e05347' : 'rgba(255, 255, 255, 0.14)';
      ctx.strokeStyle = 'rgba(255, 212, 99, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(hx + i * 18, hy, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (p.shield > 0) {
      ctx.fillStyle = '#f5be49';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`金钟x${p.shield}`, hx + p.maxHp * 18 + 4, hy + 4);
    }

    // Left row 2: Biome, Wave & Score
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e8dcc2';
    ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      `${biomeCfg.shortName} · 第${engine.waveNumber}波  ·  分 ${engine.score}`,
      18,
      safeTop + 38,
    );

    // XP Bar across top edge (kept left of WeChat capsule!)
    const barW = Math.max(120, capsuleLeft - 28);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(18, safeTop + 46, barW, 4);
    ctx.fillStyle = engine.pendingLevelUps > 0 ? '#ffd463' : '#59d2b0';
    ctx.fillRect(18, safeTop + 46, barW * Math.min(1, p.xp / Math.max(1, p.xpToNext)), 4);

    // Left row 3+: Evolution Stage tag + Sprint status
    const stageCfg = engine.getEvolutionConfig();
    const nextEvoLv = engine.getNextEvolutionLevel();
    const stageSub = nextEvoLv ? `Lv.${nextEvoLv}引劫` : '已臻圆满';
    let hudExtraY = safeTop + 62;
    ctx.fillStyle = stageCfg.accentColor;
    ctx.font = 'bold 11px "PingFang SC", sans-serif';
    ctx.fillText(`${stageCfg.tag}·${stageCfg.name} · ${stageSub}`, 18, hudExtraY);

    if (engine.playerInSpring && engine.phase === 'PLAYING') {
      hudExtraY += 14;
      ctx.fillStyle = '#6ce6c1';
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.fillText('聚灵泉眼 · 聚气 +45%', 18, hudExtraY);
    }

    // Active Tribulation non-blocking banner (center top, below capsule / XP bar)
    if (engine.tribulation.active && engine.phase === 'PLAYING') {
      const t = engine.tribulation;
      const targetCfg = EVOLUTION_MAP[t.targetStage];
      const bannerW = Math.min(254, width - 36);
      const bannerX = (width - bannerW) / 2;
      const bannerY = Math.max(safeTop + 76, capsuleBottom + 8);
      drawRoundRect(
        ctx,
        { x: bannerX, y: bannerY, w: bannerW, h: 36 },
        10,
        'rgba(32, 20, 12, 0.9)',
        '#ffd463',
        1.5,
      );
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd463';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(
        `⚡ ${targetCfg.tribulationTitle} · 满蓄破劫 (${Math.max(0, t.timerSec).toFixed(1)}s)`,
        width / 2,
        bannerY + 13,
      );
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(bannerX + 12, bannerY + 24, bannerW - 24, 4);
      ctx.fillStyle = targetCfg.accentColor;
      ctx.fillRect(
        bannerX + 12,
        bannerY + 24,
        (bannerW - 24) * Math.max(0, Math.min(1, t.timerSec / Math.max(1, t.maxTimerSec))),
        4,
      );
    } else if (engine.ascensionBannerTimer > 0 && engine.phase === 'PLAYING') {
      const alpha = Math.min(1, engine.ascensionBannerTimer);
      ctx.save();
      ctx.globalAlpha = alpha;
      const bw = Math.min(274, width - 32);
      const bx = (width - bw) / 2;
      const by = Math.max(safeTop + 76, capsuleBottom + 8);
      drawRoundRect(ctx, { x: bx, y: by, w: bw, h: 38 }, 10, 'rgba(18, 22, 30, 0.92)', '#ffd463', 1.4);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd463';
      ctx.font = 'bold 13px serif';
      ctx.fillText(engine.ascensionBannerTitle, width / 2, by + 13);
      ctx.fillStyle = '#9ef5dd';
      ctx.font = '10px "PingFang SC", sans-serif';
      ctx.fillText(engine.ascensionBannerSub, width / 2, by + 28);
      ctx.restore();
    }

    // Pause button placed safely below WeChat capsule
    const pauseY = Math.max(safeTop + 8, capsuleBottom + 4);
    const pauseX = width - 60;
    if (engine.phase === 'PLAYING') {
      this.addButton(ctx, engine, 'pause', { x: pauseX, y: pauseY, w: 44, h: 36 }, '停', {
        fontSize: 13,
      });

      // Zero-interrupt banked level-up badge (player can tap any time or auto-opens between waves)
      if (engine.pendingLevelUps > 0) {
        this.addButton(
          ctx,
          engine,
          'open_skill_draft',
          { x: width - 120, y: height - safeBottom - 68, w: 104, h: 46 },
          `悟道 +${engine.pendingLevelUps}`,
          {
            fontSize: 13,
            subLabel: '点选功法·波间自弹',
            fill: 'rgba(68, 46, 15, 0.94)',
            stroke: '#ffd463',
            textColor: '#ffd463',
          },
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
      ctx.font = 'bold 18px serif';
      ctx.fillText(engine.waveBannerText, width / 2, safeTop + 92);
      ctx.restore();
    }
  }

  private drawSkillDraft(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const draft = engine.skillDraft;
    if (!draft) return;
    const { width, height } = engine.viewport;

    ctx.fillStyle = 'rgba(8, 8, 12, 0.8)';
    ctx.fillRect(0, 0, width, height);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd463';
    ctx.font = 'bold 22px serif';
    ctx.fillText(`境界突破 · Lv.${draft.fromLevel}`, width / 2, height * 0.16);

    ctx.fillStyle = 'rgba(235, 223, 196, 0.78)';
    ctx.font = '13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('择一门功法精进（可叠加至三重）', width / 2, height * 0.21);

    const cardW = Math.min(336, width - 40);
    const cardX = (width - cardW) / 2;
    const cardH = 86;
    const startY = height * 0.26;

    draft.choices.forEach((skillId, idx) => {
      const def = SKILL_MAP[skillId];
      const nextRank = (engine.skillRanks[skillId] || 0) + 1;
      const rect: Rect = {
        x: cardX,
        y: startY + idx * (cardH + 14),
        w: cardW,
        h: cardH,
      };
      const isPressed = engine.getPressedButtonId() === `pick_skill_${idx}`;
      const drawRect = isPressed
        ? { x: rect.x + 2, y: rect.y + 2, w: rect.w - 4, h: rect.h - 4 }
        : rect;

      this.hitboxes.push({ id: `pick_skill_${idx}`, rect });
      drawRoundRect(ctx, drawRect, 12, '#1c1916', def.accent, 2);

      const skillAtlas = this.sprites?.getAtlas('skills_meta');
      const textX = skillAtlas ? drawRect.x + 74 : drawRect.x + 16;
      if (skillAtlas) {
        drawRoundRect(
          ctx,
          { x: drawRect.x + 12, y: drawRect.y + 17, w: 52, h: 52 },
          10,
          'rgba(12, 13, 18, 0.9)',
          def.accent,
          1.2,
        );
        drawAtlasIcon(ctx, skillAtlas, SKILL_INDEX[skillId], drawRect.x + 38, drawRect.y + 43, 42);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = def.accent;
      ctx.font = 'bold 16px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(`${def.name}  [第${nextRank}重]`, textX, drawRect.y + 28);

      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.font = '11px "PingFang SC", sans-serif';
      ctx.fillText(def.tag, drawRect.x + drawRect.w - 14, drawRect.y + 28);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#ebe1cc';
      ctx.font = '12px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(def.describe(nextRank), textX, drawRect.y + 57);
    });

    if (!draft.rerolled) {
      this.addButton(
        ctx,
        engine,
        'reroll_skill',
        { x: (width - 210) / 2, y: startY + 3 * (cardH + 14) + 8, w: 210, h: 46 },
        '观影重随功法',
        {
          fill: 'rgba(65, 45, 20, 0.94)',
          stroke: '#ffd463',
          textColor: '#ffd463',
          fontSize: 14,
        },
      );
    }
  }

  private drawPauseModal(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { width, height } = engine.viewport;
    ctx.fillStyle = 'rgba(8, 8, 12, 0.78)';
    ctx.fillRect(0, 0, width, height);

    const box: Rect = { x: (width - 270) / 2, y: height * 0.28, w: 270, h: 255 };
    drawRoundRect(ctx, box, 14, '#1a1815', '#d8b366', 2);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2e6cf';
    ctx.font = 'bold 20px serif';
    ctx.fillText('暂息调息', width / 2, box.y + 38);

    this.addButton(
      ctx,
      engine,
      'resume',
      { x: box.x + 28, y: box.y + 68, w: box.w - 56, h: 46 },
      '继续破阵',
      { fill: '#314536', stroke: '#6ce6c1' },
    );
    this.addButton(
      ctx,
      engine,
      'restart',
      { x: box.x + 28, y: box.y + 128, w: box.w - 56, h: 46 },
      '重开本局',
    );
    this.addButton(
      ctx,
      engine,
      'back_title',
      { x: box.x + 28, y: box.y + 188, w: box.w - 56, h: 46 },
      '返回山门',
    );
  }

  private drawReviveModal(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { width, height } = engine.viewport;
    ctx.fillStyle = 'rgba(8, 8, 12, 0.82)';
    ctx.fillRect(0, 0, width, height);

    const box: Rect = { x: (width - 290) / 2, y: height * 0.27, w: 290, h: 250 };
    drawRoundRect(ctx, box, 14, '#1d1715', '#ffd463', 2);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff7b5c';
    ctx.font = 'bold 22px serif';
    ctx.fillText('灵力枯竭', width / 2, box.y + 42);

    ctx.fillStyle = '#e8dcc2';
    ctx.font = '14px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(`已坚持至第 ${engine.waveNumber} 波 · 当前 ${engine.score} 分`, width / 2, box.y + 78);
    ctx.fillStyle = 'rgba(232, 220, 194, 0.72)';
    ctx.font = '12px "PingFang SC", sans-serif';
    ctx.fillText('观影续命可清屏并获 2 秒金身再战', width / 2, box.y + 104);

    this.addButton(
      ctx,
      engine,
      'revive_ad',
      { x: box.x + 26, y: box.y + 130, w: box.w - 52, h: 48 },
      '观影续命（限 1 次）',
      { fill: '#4b3719', stroke: '#ffd463', textColor: '#ffd463' },
    );
    this.addButton(
      ctx,
      engine,
      'revive_skip',
      { x: box.x + 26, y: box.y + 190, w: box.w - 52, h: 42 },
      '直接结算',
      { fontSize: 13, stroke: 'rgba(255,255,255,0.2)' },
    );
  }

  private drawResultScreen(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const s = engine.runSummary;
    if (!s) return;
    const { width, height, safeTop, safeBottom } = engine.viewport;

    ctx.fillStyle = 'rgba(10, 10, 14, 0.9)';
    ctx.fillRect(0, 0, width, height);

    const compact = height < 640;
    const cardH = compact ? Math.min(410, height - safeTop - safeBottom - 62) : 458;
    const cardY = Math.max(safeTop + 14, Math.min(height * 0.11, (height - cardH - 58) / 2));
    const card: Rect = { x: 24, y: cardY, w: width - 48, h: cardH };
    drawRoundRect(
      ctx,
      card,
      16,
      '#191714',
      s.victory ? '#ffd463' : '#d8b366',
      2,
    );

    ctx.textAlign = 'center';
    ctx.fillStyle = s.victory ? '#ffd463' : '#f2e6cf';
    ctx.font = `bold ${compact ? 23 : 26}px serif`;
    ctx.fillText(s.victory ? '伏魔圆满!' : '历劫归来', width / 2, card.y + (compact ? 36 : 44));

    const biomeCfg = BIOME_MAP[s.biomeId];
    const peakCfg = EVOLUTION_MAP[s.peakStage ?? 1];
    ctx.fillStyle = s.firstClearBonusApplied ? '#ffd463' : 'rgba(232, 220, 194, 0.78)';
    ctx.font = '12px "PingFang SC", sans-serif';
    ctx.fillText(
      s.victory
        ? `[${biomeCfg.elementTag}] ${biomeCfg.name} · ${s.firstClearBonusApplied ? '首破重赏!' : '伏魔圆满'} · 终境:${peakCfg.name}`
        : `[${biomeCfg.elementTag}] ${biomeCfg.name} · 第${s.wave}波 · 终境:${peakCfg.name}`,
      width / 2,
      card.y + (compact ? 60 : 72),
    );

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

    const rowGap = compact ? 27 : 33;
    const rowStart = card.y + (compact ? 88 : 112);
    rows.forEach(([k, v], i) => {
      const ry = rowStart + i * rowGap;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(229, 212, 178, 0.72)';
      ctx.font = '14px "PingFang SC", sans-serif';
      ctx.fillText(k, card.x + 26, ry);

      ctx.textAlign = 'right';
      ctx.fillStyle = i >= 3 ? '#ffd463' : '#f5ebd6';
      ctx.font = 'bold 14px "PingFang SC", sans-serif';
      ctx.fillText(v, card.x + card.w - 26, ry);
    });

    const btnH = compact ? 40 : 46;
    const btnStep = btnH + 8;
    let by = rowStart + rows.length * rowGap + (compact ? 8 : 14);
    if (!s.doubled && s.stonesEarned > 0) {
      this.addButton(
        ctx,
        engine,
        'double_stones',
        { x: card.x + 22, y: by, w: card.w - 44, h: btnH },
        '观影双倍收获（灵石+锻材）',
        { fill: '#4b3719', stroke: '#ffd463', textColor: '#ffd463', fontSize: 14 },
      );
      by += btnStep;
    }

    // Instant retry button (#116)
    this.addButton(
      ctx,
      engine,
      'retry_run',
      { x: card.x + 22, y: by, w: card.w - 44, h: btnH },
      '再战一局',
      { fill: '#2c4637', stroke: '#6ce6c1', textColor: '#e8fff7' },
    );

    const thirdW = (card.w - 60) / 3;
    this.addButton(
      ctx,
      engine,
      'goto_forge',
      { x: card.x + 22, y: by + btnStep, w: thirdW, h: btnH - 2 },
      '炼器坊',
      { fontSize: 13, stroke: '#ffd463', textColor: '#ffd463' },
    );
    this.addButton(
      ctx,
      engine,
      'goto_meta',
      { x: card.x + 30 + thirdW, y: by + btnStep, w: thirdW, h: btnH - 2 },
      '灵根修炼',
      { fontSize: 13 },
    );
    this.addButton(
      ctx,
      engine,
      'share_result',
      { x: card.x + 38 + thirdW * 2, y: by + btnStep, w: thirdW, h: btnH - 2 },
      '炫耀战绩',
      { fontSize: 13 },
    );

    this.addButton(
      ctx,
      engine,
      'back_title',
      { x: (width - 140) / 2, y: Math.min(height - safeBottom - 44, card.y + card.h + 12), w: 140, h: 40 },
      '返回山门',
      { fontSize: 13 },
    );
  }

  private drawMetaShop(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { width, height, safeTop, safeBottom } = engine.viewport;
    const save = engine.saveManager.getData();

    ctx.fillStyle = '#111013';
    ctx.fillRect(0, 0, width, height);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd463';
    ctx.font = 'bold 22px serif';
    ctx.fillText('灵根修炼', 22, safeTop + 32);

    ctx.fillStyle = '#e8dcc2';
    ctx.font = '14px "PingFang SC", sans-serif';
    ctx.fillText(`可用灵石：${save.spiritStones}`, 22, safeTop + 54);

    const startY = safeTop + 72;
    const footerSpace = safeBottom + 64;
    const availH = Math.max(300, height - startY - footerSpace);
    const gap = 8;
    const rowH = Math.min(68, Math.floor((availH - gap * (META_UPGRADES.length - 1)) / META_UPGRADES.length));
    const rowW = width - 40;

    META_UPGRADES.forEach((def, idx) => {
      const lv = save.metaLevels[def.id] || 0;
      const maxed = lv >= def.maxLevel;
      const cost = getMetaUpgradeCost(def, lv);
      const canBuy = !maxed && save.spiritStones >= cost;
      const y = startY + idx * (rowH + gap);

      drawRoundRect(
        ctx,
        { x: 20, y, w: rowW, h: rowH },
        10,
        '#1b1916',
        canBuy ? 'rgba(255, 212, 99, 0.55)' : 'rgba(255, 255, 255, 0.14)',
      );

      const metaAtlas = this.sprites?.getAtlas('skills_meta');
      const textX = metaAtlas ? 72 : 32;
      if (metaAtlas) {
        const iconSz = Math.min(40, rowH - 10);
        drawAtlasIcon(ctx, metaAtlas, META_INDEX[def.id], 46, y + rowH / 2, iconSz);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = '#f2e6cf';
      ctx.font = 'bold 14px "PingFang SC", sans-serif';
      ctx.fillText(`${def.name} (${lv}/${def.maxLevel})`, textX, y + Math.round(rowH * 0.34));

      ctx.fillStyle = 'rgba(229, 212, 178, 0.72)';
      ctx.font = '10.5px "PingFang SC", sans-serif';
      ctx.fillText(`${def.subtitle} · ${def.effectText(lv)}`, textX, y + Math.round(rowH * 0.7));

      const btnH = Math.min(40, rowH - 12);
      this.addButton(
        ctx,
        engine,
        `buy_meta_${def.id}`,
        { x: width - 116, y: y + Math.round((rowH - btnH) / 2), w: 84, h: btnH },
        maxed ? '已圆满' : `${cost}灵石`,
        {
          fontSize: 12,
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
      { x: (width - 160) / 2, y: height - safeBottom - 50, w: 160, h: 42 },
      '返回山门',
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
    ctx.font = 'bold 21px serif';
    ctx.fillText('宗门排行榜', 22, safeTop + 30);

    // Power summary card
    const summaryY = safeTop + 44;
    drawRoundRect(
      ctx,
      { x: 22, y: summaryY, w: width - 44, h: 64 },
      12,
      '#1a1815',
      powerInfo.realm.color,
      1.4,
    );
    ctx.textAlign = 'left';
    ctx.fillStyle = powerInfo.realm.color;
    ctx.font = 'bold 16px "PingFang SC", sans-serif';
    ctx.fillText(`综合战力 ${powerInfo.totalPower} · ${powerInfo.realm.name}`, 36, summaryY + 24);

    ctx.fillStyle = 'rgba(229, 212, 178, 0.74)';
    ctx.font = '11px "PingFang SC", sans-serif';
    ctx.fillText(
      `法宝+${powerInfo.equipPower}  图鉴+${powerInfo.codexPower}  灵根+${powerInfo.metaPower}  战绩+${powerInfo.recordPower}`,
      36,
      summaryY + 46,
    );

    // Dual tabs: 战力榜 | 破煞榜
    const tabY = summaryY + 72;
    const tabW = (width - 54) / 2;
    this.addButton(
      ctx,
      engine,
      'rank_tab_power',
      { x: 22, y: tabY, w: tabW, h: 36 },
      '道行战力榜',
      {
        fontSize: 13,
        fill: engine.leaderboardTab === 'power' ? '#3a2b18' : '#181614',
        stroke: engine.leaderboardTab === 'power' ? '#ffd463' : 'rgba(255,255,255,0.16)',
        textColor: engine.leaderboardTab === 'power' ? '#ffd463' : '#b7b3a8',
      },
    );
    this.addButton(
      ctx,
      engine,
      'rank_tab_score',
      { x: 32 + tabW, y: tabY, w: tabW, h: 36 },
      '破煞积分榜',
      {
        fontSize: 13,
        fill: engine.leaderboardTab === 'score' ? '#243a33' : '#181614',
        stroke: engine.leaderboardTab === 'score' ? '#6ce6c1' : 'rgba(255,255,255,0.16)',
        textColor: engine.leaderboardTab === 'score' ? '#6ce6c1' : '#b7b3a8',
      },
    );

    const cardTop = tabY + 44;
    const footerY = height - safeBottom - 48;
    const cardRect: Rect = {
      x: 22,
      y: cardTop,
      w: width - 44,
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
      { x: (width - 160) / 2, y: footerY, w: 160, h: 42 },
      '返回山门',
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
    const maxRows = Math.min(entries.length, Math.floor((cardRect.h - 36) / 34));
    // Keep player's slice visible if near bottom
    let startIdx = 0;
    if (playerIdx >= maxRows) {
      startIdx = Math.min(entries.length - maxRows, playerIdx - Math.floor(maxRows / 2));
    }

    const rowH = 32;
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
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      ctx.fillText(`#${rankIdx + 1}`, cardRect.x + 20, ry + 16);

      ctx.fillStyle = item.isPlayer ? '#ffd463' : '#efe5d0';
      ctx.font = item.isPlayer ? 'bold 13px "PingFang SC", sans-serif' : '13px "PingFang SC", sans-serif';
      ctx.fillText(`${item.name} · ${item.title}`, cardRect.x + 56, ry + 16);

      ctx.textAlign = 'right';
      ctx.fillStyle = tab === 'power' ? '#ffd463' : '#6ce6c1';
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      ctx.fillText(`${item.val} ${unit}`, cardRect.x + cardRect.w - 20, ry + 16);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(229, 212, 178, 0.65)';
    ctx.font = '11px "PingFang SC", sans-serif';
    const nextAbove = playerIdx > 0 ? entries[playerIdx - 1] : null;
    const footerTip = nextAbove
      ? `距上一名「${nextAbove.name}」仅差 ${nextAbove.val - entries[playerIdx].val} ${unit}`
      : '已登顶宗门榜首！微信真机将同步好友实时排行';
    ctx.fillText(footerTip, cardRect.x + cardRect.w / 2, cardRect.y + cardRect.h - 14);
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
    const rect: Rect = { x: 30, y: height - 110, w: width - 60, h: 38 };
    drawRoundRect(ctx, rect, 18, 'rgba(20, 19, 22, 0.92)', '#ffd463');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8ecd0';
    ctx.font = '13px "PingFang SC", sans-serif';
    ctx.fillText(msg, width / 2, rect.y + rect.h / 2);
  }

  private drawDebugOverlay(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const p = engine.player;
    const pacing = engine.getWavePacing();
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.68)';
    ctx.fillRect(8, engine.viewport.height - 62, 260, 54);
    ctx.fillStyle = '#6ce6c1';
    ctx.font = '11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(
      `Phase:${engine.phase} E:${engine.enemies.length} B:${engine.bullets.length} Stg:${p.evolutionStage}`,
      14,
      engine.viewport.height - 44,
    );
    ctx.fillText(
      `Chg:${p.chargeRatio.toFixed(2)} HS:${engine.hitStopFrames} Spd:${pacing.enemySpeedMult.toFixed(2)}x Int:${pacing.spawnIntervalSec.toFixed(2)}`,
      14,
      engine.viewport.height - 26,
    );
    ctx.restore();
  }
}
