import assert from "node:assert/strict";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { cpus, release } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { brotliCompressSync, brotliDecompressSync, constants, gunzipSync, gzipSync } from "node:zlib";
import { decodeScoreIR, decodeScoreIRBase64, encodeScoreIR, encodeScoreIRBase64 } from "../src/compact-score.js";
import type { Performance } from "../src/performance.js";
import { decodePlayback, type PlaybackAsset } from "../src/playback-asset.js";
import type { ScoreIR } from "../src/score-ir.js";
import { performanceForMovement } from "../src/score-voices.js";
import { canonicalJson, readBaseline, sha256, wtcMovementIds, type BaselineEntry } from "./corpus-baseline.js";
import { currentCorpus } from "./corpus-output.js";
import { movements, readMovementScore } from "./corpus.js";

type Movement = (typeof movements)[number];

export function compactMovementCases(): { movement: Movement; expected: BaselineEntry }[] {
  const baseline = readBaseline();
  const byId = new Map(movements.map((movement) => [movement.id, movement]));
  assert.deepEqual(Object.keys(baseline.movements).sort(), [...wtcMovementIds].sort(), "Expected the 96-movement baseline");
  return wtcMovementIds.map((id) => {
    const movement = byId.get(id);
    assert.ok(movement, `Missing corpus movement ${id}`);
    return { movement, expected: baseline.movements[id] };
  });
}

export function validateCompactMovement(movement: Movement, expected: BaselineEntry) {
  const { id } = movement;
  const original = readMovementScore(movement);
  const json = canonicalJson(original);
  assert.equal(sha256(json), expected.scoreIrSha256, `${id} differs from the written Score IR baseline`);
  const binary = encodeScoreIR(original);
  const decoded = decodeScoreIR(binary);
  assert.deepEqual(decoded, original, `${id} compact binary changed a Score IR field`);
  assert.deepEqual(encodeScoreIR(decoded), binary, `${id} compact binary did not re-encode deterministically`);
  const base64 = encodeScoreIRBase64(original);
  assert.equal(base64, Buffer.from(binary).toString("base64"), `${id} Base64 did not carry the exact binary bytes`);
  assert.deepEqual(decodeScoreIRBase64(base64), original, `${id} compact Base64 changed a Score IR field`);
  const performance = performanceForMovement(decoded, movement);
  assert.equal(sha256(canonicalJson(performance)), expected.performanceSha256, `${id} changed the legacy Performance`);
  return { json, binary, base64, performance };
}

const warmups = 3;
const samples = 9;
const gzipLevel = 9;
const brotliQuality = 11;
const decoder = new TextDecoder();
const esmPrefix = 'export default "';
const esmSuffix = '";\n';
const encodings = ["raw", "gzip", "brotli"] as const;
const formatNames = {
  scoreIrJson: "Score IR JSON",
  compactBinary: "Compact binary",
  compactBase64: "Compact Base64",
  compactBase64Esm: "Compact Base64 ESM",
  legacyPlaybackJson: "Legacy playback JSON",
};
const formats = Object.keys(formatNames) as (keyof typeof formatNames)[];

function statistics(values: number[]) {
  const ordered = [...values].sort((a, b) => a - b);
  const midpoint = ordered.length / 2;
  return {
    min: ordered[0],
    median: Number.isInteger(midpoint) ? (ordered[midpoint - 1] + ordered[midpoint]) / 2 : ordered[Math.floor(midpoint)],
    max: ordered.at(-1)!,
  };
}

function time(run: () => Performance, expectedNotes: number) {
  for (let index = 0; index < warmups; index++) run();
  return statistics(Array.from({ length: samples }, () => {
    const start = performance.now();
    const score = run();
    const elapsed = performance.now() - start;
    assert.equal(score.notes.length, expectedNotes);
    return elapsed;
  }));
}

function measure(data: Uint8Array, brotliMode: number, compile: (data: Uint8Array) => Performance, expectedNotes: number) {
  const gzip = gzipSync(data, { level: gzipLevel });
  const brotli = brotliCompressSync(data, {
    params: { [constants.BROTLI_PARAM_QUALITY]: brotliQuality, [constants.BROTLI_PARAM_MODE]: brotliMode },
  });
  return {
    bytes: { raw: data.byteLength, gzip: gzip.byteLength, brotli: brotli.byteLength },
    durationMs: {
      raw: time(() => compile(data), expectedNotes),
      gzip: time(() => compile(gunzipSync(gzip)), expectedNotes),
      brotli: time(() => compile(brotliDecompressSync(brotli)), expectedNotes),
    },
  };
}

