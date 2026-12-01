import assert from "node:assert/strict";
import { test } from "node:test";
import { writeMidi, type MidiEvent } from "midi-file";
import { sliceScore } from "../scripts/score-slice.js";
import { compareSourceAttacks, describeMidiDifferences, reconcileShiftedMidiAttacks } from "../scripts/source-attacks.js";
import { getPerformance, getVoices, type CompactMovementAsset } from "../src/asset-player.js";
import { encodeScoreIRBase64 } from "../src/compact-score.js";
import { importMusicXml } from "../src/import-mxl.js";
import { toPerformance } from "../src/performance.js";
import { getScoreAttackMultiset, type MeasureIR, type NoteEvent, type ScoreIR } from "../src/score-ir.js";

const transposedUnison = `<score-partwise version="4.0">
  <part-list><score-part id="Cl"><part-name>Wind</part-name></score-part>
    <score-part id="Bn"><part-name>Wind</part-name></score-part></part-list>
  <part id="Cl"><measure number="1"><attributes><divisions>1</divisions>
    <transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose></attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice></note>
  </measure></part>
  <part id="Bn"><measure number="1"><attributes><divisions>2</divisions></attributes>
    <note><pitch><step>B</step><alter>-1</alter><octave>3</octave></pitch><duration>2</duration><voice>1</voice></note>
  </measure></part>
</score-partwise>`;

function midiUnison(parts: number): Uint8Array {
  const tracks = Array.from({ length: parts }, (): MidiEvent[] => [
    { type: "noteOn", deltaTime: 0, channel: 0, noteNumber: 58, velocity: 64 },
    { type: "noteOff", deltaTime: 480, channel: 0, noteNumber: 58, velocity: 0 },
    { type: "endOfTrack", deltaTime: 0 },
  ]);
  return Uint8Array.from(writeMidi({ header: { format: 1, numTracks: parts, ticksPerBeat: 480 }, tracks }));
}

test("written C4 transposes to MIDI 58 and preserves the attack doubled by a second part's B-flat", async () => {
  const score = importMusicXml(transposedUnison);
  const [clarinet, bassoon] = score.measures[0].events as NoteEvent[];
  assert.deepEqual(clarinet.pitch, { step: "C", alter: 0, octave: 4 });
  assert.deepEqual(bassoon.pitch, { step: "B", alter: -1, octave: 3 });
  assert.deepEqual(getScoreAttackMultiset(score), [{ tick: 0, midiPitch: 58, count: 2 }]);
  const comparison = compareSourceAttacks(score, midiUnison(2));
  assert.deepEqual(comparison.attacks, [{ tick: 0, midiPitch: 58 }]);
  assert.deepEqual(reconcileShiftedMidiAttacks(comparison), { remainingScoreOnly: new Map(), remainingMidiOnly: new Map() });
  assert.throws(() => reconcileShiftedMidiAttacks(compareSourceAttacks(score, midiUnison(1))),
    /Multipart attack count mismatch at 0:58: score 2, MIDI 1/);

  const asset: CompactMovementAsset = {
    id: "transposed-unison", workId: "fixture", movementId: "unison",
    metadata: { title: "Unison", score: { edition: "Test", source: "fixture", license: "Public Domain", changes: "Encoded" } },
    score: encodeScoreIRBase64(score),
  };
  assert.deepEqual(await getVoices(asset), [
    { id: "Cl", name: "Wind", partId: "Cl" }, { id: "Bn", name: "Wind", partId: "Bn" },
  ]);
  const { notes } = await getPerformance(asset);
  assert.deepEqual(notes.map(({ partId, scoreVoice, voiceId, midiPitch }) => [partId, scoreVoice, voiceId, midiPitch]),
    [["Cl", "1", "Cl", 58], ["Bn", "1", "Bn", 58]]);
});

function followFirstMeasure(score: ScoreIR, next: Partial<MeasureIR>): ScoreIR {
  const first = score.measures[0];
  return {
    ...score,
    measures: [first, { ...first, number: "2", startTick: first.durationTicks, attributeChanges: undefined, ...next }],
  };
}

test("ties retain the attack's score voice and reject a continuation in another part", () => {
  const score = importMusicXml(transposedUnison);
  const [clarinet, bassoon] = score.measures[0].events as NoteEvent[];
  score.measures[0].events = [{ ...clarinet, tieStart: true }, bassoon];
  const connected = followFirstMeasure(score, { events: [{ ...clarinet, tieStop: true, voice: "8" }] });
  assert.deepEqual(toPerformance(connected).notes, [
    { midiPitch: 58, voice: "1", partId: "Cl", voiceId: "Cl", startSeconds: 0, endSeconds: 1 },
    { midiPitch: 58, voice: "1", partId: "Bn", voiceId: "Bn", startSeconds: 0, endSeconds: 0.5 },
  ]);
  const crossPart = followFirstMeasure(score, { events: [{ ...clarinet, partId: "Bn", tieStop: true }] });
  assert.throws(() => toPerformance(crossPart), /Unmatched tie continuation in measure 2/);
  const retuned = followFirstMeasure(score, { events: [{ ...clarinet, tieStop: true }], attributeChanges: [
    { partId: "Cl", offsetTicks: 0, transposes: [{ chromatic: 0 }] },
  ] });
  assert.throws(() => toPerformance(retuned), /Unmatched tie continuation in measure 2/);
});

