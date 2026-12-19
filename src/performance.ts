import { scoreStaffRoles, soundingNotes, type MeasureIR, type NoteEvent, type ScoreIR } from "./score-ir.js";
import { ornamentRenderer } from "./ornaments.js";
import { maxExpandedEvents } from "./score-navigation.js";
import { expandWrittenRepeats } from "./score-repeats.js";
import { soleInstrumentsByPart, tieKey, tieStartVoice } from "./score-ties.js";
import type { Voice } from "./playback-asset.js";

export { soloVoice } from "./playback-asset.js";

export interface PerformanceOptions {
  /** Interpret written grace notes and ornaments. Off by default for score verification. */
  ornaments?: boolean;
}

export interface PerformanceNote {
  startSeconds: number;
  endSeconds: number;
  midiPitch: number;
  voice: string;
  partId?: string;
  staff?: number;
  voiceId?: string;
}

export interface Performance {
  notes: PerformanceNote[];
  durationSeconds: number;
  /** Automatic mixer channels for multipart and staff-role scores. */
  voices?: readonly Voice[];
}

interface NoteSpan extends Pick<PerformanceNote, "midiPitch" | "voice" | "partId" | "staff" | "voiceId"> {
  startTick: number;
  endTick: number;
  principal: NoteEvent;
  bar: MeasureIR;
  tail?: { bar: MeasureIR; note: NoteEvent };
}

export type ResolveVoice = (measure: string, scoreVoice: string, note: Readonly<NoteEvent>) => string | undefined;

function checkWrittenTimeline({ ticksPerQuarter, measures, tempoChanges, partId, parts }: ScoreIR): void {
  if (!Number.isSafeInteger(ticksPerQuarter) || ticksPerQuarter <= 0) {
    throw new RangeError("Invalid ticks per quarter for playback");
  }

  const partById = new Map(parts?.map((part) => [part.id, new Set(part.instruments?.map(({ id }) => id))]));
  if (parts && (parts.length < 2 || partById.size !== parts.length || parts[0].id !== partId || partById.has(""))) {
    throw new RangeError("Invalid playback part declarations");
  }
  function checkPart(id: string | undefined): void {
    if (parts ? id === undefined || !partById.has(id) : id !== undefined && id !== partId) {
      throw new RangeError(`Invalid playback part ${id ?? "(missing)"}`);
    }
  }

  let endTick = 0;
  for (const { number, startTick, durationTicks, events, attributeChanges } of measures) {
    if (!Number.isSafeInteger(startTick) || startTick < endTick || !Number.isSafeInteger(durationTicks) ||
        durationTicks < 0 || !Number.isSafeInteger(startTick + durationTicks)) {
      throw new RangeError(`Invalid playback interval for measure ${number}`);
    }
    endTick = startTick + durationTicks;
    for (const change of attributeChanges ?? []) {
      checkPart(change.partId);
      if (!change.transposes?.length) continue;
      if (!Number.isSafeInteger(change.offsetTicks) || change.offsetTicks < 0 || change.offsetTicks > durationTicks) {
        throw new RangeError(`Invalid transposition tick in measure ${number}`);
      }
      const scopes = new Set<number | undefined>();
      for (const { staff, chromatic, diatonic = 0, octaveChange = 0 } of change.transposes) {
        if (scopes.has(staff) || (staff !== undefined && (!Number.isSafeInteger(staff) || staff < 1)) ||
            ![chromatic, diatonic, octaveChange, chromatic + 12 * octaveChange].every(Number.isSafeInteger)) {
          throw new RangeError(`Invalid transposition in measure ${number}`);
        }
        scopes.add(staff);
      }
    }
    for (const event of events) {
      checkPart(event.partId);
      if (event.kind === "note" && event.instrumentId !== undefined && !partById.get(event.partId ?? partId)?.has(event.instrumentId)) {
        throw new RangeError(`Unknown note instrument ${event.instrumentId} in measure ${number}`);
      }
      if (event.kind !== "note" || event.grace) continue;
      const { offsetTicks, durationTicks: noteTicks, voice } = event;
      if (!Number.isSafeInteger(offsetTicks) || offsetTicks < 0 || !Number.isSafeInteger(noteTicks) ||
          noteTicks <= 0 || noteTicks > durationTicks - offsetTicks) {
        throw new RangeError(`Note interval outside measure ${number}, voice ${voice}`);
      }
    }
  }

  let previousTick = 0;
  for (const { tick, beatsPerMinute } of tempoChanges) {
    const secondsPerTick = 60 / (beatsPerMinute * ticksPerQuarter);
    if (!Number.isSafeInteger(tick) || tick < previousTick || tick > endTick ||
        !Number.isFinite(secondsPerTick) || secondsPerTick <= 0) {
      throw new RangeError(`Invalid playback tempo at tick ${tick}`);
    }
    previousTick = tick;
  }
}

