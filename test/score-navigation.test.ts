import assert from "node:assert/strict";
import { test } from "node:test";
import { writeMidi, type MidiEvent } from "midi-file";
import { applyNoteErrata } from "../scripts/corpus.js";
import { compareSourceAttacks } from "../scripts/source-attacks.js";
import { sliceScore } from "../scripts/score-slice.js";
import { toPerformance } from "../src/performance.js";
import type { MeasureIR, NoteEvent, ScoreEnding, ScoreIR, WrittenPitch } from "../src/score-ir.js";
import { expandWrittenRepeats, planScoreVisits } from "../src/score-repeats.js";

function note(step: WrittenPitch["step"], tieStart = false, tieStop = false): NoteEvent {
  return { kind: "note", pitch: { step, alter: 0, octave: 4 }, voice: "1", staff: 1, offsetTicks: 0,
    durationTicks: 1, notations: [], tieStart, tieStop };
}

function scoreOf(...measures: (Partial<MeasureIR> & Pick<MeasureIR, "events">)[]): ScoreIR {
  return { partId: "P1", ticksPerQuarter: 1, tempoChanges: [], measures: measures.map((measure, index) => ({
    number: String(index + 1), startTick: index, durationTicks: 1, ...measure,
  })) };
}

function ending(passes: number[], type: "stop" | "discontinue" = "stop"): ScoreEnding[] {
  return [{ type: "start", passes }, { type, passes }];
}

function route(score: ScoreIR): [number, number, number][] {
  return planScoreVisits(score.measures).map(({ measureIndex, pass, startTick }) => [measureIndex + 1, pass, startTick]);
}

function compareReference(score: ScoreIR, spans: [number, number, number][]): void {
  let tick = 0;
  const track: MidiEvent[] = [];
  for (const [start, end, noteNumber] of spans) {
    track.push({ type: "noteOn", channel: 0, deltaTime: start - tick, noteNumber, velocity: 64 },
      { type: "noteOff", channel: 0, deltaTime: end - start, noteNumber, velocity: 0 });
    tick = end;
  }
  track.push({ meta: true, type: "endOfTrack", deltaTime: 0 });
  const midi = Uint8Array.from(writeMidi({ header: { format: 0, numTracks: 1, ticksPerBeat: 1 }, tracks: [track] }));
  const { attacks, scoreOnly, midiOnly, scoreAttackCounts, reference } = compareSourceAttacks(score, midi);
  assert.deepEqual([scoreOnly, midiOnly], [[], []]);
  assert.deepEqual(scoreAttackCounts, reference.attackCounts);
  assert.deepEqual(attacks, spans.map(([tick, , midiPitch]) => ({ tick, midiPitch })));
}

test("volta performs its numbered alternatives without inheriting changes from an unplayed ending", () => {
  const score = scoreOf({ events: [note("C", true)], repeatStart: true,
    attributeChanges: [{ offsetTicks: 0, transposes: [{ chromatic: -2 }] }] },
  { events: [note("C", false, true)], endings: ending([1]), repeatEnd: 2,
    attributeChanges: [{ offsetTicks: 1, transposes: [{ chromatic: 3 }] }] },
  { events: [note("C", false, true)], endings: ending([2], "discontinue") });
  score.tempoChanges = [{ tick: 0, beatsPerMinute: 60 }, { tick: 1, beatsPerMinute: 120 }];
  const written = structuredClone(score);
  assert.deepEqual(route(score), [[1, 1, 0], [2, 1, 1], [1, 2, 2], [3, 1, 3]]);
  assert.deepEqual(toPerformance(score), {
    notes: [{ voice: "1", midiPitch: 58, startSeconds: 0, endSeconds: 1.5 },
      { voice: "1", midiPitch: 58, startSeconds: 1.5, endSeconds: 3.5 }], durationSeconds: 3.5,
  });
  compareReference(score, [[0, 2, 58], [2, 4, 58]]);
  assert.deepEqual(score, written);
  assert.throws(() => sliceScore(score, [0, 2], "incomplete-volta"), /cuts through a repeat/);
});

