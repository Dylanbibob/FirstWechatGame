export type HapticTier = 'light' | 'medium' | 'heavy';

export type AdPlacement = 'revive' | 'reroll' | 'double_stones' | 'forge_charm';

export interface ViewportMetrics {
  width: number;
  height: number;
  dpr: number;
  safeTop: number;
  safeBottom: number;
  /** X coordinate to keep right-side HUD / buttons clear of WeChat capsule */
  capsuleLeft: number;
  capsuleBottom: number;
}

export interface PointerHandlers {
  onStart: (x: number, y: number, id: number) => void;
  onMove: (x: number, y: number, id: number) => void;
  onEnd: (x: number, y: number, id: number) => void;
}

export interface KeyState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  charge: boolean;
}

export interface ShareSummary {
  score: number;
  wave: number;
  clearedChapter: boolean;
  mode: 'chapter1' | 'endless';
  combatPower: number;
  realmName: string;
}

export interface PlatformCanvas {
  width: number;
  height: number;
  getContext(type: '2d'): CanvasRenderingContext2D | null;
}

export interface PlatformImage {
  readonly width: number;
  readonly height: number;
}

export interface AudioNodeLike {
  connect(dest: AudioNodeLike): void;
  disconnect?(): void;
}

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, time: number): void;
  linearRampToValueAtTime(value: number, time: number): void;
  exponentialRampToValueAtTime(value: number, time: number): void;
}

export interface OscillatorLike extends AudioNodeLike {
  type: OscillatorType;
  frequency: AudioParamLike;
  onended?: (() => void) | null;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface GainLike extends AudioNodeLike {
  gain: AudioParamLike;
}

export interface AudioContextLike {
  readonly currentTime: number;
  readonly state?: string;
  readonly destination: AudioNodeLike;
  resume?(): Promise<void> | void;
  suspend?(): Promise<void> | void;
  createOscillator(): OscillatorLike;
  createGain(): GainLike;
}

export interface BgmPlayerLike {
  loop: boolean;
  volume: number;
  readonly paused?: boolean;
  play(): Promise<void> | void;
  pause(): void;
  stop?(): void;
  destroy?(): void;
  onCanPlay?(cb: () => void): void;
  onError?(cb: (err?: unknown) => void): void;
}

export type LeaderboardScope = 'friends' | 'global';

export type LeaderboardTab = 'power' | 'score';

export type FriendRankAuthStatus = 'unknown' | 'authorized' | 'denied' | 'unsupported';

export interface GlobalRankEntry {
  uid: string;
  alias: string;
  realmName: string;
  value: number;
  wave: number;
  isSelf?: boolean;
}

export interface GlobalLeaderboardSnapshot {
  enabled: boolean;
  tab: LeaderboardTab;
  entries: GlobalRankEntry[];
  selfRank: number | null;
  updatedAtMs: number;
}

export interface GlobalLeaderboardProvider {
  isEnabled(): boolean;
  submitScore(payload: {
    score: number;
    wave: number;
    combatPower: number;
    realmName: string;
    alias?: string;
  }): Promise<boolean>;
  fetchBoard(tab: LeaderboardTab, limit?: number): Promise<GlobalLeaderboardSnapshot>;
}

export interface PlatformAdapter {
  readonly kind: 'browser' | 'wechat' | 'headless';
  readonly debugEnabled: boolean;
  getViewport(): ViewportMetrics;
  getMainCanvas(): PlatformCanvas;
  createOffscreenCanvas?(pixelWidth: number, pixelHeight: number): PlatformCanvas | null;
  loadImage?(src: string): Promise<PlatformImage | null>;
  onResize(cb: (metrics: ViewportMetrics) => void): void;
  onPointer(handlers: PointerHandlers): void;
  getKeyState?(): KeyState;
  storageGet(key: string): string | null;
  storageSet(key: string, value: string): void;
  createAudioContext(): AudioContextLike | null;
  createBgmPlayer?(src: string): BgmPlayerLike | null;
  vibrate(tier: HapticTier): void;
  isRewardedAdAvailable?(placement: AdPlacement): boolean;
  showRewardedAd(
    placement: AdPlacement,
    onSimulateOverlay?: (active: boolean, secondsLeft: number, placement: AdPlacement) => void,
  ): Promise<boolean>;
  reportEvent?(eventId: string, data?: Record<string, string | number>): void;
  shareScore(summary: ShareSummary): void;
  uploadScore(score: number, wave: number, combatPower?: number): Promise<boolean> | void;
  ensureFriendRankAuth?(): Promise<FriendRankAuthStatus>;
  openFriendRankSettings?(): Promise<boolean>;
  readonly globalLeaderboard?: GlobalLeaderboardProvider;
  postOpenData(msg: Record<string, unknown>): void;
  getSharedCanvas(): PlatformCanvas | null;
  onLifecycle(onHide: () => void, onShow: () => void): void;
  requestFrame(cb: (nowMs: number) => void): number;
  cancelFrame(id: number): void;
  now(): number;
  getToast(): string | null;
}
