import assert from "node:assert/strict";
import { test } from "node:test";
import { canonicalJson, readPerformanceHashes, sha256 } from "../scripts/corpus-baseline.js";
import { movements, parseWorkSource, performanceForMovement, readMovementScore, works, type WorkSource } from "../scripts/corpus.js";
import { decodeScoreIRBase64, encodeScoreIRBase64 } from "../src/compact-score.js";
import { isStrictVerification } from "../src/work-catalog.js";

const concerto = works.find(({ workId }) => workId === "bwv1043");
assert.ok(concerto, "BWV 1043 is missing from the catalogue");
const vivace = movements.find(({ id }) => id === "bwv1043-vivace");
assert.ok(vivace, "Vivace is missing from the playable movements");

test("BWV 1043 lists all three Tier 1 movements in order and defaults to Vivace", () => {
  assert.equal(concerto.survival, "complete");
  assert.equal(concerto.availability, "playable");
  assert.equal(concerto.defaultMovementId, "vivace");
  assert.deepEqual(concerto.movements.map(({ movementId, availability, verification }) =>
    [movementId, availability, verification?.tier, isStrictVerification(verification)]), [
    ["vivace", "playable", 1, true],
    ["largo-ma-non-tanto", "playable", 1, true],
    ["allegro", "playable", 1, true],
  ]);
  assert.deepEqual(movements.filter(({ workId }) => workId === concerto.workId).map(({ id }) => id),
    ["bwv1043-vivace", "bwv1043-largo-ma-non-tanto", "bwv1043-allegro"]);
  for (const movement of concerto.movements.slice(1)) {
    assert.equal(movement.score?.conversion?.sources[0].file, "musescore-3524781.mxl");
    assert.equal(movement.referenceMidi?.conversion?.sources[0].file, "musescore-3524781.mid");
  }
});

test("the compact Vivace round-trips written parts and the frozen six-part performance", () => {
  const score = readMovementScore(vivace);
  const decoded = decodeScoreIRBase64(encodeScoreIRBase64(score));
  assert.deepEqual(decoded, score);
  const performance = performanceForMovement(decoded, vivace);
  const parts = score.parts?.map(({ id }) => id);
  assert.deepEqual(parts, ["P1", "P2", "P3", "P4", "P5", "P6"]);
  assert.ok(performance.voices);
  assert.deepEqual(performance.voices.map(({ id, partId }) => [id, partId]), parts.map((id) => [id, id]));
  assert.ok(performance.notes.every(({ partId, voiceId }) => partId !== undefined && partId === voiceId && parts.includes(partId)));
  assert.equal(performance.notes.length, 3491);
  assert.equal(sha256(canonicalJson(performance)), readPerformanceHashes()[vivace.id]);
});

test("conversion source records require locked inputs and a safe recipe", () => {
  const manifest = JSON.parse(concerto.manifest.toString("utf8")) as WorkSource;
  const conversion = manifest.movements[0].score?.conversion;
  assert.ok(conversion);
  const withConversion = (change: Partial<typeof conversion>) => ({
    ...manifest,
    movements: manifest.movements.map((movement, index) => index === 0
      ? { ...movement, score: { ...movement.score, conversion: { ...conversion, ...change } } }
      : movement),
  });
  assert.throws(() => parseWorkSource(withConversion({ sources: [] })), /Missing .* score conversion sources or steps/);
  assert.throws(() => parseWorkSource(withConversion({ recipe: { ...conversion.recipe, file: "../recipe.py" } })),
    /Unsafe .* score conversion recipe/);
  assert.throws(() => parseWorkSource(withConversion({ recipe: { ...conversion.recipe, sha256: "unlocked" } })),
    /Invalid .* score conversion recipe SHA-256/);
});
