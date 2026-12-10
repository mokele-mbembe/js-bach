import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { isTier1Movement, movements, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { attackKey, compareSourceAttacks, describeMidiDifferences, verifyCollapsedMidiUnisons } from "../scripts/source-attacks.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { midiPitch } from "../src/score-ir.js";

const suiteIds = new Set(["bwv1008", "bwv1009", "bwv1010"]);
const suites = works.filter(({ workId }) => suiteIds.has(workId));
const playable = new Map([
  ["bwv1008-prelude", { attacks: 649, written: 63, performed: 63 }],
  ["bwv1008-allemande", { attacks: 744, written: 26, performed: 52 }],
  ["bwv1008-courante", { attacks: 742, written: 34, performed: 68 }],
  ["bwv1008-menuet", { attacks: 656, written: 48, performed: 120 }],
  ["bwv1008-gigue", { attacks: 814, written: 78, performed: 156 }],
  ["bwv1009-prelude", { attacks: 1_007, written: 88, performed: 88 }],
  ["bwv1009-allemande", { attacks: 486, written: 26, performed: 52 }],
  ["bwv1009-courante", { attacks: 990, written: 86, performed: 172 }],
  ["bwv1009-sarabande", { attacks: 434, written: 24, performed: 48 }],
  ["bwv1009-bourree", { attacks: 349, written: 56, performed: 142 }],
  ["bwv1009-gigue", { attacks: 523, written: 110, performed: 220 }],
  ["bwv1010-allemande", { attacks: 531, written: 42, performed: 84 }],
  ["bwv1010-gigue", { attacks: 483, written: 44, performed: 88 }],
]);
// The LilyPond 2.26 additions have their own native-reference and replay tests.
const scores = movements.filter(({ id }) => playable.has(id));

test("Cello Suites 2–4 list all eighteen movements and only the independently checked scores", () => {
  assert.deepEqual(suites.map(({ workId, defaultMovementId }) => [workId, defaultMovementId]), [
    ["bwv1008", "prelude"], ["bwv1009", "prelude"], ["bwv1010", "allemande"],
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
      } else if (suite.workId !== "bwv1010") {
        assert.equal(movement.availability, "unavailable");
        assert.equal(movement.score, undefined);
        assert.ok(movement.verification?.tier === 3 && movement.verification.pending[0]?.measure);
      }
    }
  }
});

