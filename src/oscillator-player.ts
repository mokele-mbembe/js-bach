import type { Performance } from "./performance.js";
import type { PerformanceEvent } from "./playback-asset.js";

const LOOKAHEAD_SECONDS = 0.15;
const UPDATE_MS = 25;
const STOP_FADE_SECONDS = 0.012;
const VOICE_GAIN_TIME_CONSTANT = 0.003;
const VOICE_PAN_TIME_CONSTANT = 0.01;
const NOTE_PEAK_GAIN = 0.18;
const MASTER_GAIN = 0.6;
const ENSEMBLE_PEAK_LEVEL = 0.7;
const COMPRESSOR_DELAY_SECONDS = 0.006;
// The WTC and BWV 1007 baseline has up to 11 simultaneous notes and five named buses.
const LEGACY_MAX_SIMULTANEOUS_NOTES = 11;
const LEGACY_MAX_VOICES = 5;
const PURE_FIFTH_CENTS = 1200 * Math.log2(3 / 2);
const PYTHAGOREAN_COMMA = 12 * PURE_FIFTH_CENTS - 7 * 1200;
const SYNTONIC_COMMA = 1200 * Math.log2(81 / 80);
const harpsichordWaves = new WeakMap<BaseAudioContext, PeriodicWave>();

function harpsichordWave(context: BaseAudioContext): PeriodicWave {
  const cached = harpsichordWaves.get(context);
  if (cached) return cached;
  const harmonics = new Float32Array(25);
  for (let partial = 1; partial < harmonics.length; partial++) {
    // A pluck a seventh of the way along the string, with extra high-frequency rolloff.
    harmonics[partial] = Math.sin(Math.PI * partial / 7) / (partial * (1 + partial / 6));
  }
  const wave = context.createPeriodicWave(new Float32Array(harmonics.length), harmonics);
  harpsichordWaves.set(context, wave);
  return wave;
}

function fifthOffsets(narrowingCents: number, narrowed: readonly number[], schismaFrom?: number): number[] {
  const offsets: number[] = [];
  let cents = 0;
  for (let step = 0; step < 12; step++) {
    const pitchClass = step * 7 % 12;
    offsets[pitchClass] = cents;
    cents += PURE_FIFTH_CENTS - 700;
    if (narrowed.includes(pitchClass)) cents -= narrowingCents;
    if (pitchClass === schismaFrom) cents -= PYTHAGOREAN_COMMA - SYNTONIC_COMMA;
  }
  // Use A as the common frequency reference across all temperaments.
  return offsets.map((offset) => offset - offsets[9]);
}

const temperamentOffsets = {
  "12-tet": undefined,
  // Narrow the fifths above C, G, D and B.
  "werckmeister-iii": fifthOffsets(PYTHAGOREAN_COMMA / 4, [0, 7, 2, 11]),
  // Narrow the fifths above C, G, D and A, with the residual schisma at F♯–C♯.
  "kirnberger-iii": fifthOffsets(SYNTONIC_COMMA / 4, [0, 7, 2, 9], 6),
  // Narrow the six consecutive fifths from F–C through E–B.
  vallotti: fifthOffsets(PYTHAGOREAN_COMMA / 6, [5, 0, 7, 2, 9, 4]),
};

export type Temperament = keyof typeof temperamentOffsets;
export type Instrument = "triangle" | "harpsichord";

export interface Playback {
  position(): number;
  stop(): void;
}

export interface MixedPlayback extends Playback {
  /** Change a voice's gain by ID while the timeline continues. Browser playback also accepts its display name. */
  setVoiceMuted(voice: string, muted: boolean): void;
  /** Pan a voice between -1 (left) and 1 (right). Browser playback also accepts its display name. */
  setVoicePan(voice: string, pan: number): void;
}

/** A note on the selected performance's timeline with its transposed MIDI key and scheduled AudioContext times. */
export interface ScheduledNote extends PerformanceEvent {
  /** Audio clock onset. After a seek, a sustained note starts at the new playback origin. */
  readonly audioStartTime: number;
  readonly audioEndTime: number;
}

