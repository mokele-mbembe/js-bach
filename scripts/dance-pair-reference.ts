import assert from "node:assert/strict";
import { planScoreVisits } from "../src/score-navigation.js";
import type { ScoreIR } from "../src/score-ir.js";
import { type Tier1Movement, readCorpusFile } from "./corpus.js";
import { sliceScore } from "./score-slice.js";
import { compareSourceAttacks } from "./source-attacks.js";
import { compareMidiHolds } from "./strict-midi-holds.js";

/** Verify binary dances separately, then check the written da capo that connects them. */
export function verifyDancePairReference(score: ScoreIR, movement: Tier1Movement): void {
  const { id, referenceMidi } = movement;
  const pair = referenceMidi.dancePair;
  assert.ok(pair, `${id} has no dance reference pair`);
  const { splitMeasure, second, attacks } = pair;
  const count = score.measures.length;
  assert.ok(splitMeasure > 0 && splitMeasure < count, `${id} split is outside the written dances`);
  const firstEnd = splitMeasure - 1;
  const secondEnd = count - 1;
  const root = new URL(`../../corpus/${movement.sourceDirectory}/`, import.meta.url);

  // Check exactly one return and stop marker, then remove only those two
  // inter-dance instructions when comparing each original standalone MIDI.
  const standalone: ScoreIR = {
    ...score,
    measures: score.measures.map(({ navigation, ...measure }, index) => {
      const expected = index === firstEnd ? [{ kind: "fine" }] :
        index === secondEnd ? [{ kind: "dacapo", passes: [2] }] : [];
      assert.deepEqual(navigation ?? [], expected,
        `${id} unexpected navigation in written record ${index + 1}`);
      return measure;
    }),
  };
  const visitedOnce: number[] = [];
  const references = [referenceMidi, { ...second, url: new URL(second.file, root) }];
  for (const [index, range] of ([[0, splitMeasure], [splitMeasure, count]] satisfies [number, number][]).entries()) {
    const label = `${id} dance ${index + 1}`;
    const section = sliceScore(standalone, range, label);
    assert.ok(!section.measures.some(({ events }) => events.some((event) => event.kind === "note" && event.grace)),
      `${label} requires explicit verification of written graces`);
    const reference = readCorpusFile(references[index]);
    const comparison = compareSourceAttacks(section, reference, { repeatMode: referenceMidi.repeatMode });
    assert.equal(comparison.attacks.length, attacks[index], `${label} attack baseline`);
    assert.deepEqual(comparison.reference.attackCounts, comparison.scoreAttackCounts, `${label} attack multiset`);
    const { written, native } = compareMidiHolds(comparison);
    assert.deepEqual(native, written, `${label} tie-merged sounding intervals`);
    visitedOnce.push(...planScoreVisits(section.measures).map(({ measureIndex }) => measureIndex + range[0]));
  }
  const daCapo = standalone.measures.slice(0, splitMeasure);
  assert.ok(daCapo.every(({ endings }) => !endings?.length), `${id} needs an explicit da capo ending map`);
  assert.deepEqual(planScoreVisits(score.measures).map(({ measureIndex }) => measureIndex),
    [...visitedOnce, ...daCapo.map((_, index) => index)], `${id} must play both repeated dances and return to I once`);
}
