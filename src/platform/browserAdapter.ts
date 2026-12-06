import { createNoopGlobalLeaderboardProvider } from '../game/globalLeaderboard';
import type {
  AdPlacement,
  AudioContextLike,
  BgmPlayerLike,
  HapticTier,
  KeyState,
  PlatformAdapter,
  PlatformCanvas,
  PlatformImage,
  PointerHandlers,
  ShareSummary,
  ViewportMetrics,
} from './types';

const BROWSER_ASSET_VERSIONS: Record<string, string> = {
  'assets/sprites/hero-teyoupu.png': '20261203',
};

/** Resolve relative asset paths for browser HTTP loads and bust cache for replaced sprites. */
export function resolveBrowserAssetSrc(src: string, assetBase = ''): string {
  const version = BROWSER_ASSET_VERSIONS[src.split('?')[0]];
  const versioned = version
    ? `${src}${src.includes('?') ? '&' : '?'}v=${version}`
    : src;
  return assetBase && !/^(https?:|data:|blob:|\/|\.\.\/)/.test(versioned)
    ? `${assetBase}${versioned}`
    : versioned;
}

export class BrowserAdapter implements PlatformAdapter {
  readonly kind = 'browser' as const;
  readonly debugEnabled: boolean;
  readonly globalLeaderboard = createNoopGlobalLeaderboardProvider();

  private canvas: HTMLCanvasElement;
  private metrics: ViewportMetrics;
  private cachedRect: DOMRect;
  private resizeCb: ((metrics: ViewportMetrics) => void) | null = null;
  private activePointerId: number | null = null;
  private lastPointerPos = { x: 0, y: 0 };
  private assetBase = '';
  private keyState: KeyState = {
    up: false,
    down: false,
    left: false,
    right: false,
    charge: false,
  };
  private toastText: string | null = null;
  private toastTimer: number | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.debugEnabled =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('debug') === '1';
    const metaBase =
      typeof document !== 'undefined'
        ? document.querySelector('meta[name="asset-base"]')?.getAttribute('content')?.trim()
        : '';
    this.assetBase = metaBase ? (metaBase.endsWith('/') ? metaBase : `${metaBase}/`) : '';
    this.metrics = this.measure();
    this.applyCanvasScale();
    this.cachedRect = this.canvas.getBoundingClientRect();