export interface PlayOptions {
  /** Voice IDs whose gains start at zero. Their notes are still scheduled. */
  muted?: readonly string[];
  /** Initial stereo position by voice ID. Unspecified voices start centered. */
  pan?: Readonly<Record<string, number>>;
  /** Start at this point on the performance timeline, including any notes still sounding. */
  startSeconds?: number;
  /** Playback speed from 0.5 to 2. Defaults to 1. Positions remain in performance seconds. */
  tempoRate?: number;
  /** Signed semitone shift from -12 to 12. Defaults to 0. */
  transpose?: number;
  /** The temperament applied to pitches after transposition. Defaults to twelve-tone equal temperament. */
  temperament?: Temperament;
  /** Reference frequency for MIDI 69 (A4), from 380 to 500 Hz. Defaults to 440. */
  a4?: number;
  /** Oscillator timbre. Defaults to the triangle wave. */
  instrument?: Instrument;
  /** Called within the 150 ms lookahead, including for muted notes. A rejected callback stops playback. */
  onNote?: (note: ScheduledNote) => void;
}

export function validateVoicePan(value: number): void {
  if (!Number.isFinite(value) || value < -1 || value > 1) {
    throw new RangeError("Voice pan must be between -1 and 1.");
  }
}

type VoiceBus = { gain: GainNode; panner?: StereoPannerNode; muted: boolean };

function ensembleGain(notes: Performance["notes"], buses: ReadonlyMap<string, VoiceBus>): number {
  if (notes.length <= LEGACY_MAX_SIMULTANEOUS_NOTES && buses.size <= LEGACY_MAX_VOICES) return MASTER_GAIN;

  // The scheduler and envelopes share [start, end). Both instruments are damped by end;
  // the harpsichord's filter sits before the envelope so its tail also ends there.
  const byEnd = notes.filter(({ startSeconds, endSeconds }) => startSeconds < endSeconds)
    .sort((left, right) => left.endSeconds - right.endSeconds);
  let endIndex = 0;
  let sounding = 0;
  let panned = 0;
  let peakNotes = 0;
  let peakWeight = 0;
  const hasPanner = ({ voiceId }: Performance["notes"][number]) =>
    Number(voiceId !== undefined && buses.get(voiceId)?.panner !== undefined);
  for (const note of notes) {
    if (note.endSeconds <= note.startSeconds) continue;
    while (endIndex < byEnd.length && byEnd[endIndex].endSeconds <= note.startSeconds) {
      sounding--;
      panned -= hasPanner(byEnd[endIndex++]);
    }
    sounding++;
    panned += hasPanner(note);
    peakNotes = Math.max(peakNotes, sounding);
    // A mono panner cannot exceed its input in either channel. Its note input
    // includes √2 compensation to match the legacy output level when centered.
    peakWeight = Math.max(peakWeight, sounding + panned * (Math.SQRT2 - 1));
  }
  if (peakNotes <= LEGACY_MAX_SIMULTANEOUS_NOTES && buses.size <= LEGACY_MAX_VOICES) return MASTER_GAIN;
  return Math.min(MASTER_GAIN, ENSEMBLE_PEAK_LEVEL / (NOTE_PEAK_GAIN * peakWeight));
}

