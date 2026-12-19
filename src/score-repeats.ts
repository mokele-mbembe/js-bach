import {
  applyTranspositions, midiPitch, scoreStaffRoles, soundingNotes, transpositionChanges,
  type MeasureIR, type NoteEvent, type ScoreAttributeChange, type ScoreIR, type Transpositions,
} from "./score-ir.js";
import { hasScoreNavigation, maxExpandedEvents, planScoreVisits, type ScoreVisit } from "./score-navigation.js";
import { soleInstrumentsByPart, tieKey, tieStartVoice } from "./score-ties.js";

export { planScoreVisits, writtenRepeats } from "./score-navigation.js";

function addOccurrences(total: number, amount: number, times: number, measure: MeasureIR): number {
  if (amount > Math.floor((maxExpandedEvents - total) / times)) {
    throw new RangeError(`Repeat expansion exceeds ${maxExpandedEvents} events in measure ${measure.number}`);
  }
  return total + amount * times;
}

function tempoRanges({ measures, tempoChanges }: ScoreIR) {
  let tempoIndex = 0;
  return measures.map((measure) => {
    while (tempoIndex < tempoChanges.length && tempoChanges[tempoIndex].tick < measure.startTick) tempoIndex++;
    const startTempo = tempoIndex;
    const endTick = measure.startTick + measure.durationTicks;
    while (tempoIndex < tempoChanges.length && tempoChanges[tempoIndex].tick < endTick) tempoIndex++;
    return { startTempo, endTempo: tempoIndex };
  });
}

function dropSkippedGraceAnchors(measure: MeasureIR, direction: -1 | 1): void {
  if (!measure.graceGroups?.some(({ anchorMeasureOffset }) => anchorMeasureOffset === direction)) return;
  const linked = measure.graceGroups.filter(({ anchorMeasureOffset }) => anchorMeasureOffset !== direction);
  if (linked.length) measure.graceGroups = linked;
  else delete measure.graceGroups;
}

type BoundaryMode = "jump" | "alternate" | "first";

function matchBoundaryTies(previous: MeasureIR, next: MeasureIR, partId: string, soleInstruments: ReadonlyMap<string, string>,
  staffRoles: ReturnType<typeof scoreStaffRoles>,
  mode: BoundaryMode, alternateStarts: Set<NoteEvent>,
  previousPitches?: ReadonlyMap<NoteEvent, number>, nextPitches?: Map<NoteEvent, number>) {
  if (mode !== "first") {
    dropSkippedGraceAnchors(previous, 1);
    dropSkippedGraceAnchors(next, -1);
  }
  const boundary = next.startTick;
  const keyAtBoundary = (note: NoteEvent, pitch: number | undefined) => {
    const scope = note.partId ?? partId;
    return tieKey(boundary, note.pitch, scope, pitch ?? midiPitch(note.pitch), note.instrumentId ?? soleInstruments.get(scope),
      staffRoles.get(scope)?.has(note.staff) ? note.staff : undefined);
  };
  const starts = new Map<string, Map<string, NoteEvent>>();
  for (const note of previous.events) {
    if (note.kind !== "note" || note.grace || !note.tieStart || note.offsetTicks + note.durationTicks !== previous.durationTicks) continue;
    const key = keyAtBoundary(note, previousPitches?.get(note));
    const voices = starts.get(key) ?? new Map<string, NoteEvent>();
    if (voices.has(note.voice)) throw new Error(`Ambiguous tie in measure ${previous.number}, voice ${note.voice}`);
    voices.set(note.voice, note);
    starts.set(key, voices);
  }
  next.events = next.events.map((note) => {
    if (note.kind !== "note" || note.grace || !note.tieStop || note.offsetTicks !== 0) return note;
    const voices = starts.get(keyAtBoundary(note, nextPitches?.get(note)));
    const voice = tieStartVoice(voices, note.voice);
    const start = voice === undefined ? undefined : voices?.get(voice);
    if (!start) {
      if (mode === "first") return note;
      const detached = { ...note, tieStop: false };
      // Preserve the outgoing pitch in a one-bar repeat.
      const pitch = nextPitches?.get(note);
      if (pitch !== undefined) nextPitches?.set(detached, pitch);
      return detached;
    }
    if (mode === "alternate") alternateStarts.add(start);
    voices?.delete(start.voice);
    return note;
  });
  const unmatched = new Set([...starts.values()].flatMap((voices) => [...voices.values()]));
  previous.events = previous.events.map((note) =>
    note.kind === "note" && unmatched.has(note) && (mode !== "first" || alternateStarts.has(note))
      ? { ...note, tieStart: false } : note,
  );
}

