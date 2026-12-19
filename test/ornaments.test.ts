import assert from "node:assert/strict";
import test from "node:test";
import { movements, readMovementScore } from "../scripts/corpus.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { toPerformance } from "../src/performance.js";
import type { MeasureIR, NoteEvent, NotationMark, ScoreIR, WrittenPitch } from "../src/score-ir.js";

const ornament = (kind: string, attributes: Record<string, string> = {}, text = ""): NotationMark =>
  ({ kind, attributes, text, source: "ornaments" });
const tone = (step: WrittenPitch["step"], extra: Partial<NoteEvent> = {}): NoteEvent => ({
  kind: "note", pitch: { step, octave: 4, alter: 0 }, offsetTicks: 0, durationTicks: 480,
  voice: "1", staff: 1, tieStart: false, tieStop: false, notations: [], ...extra,
});
const grace = (step: WrittenPitch["step"], attributes: Record<string, string> = {}) =>
  tone(step, { durationTicks: 0, grace: { attributes } });
const score = (...bars: (Partial<MeasureIR> & Pick<MeasureIR, "events">)[]): ScoreIR => ({
  partId: "P1", ticksPerQuarter: 480, tempoChanges: [{ tick: 0, beatsPerMinute: 60 }],
  measures: bars.map((bar, i) => ({ number: String(i + 1), startTick: 480 * i, durationTicks: 480, ...bar })),
});
const play = (s: ScoreIR) => toPerformance(s, undefined, { ornaments: true });

test("both compact Goldberg Arias play the opening mordent and on-beat graces at their own tempi", () => {
  for (const id of ["bwv988-aria", "bwv988-aria-da-capo"]) {
    const movement = movements.find(m => m.id === id)!;
    const decoded = decodeScoreIR(encodeScoreIR(readMovementScore(movement)));
    const original = structuredClone(decoded);
    const plain = toPerformance(decoded);
    const decorated = play(decoded);
    assert.deepEqual(toPerformance(decoded, undefined, { ornaments: false }), plain);
    assert.deepEqual(decoded, original);
    assert.equal(decorated.durationSeconds, plain.durationSeconds);
    assert.equal(plain.notes.length, 798);
    const quarter = 60 / decoded.tempoChanges[0].beatsPerMinute;
    const top = decorated.notes.filter(n => n.voice === "1");
    assert.deepEqual(top.slice(0, 11).map(n => n.midiPitch), [79, 79, 81, 79, 81, 83, 81, 79, 78, 76, 74]);
    for (const [i, beat] of [[7, 3.5], [8, 3.75], [9, 4], [10, 4.5]]) {
      assert.ok(Math.abs(top[i].startSeconds - quarter * beat) < 1e-8);
    }
    // The turn in m. 6 ends on F sharp.
    const at = (beat: number, length: number) => top.filter(n => n.startSeconds >= beat * quarter - 1e-8 &&
      n.startSeconds < (beat + length) * quarter - 1e-8).map(n => n.midiPitch);
    assert.deepEqual(at(17.5, 0.5), [79, 78, 76, 78]);
    assert.ok(decorated.notes.length > plain.notes.length);
  }
});

test("accidentals, key signatures, transposition and repeat visits determine the sounding neighbour", () => {
  const trill = ornament("trill-mark");
  const s = score(
    { attributeChanges: [{ offsetTicks: 0, keys: [{ fifths: 1 }], transposes: [{ chromatic: -2 }] }], events: [] },
    { repeatStart: true, events: [tone("E", { notations: [trill, trill] })] },
    { repeatEnd: 2, attributeChanges: [{ offsetTicks: 0, keys: [{ fifths: 0 }] }],
      events: [tone("E", { notations: [trill] })] },
    { events: [tone("E", { notations: [trill, ornament("accidental-mark", { placement: "above" }, "sharp")] })] },
  );
  const { notes, durationSeconds } = play(s);
  assert.equal(durationSeconds, 6);
  for (const [i, neighbour] of [64, 63, 64, 63, 64].entries()) {
    const row = notes.filter(n => n.startSeconds >= i + 1 && n.startSeconds < i + 2);
    assert.equal(row.length, 14);
    assert.ok(row.every((n, j) => n.midiPitch === (j % 2 ? 62 : neighbour) && n.endSeconds === (row[j + 1]?.startSeconds ?? i + 2)));
  }
});

