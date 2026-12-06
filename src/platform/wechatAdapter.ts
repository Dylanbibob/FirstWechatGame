import { getWeChatRewardedAdUnitId } from '../config/params';
import { createNoopGlobalLeaderboardProvider } from '../game/globalLeaderboard';
import type {
  AdPlacement,
  AudioContextLike,
  BgmPlayerLike,
  FriendRankAuthStatus,
  HapticTier,
  PlatformAdapter,
  PlatformCanvas,
  PlatformImage,
  PointerHandlers,
  ShareSummary,
  ViewportMetrics,
} from './types';

// WeChat Mini Game global runtime declaration
// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const wx: any;
declare function requestAnimationFrame(cb: (nowMs: number) => void): number;
declare function cancelAnimationFrame(id: number): void;

interface WxTouch {
  identifier: number;
  clientX: number;
  clientY: number;
}

export class WeChatAdapter implements PlatformAdapter {
  readonly kind = 'wechat' as const;
  readonly debugEnabled = false;
  readonly globalLeaderboard = createNoopGlobalLeaderboardProvider();

  private canvas: PlatformCanvas;
  private metrics: ViewportMetrics;
  private activeTouchId: number | null = null;
  private lastTouchPos = { x: 0, y: 0 };
  private forceReleaseTouch: (() => void) | null = null;
  private toastText: string | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private rewardedAds = new Map<string, any>();

  constructor() {
    this.canvas = wx.createCanvas() as PlatformCanvas;
    this.metrics = this.measure();
    this.applyCanvasScale();
    this.registerShareMenu();
    this.preloadConfiguredRewardedAds();
  }

  private measure(): ViewportMetrics {
    const winInfo =
      typeof wx.getWindowInfo === 'function'
        ? wx.getWindowInfo()
        : wx.getSystemInfoSync();
    const width = Math.max(320, Math.round(winInfo.windowWidth || 375));
    const height = Math.max(560, Math.round(winInfo.windowHeight || 667));
    const dpr = Math.min(winInfo.pixelRatio || 2, 2);

    const safeArea = winInfo.safeArea || { top: 20, bottom: height };
    const safeTop = Math.max(12, Math.round(safeArea.top || 20));
    const safeBottom = Math.max(12, Math.round(height - (safeArea.bottom || height)));

    let capsuleLeft = width - 104;
    let capsuleBottom = safeTop + 38;
    try {
      if (typeof wx.getMenuButtonBoundingClientRect === 'function') {
        const rect = wx.getMenuButtonBoundingClientRect();
        if (rect && rect.left > 0) {
          capsuleLeft = Math.round(rect.left) - 10;
          capsuleBottom = Math.round(rect.bottom) + 6;
        }
      }
    } catch {
      // Fallback to safe estimates
    }

    return {
      width,
      height,
      dpr,
      safeTop,
      safeBottom,
      capsuleLeft,
      capsuleBottom,
    };
  }

  private applyCanvasScale(): void {
    const { width, height, dpr } = this.metrics;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
  }

