import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { isTier1Movement, movements, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { compareSourceAttacks } from "../scripts/source-attacks.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { midiPitch, type MeasureIR } from "../src/score-ir.js";
import { expandWrittenRepeats } from "../src/score-repeats.js";

const collection = "Sonatas and Partitas for Solo Violin";
const catalogue = [
  ["bwv1001", "sonata", "G minor", ["adagio", "fuga", "siciliana", "presto"]],
  ["bwv1002", "partita", "B minor", ["allemanda", "allemanda-double", "corrente", "corrente-double", "sarabande",
    "sarabande-double", "tempo-di-borea", "tempo-di-borea-double"]],
  ["bwv1003", "sonata", "A minor", ["grave", "fuga", "andante", "allegro"]],
] as const;
const violinWorks = new Set<string>(catalogue.map(([workId]) => workId));
const violinMovements = movements.filter(({ workId }) => violinWorks.has(workId));

test("the first three solo violin works list all sixteen movements in printed order", () => {
  for (const [workId, genre, key, movementIds] of catalogue) {
    const work = works.find((entry) => entry.workId === workId);
    assert.ok(work, workId);
    assert.equal(work.collection, collection);
    assert.equal(work.genre, genre);
    assert.equal(work.key, key);
    assert.deepEqual(work.instrumentation, ["violin"]);
    assert.deepEqual(work.movements.map(({ movementId }) => movementId), movementIds);
    const firstPlayable = work.movements.find(({ availability }) => availability === "playable");
    assert.equal(work.defaultMovementId, firstPlayable?.movementId);
    assert.equal(work.availability, firstPlayable ? "playable" : "unavailable");
    for (const movement of work.movements) {
      if (movement.availability === "playable") {
        assert.equal(movement.verification?.tier, 1, movement.id);
      } else {
        assert.equal(movement.score, undefined, movement.id);
        assert.equal(movement.referenceMidi, undefined, movement.id);
        assert.ok(movement.verification?.tier === 3 && movement.verification.pending.some(({ measure }) => measure), movement.id);
      }
    }
  }
});

test("the admitted solo violin scores match their reference MIDI attack multisets", () => {
  assert.ok(violinMovements.length > 0);
  for (const movement of violinMovements) {
    assert.ok(isTier1Movement(movement), movement.id);
    const score = readMovementScore(movement);
    assert.deepEqual(decodeScoreIR(encodeScoreIR(score)), score, movement.id);
    const comparison = compareSourceAttacks(score, readCorpusFile(movement.referenceMidi), movement.referenceMidi);
    assert.deepEqual(comparison.scoreAttackCounts, comparison.reference.attackCounts, movement.id);
  }
});

test("solo violin Node excerpt recipes reproduce the locked prepared assets", () => {
  const recipes = new Map<string, Set<string>>();
  for (const movement of violinMovements) {
    for (const asset of [movement.score, movement.referenceMidi]) {
      if (!asset?.conversion?.recipe.file.endsWith(".mjs")) continue;
      const url = new URL(asset.conversion.recipe.file, asset.url);
      const files = recipes.get(url.href) ?? new Set<string>();
      files.add(asset.file);
      recipes.set(url.href, files);
    }
  }
  assert.ok(recipes.size > 0);
  for (const [recipe, files] of recipes) {
    const directory = mkdtempSync(join(tmpdir(), "js-bach-violin-excerpt-"));
    try {
      execFileSync(process.execPath, [fileURLToPath(recipe), directory]);
      for (const file of files) {
        assert.deepEqual(readFileSync(join(directory, file)), readFileSync(new URL(file, recipe)), file);
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }
});

function violinScore(id: string) {
  const movement = movements.find((entry) => entry.id === id);
  assert.ok(movement && isTier1Movement(movement), id);
  return readMovementScore(movement);
}

function pitches({ events }: MeasureIR, offset?: number): number[] {
  return events.flatMap((event) => event.kind === "note" && !event.grace &&
    (offset === undefined || event.offsetTicks === offset) ? [midiPitch(event.pitch)] : []);
}

test("BWV 1001 Siciliana retains the written 12/8 and the closing four-note chord", () => {
  const score = violinScore("bwv1001-siciliana");
  assert.equal(score.measures.length, 20);
  assert.deepEqual(score.measures[0].attributeChanges?.flatMap(({ meters }) => meters ?? []), [
    { groups: [{ beats: [12], beatType: 8 }] },
  ]);
  assert.deepEqual([0, 3 / 4, 1].flatMap((quarters) => pitches(score.measures[0], quarters * score.ticksPerQuarter)), [58, 62, 65]);
  assert.deepEqual(pitches(score.measures[10], 0).sort((a, b) => a - b), [76, 82]);
  assert.deepEqual(pitches(score.measures[19], 0).sort((a, b) => a - b), [58, 65, 75, 81]);
});

test("BWV 1002 preserves the Sarabande and Borea Doubles' independent reprise structures", () => {
  const sarabande = violinScore("bwv1002-sarabande-double");
  assert.deepEqual(sarabande.measures[0].attributeChanges?.flatMap(({ meters }) => meters ?? []), [
    { groups: [{ beats: [9], beatType: 8 }] },
  ]);
  assert.deepEqual(pitches(sarabande.measures[0]).slice(0, 3), [71, 74, 78]);
  assert.deepEqual(sarabande.measures.filter(({ repeatEnd }) => repeatEnd).map(({ number }) => number), ["8", "32"]);
  assert.equal(expandWrittenRepeats(sarabande).measures.length, 64);
  assert.deepEqual(pitches(sarabande.measures.at(-1)!), [59, 62, 66, 71, 74, 78, 83]);

  const borea = violinScore("bwv1002-tempo-di-borea-double");
  const secondReprise = borea.measures.find(({ number }) => number === "X1");
  assert.ok(secondReprise?.repeatStart);
  assert.deepEqual(borea.measures[0].attributeChanges?.flatMap(({ meters }) => meters ?? []), [
    { groups: [{ beats: [2], beatType: 2 }] },
  ]);
  assert.deepEqual(pitches(secondReprise, borea.ticksPerQuarter).sort((a, b) => a - b), [74, 78]);
  assert.equal(expandWrittenRepeats(borea).measures.length, 140);
  assert.deepEqual(pitches(borea.measures.at(-1)!), [59]);
});

test("the Mutopia Doubles preserve BGA pitch readings and both reprises", () => {
  const allemanda = violinScore("bwv1002-allemanda-double");
  const corrente = violinScore("bwv1002-corrente-double");
  const allemanda7 = allemanda.measures.find(({ number }) => number === "7");
  const corrente7 = corrente.measures.find(({ number }) => number === "7");
  const corrente65 = corrente.measures.find(({ number }) => number === "65");
  assert.ok(allemanda7 && corrente7 && corrente65);
  assert.deepEqual(pitches(allemanda7, 1.5 * allemanda.ticksPerQuarter), [67]);
  assert.equal(pitches(corrente7).at(-1), 69);
  assert.equal(pitches(corrente65).at(-1), 62);
  for (const [score, written, endings] of [[allemanda, 26, ["12", "24"]], [corrente, 82, ["32", "80"]]] as const) {
    assert.equal(score.measures.length, written);
    assert.equal(score.measures[0].implicit, true);
    assert.deepEqual(score.measures.filter(({ repeatEnd }) => repeatEnd).map(({ number }) => number), endings);
    assert.equal(expandWrittenRepeats(score).measures.length, 2 * written);
  }
});