test("a leading D sharp informs the mordent, and a tie extends the final principal without a second attack", () => {
  const d = { ...grace("D"), pitch: { step: "D" as const, octave: 4, alter: 1 } };
  const s = score({ events: [d, tone("E", { tieStart: true, notations: [ornament("mordent")] })] },
    { events: [tone("E", { tieStop: true })] });
  const notes = toPerformance(s, () => "alto", { ornaments: true }).notes;
  assert.deepEqual(notes.map(n => n.midiPitch), [63, 64, 63, 64]);
  assert.equal(notes[0].endSeconds, 0.5);
  assert.equal(notes.at(-1)?.endSeconds, 2);
  assert.ok(notes.every(n => n.voiceId === "alto"));
});

test("explicit cross-bar grace chords borrow from the linked side, even with a tempo change", () => {
  const s = score({
    events: [tone("C"), { ...grace("D", { "steal-time-following": "25" }), offsetTicks: 480 },
      { ...grace("F"), offsetTicks: 480, chord: true }],
    graceGroups: [{ eventIndices: [1, 2], anchorEvent: 2, anchorMeasureOffset: 1 }],
  }, {
    events: [grace("A", { "steal-time-previous": "20" }), { ...grace("G"), chord: true }, tone("E")],
    graceGroups: [{ eventIndices: [0, 1], anchorEvent: 0, anchorMeasureOffset: -1 }],
  });
  s.tempoChanges.push({ tick: 480, beatsPerMinute: 120 });
  const rendered = play(decodeScoreIR(encodeScoreIR(s)));
  assert.deepEqual(rendered.notes.map(n => [n.midiPitch, n.startSeconds, n.endSeconds]), [
    [60, 0, 0.8], [69, 0.8, 1], [67, 0.8, 1], [62, 1, 1.125], [65, 1, 1.125], [64, 1.125, 1.5],
  ]);
});

test("unanchored graces stay silent and unsupported signs preserve the principal", () => {
  const s = score({ events: [grace("D"), tone("G", { voice: "2", notations: [ornament("wavy-line")] })] });
  assert.deepEqual(play(s), toPerformance(s));
  const slide = score({ events: [grace("E"), grace("F"), tone("G", { notations: [ornament("schleifer")] })] });
  assert.deepEqual(play(slide).notes.map(n => n.midiPitch), [64, 65, 67]);
});

test("a measured main-note trill honours its count and leaves a tied principal sounding", () => {
  const trill = (beats: string) => ornament("trill-mark", { "start-note": "main", beats });
  const figure = (beats: string) => play(score({ events: [tone("C", { notations: [trill(beats)] })] })).notes;
  assert.deepEqual(figure("4").map(n => [n.midiPitch, n.startSeconds, n.endSeconds]),
    [[60, 0, 0.25], [62, 0.25, 0.5], [60, 0.5, 0.75], [62, 0.75, 1]]);
  assert.deepEqual(figure("3").map(n => n.midiPitch), [60, 62, 60]);
  const tied = play(score({ events: [tone("C", { tieStart: true, notations: [trill("4")] })] },
    { events: [tone("C", { tieStop: true })] })).notes;
  assert.equal(tied.at(-1)?.midiPitch, 60);
  assert.equal(tied.at(-1)?.endSeconds, 2);
});

test("an explicit main-note start gives a short upper mordent three attacks", () => {
  const figure = (attributes: Record<string, string>) => play(score({
    events: [tone("C", { notations: [ornament("inverted-mordent", attributes)] })],
  })).notes.map(n => n.midiPitch);
  assert.deepEqual(figure({ "start-note": "main" }), [60, 62, 60]);
  assert.deepEqual(figure({ "start-note": "upper" }), [62, 60, 62, 60]);
  assert.deepEqual(figure({}), [62, 60, 62, 60]);
});

test("only a matching slurred upper grace joins a short figure without explicit timing", () => {
  const start = { kind: "slur", attributes: { type: "start", number: "1" }, text: "" };
  const stop = { ...start, attributes: { ...start.attributes, type: "stop" } };
  const principal = tone("C", { notations: [stop, ornament("turn")] });
  const upper = { ...grace("D"), notations: [start] };
  const pitches = (prefix: NoteEvent[]) => play(score({ events: [...prefix, principal] })).notes.map(n => n.midiPitch);
  assert.deepEqual(pitches([upper]), [62, 60, 59, 60]);
  assert.deepEqual(pitches([grace("D")]), [62, 62, 60, 59, 60]);
  assert.deepEqual(pitches([{ ...grace("E"), notations: [start] }]), [64, 62, 60, 59, 60]);
  assert.deepEqual(pitches([grace("E"), upper]), [64, 62, 62, 60, 59, 60]);
  const timed = { ...grace("D", { "steal-time-following": "25" }), notations: [start] };
  assert.equal(play(score({ events: [timed, principal] })).notes[0].endSeconds, 0.25);
});

