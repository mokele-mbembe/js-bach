import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { compareSourceAttacks } from "../scripts/source-attacks.js";
import { compareMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { soundingNotes } from "../src/score-ir.js";
import { expandWrittenRepeats } from "../src/score-repeats.js";

const audited = new Map([
  ["bwv1010-courante", { measures: 66, visits: 132, notes: 930 }],
  ["bwv1010-bourree", { measures: 64, visits: 178, notes: 1350 }],
  ["bwv1011-prelude", { measures: 223, visits: 223, notes: 1369 }],
]);

const scores = movements.filter(({ id }) => audited.has(id));

test("Batch A scores keep the reviewed native-note totals and written traversal", () => {
  assert.deepEqual(scores.map(({ id }) => id), [...audited.keys()]);
  for (const movement of scores) {
    assert.ok(isTier1Movement(movement));
    const score = readMovementScore(movement);
    const performance = performanceForMovement(score, movement);
    const expected = audited.get(movement.id)!;
    assert.equal(score.measures.length, expected.measures, movement.id);
    assert.equal(expandWrittenRepeats(score).measures.length, expected.visits, movement.id);
    assert.equal(performance.notes.length, expected.notes, movement.id);
  }
  const fourth = works.find(({ workId }) => workId === "bwv1010");
  const fifth = works.find(({ workId }) => workId === "bwv1011");
  assert.deepEqual(fourth?.movements.filter(({ availability }) => availability === "unavailable").map(({ movementId }) => movementId),
    ["prelude"]);
  assert.deepEqual(fifth?.movements.filter(({ availability }) => availability === "playable").map(({ movementId }) => movementId),
    ["prelude", "allemande", "courante", "sarabande", "gavotte", "gigue"]);
});

test("BWV 1011 Prelude retains the BGA sounding scordatura anchors and becomes the default", () => {
  const suite = works.find(({ workId }) => workId === "bwv1011");
  assert.equal(suite?.defaultMovementId, "prelude");
  const movement = scores.find(({ id }) => id === "bwv1011-prelude");
  assert.ok(movement);
  const fifth = readMovementScore(movement);
  const second = [...soundingNotes({ ...fifth, measures: fifth.measures.slice(1, 2) })];
  assert.deepEqual(second.filter(({ note }) => note.offsetTicks === 0).map(({ pitch }) => pitch).sort((a, b) => a - b),
    [36, 47, 53, 56], "BGA p. 81 fingered B-flat3 sounds A-flat3 over the unshifted inner chord");
  const manuscriptReading = [...soundingNotes({ ...fifth, measures: fifth.measures.slice(18, 19) })];
  assert.deepEqual(manuscriptReading.filter(({ note }) => [672, 1152].includes(note.offsetTicks)).map(({ pitch }) => pitch),
    [45, 45], "The four manuscript witnesses supply A-natural2 at both m. 19 positions");
  const fugue = fifth.measures[26];
  assert.equal(fugue.durationTicks, 576, "BGA p. 81 changes to 3/8 at m. 27");
  const close = [...soundingNotes({ ...fifth, measures: fifth.measures.slice(-1) })];
  assert.deepEqual(close.map(({ pitch }) => pitch).sort((a, b) => a - b),
    [36, 43, 52, 60], "BGA p. 83 fingered D4 sounds C4 in the closing chord");
});

// Native ticks at 384 PPQ from the unmodified Mutopia #518 written-order exports.
// Each row identifies the grace, its following principal, and the prior note
// whose hold the renderer shortens to give the grace sounding time.
const earlyGraces = new Map([
  ["bwv1010-courante", [
    [1344, 51, 1300, 50, 1152, 50],
    [3648, 58, 3604, 57, 3456, 57],
    [10560, 57, 10516, 58, 10368, 58],
  ]],
]);

for (const movement of scores) {
  assert.ok(isTier1Movement(movement));
  if (movement.referenceMidi.dancePair) continue; // Verified separately in import-mxl.test.ts.
  test(`${movement.id} matches every native held interval outside the documented early graces`, () => {
    const score = readMovementScore(movement);
    const comparison = compareSourceAttacks(score, readCorpusFile(movement.referenceMidi), movement.referenceMidi);
    const { written, native } = compareMidiHolds(comparison);
    assert.equal(comparison.reference.ticksPerQuarter, 384);
    const graces = earlyGraces.get(movement.id) ?? [];
    const extras: MidiHold[] = [];
    for (const [anchorTick, anchorPitch, graceTick, gracePitch, previousTick, previousPitch] of graces) {
      const anchors = [...soundingNotes(comparison.comparisonScore)].filter(({ measure, note, pitch }) =>
        comparison.toMidiTick(measure.startTick + note.offsetTicks) === anchorTick &&
        (note.grace ? pitch === gracePitch : pitch === anchorPitch && !note.tieStop));
      assert.deepEqual(anchors.map(({ note }) => !!note.grace), [true, false], `${movement.id} grace at ${anchorTick}`);
      const matching = written.filter(([start, pitch, end]) => start === previousTick && pitch === previousPitch && end === anchorTick);
      assert.equal(matching.length, 1, `${movement.id} host note before ${anchorTick}`);
      assert.equal(graceTick, anchorTick - 44);
      matching[0][2] = graceTick;
      extras.push([graceTick, gracePitch, anchorTick - 1]);
    }
    const order = ([start, pitch, end]: MidiHold, [otherStart, otherPitch, otherEnd]: MidiHold) =>
      start - otherStart || pitch - otherPitch || end - otherEnd;
    assert.deepEqual(native, [...written, ...extras].sort(order));
    assert.deepEqual(comparison.scoreOnly, []);
    assert.deepEqual(comparison.midiOnly, extras.map(([tick, midiPitch]) => ({ tick, midiPitch })));
  });
}

const python = process.env.JS_BACH_SOURCE_PYTHON;
const lilypond = process.env.JS_BACH_SOURCE_LILYPOND;
test("LilyPond 2.26.0 recreates every Batch A score and extracts its untouched MIDI references",
  { skip: !python || !lilypond ? "Set JS_BACH_SOURCE_PYTHON and JS_BACH_SOURCE_LILYPOND to replay" : false }, () => {
    assert.ok(python && lilypond);
    const directory = mkdtempSync(join(tmpdir(), "js-bach-cello-batch-a-"));
    try {
      for (const movement of scores) {
        assert.ok(isTier1Movement(movement) && movement.score.conversion);
        const { score, referenceMidi, movementId, id, sourceDirectory } = movement;
        const scorePath = join(directory, `${id}.mxl`);
        const midiPath = join(directory, `${id}.mid`);
        const recipe = fileURLToPath(new URL(score.conversion!.recipe.file, score.url));
        const args = [recipe, movementId, scorePath, "--lilypond", lilypond, "--reference-midi", midiPath];
        const second = referenceMidi.dancePair?.second;
        const secondPath = join(directory, `${id}-ii.mid`);
        if (second) args.push("--second-reference-midi", secondPath);
        execFileSync(python, args);
        assert.deepEqual(readFileSync(scorePath), readCorpusFile(score), score.file);
        assert.deepEqual(readFileSync(midiPath), readCorpusFile(referenceMidi), referenceMidi.file);
        if (second) {
          const url = new URL(`../../corpus/${sourceDirectory}/${second.file}`, import.meta.url);
          assert.deepEqual(readFileSync(secondPath), readCorpusFile({ ...second, url }), second.file);
        }
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