function measureMovement(movement: Movement, expected: BaselineEntry, corpus: URL) {
  const { workId, id } = movement;
  const { json, binary, base64, performance: compiled } = validateCompactMovement(movement, expected);
  const notes = compiled.notes.length;
  const compiler = (score: ScoreIR) => performanceForMovement(score, movement);
  const legacy = readFileSync(new URL(`${workId}/${id}.playback.json`, corpus));
  assert.equal(legacy.length, expected.legacyPlaybackBytes, `${id} changed the legacy playback file length`);
  assert.equal(sha256(legacy), expected.legacyPlaybackSha256, `${id} changed the legacy playback file`);
  const unpackLegacy = (data: Uint8Array) => decodePlayback(JSON.parse(decoder.decode(data)) as PlaybackAsset);
  assert.deepEqual(unpackLegacy(legacy), compiled, `${id} altered the packed legacy Performance`);
  const textMode = constants.BROTLI_MODE_TEXT;
  return {
    id,
    scoreIrJson: measure(Buffer.from(json), textMode, (data) => compiler(JSON.parse(decoder.decode(data)) as ScoreIR), notes),
    compactBinary: measure(binary, constants.BROTLI_MODE_GENERIC, (data) => compiler(decodeScoreIR(data)), notes),
    compactBase64: measure(Buffer.from(base64), textMode, (data) => compiler(decodeScoreIRBase64(decoder.decode(data))), notes),
    compactBase64Esm: measure(Buffer.from(`${esmPrefix}${base64}${esmSuffix}`), textMode,
      (data) => compiler(decodeScoreIRBase64(decoder.decode(data).slice(esmPrefix.length, -esmSuffix.length))), notes),
    legacyPlaybackJson: measure(legacy, textMode, unpackLegacy, notes),
  };
}

function measureCorpus() {
  assert.equal(process.argv.length, 2, "Usage: npm run report:compact");
  const corpus = currentCorpus();
  assert.ok(corpus, "Build the legacy comparison inputs with npm run build:analysis");
  const rows = compactMovementCases().map(({ movement, expected }) => measureMovement(movement, expected, corpus));
  const summary = Object.fromEntries(formats.map((format) => [format, Object.fromEntries(encodings.map((encoding) => {
    const bytes = rows.map((row) => row[format].bytes[encoding]);
    return [encoding, {
      bytes: { total: bytes.reduce((sum, value) => sum + value, 0), ...statistics(bytes) },
      movementMedianDurationMs: statistics(rows.map((row) => row[format].durationMs[encoding].median)),
    }] as const;
  }))] as const));

  const output = new URL("../compact-score-report.json", import.meta.url);
  writeFileSync(output, `${JSON.stringify({
    movementCount: rows.length,
    legacyPreview: readBaseline().legacyPreview,
    environment: {
      node: process.version, v8: process.versions.v8, zlib: process.versions.zlib, brotli: process.versions.brotli,
      platform: process.platform, arch: process.arch, osRelease: release(), cpu: cpus()[0]?.model,
    },
    settings: {
      gzipLevel, brotliQuality, brotliModes: { compactBinary: "generic", textFormats: "text" },
      warmups, samples,
      byteScope: "Standalone payloads compressed separately per movement. Excludes module loader, decoder code, manifests, bundle and HTTP overhead.",
      scoreIrJson: "UTF-8 compact JSON with the same sorted object keys as the semantic baseline.",
      compactBase64: "UTF-8 Base64 data with no wrapper or newline.",
      compactBase64Esm: `UTF-8 ${JSON.stringify(esmPrefix)} + Base64 + ${JSON.stringify(esmSuffix)}.`,
      timingScope: [
        "In-memory payload to Performance. Includes score compilation and, where applicable, decompression, UTF-8 decoding, and Base64 decoding.",
        "Decoder and compiler checks run inside the timer.",
        "For Base64 ESM, timing also covers stripping the text wrapper.",
        "For legacy playback JSON, timing covers parsing and decoding the existing performed events.",
        "Independent comparisons and hash assertions, warmups, module loading and evaluation, I/O, network, playback, and compression are outside the timer.",
      ].join(" "),
      timingSummary: "Per-movement timings are min, median and max of the samples. Summary timings are min, median and max of those movement medians. Timing measurements are informational and vary by environment.",
    },
    summary,
    movements: rows,
  }, null, 2)}\n`);
  const markdown = [
    "## Compact Score IR experiment", "",
    "Bytes summed across 96 independently compressed movements. Median delay is the median of per-movement medians on the recorded Node host.", "",
    "Brotli uses generic mode for binary and text mode for JSON and Base64.", "",
    "| Representation | Raw (B) | gzip 9 (B) | Brotli 11 (B) | Median raw → Performance (ms) |",
    "| --- | ---: | ---: | ---: | ---: |",
    ...formats.map((format) => {
      const { raw, gzip, brotli } = summary[format];
      return `| ${formatNames[format]} | ${raw.bytes.total} | ${gzip.bytes.total} | ${brotli.bytes.total} | ${raw.movementMedianDurationMs.median.toFixed(3)} |`;
    }),
    "", "These are movement payload measurements. The npm package and Pages use compact modules. Legacy playback JSON is an analysis comparison input.", "",
  ].join("\n");
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown);
  console.log(markdown);
  console.log(`Report at ${fileURLToPath(output)}`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) measureCorpus();
