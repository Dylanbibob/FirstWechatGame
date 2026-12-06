import { BgmManager } from '../audio/BgmManager';
import { SynthAudio } from '../audio/SynthAudio';
import { FIXED_DT } from '../config/params';
import type { PlatformAdapter } from '../platform/types';
import { GameEngine } from './engine';
import { WorldRenderer } from './renderer';
import { SpriteBank } from './sprites';
import { SaveManager } from './storage';
import { UiRenderer } from './uiRenderer';

export class GameApp {
  readonly engine: GameEngine;
  readonly bgm: BgmManager;
  private platform: PlatformAdapter;
  private spriteBank = new SpriteBank();
  private worldRenderer: WorldRenderer;
  private uiRenderer: UiRenderer;
  private ctx: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private lastMs = 0;
  private accumulator = 0;
  private running = false;

  constructor(platform: PlatformAdapter) {
    this.platform = platform;
    const canvas = platform.getMainCanvas();
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to acquire 2D rendering context');
    }
    this.ctx = ctx;

    const saveManager = new SaveManager(platform);
    this.spriteBank.preload(
      platform,
      saveManager.getData().selectedBiome,
      saveManager.getData().selectedHero,
    );
    this.worldRenderer = new WorldRenderer(this.spriteBank);
    this.uiRenderer = new UiRenderer(this.spriteBank);

    const audio = new SynthAudio(platform, saveManager.getData().muted);
    this.bgm = new BgmManager(platform, audio, saveManager.getData().muted);
    this.engine = new GameEngine(platform, audio, saveManager, this.bgm);

    platform.onResize((metrics) => {
      this.engine.resize(metrics);
    });

    platform.onPointer({
      onStart: (x, y) => this.engine.onPointerStart(x, y),
      onMove: (x, y) => this.engine.onPointerMove(x, y),
      onEnd: (x, y) => this.engine.onPointerEnd(x, y),
    });

    platform.onLifecycle(
      () => {
        audio.onHide();
        this.bgm.onHide();
        this.engine.resetPointerInput();
        if (this.engine.phase === 'PLAYING') {
          this.engine.phaseBeforePause = 'PLAYING';
          this.engine.phase = 'PAUSED';
        }
      },
      () => {
        audio.onShow();
        this.bgm.onShow();
        this.lastMs = platform.now();
        this.accumulator = 0;
      },
    );
  }

  start(): void {
    this.stop();
    this.running = true;
    this.lastMs = this.platform.now();
    const loop = (nowMs: number) => {
      if (!this.running) return;
      try {
        const elapsed = Math.min(0.05, Math.max(0, (nowMs - this.lastMs) / 1000));
        this.lastMs = nowMs;
        this.accumulator += elapsed;

        while (this.accumulator >= FIXED_DT) {
          this.engine.stepFixed();
          this.accumulator -= FIXED_DT;
        }

        this.renderFrame();
      } catch (err) {
        console.error('[GameApp] frame error:', err);
      } finally {
        if (this.running) {
          this.rafId = this.platform.requestFrame(loop);
        }
      }
    };
    this.rafId = this.platform.requestFrame(loop);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      this.platform.cancelFrame(this.rafId);
      this.rafId = null;
    }
  }

  renderFrame(): void {
    const { dpr } = this.engine.viewport;
    this.ctx.save();
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.worldRenderer.render(this.ctx, this.engine);
    this.uiRenderer.render(this.ctx, this.engine);
    this.ctx.restore();
  }
}
