import {
  applyTranspositions, midiPitch, soundingNotes, transpositionChanges,
  type MeasureIR, type NoteEvent, type ScoreAttributeChange, type ScoreIR, type Transpositions,
} from "./score-ir.js";
import { soleInstrumentsByPart, tieKey, tieStartVoice } from "./score-ties.js";

// Repeats can multiply a small written score into a large performed score.
const maxExpandedMeasures = 100_000;
const maxExpandedEvents = 1_000_000;

export function writtenRepeats(measures: readonly MeasureIR[]) {
  const repeats: { start: number; end: number; times: number }[] = [];
  let impliedStart = 0;
  let explicitStart: number | undefined;
  for (const [index, measure] of measures.entries()) {
    if (measure.repeatStart) {
      if (explicitStart !== undefined) throw new Error(`Nested repeat in measure ${measure.number}`);
      explicitStart = index;
    }
    if (measure.repeatEnd !== undefined) {
      repeats.push({ start: explicitStart ?? impliedStart, end: index + 1, times: measure.repeatEnd });
      impliedStart = index + 1;
      explicitStart = undefined;
    }
  }
  if (explicitStart !== undefined) throw new Error(`Unclosed repeat in measure ${measures[explicitStart].number}`);
  return repeats;
}

function addOccurrences(total: number, amount: number, times: number, limit: number, unit: string): number {
  if (amount > Math.floor((limit - total) / times)) throw new RangeError(`Repeat expansion exceeds ${limit} ${unit}`);
  return total + amount * times;
}

function planExpansion({ measures, tempoChanges }: ScoreIR, repeats: ReturnType<typeof writtenRepeats>) {
  let repeatIndex = 0;
  let performedMeasures = 0;
  let performedEvents = 0;
  let performedTicks = 0;
  let tempoIndex = 0;
  const tempoRanges = measures.map((measure, index) => {
    const repeat = repeats[repeatIndex];
    const times = repeat && repeat.start <= index ? repeat.times : 1;
    if (!Number.isSafeInteger(times) || times < 1) {
      throw new RangeError(`Invalid repeat count in measure ${measures[repeat.end - 1].number}`);
    }
    if (!Number.isSafeInteger(measure.durationTicks) || measure.durationTicks < 0) {
      throw new RangeError(`Invalid duration for repeat expansion in measure ${measure.number}`);
    }
    performedMeasures = addOccurrences(performedMeasures, 1, times, maxExpandedMeasures, "measures");
    performedEvents = addOccurrences(performedEvents, measure.events.length, times, maxExpandedEvents, "events");
    performedTicks = addOccurrences(performedTicks, measure.durationTicks, times, Number.MAX_SAFE_INTEGER, "ticks");
    while (tempoIndex < tempoChanges.length && tempoChanges[tempoIndex].tick < measure.startTick) tempoIndex++;
    const startTempo = tempoIndex;
    const endTick = measure.startTick + measure.durationTicks;
    while (tempoIndex < tempoChanges.length && tempoChanges[tempoIndex].tick < endTick) tempoIndex++;
    performedEvents = addOccurrences(performedEvents, tempoIndex - startTempo, times, maxExpandedEvents, "events");
    if (times > 1 && repeat?.start === index && tempoChanges[startTempo]?.tick !== measure.startTick) {
      // Re-entering the first measure can also restore the incoming tempo.
      performedEvents = addOccurrences(performedEvents, 1, times - 1, maxExpandedEvents, "events");
    }
    if (repeat?.end === index + 1) repeatIndex++;
    return { startTempo, endTempo: tempoIndex };
  });
  return { tempoRanges, performedEvents };
}

function dropSkippedGraceAnchors(measure: MeasureIR, direction: -1 | 1): void {
  if (!measure.graceGroups?.some(({ anchorMeasureOffset }) => anchorMeasureOffset === direction)) return;
  const linked = measure.graceGroups.filter(({ anchorMeasureOffset }) => anchorMeasureOffset !== direction);
  if (linked.length) measure.graceGroups = linked;
  else delete measure.graceGroups;
}

function followRepeatJump(previous: MeasureIR, next: MeasureIR, partId: string, soleInstruments: ReadonlyMap<string, string>,
  previousPitches?: ReadonlyMap<NoteEvent, number>, nextPitches?: ReadonlyMap<NoteEvent, number>,
  writtenPrevious = previous, writtenNext = next) {
  // A jump can skip a written tie partner. Preserve every tie outside that boundary.
  dropSkippedGraceAnchors(previous, 1);
  dropSkippedGraceAnchors(next, -1);
  const boundary = next.startTick;
  const keyAtBoundary = (note: NoteEvent, pitch: number | undefined) => {
    const scope = note.partId ?? partId;
    return tieKey(boundary, note.pitch, scope, pitch ?? midiPitch(note.pitch), note.instrumentId ?? soleInstruments.get(scope));
  };
  const starts = new Map<string, Map<string, NoteEvent>>();
  for (const [index, note] of previous.events.entries()) {
    if (note.kind !== "note" || note.grace || !note.tieStart || note.offsetTicks + note.durationTicks !== previous.durationTicks) continue;
    const original = writtenPrevious.events[index];
    const pitch = original.kind === "note" ? previousPitches?.get(original) : undefined;
    const key = keyAtBoundary(note, pitch);
    const voices = starts.get(key) ?? new Map<string, NoteEvent>();
    if (voices.has(note.voice)) throw new Error(`Ambiguous tie in measure ${previous.number}, voice ${note.voice}`);
    voices.set(note.voice, note);
    starts.set(key, voices);
  }
  next.events = next.events.map((note, index) => {
    if (note.kind !== "note" || note.grace || !note.tieStop || note.offsetTicks !== 0) return note;
    const original = writtenNext.events[index];
    const pitch = original.kind === "note" ? nextPitches?.get(original) : undefined;
    const voices = starts.get(keyAtBoundary(note, pitch));
    const voice = tieStartVoice(voices, note.voice);
    if (voice === undefined) return { ...note, tieStop: false };
    voices?.delete(voice);
    return note;
  });
  const unmatched = new Set([...starts.values()].flatMap((voices) => [...voices.values()]));
  previous.events = previous.events.map((note) =>
    note.kind === "note" && unmatched.has(note) ? { ...note, tieStart: false } : note,
  );
}

