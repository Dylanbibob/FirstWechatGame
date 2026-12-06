import type {
  ArtifactRarity,
  ArtifactSlot,
  AwakenedAffixId,
  FurnaceTierId,
  OwnedArtifact,
} from '../config/artifacts';
import type { BiomeId } from '../config/biomes';
import type { BossId } from '../config/bosses';
import type { EvolutionStage } from '../config/evolution';
import type { HeroId } from '../config/heroes';
import type {
  AnvilStrikeOutcomeType,
  ArtifactVariantId,
  ForgeRelicId,
} from '../config/forgeTax';
import type { EnemyArchetypeId } from '../config/params';
import type { MetaUpgradeId } from '../config/metaUpgrades';
import type { SkillId } from '../config/skills';
import type { FeatId } from '../config/dailyAndFeats';
import type { ShrinePactId } from '../config/shrines';
import type { EliteAffixId, EnemySpecialKind } from './encounterDirector';

export type GameMode = 'chapter1' | 'endless';

export type GamePhase =
  | 'TITLE_PLAYABLE'
  | 'TRANSITION_TO_PLAY'
  | 'PLAYING'
  | 'SKILL_DRAFT'
  | 'SHRINE_DRAFT'
  | 'PAUSED'
  | 'REVIVE_OFFER'
  | 'RESULT'
  | 'META_SHOP'
  | 'FORGE'
  | 'CODEX'
  | 'LEADERBOARD';

export type ChargeTier = 'light' | 'mid' | 'golden';

export interface MaterialsBag {
  iron: number; // 玄铁
  crystal: number; // 赤晶
  core: number; // 妖王内丹
  charms: number; // 天工护炉符
}

export interface TutorialProgress {
  completed: boolean;
  moved: boolean;
  charged: boolean;
  goldenReleased: boolean;
  forgeVisited: boolean;
}

export interface TributeOrderState {
  templateId: string;
  title: string;
  slot: ArtifactSlot | 'any';
  minLevel: number;
  requiredVariant: ArtifactVariantId | null;
  bonusTributePoints: number;
  bonusStones: number;
  bonusCrystal: number;
  completedCount: number;
}

export interface CareerStats {
  cumulativeGoldenBursts: number;
  cumulativeForgeStrikes: number;
  highestForgeLevel: number;
  cumulativeSpiritStonesEarned: number;
  cumulativeTribulationsCleared: number;
}

export interface SaveData {
  version: number;
  spiritStones: number;
  bestScore: number;
  bestWave: number;
  bestPower: number;
  chapter1Cleared: boolean;
  endlessUnlocked: boolean;
  selectedBiome: BiomeId;
  selectedHero: HeroId;
  unlockedHeroes?: HeroId[];
  careerStats?: CareerStats;
  clearedBiomes: Partial<Record<BiomeId, boolean>>;
  muted: boolean;
  hapticsEnabled: boolean;
  metaLevels: Record<MetaUpgradeId, number>;
  materials: MaterialsBag;
  ownedArtifacts: Record<string, OwnedArtifact>;
  equipped: Record<ArtifactSlot, string | null>;
  codexUnlocked: Record<string, boolean>;
  claimedMilestones: number[];
  craftPity: number;
  temperPity: number;
  tutorial: TutorialProgress;
  tributePoints: number;
  unlockedForgeRelics: ForgeRelicId[];
  equippedForgeRelics: ForgeRelicId[];
  unlockedVariants: Partial<Record<ArtifactVariantId, boolean>>;
  tributeOrder: TributeOrderState;
  claimedFeats?: FeatId[];
  lastDailyClearDate?: string;
  clearedHeroIds?: HeroId[];
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  shield: number;
  invulnFrames: number;
  charging: boolean;
  chargeRatio: number; // 0 .. >1.0 during overcharge
  overchargeTimer: number; // seconds spent > 1.0
  sweetSpotAnnounced: boolean;
  recoveryFrames: number;
  recoilFrames: number;
  flashFrames: number;
  hurtFrames: number;
  facing: 1 | -1;
  squashX: number;
  squashY: number;
  level: number;
  xp: number;
  xpToNext: number;
  evolutionStage: EvolutionStage;
}

