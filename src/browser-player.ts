import { createPlaybackSession, getMovementVoices, type MovementPlayback, type PlayOptions as TransportOptions } from "./browser-transport.js";
import { performanceTimeline, type PerformanceTimeline, type Voice } from "./playback-asset.js";
import type { MixedPlayback, Playback } from "./oscillator-player.js";
import type { PerformanceOptions as ScorePerformanceOptions } from "./performance.js";

export type { Instrument, MixedPlayback, Playback, ScheduledNote, Temperament } from "./oscillator-player.js";
export type { PerformanceEvent, PerformanceTimeline, Voice } from "./playback-asset.js";

export interface MovementOptions {
  /** A movement ID. Omit to use the work's default movement. */
  movement?: string;
}

export interface PlayOptions extends MovementOptions, TransportOptions {}
export interface PerformanceOptions extends MovementOptions, ScorePerformanceOptions {}

export interface BrowserPlayer {
  /** Start playback from a browser user gesture. Stops the previous playback. */
  play(workId: string, options?: PlayOptions): Promise<MixedPlayback>;
  /** Play the four-note B–A–C–H motif from a browser user gesture. Stops the previous playback. */
  signature(): Promise<Playback>;
  /** Stop active playback or cancel a pending start with an AbortError. */
  stop(): void;
  /** Query the available musical voices or part buses. */
  getVoices(workId: string, options?: MovementOptions): Promise<readonly Voice[]>;
  /** Read the performed pitches and timings on the full movement's timeline. */
  getPerformance(workId: string, options?: PerformanceOptions): Promise<PerformanceTimeline>;
}

export function createBrowserLibrary(
  resolveMovement: (workId: string, movementId?: string) => { id: string; load(): Promise<MovementPlayback> },
  session = createPlaybackSession(),
): BrowserPlayer {
  function movementLoader(workId: string, movement?: string) {
    const { id, load } = resolveMovement(workId, movement);
    return async () => {
      const asset = await load();
      if (asset.id !== id) throw new Error(`Unexpected playback asset for ${id}.`);
      return asset;
    };
  }

  return {
    async play(workId, { movement, ...options } = {}) {
      return session.playMovement(movementLoader(workId, movement), options);
    },
    signature: session.signature,
    stop: session.stop,
    async getVoices(workId, { movement } = {}) {
      return getMovementVoices(await movementLoader(workId, movement)());
    },
    async getPerformance(workId, { movement, ...options } = {}) {
      const asset = await movementLoader(workId, movement)();
      return performanceTimeline(await asset.compile(options));
    },
  };
}
