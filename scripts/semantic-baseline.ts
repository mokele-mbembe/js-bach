import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import type { SourceFeatureEntry, SourceFeatureReport } from "../src/source-features.js";
import { currentCorpus } from "./corpus-output.js";
import { movements, performanceForMovement, readMovementScore } from "./corpus.js";

interface BaselineEntry {
  scoreIrSha256: string;
  performanceSha256: string;
  legacyPlaybackSha256: string;
  legacyPlaybackBytes: number;
}

interface Baseline {
  legacyPreview: { version: string; revision: string; tarballIntegrity: string };
  movements: Record<string, BaselineEntry>;
}

const args = process.argv.slice(2);
const acceptScoreIr = args.includes("--accept-score-ir");
const checkPlayback = args.includes("--check-playback");
assert.equal(args.length, Number(acceptScoreIr) + Number(checkPlayback),
  "Usage: npm run baseline:semantic -- [--accept-score-ir] [--check-playback]");

const fixture = new URL("../../corpus/wtc-semantic-baseline.json", import.meta.url);
const report = new URL("../semantic-baseline.json", import.meta.url);
const root = fileURLToPath(new URL("../../", import.meta.url));
const baseline = JSON.parse(readFileSync(fixture, "utf8")) as Baseline;
const movementIds = Array.from({ length: 48 }, (_, index) => index + 846).flatMap((bwv) =>
  [`bwv${bwv}-prelude`, `bwv${bwv}-fugue`]);
const expectedIds = new Set(movementIds);
const byId = new Map(movements.filter(({ id }) => expectedIds.has(id)).map((movement) => [movement.id, movement]));
assert.deepEqual([...byId.keys()].sort(), [...movementIds].sort(), "Expected the complete 96-movement Well-Tempered Clavier");
assert.deepEqual(Object.keys(baseline.movements).sort(), [...movementIds].sort(), "Unexpected baseline movements");

function canonicalJson(data: unknown): string {
  return JSON.stringify(data, (_, value: unknown) => {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return value;
    const record = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(record).sort().map((key) => [key, record[key]]));
  });
}

