import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { sha256 } from "./corpus-baseline.js";
import { conversionFiles, works } from "./corpus.js";
import { projectRoot, releaseFiles, releaseManifest, sourceArchiveURL } from "./release-files.js";
import { sourceToolchain } from "./source-toolchain.js";

assert.equal(process.argv.length, 2, "Usage: npm run pack:source:built");

const files = new Map<string, Buffer>();
const root = fileURLToPath(projectRoot);
function include(file: string, expected?: string): void {
  assert.ok(file.split("/").every((part) => part && part !== "." && part !== ".."), `Unsafe source archive path ${file}`);
  assert.ok(!file.includes("\\"), `Unsafe source archive path ${file}`);
  const data = files.get(file) ?? readFileSync(join(root, file));
  if (expected !== undefined) assert.equal(sha256(data), expected, `SHA-256 mismatch for ${file}`);
  files.set(file, data);
}

for (const file of ["LICENSE", "README.md", ".gitignore", "package.json", "package-lock.json", "tsconfig.json",
  "demo/index.html", "demo/demo.css", "scripts/prepare-studio.mjs", "scripts/prepare-studio-violin.mjs",
  "scripts/prepare-little-preludes.mjs", "scripts/prepare-christmas-studio.mjs",
  "corpus/bwv232/sequence.json", "corpus/bwv232/audit.json", "corpus/bwv232/strip-annotations.mjs",
  "corpus/wtc-semantic-baseline.json", "corpus/non-wtc-performance-baseline.json"]) include(file);
for (const [directory, extension] of [["src", ".ts"], ["scripts", ".ts"], ["test", ".ts"], ["demo", ".ts"],
  ["docs", ".md"], [".github/workflows", ".yml"]]) {
  for (const entry of readdirSync(new URL(`${directory}/`, projectRoot), { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith(extension)) include(`${directory}/${entry.name}`);
  }
}
for (const { sourceDirectory, manifest, manifestFile, movements } of works) {
  const directory = `corpus/${sourceDirectory}`;
  files.set(`${directory}/sources.json`, manifest);
  for (const { score, referenceMidi } of movements) {
    const secondDance = referenceMidi?.dancePair?.second;
    if (secondDance) include(`${directory}/${secondDance.file}`, secondDance.sha256);
    for (const asset of [score, referenceMidi]) {
      if (!asset) continue;
      include(`${directory}/${asset.file}`, asset.sha256);
      if (asset.conversion) {
        for (const { file, sha256 } of conversionFiles(manifestFile, asset.conversion)) include(`${directory}/${file}`, sha256);
      }
    }
  }
}

const { version } = releaseManifest;
const toolchain = sourceToolchain();
files.set("REBUILD.json", Buffer.from(`${JSON.stringify({ version, ...toolchain }, null, 2)}\n`));
files.set("REBUILD.md", Buffer.from([
  `# Rebuild js-bach ${version}`, "",
  `[Corresponding source archive](${sourceArchiveURL})`, "",
  "The source and reference files are under `corpus/`. The source manifests record their editions, redistribution terms, SHA-256 values, and any note errata. Local conversion records include the recipes, source hashes and redistributable inputs. See docs/bwv232-sources.md for the external analysis checks. The Node rebuild uses the locked MusicXML directly.", "",
  `The verified npm tarball uses Node ${toolchain.node}, npm ${toolchain.npm}, and zlib ${toolchain.zlib} on ${toolchain.platform}/${toolchain.arch}. Use that toolchain to reproduce the published tarball byte for byte.`, "",
  "```sh", "npm ci", "npm run build", "npm run build:compact:built", "npm run pack:preview:built", "```", "",
  `The rebuilt npm archive is \`${releaseFiles.npm}\`.`, "",
].join("\n")));

// Use regular USTAR records with fixed metadata and order on every host.
function tarHeader(path: string, size: number): Buffer {
  const header = Buffer.alloc(512);
  const lastSlash = path.lastIndexOf("/");
  const hasPrefix = Buffer.byteLength(path) > 100;
  const name = hasPrefix ? path.slice(lastSlash + 1) : path;
  const prefix = hasPrefix ? path.slice(0, lastSlash) : "";
  assert.ok(Buffer.byteLength(name) <= 100 && Buffer.byteLength(prefix) <= 155, `Source archive path is too long: ${path}`);

  header.write(name, 0, 100, "utf8");
  header.write("0000644\0", 100, "ascii");
  header.write("0000000\0", 108, "ascii");
  header.write("0000000\0", 116, "ascii");
  header.write(`${size.toString(8).padStart(11, "0")}\0`, 124, "ascii");
  header.write("00000000000\0", 136, "ascii");
  header.fill(32, 148, 156);
  header.write("0", 156, "ascii");
  header.write("ustar\0", 257, "ascii");
  header.write("00", 263, "ascii");
  header.write(prefix, 345, 155, "utf8");
  const checksum = header.reduce((sum, byte) => sum + byte, 0);
  header.write(`${checksum.toString(8).padStart(6, "0")}\0 `, 148, "ascii");
  return header;
}

const records: Buffer[] = [];
for (const file of [...files.keys()].sort()) {
  const data = files.get(file)!;
  records.push(tarHeader(`${releaseFiles.sourceDirectory}/${file}`, data.length), data, Buffer.alloc((512 - data.length % 512) % 512));
}
records.push(Buffer.alloc(1024));
const archive = gzipSync(Buffer.concat(records), { level: 9 });
const target = fileURLToPath(new URL(releaseFiles.source, projectRoot));
mkdirSync(dirname(target), { recursive: true });
const stage = mkdtempSync(join(dirname(target), ".source-"));
try {
  const pending = join(stage, "source.tar.gz");
  writeFileSync(pending, archive);
  renameSync(pending, target);
  console.log(`Archived ${files.size} source files at ${target}`);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
