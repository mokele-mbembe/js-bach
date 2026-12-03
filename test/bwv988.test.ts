import assert from "node:assert/strict";
import { test } from "node:test";
import { isTier1Movement, movements, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { attackKey, compareSourceAttacks, reconcileShiftedMidiAttacks } from "../scripts/source-attacks.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { midiPitch, type MeasureIR } from "../src/score-ir.js";
import { expandWrittenRepeats } from "../src/score-repeats.js";

const goldberg = works.find(({ workId }) => workId === "bwv988") ?? assert.fail("Missing BWV 988");

test("BWV 988 keeps all thirty-two movements in performance order", () => {
  assert.deepEqual(goldberg.movements.map(({ movementId }) => movementId), [
    "aria",
    ...Array.from({ length: 30 }, (_, i) => `variation-${String(i + 1).padStart(2, "0")}`),
    "aria-da-capo",
  ]);
  assert.deepEqual(goldberg.instrumentation, ["harpsichord"]);
  const playable = goldberg.movements.filter(({ availability }) => availability === "playable");
  const packed = movements.filter(({ workId }) => workId === goldberg.workId);
  assert.equal(goldberg.defaultMovementId, playable[0]?.movementId);
  assert.deepEqual(packed.map(({ id }) => id), playable.map(({ id }) => id));
  assert.ok(packed.every(isTier1Movement));
  for (const movement of goldberg.movements) {
    if (movement.availability === "unavailable") {
      assert.ok(!movement.score && movement.verification?.tier === 3);
      assert.ok(movement.verification.pending.every(({ measure }) => measure));
    }
  }
  for (const id of ["aria", "variation-01", "variation-16", "variation-29", "aria-da-capo"]) {
    assert.equal(goldberg.movements.find(({ movementId }) => movementId === id)?.availability, "unavailable");
  }
});

function notatedAttacks({ events }: MeasureIR) {
  return events.flatMap((event) => event.kind === "note" ?
    [[event.staff, event.offsetTicks, event.durationTicks, midiPitch(event.pitch)]] : []);
}

test("BWV 988 Variation 18 preserves the BGA canon opening and plays its written-out reprises once", () => {
  const movement = movements.find(({ id }) => id === "bwv988-variation-18");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const decoded = decodeScoreIR(encodeScoreIR(score));
  assert.deepEqual(decoded, score);
  assert.equal(decoded.measures.length, 64);
  assert.strictEqual(expandWrittenRepeats(decoded), decoded, "The upstream export has already written out both reprises");

  const opening = decoded.measures[0];
  assert.deepEqual(opening.attributeChanges?.flatMap(({ meters = [] }) => meters),
    [{ groups: [{ beats: [2], beatType: 2 }] }]);
  const attacks = notatedAttacks(opening);
  assert.deepEqual(attacks.filter(([staff]) => staff === 1), [[1, 96, 96, 79], [1, 0, 192, 71]]);
  assert.deepEqual(attacks.filter(([staff]) => staff === 2), [
    [2, 48, 24, 55], [2, 72, 24, 57], [2, 96, 48, 59], [2, 144, 48, 60],
  ]);
  const reprises = [0, 16, 32, 48].map((start) => decoded.measures.slice(start, start + 16).map(notatedAttacks));
  assert.deepEqual(reprises[0], reprises[1]);
  assert.deepEqual(reprises[2], reprises[3]);
  assert.notDeepEqual(reprises[0], reprises[2]);
});

test("BWV 988 Variation 30 pins the Quodlibet pickup and all native ornament shifts", () => {
  const movement = movements.find(({ id }) => id === "bwv988-variation-30");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const comparison = compareSourceAttacks(score, readCorpusFile(movement.referenceMidi), movement.referenceMidi);
  assert.deepEqual(comparison.midiGrid[0], { tick: 1680, midiPitch: 50, scoreTick: 168 });
  assert.equal(score.measures.length, 33);
  assert.strictEqual(comparison.performedScore, score);
  const shifts = movement.expected.shiftedMidiAttacks ?? [];
  assert.equal(shifts.length, 28);
  for (const { scoreTick, midiTick, midiPitch } of shifts) {
    const tick = comparison.toMidiTick(scoreTick);
    assert.equal(Math.abs(tick - midiTick), 19);
    assert.equal(comparison.scoreAttackCounts.get(attackKey({ tick, midiPitch })), 1);
    assert.equal(comparison.reference.attackCounts.get(attackKey({ tick: midiTick, midiPitch })), 1);
  }
  const { remainingScoreOnly, remainingMidiOnly } = reconcileShiftedMidiAttacks(comparison, shifts);
  assert.equal(remainingScoreOnly.size + remainingMidiOnly.size, 0);
});
