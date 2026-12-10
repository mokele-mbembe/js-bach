import assert from "node:assert/strict";
import { soundingNotes } from "../src/score-ir.js";
import { attackKey, type compareSourceAttacks } from "./source-attacks.js";
import { orderMidiHolds, projectWrittenMidiHolds, readStrictMidiHolds, type MidiHold } from "./strict-midi-holds.js";

export interface PartMidiUnison {
  tick: number;
  midiPitch: number;
  voices: { voice: string; endTick: number }[];
}

export interface PartMidiGraceInterval {
  anchorTick: number;
  anchorPitch: number;
  voice: string;
  gracePitch: number;
  midiTick: number;
  releaseOffset: -1 | 71 | 142;
  /** A note in the same voice which releases into the grace, originally ending on the principal. */
  preceding?: { tick: number; midiPitch: number };
}

export interface PartMidiIntervals {
  collapsedUnisons?: PartMidiUnison[];
  graces?: PartMidiGraceInterval[];
}

/** Compare complete intervals after projecting only the listed same-track notation anchors. */
export function verifyPartMidiIntervals(
  { comparisonScore, reference, toMidiTick }: ReturnType<typeof compareSourceAttacks>,
  { collapsedUnisons = [], graces = [] }: PartMidiIntervals,
  label: string,
): void {
  const native = readStrictMidiHolds(reference);
  const written = projectWrittenMidiHolds(comparisonScore, reference.ticksPerQuarter);
  const projected = new Map<MidiHold, MidiHold | undefined>(written.map(({ interval }) => [interval, interval]));
  const additions: MidiHold[] = [];
  const touched = new Set<MidiHold>();

  for (const { tick, midiPitch, voices } of collapsedUnisons) {
    const key = attackKey({ tick, midiPitch });
    const matches = written.filter(({ interval: [start, pitch] }) => start === tick && pitch === midiPitch);
    assert.equal(matches.length, 2, `${label}: ${key} must be exactly two written attacks`);
    const byVoice = (a: { voice: string }, b: { voice: string }) => a.voice.localeCompare(b.voice);
    assert.equal(new Set(matches.map(({ voice }) => voice)).size, 2, `${label}: ${key} must have distinct voices`);
    assert.deepEqual(matches.map(({ voice, interval: [, , endTick] }) => ({ voice, endTick })).sort(byVoice),
      [...voices].sort(byVoice), `${label}: unison anchor ${key}`);
    for (const { interval } of matches) {
      assert.ok(!touched.has(interval), `${label}: reused unison anchor ${key}`);
      touched.add(interval);
      projected.set(interval, undefined);
    }
    additions.push([tick, midiPitch, Math.max(...voices.map(({ endTick }) => endTick))]);
  }

  const notation = [...soundingNotes(comparisonScore)];
  const anchored = new Set<typeof notation[number]["note"]>();
  for (const { anchorTick, anchorPitch, voice, gracePitch, midiTick, releaseOffset, preceding } of graces) {
    const key = attackKey({ tick: anchorTick, midiPitch: anchorPitch });
    assert.ok(midiTick < anchorTick && anchorTick - midiTick <= reference.ticksPerQuarter / 2,
      `${label}: invalid grace attack near ${key}`);
    const positions = notation.filter(({ measure, note, pitch }) =>
      !note.grace && !note.tieStop && !note.chord && note.voice === voice && pitch === anchorPitch &&
      toMidiTick(measure.startTick + note.offsetTicks) === anchorTick);
    assert.equal(positions.length, 1, `${label}: ${key} must identify one on-time principal`);
    const [{ measure, note }] = positions;
    const previous = measure.events[measure.events.indexOf(note) - 1];
    const grace = notation.find((event) => event.note === previous);
    assert.ok(grace && grace.pitch === gracePitch && grace.note.grace && !grace.note.chord &&
      grace.note.voice === voice && grace.note.staff === note.staff && grace.note.instrumentId === note.instrumentId &&
      toMidiTick(measure.startTick + grace.note.offsetTicks) === anchorTick && !anchored.has(grace.note),
    `${label}: ${key} must identify the immediately preceding written grace in the same voice`);
    anchored.add(grace.note);
    const graceEnd = anchorTick + releaseOffset;
    assert.ok(midiTick < graceEnd, `${label}: grace at ${key} has no native duration`);
    if (releaseOffset > 0) {
      const nativeLength = grace.note.grace.type === "eighth" ? reference.ticksPerQuarter / 2 :
        grace.note.grace.type === "16th" ? reference.ticksPerQuarter / 4 : undefined;
      assert.equal(graceEnd - midiTick, nativeLength, `${label}: late release at ${key} must preserve the printed grace value`);
    }
    additions.push([midiTick, gracePitch, graceEnd]);

    if (preceding) {
      assert.ok(releaseOffset <= 0, `${label}: late grace release at ${key} cannot alter a principal interval`);
      const hosts = written.filter(({ voice: candidateVoice, staff, interval: [start, pitch, end] }) =>
        candidateVoice === voice && (staff ?? 1) === note.staff && start === preceding.tick && pitch === preceding.midiPitch &&
        end === anchorTick);
      assert.equal(hosts.length, 1, `${label}: ${key} must identify one written hold into its grace`);
      const [{ interval }] = hosts;
      assert.ok(interval[0] < midiTick && midiTick < anchorTick && !touched.has(interval),
        `${label}: bad grace host window at ${key}`);
      touched.add(interval);
      projected.set(interval, [interval[0], interval[1], midiTick]);
    }
  }
  assert.equal(anchored.size, notation.filter(({ note }) => note.grace).length,
    `${label}: unverified written grace note`);
  const expected = [...projected.values()].filter((interval) => interval !== undefined).concat(additions).sort(orderMidiHolds);
  assert.deepEqual(native, expected, `${label}: native onsets, multiplicities and releases`);
}
