import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const helper = "../../scripts/prepare-studio-violin.mjs";
assert.equal(createHash("sha256").update(readFileSync(new URL(helper, import.meta.url))).digest("hex"),
  "b3fa581f61e2a91a99aaf701861b1afaed066475f23529d302b5d1205990cf57");
const { prepareStudioViolin } = await import(helper);

prepareStudioViolin(new URL("./", import.meta.url), {
  number: 5623142, version: "4.4.2", total: 525,
  hashes: {
    mscz: "695ec44cba776a9400c8eb7c34b8194a0a122275da5f7c7d133c23830f588fa8",
    mxl: "410a120bc20111ca0524f239cbd5b64c71ca977e3e900e56973f24873463609b",
    mid: "7344651640fdb9ab5ca1d156d50431b0340ba0983a24017b8c2fedfdff0a9cb6",
  },
  movements: [
    { id: "largo", title: "Largo", range: [402, 423], window: [750240, 790560], attacks: 484 },
  ],
});
