import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { compareSourceAttacks, describeMidiDifferences, verifyCollapsedMidiUnisons } from "../scripts/source-attacks.js";
import { soundingNotes } from "../src/score-ir.js";

test("BWV 1043 Vivace matches the original Mutopia MIDI in all six orchestral parts", () => {
  const movement = movements.find(({ id }) => id === "bwv1043-vivace");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const midi = parseMidi(readCorpusFile(movement.referenceMidi));
  const [control, ...tracks] = midi.tracks;
  assert.equal(midi.header.ticksPerBeat, 384);
  assert.equal(tracks.length, 6);
  const tempo = control.filter((event) => event.type === "setTempo");
  assert.equal(tempo.length, 1);
  assert.equal(tempo[0].deltaTime, 0);
  const secondsPerBeat = tempo[0].microsecondsPerBeat / 1_000_000;
  assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 60 / secondsPerBeat }]);
  assert.equal(score.measures.length, 88);
  assert.ok(score.measures.every(({ durationTicks }) => durationTicks === 4 * score.ticksPerQuarter));
  const performance = performanceForMovement(score, movement);
  assert.equal(performance.durationSeconds, 211.2);
  function midiTick(seconds: number) {
    const raw = seconds * 384 / secondsPerBeat;
    const tick = Math.round(raw);
    assert.ok(Math.abs(raw - tick) < 1e-8, "Playback event must lie on the reference MIDI grid");
    return tick;
  }

  const parts = [
    ["P1", "Solo Violin I", 860],
    ["P2", "Solo Violin II", 850],
    ["P3", "Violin I", 384],
    ["P4", "Violin II", 439],
    ["P5", "Viola", 401],
    ["P6", "Continuo", 557],
  ] as const;
  assert.deepEqual(score.parts?.map(({ id, name }) => [id, name]), parts.map(([id, name]) => [id, name]));
  for (const [index, [id, name, count]] of parts.entries()) {
    let tick = 0;
    const active = new Map<number, number>();
    const midiNotes: [number, number, number][] = [];
    for (const event of tracks[index]) {
      tick += event.deltaTime;
      if (event.type !== "noteOn" && event.type !== "noteOff") continue;
      const { noteNumber } = event;
      if (event.type === "noteOn" && event.velocity > 0) {
        assert.ok(!active.has(noteNumber), `Overlapping MIDI note in ${name}`);
        active.set(noteNumber, tick);
      } else {
        const start = active.get(noteNumber);
        assert.ok(start !== undefined, `Unmatched MIDI release in ${name}`);
        midiNotes.push([start, noteNumber, tick]);
        active.delete(noteNumber);
      }
    }
    assert.equal(active.size, 0, name);
    assert.equal(midiNotes.length, count, name);
    const compareNotes = ([aTick, aPitch]: number[], [bTick, bPitch]: number[]) => aTick - bTick || aPitch - bPitch;
    const scoreNotes = performance.notes.filter(({ partId }) => partId === id).map(({ startSeconds, midiPitch, endSeconds }) =>
      [midiTick(startSeconds), midiPitch, midiTick(endSeconds)]);
    assert.deepEqual(scoreNotes.sort(compareNotes), midiNotes.sort(compareNotes), name);
  }
});

const excerpts = [
  { id: "largo-ma-non-tanto", measures: 50, opening: 2880, writtenCounts: [595, 639, 218, 217, 212, 387],
    ornaments: [[91020, 74], [91080, 73]], firstAttacks: [[0, 77], [960, 76], [1200, 74]] },
  { id: "allegro", measures: 155, opening: 480, writtenCounts: [1424, 1319, 694, 511, 475, 666],
    ornaments: [], firstAttacks: [[240, 74], [360, 73], [480, 74]] },
] as const;

