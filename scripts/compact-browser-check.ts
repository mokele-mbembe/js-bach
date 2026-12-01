import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { encodeScoreIRBase64 } from "../src/compact-score.js";
import type { MovementVoiceMapping } from "../src/score-voices.js";
import { readPerformanceHashes } from "./corpus-baseline.js";
import { movements, readMovementScore } from "./corpus.js";

const baseline = readPerformanceHashes();
const movementIds = Object.keys(baseline);
const byId = new Map(movements.map((movement) => [movement.id, movement]));
const samples = movementIds.map((id) => {
  const movement = byId.get(id);
  assert.ok(movement, `Missing movement ${id}`);
  const { voices, voiceOverrides, noteOverrides } = movement;
  const mapping: MovementVoiceMapping = { id, voices, voiceOverrides, noteOverrides };
  return { mapping, score: encodeScoreIRBase64(readMovementScore(movement)) };
});

const dist = new URL("../", import.meta.url);
const origin = "http://127.0.0.1:32101";
const samplesPerMovement = 7;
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

  const results = await page.evaluate(async ({ samples, samplesPerMovement, origin }) => {
    const { canonicalJson } = await import(`${origin}/scripts/canonical-json.js`) as typeof import("./canonical-json.js");
    const { decodeScoreIRBase64 } = await import(`${origin}/src/compact-score.js`) as typeof import("../src/compact-score.js");
    const { performanceForMovement } = await import(`${origin}/src/score-voices.js`) as typeof import("../src/score-voices.js");
    const encoder = new TextEncoder();
    const results = [];
    for (const { mapping, score } of samples) {
      const compile = () => performanceForMovement(decodeScoreIRBase64(score), mapping);
      let compiled = compile();
      const timings = [];
      for (let index = 0; index < samplesPerMovement; index++) {
        const start = performance.now();
        compiled = compile();
        timings.push(performance.now() - start);
      }
      timings.sort((a, b) => a - b);
      const digest = await crypto.subtle.digest("SHA-256", encoder.encode(canonicalJson(compiled)));
      const performanceSha256 = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      results.push({
        id: mapping.id, notes: compiled.notes.length, performanceSha256,
        medianDecodeCompileMs: timings[Math.floor(timings.length / 2)],
      });
    }
    return results;
  }, { samples, samplesPerMovement, origin });
  assert.deepEqual(results.map(({ id }) => id), movementIds, "Check the complete performance baseline");
  const mismatches = results.filter(({ id, performanceSha256 }) =>
    performanceSha256 !== baseline[id],
  ).map(({ id }) => id);
  assert.deepEqual(mismatches, [], "Compact score performances differ from the frozen baseline in Chromium");

  const medians = results.map(({ medianDecodeCompileMs }) => medianDecodeCompileMs).sort((a, b) => a - b);
  const middle = Math.floor(medians.length / 2);
  const median = medians.length % 2 === 0 ? (medians[middle - 1] + medians[middle]) / 2 : medians[middle];
  const report = new URL("compact-browser-report.json", dist);
  writeFileSync(report, `${JSON.stringify({
    browserVersion: browser.version(),
    movementCount: results.length,
    warmupsPerMovement: 1,
    samplesPerMovement,
    decodeCompileMsAcrossMovements: { min: medians[0], median, max: medians.at(-1) },
    movements: results,
  }, null, 2)}\n`);
  console.log(
    `Chromium decoded and compiled ${results.length} compact scores with matching legacy Performance hashes. Report at ${fileURLToPath(report)}`,
  );
} finally {
  await browser.close();
}
