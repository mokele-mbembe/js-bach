import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { compareSourceAttacks } from "../scripts/source-attacks.js";
import { orderMidiHolds, projectWrittenMidiHolds, readStrictMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { soundingNotes } from "../src/score-ir.js";

const source = new URL("../../corpus/bwv1010/", import.meta.url);

function sarabande() {
  const movement = movements.find(({ id }) => id === "bwv1010-sarabande");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const bytes = readCorpusFile(movement.referenceMidi);
  return { movement, score, bytes };
}

test("BWV 1010 Sarabande reproduces both excerpts from the locked OpenScore project and Studio exports", () => {
  const dir = mkdtempSync(join(tmpdir(), "js-bach-1010-sarabande-"));
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL("prepare-sarabande.mjs", source)), dir]);
    const { movement } = sarabande();
    for (const asset of [movement.score, movement.referenceMidi]) {
      assert.deepEqual(readFileSync(join(dir, asset.file)), readCorpusFile(asset));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("BWV 1010 Sarabande preserves the two reprises, BGA tie, dotted bass and both native trill settings", () => {
  const { movement, score, bytes } = sarabande();
  const { performedScore, reference, scoreOnly, midiOnly, toMidiTick } =
    compareSourceAttacks(score, bytes, movement.referenceMidi);
  assert.equal(score.ticksPerQuarter, 12);
  assert.deepEqual(score.measures[0].attributeChanges, [{ offsetTicks: 0, keys: [{ fifths: -3 }],
    meters: [{ groups: [{ beats: [3], beatType: 4 }] }], clefs: [{ sign: "F", line: 4 }] }]);
  assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 56 }]);
  const first = Array.from({ length: 12 }, (_, i) => String(i + 1));
  const second = Array.from({ length: 20 }, (_, i) => String(i + 13));
  assert.deepEqual(performedScore.measures.map((m) => m.number), [...first, ...first, ...second, ...second]);
  const notes = [...soundingNotes(score)];
  assert.deepEqual(notes.filter(({ measure, pitch }) =>
    (measure.number === "5" && pitch === 56) || (measure.number === "6" && [56, 39].includes(pitch)))
    .map(({ measure, pitch, note }) =>
      [measure.number, pitch, note.offsetTicks, note.durationTicks, note.tieStart, note.tieStop]), [
    ["5", 56, 24, 12, true, false], ["6", 56, 0, 9, false, true], ["6", 39, 0, 9, false, false],
  ]);
  const trills = [...soundingNotes(performedScore)].filter(({ note }) =>
    note.notations.some(({ kind }) => kind === "trill-mark"));
  assert.deepEqual(trills.map(({ measure, note, pitch }) => [measure.number, pitch,
    toMidiTick(measure.startTick + note.offsetTicks), toMidiTick(note.durationTicks)]), [
    ["12", 46, 15_840, 1440], ["12", 46, 33_120, 1440],
    ["19", 62, 43_680, 720], ["19", 62, 72_480, 720],
  ]);
  assert.deepEqual(scoreOnly, []);
  assert.equal(midiOnly.length, 46);
  assert.equal(performanceForMovement(score, movement).notes.length, 400);
  const written = projectWrittenMidiHolds(performedScore, 480);
  assert.equal(written.length, 400);
  const expected = written.flatMap(({ interval: [start, pitch, end] }): MidiHold[] => {
    // MuseScore disables the m. 12 trill. At m. 19 it divides the dotted
    // quarter into 24 alternations, quantizing offsets and lengths separately
    // to thousandths of the nominal duration before converting back to ticks.
    if (![43_680, 72_480].includes(start) || pitch !== 62) return [[start, pitch, end - 1]];
    const length = end - start;
    const quantize = (ticks: number) => Math.floor(Math.floor(ticks * 1000 / length) * length / 1000);
    const unit = length / 24;
    return Array.from({ length: 24 }, (_, i) => {
      const on = start + quantize(unit * i);
      return [on, pitch + i % 2, on + quantize(unit) - 1];
    });
  }).sort(orderMidiHolds);
  assert.equal(expected.length, 446);
  assert.deepEqual(readStrictMidiHolds(reference), expected);
});

test("BWV 1010 Studio excerpt retains every event in the closed Sarabande window and rejects split notes", async () => {
  const { bytes } = sarabande();
  const original = readFileSync(new URL("studio-5073025.mid", source));
  const from = 512_880, to = 605_040;
  const events = (data: Uint8Array) => {
    let tick = 0;
    const { header, tracks } = parseMidi(data);
    assert.deepEqual(header, { format: 1, numTracks: 1, ticksPerBeat: 480 });
    return tracks[0].map(({ deltaTime, ...e }) => ({ tick: tick += deltaTime, e }));
  };
  const raw = events(original);
  const setup = raw.filter(({ tick, e }) => tick === 0 && (e.type === "programChange" || e.type === "trackName" ||
    e.type === "portPrefix" || (e.type === "controller" && e.controllerType !== 2)));
  const body = raw.filter(({ tick }) => from <= tick && tick < to).map(({ tick, e }) => ({ tick: tick - from, e }));
  assert.deepEqual(events(bytes), [...setup, ...body, { tick: to - from, e: { type: "endOfTrack", meta: true } }]);
  const { prepareMidi } = await import(new URL("../../scripts/prepare-studio.mjs", import.meta.url).href);
  // The two unpaired A3 releases before the cut still fail in a window that includes them.
  assert.throws(() => prepareMidi(original, 0, to, 446), /Invalid release of 1:57 at 115560/);
  assert.throws(() => prepareMidi(original, from + 1, to, 444), /Invalid release/);
  assert.throws(() => prepareMidi(original, from, to - 1, 446), /note crosses the end/);
});
