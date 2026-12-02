import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { expandWrittenRepeats } from "../src/score-repeats.js";
import { isTier1Movement, movements, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { attackKey, compareSourceAttacks } from "../scripts/source-attacks.js";

const sinfonias = works.filter(({ collection }) => collection === "Three-Part Sinfonias");
const scores = movements.filter(({ workId }) => sinfonias.some((work) => work.workId === workId));
const playableIds = new Set(["bwv787", "bwv792", "bwv795", "bwv796"]);

test("the Sinfonias catalogue exposes four Tier 1 scores and eleven pending works", () => {
  assert.deepEqual(sinfonias.map(({ workId }) => workId), Array.from({ length: 15 }, (_, index) => `bwv${787 + index}`));
  assert.deepEqual(scores.map(({ id }) => id), [...playableIds].map((id) => `${id}-sinfonia`));
  for (const { workId, availability, defaultMovementId, movements: entries } of sinfonias) {
    const playable = playableIds.has(workId);
    assert.equal(availability, playable ? "playable" : "unavailable");
    assert.equal(defaultMovementId, playable ? "sinfonia" : undefined);
    assert.deepEqual(entries.map(({ movementId, availability, verification }) =>
      [movementId, availability, verification?.tier]), [["sinfonia", availability, playable ? 1 : 3]]);
    if (!playable) assert.ok(entries[0].verification?.tier === 3 && entries[0].verification.pending.length > 0);
  }
});

for (const movement of scores) {
  test(`${movement.id} preserves attack multiplicities except for the explicitly anchored held-note overlaps`, () => {
    assert.ok(isTier1Movement(movement));
    const score = readMovementScore(movement);
    assert.deepEqual(decodeScoreIR(encodeScoreIR(score)), score);
    assert.deepEqual(expandWrittenRepeats(score), score);
    const comparison = compareSourceAttacks(score, readCorpusFile(movement.referenceMidi), movement.referenceMidi);
    assert.deepEqual(comparison.midiOnly, []);
    const counts = new Map(comparison.scoreAttackCounts);
    for (const attack of movement.expected.scoreOnlyAttacks ?? []) {
      const tick = comparison.toMidiTick(attack.tick);
      const key = attackKey({ tick, midiPitch: attack.midiPitch });
      assert.equal(counts.get(key), 1);
      assert.equal(comparison.reference.attackCounts.has(key), false);
      assert.ok(comparison.reference.holds.get(attack.midiPitch)?.some(({ start, end }) => start < tick && tick < end));
      counts.delete(key);
    }
    assert.deepEqual(counts, comparison.reference.attackCounts);
  });
}