test("a tie into the second ending alone releases at the first ending", () => {
  const score = scoreOf({ events: [note("D", true)], repeatStart: true },
    { events: [note("C")], endings: ending([1]), repeatEnd: 2 },
    { events: [note("D", false, true)], endings: ending([2], "discontinue") });
  const written = structuredClone(score);
  compareReference(score, [[0, 1, 62], [1, 2, 60], [2, 4, 62]]);
  assert.deepEqual(toPerformance(score).notes.map(n => n.endSeconds), [0.5, 1, 2]);
  assert.deepEqual(score, written);
});

test("multi-pass numbers can share an ending or use a distinct intermediate backward repeat", () => {
  const common = { events: [note("C")], repeatStart: true } as const;
  const final = { events: [note("G")], endings: ending([3], "discontinue") };
  const shared = scoreOf({ ...common, events: [...common.events] },
    { events: [note("E")], endings: ending([1, 2]), repeatEnd: 2 }, final);
  assert.deepEqual(route(shared).map(([measure]) => measure), [1, 2, 1, 2, 1, 3]);
  const distinct = scoreOf({ ...common, events: [...common.events] },
    { events: [note("D")], endings: ending([1]), repeatEnd: 2 },
    { events: [note("E")], endings: ending([2]), repeatEnd: 2 }, final);
  assert.deepEqual(route(distinct).map(([measure]) => measure), [1, 2, 1, 3, 1, 4]);
  compareReference(distinct, [[0, 1, 60], [1, 2, 62], [2, 3, 60], [3, 4, 64], [4, 5, 60], [5, 6, 67]]);
});

test("an erratum matches the single written note before the volta duplicates it", () => {
  const raw = scoreOf({ events: [note("C", true)], repeatStart: true },
    { events: [note("D")], endings: ending([1]), repeatEnd: 2 },
    { events: [note("E")], endings: ending([2], "discontinue") });
  const erratum = { measure: "1", scoreVoice: "1", offsetTicks: 0, midiPitch: 60, reason: "Spurious tie",
    expected: { durationTicks: 1, tieStart: true, tieStop: false }, replace: { tieStart: false } };
  assert.throws(() => toPerformance(raw), /Unclosed tie/);
  const corrected = applyNoteErrata(raw, "volta-erratum", [erratum]);
  assert.deepEqual(toPerformance(corrected).notes.map(({ midiPitch }) => midiPitch), [60, 62, 60, 64]);
  assert.throws(() => applyNoteErrata(expandWrittenRepeats(raw), "volta-erratum", [erratum]), /matched 2/);
});

test("D.C. al Fine trims only the tie across the performed end and honors after-jump", () => {
  for (const repeatAfterJump of [undefined, false, true]) {
    const score = scoreOf(
      { events: [note("C")], repeatStart: true }, { events: [note("D")], repeatEnd: 2, repeatAfterJump },
      { events: [note("F", true)], navigation: [{ kind: "fine" }] },
      { events: [note("F", false, true)], navigation: [{ kind: "dacapo" }] }, { events: [note("G")] },
    );
    const expected = [1, 2, 1, 2, 3, 4, 1, 2, ...(repeatAfterJump ? [1, 2] : []), 3];
    assert.deepEqual(route(score).map(([measure]) => measure), expected);
    const last = expandWrittenRepeats(score).measures.at(-1)!.events[0] as NoteEvent;
    assert.equal(last.tieStart, false);
    assert.equal((score.measures[2].events[0] as NoteEvent).tieStart, true);
    const spans: [number, number, number][] = [[0, 1, 60], [1, 2, 62], [2, 3, 60], [3, 4, 62], [4, 6, 65],
      [6, 7, 60], [7, 8, 62], ...(repeatAfterJump ? [[8, 9, 60], [9, 10, 62]] as [number, number, number][] : []),
      [expected.length - 1, expected.length, 65]];
    compareReference(score, spans);
    assert.deepEqual(toPerformance(score).notes.map(({ startSeconds, endSeconds, midiPitch }) =>
      [startSeconds * 2, endSeconds * 2, midiPitch]), spans);
  }
});

