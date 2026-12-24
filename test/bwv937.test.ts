import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseMidi, writeMidi } from "midi-file";
import { conversionFiles, isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { compareSourceAttacks, sharedAttackCountDifferences } from "../scripts/source-attacks.js";
import { orderMidiHolds, projectWrittenMidiHolds, readStrictMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { importMxl } from "../src/import-mxl.js";

function prelude() {
  const movement = movements.find(({ id }) => id === "bwv937-prelude");
  assert.ok(movement && isTier1Movement(movement) && movement.score.conversion);
  const files = conversionFiles(movement.score.url, movement.score.conversion);
  const source = (file: string) => {
    const asset = files.find(f => f.file === file);
    assert.ok(asset, file);
    return readCorpusFile(asset);
  };
  return { movement, source, score: readMovementScore(movement), bytes: readCorpusFile(movement.referenceMidi) };
}

test("BWV 937 regenerates the routed project and changes only the mordent start in the two-staff score", () => {
  const { movement, source, score } = prelude();
  const directory = mkdtempSync(join(tmpdir(), "bwv937-"));
  try {
    const recipe = new URL("prepare-prelude.mjs", movement.score.url);
    execFileSync(process.execPath, [fileURLToPath(recipe), directory]);
    assert.deepEqual(readFileSync(join(directory, "routed-5737552.mscz")), source("routed-5737552.mscz"));
    assert.deepEqual(readFileSync(join(directory, "prelude.mxl")), readCorpusFile(movement.score));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
  const original = importMxl(source("studio-5737552.mxl"));
  const marks = original.measures[9].events.flatMap(e => e.notations.filter(n => n.kind === "inverted-mordent"));
  assert.equal(marks.length, 1);
  assert.deepEqual(marks[0].attributes, {});
  marks[0].attributes["start-note"] = "main";
  assert.deepEqual(score, original);
});

// Compare musical events across the two exports independently of track assignment.
type NoteEvent = [tick: number, pitch: number, attackVelocity: number];
const orderEvents = (a: NoteEvent, b: NoteEvent) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

function events(bytes: Uint8Array) {
  return parseMidi(bytes).tracks.flatMap(track => {
    let tick = 0;
    return track.flatMap((event): NoteEvent[] => {
      tick += event.deltaTime;
      if (event.type !== "noteOn" && event.type !== "noteOff") return [];
      return [[tick, event.noteNumber, event.type === "noteOn" ? event.velocity : 0]];
    });
  }).sort(orderEvents);
}

test("BWV 937 preserves every attack and velocity and changes exactly four releases across the two passes", () => {
  const { bytes, source } = prelude();
  const original = events(source("original-5737552.mid"));
  const routed = events(bytes);
  assert.equal(original.length, 2 * 958);
  // Compare multisets. A later release can move past other voices' attacks.
  for (const [start, pitch, oldLength] of [[1920, 64, 120], [21_120, 64, 120], [55_200, 76, 0], [74_400, 76, 0]]) {
    const oldOff = original.findIndex(([tick, key, velocity]) => tick === start + oldLength && key === pitch && !velocity);
    assert.notEqual(oldOff, -1);
    original[oldOff] = [start + 239, pitch, 0];
  }
  assert.deepEqual(routed, original.sort(orderEvents));
});

function studioIntervals([on, pitch, end]: MidiHold): MidiHold[] {
  if (on === 18_000 || on === 37_200) {
    // The short upper mordent begins on C-sharp. Studio rounds the
    // three offsets and lengths separately on its 480 PPQ grid.
    assert.deepEqual([pitch, end - on], [73, 120]);
    return [[on, 73, on + 38], [on + 39, 75, on + 77], [on + 79, 73, on + 117]];
  }
  if (on === 54_960 || on === 74_160) {
    assert.deepEqual([pitch, end - on], [75, 240]);
    return [76, 75, 73, 75].map((key, i) => [on + 60 * i, key, on + 60 * i + 59]);
  }
  return [[on, pitch, end - 1]];
}

test("BWV 937 accounts for all 958 native intervals by voice through both reprises", () => {
  const { movement, score, bytes } = prelude();
  const comparison = compareSourceAttacks(score, bytes, movement.referenceMidi);
  const bars = Array.from({ length: 20 }, (_, i) => String(i + 1));
  const a = bars.slice(0, 10), b = bars.slice(10);
  assert.deepEqual(comparison.performedScore.measures.map(m => m.number), [...a, ...a, ...b, ...b]);
  assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 96 }]);
  assert.equal(sharedAttackCountDifferences(comparison).size, 0);
  const written = projectWrittenMidiHolds(comparison.performedScore, 480);
  const { header, tracks } = parseMidi(bytes);
  assert.deepEqual(header, { format: 1, numTracks: 3, ticksPerBeat: 480 });
  const decoded = decodeScoreIR(encodeScoreIR(score));
  const decorated = performanceForMovement(decoded, movement, { ornaments: true });
  for (const [track, voice] of ["1", "2", "5"].entries()) {
    const notes = written.filter(n => n.voice === voice);
    assert.equal(notes.length, [432, 20, 496][track]);
    const expected = notes.flatMap(({ interval: [on, key, end] }): MidiHold[] =>
      voice === "1" ? studioIntervals([on, key, end]) : [[on, key, end - 1]]);
    const single = writeMidi({ header: { ...header, numTracks: 1 }, tracks: [tracks[track]] });
    const { reference } = compareSourceAttacks(score, Uint8Array.from(single));
    assert.deepEqual(new Set(reference.attackStreams.values()), new Set([`0:0:${track + 1}`]));
    assert.equal(reference.end, 76_800);
    assert.equal(expected.length, [442, 20, 496][track]);
    assert.deepEqual(readStrictMidiHolds(reference), expected.sort(orderMidiHolds));
    const played = decorated.notes.filter(n => n.voice === voice);
    assert.ok(played.every(n => n.voiceId === (voice === "5" ? "lower" : "upper")));
    assert.deepEqual(played.map(n => n.midiPitch), expected.map(([, pitch]) => pitch));
  }
  for (const ornaments of [false, true]) {
    const performance = performanceForMovement(decoded, movement, { ornaments });
    assert.equal(performance.durationSeconds, 100);
    assert.equal(performance.notes.length, ornaments ? 958 : 948);
    const holds = (pitch: number, tick: number) => performance.notes
      .filter(n => n.midiPitch === pitch && n.startSeconds === tick / 768)
      .map(n => [n.voice, (n.endSeconds - n.startSeconds) * 768]);
    for (const start of [1920, 21_120]) {
      assert.deepEqual(holds(64, start), [["1", 240]]);
      assert.deepEqual(holds(64, start + 120), [["5", 120]]);
    }
    for (const start of [55_200, 74_400]) assert.deepEqual(holds(76, start), [["1", 960], ["2", 240]]);
  }
});
