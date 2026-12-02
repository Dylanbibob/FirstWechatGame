import {
  ARTIFACT_MAP,
  computePowerBreakdown,
  type ArtifactSlot,
  type FurnaceTierId,
} from '../config/artifacts';
import { BIOME_LIST, BIOME_MAP, WORLD_CONFIG, type BiomeId } from '../config/biomes';
import {
  ANTI_LULL_COOLDOWN_SEC,
  CHAPTER_1_WAVES,
  WAVE_INTRO_GRACE_SEC,
  buildEndlessWave,
  computeWavePacing,
  type WaveDefinition,
  type WavePacingSnapshot,
} from '../config/chapters';
import {
  EVOLUTION_MAP,
  TRIBULATION_CONFIG,
  getStageUnlockLevels,
  getTitleAvatarStage,
  type EvolutionStage,
  type EvolutionStageConfig,
} from '../config/evolution';
import type { ForgeRelicId } from '../config/forgeTax';
import { HERO_MAP, getHeroDef, type HeroDef, type HeroId } from '../config/heroes';
import { META_UPGRADES, getMetaUpgradeCost, type MetaUpgradeId } from '../config/metaUpgrades';
import {
  BOSS_CONFIG,
  ENEMY_ARCHETYPES,
  FIXED_DT,
  TUNING,
  computeXpToNext,
  type EnemyArchetypeId,
} from '../config/params';
import {
  SKILL_DEFS,
  SKILL_MAP,
  SYNERGY_MAP,
  computeSkillSynergies,
  getArmorPierceBonus,
  rollWeightedSkillChoices,
  type SkillId,
  type SkillSynergySummary,
  type SynergyId,
} from '../config/skills';
import type { SynthAudio } from '../audio/SynthAudio';
import type { AdPlacement, HapticTier, PlatformAdapter, ViewportMetrics } from '../platform/types';
import {
  claimCodexMilestone,
  craftArtifact,
  equipArtifact,
  getArtifactCombatStats,
  temperArtifact,
  type ArtifactCombatStats,
} from './forge';
import {
  cashOutKeepArtifact,
  cashOutTribute,
  executeAnvilStrike,
  startAnvilSession,
  unlockOrToggleForgeRelic,
} from './forgeSession';
import type { SaveManager } from './storage';
import type {
  AdSimulationState,
  AnvilSessionState,
  AnvilVfxState,
  BossState,
  CameraState,
  ChainArcFx,
  ChargeTier,
  DecoyEntity,
  Enemy,
  EnemyBullet,
  FloatingTextFx,
  ForgeAnimState,
  ForgeOutcome,
  GameMode,
  GamePhase,
  GoldWallEntity,
  GroundHazard,
  HeavenStrikeFx,
  HitMarkFx,
  HomingNeedle,
  ParticleFx,
  PendingChainBlast,
  PendingEchoBurst,
  PendingRocketStrike,
  PickupOrb,
  PlayerState,
  Rect,
  RunSummary,
  ShockwaveFx,
  SkillDraftState,
  SlashBeamFx,
  TitleSealState,
  TribulationState,
  UiButtonHitbox,
  WorldEventNode,
  WorldProp,
} from './types';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

