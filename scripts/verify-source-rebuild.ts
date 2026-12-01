import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compactMovementFiles, readCompactCorpus, readCompactFile } from "./compact-package.js";
import { sha256 } from "./corpus-baseline.js";
import { projectRoot, releaseFiles, releaseManifest } from "./release-files.js";
import { npmEntry, sourceToolchain } from "./source-toolchain.js";

assert.equal(process.argv.length, 2, "Usage: npm run verify:source:built");
const npm = npmEntry();
const toolchain = sourceToolchain();
const { version } = releaseManifest;
const archive = new URL(releaseFiles.source, projectRoot);
const sourceBytes = readFileSync(archive);
const originalTarball = readFileSync(new URL(releaseFiles.npm, projectRoot));
const originalCorpus = readCompactCorpus();
const temporary = mkdtempSync(join(tmpdir(), "js-bach-source-rebuild-"));

try {
  execFileSync("tar", ["-xzf", "-", "-C", temporary], { input: sourceBytes, stdio: ["pipe", "inherit", "inherit"] });
  const cwd = join(temporary, releaseFiles.sourceDirectory);
  const expectedToolchain: unknown = JSON.parse(readFileSync(join(cwd, "REBUILD.json"), "utf8"));
  assert.deepEqual(expectedToolchain, { version, ...toolchain }, "Use the recorded source archive rebuild toolchain");

  // Invoke each command with the same Node and npm, including when the caller's PATH differs.
  for (const args of [[npm, "ci", "--no-audit", "--no-fund"], ["node_modules/typescript/bin/tsc", "-p", "tsconfig.json"],
    ["dist/scripts/build-compact-corpus.js"], ["dist/scripts/pack-preview.js"]]) {
    execFileSync(process.execPath, args, { cwd, stdio: "inherit" });
  }

  const movements = compactMovementFiles.map((file) => {
    const original = readCompactFile(originalCorpus, file);
    const rebuilt = readFileSync(join(cwd, file));
    assert.ok(rebuilt.equals(original), `Rebuilt compact movement differs: ${file}`);
    return { file, bytes: original.length, sha256: originalCorpus.files[file] };
  });
  const rebuiltTarball = readFileSync(join(cwd, releaseFiles.npm));
  const npmTarballSha256 = sha256(originalTarball);
  assert.ok(rebuiltTarball.equals(originalTarball),
    `Rebuilt npm tarball differs. Expected ${npmTarballSha256}, got ${sha256(rebuiltTarball)}`);
  const report = {
    version, toolchain, movementCount: movements.length, movements,
    sourceArchive: releaseFiles.source,
    sourceArchiveBytes: sourceBytes.length,
    sourceArchiveSha256: sha256(sourceBytes),
    npmTarball: releaseFiles.npm,
    npmTarballBytes: originalTarball.length,
    npmTarballSha256,
  };
  writeFileSync(new URL("dist/source/rebuild-report.json", projectRoot), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Rebuilt ${movements.length} compact movements and the npm tarball byte for byte (${npmTarballSha256}).`);
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
