import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';

const isCompliance = !process.argv.includes('--full') && process.env.WECHAT_COMPLIANCE !== '0';
const bundlePath = resolve(process.cwd(), 'dist', 'wechat', 'game.js');
const code = readFileSync(bundlePath, 'utf-8');

let drawCalls = 0;
let rafCallback = null;
const touchListeners = {
  start: [],
  move: [],
  end: [],
  cancel: [],
};
const storage = new Map();

function createMockContext() {
  const noop = () => {
    drawCalls += 1;
  };
  return new Proxy(
    {
      canvas: null,
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      globalAlpha: 1,
      font: '12px sans-serif',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      createRadialGradient: () => ({ addColorStop: () => undefined }),
      createLinearGradient: () => ({ addColorStop: () => undefined }),
      measureText: (t) => ({ width: String(t).length * 8 }),
      save: noop,
      restore: noop,
      translate: noop,
      rotate: noop,
      scale: noop,
      setTransform: noop,
      clearRect: noop,
      fillRect: noop,
      strokeRect: noop,
      beginPath: noop,
      closePath: noop,
      moveTo: noop,
      lineTo: noop,
      arc: noop,
      arcTo: noop,
      fill: noop,
      stroke: noop,
      fillText: noop,
      strokeText: noop,
      setLineDash: noop,
      drawImage: noop,
    },
    {
      get(target, prop) {
        if (prop in target) return target[prop];
        return noop;
      },
    },
  );
}

const makeMockCanvas = () => ({
  width: 780,
  height: 1688,
  getContext: (type) => (type === '2d' ? createMockContext() : null),
});

const mockCanvas = makeMockCanvas();

let imagesLoaded = 0;
const loadedImagePaths = [];

const mockWx = {
  createCanvas: () => makeMockCanvas(),
  createImage: () => {
    const img = {
      width: 128,
      height: 128,
      onload: null,
      onerror: null,
      _src: '',
      set src(val) {
        this._src = val;
        loadedImagePaths.push(String(val));
        if (String(val).includes('player-orb.png')) {
          this.width = 384;
          this.height = 128;
        } else if (
          String(val).includes('player-sword.png') ||
          String(val).includes('player-immortal.png') ||
          String(val).includes('hero-')
        ) {
          this.width = 512;
          this.height = 128;
        } else if (String(val).includes('world-objects.png')) {
          this.width = 768;
          this.height = 128;
        } else if (String(val).includes('forge-furnaces.png')) {
          this.width = 384;
          this.height = 128;
        } else if (String(val).includes('materials.png')) {
          this.width = 480;
          this.height = 96;
        } else if (String(val).includes('artifacts.png')) {
          this.width = 480;
          this.height = 288;
        } else if (String(val).includes('skills-meta.png')) {
          this.width = 576;
          this.height = 288;
        } else if (String(val).includes('variant-inlays.png')) {
          this.width = 384;
          this.height = 288;
        } else if (String(val).includes('forge-tools.png')) {
          this.width = 256;
          this.height = 128;
        } else if (String(val).includes('forge-relics.png')) {
          this.width = 288;
          this.height = 192;
        } else if (String(val).includes('vfx-heroes.png')) {
          this.width = 768;
          this.height = 672;
        } else if (String(val).includes('player.png')) {
          this.width = 640;
          this.height = 128;
        } else if (String(val).includes('enemy-moth.png')) {
          this.width = 256;
          this.height = 128;
        } else if (String(val).includes('boss-')) {
          this.width = 768;
          this.height = 192;
        } else if (String(val).includes('enemy-')) {
          this.width = 384;
          this.height = 128;
        } else if (String(val).includes('tile-')) {
          this.width = 256;
          this.height = 256;
        } else if (String(val).includes('prop-')) {
          this.width = 128;
          this.height = 128;
        }
        queueMicrotask(() => {
          imagesLoaded += 1;
          if (typeof this.onload === 'function') this.onload();
        });
      },
      get src() {
        return this._src;
      },
    };
    return img;
  },
  getWindowInfo: () => ({
    windowWidth: 390,
    windowHeight: 844,
    pixelRatio: 2,
    safeArea: { top: 44, bottom: 810 },
  }),
  getMenuButtonBoundingClientRect: () => ({ left: 286, bottom: 80 }),
  onTouchStart: (fn) => touchListeners.start.push(fn),
  onTouchMove: (fn) => touchListeners.move.push(fn),
  onTouchEnd: (fn) => touchListeners.end.push(fn),
  onTouchCancel: (fn) => touchListeners.cancel.push(fn),
  getStorageSync: (k) => storage.get(k) || '',
  setStorageSync: (k, v) => storage.set(k, v),
  createWebAudioContext: () => null,
  createInnerAudioContext: () => ({
    src: '',
    loop: false,
    obeyMuteSwitch: true,
    volume: 1,
    play() {},
    pause() {},
    stop() {},
    destroy() {},
    onCanPlay() {},
    offCanPlay() {},
    onEnded() {},
    onError() {},
    offEnded() {},
    offError() {},
  }),
  vibrateShort: () => undefined,
  showShareMenu: () => undefined,
  onShareAppMessage: () => undefined,
  setUserCloudStorage: () => undefined,
  getOpenDataContext: () => ({ postMessage: () => undefined, canvas: mockCanvas }),
  onHide: () => undefined,
  onShow: () => undefined,
};