function repeatTranspositions(score: ScoreIR, visits: readonly ScoreVisit[], performedEvents: number) {
  const prefixes = new Map<number, ScoreAttributeChange[]>();
  const entries = new Map<number, number>();
  for (const { measureIndex, restoreState } of visits) {
    if (restoreState) entries.set(measureIndex, (entries.get(measureIndex) ?? 0) + 1);
  }
  if (!entries.size) return prefixes;

  const changes = score.measures.map(transpositionChanges);
  const parts = new Set(changes.flatMap((row) => row.map(({ partId }) => partId ?? score.partId)));
  if (parts.size === 0) return prefixes;

  const state: Transpositions = new Map();
  for (const [index, row] of changes.entries()) {
    const replays = entries.get(index);
    if (replays !== undefined) {
      // Count the change, default and staff transpositions.
      let overlayEvents = parts.size * 2;
      for (const partId of parts) {
        const staves = state.get(partId);
        if (staves) overlayEvents += staves.size - Number(staves.has(0));
      }
      performedEvents = addOccurrences(performedEvents, overlayEvents, replays, score.measures[index]);

      prefixes.set(index, Array.from(parts, (partId) => {
        const staves = state.get(partId);
        const transposes = [staves?.get(0) ?? { chromatic: 0 }];
        for (const [staff, transpose] of staves ?? []) if (staff !== 0) transposes.push(transpose);
        return { offsetTicks: 0, ...(score.parts && { partId }), transposes };
      }));
    }
    for (const change of row) applyTranspositions(state, change, score.partId);
  }

  return prefixes;
}

/** Expand repeats without mutating the written score. */
export function expandWrittenRepeats(score: ScoreIR): ScoreIR {
  if (!hasScoreNavigation(score.measures)) return score;
  const visits = planScoreVisits(score.measures);
  const ranges = tempoRanges(score);
  let performedEvents = 0;
  for (const { measureIndex, restoreState } of visits) {
    const measure = score.measures[measureIndex];
    const { startTempo, endTempo } = ranges[measureIndex];
    const reset = restoreState && score.tempoChanges[startTempo]?.tick !== measure.startTick;
    performedEvents = addOccurrences(performedEvents, measure.events.length + endTempo - startTempo + Number(reset), 1, measure);
  }
  const prefixes = repeatTranspositions(score, visits, performedEvents);
  const soleInstruments = soleInstrumentsByPart(score.parts);
  const staffRoles = scoreStaffRoles(score);

  const measures: MeasureIR[] = [];
  const tempoChanges: ScoreIR["tempoChanges"] = [];
  type Boundary = { previous: MeasureIR; next: MeasureIR; mode: BoundaryMode };
  const jumps: Boundary[] = [], firstEndings: Boundary[] = [];
  for (const { measureIndex, startTick, restoreState } of visits) {
    const { repeatStart, repeatEnd, repeatAfterJump, endings, navigation, ...written } = score.measures[measureIndex];
    const { startTempo, endTempo } = ranges[measureIndex];
    if (restoreState && score.tempoChanges[startTempo]?.tick !== written.startTick) {
      const inherited = score.tempoChanges[startTempo - 1];
      const beatsPerMinute = inherited?.beatsPerMinute ?? 120;
      if ((tempoChanges.at(-1)?.beatsPerMinute ?? 120) !== beatsPerMinute) {
        tempoChanges.push({ tick: startTick, beatsPerMinute });
      }
    }
    for (let tempoIndex = startTempo; tempoIndex < endTempo; tempoIndex++) {
      const tempo = score.tempoChanges[tempoIndex];
      tempoChanges.push({ ...tempo, tick: startTick + (tempo.tick - written.startTick) });
    }
    const prefix = restoreState ? prefixes.get(measureIndex) : undefined;
    const measure = { ...written, startTick,
      ...(prefix && { attributeChanges: [...prefix, ...(written.attributeChanges ?? [])] }) };
    const previousVisit = visits[measures.length - 1];
    if (previousVisit) {
      const previous = measures[measures.length - 1];
      const ending = endings?.some(({ type }) => type === "start");
      if (restoreState || previousVisit.measureIndex + 1 !== measureIndex) {
        jumps.push({ previous, next: measure, mode: ending ? "alternate" : "jump" });
      } else if (ending) firstEndings.push({ previous, next: measure, mode: "first" });
    }
    measures.push(measure);
  }

  const expanded = { ...score, measures, tempoChanges };
  const boundaries = jumps.concat(firstEndings);
  const pitches = new Map<MeasureIR, Map<NoteEvent, number>>();
  if (score.measures.some((measure) => transpositionChanges(measure).length)) {
    for (const { previous, next } of boundaries) {
      if (!pitches.has(previous)) pitches.set(previous, new Map());
      if (!pitches.has(next)) pitches.set(next, new Map());
    }
    for (const { measure, note, pitch } of soundingNotes(expanded)) pitches.get(measure)?.set(note, pitch);
  }
  // Match second-ending ties before releasing them on the first pass.
  const alternateStarts = new Set<NoteEvent>();
  for (const { previous, next, mode } of boundaries) {
    if (mode === "first" && !alternateStarts.size) break;
    matchBoundaryTies(previous, next, score.partId, soleInstruments, staffRoles,
      mode, alternateStarts, pitches.get(previous), pitches.get(next));
  }
  if (measures.length && visits[0].measureIndex !== 0) {
    const first = measures[0];
    dropSkippedGraceAnchors(first, -1);
    first.events = first.events.map((note) =>
      note.kind === "note" && !note.grace && note.tieStop && note.offsetTicks === 0 ? { ...note, tieStop: false } : note);
  }
  const last = measures.at(-1);
  if (last && visits.at(-1)!.measureIndex !== score.measures.length - 1) {
    dropSkippedGraceAnchors(last, 1);
    last.events = last.events.map((note) => note.kind === "note" && !note.grace && note.tieStart &&
      note.offsetTicks + note.durationTicks === last.durationTicks ? { ...note, tieStart: false } : note);
  }
  return expanded;
}