test("timed grace chords delay each matching tone without delaying a simultaneous bass", () => {
  const attributes = { "steal-time-following": "25" };
  const written = score({
    events: [grace("D", attributes), { ...grace("F", attributes), chord: true },
      tone("C"), tone("E", { chord: true }), tone("G", { voice: "5", staff: 2 })],
    graceGroups: [{ eventIndices: [0, 1], anchorEvent: 2 }],
  });
  const notes = play(decodeScoreIR(encodeScoreIR(written))).notes;
  assert.deepEqual(notes.map(n => [n.midiPitch, n.startSeconds, n.endSeconds]).sort(),
    [[60, 0.25, 1], [62, 0, 0.25], [64, 0.25, 1], [65, 0, 0.25], [67, 0, 1]]);
});

test("explicit uniform tremblement timing leaves the remainder of the note for the principal", () => {
  const sign = ornament("inverted-mordent", {
    long: "yes", "start-note": "upper", beats: "4", "second-beat": "12.5", "last-beat": "37.5",
  });
  const notes = play(score({ events: [tone("C", { notations: [sign] })] })).notes;
  assert.deepEqual(notes.map(n => [n.midiPitch, n.startSeconds, n.endSeconds]), [
    [62, 0, 0.125], [60, 0.125, 0.25], [62, 0.25, 0.375], [60, 0.375, 1],
  ]);
});

test("a measured trill with a wavy line spans the tied duration", () => {
  const notations = [ornament("trill-mark", { "start-note": "main", beats: "4" }),
    ornament("wavy-line", { type: "start" }), ornament("wavy-line", { type: "stop" })];
  const s = score({ events: [tone("C", { tieStart: true, notations })] },
    { events: [tone("C", { tieStop: true })] });
  assert.deepEqual(play(s).notes.map(n => [n.midiPitch, n.startSeconds, n.endSeconds]),
    [[60, 0, 0.5], [62, 0.5, 1], [60, 1, 1.5], [62, 1.5, 2]]);
});

test("an upper mordent on a tie continuation holds the earlier pitch until its reattack", () => {
  const sign = ornament("inverted-mordent", {
    long: "yes", "start-note": "upper", beats: "4", "second-beat": "12.5", "last-beat": "37.5",
  });
  const s = score({ events: [tone("C", { tieStart: true })] },
    { events: [tone("C", { tieStop: true, notations: [sign] })] });
  assert.deepEqual(toPerformance(s).notes.map(n => [n.midiPitch, n.startSeconds, n.endSeconds]), [[60, 0, 2]]);
  assert.deepEqual(play(s).notes.map(n => [n.midiPitch, n.startSeconds, n.endSeconds]),
    [[60, 0, 1.125], [62, 1, 1.125], [60, 1.125, 1.25], [62, 1.25, 1.375], [60, 1.375, 2]]);
});

test("a measured six-note lower approach uses both neighbours before the lower mordent", () => {
  const marks = [ornament("mordent", { long: "yes", approach: "below", "start-note": "below", beats: "6",
    "second-beat": "12.5", "last-beat": "62.5" }), ornament("accidental-mark", { placement: "below" }, "sharp")];
  const notes = play(score({ events: [tone("G", { notations: marks })] })).notes;
  assert.deepEqual(notes.map(n => [n.midiPitch, n.startSeconds]),
    [[66, 0], [67, 0.125], [69, 0.25], [67, 0.375], [66, 0.5], [67, 0.625]]);
  assert.equal(notes.at(-1)?.endSeconds, 1);
});

test("a counted upper trill can close with a lower neighbour and return to the principal", () => {
  const marks = [ornament("inverted-mordent", { long: "yes", departure: "above", "start-note": "upper",
    beats: "12", "second-beat": "8", "last-beat": "88" })];
  const notes = play(score({ events: [tone("G", { notations: marks })] })).notes;
  assert.deepEqual(notes.map(n => n.midiPitch), [69, 67, 69, 67, 69, 67, 69, 67, 69, 67, 65, 67]);
  assert.equal(notes.at(-1)?.startSeconds, 0.88);
  assert.equal(notes.at(-1)?.endSeconds, 1);
});
