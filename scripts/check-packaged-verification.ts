import assert from "node:assert/strict";
import type { MovementVerification } from "../src/work-catalog.js";
import { schemaV1PayloadHashes } from "../test/schema-v1-golden-data.js";

export function assertPackagedVerification(
  id: string,
  packaged: MovementVerification,
  expected: MovementVerification,
): void {
  assert.deepEqual(packaged, expected, `${id} verification record differs from the source manifest`);
  if (Object.hasOwn(schemaV1PayloadHashes, id)) {
    assert.equal(packaged.tier, id === "bwv232-kyrie-eleison-ii" ? 3 : 1, `${id} changed its frozen verification tier`);
  }
}
