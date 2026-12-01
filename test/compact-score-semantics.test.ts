import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { toPerformance } from "../src/performance.js";
import type { NoteEvent, ScoreIR } from "../src/score-ir.js";

const note: NoteEvent = {
  kind: "note", offsetTicks: 0, durationTicks: 12, voice: "1", staff: 1, notations: [],
  pitch: { step: "C", alter: 0, octave: 4 }, tieStart: false, tieStop: false,
};

const legacy: ScoreIR = {
  partId: "P1", ticksPerQuarter: 12, tempoChanges: [],
  measures: [{ number: "1", startTick: 0, durationTicks: 12, events: [note] }],
};

const fermata = { kind: "fermata", attributes: { type: "upright" }, text: "normal" };
const grace: NoteEvent = {
  ...note, durationTicks: 0, pitch: { step: "B", alter: 0, octave: 3 },
  grace: { type: "16th", attributes: { slash: "yes", "steal-time-following": "15.5" } },
};
const backwardGrace: NoteEvent = { ...grace, grace: { attributes: { "steal-time-previous": "20" } } };
const rich: ScoreIR = {
  ...legacy,
  parts: [{ id: "P1", name: "Stimme" }, { id: "P2", name: "Continuo" }],
  measures: [{
    ...legacy.measures[0],
    events: [
      { ...grace, partId: "P1" },
      { ...grace, partId: "P1", chord: true, pitch: { step: "D", alter: -1, octave: 4 } },
      { ...grace, partId: "P1", pitch: { step: "E", alter: 0, octave: 4 } },
      {
        ...note, partId: "P1", notations: [fermata],
        lyrics: [{
          number: "2", name: "Strophe für Thüringen", elements: [
            { kind: "syllabic", text: "begin" },
            { kind: "text", text: "Schön" },
            { kind: "elision", text: "‿" },
            { kind: "syllabic", text: "end" },
            { kind: "text", text: "Grüße" },
            { kind: "extend", type: "start" },
            { kind: "end-line" },
          ],
        }, {
          number: "1", name: "Mädchen", elements: [{ kind: "text", text: "äöüß" }],
        }],
      },
      { ...note, partId: "P2", notations: [fermata] },
    ],
    graceGroups: [{ anchorEvent: 3, eventIndices: [0, 1, 2] }],
    figuredBass: [{
      partId: "P2", anchorEvent: 4, offsetTicks: 0, durationTicks: 5, parentheses: false, figures: [
        { prefix: "flat", number: "6", extend: { type: "start" } },
        { number: "4", suffix: "slash", extend: {} },
      ],
    }, {
      partId: "P2", anchorEvent: 4, offsetTicks: 5, durationTicks: 7, parentheses: true, figures: [
        { number: "6", extend: { type: "stop" } }, { number: "3" },
      ],
    }],
    attributeChanges: [{ partId: "P1", offsetTicks: 0, meters: [
      { groups: [], senzaMisura: "Ohne Takt" }, { staff: 2, groups: [{ beats: [6], beatType: 8 }] },
    ] }],
  }],
};

test("the sparse chunk preserves vocal and continuo syntax, grace anchors and free time", () => {
  const bytes = encodeScoreIR(rich);
  assert.equal(bytes[5], 7);
  const decoded = decodeScoreIR(bytes);
  assert.deepEqual(decoded, rich);
  assert.deepEqual(encodeScoreIR(decoded), bytes);
  const performance = toPerformance(decoded);
  assert.equal(performance.notes.length, 2, "written notes alone sound in the default performance");
  assert.equal(performance.durationSeconds, 0.5, "simultaneous fermatas preserve written duration");
});

test("the sparse chunk preserves undefined and empty properties on their exact owners", () => {
  const score = {
    ...legacy,
    measures: [{
      ...legacy.measures[0],
      events: [
        { ...note, lyrics: undefined }, { ...note, lyrics: [] },
        { kind: "rest" as const, offsetTicks: 0, durationTicks: 12, staff: 1, voice: "2", notations: [],
          lyrics: [{ elements: [{ kind: "extend" as const, type: undefined }] }] },
      ],
      figuredBass: [],
      graceGroups: undefined,
      attributeChanges: [{ offsetTicks: 0, meters: [{ groups: [], senzaMisura: "" }, { groups: [], senzaMisura: undefined }] }],
    }],
  };
  assert.deepEqual(decodeScoreIR(encodeScoreIR(score)), score);
});

test("grace groups keep adjacent principal notes and their barline boundaries", () => {
  const chord = { ...grace, chord: true as const };
  const score: ScoreIR = {
    ...legacy,
    measures: [{
      ...legacy.measures[0],
      events: [note, { ...grace, offsetTicks: 12 }, { ...chord, offsetTicks: 12 }],
      graceGroups: [{ anchorEvent: 2, anchorMeasureOffset: 1, eventIndices: [1, 2] }],
    }, {
      ...legacy.measures[0], number: "2", startTick: 12,
      events: [backwardGrace, { ...backwardGrace, chord: true }, note],
      graceGroups: [{ anchorEvent: 0, anchorMeasureOffset: -1, eventIndices: [0, 1] }],
    }],
  };
  assert.deepEqual(decodeScoreIR(encodeScoreIR(score)), score);
  const [first, second] = score.measures;
  assert.throws(() => encodeScoreIR({ ...score, measures: [first] }), /grace group anchor must be a principal note/);
  assert.throws(() => encodeScoreIR({ ...score, measures: [first, { ...second, startTick: 13 }] }),
    /grace group anchor does not meet the measure boundary/);
});

