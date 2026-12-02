import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { sha256 } from "../scripts/corpus-baseline.js";
import { inspectPackedCorpus } from "../scripts/packed-corpus.js";

const pkg = { name: "@mokele-mbembe/js-bach", version: "0.6.0" };
const prelude = "dist/works/bwv846/prelude.js";
const fugue = "dist/works/bwv846/fugue.js";
const files = {
  "package.json": JSON.stringify(pkg),
  "README.md": "J. S. Bach — catalogue\n",
  [prelude]: "export default {\"score\":\"old\"};\n",
};

function pack(files: Record<string, string>): Buffer {
  const directory = mkdtempSync(join(tmpdir(), "js-bach-pack-fixture-"));
  try {
    for (const [file, contents] of Object.entries(files)) {
      const path = join(directory, "package", file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, contents);
    }
    return execFileSync("tar", ["-czf", "-", "-C", directory, "package"]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test("checks the runtime tarball's corpus and measures all its unpacked files in bytes", () => {
  assert.deepEqual(inspectPackedCorpus(pack(files), { [prelude]: sha256(files[prelude]) }), {
    ...pkg,
    unpackedSize: Object.values(files).reduce((total, file) => total + Buffer.byteLength(file), 0),
  });
});

test("rejects a same-version tarball with stale, missing, or extra generated files", () => {
  const old = pack(files);
  assert.throws(() => inspectPackedCorpus(old, {
    [prelude]: sha256(files[prelude].replace("old", "new")),
  }), /Packed corpus file differs.*bwv846\/prelude\.js/);
  assert.throws(() => inspectPackedCorpus(old, {
    [prelude]: sha256(files[prelude]), [fugue]: sha256("new movement"),
  }), /tarball is missing current corpus files: dist\/works\/bwv846\/fugue\.js/);
  assert.throws(() => inspectPackedCorpus(pack({ ...files, [fugue]: "unexpected extra" }), {
    [prelude]: sha256(files[prelude]),
  }), /Unexpected corpus file.*bwv846\/fugue\.js/);
});