function joinTies(score: ScoreIR, resolveVoice?: ResolveVoice, staffRoles?: ReturnType<typeof scoreStaffRoles>): NoteSpan[] {
  const segments = Array.from(soundingNotes(score), ({ measure, note, pitch }) =>
    ({ note, bar: measure, startTick: measure.startTick + note.offsetTicks, pitch }))
    .filter(({ note }) => !note.grace).sort((a, b) => a.startTick - b.startTick);

  const spans: NoteSpan[] = [];
  const pending = new Map<string, Map<string, NoteSpan>>();
  const soleInstruments = soleInstrumentsByPart(score.parts);

  for (const { note, startTick, bar, pitch: soundingPitch } of segments) {
    const measure = bar.number;
    const { durationTicks, pitch, voice, partId, tieStart, tieStop } = note;
    const scope = partId ?? score.partId;
    const instrumentId = note.instrumentId ?? soleInstruments.get(scope);
    const staff = staffRoles?.get(scope)?.has(note.staff) ? note.staff : undefined;
    const endTick = startTick + durationTicks;
    const voiceId = resolveVoice?.(measure, voice, note) ?? (score.parts && scope);
    let span: NoteSpan;
    if (tieStop) {
      const key = tieKey(startTick, pitch, scope, soundingPitch, instrumentId, staff);
      const continuations = pending.get(key);
      const previousVoice = tieStartVoice(continuations, voice);
      const previous = previousVoice === undefined ? undefined : continuations?.get(previousVoice);
      if (!continuations || previousVoice === undefined || !previous) {
        throw new Error(`Unmatched tie continuation in measure ${measure}, voice ${voice}`);
      }
      if (previous.voiceId !== voiceId) {
        throw new Error(`Tie changes musical voice in measure ${measure}, score voice ${voice}`);
      }
      continuations.delete(previousVoice);
      if (continuations.size === 0) pending.delete(key);
      previous.endTick = endTick;
      if (!tieStart && note.notations.some(n => n.source === "ornaments")) previous.tail = { bar, note };
      span = previous;
    } else {
      span = { startTick, endTick, bar, principal: note, midiPitch: soundingPitch, voice,
        ...(score.staffRoles ? { partId: scope, staff: note.staff } : partId !== undefined && { partId }),
        ...(voiceId !== undefined && { voiceId }) };
      spans.push(span);
    }

    if (tieStart) {
      const key = tieKey(endTick, pitch, scope, soundingPitch, instrumentId, staff);
      const continuations = pending.get(key) ?? new Map<string, NoteSpan>();
      if (continuations.has(voice)) throw new Error(`Ambiguous tie in measure ${measure}, voice ${voice}`);
      continuations.set(voice, span);
      pending.set(key, continuations);
    }
  }

  for (const continuations of pending.values()) {
    for (const { voice, endTick } of continuations.values()) {
      throw new Error(`Unclosed tie in voice ${voice} at tick ${endTick}`);
    }
  }
  return spans;
}

