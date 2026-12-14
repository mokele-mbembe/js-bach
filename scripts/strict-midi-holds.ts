import assert from "node:assert/strict";
import { toPerformance } from "../src/performance.js";
import type { ScoreIR } from "../src/score-ir.js";
import type { compareSourceAttacks } from "./source-attacks.js";

export type MidiHold = [start: number, pitch: number, end: number];

export function orderMidiHolds([start, pitch, end]: MidiHold, [otherStart, otherPitch, otherEnd]: MidiHold): number {
  return start - otherStart || pitch - otherPitch || end - otherEnd;
}

export function projectWrittenMidiHolds(comparisonScore: ScoreIR, ppq: number) {
  // The caller has already selected written or performed order. A fixed tempo
  // makes the existing tie-merging compiler a deterministic tick projection.
  const withoutNavigation: ScoreIR = {
    ...comparisonScore,
    tempoChanges: [{ tick: 0, beatsPerMinute: 60 }],
    measures: comparisonScore.measures.map(({ repeatStart, repeatEnd, repeatAfterJump, endings, navigation, ...measure }) => measure),
  };
  const nativeTick = (seconds: number) => {
    const tick = seconds * ppq;
    const integer = Math.round(tick);
    assert.ok(Math.abs(tick - integer) < 1e-8, `Written interval is outside the native MIDI grid: ${tick}`);
    return integer;
  };
  return toPerformance(withoutNavigation).notes.map(({ startSeconds, midiPitch, endSeconds, voice, staff }) => ({
    interval: [nativeTick(startSeconds), midiPitch, nativeTick(endSeconds)] as MidiHold, voice, staff,
  }));
}

export function readStrictMidiHolds(reference: ReturnType<typeof compareSourceAttacks>["reference"]): MidiHold[] {
  assert.ok(reference.singleNoteStream && reference.synchronousTracks, "Expected one synchronous physical MIDI note stream");
  assert.deepEqual(reference.redundantNoteOffs, [], "Reference must have every release paired exactly once");
  return [...reference.holds].flatMap(([pitch, intervals]) => intervals.map(({ start, end }): MidiHold => {
    assert.ok(start < end, `Nonpositive reference note at tick ${start}, pitch ${pitch}`);
    return [start, pitch, end];
  })).sort(orderMidiHolds);
}

export function compareMidiHolds({ comparisonScore, reference }: ReturnType<typeof compareSourceAttacks>) {
  assert.equal(comparisonScore.parts, undefined, "Expected one physical score part");
  const written = projectWrittenMidiHolds(comparisonScore, reference.ticksPerQuarter)
    .map(({ interval }) => interval).sort(orderMidiHolds);
  return { written, native: readStrictMidiHolds(reference) };
}
