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
} from '../config/artifacts';
import type { GameEngine } from './engine';
import { canAffordCraft, getCodexCount, previewTemperOdds } from './forge';
import {
  ARTIFACT_INDEX,
  FURNACE_INDEX,
  MATERIAL_INDEX,
  drawAtlasIcon,
  type SpriteBank,
} from './sprites';
import type { Rect } from './types';

export type ButtonAddFn = (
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
) => void;

export function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  r: Rect,
  radius: number,
  fill: string,
  stroke?: string,
  lineWidth = 1.5,
): void {
  const rad = Math.min(radius, r.w / 2, r.h / 2);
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
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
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
    // Octagon Bagua disk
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
    // Stylized cultivator robe silhouette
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
    // Spirit orb with orbital arc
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

export class ForgeUiRenderer {
  private sprites: SpriteBank | null;

  constructor(sprites: SpriteBank | null = null) {
    this.sprites = sprites;
  }

  drawForgePage(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    addButton: ButtonAddFn,
  ): void {
    const { width, height, safeTop, safeBottom } = engine.viewport;
    const save = engine.saveManager.getData();
    const powerInfo = computePowerBreakdown(save);
    const compact = height < 660;

    ctx.fillStyle = '#111013';
    ctx.fillRect(0, 0, width, height);

    // Header (kept clear of top-right capsule)
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd463';
    ctx.font = 'bold 21px serif';
    ctx.fillText('炼器坊', 20, safeTop + 28);

    ctx.fillStyle = powerInfo.realm.color;
    ctx.font = 'bold 12px "PingFang SC", sans-serif';
    ctx.fillText(`道行战力 ${powerInfo.totalPower} · ${powerInfo.realm.name}`, 20, safeTop + 48);

    // Compact material bar
    const matY = safeTop + 60;
    drawRoundRect(ctx, { x: 18, y: matY, w: width - 36, h: 28 }, 8, '#1a1815', 'rgba(216,179,102,0.28)', 1);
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
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.textBaseline = 'middle';
      items.forEach((it, i) => {
        const x0 = 20 + i * colW;
        drawAtlasIcon(ctx, matAtlas, it.idx, x0 + 16, matY + 14, 17);
        ctx.textAlign = 'left';
        ctx.fillStyle = it.color;
        ctx.fillText(`${it.val}`, x0 + 27, matY + 14.5);
      });
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#efe5d0';
      ctx.font = '11px "PingFang SC", sans-serif';
      ctx.fillText(
        `灵石 ${save.spiritStones}   玄铁 ${save.materials.iron}   赤晶 ${save.materials.crystal}   内丹 ${save.materials.core}   护符 ${save.materials.charms}`,
        width / 2,
        matY + 14,
      );
    }

    // Mode tabs
    const tabY = matY + 36;
    const tabW = (width - 46) / 2;
    addButton('forge_tab_craft', { x: 18, y: tabY, w: tabW, h: 34 }, '开炉铸器', {
      fontSize: 13,
      fill: engine.forgeTab === 'craft' ? '#3a2b18' : '#1b1916',
      stroke: engine.forgeTab === 'craft' ? '#ffd463' : 'rgba(255,255,255,0.18)',
      textColor: engine.forgeTab === 'craft' ? '#ffd463' : '#b7b3a8',
    });
    addButton('forge_tab_temper', { x: 28 + tabW, y: tabY, w: tabW, h: 34 }, '淬炼强化 (+0~+9)', {
      fontSize: 13,
      fill: engine.forgeTab === 'temper' ? '#3a2b18' : '#1b1916',
      stroke: engine.forgeTab === 'temper' ? '#ffd463' : 'rgba(255,255,255,0.18)',
      textColor: engine.forgeTab === 'temper' ? '#ffd463' : '#b7b3a8',
    });

    // Center Cauldron / Outcome stage
    const stageY = tabY + 42;
    const stageH = compact ? 78 : 92;
    this.drawFurnaceStage(ctx, engine, { x: 18, y: stageY, w: width - 36, h: stageH });

    const bodyY = stageY + stageH + 10;
    const footerY = height - safeBottom - 48;

    if (engine.forgeTab === 'craft') {
      this.drawCraftBody(ctx, engine, addButton, bodyY, footerY - 10);
    } else {
      this.drawTemperBody(ctx, engine, addButton, bodyY, footerY - 10);
    }

    // Footer nav
    const fw = (width - 46) / 2;
    addButton('close_subpage', { x: 18, y: footerY, w: fw, h: 40 }, '返回山门', { fontSize: 13 });
    addButton('goto_codex', { x: 28 + fw, y: footerY, w: fw, h: 40 }, `仙器图鉴 (${getCodexCount(save)}/15)`, {
      fontSize: 13,
      stroke: '#6ce6c1',
      textColor: '#d7fff2',
    });
  }

  private drawFurnaceStage(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    box: Rect,
  ): void {
    const anim = engine.forgeAnim;
    const outcome = anim.lastOutcome;
    const borderColor = anim.active
      ? '#ff964f'
      : outcome?.status === 'great'
        ? '#ffd463'
        : outcome?.status === 'success'
          ? '#6ce6c1'
          : outcome
            ? '#ff6e54'
            : 'rgba(216,179,102,0.35)';

    drawRoundRect(ctx, box, 12, '#181614', borderColor, 1.6);

    // Left cauldron graphic
    const shakeX = anim.active ? Math.sin(anim.elapsed * 65) * 4 : 0;
    const shakeY = anim.active ? Math.cos(anim.elapsed * 82) * 2.5 : 0;
    const cx = box.x + 48 + shakeX;
    const cy = box.y + box.h / 2 + 4 + shakeY;

    const furnaceAtlas = this.sprites?.getAtlas('forge_furnaces');
    if (furnaceAtlas) {
      const fIdx = FURNACE_INDEX[engine.forgeFurnace];
      const pulseScale = anim.active ? 1 + Math.sin(anim.elapsed * 30) * 0.06 : 1;
      drawAtlasIcon(ctx, furnaceAtlas, fIdx, cx, cy - 3, 66 * pulseScale, {
        alpha: outcome && (outcome.status === 'fail_craft' || outcome.status === 'fail_downgrade') ? 0.65 : 1,
      });
    } else {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = anim.active ? '#462619' : '#2b241d';
      ctx.strokeStyle = anim.active ? '#ff964f' : '#c9a65b';
      ctx.lineWidth = 2;
      // Cauldron bowl
      ctx.beginPath();
      ctx.arc(0, 2, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Legs & rim
      ctx.fillStyle = '#c9a65b';
      ctx.fillRect(-16, -20, 32, 4);
      ctx.fillRect(-14, 21, 5, 6);
      ctx.fillRect(9, 21, 5, 6);
      // Flame core
      ctx.fillStyle = anim.active
        ? '#ffd463'
        : outcome?.status === 'fail_craft' || outcome?.status === 'fail_downgrade'
          ? '#6b6560'
          : '#ff7b5c';
      ctx.beginPath();
      ctx.arc(0, 3, anim.active ? 10 + Math.sin(anim.elapsed * 30) * 3 : 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Right status / outcome text
    const textX = box.x + 90;
    const textW = box.w - 102;
    ctx.textAlign = 'left';

    if (anim.active) {
      ctx.fillStyle = '#ffd463';
      ctx.font = 'bold 15px "PingFang SC", sans-serif';
      ctx.fillText('炉火正旺 · 正在聚灵锻打...', textX, box.y + box.h / 2 - 10);

      const prog = Math.min(1, anim.elapsed / anim.duration);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(textX, box.y + box.h / 2 + 8, textW, 7);
      ctx.fillStyle = '#ff964f';
      ctx.fillRect(textX, box.y + box.h / 2 + 8, textW * prog, 7);
      return;
    }

    if (outcome) {
      const def = outcome.artifactId ? ARTIFACT_MAP[outcome.artifactId] : null;
      ctx.fillStyle =
        outcome.status === 'great'
          ? '#ffd463'
          : outcome.status === 'success'
            ? '#6ce6c1'
            : '#ff7b5c';
      ctx.font = 'bold 14px "PingFang SC", sans-serif';
      const head =
        outcome.status === 'great'
          ? '【紫金大成】'
          : outcome.status === 'success'
            ? '【炼成出炉】'
            : '【炉火失控】';
      ctx.fillText(
        `${head} ${def ? def.name : ''}`,
        textX,
        box.y + 26,
      );

      ctx.fillStyle = '#f2e6cf';
      ctx.font = '12px "PingFang SC", sans-serif';
      ctx.fillText(outcome.message, textX, box.y + 49);

      if (outcome.powerDelta !== 0) {
        ctx.fillStyle = outcome.powerDelta > 0 ? '#ffd463' : '#ff7b5c';
        ctx.font = 'bold 12px "PingFang SC", sans-serif';
        ctx.fillText(
          `战力变化：${outcome.powerDelta > 0 ? '+' : ''}${outcome.powerDelta} (现 ${outcome.powerAfter})`,
          textX,
          box.y + 70,
        );
      }
    } else {
      ctx.fillStyle = '#e8dcc2';
      ctx.font = 'bold 14px "PingFang SC", sans-serif';
      ctx.fillText(
        engine.forgeTab === 'craft' ? '择炉投料 · 铸就本命法宝' : '淬炼法宝 · 冲刺 +9 仙器觉醒',
        textX,
        box.y + 32,
      );
      ctx.fillStyle = 'rgba(229, 212, 178, 0.72)';
      ctx.font = '12px "PingFang SC", sans-serif';
      ctx.fillText(
        engine.forgeTab === 'craft'
          ? `铸器器韵保底：${engine.saveManager.getData().craftPity}/100（满百必成）`
          : `淬炼器韵保底：${engine.saveManager.getData().temperPity}/100（+4起防跌用护炉符）`,
        textX,
        box.y + 58,
      );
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

    // Slot pills
    const slots: ArtifactSlot[] = ['disk', 'robe', 'orb'];
    const pillW = (width - 52) / 3;
    slots.forEach((slot, idx) => {
      const selected = engine.forgeSlot === slot;
      addButton(
        `forge_slot_${slot}`,
        { x: 18 + idx * (pillW + 8), y: topY, w: pillW, h: 32 },
        `铸${SLOT_LABELS[slot]}`,
        {
          fontSize: 13,
          fill: selected ? '#2a3d34' : '#1b1916',
          stroke: selected ? '#6ce6c1' : 'rgba(255,255,255,0.16)',
          textColor: selected ? '#d7fff2' : '#b7b3a8',
        },
      );
    });

    // 3 Furnace Recipe cards
    const cardTop = topY + 40;
    const availH = Math.max(170, bottomY - cardTop - 56);
    const gap = 8;
    const cardH = Math.min(68, Math.floor((availH - gap * 2) / 3));

    FURNACE_RECIPES.forEach((rec, idx) => {
      const y = cardTop + idx * (cardH + gap);
      const selected = engine.forgeFurnace === rec.id;
      const affordable = canAffordCraft(save, rec);
      const rect: Rect = { x: 18, y, w: width - 36, h: cardH };

      addButton(
        `forge_furnace_${rec.id}`,
        rect,
        '',
        {
          fill: selected ? '#262119' : '#181614',
          stroke: selected ? rec.accent : 'rgba(255,255,255,0.15)',
        },
      );

      const fAtlas = this.sprites?.getAtlas('forge_furnaces');
      const textX = fAtlas ? rect.x + 52 : rect.x + 14;
      if (fAtlas) {
        drawAtlasIcon(ctx, fAtlas, FURNACE_INDEX[rec.id], rect.x + 28, rect.y + cardH / 2, 36);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = rec.accent;
      ctx.font = 'bold 14px "PingFang SC", sans-serif';
      ctx.fillText(
        `${rec.name}${save.craftPity >= 100 ? ' [保底必成]' : ''}`,
        textX,
        rect.y + Math.round(cardH * 0.34),
      );

      ctx.fillStyle = 'rgba(235, 224, 198, 0.78)';
      ctx.font = '11px "PingFang SC", sans-serif';
      ctx.fillText(rec.subtitle, textX, rect.y + Math.round(cardH * 0.7));

      const costParts = [`${rec.stoneCost}石`, `${rec.ironCost}铁`];
      if (rec.crystalCost > 0) costParts.push(`${rec.crystalCost}晶`);
      if (rec.coreCost > 0) costParts.push(`${rec.coreCost}丹`);
      ctx.textAlign = 'right';
      ctx.fillStyle = affordable ? '#ffd463' : '#ff7b5c';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText(costParts.join(' '), rect.x + rect.w - 14, rect.y + Math.round(cardH * 0.5));
    });

    const selectedRecipe = FURNACE_RECIPES.find((f) => f.id === engine.forgeFurnace) || FURNACE_RECIPES[0];
    const canForge = canAffordCraft(save, selectedRecipe);
    const btnY = Math.min(bottomY - 46, cardTop + 3 * (cardH + gap) + 4);
    addButton(
      'forge_do_craft',
      { x: 18, y: btnY, w: width - 36, h: 46 },
      engine.forgeAnim.active
        ? '开炉中...（点按跳过）'
        : canForge
          ? `一键开炉 · ${selectedRecipe.name}`
          : '材料或灵石不足（闯关可自动获取）',
      {
        fontSize: 15,
        fill: canForge ? '#4b3719' : '#252220',
        stroke: canForge ? '#ffd463' : 'rgba(255,255,255,0.2)',
        textColor: canForge ? '#ffd463' : '#9c927d',
      },
    );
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

    // Owned selector strip (show up to 4 top owned items prioritizing equipped)
    const ownedList = Object.values(save.ownedArtifacts).sort((a, b) => {
      const aEq = Object.values(save.equipped).includes(a.id) ? 1 : 0;
      const bEq = Object.values(save.equipped).includes(b.id) ? 1 : 0;
      if (aEq !== bEq) return bEq - aEq;
      return getArtifactPower(b) - getArtifactPower(a);
    });

    const visibleOwned = ownedList.slice(0, 4);
    const chipW = (width - 36 - 6 * Math.max(0, visibleOwned.length - 1)) / Math.max(1, visibleOwned.length);
    visibleOwned.forEach((item, idx) => {
      const def = ARTIFACT_MAP[item.id];
      const selected = engine.temperTargetId === item.id;
      const equipped = save.equipped[def.slot] === item.id;
      addButton(
        `temper_select_${item.id}`,
        { x: 18 + idx * (chipW + 6), y: topY, w: chipW, h: 36 },
        `${def.name.slice(0, 4)}+${item.level}`,
        {
          fontSize: 11,
          subLabel: equipped ? '穿戴中' : RARITY_META[def.rarity].label,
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

    // Selected artifact card
    const cardY = topY + 44;
    const cardH = 66;
    drawRoundRect(
      ctx,
      { x: 18, y: cardY, w: width - 36, h: cardH },
      10,
      '#1a1815',
      RARITY_META[def.rarity].color,
      1.5,
    );
    drawArtifactIcon(ctx, def, 48, cardY + cardH / 2, 34, true, this.sprites);

    ctx.textAlign = 'left';
    ctx.fillStyle = RARITY_META[def.rarity].color;
    ctx.font = 'bold 14px "PingFang SC", sans-serif';
    ctx.fillText(
      `${def.name} +${target.level}  (${SLOT_LABELS[def.slot]} · 战力 ${getArtifactPower(target)})`,
      74,
      cardY + 23,
    );

    ctx.fillStyle = '#efe5d0';
    ctx.font = '11px "PingFang SC", sans-serif';
    const affixLabel = target.affix
      ? `觉醒「${AWAKENED_AFFIXES[target.affix].name}」${AWAKENED_AFFIXES[target.affix].desc}`
      : def.traitText;
    ctx.fillText(affixLabel, 74, cardY + 46);

    if (!isEquipped) {
      addButton(
        'forge_equip_selected',
        { x: width - 78, y: cardY + 17, w: 54, h: 32 },
        '穿戴',
        { fontSize: 12, fill: '#2a3d34', stroke: '#6ce6c1' },
      );
    }

    // Additives row
    const addY = cardY + cardH + 8;
    const addW = (width - 48) / 3;
    const hasCrystal = save.materials.crystal > 0;
    const hasCore = save.materials.core > 0;
    const hasCharm = save.materials.charms > 0;

    addButton(
      'temper_toggle_crystal',
      { x: 18, y: addY, w: addW, h: 38 },
      `赤晶 (${save.materials.crystal})`,
      {
        fontSize: 11,
        subLabel: '+16%成 +8%大成',
        fill: engine.temperUseCrystal && hasCrystal ? '#3d2420' : '#181614',
        stroke: engine.temperUseCrystal && hasCrystal ? '#ff7b5c' : 'rgba(255,255,255,0.16)',
      },
    );
    addButton(
      'temper_toggle_core',
      { x: 24 + addW, y: addY, w: addW, h: 38 },
      `内丹 (${save.materials.core})`,
      {
        fontSize: 11,
        subLabel: '+22%大成 觉醒',
        fill: engine.temperUseCore && hasCore ? '#35203d' : '#181614',
        stroke: engine.temperUseCore && hasCore ? '#c28bff' : 'rgba(255,255,255,0.16)',
      },
    );
    if (hasCharm) {
      addButton(
        'temper_toggle_charm',
        { x: 30 + addW * 2, y: addY, w: addW, h: 38 },
        `护炉符 (${save.materials.charms})`,
        {
          fontSize: 11,
          subLabel: '失败不掉级',
          fill: engine.temperUseCharm ? '#3a3019' : '#181614',
          stroke: engine.temperUseCharm ? '#ffd463' : 'rgba(255,255,255,0.16)',
        },
      );
    } else {
      addButton(
        'temper_ad_charm',
        { x: 30 + addW * 2, y: addY, w: addW, h: 38 },
        '观影领护符',
        {
          fontSize: 11,
          subLabel: '免费保级+1',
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

    const infoY = addY + 48;
    ctx.textAlign = 'center';
    ctx.fillStyle = preview.downgradeRisk ? '#ff8b6e' : '#6ce6c1';
    ctx.font = '12px "PingFang SC", sans-serif';
    if (preview.maxed) {
      ctx.fillText('已淬炼至 +9 仙器绝巅！', width / 2, infoY + 8);
    } else {
      ctx.fillText(
        `成功率 ${Math.round(preview.successRate * 100)}% · 大成(+2) ${Math.round(preview.greatRate * 100)}% · ${preview.downgradeRisk ? '失败将降1级' : '失败不掉级'}`,
        width / 2,
        infoY + 8,
      );
    }

    const btnY = Math.min(bottomY - 46, infoY + 22);
    const btnLabel = engine.forgeAnim.active
      ? '淬炼中...（点按跳过）'
      : preview.maxed
        ? '已圆满 (+9)'
        : preview.canAfford
          ? `一键淬炼 (+${target.level} → +${Math.min(MAX_TEMPER_LEVEL, target.level + 1)}) · ${preview.costStones}石 ${preview.costIron}铁`
          : `消耗不足（需 ${preview.costStones}灵石 ${preview.costIron}玄铁）`;
    addButton(
      'forge_do_temper',
      { x: 18, y: btnY, w: width - 36, h: 46 },
      btnLabel,
      {
        fontSize: 14,
        fill: preview.canAfford ? '#4b3719' : '#252220',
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
    const { width, height, safeTop, safeBottom } = engine.viewport;
    const save = engine.saveManager.getData();
    const powerInfo = computePowerBreakdown(save);
    const unlockedCount = getCodexCount(save);

    ctx.fillStyle = '#111013';
    ctx.fillRect(0, 0, width, height);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd463';
    ctx.font = 'bold 21px serif';
    ctx.fillText(`仙器图鉴 (${unlockedCount}/15)`, 20, safeTop + 28);

    ctx.fillStyle = '#6ce6c1';
    ctx.font = '12px "PingFang SC", sans-serif';
    ctx.fillText(`图鉴永久加成：战力 +${powerInfo.codexPower}`, 20, safeTop + 48);

    // Milestones strip (3 / 6 / 10 / 15)
    const msY = safeTop + 58;
    const msW = (width - 36 - 18) / 4;
    CODEX_MILESTONES.forEach((ms, idx) => {
      const claimed = save.claimedMilestones.includes(ms.target);
      const ready = !claimed && unlockedCount >= ms.target;
      addButton(
        `codex_claim_${ms.target}`,
        { x: 18 + idx * (msW + 6), y: msY, w: msW, h: 36 },
        `${ms.target}件图鉴`,
        {
          fontSize: 11,
          subLabel: claimed ? '已领奖' : ready ? '点此领奖!' : `+${ms.powerBonus}战力`,
          fill: ready ? '#4b3719' : claimed ? '#233229' : '#181614',
          stroke: ready ? '#ffd463' : claimed ? '#59d2b0' : 'rgba(255,255,255,0.16)',
          textColor: ready ? '#ffd463' : claimed ? '#6ce6c1' : '#9c927d',
        },
      );
    });

    // Filter tabs
    const filterY = msY + 44;
    const filters: { id: 'all' | ArtifactSlot; label: string }[] = [
      { id: 'all', label: '全部' },
      { id: 'disk', label: '阵盘' },
      { id: 'robe', label: '道袍' },
      { id: 'orb', label: '灵珠' },
    ];
    const fw = (width - 36 - 18) / 4;
    filters.forEach((f, idx) => {
      const active = engine.codexFilter === f.id;
      addButton(
        `codex_filter_${f.id}`,
        { x: 18 + idx * (fw + 6), y: filterY, w: fw, h: 30 },
        f.label,
        {
          fontSize: 12,
          fill: active ? '#2b2419' : '#181614',
          stroke: active ? '#ffd463' : 'rgba(255,255,255,0.14)',
          textColor: active ? '#ffd463' : '#b7b3a8',
        },
      );
    });

    const list =
      engine.codexFilter === 'all'
        ? ARTIFACT_DEFS
        : ARTIFACT_DEFS.filter((d) => d.slot === engine.codexFilter);

    const gridTop = filterY + 38;
    const footerY = height - safeBottom - 46;
    const inspectorH = 104;
    const gridMaxH = Math.max(120, footerY - inspectorH - 16 - gridTop);

    const cols = 5;
    const rows = Math.ceil(list.length / cols);
    const cellGap = 6;
    const cellW = Math.floor((width - 36 - cellGap * (cols - 1)) / cols);
    const cellH = Math.min(62, Math.floor((gridMaxH - cellGap * Math.max(0, rows - 1)) / Math.max(1, rows)));

    list.forEach((def, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = 18 + col * (cellW + cellGap);
      const y = gridTop + row * (cellH + cellGap);
      const unlocked = Boolean(save.codexUnlocked[def.id]);
      const owned = save.ownedArtifacts[def.id];
      const equipped = save.equipped[def.slot] === def.id;
      const selected = engine.codexSelectedId === def.id;

      addButton(
        `codex_pick_${def.id}`,
        { x, y, w: cellW, h: cellH },
        '',
        {
          fill: selected ? '#2a2218' : '#181614',
          stroke: selected
            ? '#ffffff'
            : unlocked
              ? RARITY_META[def.rarity].color
              : 'rgba(255,255,255,0.12)',
        },
      );

      drawArtifactIcon(ctx, def, x + cellW / 2, y + cellH * 0.4, Math.min(cellW, cellH) * 0.56, unlocked, this.sprites);

      ctx.textAlign = 'center';
      ctx.fillStyle = unlocked ? '#f2e6cf' : 'rgba(255,255,255,0.35)';
      ctx.font = '10px "PingFang SC", sans-serif';
      const label = unlocked ? def.name.slice(0, 4) : '???';
      ctx.fillText(label, x + cellW / 2, y + cellH - 10);

      if (owned) {
        ctx.textAlign = 'right';
        ctx.fillStyle = equipped ? '#6ce6c1' : '#ffd463';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(equipped ? '装' : `+${owned.level}`, x + cellW - 4, y + 11);
      }
    });

    // Bottom Inspector Card
    const inspY = gridTop + rows * (cellH + cellGap) + 6;
    const selDef = (engine.codexSelectedId && ARTIFACT_MAP[engine.codexSelectedId]) || ARTIFACT_DEFS[0];
    const selUnlocked = Boolean(save.codexUnlocked[selDef.id]);
    const selOwned = save.ownedArtifacts[selDef.id];
    const selEquipped = save.equipped[selDef.slot] === selDef.id;
    const inspRect: Rect = { x: 18, y: inspY, w: width - 36, h: Math.min(inspectorH, footerY - inspY - 8) };

    drawRoundRect(ctx, inspRect, 12, '#1a1815', selUnlocked ? RARITY_META[selDef.rarity].color : 'rgba(255,255,255,0.16)', 1.5);
    drawArtifactIcon(ctx, selDef, inspRect.x + 34, inspRect.y + inspRect.h / 2, 38, selUnlocked, this.sprites);

    ctx.textAlign = 'left';
    ctx.fillStyle = selUnlocked ? RARITY_META[selDef.rarity].color : '#9c927d';
    ctx.font = 'bold 14px "PingFang SC", sans-serif';
    ctx.fillText(
      selUnlocked
        ? `[${RARITY_META[selDef.rarity].label}] ${selDef.name}${selOwned ? ` +${selOwned.level}` : ''}`
        : `[${RARITY_META[selDef.rarity].label}] 未收录${SLOT_LABELS[selDef.slot]}`,
      inspRect.x + 64,
      inspRect.y + 22,
    );

    ctx.fillStyle = '#e8dcc2';
    ctx.font = '11px "PingFang SC", sans-serif';
    ctx.fillText(selUnlocked ? selDef.traitText : selDef.lore, inspRect.x + 64, inspRect.y + 44);

    ctx.fillStyle = 'rgba(229, 212, 178, 0.65)';
    ctx.font = '11px "PingFang SC", sans-serif';
    ctx.fillText(
      selUnlocked
        ? `图鉴加成: 战力+${selDef.codexPower}${selOwned?.affix ? ` · 觉醒「${AWAKENED_AFFIXES[selOwned.affix].name}」` : ''}`
        : '前往「炼器坊」开炉铸器即可收录',
      inspRect.x + 64,
      inspRect.y + 66,
    );

    if (selOwned && inspRect.h >= 86) {
      if (!selEquipped) {
        addButton(
          'codex_equip',
          { x: inspRect.x + inspRect.w - 134, y: inspRect.y + inspRect.h - 34, w: 58, h: 28 },
          '穿戴',
          { fontSize: 11, fill: '#2a3d34', stroke: '#6ce6c1' },
        );
      }
      addButton(
        'codex_goto_temper',
        { x: inspRect.x + inspRect.w - 70, y: inspRect.y + inspRect.h - 34, w: 60, h: 28 },
        '淬炼',
        { fontSize: 11, fill: '#3d2f18', stroke: '#ffd463', textColor: '#ffd463' },
      );
    }

    // Footer
    const botW = (width - 46) / 2;
    addButton('close_subpage', { x: 18, y: footerY, w: botW, h: 40 }, '返回山门', { fontSize: 13 });
    addButton('goto_forge', { x: 28 + botW, y: footerY, w: botW, h: 40 }, '前往炼器坊', {
      fontSize: 13,
      fill: '#3d2f18',
      stroke: '#ffd463',
      textColor: '#ffd463',
    });
  }
}
