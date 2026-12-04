import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { expandWrittenRepeats } from "../src/score-repeats.js";
import { isTier1Movement, movements, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { attackKey, compareSourceAttacks, describeMidiDifferences, reconcileShiftedMidiAttacks } from "../scripts/source-attacks.js";

const inventions = works.filter(({ collection }) => collection === "Two-Part Inventions");
const scores = movements.filter(({ workId }) => inventions.some((work) => work.workId === workId));

test("the Two-Part Inventions catalogue exposes 14 Tier 1 scores and the pending BWV 776 entry", () => {
  const ids = Array.from({ length: 15 }, (_, index) => `bwv${772 + index}`);
  assert.deepEqual(inventions.map(({ workId }) => workId), ids);
  assert.deepEqual(scores.map(({ id }) => id), ids.filter((id) => id !== "bwv776").map((id) => `${id}-invention`));
  for (const { workId, availability, defaultMovementId, movements } of inventions) {
    const playable = workId !== "bwv776";
    assert.equal(availability, playable ? "playable" : "unavailable");
    assert.equal(defaultMovementId, playable ? "invention" : undefined);
    assert.deepEqual(movements.map(({ movementId, availability, verification }) =>
      [movementId, availability, verification?.tier]), [["invention", availability, playable ? 1 : 3]]);
  }
});

test("BWV 776 keeps the ClassicLAL pitch and hidden playback staff blockers visible", () => {
  const work = inventions.find(({ workId }) => workId === "bwv776");
  const movement = work?.movements[0];
  assert.equal(movement?.availability, "unavailable");
  const verification = movement?.verification;
  assert.ok(verification?.tier === 3);
  assert.match(verification.edition.source, /\/scores\/12805117$/u);
  assert.deepEqual(verification.pending.map(({ kind, measure }) => [kind, measure]), [
    ["edition-verification", "19, 32"],
    ["midi-verification", "1, 3, 32"],
  ]);
  assert.match(verification.pending[0].description, /D-natural5.*D-flat5/u);
  assert.match(verification.pending[1].description, /150 ornament attacks.*34 shared-count gaps/u);
});

for (const movement of scores) {
  test(`${movement.id} preserves the attack multiset after the documented grace realizations`, () => {
    assert.ok(isTier1Movement(movement));
    const score = readMovementScore(movement);
    assert.deepEqual(decodeScoreIR(encodeScoreIR(score)), score);
    const comparison = compareSourceAttacks(score, readCorpusFile(movement.referenceMidi), movement.referenceMidi);
    const { shiftedMidiAttacks = [], midiOnlyAttacks = [], graceNotes = 0 } = movement.expected;
    const { remainingScoreOnly, remainingMidiOnly } = reconcileShiftedMidiAttacks(comparison, shiftedMidiAttacks);
    assert.equal(remainingScoreOnly.size, 0);
    assert.deepEqual([...remainingMidiOnly.values()], midiOnlyAttacks);
    const described = describeMidiDifferences(comparison.comparisonScore, comparison.toMidiTick, midiOnlyAttacks);
    assert.equal(described.graceNotes.length, graceNotes);
    assert.ok(described.differences.every(({ onBeatGrace }) => onBeatGrace));

    const realized = new Map(comparison.scoreAttackCounts);
    for (const { scoreTick, midiTick, midiPitch } of shiftedMidiAttacks) {
      const written = attackKey({ tick: comparison.toMidiTick(scoreTick), midiPitch });
      assert.equal(realized.get(written), 1);
      realized.delete(written);
      const sounded = attackKey({ tick: midiTick, midiPitch });
      realized.set(sounded, (realized.get(sounded) ?? 0) + 1);
    }
    for (const attack of midiOnlyAttacks) {
      const key = attackKey(attack);
      realized.set(key, (realized.get(key) ?? 0) + 1);
    }
    assert.deepEqual(realized, comparison.reference.attackCounts);
  });
}

test("BWV 777 leaves the two written-out repeat sections in their 124-bar playback order", () => {
  const movement = scores.find(({ id }) => id === "bwv777-invention");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  assert.equal(movement.referenceMidi.repeatMode, "performed");
  assert.equal(score.measures.length, 124);
  assert.deepEqual(expandWrittenRepeats(score), score);

  const sections = score.measures.map(({ durationTicks, events }) => [durationTicks, events.map((note) => {
    const timing = [note.offsetTicks, note.durationTicks, note.voice, note.staff];
    return note.kind === "rest" ? timing : [...timing, note.pitch, note.tieStart, note.tieStop];
  })]);
  assert.deepEqual(sections.slice(0, 20), sections.slice(20, 40));
  assert.deepEqual(sections.slice(40, 82), sections.slice(82));
});
