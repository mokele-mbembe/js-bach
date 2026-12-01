import assert from "node:assert/strict";
import { test } from "node:test";
import { movements, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { decodeScoreIR, decodeScoreIRBase64, encodeScoreIR, encodeScoreIRBase64 } from "../src/compact-score.js";
import { importMxl } from "../src/import-mxl.js";
import { toPerformance } from "../src/performance.js";
import type { NoteEvent, ScoreIR } from "../src/score-ir.js";
import { performanceForMovement } from "../src/score-voices.js";

const note: NoteEvent = {
  kind: "note",
  offsetTicks: 0,
  durationTicks: 12,
  voice: "1",
  staff: 1,
  notations: [],
  pitch: { step: "C", alter: 0, octave: 4 },
  tieStart: false,
  tieStop: false,
};

test("the codec preserves fractional BPM, more than sixteen voice IDs and backwards written offsets", () => {
  const score: ScoreIR = {
    partId: "P1",
    title: "Prélude — 変奏",
    composer: undefined,
    ticksPerQuarter: 24,
    tempoChanges: [{ tick: 0, beatsPerMinute: 89.125 }, { tick: 12, beatsPerMinute: 99.00001 }],
    measures: [{
      number: "0",
      startTick: 0,
      durationTicks: 24,
      implicit: false,
      events: Array.from({ length: 24 }, (_, index) => ({
        ...note,
        offsetTicks: index % 2 === 0 ? 12 : 0,
        staff: index % 3 + 1,
        voice: `声部-${index}`,
        pitch: { step: index % 2 === 0 ? "F" : "G", alter: index % 2 === 0 ? 1 : -1, octave: 4 },
      })),
    }],
  };
  const bytes = encodeScoreIR(score);
  const decoded = decodeScoreIRBase64(encodeScoreIRBase64(score));
  assert.deepEqual(decoded, score);
  assert.deepEqual(encodeScoreIR(decoded), bytes);
  assert.deepEqual(toPerformance(decoded), toPerformance(score));
  assert.equal(new Set(toPerformance(decoded).notes.map(({ voice }) => voice)).size, 24);
});

test("the codec keeps explicit empty groups, grace metadata and the full written notation", () => {
  const score: ScoreIR = {
    partId: "organ",
    ticksPerQuarter: 12,
    tempoChanges: [],
    measures: [{
      number: "pickup",
      startTick: 0,
      durationTicks: 12,
      implicit: true,
      attributeChanges: [{
        offsetTicks: 0,
        staves: 2,
        keys: [{ staff: 2, fifths: -3, mode: "minor" }],
        meters: [{ groups: [{ beats: [3, 2], beatType: 8 }, { beats: [1], beatType: 4 }] }],
        clefs: [{ sign: "F", line: 4, octaveChange: -1, additional: false }, { staff: 2, sign: "G", additional: true }],
      }],
      barlineFermatas: [{
        offsetTicks: 12, location: "right", mark: { kind: "fermata", attributes: { type: "inverted" }, text: "square" },
      }],
      events: [
        { ...note, durationTicks: 0, grace: { type: undefined, attributes: { slash: "yes" } } },
        { ...note, noteValue: { type: "eighth", dots: 1 }, timeModification: {
          actualNotes: 3, normalNotes: 2, normalType: "eighth", normalDots: 1,
        }, notations: [{ kind: "accidental-mark", attributes: { placement: "above", size: "cue" }, text: "flat", source: "ornaments" }] },
        { ...note, chord: true, pitch: { step: "E", alter: -1, octave: 4 } },
      ],
    }, {
      number: "1", startTick: 12, durationTicks: 12, attributeChanges: [], barlineFermatas: [], events: [],
    }],
  };
  const encoded = encodeScoreIR(score);
  assert.deepEqual(decodeScoreIR(encoded), score);
  const alternate = structuredClone(score);
  alternate.measures[0].events[1].notations[0].attributes = { size: "cue", placement: "above" };
  assert.deepEqual(encodeScoreIR(alternate), encoded);
});

function movementById(id: string) {
  const movement = movements.find((entry) => entry.id === id);
  assert.ok(movement, id);
  return movement;
}

function roundTrip(score: ScoreIR): ScoreIR {
  return decodeScoreIR(encodeScoreIR(score));
}

const oneMeasureScore: ScoreIR = {
  partId: "P1",
  ticksPerQuarter: 12,
  tempoChanges: [],
  measures: [{ number: "1", startTick: 0, durationTicks: 12, events: [note] }],
};

function assertPlaybackRejected(score: ScoreIR, message: RegExp) {
  const decoded = roundTrip(score);
  assert.deepEqual(decoded, score);
  assert.throws(() => toPerformance(decoded), { name: "RangeError", message });
  assert.deepEqual(decoded, score);
}

test("excessive repeats remain lossless on disk and fail before expanding the timeline", () => {
  const [measure] = oneMeasureScore.measures;
  assertPlaybackRejected({
    ...oneMeasureScore, measures: [
      { ...measure, repeatEnd: 50_000 },
      { ...measure, number: "2", startTick: 12, repeatEnd: 50_001 },
    ],
  }, /Repeat expansion exceeds 100000 measures/);
  const rest = { kind: "rest" as const, offsetTicks: 0, durationTicks: 12, staff: 1, voice: "1", notations: [] };
  assertPlaybackRejected({
    ...oneMeasureScore, measures: [{ ...measure, repeatEnd: 90_910, events: Array(11).fill(rest) }],
  }, /Repeat expansion exceeds 1000000 events/);
  assertPlaybackRejected({
    ...oneMeasureScore,
    tempoChanges: Array.from({ length: 12 }, (_, tick) => ({ tick, beatsPerMinute: 120 })),
    measures: [{ ...measure, repeatEnd: 90_000 }],
  }, /Repeat expansion exceeds 1000000 events/);
  assertPlaybackRejected({
    ...oneMeasureScore, measures: [{ ...measure, repeatEnd: 2, durationTicks: 2 ** 52 }],
  }, /Repeat expansion exceeds 9007199254740991 ticks/);
});

test("notes outside the measure or without a duration are rejected only for playback", () => {
  const [measure] = oneMeasureScore.measures;
  for (const event of [
    { ...note, offsetTicks: 13 },
    { ...note, offsetTicks: 1 },
    { ...note, durationTicks: 0 },
  ]) {
    assertPlaybackRejected({ ...oneMeasureScore, measures: [{ ...measure, events: [event] }] }, /Note interval outside measure 1/);
  }
  assert.throws(() => toPerformance({
    ...oneMeasureScore, measures: [{ ...measure, events: [{ ...note, offsetTicks: -1 }] }],
  }), /Note interval outside measure 1/);
  const grace = { ...note, offsetTicks: 12, durationTicks: 0, grace: { attributes: {} } };
  const playable = roundTrip({ ...oneMeasureScore, measures: [{ ...measure, events: [note, grace] }] });
  assert.deepEqual(toPerformance(playable), { notes: [{ startSeconds: 0, endSeconds: 0.5, midiPitch: 60, voice: "1" }], durationSeconds: 0.5 });
});

test("unrepresentable playback clocks fail without losing written tempo values", () => {
  for (const beatsPerMinute of [Number.MIN_VALUE, Number.MAX_VALUE]) {
    assertPlaybackRejected({ ...oneMeasureScore, tempoChanges: [{ tick: 0, beatsPerMinute }] }, /Invalid playback tempo/);
  }
  assertPlaybackRejected({
    ...oneMeasureScore, ticksPerQuarter: 1, tempoChanges: [{ tick: 0, beatsPerMinute: 1e-306 }],
  }, /Playback duration is not finite/);
  assertPlaybackRejected({
    ...oneMeasureScore, tempoChanges: [{ tick: 13, beatsPerMinute: 120 }],
  }, /Invalid playback tempo at tick 13/);
  const [measure] = oneMeasureScore.measures;
  assertPlaybackRejected({
    ...oneMeasureScore,
    tempoChanges: [{ tick: 0, beatsPerMinute: 1e-100 }, { tick: 1, beatsPerMinute: 120 }],
    measures: [{ ...measure, events: [{ ...note, offsetTicks: 1, durationTicks: 1 }] }],
  }, /Playback note has no duration at tick 1/);
});

test("decoded BWV 848 joins the written cross-number tie on the audited Alto timeline", () => {
  const movement = movementById("bwv848-fugue");
  const score = roundTrip(readMovementScore(movement));
  const release = score.measures.find(({ number }) => number === "52")?.events.find((event) =>
    event.kind === "note" && event.tieStop && event.offsetTicks === 0);
  assert.equal(release?.voice, "6");
  const performance = performanceForMovement(score, movement);
  assert.deepEqual(performance.notes.filter(({ midiPitch, startSeconds }) =>
    midiPitch === 61 && startSeconds >= 127.1875 && startSeconds < 127.65625), [{
    midiPitch: 61, voice: "2", voiceId: "alto", startSeconds: 127.1875, endSeconds: 127.65625,
  }]);
});

for (const [bwv, notes] of [[889, 821], [891, 1736]] as const) {
  test(`decoded BWV ${bwv} preserves build-time errata and still rejects raw bad ties`, () => {
    const movement = movementById(`bwv${bwv}-fugue`);
    const raw = roundTrip(importMxl(readCorpusFile(movement.score)));
    assert.throws(() => performanceForMovement(raw, movement), /Unmatched tie continuation/);
    const corrected = readMovementScore(movement);
    const decoded = roundTrip(corrected);
    assert.deepEqual(decoded, corrected);
    assert.equal(performanceForMovement(decoded, movement).notes.length, notes);
  });
}

test("decoded written repeats expand once per pass and a combined-source slice stays rebased", () => {
  const score: ScoreIR = {
    partId: "P1",
    ticksPerQuarter: 12,
    tempoChanges: [{ tick: 0, beatsPerMinute: 120 }],
    measures: [{ number: "1", startTick: 0, durationTicks: 12, repeatStart: true, repeatEnd: 3, events: [note] }],
  };
  assert.deepEqual(toPerformance(roundTrip(score)).notes.map(({ startSeconds }) => startSeconds), [0, 0.5, 1]);
  const slice = roundTrip(readMovementScore(movementById("bwv864-fugue")));
  const first = slice.measures[0];
  assert.equal(first.startTick, 0);
  const opening = first.attributeChanges?.filter(({ offsetTicks }) => offsetTicks === 0) ?? [];
  assert.deepEqual(opening.flatMap(({ keys }) => keys ?? []), [{ fifths: 3 }]);
  assert.deepEqual(opening.flatMap(({ meters }) => meters ?? []), [{ groups: [{ beats: [9], beatType: 8 }] }]);
  assert.ok(opening.some(({ clefs }) => clefs?.length));
});

function withSuffix(bytes: Uint8Array, ...extra: number[]): Uint8Array {
  const result = new Uint8Array(bytes.length + extra.length);
  result.set(bytes);
  result.set(extra, bytes.length);
  return result;
}

test("the wire envelope rejects unsupported versions, capabilities and malformed chunks", () => {
  const score: ScoreIR = { partId: "P1", ticksPerQuarter: 1, tempoChanges: [], measures: [] };
  const binary = encodeScoreIR(score);
  assert.deepEqual([...binary.subarray(0, 6)], [0x4a, 0x42, 0x49, 0x52, 1, 1]);
  const wrongVersion = binary.slice();
  wrongVersion[4] = 2;
  assert.throws(() => decodeScoreIR(wrongVersion), /version/i);
  const wrongCapabilities = binary.slice();
  wrongCapabilities[5] = 3;
  assert.throws(() => decodeScoreIR(wrongCapabilities), /capabilit/i);
  assert.deepEqual(decodeScoreIR(withSuffix(binary, 2, 1, 42)), score);
  assert.throws(() => decodeScoreIR(withSuffix(binary, 3, 1, 42)), /required|unsupported/i);
  assert.throws(() => decodeScoreIR(withSuffix(binary, 2, 2, 42)));
  assert.throws(() => decodeScoreIR(withSuffix(binary, ...binary.subarray(6))), /duplicate|multiple/i);
  assert.throws(() => decodeScoreIR(binary.subarray(0, binary.length - 1)));
  assert.throws(() => decodeScoreIR(withSuffix(binary.subarray(0, 6), 0x80)));
  assert.throws(() => decodeScoreIRBase64("****"));
  assert.throws(() => decodeScoreIRBase64(` ${encodeScoreIRBase64(score)}`));
});
