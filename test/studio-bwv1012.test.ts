import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { DOMParser } from "@xmldom/xmldom";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { compareSourceAttacks } from "../scripts/source-attacks.js";
import { compareMidiHolds } from "../scripts/strict-midi-holds.js";
import { importMxl, readMxlMusicXml } from "../src/import-mxl.js";
import { soundingNotes } from "../src/score-ir.js";
import { planScoreVisits } from "../src/score-repeats.js";

const directory = new URL("../../corpus/bwv1012/", import.meta.url);
const inputs = [
  { id: "prelude", slots: [0, 104], ticks: [0, 299_520], attacks: 1_349 },
  { id: "courante", slots: [126, 200], ticks: [376_440, 583_800], attacks: 1_278 },
] as const;

function entry(id: string) {
  const movement = movements.find((item) => item.id === "bwv1012-" + id);
  assert.ok(movement && isTier1Movement(movement));
  return movement;
}

function timeline(bytes: Uint8Array) {
  const { header, tracks } = parseMidi(bytes);
  assert.deepEqual(header, { format: 1, numTracks: 1, ticksPerBeat: 480 });
  let tick = 0;
  return tracks[0].map(({ deltaTime, ...event }) => ({ tick: tick += deltaTime, event }));
}

test("BWV 1012 Studio preparations reproduce the archived scores and references byte for byte", () => {
  const output = mkdtempSync(join(tmpdir(), "js-bach-bwv1012-"));
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL("prepare-movements.mjs", directory)), output]);
    for (const { id } of inputs) {
      const { score, referenceMidi } = entry(id);
      for (const asset of [score, referenceMidi]) {
        assert.deepEqual(readFileSync(join(output, asset.file)), readCorpusFile(asset), asset.file);
      }
    }
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});

for (const { id, slots, ticks: [start, end], attacks } of inputs) {
  test(`BWV 1012 ${id} preserves every source note and controller event and matches every interval`, () => {
    const movement = entry(id);
    const score = readMovementScore(movement);
    const original = importMxl(readFileSync(new URL("studio-5073039.mxl", directory)));
    const bars = original.measures.slice(...slots);
    assert.deepEqual(score.measures.map((bar) => bar.events), bars.map((bar) => bar.events));
    const track = timeline(readFileSync(new URL("studio-5073039.mid", directory)));
    const bytes = readCorpusFile(movement.referenceMidi);
    const setup = start === 0 ? [] : track.filter(({ tick, event }) => tick === 0 &&
      (event.type === "trackName" || event.type === "portPrefix" || event.type === "programChange" ||
        (event.type === "controller" && event.controllerType !== 2)));
    const nativeEvents = track.filter(({ tick }) => start <= tick && tick < end)
      .map(({ tick, event }) => ({ tick: tick - start, event }));
    assert.deepEqual(timeline(bytes), [...setup, ...nativeEvents,
      { tick: end - start, event: { meta: true, type: "endOfTrack" } }]);
    const comparison = compareSourceAttacks(score, bytes, movement.referenceMidi);
    assert.deepEqual(comparison.scoreAttackCounts, comparison.reference.attackCounts);
    const { native, written } = compareMidiHolds(comparison);
    assert.equal(written.length, attacks);
    assert.deepEqual(native, written.map(([on, pitch, release]) => [on, pitch, release - 1]));
  });
}

