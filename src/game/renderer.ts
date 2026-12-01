import { BOSS_CONFIG, ENEMY_ARCHETYPES, TUNING } from '../config/params';
import type { PlatformCanvas } from '../platform/types';
import type { GameEngine } from './engine';
import {
  ARCHETYPE_TO_SPRITE,
  resolveBossFrame,
  resolveEnemyFrame,
  resolvePlayerFrame,
  type SpriteBank,
  type SpriteEntry,
} from './sprites';
import type { Enemy } from './types';

const BAGUA_TRIGRAMS = ['☰', '☱', '☲', '☳', '☴', '☵', '☶', '☷'];

export class WorldRenderer {
  private sprites: SpriteBank | null;
  private backdropCanvas: PlatformCanvas | null = null;
  private cachedW = 0;
  private cachedH = 0;
  private cachedDpr = 0;

  constructor(sprites: SpriteBank | null = null) {
    this.sprites = sprites;
  }

  render(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const { width, height, dpr } = engine.viewport;
    const nowSec = engine.platform.now() * 0.001;

    ctx.save();
    // 1. Xuan-ink arena backdrop (cached offscreen to avoid per-frame gradient + Unicode text rasterization)
    this.drawBackdrop(ctx, engine, width, height, dpr, nowSec);

    // Apply directional Sakurai camera shake (#103)
    ctx.translate(engine.shakeX, engine.shakeY);

    // 2. Title Seal when on playable title screen
    if (engine.phase === 'TITLE_PLAYABLE' || engine.phase === 'TRANSITION_TO_PLAY') {
      this.drawTitleSeal(ctx, engine);
    }

    // 3. Pickups & Decoys
    this.drawPickups(ctx, engine, nowSec);
    this.drawDecoys(ctx, engine, nowSec);

    // 4. Charge Resonance Ring (under player & enemies)
    if (engine.player.charging) {
      this.drawChargeRing(ctx, engine, nowSec);
    }

    // 5. Shockwaves & ink smoke (behind characters)
    this.drawShockwaves(ctx, engine);
    this.drawParticles(ctx, engine, 'smoke');

    // 6. Enemies & Boss
    for (const e of engine.enemies) {
      this.drawEnemy(ctx, engine, e, nowSec);
    }
    if (engine.boss.active) {
      this.drawBoss(ctx, engine, nowSec);
    }

    // 7. Bullets & Homing Needles
    this.drawBullets(ctx, engine);
    this.drawNeedles(ctx, engine);

    // 8. Hit-marks (#130) & sparks BEFORE player so player stays crisp (#035)
    this.drawHitMarks(ctx, engine);
    this.drawParticles(ctx, engine, 'spark');

    // 9. Player Xianxia Cultivator (#035 always clearly visible)
    this.drawPlayer(ctx, engine, nowSec);

    // 10. Floating combo / callout text
    this.drawFloatingTexts(ctx, engine);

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

  private ensureBackdropCache(
    engine: GameEngine,
    w: number,
    h: number,
    dpr: number,
  ): PlatformCanvas | null {
    if (
      this.backdropCanvas &&
      this.cachedW === w &&
      this.cachedH === h &&
      this.cachedDpr === dpr
    ) {
      return this.backdropCanvas;
    }

    const offscreen = engine.platform.createOffscreenCanvas?.(w * dpr, h * dpr) ?? null;
    if (!offscreen || offscreen === engine.platform.getMainCanvas()) {
      return null;
    }
    const octx = offscreen.getContext('2d');
    if (!octx) return null;

    octx.save();
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.paintStaticBackdrop(octx, w, h);
    octx.restore();

    this.backdropCanvas = offscreen;
    this.cachedW = w;
    this.cachedH = h;
    this.cachedDpr = dpr;
    return this.backdropCanvas;
  }

  private paintStaticBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const grad = ctx.createRadialGradient(
      w * 0.5,
      h * 0.44,
      30,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.72,
    );
    grad.addColorStop(0, '#1d1b18');
    grad.addColorStop(0.6, '#131316');
    grad.addColorStop(1, '#0b0b0e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.52;
    const baseR = Math.min(w, h) * 0.36;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(216, 179, 102, 0.065)';
    ctx.lineWidth = 1.2;

    ctx.beginPath();
    ctx.arc(0, 0, baseR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.62, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.moveTo(Math.cos(a) * baseR * 0.62, Math.sin(a) * baseR * 0.62);
      ctx.lineTo(Math.cos(a) * baseR, Math.sin(a) * baseR);
    }
    ctx.stroke();

    ctx.fillStyle = 'rgba(216, 179, 102, 0.08)';
    ctx.font = '14px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      ctx.fillText(
        BAGUA_TRIGRAMS[i],
        Math.cos(a) * baseR * 0.82,
        Math.sin(a) * baseR * 0.82,
      );
    }
    ctx.restore();

