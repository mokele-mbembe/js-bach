import {
  playPerformance, validateInstrument, validateVoicePan, type Instrument, type Playback, type MixedPlayback, type ScheduledNote,
  type PlayOptions as SchedulerOptions,
} from "./oscillator-player.js";
import type { Performance, PerformanceOptions } from "./performance.js";
import { describeVoices, soloMusicalVoice, type Voice } from "./playback-asset.js";
import type { VoiceGroup } from "./score-voices.js";

const signaturePitches = [70, 69, 72, 71]; // B♭4–A4–C5–B♮4.
const signatureStep = 0.25;
const signaturePerformance: Performance = {
  durationSeconds: signaturePitches.length * signatureStep,
  notes: signaturePitches.map((midiPitch, index) => ({
    midiPitch, voice: "1", startSeconds: index * signatureStep, endSeconds: index * signatureStep + 0.21,
  })),
};

export interface PlayOptions extends PerformanceOptions, Pick<SchedulerOptions, "tempoRate" | "transpose" | "temperament" | "a4" | "instrument"> {
  /** A solo voice by its name or ID, such as "Alto" or "alto". Defaults to all voices. */
  voice?: string;
  /** Voice names or IDs to mute from the start. During a solo, only the selected voice is available. */
  muted?: readonly string[];
  /** Initial stereo positions from -1 to 1 by voice name or ID. During a solo, only that voice is available. */
  pan?: Readonly<Record<string, number>>;
  /** Override instrument by voice name or ID. During a solo, only that voice is available. */
  voiceInstruments?: Readonly<Record<string, Instrument>>;
  /** Start on the full movement timeline. Omit for the usual solo playback starting at its first entrance. */
  startSeconds?: number;
  /**
   * Called after play resolves, up to 150 ms before a note starts. Includes muted notes.
   * Note times retain their performance coordinates. Audio timings reflect seek and speed, and MIDI pitch reflects transpose.
   * Scheduling continues while a callback promise is pending. A throw or rejection stops playback.
   */
  onNote?: (note: ScheduledNote) => void;
}

export interface MovementPlayback {
  readonly id: string;
  readonly voices?: VoiceGroup[];
  compile(options?: PerformanceOptions): Performance | Promise<Performance>;
}

export async function getMovementVoices(asset: MovementPlayback): Promise<readonly Voice[]> {
  if (asset.voices?.length) return describeVoices(asset.voices).voices;
  return (await asset.compile()).voices ?? Object.freeze([]);
}

export function createPlaybackSession() {
  let audio: AudioContext | undefined;
  let pending: AbortController | undefined;
  let active: Playback | undefined;

  function replacePlayback(next?: AbortController): void {
    const previousRequest = pending;
    const previousPlayback = active;
    // Abort listeners can synchronously start or stop playback again.
    pending = next;
    active = undefined;
    previousPlayback?.stop();
    previousRequest?.abort();
  }

  function stop(): void {
    replacePlayback();
  }

  async function startPlayback<Data, Handle extends Playback>(
    load: (signal: AbortSignal) => Data | Promise<Data>,
    schedule: (context: AudioContext, data: Data) => Handle,
  ): Promise<Handle> {
    if (typeof AudioContext !== "function") throw new Error("Playback requires a browser with Web Audio.");

    const request = new AbortController();
    const { signal } = request;
    try {
      replacePlayback(request);
      signal.throwIfAborted();
      const context = audio ??= new AudioContext();
      // Request audio access while still inside the user's click or key handler.
      const resumed = context.resume();
      const loaded = Promise.resolve().then(() => {
        signal.throwIfAborted();
        return load(signal);
      });
      let cancel!: () => void;
      const canceled = new Promise<never>((_, reject) => {
        cancel = () => reject(signal.reason);
        signal.addEventListener("abort", cancel, { once: true });
      });
      try {
        const [data] = await Promise.race([Promise.all([loaded, resumed]), canceled]);
        signal.throwIfAborted();
        return schedule(context, data);
      } finally {
        signal.removeEventListener("abort", cancel);
      }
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

  function playMovement(load: (signal: AbortSignal) => MovementPlayback | Promise<MovementPlayback>, {
    voice, muted = [], pan = {}, voiceInstruments = {}, startSeconds, tempoRate, transpose, temperament, a4, instrument, ornaments, onNote,
  }: PlayOptions = {}): Promise<MixedPlayback> {
    return startPlayback(async (signal) => {
      const asset = await load(signal);
      signal.throwIfAborted();
      const fullPerformance = await asset.compile({ ornaments });
      signal.throwIfAborted();
      const voices = fullPerformance.voices ?? describeVoices(asset.voices).voices;
      function voiceId(label: string, available: readonly Voice[]): string {
        if (available.some(({ id }) => id === label)) return label;
        const matching = available.filter(({ name }) => name === label);
        if (matching.length === 1) return matching[0].id;
        if (matching.length > 1) throw new RangeError(`Ambiguous voice "${label}". Use a part ID.`);
        const names = available.map(({ name }) => name).join(", ");
        throw new RangeError(names
          ? `Unknown voice "${label}" for ${asset.id}. Available voices: ${names}.`
          : `${asset.id} has no selectable voices.`);
      }
      const soloId = voice === undefined ? undefined : voiceId(voice, voices);
      const available = soloId === undefined ? voices : voices.filter(({ id }) => id === soloId);
      const mutedIds = muted.map((name) => voiceId(name, available));
      const panById = Object.fromEntries(Object.entries(pan).map(([name, value]) => {
        validateVoicePan(value);
        return [voiceId(name, available), value];
      }));
      const instrumentsById = Object.fromEntries(Object.entries(voiceInstruments).map(([name, value]) => {
        validateInstrument(value);
        return [voiceId(name, available), value];
      }));
      const performance = soloId === undefined ? fullPerformance
        : soloMusicalVoice(fullPerformance, soloId, startSeconds === undefined ? "solo" : "movement");

      const options = {
        muted: mutedIds,
        pan: panById,
        voiceInstruments: instrumentsById,
        startSeconds,
        tempoRate,
        transpose,
        temperament,
        a4,
        instrument,
        onNote,
      };
      return { performance, options, voiceIds: available.map(({ id }) => id), resolveVoiceId: (name: string) => voiceId(name, available) };
    }, (context, { performance, options, voiceIds, resolveVoiceId }) =>
      schedulePerformance(context, performance, options, voiceIds, resolveVoiceId));
  }

  function signature(): Promise<Playback> {
    return startPlayback(() => signaturePerformance, (context, performance) => schedulePerformance(context, performance));
  }

  return { playMovement, signature, stop };
}