/** Schedules a performance on an already running AudioContext. */
export function playPerformance(
  context: AudioContext,
  performance: Performance,
  onEnded: () => void,
  voiceIds?: undefined,
  options?: PlayOptions,
): Playback;
export function playPerformance(
  context: AudioContext,
  performance: Performance,
  onEnded: () => void,
  voiceIds: readonly string[],
  options?: PlayOptions,
): MixedPlayback;
export function playPerformance(
  context: AudioContext,
  performance: Performance,
  onEnded: () => void,
  voiceIds?: readonly string[],
  {
    muted, pan, startSeconds: seek = 0, tempoRate = 1, transpose = 0,
    temperament = "12-tet", a4 = 440, instrument = "triangle", onNote,
  }: PlayOptions = {},
): Playback | MixedPlayback {
  if (!Number.isFinite(seek) || seek < 0 || seek > performance.durationSeconds) {
    throw new RangeError(`startSeconds must be between 0 and ${performance.durationSeconds}.`);
  }
  if (!Number.isFinite(tempoRate) || tempoRate < 0.5 || tempoRate > 2) {
    throw new RangeError("tempoRate must be between 0.5 and 2.");
  }
  if (!Number.isInteger(transpose) || transpose < -12 || transpose > 12) {
    throw new RangeError("transpose must be an integer between -12 and 12.");
  }
  if (typeof temperament !== "string" || !Object.hasOwn(temperamentOffsets, temperament)) {
    throw new RangeError(`Unknown temperament. Choose one of ${Object.keys(temperamentOffsets).join(", ")}.`);
  }
  if (!Number.isFinite(a4) || a4 < 380 || a4 > 500) throw new RangeError("a4 must be between 380 and 500 Hz.");
  if (instrument !== "triangle" && instrument !== "harpsichord") {
    throw new RangeError("instrument must be triangle or harpsichord.");
  }
  const offsets = temperamentOffsets[temperament];
  const ids = new Set(voiceIds);
  const initiallyMuted = new Set(muted);
  const initialPan = new Map(Object.entries(pan ?? {}));
  function checkVoice(id: string): void {
    if (!ids.has(id)) throw new RangeError(`Unknown playback voice "${id}".`);
  }
  for (const id of initiallyMuted) checkVoice(id);
  for (const [id, value] of initialPan) {
    checkVoice(id);
    validateVoicePan(value);
  }

  const wave = instrument === "harpsichord" ? harpsichordWave(context) : undefined;
  const master = context.createGain();
  const voices = new Map<string, VoiceBus>();
  for (const id of ids) {
    const gain = context.createGain();
    const panner = context.createStereoPanner?.();
    const isMuted = initiallyMuted.has(id);
    gain.gain.value = isMuted ? 0 : 1;
    if (panner) {
      panner.pan.value = initialPan.get(id) ?? 0;
      gain.connect(panner);
    }
    voices.set(id, { gain, panner, muted: isMuted });
  }

  // Analyze the full movement so seek, mute, and pan never move its gain baseline.
  const gain = ensembleGain(performance.notes, voices);
  const compressor = gain < MASTER_GAIN ? context.createDynamicsCompressor?.() : undefined;
  const mix = compressor ? context.createGain() : master;
  master.gain.value = compressor ? MASTER_GAIN : gain;
  if (compressor) {
    mix.gain.value = gain / MASTER_GAIN;
    compressor.threshold.value = -2;
    compressor.knee.value = 0;
    compressor.ratio.value = 12;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.08;
    mix.connect(compressor);
    compressor.connect(master);
  }
  master.connect(context.destination);
  for (const { gain, panner } of voices.values()) (panner ?? gain).connect(mix);

  const start = context.currentTime + 0.05;
  const active = new Map<OscillatorNode, number>();
  let cursor = 0;
  let stopped = false;

  function audioTimeAt(position: number): number {
    return start + (position - seek) / tempoRate;
  }

  function disconnect(): void {
    for (const { gain, panner } of voices.values()) {
      gain.disconnect();
      panner?.disconnect();
    }
    if (compressor) {
      mix.disconnect();
      compressor.disconnect();
    }
    master.disconnect();
  }

  function setVoiceMuted(voiceId: string, muted: boolean): void {
    if (stopped) return;
    const voice = voices.get(voiceId);
    if (!voice) throw new RangeError(`Unknown playback voice "${voiceId}".`);
    if (voice.muted === muted) return;
    voice.gain.gain.setTargetAtTime(muted ? 0 : 1, context.currentTime, VOICE_GAIN_TIME_CONSTANT);
    voice.muted = muted;
  }

  function setVoicePan(voiceId: string, value: number): void {
    checkVoice(voiceId);
    validateVoicePan(value);
    if (!stopped) voices.get(voiceId)?.panner?.pan.setTargetAtTime(value, context.currentTime, VOICE_PAN_TIME_CONSTANT);
  }

  function schedule(pitch: number, onset: number, end: number, output: GainNode, peak: number): void {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const filter = wave ? context.createBiquadFilter?.() : undefined;
    if (wave) oscillator.setPeriodicWave(wave);
    else oscillator.type = "triangle";
    const pitchClass = (pitch % 12 + 12) % 12;
    const cents = offsets?.[pitchClass] ?? 0;
    const frequency = a4 * 2 ** ((pitch - 69 + cents / 100) / 12);
    oscillator.frequency.value = frequency;

    const quarterDuration = (end - onset) / 4;
    const attackEnd = onset + Math.min(wave ? 0.003 : 0.008, quarterDuration);
    const releaseStart = end - Math.min(wave ? 0.016 : 0.018, quarterDuration);
    if (filter) {
      const nyquist = context.sampleRate / 2;
      filter.type = "lowpass";
      // Keep the cutoff from boosting partials as it sweeps past them.
      filter.Q.value = -3;
      filter.frequency.setValueAtTime(Math.min(nyquist, 16 * frequency), onset);
      filter.frequency.exponentialRampToValueAtTime(
        Math.min(nyquist, 2.25 * frequency), Math.min(onset + 0.18, releaseStart),
      );
      filter.connect(envelope);
    }
    oscillator.connect(filter ?? envelope);
    envelope.connect(output);
    envelope.gain.setValueAtTime(0, onset);
    envelope.gain.linearRampToValueAtTime(peak, attackEnd);
    if (wave) {
      // Let the pluck decay into a quieter ring, then damp it at the written release.
      const hold = releaseStart - attackEnd;
      const pluckDuration = Math.min(0.11, hold / 2);
      const ringStart = attackEnd + pluckDuration;
      const ringLevel = peak * Math.exp(-pluckDuration / 0.07);
      const ringTime = 0.75 * 2 ** ((60 - pitch) / 36);
      const floor = peak * 0.0001;
      const floorTime = ringStart + ringTime * Math.log(ringLevel / floor);
      envelope.gain.exponentialRampToValueAtTime(ringLevel, ringStart);
      if (floorTime < releaseStart) {
        envelope.gain.exponentialRampToValueAtTime(floor, floorTime);
        envelope.gain.setValueAtTime(floor, releaseStart);
      } else {
        const releaseLevel = ringLevel * Math.exp(-(hold - pluckDuration) / ringTime);
        envelope.gain.exponentialRampToValueAtTime(Math.max(floor, releaseLevel), releaseStart);
      }
    } else {
      envelope.gain.setValueAtTime(peak, releaseStart);
    }
    envelope.gain.linearRampToValueAtTime(0, end);

    active.set(oscillator, onset);
    oscillator.addEventListener("ended", () => {
      active.delete(oscillator);
      oscillator.disconnect();
      filter?.disconnect();
      envelope.disconnect();
      if (stopped && active.size === 0) disconnect();
    }, { once: true });
    oscillator.start(onset);
    oscillator.stop(end);
  }

  function stop(): void {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    if (active.size === 0) {
      disconnect();
      return;
    }

    const now = context.currentTime;
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0, now + STOP_FADE_SECONDS);
    for (const [oscillator, onset] of active) {
      oscillator.stop(onset > now ? now : now + STOP_FADE_SECONDS);
    }
  }

  function pump(): void {
    try {
      const deadline = context.currentTime + LOOKAHEAD_SECONDS;
      while (!stopped && cursor < performance.notes.length) {
        const { midiPitch, startSeconds, endSeconds, voice, voiceId, partId, staff } = performance.notes[cursor];
        const onset = audioTimeAt(Math.max(startSeconds, seek));
        if (onset >= deadline) break;
        cursor++;
        const now = context.currentTime;
        if (endSeconds <= seek) continue;
        const end = audioTimeAt(endSeconds);
        if (end <= now) continue;
        const bus = voiceId === undefined ? undefined : voices.get(voiceId);
        // Offset the centered mono panner's 1/√2 per channel while preserving its equal-power curve.
        const peak = bus?.panner ? NOTE_PEAK_GAIN * Math.SQRT2 : NOTE_PEAK_GAIN;
        const audioStartTime = Math.max(now, onset);
        const pitch = midiPitch + transpose;
        schedule(pitch, audioStartTime, end, bus?.gain ?? mix, peak);
        const result: unknown = onNote?.({ midiPitch: pitch, startSeconds, endSeconds, voiceId: voiceId ?? null, scoreVoice: voice,
          ...(partId === undefined ? {} : { partId }), ...(staff === undefined ? {} : { staff }), audioStartTime, audioEndTime: end });
        if (result !== null && (typeof result === "object" || typeof result === "function")) {
          // Observe returned promises without pausing the lookahead loop.
          void Promise.resolve(result).catch((error: unknown) => {
            stop();
            queueMicrotask(() => { throw error; });
          });
        }
      }

      const outputTail = compressor ? COMPRESSOR_DELAY_SECONDS : 0;
      if (!stopped && context.currentTime >= audioTimeAt(performance.durationSeconds) + outputTail) {
        stop();
        onEnded();
      }
    } catch (error) {
      stop();
      throw error;
    }
  }

  const timer = setInterval(pump, UPDATE_MS);
  // Let callers receive the handle before any callback can stop playback.
  if (!onNote) pump();
  const playback = {
    position: () => Math.min(seek + Math.max(0, context.currentTime - start) * tempoRate, performance.durationSeconds),
    stop,
  };
  return voiceIds ? { ...playback, setVoiceMuted, setVoicePan } : playback;
}