test("a staff-scoped octave change leaves other staves and parts at their own pitch", () => {
  const score = importMusicXml(transposedUnison
    .replace("<transpose>", '<staves>2</staves><transpose number="1">')
    .replace("</chromatic></transpose>", "</chromatic><octave-change>-1</octave-change></transpose>")
    .replace('</measure></part>\n  <part id="Bn">',
      '<backup><duration>1</duration></backup><note><pitch><step>C</step><octave>4</octave></pitch>' +
      '<duration>1</duration><voice>1</voice><staff>2</staff></note></measure></part><part id="Bn">'));
  assert.deepEqual(toPerformance(score).notes.map(({ midiPitch }) => midiPitch), [46, 60, 58]);
});

test("ties and ornament hints distinguish instruments within a part", () => {
  const score = importMusicXml(transposedUnison);
  const [primary] = score.parts!;
  const instrument1 = { id: "Cl-I1", name: "Clarinet 1" };
  const instrument2 = { id: "Cl-I2", name: "Clarinet 2" };
  primary.instruments = [instrument1, instrument2];
  const [note] = score.measures[0].events as NoteEvent[];
  const one = { ...note, instrumentId: instrument1.id };
  const two = { ...note, instrumentId: instrument2.id };
  const oneStart = { ...one, tieStart: true, notations: [{ kind: "trill-mark", attributes: {}, text: "" }] };
  const twoStart = { ...two, tieStart: true };
  const oneStop = { ...one, tieStop: true };
  const twoStop = { ...two, tieStop: true };
  const tied = (starts: NoteEvent[], stops: NoteEvent[]) => followFirstMeasure({
    ...score, measures: [{ ...score.measures[0], events: starts }],
  }, { events: stops });

  const simultaneous = toPerformance(tied([oneStart, twoStart], [oneStop, twoStop]));
  assert.deepEqual(simultaneous.notes.map(({ midiPitch, startSeconds, endSeconds }) => [midiPitch, startSeconds, endSeconds]),
    [[58, 0, 1], [58, 0, 1]]);
  const crossing = tied([oneStart], [twoStop]);
  assert.throws(() => toPerformance(crossing), /Unmatched tie continuation/);
  const midiOnly = [{ tick: 3, midiPitch: 59 }];
  assert.deepEqual(describeMidiDifferences(crossing, (tick) => tick, midiOnly).differences[0].ornaments, []);

  primary.instruments = [instrument1];
  const implicit = tied([oneStart], [{ ...oneStop, instrumentId: undefined }]);
  assert.equal(toPerformance(implicit).notes[0].endSeconds, 1);
  assert.deepEqual(describeMidiDifferences(implicit, (tick) => tick, midiOnly).differences[0].ornaments,
    [{ measure: "1", kind: "trill-mark", voice: "1" }]);
});

test("a repeat jump does not reconnect ties belonging to different instruments", () => {
  const score = importMusicXml(transposedUnison);
  const [primary] = score.parts!;
  primary.instruments = [{ id: "Cl-I1", name: "Clarinet 1" }, { id: "Cl-I2", name: "Clarinet 2" }];
  const first = score.measures[0];
  const [note] = first.events as NoteEvent[];
  const one = { ...note, instrumentId: "Cl-I1" };
  const two = { ...note, instrumentId: "Cl-I2" };
  const bar = (number: number, event: NoteEvent, repeat: Partial<MeasureIR> = {}): MeasureIR => ({
    number: String(number), startTick: (number - 1) * first.durationTicks, durationTicks: first.durationTicks, events: [event], ...repeat,
  });
  score.measures = [
    { ...first, events: [{ ...one, tieStart: true }] },
    bar(2, { ...one, tieStop: true }, { repeatStart: true }),
    bar(3, { ...two, tieStart: true }, { repeatEnd: 2 }),
    bar(4, { ...two, tieStop: true }),
  ];
  assert.deepEqual(toPerformance(score).notes.map(({ startSeconds, endSeconds }) => [startSeconds, endSeconds]),
    [[0, 1], [1, 1.5], [1.5, 2], [2, 3]]);
});

test("repeat jumps and slices restore the incoming transposition of each part", () => {
  const score = importMusicXml(transposedUnison);
  const first = score.measures[0];
  score.measures.push(
    { ...first, number: "2", startTick: 2, repeatStart: true, attributeChanges: undefined },
    { ...first, number: "3", startTick: 4, repeatEnd: 2, attributeChanges: [
      { partId: "Cl", offsetTicks: 0, transposes: [{ chromatic: 0 }] },
    ] },
  );
  const sliced = sliceScore(score, [1, 3], "repeat");
  assert.equal(sliced.measures[0].attributeChanges?.[0].partId, "Cl");
  const pitches = (input: ScoreIR, part: string) =>
    toPerformance(input).notes.filter(({ partId }) => partId === part).map(({ midiPitch }) => midiPitch);
  assert.deepEqual(pitches(score, "Cl"), [58, 58, 60, 58, 60]);
  assert.deepEqual(pitches(sliced, "Cl"), [58, 60, 58, 60]);
  assert.deepEqual(pitches(sliced, "Bn"), [58, 58, 58, 58]);
});
