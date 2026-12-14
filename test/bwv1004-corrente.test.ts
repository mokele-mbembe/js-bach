import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { compareSourceAttacks } from "../scripts/source-attacks.js";
import { orderMidiHolds, projectWrittenMidiHolds, readStrictMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { soundingNotes } from "../src/score-ir.js";

function corrente() {
  const movement = movements.find(({ id }) => id === "bwv1004-corrente");
  assert.ok(movement && isTier1Movement(movement));
  return movement;
}

test("BWV 1004 Corrente retains both pickups and reconciles each native interval including the m. 44 trill", () => {
  const movement = corrente();
  const score = readMovementScore(movement);
  const { performedScore, reference, scoreOnly, midiOnly, toMidiTick } =
    compareSourceAttacks(score, readCorpusFile(movement.referenceMidi), movement.referenceMidi);
  assert.equal(score.ticksPerQuarter, 24);
  assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 120 }]);
  assert.deepEqual(score.measures[0].attributeChanges?.flatMap(({ meters }) => meters ?? []),
    [{ groups: [{ beats: [3], beatType: 4 }] }]);
  const first = Array.from({ length: 25 }, (_, i) => String(i));
  const second = ["X1", ...Array.from({ length: 30 }, (_, i) => String(25 + i))];
  assert.deepEqual(score.measures.map((m) => m.number), [...first, ...second]);
  assert.deepEqual(performedScore.measures.map((m) => m.number), [...first, ...first, ...second, ...second]);
  const notes = [...soundingNotes(score)];
  const opening = (bar: string) => notes.filter(({ measure, note }) => measure.number === bar && note.offsetTicks === 0)
    .map(({ pitch, note }) => [pitch, note.durationTicks]).sort(([a], [b]) => a - b);
  assert.deepEqual(opening("0"), [[69, 6]]);
  assert.deepEqual(opening("1"), [[62, 24], [65, 24], [69, 24]]);
  assert.deepEqual(opening("X1"), [[76, 6]]);
  assert.deepEqual(opening("25"), [[69, 24], [73, 24], [76, 24]]);
  assert.deepEqual(notes.filter(({ measure, note }) => measure.number === "20" && note.offsetTicks >= 48)
    .map(({ note, pitch }) => [note.offsetTicks, pitch, note.durationTicks]), [[48, 83, 8], [56, 80, 8], [64, 81, 8]]);

  const marks = [...soundingNotes(performedScore)].filter(({ note }) =>
    note.notations.some(({ kind }) => kind === "trill-mark"));
  assert.deepEqual(marks.map(({ measure, note, pitch }) =>
    [measure.number, toMidiTick(measure.startTick), note.offsetTicks, pitch, note.durationTicks]),
    [["44", 96_600, 0, 73, 24], ["44", 139_800, 0, 73, 24]]);
  assert.deepEqual(scoreOnly, []);
  assert.equal(midiOnly.length, 14);
  assert.equal(reference.end, 155_520);
  const written = projectWrittenMidiHolds(performedScore, 480);
  assert.equal(written.length, 858);
  const expected = written.flatMap(({ interval: [start, pitch, end] }): MidiHold[] => {
    if ((start === 96_600 || start === 139_800) && pitch === 73) {
      assert.equal(end - start, 480);
      return Array.from({ length: 8 }, (_, i) => [start + i * 60, pitch + i % 2, start + i * 60 + 59]);
    }
    return [[start, pitch, end - 1]];
  }).sort(orderMidiHolds);
  assert.equal(expected.length, 872);
  assert.deepEqual(expected.slice(-2), [[154_040, 61, 154_199], [154_200, 62, 155_519]]);
  assert.deepEqual(readStrictMidiHolds(reference), expected);
});

test("BWV 1004 Corrente excludes only a tempo pause before the second pass of the E5 pickup", () => {
  function events(bytes: Uint8Array) {
    const { header, tracks } = parseMidi(bytes);
    assert.deepEqual(header, { format: 1, numTracks: 1, ticksPerBeat: 480 });
    let tick = 0;
    return tracks[0].map(({ deltaTime, ...event }) => ({ tick: tick += deltaTime, event }));
  }
  const reference = corrente().referenceMidi;
  const raw = events(readFileSync(new URL("musemeister-partita.mid", reference.url)));
  const actual = events(readCorpusFile(reference));
  const from = 123_120, to = 280_080, pause = 235_440, resume = 236_880;
  assert.deepEqual(raw.filter(({ tick }) => pause <= tick && tick < resume), [
    { tick: pause, event: { type: "setTempo", meta: true, microsecondsPerBeat: 1_000_000 } },
  ]);
  const expected = raw.filter(({ tick }) => from <= tick && tick < to && (tick < pause || tick >= resume))
    .map(({ tick, event }) => ({ tick: tick - from - (tick >= resume ? resume - pause : 0), event }));
  const setup = actual.slice(0, 5);
  assert.deepEqual(setup.map(({ event }) => event.type),
    ["trackName", "programChange", "portPrefix", "programChange", "programChange"]);
  for (const message of setup) {
    assert.equal(message.tick, 0);
    assert.ok(raw.some((candidate) => isDeepStrictEqual(candidate, message)));
  }
  assert.deepEqual(actual.slice(5, -1), expected);
  assert.deepEqual(actual.at(-1), { tick: 155_520, event: { meta: true, type: "endOfTrack" } });
  assert.deepEqual(actual.flatMap(({ tick, event }) => event.type === "setTempo" ? [[tick, event.microsecondsPerBeat]] : []),
    [[0, 500_000], [112_320, 1_200_000]]);
});
