import { createPlaybackSession, getMovementVoices, type MovementPlayback, type PlayOptions } from "./browser-transport.js";
import { compileCompactMovement } from "./compact-performance.js";
import { defaultPlaybackSession } from "./default-player.js";
import { performanceTimeline, type PlaybackAsset, type PerformanceTimeline, type Voice } from "./playback-asset.js";
import type { MixedPlayback, Playback } from "./oscillator-player.js";
import type { PerformanceOptions } from "./performance.js";
import type { MovementVoiceMapping } from "./score-voices.js";
import type { MovementMetadata, MovementVerification, WorkMetadata } from "./work-catalog.js";

export type { PlayOptions } from "./browser-transport.js";
export type { Instrument, MixedPlayback, Playback, ScheduledNote, Temperament } from "./oscillator-player.js";
export type { PerformanceOptions } from "./performance.js";
export type { PerformanceEvent, PerformanceTimeline, Voice } from "./playback-asset.js";
export type {
  CatalogueReference, MidiVerificationCounts, MidiVerificationDifferences, MovementMetadata, MovementVerification,
  PendingVerification, VerificationEdition, WorkAttribution, WorkAvailability, WorkMetadata, WorkSurvival,
} from "./work-catalog.js";

export interface CompactMovementMetadata {
  readonly title: string;
  readonly key?: string;
  readonly score: PlaybackAsset["source"]["score"] & {
    readonly sha256?: string;
    readonly licenseNotes?: string;
  };
  readonly referenceMidi?: PlaybackAsset["source"]["referenceMidi"] & {
    readonly sha256?: string;
    readonly license?: string;
    readonly licenseUrl?: string;
    readonly attribution?: string;
    readonly changes?: string;
  };
  readonly verification?: MovementVerification;
}

/** A movement listing. `/catalog` provides the tier for filtering. `/works/<workId>` includes verification records for unavailable movements when documented. */
export interface CompactMovementSummary extends Omit<MovementMetadata, "title" | "key" | "verification"> {
  readonly metadata: Pick<CompactMovementMetadata, "title" | "key" | "verification">;
  readonly verificationTier?: MovementVerification["tier"];
}

export interface CompactWorkMetadata extends Omit<WorkMetadata, "movements"> {
  /** The original catalog identifier, equal to workId. */
  readonly id: string;
  /** The catalog number in the original WTC field. */
  readonly bwv: string;
  readonly movements: readonly CompactMovementSummary[];
}

/** A playable movement in Compact Score IR Schema v1. */
export interface CompactMovementAsset extends Readonly<MovementVoiceMapping> {
  readonly workId: string;
  readonly movementId: string;
  readonly score: string;
  readonly metadata: CompactMovementMetadata;
}

export type PackagedCompactMovementAsset = CompactMovementAsset & {
  readonly metadata: CompactMovementMetadata & { readonly verification: MovementVerification };
};

export type AssetLoader = (id: string, options: { readonly signal: AbortSignal }) =>
  CompactMovementAsset | Promise<CompactMovementAsset>;

export interface AssetPlayer {
  play(asset: CompactMovementAsset | string, options?: PlayOptions): Promise<MixedPlayback>;
  signature(): Promise<Playback>;
  stop(): void;
  getVoices(asset: CompactMovementAsset | string): Promise<readonly Voice[]>;
  getPerformance(asset: CompactMovementAsset | string, options?: PerformanceOptions): Promise<PerformanceTimeline>;
}

function playable(asset: CompactMovementAsset): MovementPlayback {
  return { id: asset.id, voices: asset.voices, compile: (options) => compileCompactMovement(asset, options) };
}

/** Start playback from a browser user gesture. */
export function play(asset: CompactMovementAsset, options?: PlayOptions): Promise<MixedPlayback> {
  return defaultPlaybackSession().playMovement(() => playable(asset), options);
}

export async function getVoices(asset: CompactMovementAsset): Promise<readonly Voice[]> {
  return getMovementVoices(playable(asset));
}

export async function getPerformance(asset: CompactMovementAsset, options?: PerformanceOptions): Promise<PerformanceTimeline> {
  return performanceTimeline(compileCompactMovement(asset, options));
}

/** Create an independent player with a loader for the optional string entry points. */
export function createPlayer({ loadAsset }: { readonly loadAsset: AssetLoader }): AssetPlayer {
  const player = createPlaybackSession();

  async function resolve(asset: CompactMovementAsset | string, signal: AbortSignal) {
    if (typeof asset !== "string") return asset;
    const loaded = await loadAsset(asset, { signal });
    signal.throwIfAborted();
    if (loaded.id !== asset) throw new Error(`Unexpected playback asset for ${asset}.`);
    return loaded;
  }

  return {
    play: (asset, options) => player.playMovement(async (signal) => playable(await resolve(asset, signal)), options),
    signature: player.signature,
    stop: player.stop,
    async getVoices(asset) {
      return getVoices(await resolve(asset, new AbortController().signal));
    },
    async getPerformance(asset, options) {
      return getPerformance(await resolve(asset, new AbortController().signal), options);
    },
  };
}