  private registerShareMenu(): void {
    try {
      if (typeof wx.showShareMenu === 'function') {
        wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] });
      }
      if (typeof wx.onShareAppMessage === 'function') {
        wx.onShareAppMessage(() => ({
          title: '单指聚灵破万煞！《灵阵破煞》邀你渡劫试阵',
          imageUrl: 'assets/brand/share-card.jpg',
        }));
      }
    } catch {
      // Ignore in tourist sandbox
    }
  }

  getViewport(): ViewportMetrics {
    return this.metrics;
  }

  getMainCanvas(): PlatformCanvas {
    return this.canvas;
  }

  createOffscreenCanvas(pixelWidth: number, pixelHeight: number): PlatformCanvas | null {
    try {
      const c = wx.createCanvas() as PlatformCanvas;
      c.width = Math.max(1, Math.round(pixelWidth));
      c.height = Math.max(1, Math.round(pixelHeight));
      return c;
    } catch {
      return null;
    }
  }

  loadImage(src: string): Promise<PlatformImage | null> {
    return new Promise((resolve) => {
      try {
        if (typeof wx.createImage !== 'function') {
          resolve(null);
          return;
        }
        const img = wx.createImage();
        img.onload = () => resolve(img as PlatformImage);
        img.onerror = () => resolve(null);
        img.src = src;
      } catch {
        resolve(null);
      }
    });
  }

  onResize(_cb: (metrics: ViewportMetrics) => void): void {
    // Portrait orientation is fixed in game.json.
  }

  onPointer(handlers: PointerHandlers): void {
    const pickTouch = (touches: WxTouch[], id: number): WxTouch | null => {
      for (let i = 0; i < touches.length; i++) {
        if (touches[i].identifier === id) return touches[i];
      }
      return null;
    };

    const forceRelease = () => {
      if (this.activeTouchId === null) return;
      const staleId = this.activeTouchId;
      this.activeTouchId = null;
      handlers.onEnd(this.lastTouchPos.x, this.lastTouchPos.y, staleId);
    };
    this.forceReleaseTouch = forceRelease;

    wx.onTouchStart((ev: { changedTouches?: WxTouch[]; touches?: WxTouch[] }) => {
      const list = ev.changedTouches || [];
      if (list.length === 0) return;
      if (this.activeTouchId !== null) {
        if (Array.isArray(ev.touches) && !pickTouch(ev.touches, this.activeTouchId)) {
          forceRelease();
        } else {
          return;
        }
      }
      const t = list[0];
      this.activeTouchId = t.identifier;
      this.lastTouchPos = { x: t.clientX, y: t.clientY };
      handlers.onStart(t.clientX, t.clientY, t.identifier);
    });

    wx.onTouchMove((ev: { changedTouches?: WxTouch[]; touches?: WxTouch[] }) => {
      if (this.activeTouchId === null) return;
      const t =
        pickTouch(ev.changedTouches || [], this.activeTouchId) ||
        pickTouch(ev.touches || [], this.activeTouchId);
      if (!t) return;
      this.lastTouchPos = { x: t.clientX, y: t.clientY };
      handlers.onMove(t.clientX, t.clientY, t.identifier);
    });

    const finish = (ev: { changedTouches?: WxTouch[] }) => {
      if (this.activeTouchId === null) return;
      const t = pickTouch(ev.changedTouches || [], this.activeTouchId);
      if (!t) return;
      const id = this.activeTouchId;
      this.activeTouchId = null;
      this.lastTouchPos = { x: t.clientX, y: t.clientY };
      handlers.onEnd(t.clientX, t.clientY, id);
    };

    wx.onTouchEnd(finish);
    wx.onTouchCancel(finish);
  }

  storageGet(key: string): string | null {
    try {
      const val = wx.getStorageSync(key);
      return typeof val === 'string' && val.length > 0 ? val : null;
    } catch {
      return null;
    }
  }

  storageSet(key: string, value: string): void {
    try {
      wx.setStorageSync(key, value);
    } catch {
      // Ignore storage failures
    }
  }

  createAudioContext(): AudioContextLike | null {
    try {
      if (typeof wx.createWebAudioContext === 'function') {
        return wx.createWebAudioContext() as AudioContextLike;
      }
      return null;
    } catch {
      return null;
    }
  }

  createBgmPlayer(src: string): BgmPlayerLike | null {
    try {
      if (typeof wx.createInnerAudioContext !== 'function') return null;
      const inner = wx.createInnerAudioContext();
      inner.obeyMuteSwitch = true;
      inner.autoplay = false;
      inner.src = src;

      const canPlayHandlers: Array<() => void> = [];
      const errorHandlers: Array<(err?: unknown) => void> = [];

      return {
        get loop() {
          return Boolean(inner.loop);
        },
        set loop(val: boolean) {
          inner.loop = val;
        },
        get volume() {
          return typeof inner.volume === 'number' ? inner.volume : 1;
        },
        set volume(val: number) {
          inner.volume = Math.max(0, Math.min(1, val));
        },
        get paused() {
          return Boolean(inner.paused);
        },
        play(): void {
          inner.play?.();
        },
        pause(): void {
          inner.pause?.();
        },
        stop(): void {
          inner.stop?.();
        },
        destroy(): void {
          try {
            inner.stop?.();
          } catch {
            // Ignore stop failure
          }
          for (const fn of canPlayHandlers) inner.offCanplay?.(fn);
          for (const fn of errorHandlers) inner.offError?.(fn);
          canPlayHandlers.length = 0;
          errorHandlers.length = 0;
          inner.destroy?.();
        },
        onCanPlay(cb: () => void): void {
          canPlayHandlers.push(cb);
          inner.onCanplay?.(cb);
        },
        onError(cb: (err?: unknown) => void): void {
          errorHandlers.push(cb);
          inner.onError?.(cb);
        },
      };
    } catch {
      return null;
    }
  }

  vibrate(tier: HapticTier): void {
    try {
      if (typeof wx.vibrateShort === 'function') {
        wx.vibrateShort({ type: tier });
      }
    } catch {
      // Ignore on unsupported devices
    }
  }

  private preloadConfiguredRewardedAds(): void {
    if (typeof wx === 'undefined' || typeof wx.createRewardedVideoAd !== 'function') return;
    const placements: AdPlacement[] = ['revive', 'reroll', 'double_stones', 'forge_charm'];
    const seen = new Set<string>();
    for (const placement of placements) {
      const adUnitId = getWeChatRewardedAdUnitId(placement);
      if (!adUnitId || seen.has(adUnitId)) continue;
      seen.add(adUnitId);
      const videoAd = this.getOrCreateRewardedAd(adUnitId);
      try {
        void videoAd?.load?.()?.catch?.(() => undefined);
      } catch {
        // Ignore preload error
      }
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private getOrCreateRewardedAd(adUnitId: string): any {
    const cached = this.rewardedAds.get(adUnitId);
    if (cached) return cached;
    const videoAd = wx.createRewardedVideoAd({ adUnitId });
    this.rewardedAds.set(adUnitId, videoAd);
    return videoAd;
  }

  isRewardedAdAvailable(placement: AdPlacement): boolean {
    if (typeof wx === 'undefined' || typeof wx.createRewardedVideoAd !== 'function') {
      return false;
    }
    return getWeChatRewardedAdUnitId(placement).length > 0;
  }

  reportEvent(eventId: string, data?: Record<string, string | number>): void {
    try {
      if (typeof wx !== 'undefined' && typeof wx.reportEvent === 'function') {
        wx.reportEvent(eventId, data ?? {});
      }
    } catch {
      // Ignore analytics errors
    }
  }

  showRewardedAd(
    placement: AdPlacement,
    _onSimulateOverlay?: (active: boolean, secondsLeft: number, placement: AdPlacement) => void,
  ): Promise<boolean> {
    const adUnitId = getWeChatRewardedAdUnitId(placement);
    if (!adUnitId || typeof wx === 'undefined' || typeof wx.createRewardedVideoAd !== 'function') {
      return Promise.resolve(false);
    }

    return new Promise((resolve) => {
      try {
        const videoAd = this.getOrCreateRewardedAd(adUnitId);
        let settled = false;
        const cleanup = () => {
          videoAd.offClose?.(onClose);
          videoAd.offError?.(onErr);
        };
        const onClose = (res: { isEnded?: boolean } | undefined) => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(Boolean(!res || res.isEnded));
        };
        const onErr = (err?: { errCode?: number }) => {
          if (settled) return;
          settled = true;
          cleanup();
          this.reportEvent('ad_load_fail', {
            placement,
            errCode: Number(err?.errCode) || -1,
          });
          this.showToast('暂未拉取到合适视频，请稍后再试');
          resolve(false);
        };
        videoAd.onClose(onClose);
        videoAd.onError(onErr);
        videoAd
          .show()
          .catch(() => videoAd.load().then(() => videoAd.show()))
          .catch((err: { errCode?: number }) => {
            onErr(err);
          });
      } catch {
        resolve(false);
      }
    });
  }

  shareScore(summary: ShareSummary): void {
    const modeLabel = summary.mode === 'endless' ? '无尽渡劫' : '玄冥魔境';
    try {
      if (typeof wx.shareAppMessage === 'function') {
        wx.shareAppMessage({
          title: `【${summary.realmName} · 战力${summary.combatPower}】我在《灵阵破煞·${modeLabel}》斩获 ${summary.score} 分！`,
          imageUrl: 'assets/brand/share-card.jpg',
        });
      }
    } catch {
      this.showToast('当前环境暂不支持转发');
    }
  }

  uploadScore(score: number, wave: number, combatPower = 0): Promise<boolean> {
    if (typeof wx.setUserCloudStorage !== 'function') {
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(ok);
      };
      const timer = setTimeout(() => finish(false), 1200);
      try {
        const nowSec = Math.floor(Date.now() / 1000);
        wx.setUserCloudStorage({
          KVDataList: [
            {
              key: 'lingzhen_score',
              value: JSON.stringify({
                wxgame: { score, update_time: nowSec },
                wave,
              }),
            },
            {
              key: 'lingzhen_power',
              value: JSON.stringify({
                wxgame: { score: combatPower, update_time: nowSec },
              }),
            },
          ],
          success: () => finish(true),
          fail: () => finish(false),
        });
      } catch {
        finish(false);
      }
    });
  }

  ensureFriendRankAuth(): Promise<FriendRankAuthStatus> {
    if (typeof wx.getSetting !== 'function') {
      return Promise.resolve('unsupported');
    }
    return new Promise((resolve) => {
      try {
        wx.getSetting({
          success: (res: { authSetting?: Record<string, boolean> }) => {
            const state = res?.authSetting?.['scope.WxFriendInteraction'];
            if (state === true) {
              resolve('authorized');
              return;
            }
            if (state === false) {
              resolve('denied');
              return;
            }
            if (typeof wx.authorize === 'function') {
              wx.authorize({
                scope: 'scope.WxFriendInteraction',
                success: () => resolve('authorized'),
                fail: () => resolve('denied'),
              });
            } else {
              resolve('authorized');
            }
          },
          fail: () => resolve('unknown'),
        });
      } catch {
        resolve('unknown');
      }
    });
  }

  openFriendRankSettings(): Promise<boolean> {
    if (typeof wx.openSetting !== 'function') {
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      try {
        wx.openSetting({
          success: (res: { authSetting?: Record<string, boolean> }) => {
            resolve(Boolean(res?.authSetting?.['scope.WxFriendInteraction']));
          },
          fail: () => resolve(false),
        });
      } catch {
        resolve(false);
      }
    });
  }

  postOpenData(msg: Record<string, unknown>): void {
    try {
      const ctx = typeof wx.getOpenDataContext === 'function' ? wx.getOpenDataContext() : null;
      ctx?.postMessage(msg);
    } catch {
      // Ignore in tourist mode
    }
  }

  getSharedCanvas(): PlatformCanvas | null {
    try {
      const ctx = typeof wx.getOpenDataContext === 'function' ? wx.getOpenDataContext() : null;
      return (ctx && ctx.canvas) || null;
    } catch {
      return null;
    }
  }

  onLifecycle(onHide: () => void, onShow: () => void): void {
    try {
      wx.onHide?.(() => {
        this.forceReleaseTouch?.();
        onHide();
      });
      wx.onShow?.(() => onShow());
    } catch {
      // Ignore
    }
  }

  requestFrame(cb: (nowMs: number) => void): number {
    if (typeof requestAnimationFrame === 'function') {
      return requestAnimationFrame(cb);
    }
    return setTimeout(() => cb(this.now()), 16) as unknown as number;
  }

  cancelFrame(id: number): void {
    if (typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(id);
    } else {
      clearTimeout(id as unknown as ReturnType<typeof setTimeout>);
    }
  }

  now(): number {
    return Date.now();
  }

  getToast(): string | null {
    return this.toastText;
  }

  private showToast(msg: string): void {
    this.toastText = msg;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastText = null;
      this.toastTimer = null;
    }, 2200);
  }
}