test("BWV 1008 standalone source preparation reproduces its scores and MIDI excerpts", () => {
  const source = new URL("../../corpus/bwv1008/", import.meta.url);
  const directory = mkdtempSync(join(tmpdir(), "js-bach-bwv1008-"));
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL("prepare-movements.mjs", source)), directory]);
    for (const file of ["prelude.mxl", "allemande.mxl", "menuet.mxl", "gigue.mxl", "prelude.reference.mid",
      "allemande.reference.mid", "courante.reference.mid", "menuet.reference.mid", "gigue.reference.mid"]) {
      assert.deepEqual(readFileSync(join(directory, file)), readFileSync(new URL(file, source)), file);
    }
    const movement = movements.find(({ id }) => id === "bwv1008-courante");
    assert.ok(movement);
    assert.throws(() => compareSourceAttacks(readMovementScore(movement),
      readFileSync(new URL("openscore-suite.mid", source)), { tickRange: [183_000, 275_160] }),
    /Unmatched MIDI note-off at tick 275160, pitch 50/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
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
    assert.equal(comparison.performedScore.measures.length, expected.performed);
    assert.equal(comparison.attacks.length, expected.attacks);
    assert.deepEqual(comparison.scoreOnly, []);
    verifyCollapsedMidiUnisons(comparison, []);
    const remainingReference = new Map(comparison.reference.attackCounts);
    if (movement.id === "bwv1008-allemande") {
      const trillMeasures = [
        { measure: "8", starts: [14_579, 37_619], upper: 57, lower: 56 },
        { measure: "13", starts: [47_699, 70_739], upper: 46, lower: 45 },
        { measure: "17", starts: [54_900, 77_940], upper: 55, lower: 54 },
        { measure: "19", starts: [57_779, 80_819], upper: 53, lower: 52 },
      ];
      const expectedExtra = trillMeasures.flatMap(({ measure, starts, upper, lower }) =>
        starts.flatMap((start) => (measure === "17" ? [0, 60, 120] : [0, 60, 121, 180, 240])
          .map((offset, index) => ({
            measure,
            attack: { tick: start + offset, midiPitch: index % 2 === 0 ? upper : lower },
          })))).sort((a, b) => a.attack.tick - b.attack.tick);
      const { differences } = describeMidiDifferences(comparison.comparisonScore, comparison.toMidiTick, comparison.midiOnly);
      assert.deepEqual(differences.map(({ attack, ornaments }) => ({ attack, measure: ornaments[0]?.measure })), expectedExtra);
      for (const [index, { attack, ornaments }] of differences.entries()) {
        assert.deepEqual(ornaments, [{ measure: expectedExtra[index].measure, kind: "trill-mark", voice: "1" }]);
        const key = attackKey(attack);
        assert.equal(remainingReference.get(key), 1);
        remainingReference.delete(key);
      }
      const chord = score.measures.find(({ number }) => number === "3")?.events.flatMap((event) =>
        event.kind === "note" && event.offsetTicks === 0 ? [midiPitch(event.pitch)] : []);
      assert.deepEqual(chord, [60, 38, 45, 54], "BGA m. 3 opens with upper C4");
      assert.equal(score.measures[0].repeatStart, true);
    } else if (movement.id === "bwv1008-menuet") {
      const { differences } = describeMidiDifferences(comparison.comparisonScore, comparison.toMidiTick, comparison.midiOnly);
      const byMeasure: Record<string, number> = {};
      const anchors = differences.map(({ attack, ornaments }) => {
        assert.equal(ornaments.length, 1);
        const [{ measure, kind, voice }] = ornaments;
        assert.equal(kind, "trill-mark");
        assert.equal(voice, "1");
        byMeasure[measure] = (byMeasure[measure] ?? 0) + 1;
        const key = attackKey(attack);
        assert.equal(remainingReference.get(key), 1);
        remainingReference.delete(key);
        return [attack.tick, attack.midiPitch, measure];
      });
      assert.deepEqual(byMeasure, { 17: 45, 18: 21, 23: 33, 25: 14, 32: 46, 45: 14 });
      assert.equal(createHash("sha256").update(JSON.stringify(anchors)).digest("hex"),
        "13f1f65932c5dd22e1528e405b8cc534446eb744a0379e7b48e6640273a765b2");
      const numbers = score.measures.map(({ number }) => number);
      const reprises = [[0, 8], [8, 24], [24, 32], [32, 48]].flatMap(([start, end]) => {
        const measures = numbers.slice(start, end);
        return [...measures, ...measures];
      });
      assert.deepEqual(comparison.performedScore.measures.map(({ number }) => number),
        [...reprises, ...numbers.slice(0, 24)], "The printed da capo returns to Menuet I once");
    } else if (movement.id === "bwv1008-gigue") {
      const expectedExtra = [5_340, 28_380].flatMap((start) =>
        [55, 53, 55, 53, 55, 53, 55].map((midiPitch, index) => ({ tick: start + 60 * index, midiPitch })));
      assert.deepEqual(comparison.midiOnly, expectedExtra);
      assert.equal(score.measures.some(({ navigation }) => navigation?.length), false);
      const { differences } = describeMidiDifferences(comparison.comparisonScore, comparison.toMidiTick, comparison.midiOnly);
      for (const { attack, ornaments } of differences) {
        assert.deepEqual(ornaments, [{ measure: "8", kind: "trill-mark", voice: "1" }]);
        const key = attackKey(attack);
        assert.equal(remainingReference.get(key), 1);
        remainingReference.delete(key);
      }
    } else if (movement.id === "bwv1009-sarabande") {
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

    if (movement.id === "bwv1008-courante") {
      const disputed = score.measures.find(({ number }) => number === "7")?.events.find(({ offsetTicks }) => offsetTicks === 20);
      assert.ok(disputed?.kind === "note");
      assert.equal(midiPitch(disputed.pitch), 55, "BGA m. 7 has G3");
      const final = score.measures.at(-1)?.events.at(-1);
      assert.ok(final?.kind === "note");
      assert.equal(midiPitch(final.pitch), 38);
      assert.equal(final.durationTicks, score.ticksPerQuarter * 3 / 4, "BGA m. 32 has a dotted eighth");
      assert.deepEqual(comparison.reference.holds.get(38)?.slice(-2), [
        { start: 68_760, end: 69_119 }, { start: 91_800, end: 92_159 },
      ]);
    }
    if (movement.id === "bwv1010-gigue") {
      assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 180 }]);
      assert.deepEqual(score.measures.flatMap(({ number, durationTicks, implicit }) => implicit ? [[number, durationTicks]] : []),
        [["1", 1], ["11", 11], ["12", 1], ["44", 11]]);
      const visits = comparison.performedScore.measures.map(({ number }) => number);
      const [first, second] = [score.measures.slice(0, 11), score.measures.slice(11)].map((reprise) => reprise.map(({ number }) => number));
      assert.deepEqual(visits, [...first, ...first, ...second, ...second]);
    }
    if (movement.id === "bwv1010-allemande") {
      assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 90 }]);
      assert.deepEqual(score.measures.flatMap(({ number, durationTicks, implicit }) =>
        implicit ? [[number, durationTicks]] : []), [["1", 4], ["17", 28], ["18", 4], ["42", 28]]);
      const numbers = score.measures.map(({ number }) => number);
      const first = numbers.slice(0, 17);
      const second = numbers.slice(17);
      assert.deepEqual(comparison.performedScore.measures.map(({ number }) => number), [...first, ...first, ...second, ...second]);
    }
    if (movement.id === "bwv1009-bourree") {
      const numbers = score.measures.map(({ number }) => number);
      const reprises = [[0, 9], [9, 30], [30, 39], [39, 56]].flatMap(([start, end]) => {
        const bars = numbers.slice(start, end);
        return [...bars, ...bars];
      });
      assert.deepEqual(comparison.performedScore.measures.map(({ number }) => number),
        [...reprises, ...numbers.slice(0, 30)], "The da capo returns to Bourrée I once and stops before Bourrée II");
    }
  });
}
