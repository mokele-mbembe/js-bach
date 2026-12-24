import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMidi, writeMidi } from "midi-file";
import { conversionFiles, isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { compareSourceAttacks, describeMidiDifferences, sharedAttackCountDifferences } from "../scripts/source-attacks.js";
import { orderMidiHolds, projectWrittenMidiHolds, readStrictMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { soundingNotes } from "../src/score-ir.js";

function prelude(bwv: number) {
  const movement = movements.find(({ id }) => id === `bwv${bwv}-prelude`);
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const bytes = readCorpusFile(movement.referenceMidi);
  return { movement, score, bytes, comparison: compareSourceAttacks(score, bytes, movement.referenceMidi) };
}

// Studio quantizes offsets and lengths separately in thousandths of the dotted
// quarter. The final principal lasts three units in the m. 4 PrallDown.
function studio935([on, pitch, off]: MidiHold): MidiHold[] {
  if (pitch === 69 && [2160, 19440].includes(on)) {
    assert.equal(off - on, 720);
    const q = (ticks: number) => Math.floor(Math.floor(ticks * 1000 / 720) * 720 / 1000);
    return [70, 69, 70, 69, 70, 69, 70, 69, 67, 69].map((key, i) => {
      const start = on + q(60 * i);
      return [start, key, start + q(i === 9 ? 180 : 60) - 1];
    });
  }
  if (pitch === 64 && [16080, 33360].includes(on)) {
    assert.equal(off - on, 480);
    return Array.from({ length: 8 }, (_, i) => [on + 60 * i, 64 + i % 2, on + 60 * (i + 1) - 1]);
  }
  return [[on, pitch, off - 1]];
}

for (const { bwv, project, fifths, beats, beatType, tempo, split, ties, upper, nativeUpper } of [
  { bwv: 935, project: 5737548, fifths: -1, beats: 3, beatType: 8, tempo: 82.5, split: 24, ties: 4, upper: 450, nativeUpper: 482 },
  { bwv: 936, project: 5737550, fifths: 2, beats: 2, beatType: 4, tempo: 80, split: 20, ties: 32, upper: 544, nativeUpper: 544 },
]) {
  test(`BWV ${bwv} preserves the two reprises and accounts for every Studio interval on its original track`, () => {
    const { movement, score, bytes, comparison } = prelude(bwv);
    const { conversion } = movement.score;
    assert.ok(conversion?.inputFormat === "musescore");
    assert.match(conversion.tool.version, /^4\.7\.8\b/);
    const [original, job] = conversionFiles(movement.score.url, conversion);
    assert.equal(original.file, `studio-${project}.mscz`);
    readCorpusFile(original);
    assert.deepEqual(JSON.parse(readCorpusFile(job).toString()), [
      { in: original.file, out: [movement.score.file, movement.referenceMidi.file] },
    ]);
    for (const asset of [movement.score, movement.referenceMidi]) assert.equal(asset.license, "CC0 1.0");
    assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: tempo }]);
    assert.deepEqual(score.measures[0].attributeChanges, [{
      offsetTicks: 0, staves: 2, keys: [{ fifths }], meters: [{ groups: [{ beats: [beats], beatType }] }],
      clefs: [{ staff: 1, sign: "G", line: 2 }, { staff: 2, sign: "F", line: 4 }],
    }]);
    assert.deepEqual(score.measures.at(-1)?.barlineFermatas?.map(f => f.mark.attributes.type), ["upright", "inverted"]);
    const notes = [...soundingNotes(score)];
    assert.equal(notes.filter(n => n.note.tieStart).length, ties);
    assert.equal(notes.filter(n => n.note.tieStop).length, ties);
    const bars = Array.from({ length: 48 }, (_, i) => String(i + 1));
    const a = bars.slice(0, split), b = bars.slice(split);
    assert.deepEqual(comparison.performedScore.measures.map(m => m.number), [...a, ...a, ...b, ...b]);
    assert.equal(sharedAttackCountDifferences(comparison).size, 0);

    // Both tracks use the same MIDI channel. Keep them separate even when
    // voice 1 crosses to the lower staff in BWV 936.
    const { header, tracks } = parseMidi(bytes);
    assert.deepEqual(header, { format: 1, numTracks: 2, ticksPerBeat: 480 });
    const written = projectWrittenMidiHolds(comparison.performedScore, 480);
    const played = performanceForMovement(score, movement).notes;
    assert.equal(played.length, upper + 404);
    for (const [track, events] of tracks.entries()) {
      const voices = track === 0 ? ["1", "2"] : ["5", "6"];
      const channel = track === 0 ? "upper" : "lower";
      const principals = written.filter(n => voices.includes(n.voice));
      assert.equal(principals.length, track === 0 ? upper : 404);
      assert.deepEqual(played.filter(n => n.voiceId === channel), played.filter(n => voices.includes(n.voice)));
      const expected = principals.flatMap(({ interval: [start, pitch, end] }): MidiHold[] =>
        bwv === 935 && track === 0 ? studio935([start, pitch, end]) : [[start, pitch, end - 1]]);
      assert.equal(expected.length, track === 0 ? nativeUpper : 404);
      const single = Uint8Array.from(writeMidi({ header: { ...header, numTracks: 1 }, tracks: [events] }));
      const { reference } = compareSourceAttacks(score, single);
      assert.deepEqual(new Set(reference.attackStreams.values()), new Set(["0:0:1"]));
      assert.equal(reference.end, 96 * 480 * beats * 4 / beatType);
      assert.deepEqual(readStrictMidiHolds(reference), expected.sort(orderMidiHolds));
    }
  });
}