function hash(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

const sourceInventories = new Map<string, SourceFeatureReport>();
const scores = movementIds.map((id) => {
  const movement = byId.get(id)!;
  const source = movement.score.url.href;
  const score = readMovementScore(movement, sourceInventories.has(source) ? undefined : {
    onSourceFeatures: (inventory) => { sourceInventories.set(source, inventory); },
  });
  const scoreIr = Buffer.from(canonicalJson(score), "utf8");
  const events = score.measures.flatMap(({ events }) => events);
  const writtenNotationCounts = {
    attributeChanges: score.measures.flatMap(({ attributeChanges }) => attributeChanges ?? []).length,
    implicitMeasures: score.measures.filter(({ implicit }) => implicit === true).length,
    chordContinuations: events.filter((event) => event.kind === "note" && event.chord === true).length,
    noteValues: events.filter(({ noteValue }) => noteValue !== undefined).length,
    timeModifications: events.filter(({ timeModification }) => timeModification !== undefined).length,
    eventFermatas: events.flatMap(({ notations }) => notations).filter(({ kind }) => kind === "fermata").length,
    barlineFermatas: score.measures.flatMap(({ barlineFermatas }) => barlineFermatas ?? []).length,
  };
  return {
    id, scoreIr, scoreIrSha256: hash(scoreIr), writtenNotationCounts,
    performanceSha256: hash(canonicalJson(performanceForMovement(score, movement))),
  };
});

function changed(field: "scoreIrSha256" | "performanceSha256"): string[] {
  return scores.flatMap((score) => score[field] === baseline.movements[score.id][field] ? [] : [score.id]);
}

const changedPerformance = changed("performanceSha256");
assert.ok(changedPerformance.length === 0, `Legacy Performance changed for ${changedPerformance.join(", ")}`);
if (checkPlayback) {
  const corpus = currentCorpus();
  assert.ok(corpus, "Build the corpus before passing --check-playback");
  const changedPlayback = movementIds.filter((id) => {
    const { bwv } = byId.get(id)!;
    const data = readFileSync(new URL(`bwv${bwv}/${id}.playback.json`, corpus));
    const { legacyPlaybackBytes, legacyPlaybackSha256 } = baseline.movements[id];
    return data.length !== legacyPlaybackBytes || hash(data) !== legacyPlaybackSha256;
  });
  assert.ok(changedPlayback.length === 0, `Legacy playback files changed for ${changedPlayback.join(", ")}`);
  console.log(`Verified ${movementIds.length} legacy playback files byte for byte.`);
}
const changedScoreIr = changed("scoreIrSha256");
if (acceptScoreIr) {
  for (const { id, scoreIrSha256 } of scores) baseline.movements[id].scoreIrSha256 = scoreIrSha256;
  writeFileSync(fixture, `${JSON.stringify(baseline, null, 2)}\n`);
  console.log(`Accepted ${changedScoreIr.length} Score IR hashes. Legacy Performance is unchanged.`);
} else {
  assert.ok(changedScoreIr.length === 0, `Score IR changed for ${changedScoreIr.join(", ")}`);
}

interface SourceFeatureSummary extends SourceFeatureEntry {
  files: number;
  example: SourceFeatureEntry["example"] & { file: string };
}

function summarizeSourceInventories() {
  assert.equal(sourceInventories.size, new Set([...byId.values()].map(({ score }) => score.url.href)).size,
    "Collect a feature inventory for every distinct MusicXML file");
  const features = new Map<string, SourceFeatureSummary>();
  const sources = [...sourceInventories].map(([source, { features: entries }]) => {
    const file = relative(root, fileURLToPath(source)).split(sep).join("/");
    const occurrences = { retained: 0, "layout-drop": 0, deferred: 0, unreviewed: 0 };
    for (const entry of entries) {
      const key = `${entry.path}\t${entry.disposition}`;
      const existing = features.get(key);
      if (existing) {
        existing.count += entry.count;
        existing.files++;
      } else {
        features.set(key, { ...entry, files: 1, example: { file, ...entry.example } });
      }
      occurrences[entry.disposition] += entry.count;
    }
    return { file, paths: new Set(entries.map(({ path }) => path)).size, occurrences };
  });
  const pathsByDisposition = { retained: 0, "layout-drop": 0, deferred: 0, unreviewed: 0 };
  const occurrencesByDisposition = { ...pathsByDisposition };
  const orderedFeatures = [...features.keys()].sort().map((key) => features.get(key)!);
  for (const { disposition, count } of orderedFeatures) {
    pathsByDisposition[disposition]++;
    occurrencesByDisposition[disposition] += count;
  }
  return {
    sourceCount: sources.length,
    pathCount: new Set(orderedFeatures.map(({ path }) => path)).size,
    pathsByDisposition,
    occurrencesByDisposition,
    sources,
    features: orderedFeatures,
  };
}

const compression = { gzipLevel: 9, brotliQuality: 11, brotliMode: "text" } as const;
const brotliParams = {
  [constants.BROTLI_PARAM_QUALITY]: compression.brotliQuality,
  [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
};
const entries = scores.map(({ id, scoreIr, scoreIrSha256, performanceSha256, writtenNotationCounts }) => ({
  id, scoreIrSha256, performanceSha256, writtenNotationCounts,
  legacyPlaybackSha256: baseline.movements[id].legacyPlaybackSha256,
  legacyPlaybackBytes: baseline.movements[id].legacyPlaybackBytes,
  scoreIrBytes: {
    raw: scoreIr.length,
    gzip: gzipSync(scoreIr, { level: compression.gzipLevel }).length,
    brotli: brotliCompressSync(scoreIr, { params: brotliParams }).length,
  },
}));

const totals = entries.reduce((sum, entry) => ({
  legacyPlaybackBytes: sum.legacyPlaybackBytes + entry.legacyPlaybackBytes,
  scoreIrBytes: {
    raw: sum.scoreIrBytes.raw + entry.scoreIrBytes.raw,
    gzip: sum.scoreIrBytes.gzip + entry.scoreIrBytes.gzip,
    brotli: sum.scoreIrBytes.brotli + entry.scoreIrBytes.brotli,
  },
}), { legacyPlaybackBytes: 0, scoreIrBytes: { raw: 0, gzip: 0, brotli: 0 } });

writeFileSync(report, `${JSON.stringify({
  movementCount: scores.length,
  legacyPreview: baseline.legacyPreview,
  checkedPlaybackFiles: checkPlayback,
  compression: { ...compression, node: process.version, zlib: process.versions.zlib, brotli: process.versions.brotli },
  totals,
  sourceInventory: summarizeSourceInventories(),
  movements: entries,
}, null, 2)}\n`);
console.log(`Verified Score IR and legacy Performance for ${scores.length} movements. Report at ${fileURLToPath(report)}`);
