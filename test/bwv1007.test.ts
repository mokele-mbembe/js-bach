import assert from "node:assert/strict";
import { test } from "node:test";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { canonicalJson, readPerformanceHashes, sha256 } from "../scripts/corpus-baseline.js";
import { compareSourceAttacks } from "../scripts/source-attacks.js";
import { decodeScoreIRBase64, encodeScoreIRBase64 } from "../src/compact-score.js";
import { getScoreAttacks, type ScoreIR } from "../src/score-ir.js";

const suite = works.find(({ workId }) => workId === "bwv1007");
assert.ok(suite);
const available = movements.filter(({ workId }) => workId === suite.workId);
const hashes = readPerformanceHashes();

test("BWV 1007 exposes the six ordered movements with the prelude as default", () => {
  assert.equal(suite.defaultMovementId, "prelude");
  assert.deepEqual(suite.movements.map(({ movementId }) => movementId),
    ["prelude", "allemande", "courante", "sarabande", "menuet", "gigue"]);
  assert.deepEqual(available.map(({ movementId }) => movementId), suite.movements.map(({ movementId }) => movementId));
  assert.deepEqual(suite.instrumentation, ["cello"]);
});

for (const movement of available) {
  test(`${movement.id} matches every reference attack including multiplicity and compiles losslessly`, () => {
    assert.ok(isTier1Movement(movement));
    const score = readMovementScore(movement);
    const comparison = compareSourceAttacks(score, readCorpusFile(movement.referenceMidi), movement.referenceMidi);
    assert.deepEqual(comparison.scoreAttackCounts, comparison.reference.attackCounts);

    const decoded = decodeScoreIRBase64(encodeScoreIRBase64(score));
    assert.deepEqual(decoded, score);
    const performance = performanceForMovement(score, movement);
    assert.equal(sha256(canonicalJson(performance)), hashes[movement.id], "Legacy performance changed");
    assert.deepEqual(performanceForMovement(decoded, movement), performance);
    assert.equal(performance.notes.length, movement.expected.attacks);
    if (movement.movementId === "prelude") {
      assert.deepEqual(performance.notes.slice(0, 4).map(({ midiPitch }) => midiPitch), [43, 50, 59, 57]);
    }
  });
}

function attacksInBars(score: ScoreIR, start: number, end: number) {
  const measures = score.measures.slice(start, end);
  return getScoreAttacks({ ...score, measures }).map(({ tick, midiPitch }) => ({ tick: tick - measures[0].startTick, midiPitch }));
}

test("the Menuets have both written-out reprises and a complete unrepeated return of Menuet I", () => {
  const movement = available.find(({ movementId }) => movementId === "menuet");
  assert.ok(movement);
  const score = readMovementScore(movement);
  assert.equal(score.measures.length, 120);
  assert.deepEqual([0, 48, 96].map((index) => attacksInBars(score, index, index + 1)[0].midiPitch), [43, 58, 43]);
  for (const start of [0, 48]) {
    assert.deepEqual(attacksInBars(score, start, start + 8), attacksInBars(score, start + 8, start + 16));
    assert.deepEqual(attacksInBars(score, start + 16, start + 32), attacksInBars(score, start + 32, start + 48));
  }
  assert.deepEqual(attacksInBars(score, 96, 104), attacksInBars(score, 0, 8));
  assert.deepEqual(attacksInBars(score, 104, 120), attacksInBars(score, 16, 32));
});