export interface Enemy {
  id: number;
  archetype: EnemyArchetypeId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  armorBroken: boolean;
  hitFlashFrames: number;
  aiTimer: number;
  telegraphFrames: number; // >0 means showing attack/dash windup
  telegraphAngle: number;
  dashingFrames: number;
  dashVx: number;
  dashVy: number;
  lockedByRing: boolean;
  facing?: 1 | -1;
  attackPoseFrames?: number;
  slowFrames?: number;
  enragedFrames?: number;
  specialKind?: EnemySpecialKind;
  affix?: EliteAffixId;
  fleeTimerSec?: number;
  impChipsLeft?: number;
  dashGrazed?: boolean;
}

export interface BossState {
  active: boolean;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  radius: number;
  hp: number;
  maxHp: number;
  stagger: number;
  maxStagger: number;
  weakFrames: number;
  hitFlashFrames: number;
  patternIndex: number;
  patternTimer: number;
  beamTelegraphFrames: number;
  beamActiveFrames: number;
  beamAngle: number;
  castPoseFrames: number;
  lockedByRing: boolean;
  scaleWave: number;
  phase2?: boolean;
  hazardCooldownSec?: number;
  breakCount?: number;
  bossId?: BossId;
}

export interface EnemyBullet {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  lifeFrames: number;
  grazed?: boolean;
}

export interface HomingNeedle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  lifeFrames: number;
  trail?: Array<{ x: number; y: number }>;
  kind?: 'needle' | 'tangerine' | 'glitch';
  color?: string;
  bossStaggerScale?: number;
  refundCharge?: boolean;
}

export interface PendingRocketStrike {
  x: number;
  y: number;
  radius: number;
  damage: number;
  delayFrames: number;
  maxDelayFrames: number;
  isLaser?: boolean;
}

export interface PickupOrb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  xp: number;
  stones: number;
  lifeFrames: number;
}

export interface PendingEchoBurst {
  x: number;
  y: number;
  radius: number;
  damage: number;
  delayFrames: number;
  skipEchoArc?: boolean;
  bossStaggerScale?: number;
}

export interface PendingChainBlast {
  x: number;
  y: number;
  radius: number;
  damage: number;
  delayFrames: number;
  comboDepth: number;
  bossStaggerScale?: number;
  isKeg?: boolean;
}

export interface DecoyEntity {
  x: number;
  y: number;
  lifeFrames: number;
  maxLifeFrames: number;
}

export interface ShockwaveFx {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
  style?: 'ring' | 'bagua' | 'golden_nova' | 'plasma' | 'heal' | 'crit';
  rotation?: number;
  stage?: EvolutionStage;
}

export interface HitMarkFx {
  x: number;
  y: number;
  angle: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface ParticleFx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  stage: 'spark' | 'smoke';
  kind?: 'dot' | 'streak' | 'talisman';
  rot?: number;
}