test("BWV 936 keeps the G-natural, F-sharp, E and F-sharp in the descending upper line across mm. 9–10", () => {
  const { score } = prelude(936);
  const crossing = [...soundingNotes(score)].filter(({ note }) => note.staff === 2 && note.voice === "1");
  assert.deepEqual(crossing.map(({ measure, note, pitch }) => [measure.number, note.offsetTicks, pitch, note.durationTicks]), [
    ["9", 5, 55, 1], ["9", 6, 54, 1], ["9", 7, 52, 1], ["10", 0, 54, 2],
  ]);
});

test("BWV 935 keeps the marked A4 and E4 and limits the descending neighbour to a complete PrallDown", () => {
  const { score, comparison, movement } = prelude(935);
  const marks = [...soundingNotes(score)].flatMap(({ measure, note, pitch }) =>
    note.notations.map(mark => [measure.number, note.offsetTicks, pitch, mark.kind, mark.attributes]));
  assert.deepEqual(marks, [
    ["4", 0, 69, "inverted-mordent", { long: "yes", departure: "below" }], ["23", 4, 64, "trill-mark", {}],
  ]);
  assert.deepEqual(movement.expected.shiftedMidiAttacks, [
    { scoreTick: 36, midiTick: 2219, midiPitch: 69 }, { scoreTick: 324, midiTick: 19499, midiPitch: 69 },
  ]);
  const { performedScore, toMidiTick, midiOnly } = comparison;
  const run = midiOnly.filter(a => a.tick >= 2160 && a.tick < 2880);
  const matches = (pitches: number[]) => describeMidiDifferences(performedScore, toMidiTick,
    pitches.map((midiPitch, i) => ({ tick: run[i].tick, midiPitch }))).differences[8].ornamentAnchors;
  const pitches = run.map(a => a.midiPitch);
  assert.deepEqual(matches(pitches), [{ tick: 2160, midiPitch: 69 }]);
  assert.deepEqual(matches(pitches.slice(0, -1)), []);
  assert.deepEqual(matches([...pitches.slice(0, -1), 70]), []);
  assert.deepEqual(matches([...pitches.slice(0, -2), 66, 69]), []);
  const sign = performedScore.measures[3].events.flatMap(e => e.notations)[0];
  sign.attributes.departure = "above";
  assert.deepEqual(matches(pitches), []);
});