function withSemantics(payload: number[], capability = 5, score = legacy): Uint8Array {
  const base = encodeScoreIR(score);
  base[5] = capability;
  return Uint8Array.from([...base, 5, payload.length, ...payload]);
}

test("within a measure grace groups meet their principal's onset or release in their borrow direction", () => {
  const measure = {
    ...legacy.measures[0],
    events: [
      { ...note, durationTicks: 4 },
      { ...backwardGrace, offsetTicks: 4 },
      { ...backwardGrace, offsetTicks: 4, chord: true as const },
      { ...grace, offsetTicks: 4 },
      { ...backwardGrace, offsetTicks: 4, chord: true as const },
      { ...note, offsetTicks: 4, durationTicks: 4 },
      { ...note, offsetTicks: 8, durationTicks: 4 },
    ],
  };
  const score = { ...legacy, measures: [measure] };
  const backward = { anchorEvent: 0, eventIndices: [1, 2] };
  const forward = { anchorEvent: 5, eventIndices: [3, 4] };
  const grouped = { ...score, measures: [{ ...measure, graceGroups: [backward, forward] }] };
  assert.deepEqual(decodeScoreIR(encodeScoreIR(grouped)), grouped);

  const wrongTick = { ...forward, anchorEvent: 6 };
  const wrongDirection = { ...backward, anchorEvent: 5 };
  const mixedDirections = { ...forward, eventIndices: [1, 2, 3, 4] };
  for (const [group, error] of [
    [wrongTick, /anchor does not meet the member's written tick/],
    [wrongDirection, /anchor contradicts the explicit steal-time direction/],
    [mixedDirections, /anchor contradicts the explicit steal-time direction/],
  ] as const) {
    assert.throws(() => encodeScoreIR({ ...score, measures: [{ ...measure, graceGroups: [group] }] }), error);
    const { anchorEvent, eventIndices } = group;
    const chunk = [1, 0, 0, 0, 2, 1, anchorEvent, 0, eventIndices.length, ...eventIndices, 0];
    assert.throws(() => decodeScoreIR(withSemantics(chunk, 5, score)), error);
  }
});

test("malformed semantic chunks and foreign row positions are rejected", () => {
  const base = encodeScoreIR(legacy);
  base[5] = 5;
  assert.throws(() => decodeScoreIR(base), /missing semantic chunk/);
  assert.throws(() => decodeScoreIR(withSemantics([0], 1)), /without its required capability/);
  assert.throws(() => decodeScoreIR(withSemantics([0])), /empty required semantic chunk/);
  assert.throws(() => decodeScoreIR(withSemantics([1, 0, 0, 0, 0, 0])), /empty measure semantic row/);
  assert.throws(() => decodeScoreIR(withSemantics([1, 1, 0, 0, 0, 0])), /measure semantic row index exceeds/);
  assert.throws(() => decodeScoreIR(withSemantics([1, 0, 1, 1, 1, 0, 0, 0])), /lyric row index exceeds/);
  assert.throws(() => decodeScoreIR(withSemantics([1, 0, 1, 0, 0, 0, 0, 0])), /empty lyric row/);
  assert.throws(() => decodeScoreIR(withSemantics([1, 0, 1, 0, 2, 1, 0, 0, 1, 8, 0, 0, 0])), /unknown lyric element/);
  assert.throws(() => decodeScoreIR(withSemantics([1, 0, 0, 2, 1, 0, 5, 0, 0, 0, 0, 0, 0])),
    /figured bass anchor must be a regular timed event/);
  const chunk = [1, 0, 1, 0, 1, 0, 0, 0];
  assert.throws(() => decodeScoreIR(Uint8Array.from([...withSemantics(chunk), 5, chunk.length, ...chunk])),
    /duplicate semantic chunk/);
  assert.throws(() => decodeScoreIR(withSemantics(chunk).slice(0, -1)), /truncated payload/);
});

test("the encoder rejects incoherent bass, grace and free meter relationships", () => {
  const [measure] = rich.measures;
  const revise = (options: Partial<typeof measure>) => ({ ...rich, measures: [{ ...measure, ...options }] });
  const [bass] = measure.figuredBass!;
  assert.throws(() => encodeScoreIR(revise({ figuredBass: [{ ...bass, anchorEvent: 0 }] })),
    /figured bass anchor must be a regular timed event/);
  assert.throws(() => encodeScoreIR(revise({ figuredBass: [{ ...bass, offsetTicks: 13 }] })), /outside its measure/);
  const shortBass = { ...measure.events[4], durationTicks: 5 };
  assert.throws(() => encodeScoreIR(revise({
    events: [...measure.events.slice(0, 4), shortBass], figuredBass: [{ ...bass, offsetTicks: 5 }],
  })), /figured bass anchor must be a regular timed event/);
  const overBarline = revise({ figuredBass: [{ ...bass, durationTicks: 24 }] });
  assert.deepEqual(decodeScoreIR(encodeScoreIR(overBarline)), overBarline);
  assert.throws(() => encodeScoreIR(revise({ graceGroups: [{ anchorEvent: 4, eventIndices: [0] }] })), /anchor's part and voice/);
  assert.throws(() => encodeScoreIR(revise({ graceGroups: [{ anchorEvent: 3, eventIndices: [1, 0] }] })), /ordered and distinct/);
  assert.throws(() => encodeScoreIR(revise({ attributeChanges: [{
    offsetTicks: 0, meters: [{ groups: [{ beats: [4], beatType: 4 }], senzaMisura: "free" }],
  }] })), /free meter cannot specify beat groups/);
});
