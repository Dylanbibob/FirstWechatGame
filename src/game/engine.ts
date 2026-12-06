import {
  ARTIFACT_MAP,
  computePowerBreakdown,
  type ArtifactSlot,
  type FurnaceTierId,
} from '../config/artifacts';
import { AWAKENING_TUNING, getNewlyUnlockedAwakenings, type AwakeningId } from '../config/awakenings';
import { BIOME_LIST, BIOME_MAP, WORLD_CONFIG, type BiomeId } from '../config/biomes';
import { WECHAT_COMPLIANCE } from '../config/compliance';
import {
  DAILY_FIRST_CLEAR_BONUS,
  evaluateRunFeats,
  getDailyDecree,
  getLocalDateKey,
  getNeutralDailyModifiers,
  type DailyDecreeDef,
  type DailyDecreeModifiers,
} from '../config/dailyAndFeats';
import {
  SHRINE_ABSORB_SEC,
  SHRINE_DECLINE_STONES,
  SHRINE_PACT_MAP,
  SHRINE_RADIUS,
  applyNonLethalHpCost,
  computeShrineModifiers,
  rollShrineChoices,
  shouldSpawnShrineForWave,
  type ShrineModifiers,
  type ShrinePactId,
} from '../config/shrines';
import {
  BOSS_MAP,
  computeBossEncounterStats,
  getBossDefForEncounter,
} from '../config/bosses';
import {
  ANTI_LULL_COOLDOWN_SEC,
  WAVE_INTRO_GRACE_SEC,
  buildEndlessWave,
  computeWavePacing,
  getChapterWaves,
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
import {
  META_UPGRADES,
  getJiyuanStoneBonus,
  getJulingChargeBonus,
  getLingmaiXpBonus,
  getMetaUpgradeCost,
  getQihaiHpBonus,
  getQihaiVitalBlastBonus,
  getShenfaMoveBonus,
  getZhenweiBlastBonus,
  getZhenweiChainFlatBonus,
  type MetaUpgradeId,
} from '../config/metaUpgrades';
import {
  BOSS_CONFIG,
  ENABLE_GLOBAL_LEADERBOARD,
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
  getSkillRarityWeights,
  rollWeightedSkillChoices,
  type SkillDef,
  type SkillId,
  type SkillRarity,
  type SkillSynergySummary,
  type SynergyId,
} from '../config/skills';
import { BgmManager, type BgmMode } from '../audio/BgmManager';
import type { SynthAudio } from '../audio/SynthAudio';
import type {
  AdPlacement,
  FriendRankAuthStatus,
  GlobalLeaderboardSnapshot,
  HapticTier,
  LeaderboardScope,
  PlatformAdapter,
  ViewportMetrics,
} from '../platform/types';
import {
  computeDamageToBoss,
  createBossEncounterRuntime,
  damageBossTotem,
  stepBossAi,
  type BossEncounterRuntime,
} from './bossAi';
import {
  COMBAT_FEEL_CONFIG,
  FEVER_GAINS,
  addFever,
  computeBurstHitStop,
  computeChainPopImpact,
  computeFeverRecoveryFrames,
  consumeChargeCarryover,
  consumeCycleGraze,
  createCombatFeelState,
  evaluateBulletGraze,
  evaluateDashGraze,
  evaluateJustParry,
  getCombatFeelMultipliers,
  isCloseParryBullet,
  nextCascadeIndex,
  onFeverKill,
  onFeverPlayerHit,
  resetCascadeKills,
  resetCombatFeel,
  shouldSnapDragLiftRelease,
  stepCombatFeel,
  type CombatFeelState,
  type GrazeEventResult,
} from './combatFeel';
import {
  ELITE_AFFIX_META,
  ELITE_STAT_CONFIG,
  KEG_EXPLOSION_CONFIG,
  TREASURE_IMP_REWARD,
  createEncounterState,
  getEndlessBiomeWeights,
  resetWaveEncounterState,
  stepWaveEncounters,
  type EncounterSpawnSpec,
  type EncounterState,
} from './encounterDirector';
import {
  createDamagePopPool,
  createStreakBannerState,
  recordStreakKill,
  resetDamagePopPool,
  resetStreakBannerState,
  spawnDamagePop,
  stepDamagePopPool,
  stepStreakBanner,
  stepTrailingValue,
  stepZoomPunch,
  triggerCalloutBanner,
  type DamagePopPool,
  type StreakBannerState,
} from './juiceRenderer';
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
  isAnvilInFrenzy,
  startAnvilSession,
  tickAnvilFrenzy,
  toggleAnvilCharmProtection,
  unlockOrToggleForgeRelic,
} from './forgeSession';
import {
  createHeroCombatState,
  onHeroBurst,
  onHeroMoveStep,
  resolveHeroChargeGeometry,
  tickHeroCombatEffects,
  type HeroCombatState,
} from './heroCombat';
import type { SaveManager } from './storage';
import { computeLeaderboardCardRect } from './uiPrimitives';
import {
  bulletHitsTerrain,
  checkBossChargeHitProp,
  checkDashBonkTerrain,
  ensureSafePropLayout,
  findResonantCauldrons,
  isShelteredByProp,
  resolveCircleTerrainCollision,
  resolvePropCollider,
} from './terrain';
import {
  createTribulationTrial,
  damageHeartDemon,
  recordTribulationPlayerHit,
  tickTribulationTrial,
  type TribulationCompletionReward,
  type TribulationTrialState,
} from './tribulation';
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
  GroundHazard,
  HeavenStrikeFx,
  HitMarkFx,
  HomingNeedle,
  ParticleFx,
  PendingChainBlast,
  PendingEchoBurst,
  PickupOrb,
  PlayerState,
  Rect,
  RunSummary,
  ShockwaveFx,
  ShrineDraftState,
  SkillDraftState,
  SlashBeamFx,
  TitleSealState,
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
  readonly bgm: BgmManager;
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
  playerInShrine = false;
  springSurgeTimerSec = 0;
  private springRespawnCooldown = 0;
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
  private afkWarnedThisStay = false;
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
  bossRuntime: BossEncounterRuntime | null = null;
  heroCombat: HeroCombatState;
  resonantCauldronPulses: Array<{
    x: number;
    y: number;
    radius: number;
    life: number;
    maxLife: number;
  }> = [];
  private heroEnemySpeedMults: Record<number, number> = {};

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
  shrineDraft: ShrineDraftState | null = null;
  skillRanks: Partial<Record<SkillId, number>> = {};
  activeAwakenings = new Set<AwakeningId>();
  activeShrinePacts: ShrinePactId[] = [];
  private cachedShrineMods: ShrineModifiers = computeShrineModifiers([]);
  dailyDecreeActive = false;
  private cachedDailyMods: DailyDecreeModifiers = getNeutralDailyModifiers();
  private bonusTreasureDrafts = 0;
  combatFeel: CombatFeelState = createCombatFeelState();
  encounterState: EncounterState = createEncounterState();
  rushWarningDirAngle: number | null = null;
  private eliteSwiftBoostSec = 0;
  private strideChargeAddedThisCycle = 0;
  private myriadRefundThisCycle = 0;
  private lastMoveDirX = 0;
  private lastMoveDirY = -1;
  private maxErasedSingleBurst = 0;
  private tribulationPerfectThisRun = false;
  private treasureImpKilledThisRun = false;
  private kegsDetonatedThisRun = 0;
  private bossHitTakenThisRun = false;
  private bossFoughtThisRun = false;
  damagePops: DamagePopPool = createDamagePopPool();
  streakBanner: StreakBannerState = createStreakBannerState();
  zoomPunchOffset = 0;
  sweetLockFlashFrames = 0;
  hitStopMaxFrames = 0;
  bossTrailHpRatio = 1;
  shakeDuration = 14;
  private draggedFromButton = false;
  pendingLevelUps = 0;
  pendingWaveAdvance = false;
  tribulation!: TribulationTrialState;
  peakEvolutionStage: EvolutionStage = 1;
  tribulationsCleared = 0;
  overflowHpPips = 0;
  bossIntroFrames = 0;
  private underdogRun = false;
  ascensionBannerTimer = 0;
  ascensionBannerTitle = '';
  ascensionBannerSub = '';

  // 4-Beat Tutorial + ? Guide Modal state
  guideModalOpen = false;
  heroModalOpen = false;
  previewHeroId: HeroId | null = null;
  heroBurstCount = 0;
  heroOrbitAngle = 0;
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
  leaderboardScope: LeaderboardScope = 'friends';
  leaderboardTab: 'power' | 'score' = 'power';
  leaderboardAuthStatus: FriendRankAuthStatus = 'unknown';
  globalLeaderboardSnapshot: GlobalLeaderboardSnapshot | null = null;

  // Fullscreen Anvil Stage simulation state
  anvilSession: AnvilSessionState | null = null;
  anvilOddsDetailOpen = false;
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
  toastNoticeText: string | null = null;
  toastNoticeTimer = 0;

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

  constructor(
    platform: PlatformAdapter,
    audio: SynthAudio,
    saveManager: SaveManager,
    bgm?: BgmManager,
  ) {
    this.platform = platform;
    this.audio = audio;
    this.saveManager = saveManager;
    this.bgm = bgm ?? new BgmManager(platform, audio, saveManager.getData().muted);
    this.viewport = platform.getViewport();
    this.rngSeed = (Date.now() ^ 0x5deece66d) >>> 0 || 1234567;
    this.boss = this.createEmptyBoss();
    this.heroCombat = createHeroCombatState(this.getSelectedHero().id);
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

  private createEmptyTribulation(): TribulationTrialState {
    return createTribulationTrial({
      targetStage: 2,
      heroId: this.getSelectedHero().id,
      currentStage: 1,
      wave: this.waveNumber || 1,
      altarX: 0,
      altarY: 0,
      worldWidth: this.camera.worldWidth || WORLD_CONFIG.width,
      worldHeight: this.camera.worldHeight || WORLD_CONFIG.height,
      worldPadding: WORLD_CONFIG.padding,
      tribulationBonus: this.getGearStats().tribulationBonus,
    });
  }

  private showEngineToast(msg: string, durationSec = 2.6): void {
    this.toastNoticeText = msg;
    this.toastNoticeTimer = durationSec;
  }

  private handleNewlyUnlockedHeroes(unlockedIds: HeroId[]): void {
    if (unlockedIds.length === 0) return;
    for (const id of unlockedIds) {
      const def = HERO_MAP[id];
      if (!def) continue;
      this.showEngineToast(`解锁新角色：${def.name}！`, 3.0);
      if (this.phase === 'PLAYING' && this.player) {
        this.spawnFloatingText(
          this.player.x,
          this.player.y - 54,
          `解锁角色「${def.name}」!`,
          def.primaryColor,
          16,
        );
      }
    }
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
    const base = getStageUnlockLevels(totalPower)[nextStage];
    const delta = this.getDailyModifiers().tribulationLevelDelta;
    return delta !== 0 ? Math.max(2, base + delta) : base;
  }

  getDailyDecreeDef(): DailyDecreeDef {
    return getDailyDecree(getLocalDateKey());
  }

  getDailyModifiers(): DailyDecreeModifiers {
    return this.dailyDecreeActive ? this.cachedDailyMods : getNeutralDailyModifiers();
  }

  getEffectiveWaveShieldCap(): number {
    return Math.max(0, TUNING.maxWaveShield + this.cachedShrineMods.waveShieldCapDelta);
  }

  private getEffectiveWaveDuration(def: WaveDefinition): number {
    if (def.isBossWave) return def.durationSec;
    const mult = this.getDailyModifiers().waveDurationMult;
    return mult === 1 ? def.durationSec : Math.max(8, Math.round(def.durationSec * mult));
  }

  getWavePacing(): WavePacingSnapshot {
    const def = this.getCurrentWaveDef();
    const effDur = this.getEffectiveWaveDuration(def);
    const progress = def.isBossWave ? 1 : clamp(1 - this.waveTimer / Math.max(1, effDur), 0, 1);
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
    const rawMaxHp =
      TUNING.playerBaseMaxHp + getQihaiHpBonus(this.metaLevel('qihai')) + gear.hpBonus + hero.hpBonus;
    this.overflowHpPips = Math.max(0, rawMaxHp - hpCap);
    const maxHp = Math.max(3, Math.min(hpCap, rawMaxHp));
    return {
      x: this.camera.worldWidth / 2,
      y: this.camera.worldHeight * 0.64,
      vx: 0,
      vy: 0,
      radius: TUNING.playerRadius + stageCfg.hitboxRadiusBonus,
      hp: maxHp,
      maxHp,
      shield: Math.min(TUNING.maxWaveShield, hero.shieldBonus),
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
    this.peakEvolutionStage = titleStage;
    this.tribulationsCleared = 0;
    this.underdogRun = false;
    this.ascensionBannerTimer = 0;
    this.ascensionBannerTitle = '';
    this.ascensionBannerSub = '';
    this.tutorialPraiseText = '';
    this.tutorialPraiseTimer = 0;
    this.seenBankedSkillTip = false;
    this.seenTribulationTip = false;
    this.heroCombat = createHeroCombatState(this.getSelectedHero().id);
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
    this.heroBurstCount = 0;
    this.heroOrbitAngle = 0;
    this.orbitTileHitCooldown.clear();
    this.heroEnemySpeedMults = {};
    this.resonantCauldronPulses = [];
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
    this.afkWarnedThisStay = false;
    this.springSurgeTimerSec = 0;
    this.springRespawnCooldown = 0;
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
    this.bossRuntime = null;
    this.bossIntroFrames = 0;
    this.underdogRun = false;
    resetCombatFeel(this.combatFeel);
    resetDamagePopPool(this.damagePops);
    resetStreakBannerState(this.streakBanner);
    this.zoomPunchOffset = 0;
    this.sweetLockFlashFrames = 0;
    this.hitStopMaxFrames = 0;
    this.bossTrailHpRatio = 1;
    this.rushWarningDirAngle = null;
    this.playerInShrine = false;
    this.shrineDraft = null;
    this.eliteSwiftBoostSec = 0;
    this.strideChargeAddedThisCycle = 0;
    this.myriadRefundThisCycle = 0;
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
    const rawProps: WorldProp[] = [];
    const w = this.camera.worldWidth;
    const h = this.camera.worldHeight;
    const cx = w / 2;
    const cy = h / 2;
    const margin = WORLD_CONFIG.padding + 72;
    let attempts = 0;

    while (rawProps.length < 16 && attempts < 140) {
      attempts += 1;
      const x = margin + this.rand() * (w - margin * 2);
      const y = margin + this.rand() * (h - margin * 2);
      // Keep central Bagua altar spacious & unobstructed
      if (dist(x, y, cx, cy) < 175) continue;
      let tooClose = false;
      for (const existing of rawProps) {
        if (dist(x, y, existing.x, existing.y) < 180) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
      const variant = (rawProps.length % 2) as 0 | 1;
      const size = 56 + Math.floor(this.rand() * 14);
      const prop: WorldProp = {
        id: this.nextEntityId++,
        biomeId: this.activeBiome,
        variant,
        x,
        y,
        size,
      };
      const col = resolvePropCollider(prop);
      prop.solid = col.solid;
      prop.colliderRadius = col.colliderRadius;
      prop.role = col.role;
      rawProps.push(prop);
    }

    this.worldProps = ensureSafePropLayout(rawProps, w, h);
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

  private spawnWorldEvent(kind: 'spring' | 'ore' | 'shrine', nearCenter = false): void {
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
        absorbSec: 0,
        maxAbsorbSec: TUNING.springAbsorbDurationSec,
      });
    } else if (kind === 'shrine') {
      this.worldEvents.push({
        id: this.nextEntityId++,
        kind: 'shrine',
        x: pos.x,
        y: pos.y,
        radius: SHRINE_RADIUS,
        hp: 1,
        maxHp: 1,
        lifeSec: 45,
        maxLifeSec: 45,
        hitFlashFrames: 0,
        absorbSec: 0,
        maxAbsorbSec: SHRINE_ABSORB_SEC,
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
    this.playerInShrine = false;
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
        if (dist(this.player.x, this.player.y, ev.x, ev.y) <= ev.radius + this.player.radius) {
          this.playerInSpring = true;
          const nextAbsorb = (ev.absorbSec ?? 0) + FIXED_DT;
          const absorbCap = ev.maxAbsorbSec ?? TUNING.springAbsorbDurationSec;
          ev.absorbSec = nextAbsorb;
          if (nextAbsorb >= absorbCap) {
            this.worldEvents.splice(i, 1);
            this.playerInSpring = false;
            this.springSurgeTimerSec = TUNING.springSurgeDurationSec;
            this.springRespawnCooldown = TUNING.springRespawnCooldownSec;
            this.dragonComboStacks = TUNING.dragonComboMaxStacks;
            this.dragonComboIdleGrace = TUNING.dragonComboIdleGraceSec;
            this.dragonComboDecayTimer = 0;
            this.qiVeinBurstCount = 0;
            this.qiVeinTier = 0;
            this.qiVeinDepleted = false;
            this.afkIdleTimerSec = 0;
            this.afkLockedActive = false;
            this.afkWarnedThisStay = false;
            this.audio.playLevelUp();
            this.vibrate('light');
            this.spawnShockwave(ev.x, ev.y, ev.radius * 1.45, '#6ce6c1', 4, 24, 'heal');
            this.spawnFloatingText(
              this.player.x,
              this.player.y - 40,
              '汲泉化灵 · 6秒随身聚气+35%!',
              '#6ce6c1',
              15,
            );
            continue;
          }
        }
        hasSpring = true;
      } else if (ev.kind === 'shrine') {
        if (dist(this.player.x, this.player.y, ev.x, ev.y) <= ev.radius + this.player.radius) {
          this.playerInShrine = true;
          const nextAbsorb = (ev.absorbSec ?? 0) + FIXED_DT;
          const absorbCap = ev.maxAbsorbSec ?? SHRINE_ABSORB_SEC;
          ev.absorbSec = nextAbsorb;
          if (nextAbsorb >= absorbCap) {
            this.worldEvents.splice(i, 1);
            this.playerInShrine = false;
            this.afkIdleTimerSec = 0;
            this.afkLockedActive = false;
            this.afkWarnedThisStay = false;
            this.player.charging = false;
            this.player.chargeRatio = 0;
            this.player.overchargeTimer = 0;
            this.chargeStartBuffer = 0;
            this.releaseBuffer = 0;
            const rolled = rollShrineChoices(this.activeShrinePacts, () => this.rand());
            this.shrineDraft = { choices: rolled.map((c) => c.id) };
            this.phase = 'SHRINE_DRAFT';
            this.audio.playLevelUp();
            this.vibrate('medium');
            this.spawnShockwave(ev.x, ev.y, ev.radius * 1.4, '#d99bff', 4, 22, 'bagua');
            return;
          }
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
      this.springRespawnCooldown -= FIXED_DT;
      if (this.springRespawnCooldown <= 0) {
        this.springRespawnCooldown = TUNING.springRespawnCooldownSec;
        this.spawnWorldEvent('spring', false);
      }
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
    this.heroCombat = createHeroCombatState(this.getSelectedHero().id);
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
    this.activeAwakenings.clear();
    this.activeShrinePacts = [];
    this.cachedShrineMods = computeShrineModifiers([]);
    this.cachedDailyMods = this.dailyDecreeActive
      ? this.getDailyDecreeDef().mods
      : getNeutralDailyModifiers();
    this.bonusTreasureDrafts = 0;
    this.maxErasedSingleBurst = 0;
    this.tribulationPerfectThisRun = false;
    this.treasureImpKilledThisRun = false;
    this.kegsDetonatedThisRun = 0;
    this.bossHitTakenThisRun = false;
    this.bossFoughtThisRun = false;
    this.skillDraft = null;
    this.shrineDraft = null;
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

    if (this.dailyDecreeActive) {
      const dm = this.cachedDailyMods;
      if (dm.maxHpDelta !== 0) {
        const nextMax = Math.max(dm.minMaxHp, this.player.maxHp + dm.maxHpDelta);
        this.player.maxHp = nextMax;
        this.player.hp = Math.min(this.player.hp, nextMax);
      }
      if (dm.startingSkill && SKILL_MAP[dm.startingSkill]) {
        const sDef = SKILL_MAP[dm.startingSkill];
        this.skillRanks[sDef.id] = Math.min(sDef.maxRank, (this.skillRanks[sDef.id] ?? 0) + 1);
        this.checkNewAwakenings();
        this.spawnFloatingText(this.player.x, this.player.y - 52, `天象赐法：${sDef.name}`, '#f2c864', 14);
      }
      if (dm.startingTreasureDrafts > 0) {
        this.pendingLevelUps += dm.startingTreasureDrafts;
        this.bonusTreasureDrafts += dm.startingTreasureDrafts;
      }
      if (dm.startWithShrine) {
        this.spawnWorldEvent('shrine', true);
      }
    }

    const biomeCfg = BIOME_MAP[this.activeBiome];
    const totalPower = computePowerBreakdown(this.saveManager.getData()).totalPower;
    this.underdogRun =
      this.mode === 'chapter1' &&
      biomeCfg.recommendPower > 0 &&
      totalPower < biomeCfg.recommendPower;

    this.phase = 'PLAYING';
    this.enterWave(1);
    if (this.underdogRun) {
      this.spawnFloatingText(
        this.player.x,
        this.player.y - 54,
        '越阶挑战 · 首通额外+25%灵石',
        '#ffae52',
        15,
      );
    }
  }

  private getCurrentWaveDef(): WaveDefinition {
    if (this.mode === 'chapter1') {
      const waves = getChapterWaves(this.activeBiome);
      return waves[Math.min(waves.length - 1, this.waveNumber - 1)];
    }
    return buildEndlessWave(this.waveNumber);
  }

  private enterWave(waveNum: number): void {
    this.pendingWaveAdvance = false;
    this.waveNumber = waveNum;
    const def = this.getCurrentWaveDef();
    const biomeCfg = BIOME_MAP[this.activeBiome];
    this.waveTimer = this.getEffectiveWaveDuration(def);
    this.spawnCooldown = def.isBossWave ? 2.5 : WAVE_INTRO_GRACE_SEC;
    this.waveBannerText = `${biomeCfg.shortName} · ${def.title}`;
    this.waveBannerTimer = 2.4;
    resetWaveEncounterState(this.encounterState, waveNum, this.activeBiome, this.mode, () => this.rand());
    this.rushWarningDirAngle = null;

    if (waveNum > 1 && def.isBossWave) {
      for (const mob of this.enemies) {
        if (!mob) continue;
        const cfg = ENEMY_ARCHETYPES[mob.archetype];
        this.spawnExplosion(mob.x, mob.y, cfg.accent, 0.75);
        if (this.pickups.length < 45) {
          this.pickups.push({
            x: mob.x,
            y: mob.y,
            vx: (this.rand() - 0.5) * 35,
            vy: (this.rand() - 0.5) * 35,
            xp: 2,
            stones: 0,
            lifeFrames: 600,
          });
        } else if (this.pickups[0]) {
          this.pickups[0].xp += 2;
        }
      }
      this.enemies = [];
      this.bullets = [];
      this.pendingChains = [];
    }

    if (def.twistSpringSurge) {
      let springCount = this.worldEvents.filter((ev) => ev.kind === 'spring').length;
      while (springCount < 2) {
        this.spawnWorldEvent('spring', true);
        springCount += 1;
      }
    }

    // 护体金钟 + 法袍自带波次护盾刷新 + 护道3件羁绊 + 溢出气血保底护盾 (上限 TUNING.maxWaveShield)
    const bellRank = this.skillRank('golden_bell');
    const gearShield = this.getGearStats().waveShield;
    const heroShield = this.getSelectedHero().shieldBonus;
    const syShield = this.getSkillSynergies().waveShieldBonus;
    const overflowShield = Math.min(1, this.overflowHpPips);
    const shieldCap = this.getEffectiveWaveShieldCap();
    const waveShieldTotal = Math.min(
      shieldCap,
      (bellRank > 0 ? (bellRank >= 3 ? 2 : 1) : 0) +
        gearShield +
        heroShield +
        syShield +
        overflowShield,
    );
    if (this.player.shield > shieldCap) {
      this.player.shield = shieldCap;
    }
    if (waveShieldTotal > 0) {
      this.player.shield = Math.max(this.player.shield, waveShieldTotal);
    }

    if (def.isBossWave && this.isLowHpReliefActive() && this.player.shield === 0) {
      this.player.shield = 1;
      this.spawnFloatingText(
        this.player.x,
        this.player.y - 48,
        '绝境护体 · 金钟+1!',
        '#f5be49',
        15,
      );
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
      if (this.tribulation.mode === 'altar_wait' && this.tribulation.altarX > 0) {
        this.tribulation = this.createEmptyTribulation();
      }
      this.bossIntroFrames = 120;
      this.spawnBoss(this.mode === 'endless' ? 1 + (waveNum - 5) * 0.24 : 1);
      this.audio.playBossWarning();
      this.triggerShake(9, 'horizontal');
    } else {
      const openingCount = def.openingCount ?? Math.min(2, def.batchSize);
      if (openingCount > 0) {
        this.spawnEnemyBatch(openingCount);
      }
      if (
        shouldSpawnShrineForWave(waveNum, this.mode) &&
        this.spawnCooldown <= 10 &&
        !this.worldEvents.some((ev) => ev.kind === 'shrine')
      ) {
        this.spawnWorldEvent('shrine', true);
      }
    }
  }

  private spawnBoss(scaleWave: number): void {
    const def = getBossDefForEncounter(this.activeBiome, this.waveNumber, this.mode);
    const stats = computeBossEncounterStats(def, this.activeBiome, scaleWave);
    const bossHpMult = this.getDailyModifiers().bossHpMult;
    const bossMaxHp = bossHpMult === 1 ? stats.maxHp : Math.round(stats.maxHp * bossHpMult);
    const pad = WORLD_CONFIG.padding + def.radius + 24;
    const bx = clamp(this.player.x, pad, this.camera.worldWidth - pad);
    const by = clamp(this.player.y - 210, pad, this.camera.worldHeight - pad);
    this.boss = {
      active: true,
      bossId: def.id,
      x: bx,
      y: by,
      targetX: bx,
      targetY: by,
      radius: def.radius,
      hp: bossMaxHp,
      maxHp: bossMaxHp,
      stagger: 0,
      maxStagger: stats.maxStagger,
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
    this.bossRuntime = createBossEncounterRuntime(
      def.id,
      this.boss,
      this.camera.worldWidth,
      this.camera.worldHeight,
    );
    this.bossTrailHpRatio = 1;
    this.bossFoughtThisRun = true;
    this.spawnFloatingText(bx, by - 44, def.callouts.intro, def.accentColor, 16);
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
    const fm = getCombatFeelMultipliers(this.combatFeel);
    const sm = this.cachedShrineMods;
    const dm = this.getDailyModifiers();
    const speedBonus =
      (1 +
        getJulingChargeBonus(this.metaLevel('juling')) +
        this.skillRank('quick_gather') * 0.1 +
        gearCharge +
        stage.chargeSpeedBonus +
        sy.chargeSpeedBonus +
        dragonComboBonus +
        fm.chargeSpeedBonus +
        (this.playerInSpring ? TUNING.springChargeBonus : 0) +
        (this.springSurgeTimerSec > 0 ? TUNING.springSurgeChargeBonus : 0)) *
      qiVeinMult *
      this.getSelectedHero().chargeSpeedMult *
      sm.chargeSpeedMult *
      dm.chargeSpeedMult;
    return (TUNING.chargeDurationSec * sm.chargeDurationMult) / speedBonus;
  }

  getCurrentRingRadius(): number {
    const clamped = clamp(this.player.chargeRatio, 0, 1);
    const stage = this.getEvolutionConfig();
    const sy = this.getSkillSynergies();
    const fm = getCombatFeelMultipliers(this.combatFeel);
    const strideRadBonus =
      this.dragonComboStacks >= TUNING.dragonComboMaxStacks &&
      this.activeAwakenings.has('stride_gather_flash')
        ? AWAKENING_TUNING.strideMidRadiusBonus
        : 0;
    const maxR =
      TUNING.maxRingRadius *
      (1 + stage.ringRadiusPct + sy.ringRadiusBonus + fm.ringRadiusBonus + strideRadBonus) *
      this.getSelectedHero().ringRadiusMult *
      this.cachedShrineMods.maxRingRadiusMult;
    return TUNING.minRingRadius + (maxR - TUNING.minRingRadius) * clamped;
  }

  getPlayerMoveSpeed(): number {
    const gear = this.getGearStats();
    const sy = this.getSkillSynergies();
    const stage = this.getEvolutionConfig();
    const fm = getCombatFeelMultipliers(this.combatFeel);
    const swiftBoost =
      this.eliteSwiftBoostSec > 0 ? (ELITE_AFFIX_META.swift.deathBoostSpeedMult ?? 1.2) : 1;
    const mult =
      1 +
      getShenfaMoveBonus(this.metaLevel('shenfa')) +
      this.skillRank('swift_step') * 0.1 +
      gear.movePct +
      sy.moveSpeedBonus +
      stage.moveSpeedBonus +
      fm.moveSpeedBonus;
    return (
      TUNING.playerBaseSpeed *
      mult *
      this.getSelectedHero().moveSpeedMult *
      this.cachedShrineMods.moveSpeedMult *
      this.getDailyModifiers().moveSpeedMult *
      swiftBoost
    );
  }

  // ---- Input Handling ----

  onPointerStart(x: number, y: number): void {
    this.audio.unlock();
    this.bgm.unlock();
    this.pointerDown = true;
    this.pointerDownX = x;
    this.pointerDownY = y;
    this.lastPointerX = x;
    this.lastPointerY = y;
    this.pointerDragAccum = 0;
    this.draggedFromButton = false;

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
        this.draggedFromButton = true;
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
      const speedRatio = clamp(this.getPlayerMoveSpeed() / TUNING.playerBaseSpeed, 0.9, 1.25);
      const moveScale = TUNING.dragSensitivity * speedRatio;
      const zoom = this.phase === 'PLAYING' ? Math.max(0.5, this.camera.zoom || 1) : 1;
      this.movePlayerBy((dx / zoom) * moveScale, (dy / zoom) * moveScale);
    }
  }

  resetPointerInput(): void {
    this.pointerDown = false;
    this.pressedButtonId = null;
    this.draggedFromButton = false;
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

    if (this.phase === 'TITLE_PLAYABLE') {
      if (this.player.charging && this.player.chargeRatio >= TUNING.lightThreshold) {
        this.requestChargeRelease();
      }
    } else if (this.phase === 'PLAYING') {
      const legacyTap =
        this.pointerDragAccum < 12 &&
        this.player.charging &&
        this.player.chargeRatio >= TUNING.lightThreshold;
      const smartSnap =
        !legacyTap &&
        shouldSnapDragLiftRelease({
          pointerDragAccum: this.pointerDragAccum,
          draggedFromButton: this.draggedFromButton,
          charging: this.player.charging,
          chargeRatio: this.player.chargeRatio,
          sweetThreshold: this.getSweetSpotThreshold(),
          sweetSpotEnd: TUNING.sweetSpotEnd,
          targetsInRing: this.countTargetsInRing(),
        });
      if (legacyTap || smartSnap) {
        this.requestChargeRelease();
      }
    }
    this.draggedFromButton = false;
  }

  private countTargetsInRing(): number {
    const p = this.player;
    const r = this.getCurrentRingRadius();
    let count = 0;
    for (const e of this.enemies) {
      if (e && dist(p.x, p.y, e.x, e.y) <= r + e.radius) count += 1;
    }
    if (this.boss.active && dist(p.x, p.y, this.boss.x, this.boss.y) <= r + this.boss.radius) {
      count += 1;
    }
    if (
      this.tribulation.active &&
      this.tribulation.mode === 'active' &&
      this.tribulation.heartDemon &&
      dist(p.x, p.y, this.tribulation.heartDemon.x, this.tribulation.heartDemon.y) <=
        r + this.tribulation.heartDemon.radius
    ) {
      count += 1;
    }
    for (const b of this.bullets) {
      if (b && dist(p.x, p.y, b.x, b.y) <= r + b.radius + 4) count += 1;
    }
    return count;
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
    this.player.chargeRatio = consumeChargeCarryover(this.combatFeel, 0.04);
    this.player.overchargeTimer = 0;
    this.player.sweetSpotAnnounced = false;
    this.strideChargeAddedThisCycle = 0;
    this.myriadRefundThisCycle = 0;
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
      this.bgm.setMuted(save.muted);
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
      this.previewHeroId = this.saveManager.getData().selectedHero;
      this.heroModalOpen = true;
      return;
    }
    if (id === 'close_heroes') {
      this.heroModalOpen = false;
      this.previewHeroId = null;
      return;
    }
    if (id.startsWith('select_hero_')) {
      const heroId = id.slice('select_hero_'.length) as HeroId;
      if (HERO_MAP[heroId]) {
        this.previewHeroId = heroId;
        if (!this.saveManager.selectHero(heroId)) {
          this.audio.playUiClick();
          return;
        }
        const save = this.saveManager.getData();
        this.heroCombat = createHeroCombatState(heroId);
        this.heroModalOpen = false;
        this.previewHeroId = null;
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
    if (id.startsWith('unlock_hero_stones_') || id.startsWith('unlock_hero_tribute_')) {
      const isTribute = id.startsWith('unlock_hero_tribute_');
      const heroId = (isTribute
        ? id.slice('unlock_hero_tribute_'.length)
        : id.slice('unlock_hero_stones_'.length)) as HeroId;
      const hero = HERO_MAP[heroId];
      if (!hero) return;
      if (!this.saveManager.purchaseHeroUnlock(heroId, isTribute ? 'tribute' : 'stones')) {
        this.audio.playMisfire();
        this.showEngineToast(isTribute ? '天工仙贡不足' : '灵石不足');
        return;
      }
      this.saveManager.selectHero(heroId);
      this.previewHeroId = heroId;
      this.heroCombat = createHeroCombatState(heroId);
      const keepX = this.player.x;
      const keepY = this.player.y;
      const totalPower = computePowerBreakdown(this.saveManager.getData()).totalPower;
      this.player = this.createFreshPlayer(getTitleAvatarStage(totalPower));
      this.player.x = keepX;
      this.player.y = keepY;
      this.audio.playLevelUp();
      this.vibrate('medium');
      this.showEngineToast(`已解锁并出战「${hero.name}」！`);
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
      } else if (id === 'toggle_daily_decree') {
        this.dailyDecreeActive = !this.dailyDecreeActive;
        const dDef = this.getDailyDecreeDef();
        this.cachedDailyMods = this.dailyDecreeActive ? dDef.mods : getNeutralDailyModifiers();
        this.showEngineToast(
          this.dailyDecreeActive ? `今日天象已启：${dDef.name}` : '已关闭今日天象',
          1.8,
        );
      } else if (id === 'start_endless' && this.saveManager.getData().endlessUnlocked) {
        this.startNewRun('endless');
      }
      return;
    }

    if (this.phase === 'SHRINE_DRAFT' && this.shrineDraft) {
      if (id === 'decline_shrine') {
        this.applyShrineChoice('decline');
      } else if (id.startsWith('pick_shrine_')) {
        const idx = Number(id.slice('pick_shrine_'.length));
        const pactId = this.shrineDraft.choices[idx];
        if (pactId) this.applyShrineChoice(pactId);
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
      } else if (
        id === 'reroll_skill' &&
        !this.skillDraft.rerolled &&
        this.isRewardedAdAvailable('reroll')
      ) {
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
      if (id === 'revive_ad' && this.isRewardedAdAvailable('revive')) {
        this.triggerRewardedAd('revive', () => {
          this.performRevive();
        });
      } else if (id === 'revive_skip') {
        this.finalizeRun(false);
      }
      return;
    }

    if (this.phase === 'RESULT' && this.runSummary) {
      if (
        id === 'double_stones' &&
        !this.runSummary.doubled &&
        this.isRewardedAdAvailable('double_stones')
      ) {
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
        if (this.leaderboardScope === 'global' && this.isGlobalLeaderboardEnabled()) {
          void this.refreshGlobalLeaderboard();
        } else {
          this.postRankMessage();
        }
      } else if (id === 'rank_tab_score') {
        this.leaderboardTab = 'score';
        if (this.leaderboardScope === 'global' && this.isGlobalLeaderboardEnabled()) {
          void this.refreshGlobalLeaderboard();
        } else {
          this.postRankMessage();
        }
      } else if (id === 'rank_scope_friends') {
        this.leaderboardScope = 'friends';
        this.postRankMessage();
      } else if (id === 'rank_scope_global' && this.isGlobalLeaderboardEnabled()) {
        this.leaderboardScope = 'global';
        void this.refreshGlobalLeaderboard();
      } else if (id === 'rank_open_setting') {
        void this.handleOpenFriendRankSetting();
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

  isGlobalLeaderboardEnabled(): boolean {
    return (
      ENABLE_GLOBAL_LEADERBOARD &&
      Boolean(this.platform.globalLeaderboard?.isEnabled())
    );
  }

  private openLeaderboardPage(): void {
    this.phase = 'LEADERBOARD';
    if (!this.isGlobalLeaderboardEnabled()) {
      this.leaderboardScope = 'friends';
    }
    this.postRankMessage();
    void this.syncAndRefreshLeaderboard();
  }

  private async syncAndRefreshLeaderboard(): Promise<void> {
    if (typeof this.platform.ensureFriendRankAuth === 'function') {
      const auth = await this.platform.ensureFriendRankAuth();
      this.leaderboardAuthStatus = auth;
      if (auth === 'denied') return;
    }
    await this.saveManager.syncPowerRecordAsync();
    if (this.phase === 'LEADERBOARD') {
      this.postRankMessage();
      if (this.leaderboardScope === 'global' && this.isGlobalLeaderboardEnabled()) {
        await this.refreshGlobalLeaderboard();
      }
    }
  }

  private async handleOpenFriendRankSetting(): Promise<void> {
    if (typeof this.platform.openFriendRankSettings !== 'function') return;
    const granted = await this.platform.openFriendRankSettings();
    this.leaderboardAuthStatus = granted ? 'authorized' : 'denied';
    if (granted && this.phase === 'LEADERBOARD') {
      await this.saveManager.syncPowerRecordAsync();
      this.postRankMessage();
    }
  }

  private async refreshGlobalLeaderboard(): Promise<void> {
    if (!this.isGlobalLeaderboardEnabled() || !this.platform.globalLeaderboard) return;
    this.globalLeaderboardSnapshot = await this.platform.globalLeaderboard.fetchBoard(
      this.leaderboardTab,
      20,
    );
  }

  private postRankMessage(): void {
    const cardRect = computeLeaderboardCardRect(this.viewport);
    const dpr = Math.max(1, Math.min(2, this.viewport.dpr || 1));
    const shared = this.platform.getSharedCanvas();
    if (shared && this.platform.kind === 'wechat') {
      shared.width = Math.max(200, Math.round(cardRect.w * dpr));
      shared.height = Math.max(200, Math.round(cardRect.h * dpr));
    }
    this.platform.postOpenData({
      type: 'renderRank',
      tab: this.leaderboardTab,
      width: Math.round(cardRect.w),
      height: Math.round(cardRect.h),
      dpr,
    });
  }

  private resetAnvilOverlay(session: AnvilSessionState | null): void {
    this.anvilSession = session;
    this.anvilOddsDetailOpen = false;
    this.anvilVfx = this.createEmptyAnvilVfx();
    this.anvilStageFx = this.createEmptyAnvilStageFx();
  }

  private handleForgeButton(id: string): void {
    const save = this.saveManager.getData();

    // Fullscreen Anvil Stage overlay routing takes priority when open
    if (this.anvilSession !== null) {
      const s = this.anvilSession;
      if (id === 'anvil_toggle_odds') {
        this.anvilOddsDetailOpen = !this.anvilOddsDetailOpen;
        this.audio.playUiClick();
        return;
      }
      if (id === 'anvil_toggle_charm') {
        if (!s.shattered && !s.cashedOut) {
          const wasOn = Boolean(s.charmProtected);
          const next = toggleAnvilCharmProtection(s, save);
          if (!wasOn && !next && save.materials.charms <= 0) {
            this.anvilStageFx.cashOutNotice = this.isRewardedAdAvailable('forge_charm')
              ? '暂无护炉符，可观影领取或炼丹获取'
              : '暂无护炉符，可通过战斗掉落或宗门历练获取';
            this.audio.playMisfire();
          } else {
            this.audio.playUiClick();
            this.vibrate('light');
          }
        }
        return;
      }
      if (id === 'anvil_ad_charm') {
        if (!s.shattered && !s.cashedOut && this.isRewardedAdAvailable('forge_charm')) {
          this.triggerRewardedAd('forge_charm', () => {
            this.saveManager.addMaterials({ charms: 1 });
            if (this.anvilSession && !this.anvilSession.shattered && !this.anvilSession.cashedOut) {
              this.anvilSession.charmProtected = true;
            }
            this.anvilStageFx.cashOutNotice = '获赠 1 枚护炉符 · 已开启防裂保级！';
            this.audio.playLevelUp();
          });
        }
        return;
      }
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
            this.handleNewlyUnlockedHeroes(
              this.saveManager.recordCareerProgress({ spiritStonesEarned: res.stonesEarned }),
            );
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
    } else if (id.startsWith('forge_open_anvil_existing_')) {
      const existingId = id.replace('forge_open_anvil_existing_', '');
      const existing = save.ownedArtifacts[existingId];
      if (!existing) {
        this.forgeNoticeText = '未找到可续锻的法宝';
        this.forgeNoticeTimer = 2.0;
        this.audio.playMisfire();
        return;
      }
      const existingSlot = ARTIFACT_MAP[existing.id]?.slot ?? this.forgeSlot;
      const session = startAnvilSession(
        save,
        existingSlot,
        this.forgeFurnace,
        () => this.rand(),
        existingId,
      );
      if (session) {
        this.resetAnvilOverlay(session);
        this.saveManager.save();
        this.audio.playUiClick();
      } else {
        this.forgeNoticeText = '材料或灵石不足，暂无法上砧续锻';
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
      if (this.isRewardedAdAvailable('forge_charm')) {
        this.triggerRewardedAd('forge_charm', () => {
          this.saveManager.addMaterials({ charms: 1 });
          this.audio.playLevelUp();
        });
      }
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
    if ((s.hammerCooldownSec ?? 0) > 0) return;
    this.anvilOddsDetailOpen = false;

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

    this.handleNewlyUnlockedHeroes(
      this.saveManager.recordCareerProgress({
        forgeStrikes: 1,
        forgeLevel: res.toLevel,
      }),
    );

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
      this.invalidateGearCache();
      this.saveManager.syncPowerRecord();
      if (s.level > 0 || s.existingArtifactId) {
        const artName = ARTIFACT_MAP[s.artifactId]?.name ?? s.artifactId;
        this.temperTargetId = s.artifactId;
        this.codexSelectedId = s.artifactId;
        fx.cashOutNotice = `裂纹保底 · 已留存「${artName} +${s.level}」`;
      }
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
    } else if (
      res.outcome === 'great_success' ||
      res.phoenixRescued ||
      res.outcome === 'shatter'
    ) {
      this.audio.playAnvilClang(res.combo, tierRank + 1);
      this.vibrate('medium');
      fx.hitStopFrames = 5;
      fx.flashColor = res.phoenixRescued ? '#ff7b5c' : res.outcome === 'shatter' ? '#ffd463' : '#c28bff';
      vfx.calloutColor = fx.flashColor;
      vfx.anvilShakeX = 7;
      vfx.anvilShakeY = 5;
      this.emitAnvilSparksAndRings(fx.flashColor, 18, 125, 1);
      if (res.outcome === 'shatter') {
        this.saveManager.save();
      }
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

    const frenzyTick = tickAnvilFrenzy(this.anvilSession, FIXED_DT);
    if (frenzyTick.justEnded && !this.anvilSession.shattered && !this.anvilSession.cashedOut) {
      vfx.calloutHeadline = '狂暴余烬渐息';
      vfx.calloutSubline = '可继续淬炼或见好就收封炉';
      vfx.calloutColor = '#ff964f';
      vfx.calloutTimer = 1.6;
    }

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

  isRewardedAdAvailable(placement: AdPlacement): boolean {
    if (typeof this.platform.isRewardedAdAvailable === 'function') {
      return this.platform.isRewardedAdAvailable(placement);
    }
    return true;
  }

  private triggerRewardedAd(placement: AdPlacement, onReward: () => void): void {
    if (this.adPending || !this.isRewardedAdAvailable(placement)) return;
    this.adPending = true;
    const labels: Record<AdPlacement, string> = {
      revive: '观影续命（复活清屏 + 2秒无敌）',
      reroll: '天机重演（重随一组功法）',
      double_stones: '福报翻倍（灵石与锻材全双倍）',
      forge_charm: '天工赐符（获赠 1 枚护炉符）',
    };
    this.platform.reportEvent?.('ad_btn_click', { placement });
    this.bgm.onHide();
    this.audio.setSuspended(true);
    const restoreAudio = () => {
      this.audio.setSuspended(false);
      this.audio.unlock();
      this.bgm.onShow();
    };
    void this.platform
      .showRewardedAd(placement, (active, secondsLeft) => {
        this.adSim = {
          active,
          secondsLeft,
          placementLabel: labels[placement],
        };
      })
      .then(
        (rewarded) => {
          this.adPending = false;
          this.adSim.active = false;
          restoreAudio();
          if (rewarded) {
            this.platform.reportEvent?.('ad_reward_ok', { placement });
            onReward();
          }
        },
        () => {
          this.adPending = false;
          this.adSim.active = false;
          restoreAudio();
        },
      );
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

  private syncBgmState(): void {
    let targetMode: BgmMode = 'hub';
    if (
      this.phase === 'PLAYING' ||
      this.phase === 'SKILL_DRAFT' ||
      this.phase === 'SHRINE_DRAFT' ||
      this.phase === 'PAUSED' ||
      this.phase === 'REVIVE_OFFER' ||
      this.phase === 'TRANSITION_TO_PLAY'
    ) {
      targetMode = this.boss.active ? 'boss' : 'combat';
    }
    this.bgm.setMode(targetMode);
    this.bgm.setOverlay(
      'frenzy',
      (this.phase === 'PLAYING' && this.combatFeel.feverActive) ||
        (this.phase === 'FORGE' && this.anvilSession !== null && isAnvilInFrenzy(this.anvilSession)),
    );
    this.bgm.setOverlay(
      'tribulation',
      this.phase === 'PLAYING' && this.tribulation.active && this.tribulation.mode === 'active',
    );
  }

  // ---- Main Simulation Tick (Fixed 60Hz) ----

  stepFixed(): void {
    this.syncBgmState();
    this.bgm.update(FIXED_DT);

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
      this.phase === 'SHRINE_DRAFT' ||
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
    if (this.springSurgeTimerSec > 0) {
      this.springSurgeTimerSec = Math.max(0, this.springSurgeTimerSec - FIXED_DT);
    }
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
    if (this.eliteSwiftBoostSec > 0) {
      this.eliteSwiftBoostSec = Math.max(0, this.eliteSwiftBoostSec - FIXED_DT);
    }
    if (
      stepCombatFeel(
        this.combatFeel,
        FIXED_DT,
        this.isInSafeZone() || this.bossIntroFrames > 0,
      )
    ) {
      const clearR = TUNING.maxRingRadius * COMBAT_FEEL_CONFIG.feverEndShockwaveRadiusMult;
      this.bullets = this.bullets.filter((b) => dist(this.player.x, this.player.y, b.x, b.y) > clearR);
      this.spawnShockwave(this.player.x, this.player.y, clearR, '#ffd463', 4.5, 20, 'golden_nova');
      this.spawnFloatingText(this.player.x, this.player.y - 36, '狂潮余震 · 清弹!', '#ffd463', 14);
    }
    this.updateMovementAndAfk();
    this.updateCamera();
    this.updateWorldEvents();
    if (this.phase !== 'PLAYING') return;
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
      this.bgm.unlock();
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
    if (this.phase === 'PLAYING' && this.worldProps.length > 0) {
      const col = resolveCircleTerrainCollision(
        this.player.x,
        this.player.y,
        this.player.radius,
        this.worldProps,
      );
      this.player.x = col.x;
      this.player.y = col.y;
    }
    this.clampPlayerPosition();

    if (this.phase === 'PLAYING') {
      onHeroMoveStep(this.heroCombat, dx, dy, FIXED_DT);
      const moved = Math.hypot(dx, dy);
      if (moved > 0.5) {
        this.lastMoveDirX = dx / moved;
        this.lastMoveDirY = dy / moved;
        if (this.player.charging && this.activeAwakenings.has('stride_gather_flash')) {
          const room = AWAKENING_TUNING.strideChargeCapPerCycle - this.strideChargeAddedThisCycle;
          if (room > 0 && this.player.chargeRatio < 0.995) {
            const gain = Math.min(room, moved * AWAKENING_TUNING.strideChargePerPx);
            this.strideChargeAddedThisCycle += gain;
            this.player.chargeRatio = Math.min(0.995, this.player.chargeRatio + gain);
          }
        }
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

  isInSafeZone(): boolean {
    const t = this.tribulation;
    const inAltarHold =
      t.active &&
      t.mode === 'altar_wait' &&
      t.altarX > 0 &&
      dist(this.player.x, this.player.y, t.altarX, t.altarY) <=
        t.altarRadius + this.player.radius;
    const inShrine =
      this.playerInShrine ||
      this.worldEvents.some(
        (ev) =>
          ev.kind === 'shrine' &&
          dist(this.player.x, this.player.y, ev.x, ev.y) <= ev.radius + this.player.radius,
      );
    return this.playerInSpring || inShrine || inAltarHold;
  }

  getAfkWarnProgress(): number {
    if (this.phase !== 'PLAYING' || this.afkLockedActive || this.isInSafeZone()) {
      return 0;
    }
    const warnStart = Math.max(0, TUNING.afkWindowSec - TUNING.afkWarnLeadSec);
    if (this.afkIdleTimerSec < warnStart) return 0;
    return clamp(
      (this.afkIdleTimerSec - warnStart) / Math.max(0.1, TUNING.afkWarnLeadSec),
      0,
      1,
    );
  }

  private updateMovementAndAfk(): void {
    const inSafeZone = this.isInSafeZone();
    if (inSafeZone || this.springSurgeTimerSec > 0) {
      this.dragonComboIdleGrace = Math.max(this.dragonComboIdleGrace, 0.25);
    } else if (this.dragonComboIdleGrace > 0) {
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
      if (inSafeZone) {
        this.afkAnchorX = this.player.x;
        this.afkAnchorY = this.player.y;
        this.afkIdleTimerSec = 0;
        this.afkHazardCooldownSec = 0;
        this.afkLockedActive = false;
        this.afkWarnedThisStay = false;
        return;
      }
      const netDisp = dist(this.player.x, this.player.y, this.afkAnchorX, this.afkAnchorY);
      if (netDisp >= TUNING.afkMinDisplacement) {
        this.afkAnchorX = this.player.x;
        this.afkAnchorY = this.player.y;
        this.afkIdleTimerSec = 0;
        this.afkHazardCooldownSec = 0;
        this.afkLockedActive = false;
        this.afkWarnedThisStay = false;
      } else {
        this.afkIdleTimerSec += FIXED_DT;
        if (
          !this.afkWarnedThisStay &&
          !this.afkLockedActive &&
          this.afkIdleTimerSec >= Math.max(0.5, TUNING.afkWindowSec - TUNING.afkWarnLeadSec)
        ) {
          this.afkWarnedThisStay = true;
          this.spawnFloatingText(
            this.player.x,
            this.player.y - 42,
            '煞气聚拢 · 移步可避!',
            '#ffae52',
            14,
          );
        }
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
        if (this.qiVeinTier < 2) {
          this.audio.playSweetSpotCue();
          this.vibrate('light');
          this.spawnShockwave(p.x, p.y, this.getCurrentRingRadius() * 1.05, '#ffd463', 2.5, 14);
          this.spawnFloatingText(p.x, p.y - 30, '天人合一!', '#ffd463', 15);
          if (this.isGoldenEarnedNow()) {
            this.sweetLockFlashFrames = 8;
          }
        }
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
        // 合道绝技 · 归墟剑涡: safely pull enemy bullets toward ring while clamping away from player
        if (this.activeAwakenings.has('vortex_needle_storm')) {
          const bRange = this.getCurrentRingRadius() * AWAKENING_TUNING.vortexBulletRangeMult;
          const safeDist = p.radius + AWAKENING_TUNING.vortexBulletSafeBufferPx;
          const bStep = AWAKENING_TUNING.vortexBulletPullSpeed * FIXED_DT;
          for (const b of this.bullets) {
            const bd = dist(b.x, b.y, p.x, p.y);
            if (bd > safeDist && bd < bRange) {
              const pull = Math.min(bStep, bd - safeDist);
              b.x += ((p.x - b.x) / bd) * pull;
              b.y += ((p.y - b.y) / bd) * pull;
            }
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
      if (this.phase === 'PLAYING') {
        resolveHeroChargeGeometry(
          this.heroCombat,
          p.x,
          p.y,
          ringR,
          p.chargeRatio,
          p.evolutionStage,
        );
      }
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

  private isLowHpReliefActive(): boolean {
    return this.player.hp <= 1 && this.player.maxHp > 1;
  }

  private computeBaseBlastDamage(): number {
    const gear = this.getGearStats();
    const sy = this.getSkillSynergies();
    const fm = getCombatFeelMultipliers(this.combatFeel);
    return (
      TUNING.baseBlastDamage *
      (1 +
        getZhenweiBlastBonus(this.metaLevel('zhenwei')) +
        getQihaiVitalBlastBonus(this.metaLevel('qihai')) +
        this.skillRank('spirit_focus') * 0.1 +
        gear.blastPct +
        sy.blastDmgBonus +
        fm.damageBonus +
        this.overflowHpPips * 0.05) *
      this.getSelectedHero().damageMult *
      this.cachedShrineMods.blastDamageMult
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
    if (this.combatFeel.grazedThisCycle || this.combatFeel.feverActive) {
      return true;
    }
    const hasMovementStack = this.dragonComboStacks >= 1 || this.qiVeinBoostTimer > 0;
    const inSpring = this.playerInSpring || this.springSurgeTimerSec > 0;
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
      const exemptQiVein =
        this.isInSafeZone() ||
        (this.boss.active && this.boss.weakFrames > 0) ||
        this.springSurgeTimerSec > 0;
      if (exemptQiVein) {
        this.qiVeinBurstCount = 0;
        this.qiVeinTier = 0;
        this.qiVeinDepleted = false;
      } else if (dist(p.x, p.y, this.qiVeinAnchorX, this.qiVeinAnchorY) < TUNING.qiVeinAnchorRadius) {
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
    consumeCycleGraze(this.combatFeel);
    resetCascadeKills(this.combatFeel);
    const fm = getCombatFeelMultipliers(this.combatFeel);

    // #062, #077 Exaggerated release recoil pose
    p.squashX = tier === 'golden' ? 0.68 : 0.78;
    p.squashY = tier === 'golden' ? 1.38 : 1.24;
    p.recoilFrames = TUNING.recoilFrames;
    const baseRecovery =
      tier === 'golden'
        ? TUNING.goldenRecoveryFrames
        : tier === 'mid'
          ? TUNING.midRecoveryFrames
          : TUNING.lightRecoveryFrames;
    p.recoveryFrames = computeFeverRecoveryFrames(baseRecovery, fm.autoGolden);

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
    const isManualSweetSpot =
      !autoTriggered && ratio >= sweet && ratio <= TUNING.sweetSpotEnd;
    const goldenMult =
      TUNING.goldenDamageMult +
      (tier === 'golden' && isManualSweetSpot ? TUNING.manualSweetSpotBonusMult : 0) +
      this.skillRank('golden_window') * 0.25 +
      gear.critBonus +
      stage.goldenCritBonus +
      sy.goldenCritBonus +
      hero.critChanceBonus +
      this.cachedShrineMods.goldenDamageBonus;
    if (tier === 'golden' && isManualSweetSpot && this.phase === 'PLAYING') {
      this.spawnFloatingText(p.x, p.y - 46, '完美天人!', '#fff3b8', 16);
    }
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
        if (this.activeAwakenings.has('dragon_focus_cleave')) {
          this.pendingEchoes.push({
            x: clamp(
              p.x + this.lastMoveDirX * AWAKENING_TUNING.dragonEchoOffsetPx,
              WORLD_CONFIG.padding,
              this.camera.worldWidth - WORLD_CONFIG.padding,
            ),
            y: clamp(
              p.y + this.lastMoveDirY * AWAKENING_TUNING.dragonEchoOffsetPx,
              WORLD_CONFIG.padding,
              this.camera.worldHeight - WORLD_CONFIG.padding,
            ),
            radius: radius * 0.85,
            damage: dmg * AWAKENING_TUNING.dragonEchoDmgMult,
            delayFrames: AWAKENING_TUNING.dragonEchoDelayFrames,
            skipEchoArc: true,
            bossStaggerScale: AWAKENING_TUNING.dragonEchoBossStaggerScale,
          });
        }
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
      if (this.phase === 'PLAYING') {
        this.handleNewlyUnlockedHeroes(
          this.saveManager.recordCareerProgress({ goldenBursts: 1 }),
        );
        const cauldrons = findResonantCauldrons(p.x, p.y, radius, this.worldProps);
        for (const pulse of cauldrons) {
          this.resonantCauldronPulses.push({
            x: pulse.x,
            y: pulse.y,
            radius: pulse.pulseRadius,
            life: 24,
            maxLife: 24,
          });
          this.spawnShockwave(pulse.x, pulse.y, pulse.pulseRadius, '#59d2b0', 4, 20, 'bagua');
          this.pendingEchoes.push({
            x: pulse.x,
            y: pulse.y,
            radius: pulse.pulseRadius,
            damage: dmg * 0.65,
            delayFrames: 6,
          });
          this.spawnFloatingText(pulse.x, pulse.y - 26, '青铜鼎共鸣!', '#59d2b0', 14);
        }
      }
      this.audio.playBurstGolden();
      this.vibrate('medium');
      this.triggerShake(TUNING.shakeGolden, 'horizontal');
      this.triggerScreenFlash('#ffd463', 3);
      this.zoomPunchOffset = Math.max(this.zoomPunchOffset, 0.035);
      if (
        addFever(
          this.combatFeel,
          isManualSweetSpot ? FEVER_GAINS.manualSweetSpotBurst : FEVER_GAINS.goldenBurst,
        )
      ) {
        this.onFeverIgnited();
      }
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

    // 剑阵盘法宝 + 角色高阶（御剑道君/九天仙尊，仅修仙者生效）+ 剑意3件羁绊破阵追踪飞剑
    const stageBurstSwords = hero.overrideStageSwords ? stage.burstSwords : 0;
    const totalBurstSwords = gear.burstSwords + stageBurstSwords + sy.extraBurstSwords;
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

    if (tier === 'golden' && this.activeAwakenings.has('decoy_bell_bomb')) {
      for (let di = this.decoys.length - 1; di >= 0; di--) {
        const dc = this.decoys[di];
        if (dc && dist(p.x, p.y, dc.x, dc.y) <= radius + 18) {
          this.decoys.splice(di, 1);
          this.triggerDecoyBlast(dc.x, dc.y);
          if (this.phase !== 'PLAYING') return tier;
        }
      }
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

    this.applyBurstImpact(p.x, p.y, radius, dmg, tier, autoTriggered || ratio >= 1.0, true, 1);

    if (
      this.phase === 'PLAYING' &&
      tier !== 'light' &&
      this.dragonComboStacks >= TUNING.dragonComboMaxStacks &&
      this.activeAwakenings.has('stride_gather_flash')
    ) {
      const miniDmg = Math.round(baseDmg * AWAKENING_TUNING.strideMiniBoltDmgMult);
      let nearest: Enemy | null = null;
      let bestD = Infinity;
      for (const e of this.enemies) {
        const ed = dist(p.x, p.y, e.x, e.y);
        if (ed < bestD) {
          bestD = ed;
          nearest = e;
        }
      }
      if (nearest && bestD <= radius + 140) {
        this.spawnHeavenStrike(nearest.x, nearest.y, 26, '#68e0f5');
        this.damageEnemy(nearest, miniDmg, 'mid', p.x, p.y, 0);
      } else if (this.boss.active) {
        this.spawnHeavenStrike(this.boss.x, this.boss.y, 28, '#68e0f5');
        this.damageBoss(
          miniDmg,
          'mid',
          p.x,
          p.y,
          0,
          AWAKENING_TUNING.strideMiniBoltBossStaggerScale,
        );
      }
    }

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
      this.applyHitStop(TUNING.hitStopTitleShatter);
      this.zoomPunchOffset = Math.max(this.zoomPunchOffset, 0.06);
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
    autoTriggered = false,
    isPrimary = true,
    bossStaggerScale = 1,
  ): void {
    let hitEnemyCount = 0;
    let killedCount = 0;

    // 1. Erase bullets inside ring (and optionally spawn homing needles!)
    let erasedBullets = 0;
    let closeErasedCount = 0;
    const closePts: Array<{ x: number; y: number }> = [];
    const closeNeedleIndices: number[] = [];
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (!b) continue;
      if (dist(cx, cy, b.x, b.y) <= radius + b.radius + 4) {
        const isClose =
          isPrimary &&
          isCloseParryBullet(b.x, b.y, this.player.x, this.player.y, this.player.radius);
        if (isClose) {
          closeErasedCount += 1;
          if (closePts.length < COMBAT_FEEL_CONFIG.parryMaxReflect) {
            closePts.push({ x: b.x, y: b.y });
          }
        }
        this.bullets.splice(i, 1);
        erasedBullets += 1;
        this.spawnSpark(b.x, b.y, '#6ce6c1', 4);
        if (this.skillRank('bullet_needle') > 0) {
          this.spawnNeedle(b.x, b.y);
          if (isClose && closeNeedleIndices.length < COMBAT_FEEL_CONFIG.parryMaxReflect) {
            closeNeedleIndices.push(this.needles.length - 1);
          }
        }
      }
    }
    if (erasedBullets > 0) {
      if (erasedBullets > this.maxErasedSingleBurst) {
        this.maxErasedSingleBurst = erasedBullets;
      }
      this.audio.playBulletErase(erasedBullets);
      this.score += erasedBullets * 10;
      if (addFever(this.combatFeel, erasedBullets * FEVER_GAINS.bulletErase)) {
        this.onFeverIgnited();
      }
      if (
        erasedBullets >= AWAKENING_TUNING.vortexMinErasedBullets &&
        this.activeAwakenings.has('vortex_needle_storm')
      ) {
        const needleDmg = Math.round(
          (9 + this.skillRank('bullet_needle') * 5) * AWAKENING_TUNING.vortexNeedleDmgMult,
        );
        for (let k = 0; k < AWAKENING_TUNING.vortexBonusNeedles; k++) {
          const ang = (k / AWAKENING_TUNING.vortexBonusNeedles) * Math.PI * 2;
          this.spawnNeedle(
            cx + Math.cos(ang) * 16,
            cy + Math.sin(ang) * 16,
            needleDmg,
            'nearest',
            'needle',
            '#59e6d2',
            AWAKENING_TUNING.vortexNeedleBossStaggerScale,
          );
        }
      }
      if (isPrimary && closeErasedCount > 0) {
        const parry = evaluateJustParry(this.combatFeel, {
          autoTriggered,
          closeErasedCount,
          baseRecoveryFrames: this.player.recoveryFrames,
          baseBlastDamage: this.computeBaseBlastDamage(),
          hasBulletNeedle: this.skillRank('bullet_needle') > 0,
        });
        if (parry) {
          const syNeedle = 1 + this.getSkillSynergies().needleDmgBonus;
          for (let k = 0; k < parry.reflectCount; k++) {
            const existingIdx = closeNeedleIndices[k];
            const existing = existingIdx !== undefined ? this.needles[existingIdx] : undefined;
            if (existing) {
              existing.damage = Math.max(existing.damage, Math.round(parry.needleDamage * syNeedle));
              existing.color = parry.color;
              existing.bossStaggerScale = parry.bossStaggerScale;
            } else {
              const pt = closePts[k] ?? { x: this.player.x, y: this.player.y };
              this.spawnNeedle(
                pt.x,
                pt.y,
                parry.needleDamage,
                'priority_boss_elite',
                'needle',
                parry.color,
                parry.bossStaggerScale,
              );
            }
          }
          this.player.recoveryFrames = parry.recoveryFrames;
          this.player.invulnFrames = Math.max(this.player.invulnFrames, parry.invulnFrames);
          this.applyHitStop(parry.hitStopFrames);
          this.audio.playJustParry();
          this.vibrate('medium');
          this.zoomPunchOffset = Math.max(this.zoomPunchOffset, 0.04);
          this.spawnShockwave(this.player.x, this.player.y, 92, parry.color, 4, 16, 'crit');
          triggerCalloutBanner(this.streakBanner, '刹那破弹!', {
            sub: `反制 ×${parry.reflectCount}`,
            color: parry.color,
            priority: 4,
            durationSec: 0.82,
          });
          if (parry.feverIgnited) {
            this.onFeverIgnited();
          }
        }
      }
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
        this.spawnFloatingText(
          cx,
          cy - 32,
          WECHAT_COMPLIANCE ? '算力滞涩减速!' : '404 卡顿减速!',
          '#3cff7e',
          13,
        );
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

    // 3. Damage Boss & linked totems if inside ring
    if (this.bossRuntime && this.boss.active && this.bossRuntime.totems.length > 0) {
      for (let ti = this.bossRuntime.totems.length - 1; ti >= 0; ti--) {
        const totem = this.bossRuntime.totems[ti];
        if (!totem) continue;
        if (dist(cx, cy, totem.x, totem.y) <= radius + totem.radius) {
          const tRes = damageBossTotem(
            this.bossRuntime,
            this.boss,
            totem.id,
            damage,
            tier === 'golden',
          );
          if (tRes.hit) {
            hitEnemyCount += 1;
            this.spawnHitMark(
              totem.x,
              totem.y,
              Math.atan2(totem.y - cy, totem.x - cx),
              '#d8b366',
              18,
            );
            if (tRes.destroyed) {
              this.spawnExplosion(totem.x, totem.y, '#d8b366', 1.15);
              if (tRes.callout) {
                this.spawnFloatingText(totem.x, totem.y - 26, tRes.callout, '#ffd463', 15);
              }
              this.checkBossBreak();
            }
          }
        }
      }
    }
    if (this.boss.active && dist(cx, cy, this.boss.x, this.boss.y) <= radius + this.boss.radius) {
      hitEnemyCount += 1;
      this.damageBoss(damage, tier, cx, cy, 0, bossStaggerScale);
    }

    // 3a. Damage Heart Demon Elite during active Scheme B1 Tribulation
    if (
      this.tribulation.active &&
      this.tribulation.mode === 'active' &&
      this.tribulation.heartDemon
    ) {
      const demon = this.tribulation.heartDemon;
      if (dist(cx, cy, demon.x, demon.y) <= radius + demon.radius) {
        hitEnemyCount += 1;
        this.hitHeartDemon(damage, tier === 'golden', cx, cy);
      }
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
      this.applyHitStop(computeBurstHitStop(targetFreeze, killedCount, erasedBullets));
    }

    if (isPrimary && (erasedBullets >= 8 || killedCount >= 8)) {
      triggerCalloutBanner(this.streakBanner, '清屏涤秽!', {
        color: '#6ce6c1',
        priority: 3,
        durationSec: 0.86,
      });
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
      const hasFeast = this.activeAwakenings.has('crimson_magnet_feast');
      const shieldCap = this.getEffectiveWaveShieldCap();
      let triggered = false;
      if (this.player.hp < this.player.maxHp) {
        this.player.hp += 1;
        triggered = true;
        this.spawnFloatingText(this.player.x, this.player.y - 26, '+1 气血', '#76e07f', 14);
      } else if (hasFeast && this.player.shield < shieldCap) {
        this.player.shield = Math.min(
          shieldCap,
          this.player.shield + AWAKENING_TUNING.feastOverflowShieldPip,
        );
        triggered = true;
        this.spawnFloatingText(this.player.x, this.player.y - 26, '回春化盾 +1!', '#76e88a', 14);
      }
      if (triggered) {
        this.bloodTribulationCooldownSec = syBloodCd;
        if (hasFeast) {
          for (const orb of this.pickups) {
            const od = dist(orb.x, orb.y, this.player.x, this.player.y);
            if (od <= AWAKENING_TUNING.feastMagnetRadius && od > 1) {
              orb.vx = ((this.player.x - orb.x) / od) * 520;
              orb.vy = ((this.player.y - orb.y) / od) * 520;
            }
          }
        }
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
    let resistedHit = false;
    if (cfg.armorReduction > 0 && !enemy.armorBroken) {
      if (tier === 'golden' || chainDepth > 0) {
        enemy.armorBroken = true;
        this.crystalEarnedThisRun += 1;
        this.spawnFloatingText(enemy.x, enemy.y - 20, '破甲! 赤晶+1', '#ffd463', 13);
        const novaR = this.getDailyModifiers().armorBreakNovaRadius;
        if (novaR > 0 && this.pendingChains.length < 32) {
          this.spawnShockwave(enemy.x, enemy.y, novaR, '#ff965a', 3.5, 14);
          this.pendingChains.push({
            x: enemy.x,
            y: enemy.y,
            radius: novaR,
            damage: Math.max(12, Math.round(this.computeBaseBlastDamage() * 0.7)),
            delayFrames: 2,
            comboDepth: Math.max(1, chainDepth + 1),
            bossStaggerScale: 0.15,
          });
        }
      } else {
        resistedHit = true;
        finalDmg *= Math.max(0.28, 1 - cfg.armorReduction + pierceBonus * 0.45);
      }
    }

    if (cfg.armorReduction > 0) {
      finalDmg *= 1 + pierceBonus;
    }

    // 玄盾精英连线: nearby allies take -25% non-golden damage
    if (tier !== 'golden' && enemy.affix !== 'aegis') {
      const auraR = ELITE_AFFIX_META.aegis.auraRadius ?? 90;
      for (const ally of this.enemies) {
        if (
          ally &&
          ally !== enemy &&
          ally.specialKind === 'elite' &&
          ally.affix === 'aegis' &&
          dist(enemy.x, enemy.y, ally.x, ally.y) <= auraR
        ) {
          finalDmg *= 1 - (ELITE_AFFIX_META.aegis.nonGoldenReduction ?? 0.25);
          resistedHit = true;
          break;
        }
      }
    }

    enemy.hp -= finalDmg;
    enemy.hitFlashFrames = 5;

    if (enemy.specialKind === 'treasure_imp' && (enemy.impChipsLeft ?? 0) > 0) {
      enemy.impChipsLeft = (enemy.impChipsLeft ?? 1) - 1;
      this.stonesEarnedThisRun += TREASURE_IMP_REWARD.stonesPerChip;
      this.spawnFloatingText(enemy.x, enemy.y - 22, '+1 灵石', '#ffd463', 13);
    }

    const popTier = resistedHit
      ? 'resisted'
      : chainDepth > 0
        ? 'chain'
        : tier === 'golden'
          ? 'golden'
          : 'normal';
    spawnDamagePop(this.damagePops, enemy.x, enemy.y, finalDmg, popTier, { chainDepth });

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

    this.audio.playChainPop(nextCascadeIndex(this.combatFeel));
    recordStreakKill(this.streakBanner, 1);
    if (onFeverKill(this.combatFeel, chainDepth)) {
      this.onFeverIgnited();
    }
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

    // Special encounter kill bonuses (raw amounts — yieldMult applies once in finalizeRun)
    let extraXp = 0;
    if (enemy.specialKind === 'treasure_imp') {
      this.treasureImpKilledThisRun = true;
      this.stonesEarnedThisRun += TREASURE_IMP_REWARD.killStones;
      this.crystalEarnedThisRun += TREASURE_IMP_REWARD.killCrystal;
      this.ironEarnedThisRun += TREASURE_IMP_REWARD.killIron;
      extraXp += TREASURE_IMP_REWARD.killXp;
      this.pendingLevelUps += TREASURE_IMP_REWARD.bonusSkillDrafts;
      this.bonusTreasureDrafts += TREASURE_IMP_REWARD.bonusSkillDrafts;
      this.audio.playLegendaryChime();
      this.spawnShockwave(enemy.x, enemy.y, 120, '#ffd463', 4.5, 22, 'golden_nova');
      triggerCalloutBanner(this.streakBanner, '夺宝大捷!', {
        sub: `灵石+${TREASURE_IMP_REWARD.killStones} · 赠珍品选技`,
        color: '#ffd463',
        priority: 4,
        durationSec: 1.05,
      });
    } else if (enemy.specialKind === 'elite') {
      this.stonesEarnedThisRun += ELITE_STAT_CONFIG.dropStones;
      this.crystalEarnedThisRun += ELITE_STAT_CONFIG.dropCrystal;
      extraXp += ELITE_STAT_CONFIG.dropXp;
      if (enemy.affix === 'swift') {
        this.eliteSwiftBoostSec = Math.max(
          this.eliteSwiftBoostSec,
          ELITE_AFFIX_META.swift.deathBoostSec ?? 3,
        );
        this.spawnFloatingText(enemy.x, enemy.y - 24, '疾风加持 · 身法+20%!', '#68e0f5', 14);
      } else if (enemy.affix === 'nova') {
        const nr = ELITE_AFFIX_META.nova.novaRadius ?? 85;
        this.bullets = this.bullets.filter((b) => dist(enemy.x, enemy.y, b.x, b.y) > nr);
        this.spawnShockwave(enemy.x, enemy.y, nr, '#ff8a5c', 4, 16, 'plasma');
        if (tier === 'golden' && this.pendingChains.length < 32) {
          this.pendingChains.push({
            x: enemy.x,
            y: enemy.y,
            radius: nr,
            damage: Math.round(
              this.computeBaseBlastDamage() * (ELITE_AFFIX_META.nova.novaDmgMult ?? 1.35),
            ),
            delayFrames: 2,
            comboDepth: chainDepth + 1,
            bossStaggerScale: ELITE_AFFIX_META.nova.novaBossStaggerScale ?? 0.15,
          });
        }
      }
    }

    // Drop XP (scaled by wave) & occasional spirit stone (capped at 45 orbs to avoid mobile lag)
    const scaledXp =
      Math.max(1, Math.round(cfg.xp * (1 + Math.max(0, this.waveNumber - 1) * 0.12))) + extraXp;
    const stoneDrop = this.rand() < 0.32 + this.getSelectedHero().stoneDropBonus ? 1 : 0;
    if (this.pickups.length >= 45) {
      this.pickups[0].xp += scaledXp;
      this.pickups[0].stones += stoneDrop;
    } else {
      this.pickups.push({
        x: enemy.x,
        y: enemy.y,
        vx: (this.rand() - 0.5) * 45,
        vy: (this.rand() - 0.5) * 45,
        xp: scaledXp,
        stones: stoneDrop,
        lifeFrames: 600,
      });
    }

    // Queue Domino Chain Blast (reduced to 0.5x in Qi Vein dry tier, capped at 32 pending chains)
    if (this.pendingChains.length < 32) {
      const chainRank = this.skillRank('thunder_chain');
      const gear = this.getGearStats();
      const stage = this.getEvolutionConfig();
      const sy = this.getSkillSynergies();
      const waveChainScale = 1 + Math.max(0, this.waveNumber - 1) * 0.08;
      const qiVeinChainMult = this.qiVeinTier >= 2 ? 0.5 : 1;
      const chainRadScale =
        this.cachedShrineMods.chainRadiusMult * this.getDailyModifiers().chainRadiusMult;
      const chainDmg =
        (TUNING.chainDamageBase + getZhenweiChainFlatBonus(this.metaLevel('zhenwei'))) *
        waveChainScale *
        qiVeinChainMult *
        (1 +
          chainDepth * TUNING.chainComboStepMult +
          chainRank * 0.15 +
          gear.blastPct * 0.5 +
          sy.chainDmgBonus);

      if (enemy.specialKind === 'keg') {
        this.kegsDetonatedThisRun += 1;
        this.applyHitStop(KEG_EXPLOSION_CONFIG.hitStopFrames);
        this.zoomPunchOffset = Math.max(this.zoomPunchOffset, 0.045);
        this.triggerShake(10, 'horizontal');
        this.spawnFloatingText(enemy.x, enemy.y - 22, '妖丹引爆!', '#ffd463', 16);
        this.pendingChains.push({
          x: enemy.x,
          y: enemy.y,
          radius: KEG_EXPLOSION_CONFIG.radius * chainRadScale,
          damage: chainDmg * KEG_EXPLOSION_CONFIG.chainDmgMult,
          delayFrames: 2,
          comboDepth: chainDepth + KEG_EXPLOSION_CONFIG.comboDepthBonus,
          bossStaggerScale: KEG_EXPLOSION_CONFIG.bossStaggerScale,
          isKeg: true,
        });
      } else {
        const chainRadius =
          TUNING.baseChainRadius *
          (tier === 'golden' ? TUNING.goldenChainRadiusMult : 1.0) *
          (1 +
            chainRank * 0.22 +
            gear.chainRadiusPct +
            stage.chainRadiusPct +
            sy.chainRadiusBonus) *
          chainRadScale;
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
  }

  private checkBossBreak(): void {
    const b = this.boss;
    if (!b.active || b.weakFrames > 0) return;
    if (b.stagger >= b.maxStagger) {
      b.stagger = 0;
      b.breakCount = (b.breakCount ?? 0) + 1;
      b.maxStagger = Math.round(b.maxStagger * 1.35);
      b.weakFrames = Math.round(BOSS_CONFIG.weakDurationSec * 60);
      b.beamTelegraphFrames = 0;
      b.beamActiveFrames = 0;
      b.castPoseFrames = 0;
      const def = b.bossId ? BOSS_MAP[b.bossId] : BOSS_MAP.boss_xuanming;
      this.applyHitStop(TUNING.hitStopBossBreak);
      this.zoomPunchOffset = Math.max(this.zoomPunchOffset, 0.06);
      this.triggerShake(TUNING.shakeBossBreak, 'horizontal');
      this.triggerScreenFlash('#ffd463', 4);
      this.audio.playBossBreak();
      this.vibrate('heavy');
      this.spawnShockwave(b.x, b.y, 128, '#ffd463', 5, 22, 'plasma');
      this.spawnFloatingText(b.x, b.y - 42, def.callouts.break, '#ffd463', 17);
      triggerCalloutBanner(this.streakBanner, '破防斩机!', {
        color: '#ffd463',
        priority: 4,
        durationSec: 0.95,
      });
      if (addFever(this.combatFeel, FEVER_GAINS.bossBreak)) {
        this.onFeverIgnited();
      }
    }
  }

  private damageBoss(
    rawDamage: number,
    tier: ChargeTier,
    fromX: number,
    fromY: number,
    bonusStagger = 0,
    staggerScale = 1,
  ): void {
    const b = this.boss;
    if (!b.active) return;

    const gear = this.getGearStats();
    const armorMult = Math.min(
      2.2,
      1 + getArmorPierceBonus(this.skillRank('armor_pierce')) + gear.staggerPct,
    );
    const def = b.bossId ? BOSS_MAP[b.bossId] : BOSS_MAP.boss_xuanming;

    let dmg: number;
    let extraStagger = 0;
    if (this.bossRuntime) {
      const attackPolarity = this.heroCombat.burstCount % 2 === 0 ? 'yang' : 'yin';
      const filterRes = computeDamageToBoss(
        this.bossRuntime,
        b,
        fromX,
        fromY,
        rawDamage,
        tier === 'golden',
        { attackPolarity },
      );
      if (filterRes.callout) {
        this.spawnFloatingText(
          b.x,
          b.y - 40,
          filterRes.callout,
          filterRes.barrierShattered ? '#ffd463' : def.accentColor,
          14,
        );
      }
      if (filterRes.barrierShattered) {
        this.spawnShockwave(b.x, b.y, 92, '#ffd463', 4, 16);
      }
      if (filterRes.blocked) {
        this.spawnSpark(b.x, b.y, def.accentColor, 5);
        this.checkBossBreak();
        return;
      }
      dmg = filterRes.finalDamage;
      extraStagger = filterRes.staggerBonus;
    } else {
      const weakMult = b.weakFrames > 0 ? BOSS_CONFIG.weakDamageMult : BOSS_CONFIG.nonWeakDamageMult;
      const maxSingleHit = Math.max(45, Math.round(b.maxHp * BOSS_CONFIG.maxSingleHitRatio));
      dmg = Math.min(rawDamage * weakMult, maxSingleHit);
    }

    b.hp -= dmg;
    b.hitFlashFrames = 6;
    spawnDamagePop(
      this.damagePops,
      b.x,
      b.y - 10,
      dmg,
      b.weakFrames > 0 ? 'boss_weak' : tier === 'golden' ? 'golden' : 'normal',
    );

    const angle = Math.atan2(b.y - fromY, b.x - fromX);
    this.spawnHitMark(b.x, b.y, angle, b.weakFrames > 0 ? '#ffd463' : def.accentColor, 24);

    if (b.weakFrames <= 0) {
      const staggerGain =
        ((tier === 'golden' ? 38 : 16) * armorMult + bonusStagger + extraStagger) *
        staggerScale *
        this.cachedShrineMods.bossStaggerMult;
      b.stagger += staggerGain;
      this.checkBossBreak();
    }

    if (b.hp > 0 && !b.phase2 && b.hp <= b.maxHp * BOSS_CONFIG.phase2Threshold) {
      b.phase2 = true;
      b.patternTimer = Math.min(b.patternTimer, 0.9);
      b.hazardCooldownSec = 1.6;
      this.triggerScreenFlash(def.accentColor, 4);
      this.triggerShake(11, 'horizontal');
      this.audio.playBossWarning();
      this.spawnShockwave(b.x, b.y, 150, def.accentColor, 5, 22, 'bagua');
      this.spawnFloatingText(b.x, b.y - 44, def.callouts.phase2, def.accentColor, 17);
      this.spawnBossHazardsAroundPlayer(3);
    }

    if (b.hp <= 0) {
      b.hp = 0;
      this.onBossDefeated();
    }
  }

  private onBossDefeated(): void {
    const b = this.boss;
    const def = b.bossId ? BOSS_MAP[b.bossId] : BOSS_MAP.boss_xuanming;
    b.active = false;
    this.bossRuntime = null;
    this.bossIntroFrames = 0;
    this.bullets = [];
    this.enemies = [];
    this.groundHazards = [];
    this.pendingChains = [];
    this.pendingEchoes = [];

    this.score += Math.round(BOSS_CONFIG.score * def.scoreMult * b.scaleWave);
    this.stonesEarnedThisRun += Math.round(BOSS_CONFIG.stones * def.stonesMult * b.scaleWave);
    this.ironEarnedThisRun += 3;
    this.crystalEarnedThisRun += 2;
    this.coreEarnedThisRun += 2;
    this.applyHitStop(TUNING.hitStopBossKill);
    this.zoomPunchOffset = Math.max(this.zoomPunchOffset, 0.08);
    this.triggerShake(16, 'horizontal');
    this.triggerScreenFlash('#ffffff', 5);
    this.vibrate('heavy');
    this.spawnExplosion(b.x, b.y, '#ffd463', 2.2);
    this.spawnShockwave(b.x, b.y, 190, '#ffd463', 6, 28, 'plasma');

    if (this.mode === 'chapter1') {
      this.audio.playVictory();
      this.finalizeRun(true);
    } else {
      // Endless mode advances into the next tribulation wave!
      this.audio.playBossBreak();
      this.spawnFloatingText(b.x, b.y - 20, `${def.name}伏诛 · 再入新劫!`, '#ffd463', 16);
      this.enterWave(this.waveNumber + 1);
    }
  }

  private sweepDeadEnemies(tier: ChargeTier, chainDepth = 0): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e || e.hp > 0) continue;
      this.enemies.splice(i, 1);
      this.onEnemyKilled(e, tier, chainDepth);
    }
  }

  private triggerHeroBurstSignature(
    hero: HeroDef,
    radius: number,
    _baseDmg: number,
    dmg: number,
    tier: ChargeTier,
  ): void {
    const p = this.player;
    this.heroBurstCount += 1;

    const heroRes = onHeroBurst(this.heroCombat, {
      playerX: p.x,
      playerY: p.y,
      blastRadius: radius,
      blastDamage: dmg,
      chargeRatio: p.chargeRatio,
      isGolden: tier === 'golden',
      stage: p.evolutionStage,
      enemies: this.enemies,
      bullets: this.bullets,
      playerHp: p.hp,
      playerMaxHp: p.maxHp,
    });

    if (heroRes.healHp > 0) {
      p.hp = Math.min(p.maxHp, p.hp + heroRes.healHp);
      this.spawnShockwave(p.x, p.y, Math.max(76, radius * 0.85), '#76e07f', 3.5, 22, 'heal');
    }
    if (heroRes.spawnedTsunami && heroRes.callout) {
      this.spawnShockwave(p.x, p.y, Math.max(82, radius * 0.9), '#ffd463', 4, 20, 'crit');
    }
    if (heroRes.clearedBulletCount > 0) {
      this.score += heroRes.clearedBulletCount * 10;
      this.audio.playBulletErase();
    }
    if (heroRes.callout) {
      this.spawnFloatingText(p.x, p.y - 36, heroRes.callout, hero.accentColor, 15);
    }

    if (heroRes.damagedEnemyIds.length > 0) {
      for (const id of heroRes.damagedEnemyIds) {
        const enemy = this.enemies.find((e) => e.id === id);
        if (enemy) {
          this.spawnHitMark(
            enemy.x,
            enemy.y,
            Math.atan2(enemy.y - p.y, enemy.x - p.x),
            hero.primaryColor,
            15,
          );
        }
      }
      this.sweepDeadEnemies(tier, 0);
    }

    // Apply hero burst signatures against Boss / Heart-Demon Elite too
    if (!WECHAT_COMPLIANCE && hero.id === 'teyoupu' && this.boss.active) {
      const reach =
        Math.max(110, radius * 1.55) * (heroRes.spotlightSurge ? 1.25 : 1);
      if (dist(p.x, p.y, this.boss.x, this.boss.y) <= reach + this.boss.radius) {
        this.damageBoss(dmg * (tier === 'golden' ? 0.55 : 0.35), tier, p.x, p.y, 0, 0.4);
      }
    } else if (!WECHAT_COMPLIANCE && hero.id === 'teyoupu' && this.tribulation.heartDemon) {
      const reach =
        Math.max(110, radius * 1.55) * (heroRes.spotlightSurge ? 1.25 : 1);
      const demon = this.tribulation.heartDemon;
      if (dist(p.x, p.y, demon.x, demon.y) <= reach + demon.radius) {
        this.hitHeartDemon(dmg * 0.45, tier === 'golden', p.x, p.y);
      }
    } else if (hero.id === 'manong') {
      const lastSlice = this.heroCombat.glitchSlices[this.heroCombat.glitchSlices.length - 1];
      if (lastSlice) {
        if (
          this.boss.active &&
          Math.abs(this.boss.x - lastSlice.x) <= lastSlice.halfW + this.boss.radius &&
          Math.abs(this.boss.y - lastSlice.y) <= lastSlice.halfH + this.boss.radius
        ) {
          this.damageBoss(dmg * 0.65, tier, p.x, p.y, 0, 0.4);
        }
        const demon = this.tribulation.heartDemon;
        if (
          demon &&
          Math.abs(demon.x - lastSlice.x) <= lastSlice.halfW + demon.radius &&
          Math.abs(demon.y - lastSlice.y) <= lastSlice.halfH + demon.radius
        ) {
          this.hitHeartDemon(dmg * 0.65, tier === 'golden', p.x, p.y);
        }
      }
    }
  }

  private updateHeroEntities(): void {
    const p = this.player;
    const hero = this.getSelectedHero();

    const tickRes = tickHeroCombatEffects(
      this.heroCombat,
      this.enemies,
      this.bullets,
      FIXED_DT,
      p.x,
      p.y,
      () => this.rand(),
    );
    this.heroEnemySpeedMults = tickRes.enemySpeedMultipliers;

    if (!WECHAT_COMPLIANCE) for (const slam of tickRes.slamsResolved) {
      const col = slam.isOrbitalLaser ? '#48e5ff' : '#8bf0ff';
      this.spawnShockwave(
        slam.x,
        slam.y,
        slam.radius,
        col,
        slam.isOrbitalLaser ? 4.5 : 3,
        slam.isOrbitalLaser ? 22 : 16,
        'plasma',
      );
      this.spawnExplosion(slam.x, slam.y, col, slam.isOrbitalLaser ? 1.35 : 0.85);
      if (slam.isOrbitalLaser) {
        this.spawnHeavenStrike(slam.x, slam.y, 44, '#48e5ff');
        this.audio.playBurstMid();
      }
      const slamDmg = this.computeBaseBlastDamage() * (slam.isOrbitalLaser ? 1.45 : 0.9);
      if (
        this.phase === 'PLAYING' &&
        this.boss.active &&
        dist(slam.x, slam.y, this.boss.x, this.boss.y) <= slam.radius + this.boss.radius
      ) {
        this.damageBoss(slamDmg, slam.isOrbitalLaser ? 'golden' : 'mid', slam.x, slam.y, 0, 0.45);
      }
      if (
        this.phase === 'PLAYING' &&
        this.tribulation.heartDemon &&
        dist(slam.x, slam.y, this.tribulation.heartDemon.x, this.tribulation.heartDemon.y) <=
          slam.radius + this.tribulation.heartDemon.radius
      ) {
        this.hitHeartDemon(slamDmg, slam.isOrbitalLaser, slam.x, slam.y);
      }
    }

    if (tickRes.tsunamiClearedBullets > 0) {
      this.score += tickRes.tsunamiClearedBullets * 10;
      this.audio.playBulletErase();
    }
    for (const crit of tickRes.mahjongCrits) {
      const enemy = this.enemies.find((e) => e.id === crit.enemyId);
      if (enemy) {
        this.spawnFloatingText(enemy.x, enemy.y - 24, `${crit.tag}!`, '#ffd463', 15);
      }
    }
    for (const wave of this.heroCombat.tileTsunamis) {
      if (
        this.phase === 'PLAYING' &&
        this.boss.active &&
        dist(wave.x, wave.y, this.boss.x, this.boss.y) <= wave.halfWidth + this.boss.radius &&
        !wave.hitEnemyIds.includes(-1)
      ) {
        wave.hitEnemyIds.push(-1);
        this.damageBoss(wave.damage, 'mid', wave.x, wave.y, 0, 0.45);
      }
      if (
        this.phase === 'PLAYING' &&
        this.tribulation.heartDemon &&
        dist(wave.x, wave.y, this.tribulation.heartDemon.x, this.tribulation.heartDemon.y) <=
          wave.halfWidth + this.tribulation.heartDemon.radius &&
        !wave.hitEnemyIds.includes(-2)
      ) {
        wave.hitEnemyIds.push(-2);
        this.hitHeartDemon(wave.damage, false, wave.x, wave.y);
      }
    }

    if (
      tickRes.slamsResolved.length > 0 ||
      tickRes.onsenTickedEnemyIds.length > 0 ||
      tickRes.tsunamiHitEnemyIds.length > 0
    ) {
      this.sweepDeadEnemies('mid', 0);
    }
    if (this.phase !== 'PLAYING') return;

    // Orbiting Mahjong Wind Tiles (發财君)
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
          this.damageBoss(tileDmg, 'mid', tileX, tileY, 0, 0.25);
          if (this.phase !== 'PLAYING') return;
        }
      }
    }

    // Onsen Slow Aura while charging (卡皮不拉)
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
        this.applyBurstImpact(
          echo.x,
          echo.y,
          echo.radius,
          echo.damage,
          'mid',
          true,
          false,
          echo.bossStaggerScale ?? 1,
        );
        if (this.phase !== 'PLAYING') break;
        if (!echo.skipEchoArc && this.activeAwakenings.has('thunder_sword_echo')) {
          const arcRange = echo.radius * AWAKENING_TUNING.echoArcRangeMult;
          const arcDmg = echo.damage * AWAKENING_TUNING.echoArcDmgRatio;
          let fired = 0;
          for (let ei = this.enemies.length - 1; ei >= 0 && fired < AWAKENING_TUNING.echoArcCount; ei--) {
            const e = this.enemies[ei];
            if (!e || dist(echo.x, echo.y, e.x, e.y) > arcRange) continue;
            fired += 1;
            this.spawnChainArc(echo.x, echo.y, e.x, e.y, '#d4a6ff');
            this.damageEnemy(
              e,
              arcDmg,
              'mid',
              echo.x,
              echo.y,
              AWAKENING_TUNING.echoChainDepthBonus,
            );
            ei = Math.min(ei, this.enemies.length);
          }
          if (
            fired < AWAKENING_TUNING.echoArcCount &&
            this.boss.active &&
            dist(echo.x, echo.y, this.boss.x, this.boss.y) <= arcRange + this.boss.radius
          ) {
            this.spawnChainArc(echo.x, echo.y, this.boss.x, this.boss.y, '#d4a6ff');
            this.damageBoss(
              arcDmg,
              'mid',
              echo.x,
              echo.y,
              0,
              AWAKENING_TUNING.echoArcBossStaggerScale,
            );
          }
        }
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
        const usePlasma = ch.isKeg || ch.comboDepth >= 3;
        this.spawnShockwave(
          ch.x,
          ch.y,
          ch.radius,
          ch.isKeg ? '#ff6b4a' : '#a985ff',
          ch.isKeg ? 4.5 : 2.5,
          ch.isKeg ? 18 : 12,
          usePlasma ? 'plasma' : 'ring',
        );

        const impact = computeChainPopImpact(ch.comboDepth);
        if (impact) {
          this.triggerShake(impact.shakeMag, 'mixed');
          if (impact.hitStopFrames > 0) this.applyHitStop(impact.hitStopFrames);
          if (impact.haptic) this.vibrate(impact.haptic);
        }

        // Erase nearby bullets on chain pop (score + audio + Fever feed)
        let chainErased = 0;
        for (let bi = this.bullets.length - 1; bi >= 0; bi--) {
          const b = this.bullets[bi];
          if (!b) continue;
          if (dist(ch.x, ch.y, b.x, b.y) <= ch.radius) {
            this.bullets.splice(bi, 1);
            chainErased += 1;
            this.spawnSpark(b.x, b.y, ch.isKeg ? '#ffd463' : '#a985ff', 3);
          }
        }
        if (chainErased > 0) {
          this.score += chainErased * 10;
          this.audio.playBulletErase(chainErased);
          if (addFever(this.combatFeel, chainErased * FEVER_GAINS.chainBulletErase)) {
            this.onFeverIgnited();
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
              ch.isKeg ? '#ff8a5c' : ch.comboDepth >= 2 ? '#ffd463' : '#68d5e8',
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
            ch.isKeg ? '#ff8a5c' : ch.comboDepth >= 2 ? '#ffd463' : '#68d5e8',
          );
          this.damageBoss(
            ch.damage * 0.75,
            'mid',
            ch.x,
            ch.y,
            0,
            ch.bossStaggerScale ?? 0.2,
          );
        }

        if (this.phase !== 'PLAYING') break;
        i = Math.min(i, this.pendingChains.length);
      }
    }
  }

  private updateDecoys(): void {
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const d = this.decoys[i];
      d.lifeFrames -= 1;
      if (d.lifeFrames <= 0) {
        this.decoys.splice(i, 1);
        if (this.activeAwakenings.has('decoy_bell_bomb')) {
          this.triggerDecoyBlast(d.x, d.y);
          if (this.phase !== 'PLAYING') break;
        }
      }
    }
  }

  private updateWaveDirector(): void {
    if (this.waveBannerTimer > 0) this.waveBannerTimer -= FIXED_DT;
    const def = this.getCurrentWaveDef();
    const inActiveTribulation = this.tribulation.active && this.tribulation.mode === 'active';

    if (!def.isBossWave && !inActiveTribulation) {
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
    const dm = this.getDailyModifiers();
    const sm = this.cachedShrineMods;
    const baseMaxConcurrent = Math.max(1, Math.round(pacing.maxConcurrent * dm.maxConcurrentMult));
    const effectiveMaxConcurrent = inActiveTribulation
      ? Math.max(1, Math.floor(baseMaxConcurrent * 0.5))
      : baseMaxConcurrent;
    const effectiveSpawnInterval =
      (inActiveTribulation ? pacing.spawnIntervalSec * 2 : pacing.spawnIntervalSec) *
      sm.spawnIntervalMult;
    const ddaCooldownMult = this.isLowHpReliefActive() ? 1.15 : 1;

    this.spawnCooldown -= FIXED_DT;
    const effDur = this.getEffectiveWaveDuration(def);
    // Anti-Lull boost for fast clearers without overriding test sentinel cooldowns (> 10)
    if (
      !def.isBossWave &&
      !inActiveTribulation &&
      this.enemies.length <= 1 &&
      this.spawnCooldown > ANTI_LULL_COOLDOWN_SEC &&
      this.spawnCooldown <= 10 &&
      this.waveTimer < effDur - 1.2
    ) {
      this.spawnCooldown = ANTI_LULL_COOLDOWN_SEC;
    }
    if (this.spawnCooldown <= 0 && this.enemies.length < effectiveMaxConcurrent) {
      this.spawnCooldown = effectiveSpawnInterval * ddaCooldownMult;
      const room = effectiveMaxConcurrent - this.enemies.length;
      const batch = inActiveTribulation
        ? Math.max(1, Math.floor(pacing.batchSize * 0.5))
        : pacing.batchSize;
      this.spawnEnemyBatch(Math.min(batch, room));
    }

    // Mid-wave micro-encounters (keg / treasure imp / formation rush / mini-elite)
    let activeKegs = 0;
    let activeImps = 0;
    for (const e of this.enemies) {
      if (e.specialKind === 'keg') activeKegs += 1;
      else if (e.specialKind === 'treasure_imp') activeImps += 1;
    }
    const encRes = stepWaveEncounters(this.encounterState, {
      dt: FIXED_DT,
      waveProgress: def.isBossWave ? 1 : clamp(1 - this.waveTimer / Math.max(1, effDur), 0, 1),
      isBossWave: Boolean(def.isBossWave),
      inActiveTribulation,
      spawnCooldown: this.spawnCooldown,
      enemyCount: this.enemies.length,
      maxConcurrent: effectiveMaxConcurrent,
      activeKegCount: activeKegs,
      activeImpCount: activeImps,
      playerX: this.player.x,
      playerY: this.player.y,
      worldWidth: this.camera.worldWidth,
      worldHeight: this.camera.worldHeight,
      worldPadding: WORLD_CONFIG.padding,
      kegIntervalMult: dm.kegSpawnMult > 1 ? 1 / dm.kegSpawnMult : 1,
      kegMaxConcurrent: dm.kegSpawnMult > 1 ? 4 : KEG_EXPLOSION_CONFIG.maxConcurrent,
      rand: () => this.rand(),
    });
    if (encRes.banner) {
      triggerCalloutBanner(this.streakBanner, encRes.banner.text, {
        color: encRes.banner.color,
        priority: 4,
        durationSec: 1.1,
      });
    }
    for (let si = 0; si < encRes.spawns.length; si++) {
      this.spawnSingleEnemy(encRes.spawns[si].archetype, undefined, encRes.spawns[si]);
    }
    this.rushWarningDirAngle =
      this.encounterState.rushWarned &&
      !this.encounterState.rushSpawned &&
      this.encounterState.rushFormation !== 'ring'
        ? this.encounterState.rushAngle
        : null;
  }

  private spawnEnemyBatch(count: number): void {
    const weights =
      this.mode === 'endless'
        ? getEndlessBiomeWeights(this.waveNumber).weights
        : this.getCurrentWaveDef().weights;
    for (let i = 0; i < count; i++) {
      const arch = this.pickWeightedArchetype(weights);
      this.spawnSingleEnemy(arch);
    }
  }

  private pickWeightedArchetype(
    weights: Partial<Record<EnemyArchetypeId, number>>,
  ): EnemyArchetypeId {
    const bias = BIOME_MAP[this.activeBiome].enemyWeightBias;
    const ironMult = this.getDailyModifiers().ironWeightMult;
    const entries = Object.entries(weights) as [EnemyArchetypeId, number][];
    let total = 0;
    for (const [id, w] of entries) {
      total += w * (bias[id] ?? 1.0) * (id === 'iron' ? ironMult : 1);
    }
    let roll = this.rand() * Math.max(1, total);
    for (const [id, w] of entries) {
      roll -= w * (bias[id] ?? 1.0) * (id === 'iron' ? ironMult : 1);
      if (roll <= 0) return id;
    }
    return 'moth';
  }

  private spawnSingleEnemy(
    archetype: EnemyArchetypeId,
    posOverride?: { x: number; y: number },
    spec?: EncounterSpawnSpec,
  ): void {
    const cfg = ENEMY_ARCHETYPES[archetype];
    const biomeCfg = BIOME_MAP[this.activeBiome];
    const minPad = WORLD_CONFIG.padding + 12;
    let x = 0;
    let y = 0;
    const targetPos = posOverride ?? (spec ? { x: spec.x, y: spec.y } : undefined);
    if (targetPos) {
      x = clamp(targetPos.x, minPad, this.camera.worldWidth - minPad);
      y = clamp(targetPos.y, minPad, this.camera.worldHeight - minPad);
    } else {
      const camLeft = this.camera.x;
      const camTop = this.camera.y;
      const zoom = Math.max(0.5, this.camera.zoom || 1);
      const camW = this.viewport.width / zoom;
      const camH = this.viewport.height / zoom;
      const edge = Math.floor(this.rand() * 4);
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
    }

    const pacing = this.getWavePacing();
    const waveHpScale =
      (1 + (this.waveNumber - 1) * 0.14) *
      biomeCfg.hpMult *
      this.getDailyModifiers().enemyHpMult *
      (spec?.hpMult ?? 1);
    const hp = Math.max(1, Math.round(cfg.hp * waveHpScale));

    this.enemies.push({
      id: this.nextEntityId++,
      archetype,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: cfg.radius * (spec?.radiusMult ?? 1),
      hp,
      maxHp: hp,
      speed:
        cfg.speed *
        biomeCfg.speedMult *
        pacing.enemySpeedMult *
        this.cachedShrineMods.enemySpeedMult *
        (spec?.speedMult ?? 1),
      armorBroken: false,
      hitFlashFrames: 0,
      aiTimer: 0.7 + this.rand() * 1.1 + (spec?.telegraphBonusFrames ? spec.telegraphBonusFrames / 60 : 0),
      telegraphFrames: 0,
      telegraphAngle: 0,
      dashingFrames: 0,
      dashVx: 0,
      dashVy: 0,
      lockedByRing: false,
      facing: 1,
      attackPoseFrames: 0,
      specialKind: spec?.specialKind,
      affix: spec?.affix,
      fleeTimerSec: spec?.fleeTimerSec,
      impChipsLeft: spec?.impChipsLeft,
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
      const heroSlowMult = this.heroEnemySpeedMults[e.id] ?? 1;
      const enrageMult = (e.enragedFrames ?? 0) > 0 ? TUNING.afkEnrageSpeedMult : 1;
      const speedMult = Math.min(slowMult, heroSlowMult) * enrageMult;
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
        if (this.worldProps.length > 0) {
          const bonk = checkDashBonkTerrain(e, this.worldProps);
          if (bonk) {
            e.slowFrames = Math.max(e.slowFrames ?? 0, bonk.stunFrames);
            this.spawnShockwave(bonk.pushX, bonk.pushY, 36, '#9a7bff', 2.5, 12);
            this.spawnFloatingText(e.x, e.y - 22, '撞柱晕眩!', '#9a7bff', 13);
            const killedByBonk = this.damageEnemy(
              e,
              bonk.impactDamage,
              'mid',
              bonk.pushX,
              bonk.pushY,
              0,
            );
            if (killedByBonk) {
              i = Math.min(i, this.enemies.length) - 1;
              continue;
            }
          }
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
          const desiredDist =
            ENEMY_ARCHETYPES[e.archetype].desiredDist ?? (e.archetype === 'feather' ? 155 : 132);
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
        } else if (e.specialKind === 'treasure_imp') {
          e.fleeTimerSec = (e.fleeTimerSec ?? TREASURE_IMP_REWARD.fleeDurationSec) - FIXED_DT;
          if (e.fleeTimerSec <= 0) {
            this.spawnSpark(e.x, e.y, '#ffd463', 8);
            this.spawnFloatingText(e.x, e.y - 18, '灵童遁走!', '#ffd463', 13);
            this.enemies.splice(i, 1);
            i -= 1;
            continue;
          }
          const awayX = -(dx / d);
          const awayY = -(dy / d);
          const strafe = Math.sin(this.simTimeSec * 2.4 + e.id) * 0.55;
          const vx = (awayX - awayY * strafe) * e.speed * speedMult;
          const vy = (awayY + awayX * strafe) * e.speed * speedMult;
          e.x += vx * FIXED_DT;
          e.y += vy * FIXED_DT;
          if (Math.abs(vx) > 4) e.facing = vx >= 0 ? 1 : -1;
        } else if (e.specialKind === 'keg') {
          let gx = 0;
          let gy = 0;
          let cnt = 0;
          for (const other of this.enemies) {
            if (
              other &&
              other !== e &&
              other.specialKind !== 'keg' &&
              dist(e.x, e.y, other.x, other.y) <= KEG_EXPLOSION_CONFIG.clusterSteerRange
            ) {
              gx += other.x;
              gy += other.y;
              cnt += 1;
            }
          }
          let dirX = dx / d;
          let dirY = dy / d;
          if (cnt > 0) {
            const cx = gx / cnt - e.x;
            const cy = gy / cnt - e.y;
            const cd = Math.max(1, Math.hypot(cx, cy));
            dirX = dirX * 0.45 + (cx / cd) * 0.55;
            dirY = dirY * 0.45 + (cy / cd) * 0.55;
            const nd = Math.max(1, Math.hypot(dirX, dirY));
            dirX /= nd;
            dirY /= nd;
          }
          e.x += dirX * e.speed * FIXED_DT * speedMult;
          e.y += dirY * e.speed * FIXED_DT * speedMult;
          if (Math.abs(dirX) > 0.1) e.facing = dirX >= 0 ? 1 : -1;
        } else {
          // moth & iron march directly
          e.x += (dx / d) * e.speed * FIXED_DT * speedMult;
          e.y += (dy / d) * e.speed * FIXED_DT * speedMult;
          if (Math.abs(dx) > 4) {
            e.facing = dx >= 0 ? 1 : -1;
          }
        }
      }

      // Soft keep-in-bounds & smooth terrain sliding around solid landmarks
      if (this.worldProps.length > 0) {
        const col = resolveCircleTerrainCollision(e.x, e.y, e.radius, this.worldProps);
        e.x = col.x;
        e.y = col.y;
      }
      e.x = clamp(e.x, boundPad, this.camera.worldWidth - boundPad);
      e.y = clamp(e.y, boundPad, this.camera.worldHeight - boundPad);

      // Player contact check (treasure imp deals zero contact damage)
      if (e.specialKind !== 'treasure_imp' && dist(e.x, e.y, p.x, p.y) < e.radius + p.radius - 2) {
        const shouldBreak = p.invulnFrames <= 0 && this.phase === 'PLAYING';
        this.damagePlayer(e.x, e.y);
        if (shouldBreak || this.phase !== 'PLAYING') {
          break;
        }
      } else if (e.archetype === 'bolt') {
        const graze = evaluateDashGraze(
          this.combatFeel,
          e,
          p.x,
          p.y,
          p.radius,
          p.chargeRatio,
          this.getSweetSpotThreshold(),
          p.charging,
        );
        if (graze) this.applyGrazeResult(graze);
      }
    }
  }

  private updateBoss(): void {
    const b = this.boss;
    if (!b.active) return;

    if (this.bossIntroFrames > 0) {
      this.bossIntroFrames -= 1;
      return;
    }

    if (!this.bossRuntime || this.bossRuntime.bossId !== (b.bossId ?? 'boss_xuanming')) {
      this.bossRuntime = createBossEncounterRuntime(
        b.bossId ?? 'boss_xuanming',
        b,
        this.camera.worldWidth,
        this.camera.worldHeight,
      );
    }

    const stepRes = stepBossAi({
      boss: b,
      runtime: this.bossRuntime,
      playerX: this.player.x,
      playerY: this.player.y,
      playerRadius: this.player.radius,
      worldWidth: this.camera.worldWidth,
      worldHeight: this.camera.worldHeight,
      worldPadding: WORLD_CONFIG.padding,
      simTimeSec: this.simTimeSec,
      enemyCount: this.enemies.length,
      dt: FIXED_DT,
      rand: () => this.rand(),
      isSheltered: (px, py, bx, by) =>
        isShelteredByProp(px, py, bx, by, this.worldProps, 'any'),
      hitsObsidianPillar: (bx, by, radius) =>
        checkBossChargeHitProp(
          bx,
          by,
          radius,
          this.worldProps,
          this.activeBiome !== 'volcano',
        ) !== null,
    });

    for (const bullet of stepRes.bullets) {
      this.spawnBullet(
        bullet.x,
        bullet.y,
        bullet.angle,
        bullet.speed,
        bullet.color,
        bullet.radius,
      );
    }

    for (const hz of stepRes.hazards) {
      if (this.groundHazards.length < 6) {
        const pad = WORLD_CONFIG.padding + hz.radius;
        this.groundHazards.push({
          id: this.nextEntityId++,
          x: clamp(hz.x, pad, Math.max(pad, this.camera.worldWidth - pad)),
          y: clamp(hz.y, pad, Math.max(pad, this.camera.worldHeight - pad)),
          radius: hz.radius,
          warnFrames: hz.warnFrames,
          maxWarnFrames: hz.warnFrames,
          flashFrames: 0,
          source: 'boss',
        });
      }
    }

    for (const minion of stepRes.minions) {
      if (this.enemies.length < 8) {
        this.spawnSingleEnemy(minion.archetype, { x: minion.x, y: minion.y });
      }
    }

    if (stepRes.pushVelocity.vx !== 0 || stepRes.pushVelocity.vy !== 0) {
      this.movePlayerBy(
        stepRes.pushVelocity.vx * FIXED_DT,
        stepRes.pushVelocity.vy * FIXED_DT,
      );
    }

    if (stepRes.callout) {
      this.spawnFloatingText(
        b.x,
        b.y - 44,
        stepRes.callout.text,
        stepRes.callout.color,
        15,
      );
    }

    if (stepRes.shockwave) {
      this.spawnShockwave(
        stepRes.shockwave.x,
        stepRes.shockwave.y,
        stepRes.shockwave.radius,
        stepRes.shockwave.color,
        4,
        18,
      );
    }

    if (stepRes.shakeIntensity > 0) {
      this.triggerShake(stepRes.shakeIntensity, 'horizontal');
    }

    if (stepRes.selfStunFrames > 0) {
      this.audio.playBossBreak();
      this.vibrate('heavy');
      this.hitStopFrames = Math.max(this.hitStopFrames, TUNING.hitStopBossBreak);
    }

    if (stepRes.staggerDelta > 0) {
      this.checkBossBreak();
    }

    if (stepRes.directPlayerHit) {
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

      const hasThunderBreak = this.activeAwakenings.has('thunder_armor_break');
      const splashArmorBreak = (sx: number, sy: number, skipId: number): void => {
        if (!hasThunderBreak) return;
        const sr = AWAKENING_TUNING.pierceThunderSplashRadius;
        this.spawnShockwave(sx, sy, sr, '#ffba66', 2.6, 12);
        for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
          const oe = this.enemies[ei];
          if (!oe || oe.id === skipId || dist(sx, sy, oe.x, oe.y) > sr + oe.radius) continue;
          this.damageEnemy(oe, Math.round(strikeDmg * 0.25), 'golden', sx, sy, 0);
          ei = Math.min(ei, this.enemies.length);
        }
      };

      if (hitBoss && this.boss.active) {
        const tx = this.boss.x;
        const ty = this.boss.y;
        this.spawnHeavenStrike(tx, ty, 38, '#ffe07a');
        this.spawnShockwave(tx, ty, 52, '#ffe07a', 3, 14);
        const bossDmg =
          hasThunderBreak && this.boss.weakFrames > 0
            ? Math.round(strikeDmg * AWAKENING_TUNING.pierceThunderBossWeakMult)
            : strikeDmg;
        this.damageBoss(bossDmg, 'golden', px, py, 28 * rank);
        splashArmorBreak(tx, ty, -1);
      } else if (targetEnemy && this.enemies.includes(targetEnemy)) {
        struckEnemyIds.add(targetEnemy.id);
        const tx = targetEnemy.x;
        const ty = targetEnemy.y;
        const tid = targetEnemy.id;
        this.spawnHeavenStrike(tx, ty, 38, '#ffe07a');
        this.spawnShockwave(tx, ty, 52, '#ffe07a', 3, 14);
        this.damageEnemy(targetEnemy, strikeDmg, 'golden', px, py, 0);
        splashArmorBreak(tx, ty, tid);
      } else {
        const ang = (s / strikeCount) * Math.PI * 2;
        const pad = WORLD_CONFIG.padding;
        const tx = clamp(px + Math.cos(ang) * 76, pad, Math.max(pad, this.camera.worldWidth - pad));
        const ty = clamp(py + Math.sin(ang) * 76, pad, Math.max(pad, this.camera.worldHeight - pad));
        this.spawnHeavenStrike(tx, ty, 38, '#ffe07a');
        this.spawnShockwave(tx, ty, 52, '#ffe07a', 3, 14);
        splashArmorBreak(tx, ty, -1);
      }
    }
  }

  private triggerMyriadSwords(px: number, py: number, baseDmg: number): void {
    const rank = this.skillRank('myriad_swords');
    if (rank <= 0) return;
    const hasAwakening = this.activeAwakenings.has('myriad_golden_window');
    const count = 3 + rank * 2 + (hasAwakening ? AWAKENING_TUNING.myriadBonusSwords : 0);
    const dmg = Math.round(baseDmg * (0.7 + rank * 0.25));
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      this.spawnNeedle(
        px + Math.cos(ang) * 20,
        py + Math.sin(ang) * 20,
        dmg,
        'priority_boss_elite',
        'needle',
        hasAwakening ? '#ffd966' : undefined,
        0.2,
        hasAwakening,
      );
    }
  }

  private spawnBullet(
    x: number,
    y: number,
    angle: number,
    speed: number,
    color: string,
    radius: number,
  ): void {
    if (this.bullets.length >= TUNING.maxActiveBullets) return;
    const ddaSpeedMult = this.isLowHpReliefActive() ? 0.88 : 1;
    const effSpeed = speed * ddaSpeedMult * this.getDailyModifiers().bulletSpeedMult;
    this.bullets.push({
      id: this.nextEntityId++,
      x,
      y,
      vx: Math.cos(angle) * effSpeed,
      vy: Math.sin(angle) * effSpeed,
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

      if (this.worldProps.length > 0) {
        const terrainHit = bulletHitsTerrain(b.x, b.y, b.radius, this.worldProps);
        if (terrainHit) {
          this.bullets.splice(i, 1);
          this.spawnSpark(terrainHit.impactX, terrainHit.impactY, b.color, 3);
          continue;
        }
      }

      if (dist(b.x, b.y, p.x, p.y) < b.radius + p.radius - 3) {
        const shouldBreak = p.invulnFrames <= 0 && this.phase === 'PLAYING';
        this.bullets.splice(i, 1);
        this.damagePlayer(b.x, b.y);
        if (shouldBreak) break;
      } else {
        const graze = evaluateBulletGraze(
          this.combatFeel,
          b,
          p.x,
          p.y,
          p.radius,
          p.chargeRatio,
          this.getSweetSpotThreshold(),
          p.charging,
        );
        if (graze) this.applyGrazeResult(graze);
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
    bossStaggerScale?: number,
    refundCharge?: boolean,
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
      bossStaggerScale,
      refundCharge,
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
      if (!hit && this.bossRuntime && this.boss.active && this.bossRuntime.totems.length > 0) {
        for (const totem of this.bossRuntime.totems) {
          if (dist(n.x, n.y, totem.x, totem.y) <= totem.radius + 8) {
            const tRes = damageBossTotem(this.bossRuntime, this.boss, totem.id, n.damage, false);
            if (tRes.hit) {
              this.spawnHitMark(totem.x, totem.y, Math.atan2(totem.y - n.y, totem.x - n.x), '#d8b366', 14);
              if (tRes.destroyed) {
                this.spawnExplosion(totem.x, totem.y, '#d8b366', 1.1);
                if (tRes.callout) this.spawnFloatingText(totem.x, totem.y - 24, tRes.callout, '#ffd463', 14);
                this.checkBossBreak();
              }
              hit = true;
              break;
            }
          }
        }
      }
      if (!hit && this.boss.active && dist(n.x, n.y, this.boss.x, this.boss.y) <= this.boss.radius + 8) {
        this.damageBoss(n.damage, 'mid', n.x, n.y, 0, n.bossStaggerScale ?? 0.2);
        hit = true;
      }
      if (
        !hit &&
        this.tribulation.active &&
        this.tribulation.mode === 'active' &&
        this.tribulation.heartDemon &&
        dist(n.x, n.y, this.tribulation.heartDemon.x, this.tribulation.heartDemon.y) <=
          this.tribulation.heartDemon.radius + 8
      ) {
        this.hitHeartDemon(n.damage, false, n.x, n.y);
        hit = true;
      }
      if (hit) {
        if (n.refundCharge && this.player.charging && this.activeAwakenings.has('myriad_golden_window')) {
          const room = AWAKENING_TUNING.myriadChargeRefundCap - this.myriadRefundThisCycle;
          if (room > 0) {
            const gain = Math.min(room, AWAKENING_TUNING.myriadChargeRefundPerHit);
            this.myriadRefundThisCycle += gain;
            this.player.chargeRatio = Math.min(0.995, this.player.chargeRatio + gain);
          }
        }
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
      TUNING.xpMagnetRadius *
      (1 + this.skillRank('stone_magnet') * 0.4 + gear.magnetPct) *
      getCombatFeelMultipliers(this.combatFeel).magnetMult;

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
        const xpGain = Math.max(
          1,
          Math.round(orb.xp * (1 + getLingmaiXpBonus(this.metaLevel('lingmai')))),
        );
        if (orb.stones > 0) {
          this.stonesEarnedThisRun += orb.stones;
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
    if (
      this.phase !== 'PLAYING' ||
      this.boss.active ||
      this.tribulation.active ||
      this.isTribulationPendingAltar()
    ) {
      return;
    }
    const nextLv = this.getNextEvolutionLevel();
    if (nextLv === null || this.player.level < nextLv) return;

    const targetStage = (this.player.evolutionStage + 1) as EvolutionStage;
    const spot = this.pickTribulationAltarSpot();

    this.tribulation = createTribulationTrial({
      targetStage,
      heroId: this.getSelectedHero().id,
      currentStage: this.player.evolutionStage,
      wave: this.waveNumber,
      altarX: spot.x,
      altarY: spot.y,
      altarRadius: TRIBULATION_CONFIG.altarRadius,
      worldWidth: this.camera.worldWidth,
      worldHeight: this.camera.worldHeight,
      worldPadding: WORLD_CONFIG.padding,
      tribulationBonus: this.getGearStats().tribulationBonus,
    });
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

  private hitHeartDemon(dmg: number, isGolden: boolean, fromX: number, fromY: number): void {
    const demon = this.tribulation.heartDemon;
    if (!demon || !this.tribulation.active || this.tribulation.mode !== 'active') return;
    const res = damageHeartDemon(this.tribulation, dmg, isGolden);
    if (!res.hit) return;

    this.spawnHitMark(
      demon.x,
      demon.y,
      Math.atan2(demon.y - fromY, demon.x - fromX),
      isGolden ? '#ffd463' : TRIBULATION_CONFIG.heartDemonAuraColor,
      isGolden ? 20 : 14,
    );
    if (res.interruptedTelegraph) {
      this.spawnFloatingText(demon.x, demon.y - 28, '金阵破招!', '#ffd463', 14);
    }
    if (res.defeated && res.reward) {
      this.applyTribulationCompletion(res.reward);
    }
  }

  private updateTribulation(): void {
    const t = this.tribulation;
    if (t.mode === 'altar_wait' && t.altarX <= 0) {
      this.checkTribulationTrigger();
      return;
    }

    const events = tickTribulationTrial(
      t,
      {
        x: this.player.x,
        y: this.player.y,
        radius: this.player.radius,
        hp: this.player.hp,
        maxHp: this.player.maxHp,
        shield: this.player.shield,
        invulnFrames: this.player.invulnFrames,
        worldWidth: this.camera.worldWidth,
        worldHeight: this.camera.worldHeight,
        worldPadding: WORLD_CONFIG.padding,
      },
      FIXED_DT,
      () => this.rand(),
    );

    if (events.trialStarted) {
      const dmHpMult = this.getDailyModifiers().tribulationDemonHpMult;
      if (t.heartDemon && dmHpMult !== 1) {
        t.heartDemon.maxHp = Math.round(t.heartDemon.maxHp * dmHpMult);
        t.heartDemon.hp = t.heartDemon.maxHp;
      }
      const stageCfg = EVOLUTION_MAP[t.targetStage];
      this.audio.playTribulationStart();
      this.vibrate('medium');
      this.triggerShake(6, 'vertical');
      this.spawnFloatingText(
        this.player.x,
        this.player.y - 44,
        '⚡ 心魔天劫降临 · 18秒内斩灭心魔!',
        stageCfg.accentColor,
        16,
      );
    }

    for (const st of events.strikesDetonated) {
      this.audio.playTribulationBolt();
      this.triggerShake(5, 'vertical');
      this.spawnShockwave(st.x, st.y, st.radius, '#ffd463', 3, 14);
    }

    for (const db of events.demonBulletsSpawned) {
      if (this.bullets.length >= TUNING.maxActiveBullets) break;
      this.bullets.push({
        id: this.nextEntityId++,
        x: db.x,
        y: db.y,
        vx: db.vx,
        vy: db.vy,
        radius: db.radius,
        color: db.color,
        lifeFrames: 210,
      });
    }

    if (events.playerHitByLightning) {
      this.damagePlayer(t.altarX, t.altarY, true);
    } else if (events.playerHitByDemon && t.heartDemon) {
      this.damagePlayer(t.heartDemon.x, t.heartDemon.y, true);
    }

    if (events.timedOut && events.recoilResult) {
      const p = this.player;
      p.shield = events.recoilResult.shieldAfter;
      p.hp = events.recoilResult.hpAfter;
      p.invulnFrames = Math.max(p.invulnFrames, 55);
      p.hurtFrames = 20;
      p.flashFrames = 6;
      this.movePlayerBy(events.recoilResult.knockbackVx, events.recoilResult.knockbackVy);
      this.triggerShake(10, 'horizontal');
      this.triggerScreenFlash('#ff4a3d', 5);
      this.audio.playPlayerHit();
      this.vibrate('heavy');
      this.ascensionBannerTitle = '天劫超时 · 雷劫反噬！';
      this.ascensionBannerSub = `${Math.round(events.recoilResult.retryCooldownSec)}秒后灵坛重凝`;
      this.ascensionBannerTimer = 2.6;
      this.spawnFloatingText(p.x, p.y - 36, '天劫超时 · 非致死雷劫反噬！', '#ff6e54', 15);
    }

    if (events.cooldownExpired) {
      this.tribulation = this.createEmptyTribulation();
      this.checkTribulationTrigger();
    }
  }

  private applyTribulationCompletion(reward: TribulationCompletionReward): void {
    const targetStage = reward.targetStage;
    const stageCfg = EVOLUTION_MAP[targetStage];
    const p = this.player;

    if (this.tribulation.heartDemon) {
      this.spawnExplosion(
        this.tribulation.heartDemon.x,
        this.tribulation.heartDemon.y,
        TRIBULATION_CONFIG.heartDemonAuraColor,
        1.45,
      );
    }

    this.tribulation = this.createEmptyTribulation();
    p.evolutionStage = targetStage;
    p.radius = TUNING.playerRadius + stageCfg.hitboxRadiusBonus;
    if (targetStage > this.peakEvolutionStage) {
      this.peakEvolutionStage = targetStage;
    }
    this.tribulationsCleared += 1;
    this.handleNewlyUnlockedHeroes(
      this.saveManager.recordCareerProgress({ tribulationsCleared: 1 }),
    );

    const isPerfect = reward.grade === 'perfect';
    if (isPerfect) {
      this.tribulationPerfectThisRun = true;
    }
    this.audio.playAscension();
    this.spawnShockwave(p.x, p.y, isPerfect ? 240 : 165, stageCfg.accentColor, 5, 24);
    this.spawnShockwave(p.x, p.y, 130, '#ffffff', 3, 16);

    if (reward.clearAllBullets) {
      this.bullets = [];
    } else {
      this.bullets = this.bullets.filter((b) => dist(p.x, p.y, b.x, b.y) > 180);
    }
    if (reward.healHp > 0 && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + reward.healHp);
    }
    if (reward.grantShield > 0) {
      p.shield += reward.grantShield;
    }
    if (reward.bonusSkillDrafts > 0) {
      this.pendingLevelUps += reward.bonusSkillDrafts;
    }
    if (reward.bonusStones > 0) {
      this.stonesEarnedThisRun += reward.bonusStones;
    }
    p.invulnFrames = Math.max(p.invulnFrames, reward.invulnFrames);

    if (isPerfect) {
      this.score += 250 * targetStage;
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
    } else {
      this.triggerScreenFlash(stageCfg.accentColor, 2);
      this.vibrate('medium');
    }

    const bonusParts: string[] = [];
    if (reward.bonusSkillDrafts > 0) bonusParts.push(`悟道+${reward.bonusSkillDrafts}`);
    if (reward.bonusStones > 0) bonusParts.push(`灵石+${reward.bonusStones}`);
    if (reward.grantShield > 0) bonusParts.push(`金钟+${reward.grantShield}`);
    const heroFormName = this.getSelectedHero().stageForms[targetStage]?.name ?? stageCfg.name;
    this.ascensionBannerTitle = `${reward.label} · ${heroFormName}`;
    this.ascensionBannerSub =
      bonusParts.length > 0 ? `${stageCfg.perkSummary} (${bonusParts.join(' ')})` : stageCfg.perkSummary;
    this.ascensionBannerTimer = isPerfect ? 2.8 : 2.3;
    this.spawnFloatingText(p.x, p.y - 36, this.ascensionBannerTitle, stageCfg.accentColor, 17);
  }

  completeTribulation(perfect: boolean): void {
    if (!this.tribulation.active) return;
    this.applyTribulationCompletion({
      grade: perfect ? 'perfect' : 'spirit',
      label: perfect ? '完美渡劫' : '灵阶渡劫',
      targetStage: this.tribulation.targetStage,
      elapsedSec: this.tribulation.elapsedSec,
      hitsTaken: this.tribulation.hitsTaken,
      clearAllBullets: perfect,
      healHp: perfect ? 1 : 0,
      grantShield: 1,
      bonusSkillDrafts: perfect ? 1 : 0,
      bonusStones: perfect ? 35 : 20,
      invulnFrames: 90,
    });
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

  private rollLowHpWeightedChoices(
    exclude: SkillId[],
    guaranteedMinRarity: 'treasure' | null,
  ): SkillId[] {
    const count = 3;
    const nonMaxed = SKILL_DEFS.filter((s) => (this.skillRanks[s.id] ?? 0) < s.maxRank);
    if (nonMaxed.length === 0) return [];

    const excludeSet = new Set<SkillId>(exclude);
    const unexcluded = nonMaxed.filter((s) => !excludeSet.has(s.id));
    let nonImmortal = 0;
    let immortal = 0;
    for (const s of unexcluded) {
      if (s.rarity === 'immortal') immortal += 1;
      else nonImmortal += 1;
    }
    const useUnexcludedOnly = nonImmortal + Math.min(1, immortal) >= count;
    const effectivePool = useUnexcludedOnly ? unexcluded : nonMaxed;
    const rarityWeights = getSkillRarityWeights(
      this.player.level,
      this.waveNumber,
      this.metaLevel('jiyuan'),
    );
    const ddaBoostIds = new Set<SkillId>(['blood_tribulation', 'golden_bell', 'taiji_stasis']);

    const pickFrom = (candidates: readonly SkillDef[]): SkillDef | null => {
      if (candidates.length === 0) return null;
      const bucketSizes: Record<SkillRarity, number> = {
        common: 0,
        spirit: 0,
        treasure: 0,
        immortal: 0,
      };
      for (const s of candidates) bucketSizes[s.rarity] += 1;
      const weights = candidates.map((s) => {
        const base = Math.max(0, rarityWeights[s.rarity]) / Math.max(1, bucketSizes[s.rarity]);
        return base * (ddaBoostIds.has(s.id) ? 1.8 : 1.0);
      });
      const total = weights.reduce((a, b) => a + b, 0);
      if (total <= 0) {
        return candidates[Math.floor(this.rand() * candidates.length)] ?? null;
      }
      let cursor = clamp(this.rand(), 0, 0.999999) * total;
      for (let i = 0; i < candidates.length; i++) {
        if (cursor < weights[i]) return candidates[i];
        cursor -= weights[i];
      }
      return candidates[candidates.length - 1] ?? null;
    };

    const chosen: SkillDef[] = [];
    const chosenIds = new Set<SkillId>();
    let hasImmortal = false;
    const pushNext = (pool: readonly SkillDef[]): boolean => {
      const candidates = pool.filter(
        (s) => !chosenIds.has(s.id) && (!hasImmortal || s.rarity !== 'immortal'),
      );
      const picked = pickFrom(candidates);
      if (!picked) return false;
      chosen.push(picked);
      chosenIds.add(picked.id);
      if (picked.rarity === 'immortal') hasImmortal = true;
      return true;
    };

    while (chosen.length < count) {
      if (!pushNext(unexcluded)) break;
    }
    if (!useUnexcludedOnly) {
      while (chosen.length < count) {
        if (!pushNext(nonMaxed)) break;
      }
    }

    if (
      guaranteedMinRarity === 'treasure' &&
      chosen.length > 0 &&
      !chosen.some((s) => s.rarity === 'treasure' || s.rarity === 'immortal')
    ) {
      const highPool = effectivePool.filter(
        (s) =>
          !chosenIds.has(s.id) &&
          (s.rarity === 'treasure' || s.rarity === 'immortal') &&
          (!hasImmortal || s.rarity !== 'immortal'),
      );
      const guaranteed = pickFrom(highPool);
      if (guaranteed) {
        let replaceIdx = chosen.length - 1;
        for (let i = chosen.length - 1; i >= 0; i--) {
          if (excludeSet.has(chosen[i].id)) {
            replaceIdx = i;
            break;
          }
        }
        chosen[replaceIdx] = guaranteed;
      }
    }

    return chosen.map((s) => s.id);
  }

  private rollDraftChoices(
    exclude: SkillId[],
    isReroll: boolean,
  ): { choices: SkillId[]; guaranteedLabel: string | null } {
    const bonusGuaranteed = !isReroll && this.bonusTreasureDrafts > 0;
    if (bonusGuaranteed) {
      this.bonusTreasureDrafts -= 1;
    }
    const pityTriggered = !isReroll && !bonusGuaranteed && this.draftsWithoutHighRarity >= 2;
    const guaranteedMinRarity: 'treasure' | null =
      isReroll || bonusGuaranteed || pityTriggered ? 'treasure' : null;
    const choices = this.isLowHpReliefActive()
      ? this.rollLowHpWeightedChoices(exclude, guaranteedMinRarity)
      : rollWeightedSkillChoices({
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
      : bonusGuaranteed
        ? '天机夺宝 · 必含宝品及以上'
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

    this.checkNewAwakenings();

    if (this.pendingWaveAdvance) {
      if (this.pendingLevelUps > 0) {
        this.openPendingSkillDraft();
      } else {
        this.pendingWaveAdvance = false;
        this.enterWave(this.waveNumber + 1);
      }
    }
  }

  applyShrineChoice(choice: ShrinePactId | 'decline'): void {
    const p = this.player;
    if (choice === 'decline') {
      this.stonesEarnedThisRun += SHRINE_DECLINE_STONES;
      this.spawnFloatingText(p.x, p.y - 30, `拂袖而去 · 灵石+${SHRINE_DECLINE_STONES}`, '#ffd463', 14);
    } else {
      const pact = SHRINE_PACT_MAP[choice];
      if (pact && !this.activeShrinePacts.includes(choice)) {
        const imm = pact.immediate;
        if (imm?.costCurrentHp) {
          const res = applyNonLethalHpCost(
            p.hp,
            p.shield,
            imm.costCurrentHp,
            imm.fallbackStripShield ?? imm.costCurrentHp,
          );
          p.hp = res.hp;
          p.shield = res.shield;
        }
        if (imm?.healOrShieldPip) {
          if (p.hp < p.maxHp) {
            p.hp = Math.min(p.maxHp, p.hp + imm.healOrShieldPip);
          } else {
            const cap = this.getEffectiveWaveShieldCap();
            p.shield = Math.min(cap, p.shield + imm.healOrShieldPip);
          }
        }
        if (imm?.springSurgeSec) {
          this.springSurgeTimerSec = Math.max(this.springSurgeTimerSec, imm.springSurgeSec);
        }
        if (imm?.bonusTreasureDrafts) {
          this.pendingLevelUps += imm.bonusTreasureDrafts;
          this.bonusTreasureDrafts += imm.bonusTreasureDrafts;
        }
        this.activeShrinePacts.push(choice);
        this.cachedShrineMods = computeShrineModifiers(this.activeShrinePacts);
        p.shield = Math.min(p.shield, this.getEffectiveWaveShieldCap());
        this.audio.playAscension();
        this.vibrate('medium');
        this.spawnShockwave(p.x, p.y, 130, pact.accentColor, 4, 20, 'bagua');
        triggerCalloutBanner(this.streakBanner, `${pact.tag} · ${pact.name}`, {
          sub: pact.boonText,
          color: pact.accentColor,
          priority: 4,
          durationSec: 1.15,
        });
      }
    }
    this.shrineDraft = null;
    this.phase = 'PLAYING';
    p.invulnFrames = Math.max(p.invulnFrames, 45);
  }

  private checkNewAwakenings(): void {
    const unlocked = getNewlyUnlockedAwakenings(this.activeAwakenings, this.skillRanks);
    for (const def of unlocked) {
      this.activeAwakenings.add(def.id);
      this.audio.playLegendaryChime();
      this.vibrate('heavy');
      this.spawnShockwave(this.player.x, this.player.y, 165, def.color, 5, 22, 'golden_nova');
      triggerCalloutBanner(this.streakBanner, def.bannerText, {
        sub: def.desc,
        color: def.color,
        priority: 5,
        durationSec: 1.4,
      });
    }
  }

  private applyHitStop(frames: number): void {
    if (frames <= 0) return;
    if (frames > this.hitStopFrames) {
      this.hitStopFrames = frames;
    }
    if (this.hitStopFrames > this.hitStopMaxFrames) {
      this.hitStopMaxFrames = this.hitStopFrames;
    }
  }

  private onFeverIgnited(): void {
    this.applyHitStop(COMBAT_FEEL_CONFIG.feverIgniteHitStopFrames);
    this.vibrate('heavy');
    this.triggerScreenFlash('#ffd463', 3);
    this.audio.playAnvilFrenzyIgnite();
    this.zoomPunchOffset = Math.max(this.zoomPunchOffset, 0.045);
    this.spawnShockwave(
      this.player.x,
      this.player.y,
      this.getCurrentRingRadius() * 1.15,
      '#ffd463',
      4.5,
      18,
      'golden_nova',
    );
    triggerCalloutBanner(this.streakBanner, '剑意狂潮!', {
      sub: '聚气威力全面爆发',
      color: '#ffd463',
      priority: 5,
      durationSec: 1.05,
    });
  }

  private applyGrazeResult(res: GrazeEventResult): void {
    this.player.chargeRatio = res.nextChargeRatio;
    this.score += res.scoreGain;
    if (res.bonusStones > 0) {
      this.stonesEarnedThisRun += res.bonusStones;
      this.spawnFloatingText(this.player.x, this.player.y - 32, `擦弹 x${res.streak} +${res.bonusStones}石`, '#ffe27a', 13);
    }
    if (res.playCue) this.audio.playGrazeTick(res.streak);
    this.spawnSpark(res.midX, res.midY, '#ffe27a', 2, 'streak');
    if (res.haptic) this.vibrate('light');
    if (res.feverIgnited) this.onFeverIgnited();
  }

  private triggerDecoyBlast(dx: number, dy: number): void {
    const r = AWAKENING_TUNING.decoyBlastRadius;
    const dmg = Math.round(this.computeBaseBlastDamage() * AWAKENING_TUNING.decoyBlastDmgMult);
    this.spawnShockwave(dx, dy, r, '#f5c75c', 4, 18, 'golden_nova');
    this.audio.playBurstMid();
    this.applyBurstImpact(
      dx,
      dy,
      r,
      dmg,
      'golden',
      true,
      false,
      AWAKENING_TUNING.decoyBlastBossStaggerScale,
    );
  }

  private damagePlayer(fromX: number, fromY: number, fromTribulation = false): void {
    const p = this.player;
    if (p.invulnFrames > 0 || this.phase !== 'PLAYING') return;

    if (!fromTribulation && this.tribulation.active && this.tribulation.mode === 'active') {
      recordTribulationPlayerHit(this.tribulation);
    }

    if (p.shield > 0) {
      p.shield -= 1;
      p.invulnFrames = 60;
      p.flashFrames = 5;
      p.hurtFrames = 10;
      onFeverPlayerHit(this.combatFeel, true);
      this.applyHitStop(COMBAT_FEEL_CONFIG.shieldHitStopFrames);
      this.audio.playBurstLight();
      this.vibrate('medium');
      this.triggerShake(7, 'vertical');
      this.spawnShockwave(p.x, p.y, 85, '#f5be49', 4, 16);
      this.spawnFloatingText(p.x, p.y - 26, '金钟护体!', '#f5be49', 15);
      if (this.activeAwakenings.has('decoy_bell_bomb')) {
        const life = Math.round(AWAKENING_TUNING.shieldBreakDecoySec * 60);
        this.decoys.push({ x: p.x, y: p.y, lifeFrames: life, maxLifeFrames: life });
      }
      return;
    }

    if (this.boss.active) {
      this.bossHitTakenThisRun = true;
    }
    onFeverPlayerHit(this.combatFeel, false);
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

    this.applyHitStop(TUNING.hitStopPlayerHit);
    this.triggerShake(TUNING.shakePlayerHit, 'horizontal');
    this.triggerScreenFlash('#ff4a3d', 4);
    this.audio.playPlayerHit();
    this.vibrate('heavy');

    if (p.hp <= 0) {
      this.spawnExplosion(p.x, p.y, '#ff5247', 1.5);
      if (!this.revivedThisRun && this.isRewardedAdAvailable('revive')) {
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
    const sm = this.cachedShrineMods;
    const dm = this.getDailyModifiers();
    const waveBonus = this.waveNumber * 5 + this.kills;
    const clearBonus = victory ? 40 : 0;
    const yieldMult =
      (1 +
        this.skillRank('stone_magnet') * 0.18 +
        getJiyuanStoneBonus(this.metaLevel('jiyuan')) +
        gear.yieldPct +
        this.getSelectedHero().stoneDropBonus) *
      biomeCfg.rewardMult *
      sm.yieldMult;
    let totalStones = Math.max(
      4,
      Math.round(
        (this.stonesEarnedThisRun + Math.floor(waveBonus * 0.35) + clearBonus) *
          yieldMult *
          dm.stoneYieldMult,
      ),
    );
    const totalIron = Math.max(
      2,
      Math.round((this.ironEarnedThisRun + Math.floor(this.kills * 0.12) + 2) * yieldMult),
    );
    let totalCrystal = Math.round(this.crystalEarnedThisRun * yieldMult * dm.crystalYieldMult);
    let totalCore = this.coreEarnedThisRun + (victory ? dm.clearBonusCore : 0);

    const save = this.saveManager.getData();
    const today = getLocalDateKey();
    const dailyDef = this.dailyDecreeActive ? this.getDailyDecreeDef() : null;
    const dailyFirstClear = Boolean(
      victory && this.dailyDecreeActive && save.lastDailyClearDate !== today,
    );
    if (dailyFirstClear) {
      totalStones += DAILY_FIRST_CLEAR_BONUS.stones;
      totalCrystal += DAILY_FIRST_CLEAR_BONUS.crystal;
      totalCore += DAILY_FIRST_CLEAR_BONUS.core;
      save.lastDailyClearDate = today;
    }

    const runHeroId = this.getSelectedHero().id;
    const shrinePactsTaken = this.activeShrinePacts.filter(
      (id) => !SHRINE_PACT_MAP[id]?.isSafeBlessing,
    ).length;
    const featEval = evaluateRunFeats(
      {
        kills: this.kills,
        victory,
        maxStreak: Math.max(this.streakBanner.peakStreak, this.maxChain),
        maxErasedSingleBurst: this.maxErasedSingleBurst,
        tribulationPerfect: this.tribulationPerfectThisRun,
        awakeningsCount: this.activeAwakenings.size,
        treasureImpKilled: this.treasureImpKilledThisRun,
        kegsDetonated: this.kegsDetonatedThisRun,
        bossNoHit: this.bossFoughtThisRun && !this.bossHitTakenThisRun,
        shrinePactsTaken,
        dailyDecreeActive: this.dailyDecreeActive,
        heroId: runHeroId,
      },
      save.claimedFeats,
      save.clearedHeroIds,
    );
    if (featEval.newlyClaimed.length > 0) {
      totalStones += featEval.bonusStones;
      totalCrystal += featEval.bonusCrystal;
      totalCore += featEval.bonusCore;
      const merged = new Set(save.claimedFeats ?? []);
      for (const f of featEval.newlyClaimed) merged.add(f.id);
      save.claimedFeats = Array.from(merged);
    }
    if (victory) {
      const cleared = new Set(save.clearedHeroIds ?? []);
      cleared.add(runHeroId);
      save.clearedHeroIds = Array.from(cleared);
    }

    const prevHeroes = new Set(this.saveManager.getUnlockedHeroes());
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
      save.selectedBiome = nextBiomeId;
      this.saveManager.save();
    }
    if (firstClear) {
      const underdogBonus = this.underdogRun
        ? Math.round(biomeCfg.firstClearBonus.stones * 0.25)
        : 0;
      totalStones += biomeCfg.firstClearBonus.stones + underdogBonus;
      totalCrystal += biomeCfg.firstClearBonus.crystal;
      totalCore += biomeCfg.firstClearBonus.core;
    }

    this.saveManager.addSpiritStones(totalStones);
    this.saveManager.addMaterials({
      iron: totalIron,
      crystal: totalCrystal,
      core: totalCore,
    });
    this.saveManager.checkMilestoneHeroUnlocks();
    const newlyUnlocked = this.saveManager
      .getUnlockedHeroes()
      .filter((id) => !prevHeroes.has(id));
    this.handleNewlyUnlockedHeroes(newlyUnlocked);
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
      newlyClaimedFeats: featEval.newlyClaimed.map((f) => ({
        id: f.id,
        name: f.name,
        stones: f.reward.stones,
        crystal: f.reward.crystal,
        core: f.reward.core,
      })),
      nextNearestFeat: featEval.nextNearest
        ? {
            name: featEval.nextNearest.feat.name,
            nudgeText: featEval.nextNearest.nudgeText,
            ratio: featEval.nextNearest.ratio,
          }
        : null,
      dailyDecreeName: dailyDef?.name ?? null,
      dailyFirstClear,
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
      const dur = mode === 'horizontal' ? 14 : mode === 'mixed' ? 10 : 7;
      this.shakeTimer = dur;
      this.shakeDuration = dur;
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
    if (this.toastNoticeTimer > 0) {
      this.toastNoticeTimer = Math.max(0, this.toastNoticeTimer - FIXED_DT);
      if (this.toastNoticeTimer === 0) {
        this.toastNoticeText = null;
      }
    }
    if (this.screenFlashFrames > 0) this.screenFlashFrames -= 1;
    if (this.sweetLockFlashFrames > 0) this.sweetLockFlashFrames -= 1;
    if (this.hitStopFrames <= 0) this.hitStopMaxFrames = 0;
    this.zoomPunchOffset = stepZoomPunch(this.zoomPunchOffset);
    stepDamagePopPool(this.damagePops, FIXED_DT);
    if (this.phase === 'PLAYING' && !this.guideModalOpen) {
      stepStreakBanner(this.streakBanner, FIXED_DT);
    }
    if (this.boss.active) {
      this.bossTrailHpRatio = stepTrailingValue(
        this.bossTrailHpRatio,
        Math.max(0, this.boss.hp / Math.max(1, this.boss.maxHp)),
        FIXED_DT,
      );
    }
    if (this.tutorialPraiseTimer > 0) {
      this.tutorialPraiseTimer = Math.max(0, this.tutorialPraiseTimer - FIXED_DT);
      if (this.tutorialPraiseTimer === 0) {
        this.tutorialPraiseText = '';
      }
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer -= 1;
      const decay = this.shakeTimer / Math.max(1, this.shakeDuration);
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

    for (let i = this.resonantCauldronPulses.length - 1; i >= 0; i--) {
      this.resonantCauldronPulses[i].life -= 1;
      if (this.resonantCauldronPulses[i].life <= 0) {
        this.resonantCauldronPulses.splice(i, 1);
      }
    }
  }
}