test("BWV 1043 source preparation reproduces both MuseScore score and MIDI excerpts", () => {
  const source = new URL("../../corpus/bwv1043/", import.meta.url);
  const directory = mkdtempSync(join(tmpdir(), "js-bach-bwv1043-"));
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL("prepare-musescore-movements.mjs", source)), directory]);
    for (const { id } of excerpts) {
      for (const file of [`${id}.mxl`, `${id}.reference.mid`]) {
        assert.deepEqual(readFileSync(join(directory, file)), readFileSync(new URL(file, source)), file);
      }
    }
    const allegro = movements.find(({ id }) => id === "bwv1043-allegro");
    assert.ok(allegro);
    assert.throws(() => compareSourceAttacks(readMovementScore(allegro),
      readFileSync(new URL("musescore-3524781.mid", source)), { tickRange: [316320, 537600] }),
    /Unmatched MIDI note-off at tick 18000, pitch 62/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

for (const { id, measures, opening, writtenCounts, ornaments, firstAttacks } of excerpts) {
  test(`BWV 1043 ${id} reconciles all retained attack occurrences by physical track`, () => {
    const movement = movements.find(({ id: key }) => key === `bwv1043-${id}`);
    assert.ok(movement && isTier1Movement(movement));
    const score = readMovementScore(movement);
    const reference = readCorpusFile(movement.referenceMidi);
    const comparison = compareSourceAttacks(score, reference);
    verifyCollapsedMidiUnisons(comparison, []);
    assert.deepEqual(comparison.scoreOnly, []);
    assert.deepEqual(comparison.midiOnly.map(({ tick, midiPitch }) => [tick, midiPitch]), ornaments);
    assert.ok(describeMidiDifferences(score, comparison.toMidiTick, comparison.midiOnly).differences.every(({ ornaments }) =>
      ornaments.some(({ kind, measure }) => kind === "inverted-mordent" && measure === "32")));
    assert.equal(comparison.reference.redundantNoteOffs.length, 0);
    assert.equal(comparison.performedScore, score, "The independent print and exports perform each measure once");
    assert.equal(score.measures.length, measures);
    assert.equal(comparison.toMidiTick(score.measures[0].durationTicks), opening);
    assert.equal(score.measures[0].number, "1");
    assert.equal(score.measures.at(-1)?.number, String(measures));

    const midi = parseMidi(reference);
    assert.equal(midi.header.ticksPerBeat, 480);
    assert.equal(midi.tracks.length, 6);
    const parts = score.parts;
    assert.ok(parts);
    assert.deepEqual(parts.map(({ id, name }) => [id, name]), [
      ["P1", "Solo Violin I"], ["P2", "Solo Violin II"], ["P3", "Violin I"], ["P4", "Violin II"],
      ["P5", "Viola"], ["P6", "Continuo"],
    ]);
    const written = [...soundingNotes(score)].filter(({ note }) => !note.tieStop && !note.grace);
    const order = ([tickA, pitchA]: readonly number[], [tickB, pitchB]: readonly number[]) => tickA - tickB || pitchA - pitchB;
    for (const [index, { id: partId }] of parts.entries()) {
      const attacks = written.filter(({ note }) => note.partId === partId)
        .map(({ measure, note, pitch }) => [comparison.toMidiTick(measure.startTick + note.offsetTicks), pitch]);
      assert.equal(attacks.length, writtenCounts[index], partId);
      if (partId === (id === "largo-ma-non-tanto" ? "P2" : "P1")) {
        assert.deepEqual(attacks.slice(0, firstAttacks.length), firstAttacks, "BGA opening anchor");
      }
      const extras = partId === "P2" ? ornaments : [];
      let tick = 0;
      const native = midi.tracks[index].flatMap((event) => {
        tick += event.deltaTime;
        return event.type === "noteOn" && event.velocity > 0 ? [[tick, event.noteNumber]] : [];
      });
      assert.deepEqual(native.sort(order), [...attacks, ...extras].sort(order), partId);
    }
  });
}
