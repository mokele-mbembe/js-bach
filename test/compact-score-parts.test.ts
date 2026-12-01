import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeScoreIR, decodeScoreIRBase64, encodeScoreIR, encodeScoreIRBase64 } from "../src/compact-score.js";
import { toPerformance } from "../src/performance.js";
import type { NoteEvent, RestEvent, ScoreIR } from "../src/score-ir.js";

const note: NoteEvent = {
  kind: "note", offsetTicks: 0, durationTicks: 12, voice: "1", staff: 1, notations: [],
  pitch: { step: "C", alter: 0, octave: 4 }, tieStart: false, tieStop: false,
};
const rest: RestEvent = { kind: "rest", offsetTicks: 0, durationTicks: 12, voice: "1", staff: 1, notations: [] };
const legacy: ScoreIR = {
  partId: "P1", ticksPerQuarter: 12, tempoChanges: [],
  measures: [{ number: "1", startTick: 0, durationTicks: 12, events: [note] }],
};
const legacyBase64 = "SkJJUgEBASACBFAxAjEAAAAAAAAAAAwAAQEADAEAAAAAAAEADAEBVQ==";

test("single-part written scores keep their original compact bytes", () => {
  assert.equal(encodeScoreIRBase64(legacy), legacyBase64);
  assert.deepEqual(decodeScoreIRBase64(legacyBase64), legacy);
});

test("the required part block round-trips independent lanes and sparse transpositions", () => {
  const score: ScoreIR = {
    ...legacy,
    parts: [
      { id: "P1", name: "Strings", instruments: [] },
      { id: "P2", name: "Clarinette en si♭", instruments: [
        { id: "Bb", name: "Clarinet", midiProgram: 72 }, { id: "A", name: "Clarinet in A", midiProgram: undefined },
      ] },
      { id: "P3", name: undefined, instruments: undefined },
    ],
    measures: [
      {
        ...legacy.measures[0],
        events: [
          { ...note, partId: "P1" }, { ...note, partId: "P2", instrumentId: "Bb" }, { ...rest, partId: "P3" },
          { ...note, partId: "P2", instrumentId: undefined },
        ],
        attributeChanges: [
          { offsetTicks: 0, partId: "P1", staves: 2 },
          { offsetTicks: 0, partId: "P2", transposes: [
            { chromatic: -2, diatonic: -1 },
            { staff: 2, chromatic: 0, diatonic: undefined, octaveChange: -1 },
          ] },
          { offsetTicks: 12, partId: undefined, transposes: [] },
        ],
        barlineFermatas: [
          { offsetTicks: 0, location: "left", mark: { kind: "fermata", attributes: {}, text: "" } },
          { offsetTicks: 12, location: "right", partId: "P2", mark: { kind: "fermata", attributes: {}, text: "normal" } },
        ],
      },
      { ...legacy.measures[0], number: "2", startTick: 12 },
      {
        ...legacy.measures[0], number: "3", startTick: 24,
        events: [note, { ...rest, partId: undefined }, { ...note, partId: "P2", instrumentId: "A" }],
        attributeChanges: [
          { offsetTicks: 0, staves: 1 },
          { offsetTicks: 12, partId: "P2", transposes: [{ staff: undefined, chromatic: -3, octaveChange: undefined }] },
          { offsetTicks: 12, transposes: undefined },
        ],
      },
    ],
  };
  const bytes = encodeScoreIR(score);
  assert.equal(bytes[5], 3);
  assert.deepEqual(decodeScoreIR(bytes), score);
  assert.deepEqual(encodeScoreIR(decodeScoreIR(bytes)), bytes);
});

test("a single transposing part needs neither a declared part list nor scoped event IDs", () => {
  const score: ScoreIR = {
    ...legacy,
    measures: [{
      ...legacy.measures[0],
      attributeChanges: [{ offsetTicks: 0, transposes: [{ chromatic: -5, diatonic: -3, octaveChange: 1 }] }],
    }],
  };
  assert.deepEqual(decodeScoreIR(encodeScoreIR(score)), score);
});

test("repeat expansion charges inherited staff transpositions for every replay", () => {
  const [measure] = legacy.measures;
  const score: ScoreIR = {
    ...legacy,
    measures: [
      { ...measure, attributeChanges: [{
        offsetTicks: 0,
        transposes: Array.from({ length: 12 }, (_, index) => ({ staff: index + 1, chromatic: 0 })),
      }] },
      { ...measure, number: "2", startTick: 12, repeatStart: true, repeatEnd: 90_000 },
    ],
  };
  const written = decodeScoreIR(encodeScoreIR(score));
  assert.deepEqual(written, score);
  assert.throws(() => toPerformance(written), /Repeat expansion exceeds 1000000 events/);
});

function withPartBlock(bytes: Uint8Array, payload: number[], capabilities = 3): Uint8Array {
  const result = Uint8Array.from([...bytes, 3, payload.length, ...payload]);
  result[5] = capabilities;
  return result;
}

test("required part capabilities and chunks cannot be missing, unadvertised or duplicated", () => {
  const base = encodeScoreIR(legacy);
  const missing = base.slice();
  missing[5] = 3;
  assert.throws(() => decodeScoreIR(missing), /missing part chunk for required capability/);
  const unsupported = base.slice();
  unsupported[5] = 33;
  assert.throws(() => decodeScoreIR(unsupported), /unsupported required capabilities/);
  const withParts = withPartBlock(base, [1, 0]);
  assert.deepEqual(decodeScoreIR(withParts), { ...legacy, parts: undefined });
  assert.deepEqual(decodeScoreIR(Uint8Array.from([...withParts, 4, 1, 0])), { ...legacy, parts: undefined });
  assert.throws(() => decodeScoreIR(Uint8Array.from([...withParts, 11, 1, 0])), /unknown required chunk 11/);
  assert.throws(() => decodeScoreIR(withPartBlock(base, [1, 0], 1)), /without its required capability/);
  assert.throws(() => decodeScoreIR(withPartBlock(withParts, [1, 0])), /duplicate part chunk/);
  assert.throws(() => decodeScoreIR(withParts.subarray(0, -1)), /truncated payload/);
});

test("malformed part block columns fail at the scoped collection boundary", () => {
  const base = encodeScoreIR(legacy);
  const reject = (payload: number[], message: RegExp, core = base) =>
    assert.throws(() => decodeScoreIR(withPartBlock(core, payload)), message);
  reject([0, 0], /empty required part chunk/);
  reject([1, 0, 0], /extra bytes in part chunk/);
  reject([0, 1, 1, 0, 0, 0], /part row index exceeds target collection/);
  reject([0, 1, 0, 0, 0, 0], /empty measure part row/);
  reject([0, 1, 0, 1, 1, 1, 0, 0, 0], /part row index exceeds target collection/);
  reject([0, 1, 0, 1, 0, 0, 0, 0, 0], /empty event part row/);
  reject([0, 1, 0, 1, 0, 99, 0, 0, 0], /unknown string index/);
  reject([0, 1, 0, 0, 1, 0, 0, 0, 0], /part row count exceeds target collection/);
  const restCore = encodeScoreIR({ ...legacy, measures: [{ ...legacy.measures[0], events: [rest] }] });
  reject([0, 1, 0, 1, 0, 0, 1, 0, 0], /instrument on a rest/, restCore);
  reject([2, 1, 0, 0, 2, 1, 0, 1, 2, 129, 1, 0], /MIDI program must be between 1 and 128/);
});
