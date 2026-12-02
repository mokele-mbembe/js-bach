import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { arch, cpus, platform } from "node:os";
import { fileURLToPath } from "node:url";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import { chromium } from "playwright";
import { encodeScoreIRBase64 } from "../src/compact-score.js";
import type { MovementVoiceMapping } from "../src/score-voices.js";
import { readPerformanceHashes, wtcMovementIds } from "./corpus-baseline.js";
import { movements, readMovementScore } from "./corpus.js";

const baseline = readPerformanceHashes();
const movementIds = Object.keys(baseline);
const byId = new Map(movements.map((movement) => [movement.id, movement]));
const samples = movementIds.map((id) => {
  const movement = byId.get(id);
  assert.ok(movement, `Missing movement ${id}`);
  const { voices, voiceOverrides, noteOverrides } = movement;
  const mapping: MovementVoiceMapping = { id, voices, voiceOverrides, noteOverrides };
  return { mapping, workId: movement.workId, score: encodeScoreIRBase64(readMovementScore(movement)) };
});

const dist = new URL("../", import.meta.url);
const origin = "http://127.0.0.1:32101";
const warmupsPerMovement = 3;
const samplesPerMovement = 9;
const gzipLevel = 9;
const brotliQuality = 11;
const browser = await chromium.launch({ channel: process.env.JS_BACH_BROWSER_CHANNEL });
try {
  const page = await browser.newPage();
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/") {
      return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Compact score check</title>" });
    }
    if (/^\/src\/[a-z-]+\.js$/.test(url.pathname) || url.pathname === "/scripts/canonical-json.js") {
      return route.fulfill({ contentType: "text/javascript", path: fileURLToPath(new URL(url.pathname.slice(1), dist)) });
    }
    return route.fulfill({ status: 404 });
  });
  assert.ok((await page.goto(origin))?.ok(), "Open the Chromium fixture");

  const results = await page.evaluate(async ({ samples, samplesPerMovement, warmupsPerMovement, origin }) => {
    const { canonicalJson } = await import(`${origin}/scripts/canonical-json.js`) as typeof import("./canonical-json.js");
    const { decodeScoreIRBase64 } = await import(`${origin}/src/compact-score.js`) as typeof import("../src/compact-score.js");
    const { performanceForMovement } = await import(`${origin}/src/score-voices.js`) as typeof import("../src/score-voices.js");
    const encoder = new TextEncoder();
    const results = [];
    for (const { mapping, score } of samples) {
      const compile = () => performanceForMovement(decodeScoreIRBase64(score), mapping);
      for (let index = 0; index < warmupsPerMovement; index++) compile();
      const decodeTimings: number[] = [];
      const compileTimings: number[] = [];
      const totalTimings: number[] = [];
      for (let index = 0; index < samplesPerMovement; index++) {
        const start = performance.now();
        const decoded = decodeScoreIRBase64(score);
        const parsed = performance.now();
        performanceForMovement(decoded, mapping);
        const end = performance.now();
        decodeTimings.push(parsed - start);
        compileTimings.push(end - parsed);
        totalTimings.push(end - start);
      }
      const median = (timings: number[]) => timings.sort((a, b) => a - b)[Math.floor(timings.length / 2)];
      const compiled = compile();
      const digest = await crypto.subtle.digest("SHA-256", encoder.encode(canonicalJson(compiled)));
      const performanceSha256 = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      results.push({
        id: mapping.id, notes: compiled.notes.length, performanceSha256,
        medianDecodeMs: median(decodeTimings), medianCompileMs: median(compileTimings), medianDecodeCompileMs: median(totalTimings),
      });
    }
    return results;
  }, { samples, samplesPerMovement, warmupsPerMovement, origin });
  assert.deepEqual(results.map(({ id }) => id), movementIds, "Check the complete performance baseline");
  const mismatches = results.filter(({ id, performanceSha256 }) =>
    performanceSha256 !== baseline[id],
  ).map(({ id }) => id);
  assert.deepEqual(mismatches, [], "Compact score performances differ from the frozen baseline in Chromium");

  const bySample = new Map([
    ["bwv1007", "BWV 1007 · Cello Suite No. 1"], ["bwv1043-vivace", "BWV 1043 · Vivace"],
    ["bwv232-kyrie-eleison-ii", "BWV 232 · Kyrie eleison II"], ["bwv639-chorale", "BWV 639 · Ich ruf zu dir"],
  ]);
  const wtc = new Set<string>(wtcMovementIds);
  const profiled = results.map((result, index) => {
    const { workId, score } = samples[index];
    const binary = Buffer.from(score, "base64");
    const compressed = brotliCompressSync(binary, {
      params: { [constants.BROTLI_PARAM_QUALITY]: brotliQuality, [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_GENERIC },
    });
    const family = wtc.has(result.id) ? "Well-Tempered Clavier" : bySample.get(workId) ?? bySample.get(result.id) ?? "Additional works";
    return { ...result, workId, family,
      bytes: { raw: binary.length, gzip: gzipSync(binary, { level: gzipLevel }).length, brotli: compressed.length } };
  });
  const duration = (rows: readonly (typeof profiled)[number][]) => {
    const medians = rows.map(({ medianDecodeCompileMs }) => medianDecodeCompileMs).sort((a, b) => a - b);
    const middle = Math.floor(medians.length / 2);
    const median = medians.length % 2 === 0 ? (medians[middle - 1] + medians[middle]) / 2 : medians[middle];
    return { min: medians[0], median, max: medians.at(-1) };
  };
  const families = ["Well-Tempered Clavier", ...bySample.values()].map((family) => {
    const rows = profiled.filter((movement) => movement.family === family);
    assert.ok(rows.length > 0, `Missing Schema v1 benchmark family ${family}`);
    const bytes = rows.reduce((total, row) => ({
      raw: total.raw + row.bytes.raw, gzip: total.gzip + row.bytes.gzip, brotli: total.brotli + row.bytes.brotli,
    }), { raw: 0, gzip: 0, brotli: 0 });
    return { family, movementCount: rows.length, bytes, decodeCompileMs: duration(rows) };
  });
  const report = new URL("compact-browser-report.json", dist);
  writeFileSync(report, `${JSON.stringify({
    browserVersion: browser.version(),
    platform: `${platform()} ${arch()}`, cpu: cpus()[0]?.model, nodeVersion: process.version,
    compression: { gzipLevel, brotliQuality, brotliMode: "generic", independentlyPerMovement: true },
    movementCount: results.length,
    warmupsPerMovement,
    samplesPerMovement,
    decodeCompileMsAcrossMovements: duration(profiled),
    families,
    movements: profiled,
  }, null, 2)}\n`);
  console.log(
    `Chromium decoded and compiled ${results.length} compact scores with matching legacy Performance hashes. Report at ${fileURLToPath(report)}`,
  );
} finally {
  await browser.close();
}