function scoreClock({ ticksPerQuarter, tempoChanges }: ScoreIR): (tick: number) => number {
  const segments = [{ tick: 0, seconds: 0, secondsPerTick: 60 / (120 * ticksPerQuarter) }];
  for (const { tick, beatsPerMinute } of tempoChanges) {
    const previous = segments[segments.length - 1];
    segments.push({
      tick,
      seconds: previous.seconds + (tick - previous.tick) * previous.secondsPerTick,
      secondsPerTick: 60 / (beatsPerMinute * ticksPerQuarter),
    });
  }

  return (tick) => {
    let low = 0;
    let high = segments.length;
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if (segments[middle].tick <= tick) low = middle;
      else high = middle;
    }
    const segment = segments[low];
    return segment.seconds + (tick - segment.tick) * segment.secondsPerTick;
  };
}

function staffMixer(score: ScoreIR, roles: ReturnType<typeof scoreStaffRoles>) {
  const parts = score.parts ?? [{ id: score.partId }];
  const partNames = new Map(parts.map(({ id, name }) => [id, name ?? id]));
  const channels = new Map<string, Voice>();
  const resolveVoice: ResolveVoice = (_measure, scoreVoice, note) => {
    const partId = note.partId ?? score.partId;
    const { staff } = note;
    const role = roles.get(partId)?.get(staff);
    const id = role ? `${encodeURIComponent(partId)}:${staff}:${encodeURIComponent(scoreVoice)}` : partId;
    const existing = channels.get(id);
    if (existing && (existing.partId !== partId || existing.staff !== (role ? staff : undefined))) {
      throw new RangeError(`Duplicate playback voice ID ${id}`);
    }
    if (!existing) {
      const partName = partNames.get(partId)!;
      const label = `${role === "manual" ? "Manual" : "Pedal"} ${staff} · voice ${scoreVoice}`;
      const name = role ? (score.parts ? `${partName} · ${label}` : label) : partName;
      channels.set(id, Object.freeze({ id, name, partId, ...(role && { staff, role, scoreVoice }) }));
    }
    return id;
  };
  return { resolveVoice, voices: () => parts.flatMap(({ id }) => [...channels.values()]
    .filter(({ partId }) => partId === id).sort((a, b) => (a.staff ?? 0) - (b.staff ?? 0))) };
}

export function toPerformance(writtenScore: ScoreIR, resolveVoice?: ResolveVoice, options?: PerformanceOptions): Performance {
  if (options?.ornaments !== undefined && typeof options.ornaments !== "boolean") throw new TypeError("ornaments must be a boolean.");
  checkWrittenTimeline(writtenScore);
  const staffRoles = writtenScore.staffRoles && scoreStaffRoles(writtenScore);
  if (staffRoles && resolveVoice) throw new RangeError("Manual voice mappings are unsupported on staff-role scores");
  const mixer = staffRoles && staffMixer(writtenScore, staffRoles);
  const score = expandWrittenRepeats(writtenScore);
  const secondsAt = scoreClock(score);
  const lastMeasure = score.measures.at(-1);
  const durationSeconds = lastMeasure ? secondsAt(lastMeasure.startTick + lastMeasure.durationTicks) : 0;
  if (!Number.isFinite(durationSeconds)) throw new RangeError("Playback duration is not finite");
  const render = options?.ornaments && ornamentRenderer(writtenScore, score, secondsAt);
  const notes: PerformanceNote[] = [];
  for (const { startTick, endTick, bar, principal, tail, ...note } of joinTies(score, mixer?.resolveVoice ?? resolveVoice, staffRoles)) {
    const startSeconds = secondsAt(startTick);
    const endSeconds = secondsAt(endTick);
    if (endSeconds <= startSeconds) throw new RangeError(`Playback note has no duration at tick ${startTick}`);
    const played = { ...note, startSeconds, endSeconds };
    if (render) {
      render(bar, principal, played, notes, tail);
      if (notes.length > maxExpandedEvents) throw new RangeError("Too many ornamented playback events");
    } else notes.push(played);
  }
  if (render) notes.sort((a, b) => a.startSeconds - b.startSeconds);
  const voices = mixer?.voices() ?? score.parts?.map(({ id, name }) => Object.freeze({ id, name: name ?? id, partId: id }));
  return { notes, durationSeconds, ...(voices && { voices: Object.freeze(voices) }) };
}
