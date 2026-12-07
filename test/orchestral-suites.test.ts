import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { isTier1Movement, movements, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { soundingNotes } from "../src/score-ir.js";
import { expandWrittenRepeats } from "../src/score-repeats.js";

const suites = works.filter(({ collection }) => collection === "Orchestral Suites");

test("the first two orchestral suites retain all fourteen dance positions and the earliest verified default", () => {
  assert.deepEqual(suites.filter(({ workId }) => workId === "bwv1066" || workId === "bwv1067")
    .map(({ workId, genre, movements }) => [workId, genre, movements.map(({ movementId }) => movementId)]), [
    ["bwv1066", "suite", ["ouverture", "courante", "gavotte", "forlane", "menuet", "bourree", "passepied"]],
    ["bwv1067", "suite", ["ouverture", "rondeau", "sarabande", "bourree", "polonaise", "menuet", "badinerie"]],
  ]);
  for (const work of suites) {
    assert.equal(work.defaultMovementId, work.movements.find(({ availability }) => availability === "playable")?.movementId);
    for (const movement of work.movements) {
      if (movement.availability === "playable") {
        assert.ok(movement.verification?.tier === 1 && movement.referenceMidi?.partTracks?.length, movement.id);
      } else {
        assert.equal(movement.score, undefined, movement.id);
        assert.ok(movement.verification?.tier === 3 && movement.verification.pending.every(({ measure }) => measure), movement.id);
      }
    }
  }
});

function verifiedMovement(id: string) {
  const movement = movements.find((entry) => entry.id === id);
  assert.ok(movement && isTier1Movement(movement), id);
  return movement;
}

function ranges(...pairs: readonly [first: number, last: number][]): string[] {
  return pairs.flatMap(([first, last]) => Array.from({ length: last - first + 1 }, (_, index) => String(first + index)));
}

test("BWV 1066 Ouverture retains the opening pitches, both volta reprises and the written slow return", () => {
  const score = readMovementScore(verifiedMovement("bwv1066-ouverture"));
  const played = expandWrittenRepeats(decodeScoreIR(encodeScoreIR(score)));
  assert.deepEqual(played.measures.map(({ number }) => number), ranges([1, 16], [1, 15], [17, 115], [18, 114], [116, 116]));
  assert.deepEqual(played.tempoChanges.map(({ beatsPerMinute }) => beatsPerMinute), [48, 48, 90, 45, 90, 45]);
  for (const [measureNumber, beats] of [[1, 4], [17, 2], [100, 4]]) {
    const measure = score.measures.find(({ number }) => Number(number) === measureNumber);
    assert.ok(measure?.attributeChanges);
    const meters = measure.attributeChanges.flatMap(({ meters }) => meters ?? []);
    assert.deepEqual(meters, Array.from({ length: 7 }, () => ({ groups: [{ beats: [beats], beatType: beats }] })));
  }
  const notes = [...soundingNotes(score)];
  const opening = notes.filter(({ measure, note }) => measure === score.measures[0] && note.offsetTicks === 0);
  for (const [part, pitch] of [["P1", 76], ["P2", 76], ["P3", 36], ["P4", 76], ["P7", 36]]) {
    assert.equal(opening.find(({ note }) => note.partId === part)?.pitch, pitch, String(part));
  }
  assert.deepEqual(notes.filter(({ measure }) => measure === score.measures.at(-1)).map(({ pitch }) => pitch), [72, 72, 36, 72, 67, 64, 36]);
});

test("BWV 1066 Gavotte preserves both written pickups, all four reprises and one da capo", () => {
  const movement = verifiedMovement("bwv1066-gavotte");
  const score = readMovementScore(movement);
  assert.equal(score.measures.length, 52);
  const notes = [...soundingNotes(score)];
  const oboe = (number: string) => notes.filter(({ measure, note }) => measure.number === number && note.partId === "P1")
    .map(({ pitch }) => pitch);
  assert.equal(score.measures[0].durationTicks, 2 * score.ticksPerQuarter);
  assert.deepEqual(oboe("1"), [76, 77]);
  assert.deepEqual(oboe("27"), [67, 69, 71]);
  assert.deepEqual(movement.referenceMidi.tickRange, [960, 231360]);
  assert.deepEqual(expandWrittenRepeats(decodeScoreIR(encodeScoreIR(score))).measures.map(({ number }) => number),
    ranges([1, 9], [1, 9], [10, 26], [10, 26], [27, 35], [27, 35], [36, 52], [36, 52], [1, 26]));
});

test("the BWV 1066 Gavotte source recipe regenerates the registered MXL byte for byte", () => {
  const { score } = verifiedMovement("bwv1066-gavotte");
  assert.ok(score.conversion);
  const directory = mkdtempSync(join(tmpdir(), "js-bach-orchestral-suite-"));
  try {
    const recipe = fileURLToPath(new URL(score.conversion.recipe.file, score.url));
    execFileSync(process.execPath, [recipe, directory]);
    assert.deepEqual(readFileSync(join(directory, score.file)), readCorpusFile(score));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
