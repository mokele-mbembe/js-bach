import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { conversionFiles, movements, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { importMxl } from "../src/import-mxl.js";
import { toPerformance } from "../src/performance.js";
import { midiPitch, type ScoreIR } from "../src/score-ir.js";

function prelude(bwv: number) {
  const movement = movements.find(m => m.id === `bwv${bwv}-prelude`);
  assert.ok(movement?.score.conversion);
  const files = conversionFiles(movement.score.url, movement.score.conversion);
  const source = (file: string) => {
    const entry = files.find(f => f.file === file);
    assert.ok(entry, file);
    return readCorpusFile(entry);
  };
  return { movement, source, recipe: new URL(movement.score.conversion.recipe.file, movement.score.url) };
}

test("BWV 938 Studio exports differ only in the placement of bar 3's sharp", () => {
  const { source } = prelude(938);
  const original = importMxl(source("original-5737553.mxl"));
  const corrected = importMxl(source("studio-5737553.mxl"));
  const notes = original.measures[2].events.filter(e => e.staff === 2 && e.offsetTicks === 0);
  assert.equal(notes.length, 2);
  for (const [i, note] of notes.entries()) {
    assert.ok(note.kind === "note");
    assert.equal(note.voice, i ? "6" : "5");
    assert.deepEqual(note.pitch, { step: i ? "A" : "B", alter: 1 - i, octave: 3 });
    note.pitch.alter = i;
  }
  assert.deepEqual(corrected, original);
});

// Measure, offset in score ticks, voice and pitch. BWV 933 and 934 also
// have sounding notes using the same voice labels in other measures.
for (const [bwv, project, cues] of [
  [933, 4794827, [[9, 0, "3", 66]]],
  [934, 5737547, [[32, 2, "2", 69]]],
  [938, 5737553, [
    [1, 0, "6", 51], [3, 0, "6", 58], [20, 0, "2", 70], [21, 0, "2", 70], [22, 0, "6", 58],
    [24, 0, "6", 51], [33, 0, "2", 68], [49, 0, "2", 75], [50, 0, "2", 75],
  ]],
] as const) {
  test(`BWV ${bwv} replays the locked recipe and retains every sounding note`, () => {
    const { movement, source, recipe } = prelude(bwv);
    const prepared = readCorpusFile(movement.score);
    const output = mkdtempSync(join(tmpdir(), "js-bach-little-prelude-"));
    try {
      execFileSync(process.execPath, [fileURLToPath(recipe), output]);
      assert.deepEqual(readFileSync(join(output, movement.score.file)), prepared);
    } finally {
      rmSync(output, { recursive: true, force: true });
    }

    const expected = importMxl(source(`studio-${project}.mxl`));
    let muted = 0;
    const dyads: number[][] = [];
    for (const bar of expected.measures) {
      for (const [index, note] of bar.events.entries()) {
        if (note.kind !== "note") continue;
        if (cues.some(([m, tick, voice, key]) => m === Number(bar.number) && tick === note.offsetTicks &&
            voice === note.voice && key === midiPitch(note.pitch))) {
          const { pitch, tieStart, tieStop, ...timing } = note;
          assert.ok(!tieStart && !tieStop);
          muted++;
          bar.events[index] = { ...timing, kind: "rest" };
        } else if (note.chord) {
          const lower = bar.events[index - 1];
          assert.ok(lower.kind === "note");
          dyads.push([Number(bar.number), note.offsetTicks, midiPitch(lower.pitch), midiPitch(note.pitch)]);
          assert.deepEqual(lower.notations.map(n => n.kind), ["mordent"]);
          assert.deepEqual(note.notations, []);
          note.notations = [...lower.notations];
          if (bar.number === "9" && note.offsetTicks === 8) {
            lower.notations.push({ source: "ornaments", kind: "accidental-mark", attributes: { placement: "below" }, text: "sharp" });
          }
        }
      }
    }
    assert.equal(muted, cues.length);
    assert.deepEqual(dyads, bwv === 933 ? [[1, 0, 55, 60], [1, 8, 60, 64], [9, 0, 62, 67], [9, 8, 67, 71]] : []);
    assert.deepEqual(importMxl(prepared), expected);
  });
}

function passage(score: ScoreIR, voice: string, start: number, end: number) {
  const beat = 60 / score.tempoChanges[0].beatsPerMinute;
  return toPerformance(score, undefined, { ornaments: true }).notes
    .filter(n => n.voice === voice && n.startSeconds >= start * beat && n.startSeconds < end * beat)
    .map(n => n.midiPitch);
}

test("ornament playback uses both chord tones and keeps the silent accidentals out of the melody", () => {
  const c = readMovementScore(prelude(933).movement);
  assert.deepEqual(passage(c, "2", 0, 1), [55, 60, 53, 59, 55, 60]);
  assert.deepEqual(passage(c, "2", 2, 3), [60, 64, 59, 62, 60, 64]);
  // The slurred graces in m. 4 are part of the figures on both passes.
  for (const beat of [14, 46]) {
    assert.deepEqual(passage(c, "1", beat, beat + 1), [64, 62, 60, 62]);
    assert.deepEqual(passage(c, "2", beat, beat + 1), [59, 60, 59]);
  }
  // First and third beats of m. 9. The two G4s take different lower neighbours.
  assert.deepEqual(passage(c, "2", 64, 65), [62, 67, 60, 65, 62, 67]);
  assert.deepEqual(passage(c, "2", 66, 67), [67, 71, 66, 69, 67, 71]);
  assert.deepEqual(passage(readMovementScore(prelude(934).movement), "1", 153, 156), [67, 70, 68, 70]);
  assert.deepEqual(passage(readMovementScore(prelude(938).movement), "5", 3, 3.5), [59, 57, 59]);
});