let fakeNowMs = 1000;

// Pure DOM-less sandbox: NO window, NO document!
const sandbox = {
  wx: mockWx,
  console,
  Math,
  Date,
  JSON,
  Array,
  Object,
  Number,
  String,
  Boolean,
  Promise,
  Map,
  Set,
  Error,
  TypeError,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  requestAnimationFrame: (cb) => {
    rafCallback = cb;
    return 1;
  },
  cancelAnimationFrame: () => undefined,
};

vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: 'dist/wechat/game.js' });

// Allow async wx.createImage onload microtasks to resolve before combat frames
await new Promise((r) => setTimeout(r, 10));

if (typeof rafCallback !== 'function') {
  throw new Error('WeChat game.js did not schedule requestAnimationFrame loop');
}

// Run 5 idle title frames
for (let i = 0; i < 5; i++) {
  fakeNowMs += 17;
  rafCallback(fakeNowMs);
}

const tap = (x, y) => {
  touchListeners.start.forEach((fn) =>
    fn({ changedTouches: [{ identifier: 9, clientX: x, clientY: y }] }),
  );
  touchListeners.end.forEach((fn) =>
    fn({ changedTouches: [{ identifier: 9, clientX: x, clientY: y }] }),
  );
};

// Visit Forge -> Craft -> Codex -> Leaderboard -> back to Title
tap(58, 778); // open_forge
for (let i = 0; i < 4; i++) {
  fakeNowMs += 17;
  rafCallback(fakeNowMs);
}
tap(280, 782); // goto_codex
for (let i = 0; i < 4; i++) {
  fakeNowMs += 17;
  rafCallback(fakeNowMs);
}
tap(104, 782); // close_subpage -> Title
for (let i = 0; i < 4; i++) {
  fakeNowMs += 17;
  rafCallback(fakeNowMs);
}
tap(332, 778); // open_rank
for (let i = 0; i < 4; i++) {
  fakeNowMs += 17;
  rafCallback(fakeNowMs);
}
tap(195, 775); // close_subpage -> Title
for (let i = 0; i < 4; i++) {
  fakeNowMs += 17;
  rafCallback(fakeNowMs);
}

// Simulate finger touch down -> drag upward -> charge 70 frames -> release to shatter title seal
touchListeners.start.forEach((fn) =>
  fn({ changedTouches: [{ identifier: 1, clientX: 195, clientY: 540 }] }),
);
touchListeners.move.forEach((fn) =>
  fn({ changedTouches: [{ identifier: 1, clientX: 195, clientY: 450 }] }),
);
for (let i = 0; i < 70; i++) {
  fakeNowMs += 17;
  rafCallback(fakeNowMs);
}
touchListeners.end.forEach((fn) =>
  fn({ changedTouches: [{ identifier: 1, clientX: 195, clientY: 450 }] }),
);

// Run 180 frames through transition + active Wave 1 combat
for (let i = 0; i < 180; i++) {
  fakeNowMs += 17;
  rafCallback(fakeNowMs);
}

if (drawCalls < 500) {
  throw new Error(`Expected rich Canvas 2D draw calls, got only ${drawCalls}`);
}
if (isCompliance) {
  const leakedPaths = loadedImagePaths.filter(
    (p) => p.includes('hero-teyoupu') || p.includes('hero-matela'),
  );
  if (leakedPaths.length > 0) {
    throw new Error(`Blocked compliance hero assets requested in sandbox: ${leakedPaths.join(', ')}`);
  }
}
const expectedAssets = isCompliance ? 50 : 58;
if (imagesLoaded !== expectedAssets) {
  throw new Error(
    `Expected ${expectedAssets} visual assets in ${isCompliance ? 'COMPLIANCE' : 'FULL'} mode, got ${imagesLoaded}`,
  );
}

const openDataPath = resolve(process.cwd(), 'dist', 'wechat', 'openDataContext', 'index.js');
const openDataCode = readFileSync(openDataPath, 'utf-8');
if (/sharedCanvas\.(width|height)\s*=/.test(openDataCode)) {
  throw new Error('openDataContext/index.js must not resize sharedCanvas dimensions directly');
}

console.log(
  `[smoke-wechat] PASS (${isCompliance ? 'COMPLIANCE' : 'FULL'}): DOM-less wx sandbox executed 255 frames cleanly (${drawCalls} Canvas 2D calls, ${imagesLoaded} assets loaded).`,
);