    window.addEventListener('resize', () => {
      this.metrics = this.measure();
      this.applyCanvasScale();
      this.cachedRect = this.canvas.getBoundingClientRect();
      this.resizeCb?.(this.metrics);
    });
  }

  private measure(): ViewportMetrics {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const rawW = rect && rect.width > 0 ? rect.width : window.innerWidth;
    const rawH = rect && rect.height > 0 ? rect.height : window.innerHeight;
    const width = Math.max(320, Math.round(rawW));
    const height = Math.max(560, Math.round(rawH));
    const isTouchMobile =
      width <= 520 || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
    const dpr = Math.min(window.devicePixelRatio || 1, isTouchMobile ? 1.5 : 2);
    return {
      width,
      height,
      dpr,
      safeTop: 14,
      safeBottom: 16,
      capsuleLeft: width - 16,
      capsuleBottom: 46,
    };
  }

  private applyCanvasScale(): void {
    const { width, height, dpr } = this.metrics;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
  }

  getViewport(): ViewportMetrics {
    return this.metrics;
  }

  getMainCanvas(): PlatformCanvas {
    return this.canvas;
  }

  createOffscreenCanvas(pixelWidth: number, pixelHeight: number): PlatformCanvas | null {
    try {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(pixelWidth));
      c.height = Math.max(1, Math.round(pixelHeight));
      return c;
    } catch {
      return null;
    }
  }

  private resolveAssetSrc(src: string): string {
    return resolveBrowserAssetSrc(src, this.assetBase);
  }

  loadImage(src: string): Promise<PlatformImage | null> {
    return new Promise((resolve) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const img = new Image();
      const finish = (res: PlatformImage | null, timedOut = false) => {
        if (settled) return;
        settled = true;
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
        img.onload = null;
        img.onerror = null;
        if (timedOut) {
          try {
            img.src = '';
          } catch {
            // Ignore reset error
          }
        }
        resolve(res);
      };
      try {
        timer = setTimeout(() => finish(null, true), 8000);
        img.onload = () => finish(img);
        img.onerror = () => finish(null);
        img.src = this.resolveAssetSrc(src);
      } catch {
        finish(null);
      }
    });
  }

  private clearKeys(): void {
    this.keyState.up = false;
    this.keyState.down = false;
    this.keyState.left = false;
    this.keyState.right = false;
    this.keyState.charge = false;
  }

  onResize(cb: (metrics: ViewportMetrics) => void): void {
    this.resizeCb = cb;
  }

  onPointer(handlers: PointerHandlers): void {
    const toLocal = (clientX: number, clientY: number): { x: number; y: number } => ({
      x: clientX - this.cachedRect.left,
      y: clientY - this.cachedRect.top,
    });

    const forceReleaseActivePointer = () => {
      if (this.activePointerId === null) return;
      const id = this.activePointerId;
      this.activePointerId = null;
      try {
        this.canvas.releasePointerCapture?.(id);
      } catch {
        // Ignore if capture was already released
      }
      handlers.onEnd(this.lastPointerPos.x, this.lastPointerPos.y, id);
    };

    this.canvas.addEventListener('pointerdown', (ev) => {
      if (this.activePointerId !== null) {
        if (ev.isPrimary && ev.pointerId !== this.activePointerId) {
          forceReleaseActivePointer();
        } else {
          return;
        }
      }
      this.activePointerId = ev.pointerId;
      this.cachedRect = this.canvas.getBoundingClientRect();
      try {
        this.canvas.setPointerCapture(ev.pointerId);
      } catch {
        // Ignore if unavailable in synthetic environments
      }
      const p = toLocal(ev.clientX, ev.clientY);
      this.lastPointerPos = p;
      handlers.onStart(p.x, p.y, ev.pointerId);
    });

    this.canvas.addEventListener('pointermove', (ev) => {
      if (this.activePointerId !== ev.pointerId) return;
      const p = toLocal(ev.clientX, ev.clientY);
      this.lastPointerPos = p;
      handlers.onMove(p.x, p.y, ev.pointerId);
    });

    const endHandler = (ev: PointerEvent) => {
      if (this.activePointerId !== ev.pointerId) return;
      this.activePointerId = null;
      const p = toLocal(ev.clientX, ev.clientY);
      this.lastPointerPos = p;
      handlers.onEnd(p.x, p.y, ev.pointerId);
    };

    this.canvas.addEventListener('pointerup', endHandler);
    this.canvas.addEventListener('pointercancel', endHandler);
    this.canvas.addEventListener('lostpointercapture', endHandler);
    window.addEventListener('pointerup', endHandler);
    window.addEventListener('pointercancel', endHandler);

    this.canvas.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      forceReleaseActivePointer();
    });
    this.canvas.addEventListener(
      'touchstart',
      (ev) => {
        ev.preventDefault();
      },
      { passive: false },
    );
    window.addEventListener('blur', () => {
      this.clearKeys();
      forceReleaseActivePointer();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.clearKeys();
        forceReleaseActivePointer();
      }
    });

    window.addEventListener('keydown', (ev) => {
      if (ev.code === 'KeyW' || ev.code === 'ArrowUp') this.keyState.up = true;
      if (ev.code === 'KeyS' || ev.code === 'ArrowDown') this.keyState.down = true;
      if (ev.code === 'KeyA' || ev.code === 'ArrowLeft') this.keyState.left = true;
      if (ev.code === 'KeyD' || ev.code === 'ArrowRight') this.keyState.right = true;
      if (ev.code === 'Space') {
        ev.preventDefault();
        this.keyState.charge = true;
      }
    });

    window.addEventListener('keyup', (ev) => {
      if (ev.code === 'KeyW' || ev.code === 'ArrowUp') this.keyState.up = false;
      if (ev.code === 'KeyS' || ev.code === 'ArrowDown') this.keyState.down = false;
      if (ev.code === 'KeyA' || ev.code === 'ArrowLeft') this.keyState.left = false;
      if (ev.code === 'KeyD' || ev.code === 'ArrowRight') this.keyState.right = false;
      if (ev.code === 'Space') {
        this.keyState.charge = false;
      }
    });
  }

  getKeyState(): KeyState {
    return this.keyState;
  }

  storageGet(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  storageSet(key: string, value: string): void {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore storage quota errors
    }
  }

  createAudioContext(): AudioContextLike | null {
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      return new Ctor() as unknown as AudioContextLike;
    } catch {
      return null;
    }
  }

  createBgmPlayer(src: string): BgmPlayerLike | null {
    try {
      if (typeof Audio === 'undefined') return null;
      const audio = new Audio(this.resolveAssetSrc(src));
      audio.preload = 'auto';
      const canPlayListeners: Array<() => void> = [];
      const errorListeners: Array<(ev: Event) => void> = [];

      return {
        get loop() {
          return audio.loop;
        },
        set loop(val: boolean) {
          audio.loop = val;
        },
        get volume() {
          return audio.volume;
        },
        set volume(val: number) {
          audio.volume = Math.max(0, Math.min(1, val));
        },
        get paused() {
          return audio.paused;
        },
        play(): Promise<void> | void {
          return audio.play();
        },
        pause(): void {
          audio.pause();
        },
        stop(): void {
          audio.pause();
          try {
            audio.currentTime = 0;
          } catch {
            // Ignore seek failure before metadata loads
          }
        },
        destroy(): void {
          audio.pause();
          for (const fn of canPlayListeners) audio.removeEventListener('canplay', fn);
          for (const fn of errorListeners) audio.removeEventListener('error', fn);
          canPlayListeners.length = 0;
          errorListeners.length = 0;
          audio.src = '';
          try {
            audio.load();
          } catch {
            // Ignore load reset error
          }
        },
        onCanPlay(cb: () => void): void {
          canPlayListeners.push(cb);
          audio.addEventListener('canplay', cb);
        },
        onError(cb: (err?: unknown) => void): void {
          const handler = (ev: Event) => cb(ev);
          errorListeners.push(handler);
          audio.addEventListener('error', handler);
        },
      };
    } catch {
      return null;
    }
  }

  vibrate(tier: HapticTier): void {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const ms = tier === 'heavy' ? 28 : tier === 'medium' ? 16 : 8;
      try {
        navigator.vibrate(ms);
      } catch {
        // Ignore on unsupported browsers
      }
    }
  }

  isRewardedAdAvailable(_placement: AdPlacement): boolean {
    return true;
  }

  showRewardedAd(
    placement: AdPlacement,
    onSimulateOverlay?: (active: boolean, secondsLeft: number, placement: AdPlacement) => void,
  ): Promise<boolean> {
    return new Promise((resolve) => {
      let left = 3;
      onSimulateOverlay?.(true, left, placement);
      const timer = window.setInterval(() => {
        left -= 1;
        if (left <= 0) {
          window.clearInterval(timer);
          onSimulateOverlay?.(false, 0, placement);
          resolve(true);
        } else {
          onSimulateOverlay?.(true, left, placement);
        }
      }, 1000);
    });
  }

  shareScore(summary: ShareSummary): void {
    const modeLabel = summary.mode === 'endless' ? '无尽渡劫' : '第一章·玄冥魔境';
    const text = `我在《灵阵破煞》(${modeLabel})已达${summary.realmName}·战力 ${summary.combatPower}，斩获 ${summary.score} 分（第 ${summary.wave} 波），道友可敢一战？`;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => undefined);
    }
    this.showToast('战力与战绩捷报已复制，可贴入微信群邀战！');
  }

  uploadScore(_score: number, _wave: number, _combatPower?: number): void {
    // Browser preview stores high score & power locally via SaveManager.
  }

  postOpenData(_msg: Record<string, unknown>): void {
    // Open Data Context is WeChat-only.
  }

  getSharedCanvas(): PlatformCanvas | null {
    return null;
  }

  onLifecycle(onHide: () => void, onShow: () => void): void {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) onHide();
      else onShow();
    });
  }

  requestFrame(cb: (nowMs: number) => void): number {
    return window.requestAnimationFrame(cb);
  }

  cancelFrame(id: number): void {
    window.cancelAnimationFrame(id);
  }

  now(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  getToast(): string | null {
    return this.toastText;
  }

  private showToast(msg: string): void {
    this.toastText = msg;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastText = null;
      this.toastTimer = null;
    }, 2400);
  }
}