test("D.S. al Coda matches named targets, restores both clocks and rebases tie partners", () => {
  const score = scoreOf(
    { events: [note("C")], attributeChanges: [{ offsetTicks: 0, transposes: [{ chromatic: -2 }] }] },
    { events: [note("D")], navigation: [{ kind: "segno", label: "s" }] },
    { events: [note("E", true)], navigation: [{ kind: "tocoda", label: "tail" }] },
    { events: [note("E", true, true)], attributeChanges: [{ offsetTicks: 1, transposes: [{ chromatic: 1 }] }],
      navigation: [{ kind: "dalsegno", label: "s" }] },
    { events: [note("E", false, true)], navigation: [{ kind: "coda", label: "tail" }] },
  );
  score.tempoChanges = [{ tick: 0, beatsPerMinute: 60 }, { tick: 3, beatsPerMinute: 120 }];
  assert.deepEqual(route(score), [[1, 1, 0], [2, 1, 1], [3, 1, 2], [4, 1, 3], [2, 2, 4], [3, 2, 5], [5, 1, 6]]);
  const spans: [number, number, number][] = [[0, 1, 58], [1, 2, 60], [2, 4, 62], [4, 5, 60], [5, 6, 62], [6, 7, 65]];
  compareReference(score, spans);
  assert.deepEqual(toPerformance(score).notes.map(({ startSeconds, endSeconds, midiPitch }) =>
    [startSeconds, endSeconds, midiPitch]), [[0, 1, 58], [1, 2, 60], [2, 3.5, 62],
    [3.5, 4.5, 60], [4.5, 5.5, 62], [5.5, 6, 65]]);
  assert.throws(() => sliceScore(score, [0, 4], "incomplete-coda"), /cuts through a tocoda jump in measure 3/);
});

test("navigation rejects missing, ambiguous, conflicting and cyclic routes with written measure context", () => {
  const tone = { events: [note("C")] };
  assert.throws(() => route(scoreOf({ ...tone, navigation: [{ kind: "dalsegno", label: "absent" }] })),
    /Missing dalsegno target absent in measure 1/);
  const marker = { ...tone, navigation: [{ kind: "segno" as const, label: "s" }] };
  assert.throws(() => route(scoreOf(marker, marker)), /ambiguous segno target s in measure 2/);
  assert.throws(() => route(scoreOf(marker, { ...tone, navigation: [{ kind: "dacapo" }, { kind: "dalsegno", label: "s" }] })),
    /Conflicting playback jumps in measure 2/);
  assert.throws(() => route(scoreOf({ ...tone, navigation: [{ kind: "dalsegno", label: "s" }] }, marker)),
    /Invalid direction for dalsegno target s in measure 1/);
  assert.throws(() => route(scoreOf({ ...tone, repeatStart: true, navigation: [{ kind: "dacapo", passes: [1] }] },
    { ...tone, repeatEnd: 2, repeatAfterJump: true })), /Repeat expansion exceeds 100000 measures in measure 1/);
  assert.throws(() => route(scoreOf({ ...tone, repeatStart: true }, { ...tone, repeatEnd: 2, endings: ending([1]) },
    { ...tone, endings: ending([1]) })), /Ending pass 1 is ambiguous in measure 3/);
  assert.throws(() => route(scoreOf({ ...tone, endings: [{ type: "stop", passes: [1] }] })),
    /Ending close does not match its start in measure 1/);
  assert.throws(() => route(scoreOf({ ...tone, repeatStart: true }, { ...tone, endings: ending([2]) },
    { ...tone, repeatEnd: 2, endings: ending([1]) }, { ...tone, endings: ending([2]) })),
  /Ending overlaps a repeat without belonging to its alternatives in measure 2/);
});