function pointInRect(px: number, py: number, r: Rect): boolean {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

export class GameEngine {
  readonly platform: PlatformAdapter;
  readonly audio: SynthAudio;
  readonly saveManager: SaveManager;

  viewport: ViewportMetrics;
  phase: GamePhase = 'TITLE_PLAYABLE';
  mode: GameMode = 'chapter1';
  phaseBeforePause: GamePhase = 'PLAYING';
  activeBiome: BiomeId = 'land';

  camera: CameraState = { x: 0, y: 0, worldWidth: 390, worldHeight: 844, zoom: 1 };
  worldProps: WorldProp[] = [];
  worldEvents: WorldEventNode[] = [];
  playerInSpring = false;
  private worldEventRespawnCooldown = 0;

  player!: PlayerState;
  titleSeal!: TitleSealState;
  enemies: Enemy[] = [];
  bullets: EnemyBullet[] = [];
  needles: HomingNeedle[] = [];
  pickups: PickupOrb[] = [];
  decoys: DecoyEntity[] = [];
  pendingEchoes: PendingEchoBurst[] = [];
  pendingChains: PendingChainBlast[] = [];
  groundHazards: GroundHazard[] = [];

  qiVeinAnchorX = 0;
  qiVeinAnchorY = 0;
  qiVeinBurstCount = 0;
  qiVeinTier: 0 | 1 | 2 = 0;
  qiVeinDepleted = false;
  qiVeinBoostTimer = 0;
  dragonComboStacks = 0;
  private dragonComboDist = 0;
  private dragonComboIdleGrace = 0;
  private dragonComboDecayTimer = 0;
  afkLockedActive = false;
  private afkAnchorX = 0;
  private afkAnchorY = 0;
  private afkIdleTimerSec = 0;
  private afkHazardCooldownSec = 0;
  bulletSlowTimer = 0;
  stasisEmpowered = false;
  dragonStrideDist = 0;
  dragonStrideReady = false;

  private bloodTribulationCooldownSec = 0;
  private wispHazardCooldownSec = 0;
  private draftsWithoutHighRarity = 0;

  shockwaves: ShockwaveFx[] = [];
  slashBeams: SlashBeamFx[] = [];
  chainArcs: ChainArcFx[] = [];
  heavenStrikes: HeavenStrikeFx[] = [];
  hitMarks: HitMarkFx[] = [];
  particles: ParticleFx[] = [];
  floatingTexts: FloatingTextFx[] = [];

  boss: BossState;

  // Run telemetry
  score = 0;
  kills = 0;
  maxChain = 0;
  goldenBursts = 0;
  stonesEarnedThisRun = 0;
  ironEarnedThisRun = 0;
  crystalEarnedThisRun = 0;
  coreEarnedThisRun = 0;
  revivedThisRun = false;
  waveNumber = 1;
  waveTimer = 0;
  spawnCooldown = 0;
  waveBannerTimer = 0;
  waveBannerText = '';
  transitionTimer = 0;
  runSummary: RunSummary | null = null;
  skillDraft: SkillDraftState | null = null;
  skillRanks: Partial<Record<SkillId, number>> = {};
  pendingLevelUps = 0;
  pendingWaveAdvance = false;
  tribulation: TribulationState = {
    active: false,
    mode: 'altar_wait',
    targetStage: 2,
    timerSec: 0,
    maxTimerSec: 0,
    strikeCooldownSec: 0,
    strikes: [],
    altarX: 0,
    altarY: 0,
    altarRadius: TRIBULATION_CONFIG.altarRadius,
    altarHoldSec: 0,
    inAltarSec: 0,
    successChance: 0,
    pityBonus: 0,
    retryCooldownSec: 0,
    goldenBurstsLanded: 0,
  };
  tribulationPityByStage: Record<number, number> = {};
  peakEvolutionStage: EvolutionStage = 1;
  tribulationsCleared = 0;
  ascensionBannerTimer = 0;
  ascensionBannerTitle = '';
  ascensionBannerSub = '';

  // 4-Beat Tutorial + ? Guide Modal state
  guideModalOpen = false;
  heroModalOpen = false;
  goldWalls: GoldWallEntity[] = [];
  pendingRockets: PendingRocketStrike[] = [];
  heroBurstCount = 0;
  heroOrbitAngle = 0;
  private nextWallId = 1;
  private orbitTileHitCooldown = new Map<number, number>();
  tutorialPraiseText = '';
  tutorialPraiseTimer = 0;
  seenBankedSkillTip = false;
  seenTribulationTip = false;

  // Forge / Codex / Leaderboard UI states
  forgeTab: 'craft' | 'relics' | 'temper' = 'craft';
  forgeSlot: ArtifactSlot = 'disk';
  forgeFurnace: FurnaceTierId = 'mortal';
  temperTargetId = 'disk_bamboo';
  temperUseCrystal = false;
  temperUseCore = false;
  temperUseCharm = false;
  forgeAnim: ForgeAnimState = {
    active: false,
    kind: 'craft',
    elapsed: 0,
    duration: 0.72,
    strikesPlayed: 0,
    pendingSlot: 'disk',
    pendingFurnace: 'mortal',
    pendingArtifactId: 'disk_bamboo',
    pendingOpts: { useCrystal: false, useCore: false, useCharm: false },
    lastOutcome: null,
  };
  codexFilter: 'all' | ArtifactSlot | 'variants' = 'all';
  codexSelectedId: string | null = 'disk_bamboo';
  leaderboardTab: 'power' | 'score' = 'power';

  // Fullscreen Anvil Stage simulation state
  anvilSession: AnvilSessionState | null = null;
  anvilVfx: AnvilVfxState = {
    hammerSwingTimer: 0,
    anvilFlashFrames: 0,
    anvilShakeX: 0,
    anvilShakeY: 0,
    frenzyPulsePhase: 0,
    calloutTimer: 0,
    calloutHeadline: '',
    calloutSubline: '',
    calloutColor: '#ffd463',
  };
  anvilStageFx = {
    hitStopFrames: 0,
    hammerPhase: 'idle' as 'idle' | 'windup' | 'snap' | 'rebound',
    hammerProgress: 0,
    embryoSquashX: 1,
    embryoSquashY: 1,
    weldSlamTimer: 0,
    stampScale: 1,
    flashColor: '#ffd463',
    flashFrames: 0,
    pendingHammerClick: false,
    sparks: [] as Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      vy0?: number;
      life: number;
      maxLife: number;
      size: number;
      color: string;
    }>,
    rings: [] as Array<{
      r: number;
      maxR: number;
      life: number;
      maxLife: number;
      color: string;
    }>,
    shards: [] as Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      rot: number;
      vrot: number;
      life: number;
      maxLife: number;
      color: string;
    }>,
    smokes: [] as Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      life: number;
      maxLife: number;
    }>,
    cashOutNotice: '',
  };
  forgeNoticeText = '';
  forgeNoticeTimer = 0;

  // Juice / timing state
  hitStopFrames = 0;
  shakeTimer = 0;
  shakeMag = 0;
  shakeMode: 'vertical' | 'mixed' | 'horizontal' = 'vertical';
  shakeX = 0;
  shakeY = 0;
  screenFlashFrames = 0;
  screenFlashColor = '#ffffff';
  titleHintBannerTimer = 0;

  // Input state
  private pointerDown = false;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerDragAccum = 0;
  private pressedButtonId: string | null = null;
  private keyChargingLast = false;
  private chargeStartBuffer = 0;
  private releaseBuffer = 0;

  // UI hitboxes populated by uiRenderer each frame
  uiButtons: UiButtonHitbox[] = [];

  // Simulated Ad Overlay state (browser / tourist mode)
  adSim: AdSimulationState = { active: false, secondsLeft: 0, placementLabel: '' };
  private adPending = false;

  // ID counters & PRNG
  private nextEntityId = 1;
  private rngSeed: number;
  simTimeSec = 0;
  private cachedGearStats: ArtifactCombatStats | null = null;

  constructor(platform: PlatformAdapter, audio: SynthAudio, saveManager: SaveManager) {
    this.platform = platform;
    this.audio = audio;
    this.saveManager = saveManager;
    this.viewport = platform.getViewport();
    this.rngSeed = (Date.now() ^ 0x5deece66d) >>> 0 || 1234567;
    this.boss = this.createEmptyBoss();
    this.resetToTitle();
  }

  setSeed(seed: number): void {
    this.rngSeed = seed >>> 0 || 1;
  }

  private rand(): number {
    // Mulberry32 deterministic generator (#187)
    let t = (this.rngSeed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private createEmptyBoss(): BossState {
    return {
      active: false,
      x: 0,
      y: 0,
      targetX: 0,
      targetY: 0,
      radius: BOSS_CONFIG.radius,
      hp: BOSS_CONFIG.baseHp,
      maxHp: BOSS_CONFIG.baseHp,
      stagger: 0,
      maxStagger: BOSS_CONFIG.baseStagger,
      weakFrames: 0,
      hitFlashFrames: 0,
      patternIndex: 0,
      patternTimer: 1.4,
      beamTelegraphFrames: 0,
      beamActiveFrames: 0,
      beamAngle: Math.PI / 2,
      castPoseFrames: 0,
      lockedByRing: false,
      scaleWave: 1,
      phase2: false,
      hazardCooldownSec: 3.2,
      breakCount: 0,
    };
  }

  resize(metrics: ViewportMetrics): void {
    this.viewport = metrics;
    if (this.phase === 'TITLE_PLAYABLE' || this.phase === 'TRANSITION_TO_PLAY') {
      this.camera = {
        x: 0,
        y: 0,
        worldWidth: metrics.width,
        worldHeight: metrics.height,
        zoom: 1,
      };
      this.titleSeal.x = metrics.width / 2;
      this.titleSeal.y = metrics.height * 0.36;
    } else {
      this.camera.worldWidth = WORLD_CONFIG.width;
      this.camera.worldHeight = WORLD_CONFIG.height;
      this.centerCameraImmediate();
    }
    this.clampPlayerPosition();
  }

  metaLevel(id: MetaUpgradeId): number {
    return this.saveManager.getData().metaLevels[id] || 0;
  }

  skillRank(id: SkillId): number {
    return this.skillRanks[id] || 0;
  }

  getSkillSynergies(): SkillSynergySummary {
    return computeSkillSynergies(this.skillRanks);
  }

  invalidateGearCache(): void {
    this.cachedGearStats = null;
  }

  getGearStats(): ArtifactCombatStats {
    if (!this.cachedGearStats) {
      this.cachedGearStats = getArtifactCombatStats(this.saveManager.getData());
    }
    return this.cachedGearStats;
  }

  private createEmptyAnvilVfx(): AnvilVfxState {
    return {
      hammerSwingTimer: 0,
      anvilFlashFrames: 0,
      anvilShakeX: 0,
      anvilShakeY: 0,
      frenzyPulsePhase: 0,
      calloutTimer: 0,
      calloutHeadline: '',
      calloutSubline: '',
      calloutColor: '#ffd463',
    };
  }

  private createEmptyAnvilStageFx() {
    return {
      hitStopFrames: 0,
      hammerPhase: 'idle' as 'idle' | 'windup' | 'snap' | 'rebound',
      hammerProgress: 0,
      embryoSquashX: 1,
      embryoSquashY: 1,
      weldSlamTimer: 0,
      stampScale: 1,
      flashColor: '#ffd463',
      flashFrames: 0,
      pendingHammerClick: false,
      sparks: [] as Array<{
        x: number;
        y: number;
        vx: number;
        vy: number;
        vy0?: number;
        life: number;
        maxLife: number;
        size: number;
        color: string;
      }>,
      rings: [] as Array<{
        r: number;
        maxR: number;
        life: number;
        maxLife: number;
        color: string;
      }>,
      shards: [] as Array<{
        x: number;
        y: number;
        vx: number;
        vy: number;
        rot: number;
        vrot: number;
        life: number;
        maxLife: number;
        color: string;
      }>,
      smokes: [] as Array<{
        x: number;
        y: number;
        vx: number;
        vy: number;
        r: number;
        life: number;
        maxLife: number;
      }>,
      cashOutNotice: '',
    };
  }

  private createEmptyTribulation(): TribulationState {
    return {
      active: false,
      mode: 'altar_wait',
      targetStage: 2,
      timerSec: 0,
      maxTimerSec: 0,
      strikeCooldownSec: 0,
      strikes: [],
      altarX: 0,
      altarY: 0,
      altarRadius: TRIBULATION_CONFIG.altarRadius,
      altarHoldSec: 0,
      inAltarSec: 0,
      successChance: 0,
      pityBonus: 0,
      retryCooldownSec: 0,
      goldenBurstsLanded: 0,
    };
  }

  isTribulationPendingAltar(): boolean {
    const t = this.tribulation;
    if (t.targetStage <= this.player.evolutionStage) return false;
    return (t.mode === 'altar_wait' && t.altarX > 0) || t.mode === 'cooldown';
  }

  getEvolutionConfig(): EvolutionStageConfig {
    return EVOLUTION_MAP[this.player.evolutionStage];
  }

  getNextEvolutionLevel(): number | null {
    if (this.player.evolutionStage >= 4) return null;
    const nextStage = (this.player.evolutionStage + 1) as 2 | 3 | 4;
    const totalPower = computePowerBreakdown(this.saveManager.getData()).totalPower;
    return getStageUnlockLevels(totalPower)[nextStage];
  }

  getWavePacing(): WavePacingSnapshot {
    const def = this.getCurrentWaveDef();
    const progress = def.isBossWave
      ? 1
      : clamp(1 - this.waveTimer / Math.max(1, def.durationSec), 0, 1);
    const biomeIdx = BIOME_MAP[this.activeBiome]?.index ?? 1;
    return computeWavePacing(def, progress, biomeIdx, this.mode === 'endless');
  }

  getSelectedHero(): HeroDef {
    return getHeroDef(this.saveManager.getData().selectedHero);
  }

  private createFreshPlayer(stage: EvolutionStage = 1): PlayerState {
    const gear = this.getGearStats();
    const hero = this.getSelectedHero();
    const stageCfg = EVOLUTION_MAP[stage];
    const hpCap = TUNING.maxPlayerHpCap + Math.max(0, hero.hpBonus);
    const maxHp = Math.max(
      3,
      Math.min(
        hpCap,
        TUNING.playerBaseMaxHp + this.metaLevel('qihai') + gear.hpBonus + hero.hpBonus,
      ),
    );
    return {
      x: this.camera.worldWidth / 2,
      y: this.camera.worldHeight * 0.64,
      vx: 0,
      vy: 0,
      radius: TUNING.playerRadius + stageCfg.hitboxRadiusBonus,
      hp: maxHp,
      maxHp,
      shield: hero.shieldBonus,
      invulnFrames: 0,
      charging: false,
      chargeRatio: 0,
      overchargeTimer: 0,
      sweetSpotAnnounced: false,
      recoveryFrames: 0,
      recoilFrames: 0,
      flashFrames: 0,
      hurtFrames: 0,
      facing: 1,
      squashX: 1,
      squashY: 1,
      level: 1,
      xp: 0,
      xpToNext: computeXpToNext(1),
      evolutionStage: stage,
    };
  }

  resetToTitle(): void {
    this.invalidateGearCache();
    this.activeBiome = this.saveManager.getData().selectedBiome;
    this.phase = 'TITLE_PLAYABLE';
    this.guideModalOpen = false;
    this.heroModalOpen = false;
    this.anvilSession = null;
    this.anvilVfx = this.createEmptyAnvilVfx();
    this.anvilStageFx = this.createEmptyAnvilStageFx();
    this.camera = {
      x: 0,
      y: 0,
      worldWidth: this.viewport.width,
      worldHeight: this.viewport.height,
      zoom: 1.0,
    };
    const totalPower = computePowerBreakdown(this.saveManager.getData()).totalPower;
    const titleStage = getTitleAvatarStage(totalPower);
    this.player = this.createFreshPlayer(titleStage);
    this.player.y = this.viewport.height * 0.64;
    this.titleSeal = {
      x: this.viewport.width / 2,
      y: this.viewport.height * 0.36,
      radius: 48,
      pulsePhase: 0,
      shattering: false,
    };
    this.worldProps = [];
    this.worldEvents = [];
    this.pendingLevelUps = 0;
    this.pendingWaveAdvance = false;
    this.playerInSpring = false;
    this.tribulation = this.createEmptyTribulation();
    this.tribulationPityByStage = {};
    this.peakEvolutionStage = titleStage;
    this.tribulationsCleared = 0;
    this.ascensionBannerTimer = 0;
    this.ascensionBannerTitle = '';
    this.ascensionBannerSub = '';
    this.tutorialPraiseText = '';
    this.tutorialPraiseTimer = 0;
    this.seenBankedSkillTip = false;
    this.seenTribulationTip = false;
    this.clearCombatEntities();
    this.hitStopFrames = 0;
    this.shakeTimer = 0;
    this.screenFlashFrames = 0;
    this.titleHintBannerTimer = 0;
  }

  private clearCombatEntities(): void {
    this.enemies = [];
    this.bullets = [];
    this.needles = [];
    this.pickups = [];
    this.decoys = [];
    this.pendingEchoes = [];
    this.pendingChains = [];
    this.groundHazards = [];
    this.goldWalls = [];
    this.pendingRockets = [];
    this.heroBurstCount = 0;
    this.heroOrbitAngle = 0;
    this.orbitTileHitCooldown.clear();
    this.qiVeinAnchorX = 0;
    this.qiVeinAnchorY = 0;
    this.qiVeinBurstCount = 0;
    this.qiVeinTier = 0;
    this.qiVeinDepleted = false;
    this.qiVeinBoostTimer = 0;
    this.dragonComboStacks = 0;
    this.dragonComboDist = 0;
    this.dragonComboIdleGrace = 0;
    this.dragonComboDecayTimer = 0;
    this.afkLockedActive = false;
    this.afkAnchorX = 0;
    this.afkAnchorY = 0;
    this.afkIdleTimerSec = 0;
    this.afkHazardCooldownSec = 0;
    this.bulletSlowTimer = 0;
    this.stasisEmpowered = false;
    this.dragonStrideDist = 0;
    this.dragonStrideReady = false;
    this.bloodTribulationCooldownSec = 0;
    this.wispHazardCooldownSec = 0;
    this.draftsWithoutHighRarity = 0;
    this.shockwaves = [];
    this.slashBeams = [];
    this.chainArcs = [];
    this.heavenStrikes = [];
    this.hitMarks = [];
    this.particles = [];
    this.floatingTexts = [];
    this.boss = this.createEmptyBoss();
  }

  private centerCameraImmediate(): void {
    const zoom = Math.max(0.5, this.camera.zoom || 1);
    const viewW = this.viewport.width / zoom;
    const viewH = this.viewport.height / zoom;
    const maxCamX = Math.max(0, this.camera.worldWidth - viewW);
    const maxCamY = Math.max(0, this.camera.worldHeight - viewH);
    this.camera.x = clamp(this.player.x - viewW / 2, 0, maxCamX);
    this.camera.y = clamp(this.player.y - viewH / 2, 0, maxCamY);
  }

  private updateCamera(): void {
    const zoom = Math.max(0.5, this.camera.zoom || 1);
    const viewW = this.viewport.width / zoom;
    const viewH = this.viewport.height / zoom;
    const maxCamX = Math.max(0, this.camera.worldWidth - viewW);
    const maxCamY = Math.max(0, this.camera.worldHeight - viewH);
    const targetX = clamp(this.player.x - viewW / 2, 0, maxCamX);
    const targetY = clamp(this.player.y - viewH / 2, 0, maxCamY);
    this.camera.x += (targetX - this.camera.x) * 0.14;
    this.camera.y += (targetY - this.camera.y) * 0.14;
  }

  private generateWorldProps(): void {
    this.worldProps = [];
    const w = this.camera.worldWidth;
    const h = this.camera.worldHeight;
    const cx = w / 2;
    const cy = h / 2;
    const margin = WORLD_CONFIG.padding + 72;
    let attempts = 0;

    while (this.worldProps.length < 16 && attempts < 140) {
      attempts += 1;
      const x = margin + this.rand() * (w - margin * 2);
      const y = margin + this.rand() * (h - margin * 2);
      // Keep central Bagua altar spacious & unobstructed
      if (dist(x, y, cx, cy) < 175) continue;
      let tooClose = false;
      for (const existing of this.worldProps) {
        if (dist(x, y, existing.x, existing.y) < 180) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
      this.worldProps.push({
        id: this.nextEntityId++,
        biomeId: this.activeBiome,
        variant: (this.worldProps.length % 2) as 0 | 1,
        x,
        y,
        size: 56 + Math.floor(this.rand() * 14),
      });
    }
  }

  private pickEventSpot(nearCenter: boolean): { x: number; y: number } {
    const w = this.camera.worldWidth;
    const h = this.camera.worldHeight;
    const margin = WORLD_CONFIG.padding + 90;
    for (let i = 0; i < 24; i++) {
      let x: number;
      let y: number;
      if (nearCenter) {
        const ang = this.rand() * Math.PI * 2;
        const r = 240 + this.rand() * 165;
        x = clamp(this.player.x + Math.cos(ang) * r, margin, w - margin);
        y = clamp(this.player.y + Math.sin(ang) * r, margin, h - margin);
      } else {
        x = margin + this.rand() * (w - margin * 2);
        y = margin + this.rand() * (h - margin * 2);
      }
      if (dist(x, y, this.player.x, this.player.y) < 130) continue;
      const clash = this.worldEvents.some((ev) => dist(x, y, ev.x, ev.y) < 180);
      if (!clash) return { x, y };
    }
    return {
      x: clamp(this.player.x + 260, margin, w - margin),
      y: clamp(this.player.y - 160, margin, h - margin),
    };
  }

  private spawnWorldEvent(kind: 'spring' | 'ore', nearCenter = false): void {
    const pos = this.pickEventSpot(nearCenter);
    if (kind === 'spring') {
      this.worldEvents.push({
        id: this.nextEntityId++,
        kind: 'spring',
        x: pos.x,
        y: pos.y,
        radius: TUNING.springRadius,
        hp: 1,
        maxHp: 1,
        lifeSec: 30,
        maxLifeSec: 30,
        hitFlashFrames: 0,
      });
    } else {
      this.worldEvents.push({
        id: this.nextEntityId++,
        kind: 'ore',
        x: pos.x,
        y: pos.y,
        radius: TUNING.oreRadius,
        hp: 2,
        maxHp: 2,
        lifeSec: 45,
        maxLifeSec: 45,
        hitFlashFrames: 0,
      });
    }
  }

  private updateWorldEvents(): void {
    const wasPlayerInSpring = this.playerInSpring;
    this.playerInSpring = false;
    let hasSpring = false;
    let hasOre = false;

    for (let i = this.worldEvents.length - 1; i >= 0; i--) {
      const ev = this.worldEvents[i];
      if (ev.hitFlashFrames > 0) ev.hitFlashFrames -= 1;
      ev.lifeSec -= FIXED_DT;
      if (ev.lifeSec <= 0) {
        this.worldEvents.splice(i, 1);
        continue;
      }
      if (ev.kind === 'spring') {
        hasSpring = true;
        if (dist(this.player.x, this.player.y, ev.x, ev.y) <= ev.radius + this.player.radius) {
          this.playerInSpring = true;
        }
      } else {
        hasOre = true;
      }
    }

    if (!wasPlayerInSpring && this.playerInSpring) {
      this.spawnFloatingText(
        this.player.x,
        this.player.y - 34,
        '聚灵泉加持 · 聚气+45%!',
        '#6ce6c1',
        14,
      );
    }

    if (!hasSpring) {
      this.spawnWorldEvent('spring', false);
    }
    if (!hasOre) {
      this.worldEventRespawnCooldown -= FIXED_DT;
      if (this.worldEventRespawnCooldown <= 0) {
        this.worldEventRespawnCooldown = 22;
        this.spawnWorldEvent('ore', false);
      }
    }
  }

  startNewRun(mode: GameMode, biomeOverride?: BiomeId): void {
    this.invalidateGearCache();
    this.mode = mode;
    this.activeBiome = biomeOverride ?? this.saveManager.getData().selectedBiome;
    this.guideModalOpen = false;
    this.camera = {
      x: 0,
      y: 0,
      worldWidth: WORLD_CONFIG.width,
      worldHeight: WORLD_CONFIG.height,
      zoom: WORLD_CONFIG.combatCameraZoom,
    };
    // Always begin each combat run from Stage 1 太初灵珠; high meta realms unlock faster tribulations!
    this.player = this.createFreshPlayer(1);
    this.player.x = this.camera.worldWidth / 2;
    this.player.y = this.camera.worldHeight / 2;
    this.centerCameraImmediate();

    this.clearCombatEntities();
    this.qiVeinAnchorX = this.player.x;
    this.qiVeinAnchorY = this.player.y;
    this.afkAnchorX = this.player.x;
    this.afkAnchorY = this.player.y;
    this.generateWorldProps();
    this.worldEvents = [];
    this.playerInSpring = false;
    this.worldEventRespawnCooldown = 22;
    this.spawnWorldEvent('spring', true);
    this.spawnWorldEvent('ore', true);
    this.tribulation = this.createEmptyTribulation();
    this.tribulationPityByStage = {};
    this.peakEvolutionStage = 1;
    this.tribulationsCleared = 0;
    this.ascensionBannerTimer = 0;
    this.ascensionBannerTitle = '';
    this.ascensionBannerSub = '';
    this.tutorialPraiseText = '';
    this.tutorialPraiseTimer = 0;
    this.seenBankedSkillTip = false;
    this.seenTribulationTip = false;

    this.score = 0;
    this.kills = 0;
    this.maxChain = 0;
    this.goldenBursts = 0;
    this.stonesEarnedThisRun = 0;
    this.ironEarnedThisRun = 0;
    this.crystalEarnedThisRun = 0;
    this.coreEarnedThisRun = 0;
    this.revivedThisRun = false;
    this.skillRanks = {};
    this.skillDraft = null;
    this.pendingLevelUps = 0;
    this.pendingWaveAdvance = false;
    this.runSummary = null;
    this.chargeStartBuffer = 0;
    this.releaseBuffer = 0;
    this.hitStopFrames = 0;
    this.shakeTimer = 0;
    this.screenFlashFrames = 0;

    // 机缘灵根 Lv>=1 grants 1 random starting perk!
    if (this.metaLevel('jiyuan') >= 1) {
      const idx = Math.floor(this.rand() * SKILL_DEFS.length);
      const starter = SKILL_DEFS[idx];
      this.skillRanks[starter.id] = 1;
      this.spawnFloatingText(
        this.player.x,
        this.player.y - 38,
        `机缘赐法：${starter.name}`,
        '#ffd463',
        14,
      );
    }

    this.phase = 'PLAYING';
    this.enterWave(1);
  }

  private getCurrentWaveDef(): WaveDefinition {
    if (this.mode === 'chapter1') {
      return CHAPTER_1_WAVES[Math.min(CHAPTER_1_WAVES.length - 1, this.waveNumber - 1)];
    }
    return buildEndlessWave(this.waveNumber);
  }

  private enterWave(waveNum: number): void {
    this.pendingWaveAdvance = false;
    this.waveNumber = waveNum;
    const def = this.getCurrentWaveDef();
    const biomeCfg = BIOME_MAP[this.activeBiome];
    this.waveTimer = def.durationSec;
    this.spawnCooldown = def.isBossWave ? 2.5 : WAVE_INTRO_GRACE_SEC;
    this.waveBannerText = `${biomeCfg.shortName} · ${def.title}`;
    this.waveBannerTimer = 2.4;

    // 护体金钟 + 法袍自带波次护盾刷新 + 护道3件羁绊
    const bellRank = this.skillRank('golden_bell');
    const gearShield = this.getGearStats().waveShield;
    const heroShield = this.getSelectedHero().shieldBonus;
    const syShield = this.getSkillSynergies().waveShieldBonus;
    const waveShieldTotal =
      (bellRank > 0 ? (bellRank >= 3 ? 2 : 1) : 0) + gearShield + heroShield + syShield;
    if (waveShieldTotal > 0) {
      this.player.shield = Math.max(this.player.shield, waveShieldTotal);
    }

    // 零捡取自动产材：上一波通关自动入账玄铁
    if (waveNum > 1) {
      const waveIron = 2 + Math.floor(waveNum / 2);
      this.ironEarnedThisRun += waveIron;
      this.spawnFloatingText(
        this.player.x,
        this.player.y - 40,
        `破阵收获 玄铁+${waveIron}`,
        '#c9a65b',
        13,
      );
    }

    if (def.isBossWave) {
      this.spawnBoss(this.mode === 'endless' ? 1 + (waveNum - 5) * 0.14 : 1);
      this.audio.playBossWarning();
      this.triggerShake(9, 'horizontal');
    } else {
      const openingCount = def.openingCount ?? Math.min(2, def.batchSize);
      if (openingCount > 0) {
        this.spawnEnemyBatch(openingCount);
      }
    }
  }

  private spawnBoss(scaleWave: number): void {
    const biomeCfg = BIOME_MAP[this.activeBiome];
    const maxHp = Math.round(BOSS_CONFIG.baseHp * scaleWave * biomeCfg.hpMult);
    const maxStagger = Math.round(BOSS_CONFIG.baseStagger * (1 + (scaleWave - 1) * 0.4));
    const pad = WORLD_CONFIG.padding + BOSS_CONFIG.radius + 24;
    const bx = clamp(this.player.x, pad, this.camera.worldWidth - pad);
    const by = clamp(this.player.y - 210, pad, this.camera.worldHeight - pad);
    this.boss = {
      active: true,
      x: bx,
      y: by,
      targetX: bx,
      targetY: by,
      radius: BOSS_CONFIG.radius,
      hp: maxHp,
      maxHp,
      stagger: 0,
      maxStagger,
      weakFrames: 0,
      hitFlashFrames: 0,
      patternIndex: 0,
      patternTimer: 1.5,
      beamTelegraphFrames: 0,
      beamActiveFrames: 0,
      beamAngle: Math.PI / 2,
      castPoseFrames: 0,
      lockedByRing: false,
      scaleWave,
      phase2: false,
      hazardCooldownSec: 3.2,
      breakCount: 0,
    };
  }

  getSweetSpotThreshold(): number {
    const gearShift = this.getGearStats().sweetSpotShift;
    return Math.max(
      0.56,
      TUNING.sweetSpotStart - this.skillRank('golden_window') * 0.05 - gearShift,
    );
  }

  getChargeDurationSec(): number {
    const gearCharge = this.getGearStats().chargePct;
    const stage = this.getEvolutionConfig();
    const sy = this.getSkillSynergies();
    const qiVeinMult =
      this.qiVeinTier >= 2
        ? TUNING.qiVeinDryChargeMult
        : this.qiVeinTier === 1
          ? TUNING.qiVeinDepletedChargeMult
          : this.qiVeinBoostTimer > 0
            ? TUNING.qiVeinMoveBoostChargeMult
            : 1;
    const dragonComboBonus =
      this.dragonComboStacks * TUNING.dragonComboBonusPerStack +
      (this.dragonComboStacks > 0 ? sy.strideComboBonus : 0);
    const speedBonus =
      (1 +
        this.metaLevel('juling') * 0.07 +
        this.skillRank('quick_gather') * 0.1 +
        gearCharge +
        stage.chargeSpeedBonus +
        sy.chargeSpeedBonus +
        dragonComboBonus +
        (this.playerInSpring ? TUNING.springChargeBonus : 0)) *
      qiVeinMult *
      this.getSelectedHero().chargeSpeedMult;
    return TUNING.chargeDurationSec / speedBonus;
  }

  getCurrentRingRadius(): number {
    const clamped = clamp(this.player.chargeRatio, 0, 1);
    const stage = this.getEvolutionConfig();
    const sy = this.getSkillSynergies();
    const maxR =
      TUNING.maxRingRadius *
      (1 + stage.ringRadiusPct + sy.ringRadiusBonus) *
      this.getSelectedHero().ringRadiusMult;
    return TUNING.minRingRadius + (maxR - TUNING.minRingRadius) * clamped;
  }

  getPlayerMoveSpeed(): number {
    const gear = this.getGearStats();
    const sy = this.getSkillSynergies();
    const mult =
      1 +
      this.metaLevel('shenfa') * 0.05 +
      this.skillRank('swift_step') * 0.1 +
      gear.movePct +
      sy.moveSpeedBonus;
    return TUNING.playerBaseSpeed * mult * this.getSelectedHero().moveSpeedMult;
  }

  // ---- Input Handling ----

  onPointerStart(x: number, y: number): void {
    this.audio.unlock();
    this.pointerDown = true;
    this.pointerDownX = x;
    this.pointerDownY = y;
    this.lastPointerX = x;
    this.lastPointerY = y;
    this.pointerDragAccum = 0;

    if (this.adSim.active || this.adPending) return;

    // Check UI buttons first when menus/overlays or HUD pause are visible
    for (let i = this.uiButtons.length - 1; i >= 0; i--) {
      const btn = this.uiButtons[i];
      if (pointInRect(x, y, btn.rect)) {
        this.pressedButtonId = btn.id;
        this.audio.playUiClick();
        this.vibrate('light');
        return;
      }
    }

    if (this.guideModalOpen || this.heroModalOpen) {
      return;
    }

    if (
      this.phase === 'FORGE' &&
      this.anvilSession &&
      !this.anvilSession.finished &&
      !this.anvilSession.shattered
    ) {
      this.triggerAnvilHammerStrike();
      return;
    }

    if (this.phase === 'TITLE_PLAYABLE' || this.phase === 'PLAYING') {
      this.requestChargeStart();
    }
  }

  onPointerMove(x: number, y: number): void {
    if (!this.pointerDown) return;
    if (
      this.adSim.active ||
      this.adPending ||
      this.guideModalOpen ||
      this.heroModalOpen
    ) {
      this.lastPointerX = x;
      this.lastPointerY = y;
      return;
    }

    if (this.pressedButtonId !== null) {
      if (
        this.phase === 'PLAYING' &&
        Math.hypot(x - this.pointerDownX, y - this.pointerDownY) > 10
      ) {
        this.pressedButtonId = null;
      } else {
        return;
      }
    }

    const dx = x - this.lastPointerX;
    const dy = y - this.lastPointerY;
    this.lastPointerX = x;
    this.lastPointerY = y;

    if (this.phase === 'TITLE_PLAYABLE' || this.phase === 'PLAYING') {
      this.pointerDragAccum += Math.hypot(dx, dy);
      if (this.pointerDragAccum >= 8) {
        this.markTutorialMoved();
      }
      if (
        this.phase === 'TITLE_PLAYABLE' &&
        !this.player.charging &&
        this.player.recoveryFrames === 0 &&
        this.hitStopFrames === 0
      ) {
        this.beginCharge();
      }
      const moveScale = TUNING.dragSensitivity;
      const zoom = this.phase === 'PLAYING' ? Math.max(0.5, this.camera.zoom || 1) : 1;
      this.movePlayerBy((dx / zoom) * moveScale, (dy / zoom) * moveScale);
    }
  }

  resetPointerInput(): void {
    this.pointerDown = false;
    this.pressedButtonId = null;
    this.chargeStartBuffer = 0;
    this.releaseBuffer = 0;
    if (this.player.charging) {
      this.player.charging = false;
      this.player.chargeRatio = 0;
      this.player.overchargeTimer = 0;
    }
  }

  onPointerEnd(x: number, y: number): void {
    this.pointerDown = false;
    if (this.pressedButtonId !== null) {
      const id = this.pressedButtonId;
      this.pressedButtonId = null;
      const target = this.uiButtons.find((b) => b.id === id);
      if (target && pointInRect(x, y, target.rect)) {
        this.handleButtonAction(id);
      }
      return;
    }

    if (this.adSim.active || this.adPending || this.guideModalOpen || this.heroModalOpen) return;

    if (this.phase === 'TITLE_PLAYABLE' || this.phase === 'PLAYING') {
      if (this.player.charging && this.player.chargeRatio >= TUNING.lightThreshold) {
        this.requestChargeRelease();
      }
    }
  }

  getPressedButtonId(): string | null {
    return this.pressedButtonId;
  }

  private markTutorialMoved(): void {
    const save = this.saveManager.getData();
    if (!save.tutorial.moved) {
      save.tutorial.moved = true;
      this.saveManager.save();
    }
  }

  private syncTutorialCompletion(): void {
    const save = this.saveManager.getData();
    if (!save.tutorial.completed && save.tutorial.goldenReleased && save.tutorial.forgeVisited) {
      save.tutorial.completed = true;
    }
  }

  private requestChargeStart(): void {
    if (this.hitStopFrames > 0 || this.player.recoveryFrames > 0) {
      this.chargeStartBuffer = TUNING.inputBufferFrames;
      return;
    }
    this.beginCharge();
  }

  private beginCharge(): void {
    if (this.player.charging) return;
    this.player.charging = true;
    this.player.chargeRatio = 0.04;
    this.player.overchargeTimer = 0;
    this.player.sweetSpotAnnounced = false;
    // #049 Instant squash anticipation on frame 1 of charge!
    this.player.squashX = 1.2;
    this.player.squashY = 0.82;

    const save = this.saveManager.getData();
    if (!save.tutorial.charged) {
      save.tutorial.charged = true;
      this.saveManager.save();
    }
  }

  private requestChargeRelease(): void {
    if (this.hitStopFrames > 0) {
      this.releaseBuffer = TUNING.inputBufferFrames;
      return;
    }
    this.releaseBurst();
  }

  // ---- UI Button Dispatch ----

  private handleButtonAction(id: string): void {
    if (id === 'toggle_mute') {
      const save = this.saveManager.getData();
      save.muted = !save.muted;
      this.audio.setMuted(save.muted);
      this.saveManager.save();
      return;
    }
    if (id === 'toggle_haptics') {
      const save = this.saveManager.getData();
      save.hapticsEnabled = !save.hapticsEnabled;
      this.saveManager.save();
      return;
    }
    if (id === 'open_guide') {
      this.guideModalOpen = true;
      return;
    }
    if (id === 'close_guide') {
      this.guideModalOpen = false;
      return;
    }
    if (id === 'open_heroes') {
      this.heroModalOpen = true;
      return;
    }
    if (id === 'close_heroes') {
      this.heroModalOpen = false;
      return;
    }
    if (id.startsWith('select_hero_')) {
      const heroId = id.slice('select_hero_'.length) as HeroId;
      if (HERO_MAP[heroId]) {
        const save = this.saveManager.getData();
        save.selectedHero = heroId;
        this.saveManager.save();
        this.heroModalOpen = false;
        const keepX = this.player.x;
        const keepY = this.player.y;
        const totalPower = computePowerBreakdown(save).totalPower;
        const stage = getTitleAvatarStage(totalPower);
        this.player = this.createFreshPlayer(stage);
        this.player.x = keepX;
        this.player.y = keepY;
        const hero = HERO_MAP[heroId];
        this.spawnFloatingText(
          keepX,
          keepY - 36,
          `${hero.name} · ${hero.calloutTag}`,
          hero.primaryColor,
          15,
        );
      }
      return;
    }
    if (id === 'skip_tutorial') {
      const save = this.saveManager.getData();
      save.tutorial.completed = true;
      this.saveManager.save();
      return;
    }

    if (this.phase === 'TITLE_PLAYABLE') {
      if (id === 'open_meta') {
        this.phase = 'META_SHOP';
      } else if (id === 'open_forge') {
        this.openForgePage('craft');
      } else if (id === 'open_codex') {
        this.openCodexPage();
      } else if (id === 'open_rank') {
        this.openLeaderboardPage();
      } else if (id === 'biome_prev' || id === 'biome_next') {
        const save = this.saveManager.getData();
        const curIdx = Math.max(
          0,
          BIOME_LIST.findIndex((b) => b.id === save.selectedBiome),
        );
        const step = id === 'biome_next' ? 1 : -1;
        const nextIdx = (curIdx + step + BIOME_LIST.length) % BIOME_LIST.length;
        save.selectedBiome = BIOME_LIST[nextIdx].id;
        this.activeBiome = save.selectedBiome;
        this.saveManager.save();
      } else if (id === 'start_endless' && this.saveManager.getData().endlessUnlocked) {
        this.startNewRun('endless');
      }
      return;
    }

    if (this.phase === 'PLAYING') {
      if (id === 'pause') {
        this.phaseBeforePause = 'PLAYING';
        this.phase = 'PAUSED';
      } else if (id === 'open_skill_draft') {
        this.openPendingSkillDraft();
      } else if (id === 'manual_burst_now') {
        this.releaseBurst();
      }
      return;
    }

    if (this.phase === 'PAUSED') {
      if (id === 'resume') {
        this.phase = 'PLAYING';
      } else if (id === 'restart') {
        this.startNewRun(this.mode);
      } else if (id === 'back_title') {
        this.resetToTitle();
      }
      return;
    }

    if (this.phase === 'SKILL_DRAFT' && this.skillDraft) {
      if (id.startsWith('pick_skill_')) {
        const idx = Number(id.replace('pick_skill_', ''));
        const picked = this.skillDraft.choices[idx];
        if (picked) {
          this.applySkillChoice(picked);
        }
      } else if (id === 'reroll_skill' && !this.skillDraft.rerolled) {
        this.triggerRewardedAd('reroll', () => {
          if (!this.skillDraft) return;
          const draft = this.rollDraftChoices(this.skillDraft.choices, true);
          this.skillDraft.rerolled = true;
          this.skillDraft.choices = draft.choices;
          this.skillDraft.guaranteedLabel = draft.guaranteedLabel;
        });
      }
      return;
    }

    if (this.phase === 'REVIVE_OFFER') {
      if (id === 'revive_ad') {
        this.triggerRewardedAd('revive', () => {
          this.performRevive();
        });
      } else if (id === 'revive_skip') {
        this.finalizeRun(false);
      }
      return;
    }

    if (this.phase === 'RESULT' && this.runSummary) {
      if (id === 'double_stones' && !this.runSummary.doubled) {
        this.triggerRewardedAd('double_stones', () => {
          if (!this.runSummary || this.runSummary.doubled) return;
          this.runSummary.doubled = true;
          const sBonus = this.runSummary.stonesEarned;
          const iBonus = this.runSummary.ironEarned;
          const cBonus = this.runSummary.crystalEarned;
          const coreBonus = this.runSummary.coreEarned;
          this.runSummary.stonesEarned *= 2;
          this.runSummary.ironEarned *= 2;
          this.runSummary.crystalEarned *= 2;
          this.runSummary.coreEarned *= 2;
          this.saveManager.addSpiritStones(sBonus);
          this.saveManager.addMaterials({
            iron: iBonus,
            crystal: cBonus,
            core: coreBonus,
          });
          this.audio.playLevelUp();
        });
      } else if (id === 'next_biome' && this.runSummary.nextBiomeId) {
        this.saveManager.getData().selectedBiome = this.runSummary.nextBiomeId;
        this.saveManager.save();
        this.startNewRun('chapter1', this.runSummary.nextBiomeId);
      } else if (id === 'start_endless_from_result') {
        this.startNewRun('endless');
      } else if (id === 'retry_run') {
        this.startNewRun(
          this.mode,
          this.mode === 'chapter1' ? this.runSummary.biomeId : undefined,
        );
      } else if (id === 'goto_meta') {
        this.phase = 'META_SHOP';
      } else if (id === 'goto_forge') {
        this.openForgePage('craft');
      } else if (id === 'share_result') {
        const powerInfo = computePowerBreakdown(this.saveManager.getData());
        this.platform.shareScore({
          score: this.runSummary.score,
          wave: this.runSummary.wave,
          clearedChapter: this.runSummary.victory,
          mode: this.runSummary.mode,
          combatPower: powerInfo.totalPower,
          realmName: powerInfo.realm.name,
        });
      } else if (id === 'back_title') {
        this.resetToTitle();
      }
      return;
    }

    if (this.phase === 'META_SHOP') {
      if (id === 'close_subpage') {
        this.resetToTitle();
      } else if (id.startsWith('buy_meta_')) {
        const metaId = id.replace('buy_meta_', '') as MetaUpgradeId;
        this.buyMetaUpgrade(metaId);
      }
      return;
    }

    if (this.phase === 'FORGE') {
      this.handleForgeButton(id);
      return;
    }

    if (this.phase === 'CODEX') {
      this.handleCodexButton(id);
      return;
    }

    if (this.phase === 'LEADERBOARD') {
      if (id === 'close_subpage') {
        this.resetToTitle();
      } else if (id === 'rank_tab_power') {
        this.leaderboardTab = 'power';
        this.postRankMessage();
      } else if (id === 'rank_tab_score') {
        this.leaderboardTab = 'score';
        this.postRankMessage();
      }
    }
  }

  openForgePage(tab: 'craft' | 'relics' | 'temper' = 'craft', targetId?: string): void {
    this.forgeTab = tab;
    this.forgeAnim.active = false;
    this.forgeAnim.lastOutcome = null;
    this.anvilSession = null;
    this.anvilVfx = this.createEmptyAnvilVfx();
    this.anvilStageFx = this.createEmptyAnvilStageFx();
    this.forgeNoticeText = '';
    this.forgeNoticeTimer = 0;

    const save = this.saveManager.getData();
    if (!save.tutorial.forgeVisited) {
      save.tutorial.forgeVisited = true;
      this.syncTutorialCompletion();
      this.saveManager.save();
    }

    if (targetId && save.ownedArtifacts[targetId]) {
      this.temperTargetId = targetId;
    } else if (!save.ownedArtifacts[this.temperTargetId]) {
      this.temperTargetId =
        save.equipped.disk ||
        save.equipped.robe ||
        save.equipped.orb ||
        Object.keys(save.ownedArtifacts)[0] ||
        'disk_bamboo';
    }
    this.phase = 'FORGE';
  }

  private openCodexPage(): void {
    const save = this.saveManager.getData();
    if (!this.codexSelectedId) {
      this.codexSelectedId = save.equipped.disk || 'disk_bamboo';
    }
    this.phase = 'CODEX';
  }

  private openLeaderboardPage(): void {
    this.saveManager.syncPowerRecord();
    this.phase = 'LEADERBOARD';
    this.postRankMessage();
  }

  private postRankMessage(): void {
    this.platform.postOpenData({
      type: 'renderRank',
      tab: this.leaderboardTab,
      width: Math.round(this.viewport.width - 52),
      height: 280,
    });
  }

  private resetAnvilOverlay(session: AnvilSessionState | null): void {
    this.anvilSession = session;
    this.anvilVfx = this.createEmptyAnvilVfx();
    this.anvilStageFx = this.createEmptyAnvilStageFx();
  }

  private handleForgeButton(id: string): void {
    const save = this.saveManager.getData();

    // Fullscreen Anvil Stage overlay routing takes priority when open
    if (this.anvilSession !== null) {
      const s = this.anvilSession;
      if (id === 'anvil_keep') {
        if (!s.shattered && !s.cashedOut && s.strikesCount >= 1) {
          const res = cashOutKeepArtifact(s, save);
          if (res) {
            this.temperTargetId = res.artifactId;
            this.codexSelectedId = res.artifactId;
            this.invalidateGearCache();
            this.saveManager.syncPowerRecord();
            this.audio.playForgeSuccess();
            this.vibrate('medium');
            const artName = ARTIFACT_MAP[res.artifactId]?.name ?? res.artifactId;
            this.anvilStageFx.cashOutNotice = `封炉收宝成功！「${artName} +${res.level}」${res.equipped ? '（已自动穿戴）' : ''} · 战力 ${res.powerAfter}`;
          }
        }
        return;
      }
      if (id === 'anvil_tribute') {
        if (!s.shattered && !s.cashedOut && s.strikesCount >= 1) {
          const res = cashOutTribute(s, save, () => this.rand());
          if (res) {
            this.saveManager.syncPowerRecord();
            this.audio.playForgeGreat();
            this.vibrate('heavy');
            this.anvilStageFx.cashOutNotice = `宗门纳贡成功！灵石+${res.stonesEarned} · 天工贡点+${res.tributePointsEarned}${res.crystalEarned > 0 ? ` · 赤晶+${res.crystalEarned}` : ''}${res.orderMatched ? '（悬赏命中！）' : ''}`;
          }
        }
        return;
      }
      if (id === 'anvil_cancel') {
        if (s.strikesCount === 0 && !s.shattered && !s.cashedOut) {
          save.spiritStones += s.investedStones;
          save.materials.iron += s.investedIron;
          save.materials.crystal += s.investedCrystal;
          save.materials.core += s.investedCore;
          this.resetAnvilOverlay(null);
          this.saveManager.save();
          this.audio.playUiClick();
        }
        return;
      }
      if (id === 'anvil_retry') {
        if (s.finished || s.shattered || s.cashedOut) {
          const next = startAnvilSession(save, this.forgeSlot, this.forgeFurnace, () => this.rand());
          if (next) {
            this.resetAnvilOverlay(next);
            this.saveManager.save();
            this.audio.playUiClick();
          } else {
            this.anvilStageFx.cashOutNotice = '材料不足，无法再开一炉';
            this.audio.playMisfire();
          }
        }
        return;
      }
      if (id === 'anvil_close') {
        if (s.finished || s.shattered || s.cashedOut) {
          this.resetAnvilOverlay(null);
          this.audio.playUiClick();
        }
        return;
      }
      return;
    }

    // Allow tapping anywhere/button to skip active furnace anim (#178)
    if (this.forgeAnim.active) {
      if (id === 'forge_do_craft' || id === 'forge_do_temper') {
        this.finalizeForgeAnim();
      }
      return;
    }

    if (id === 'close_subpage') {
      this.resetToTitle();
    } else if (id === 'goto_codex') {
      this.openCodexPage();
    } else if (id === 'forge_tab_craft') {
      this.forgeTab = 'craft';
      this.forgeAnim.lastOutcome = null;
    } else if (id === 'forge_tab_relics') {
      this.forgeTab = 'relics';
      this.forgeAnim.lastOutcome = null;
    } else if (id === 'forge_tab_temper') {
      this.forgeTab = 'temper';
      this.forgeAnim.lastOutcome = null;
      if (!save.ownedArtifacts[this.temperTargetId]) {
        const firstId = Object.keys(save.ownedArtifacts)[0];
        if (firstId) this.temperTargetId = firstId;
      }
    } else if (id === 'forge_open_anvil') {
      const session = startAnvilSession(save, this.forgeSlot, this.forgeFurnace, () => this.rand());
      if (session) {
        this.resetAnvilOverlay(session);
        this.saveManager.save();
        this.audio.playUiClick();
      } else {
        this.forgeNoticeText = '材料或灵石不足，暂无法开炉';
        this.forgeNoticeTimer = 2.2;
        this.audio.playMisfire();
      }
    } else if (id.startsWith('forge_relic_')) {
      const relicId = id.replace('forge_relic_', '') as ForgeRelicId;
      const alreadyUnlocked = save.unlockedForgeRelics.includes(relicId);
      const alreadyEquipped = save.equippedForgeRelics.includes(relicId);
      if (alreadyUnlocked && !alreadyEquipped && save.equippedForgeRelics.length >= 3) {
        this.forgeNoticeText = '最多装配 3 件天工秘宝，请先卸下一件';
        this.forgeNoticeTimer = 2.4;
        this.audio.playMisfire();
        this.vibrate('light');
        return;
      }
      const res = unlockOrToggleForgeRelic(save, relicId);
      if (!res.ok) {
        this.forgeNoticeText = res.action === 'insufficient' ? '天工贡点不足' : '秘宝无效';
        this.forgeNoticeTimer = 2.0;
        this.audio.playMisfire();
        return;
      }
      // Enforce max 3 equipped even on fresh unlock
      if (res.action === 'unlocked' && save.equippedForgeRelics.length > 3) {
        const extraIdx = save.equippedForgeRelics.indexOf(relicId);
        if (extraIdx >= 0) save.equippedForgeRelics.splice(extraIdx, 1);
        this.forgeNoticeText = '已解锁秘宝！已装满 3 件，可先卸下旧秘宝再装配';
        this.forgeNoticeTimer = 2.6;
      }
      if (res.action === 'unlocked') {
        this.audio.playLevelUp();
        this.vibrate('medium');
      } else {
        this.audio.playUiClick();
        this.vibrate('light');
      }
      this.saveManager.syncPowerRecord();
    } else if (id.startsWith('forge_slot_')) {
      this.forgeSlot = id.replace('forge_slot_', '') as ArtifactSlot;
    } else if (id.startsWith('forge_furnace_')) {
      this.forgeFurnace = id.replace('forge_furnace_', '') as FurnaceTierId;
    } else if (id === 'forge_do_craft') {
      this.startCraftAnim();
    } else if (id.startsWith('temper_select_')) {
      const target = id.replace('temper_select_', '');
      if (save.ownedArtifacts[target]) {
        this.temperTargetId = target;
        this.forgeAnim.lastOutcome = null;
      }
    } else if (id === 'temper_toggle_crystal') {
      this.temperUseCrystal = !this.temperUseCrystal;
    } else if (id === 'temper_toggle_core') {
      this.temperUseCore = !this.temperUseCore;
    } else if (id === 'temper_toggle_charm') {
      this.temperUseCharm = !this.temperUseCharm;
    } else if (id === 'temper_ad_charm') {
      this.triggerRewardedAd('forge_charm', () => {
        this.saveManager.addMaterials({ charms: 1 });
        this.audio.playLevelUp();
      });
    } else if (id === 'forge_equip_selected') {
      if (equipArtifact(save, this.temperTargetId)) {
        this.invalidateGearCache();
        this.saveManager.syncPowerRecord();
        this.audio.playUiClick();
      }
    } else if (id === 'forge_do_temper') {
      this.startTemperAnim();
    }
  }

  triggerAnvilHammerStrike(): void {
    const s = this.anvilSession;
    if (!s || !s.active || s.finished || s.shattered) return;

    const fx = this.anvilStageFx;
    if (fx.hitStopFrames > 0 || fx.hammerPhase === 'windup' || fx.hammerPhase === 'snap') {
      fx.pendingHammerClick = true;
      return;
    }

    fx.hammerPhase = 'windup';
    fx.hammerProgress = 0;
    this.anvilVfx.hammerSwingTimer = 0.22;
  }

  private resolveAnvilHammerImpact(): void {
    const s = this.anvilSession;
    if (!s || !s.active || s.finished || s.shattered) return;
    const save = this.saveManager.getData();
    const res = executeAnvilStrike(s, save, () => this.rand());
    if (!res) return;

    this.saveManager.save();

    const fx = this.anvilStageFx;
    const vfx = this.anvilVfx;
    const tierRank = Math.floor(res.toLevel / 3);

    fx.embryoSquashX = 1.38;
    fx.embryoSquashY = 0.66;
    fx.flashFrames = 5;
    vfx.anvilFlashFrames = 5;
    fx.stampScale = 1.9;
    vfx.calloutTimer = 2.0;
    vfx.calloutHeadline = res.headline;
    vfx.calloutSubline = res.subline;

    if (res.shattered) {
      this.audio.playAnvilShatter();
      this.vibrate('heavy');
      fx.hitStopFrames = 9;
      fx.flashColor = '#ff4a3d';
      vfx.calloutColor = '#ff5d47';
      vfx.anvilShakeX = 14;
      vfx.anvilShakeY = 9;
      this.emitAnvilShatterFx();
    } else if (res.outcome === 'mega_success' || res.evolvedRarity !== null) {
      this.audio.playAnvilMegaCrit();
      this.vibrate('heavy');
      fx.hitStopFrames = 7;
      fx.flashColor = '#ffd463';
      vfx.calloutColor = '#ffd463';
      vfx.anvilShakeX = 10;
      vfx.anvilShakeY = 7;
      this.emitAnvilSparksAndRings('#ffd463', 24, 155, 2);
    } else if (res.addedVariant !== null) {
      this.audio.playAnvilMutate();
      this.vibrate('heavy');
      fx.hitStopFrames = 5;
      fx.flashColor = '#68f0ff';
      vfx.calloutColor = '#68f0ff';
      fx.weldSlamTimer = 0.4;
      vfx.anvilShakeX = 8;
      vfx.anvilShakeY = 6;
      this.emitAnvilSparksAndRings('#68f0ff', 20, 140, 2);
    } else if (res.outcome === 'great_success' || res.phoenixRescued) {
      this.audio.playAnvilClang(res.combo, tierRank + 1);
      this.vibrate('medium');
      fx.hitStopFrames = 5;
      fx.flashColor = res.phoenixRescued ? '#ff7b5c' : '#c28bff';
      vfx.calloutColor = fx.flashColor;
      vfx.anvilShakeX = 7;
      vfx.anvilShakeY = 5;
      this.emitAnvilSparksAndRings(fx.flashColor, 18, 125, 1);
    } else {
      this.audio.playAnvilClang(res.combo, tierRank);
      this.vibrate('light');
      fx.hitStopFrames = 3;
      fx.flashColor = '#ffd463';
      vfx.calloutColor = res.outcome === 'steady' ? '#9fb0c4' : '#59d2b0';
      vfx.anvilShakeX = 4;
      vfx.anvilShakeY = 3;
      this.emitAnvilSparksAndRings(vfx.calloutColor, 12, 95, 1);
    }

    if (res.frenzyTriggered) {
      this.audio.playAnvilFrenzyIgnite();
      fx.rings.push({ r: 22, maxR: 175, life: 0.45, maxLife: 0.45, color: '#ff964f' });
    }
  }

  private emitAnvilSparksAndRings(
    color: string,
    sparkCount: number,
    ringMaxR: number,
    ringCount: number,
  ): void {
    const fx = this.anvilStageFx;
    for (let i = 0; i < ringCount; i++) {
      if (fx.rings.length >= 16) fx.rings.shift();
      fx.rings.push({
        r: 16 + i * 10,
        maxR: ringMaxR * (1 + i * 0.25),
        life: 0.34 + i * 0.08,
        maxLife: 0.34 + i * 0.08,
        color: i === 0 ? '#fff7dc' : color,
      });
    }
    for (let i = 0; i < sparkCount; i++) {
      if (fx.sparks.length >= 90) fx.sparks.shift();
      const ang = -Math.PI + this.rand() * Math.PI * 2;
      const spd = 120 + this.rand() * 240;
      const vy = Math.sin(ang) * spd - 90;
      const life = 0.32 + this.rand() * 0.28;
      fx.sparks.push({
        x: (this.rand() - 0.5) * 18,
        y: (this.rand() - 0.5) * 14,
        vx: Math.cos(ang) * spd,
        vy,
        vy0: vy,
        life,
        maxLife: life,
        size: 2.5 + this.rand() * 2.5,
        color: i % 3 === 0 ? '#fff7dc' : color,
      });
    }
  }

  private emitAnvilShatterFx(): void {
    const fx = this.anvilStageFx;
    this.emitAnvilSparksAndRings('#ff5d47', 16, 165, 2);
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + this.rand() * 0.3;
      const spd = 95 + this.rand() * 140;
      const life = 0.65 + this.rand() * 0.25;
      fx.shards.push({
        x: (this.rand() - 0.5) * 16,
        y: (this.rand() - 0.5) * 16,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 110,
        rot: this.rand() * Math.PI * 2,
        vrot: (this.rand() - 0.5) * 14,
        life,
        maxLife: life,
        color: i % 2 === 0 ? '#7a7570' : '#ff7b5c',
      });
    }
    for (let i = 0; i < 8; i++) {
      const life = 0.6 + this.rand() * 0.35;
      fx.smokes.push({
        x: (this.rand() - 0.5) * 32,
        y: (this.rand() - 0.5) * 20,
        vx: (this.rand() - 0.5) * 45,
        vy: -35 - this.rand() * 55,
        r: 12 + this.rand() * 12,
        life,
        maxLife: life,
      });
    }
  }

  private updateAnvilStage(): void {
    const fx = this.anvilStageFx;
    const vfx = this.anvilVfx;
    if (this.forgeNoticeTimer > 0) {
      this.forgeNoticeTimer = Math.max(0, this.forgeNoticeTimer - FIXED_DT);
      if (this.forgeNoticeTimer === 0) this.forgeNoticeText = '';
    }
    if (!this.anvilSession) return;

    vfx.frenzyPulsePhase += FIXED_DT * 6;
    if (vfx.hammerSwingTimer > 0) {
      vfx.hammerSwingTimer = Math.max(0, vfx.hammerSwingTimer - FIXED_DT);
    }

    if (fx.hitStopFrames > 0) {
      fx.hitStopFrames -= 1;
      const sign = fx.hitStopFrames % 2 === 0 ? 1 : -1;
      vfx.anvilShakeX = sign * Math.max(3, Math.abs(vfx.anvilShakeX));
      vfx.anvilShakeY = -sign * Math.max(2, Math.abs(vfx.anvilShakeY));
      if (fx.hitStopFrames === 0 && fx.pendingHammerClick) {
        fx.pendingHammerClick = false;
        this.triggerAnvilHammerStrike();
      }
      return;
    }

    if (fx.hammerPhase === 'windup') {
      fx.hammerProgress += FIXED_DT / 0.045;
      if (fx.hammerProgress >= 1) {
        fx.hammerPhase = 'snap';
        fx.hammerProgress = 0;
      }
    } else if (fx.hammerPhase === 'snap') {
      fx.hammerProgress += FIXED_DT / 0.03;
      if (fx.hammerProgress >= 1) {
        fx.hammerPhase = 'rebound';
        fx.hammerProgress = 0;
        this.resolveAnvilHammerImpact();
      }
    } else if (fx.hammerPhase === 'rebound') {
      fx.hammerProgress += FIXED_DT / 0.14;
      if (fx.hammerProgress >= 1) {
        fx.hammerPhase = 'idle';
        fx.hammerProgress = 0;
        if (fx.pendingHammerClick) {
          fx.pendingHammerClick = false;
          this.triggerAnvilHammerStrike();
        }
      }
    }

    fx.embryoSquashX += (1 - fx.embryoSquashX) * 0.22;
    fx.embryoSquashY += (1 - fx.embryoSquashY) * 0.22;
    if (fx.weldSlamTimer > 0) fx.weldSlamTimer = Math.max(0, fx.weldSlamTimer - FIXED_DT);
    if (fx.stampScale > 1) fx.stampScale = Math.max(1, fx.stampScale - FIXED_DT * 4.5);
    if (fx.flashFrames > 0) fx.flashFrames -= 1;
    if (vfx.anvilFlashFrames > 0) vfx.anvilFlashFrames -= 1;
    if (vfx.calloutTimer > 0) vfx.calloutTimer = Math.max(0, vfx.calloutTimer - FIXED_DT);

    vfx.anvilShakeX *= 0.78;
    vfx.anvilShakeY *= 0.78;
    if (Math.abs(vfx.anvilShakeX) < 0.2) vfx.anvilShakeX = 0;
    if (Math.abs(vfx.anvilShakeY) < 0.2) vfx.anvilShakeY = 0;

    for (let i = fx.sparks.length - 1; i >= 0; i--) {
      const sp = fx.sparks[i];
      sp.x += sp.vx * FIXED_DT;
      sp.y += sp.vy * FIXED_DT;
      sp.vy += 420 * FIXED_DT;
      sp.life -= FIXED_DT;
      if (sp.life <= 0) fx.sparks.splice(i, 1);
    }
    for (let i = fx.rings.length - 1; i >= 0; i--) {
      const rg = fx.rings[i];
      rg.r += (rg.maxR - rg.r) * 0.28;
      rg.life -= FIXED_DT;
      if (rg.life <= 0) fx.rings.splice(i, 1);
    }
    for (let i = fx.shards.length - 1; i >= 0; i--) {
      const sh = fx.shards[i];
      sh.x += sh.vx * FIXED_DT;
      sh.y += sh.vy * FIXED_DT;
      sh.vy += 320 * FIXED_DT;
      sh.rot += sh.vrot * FIXED_DT;
      sh.life -= FIXED_DT;
      if (sh.life <= 0) fx.shards.splice(i, 1);
    }
    for (let i = fx.smokes.length - 1; i >= 0; i--) {
      const sm = fx.smokes[i];
      sm.x += sm.vx * FIXED_DT;
      sm.y += sm.vy * FIXED_DT;
      sm.r += 14 * FIXED_DT;
      sm.life -= FIXED_DT;
      if (sm.life <= 0) fx.smokes.splice(i, 1);
    }
  }

  private handleCodexButton(id: string): void {
    const save = this.saveManager.getData();
    if (id === 'close_subpage') {
      this.resetToTitle();
    } else if (id === 'goto_forge') {
      this.openForgePage('craft');
    } else if (id === 'codex_filter_all') {
      this.codexFilter = 'all';
    } else if (id === 'codex_filter_variants') {
      this.codexFilter = 'variants';
    } else if (id.startsWith('codex_filter_')) {
      this.codexFilter = id.replace('codex_filter_', '') as ArtifactSlot;
    } else if (id.startsWith('codex_pick_')) {
      this.codexSelectedId = id.replace('codex_pick_', '');
    } else if (id === 'codex_equip' && this.codexSelectedId) {
      if (equipArtifact(save, this.codexSelectedId)) {
        this.invalidateGearCache();
        this.saveManager.syncPowerRecord();
        this.audio.playLevelUp();
        this.vibrate('light');
      }
    } else if (id === 'codex_goto_temper' && this.codexSelectedId) {
      if (save.ownedArtifacts[this.codexSelectedId]) {
        this.openForgePage('temper', this.codexSelectedId);
      }
    } else if (id.startsWith('codex_claim_')) {
      const target = Number(id.replace('codex_claim_', ''));
      if (claimCodexMilestone(save, target)) {
        this.saveManager.syncPowerRecord();
        this.audio.playForgeGreat();
        this.vibrate('medium');
      }
    }
  }

  private startCraftAnim(): void {
    this.forgeAnim = {
      active: true,
      kind: 'craft',
      elapsed: 0,
      duration: 0.72,
      strikesPlayed: 0,
      pendingSlot: this.forgeSlot,
      pendingFurnace: this.forgeFurnace,
      pendingArtifactId: '',
      pendingOpts: { useCrystal: false, useCore: false, useCharm: false },
      lastOutcome: null,
    };
  }

  private startTemperAnim(): void {
    this.forgeAnim = {
      active: true,
      kind: 'temper',
      elapsed: 0,
      duration: 0.72,
      strikesPlayed: 0,
      pendingSlot: this.forgeSlot,
      pendingFurnace: this.forgeFurnace,
      pendingArtifactId: this.temperTargetId,
      pendingOpts: {
        useCrystal: this.temperUseCrystal,
        useCore: this.temperUseCore,
        useCharm: this.temperUseCharm,
      },
      lastOutcome: null,
    };
  }

  private updateForgeAnim(): void {
    const anim = this.forgeAnim;
    if (!anim.active) return;
    anim.elapsed += FIXED_DT;
    const strikeTimes = [0.06, 0.26, 0.46];
    while (
      anim.strikesPlayed < strikeTimes.length &&
      anim.elapsed >= strikeTimes[anim.strikesPlayed]
    ) {
      this.audio.playForgeStrike(anim.strikesPlayed);
      this.vibrate('light');
      anim.strikesPlayed += 1;
    }
    if (anim.elapsed >= anim.duration) {
      this.finalizeForgeAnim();
    }
  }

  private finalizeForgeAnim(): void {
    const anim = this.forgeAnim;
    if (!anim.active) return;
    anim.active = false;

    const save = this.saveManager.getData();
    let outcome: ForgeOutcome | null = null;
    if (anim.kind === 'craft') {
      outcome = craftArtifact(save, anim.pendingSlot, anim.pendingFurnace, () => this.rand());
      if (outcome?.artifactId) {
        this.temperTargetId = outcome.artifactId;
        this.codexSelectedId = outcome.artifactId;
      }
    } else {
      outcome = temperArtifact(
        save,
        anim.pendingArtifactId,
        anim.pendingOpts,
        () => this.rand(),
      );
      if (save.materials.crystal <= 0) this.temperUseCrystal = false;
      if (save.materials.core <= 0) this.temperUseCore = false;
      if (save.materials.charms <= 0) this.temperUseCharm = false;
    }

    if (!outcome) return;
    anim.lastOutcome = outcome;
    this.invalidateGearCache();
    this.saveManager.syncPowerRecord();

    if (outcome.status === 'great') {
      this.audio.playForgeGreat();
      this.vibrate('heavy');
      this.triggerShake(9, 'horizontal');
      this.triggerScreenFlash('#ffd463', 4);
    } else if (outcome.status === 'success') {
      this.audio.playForgeSuccess();
      this.vibrate('medium');
      this.triggerShake(5, 'mixed');
      this.triggerScreenFlash('#6ce6c1', 3);
    } else {
      this.audio.playForgeFail();
      this.vibrate('heavy');
      this.triggerShake(8, 'vertical');
      this.triggerScreenFlash('#262224', 3);
    }
  }

  private triggerRewardedAd(placement: AdPlacement, onReward: () => void): void {
    if (this.adPending) return;
    this.adPending = true;
    const labels: Record<AdPlacement, string> = {
      revive: '观影续命（复活清屏 + 2秒无敌）',
      reroll: '天机重演（重随一组功法）',
      double_stones: '福报翻倍（灵石与锻材全双倍）',
      forge_charm: '天工赐符（获赠 1 枚护炉符）',
    };
    void this.platform
      .showRewardedAd(placement, (active, secondsLeft) => {
        this.adSim = {
          active,
          secondsLeft,
          placementLabel: labels[placement],
        };
      })
      .then((rewarded) => {
        this.adPending = false;
        this.adSim.active = false;
        if (rewarded) {
          onReward();
        }
      });
  }

  buyMetaUpgrade(id: MetaUpgradeId): boolean {
    const def = META_UPGRADES.find((u) => u.id === id);
    if (!def) return false;
    const cur = this.metaLevel(id);
    if (cur >= def.maxLevel) return false;
    const cost = getMetaUpgradeCost(def, cur);
    if (!this.saveManager.spendSpiritStones(cost)) return false;
    this.saveManager.getData().metaLevels[id] = cur + 1;
    this.saveManager.syncPowerRecord();
    this.audio.playLevelUp();
    this.vibrate('medium');
    return true;
  }

  // ---- Main Simulation Tick (Fixed 60Hz) ----

  stepFixed(): void {
    if (this.adSim.active || this.adPending) return;

    // Always animate visual FX even during hit-stop (#130)
    this.updateFxAndShake();

    if (this.phase === 'FORGE') {
      this.updateForgeAnim();
      this.updateAnvilStage();
      return;
    }

    if (
      this.phase === 'PAUSED' ||
      this.phase === 'SKILL_DRAFT' ||
      this.phase === 'REVIVE_OFFER' ||
      this.phase === 'RESULT' ||
      this.phase === 'META_SHOP' ||
      this.phase === 'CODEX' ||
      this.phase === 'LEADERBOARD'
    ) {
      return;
    }

    if (this.guideModalOpen && this.phase === 'PLAYING') {
      return;
    }

    if (this.phase === 'TRANSITION_TO_PLAY') {
      this.transitionTimer -= FIXED_DT;
      if (this.transitionTimer <= 0) {
        this.startNewRun('chapter1');
      }
      return;
    }

    // Handle Hit-Stop freeze (#003, #047)
    if (this.hitStopFrames > 0) {
      this.hitStopFrames -= 1;
      if (this.hitStopFrames === 0 && this.releaseBuffer > 0) {
        this.releaseBuffer = 0;
        this.releaseBurst();
      }
      return;
    }

    this.simTimeSec += FIXED_DT;

    // Handle buffered inputs
    if (this.chargeStartBuffer > 0) {
      this.chargeStartBuffer -= 1;
      if (this.player.recoveryFrames <= 0 && !this.player.charging) {
        this.chargeStartBuffer = 0;
        this.beginCharge();
      }
    }
    if (this.releaseBuffer > 0) {
      this.releaseBuffer -= 1;
      if (this.player.charging) {
        this.releaseBuffer = 0;
        this.releaseBurst();
      }
    }

    this.handleKeyboardInput();
    this.updatePlayerState();

    if (this.phase === 'TITLE_PLAYABLE') {
      this.titleSeal.pulsePhase += FIXED_DT * 3.5;
      if (this.titleHintBannerTimer > 0) this.titleHintBannerTimer -= FIXED_DT;
      return;
    }

    // Active Combat (`PLAYING`)
    if (this.ascensionBannerTimer > 0) this.ascensionBannerTimer -= FIXED_DT;
    if (this.qiVeinBoostTimer > 0) {
      this.qiVeinBoostTimer = Math.max(0, this.qiVeinBoostTimer - FIXED_DT);
    }
    if (this.bulletSlowTimer > 0) {
      this.bulletSlowTimer = Math.max(0, this.bulletSlowTimer - FIXED_DT);
    }
    if (this.bloodTribulationCooldownSec > 0) {
      this.bloodTribulationCooldownSec = Math.max(0, this.bloodTribulationCooldownSec - FIXED_DT);
    }
    if (this.wispHazardCooldownSec > 0) {
      this.wispHazardCooldownSec = Math.max(0, this.wispHazardCooldownSec - FIXED_DT);
    }
    this.updateMovementAndAfk();
    this.updateCamera();
    this.updateWorldEvents();
    this.updateTribulation();
    if (this.phase !== 'PLAYING') return;
    this.updateGroundHazards();
    if (this.phase !== 'PLAYING') return;
    this.updatePendingEchoes();
    if (this.phase !== 'PLAYING') return;
    this.updatePendingChains();
    if (this.phase !== 'PLAYING') return;
    this.updateDecoys();
    this.updateHeroEntities();
    if (this.phase !== 'PLAYING') return;
    this.updateWaveDirector();
    if (this.phase !== 'PLAYING') return;
    this.updateEnemies();
    if (this.phase !== 'PLAYING') return;
    this.updateBoss();
    if (this.phase !== 'PLAYING') return;
    this.updateBullets();
    if (this.phase !== 'PLAYING') return;
    this.updateNeedles();
    this.updatePickups();
  }

  private handleKeyboardInput(): void {
    if (this.guideModalOpen || this.heroModalOpen) return;
    const keys = this.platform.getKeyState?.();
    if (!keys) return;

    let kx = 0;
    let ky = 0;
    if (keys.left) kx -= 1;
    if (keys.right) kx += 1;
    if (keys.up) ky -= 1;
    if (keys.down) ky += 1;
    if (kx !== 0 || ky !== 0) {
      this.markTutorialMoved();
      if (
        this.phase === 'TITLE_PLAYABLE' &&
        !this.player.charging &&
        this.player.recoveryFrames === 0 &&
        this.hitStopFrames === 0
      ) {
        this.beginCharge();
      }
      const len = Math.hypot(kx, ky);
      const speed = this.getPlayerMoveSpeed();
      this.movePlayerBy((kx / len) * speed * FIXED_DT, (ky / len) * speed * FIXED_DT);
    }

    if (keys.charge && !this.keyChargingLast) {
      this.audio.unlock();
      this.requestChargeStart();
    } else if (!keys.charge && this.keyChargingLast) {
      if (this.player.charging && this.player.chargeRatio >= TUNING.lightThreshold) {
        this.requestChargeRelease();
      }
    }
    this.keyChargingLast = keys.charge;
  }

  private movePlayerBy(dx: number, dy: number): void {
    this.player.x += dx;
    this.player.y += dy;
    if (Math.abs(dx) > 0.45) {
      this.player.facing = dx >= 0 ? 1 : -1;
    }
    this.clampPlayerPosition();

    if (this.phase === 'PLAYING') {
      const moved = Math.hypot(dx, dy);
      if (moved > 0.5) {
        this.dragonComboIdleGrace = TUNING.dragonComboIdleGraceSec;
        this.dragonComboDecayTimer = 0;
        this.dragonComboDist += moved;
        while (
          this.dragonComboDist >= TUNING.dragonComboStepDist &&
          this.dragonComboStacks < TUNING.dragonComboMaxStacks
        ) {
          this.dragonComboDist -= TUNING.dragonComboStepDist;
          this.dragonComboStacks += 1;
          this.spawnFloatingText(
            this.player.x,
            this.player.y - 36,
            `游龙连步 ${this.dragonComboStacks}重 (+${this.dragonComboStacks * 8}%)`,
            '#6ce6c1',
            13,
          );
        }
        if (this.dragonComboStacks >= TUNING.dragonComboMaxStacks) {
          this.dragonComboDist = Math.min(this.dragonComboDist, TUNING.dragonComboStepDist);
        }
      }
      if (moved > 0 && this.skillRank('dragon_stride') > 0 && !this.dragonStrideReady) {
        this.dragonStrideDist += moved;
        if (this.dragonStrideDist >= TUNING.dragonStrideTriggerDist) {
          this.dragonStrideReady = true;
          this.spawnFloatingText(this.player.x, this.player.y - 38, '游龙势满!', '#ffae52', 14);
        }
      }

      if (dist(this.player.x, this.player.y, this.qiVeinAnchorX, this.qiVeinAnchorY) >= TUNING.qiVeinAnchorRadius) {
        this.qiVeinAnchorX = this.player.x;
        this.qiVeinAnchorY = this.player.y;
        if (this.qiVeinDepleted || this.qiVeinBurstCount >= 1) {
          this.qiVeinBoostTimer = TUNING.qiVeinMoveBoostSec;
        }
        if (this.qiVeinDepleted) {
          this.spawnFloatingText(
            this.player.x,
            this.player.y - 34,
            '游龙聚气 · 活力恢复!',
            '#6ce6c1',
            14,
          );
        }
        this.qiVeinBurstCount = 0;
        this.qiVeinTier = 0;
        this.qiVeinDepleted = false;
      }
    }
  }

  private updateMovementAndAfk(): void {
    if (this.dragonComboIdleGrace > 0) {
      this.dragonComboIdleGrace = Math.max(0, this.dragonComboIdleGrace - FIXED_DT);
    } else if (this.dragonComboStacks > 0) {
      this.dragonComboDecayTimer += FIXED_DT;
      if (this.dragonComboDecayTimer >= TUNING.dragonComboDecaySec) {
        this.dragonComboDecayTimer = 0;
        this.dragonComboStacks = Math.max(0, this.dragonComboStacks - 1);
        this.dragonComboDist = 0;
      }
    }

    if (this.waveNumber >= 1) {
      const netDisp = dist(this.player.x, this.player.y, this.afkAnchorX, this.afkAnchorY);
      if (netDisp >= TUNING.afkMinDisplacement) {
        this.afkAnchorX = this.player.x;
        this.afkAnchorY = this.player.y;
        this.afkIdleTimerSec = 0;
        this.afkHazardCooldownSec = 0;
        this.afkLockedActive = false;
      } else {
        this.afkIdleTimerSec += FIXED_DT;
        if (this.afkIdleTimerSec >= TUNING.afkWindowSec) {
          if (!this.afkLockedActive) {
            this.afkLockedActive = true;
            this.afkHazardCooldownSec = 0;
            this.spawnFloatingText(
              this.player.x,
              this.player.y - 46,
              '煞气锁身 · 久驻引劫!',
              '#ff4d6d',
              15,
            );
          }
          this.afkHazardCooldownSec -= FIXED_DT;
          if (this.afkHazardCooldownSec <= 0) {
            this.afkHazardCooldownSec = TUNING.afkSpawnIntervalSec;
            this.spawnGroundHazard(this.player.x, this.player.y, 'afk');
            for (const e of this.enemies) {
              if (e && dist(e.x, e.y, this.player.x, this.player.y) <= TUNING.afkEnrageRadius) {
                e.enragedFrames = Math.max(e.enragedFrames ?? 0, 140);
              }
            }
          }
        }
      }
    }
  }

  private clampPlayerPosition(): void {
    if (this.phase === 'TITLE_PLAYABLE' || this.phase === 'TRANSITION_TO_PLAY') {
      const pad = TUNING.arenaPadding + this.player.radius;
      const topPad = this.viewport.safeTop + 62;
      const bottomPad = this.viewport.safeBottom + 26;
      this.player.x = clamp(this.player.x, pad, this.viewport.width - pad);
      this.player.y = clamp(this.player.y, topPad, this.viewport.height - bottomPad);
      return;
    }
    const pad = WORLD_CONFIG.padding + this.player.radius;
    this.player.x = clamp(this.player.x, pad, this.camera.worldWidth - pad);
    this.player.y = clamp(this.player.y, pad, this.camera.worldHeight - pad);
  }

  private updatePlayerState(): void {
    const p = this.player;
    if (p.invulnFrames > 0) p.invulnFrames -= 1;
    if (p.recoveryFrames > 0) p.recoveryFrames -= 1;
    if (p.recoilFrames > 0) p.recoilFrames -= 1;
    if (p.flashFrames > 0) p.flashFrames -= 1;
    if (p.hurtFrames > 0) p.hurtFrames -= 1;

    // Smoothly return squash/stretch to 1.0 (#028, #120)
    p.squashX += (1 - p.squashX) * 0.22;
    p.squashY += (1 - p.squashY) * 0.22;

    // Control Scheme A: automatically begin expanding the Qi ring during PLAYING
    if (
      this.phase === 'PLAYING' &&
      !p.charging &&
      p.recoveryFrames === 0 &&
      this.hitStopFrames === 0 &&
      !this.pendingWaveAdvance &&
      !(this.pendingLevelUps > 0 && this.waveTimer <= FIXED_DT)
    ) {
      this.beginCharge();
    }

    if (p.charging) {
      const rate = FIXED_DT / this.getChargeDurationSec();
      p.chargeRatio += rate;

      const sweetThreshold = this.getSweetSpotThreshold();
      if (!p.sweetSpotAnnounced && p.chargeRatio >= sweetThreshold) {
        p.sweetSpotAnnounced = true;
        this.audio.playSweetSpotCue();
        this.vibrate('light');
        this.spawnShockwave(p.x, p.y, this.getCurrentRingRadius() * 1.05, '#ffd463', 2.5, 14);
        this.spawnFloatingText(p.x, p.y - 30, '天人合一!', '#ffd463', 15);
      } else {
        this.audio.playChargeStep(clamp(p.chargeRatio, 0, 1));
      }

      // 吸灵漩涡: gently pulls nearby enemies/pickups inward while charging
      const vortexRank = this.skillRank('spirit_vortex');
      if (vortexRank > 0 && this.phase === 'PLAYING') {
        const pullRange = this.getCurrentRingRadius() + 75;
        const pullStrength = 42 * (1 + vortexRank * 0.45) * FIXED_DT;
        for (const e of this.enemies) {
          const d = dist(e.x, e.y, p.x, p.y);
          if (d > 24 && d < pullRange) {
            const nx = (p.x - e.x) / d;
            const ny = (p.y - e.y) / d;
            e.x += nx * pullStrength;
            e.y += ny * pullStrength;
          }
        }
      }

      // Auto golden burst at 1.0 (no overcharge misfire punishment)
      if (p.chargeRatio >= 1.0) {
        p.chargeRatio = 1.0;
        p.overchargeTimer = 0;
        if (this.phase === 'TITLE_PLAYABLE') {
          const seal = this.titleSeal;
          if (
            !seal.shattering &&
            dist(p.x, p.y, seal.x, seal.y) <= this.getCurrentRingRadius() + seal.radius
          ) {
            this.releaseBurst();
            return;
          }
        } else {
          this.releaseBurst(true);
          for (const e of this.enemies) e.lockedByRing = false;
          this.boss.lockedByRing = false;
          return;
        }
      }

      // Update lock-on visual state for targets inside ring
      const ringR = this.getCurrentRingRadius();
      for (const e of this.enemies) {
        e.lockedByRing = dist(p.x, p.y, e.x, e.y) <= ringR + e.radius;
      }
      if (this.boss.active) {
        this.boss.lockedByRing =
          dist(p.x, p.y, this.boss.x, this.boss.y) <= ringR + this.boss.radius;
      }
    } else {
      for (const e of this.enemies) e.lockedByRing = false;
      this.boss.lockedByRing = false;
    }
  }

  private computeBaseBlastDamage(): number {
    const gear = this.getGearStats();
    const sy = this.getSkillSynergies();
    return (
      TUNING.baseBlastDamage *
      (1 +
        this.metaLevel('zhenwei') * 0.1 +
        this.skillRank('spirit_focus') * 0.1 +
        gear.blastPct +
        sy.blastDmgBonus) *
      this.getSelectedHero().damageMult
    );
  }

  isGoldenEarnedNow(ratio = this.player.chargeRatio, autoTriggered = false): boolean {
    const sweet = this.getSweetSpotThreshold();
    if (this.phase === 'TITLE_PLAYABLE') {
      return ratio >= sweet;
    }
    if (this.qiVeinTier >= 2) {
      return false;
    }
    const hasMovementStack = this.dragonComboStacks >= 1 || this.qiVeinBoostTimer > 0;
    const inSpring = this.playerInSpring;
    const radius = this.getCurrentRingRadius();
    let enemiesInRing = 0;
    for (const e of this.enemies) {
      if (e && dist(this.player.x, this.player.y, e.x, e.y) <= radius + e.radius) {
        enemiesInRing += 1;
        if (enemiesInRing >= 3) break;
      }
    }
    const manualSweetSpot = !autoTriggered && ratio >= sweet && ratio <= TUNING.sweetSpotEnd;
    return hasMovementStack || inSpring || enemiesInRing >= 3 || manualSweetSpot;
  }

  releaseBurst(autoTriggered = false): ChargeTier | null {
    const p = this.player;
    if (!p.charging) return null;

    const ratio = p.chargeRatio;
    let radius = this.getCurrentRingRadius();
    const sweet = this.getSweetSpotThreshold();

    if (this.phase === 'PLAYING') {
      if (dist(p.x, p.y, this.qiVeinAnchorX, this.qiVeinAnchorY) < TUNING.qiVeinAnchorRadius) {
        this.qiVeinBurstCount += 1;
        if (this.qiVeinBurstCount >= TUNING.qiVeinDryAfterBursts) {
          this.qiVeinTier = 2;
          this.qiVeinDepleted = true;
          this.spawnFloatingText(p.x, p.y - 42, '灵脉焦枯 · 金爆连破失效!', '#ff4d6d', 14);
        } else if (this.qiVeinBurstCount >= TUNING.qiVeinDepleteAfterBursts && !this.qiVeinDepleted) {
          this.qiVeinTier = 1;
          this.qiVeinDepleted = true;
          this.spawnFloatingText(p.x, p.y - 42, '灵脉渐衰 · 移步恢复!', '#ff964f', 14);
        }
      } else {
        if (this.qiVeinDepleted) {
          this.spawnFloatingText(p.x, p.y - 34, '游龙聚气 · 活力恢复!', '#6ce6c1', 14);
        }
        if (this.qiVeinDepleted || this.qiVeinBurstCount >= 1) {
          this.qiVeinBoostTimer = TUNING.qiVeinMoveBoostSec;
        }
        this.qiVeinAnchorX = p.x;
        this.qiVeinAnchorY = p.y;
        this.qiVeinBurstCount = 1;
        this.qiVeinTier = 0;
        this.qiVeinDepleted = false;
      }
    }

    let tier: ChargeTier;
    let isAutoStandardFull = false;
    if (ratio >= sweet) {
      if (this.isGoldenEarnedNow(ratio, autoTriggered)) {
        tier = 'golden';
      } else {
        tier = 'mid';
        if (autoTriggered || ratio > TUNING.sweetSpotEnd) {
          isAutoStandardFull = true;
        }
      }
    } else if (ratio >= TUNING.lightThreshold) {
      tier = 'mid';
    } else {
      tier = 'light';
    }

    p.charging = false;
    p.chargeRatio = 0;
    p.overchargeTimer = 0;

    // #062, #077 Exaggerated release recoil pose
    p.squashX = tier === 'golden' ? 0.68 : 0.78;
    p.squashY = tier === 'golden' ? 1.38 : 1.24;
    p.recoilFrames = TUNING.recoilFrames;
    p.recoveryFrames =
      tier === 'golden'
        ? TUNING.goldenRecoveryFrames
        : tier === 'mid'
          ? TUNING.midRecoveryFrames
          : TUNING.lightRecoveryFrames;

    // Playable Title Screen Seal Check! (#017, #233)
    if (this.phase === 'TITLE_PLAYABLE') {
      this.handleTitleBurst(radius, tier);
      return tier;
    }

    const gear = this.getGearStats();
    const hero = this.getSelectedHero();
    const stage = this.getEvolutionConfig();
    const sy = this.getSkillSynergies();
    const baseDmg = this.computeBaseBlastDamage();
    const goldenMult =
      TUNING.goldenDamageMult +
      this.skillRank('golden_window') * 0.25 +
      gear.critBonus +
      stage.goldenCritBonus +
      sy.goldenCritBonus +
      hero.critChanceBonus;
    let dmg =
      tier === 'golden'
        ? baseDmg * goldenMult
        : tier === 'mid'
          ? baseDmg * (isAutoStandardFull ? TUNING.autoStandardDamageMult : TUNING.midDamageMult)
          : baseDmg * TUNING.lightDamageMult;
    if (tier !== 'golden' && hero.critChanceBonus > 0 && this.rand() < hero.critChanceBonus) {
      dmg *= 1.45;
      if (this.phase === 'PLAYING') {
        this.spawnFloatingText(p.x, p.y - 30, '暴击!', hero.accentColor, 13);
      }
    }

    if (this.phase === 'PLAYING') {
      if (this.qiVeinTier >= 2) {
        dmg *= TUNING.qiVeinDryDamageMult;
      } else if (this.qiVeinTier === 1) {
        dmg *= TUNING.qiVeinDepletedDamageMult;
      }

      if (this.dragonComboStacks > 0) {
        dmg *= 1 + this.dragonComboStacks * TUNING.dragonComboBonusPerStack + sy.strideComboBonus;
      }

      if (this.stasisEmpowered) {
        dmg *= 1.25;
        this.stasisEmpowered = false;
      }

      const strideRank = this.skillRank('dragon_stride');
      if (this.dragonStrideReady && strideRank > 0) {
        radius *= 1 + 0.18 + strideRank * 0.06;
        dmg *= 1.3 + strideRank * 0.15;
        this.dragonStrideReady = false;
        this.dragonStrideDist = 0;
        this.spawnFloatingText(p.x, p.y - 44, '游龙踏虚 · 破阵增幅!', '#ffae52', 15);
      }
    }

    if (tier === 'golden') {
      this.goldenBursts += 1;
      const save = this.saveManager.getData();
      if (!save.tutorial.goldenReleased) {
        save.tutorial.goldenReleased = true;
        this.syncTutorialCompletion();
        this.saveManager.save();
        this.tutorialPraiseText = '天人合一！清弹连爆太帅了！';
        this.tutorialPraiseTimer = 2.6;
      }
      this.audio.playBurstGolden();
      this.vibrate('medium');
      this.triggerShake(TUNING.shakeGolden, 'horizontal');
      this.triggerScreenFlash('#ffd463', 3);
      this.spawnShockwave(p.x, p.y, radius, '#ffd463', 5, 22, 'golden_nova', stage.stage);
      this.spawnShockwave(
        p.x,
        p.y,
        radius * (stage.stage >= 2 ? 1.12 : 0.78),
        stage.stage >= 2 ? stage.accentColor : '#ff6e54',
        3.5,
        18,
        'bagua',
        stage.stage,
      );
      this.spawnSlashBurst(p.x, p.y, radius, 14 + stage.stage, '#ffd463', 7);
      this.spawnHeavenStrike(p.x, p.y, 44 + stage.stage * 4, '#ffd463');
      this.spawnSpark(p.x, p.y, '#ffd463', 14, 'streak');
      this.spawnTalismanScraps(p.x, p.y, 8);
      if (stage.doubleShockwave) {
        this.pendingEchoes.push({
          x: p.x,
          y: p.y,
          radius: radius * 1.08,
          damage: dmg * 0.35,
          delayFrames: 9,
        });
      }
    } else if (tier === 'mid') {
      this.audio.playBurstMid();
      this.vibrate('light');
      this.triggerShake(TUNING.shakeMid, 'mixed');
      this.spawnShockwave(p.x, p.y, radius, '#6ce6c1', 4, 18, 'bagua', stage.stage);
      this.spawnSlashBurst(p.x, p.y, radius, 10, '#6ce6c1', 5);
      this.spawnSpark(p.x, p.y, '#6ce6c1', 12, 'streak');
    } else {
      this.audio.playBurstLight();
      this.triggerShake(TUNING.shakeLight, 'vertical');
      this.spawnShockwave(p.x, p.y, radius, '#d7ceb8', 2.5, 13, 'ring', stage.stage);
      this.spawnSlashBurst(p.x, p.y, radius, 6, '#d7ceb8', 3.5);
      this.spawnSpark(p.x, p.y, '#d7ceb8', 6, 'streak');
    }

    // 剑阵盘法宝 + 角色高阶（御剑道君/九天仙尊）+ 剑意3件羁绊破阵追踪飞剑
    const totalBurstSwords = gear.burstSwords + stage.burstSwords + sy.extraBurstSwords;
    if (totalBurstSwords > 0 && (tier === 'mid' || tier === 'golden')) {
      const swordDmg = Math.round(baseDmg * 0.55);
      for (let s = 0; s < totalBurstSwords; s++) {
        const ang = (s / totalBurstSwords) * Math.PI * 2;
        this.spawnNeedle(
          p.x + Math.cos(ang) * 14,
          p.y + Math.sin(ang) * 14,
          swordDmg,
        );
      }
    }

    // 剑意余波: delayed second inner echo
    const echoRank = this.skillRank('sword_echo');
    if (echoRank > 0) {
      this.pendingEchoes.push({
        x: p.x,
        y: p.y,
        radius: radius * 0.82,
        damage: dmg * (0.25 + echoRank * 0.2),
        delayFrames: 14,
      });
    }

    // 残影替身: spawn decoy at release location
    const decoyRank = this.skillRank('ink_decoy');
    if (decoyRank > 0) {
      const lifeFrames = Math.round((1.2 + decoyRank * 0.6) * 60);
      this.decoys.push({
        x: p.x,
        y: p.y,
        lifeFrames,
        maxLifeFrames: lifeFrames,
      });
    }

    this.applyBurstImpact(p.x, p.y, radius, dmg, tier);

    if (this.phase === 'PLAYING') {
      this.triggerHeroBurstSignature(hero, radius, baseDmg, dmg, tier);
    }

    if (tier === 'golden' && this.phase === 'PLAYING') {
      if (this.skillRank('heaven_thunder') > 0) {
        this.triggerHeavenThunderStrikes(p.x, p.y, baseDmg);
      }
      if (this.phase === 'PLAYING' && this.skillRank('myriad_swords') > 0) {
        this.triggerMyriadSwords(p.x, p.y, baseDmg);
      }
    }

    if (tier === 'golden' && this.tribulation.active && this.tribulation.mode === 'active') {
      const t = this.tribulation;
      const distToAltar = dist(p.x, p.y, t.altarX, t.altarY);
      if (t.altarX <= 0 || distToAltar <= t.altarRadius + 40 || distToAltar <= radius + 40) {
        t.goldenBurstsLanded += 1;
        t.successChance = Math.min(1.0, t.successChance + TRIBULATION_CONFIG.goldenBurstBonus);
        t.strikes = t.strikes.filter((st) => dist(p.x, p.y, st.x, st.y) > radius + 60);
        const pctText = Math.round(TRIBULATION_CONFIG.goldenBurstBonus * 100);
        this.spawnFloatingText(p.x, p.y - 38, `成功率 +${pctText}%!`, '#ffd463', 15);
        if (t.successChance >= 1.0) {
          this.completeTribulation(true);
        }
      }
    }
    return tier;
  }

  private handleTitleBurst(radius: number, tier: ChargeTier): void {
    const p = this.player;
    const seal = this.titleSeal;
    const hitSeal = dist(p.x, p.y, seal.x, seal.y) <= radius + seal.radius;
    const color = tier === 'golden' ? '#ffd463' : '#6ce6c1';
    this.spawnShockwave(p.x, p.y, radius, color, 4, 18);

    if (hitSeal && !seal.shattering) {
      seal.shattering = true;
      this.audio.playBurstGolden();
      this.vibrate('heavy');
      this.hitStopFrames = TUNING.hitStopTitleShatter;
      this.triggerShake(11, 'horizontal');
      this.triggerScreenFlash('#ffd463', 4);
      this.spawnExplosion(seal.x, seal.y, '#ffd463', 1.45);
      this.spawnHitMark(seal.x, seal.y, 0, '#ffd463', 28);
      this.spawnFloatingText(seal.x, seal.y, '灵阵已破 · 入劫!', '#ffd463', 18);
      this.phase = 'TRANSITION_TO_PLAY';
      this.transitionTimer = TUNING.transitionDurationSec;
    } else {
      this.audio.playBurstLight();
      this.titleHintBannerTimer = 2.6;
    }
  }

  private applyBurstImpact(
    cx: number,
    cy: number,
    radius: number,
    damage: number,
    tier: ChargeTier,
  ): void {
    let hitEnemyCount = 0;
    let killedCount = 0;

    // 1. Erase bullets inside ring (and optionally spawn homing needles!)
    let erasedBullets = 0;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (!b) continue;
      if (dist(cx, cy, b.x, b.y) <= radius + b.radius + 4) {
        this.bullets.splice(i, 1);
        erasedBullets += 1;
        this.spawnSpark(b.x, b.y, '#6ce6c1', 4);
        if (this.skillRank('bullet_needle') > 0) {
          this.spawnNeedle(b.x, b.y);
        }
      }
    }
    if (erasedBullets > 0) {
      this.audio.playBulletErase();
      this.score += erasedBullets * 10;
      const stasisRank = this.skillRank('taiji_stasis');
      const sy = this.getSkillSynergies();
      if (erasedBullets >= 3 && (stasisRank > 0 || sy.wardAutoStasisOnErase)) {
        const slowDur = stasisRank > 0 ? 1.2 + stasisRank * 0.5 : 0.8;
        this.bulletSlowTimer = Math.max(this.bulletSlowTimer, slowDur);
        if (stasisRank > 0) {
          this.stasisEmpowered = true;
        }
        this.spawnFloatingText(cx, cy - 36, '太极化煞 · 缓弹增伤!', '#7ef3ff', 14);
      }
      if (this.getSelectedHero().id === 'manong') {
        for (const e of this.enemies) {
          if (e && dist(cx, cy, e.x, e.y) <= radius + 110) {
            e.slowFrames = Math.max(e.slowFrames ?? 0, 120);
          }
        }
        this.spawnFloatingText(cx, cy - 32, '404 卡顿减速!', '#3cff7e', 13);
      }
    }

    // 2. Damage enemies inside ring
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e) continue;
      if (dist(cx, cy, e.x, e.y) <= radius + e.radius) {
        hitEnemyCount += 1;
        const killed = this.damageEnemy(e, damage, tier, cx, cy, 0);
        if (killed) killedCount += 1;
        i = Math.min(i, this.enemies.length);
      }
    }

    // 3. Damage Boss if inside ring
    if (this.boss.active && dist(cx, cy, this.boss.x, this.boss.y) <= radius + this.boss.radius) {
      hitEnemyCount += 1;
      this.damageBoss(damage, tier, cx, cy);
    }

    // 3b. Shatter interactive World Ore nodes inside burst ring
    for (let oi = this.worldEvents.length - 1; oi >= 0; oi--) {
      const ev = this.worldEvents[oi];
      if (ev.kind !== 'ore') continue;
      if (dist(cx, cy, ev.x, ev.y) <= radius + ev.radius) {
        ev.hp -= tier === 'golden' ? 2 : 1;
        ev.hitFlashFrames = 6;
        hitEnemyCount += 1;
        this.spawnHitMark(
          ev.x,
          ev.y,
          Math.atan2(ev.y - cy, ev.x - cx),
          tier === 'golden' ? '#ffd463' : '#ff7b5c',
          tier === 'golden' ? 22 : 15,
        );
        if (ev.hp <= 0) {
          this.worldEvents.splice(oi, 1);
          this.crystalEarnedThisRun += 1;
          this.ironEarnedThisRun += 2;
          this.audio.playBossBreak();
          this.spawnExplosion(ev.x, ev.y, '#ff7b5c', 1.25);
          this.spawnShockwave(ev.x, ev.y, 92, '#ffd463', 4, 18);
          this.spawnFloatingText(ev.x, ev.y - 18, '灵矿崩碎 · 赤晶+1 玄铁+2!', '#ffd463', 14);
          this.pickups.push({
            x: ev.x,
            y: ev.y,
            vx: 0,
            vy: 0,
            xp: 8,
            stones: 2,
            lifeFrames: 780,
          });
        }
      }
    }

    // 4. Hit-stop only when meaningful impact landed (#003, #047)
    if (hitEnemyCount > 0 || erasedBullets >= 3) {
      const targetFreeze =
        tier === 'golden'
          ? TUNING.hitStopGolden
          : tier === 'mid'
            ? TUNING.hitStopMid
            : TUNING.hitStopLight;
      this.hitStopFrames = Math.max(this.hitStopFrames, targetFreeze);
    }

    // 5. 渡劫回春: heal on multi-kill (cooldown reduced by 护道2件羁绊)
    const bloodRank = this.skillRank('blood_tribulation');
    const syBloodCd = Math.max(
      2,
      TUNING.bloodTribulationCooldownSec - this.getSkillSynergies().bloodCooldownReductionSec,
    );
    if (
      bloodRank > 0 &&
      this.bloodTribulationCooldownSec <= 0 &&
      killedCount >= Math.max(3, 6 - bloodRank)
    ) {
      if (this.player.hp < this.player.maxHp) {
        this.player.hp += 1;
        this.bloodTribulationCooldownSec = syBloodCd;
        this.spawnFloatingText(this.player.x, this.player.y - 26, '+1 气血', '#76e07f', 14);
      }
    }

    // 6. 零捡取自动产材：天人合一精准连杀 >= 3 敌奖励赤晶+1
    if (tier === 'golden' && killedCount >= 3) {
      this.crystalEarnedThisRun += 1;
      this.spawnFloatingText(cx, cy - 28, '天人破煞 · 赤晶+1', '#ff7b5c', 13);
    }
  }

  private damageEnemy(
    enemy: Enemy,
    rawDamage: number,
    tier: ChargeTier,
    fromX: number,
    fromY: number,
    chainDepth: number,
  ): boolean {
    const cfg = ENEMY_ARCHETYPES[enemy.archetype];
    let finalDmg = rawDamage;

    // 铁甲妖 armor logic: golden bursts or chain blasts shatter armor!
    const pierceBonus = getArmorPierceBonus(this.skillRank('armor_pierce'));
    if (cfg.armorReduction > 0 && !enemy.armorBroken) {
      if (tier === 'golden' || chainDepth > 0) {
        enemy.armorBroken = true;
        this.crystalEarnedThisRun += 1;
        this.spawnFloatingText(enemy.x, enemy.y - 20, '破甲! 赤晶+1', '#ffd463', 13);
      } else {
        finalDmg *= Math.max(0.28, 1 - cfg.armorReduction + pierceBonus * 0.45);
      }
    }

    if (cfg.armorReduction > 0) {
      finalDmg *= 1 + pierceBonus;
    }

    enemy.hp -= finalDmg;
    enemy.hitFlashFrames = 5;

    // Knockback away from burst center (dashing bolt gains super-armor against non-golden hits)
    if (!(enemy.archetype === 'bolt' && enemy.dashingFrames > 0 && tier !== 'golden')) {
      const d = Math.max(1, dist(fromX, fromY, enemy.x, enemy.y));
      const push = tier === 'golden' ? 28 : 16;
      enemy.x += ((enemy.x - fromX) / d) * push;
      enemy.y += ((enemy.y - fromY) / d) * push;
    }

    // #130 Directional dark-outlined star hit-mark
    const angle = Math.atan2(enemy.y - fromY, enemy.x - fromX);
    this.spawnHitMark(
      enemy.x,
      enemy.y,
      angle,
      tier === 'golden' ? '#ffd463' : '#ff6e54',
      tier === 'golden' ? 20 : 14,
    );

    if (enemy.hp <= 0) {
      const idx = this.enemies.indexOf(enemy);
      if (idx !== -1) this.enemies.splice(idx, 1);
      this.onEnemyKilled(enemy, tier, chainDepth);
      return true;
    }
    return false;
  }

  private onEnemyKilled(enemy: Enemy, tier: ChargeTier, chainDepth: number): void {
    const cfg = ENEMY_ARCHETYPES[enemy.archetype];
    this.kills += 1;
    const comboMult = 1 + chainDepth * 0.25;
    this.score += Math.round(cfg.score * comboMult);
    if (chainDepth + 1 > this.maxChain) {
      this.maxChain = chainDepth + 1;
    }

    this.audio.playChainPop(chainDepth);
    this.spawnExplosion(enemy.x, enemy.y, cfg.accent, chainDepth > 0 ? 1.15 : 0.95);

    if (chainDepth >= 1) {
      this.spawnFloatingText(
        enemy.x,
        enemy.y - 16,
        `连破 x${chainDepth + 1}!`,
        '#ffd463',
        Math.min(20, 13 + chainDepth),
      );
    }

    // Drop XP & occasional spirit stone (capped at 45 orbs to avoid mobile lag)
    const stoneDrop = this.rand() < 0.32 + this.getSelectedHero().stoneDropBonus ? 1 : 0;
    if (this.pickups.length >= 45) {
      this.pickups[0].xp += cfg.xp;
      this.pickups[0].stones += stoneDrop;
    } else {
      this.pickups.push({
        x: enemy.x,
        y: enemy.y,
        vx: (this.rand() - 0.5) * 45,
        vy: (this.rand() - 0.5) * 45,
        xp: cfg.xp,
        stones: stoneDrop,
        lifeFrames: 600,
      });
    }

    // Queue Domino Chain Blast (disabled in Qi Vein dry tier, capped at 32 pending chains)
    if (this.qiVeinTier < 2 && this.pendingChains.length < 32) {
      const chainRank = this.skillRank('thunder_chain');
      const gear = this.getGearStats();
      const stage = this.getEvolutionConfig();
      const sy = this.getSkillSynergies();
      const chainRadius =
        TUNING.baseChainRadius *
        (tier === 'golden' ? TUNING.goldenChainRadiusMult : 1.0) *
        (1 + chainRank * 0.22 + gear.chainRadiusPct + stage.chainRadiusPct + sy.chainRadiusBonus);
      const chainDmg =
        (TUNING.chainDamageBase + this.metaLevel('zhenwei') * 3) *
        (1 +
          chainDepth * TUNING.chainComboStepMult +
          chainRank * 0.15 +
          gear.blastPct * 0.5 +
          sy.chainDmgBonus);

      this.pendingChains.push({
        x: enemy.x,
        y: enemy.y,
        radius: chainRadius,
        damage: chainDmg,
        delayFrames: TUNING.chainDelayFrames,
        comboDepth: chainDepth + 1,
      });
    }
  }

  private damageBoss(
    rawDamage: number,
    tier: ChargeTier,
    fromX: number,
    fromY: number,
    bonusStagger = 0,
  ): void {
    const b = this.boss;
    if (!b.active) return;

    const gear = this.getGearStats();
    const armorMult = Math.min(
      2.2,
      1 + getArmorPierceBonus(this.skillRank('armor_pierce')) + gear.staggerPct,
    );
    const weakMult = b.weakFrames > 0 ? BOSS_CONFIG.weakDamageMult : BOSS_CONFIG.nonWeakDamageMult;
    const maxSingleHit = Math.max(45, Math.round(b.maxHp * BOSS_CONFIG.maxSingleHitRatio));
    const dmg = Math.min(rawDamage * weakMult, maxSingleHit);

    b.hp -= dmg;
    b.hitFlashFrames = 6;

    const angle = Math.atan2(b.y - fromY, b.x - fromX);
    this.spawnHitMark(b.x, b.y, angle, b.weakFrames > 0 ? '#ffd463' : '#eb6ad2', 24);

    if (b.weakFrames <= 0) {
      const staggerGain = (tier === 'golden' ? 38 : 16) * armorMult + bonusStagger;
      b.stagger += staggerGain;
      if (b.stagger >= b.maxStagger) {
        b.stagger = 0;
        b.breakCount = (b.breakCount ?? 0) + 1;
        b.maxStagger = Math.round(b.maxStagger * 1.35);
        b.weakFrames = Math.round(BOSS_CONFIG.weakDurationSec * 60);
        b.beamTelegraphFrames = 0;
        b.beamActiveFrames = 0;
        b.castPoseFrames = 0;
        this.hitStopFrames = Math.max(this.hitStopFrames, TUNING.hitStopBossBreak);
        this.triggerShake(TUNING.shakeBossBreak, 'horizontal');
        this.triggerScreenFlash('#ffd463', 4);
        this.audio.playBossBreak();
        this.vibrate('heavy');
        this.spawnShockwave(b.x, b.y, 120, '#ffd463', 5, 22);
        this.spawnFloatingText(b.x, b.y - 42, '妖王破防 · 速攻!', '#ffd463', 17);
      }
    }

    if (b.hp > 0 && !b.phase2 && b.hp <= b.maxHp * BOSS_CONFIG.phase2Threshold) {
      b.phase2 = true;
      b.patternTimer = Math.min(b.patternTimer, 0.9);
      b.hazardCooldownSec = 1.6;
      this.triggerScreenFlash('#eb6ad2', 4);
      this.triggerShake(11, 'horizontal');
      this.audio.playBossWarning();
      this.spawnShockwave(b.x, b.y, 150, '#eb6ad2', 5, 22, 'bagua');
      this.spawnFloatingText(b.x, b.y - 44, '魔尊狂化 · 暗雷降世!', '#eb6ad2', 17);
      this.spawnBossHazardsAroundPlayer(2);
    }

    if (b.hp <= 0) {
      b.hp = 0;
      this.onBossDefeated();
    }
  }

  private onBossDefeated(): void {
    const b = this.boss;
    b.active = false;
    this.bullets = [];
    this.enemies = [];
    this.groundHazards = [];
    this.pendingChains = [];
    this.pendingEchoes = [];

    this.score += Math.round(BOSS_CONFIG.score * b.scaleWave);
    this.stonesEarnedThisRun += Math.round(BOSS_CONFIG.stones * b.scaleWave);
    this.ironEarnedThisRun += 3;
    this.crystalEarnedThisRun += 2;
    this.coreEarnedThisRun += 2;
    this.hitStopFrames = TUNING.hitStopBossKill;
    this.triggerShake(16, 'horizontal');
    this.triggerScreenFlash('#ffffff', 5);
    this.vibrate('heavy');
    this.spawnExplosion(b.x, b.y, '#ffd463', 2.2);
    this.spawnShockwave(b.x, b.y, 190, '#ffd463', 6, 28);

    if (this.mode === 'chapter1') {
      this.audio.playVictory();
      this.finalizeRun(true);
    } else {
      // Endless mode advances into the next tribulation wave!
      this.audio.playBossBreak();
      this.spawnFloatingText(b.x, b.y - 20, '妖尊伏诛 · 再入新劫!', '#ffd463', 16);
      this.enterWave(this.waveNumber + 1);
    }
  }

  private triggerHeroBurstSignature(
    hero: HeroDef,
    radius: number,
    baseDmg: number,
    dmg: number,
    tier: ChargeTier,
  ): void {
    const p = this.player;
    this.heroBurstCount += 1;

    if (hero.id === 'teyoupu') {
      const wallDist = Math.max(58, radius * 0.72);
      const hp = tier === 'golden' ? 6 : 4;
      const offset = (this.heroBurstCount % 4) * 0.35;
      for (let k = 0; k < 3; k++) {
        const a = offset + (k * Math.PI * 2) / 3;
        this.goldWalls.push({
          id: this.nextWallId++,
          x: clamp(p.x + Math.cos(a) * wallDist, WORLD_CONFIG.padding + 28, this.camera.worldWidth - WORLD_CONFIG.padding - 28),
          y: clamp(p.y + Math.sin(a) * wallDist, WORLD_CONFIG.padding + 28, this.camera.worldHeight - WORLD_CONFIG.padding - 28),
          angle: a + Math.PI / 2,
          width: 54,
          thickness: 12,
          hp,
          maxHp: hp,
          lifeFrames: 330,
          maxLifeFrames: 330,
          hitFlashFrames: 0,
        });
      }
      if (this.goldWalls.length > 6) {
        this.goldWalls.splice(0, this.goldWalls.length - 6);
      }
    } else if (hero.id === 'matela') {
      const rocketCount = tier === 'golden' ? 3 : 2;
      const targets: Array<{ x: number; y: number }> = [];
      for (const e of this.enemies) {
        if (targets.length < rocketCount) targets.push({ x: e.x, y: e.y });
      }
      if (this.boss.active && targets.length < rocketCount) {
        targets.push({ x: this.boss.x, y: this.boss.y });
      }
      for (let k = 0; k < rocketCount; k++) {
        const fallA = (k / rocketCount) * Math.PI * 2 + this.heroBurstCount * 0.5;
        const tgt = targets[k] ?? {
          x: clamp(p.x + Math.cos(fallA) * Math.max(70, radius * 0.8), WORLD_CONFIG.padding + 20, this.camera.worldWidth - WORLD_CONFIG.padding - 20),
          y: clamp(p.y + Math.sin(fallA) * Math.max(70, radius * 0.8), WORLD_CONFIG.padding + 20, this.camera.worldHeight - WORLD_CONFIG.padding - 20),
        };
        const delay = 16 + k * 7;
        this.pendingRockets.push({
          x: tgt.x,
          y: tgt.y,
          radius: 46,
          damage: baseDmg * 0.7,
          delayFrames: delay,
          maxDelayFrames: delay,
        });
      }
      if (this.heroBurstCount % 3 === 0) {
        let lx = p.x;
        let ly = Math.max(WORLD_CONFIG.padding + 30, p.y - 72);
        if (this.boss.active) {
          lx = this.boss.x;
          ly = this.boss.y;
        } else if (this.enemies.length > 0) {
          let bestHp = -1;
          for (const e of this.enemies) {
            if (e.hp > bestHp) {
              bestHp = e.hp;
              lx = e.x;
              ly = e.y;
            }
          }
        }
        this.pendingRockets.push({
          x: lx,
          y: ly,
          radius: 88,
          damage: dmg * 0.95,
          delayFrames: 18,
          maxDelayFrames: 18,
          isLaser: true,
        });
        this.spawnFloatingText(p.x, p.y - 36, '星链天基炮!', '#48e5ff', 15);
      }
    } else if (hero.id === 'kapibula') {
      if (this.heroBurstCount % 4 === 0) {
        p.hp = Math.min(p.maxHp, p.hp + 1);
        this.spawnFloatingText(p.x, p.y - 34, '情绪稳定 +1命', '#ffa84c', 15);
        const tangDmg = Math.round(baseDmg * 0.45);
        for (let k = 0; k < 3; k++) {
          const ang = (k / 3) * Math.PI * 2;
          this.spawnNeedle(
            p.x + Math.cos(ang) * 14,
            p.y + Math.sin(ang) * 14,
            tangDmg,
            'nearest',
            'tangerine',
            '#ffa84c',
          );
        }
      }
    } else if (hero.id === 'facai') {
      if (this.rand() < 0.35) {
        this.pendingEchoes.push({
          x: p.x,
          y: p.y,
          radius: radius * 0.95,
          damage: dmg * 0.65,
          delayFrames: 12,
        });
        this.spawnFloatingText(p.x, p.y - 34, '杠上开花!', '#ffd463', 16);
      }
    } else if (hero.id === 'manong') {
      const glitchCount = tier === 'golden' ? 3 : 2;
      const glitchDmg = Math.round(baseDmg * 0.45);
      for (let k = 0; k < glitchCount; k++) {
        const ang = (k / glitchCount) * Math.PI * 2 + this.heroBurstCount * 0.4;
        this.spawnNeedle(
          p.x + Math.cos(ang) * 16,
          p.y + Math.sin(ang) * 16,
          glitchDmg,
          'nearest',
          'glitch',
          '#3cff7e',
        );
      }
    }
  }

  private updateHeroEntities(): void {
    const p = this.player;
    const hero = this.getSelectedHero();

    // 1. Gold Walls (特有谱)
    for (let wi = this.goldWalls.length - 1; wi >= 0; wi--) {
      const wall = this.goldWalls[wi];
      wall.lifeFrames -= 1;
      if (wall.hitFlashFrames > 0) wall.hitFlashFrames -= 1;
      if (wall.lifeFrames <= 0) {
        this.goldWalls.splice(wi, 1);
        continue;
      }

      const cosA = Math.cos(-wall.angle);
      const sinA = Math.sin(-wall.angle);
      const halfW = wall.width / 2;
      const halfT = wall.thickness / 2;

      for (let bi = this.bullets.length - 1; bi >= 0; bi--) {
        const b = this.bullets[bi];
        if (!b) continue;
        const rx = b.x - wall.x;
        const ry = b.y - wall.y;
        const lx = rx * cosA - ry * sinA;
        const ly = rx * sinA + ry * cosA;
        if (Math.abs(lx) <= halfW + b.radius && Math.abs(ly) <= halfT + b.radius) {
          this.bullets.splice(bi, 1);
          this.spawnSpark(b.x, b.y, '#ffd447', 4);
          wall.hp -= 1;
          wall.hitFlashFrames = 5;
          if (wall.hp <= 0) break;
        }
      }

      if (wall.hp > 0) {
        const wallDmg = this.computeBaseBlastDamage() * 0.45;
        for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
          const e = this.enemies[ei];
          if (!e) continue;
          const rx = e.x - wall.x;
          const ry = e.y - wall.y;
          const lx = rx * cosA - ry * sinA;
          const ly = rx * sinA + ry * cosA;
          if (Math.abs(lx) <= halfW + e.radius && Math.abs(ly) <= halfT + e.radius) {
            const pushSign = ly >= 0 ? 1 : -1;
            const nx = -Math.sin(wall.angle) * pushSign;
            const ny = Math.cos(wall.angle) * pushSign;
            e.x += nx * 16;
            e.y += ny * 16;
            this.damageEnemy(e, wallDmg, 'mid', wall.x, wall.y, 0);
            ei = Math.min(ei, this.enemies.length);
            wall.hp -= 1;
            wall.hitFlashFrames = 5;
            if (this.phase !== 'PLAYING' || wall.hp <= 0) break;
          }
        }
      }

      if (wall.hp <= 0) {
        this.goldWalls.splice(wi, 1);
        this.spawnSpark(wall.x, wall.y, '#ffd447', 7);
      }
      if (this.phase !== 'PLAYING') return;
    }

    // 2. Pending Rockets & Orbital Laser (马特拉)
    for (let ri = this.pendingRockets.length - 1; ri >= 0; ri--) {
      const r = this.pendingRockets[ri];
      r.delayFrames -= 1;
      if (r.delayFrames <= 0) {
        this.pendingRockets.splice(ri, 1);
        const col = r.isLaser ? '#48e5ff' : '#8bf0ff';
        this.spawnShockwave(r.x, r.y, r.radius, col, r.isLaser ? 4.5 : 3, r.isLaser ? 18 : 13);
        this.spawnExplosion(r.x, r.y, col, r.isLaser ? 1.35 : 0.85);
        if (r.isLaser) {
          this.spawnHeavenStrike(r.x, r.y, 44, '#48e5ff');
          this.audio.playBurstMid();
        }
        for (let bi = this.bullets.length - 1; bi >= 0; bi--) {
          const b = this.bullets[bi];
          if (b && dist(r.x, r.y, b.x, b.y) <= r.radius + b.radius) {
            this.bullets.splice(bi, 1);
            this.spawnSpark(b.x, b.y, '#48e5ff', 3);
          }
        }
        for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
          const e = this.enemies[ei];
          if (e && dist(r.x, r.y, e.x, e.y) <= r.radius + e.radius) {
            this.damageEnemy(e, r.damage, r.isLaser ? 'golden' : 'mid', r.x, r.y, 0);
            ei = Math.min(ei, this.enemies.length);
          }
        }
        if (
          this.phase === 'PLAYING' &&
          this.boss.active &&
          dist(r.x, r.y, this.boss.x, this.boss.y) <= r.radius + this.boss.radius
        ) {
          this.damageBoss(r.damage, r.isLaser ? 'golden' : 'mid', r.x, r.y);
        }
        if (this.phase !== 'PLAYING') return;
        ri = Math.min(ri, this.pendingRockets.length);
      }
    }

    // 3. Orbiting Mahjong Wind Tiles (發财君)
    for (const [key, left] of this.orbitTileHitCooldown.entries()) {
      const next = left - FIXED_DT;
      if (next <= 0) this.orbitTileHitCooldown.delete(key);
      else this.orbitTileHitCooldown.set(key, next);
    }
    this.heroOrbitAngle += FIXED_DT * 2.9;
    if (hero.id === 'facai') {
      const tileDmg = this.computeBaseBlastDamage() * 0.35;
      for (let k = 0; k < 4; k++) {
        const ang = this.heroOrbitAngle + (k * Math.PI) / 2;
        const tileX = p.x + Math.cos(ang) * 52;
        const tileY = p.y + Math.sin(ang) * 52;
        for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
          const e = this.enemies[ei];
          if (!e) continue;
          if ((this.orbitTileHitCooldown.get(e.id) ?? 0) > 0) continue;
          if (dist(tileX, tileY, e.x, e.y) <= e.radius + 14) {
            this.orbitTileHitCooldown.set(e.id, 0.45);
            this.damageEnemy(e, tileDmg, 'mid', tileX, tileY, 0);
            ei = Math.min(ei, this.enemies.length);
            if (this.phase !== 'PLAYING') return;
          }
        }
        if (
          this.boss.active &&
          (this.orbitTileHitCooldown.get(-1) ?? 0) <= 0 &&
          dist(tileX, tileY, this.boss.x, this.boss.y) <= this.boss.radius + 14
        ) {
          this.orbitTileHitCooldown.set(-1, 0.6);
          this.damageBoss(tileDmg, 'mid', tileX, tileY);
          if (this.phase !== 'PLAYING') return;
        }
      }
    }

    // 4. Onsen Slow Aura (卡皮不拉)
    if (hero.id === 'kapibula' && p.charging) {
      const auraR = this.getCurrentRingRadius();
      for (const e of this.enemies) {
        if (e && dist(p.x, p.y, e.x, e.y) <= auraR + e.radius) {
          e.slowFrames = Math.max(e.slowFrames ?? 0, 12);
        }
      }
    }
  }

  // ---- Secondary Systems ----

  private updatePendingEchoes(): void {
    for (let i = this.pendingEchoes.length - 1; i >= 0; i--) {
      const echo = this.pendingEchoes[i];
      if (!echo) continue;
      echo.delayFrames -= 1;
      if (echo.delayFrames <= 0) {
        this.pendingEchoes.splice(i, 1);
        this.audio.playBurstLight();
        this.spawnShockwave(echo.x, echo.y, echo.radius, '#e8c368', 3, 14);
        this.applyBurstImpact(echo.x, echo.y, echo.radius, echo.damage, 'mid');
        if (this.phase !== 'PLAYING') break;
        i = Math.min(i, this.pendingEchoes.length);
      }
    }
  }

  private updatePendingChains(): void {
    for (let i = this.pendingChains.length - 1; i >= 0; i--) {
      const ch = this.pendingChains[i];
      if (!ch) continue;
      ch.delayFrames -= 1;
      if (ch.delayFrames <= 0) {
        this.pendingChains.splice(i, 1);
        this.spawnShockwave(ch.x, ch.y, ch.radius, '#a985ff', 2.5, 12);

        // Erase nearby bullets on chain pop
        for (let bi = this.bullets.length - 1; bi >= 0; bi--) {
          const b = this.bullets[bi];
          if (!b) continue;
          if (dist(ch.x, ch.y, b.x, b.y) <= ch.radius) {
            this.bullets.splice(bi, 1);
            this.spawnSpark(b.x, b.y, '#a985ff', 3);
          }
        }

        for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
          const e = this.enemies[ei];
          if (!e) continue;
          if (dist(ch.x, ch.y, e.x, e.y) <= ch.radius + e.radius) {
            this.spawnChainArc(
              ch.x,
              ch.y,
              e.x,
              e.y,
              ch.comboDepth >= 2 ? '#ffd463' : '#68d5e8',
            );
            this.damageEnemy(e, ch.damage, 'mid', ch.x, ch.y, ch.comboDepth);
            ei = Math.min(ei, this.enemies.length);
          }
        }

        if (this.boss.active && dist(ch.x, ch.y, this.boss.x, this.boss.y) <= ch.radius + this.boss.radius) {
          this.spawnChainArc(
            ch.x,
            ch.y,
            this.boss.x,
            this.boss.y,
            ch.comboDepth >= 2 ? '#ffd463' : '#68d5e8',
          );
          this.damageBoss(ch.damage * 0.75, 'mid', ch.x, ch.y);
        }

        if (this.phase !== 'PLAYING') break;
        i = Math.min(i, this.pendingChains.length);
      }
    }
  }

  private updateDecoys(): void {
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      this.decoys[i].lifeFrames -= 1;
      if (this.decoys[i].lifeFrames <= 0) {
        this.decoys.splice(i, 1);
      }
    }
  }

  private updateWaveDirector(): void {
    if (this.waveBannerTimer > 0) this.waveBannerTimer -= FIXED_DT;
    const def = this.getCurrentWaveDef();

    if (!def.isBossWave) {
      this.waveTimer -= FIXED_DT;
      if (this.waveTimer <= 0) {
        if (this.pendingLevelUps > 0) {
          this.pendingWaveAdvance = true;
          if (!this.player.charging && this.hitStopFrames <= 0 && this.pendingChains.length === 0) {
            this.openPendingSkillDraft();
          }
          return;
        }
        this.enterWave(this.waveNumber + 1);
        return;
      }
    }

    const pacing = this.getWavePacing();
    this.spawnCooldown -= FIXED_DT;
    // Anti-Lull boost for fast clearers without overriding test sentinel cooldowns (> 10)
    if (
      !def.isBossWave &&
      this.enemies.length <= 1 &&
      this.spawnCooldown > ANTI_LULL_COOLDOWN_SEC &&
      this.spawnCooldown <= 10 &&
      this.waveTimer < def.durationSec - 1.2
    ) {
      this.spawnCooldown = ANTI_LULL_COOLDOWN_SEC;
    }
    if (this.spawnCooldown <= 0 && this.enemies.length < pacing.maxConcurrent) {
      this.spawnCooldown = pacing.spawnIntervalSec;
      const room = pacing.maxConcurrent - this.enemies.length;
      this.spawnEnemyBatch(Math.min(pacing.batchSize, room));
    }
  }

  private spawnEnemyBatch(count: number): void {
    const def = this.getCurrentWaveDef();
    for (let i = 0; i < count; i++) {
      const arch = this.pickWeightedArchetype(def.weights);
      this.spawnSingleEnemy(arch);
    }
  }

  private pickWeightedArchetype(
    weights: Partial<Record<EnemyArchetypeId, number>>,
  ): EnemyArchetypeId {
    const bias = BIOME_MAP[this.activeBiome].enemyWeightBias;
    const entries = Object.entries(weights) as [EnemyArchetypeId, number][];
    let total = 0;
    for (const [id, w] of entries) {
      total += w * (bias[id] ?? 1.0);
    }
    let roll = this.rand() * Math.max(1, total);
    for (const [id, w] of entries) {
      roll -= w * (bias[id] ?? 1.0);
      if (roll <= 0) return id;
    }
    return 'moth';
  }

  private spawnSingleEnemy(archetype: EnemyArchetypeId): void {
    const cfg = ENEMY_ARCHETYPES[archetype];
    const biomeCfg = BIOME_MAP[this.activeBiome];
    const minPad = WORLD_CONFIG.padding + 12;
    const camLeft = this.camera.x;
    const camTop = this.camera.y;
    const zoom = Math.max(0.5, this.camera.zoom || 1);
    const camW = this.viewport.width / zoom;
    const camH = this.viewport.height / zoom;
    const edge = Math.floor(this.rand() * 4);
    let x = 0;
    let y = 0;
    if (edge === 0) {
      x = camLeft + this.rand() * camW;
      y = camTop - 22;
    } else if (edge === 1) {
      x = camLeft + camW + 22;
      y = camTop + this.rand() * camH;
    } else if (edge === 2) {
      x = camLeft + this.rand() * camW;
      y = camTop + camH + 22;
    } else {
      x = camLeft - 22;
      y = camTop + this.rand() * camH;
    }
    x = clamp(x, minPad, this.camera.worldWidth - minPad);
    y = clamp(y, minPad, this.camera.worldHeight - minPad);
    // Keep a safe spawn buffer so edge-clamped enemies don't appear right on top of player
    if (dist(x, y, this.player.x, this.player.y) < 135) {
      const ang = Math.atan2(y - this.player.y, x - this.player.x) || 0;
      x = clamp(
        this.player.x + Math.cos(ang) * 185,
        minPad,
        this.camera.worldWidth - minPad,
      );
      y = clamp(
        this.player.y + Math.sin(ang) * 185,
        minPad,
        this.camera.worldHeight - minPad,
      );
    }

    const pacing = this.getWavePacing();
    const waveHpScale = (1 + (this.waveNumber - 1) * 0.14) * biomeCfg.hpMult;
    const hp = Math.round(cfg.hp * waveHpScale);

    this.enemies.push({
      id: this.nextEntityId++,
      archetype,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: cfg.radius,
      hp,
      maxHp: hp,
      speed: cfg.speed * biomeCfg.speedMult * pacing.enemySpeedMult,
      armorBroken: false,
      hitFlashFrames: 0,
      aiTimer: 0.7 + this.rand() * 1.1,
      telegraphFrames: 0,
      telegraphAngle: 0,
      dashingFrames: 0,
      dashVx: 0,
      dashVy: 0,
      lockedByRing: false,
      facing: 1,
      attackPoseFrames: 0,
    });
  }

  private getAggroTarget(ex: number, ey: number): { x: number; y: number } {
    let best = { x: this.player.x, y: this.player.y };
    let bestD = dist(ex, ey, best.x, best.y);
    for (const d of this.decoys) {
      const dd = dist(ex, ey, d.x, d.y);
      if (dd < bestD * 1.35) {
        bestD = dd;
        best = { x: d.x, y: d.y };
      }
    }
    return best;
  }

  private updateEnemies(): void {
    const p = this.player;
    const pacing = this.getWavePacing();
    const boundPad = WORLD_CONFIG.padding + 6;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e) continue;
      if (e.hitFlashFrames > 0) e.hitFlashFrames -= 1;
      if ((e.slowFrames ?? 0) > 0) e.slowFrames = (e.slowFrames ?? 0) - 1;
      if ((e.enragedFrames ?? 0) > 0) e.enragedFrames = (e.enragedFrames ?? 0) - 1;
      if ((e.attackPoseFrames ?? 0) > 0) {
        e.attackPoseFrames = (e.attackPoseFrames ?? 0) - 1;
      }

      const slowMult = (e.slowFrames ?? 0) > 0 ? 0.68 : 1;
      const enrageMult = (e.enragedFrames ?? 0) > 0 ? TUNING.afkEnrageSpeedMult : 1;
      const speedMult = slowMult * enrageMult;
      const target = this.getAggroTarget(e.x, e.y);
      const dx = target.x - e.x;
      const dy = target.y - e.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const angleToTarget = Math.atan2(dy, dx);

      if (e.dashingFrames > 0) {
        e.dashingFrames -= 1;
        e.x += e.dashVx * FIXED_DT * speedMult;
        e.y += e.dashVy * FIXED_DT * speedMult;
        if (Math.abs(e.dashVx) > 5) {
          e.facing = e.dashVx >= 0 ? 1 : -1;
        }
      } else if (e.telegraphFrames > 0) {
        e.telegraphFrames -= 1;
        e.facing = Math.cos(e.telegraphAngle) >= 0 ? 1 : -1;
        if (e.telegraphFrames === 0) {
          if (e.archetype === 'feather') {
            this.spawnBullet(e.x, e.y, e.telegraphAngle, 215 * pacing.bulletSpeedMult, '#ff6e54', 5);
            e.attackPoseFrames = 14;
          } else if (e.archetype === 'bolt') {
            e.dashingFrames = 18;
            e.dashVx = Math.cos(e.telegraphAngle) * 320;
            e.dashVy = Math.sin(e.telegraphAngle) * 320;
          } else if (e.archetype === 'wisp') {
            for (const spread of [-0.28, 0, 0.28]) {
              this.spawnBullet(
                e.x,
                e.y,
                e.telegraphAngle + spread,
                155 * pacing.bulletSpeedMult,
                '#eb6ad2',
                5,
              );
            }
            if (
              this.waveNumber >= 3 &&
              this.wispHazardCooldownSec <= 0 &&
              this.groundHazards.filter((h) => h.source === 'wisp').length < 3
            ) {
              this.spawnGroundHazard(p.x, p.y, 'wisp');
              this.wispHazardCooldownSec = 4.6;
            }
            e.attackPoseFrames = 14;
          }
        }
      } else {
        // Archetype-specific movement & windups
        if (e.archetype === 'feather' || e.archetype === 'wisp') {
          const desiredDist = e.archetype === 'feather' ? 195 : 155;
          const moveDir = d > desiredDist ? 1 : d < desiredDist - 40 ? -0.6 : 0;
          const strafe = e.id % 2 === 0 ? 1 : -1;
          const vx = ((dx / d) * moveDir - (dy / d) * 0.45 * strafe) * e.speed * speedMult;
          const vy = ((dy / d) * moveDir + (dx / d) * 0.45 * strafe) * e.speed * speedMult;
          e.x += vx * FIXED_DT;
          e.y += vy * FIXED_DT;
          if (Math.abs(vx) > 4) {
            e.facing = vx >= 0 ? 1 : -1;
          }

          e.aiTimer -= FIXED_DT;
          if (e.aiTimer <= 0) {
            e.aiTimer = e.archetype === 'feather' ? 2.4 : 2.9;
            e.telegraphFrames = 32 + pacing.telegraphBonusFrames;
            e.telegraphAngle = angleToTarget;
          }
        } else if (e.archetype === 'bolt') {
          e.x += (dx / d) * e.speed * FIXED_DT * speedMult;
          e.y += (dy / d) * e.speed * FIXED_DT * speedMult;
          if (Math.abs(dx) > 4) {
            e.facing = dx >= 0 ? 1 : -1;
          }
          e.aiTimer -= FIXED_DT;
          if (e.aiTimer <= 0 && d < 240) {
            e.aiTimer = 2.6;
            e.telegraphFrames = 26 + pacing.telegraphBonusFrames;
            e.telegraphAngle = angleToTarget;
          }
        } else {
          // moth & iron march directly
          e.x += (dx / d) * e.speed * FIXED_DT * speedMult;
          e.y += (dy / d) * e.speed * FIXED_DT * speedMult;
          if (Math.abs(dx) > 4) {
            e.facing = dx >= 0 ? 1 : -1;
          }
        }
      }

      // Soft keep-in-bounds inside world arena
      e.x = clamp(e.x, boundPad, this.camera.worldWidth - boundPad);
      e.y = clamp(e.y, boundPad, this.camera.worldHeight - boundPad);

      // Player contact check
      if (dist(e.x, e.y, p.x, p.y) < e.radius + p.radius - 2) {
        const shouldBreak = p.invulnFrames <= 0 && this.phase === 'PLAYING';
        this.damagePlayer(e.x, e.y);
        if (shouldBreak || this.phase !== 'PLAYING') {
          break;
        }
      }
    }
  }

  private updateBoss(): void {
    const b = this.boss;
    if (!b.active) return;

    if (b.hitFlashFrames > 0) b.hitFlashFrames -= 1;
    if (b.castPoseFrames > 0) b.castPoseFrames -= 1;

    if (b.weakFrames > 0) {
      b.weakFrames -= 1;
      return;
    }

    if (b.phase2) {
      b.hazardCooldownSec = (b.hazardCooldownSec ?? 3.8) - FIXED_DT;
      if (b.hazardCooldownSec <= 0) {
        b.hazardCooldownSec = 3.8;
        if (this.groundHazards.length < 5) {
          this.spawnBossHazardsAroundPlayer(2);
        }
      }
    }

    // Track smoothly around upper sector near player in the large arena using deterministic clock
    const t = this.simTimeSec;
    const bossPad = WORLD_CONFIG.padding + b.radius + 20;
    const anchorX = clamp(
      this.player.x + Math.sin(t * 0.85) * 115,
      bossPad,
      this.camera.worldWidth - bossPad,
    );
    const anchorY = clamp(
      this.player.y - 175 + Math.cos(t * 1.25) * 32,
      bossPad,
      this.camera.worldHeight - bossPad,
    );
    b.targetX = anchorX;
    b.targetY = anchorY;
    b.x += (b.targetX - b.x) * 0.038;
    b.y += (b.targetY - b.y) * 0.038;

    // Telegraphed Beam Attack
    if (b.beamTelegraphFrames > 0) {
      b.beamTelegraphFrames -= 1;
      if (b.beamTelegraphFrames === 0) {
        b.beamActiveFrames = b.phase2 ? 30 : 24;
        this.triggerShake(6, 'vertical');
      }
      return;
    }
    if (b.beamActiveFrames > 0) {
      b.beamActiveFrames -= 1;
      b.beamAngle += b.phase2 ? 0.025 : 0.018;
      // Line-to-circle hit check
      const bx2 = b.x + Math.cos(b.beamAngle) * 700;
      const by2 = b.y + Math.sin(b.beamAngle) * 700;
      if (this.pointToSegmentDist(this.player.x, this.player.y, b.x, b.y, bx2, by2) < this.player.radius + 9) {
        this.damagePlayer(b.x, b.y);
      }
      return;
    }

    b.patternTimer -= FIXED_DT;
    if (b.patternTimer <= 0) {
      const pIdx = b.patternIndex % 3;
      b.patternIndex += 1;

      if (pIdx === 0) {
        // Pattern 1: spiral burst (10-way in Phase 1, 14 staggered dual-speed in Phase 2)
        const baseA = Math.atan2(this.player.y - b.y, this.player.x - b.x);
        const count = b.phase2 ? 14 : 10;
        for (let k = 0; k < count; k++) {
          const ang = baseA + (k / count) * Math.PI * 2;
          const spd = b.phase2 ? (k % 2 === 0 ? 135 : 185) : 145;
          this.spawnBullet(b.x, b.y, ang, spd, '#eb6ad2', 6);
        }
        b.castPoseFrames = 24;
        b.patternTimer = 1.65;
      } else if (pIdx === 1) {
        // Pattern 2: Telegraphed Demon Beam (#049 clear windup!)
        b.beamAngle = Math.atan2(this.player.y - b.y, this.player.x - b.x) - 0.22;
        b.beamTelegraphFrames = 54; // ~0.9s telegraph
        b.patternTimer = 2.0;
      } else {
        // Pattern 3: Summon 2 minions (creates domino opportunity!)
        if (this.enemies.length < 7) {
          this.spawnSingleEnemy(b.phase2 ? 'iron' : 'moth');
          this.spawnSingleEnemy('wisp');
        }
        b.castPoseFrames = 24;
        b.patternTimer = 1.8;
      }
    }

    if (dist(b.x, b.y, this.player.x, this.player.y) < b.radius + this.player.radius - 3) {
      this.damagePlayer(b.x, b.y);
    }
  }

  private spawnGroundHazard(x: number, y: number, source: 'wisp' | 'boss' | 'afk'): void {
    if (source !== 'afk' && this.groundHazards.length >= 5) return;
    if (this.groundHazards.length >= 8) return;
    const pad = WORLD_CONFIG.padding + TUNING.hazardRadius;
    const maxX = Math.max(pad, this.camera.worldWidth - pad);
    const maxY = Math.max(pad, this.camera.worldHeight - pad);
    this.groundHazards.push({
      id: this.nextEntityId++,
      x: clamp(x, pad, maxX),
      y: clamp(y, pad, maxY),
      radius: TUNING.hazardRadius,
      warnFrames: TUNING.hazardWarnFrames,
      maxWarnFrames: TUNING.hazardWarnFrames,
      flashFrames: 0,
      source,
    });
  }

  private spawnBossHazardsAroundPlayer(count: number): void {
    const baseAngle = this.rand() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      if (this.groundHazards.length >= 5) break;
      const ang = baseAngle + i * Math.PI + (this.rand() - 0.5) * 0.55;
      const offset = i === 0 ? this.rand() * 24 : 44 + this.rand() * 44;
      this.spawnGroundHazard(
        this.player.x + Math.cos(ang) * offset,
        this.player.y + Math.sin(ang) * offset,
        'boss',
      );
    }
  }

  private updateGroundHazards(): void {
    const p = this.player;
    for (let i = this.groundHazards.length - 1; i >= 0; i--) {
      const h = this.groundHazards[i];
      if (!h) continue;
      if (h.flashFrames > 0) {
        h.flashFrames -= 1;
        if (h.flashFrames <= 0) {
          this.groundHazards.splice(i, 1);
        }
        continue;
      }
      h.warnFrames -= 1;
      if (h.warnFrames <= 0) {
        h.flashFrames = TUNING.hazardFlashFrames;
        this.audio.playTribulationBolt();
        this.triggerShake(4.5, 'vertical');
        this.spawnShockwave(h.x, h.y, h.radius, '#ff4d6d', 3, 14);
        if (dist(p.x, p.y, h.x, h.y) <= h.radius + p.radius * 0.45) {
          this.damagePlayer(h.x, h.y);
        }
      }
    }
  }

  private triggerHeavenThunderStrikes(px: number, py: number, baseDmg: number): void {
    const rank = this.skillRank('heaven_thunder');
    if (rank <= 0) return;
    const strikeCount = rank + 1;
    const strikeDmg = Math.round(baseDmg * (1.1 + rank * 0.35));
    const struckEnemyIds = new Set<number>();
    let struckBoss = false;

    for (let s = 0; s < strikeCount; s++) {
      if (this.phase !== 'PLAYING') break;

      let hitBoss = false;
      let targetEnemy: Enemy | null = null;

      if (this.boss.active && !struckBoss) {
        hitBoss = true;
        struckBoss = true;
      } else {
        let bestHp = -1;
        for (const e of this.enemies) {
          if (e && !struckEnemyIds.has(e.id) && e.hp > bestHp) {
            bestHp = e.hp;
            targetEnemy = e;
          }
        }
        if (!targetEnemy) {
          if (this.boss.active) {
            hitBoss = true;
          } else {
            for (const e of this.enemies) {
              if (e && e.hp > bestHp) {
                bestHp = e.hp;
                targetEnemy = e;
              }
            }
          }
        }
      }

      if (hitBoss && this.boss.active) {
        const tx = this.boss.x;
        const ty = this.boss.y;
        this.spawnHeavenStrike(tx, ty, 38, '#ffe07a');
        this.spawnShockwave(tx, ty, 52, '#ffe07a', 3, 14);
        this.damageBoss(strikeDmg, 'golden', px, py, 28 * rank);
      } else if (targetEnemy && this.enemies.includes(targetEnemy)) {
        struckEnemyIds.add(targetEnemy.id);
        const tx = targetEnemy.x;
        const ty = targetEnemy.y;
        this.spawnHeavenStrike(tx, ty, 38, '#ffe07a');
        this.spawnShockwave(tx, ty, 52, '#ffe07a', 3, 14);
        this.damageEnemy(targetEnemy, strikeDmg, 'golden', px, py, 0);
      } else {
        const ang = (s / strikeCount) * Math.PI * 2;
        const pad = WORLD_CONFIG.padding;
        const tx = clamp(px + Math.cos(ang) * 76, pad, Math.max(pad, this.camera.worldWidth - pad));
        const ty = clamp(py + Math.sin(ang) * 76, pad, Math.max(pad, this.camera.worldHeight - pad));
        this.spawnHeavenStrike(tx, ty, 38, '#ffe07a');
        this.spawnShockwave(tx, ty, 52, '#ffe07a', 3, 14);
      }
    }
  }

  private triggerMyriadSwords(px: number, py: number, baseDmg: number): void {
    const rank = this.skillRank('myriad_swords');
    if (rank <= 0) return;
    const count = 3 + rank * 2;
    const dmg = Math.round(baseDmg * (0.7 + rank * 0.25));
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      this.spawnNeedle(
        px + Math.cos(ang) * 20,
        py + Math.sin(ang) * 20,
        dmg,
        'priority_boss_elite',
      );
    }
  }

  private pointToSegmentDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const wx = px - x1;
    const wy = py - y1;
    const c1 = vx * wx + vy * wy;
    if (c1 <= 0) return Math.hypot(px - x1, py - y1);
    const c2 = vx * vx + vy * vy;
    if (c2 <= c1) return Math.hypot(px - x2, py - y2);
    const b = c1 / c2;
    return Math.hypot(px - (x1 + b * vx), py - (y1 + b * vy));
  }

  private spawnBullet(
    x: number,
    y: number,
    angle: number,
    speed: number,
    color: string,
    radius: number,
  ): void {
    this.bullets.push({
      id: this.nextEntityId++,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius,
      color,
      lifeFrames: 360,
    });
  }

  private updateBullets(): void {
    const p = this.player;
    const speedScale = this.bulletSlowTimer > 0 ? 0.4 : 1;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (!b) continue;
      b.x += b.vx * FIXED_DT * speedScale;
      b.y += b.vy * FIXED_DT * speedScale;
      b.lifeFrames -= 1;

      if (
        b.lifeFrames <= 0 ||
        b.x < -40 ||
        b.x > this.camera.worldWidth + 40 ||
        b.y < -40 ||
        b.y > this.camera.worldHeight + 40
      ) {
        this.bullets.splice(i, 1);
        continue;
      }

      if (dist(b.x, b.y, p.x, p.y) < b.radius + p.radius - 3) {
        const shouldBreak = p.invulnFrames <= 0 && this.phase === 'PLAYING';
        this.bullets.splice(i, 1);
        this.damagePlayer(b.x, b.y);
        if (shouldBreak) break;
      }
    }
  }

  private spawnNeedle(
    x: number,
    y: number,
    damageOverride?: number,
    targetMode: 'nearest' | 'priority_boss_elite' = 'nearest',
    kind: 'needle' | 'tangerine' | 'glitch' = 'needle',
    color?: string,
  ): void {
    const rank = this.skillRank('bullet_needle');
    if (rank <= 0 && damageOverride === undefined) return;
    let tx = this.player.x;
    let ty = this.player.y - 120;

    if (targetMode === 'priority_boss_elite') {
      if (this.boss.active) {
        tx = this.boss.x;
        ty = this.boss.y;
      } else {
        let bestHp = -1;
        let bestDist = Infinity;
        for (const e of this.enemies) {
          if (!e) continue;
          const d = dist(x, y, e.x, e.y);
          if (e.hp > bestHp || (e.hp === bestHp && d < bestDist)) {
            bestHp = e.hp;
            bestDist = d;
            tx = e.x;
            ty = e.y;
          }
        }
      }
    } else {
      let bestD = Infinity;
      for (const e of this.enemies) {
        if (!e) continue;
        const d = dist(x, y, e.x, e.y);
        if (d < bestD) {
          bestD = d;
          tx = e.x;
          ty = e.y;
        }
      }
      if (this.boss.active && dist(x, y, this.boss.x, this.boss.y) < bestD) {
        tx = this.boss.x;
        ty = this.boss.y;
      }
    }

    const ang = Math.atan2(ty - y, tx - x);
    const syNeedle = 1 + this.getSkillSynergies().needleDmgBonus;
    this.needles.push({
      x,
      y,
      vx: Math.cos(ang) * 370,
      vy: Math.sin(ang) * 370,
      damage: Math.round((damageOverride ?? 9 + rank * 5) * syNeedle),
      lifeFrames: 75,
      kind,
      color,
    });
  }

  private updateNeedles(): void {
    for (let i = this.needles.length - 1; i >= 0; i--) {
      const n = this.needles[i];
      if (!n) continue;
      if (!n.trail) n.trail = [];
      n.trail.push({ x: n.x, y: n.y });
      if (n.trail.length > 5) n.trail.shift();
      n.x += n.vx * FIXED_DT;
      n.y += n.vy * FIXED_DT;
      n.lifeFrames -= 1;
      if (n.lifeFrames <= 0) {
        this.needles.splice(i, 1);
        continue;
      }

      let hit = false;
      for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
        const e = this.enemies[ei];
        if (!e) continue;
        if (dist(n.x, n.y, e.x, e.y) <= e.radius + 8) {
          this.damageEnemy(e, n.damage, 'mid', n.x, n.y, 0);
          ei = Math.min(ei, this.enemies.length);
          hit = true;
          break;
        }
      }
      if (!hit && this.boss.active && dist(n.x, n.y, this.boss.x, this.boss.y) <= this.boss.radius + 8) {
        this.damageBoss(n.damage, 'mid', n.x, n.y);
        hit = true;
      }
      if (hit) {
        this.needles.splice(i, 1);
        if (this.phase !== 'PLAYING') break;
      }
      i = Math.min(i, this.needles.length);
    }
  }

  private updatePickups(): void {
    const p = this.player;
    const gear = this.getGearStats();
    const magnetRadius =
      TUNING.xpMagnetRadius * (1 + this.skillRank('stone_magnet') * 0.4 + gear.magnetPct);

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const orb = this.pickups[i];
      orb.lifeFrames -= 1;
      const preD = dist(orb.x, orb.y, p.x, p.y);
      if (preD < magnetRadius) {
        orb.vx = ((p.x - orb.x) / Math.max(1, preD)) * 360;
        orb.vy = ((p.y - orb.y) / Math.max(1, preD)) * 360;
      } else {
        orb.vx *= 0.9;
        orb.vy *= 0.9;
      }
      orb.x += orb.vx * FIXED_DT;
      orb.y += orb.vy * FIXED_DT;

      const d = dist(orb.x, orb.y, p.x, p.y);
      if (d < p.radius + 12) {
        this.pickups.splice(i, 1);
        this.audio.playXpPickup();
        const xpGain = Math.max(1, Math.round(orb.xp * (1 + this.metaLevel('lingmai') * 0.12)));
        const stoneBonus =
          1 +
          this.skillRank('stone_magnet') * 0.18 +
          this.metaLevel('jiyuan') * 0.15 +
          gear.yieldPct;
        if (orb.stones > 0) {
          this.stonesEarnedThisRun += Math.max(1, Math.round(orb.stones * stoneBonus));
        }
        p.xp += xpGain;
        let gainedLevels = 0;
        while (p.xp >= p.xpToNext) {
          p.xp -= p.xpToNext;
          p.level += 1;
          p.xpToNext = computeXpToNext(p.level);
          gainedLevels += 1;
        }
        if (gainedLevels > 0 && this.phase === 'PLAYING') {
          this.pendingLevelUps += gainedLevels;
          this.seenBankedSkillTip = true;
          this.audio.playLevelUp();
          this.vibrate('light');
          this.spawnFloatingText(
            p.x,
            p.y - 34,
            `悟道 +${gainedLevels}（波间选技 / 点击触发）`,
            '#ffd463',
            14,
          );
          this.checkTribulationTrigger();
        }
      } else if (orb.lifeFrames <= 0) {
        this.pickups.splice(i, 1);
      }
    }
  }

  private pickTribulationAltarSpot(): { x: number; y: number } {
    const candidate = this.pickEventSpot(true);
    const d = dist(candidate.x, candidate.y, this.player.x, this.player.y);
    if (d >= 220 && d <= 420) return candidate;

    const w = this.camera.worldWidth;
    const h = this.camera.worldHeight;
    const margin = WORLD_CONFIG.padding + TRIBULATION_CONFIG.altarRadius + 16;
    const towardCenter = Math.atan2(h / 2 - this.player.y, w / 2 - this.player.x);
    for (let i = 0; i < 8; i++) {
      const ang = towardCenter + (i === 0 ? 0 : (this.rand() - 0.5) * Math.PI * 1.4);
      const r = 250 + this.rand() * 140;
      const x = clamp(this.player.x + Math.cos(ang) * r, margin, w - margin);
      const y = clamp(this.player.y + Math.sin(ang) * r, margin, h - margin);
      const dd = dist(x, y, this.player.x, this.player.y);
      if (dd >= 220 && dd <= 420) return { x, y };
    }
    return candidate;
  }

  private checkTribulationTrigger(): void {
    if (this.phase !== 'PLAYING' || this.tribulation.active || this.isTribulationPendingAltar()) {
      return;
    }
    const nextLv = this.getNextEvolutionLevel();
    if (nextLv === null || this.player.level < nextLv) return;

    const targetStage = (this.player.evolutionStage + 1) as EvolutionStage;
    const spot = this.pickTribulationAltarSpot();
    const pityBonus = (this.tribulationPityByStage[targetStage] || 0) * TRIBULATION_CONFIG.failPityBonus;
    const baseSuccess = TRIBULATION_CONFIG.baseSuccessByStage[targetStage as 2 | 3 | 4];
    const successChance = clamp(
      baseSuccess +
        pityBonus +
        this.metaLevel('jiyuan') * 0.02 +
        this.getGearStats().tribulationBonus,
      TRIBULATION_CONFIG.minSuccessChance,
      0.98,
    );

    this.tribulation = {
      active: false,
      mode: 'altar_wait',
      targetStage,
      timerSec: 0,
      maxTimerSec: 0,
      strikeCooldownSec: 0,
      strikes: [],
      altarX: spot.x,
      altarY: spot.y,
      altarRadius: TRIBULATION_CONFIG.altarRadius,
      altarHoldSec: 0,
      inAltarSec: 0,
      successChance,
      pityBonus,
      retryCooldownSec: 0,
      goldenBurstsLanded: 0,
    };
    this.seenTribulationTip = true;
    this.audio.playLevelUp();
    this.spawnFloatingText(
      this.player.x,
      this.player.y - 44,
      '渡劫灵坛已现 · 循金箭入坛!',
      '#ffd463',
      15,
    );
  }

  private spawnTribulationStrike(): void {
    const t = this.tribulation;
    const useAltarCenter = t.altarX > 0 && this.rand() < 0.5;
    const cx = useAltarCenter ? t.altarX : this.player.x;
    const cy = useAltarCenter ? t.altarY : this.player.y;
    const ang = this.rand() * Math.PI * 2;
    const offset = 32 + this.rand() * 82;
    const pad = WORLD_CONFIG.padding + TRIBULATION_CONFIG.strikeRadius + 6;
    const sx = clamp(cx + Math.cos(ang) * offset, pad, this.camera.worldWidth - pad);
    const sy = clamp(cy + Math.sin(ang) * offset, pad, this.camera.worldHeight - pad);
    t.strikes.push({
      id: this.nextEntityId++,
      x: sx,
      y: sy,
      radius: TRIBULATION_CONFIG.strikeRadius,
      warnFrames: TRIBULATION_CONFIG.warnFrames,
      maxWarnFrames: TRIBULATION_CONFIG.warnFrames,
      flashFrames: 0,
    });
  }

  private updateTribulation(): void {
    const t = this.tribulation;

    if (t.mode === 'cooldown') {
      t.retryCooldownSec -= FIXED_DT;
      if (t.retryCooldownSec <= 0) {
        this.tribulation = this.createEmptyTribulation();
        this.checkTribulationTrigger();
      }
      return;
    }

    if (!t.active) {
      if (t.mode === 'altar_wait' && t.altarX > 0) {
        const inAltar = dist(this.player.x, this.player.y, t.altarX, t.altarY) <= t.altarRadius;
        if (inAltar) {
          t.altarHoldSec += FIXED_DT;
          if (t.altarHoldSec >= TRIBULATION_CONFIG.altarActivateSec) {
            const stageCfg = EVOLUTION_MAP[t.targetStage];
            t.mode = 'active';
            t.active = true;
            t.timerSec = TRIBULATION_CONFIG.durationSec;
            t.maxTimerSec = TRIBULATION_CONFIG.durationSec;
            t.strikeCooldownSec = 0.9;
            t.inAltarSec = 0;
            t.goldenBurstsLanded = 0;
            this.spawnTribulationStrike();
            this.audio.playTribulationStart();
            this.vibrate('medium');
            this.triggerShake(6, 'vertical');
            this.spawnFloatingText(
              this.player.x,
              this.player.y - 44,
              '⚡ 天劫降临 · 金圈稳固道心!',
              stageCfg.accentColor,
              16,
            );
          }
        } else {
          t.altarHoldSec = Math.max(0, t.altarHoldSec - FIXED_DT * 0.8);
        }
        return;
      }
      this.checkTribulationTrigger();
      return;
    }

    // Active tribulation countdown + altar steady-mind accumulation
    if (t.altarX > 0 && dist(this.player.x, this.player.y, t.altarX, t.altarY) <= t.altarRadius) {
      const prevBonus = Math.min(
        TRIBULATION_CONFIG.inAltarRateCap,
        t.inAltarSec * TRIBULATION_CONFIG.inAltarRatePerSec,
      );
      t.inAltarSec += FIXED_DT;
      const nextBonus = Math.min(
        TRIBULATION_CONFIG.inAltarRateCap,
        t.inAltarSec * TRIBULATION_CONFIG.inAltarRatePerSec,
      );
      const delta = nextBonus - prevBonus;
      if (delta > 0) {
        t.successChance = Math.min(1.0, t.successChance + delta);
      }
    }

    t.timerSec -= FIXED_DT;
    t.strikeCooldownSec -= FIXED_DT;
    if (
      t.strikeCooldownSec <= 0 &&
      t.strikes.length < TRIBULATION_CONFIG.maxActiveStrikes
    ) {
      t.strikeCooldownSec = TRIBULATION_CONFIG.strikeIntervalSec;
      this.spawnTribulationStrike();
    }

    for (let i = t.strikes.length - 1; i >= 0; i--) {
      const st = t.strikes[i];
      if (st.flashFrames > 0) {
        st.flashFrames -= 1;
        if (st.flashFrames <= 0) {
          t.strikes.splice(i, 1);
        }
        continue;
      }
      st.warnFrames -= 1;
      if (st.warnFrames <= 0) {
        st.flashFrames = TRIBULATION_CONFIG.flashFrames;
        this.audio.playTribulationBolt();
        this.triggerShake(5, 'vertical');
        this.spawnShockwave(st.x, st.y, st.radius, '#ffd463', 3, 14);
        if (dist(this.player.x, this.player.y, st.x, st.y) <= st.radius + this.player.radius * 0.5) {
          this.damagePlayer(st.x, st.y);
        }
      }
    }

    if (this.phase === 'PLAYING' && t.active && t.timerSec <= 0) {
      this.resolveTribulationRoll();
    }
  }

  private resolveTribulationRoll(): void {
    if (!this.tribulation.active) return;
    if (this.rand() < this.tribulation.successChance) {
      this.completeTribulation(false);
    } else {
      this.failTribulationRecoil();
    }
  }

  private failTribulationRecoil(): void {
    const t = this.tribulation;
    const p = this.player;
    const targetStage = t.targetStage;

    // Non-lethal雷劫反噬: consume 1 shield OR reduce HP keeping >= 1
    if (p.shield > 0) {
      p.shield -= 1;
    } else {
      p.hp = Math.max(1, p.hp - 1);
    }
    p.invulnFrames = Math.max(p.invulnFrames, 55);
    p.hurtFrames = 20;
    p.flashFrames = 6;

    const kx = t.altarX > 0 ? p.x - t.altarX : -1;
    const ky = t.altarY > 0 ? p.y - t.altarY : 1;
    const kd = Math.hypot(kx, ky) || 1;
    this.movePlayerBy((kx / kd) * 38, (ky / kd) * 38);

    this.triggerShake(10, 'horizontal');
    this.triggerScreenFlash('#ff4a3d', 5);
    this.audio.playPlayerHit();
    this.vibrate('heavy');

    this.tribulationPityByStage[targetStage] = (this.tribulationPityByStage[targetStage] || 0) + 1;
    this.ascensionBannerTitle = '渡劫失败 · 雷劫反噬！';
    this.ascensionBannerSub = '道心沉淀(下次+20%)';
    this.ascensionBannerTimer = 2.6;
    this.spawnFloatingText(
      p.x,
      p.y - 36,
      '渡劫失败 · 雷劫反噬！道心沉淀(下次+20%)',
      '#ff6e54',
      15,
    );

    t.mode = 'cooldown';
    t.active = false;
    t.retryCooldownSec = TRIBULATION_CONFIG.retryCooldownSec;
    t.strikes = [];
    t.timerSec = 0;
    t.altarHoldSec = 0;
    t.inAltarSec = 0;
    t.goldenBurstsLanded = 0;
  }

  completeTribulation(perfect: boolean): void {
    if (!this.tribulation.active) return;
    const targetStage = this.tribulation.targetStage;
    const stageCfg = EVOLUTION_MAP[targetStage];
    const p = this.player;

    this.tribulationPityByStage[targetStage] = 0;
    this.tribulation = this.createEmptyTribulation();
    p.evolutionStage = targetStage;
    p.radius = TUNING.playerRadius + stageCfg.hitboxRadiusBonus;
    if (targetStage > this.peakEvolutionStage) {
      this.peakEvolutionStage = targetStage;
    }

    this.audio.playAscension();
    this.spawnShockwave(p.x, p.y, perfect ? 240 : 165, stageCfg.accentColor, 5, 24);
    this.spawnShockwave(p.x, p.y, 130, '#ffffff', 3, 16);

    if (perfect) {
      this.tribulationsCleared += 1;
      this.bullets = [];
      this.score += 250 * targetStage;
      if (p.hp < p.maxHp) {
        p.hp += 1;
      } else {
        p.shield += 1;
      }
      p.invulnFrames = Math.max(p.invulnFrames, 65);
      this.hitStopFrames = Math.max(this.hitStopFrames, 12);
      this.triggerShake(13, 'horizontal');
      this.triggerScreenFlash('#ffd463', 4);
      this.vibrate('heavy');

      const clearDmg = this.computeBaseBlastDamage() * 1.1;
      for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
        const e = this.enemies[ei];
        if (!e) continue;
        if (dist(p.x, p.y, e.x, e.y) <= 240 + e.radius) {
          this.damageEnemy(e, clearDmg, 'golden', p.x, p.y, 0);
          ei = Math.min(ei, this.enemies.length);
        }
      }
      this.ascensionBannerTitle = `破劫化形 · ${stageCfg.name}`;
      this.ascensionBannerSub = `${stageCfg.perkSummary} (+气血/护盾)`;
    } else {
      this.bullets = this.bullets.filter((b) => dist(p.x, p.y, b.x, b.y) > 180);
      p.shield += 1;
      p.invulnFrames = Math.max(p.invulnFrames, 45);
      this.triggerScreenFlash(stageCfg.accentColor, 2);
      this.vibrate('medium');
      this.ascensionBannerTitle = `顺阶晋升 · ${stageCfg.name}`;
      this.ascensionBannerSub = stageCfg.perkSummary;
    }

    this.ascensionBannerTimer = perfect ? 2.8 : 2.3;
    this.spawnFloatingText(
      p.x,
      p.y - 36,
      this.ascensionBannerTitle,
      stageCfg.accentColor,
      17,
    );
  }

  openPendingSkillDraft(): boolean {
    if (this.phase !== 'PLAYING' || this.pendingLevelUps <= 0) return false;
    const p = this.player;
    p.charging = false;
    p.chargeRatio = 0;
    p.overchargeTimer = 0;
    this.chargeStartBuffer = 0;
    this.releaseBuffer = 0;

    while (this.pendingLevelUps > 0) {
      this.pendingLevelUps -= 1;
      const draft = this.rollDraftChoices([], false);
      if (draft.choices.length > 0) {
        this.audio.playLevelUp();
        this.vibrate('light');
        this.skillDraft = {
          choices: draft.choices,
          rerolled: false,
          fromLevel: Math.max(2, p.level - this.pendingLevelUps),
          guaranteedLabel: draft.guaranteedLabel,
        };
        this.phase = 'SKILL_DRAFT';
        return true;
      }
      // All skills maxed -> grant spirit stones instead!
      this.stonesEarnedThisRun += 12;
      this.spawnFloatingText(p.x, p.y - 26, '+12 灵石（万法圆满）', '#ffd463', 14);
    }

    if (this.pendingWaveAdvance) {
      this.pendingWaveAdvance = false;
      this.enterWave(this.waveNumber + 1);
    }
    return false;
  }

  private rollDraftChoices(
    exclude: SkillId[],
    isReroll: boolean,
  ): { choices: SkillId[]; guaranteedLabel: string | null } {
    const pityTriggered = !isReroll && this.draftsWithoutHighRarity >= 2;
    const guaranteedMinRarity: 'treasure' | null =
      isReroll || pityTriggered ? 'treasure' : null;
    const choices = rollWeightedSkillChoices({
      ranks: this.skillRanks,
      count: 3,
      exclude,
      playerLevel: this.player.level,
      waveNumber: this.waveNumber,
      jiyuanLevel: this.metaLevel('jiyuan'),
      guaranteedMinRarity,
      rand: () => this.rand(),
    });

    if (choices.length > 0) {
      const hasHighRarity = choices.some((id) => {
        const rarity = SKILL_MAP[id]?.rarity;
        return rarity === 'treasure' || rarity === 'immortal';
      });
      this.draftsWithoutHighRarity = hasHighRarity ? 0 : this.draftsWithoutHighRarity + 1;

      if (choices.some((id) => SKILL_MAP[id]?.rarity === 'immortal')) {
        this.audio.playLegendaryChime();
      }
    }

    const guaranteedLabel = isReroll
      ? '观影赐福 · 必含宝品及以上'
      : pityTriggered
        ? '福缘保底 · 必含宝品及以上'
        : null;
    return { choices, guaranteedLabel };
  }

  applySkillChoice(id: SkillId): void {
    const def = SKILL_DEFS.find((s) => s.id === id);
    if (!def) return;
    const prevTier = this.getSkillSynergies().tiers[def.synergy];
    const nextRank = Math.min(def.maxRank, (this.skillRanks[id] || 0) + 1);
    this.skillRanks[id] = nextRank;
    const nextTier = this.getSkillSynergies().tiers[def.synergy];
    if (id === 'golden_bell' && this.player.shield === 0) {
      this.player.shield = 1;
    }
    if (def.synergy === 'ward' && nextTier === 3 && prevTier < 3) {
      this.player.shield += 1;
    }
    this.skillDraft = null;
    this.phase = 'PLAYING';
    this.player.invulnFrames = Math.max(this.player.invulnFrames, 35);
    this.spawnFloatingText(this.player.x, this.player.y - 30, `习得「${def.name}」`, def.accent, 15);
    if (nextTier > prevTier) {
      const synDef = SYNERGY_MAP[def.synergy as SynergyId];
      this.spawnFloatingText(
        this.player.x,
        this.player.y - 48,
        `羁绊激活 · ${synDef.name}(${nextTier})`,
        synDef.color,
        14,
      );
    }

    if (this.pendingWaveAdvance) {
      if (this.pendingLevelUps > 0) {
        this.openPendingSkillDraft();
      } else {
        this.pendingWaveAdvance = false;
        this.enterWave(this.waveNumber + 1);
      }
    }
  }

  private damagePlayer(fromX: number, fromY: number): void {
    const p = this.player;
    if (p.invulnFrames > 0 || this.phase !== 'PLAYING') return;

    if (p.shield > 0) {
      p.shield -= 1;
      p.invulnFrames = 60;
      p.flashFrames = 5;
      p.hurtFrames = 10;
      this.audio.playBurstLight();
      this.vibrate('medium');
      this.triggerShake(7, 'vertical');
      this.spawnShockwave(p.x, p.y, 85, '#f5be49', 4, 16);
      this.spawnFloatingText(p.x, p.y - 26, '金钟护体!', '#f5be49', 15);
      return;
    }

    p.hp = Math.max(0, p.hp - 1);
    p.invulnFrames = TUNING.playerInvulnFrames;
    p.flashFrames = 6;
    p.hurtFrames = 22;
    p.charging = false;
    p.chargeRatio = 0;
    p.overchargeTimer = 0;
    p.squashX = 1.35;
    p.squashY = 0.72;

    const d = Math.max(1, dist(fromX, fromY, p.x, p.y));
    this.movePlayerBy(((p.x - fromX) / d) * 20, ((p.y - fromY) / d) * 20);

    this.hitStopFrames = TUNING.hitStopPlayerHit;
    this.triggerShake(TUNING.shakePlayerHit, 'horizontal');
    this.triggerScreenFlash('#ff4a3d', 4);
    this.audio.playPlayerHit();
    this.vibrate('heavy');

    if (p.hp <= 0) {
      this.spawnExplosion(p.x, p.y, '#ff5247', 1.5);
      if (!this.revivedThisRun) {
        this.phase = 'REVIVE_OFFER';
      } else {
        this.finalizeRun(false);
      }
    } else {
      // Clear tiny ring of nearby bullets so player isn't double-tapped unfairly
      const gear = this.getGearStats();
      if (gear.hitCounterBlast) {
        this.bullets = this.bullets.filter((b) => dist(p.x, p.y, b.x, b.y) > 135);
        this.spawnShockwave(p.x, p.y, 135, '#ffd463', 4, 16);
        this.spawnFloatingText(p.x, p.y - 30, '龙鳞反震!', '#ffd463', 14);
        const targets = this.enemies.filter((e) => dist(p.x, p.y, e.x, e.y) <= 135);
        for (const e of targets) {
          if (this.enemies.includes(e)) {
            this.damageEnemy(e, this.computeBaseBlastDamage() * 0.9, 'mid', p.x, p.y, 0);
          }
        }
      } else {
        this.bullets = this.bullets.filter((b) => dist(p.x, p.y, b.x, b.y) > 78);
      }
    }
  }

  performRevive(): void {
    this.revivedThisRun = true;
    this.hitStopFrames = 0;
    this.shakeTimer = 0;
    const p = this.player;
    p.hp = Math.max(2, Math.ceil(p.maxHp * 0.6));
    p.invulnFrames = 120; // 2s safe window (#116)
    p.hurtFrames = 0;
    p.flashFrames = 0;
    p.charging = false;
    p.chargeRatio = 0;
    this.bullets = [];
    this.groundHazards = [];
    this.afkAnchorX = p.x;
    this.afkAnchorY = p.y;
    this.afkIdleTimerSec = 0;
    this.afkHazardCooldownSec = 0;
    this.afkLockedActive = false;
    // Push back & clear minor enemies near player
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (dist(p.x, p.y, e.x, e.y) < 130) {
        this.enemies.splice(i, 1);
        this.spawnExplosion(e.x, e.y, '#ffd463', 0.9);
      }
    }
    this.phase = 'PLAYING';
    this.audio.playLevelUp();
    this.spawnShockwave(p.x, p.y, 175, '#ffd463', 5, 22);
    this.spawnFloatingText(p.x, p.y - 32, '灵魄重聚 · 再战!', '#ffd463', 16);
  }

  finalizeRun(victory: boolean): void {
    const gear = this.getGearStats();
    const biomeCfg = BIOME_MAP[this.activeBiome];
    const waveBonus = this.waveNumber * 5 + this.kills;
    const clearBonus = victory ? 40 : 0;
    const yieldMult =
      (1 +
        this.skillRank('stone_magnet') * 0.18 +
        this.metaLevel('jiyuan') * 0.15 +
        gear.yieldPct +
        this.getSelectedHero().stoneDropBonus) *
      biomeCfg.rewardMult;
    let totalStones = Math.max(
      4,
      Math.round((this.stonesEarnedThisRun + Math.floor(waveBonus * 0.35) + clearBonus) * yieldMult),
    );
    const totalIron = Math.max(
      2,
      Math.round((this.ironEarnedThisRun + Math.floor(this.kills * 0.12) + 2) * yieldMult),
    );
    let totalCrystal = Math.round(this.crystalEarnedThisRun * yieldMult);
    let totalCore = this.coreEarnedThisRun;

    const firstClear = this.saveManager.recordRun(
      this.score,
      this.waveNumber,
      victory && this.mode === 'chapter1',
      this.activeBiome,
    );
    const curIdx = BIOME_LIST.findIndex((b) => b.id === this.activeBiome);
    const nextBiomeId =
      victory && this.mode === 'chapter1' && curIdx >= 0 && curIdx + 1 < BIOME_LIST.length
        ? BIOME_LIST[curIdx + 1].id
        : null;
    if (nextBiomeId) {
      this.saveManager.getData().selectedBiome = nextBiomeId;
      this.saveManager.save();
    }
    if (firstClear) {
      totalStones += biomeCfg.firstClearBonus.stones;
      totalCrystal += biomeCfg.firstClearBonus.crystal;
      totalCore += biomeCfg.firstClearBonus.core;
    }

    this.saveManager.addSpiritStones(totalStones);
    this.saveManager.addMaterials({
      iron: totalIron,
      crystal: totalCrystal,
      core: totalCore,
    });
    this.saveManager.syncPowerRecord();

    this.runSummary = {
      victory,
      mode: this.mode,
      biomeId: this.activeBiome,
      nextBiomeId,
      firstClearBonusApplied: firstClear,
      peakStage: this.peakEvolutionStage,
      tribulationsCleared: this.tribulationsCleared,
      score: this.score,
      wave: this.waveNumber,
      kills: this.kills,
      maxChain: this.maxChain,
      goldenBursts: this.goldenBursts,
      stonesEarned: totalStones,
      ironEarned: totalIron,
      crystalEarned: totalCrystal,
      coreEarned: totalCore,
      doubled: false,
    };
    this.phase = 'RESULT';
  }

  // ---- Juice & FX Helpers ----

  private vibrate(tier: HapticTier): void {
    if (!this.saveManager.getData().hapticsEnabled) return;
    this.platform.vibrate(tier);
  }

  private triggerShake(mag: number, mode: 'vertical' | 'mixed' | 'horizontal'): void {
    if (mag >= this.shakeMag || this.shakeTimer <= 0) {
      this.shakeMag = mag;
      this.shakeMode = mode;
      this.shakeTimer = mode === 'horizontal' ? 14 : mode === 'mixed' ? 10 : 7;
    }
  }

  private triggerScreenFlash(color: string, frames: number): void {
    this.screenFlashColor = color;
    this.screenFlashFrames = Math.max(this.screenFlashFrames, frames);
  }

  private spawnShockwave(
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    lineWidth: number,
    maxLife: number,
    style: ShockwaveFx['style'] = 'ring',
    stage?: EvolutionStage,
  ): void {
    if (this.shockwaves.length >= 24) {
      this.shockwaves.shift();
    }
    this.shockwaves.push({
      x,
      y,
      radius: Math.min(20, maxRadius * 0.25),
      maxRadius,
      life: maxLife,
      maxLife,
      color,
      lineWidth,
      style,
      rotation: this.rand() * Math.PI * 2,
      stage,
    });
  }

  private spawnSlashBurst(
    x: number,
    y: number,
    radius: number,
    count: number,
    color: string,
    width: number,
  ): void {
    for (let i = 0; i < count; i++) {
      if (this.slashBeams.length >= 48) {
        this.slashBeams.shift();
      }
      const angle = (i / Math.max(1, count)) * Math.PI * 2 + (this.rand() - 0.5) * 0.22;
      this.slashBeams.push({
        x,
        y,
        angle,
        length: radius * (0.85 + this.rand() * 0.35),
        width,
        life: 13,
        maxLife: 13,
        color,
      });
    }
  }

  private spawnChainArc(x1: number, y1: number, x2: number, y2: number, color: string): void {
    if (this.chainArcs.length >= 24) {
      this.chainArcs.shift();
    }
    this.chainArcs.push({
      x1,
      y1,
      x2,
      y2,
      seed: this.rand() * 1000,
      life: 12,
      maxLife: 12,
      color,
    });
  }

  private spawnHeavenStrike(x: number, y: number, width: number, color: string): void {
    if (this.heavenStrikes.length >= 8) {
      this.heavenStrikes.shift();
    }
    this.heavenStrikes.push({
      x,
      y,
      width,
      life: 18,
      maxLife: 18,
      color,
    });
  }

  private spawnHitMark(x: number, y: number, angle: number, color: string, size: number): void {
    if (this.hitMarks.length >= 28) {
      this.hitMarks.shift();
    }
    this.hitMarks.push({
      x,
      y,
      angle,
      size,
      life: 8,
      maxLife: 8,
      color,
    });
  }

  private spawnSpark(
    x: number,
    y: number,
    color: string,
    count: number,
    kind: ParticleFx['kind'] = 'streak',
  ): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= 160) break;
      const a = this.rand() * Math.PI * 2;
      const spd = 70 + this.rand() * 140;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.5 + this.rand() * 2.5,
        life: 14,
        maxLife: 14,
        color,
        stage: 'spark',
        kind,
      });
    }
  }

  private spawnTalismanScraps(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= 160) break;
      const a = this.rand() * Math.PI * 2;
      const spd = 65 + this.rand() * 135;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        size: 4 + this.rand() * 2.4,
        life: 24,
        maxLife: 24,
        color: i % 2 === 0 ? '#ffd463' : '#e05347',
        stage: 'spark',
        kind: 'talisman',
        rot: this.rand() * Math.PI * 2,
      });
    }
  }

  private spawnExplosion(x: number, y: number, color: string, scale: number): void {
    // 3-stage Sakurai explosion (#056): flash wave -> sparks -> ink smoke
    this.spawnShockwave(x, y, 36 * scale, '#fff7dc', 3.5, 10);
    this.spawnShockwave(x, y, 48 * scale, color, 2.5, 16);
    this.spawnSpark(x, y, color, Math.round(7 * scale));

    const smokeCount = Math.round(5 * scale);
    for (let i = 0; i < smokeCount; i++) {
      if (this.particles.length >= 160) break;
      const a = this.rand() * Math.PI * 2;
      const spd = 24 + this.rand() * 55;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 12,
        size: (6 + this.rand() * 6) * scale,
        life: 24,
        maxLife: 24,
        color: '#1b1b20',
        stage: 'smoke',
      });
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, size: number): void {
    if (this.floatingTexts.length > 24) this.floatingTexts.shift();
    this.floatingTexts.push({
      x,
      y,
      vy: -38,
      text,
      color,
      size,
      life: 44,
      maxLife: 44,
    });
  }

  private updateFxAndShake(): void {
    if (this.screenFlashFrames > 0) this.screenFlashFrames -= 1;
    if (this.tutorialPraiseTimer > 0) {
      this.tutorialPraiseTimer = Math.max(0, this.tutorialPraiseTimer - FIXED_DT);
      if (this.tutorialPraiseTimer === 0) {
        this.tutorialPraiseText = '';
      }
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer -= 1;
      const decay = this.shakeTimer / 14;
      const mag = this.shakeMag * decay;
      const sign = this.shakeTimer % 2 === 0 ? 1 : -1;
      if (this.shakeMode === 'vertical') {
        this.shakeX = 0;
        this.shakeY = sign * mag;
      } else if (this.shakeMode === 'mixed') {
        this.shakeX = (this.rand() - 0.5) * mag * 0.9;
        this.shakeY = sign * mag;
      } else {
        this.shakeX = sign * mag;
        this.shakeY = (this.rand() - 0.5) * mag * 0.6;
      }
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life -= 1;
      const progress = 1 - s.life / s.maxLife;
      s.radius = s.maxRadius * (0.25 + 0.75 * (1 - Math.pow(1 - progress, 2)));
      if (s.style === 'bagua') {
        s.rotation = (s.rotation ?? 0) + 0.055;
      } else if (s.style === 'golden_nova') {
        s.rotation = (s.rotation ?? 0) - 0.04;
      }
      if (s.life <= 0) this.shockwaves.splice(i, 1);
    }

    for (let i = this.slashBeams.length - 1; i >= 0; i--) {
      this.slashBeams[i].life -= 1;
      if (this.slashBeams[i].life <= 0) this.slashBeams.splice(i, 1);
    }

    for (let i = this.chainArcs.length - 1; i >= 0; i--) {
      this.chainArcs[i].life -= 1;
      if (this.chainArcs[i].life <= 0) this.chainArcs.splice(i, 1);
    }

    for (let i = this.heavenStrikes.length - 1; i >= 0; i--) {
      this.heavenStrikes[i].life -= 1;
      if (this.heavenStrikes[i].life <= 0) this.heavenStrikes.splice(i, 1);
    }

    for (let i = this.hitMarks.length - 1; i >= 0; i--) {
      this.hitMarks[i].life -= 1;
      if (this.hitMarks[i].life <= 0) this.hitMarks.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * FIXED_DT;
      pt.y += pt.vy * FIXED_DT;
      pt.vx *= 0.92;
      pt.vy *= 0.92;
      if (pt.kind === 'talisman') {
        pt.rot = (pt.rot ?? 0) + 0.24;
      }
      pt.life -= 1;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy * FIXED_DT;
      ft.vy *= 0.94;
      ft.life -= 1;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }
}