function repeatTranspositions(score: ScoreIR, repeats: ReturnType<typeof writtenRepeats>, performedEvents: number) {
  const prefixes = new Map<number, ScoreAttributeChange[]>();
  const boundaryPitches = new Map<MeasureIR, Map<NoteEvent, number>>();
  const replayed = repeats.filter(({ times }) => times > 1);
  if (replayed.length === 0) return { prefixes, boundaryPitches };

  const changes = score.measures.map(transpositionChanges);
  const parts = new Set(changes.flatMap((row) => row.map(({ partId }) => partId ?? score.partId)));
  if (parts.size === 0) return { prefixes, boundaryPitches };

  const state: Transpositions = new Map();
  const starts = new Map(replayed.map(({ start, times }) => [start, times - 1]));
  for (const [index, row] of changes.entries()) {
    const replays = starts.get(index);
    if (replays !== undefined) {
      // Each replay needs one change, one default transpose, and every staff-specific transpose per part.
      let overlayEvents = parts.size * 2;
      for (const partId of parts) {
        const staves = state.get(partId);
        if (staves) overlayEvents += staves.size - Number(staves.has(0));
      }
      performedEvents = addOccurrences(performedEvents, overlayEvents, replays, maxExpandedEvents, "events");

      prefixes.set(index, Array.from(parts, (partId) => {
        const staves = state.get(partId);
        const transposes = [staves?.get(0) ?? { chromatic: 0 }];
        for (const [staff, transpose] of staves ?? []) if (staff !== 0) transposes.push(transpose);
        return { offsetTicks: 0, ...(score.parts && { partId }), transposes };
      }));
    }
    for (const change of row) applyTranspositions(state, change, score.partId);
  }

  for (const { start, end } of replayed) {
    boundaryPitches.set(score.measures[start], new Map());
    boundaryPitches.set(score.measures[end - 1], new Map());
  }
  for (const { measure, note, pitch } of soundingNotes(score)) boundaryPitches.get(measure)?.set(note, pitch);
  return { prefixes, boundaryPitches };
}

/** Keep the written score intact and produce a separate timeline for playback and MIDI comparison. */
export function expandWrittenRepeats(score: ScoreIR): ScoreIR {
  const repeats = writtenRepeats(score.measures);
  if (repeats.length === 0) return score;
  const { tempoRanges, performedEvents } = planExpansion(score, repeats);
  const { prefixes, boundaryPitches } = repeatTranspositions(score, repeats, performedEvents);
  const soleInstruments = soleInstrumentsByPart(score.parts);

  const measures: MeasureIR[] = [];
  const tempoChanges: ScoreIR["tempoChanges"] = [];
  let tick = 0;
  const append = (start: number, end: number, replay = false) => {
    if (start === end) return;
    const startTick = score.measures[start].startTick;
    const { startTempo } = tempoRanges[start];
    if (replay && score.tempoChanges[startTempo]?.tick !== startTick) {
      const inherited = score.tempoChanges[startTempo - 1];
      const beatsPerMinute = inherited?.beatsPerMinute ?? 120;
      if ((tempoChanges.at(-1)?.beatsPerMinute ?? 120) !== beatsPerMinute) {
        tempoChanges.push({ tick, beatsPerMinute });
      }
    }
    const firstPerformedIndex = measures.length;
    for (let index = start; index < end; index++) {
      const { repeatStart, repeatEnd, ...measure } = score.measures[index];
      const { startTempo, endTempo } = tempoRanges[index];
      for (let tempoIndex = startTempo; tempoIndex < endTempo; tempoIndex++) {
        const tempo = score.tempoChanges[tempoIndex];
        tempoChanges.push({ ...tempo, tick: tick + (tempo.tick - measure.startTick) });
      }
      const prefix = replay && index === start ? prefixes.get(index) : undefined;
      measures.push({ ...measure, startTick: tick,
        ...(prefix && { attributeChanges: [...prefix, ...(measure.attributeChanges ?? [])] }) });
      tick += measure.durationTicks;
    }
    if (replay) {
      const writtenPrevious = score.measures[end - 1];
      const writtenNext = score.measures[start];
      followRepeatJump(measures[firstPerformedIndex - 1], measures[firstPerformedIndex], score.partId, soleInstruments,
        boundaryPitches.get(writtenPrevious), boundaryPitches.get(writtenNext), writtenPrevious, writtenNext);
    }
  };

  let cursor = 0;
  for (const { start, end, times } of repeats) {
    append(cursor, end);
    for (let pass = 1; pass < times; pass++) append(start, end, true);
    cursor = end;
  }
  append(cursor, score.measures.length);
  return { ...score, measures, tempoChanges };
}
