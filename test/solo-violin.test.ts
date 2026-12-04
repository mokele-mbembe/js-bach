import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { compareSourceAttacks, describeMidiDifferences, verifyCollapsedMidiUnisons } from "../scripts/source-attacks.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { midiPitch, type MeasureIR } from "../src/score-ir.js";
import { expandWrittenRepeats } from "../src/score-repeats.js";

const collection = "Sonatas and Partitas for Solo Violin";
const catalogue = [
  ["bwv1001", "sonata", "G minor", ["adagio", "fuga", "siciliana", "presto"]],
  ["bwv1002", "partita", "B minor", ["allemanda", "allemanda-double", "corrente", "corrente-double", "sarabande",
    "sarabande-double", "tempo-di-borea", "tempo-di-borea-double"]],
  ["bwv1003", "sonata", "A minor", ["grave", "fuga", "andante", "allegro"]],
  ["bwv1004", "partita", "D minor", ["allemanda", "corrente", "sarabanda", "giga", "ciaccona"]],
  ["bwv1005", "sonata", "C major", ["adagio", "fuga", "largo", "allegro-assai"]],
  ["bwv1006", "partita", "E major", ["preludio", "loure", "gavotte-en-rondeau", "menuet", "bourree", "gigue"]],
] as const;
const violinWorks = new Set<string>(catalogue.map(([workId]) => workId));
const violinMovements = movements.filter(({ workId }) => violinWorks.has(workId));

