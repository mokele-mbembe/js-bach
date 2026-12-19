import { toPerformance, type Performance, type PerformanceOptions, type ResolveVoice } from "./performance.js";
import { describeVoices } from "./playback-asset.js";
import { midiPitch, type ScoreIR } from "./score-ir.js";

export interface VoiceGroup {
  name: string;
  ids: string[];
}

export interface VoiceOverride {
  scoreVoice: string;
  measures: string[];
  voiceId: string;
}

export interface NoteLocation {
  measure: string;
  offsetTicks: number;
  scoreVoice: string;
  midiPitch: number;
  partId?: string;
}

export interface NoteOverride extends NoteLocation {
  voiceId: string;
}

export interface MovementVoiceMapping {
  id: string;
  voices?: VoiceGroup[];
  voiceOverrides?: VoiceOverride[];
  noteOverrides?: NoteOverride[];
}

export function meteredNotesAt(score: ScoreIR, { measure: number, offsetTicks, scoreVoice, midiPitch: pitch, partId }: NoteLocation) {
  return score.measures.filter((measure) => measure.number === number).flatMap((measure) =>
    measure.events.flatMap((note) =>
      note.kind === "note" && !note.grace && note.durationTicks > 0 && note.voice === scoreVoice &&
        note.offsetTicks === offsetTicks && midiPitch(note.pitch) === pitch &&
        (partId === undefined || (note.partId ?? score.partId) === partId) ? [{ measure, note }] : [],
    ),
  );
}

function noteOverrideKey(measure: string, offsetTicks: number, scoreVoice: string, pitch: number): string {
  return JSON.stringify([measure, offsetTicks, scoreVoice, pitch]);
}

function verify(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

export function resolveVoiceForMovement(
  score: ScoreIR,
  { id, voices: groups = [], voiceOverrides = [], noteOverrides = [] }: MovementVoiceMapping,
): ResolveVoice | undefined {
  verify(!score.parts || (!groups.length && !voiceOverrides.length && !noteOverrides.length),
    `${id} has manual voice mappings on a multipart score`);
  verify(!score.staffRoles || (!groups.length && !voiceOverrides.length && !noteOverrides.length),
    `${id} has manual voice mappings on a staff-role score`);
  if (groups.length === 0) {
    verify(voiceOverrides.length === 0, `${id} has voice overrides without voice groups`);
    verify(noteOverrides.length === 0, `${id} has note overrides without voice groups`);
    return undefined;
  }

  const { voices, byScoreVoice } = describeVoices(groups);
  const voiceIds = new Set(voices.map(({ id }) => id));
  verify(voiceIds.size === groups.length, `${id} has duplicate musical voice IDs`);
  verify(byScoreVoice.size === groups.flatMap(({ ids }) => ids).length, `${id} has duplicate score voice IDs`);

  const overrides = new Map<string, Map<string, string>>();
  for (const { scoreVoice, measures, voiceId } of voiceOverrides) {
    verify(voiceIds.has(voiceId), `${id} has unknown musical voice ${voiceId}`);
    verify(measures.length > 0, `${id} has an empty voice override for ${scoreVoice}`);
    for (const number of measures) {
      verify(score.measures.some((measure) => measure.number === number && measure.events.some((event) =>
        event.kind === "note" && !event.grace && event.durationTicks > 0 && event.voice === scoreVoice,
      )), `${id} has no metered notes for score voice ${scoreVoice} in measure ${number}`);
      const scoped = overrides.get(number) ?? new Map<string, string>();
      verify(!scoped.has(scoreVoice), `${id} has duplicate score voice ${scoreVoice} overrides in measure ${number}`);
      scoped.set(scoreVoice, voiceId);
      overrides.set(number, scoped);
    }
  }

  const noteVoices = new Map<string, string>();
  for (const { measure, offsetTicks, scoreVoice, midiPitch: pitch, voiceId, partId } of noteOverrides) {
    verify(voiceIds.has(voiceId), `${id} has unknown musical voice ${voiceId}`);
    const key = noteOverrideKey(measure, offsetTicks, scoreVoice, pitch);
    const location = `measure ${measure}, offset ${offsetTicks}, score voice ${scoreVoice}, MIDI pitch ${pitch}`;
    verify(!noteVoices.has(key), `${id} has duplicate note override in ${location}`);
    const matches = meteredNotesAt(score, { measure, offsetTicks, scoreVoice, midiPitch: pitch, partId });
    verify(matches.length === 1, `${id} note override in ${location} matched ${matches.length} non-grace metered note segments, expected 1`);
    noteVoices.set(key, voiceId);
  }

  return (measure, scoreVoice, note) => {
    const exact = noteVoices.size > 0 && note.durationTicks > 0
      ? noteVoices.get(noteOverrideKey(measure, note.offsetTicks, scoreVoice, midiPitch(note.pitch)))
      : undefined;
    const voiceId = exact ?? overrides.get(measure)?.get(scoreVoice) ?? byScoreVoice.get(scoreVoice);
    verify(voiceId, `${id} has unassigned score voice ${scoreVoice} in measure ${measure}`);
    return voiceId;
  };
}

/** Compiles a written score using the verified voice mappings from its movement manifest. */
export function performanceForMovement(score: ScoreIR, mapping: MovementVoiceMapping, options?: PerformanceOptions): Performance {
  return toPerformance(score, resolveVoiceForMovement(score, mapping), options);
}
