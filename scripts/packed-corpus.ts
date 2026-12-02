import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { lstatSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sha256 } from "./corpus-baseline.js";

export function inspectPackedCorpus(tarball: Buffer, generatedFiles: Readonly<Record<string, string>>) {
  const entries = execFileSync("tar", ["-tzf", "-"], {
    input: tarball, encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
  }).trimEnd().split("\n").map((name) => name.replace(/\/$/, ""));
  assert.equal(new Set(entries).size, entries.length, "Duplicate paths in the runtime tarball");
  for (const entry of entries) {
    const [root, ...parts] = entry.split("/");
    assert.ok(root === "package" && parts.every((part) => part && part !== "." && part !== ".." && !part.includes("\\")),
      `Invalid runtime tarball path: ${entry}`);
  }

  const directory = mkdtempSync(join(tmpdir(), "js-bach-packed-corpus-"));
  const remaining = new Map(Object.entries(generatedFiles));
  let unpackedSize = 0;
  try {
    execFileSync("tar", ["-xzf", "-", "-C", directory], { input: tarball });
    for (const entry of entries) {
      const path = join(directory, entry);
      const stat = lstatSync(path);
      if (stat.isDirectory()) continue;
      assert.ok(stat.isFile() && stat.nlink === 1, `Expected a regular runtime package file: ${entry}`);
      unpackedSize += stat.size;
      const file = entry.slice("package/".length);
      const expected = remaining.get(file);
      if (expected !== undefined) {
        assert.equal(sha256(readFileSync(path)), expected, `Packed corpus file differs from the current build: ${file}`);
        remaining.delete(file);
      } else {
        assert.ok(!file.startsWith("dist/works/"), `Unexpected corpus file in the runtime tarball: ${file}`);
      }
    }
    assert.equal(remaining.size, 0, `Runtime tarball is missing current corpus files: ${[...remaining.keys()].join(", ")}`);
    const { name, version } = JSON.parse(readFileSync(join(directory, "package", "package.json"), "utf8")) as {
      name: string;
      version: string;
    };
    return { name, version, unpackedSize };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
