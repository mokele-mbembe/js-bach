import {
  playPerformance, validateVoicePan, type Playback, type MixedPlayback, type ScheduledNote,
  type PlayOptions as SchedulerOptions,
} from "./oscillator-player.js";
import type { Performance } from "./performance.js";
import {
  decodePlayback, describeVoices, performanceTimeline, soloMusicalVoice,
  type PlaybackAsset, type PerformanceTimeline, type Voice,
} from "./playback-asset.js";

export type { Instrument, MixedPlayback, Playback, ScheduledNote, Temperament } from "./oscillator-player.js";
export type { PerformanceEvent, PerformanceTimeline, Voice } from "./playback-asset.js";

const signaturePitches = [70, 69, 72, 71]; // B♭4–A4–C5–B♮4.
const signatureStep = 0.25;
const signaturePerformance: Performance = {
  durationSeconds: signaturePitches.length * signatureStep,
  notes: signaturePitches.map((midiPitch, index) => ({
    midiPitch, voice: "1", startSeconds: index * signatureStep, endSeconds: index * signatureStep + 0.21,
  })),
};

export interface MovementOptions {
  /** The selected movement. Defaults to the prelude. */
  movement?: "prelude" | "fugue";
}

export interface PlayOptions extends MovementOptions, Pick<SchedulerOptions, "tempoRate" | "transpose" | "temperament" | "a4" | "instrument"> {
  /** A solo voice by its name or ID, such as "Alto" or "alto". Defaults to all voices. */
  voice?: string;
  /** Voice names or IDs to mute from the start. During a solo, only the selected voice is available. */
  muted?: readonly string[];
  /** Initial stereo positions from -1 to 1 by voice name or ID. During a solo, only that voice is available. */
  pan?: Readonly<Record<string, number>>;
  /** Start on the full movement timeline. Omit for the usual solo playback starting at its first entrance. */
  startSeconds?: number;
  /**
   * Called after play resolves, up to 150 ms before a note starts. Includes muted notes.
   * Note times retain their performance coordinates. Audio timings reflect seek and speed, and MIDI pitch reflects transpose.
   * Scheduling continues while a callback promise is pending. A throw or rejection stops playback.
   */
  onNote?: (note: ScheduledNote) => void;
}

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

export function createBrowserPlayer(
  findMovement: (id: string) => (() => Promise<PlaybackAsset>) | undefined,
): BrowserPlayer {
  let audio: AudioContext | undefined;
  let pending: AbortController | undefined;
  let active: Playback | undefined;

  function stop(): void {
    pending?.abort();
    pending = undefined;
    active?.stop();
  }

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
      if (asset.source.id !== id) throw new Error(`Unexpected playback asset for ${id}.`);
      return asset;
    };
  }

  async function getVoices(bwv: string, { movement }: MovementOptions = {}): Promise<readonly Voice[]> {
    const asset = await movementLoader(bwv, movement)();
    return describeVoices(asset.source.voices).voices;
  }

  async function getPerformance(bwv: string, { movement }: MovementOptions = {}): Promise<PerformanceTimeline> {
    const asset = await movementLoader(bwv, movement)();
    return performanceTimeline(decodePlayback(asset));
  }

  async function startPlayback<Data, Handle extends Playback>(
    load: () => Data | Promise<Data>,
    schedule: (context: AudioContext, data: Data) => Handle,
  ): Promise<Handle> {
    if (typeof AudioContext !== "function") throw new Error("Playback requires a browser with Web Audio.");

    stop();
    const request = new AbortController();
    const { signal } = request;
    pending = request;
    try {
      const context = audio ??= new AudioContext();
      // Request audio access while still inside the user's click or key handler.
      const resumed = context.resume();
      const loaded = Promise.resolve().then(() => {
        signal.throwIfAborted();
        return load();
      });
      const canceled = new Promise<never>((_, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      });
      const [data] = await Promise.race([Promise.all([loaded, resumed]), canceled]);
      signal.throwIfAborted();
      return schedule(context, data);
    } finally {
      if (pending === request) pending = undefined;
    }
  }

  function schedulePerformance(
    context: AudioContext,
    performance: Performance,
    { onNote, ...options }: SchedulerOptions = {},
    voiceIds: readonly string[] = [],
    resolveVoiceId = (id: string) => id,
  ): MixedPlayback {
    let finalPosition: number | undefined;
    let playback: MixedPlayback;
    const handle: MixedPlayback = {
      position: () => finalPosition ?? playback.position(),
      setVoiceMuted: (name, muted) => playback.setVoiceMuted(resolveVoiceId(name), muted),
      setVoicePan: (name, value) => playback.setVoicePan(resolveVoiceId(name), value),
      stop() {
        if (finalPosition === undefined) {
          finalPosition = playback.position();
          playback.stop();
        }
        if (active === handle) active = undefined;
      },
    };
    function stopOnCallbackError(error: unknown): never {
      handle.stop();
      throw error;
    }
    playback = playPerformance(context, performance, () => {
      finalPosition = performance.durationSeconds;
      if (active === handle) active = undefined;
    }, voiceIds, {
      ...options,
      onNote: onNote && ((note) => {
        try {
          const result: unknown = onNote(note);
          if (result !== null && (typeof result === "object" || typeof result === "function")) {
            return Promise.resolve(result).catch(stopOnCallbackError);
          }
        } catch (error) {
          stopOnCallbackError(error);
        }
      }),
    });
    if (finalPosition === undefined) active = handle;
    return handle;
  }

  async function play(bwv: string, {
    movement, voice, muted = [], pan = {}, startSeconds, tempoRate, transpose, temperament, a4, instrument, onNote,
  }: PlayOptions = {}): Promise<MixedPlayback> {
    const load = movementLoader(bwv, movement);
    return startPlayback(load, (context, asset) => {
      const { voices } = describeVoices(asset.source.voices);
      function voiceId(label: string, available: readonly Voice[]): string {
        const group = available.find(({ id, name }) => id === label || name === label);
        if (group) return group.id;
        const names = available.map(({ name }) => name).join(", ");
        throw new RangeError(names
          ? `Unknown voice "${label}" for ${asset.source.id}. Available voices: ${names}.`
          : `${asset.source.id} has no selectable voices.`);
      }
      const soloId = voice === undefined ? undefined : voiceId(voice, voices);
      const available = soloId === undefined ? voices : voices.filter(({ id }) => id === soloId);
      const mutedIds = muted.map((name) => voiceId(name, available));
      const panById = Object.fromEntries(Object.entries(pan).map(([name, value]) => {
        validateVoicePan(value);
        return [voiceId(name, available), value];
      }));
      const fullPerformance = decodePlayback(asset);
      const performance = soloId === undefined ? fullPerformance
        : soloMusicalVoice(fullPerformance, soloId, startSeconds === undefined ? "solo" : "movement");

      return schedulePerformance(context, performance, {
        muted: mutedIds,
        pan: panById,
        startSeconds,
        tempoRate,
        transpose,
        temperament,
        a4,
        instrument,
        onNote,
      }, available.map(({ id }) => id), (name) => voiceId(name, available));
    });
  }

  function signature(): Promise<Playback> {
    return startPlayback(() => signaturePerformance, (context, performance) => schedulePerformance(context, performance));
  }

  return { play, signature, stop, getVoices, getPerformance };
}
