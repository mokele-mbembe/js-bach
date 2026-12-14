import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const helper = "../../scripts/prepare-studio-violin.mjs";
assert.equal(createHash("sha256").update(readFileSync(new URL(helper, import.meta.url))).digest("hex"),
  "b3fa581f61e2a91a99aaf701861b1afaed066475f23529d302b5d1205990cf57");
const { prepareStudioViolin } = await import(helper);

prepareStudioViolin(new URL("./", import.meta.url), {
  number: 5598032, version: "4.2.1", total: 399,
  hashes: {
    mscz: "c1e71ce0e8ebe4fd383869f41dda662d87da37c55029962083252434a9d042b6",
    mxl: "6bfc5b1be316fb3fafe6f5abda93786369c31fec52dc93dc2b3ca6d23b8f9996",
    mid: "5d46fb6b0ca99f70daa3da7d9b914afe543cce9248d505d96a8a9a2de8a28765",
  },
  movements: [
    { id: "grave", title: "Grave", range: [0, 23], window: [0, 44160], attacks: 766 },
    { id: "allegro", title: "Allegro", range: [341, 399], window: [400800, 623520], attacks: 2042 },
  ],
});
