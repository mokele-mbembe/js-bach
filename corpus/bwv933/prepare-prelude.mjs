import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const here = new URL("./", import.meta.url);
const sha256 = data => createHash("sha256").update(data).digest("hex");
const helper = "../../scripts/prepare-little-preludes.mjs";
assert.equal(sha256(readFileSync(new URL(helper, here))),
  "fd782f916d22e214c1c85e32a0aabcd7f187f87a8e834f9d353e6b938e081513");
const { prepareLittlePrelude } = await import(helper);
prepareLittlePrelude(here, {
  number: 4794827,
  hashes: {
    mscz: "de75cdb76746c02dd97806d9ac077e334acda972b20c523f80d62ec58f0fb74a",
    mxl: "131d068c7aee0508b934d390a34e4336b876f3d002ba69cfb364804b3852f0e7",
  },
});
