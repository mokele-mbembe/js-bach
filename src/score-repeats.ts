import type { MeasureIR, NoteEvent, ScoreIR } from "./score-ir.js";
import { tieKey, tieStartVoice } from "./score-ties.js";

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
  return measures.map((measure, index) => {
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
}

function followRepeatJump(previous: MeasureIR, next: MeasureIR) {
  // A jump can skip a written tie partner. Preserve every tie outside that boundary.
  const boundary = next.startTick;
  const starts = new Map<string, Map<string, NoteEvent>>();
  for (const note of previous.events) {
    if (note.kind !== "note" || note.grace || !note.tieStart || note.offsetTicks + note.durationTicks !== previous.durationTicks) continue;
    const key = tieKey(boundary, note.pitch);
    const voices = starts.get(key) ?? new Map<string, NoteEvent>();
    if (voices.has(note.voice)) throw new Error(`Ambiguous tie in measure ${previous.number}, voice ${note.voice}`);
    voices.set(note.voice, note);
    starts.set(key, voices);
  }
  next.events = next.events.map((note) => {
    if (note.kind !== "note" || note.grace || !note.tieStop || note.offsetTicks !== 0) return note;
    const voices = starts.get(tieKey(boundary, note.pitch));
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

/** Keep the written score intact and produce a separate timeline for playback and MIDI comparison. */
export function expandWrittenRepeats(score: ScoreIR): ScoreIR {
  const repeats = writtenRepeats(score.measures);
  if (repeats.length === 0) return score;
  const tempoRanges = planExpansion(score, repeats);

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
      measures.push({ ...measure, startTick: tick });
      tick += measure.durationTicks;
    }
    if (replay) followRepeatJump(measures[firstPerformedIndex - 1], measures[firstPerformedIndex]);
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
