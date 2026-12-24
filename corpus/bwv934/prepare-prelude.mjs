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
  number: 5737547,
  hashes: {
    mscz: "217f6d6537588e40afc72c4b05e499beb22fbaba56b857af25479570b3101651",
    mxl: "005e29a07997bc07a9cc1ce3638c04f2b48146cc80cb7250732f1aab9b6cd1d8",
  },
});