    const pad = TUNING.arenaPadding;
    ctx.strokeStyle = 'rgba(216, 179, 102, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pad, pad + 42, w - pad * 2, h - pad * 2 - 42);
  }

  private drawBackdrop(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    w: number,
    h: number,
    dpr: number,
    nowSec: number,
  ): void {
    const cached = this.ensureBackdropCache(engine, w, h, dpr);
    if (cached) {
      ctx.drawImage(cached as unknown as CanvasImageSource, 0, 0, w, h);
    } else {
      ctx.fillStyle = '#131316';
      ctx.fillRect(0, 0, w, h);
      const pad = TUNING.arenaPadding;
      ctx.strokeStyle = 'rgba(216, 179, 102, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(pad, pad + 42, w - pad * 2, h - pad * 2 - 42);
    }

    // Ultra-cheap 2-line rotating compass needle to preserve subtle living feel
    const cx = w * 0.5;
    const cy = h * 0.52;
    const innerR = Math.min(w, h) * 0.22;
    const ang = nowSec * 0.12;
    ctx.strokeStyle = 'rgba(216, 179, 102, 0.055)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(ang) * innerR, cy - Math.sin(ang) * innerR);
    ctx.lineTo(cx + Math.cos(ang) * innerR, cy + Math.sin(ang) * innerR);
    ctx.stroke();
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

    // Directional guide line from cultivator to seal so first-time players see the goal immediately (#171, #238)
    if (!locked) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 212, 99, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(engine.player.x, engine.player.y - engine.player.radius - 6);
      ctx.lineTo(seal.x, seal.y + r + 6);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(seal.x, seal.y);

    // Outer aura (layered alpha, zero shadowBlur)
    ctx.fillStyle = locked ? 'rgba(255, 212, 99, 0.22)' : 'rgba(224, 83, 71, 0.14)';
    ctx.beginPath();
    ctx.arc(0, 0, r + 14, 0, Math.PI * 2);
    ctx.fill();

    // Seal body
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

    ctx.fillStyle = locked ? '#fff2bd' : '#f4dfd0';
    ctx.font = 'bold 17px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('破阵', 0, -9);
    ctx.fillText('开局', 0, 12);

    // Prompt line below seal
    ctx.fillStyle = locked ? '#ffd463' : 'rgba(232, 220, 194, 0.86)';
    ctx.font = '13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(
      locked ? '松手立即引爆破阵！' : '按住拖动靠近 · 套住封印松手',
      0,
      r + 28,
    );
    ctx.restore();
  }

  private drawChargeRing(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    nowSec: number,
  ): void {
    const p = engine.player;
    const r = engine.getCurrentRingRadius();
    const sweet = engine.getSweetSpotThreshold();
    const isOver = p.chargeRatio > 1.0;
    const isGolden = p.chargeRatio >= sweet;
    const isMid = p.chargeRatio >= TUNING.lightThreshold;

    const ringColor = isOver
      ? Math.floor(nowSec * 24) % 2 === 0
        ? '#ff4f42'
        : '#ffd463'
      : isGolden
        ? '#ffd463'
        : isMid
          ? '#6ce6c1'
          : '#c9c2b2';

    const fillAlpha = isGolden ? 0.14 : isMid ? 0.08 : 0.05;

    ctx.save();
    ctx.translate(p.x, p.y);

    // Inner fill
    ctx.fillStyle = ringColor;
    ctx.globalAlpha = fillAlpha;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Outer primary ring
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = isGolden ? 3.2 : 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    // Sweet-spot inner reference dashed ring while charging up
    if (!isGolden) {
      const sweetR =
        TUNING.minRingRadius + (TUNING.maxRingRadius - TUNING.minRingRadius) * sweet;
      ctx.strokeStyle = 'rgba(255, 212, 99, 0.28)';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, sweetR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Rotating Eight-Trigram tick ring
    ctx.save();
    ctx.rotate(nowSec * (isGolden ? 2.4 : 1.1));
    ctx.strokeStyle = ringColor;
    ctx.globalAlpha = isGolden ? 0.85 : 0.5;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r - 7), Math.sin(a) * (r - 7));
      ctx.lineTo(Math.cos(a) * (r + 4), Math.sin(a) * (r + 4));
      ctx.stroke();
    }
    ctx.restore();

    // Overcharge crack ticks
    if (isOver) {
      const overRatio = Math.min(1, p.overchargeTimer / TUNING.overchargeGraceSec);
      ctx.strokeStyle = '#ff4f42';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - overRatio));
      ctx.stroke();
    }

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

    // #047 Freeze micro-vibration on player (±1px)
    const freezeJitterX = engine.hitStopFrames > 0 ? Math.sin(nowSec * 90) * 1.1 : 0;
    const freezeJitterY = engine.hitStopFrames > 0 ? Math.cos(nowSec * 90) * 1.1 : 0;

    ctx.save();
    ctx.translate(p.x + freezeJitterX, p.y + freezeJitterY);
    ctx.scale(p.squashX, p.squashY);

    // Equipped artifact visual aura (#180 look cool & reflect gear rarity)
    const diskId = engine.saveManager.getData().equipped.disk;
    const ownedDisk = diskId ? engine.saveManager.getData().ownedArtifacts[diskId] : null;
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
      ctx.globalAlpha = ownedDisk.level >= 4 ? 0.72 : 0.42;
      ctx.lineWidth = ownedDisk.level >= 4 ? 1.8 : 1.2;
      const haloR = p.radius + 11;
      for (let i = 0; i < 4; i++) {
        const a0 = (i / 4) * Math.PI * 2 + 0.15;
        ctx.beginPath();
        ctx.arc(0, 0, haloR, a0, a0 + Math.PI * 0.32);
        ctx.stroke();
      }
      if (ownedDisk.level >= 5 || diskId === 'disk_celestial') {
        ctx.fillStyle = '#ffd463';
        ctx.globalAlpha = 0.88;
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + nowSec * 2.2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * (haloR + 3), Math.sin(a) * (haloR + 3), 2.1, 0, Math.PI * 2);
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

    const playerSprite = this.sprites?.get('player');
    if (playerSprite) {
      const sz = p.radius * 3.55;
      this.drawSpriteFrame(
        ctx,
        playerSprite,
        resolvePlayerFrame(p, nowSec),
        sz,
        p.flashFrames > 0,
        p.facing,
      );
      if (p.charging) {
        ctx.strokeStyle =
          p.chargeRatio >= engine.getSweetSpotThreshold() ? '#ffd463' : '#6ce6c1';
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

      ctx.fillStyle = p.flashFrames > 0 ? '#ffffff' : p.charging ? '#6ce6c1' : '#f0e6cf';
      ctx.strokeStyle = '#d8b366';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -p.radius - 3);
      ctx.lineTo(p.radius, 2);
      ctx.lineTo(0, p.radius + 1);
      ctx.lineTo(-p.radius, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = p.charging && p.chargeRatio >= engine.getSweetSpotThreshold() ? '#ff5c47' : '#1b2029';
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawEnemy(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    e: Enemy,
    nowSec: number,
  ): void {
    const cfg = ENEMY_ARCHETYPES[e.archetype];
    // #047 Victim vibrates ±3.5px during hit-stop
    const jitterX =
      engine.hitStopFrames > 0 && e.hitFlashFrames > 0
        ? (Math.sin(engine.hitStopFrames * 47 + e.id) >= 0 ? 3.5 : -3.5)
        : 0;

    ctx.save();
    ctx.translate(e.x + jitterX, e.y);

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
      const sz = r * 3.18;
      ctx.save();
      ctx.scale(bob, 2 - bob);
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
    }

    // Armor indicator ring on unbroken 铁甲妖
    if (cfg.armorReduction > 0 && !e.armorBroken) {
      ctx.strokeStyle = '#d8b366';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r + 3.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Lock-on talisman reticle when inside player's charge ring!
    if (e.lockedByRing) {
      ctx.strokeStyle = '#ffd463';
      ctx.lineWidth = 1.8;
      const lr = r + 6;
      ctx.strokeRect(-lr, -lr, lr * 2, lr * 2);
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
    const jitterX =
      engine.hitStopFrames > 0 && b.hitFlashFrames > 0
        ? (Math.sin(engine.hitStopFrames * 53) >= 0 ? 4.5 : -4.5)
        : 0;

    ctx.save();
    ctx.translate(b.x + jitterX, b.y);

    // Beam telegraph or active beam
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

    // Rotating demonic halo
    ctx.save();
    ctx.rotate(nowSec * (b.weakFrames > 0 ? 0.3 : 1.3));
    ctx.strokeStyle = b.weakFrames > 0 ? '#ffd463' : '#b84cd9';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (b.radius + 4), Math.sin(a) * (b.radius + 4));
      ctx.lineTo(Math.cos(a) * (b.radius + 13), Math.sin(a) * (b.radius + 13));
      ctx.stroke();
    }
    ctx.restore();

    const bossSprite = this.sprites?.get('boss_xuanming');
    if (bossSprite) {
      const sz = b.radius * 3.25;
      const hoverPulse = 1 + Math.sin(nowSec * 3.6) * 0.025;
      ctx.save();
      ctx.scale(hoverPulse, hoverPulse);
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
      // Boss procedural fallback
      ctx.fillStyle = b.hitFlashFrames > 0 ? '#ffffff' : b.weakFrames > 0 ? '#4d3a1a' : '#2a1536';
      ctx.strokeStyle = b.weakFrames > 0 ? '#ffd463' : '#eb6ad2';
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
      ctx.fillText(b.weakFrames > 0 ? '破' : '魔', 0, 1);
    }

    if (b.lockedByRing) {
      ctx.strokeStyle = '#ffd463';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-b.radius - 8, -b.radius - 8, (b.radius + 8) * 2, (b.radius + 8) * 2);
    }

    ctx.restore();

    // Boss HP & Stagger bars at top center below HUD
    const barW = Math.min(260, engine.viewport.width - 70);
    const barX = (engine.viewport.width - barW) / 2;
    const barY = engine.viewport.safeTop + 56;

    ctx.fillStyle = '#f2dfba';
    ctx.font = 'bold 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      b.weakFrames > 0 ? `${BOSS_CONFIG.name} · 破防虚弱!` : `${BOSS_CONFIG.title} · ${BOSS_CONFIG.name}`,
      engine.viewport.width / 2,
      barY - 6,
    );

    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillRect(barX, barY, barW, 8);
    ctx.fillStyle = '#e04f62';
    ctx.fillRect(barX, barY, barW * Math.max(0, b.hp / b.maxHp), 8);

    // Stagger gauge directly beneath HP
    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.fillRect(barX, barY + 10, barW, 4);
    ctx.fillStyle = b.weakFrames > 0 ? '#ffd463' : '#a985ff';
    const staggerRatio =
      b.weakFrames > 0
        ? b.weakFrames / (BOSS_CONFIG.weakDurationSec * 60)
        : b.stagger / b.maxStagger;
    ctx.fillRect(barX, barY + 10, barW * Math.min(1, staggerRatio), 4);
  }

  private drawBullets(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const b of engine.bullets) {
      ctx.fillStyle = '#0d0c10';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius + 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fff6df';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawNeedles(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    ctx.strokeStyle = '#ff964f';
    ctx.lineWidth = 2.5;
    for (const n of engine.needles) {
      const ang = Math.atan2(n.vy, n.vx);
      ctx.beginPath();
      ctx.moveTo(n.x - Math.cos(ang) * 9, n.y - Math.sin(ang) * 9);
      ctx.lineTo(n.x + Math.cos(ang) * 7, n.y + Math.sin(ang) * 7);
      ctx.stroke();
    }
  }

  private drawPickups(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    nowSec: number,
  ): void {
    for (const orb of engine.pickups) {
      const r = 4.5 + Math.sin(nowSec * 9 + orb.x) * 0.8;
      ctx.fillStyle = orb.stones > 0 ? '#ffd463' : '#59d2b0';
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, r * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawDecoys(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    nowSec: number,
  ): void {
    for (const d of engine.decoys) {
      const alpha = Math.min(1, d.lifeFrames / 30) * 0.7;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#c29bff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(d.x, d.y, 12 + Math.sin(nowSec * 12) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const s of engine.shockwaves) {
      const alpha = s.life / s.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.lineWidth * alpha;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawHitMarks(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    // #130 Dark-outlined star hit-marks visible on any background
    for (const hm of engine.hitMarks) {
      const t = hm.life / hm.maxLife;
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
  ): void {
    for (const pt of engine.particles) {
      if (pt.stage !== stage) continue;
      const alpha = pt.life / pt.maxLife;
      ctx.save();
      ctx.globalAlpha = stage === 'smoke' ? alpha * 0.65 : alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (stage === 'smoke' ? 1.3 - alpha * 0.3 : alpha), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of engine.floatingTexts) {
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `bold ${ft.size}px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.fillStyle = '#0c0b0f';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }
}
