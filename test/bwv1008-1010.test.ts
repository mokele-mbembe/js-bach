import assert from "node:assert/strict";
import { test } from "node:test";
import { isTier1Movement, movements, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { attackKey, compareSourceAttacks, describeMidiDifferences, verifyCollapsedMidiUnisons } from "../scripts/source-attacks.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";

const suiteIds = new Set(["bwv1008", "bwv1009", "bwv1010"]);
const suites = works.filter(({ workId }) => suiteIds.has(workId));
const scores = movements.filter(({ workId }) => suiteIds.has(workId));
const playable = new Map([
  ["bwv1009-courante", { attacks: 990, written: 86 }],
  ["bwv1009-sarabande", { attacks: 434, written: 24 }],
  ["bwv1010-gigue", { attacks: 483, written: 44 }],
]);

test("Cello Suites 2–4 list all eighteen movements and only the independently checked scores", () => {
  assert.deepEqual(suites.map(({ workId, defaultMovementId }) => [workId, defaultMovementId]), [
    ["bwv1008", undefined], ["bwv1009", "courante"], ["bwv1010", "gigue"],
  ]);
  assert.deepEqual(scores.map(({ id }) => id), [...playable.keys()]);
  for (const suite of suites) {
    assert.equal(suite.availability, suite.defaultMovementId ? "playable" : "unavailable");
    assert.deepEqual(suite.movements.map(({ movementId }) => movementId),
      ["prelude", "allemande", "courante", "sarabande", suite.workId === "bwv1008" ? "menuet" : "bourree", "gigue"]);
    for (const movement of suite.movements) {
      if (playable.has(movement.id)) {
        assert.equal(movement.verification?.tier, 1);
        assert.equal(movement.availability, "playable");
      } else {
        assert.equal(movement.availability, "unavailable");
        assert.equal(movement.score, undefined);
        assert.ok(movement.verification?.tier === 3 && movement.verification.pending[0]?.measure);
      }
    }
  }
});

for (const movement of scores) {
  test(`${movement.id} keeps the written score and accounts for all MIDI attack multiplicities`, () => {
    assert.ok(isTier1Movement(movement));
    const score = readMovementScore(movement);
    assert.deepEqual(decodeScoreIR(encodeScoreIR(score)), score);
    const expected = playable.get(movement.id);
    assert.ok(expected);
    const comparison = compareSourceAttacks(score, readCorpusFile(movement.referenceMidi), movement.referenceMidi);
    assert.equal(score.measures.length, expected.written);
    assert.equal(comparison.performedScore.measures.length, expected.written * 2);
    assert.equal(comparison.attacks.length, expected.attacks);
    assert.deepEqual(comparison.scoreOnly, []);
    verifyCollapsedMidiUnisons(comparison, []);
    const remainingReference = new Map(comparison.reference.attackCounts);
    if (movement.id === "bwv1009-sarabande") {
      const trill = [52, 50, 52, 50, 52, 50, 52];
      const expectedExtra = [28_350, 51_390].flatMap((start) =>
        trill.map((midiPitch, index) => ({ tick: start + 30 * index, midiPitch })));
      assert.deepEqual(comparison.midiOnly, expectedExtra);
      const { differences } = describeMidiDifferences(comparison.comparisonScore, comparison.toMidiTick, comparison.midiOnly);
      for (const { attack, ornaments } of differences) {
        assert.deepEqual(ornaments, [{ measure: "12", kind: "trill-mark", voice: "1" }]);
        const key = attackKey(attack);
        assert.equal(remainingReference.get(key), 1);
        remainingReference.delete(key);
      }
    } else {
      assert.deepEqual(comparison.midiOnly, []);
    }
    assert.deepEqual(comparison.scoreAttackCounts, remainingReference);

    if (movement.id === "bwv1010-gigue") {
      assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 180 }]);
      assert.deepEqual(score.measures.flatMap(({ number, durationTicks, implicit }) => implicit ? [[number, durationTicks]] : []),
        [["1", 1], ["11", 11], ["12", 1], ["44", 11]]);
      const visits = comparison.performedScore.measures.map(({ number }) => number);
      const [first, second] = [score.measures.slice(0, 11), score.measures.slice(11)].map((reprise) => reprise.map(({ number }) => number));
      assert.deepEqual(visits, [...first, ...first, ...second, ...second]);
    }
  });
}
