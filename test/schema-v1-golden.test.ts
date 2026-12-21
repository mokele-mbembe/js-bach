import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { importMxl } from "../src/import-mxl.js";
import { gunzipSync } from "node:zlib";
import { canonicalJson, readPerformanceHashes, sha256 } from "../scripts/corpus-baseline.js";
import { movements, performanceForMovement, readMovementScore } from "../scripts/corpus.js";
import { decodeScoreIR, decodeScoreIRBase64, encodeScoreIR, encodeScoreIRBase64 } from "../src/compact-score.js";
import { schemaV1EdgePayloads, schemaV1EdgeScores } from "./schema-v1-edge-data.js";
import { schemaV1PayloadHashes, schemaV1RepresentativePayloads } from "./schema-v1-golden-data.js";

const locked = new Map(movements.map((movement) => [movement.id, movement]));
const performanceHashes = readPerformanceHashes();

// The original Kyrie preview and its v1 bytes remain a compatibility fixture.
// The revised edition has a separate digest and per-track tests.
const kyrie = "bwv232-kyrie-eleison-ii";
const originalKyrie = importMxl(readFileSync(new URL("../../corpus/bwv232/Bach_BWV.232_03.mxl", import.meta.url)));
const originalKyriePerformance = "3a5504f776391a282801ccdc5bce6a00722c3fadca803022b0161ef47ebeb30b";

test("the 105 original editions keep their frozen v1 binary payload hashes", () => {
  assert.equal(Object.keys(schemaV1PayloadHashes).length, 105);
  for (const [id, hash] of Object.entries(schemaV1PayloadHashes)) {
    const movement = locked.get(id);
    assert.ok(movement, `Missing frozen movement ${id}`);
    assert.equal(sha256(encodeScoreIR(id === kyrie ? originalKyrie : readMovementScore(movement))), hash, id);
  }
});

for (const id of Object.keys(schemaV1RepresentativePayloads) as (keyof typeof schemaV1RepresentativePayloads)[]) {
  test(`frozen v1 bytes still decode and re-encode ${id}`, () => {
    const binary = gunzipSync(Buffer.from(schemaV1RepresentativePayloads[id], "base64"));
    assert.equal(sha256(binary), schemaV1PayloadHashes[id]);
    const movement = locked.get(id);
    assert.ok(movement);
    const written = decodeScoreIR(binary);
    assert.deepEqual(written, id === kyrie ? originalKyrie : readMovementScore(movement));
    assert.ok(Buffer.from(encodeScoreIR(written)).equals(binary), `${id} differs from its original v1 bytes`);
    assert.equal(sha256(canonicalJson(performanceForMovement(written, movement))),
      id === kyrie ? originalKyriePerformance : performanceHashes[id]);
  });
}

for (const name of Object.keys(schemaV1EdgeScores) as (keyof typeof schemaV1EdgeScores)[]) {
  test(`frozen v1 ${name} payload preserves every expected written field and byte`, () => {
    const base64 = schemaV1EdgePayloads[name];
    const decoded = decodeScoreIRBase64(base64);
    assert.deepEqual(decoded, schemaV1EdgeScores[name]);
    assert.equal(encodeScoreIRBase64(schemaV1EdgeScores[name]), base64);
    assert.equal(encodeScoreIRBase64(decoded), base64);
  });
}

test("the frozen v1 envelope skips optional chunks and rejects unknown required or malformed data", () => {
  const raw = Uint8Array.from(Buffer.from(schemaV1EdgePayloads.core, "base64"));
  assert.deepEqual([...raw.subarray(0, 6)], [0x4a, 0x42, 0x49, 0x52, 1, 1]);
  const append = (...bytes: number[]) => Uint8Array.from([...raw, ...bytes]);
  // Tag 256 is optional and has a two-byte varint. Its body is opaque to v1.
  const optional = append(0x80, 0x02, 2, 0x4a, 0xff);
  const decoded = decodeScoreIR(optional);
  assert.deepEqual(decoded, schemaV1EdgeScores.core);
  assert.deepEqual(encodeScoreIR(decoded), raw);
  assert.throws(() => decodeScoreIR(append(0x81, 0x02, 0)), /unknown required chunk 257/);
  assert.throws(() => decodeScoreIR(append(0, 0)), /unknown required chunk 0/);
  assert.throws(() => decodeScoreIR(append(0x80, 0x02, 2, 0x4a)), /truncated payload/);
  assert.throws(() => decodeScoreIR(append(0x82, 0x00, 0)), /noncanonical varint/);
  assert.throws(() => decodeScoreIR(append(7, 0)), /navigation chunk without its required capability/);
  assert.throws(() => decodeScoreIR(append(...raw.subarray(6))), /duplicate core chunk/);

  const withHeader = (version: number, capabilities: number) =>
    Uint8Array.from([...raw.subarray(0, 4), version, capabilities, ...raw.subarray(6)]);
  assert.throws(() => decodeScoreIR(withHeader(2, 1)), /unsupported version/);
  assert.throws(() => decodeScoreIR(withHeader(1, 1 | 32)), /unsupported required capabilities/);
  assert.throws(() => decodeScoreIR(withHeader(1, 1 | 8)), /missing navigation chunk/);

  const multipart = Buffer.from(schemaV1EdgePayloads.vocal, "base64");
  // The frozen fixture's core starts at byte 6, part at 315, and semantic at 389.
  const reordered = Buffer.concat([multipart.subarray(0, 6), multipart.subarray(389), multipart.subarray(315, 389), multipart.subarray(6, 315)]);
  assert.deepEqual(decodeScoreIR(reordered), schemaV1EdgeScores.vocal);
  assert.ok(Buffer.from(encodeScoreIR(decodeScoreIR(reordered))).equals(multipart));
});
