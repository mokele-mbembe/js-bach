import assert from "node:assert/strict";
import { test } from "node:test";
import { isTier1Movement, movements, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { compareSourceAttacks } from "../scripts/source-attacks.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { soundingNotes } from "../src/score-ir.js";

test("all six cello suites list their thirty-six movements in score order", () => {
  const suites = works.filter(({ collection }) => collection === "Cello Suites");
  assert.deepEqual(suites.map(({ workId }) => workId), ["bwv1007", "bwv1008", "bwv1009", "bwv1010", "bwv1011", "bwv1012"]);
  for (const [index, suite] of suites.entries()) {
    const pair = ["menuet", "menuet", "bourree", "bourree", "gavotte", "gavotte"][index];
    assert.deepEqual(suite.movements.map(({ movementId }) => movementId), [
      "prelude", "allemande", "courante", "sarabande", pair, "gigue",
    ]);
    const scoreIds = movements.filter(({ workId }) => workId === suite.workId);
    assert.deepEqual(scoreIds.map(({ movementId }) => movementId),
      suite.movements.filter(({ availability }) => availability === "playable").map(({ movementId }) => movementId));
    assert.ok(scoreIds.every(isTier1Movement));
    for (const movement of suite.movements) {
      if (movement.availability === "unavailable") {
        assert.ok(movement.verification?.tier === 3 && movement.verification.pending.length > 0);
      }
    }
  }
});

test("BWV 1011 Sarabande keeps the sounding pitches of the lowered string", () => {
  const movement = movements.find(({ id }) => id === "bwv1011-sarabande");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const decoded = decodeScoreIR(encodeScoreIR(score));
  assert.deepEqual(decoded, score);
  const measure = decoded.measures[1];
  assert.equal(measure.number, "2");
  // The fingered D4 and B-flat3 sound down a tone, while E3 stays the same.
  const expected = [[0, 60], [1, 56], [2, 52]];
  assert.deepEqual([...soundingNotes({ ...decoded, measures: [measure] })].slice(0, 3)
    .map(({ note, pitch }) => [note.offsetTicks, pitch]), expected);
  const comparison = compareSourceAttacks(decoded, readCorpusFile(movement.referenceMidi), movement.referenceMidi);
  for (const [offset, pitch] of expected) {
    const tick = comparison.toMidiTick(measure.startTick + offset);
    assert.deepEqual([...comparison.reference.attacks.values()].filter((attack) => attack.tick === tick),
      [{ tick, midiPitch: pitch }]);
  }
  assert.deepEqual(comparison.scoreAttackCounts, comparison.reference.attackCounts);
});