test("BWV 1012 Prelude keeps both C clefs, the nine parenthesized dynamics and the final fermata", () => {
  const movement = entry("prelude");
  const score = readMovementScore(movement);
  const xml = new DOMParser().parseFromString(readMxlMusicXml(readCorpusFile(movement.score)), "application/xml");
  const marks = Array.from(xml.getElementsByTagName("measure")).flatMap((bar) =>
    Array.from(bar.getElementsByTagName("dynamics")).filter((d) => d.children.length === 3).map((d) => {
      const [left, mark, right] = Array.from(d.children);
      assert.deepEqual([left.localName, left.textContent, right.localName, right.textContent],
        ["other-dynamics", "(", "other-dynamics", ")"]);
      return [bar.getAttribute("number"), mark.localName];
    }));
  assert.deepEqual(marks, [["1", "f"], ["13", "p"], ["14", "f"], ["15", "p"], ["16", "f"],
    ["53", "p"], ["54", "f"], ["55", "p"], ["56", "f"]]);
  assert.equal(score.ticksPerQuarter, 96);
  assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 150 }]);
  assert.deepEqual(score.measures[0].attributeChanges, [{ offsetTicks: 0, keys: [{ fifths: 2 }],
    meters: [{ groups: [{ beats: [12], beatType: 8 }] }], clefs: [{ sign: "F", line: 4 }] }]);
  assert.deepEqual(score.measures[8].attributeChanges, [{ offsetTicks: 432, clefs: [{ sign: "C", line: 3 }] }]);
  assert.deepEqual(score.measures[70].attributeChanges, [{ offsetTicks: 0, clefs: [{ sign: "C", line: 1 }] }]);
  const notes = [...soundingNotes(score)];
  assert.deepEqual(notes.filter(({ measure, note }) => measure.number === "9" && note.offsetTicks >= 432)
    .map(({ pitch }) => pitch), [64, 66, 68]);
  assert.deepEqual(notes.filter(({ measure, pitch }) => measure.number === "73" && pitch === 79)
    .map(({ note }) => note.offsetTicks), [96, 336, 480]);
  const last = notes.at(-1)!;
  assert.deepEqual([last.pitch, last.note.durationTicks, last.note.notations[0].kind], [62, 144, "fermata"]);
  assert.deepEqual(timeline(readCorpusFile(movement.referenceMidi)).flatMap(({ tick, event }) =>
    event.type === "setTempo" ? [[tick, event.microsecondsPerBeat]] : []), [[0, 400000], [298800, 800000], [299519, 400000]]);
  const suite = timeline(readFileSync(new URL("studio-5073039.mid", directory)));
  assert.deepEqual(suite.filter(({ tick }) => 299_520 <= tick && tick < 299_640),
    [{ tick: 299_520, event: { meta: true, type: "setTempo", microsecondsPerBeat: 12_000_000 } }]);
});

test("BWV 1012 Courante visits each pickup twice, outside the preceding five-eighth close", () => {
  const movement = entry("courante");
  const score = readMovementScore(movement);
  assert.equal(score.ticksPerQuarter, 96);
  assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 100 }]);
  assert.deepEqual(score.measures[0].attributeChanges, [{ offsetTicks: 0, keys: [{ fifths: 2 }],
    meters: [{ groups: [{ beats: [3], beatType: 4 }] }], clefs: [{ sign: "F", line: 4 }] }]);
  const first = Array.from({ length: 29 }, (_, i) => String(i));
  const second = ["X1", ...Array.from({ length: 44 }, (_, i) => String(i + 29))];
  assert.deepEqual(planScoreVisits(score.measures).map(({ measureIndex }) => score.measures[measureIndex].number),
    [...first, ...first, ...second, ...second]);
  const { performedScore, toMidiTick } = compareSourceAttacks(score, readCorpusFile(movement.referenceMidi), movement.referenceMidi);
  assert.deepEqual([...soundingNotes(performedScore)].filter(({ measure }) => ["0", "X1"].includes(measure.number))
    .map(({ measure, note, pitch }) => [376_440 + toMidiTick(measure.startTick + note.offsetTicks), pitch, toMidiTick(note.durationTicks)]),
    [[376_440, 62, 240], [416_760, 62, 240], [457_080, 69, 240], [520_440, 69, 240]]);
  for (const [index, pitch] of [[28, 45], [73, 38]]) {
    const bar = score.measures[index];
    assert.equal(bar.durationTicks, 240);
    assert.deepEqual(bar.events.map((event) => [event.kind, event.durationTicks]), [["note", 192], ["rest", 48]]);
    assert.deepEqual([...soundingNotes(score)].filter(({ measure }) => measure === bar).map((n) => n.pitch), [pitch]);
  }
});