export interface SlashBeamFx {
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface ChainArcFx {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  seed: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface HeavenStrikeFx {
  x: number;
  y: number;
  width: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface FloatingTextFx {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface UiButtonHitbox {
  id: string;
  rect: Rect;
}

export interface TitleSealState {
  x: number;
  y: number;
  radius: number;
  pulsePhase: number;
  shattering: boolean;
}

export interface WorldProp {
  id: number;
  biomeId: BiomeId;
  variant: 0 | 1;
  x: number;
  y: number;
  size: number;
  solid?: boolean;
  colliderRadius?: number;
  role?: 'anchor' | 'stele' | 'cauldron' | 'pillar' | 'pylon' | 'decor';
}

export interface WorldEventNode {
  id: number;
  kind: 'spring' | 'ore' | 'shrine';
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  lifeSec: number;
  maxLifeSec: number;
  hitFlashFrames: number;
  absorbSec?: number;
  maxAbsorbSec?: number;
}

export interface CameraState {
  x: number;
  y: number;
  worldWidth: number;
  worldHeight: number;
  zoom: number;
}

export interface GroundHazard {
  id: number;
  x: number;
  y: number;
  radius: number;
  warnFrames: number;
  maxWarnFrames: number;
  flashFrames: number;
  source: 'wisp' | 'boss' | 'afk';
}

export interface TribulationStrike {
  id: number;
  x: number;
  y: number;
  radius: number;
  warnFrames: number;
  maxWarnFrames: number;
  flashFrames: number;
}

export type TribulationMode = 'altar_wait' | 'active' | 'cooldown';

export interface TribulationState {
  active: boolean;
  mode: TribulationMode;
  targetStage: EvolutionStage;
  elapsedSec: number;
  durationSec: number;
  remainingSec: number;
  strikes: TribulationStrike[];
  altarX: number;
  altarY: number;
  altarRadius: number;
  altarHoldSec: number;
  retryCooldownSec: number;
  hitsTaken: number;
  completed: boolean;
  timedOut: boolean;
}

export interface RunSummary {
  victory: boolean;
  mode: GameMode;
  biomeId: BiomeId;
  nextBiomeId?: BiomeId | null;
  firstClearBonusApplied?: boolean;
  peakStage?: EvolutionStage;
  tribulationsCleared?: number;
  score: number;
  wave: number;
  kills: number;
  maxChain: number;
  goldenBursts: number;
  stonesEarned: number;
  ironEarned: number;
  crystalEarned: number;
  coreEarned: number;
  doubled: boolean;
  newlyClaimedFeats?: Array<{
    id: FeatId;
    name: string;
    stones: number;
    crystal: number;
    core: number;
  }>;
  nextNearestFeat?: { name: string; nudgeText: string; ratio: number } | null;
  dailyDecreeName?: string | null;
  dailyFirstClear?: boolean;
}

export interface ShrineDraftState {
  choices: ShrinePactId[];
}

export interface ForgeOutcome {
  kind: 'craft' | 'temper';
  status: 'success' | 'great' | 'fail_protected' | 'fail_downgrade' | 'fail_craft';
  artifactId: string | null;
  fromLevel: number;
  toLevel: number;
  isNewCodex: boolean;
  isDuplicate: boolean;
  awakenedAffix: AwakenedAffixId | null;
  powerBefore: number;
  powerAfter: number;
  powerDelta: number;
  message: string;
}

export interface ForgeAnimState {
  active: boolean;
  kind: 'craft' | 'temper';
  elapsed: number;
  duration: number;
  strikesPlayed: number;
  pendingSlot: ArtifactSlot;
  pendingFurnace: FurnaceTierId;
  pendingArtifactId: string;
  pendingOpts: {
    useCrystal: boolean;
    useCore: boolean;
    useCharm: boolean;
  };
  lastOutcome: ForgeOutcome | null;
}

export interface SkillDraftState {
  choices: SkillId[];
  rerolled: boolean;
  fromLevel: number;
  guaranteedLabel?: string | null;
}

export interface AdSimulationState {
  active: boolean;
  secondsLeft: number;
  placementLabel: string;
}

export interface TicketBoardEntry {
  outcome: AnvilStrikeOutcomeType;
  label: string;
  color: string;
  weight: number;
  probability: number;
}

export interface AnvilStrikeResult {
  strikeIndex: number;
  outcome: AnvilStrikeOutcomeType;
  fromLevel: number;
  toLevel: number;
  artifactIdBefore: string;
  artifactIdAfter: string;
  evolvedRarity: ArtifactRarity | null;
  addedVariant: ArtifactVariantId | null;
  frenzyTriggered: boolean;
  phoenixRescued: boolean;
  shattered: boolean;
  cracked?: boolean;
  crackPenalty?: number;
  refundedStones: number;
  refundedIron: number;
  headline: string;
  subline: string;
  combo: number;
  valuationAfter: {
    stones: number;
    tributePoints: number;
    orderMatched: boolean;
  };
}

export interface AnvilSessionState {
  active: boolean;
  finished: boolean;
  shattered: boolean;
  cracked?: boolean;
  cashedOut: boolean;
  slot: ArtifactSlot;
  furnaceId: FurnaceTierId;
  artifactId: string;
  existingArtifactId?: string | null;
  baseLevel?: number;
  charmProtected?: boolean;
  baseRarity: ArtifactRarity;
  level: number;
  affix: AwakenedAffixId | null;
  variant: ArtifactVariantId | null;
  secondaryVariant: ArtifactVariantId | null;
  strikesCount: number;
  combo: number;
  maxCombo: number;
  heat: number;
  frenzyStrikesLeft: number;
  frenzyTimeLeftSec: number;
  frenzyDurationSec: number;
  frenzyPeakLevel: number;
  hammerCooldownSec: number;
  phoenixRescueUsed: boolean;
  investedStones: number;
  investedIron: number;
  investedCrystal: number;
  investedCore: number;
  refundedStones: number;
  refundedIron: number;
  lastResult: AnvilStrikeResult | null;
  history: AnvilStrikeResult[];
}

export interface AnvilVfxState {
  hammerSwingTimer: number;
  anvilFlashFrames: number;
  anvilShakeX: number;
  anvilShakeY: number;
  frenzyPulsePhase: number;
  calloutTimer: number;
  calloutHeadline: string;
  calloutSubline: string;
  calloutColor: string;
}
