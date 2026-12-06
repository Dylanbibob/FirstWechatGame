import { BIOME_MAP, WORLD_CONFIG } from '../config/biomes';
import { BOSS_MAP } from '../config/bosses';
import { WECHAT_COMPLIANCE } from '../config/compliance';
import { EVOLUTION_MAP, TRIBULATION_CONFIG } from '../config/evolution';
import { ARTIFACT_VARIANT_MAP, type ArtifactVariantId } from '../config/forgeTax';
import { HERO_MAP } from '../config/heroes';
import { BOSS_CONFIG, ENEMY_ARCHETYPES, TUNING } from '../config/params';
import { SHRINE_ABSORB_SEC } from '../config/shrines';
import type { PlatformCanvas } from '../platform/types';
import { isCellSafeInLightningGrid } from './bossAi';
import {
  ELITE_AFFIX_META,
  KEG_EXPLOSION_CONFIG,
  TREASURE_IMP_REWARD,
} from './encounterDirector';
import type { GameEngine } from './engine';
import {
  computeHitSquash,
  computeHitStopJitter,
  drawChargeRingJuice,
  drawDamagePopPool,
  drawEdgeVignette,
  drawGroundShadow,
  drawTalismanLockBrackets,
  fillChainArcPoints,
} from './juiceRenderer';
import {
  ARCHETYPE_TO_SPRITE,
  MATERIAL_INDEX,
  VARIANT_INLAY_INDEX,
  VFX_HERO_ROW,
  WORLD_OBJECT_INDEX,
  drawAtlasIcon,
  resolveBossFrame,
  resolveEnemyFrame,
  resolvePlayerFrame,
  type SpriteBank,
  type SpriteEntry,
  type SpriteKey,
} from './sprites';
import { resolvePropCollider } from './terrain';
import type { HeartDemonState } from './tribulation';
import type { Enemy, GroundHazard } from './types';
import { computeGameplayHudLayout, drawRecessedWell, drawRoundRect } from './uiPrimitives';