test("the six solo violin works list all thirty-one logical movements in printed order", () => {
  assert.deepEqual(works.filter((work) => work.collection === collection).map(({ workId }) => workId).sort(),
    catalogue.map(([workId]) => workId));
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

test("the admitted solo violin scores round-trip with reviewed source fields and preserved principal attacks", () => {
  assert.ok(violinMovements.length > 0);
  for (const movement of violinMovements) {
    assert.ok(isTier1Movement(movement), movement.id);
    const score = readMovementScore(movement, { onSourceFeatures: ({ features }) => {
      assert.deepEqual(features.filter(({ disposition }) => disposition === "unreviewed"), [], movement.id);
    } });
    assert.deepEqual(decodeScoreIR(encodeScoreIR(score)), score, movement.id);
    const comparison = compareSourceAttacks(score, readCorpusFile(movement.referenceMidi), movement.referenceMidi);
    assert.deepEqual(comparison.scoreOnly, [], movement.id);
    verifyCollapsedMidiUnisons(comparison, movement.expected.collapsedMidiUnisons ?? []);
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

test("BWV 1006 Preludio retains the E-major opening rest and the full cadence before Loure", () => {
  const score = violinScore("bwv1006-preludio");
  const first = score.measures[0];
  const last = score.measures.at(-1)!;
  assert.equal(score.measures.length, 138);
  assert.deepEqual(first.attributeChanges?.flatMap(({ meters }) => meters ?? []), [
    { groups: [{ beats: [3], beatType: 4 }] },
  ]);
  assert.equal(first.attributeChanges?.flatMap(({ keys }) => keys ?? [])[0]?.fifths, 4);
  assert.deepEqual(pitches(first, 0), []);
  assert.deepEqual(pitches(first, score.ticksPerQuarter / 2), [88]);
  assert.deepEqual(pitches(first), [88, 87, 88, 83, 80, 83]);
  assert.deepEqual(pitches(last), [64, 68, 71, 75, 76, 80, 83, 87, 88]);
  assert.equal(expandWrittenRepeats(score).measures.length, 138);
});

test("BWV 1006 Bourrée and Gigue retain both of their printed reprises", () => {
  for (const [id, writtenBars, attacks, endings] of [
    ["bwv1006-bourree", 38, 550, ["16", "36"]],
    ["bwv1006-gigue", 34, 666, ["16", "32"]],
  ] as const) {
    const movement = movements.find((entry) => entry.id === id);
    assert.ok(movement && isTier1Movement(movement), id);
    const score = readMovementScore(movement);
    assert.equal(score.measures.length, writtenBars, id);
    assert.deepEqual(score.measures.filter(({ repeatEnd }) => repeatEnd).map(({ number }) => number), endings, id);
    const comparison = compareSourceAttacks(score, readCorpusFile(movement.referenceMidi), movement.referenceMidi);
    assert.equal(comparison.performedScore.measures.length, 2 * writtenBars, id);
    assert.equal(comparison.attacks.length, attacks, id);
    assert.deepEqual(comparison.reference.attackCounts, comparison.scoreAttackCounts, id);
  }
  const gigueEnding = violinScore("bwv1006-gigue").measures.at(-1)!;
  assert.deepEqual(gigueEnding.barlineFermatas?.map(({ location, offsetTicks, mark }) => [location, offsetTicks, mark.kind]),
    [["right", gigueEnding.durationTicks, "fermata"]]);
});

test("BWV 1006 reference excerpts preserve native events outside the one silent Bourrée pause", () => {
  function timedEvents(data: Uint8Array) {
    const { header, tracks } = parseMidi(data);
    assert.equal(header.ticksPerBeat, 480);
    assert.equal(tracks.length, 1);
    let tick = 0;
    return tracks[0].map(({ deltaTime, ...event }) => ({ tick: tick += deltaTime, event }))
      .filter(({ event }) => event.type !== "endOfTrack");
  }
  const original = timedEvents(readFileSync(new URL("../../corpus/bwv1006/musemeister-partita.mid", import.meta.url)));
  const pauseStart = 842_160;
  const pauseEnd = 842_400;
  assert.deepEqual(original.filter(({ tick }) => pauseStart <= tick && tick < pauseEnd), [
    { tick: pauseStart, event: { type: "setTempo", meta: true, microsecondsPerBeat: 2_000_000 } },
  ]);
  for (const [id, start, end] of [
    ["bwv1006-preludio", 0, 198_720], ["bwv1006-bourree", 742_320, 880_800], ["bwv1006-gigue", 881_040, 973_200],
  ] as const) {
    const movement = movements.find((entry) => entry.id === id);
    assert.ok(movement && isTier1Movement(movement), id);
    const expected = original.filter(({ tick }) => start <= tick && tick < end && !(pauseStart <= tick && tick < pauseEnd))
      .map(({ tick, event }) => ({ tick: tick - start - (id === "bwv1006-bourree" && tick >= pauseEnd ? pauseEnd - pauseStart : 0), event }));
    assert.deepEqual(timedEvents(readCorpusFile(movement.referenceMidi)), expected, id);
  }
});

test("BWV 1004 Sarabanda's MIDI ornaments resolve to the four marked bars and first ending", () => {
  const movement = movements.find(({ id }) => id === "bwv1004-sarabanda");
  assert.ok(movement && isTier1Movement(movement));
  const comparison = compareSourceAttacks(readMovementScore(movement), readCorpusFile(movement.referenceMidi), movement.referenceMidi);
  const { differences } = describeMidiDifferences(comparison.comparisonScore, comparison.toMidiTick, comparison.midiOnly);
  const byMeasure = new Map<string, number>();
  for (const { ornaments } of differences) {
    assert.equal(ornaments.length, 1);
    const [{ measure, kind }] = ornaments;
    assert.equal(kind, "trill-mark");
    byMeasure.set(measure, (byMeasure.get(measure) ?? 0) + 1);
  }
  assert.deepEqual([...byMeasure], [
    ["4", 10], ["9", 23], ["13", 30], ["17", 22], ["X1", 23],
  ]);
});

test("BWV 1005 Allegro assai visits both printed reprises twice", () => {
  const score = violinScore("bwv1005-allegro-assai");
  assert.equal(score.measures.length, 102);
  assert.deepEqual(pitches(score.measures[0]).slice(0, 4), [72, 74, 76, 77]);
  assert.deepEqual(pitches(score.measures[80]).slice(-3), [76, 74, 72]);
  assert.deepEqual(pitches(score.measures[92], score.ticksPerQuarter / 4), [79]);
  assert.deepEqual(score.measures.filter(({ repeatEnd }) => repeatEnd).map(({ number }) => number), ["42", "102"]);
  assert.equal(expandWrittenRepeats(score).measures.length, 204);
  assert.equal(pitches(score.measures[101]).at(-1), 60);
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
