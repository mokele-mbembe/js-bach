import { createPlaybackSession, type MovementPlayback, type PlayOptions as TransportOptions } from "./browser-transport.js";
import { decodePlayback, describeVoices, performanceTimeline, type PlaybackAsset, type PerformanceTimeline, type Voice } from "./playback-asset.js";
import type { MixedPlayback, Playback } from "./oscillator-player.js";

export type { Instrument, MixedPlayback, Playback, ScheduledNote, Temperament } from "./oscillator-player.js";
export type { PerformanceEvent, PerformanceTimeline, Voice } from "./playback-asset.js";

export interface MovementOptions {
  /** The selected movement. Defaults to the prelude. */
  movement?: "prelude" | "fugue";
}

export interface PlayOptions extends MovementOptions, TransportOptions {}

export interface BrowserPlayer {
  /** Start playback from a browser user gesture. Stops the previous playback. */
  play(bwv: string, options?: PlayOptions): Promise<MixedPlayback>;
  /** Play the four-note B–A–C–H motif from a browser user gesture. Stops the previous playback. */
  signature(): Promise<Playback>;
  /** Stop active playback or cancel a pending start with an AbortError. */
  stop(): void;
  /** Query verified musical voices. Returns an empty list when voice groups are unavailable. */
  getVoices(bwv: string, options?: MovementOptions): Promise<readonly Voice[]>;
  /** Read the performed pitches and timings on the full movement's timeline. */
  getPerformance(bwv: string, options?: MovementOptions): Promise<PerformanceTimeline>;
}

export function createBrowserLibrary(
  findMovement: (id: string) => (() => Promise<MovementPlayback>) | undefined,
): BrowserPlayer {
  const session = createPlaybackSession();

  function movementLoader(bwv: string, movement: MovementOptions["movement"] = "prelude") {
    if (typeof bwv !== "string" || !/^bwv\d+$/i.test(bwv.trim())) {
      throw new RangeError("Enter a work ID such as bwv846.");
    }
    if (movement !== "prelude" && movement !== "fugue") {
      throw new RangeError('Choose movement "prelude" or "fugue".');
    }
    const id = `${bwv.trim().toLowerCase()}-${movement}`;
    const loader = findMovement(id);
    if (!loader) throw new RangeError(`No playback data available for ${id}.`);
    return async () => {
      const asset = await loader();
      if (asset.id !== id) throw new Error(`Unexpected playback asset for ${id}.`);
      return asset;
    };
  }

  return {
    async play(bwv, { movement, ...options } = {}) {
      return session.playMovement(movementLoader(bwv, movement), options);
    },
    signature: session.signature,
    stop: session.stop,
    async getVoices(bwv, { movement } = {}) {
      return describeVoices((await movementLoader(bwv, movement)()).voices).voices;
    },
    async getPerformance(bwv, { movement } = {}) {
      const asset = await movementLoader(bwv, movement)();
      return performanceTimeline(await asset.compile());
    },
  };
}

export function createBrowserPlayer(
  findMovement: (id: string) => (() => Promise<PlaybackAsset>) | undefined,
): BrowserPlayer {
  return createBrowserLibrary((id) => {
    const load = findMovement(id);
    if (load) return async () => {
      const asset = await load();
      return { id: asset.source.id, voices: asset.source.voices, compile: () => decodePlayback(asset) };
    };
  });
}