type EngineWorldExt = GameEngine & {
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

const BAGUA_TRIGRAMS = ['☰', '☱', '☲', '☳', '☴', '☵', '☶', '☷'];

export class WorldRenderer {
  private sprites: SpriteBank | null;
  private titleCompassCanvas: PlatformCanvas | null = null;
  private baguaCache = new Map<string, PlatformCanvas | null>();
  private bulletCache = new Map<string, PlatformCanvas | null>();
  private cachedW = 0;
  private cachedH = 0;
  private cachedDpr = 0;
  private squashScratch = { sx: 1, sy: 1 };

  constructor(sprites: SpriteBank | null = null) {
    this.sprites = sprites;
  }

  private getBaguaRingCache(engine: GameEngine, color: string): PlatformCanvas | null {
    if (this.baguaCache.has(color)) return this.baguaCache.get(color) ?? null;
    const dpr = Math.min(1.5, Math.max(1, engine.viewport.dpr || 1));
    const size = 160;
    const offscreen = engine.platform.createOffscreenCanvas?.(size * dpr, size * dpr) ?? null;
    if (!offscreen || offscreen === engine.platform.getMainCanvas()) {
      this.baguaCache.set(color, null);
      return null;
    }
    const octx = offscreen.getContext('2d');
    if (!octx) {
      this.baguaCache.set(color, null);
      return null;
    }

    octx.save();
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    octx.translate(size * 0.5, size * 0.5);

    octx.strokeStyle = color;
    octx.lineWidth = 1.6;
    octx.globalAlpha = 0.72;
    const innerR = 49;
    octx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(a) * innerR;
      const py = Math.sin(a) * innerR;
      if (i === 0) octx.moveTo(px, py);
      else octx.lineTo(px, py);
    }
    octx.closePath();
    octx.stroke();

    octx.globalAlpha = 0.92;
    octx.fillStyle = color;
    octx.font = 'bold 14px "PingFang SC", serif';
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    const runeR = 65;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      octx.fillText(BAGUA_TRIGRAMS[i], Math.cos(a) * runeR, Math.sin(a) * runeR);
    }
    octx.restore();

    this.baguaCache.set(color, offscreen);
    return offscreen;
  }

  private getBulletSpriteCache(engine: GameEngine, color: string): PlatformCanvas | null {
    if (this.bulletCache.has(color)) return this.bulletCache.get(color) ?? null;
    const dpr = Math.min(1.5, Math.max(1, engine.viewport.dpr || 1));
    const size = 48;
    const offscreen = engine.platform.createOffscreenCanvas?.(size * dpr, size * dpr) ?? null;
    if (!offscreen || offscreen === engine.platform.getMainCanvas()) {
      this.bulletCache.set(color, null);
      return null;
    }
    const octx = offscreen.getContext('2d');
    if (!octx) {
      this.bulletCache.set(color, null);
      return null;
    }

    const r = 7;
    octx.save();
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    octx.translate(size * 0.5, size * 0.5);
    octx.lineJoin = 'round';
    for (let k = 0; k < 4; k++) {
      octx.rotate(Math.PI * 0.5);
      octx.beginPath();
      octx.moveTo(r * 0.55, -r * 0.42);
      octx.lineTo(r * 1.72, 0);
      octx.lineTo(r * 0.55, r * 0.42);
      octx.closePath();
      octx.strokeStyle = '#0d0c10';
      octx.lineWidth = 2.2;
      octx.stroke();
      octx.fillStyle = color;
      octx.fill();
    }

    octx.fillStyle = '#0d0c10';
    octx.beginPath();
    octx.arc(0, 0, r + 1.8, 0, Math.PI * 2);
    octx.fill();

    octx.fillStyle = color;
    octx.beginPath();
    octx.arc(0, 0, r, 0, Math.PI * 2);
    octx.fill();

    octx.fillStyle = '#fff6df';
    octx.beginPath();
    octx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
    octx.fill();
    octx.restore();

    this.bulletCache.set(color, offscreen);
    return offscreen;
  }

  private isInView(
    x: number,
    y: number,
    margin: number,
    camX: number,
    camY: number,
    vw: number,
    vh: number,
  ): boolean {
    return (
      x + margin >= camX &&
      x - margin <= camX + vw &&
      y + margin >= camY &&
      y - margin <= camY + vh
    );
  }

  render(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { width, height, dpr } = engine.viewport;
    const nowSec = engine.platform.now() * 0.001;
    const isTitle =
      engine.phase === 'TITLE_PLAYABLE' || engine.phase === 'TRANSITION_TO_PLAY';
    const biomeCfg = BIOME_MAP[engine.activeBiome];

    ctx.save();
    // Base arena clear in active biome tone
    ctx.fillStyle = biomeCfg.fallbackBg;
    ctx.fillRect(0, 0, width, height);

    const cam = engine.camera;
    const camX = isTitle ? 0 : cam.x;
    const camY = isTitle ? 0 : cam.y;
    const zoom = isTitle ? 1 : Math.max(0.5, cam.zoom || 1);
    const viewW = width / zoom;
    const viewH = height / zoom;
    const hudLayout = !isTitle
      ? computeGameplayHudLayout(engine.viewport, cam.worldWidth, cam.worldHeight)
      : null;

    // World-space transform (render-only zoom punch + camera zoom + directional screen shake)
    ctx.save();
    const punchScale = 1 + (engine.zoomPunchOffset || 0);
    if (punchScale !== 1) {
      ctx.translate(width * 0.5, height * 0.5);
      ctx.scale(punchScale, punchScale);
      ctx.translate(-width * 0.5, -height * 0.5);
    }
    ctx.scale(zoom, zoom);
    ctx.translate(engine.shakeX / zoom - camX, engine.shakeY / zoom - camY);

    // 1. Tiled seamless biome ground + world perimeter + Bagua altar
    this.drawWorldFloor(ctx, engine, viewW, viewH, dpr, camX, camY, isTitle, nowSec);

    if (isTitle) {
      this.drawTitleSeal(ctx, engine);
    } else {
      this.drawWorldProps(ctx, engine, camX, camY, viewW, viewH, nowSec);
      this.drawWorldEvents(ctx, engine, camX, camY, viewW, viewH, nowSec);
      this.drawTribulationAltar(ctx, engine, nowSec);
      this.drawQiVeinZone(ctx, engine, camX, camY, viewW, viewH);
    }

    // 3. Pickups & Decoys
    this.drawPickups(ctx, engine, nowSec, camX, camY, viewW, viewH);
    this.drawDecoys(ctx, engine, nowSec);

    // 4. Charge Resonance Ring (under player & enemies)
    if (engine.player.charging) {
      this.drawChargeRing(ctx, engine, nowSec);
    }

    // 4b. Tribulation lightning telegraphs & ground hazard telegraphs (world space)
    if (engine.tribulation.active && engine.tribulation.strikes.length > 0) {
      this.drawTribulationStrikes(ctx, engine, nowSec);
    }
    if (!isTitle) {
      this.drawGroundHazards(ctx, engine, camX, camY, viewW, viewH, nowSec);
      this.drawResonantCauldronPulses(ctx, engine);
      if (engine.boss.active && engine.bossRuntime) {
        this.drawBossArenaEffects(ctx, engine, nowSec);
      }
      this.drawHeroCombatEffects(ctx, engine, nowSec);
    }

    // 5. Shockwaves, slash beams, heaven strikes, chain arcs & ink smoke (behind characters)
    this.drawShockwaves(ctx, engine);
    this.drawSlashBeams(ctx, engine);
    this.drawHeavenStrikes(ctx, engine);
    this.drawChainArcs(ctx, engine);
    this.drawParticles(ctx, engine, 'smoke', camX, camY, viewW, viewH);

    // 6. Enemies, Aegis links, Heart Demon & Boss
    const auraR = ELITE_AFFIX_META.aegis.auraRadius ?? 90;
    for (let i = 0; i < engine.enemies.length; i++) {
      const elite = engine.enemies[i];
      if (!elite || elite.specialKind !== 'elite' || elite.affix !== 'aegis') continue;
      if (!this.isInView(elite.x, elite.y, auraR + 24, camX, camY, viewW, viewH)) continue;
      ctx.save();
      ctx.strokeStyle = 'rgba(194, 139, 255, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(elite.x, elite.y, auraR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(194, 139, 255, 0.65)';
      ctx.lineWidth = 1.8;
      for (let j = 0; j < engine.enemies.length; j++) {
        if (i === j) continue;
        const ally = engine.enemies[j];
        if (!ally || Math.hypot(ally.x - elite.x, ally.y - elite.y) > auraR) continue;
        ctx.beginPath();
        ctx.moveTo(elite.x, elite.y);
        ctx.lineTo(ally.x, ally.y);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const e of engine.enemies) {
      if (this.isInView(e.x, e.y, e.radius + 45, camX, camY, viewW, viewH)) {
        this.drawEnemy(ctx, engine, e, nowSec);
      }
    }
    if (!isTitle && engine.tribulation.active && engine.tribulation.heartDemon) {
      this.drawHeartDemon(ctx, engine, engine.tribulation.heartDemon, nowSec);
    }
    if (engine.boss.active) {
      this.drawBoss(ctx, engine, nowSec);
    }

    // 7. Bullets & Homing Needles
    this.drawBullets(ctx, engine, camX, camY, viewW, viewH, nowSec);
    this.drawNeedles(ctx, engine);

    // 8. Hit-marks (#130) & sparks BEFORE player so player stays crisp (#035)
    this.drawHitMarks(ctx, engine);
    this.drawParticles(ctx, engine, 'spark', camX, camY, viewW, viewH);

    // 9. Player Xianxia Cultivator (#035 always clearly visible)
    this.drawPlayer(ctx, engine, nowSec);
    if (!isTitle) {
      this.drawFacaiOrbitTiles(ctx, engine);
    }

    // 10. Damage number pool & floating combo / callout text
    drawDamagePopPool(ctx, engine.damagePops, { camX, camY, viewW, viewH });
    this.drawFloatingTexts(ctx, engine);

    ctx.restore(); // End world-space camera transform

    // Screen-space tactical overlays (reusing single cached hudLayout per frame)
    if (!isTitle && hudLayout) {
      if (engine.boss.active) {
        this.drawBossHudBar(ctx, engine, hudLayout);
      }
      if (engine.phase === 'PLAYING') {
        this.drawOffscreenIndicators(ctx, engine, camX, camY, width, height, zoom, hudLayout);
        this.drawMiniMap(ctx, engine, viewW, viewH, hudLayout);
      }
    }

    // 10b. Reactive edge vignette (Fever / Boss weak / Low HP / Peril, zero shadowBlur)
    if (engine.phase === 'PLAYING') {
      drawEdgeVignette(ctx, width, height, {
        lowHpAlpha: engine.player.hp <= 1 && engine.player.maxHp > 1 ? 0.85 : 0,
        bossWeakAlpha: engine.boss.active && engine.boss.weakFrames > 0 ? 0.72 : 0,
        perilAlpha: engine.afkLockedActive || (engine.boss.active && engine.boss.phase2) ? 0.62 : 0,
        feverAlpha: engine.combatFeel.feverActive ? 0.88 : 0,
        timeSec: nowSec,
      });
    }

    // 11. Screen flash alternating light/dark (#221)
    if (engine.screenFlashFrames > 0) {
      ctx.fillStyle =
        engine.screenFlashFrames % 2 === 1
          ? engine.screenFlashColor
          : 'rgba(12, 11, 14, 0.55)';
      ctx.globalAlpha = engine.screenFlashFrames % 2 === 1 ? 0.16 : 0.25;
      ctx.fillRect(-20, -20, width + 40, height + 40);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private ensureCompassCache(
    engine: GameEngine,
    w: number,
    h: number,
    dpr: number,
  ): PlatformCanvas | null {
    if (
      this.titleCompassCanvas &&
      this.cachedW === w &&
      this.cachedH === h &&
      this.cachedDpr === dpr
    ) {
      return this.titleCompassCanvas;
    }

    const size = Math.round(Math.min(w, h) * 0.84);
    const offscreen = engine.platform.createOffscreenCanvas?.(size * dpr, size * dpr) ?? null;
    if (!offscreen || offscreen === engine.platform.getMainCanvas()) {
      return null;
    }
    const octx = offscreen.getContext('2d');
    if (!octx) return null;

    octx.save();
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cx = size * 0.5;
    const cy = size * 0.5;
    const baseR = size * 0.43;

    octx.translate(cx, cy);
    octx.strokeStyle = 'rgba(216, 179, 102, 0.14)';
    octx.lineWidth = 1.4;
    octx.beginPath();
    octx.arc(0, 0, baseR, 0, Math.PI * 2);
    octx.stroke();

    octx.beginPath();
    octx.arc(0, 0, baseR * 0.62, 0, Math.PI * 2);
    octx.stroke();

    octx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      octx.moveTo(Math.cos(a) * baseR * 0.62, Math.sin(a) * baseR * 0.62);
      octx.lineTo(Math.cos(a) * baseR, Math.sin(a) * baseR);
    }
    octx.stroke();

    octx.fillStyle = 'rgba(216, 179, 102, 0.18)';
    octx.font = '14px serif';
    octx.textAlign = 'center';
    octx.textBaseline = 'middle';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      octx.fillText(
        BAGUA_TRIGRAMS[i],
        Math.cos(a) * baseR * 0.82,
        Math.sin(a) * baseR * 0.82,
      );
    }
    octx.restore();

    this.titleCompassCanvas = offscreen;
    this.cachedW = w;
    this.cachedH = h;
    this.cachedDpr = dpr;
    return this.titleCompassCanvas;
  }

  private drawWorldFloor(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    vw: number,
    vh: number,
    dpr: number,
    camX: number,
    camY: number,
    isTitle: boolean,
    nowSec: number,
  ): void {
    const biomeCfg = BIOME_MAP[engine.activeBiome];
    const assets = this.sprites?.getBiomeAssets(engine.activeBiome);
    const tile = assets?.tile ?? null;
    const worldW = engine.camera.worldWidth;
    const worldH = engine.camera.worldHeight;
    const tileSize = WORLD_CONFIG.tileSize;

    const minX = Math.max(0, Math.floor(camX - 24));
    const minY = Math.max(0, Math.floor(camY - 24));
    const maxX = Math.min(worldW, Math.ceil(camX + vw + 24));
    const maxY = Math.min(worldH, Math.ceil(camY + vh + 24));

    if (tile) {
      const colStart = Math.max(0, Math.floor(minX / tileSize));
      const colEnd = Math.floor(Math.max(0, maxX - 1) / tileSize);
      const rowStart = Math.max(0, Math.floor(minY / tileSize));
      const rowEnd = Math.floor(Math.max(0, maxY - 1) / tileSize);
      const tileW = Math.max(1, tile.width || tileSize);
      const tileH = Math.max(1, tile.height || tileSize);
      for (let r = rowStart; r <= rowEnd; r++) {
        const dy = r * tileSize;
        const drawH = Math.min(tileSize, worldH - dy);
        if (drawH <= 0) continue;
        for (let c = colStart; c <= colEnd; c++) {
          const dx = c * tileSize;
          const drawW = Math.min(tileSize, worldW - dx);
          if (drawW <= 0) continue;
          if (drawW === tileSize && drawH === tileSize) {
            ctx.drawImage(
              tile as unknown as CanvasImageSource,
              dx,
              dy,
              tileSize,
              tileSize,
            );
          } else {
            ctx.drawImage(
              tile as unknown as CanvasImageSource,
              0,
              0,
              tileW * (drawW / tileSize),
              tileH * (drawH / tileSize),
              dx,
              dy,
              drawW,
              drawH,
            );
          }
        }
      }
    } else {
      ctx.fillStyle = biomeCfg.fallbackBg;
      ctx.fillRect(0, 0, worldW, worldH);
    }

    // Subtle stone grid fallback & Bagua compass altar
    const altarX = isTitle ? vw * 0.5 : worldW * 0.5;
    const altarY = isTitle ? vh * 0.52 : worldH * 0.5;
    const compass = this.ensureCompassCache(engine, vw, vh, dpr);
    const compassSize = Math.round(Math.min(vw, vh) * 0.84);
    if (compass && this.isInView(altarX, altarY, compassSize, camX, camY, vw, vh)) {
      ctx.drawImage(
        compass as unknown as CanvasImageSource,
        altarX - compassSize / 2,
        altarY - compassSize / 2,
        compassSize,
        compassSize,
      );
    }

    const innerR = Math.min(vw, vh) * 0.22;
    if (this.isInView(altarX, altarY, innerR + 10, camX, camY, vw, vh)) {
      const ang = nowSec * 0.12;
      ctx.strokeStyle = 'rgba(216, 179, 102, 0.12)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(altarX - Math.cos(ang) * innerR, altarY - Math.sin(ang) * innerR);
      ctx.lineTo(altarX + Math.cos(ang) * innerR, altarY + Math.sin(ang) * innerR);
      ctx.stroke();
    }

    if (isTitle) {
      const pad = TUNING.arenaPadding;
      ctx.strokeStyle = 'rgba(216, 179, 102, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(pad, pad + 42, vw - pad * 2, vh - pad * 2 - 42);
      ctx.fillStyle = 'rgba(8, 9, 12, 0.28)';
      ctx.fillRect(0, 0, vw, vh);
      return;
    }

    // World boundary glowing seal perimeter
    const pad = WORLD_CONFIG.padding;
    ctx.fillStyle = 'rgba(5, 6, 9, 0.56)';
    ctx.fillRect(0, 0, worldW, pad);
    ctx.fillRect(0, worldH - pad, worldW, pad);
    ctx.fillRect(0, pad, pad, worldH - pad * 2);
    ctx.fillRect(worldW - pad, pad, pad, worldH - pad * 2);

    ctx.strokeStyle = biomeCfg.borderColor;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 3;
    ctx.strokeRect(pad, pad, worldW - pad * 2, worldH - pad * 2);
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(pad - 6, pad - 6, worldW - (pad - 6) * 2, worldH - (pad - 6) * 2);
    ctx.globalAlpha = 1;
  }

  private drawTitleSeal(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const seal = engine.titleSeal;
    if (seal.shattering) return;
    const pulse = 1 + Math.sin(seal.pulsePhase) * 0.06;
    const r = seal.radius * pulse;

    const locked =
      engine.player.charging &&
      Math.hypot(engine.player.x - seal.x, engine.player.y - seal.y) <=
        engine.getCurrentRingRadius() + seal.radius;

    // Directional guide line + flowing gold bead from cultivator to seal (#017, #238)
    if (!locked) {
      const nowSec = engine.platform.now() * 0.001;
      const sx = engine.player.x;
      const sy = engine.player.y - engine.player.radius - 8;
      const ex = seal.x;
      const ey = seal.y + r + 8;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 212, 99, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -(nowSec * 28) % 24;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.setLineDash([]);

      const beadT = (nowSec * 0.85) % 1;
      const bx = sx + (ex - sx) * beadT;
      const by = sy + (ey - sy) * beadT;
      ctx.fillStyle = '#fff2bd';
      ctx.strokeStyle = '#0c0b0f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(seal.x, seal.y);

    // Expanding outer focus rings so central play-seal outranks bottom menu (#145)
    const waveCycle = (seal.pulsePhase * 0.32) % 1;
    ctx.strokeStyle = locked ? '#ffd463' : 'rgba(255, 198, 92, 0.55)';
    ctx.globalAlpha = Math.max(0.08, (1 - waveCycle) * 0.65);
    ctx.lineWidth = locked ? 2.4 : 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, r + 10 + waveCycle * 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Outer aura (layered alpha, zero shadowBlur)
    ctx.fillStyle = locked ? 'rgba(255, 212, 99, 0.26)' : 'rgba(224, 83, 71, 0.18)';
    ctx.beginPath();
    ctx.arc(0, 0, r + 14, 0, Math.PI * 2);
    ctx.fill();

    // Seal body
    const worldAtlas = this.sprites?.getAtlas('world_objects');
    if (worldAtlas) {
      drawAtlasIcon(ctx, worldAtlas, WORLD_OBJECT_INDEX.seal, 0, 0, r * 2.25);
    } else {
      ctx.fillStyle = '#241818';
      ctx.strokeStyle = locked ? '#ffd463' : '#e05347';
      ctx.lineWidth = locked ? 3.5 : 2.5;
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
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 17px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillStyle = 'rgba(12, 12, 16, 0.85)';
    ctx.fillText('破阵', 1.2, -7.8);
    ctx.fillText('开局', 1.2, 13.2);
    ctx.fillStyle = locked ? '#fff2bd' : '#f4dfd0';
    ctx.fillText('破阵', 0, -9);
    ctx.fillText('开局', 0, 12);

    // Prompt line below seal
    ctx.fillStyle = locked ? '#ffd463' : 'rgba(232, 220, 194, 0.86)';
    ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      locked ? '松手或蓄满立即引爆破阵！' : '单指拖动纯走位 · 蓄满自动金爆 · 松手随时瞬爆',
      0,
      r + 28,
    );
    ctx.restore();

    // Beat 1 Tutorial Hand: animated finger-orb + dashed pulse ring sliding upward toward title seal
    const tut = engine.saveManager.getData().tutorial;
    if (!tut.completed && !tut.moved && !seal.shattering && !locked) {
      const nowSec = engine.platform.now() * 0.001;
      const cycle = (nowSec * 0.72) % 1;
      const ease = 1 - Math.pow(1 - Math.min(1, cycle * 1.15), 2);
      const fade = cycle < 0.12 ? cycle / 0.12 : cycle > 0.85 ? Math.max(0, (1 - cycle) / 0.15) : 1;
      const startX = engine.player.x;
      const startY = engine.player.y - 12;
      const endX = seal.x;
      const endY = seal.y + r * 0.45;
      const hx = startX + (endX - startX) * ease;
      const hy = startY + (endY - startY) * ease;

      ctx.save();
      ctx.globalAlpha = fade;

      // Motion wake line
      ctx.strokeStyle = 'rgba(255, 212, 99, 0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(hx, hy);
      ctx.stroke();

      // Dashed pulse ring around finger-orb
      const pulseR = 18 + Math.sin(nowSec * 8) * 3;
      ctx.strokeStyle = '#ffd463';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(hx, hy, pulseR, nowSec * 1.8, nowSec * 1.8 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Translucent finger-orb
      ctx.fillStyle = 'rgba(255, 224, 130, 0.42)';
      ctx.beginPath();
      ctx.arc(hx, hy, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3c4';
      ctx.strokeStyle = '#0c0c10';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(hx, hy, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffd463';
      ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('单指上拖', hx + 38, hy);
      ctx.restore();
    }
  }

  private drawChargeRing(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    nowSec: number,
  ): void {
    const p = engine.player;
    const hero = engine.getSelectedHero();
    const stageCfg = engine.getEvolutionConfig();
    const r = engine.getCurrentRingRadius();
    const sweet = engine.getSweetSpotThreshold();
    const isGolden = p.chargeRatio >= sweet && engine.isGoldenEarnedNow();
    const isMid = p.chargeRatio >= TUNING.lightThreshold;

    const midColor = hero.ringStyle === 'bagua' ? '#6ce6c1' : hero.primaryColor;
    const ringColor = isGolden ? '#ffd463' : isMid ? midColor : '#c9c2b2';
    const fillAlpha = isGolden ? 0.14 : isMid ? 0.09 : 0.05;

    ctx.save();
    ctx.translate(p.x, p.y);

    // Inner fill
    ctx.fillStyle = ringColor;
    ctx.globalAlpha = fillAlpha;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Outer primary ring with dark guard rim for bright-biome contrast (#016)
    const ringLineW = isGolden ? 3.4 : 2.3;
    ctx.strokeStyle = 'rgba(10, 9, 13, 0.72)';
    ctx.lineWidth = ringLineW + 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = ringColor;
    ctx.lineWidth = ringLineW;
    if (!WECHAT_COMPLIANCE && hero.ringStyle === 'rally_cone') {
      ctx.setLineDash([12, 5]);
    } else if (hero.ringStyle === 'matrix') {
      ctx.setLineDash([7, 4]);
    }
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Te Youpu 75-degree golden megaphone cone preview along heading
    if (!WECHAT_COMPLIANCE && hero.ringStyle === 'rally_cone' && engine.phase === 'PLAYING') {
      const hc = engine.heroCombat;
      const surge = hc.rallyHype >= 100;
      const reach = Math.max(96, r * 1.55) * (surge ? 1.25 : 1);
      const halfSpread = (75 * Math.PI) / 360;
      ctx.save();
      ctx.rotate(hc.headingAngle);
      ctx.fillStyle = surge ? 'rgba(255, 212, 71, 0.16)' : 'rgba(255, 212, 71, 0.09)';
      ctx.strokeStyle = surge ? '#ffd447' : 'rgba(255, 212, 71, 0.55)';
      ctx.lineWidth = surge ? 2 : 1.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, reach, -halfSpread, halfSpread);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Sweet-spot inner reference dashed ring + imminent golden telegraph while charging up
    if (!isGolden) {
      const sy = engine.getSkillSynergies();
      const maxR =
        TUNING.maxRingRadius *
        (1 + stageCfg.ringRadiusPct + sy.ringRadiusBonus) *
        hero.ringRadiusMult;
      const sweetR = TUNING.minRingRadius + (maxR - TUNING.minRingRadius) * sweet;
      const nearSweet = p.chargeRatio >= sweet * 0.85;
      ctx.strokeStyle = nearSweet ? 'rgba(255, 212, 99, 0.62)' : 'rgba(255, 212, 99, 0.34)';
      ctx.lineWidth = nearSweet ? 1.7 : 1.2;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, sweetR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Hero-themed rotating tick ring
    ctx.save();
    ctx.rotate(nowSec * (isGolden ? 2.4 : 1.1));
    ctx.strokeStyle = ringColor;
    ctx.globalAlpha = isGolden ? 0.85 : 0.55;
    ctx.lineWidth = 1.6;
    if (!WECHAT_COMPLIANCE && hero.ringStyle === 'starlink') {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (r - 10), Math.sin(a) * (r - 10));
        ctx.lineTo(Math.cos(a) * (r + 6), Math.sin(a) * (r + 6));
        ctx.stroke();
      }
      ctx.strokeStyle = hero.accentColor;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(12, r * 0.68), 0.2, Math.PI * 0.7);
      ctx.stroke();
    } else if (hero.ringStyle === 'onsen') {
      ctx.strokeStyle = hero.accentColor;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(12, r * 0.74), 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * (r - 4), Math.sin(a) * (r - 4), 2.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (hero.ringStyle === 'mahjong') {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const bx = Math.cos(a) * r;
        const by = Math.sin(a) * r;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(a + Math.PI / 2);
        ctx.strokeRect(-4, -5.5, 8, 11);
        ctx.restore();
      }
    } else if (hero.ringStyle === 'matrix') {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const inner = i % 3 === 0 ? r - 9 : r - 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * (r + 3), Math.sin(a) * (r + 3));
        ctx.stroke();
      }
    } else {
      const tickCount = !WECHAT_COMPLIANCE && hero.ringStyle === 'rally_cone' ? 6 : 8;
      for (let i = 0; i < tickCount; i++) {
        const a = (i / tickCount) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (r - 7), Math.sin(a) * (r - 7));
        ctx.lineTo(Math.cos(a) * (r + 4), Math.sin(a) * (r + 4));
        ctx.stroke();
      }
    }
    ctx.restore();

    let lockedCount = engine.boss.active && engine.boss.lockedByRing ? 1 : 0;
    for (let i = 0; i < engine.enemies.length; i++) {
      if (engine.enemies[i].lockedByRing) lockedCount += 1;
    }
    drawChargeRingJuice(
      ctx,
      0,
      0,
      r,
      p.chargeRatio,
      sweet,
      isGolden,
      engine.sweetLockFlashFrames,
      lockedCount,
      nowSec,
    );

    ctx.restore();
  }

  private drawSpriteFrame(
    ctx: CanvasRenderingContext2D,
    entry: SpriteEntry,
    frameIdx: number,
    sz: number,
    useFlash: boolean,
    facing: 1 | -1,
  ): void {
    const clamped = Math.max(0, Math.min(entry.frames - 1, frameIdx));
    const sx = clamped * entry.frameWidth;
    const src = useFlash && entry.flashMask ? entry.flashMask : entry.image;
    ctx.save();
    if (facing < 0) ctx.scale(-1, 1);
    ctx.drawImage(
      src as unknown as CanvasImageSource,
      sx,
      0,
      entry.frameWidth,
      entry.frameHeight,
      -sz / 2,
      -sz / 2,
      sz,
      sz,
    );
    ctx.restore();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    nowSec: number,
  ): void {
    const p = engine.player;
    // Invulnerability blink (#221) — keep hurt recoil visible first
    if (p.invulnFrames > 0 && p.hurtFrames <= 6 && Math.floor(p.invulnFrames / 3) % 2 === 1) {
      return;
    }

    // Ground contact shadow & #047 freeze micro-vibration on player (±1px)
    drawGroundShadow(ctx, p.x, p.y + p.radius * 0.82, p.radius * 0.96, p.radius * 0.42, 0.42);
    const freezeJitterX = engine.hitStopFrames > 0 ? Math.sin(nowSec * 90) * 1.1 : 0;
    const freezeJitterY = engine.hitStopFrames > 0 ? Math.cos(nowSec * 90) * 1.1 : 0;

    ctx.save();
    ctx.translate(p.x + freezeJitterX, p.y + freezeJitterY);
    ctx.scale(p.squashX, p.squashY);

    // Equipped artifact visual aura (#180 look cool & reflect gear rarity)
    const save = engine.saveManager.getData();
    const diskId = save.equipped.disk;
    const orbId = save.equipped.orb;
    const ownedDisk = diskId ? save.ownedArtifacts[diskId] : null;
    const ownedOrb = orbId ? save.ownedArtifacts[orbId] : null;
    if (ownedDisk) {
      const rarityColor =
        diskId === 'disk_celestial'
          ? '#ffd463'
          : diskId === 'disk_sword' || diskId === 'disk_thunder'
            ? '#c28bff'
            : diskId === 'disk_jade'
              ? '#59d2b0'
              : 'rgba(216, 179, 102, 0.35)';
      ctx.save();
      ctx.rotate(-nowSec * (0.9 + ownedDisk.level * 0.12));
      ctx.strokeStyle = rarityColor;
      ctx.globalAlpha = ownedDisk.level >= 4 ? 0.34 : 0.2;
      ctx.lineWidth = ownedDisk.level >= 4 ? 1.5 : 1.1;
      const haloR = p.radius + 11;
      for (let i = 0; i < 4; i++) {
        const a0 = (i / 4) * Math.PI * 2 + 0.15;
        ctx.beginPath();
        ctx.arc(0, 0, haloR, a0, a0 + Math.PI * 0.28);
        ctx.stroke();
      }
      if (ownedDisk.level >= 5 || diskId === 'disk_celestial') {
        ctx.fillStyle = '#ffd463';
        ctx.globalAlpha = 0.52;
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + nowSec * 2.2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * (haloR + 3), Math.sin(a) * (haloR + 3), 1.9, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Shield golden bell aura
    if (p.shield > 0) {
      ctx.strokeStyle = '#f5be49';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 7 + Math.sin(nowSec * 6) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 2s pre-warning shrinking ring before AFK hazard triggers (outside springs & altars)
    const afkWarn = engine.getAfkWarnProgress();
    if (afkWarn > 0) {
      ctx.save();
      const warnR = 38 - 14 * afkWarn;
      ctx.strokeStyle = afkWarn > 0.65 ? '#ff4d6d' : '#ffae52';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, warnR, -nowSec * 2.2, -nowSec * 2.2 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Movement buff / Spring Surge / Dragon Stride directional wake arcs (replaces competing full rings)
    const ext = engine as EngineWorldExt;
    const surgeActive = (ext.springSurgeTimerSec ?? 0) > 0;
    const boostActive =
      (ext.qiVeinBoostTimer ?? 0) > 0 || (ext.dragonComboStacks ?? 0) > 0 || surgeActive;
    const strideReady = Boolean(ext.dragonStrideReady);
    if (strideReady || boostActive) {
      const moveSpeedSq = p.vx * p.vx + p.vy * p.vy;
      const heading =
        moveSpeedSq > 16
          ? Math.atan2(p.vy, p.vx)
          : engine.heroCombat?.headingAngle ?? (p.facing < 0 ? Math.PI : 0);
      const wakeAngle = heading + Math.PI;
      const wakeDrift = (nowSec * 18) % 6;

      ctx.save();
      if (strideReady) {
        ctx.strokeStyle = '#ffae52';
        for (let i = 0; i < 2; i++) {
          const wr = p.radius + 9 + i * 5.5 + wakeDrift * 0.45;
          ctx.globalAlpha = 0.78 - i * 0.28;
          ctx.lineWidth = 2.1 - i * 0.4;
          ctx.beginPath();
          ctx.arc(
            Math.cos(wakeAngle) * (2 + i * 2),
            Math.sin(wakeAngle) * (2 + i * 2),
            wr,
            wakeAngle - 0.62,
            wakeAngle + 0.62,
          );
          ctx.stroke();
        }
      }
      if (boostActive) {
        ctx.strokeStyle = '#6ce6c1';
        for (let i = 0; i < 2; i++) {
          const wr = p.radius + (strideReady ? 12 : 8) + i * 5 + wakeDrift * 0.35;
          ctx.globalAlpha = 0.64 - i * 0.24;
          ctx.lineWidth = 1.7 - i * 0.35;
          ctx.beginPath();
          ctx.arc(
            Math.cos(wakeAngle) * (1.5 + i * 2.5),
            Math.sin(wakeAngle) * (1.5 + i * 2.5),
            wr,
            wakeAngle - 0.5,
            wakeAngle + 0.5,
          );
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    const stageCfg = EVOLUTION_MAP[p.evolutionStage];

    // Stage-specific non-shadowBlur silhouette accent aura
    if (p.evolutionStage === 1) {
      ctx.save();
      ctx.fillStyle = '#6ce6c1';
      ctx.strokeStyle = '#0c0c10';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 2; i++) {
        const a = nowSec * 3.1 + i * Math.PI;
        const ox = Math.cos(a) * (p.radius + 10);
        const oy = Math.sin(a) * (p.radius + 7);
        ctx.beginPath();
        ctx.arc(ox, oy, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    } else if (p.evolutionStage === 3) {
      ctx.save();
      ctx.fillStyle = '#68d5e8';
      ctx.strokeStyle = '#ffd463';
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 3; i++) {
        const a = nowSec * 2.2 + (i * Math.PI * 2) / 3;
        const ox = Math.cos(a) * (p.radius + 16);
        const oy = Math.sin(a) * (p.radius + 14);
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(a + Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -4.5);
        ctx.lineTo(2.2, 2.5);
        ctx.lineTo(0, 4);
        ctx.lineTo(-2.2, 2.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    } else if (p.evolutionStage === 4) {
      ctx.save();
      ctx.rotate(nowSec * 0.95);
      ctx.strokeStyle = '#ffd463';
      ctx.lineWidth = 1.2;
      ctx.globalAlpha = 0.34;
      const haloR = p.radius + 17;
      for (let i = 0; i < 6; i++) {
        const a0 = (i / 6) * Math.PI * 2 + 0.12;
        ctx.beginPath();
        ctx.arc(0, 0, haloR, a0, a0 + Math.PI * 0.2);
        ctx.stroke();
      }
      ctx.fillStyle = '#fff3b8';
      ctx.globalAlpha = 0.52;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * haloR, Math.sin(a) * haloR, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    const hero = engine.getSelectedHero();
    this.sprites?.ensureHeroLoaded(hero.id);
    const stageSpriteKey = hero.stageSpriteKeys[p.evolutionStage] as SpriteKey;
    let heroSprite: SpriteEntry | null = null;
    if (hero.id !== 'cultivator') {
      heroSprite =
        this.sprites?.get(stageSpriteKey) ??
        (hero.spriteKey ? this.sprites?.get(hero.spriteKey) : null) ??
        null;
    }
    const playerSprite =
      heroSprite ?? this.sprites?.get(stageCfg.spriteKey) ?? this.sprites?.get('player');
    if (playerSprite) {
      const sz = heroSprite
        ? TUNING.playerRadius * 4.8
        : TUNING.playerRadius * stageCfg.scaleVisual;
      this.drawSpriteFrame(
        ctx,
        playerSprite,
        resolvePlayerFrame(p, nowSec, playerSprite.frames),
        sz,
        p.flashFrames > 0,
        p.facing,
      );
      if (p.charging) {
        ctx.strokeStyle =
          p.chargeRatio >= engine.getSweetSpotThreshold() ? '#ffd463' : stageCfg.accentColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 3, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      // Procedural fallback while sprite decodes
      ctx.fillStyle = '#0c0c10';
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 3, 0, Math.PI * 2);
      ctx.fill();

      if (p.evolutionStage === 1) {
        ctx.fillStyle = p.flashFrames > 0 ? '#ffffff' : p.charging ? '#a2f6df' : '#6ce6c1';
        ctx.strokeStyle = '#ffd463';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffd463';
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.flashFrames > 0 ? '#ffffff' : p.charging ? '#6ce6c1' : '#f0e6cf';
        ctx.strokeStyle = stageCfg.accentColor;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -p.radius - 3);
        ctx.lineTo(p.radius, 2);
        ctx.lineTo(0, p.radius + 1);
        ctx.lineTo(-p.radius, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle =
          p.charging && p.chargeRatio >= engine.getSweetSpotThreshold() ? '#ff5c47' : '#1b2029';
        ctx.beginPath();
        ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Equipped Absurdist Inlays orbiting along cultivator halo
    const inlayAtlas = this.sprites?.getAtlas('variant_inlays');
    if (inlayAtlas) {
      const variants: ArtifactVariantId[] = [];
      for (const owned of [ownedDisk, ownedOrb]) {
        if (owned?.variant && !variants.includes(owned.variant)) {
          variants.push(owned.variant);
        }
        if (owned?.secondaryVariant && !variants.includes(owned.secondaryVariant)) {
          variants.push(owned.secondaryVariant);
        }
      }
      const orbitCount = Math.min(2, variants.length);
      for (let i = 0; i < orbitCount; i++) {
        const vid = variants[i];
        const vIdx = VARIANT_INLAY_INDEX[vid];
        const vDef = ARTIFACT_VARIANT_MAP[vid];
        if (vIdx === undefined || !vDef) continue;
        const ang = nowSec * 1.65 + (i * Math.PI * 2) / Math.max(1, orbitCount);
        const orbitR = p.radius + 17 + Math.sin(nowSec * 4.5 + i * 2) * 2.2;
        const ox = Math.cos(ang) * orbitR;
        const oy = Math.sin(ang) * orbitR * 0.86;
        ctx.fillStyle = 'rgba(10, 11, 16, 0.72)';
        ctx.strokeStyle = vDef.tintColor;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(ox, oy, 11.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        drawAtlasIcon(ctx, inlayAtlas, vIdx, ox, oy, 22);
      }
    }

    // Te Youpu YMCA dance cadence & Rally Hype meter
    if (!WECHAT_COMPLIANCE && hero.id === 'teyoupu' && engine.phase === 'PLAYING') {
      const hc = engine.heroCombat;
      const hypeRatio = Math.max(0, Math.min(1, hc.rallyHype / 100));
      if (hypeRatio > 0) {
        ctx.strokeStyle = hc.rallyHype >= 100 ? '#ff5252' : '#ffd447';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hypeRatio);
        ctx.stroke();
      }
      ctx.fillStyle = hc.rallyHype >= 100 ? '#ff5252' : '#ffd447';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(hc.ymcaLetter, 0, -p.radius - 16);
    }

    ctx.restore();

    // 太虚劫雷尊: show player's next Yin/Yang burst polarity badge overhead
    if (
      engine.phase === 'PLAYING' &&
      engine.boss.active &&
      engine.bossRuntime?.bossId === 'boss_jielei' &&
      engine.bossRuntime.polarity.active
    ) {
      const nextPol = engine.heroCombat.burstCount % 2 === 0 ? '阳' : '阴';
      const isYang = nextPol === '阳';
      const badgeColor = isYang ? '#ffd463' : '#b794ff';
      const bgColor = isYang ? 'rgba(42, 32, 12, 0.88)' : 'rgba(26, 20, 44, 0.88)';
      const badgeText = `下次破阵: ${nextPol}`;
      const badgeY = p.y - p.radius - (!WECHAT_COMPLIANCE && hero.id === 'teyoupu' ? 34 : 24);
      ctx.save();
      ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
      const tw = ctx.measureText(badgeText).width;
      const pw = tw + 14;
      const ph = 20;
      this.drawRoundedPill(ctx, p.x - pw / 2, badgeY - ph / 2, pw, ph, 10);
      ctx.fillStyle = bgColor;
      ctx.fill();
      ctx.strokeStyle = badgeColor;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = badgeColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, p.x, badgeY);
      ctx.restore();
    }
  }

  private drawTribulationAltar(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    nowSec: number,
  ): void {
    const t = engine.tribulation;
    if (t.altarX <= 0 || (t.mode !== 'altar_wait' && t.mode !== 'active')) return;

    const r = t.altarRadius || TRIBULATION_CONFIG.altarRadius;
    const playerInside = Math.hypot(engine.player.x - t.altarX, engine.player.y - t.altarY) <= r;
    const pulse = 1 + Math.sin(nowSec * 4.2) * 0.03;

    const primaryColor =
      t.mode === 'active'
        ? playerInside
          ? '#6ce6c1'
          : '#ff964f'
        : '#ffd463';
    const fillColor =
      t.mode === 'active'
        ? playerInside
          ? 'rgba(108, 230, 193, 0.16)'
          : 'rgba(255, 150, 79, 0.13)'
        : 'rgba(255, 212, 99, 0.11)';

    ctx.save();
    ctx.translate(t.altarX, t.altarY);

    // Layered translucent perimeter glow (zero shadowBlur)
    ctx.fillStyle = fillColor;
    ctx.beginPath();
    ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = primaryColor;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Outer rotating golden Bagua lightning ring
    ctx.save();
    ctx.rotate(nowSec * (t.mode === 'active' ? 1.25 : 0.65));
    ctx.strokeStyle = primaryColor;
    ctx.lineWidth = 2.6;
    ctx.setLineDash([12, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r - 10), Math.sin(a) * (r - 10));
      ctx.lineTo(Math.cos(a) * (r + 5), Math.sin(a) * (r + 5));
      ctx.stroke();
    }
    ctx.restore();

    // Inner counter-rotating octagon Bagua seal (cached offscreen sprite)
    const innerColor = t.mode === 'active' && !playerInside ? '#ffd463' : primaryColor;
    const baguaSprite = this.getBaguaRingCache(engine, innerColor);
    ctx.save();
    ctx.rotate(-nowSec * (t.mode === 'active' ? 1.05 : 0.55));
    if (baguaSprite) {
      const drawSz = r * 1.92;
      ctx.globalAlpha = 0.85;
      ctx.drawImage(
        baguaSprite as unknown as CanvasImageSource,
        -drawSz * 0.5,
        -drawSz * 0.5,
        drawSz,
        drawSz,
      );
    } else {
      ctx.strokeStyle = innerColor;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.8;
      const innerR = r * 0.62;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const px = Math.cos(a) * innerR;
        const py = Math.sin(a) * innerR;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();

      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (r * 0.72), Math.sin(a) * (r * 0.72));
        ctx.lineTo(Math.cos(a) * (r * 0.84), Math.sin(a) * (r * 0.84));
        ctx.stroke();
      }
    }
    ctx.restore();

    // Hold-fill progress arc in altar_wait mode
    if (t.mode === 'altar_wait') {
      const holdProg = Math.max(
        0,
        Math.min(1, t.altarHoldSec / Math.max(0.05, TRIBULATION_CONFIG.altarActivateSec)),
      );
      if (holdProg > 0) {
        ctx.strokeStyle = '#6ce6c1';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 0, r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * holdProg);
        ctx.stroke();
      }
    }

    // Floating status tag above altar
    const tagText =
      t.mode === 'altar_wait'
        ? '⚡ 心魔劫坛 · 站入引雷'
        : `⚡ 心魔试炼 · ${Math.max(0, t.remainingSec).toFixed(1)}s`;
    ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    const textW = ctx.measureText(tagText).width;
    const pillW = textW + 18;
    const pillY = -r - 24;
    ctx.fillStyle = 'rgba(10, 11, 16, 0.86)';
    ctx.strokeStyle = primaryColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.rect(-pillW / 2, pillY - 12, pillW, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = primaryColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, 0, pillY);

    if (t.mode === 'active') {
      ctx.fillStyle = '#d9b8ff';
      ctx.font = 'bold 12px "PingFang SC", sans-serif';
      ctx.fillText('18s内斩灭心魔即稳渡!', 0, r + 18);
    }

    ctx.restore();
  }

  private drawTribulationStrikes(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    nowSec: number,
  ): void {
    for (const st of engine.tribulation.strikes) {
      ctx.save();
      ctx.translate(st.x, st.y);
      if (st.flashFrames > 0) {
        const a = st.flashFrames / 14;
        ctx.globalAlpha = a;
        ctx.fillStyle = 'rgba(255, 212, 99, 0.28)';
        ctx.beginPath();
        ctx.arc(0, 0, st.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#ffd463';
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(0, -240);
        ctx.lineTo(0, 0);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(-4, -240);
        ctx.lineTo(3, -150);
        ctx.lineTo(-3, -75);
        ctx.lineTo(0, 0);
        ctx.stroke();
      } else {
        const prog = 1 - st.warnFrames / Math.max(1, st.maxWarnFrames);
        const urgent = st.warnFrames < 18;
        ctx.fillStyle = urgent ? 'rgba(255, 92, 71, 0.2)' : 'rgba(255, 164, 79, 0.11)';
        ctx.beginPath();
        ctx.arc(0, 0, st.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = urgent ? '#ff5c47' : '#ffd463';
        ctx.lineWidth = urgent ? 2.4 : 1.7;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, st.radius, nowSec * 1.4, nowSec * 1.4 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = 'rgba(255, 212, 99, 0.75)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(4, st.radius * prog), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawQiVeinZone(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    camX: number,
    camY: number,
    vw: number,
    vh: number,
  ): void {
    const ext = engine as EngineWorldExt;
    const ax = ext.qiVeinAnchorX ?? 0;
    const ay = ext.qiVeinAnchorY ?? 0;
    const tier = ext.qiVeinTier ?? (ext.qiVeinDepleted ? 1 : 0);
    if (tier <= 0 || !ext.qiVeinDepleted || engine.phase !== 'PLAYING' || ax <= 0) return;

    const r = TUNING.qiVeinAnchorRadius;
    if (!this.isInView(ax, ay, r + 40, camX, camY, vw, vh)) return;

    const isDry = tier >= 2;
    ctx.save();
    ctx.translate(ax, ay);

    // Scorched / depleted ground decal (zero shadowBlur)
    ctx.fillStyle = isDry ? 'rgba(26, 12, 16, 0.42)' : 'rgba(84, 58, 96, 0.14)';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    if (isDry) {
      // Inner charred ember core
      ctx.fillStyle = 'rgba(130, 32, 24, 0.24)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cracked-ground scorch fissures
    const crackCount = isDry ? 9 : 6;
    ctx.strokeStyle = isDry ? 'rgba(255, 92, 64, 0.58)' : 'rgba(157, 104, 168, 0.34)';
    ctx.lineWidth = isDry ? 1.8 : 1.2;
    for (let i = 0; i < crackCount; i++) {
      const a = (i / crackCount) * Math.PI * 2 + 0.3;
      const rMid = r * 0.44;
      const rEnd = r * (isDry ? 0.94 : 0.88);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
      ctx.lineTo(Math.cos(a + 0.14) * rMid, Math.sin(a + 0.14) * rMid);
      ctx.lineTo(Math.cos(a - 0.1) * rEnd, Math.sin(a - 0.1) * rEnd);
      ctx.stroke();
    }

    ctx.strokeStyle = isDry ? '#ff5a3c' : '#9d68a8';
    ctx.globalAlpha = isDry ? 0.9 : 0.78;
    ctx.lineWidth = isDry ? 2.2 : 1.8;
    ctx.setLineDash(isDry ? [6, 4] : [8, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const label = isDry ? '灵脉焦枯·金爆失效!' : '灵脉渐衰·移步';
    ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#0c0b0f';
    ctx.fillText(label, 1, -r - 13);
    ctx.fillStyle = isDry ? '#ff7b5c' : '#c496d1';
    ctx.fillText(label, 0, -r - 14);

    ctx.restore();
  }

  private drawGroundHazards(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    camX: number,
    camY: number,
    vw: number,
    vh: number,
    nowSec: number,
  ): void {
    const hazards = (engine as EngineWorldExt).groundHazards;
    if (!hazards || hazards.length === 0) return;

    const maxFlash = Math.max(1, TUNING.hazardFlashFrames);
    for (const hz of hazards) {
      if (!this.isInView(hz.x, hz.y, hz.radius + 240, camX, camY, vw, vh)) continue;
      ctx.save();
      ctx.translate(hz.x, hz.y);
      if (hz.flashFrames > 0) {
        const a = Math.max(0, Math.min(1, hz.flashFrames / maxFlash));
        ctx.globalAlpha = a;

        ctx.fillStyle = 'rgba(255, 77, 109, 0.32)';
        ctx.beginPath();
        ctx.arc(0, 0, hz.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#ff4d6d';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, hz.radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#ff4d6d';
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(0, -240);
        ctx.lineTo(0, 0);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(4, -240);
        ctx.lineTo(-4, -155);
        ctx.lineTo(3, -80);
        ctx.lineTo(0, 0);
        ctx.stroke();
      } else if (hz.warnFrames > 0) {
        const prog = Math.max(0, Math.min(1, 1 - hz.warnFrames / Math.max(1, hz.maxWarnFrames)));
        const urgent = hz.warnFrames < 18;

        ctx.fillStyle = 'rgba(220, 38, 68, 0.2)';
        ctx.beginPath();
        ctx.arc(0, 0, hz.radius, 0, Math.PI * 2);
        ctx.fill();

        // Filling countdown inner circle
        const fillR = Math.max(3, prog * hz.radius);
        ctx.fillStyle = urgent ? 'rgba(255, 77, 109, 0.24)' : 'rgba(220, 38, 68, 0.16)';
        ctx.beginPath();
        ctx.arc(0, 0, fillR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 77, 109, 0.86)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Dashed crimson outer rim
        ctx.strokeStyle = '#ff4d6d';
        ctx.lineWidth = urgent ? 2.6 : 2.0;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, hz.radius, -nowSec * 1.6, -nowSec * 1.6 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Shrinking crimson lock ring for AFK hunter hazards
        if (hz.source === 'afk') {
          const shrinkR = hz.radius * (1.55 - 0.55 * prog);
          ctx.strokeStyle = urgent ? '#ffffff' : '#ff3355';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(0, 0, shrinkR, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Bold crisp X marker at center (unmistakable from golden tribulation & bullets)
        const arm = 7.5;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#0c0b0f';
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.moveTo(-arm, -arm);
        ctx.lineTo(arm, arm);
        ctx.moveTo(arm, -arm);
        ctx.lineTo(-arm, arm);
        ctx.stroke();

        ctx.strokeStyle = urgent ? '#ffffff' : '#ff4d6d';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-arm, -arm);
        ctx.lineTo(arm, arm);
        ctx.moveTo(arm, -arm);
        ctx.lineTo(-arm, arm);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawEnemy(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    e: Enemy,
    nowSec: number,
  ): void {
    const cfg = ENEMY_ARCHETYPES[e.archetype];
    const jitterX =
      engine.hitStopFrames > 0 && e.hitFlashFrames > 0
        ? computeHitStopJitter(engine.hitStopFrames, engine.hitStopMaxFrames, 3.5, e.id)
        : 0;
    const sq = computeHitSquash(e.hitFlashFrames, 5, this.squashScratch);

    ctx.save();
    ctx.translate(e.x + jitterX, e.y);
    drawGroundShadow(ctx, 0, e.radius * 0.85, e.radius * 0.9, e.radius * 0.38, 0.38);

    // Special encounter ground halos (keg / treasure_imp / elite)
    if (e.specialKind === 'keg') {
      const pulse = 1 + Math.sin(nowSec * 12 + e.id) * 0.1;
      ctx.fillStyle = 'rgba(255, 107, 74, 0.18)';
      ctx.beginPath();
      ctx.arc(0, 0, (e.radius + 10) * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = Math.sin(nowSec * 14) > 0 ? KEG_EXPLOSION_CONFIG.ringColor : KEG_EXPLOSION_CONFIG.coreColor;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, (e.radius + 7) * pulse, 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.specialKind === 'treasure_imp') {
      const pulse = 1 + Math.sin(nowSec * 9) * 0.08;
      ctx.fillStyle = 'rgba(255, 212, 99, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, (e.radius + 11) * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = TREASURE_IMP_REWARD.color;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 9, nowSec * 2.5, nowSec * 2.5 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (e.specialKind === 'elite' && e.affix) {
      const meta = ELITE_AFFIX_META[e.affix];
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 6.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Telegraph lines (#049 clear windup before shooting/dashing!)
    if (e.telegraphFrames > 0) {
      ctx.strokeStyle = e.archetype === 'bolt' ? '#a985ff' : '#ff5e4d';
      ctx.lineWidth = e.telegraphFrames < 10 ? 2.8 : 1.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(e.telegraphAngle) * 180, Math.sin(e.telegraphAngle) * 180);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const r = e.radius;
    const sprite = this.sprites?.get(ARCHETYPE_TO_SPRITE[e.archetype]);
    if (sprite) {
      const bob = 1 + Math.sin(nowSec * 6.5 + e.id) * 0.04;
      const sz = r * 3.55;
      ctx.save();
      ctx.scale(bob * sq.sx, (2 - bob) * sq.sy);
      this.drawSpriteFrame(
        ctx,
        sprite,
        resolveEnemyFrame(e, nowSec),
        sz,
        e.hitFlashFrames > 0,
        e.facing ?? 1,
      );
      ctx.restore();
    } else {
      ctx.save();
      ctx.scale(sq.sx, sq.sy);
      // Procedural fallback per archetype (#204, #122)
      ctx.fillStyle = e.hitFlashFrames > 0 ? '#ffffff' : cfg.color;
      ctx.strokeStyle = cfg.accent;
      ctx.lineWidth = 2;

      ctx.beginPath();
      if (e.archetype === 'moth') {
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.95, r * 0.85);
        ctx.lineTo(-r * 0.95, r * 0.85);
      } else if (e.archetype === 'feather') {
        ctx.moveTo(0, -r * 1.2);
        ctx.lineTo(r, r * 0.4);
        ctx.lineTo(0, r * 0.15);
        ctx.lineTo(-r, r * 0.4);
      } else if (e.archetype === 'iron') {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      } else if (e.archetype === 'bolt') {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const rad = i % 2 === 0 ? r * 1.15 : r * 0.55;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      } else {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Armor indicator ring on unbroken 铁甲妖
    if (cfg.armorReduction > 0 && !e.armorBroken) {
      ctx.strokeStyle = '#d8b366';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r + 3.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Lock-on talisman corner brackets when inside player's charge ring
    if (e.lockedByRing) {
      const ringGolden =
        engine.player.chargeRatio >= engine.getSweetSpotThreshold() && engine.isGoldenEarnedNow();
      drawTalismanLockBrackets(ctx, 0, 0, r, ringGolden, nowSec);
    }

    // Special encounter overhead tags (keg / treasure_imp / elite crown)
    if (e.specialKind === 'keg') {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.strokeStyle = '#09080c';
      ctx.lineWidth = 2.6;
      ctx.strokeText('爆', 0, -r - 11);
      ctx.fillStyle = '#ffd463';
      ctx.fillText('爆', 0, -r - 11);
    } else if (e.specialKind === 'treasure_imp') {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 11px "PingFang SC", sans-serif';
      ctx.strokeStyle = '#09080c';
      ctx.lineWidth = 2.6;
      ctx.strokeText('宝', 0, -r - 12);
      ctx.fillStyle = '#ffd463';
      ctx.fillText('宝', 0, -r - 12);
      const frac = Math.max(0, Math.min(1, (e.fleeTimerSec ?? 0) / TREASURE_IMP_REWARD.fleeDurationSec));
      ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.fillRect(-r, -r - 5, r * 2, 2.5);
      ctx.fillStyle = '#ffd463';
      ctx.fillRect(-r, -r - 5, r * 2 * frac, 2.5);
    } else if (e.specialKind === 'elite' && e.affix) {
      const meta = ELITE_AFFIX_META[e.affix];
      const cy = -r - 10;
      ctx.fillStyle = meta.color;
      ctx.strokeStyle = '#09080c';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-7, cy + 4);
      ctx.lineTo(-5, cy - 3);
      ctx.lineTo(0, cy + 1);
      ctx.lineTo(5, cy - 3);
      ctx.lineTo(7, cy + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 10.5px "PingFang SC", sans-serif';
      ctx.lineWidth = 2.4;
      ctx.strokeText(meta.label, 0, cy - 8);
      ctx.fillText(meta.label, 0, cy - 8);
    }

    // Slowed status indicator (Kapibula / Ma Nong Jun)
    if ((e.slowFrames ?? 0) > 0) {
      ctx.strokeStyle = '#6cf7c5';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // AFK Enraged aura indicator (1.35x speed)
    if ((e.enragedFrames ?? 0) > 0) {
      ctx.strokeStyle = '#ff3b5c';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(0, 0, r + 7.5 + Math.sin(nowSec * 14) * 1.2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Small HP bar if damaged
    if (e.hp < e.maxHp) {
      const bw = r * 2;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
      ctx.fillRect(-bw / 2, r + 6, bw, 3.5);
      ctx.fillStyle = cfg.accent;
      ctx.fillRect(-bw / 2, r + 6, bw * Math.max(0, e.hp / e.maxHp), 3.5);
    }

    ctx.restore();
  }

  private drawBoss(ctx: CanvasRenderingContext2D, engine: GameEngine, nowSec: number): void {
    const b = engine.boss;
    const bossId = b.bossId ?? 'boss_xuanming';
    const bossDef = BOSS_MAP[bossId];
    const rt = engine.bossRuntime;
    const jitterX =
      engine.hitStopFrames > 0 && b.hitFlashFrames > 0
        ? computeHitStopJitter(engine.hitStopFrames, engine.hitStopMaxFrames, 4.5, 53)
        : 0;
    const sq = computeHitSquash(b.hitFlashFrames, 6, this.squashScratch);

    ctx.save();
    ctx.translate(b.x + jitterX, b.y);
    drawGroundShadow(ctx, 0, b.radius * 0.9, b.radius * 1.12, b.radius * 0.44, 0.46);

    // Beam telegraph or active beam (玄冥魔尊)
    if (b.beamTelegraphFrames > 0) {
      ctx.strokeStyle = 'rgba(255, 88, 74, 0.75)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(b.beamAngle) * 700, Math.sin(b.beamAngle) * 700);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (b.beamActiveFrames > 0) {
      ctx.strokeStyle = '#ff4d42';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(b.beamAngle) * 700, Math.sin(b.beamAngle) * 700);
      ctx.stroke();

      ctx.strokeStyle = '#fff3d1';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(b.beamAngle) * 700, Math.sin(b.beamAngle) * 700);
      ctx.stroke();
    }

    // Rotating Boss halo
    ctx.save();
    ctx.rotate(nowSec * (b.weakFrames > 0 ? 0.3 : 1.3));
    ctx.strokeStyle = b.weakFrames > 0 ? '#ffd463' : bossDef.accentColor;
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (b.radius + 4), Math.sin(a) * (b.radius + 4));
      ctx.lineTo(Math.cos(a) * (b.radius + 13), Math.sin(a) * (b.radius + 13));
      ctx.stroke();
    }
    ctx.restore();

    // Phase 2 counter-rotating crimson rage halo
    if (b.phase2) {
      ctx.save();
      ctx.rotate(-nowSec * (b.weakFrames > 0 ? 0.5 : 2.1));
      ctx.strokeStyle = '#ff5c8a';
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2.3;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (b.radius + 15), Math.sin(a) * (b.radius + 15));
        ctx.lineTo(Math.cos(a) * (b.radius + 22), Math.sin(a) * (b.radius + 22));
        ctx.stroke();
      }
      ctx.restore();
    }

    this.sprites?.ensureBossLoaded(bossDef.spriteKey);
    const bossSprite = this.sprites?.get(bossDef.spriteKey) ?? this.sprites?.get('boss_xuanming');
    if (bossSprite) {
      const sz = b.radius * 3.55;
      const hoverPulse = 1 + Math.sin(nowSec * 3.6) * 0.025;
      ctx.save();
      ctx.scale(hoverPulse * sq.sx, hoverPulse * sq.sy);
      this.drawSpriteFrame(
        ctx,
        bossSprite,
        resolveBossFrame(b, nowSec),
        sz,
        b.hitFlashFrames > 0,
        1,
      );
      ctx.restore();
      if (b.weakFrames > 0) {
        ctx.strokeStyle = '#ffd463';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius + 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle =
        b.hitFlashFrames > 0 ? '#ffffff' : b.weakFrames > 0 ? '#4d3a1a' : bossDef.primaryColor;
      ctx.strokeStyle =
        b.weakFrames > 0 ? '#ffd463' : b.phase2 ? '#ff5c8a' : bossDef.accentColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rad = i % 2 === 0 ? b.radius : b.radius * 0.78;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8e6ff';
      ctx.font = 'bold 14px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.weakFrames > 0 ? '破' : bossDef.name.slice(0, 1), 0, 1);
    }

    // 青铜镇墓尊: 3 orbiting curved bronze shield arcs
    if (rt && rt.bossId === 'boss_zhenmu' && b.weakFrames <= 0 && rt.shieldAngles.length > 0) {
      const shieldR = b.radius + 14;
      for (const ang of rt.shieldAngles) {
        ctx.strokeStyle = '#d8b366';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 0, shieldR, ang - rt.shieldArcHalfRad, ang + rt.shieldArcHalfRad);
        ctx.stroke();
        ctx.strokeStyle = '#3b2c12';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, shieldR + 2.5, ang - rt.shieldArcHalfRad, ang + rt.shieldArcHalfRad);
        ctx.stroke();
      }
    }

    // 太虚劫雷尊: Yin / Yang polarity barrier ring
    if (rt && rt.bossId === 'boss_jielei' && rt.polarity.active && !rt.polarity.broken && b.weakFrames <= 0) {
      const isYin = rt.polarity.phase === 'yin';
      const polColor = isYin ? '#9a7bff' : '#ffd463';
      ctx.strokeStyle = polColor;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = polColor;
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isYin ? '阴极护盾' : '阳极护盾', 0, -b.radius - 20);
    }

    if (b.phase2) {
      ctx.strokeStyle = 'rgba(255, 92, 138, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius + (b.weakFrames > 0 ? 7.5 : 4.5), 0, Math.PI * 2);
      ctx.stroke();
    }

    if (b.lockedByRing) {
      const ringGolden =
        engine.player.chargeRatio >= engine.getSweetSpotThreshold() && engine.isGoldenEarnedNow();
      drawTalismanLockBrackets(ctx, 0, 0, b.radius + 2, ringGolden, nowSec);
    }

    ctx.restore();
  }

  private drawBossArenaEffects(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    nowSec: number,
  ): void {
    const rt = engine.bossRuntime;
    const b = engine.boss;
    if (!rt || !b.active) return;

    // 1. 归墟海皇: tidal push + abyssal vortex + tentacle cone
    if (rt.tidalPush.active) {
      const warn = rt.tidalPush.warnFrames > 0;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(Math.atan2(rt.tidalPush.dirY, rt.tidalPush.dirX));
      ctx.strokeStyle = warn ? 'rgba(108, 230, 193, 0.45)' : 'rgba(92, 184, 230, 0.75)';
      ctx.lineWidth = warn ? 2.2 : 5;
      for (let k = -2; k <= 2; k++) {
        const yOff = k * 42;
        ctx.beginPath();
        ctx.moveTo(40, yOff);
        ctx.lineTo(360, yOff);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (rt.vortex.active) {
      ctx.save();
      ctx.translate(rt.vortex.x, rt.vortex.y);
      ctx.rotate(nowSec * 3.5);
      ctx.strokeStyle = 'rgba(108, 230, 193, 0.45)';
      ctx.lineWidth = 2.2;
      for (let ring = 1; ring <= 3; ring++) {
        const rr = (rt.vortex.radius * ring) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, rr, ring * 0.7, ring * 0.7 + Math.PI * 1.4);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (rt.tentacleCone.active) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.fillStyle =
        rt.tentacleCone.warnFrames < 14
          ? 'rgba(108, 230, 193, 0.28)'
          : 'rgba(92, 184, 230, 0.14)';
      ctx.strokeStyle = '#6ce6c1';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(
        0,
        0,
        rt.tentacleCone.range,
        rt.tentacleCone.angle - rt.tentacleCone.halfArcRad,
        rt.tentacleCone.angle + rt.tentacleCone.halfArcRad,
      );
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 2. 青铜镇墓尊: linked curse-lantern totems
    for (const totem of rt.totems) {
      ctx.save();
      ctx.strokeStyle = 'rgba(216, 179, 102, 0.42)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(totem.x, totem.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.translate(totem.x, totem.y);
      ctx.fillStyle = totem.hitFlashFrames > 0 ? '#ffffff' : '#3a2c1a';
      ctx.strokeStyle = '#d8b366';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, totem.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#c28bff';
      ctx.beginPath();
      ctx.arc(0, 0, totem.radius * 0.45 + Math.sin(nowSec * 7) * 1.5, 0, Math.PI * 2);
      ctx.fill();

      const bw = totem.radius * 2.1;
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(-bw / 2, totem.radius + 6, bw, 4);
      ctx.fillStyle = '#d8b366';
      ctx.fillRect(-bw / 2, totem.radius + 6, bw * Math.max(0, totem.hp / totem.maxHp), 4);
      ctx.restore();
    }

    // 3. 焚天熔岩龙: dive lane telegraph & lingering lava pools
    for (const pool of rt.lavaPools) {
      const fade = Math.min(1, pool.lifeFrames / 30);
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(pool.x, pool.y);
      ctx.fillStyle = 'rgba(255, 92, 46, 0.28)';
      ctx.strokeStyle = '#ff964f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, pool.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (rt.dive.phase === 'telegraph' || rt.dive.phase === 'dashing') {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(Math.atan2(rt.dive.dirY, rt.dive.dirX));
      ctx.fillStyle =
        rt.dive.phase === 'dashing'
          ? 'rgba(255, 110, 64, 0.28)'
          : 'rgba(255, 150, 79, 0.14)';
      ctx.strokeStyle = '#ff964f';
      ctx.lineWidth = 2;
      ctx.fillRect(0, -b.radius, 420, b.radius * 2);
      ctx.strokeRect(0, -b.radius, 420, b.radius * 2);
      ctx.restore();
    }

    // 4. 太虚劫雷尊: checkerboard lightning grid
    if (rt.lightningGrid.active) {
      const grid = rt.lightningGrid;
      const flashing = grid.flashFrames > 0;
      const urgent = !flashing && grid.warnFrames < 18;
      ctx.save();
      for (let r = 0; r < grid.rows; r++) {
        for (let c = 0; c < grid.cols; c++) {
          const cx = (c + 0.5) * grid.cellWidth;
          const cy = (r + 0.5) * grid.cellHeight;
          if (isCellSafeInLightningGrid(grid, cx, cy)) continue;
          const rx = c * grid.cellWidth;
          const ry = r * grid.cellHeight;
          ctx.fillStyle = flashing
            ? 'rgba(255, 212, 99, 0.38)'
            : urgent
              ? 'rgba(255, 92, 71, 0.22)'
              : 'rgba(154, 123, 255, 0.14)';
          ctx.strokeStyle = flashing ? '#ffffff' : urgent ? '#ff5c47' : 'rgba(255, 212, 99, 0.45)';
          ctx.lineWidth = flashing ? 2.5 : 1.2;
          ctx.fillRect(rx + 2, ry + 2, grid.cellWidth - 4, grid.cellHeight - 4);
          ctx.strokeRect(rx + 2, ry + 2, grid.cellWidth - 4, grid.cellHeight - 4);
        }
      }
      ctx.restore();
    }
  }

  private drawHeartDemon(
    ctx: CanvasRenderingContext2D,
    _engine: GameEngine,
    demon: HeartDemonState,
    nowSec: number,
  ): void {
    ctx.save();
    ctx.translate(demon.x, demon.y);
    drawGroundShadow(ctx, 0, demon.radius * 0.86, demon.radius * 0.95, demon.radius * 0.4, 0.4);

    // Purple flame aura (zero shadowBlur)
    const auraPulse = 1 + Math.sin(nowSec * 9) * 0.08;
    ctx.fillStyle = 'rgba(180, 76, 255, 0.22)';
    ctx.beginPath();
    ctx.arc(0, 0, (demon.radius + 10) * auraPulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = demon.auraColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, demon.radius + 5, 0, Math.PI * 2);
    ctx.stroke();

    if (demon.telegraphFrames > 0) {
      ctx.strokeStyle = '#d488ff';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(demon.telegraphAngle) * 150, Math.sin(demon.telegraphAngle) * 150);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const heroDef = HERO_MAP[demon.heroId];
    const spriteKey = heroDef.stageSpriteKeys[demon.stage] as SpriteKey;
    const demonSprite =
      this.sprites?.get(spriteKey) ??
      this.sprites?.get(EVOLUTION_MAP[demon.stage].spriteKey) ??
      this.sprites?.get('player');
    if (demonSprite) {
      this.drawSpriteFrame(
        ctx,
        demonSprite,
        resolvePlayerFrame(
          { hurtFrames: 0, recoilFrames: 0, charging: demon.telegraphFrames > 0 },
          nowSec,
          demonSprite.frames,
        ),
        demon.radius * 3.6,
        demon.hitFlashFrames > 0,
        demon.facing,
      );
    } else {
      ctx.fillStyle = demon.hitFlashFrames > 0 ? '#ffffff' : demon.auraSecondaryColor;
      ctx.strokeStyle = demon.auraColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, demon.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // HP bar + tag
    const bw = demon.radius * 2.4;
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(-bw / 2, demon.radius + 6, bw, 4);
    ctx.fillStyle = demon.auraColor;
    ctx.fillRect(-bw / 2, demon.radius + 6, bw * Math.max(0, demon.hp / demon.maxHp), 4);

    ctx.fillStyle = '#e5b8ff';
    ctx.font = 'bold 12px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(demon.name, 0, -demon.radius - 14);
    ctx.restore();
  }

  private drawWorldProps(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    camX: number,
    camY: number,
    vw: number,
    vh: number,
    nowSec: number,
  ): void {
    const assets = this.sprites?.getBiomeAssets(engine.activeBiome);
    const seaTidalWarn =
      engine.boss.active && (engine.bossRuntime?.tidalPush?.warnFrames ?? 0) > 0;
    const volcanoTelegraph =
      engine.boss.active && engine.bossRuntime?.dive?.phase === 'telegraph';
    const chargeRadius = engine.player.charging ? engine.getCurrentRingRadius() : 0;

    for (const prop of engine.worldProps) {
      const drawSz = prop.size * 1.18;
      if (!this.isInView(prop.x, prop.y, drawSz + (seaTidalWarn ? 240 : 60), camX, camY, vw, vh)) {
        continue;
      }

      const resolvedCol = resolvePropCollider(prop);
      const col =
        prop.solid !== undefined
          ? {
              solid: prop.solid,
              colliderRadius: prop.colliderRadius ?? resolvedCol.colliderRadius,
              role: prop.role ?? resolvedCol.role,
            }
          : resolvedCol;

      // 1. Sea shelter shadow cone behind solid anchors during Boss tidalPush windup
      if (seaTidalWarn && prop.biomeId === 'sea' && col.solid && col.colliderRadius > 0) {
        const vx = prop.x - engine.boss.x;
        const vy = prop.y - engine.boss.y;
        const dp = Math.hypot(vx, vy);
        if (dp > col.colliderRadius + 1) {
          const centerAng = Math.atan2(vy, vx);
          const halfCone = Math.asin(Math.min(1, col.colliderRadius / dp));
          const coneLen = 220;
          const pulse = 0.78 + Math.sin(nowSec * 9) * 0.22;
          ctx.save();
          ctx.translate(engine.boss.x, engine.boss.y);
          ctx.fillStyle = `rgba(108, 230, 193, ${(0.18 * pulse).toFixed(3)})`;
          ctx.strokeStyle = `rgba(108, 230, 193, ${(0.65 * pulse).toFixed(3)})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, 0, dp, centerAng - halfCone, centerAng + halfCone);
          ctx.arc(0, 0, dp + coneLen, centerAng + halfCone, centerAng - halfCone, true);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();

          const ux = vx / dp;
          const uy = vy / dp;
          ctx.save();
          ctx.fillStyle = '#6ce6c1';
          ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            '避潮区',
            prop.x + ux * (col.colliderRadius + 24),
            prop.y + uy * (col.colliderRadius + 24),
          );
          ctx.restore();
        }
      }

      // 2. Crypt cauldron jade resonance preview while charging near cauldron
      if (engine.player.charging && col.role === 'cauldron' && col.colliderRadius > 0) {
        const distToPlayer = Math.hypot(engine.player.x - prop.x, engine.player.y - prop.y);
        if (chargeRadius + col.colliderRadius + 28 >= distToPlayer) {
          const pulseRadius = Math.max(84, Math.round(prop.size * 1.5));
          const pulse = 0.5 + 0.5 * Math.sin(nowSec * 10);
          ctx.save();
          ctx.fillStyle = `rgba(89, 210, 176, ${(0.08 + pulse * 0.06).toFixed(3)})`;
          ctx.strokeStyle = `rgba(108, 230, 193, ${(0.55 + pulse * 0.35).toFixed(3)})`;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 5]);
          ctx.beginPath();
          ctx.arc(prop.x, prop.y, pulseRadius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#9ef5dd';
          ctx.font = 'bold 11.5px "PingFang SC", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('共鸣区', prop.x, prop.y - col.colliderRadius - 14);
          ctx.restore();
        }
      }

      // Soft grounding shadow ellipse
      ctx.fillStyle = 'rgba(6, 7, 10, 0.45)';
      ctx.beginPath();
      ctx.ellipse(prop.x, prop.y + drawSz * 0.32, drawSz * 0.34, drawSz * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();

      if (col.solid && col.colliderRadius > 0) {
        const cr = col.colliderRadius;
        ctx.save();
        ctx.strokeStyle =
          prop.biomeId === 'crypt'
            ? 'rgba(89, 210, 176, 0.42)'
            : prop.biomeId === 'volcano'
              ? 'rgba(255, 150, 79, 0.42)'
              : 'rgba(216, 179, 102, 0.36)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(prop.x, prop.y, cr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      const img = assets?.props[prop.variant] ?? null;
      if (img) {
        ctx.save();
        ctx.globalAlpha = 0.88;
        ctx.drawImage(
          img as unknown as CanvasImageSource,
          prop.x - drawSz / 2,
          prop.y - drawSz / 2,
          drawSz,
          drawSz,
        );
        ctx.restore();
      } else {
        ctx.fillStyle = 'rgba(54, 58, 68, 0.72)';
        ctx.strokeStyle = 'rgba(216, 179, 102, 0.28)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(prop.x, prop.y, drawSz * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 3. Volcano obsidian pillar amber target ring during Boss dive telegraph
      if (
        volcanoTelegraph &&
        prop.biomeId === 'volcano' &&
        col.role === 'pillar' &&
        col.colliderRadius > 0 &&
        Math.hypot(prop.x - engine.boss.x, prop.y - engine.boss.y) <= 620
      ) {
        const pulse = 0.5 + 0.5 * Math.sin(nowSec * 12);
        const ringR = col.colliderRadius + 8 + pulse * 6;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 174, 82, ${(0.58 + pulse * 0.38).toFixed(3)})`;
        ctx.lineWidth = 2.4;
        ctx.setLineDash([7, 4]);
        ctx.beginPath();
        ctx.arc(prop.x, prop.y, ringR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#ffd463';
        ctx.font = 'bold 12px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('引撞!', prop.x, prop.y - col.colliderRadius - 14);
        ctx.restore();
      }
    }
  }

  private drawRoundedPill(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    rad: number,
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.arcTo(x + w, y, x + w, y + rad, rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
    ctx.lineTo(x + rad, y + h);
    ctx.arcTo(x, y + h, x, y + h - rad, rad);
    ctx.lineTo(x, y + rad);
    ctx.arcTo(x, y, x + rad, y, rad);
    ctx.closePath();
  }

  private drawWorldEventPill(
    ctx: CanvasRenderingContext2D,
    line1: string,
    color1: string,
    line2: string,
    color2: string,
    borderColor: string,
    centerY: number,
  ): void {
    ctx.save();
    ctx.font = 'bold 13px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w1 = ctx.measureText(line1).width;
    const w2 = ctx.measureText(line2).width;
    const pillW = Math.max(w1, w2) + 18;
    const pillH = 38;
    const pillX = -pillW * 0.5;
    const pillY = centerY - pillH * 0.5;

    ctx.fillStyle = 'rgba(10, 12, 18, 0.86)';
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.4;
    this.drawRoundedPill(ctx, pillX, pillY, pillW, pillH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color1;
    ctx.fillText(line1, 0, centerY - 8.5);
    ctx.fillStyle = color2;
    ctx.fillText(line2, 0, centerY + 9.5);
    ctx.restore();
  }

  private drawWorldEvents(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    camX: number,
    camY: number,
    vw: number,
    vh: number,
    nowSec: number,
  ): void {
    const worldAtlas = this.sprites?.getAtlas('world_objects');
    for (const ev of engine.worldEvents) {
      if (!this.isInView(ev.x, ev.y, ev.radius + 54, camX, camY, vw, vh)) continue;
      ctx.save();
      ctx.translate(ev.x, ev.y);
      if (ev.kind === 'spring') {
        const pulse = 1 + Math.sin(nowSec * 3.4) * 0.05;
        const r = ev.radius * pulse;
        ctx.fillStyle = engine.playerInSpring
          ? 'rgba(89, 210, 176, 0.22)'
          : 'rgba(89, 210, 176, 0.11)';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        if (worldAtlas) {
          drawAtlasIcon(ctx, worldAtlas, WORLD_OBJECT_INDEX.spring, 0, 0, r * 1.45, {
            alpha: engine.playerInSpring ? 0.96 : 0.85,
          });
        } else {
          ctx.strokeStyle = 'rgba(176, 250, 232, 0.45)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (engine.playerInSpring) {
          for (let k = 0; k < 2; k++) {
            const phase = (nowSec * 1.35 + k * 0.5) % 1;
            const rippleR = r * (0.45 + phase * 0.78);
            ctx.save();
            ctx.globalAlpha = (1 - phase) * 0.68;
            ctx.strokeStyle = '#9ef5dd';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, rippleR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }

        ctx.strokeStyle = engine.playerInSpring ? '#6ce6c1' : 'rgba(89, 210, 176, 0.65)';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, r, nowSec * 0.6, nowSec * 0.6 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        const absorbCap = ev.maxAbsorbSec ?? TUNING.springAbsorbDurationSec;
        const absorbRatio = Math.max(0, Math.min(1, (ev.absorbSec ?? 0) / Math.max(0.1, absorbCap)));
        if (absorbRatio > 0.01) {
          ctx.strokeStyle = '#ffd463';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(0, 0, r + 4, -Math.PI / 2, -Math.PI / 2 + absorbRatio * Math.PI * 2);
          ctx.stroke();
        }

        this.drawWorldEventPill(
          ctx,
          '聚灵泉',
          '#9ef5dd',
          engine.playerInSpring
            ? `汲取化灵 ${Math.round(absorbRatio * 100)}%`
            : '站入1.2秒化 buff',
          engine.playerInSpring ? '#ffd463' : '#6ce6c1',
          engine.playerInSpring ? '#ffd463' : '#59d2b0',
          -r - 24,
        );
      } else if (ev.kind === 'shrine') {
        const pulse = 1 + Math.sin(nowSec * 4.2) * 0.05;
        const r = ev.radius * pulse;
        const inShrine = engine.playerInShrine;
        ctx.fillStyle = inShrine ? 'rgba(217, 155, 255, 0.24)' : 'rgba(217, 155, 255, 0.11)';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#ffd463';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
          const a = nowSec * 0.9 + (k * Math.PI) / 2;
          const px = Math.cos(a) * 18;
          const py = Math.sin(a) * 18;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();

        ctx.strokeStyle = inShrine ? '#ffd463' : 'rgba(217, 155, 255, 0.78)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([8, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, r, -nowSec * 0.7, -nowSec * 0.7 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        const absorbCap = ev.maxAbsorbSec ?? SHRINE_ABSORB_SEC;
        const absorbRatio = Math.max(0, Math.min(1, (ev.absorbSec ?? 0) / Math.max(0.1, absorbCap)));
        if (absorbRatio > 0.01) {
          ctx.strokeStyle = '#ffd463';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(0, 0, r + 4.5, -Math.PI / 2, -Math.PI / 2 + absorbRatio * Math.PI * 2);
          ctx.stroke();
        }
        this.drawWorldEventPill(
          ctx,
          '天机坛',
          '#e8c7ff',
          inShrine ? `启坛感应 ${Math.round(absorbRatio * 100)}%` : '站入0.9秒择誓约',
          inShrine ? '#ffd463' : '#d99bff',
          inShrine ? '#ffd463' : '#d99bff',
          -r - 24,
        );
      } else {
        const flash = ev.hitFlashFrames > 0;
        const r = ev.radius;
        ctx.fillStyle = 'rgba(10, 8, 12, 0.6)';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.55, r * 0.85, r * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();

        if (worldAtlas) {
          const oreIdx =
            ev.hp < ev.maxHp
              ? WORLD_OBJECT_INDEX.ore_cracked
              : WORLD_OBJECT_INDEX.ore_full;
          drawAtlasIcon(ctx, worldAtlas, oreIdx, 0, -2, r * 2.55, { useFlash: flash });
        } else {
          ctx.fillStyle = flash ? '#ffffff' : '#632928';
          ctx.strokeStyle = '#ffd463';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.lineTo(r * 0.88, -r * 0.25);
          ctx.lineTo(r * 0.72, r * 0.72);
          ctx.lineTo(-r * 0.72, r * 0.72);
          ctx.lineTo(-r * 0.88, -r * 0.25);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = flash ? '#ffffff' : '#ff7b5c';
          ctx.beginPath();
          ctx.moveTo(0, -r * 0.72);
          ctx.lineTo(r * 0.42, 0);
          ctx.lineTo(0, r * 0.42);
          ctx.lineTo(-r * 0.42, 0);
          ctx.closePath();
          ctx.fill();
        }

        this.drawWorldEventPill(
          ctx,
          `赤晶矿 ${ev.hp}/${ev.maxHp}`,
          '#ffd463',
          '破阵炸碎掉材料',
          '#ffb094',
          '#ff7b5c',
          -r - 25,
        );
      }
      ctx.restore();
    }
  }

  private drawBossHudBar(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    hudLayout: ReturnType<typeof computeGameplayHudLayout>,
  ): void {
    const b = engine.boss;
    const bossDef = BOSS_MAP[b.bossId ?? 'boss_xuanming'];
    const layout = hudLayout.boss;
    const { panelRect, barX, barY, barW, titleY } = layout;
    const phaseTag = b.phase2 ? ' · 二阶狂化' : '';

    drawRecessedWell(ctx, panelRect, {
      radius: 10,
      fill: 'rgba(11, 10, 14, 0.88)',
      stroke: b.weakFrames > 0 ? '#ffd463' : b.phase2 ? 'rgba(255, 92, 138, 0.6)' : 'rgba(224, 79, 98, 0.45)',
      lineWidth: 1.3,
    });

    ctx.fillStyle = b.weakFrames > 0 ? '#ffd463' : b.phase2 ? '#ff8aa8' : '#f2dfba';
    ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      b.weakFrames > 0
        ? `${bossDef.name}${phaseTag} · 破防虚弱!`
        : `${bossDef.title} · ${bossDef.name}${phaseTag}`,
      barX + barW / 2,
      titleY,
      barW + 4,
    );

    ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
    ctx.fillRect(barX, barY, barW, 8);
    const hpRatio = Math.max(0, b.hp / Math.max(1, b.maxHp));
    const trailRatio = Math.max(hpRatio, Math.min(1, engine.bossTrailHpRatio));
    if (trailRatio > hpRatio + 0.002) {
      ctx.fillStyle = '#fff2bd';
      ctx.fillRect(barX, barY, barW * trailRatio, 8);
    }
    ctx.fillStyle = b.phase2 ? '#ff5c8a' : '#e04f62';
    ctx.fillRect(barX, barY, barW * hpRatio, 8);

    // 50% vertical phase-threshold notch on the Boss HP bar
    const notchX = Math.round(barX + barW * BOSS_CONFIG.phase2Threshold);
    ctx.fillStyle = '#0c0b0f';
    ctx.fillRect(notchX - 1.5, barY - 1, 3, 10);
    ctx.fillStyle = b.phase2 ? '#ff5c8a' : '#ffd463';
    ctx.fillRect(notchX - 0.5, barY - 1, 1.5, 10);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.fillRect(barX, barY + 10, barW, 4);
    ctx.fillStyle = b.weakFrames > 0 ? '#ffd463' : '#a985ff';
    const staggerRatio =
      b.weakFrames > 0
        ? b.weakFrames / (BOSS_CONFIG.weakDurationSec * 60)
        : b.stagger / b.maxStagger;
    ctx.fillRect(barX, barY + 10, barW * Math.min(1, staggerRatio), 4);
  }

  private drawOffscreenIndicators(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    camX: number,
    camY: number,
    vw: number,
    vh: number,
    zoom: number,
    hudLayout: ReturnType<typeof computeGameplayHudLayout>,
  ): void {
    const padX = 28;
    const bossBottom = engine.boss.active ? hudLayout.boss.bottomY + 10 : 0;
    const minY = Math.max(
      engine.viewport.safeTop + 98,
      hudLayout.hasCapsule ? engine.viewport.capsuleBottom + 18 : engine.viewport.safeTop + 98,
      bossBottom,
    );
    const maxY = engine.viewport.height - engine.viewport.safeBottom - 36;
    const rightMinimapBottom = hudLayout.rightClusterBottom + 10;
    const rightSafeLimit = hudLayout.rightClusterLeft - 10;
    const cx = vw * 0.5;
    const cy = vh * 0.5;
    const nowSec = engine.platform.now() * 0.001;

    const drawMarker = (
      wx: number,
      wy: number,
      color: string,
      tag: string,
      pulse = false,
    ) => {
      const sx = (wx - camX) * zoom;
      const sy = (wy - camY) * zoom;
      if (sx >= 14 && sx <= vw - 14 && sy >= minY - 12 && sy <= maxY + 12) return;
      const ang = Math.atan2(sy - cy, sx - cx);
      let px = Math.max(padX, Math.min(vw - padX, sx));
      const py = Math.max(minY, Math.min(maxY, sy));
      if (px > rightSafeLimit && py < rightMinimapBottom) {
        px = rightSafeLimit;
      }
      const scale = pulse ? 1 + Math.sin(nowSec * 8) * 0.14 : 1;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.scale(scale, scale);
      ctx.fillStyle = color;
      ctx.strokeStyle = '#0c0c10';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(10.5, 0);
      ctx.lineTo(-6.5, -6.5);
      ctx.lineTo(-6.5, 6.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.font = 'bold 13px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(tag).width;
      const pillW = tw + 12;
      const pillH = 20;
      const tagCenterY = py + (py > cy ? -20 : 20);
      const pillY = Math.max(minY - 8, Math.min(maxY + 8 - pillH, tagCenterY - pillH / 2));
      const pillMaxX = pillY < rightMinimapBottom ? rightSafeLimit - pillW : vw - pillW - 6;
      const pillX = Math.max(6, Math.min(pillMaxX, px - pillW / 2));

      drawRoundRect(
        ctx,
        { x: pillX, y: pillY, w: pillW, h: pillH },
        6,
        'rgba(10, 11, 16, 0.9)',
        color,
        1.2,
      );

      ctx.fillStyle = color;
      ctx.fillText(tag, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
      ctx.restore();
    };

    // Highest-priority pulsing gold indicator for Tribulation Altar
    const t = engine.tribulation;
    if (t.altarX > 0 && (t.mode === 'altar_wait' || t.mode === 'active')) {
      drawMarker(t.altarX, t.altarY, '#ffd463', '渡劫坛', true);
    }

    if (engine.boss.active) {
      drawMarker(engine.boss.x, engine.boss.y, '#eb6ad2', '魔尊');
    }
    if (engine.rushWarningDirAngle !== null) {
      const ang = engine.rushWarningDirAngle;
      drawMarker(
        engine.player.x + Math.cos(ang) * 420,
        engine.player.y + Math.sin(ang) * 420,
        '#ff964f',
        '妖潮!',
        true,
      );
    }
    for (const e of engine.enemies) {
      if (e.specialKind === 'treasure_imp') {
        drawMarker(e.x, e.y, '#ffd463', '聚宝灵童', true);
      }
    }
    for (const ev of engine.worldEvents) {
      drawMarker(
        ev.x,
        ev.y,
        ev.kind === 'spring' ? '#59d2b0' : ev.kind === 'shrine' ? '#d99bff' : '#ff7b5c',
        ev.kind === 'spring' ? '聚灵泉' : ev.kind === 'shrine' ? '天机坛' : '赤晶矿',
        ev.kind === 'shrine',
      );
    }
  }

  private drawMiniMap(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    viewW: number,
    viewH: number,
    hudLayout: ReturnType<typeof computeGameplayHudLayout>,
  ): void {
    const { x: mx, y: my, w: mapW, h: mapH } = hudLayout.miniMapRect;
    const sx = mapW / Math.max(1, engine.camera.worldWidth);
    const sy = mapH / Math.max(1, engine.camera.worldHeight);
    const biomeCfg = BIOME_MAP[engine.activeBiome];
    const nowSec = engine.platform.now() * 0.001;

    ctx.save();
    ctx.fillStyle = 'rgba(10, 11, 15, 0.72)';
    ctx.strokeStyle = biomeCfg.borderColor;
    ctx.lineWidth = 1;
    ctx.fillRect(mx, my, mapW, mapH);
    ctx.globalAlpha = 0.6;
    ctx.strokeRect(mx, my, mapW, mapH);
    ctx.globalAlpha = 1;

    // Camera viewport window rectangle (zoom-aware)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(
      mx + engine.camera.x * sx,
      my + engine.camera.y * sy,
      viewW * sx,
      viewH * sy,
    );

    // Events
    for (const ev of engine.worldEvents) {
      ctx.fillStyle = ev.kind === 'spring' ? '#59d2b0' : ev.kind === 'shrine' ? '#d99bff' : '#ff7b5c';
      ctx.fillRect(mx + ev.x * sx - 1.5, my + ev.y * sy - 1.5, 3, 3);
    }

    // Tribulation Altar pulsing golden marker
    const t = engine.tribulation;
    if (t.altarX > 0 && (t.mode === 'altar_wait' || t.mode === 'active')) {
      const ax = mx + t.altarX * sx;
      const ay = my + t.altarY * sy;
      const pulseR = 3.2 + Math.sin(nowSec * 7) * 1.1;
      ctx.strokeStyle = '#ffd463';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(ax, ay, pulseR + 1.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#fff3b8';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + nowSec * 1.5;
        const rad = i % 2 === 0 ? pulseR : pulseR * 0.45;
        const px = ax + Math.cos(a) * rad;
        const py = ay + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }

    // Enemies
    ctx.fillStyle = 'rgba(255, 92, 71, 0.85)';
    for (const e of engine.enemies) {
      ctx.fillRect(mx + e.x * sx - 1, my + e.y * sy - 1, 2, 2);
    }

    // Boss
    if (engine.boss.active) {
      ctx.fillStyle = '#eb6ad2';
      ctx.beginPath();
      ctx.arc(mx + engine.boss.x * sx, my + engine.boss.y * sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player
    ctx.fillStyle = '#ffd463';
    ctx.beginPath();
    ctx.arc(mx + engine.player.x * sx, my + engine.player.y * sy, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawBullets(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    camX: number,
    camY: number,
    vw: number,
    vh: number,
    nowSec: number,
  ): void {
    const bulletSlowed = ((engine as EngineWorldExt).bulletSlowTimer ?? 0) > 0;
    for (const b of engine.bullets) {
      if (!this.isInView(b.x, b.y, b.radius + 18, camX, camY, vw, vh)) continue;
      const r = b.radius;
      const ang = Math.atan2(b.vy, b.vx);
      const spikeRot = nowSec * 9 + b.id;
      const bulletCanvas = this.getBulletSpriteCache(engine, b.color);

      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(ang);

      // Lightweight trailing flame tail (zero stroke)
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.85);
      ctx.lineTo(-r * 2.75, 0);
      ctx.lineTo(0, r * 0.85);
      ctx.closePath();
      ctx.fillStyle = b.color;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, -r * 0.42);
      ctx.lineTo(-r * 1.65, 0);
      ctx.lineTo(0, r * 0.42);
      ctx.closePath();
      ctx.fillStyle = '#ffd463';
      ctx.fill();

      if (bulletCanvas) {
        const sz = (r / 7) * 48;
        ctx.rotate(spikeRot - ang);
        ctx.drawImage(
          bulletCanvas as unknown as CanvasImageSource,
          -sz * 0.5,
          -sz * 0.5,
          sz,
          sz,
        );
      } else {
        ctx.fillStyle = '#0d0c10';
        ctx.beginPath();
        ctx.arc(0, 0, r + 1.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fff6df';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      if (bulletSlowed) {
        ctx.fillStyle = 'rgba(126, 243, 255, 0.14)';
        ctx.strokeStyle = '#7ef3ff';
        ctx.globalAlpha = 0.86;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, r + 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private drawResonantCauldronPulses(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
  ): void {
    for (const pulse of engine.resonantCauldronPulses) {
      const alpha = Math.max(0, pulse.life / Math.max(1, pulse.maxLife));
      const prog = 1 - alpha;
      const r = pulse.radius * (0.35 + prog * 0.65);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = '#59d2b0';
      ctx.lineWidth = 3 * alpha;
      ctx.beginPath();
      ctx.arc(pulse.x, pulse.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawHeroCombatEffects(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    nowSec: number,
  ): void {
    const hc = engine.heroCombat;

    // 1. 卡皮不拉: steaming onsen puddles
    for (const puddle of hc.onsenPuddles) {
      const alpha = Math.min(1, puddle.lifeSec / 0.8);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(puddle.x, puddle.y);
      ctx.fillStyle = 'rgba(255, 168, 76, 0.18)';
      ctx.strokeStyle = 'rgba(255, 241, 208, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, puddle.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Steam whirlpool from Pixel FX + bubbles + tangerine bobbing in center
      const whirlCol = Math.floor(nowSec * 12 + puddle.id) % 8;
      this.drawVfxCell(
        ctx,
        VFX_HERO_ROW.whirlpool,
        whirlCol,
        0,
        0,
        puddle.radius * 2.1,
        puddle.radius * 1.85,
        { alpha: 0.72 },
      );
      for (let s = 0; s < 3; s++) {
        const sy = -((nowSec * 22 + s * 14) % 24);
        const sx = Math.sin(nowSec * 3 + s * 2) * 18;
        ctx.fillStyle = 'rgba(255, 245, 224, 0.45)';
        ctx.beginPath();
        ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ff9824';
      ctx.beginPath();
      ctx.arc(0, Math.sin(nowSec * 4) * 2, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#49b859';
      ctx.fillRect(-2, -9 + Math.sin(nowSec * 4) * 2, 4, 3);
      ctx.restore();
    }

    // 2. 特有谱: 75-degree golden megaphone cone waves + directional Pixel FX blast
    if (!WECHAT_COMPLIANCE) for (const wave of hc.activeConeWaves) {
      const progress = 1 - wave.lifeFrames / Math.max(1, wave.maxLifeFrames);
      const alpha = wave.lifeFrames / Math.max(1, wave.maxLifeFrames);
      const halfSpread = wave.spreadRad * 0.5;
      ctx.save();
      ctx.translate(wave.x, wave.y);
      ctx.rotate(wave.angle);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = wave.spotlightSurge
        ? 'rgba(255, 212, 71, 0.28)'
        : 'rgba(255, 212, 71, 0.18)';
      ctx.strokeStyle = wave.spotlightSurge ? '#ff5252' : '#ffd447';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, wave.reach, -halfSpread, halfSpread);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const fireCol = Math.min(7, Math.floor(progress * 8));
      this.drawVfxCell(
        ctx,
        VFX_HERO_ROW.fire_breath,
        fireCol,
        wave.x,
        wave.y,
        wave.reach * 1.15,
        wave.reach * (wave.spotlightSurge ? 0.85 : 0.7),
        { rotation: wave.angle, alpha: alpha * 0.88, anchorLeft: true },
      );
    }

    // 3. 马特拉: landing pad crosshair & pending Starship slams / orbital lasers
    if (!WECHAT_COMPLIANCE && engine.player.charging && hc.landingCrosshair.active) {
      const pad = hc.landingCrosshair;
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.strokeStyle = '#48e5ff';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, pad.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(12, 0);
      ctx.moveTo(0, -12);
      ctx.lineTo(0, 12);
      ctx.stroke();
      ctx.restore();
    }

    if (!WECHAT_COMPLIANCE) for (const slam of hc.pendingSlams) {
      const progress = 1 - Math.max(0, slam.delayFrames) / Math.max(1, slam.maxDelayFrames);
      ctx.save();
      ctx.translate(slam.x, slam.y);
      ctx.strokeStyle = slam.isOrbitalLaser ? '#48e5ff' : '#8bf0ff';
      ctx.fillStyle = slam.isOrbitalLaser
        ? 'rgba(72, 229, 255, 0.18)'
        : 'rgba(139, 240, 255, 0.12)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, slam.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const innerR = Math.max(4, slam.radius * (1 - progress * 0.85));
      ctx.beginPath();
      ctx.arc(0, 0, innerR, 0, Math.PI * 2);
      ctx.stroke();

      const dropY = -Math.max(0, 1 - progress) * 120;
      ctx.fillStyle = slam.isOrbitalLaser ? '#48e5ff' : '#e6f7ff';
      ctx.strokeStyle = '#0b1c26';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, dropY - 12);
      ctx.lineTo(6, dropY + 4);
      ctx.lineTo(-6, dropY + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 4. 發财君: sliding Mahjong tile tsunami wave
    for (const wave of hc.tileTsunamis) {
      const alpha = Math.min(1, wave.lifeFrames / 10);
      ctx.save();
      ctx.translate(wave.x, wave.y);
      ctx.rotate(wave.angle);
      ctx.globalAlpha = alpha;
      const glyphs = ['中', '發', '白'];
      for (let k = -1; k <= 1; k++) {
        const ty = k * 24;
        ctx.fillStyle = '#f8f3e3';
        ctx.strokeStyle = '#1f7a4c';
        ctx.lineWidth = 2;
        ctx.fillRect(-10, ty - 11, 20, 22);
        ctx.strokeRect(-10, ty - 11, 20, 22);
        ctx.fillStyle = k === 0 ? '#1b7a4a' : k === -1 ? '#c92a2a' : '#2c5b8c';
        ctx.font = 'bold 13px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(glyphs[k + 1], 0, ty + 1);
      }
      ctx.restore();
    }

    // 5. 码农君: green AABB terminal selection marquee & kill -9 glitch slices
    if (engine.player.charging && hc.marqueeBox.active) {
      const box = hc.marqueeBox;
      ctx.save();
      ctx.fillStyle = 'rgba(60, 255, 126, 0.08)';
      ctx.strokeStyle = '#3cff7e';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([7, 4]);
      ctx.fillRect(box.x - box.halfW, box.y - box.halfH, box.halfW * 2, box.halfH * 2);
      ctx.strokeRect(box.x - box.halfW, box.y - box.halfH, box.halfW * 2, box.halfH * 2);
      ctx.setLineDash([]);
      ctx.fillStyle = '#3cff7e';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(
        WECHAT_COMPLIANCE ? '进程清零' : 'kill -9',
        box.x - box.halfW + 4,
        box.y - box.halfH - 6,
      );
      ctx.restore();
    }

    for (const slice of hc.glitchSlices) {
      const progress = 1 - slice.lifeFrames / Math.max(1, slice.maxLifeFrames);
      const alpha = slice.lifeFrames / Math.max(1, slice.maxLifeFrames);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(60, 255, 126, 0.22)';
      ctx.strokeStyle = '#7af7ff';
      ctx.lineWidth = 2;
      ctx.fillRect(slice.x - slice.halfW, slice.y - slice.halfH, slice.halfW * 2, slice.halfH * 2);
      ctx.strokeRect(slice.x - slice.halfW, slice.y - slice.halfH, slice.halfW * 2, slice.halfH * 2);
      for (let line = -2; line <= 2; line++) {
        const ly = slice.y + (line / 3) * slice.halfH;
        ctx.beginPath();
        ctx.moveTo(slice.x - slice.halfW, ly);
        ctx.lineTo(slice.x + slice.halfW, ly);
        ctx.stroke();
      }
      ctx.restore();

      const cleaveCol = Math.min(7, Math.floor(progress * 8));
      const cleaveSz = Math.max(slice.halfW, slice.halfH) * 2.25;
      this.drawVfxCell(
        ctx,
        VFX_HERO_ROW.heavy_cleave,
        cleaveCol,
        slice.x,
        slice.y,
        cleaveSz,
        cleaveSz,
        { alpha: Math.min(1, alpha * 1.15) },
      );
    }
  }

  private drawFacaiOrbitTiles(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    if (engine.getSelectedHero().id !== 'facai') return;
    const p = engine.player;
    const winds = ['东', '南', '西', '北'];
    for (let k = 0; k < 4; k++) {
      const ang = engine.heroOrbitAngle + (k * Math.PI) / 2;
      const tx = p.x + Math.cos(ang) * 52;
      const ty = p.y + Math.sin(ang) * 52;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.fillStyle = '#f8f3e3';
      ctx.strokeStyle = '#1f7a4c';
      ctx.lineWidth = 2;
      ctx.fillRect(-9, -12, 18, 24);
      ctx.strokeRect(-9, -12, 18, 24);
      ctx.fillStyle = k === 0 ? '#c92a2a' : '#1b7a4a';
      ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(winds[k], 0, 1);
      ctx.restore();
    }
  }

  private drawNeedles(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const worldAtlas = this.sprites?.getAtlas('world_objects');
    for (const n of engine.needles) {
      if (n.trail && n.trail.length > 0) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        ctx.globalAlpha = 0.48;
        ctx.strokeStyle =
          n.kind === 'tangerine'
            ? '#ffa84c'
            : n.kind === 'glitch'
              ? '#3cff7e'
              : '#68d5e8';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(n.trail[0].x, n.trail[0].y);
        for (let i = 1; i < n.trail.length; i++) {
          ctx.lineTo(n.trail[i].x, n.trail[i].y);
        }
        ctx.lineTo(n.x, n.y);
        ctx.stroke();

        ctx.globalAlpha = 0.72;
        ctx.strokeStyle =
          n.kind === 'tangerine'
            ? '#fff1d0'
            : n.kind === 'glitch'
              ? '#7af7ff'
              : '#ffd463';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(n.trail[0].x, n.trail[0].y);
        for (let i = 1; i < n.trail.length; i++) {
          ctx.lineTo(n.trail[i].x, n.trail[i].y);
        }
        ctx.lineTo(n.x, n.y);
        ctx.stroke();
        ctx.restore();
      }

      const ang = Math.atan2(n.vy, n.vx);
      if (n.kind === 'tangerine') {
        ctx.save();
        ctx.translate(n.x, n.y);
        ctx.fillStyle = '#ff9824';
        ctx.strokeStyle = '#3d1c00';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#49b859';
        ctx.fillRect(-2, -9, 4, 3);
        ctx.restore();
      } else if (n.kind === 'glitch') {
        ctx.save();
        ctx.translate(n.x, n.y);
        ctx.rotate(ang);
        ctx.fillStyle = '#3cff7e';
        ctx.strokeStyle = '#072b16';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.lineTo(0, 5);
        ctx.lineTo(-8, 0);
        ctx.lineTo(0, -5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (worldAtlas) {
        drawAtlasIcon(ctx, worldAtlas, WORLD_OBJECT_INDEX.sword, n.x, n.y, 34, {
          rotation: ang,
        });
      } else {
        ctx.save();
        ctx.strokeStyle = '#ff964f';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(n.x - Math.cos(ang) * 9, n.y - Math.sin(ang) * 9);
        ctx.lineTo(n.x + Math.cos(ang) * 7, n.y + Math.sin(ang) * 7);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawPickups(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    nowSec: number,
    camX: number,
    camY: number,
    vw: number,
    vh: number,
  ): void {
    const matAtlas = this.sprites?.getAtlas('materials');
    for (const orb of engine.pickups) {
      if (!this.isInView(orb.x, orb.y, 28, camX, camY, vw, vh)) continue;
      if (orb.stones > 0) {
        if (matAtlas) {
          const sz = 19 + Math.sin(nowSec * 9 + orb.x) * 1.4;
          drawAtlasIcon(ctx, matAtlas, MATERIAL_INDEX.stone, orb.x, orb.y, sz);
        } else {
          const r = 5.2 + Math.sin(nowSec * 9 + orb.x) * 0.8;
          ctx.fillStyle = '#ffd463';
          ctx.beginPath();
          ctx.arc(orb.x, orb.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(orb.x, orb.y, r * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
        continue;
      }

      const bob = Math.sin(nowSec * 5.2 + orb.x * 0.13) * 1.8;
      const tilt = Math.sin(nowSec * 2.8 + orb.y * 0.09) * 0.28;
      const spd = Math.hypot(orb.vx, orb.vy);

      // Magnetized comet ribbon trail behind -vx, -vy
      if (spd > 45) {
        const ux = orb.vx / spd;
        const uy = orb.vy / spd;
        const px = -uy;
        const py = ux;
        const tailLen = Math.min(28, 10 + (spd - 45) * 0.055);
        const cx = orb.x;
        const cy = orb.y + bob;

        ctx.save();
        ctx.globalAlpha = 0.42;
        ctx.fillStyle = '#49f2b8';
        ctx.beginPath();
        ctx.moveTo(cx + px * 3.4, cy + py * 3.4);
        ctx.lineTo(cx - ux * tailLen, cy - uy * tailLen);
        ctx.lineTo(cx - px * 3.4, cy - py * 3.4);
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = 0.34;
        ctx.fillStyle = '#ccffef';
        ctx.beginPath();
        ctx.moveTo(cx + px * 1.5, cy + py * 1.5);
        ctx.lineTo(cx - ux * (tailLen * 0.65), cy - uy * (tailLen * 0.65));
        ctx.lineTo(cx - px * 1.5, cy - py * 1.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Rotating elongated emerald crystal diamond
      const hx = 4.6;
      const hy = 7.4;
      ctx.save();
      ctx.translate(orb.x, orb.y + bob);
      ctx.rotate(tilt);
      ctx.lineJoin = 'round';

      ctx.beginPath();
      ctx.moveTo(0, -hy);
      ctx.lineTo(hx, 0);
      ctx.lineTo(0, hy);
      ctx.lineTo(-hx, 0);
      ctx.closePath();
      ctx.fillStyle = '#49f2b8';
      ctx.fill();

      // Left highlight facet
      ctx.beginPath();
      ctx.moveTo(0, -hy);
      ctx.lineTo(0, 0);
      ctx.lineTo(-hx, 0);
      ctx.closePath();
      ctx.fillStyle = '#ccffef';
      ctx.fill();

      // Thick dark jade outline
      ctx.beginPath();
      ctx.moveTo(0, -hy);
      ctx.lineTo(hx, 0);
      ctx.lineTo(0, hy);
      ctx.lineTo(-hx, 0);
      ctx.closePath();
      ctx.strokeStyle = '#0a2e25';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Crisp tiny white specular diamond
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-0.8, -4.1);
      ctx.lineTo(0.4, -2.2);
      ctx.lineTo(-0.8, -0.3);
      ctx.lineTo(-2.0, -2.2);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  private drawDecoys(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    nowSec: number,
  ): void {
    const worldAtlas = this.sprites?.getAtlas('world_objects');
    for (const d of engine.decoys) {
      const alpha = Math.min(1, d.lifeFrames / 30) * 0.78;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#c29bff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(d.x, d.y, 14 + Math.sin(nowSec * 12) * 2, 0, Math.PI * 2);
      ctx.stroke();
      if (worldAtlas) {
        drawAtlasIcon(ctx, worldAtlas, WORLD_OBJECT_INDEX.decoy, d.x, d.y, 44, { alpha });
      }
      ctx.restore();
    }
  }

  private drawVfxCell(
    ctx: CanvasRenderingContext2D,
    row: number,
    col: number,
    cx: number,
    cy: number,
    drawW: number,
    drawH: number,
    opts?: { rotation?: number; alpha?: number; anchorLeft?: boolean },
  ): boolean {
    const atlas = this.sprites?.getAtlas('vfx_heroes');
    if (!atlas) return false;
    const clampedCol = Math.max(0, Math.min(atlas.cols - 1, col));
    const clampedRow = Math.max(0, Math.min(atlas.rows - 1, row));
    const sx = clampedCol * atlas.cellWidth;
    const sy = clampedRow * atlas.cellHeight;
    ctx.save();
    if (opts?.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
    ctx.translate(cx, cy);
    if (opts?.rotation) ctx.rotate(opts.rotation);
    const ox = opts?.anchorLeft ? 0 : -drawW * 0.5;
    ctx.drawImage(
      atlas.image as unknown as CanvasImageSource,
      sx,
      sy,
      atlas.cellWidth,
      atlas.cellHeight,
      ox,
      -drawH * 0.5,
      drawW,
      drawH,
    );
    ctx.restore();
    return true;
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const s of engine.shockwaves) {
      const alpha = s.life / s.maxLife;
      const fxCol = Math.min(7, Math.floor((1 - alpha) * 8));
      const style = s.style ?? 'ring';
      const stageScale = 1 + ((s.stage ?? 1) - 1) * 0.14;
      ctx.save();

      if (style === 'plasma' || style === 'heal' || style === 'crit') {
        this.strokeGuardedCircle(ctx, s.x, s.y, s.radius, s.color, s.lineWidth * alpha, alpha * 0.65);
        const row =
          style === 'plasma'
            ? VFX_HERO_ROW.plasma_explosion
            : style === 'heal'
              ? VFX_HERO_ROW.heal_aoe
              : VFX_HERO_ROW.crit_hit;
        const sz = s.maxRadius * (style === 'crit' ? 1.85 : 2.2);
        this.drawVfxCell(ctx, row, fxCol, s.x, s.y, sz, sz, {
          rotation: style === 'crit' ? s.rotation : undefined,
          alpha: 0.95,
        });
      } else if (style === 'bagua' || style === 'golden_nova') {
        // Faint translucent fill flash
        ctx.globalAlpha = alpha * (style === 'golden_nova' ? 0.14 : 0.09);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();

        // Dark ink guard rim + multi-ring stroke scaled to stage
        this.strokeGuardedCircle(ctx, s.x, s.y, s.radius, s.color, s.lineWidth * alpha * stageScale, alpha);

        ctx.globalAlpha = alpha * 0.72;
        ctx.strokeStyle = style === 'golden_nova' ? '#fff8dc' : s.color;
        ctx.lineWidth = Math.max(1.2, s.lineWidth * 0.5 * alpha * stageScale);
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius * 0.72, 0, Math.PI * 2);
        ctx.stroke();

        if (style === 'golden_nova') {
          ctx.globalAlpha = alpha * 0.85;
          ctx.strokeStyle = '#fff8dc';
          ctx.lineWidth = Math.max(1.5, s.lineWidth * 0.4 * alpha);
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.radius * 0.9, 0, Math.PI * 2);
          ctx.stroke();

          this.drawVfxCell(
            ctx,
            VFX_HERO_ROW.mana_burst,
            fxCol,
            s.x,
            s.y,
            s.maxRadius * 2.1,
            s.maxRadius * 2.1,
            { alpha: 0.92 },
          );
        }

        // Rotating BAGUA_TRIGRAMS rune circle (cached offscreen sprite, zero per-frame fillText)
        if (s.radius > 18) {
          const runeColor = style === 'golden_nova' ? '#fff8dc' : s.color;
          const baguaSprite = this.getBaguaRingCache(engine, runeColor);
          ctx.save();
          ctx.translate(s.x, s.y);
          ctx.rotate(s.rotation ?? 0);
          ctx.globalAlpha = alpha * 0.78;
          if (baguaSprite) {
            const drawSz = s.radius * 2.08;
            ctx.drawImage(
              baguaSprite as unknown as CanvasImageSource,
              -drawSz * 0.5,
              -drawSz * 0.5,
              drawSz,
              drawSz,
            );
          } else {
            ctx.strokeStyle = runeColor;
            ctx.lineWidth = 1.6;
            const rIn = s.radius * 0.76;
            const rOut = s.radius * 0.89;
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2;
              ctx.beginPath();
              ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
              ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
              ctx.stroke();
            }
          }
          ctx.restore();
        }
      } else {
        this.strokeGuardedCircle(ctx, s.x, s.y, s.radius, s.color, s.lineWidth * alpha, alpha);
      }

      ctx.restore();
    }
  }

  private strokeGuardedCircle(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    color: string,
    lw: number,
    alpha: number,
  ): void {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.globalAlpha = alpha * 0.54;
    ctx.strokeStyle = 'rgba(9, 8, 12, 0.82)';
    ctx.lineWidth = lw + 2.4;
    ctx.stroke();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.stroke();
  }

  private drawSlashBeams(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const sb of engine.slashBeams) {
      const t = sb.life / sb.maxLife;
      const progress = 1 - t;
      const rInner = sb.length * (0.12 + 0.45 * progress);
      const rOuter = sb.length * (0.48 + 0.52 * progress);
      const halfW = sb.width * t * 0.5;
      if (halfW <= 0.1 || rOuter <= rInner) continue;

      ctx.save();
      ctx.translate(sb.x, sb.y);
      ctx.rotate(sb.angle);

      ctx.globalAlpha = t * 0.85;
      ctx.fillStyle = sb.color;
      ctx.beginPath();
      ctx.moveTo(rInner, -halfW);
      ctx.lineTo(rOuter, 0);
      ctx.lineTo(rInner, halfW);
      ctx.lineTo(rInner * 0.82, 0);
      ctx.closePath();
      ctx.fill();

      ctx.globalAlpha = t * 0.92;
      ctx.fillStyle = '#fff8dc';
      ctx.beginPath();
      ctx.moveTo(rInner + 2, -halfW * 0.42);
      ctx.lineTo(rOuter * 0.95, 0);
      ctx.lineTo(rInner + 2, halfW * 0.42);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  private drawChainArcs(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const arc of engine.chainArcs) {
      const t = arc.life / arc.maxLife;
      const pts = fillChainArcPoints(arc.x1, arc.y1, arc.x2, arc.y2, arc.seed, t);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (let k = 2; k < 12; k += 2) ctx.lineTo(pts[k], pts[k + 1]);
      ctx.globalAlpha = t * 0.85;
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = Math.max(1.6, 4.5 * t);
      ctx.stroke();

      ctx.globalAlpha = t;
      ctx.strokeStyle = '#fff8dc';
      ctx.lineWidth = Math.max(1, 1.8 * t);
      ctx.stroke();

      ctx.restore();
    }
  }

  private drawHeavenStrikes(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const hs of engine.heavenStrikes) {
      const t = hs.life / hs.maxLife;
      const topY = hs.y - 320;
      const topHalf = hs.width * 0.72 * t;
      const botHalf = hs.width * 0.28 * t;

      ctx.save();

      // Outer tapering celestial column
      ctx.globalAlpha = t * 0.42;
      ctx.fillStyle = hs.color;
      ctx.beginPath();
      ctx.moveTo(hs.x - topHalf, topY);
      ctx.lineTo(hs.x + topHalf, topY);
      ctx.lineTo(hs.x + botHalf, hs.y);
      ctx.lineTo(hs.x - botHalf, hs.y);
      ctx.closePath();
      ctx.fill();

      // Inner bright core column
      ctx.globalAlpha = t * 0.88;
      ctx.fillStyle = '#fff8dc';
      ctx.beginPath();
      ctx.moveTo(hs.x - hs.width * 0.28 * t, topY);
      ctx.lineTo(hs.x + hs.width * 0.28 * t, topY);
      ctx.lineTo(hs.x + hs.width * 0.1 * t, hs.y);
      ctx.lineTo(hs.x - hs.width * 0.1 * t, hs.y);
      ctx.closePath();
      ctx.fill();

      // Ground 4-point star flare
      const flareR = hs.width * (0.9 + (1 - t) * 0.45);
      const flareInner = hs.width * 0.2;
      ctx.translate(hs.x, hs.y);
      ctx.globalAlpha = t * 0.75;
      ctx.fillStyle = hs.color;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rad = i % 2 === 0 ? flareR : flareInner;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad * 0.55;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      ctx.globalAlpha = t;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rad = (i % 2 === 0 ? flareR : flareInner) * 0.52;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad * 0.55;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  private drawHitMarks(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    // #130 Dark-outlined star hit-marks visible on any background
    for (const hm of engine.hitMarks) {
      const t = hm.life / hm.maxLife;
      if (hm.size >= 18) {
        const critCol = Math.min(7, Math.floor((1 - t) * 7.5));
        const critSz = hm.size * 3.1;
        if (
          this.drawVfxCell(ctx, VFX_HERO_ROW.crit_hit, critCol, hm.x, hm.y, critSz, critSz, {
            rotation: hm.angle,
            alpha: Math.min(1, t * 1.1),
          })
        ) {
          continue;
        }
      }
      const sz = hm.size * (0.6 + 0.5 * (1 - t));
      ctx.save();
      ctx.translate(hm.x, hm.y);
      ctx.rotate(hm.angle);
      ctx.globalAlpha = t;

      ctx.fillStyle = hm.color;
      ctx.strokeStyle = '#111114';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rad = i % 2 === 0 ? sz : sz * 0.34;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    stage: 'spark' | 'smoke',
    camX: number,
    camY: number,
    vw: number,
    vh: number,
  ): void {
    for (const pt of engine.particles) {
      if (pt.stage !== stage) continue;
      if (!this.isInView(pt.x, pt.y, pt.size + 14, camX, camY, vw, vh)) continue;
      const alpha = pt.life / pt.maxLife;
      ctx.save();
      ctx.globalAlpha = stage === 'smoke' ? alpha * 0.65 : alpha;
      if (pt.kind === 'streak') {
        const ang = Math.atan2(pt.vy, pt.vx);
        const spd = Math.hypot(pt.vx, pt.vy);
        const len = Math.max(pt.size * 2.2, Math.min(18, spd * 0.085)) * alpha;
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = Math.max(1.2, pt.size * 0.65 * alpha);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pt.x - Math.cos(ang) * len, pt.y - Math.sin(ang) * len);
        ctx.lineTo(pt.x + Math.cos(ang) * len * 0.35, pt.y + Math.sin(ang) * len * 0.35);
        ctx.stroke();
      } else if (pt.kind === 'talisman') {
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot ?? 0);
        const w = pt.size * 0.78;
        const h = pt.size * 1.48;
        ctx.fillStyle = pt.color;
        ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
        ctx.strokeStyle = '#ffd463';
        ctx.lineWidth = 0.9;
        ctx.strokeRect(-w * 0.5, -h * 0.5, w, h);
      } else {
        const radius = pt.size * (stage === 'smoke' ? 1.3 - alpha * 0.3 : alpha);
        if (stage === 'smoke' && pt.size >= 7) {
          // Ink rim under primary smoke clouds without stroke overhead (#056, #242)
          ctx.fillStyle = '#0c0c10';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, radius + 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
        ctx.fill();
        if (stage === 'spark' && radius >= 2.2) {
          ctx.fillStyle = '#fff6df';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, radius * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const ft of engine.floatingTexts) {
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      const isHighlight = ft.size >= 16;
      const lifeRatio = 1 - ft.life / Math.max(0.01, ft.maxLife);
      const popScale = isHighlight && lifeRatio < 0.14 ? 1.24 - (lifeRatio / 0.14) * 0.24 : 1;

      ctx.save();
      ctx.translate(ft.x, ft.y);
      if (popScale !== 1) ctx.scale(popScale, popScale);
      ctx.globalAlpha = alpha;
      ctx.font = `bold ${ft.size}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.strokeStyle = '#09080c';
      ctx.lineWidth = isHighlight ? Math.max(2.8, ft.size * 0.2) : 2.1;
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }
  }
}
