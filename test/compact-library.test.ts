import assert from "node:assert/strict";
import { test } from "node:test";
import type { CompactMovementAsset } from "../src/asset-player.js";
import { createCompactLibrary } from "../src/compact-library.js";

function asset(id: string, movementId: string, voiceId: string): CompactMovementAsset {
  return {
    id, workId: "organ-collection", movementId,
    voices: [{ name: voiceId, ids: ["1"] }], score: "",
    metadata: { title: "Example", score: { edition: "Example", source: "https://example.org/score", license: "CC0-1.0", changes: "None." } },
  };
}

test("the compact library resolves aliases, explicit defaults and independently assigned asset IDs", async () => {
  const first = asset("independent-first-id", "opening", "opening");
  const second = asset("another-catalogue-number", "slow", "slow");
  const loads: string[] = [];
  const library = createCompactLibrary([{
    workId: "organ-collection", aliases: ["Catalogue 17"], defaultMovementId: "slow",
    movements: [first, second].map(({ id, movementId }, index) => ({
      id, movementId, async load() { loads.push(id); return index === 0 ? first : second; },
    })),
  }]);

  assert.deepEqual((await library.getVoices("  CATALOGUE   17 ")).map(({ id }) => id), ["slow"]);
  assert.deepEqual((await library.getVoices(" ORGAN-COLLECTION ", { movement: " OPENING " })).map(({ id }) => id), ["opening"]);
  assert.deepEqual(loads, ["another-catalogue-number", "independent-first-id"]);
});

test("the compact library distinguishes unavailable movements and checks the loaded full ID", async () => {
  const other = asset("wrong-id", "finale", "other");
  const library = createCompactLibrary([{
    workId: "organ-collection", defaultMovementId: "finale", movements: [
      { id: "missing-movement", movementId: "opening" },
      { id: "expected-id", movementId: "finale", load: async () => other },
    ],
  }, {
    workId: "unavailable-folio", movements: [{ id: "lost-entry", movementId: "one" }],
  }]);

  await assert.rejects(library.getVoices("organ-collection", { movement: "opening" }), /No playback data available for missing-movement/);
  await assert.rejects(library.getVoices("organ-collection", { movement: "coda" }), /Unknown movement coda/);
  await assert.rejects(library.getVoices("organ-collection"), /Unexpected playback asset for expected-id/);
  await assert.rejects(library.getVoices("unavailable-folio"), /No playback data available for unavailable-folio/);
  await assert.rejects(library.getVoices("unavailable-folio", { movement: "one" }), /No playback data available for lost-entry/);
});
