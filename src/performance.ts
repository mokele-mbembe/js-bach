import { midiPitch, type NoteEvent, type ScoreIR } from "./score-ir.js";
import { expandWrittenRepeats } from "./score-repeats.js";
import { tieKey, tieStartVoice } from "./score-ties.js";

export { soloVoice } from "./playback-asset.js";

export interface PerformanceNote {
  startSeconds: number;
  endSeconds: number;
  midiPitch: number;
  voice: string;
  voiceId?: string;
}

export interface Performance {
  notes: PerformanceNote[];
  durationSeconds: number;
}

interface NoteSpan {
  startTick: number;
  endTick: number;
  midiPitch: number;
  voice: string;
  voiceId?: string;
}

export type ResolveVoice = (measure: string, scoreVoice: string, note: Readonly<NoteEvent>) => string | undefined;

function checkWrittenTimeline({ ticksPerQuarter, measures, tempoChanges }: ScoreIR): void {
  if (!Number.isSafeInteger(ticksPerQuarter) || ticksPerQuarter <= 0) {
    throw new RangeError("Invalid ticks per quarter for playback");
  }

  let endTick = 0;
  for (const { number, startTick, durationTicks, events } of measures) {
    if (!Number.isSafeInteger(startTick) || startTick < endTick || !Number.isSafeInteger(durationTicks) ||
        durationTicks < 0 || !Number.isSafeInteger(startTick + durationTicks)) {
      throw new RangeError(`Invalid playback interval for measure ${number}`);
    }
    endTick = startTick + durationTicks;
    for (const event of events) {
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

function joinTies(score: ScoreIR, resolveVoice?: ResolveVoice): NoteSpan[] {
  const segments = score.measures.flatMap((measure) => measure.events.flatMap((event) =>
    event.kind === "note" && !event.grace
      ? [{ ...event, measure: measure.number, startTick: measure.startTick + event.offsetTicks }]
      : [],
  )).sort((a, b) => a.startTick - b.startTick);

  const spans: NoteSpan[] = [];
  const pending = new Map<string, Map<string, NoteSpan>>();

  for (const segment of segments) {
    const { startTick, durationTicks, pitch, voice, measure, tieStart, tieStop } = segment;
    const endTick = startTick + durationTicks;
    const voiceId = resolveVoice?.(measure, voice, segment);
    let span: NoteSpan;
    if (tieStop) {
      const key = tieKey(startTick, pitch);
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
      span = previous;
    } else {
      span = { startTick, endTick, midiPitch: midiPitch(pitch), voice, ...(voiceId === undefined ? {} : { voiceId }) };
      spans.push(span);
    }

    if (tieStart) {
      const key = tieKey(endTick, pitch);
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

export function toPerformance(writtenScore: ScoreIR, resolveVoice?: ResolveVoice): Performance {
  checkWrittenTimeline(writtenScore);
  const score = expandWrittenRepeats(writtenScore);
  const secondsAt = scoreClock(score);
  const lastMeasure = score.measures.at(-1);
  const durationSeconds = lastMeasure ? secondsAt(lastMeasure.startTick + lastMeasure.durationTicks) : 0;
  if (!Number.isFinite(durationSeconds)) throw new RangeError("Playback duration is not finite");
  const notes = joinTies(score, resolveVoice).map(({ startTick, endTick, ...note }) => {
    const startSeconds = secondsAt(startTick);
    const endSeconds = secondsAt(endTick);
    if (endSeconds <= startSeconds) throw new RangeError(`Playback note has no duration at tick ${startTick}`);
    return { ...note, startSeconds, endSeconds };
  });
  return { notes, durationSeconds };
}
