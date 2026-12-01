import { describe, expect, it } from 'vitest';
import { SynthAudio } from '../audio/SynthAudio';
import { BIOME_LIST, BIOME_MAP, WORLD_CONFIG } from '../config/biomes';
import { TUNING, computeXpToNext } from '../config/params';
import { GameEngine } from '../game/engine';
import { SaveManager } from '../game/storage';
import type {
  AudioContextLike,
  PlatformAdapter,
  PlatformCanvas,
  ViewportMetrics,
} from '../platform/types';

function createBiomeTestPlatform(rawSave?: string): {
  adapter: PlatformAdapter;
  storage: Map<string, string>;
} {
  const storage = new Map<string, string>();
  if (rawSave) {
    storage.set('lingzhen_posha_save_v1', rawSave);
  }
  const metrics: ViewportMetrics = {
    width: 390,
    height: 844,
    dpr: 2,
    safeTop: 20,
    safeBottom: 20,
    capsuleLeft: 280,
    capsuleBottom: 60,
  };
  const adapter: PlatformAdapter = {
    kind: 'headless',
    debugEnabled: false,
    getViewport: () => metrics,
    getMainCanvas: () => ({ width: 780, height: 1688, getContext: () => null }) as PlatformCanvas,
    onResize: () => undefined,
    onPointer: () => undefined,
    storageGet: (k) => storage.get(k) ?? null,
    storageSet: (k, v) => {
      storage.set(k, v);
    },
    createAudioContext: () => null as AudioContextLike | null,
    vibrate: () => undefined,
    showRewardedAd: async () => true,
    shareScore: () => undefined,
    uploadScore: () => undefined,
    postOpenData: () => undefined,
    getSharedCanvas: () => null,
    onLifecycle: () => undefined,
    requestFrame: () => 1,
    cancelFrame: () => undefined,
    now: () => 1000,
    getToast: () => null,
  };
  return { adapter, storage };
}

describe('大地图秘境、数值平衡与存档迁移测试', () => {
  it('5 大秘境配置完整且经验曲线呈递进增长', () => {
    expect(BIOME_LIST.map((b) => b.id)).toEqual(['land', 'sea', 'crypt', 'volcano', 'heaven']);
    for (const biome of BIOME_LIST) {
      expect(BIOME_MAP[biome.id]).toBe(biome);
      expect(biome.tilePath).toBe(`assets/biomes/tile-${biome.id}.jpg`);
      expect(biome.propPaths.length).toBe(2);
    }

    const curve = [1, 2, 3, 4, 5, 6].map((lv) => computeXpToNext(lv));
    expect(curve).toEqual([20, 34, 52, 74, 100, 130]);
    for (let i = 1; i < curve.length; i++) {
      expect(curve[i]).toBeGreaterThan(curve[i - 1]);
    }
  });

  it('SaveData v2 向 v4 兼容迁移：保留原记录、回填 clearedBiomes.land 与教程状态', () => {
    const v2Json = JSON.stringify({
      version: 2,
      spiritStones: 88,
      bestScore: 2400,
      bestWave: 6,
      chapter1Cleared: true,
      endlessUnlocked: true,
      materials: { iron: 10, crystal: 3, core: 1, charms: 2 },
    });
    const { adapter } = createBiomeTestPlatform(v2Json);
    const save = new SaveManager(adapter);
    const data = save.getData();

    expect(data.version).toBe(4);
    expect(data.selectedBiome).toBe('land');
    expect(data.clearedBiomes.land).toBe(true);
    expect(data.spiritStones).toBe(88);
    expect(data.tutorial.completed).toBe(true);
    expect(WORLD_CONFIG.combatCameraZoom).toBe(1.24);
  });

  it('1280x1560 大地图镜头平滑跟随主角，且聚灵泉与赤晶灵矿交互生效', () => {
    const { adapter } = createBiomeTestPlatform();
    const engine = new GameEngine(adapter, new SynthAudio(adapter, true), new SaveManager(adapter));
    engine.setSeed(99);
    engine.startNewRun('chapter1', 'volcano');
    engine.enemies = [];
    engine.spawnCooldown = 999;

    expect(engine.camera.worldWidth).toBe(WORLD_CONFIG.width);
    expect(engine.camera.worldHeight).toBe(WORLD_CONFIG.height);
    expect(engine.player.x).toBe(WORLD_CONFIG.width / 2);
    expect(engine.worldProps.length).toBe(16);

    const initCamX = engine.camera.x;
    engine.player.x = WORLD_CONFIG.width - 120;
    for (let i = 0; i < 20; i++) engine.stepFixed();
    expect(engine.camera.x).toBeGreaterThan(initCamX + 100);

    // Standing inside a spring reduces charge duration!
    const normalChargeSec = engine.getChargeDurationSec();
    const spring = engine.worldEvents.find((ev) => ev.kind === 'spring')!;
    engine.player.x = spring.x;
    engine.player.y = spring.y;
    engine.stepFixed();
    expect(engine.playerInSpring).toBe(true);
    expect(engine.getChargeDurationSec()).toBeLessThan(normalChargeSec);

    // Shattering ore via golden burst grants crystal + iron + XP drop
    const ore = engine.worldEvents.find((ev) => ev.kind === 'ore')!;
    const prevCrystal = engine.crystalEarnedThisRun;
    const prevIron = engine.ironEarnedThisRun;
    engine.player.x = ore.x + 12;
    engine.player.y = ore.y;
    engine.player.charging = true;
    engine.player.chargeRatio = 0.85;
    engine.releaseBurst();

    expect(engine.worldEvents.some((ev) => ev.id === ore.id)).toBe(false);
    expect(engine.crystalEarnedThisRun).toBe(prevCrystal + 1);
    expect(engine.ironEarnedThisRun).toBe(prevIron + 2);
    expect(TUNING.maxRingRadius).toBe(134);
  });

  it('通关特定秘境仅首通触发一次首破重赏', () => {
    const { adapter } = createBiomeTestPlatform();
    const engine = new GameEngine(adapter, new SynthAudio(adapter, true), new SaveManager(adapter));
    engine.startNewRun('chapter1', 'sea');

    engine.finalizeRun(true);
    expect(engine.runSummary?.biomeId).toBe('sea');
    expect(engine.runSummary?.firstClearBonusApplied).toBe(true);
    expect(engine.saveManager.getData().clearedBiomes.sea).toBe(true);

    // Second clear on the same biome does not re-award firstClearBonusApplied
    engine.startNewRun('chapter1', 'sea');
    engine.finalizeRun(true);
    expect(engine.runSummary?.firstClearBonusApplied).toBe(false);
  });
});
