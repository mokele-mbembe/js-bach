import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { isStrictVerification, type WorkAvailability } from "../src/work-catalog.js";
import { readCompactCorpus, readCompactMovement } from "./compact-package.js";
import { movements, works } from "./corpus.js";
import { projectRoot, releaseFiles, releaseManifest } from "./release-files.js";
import { npmEntry } from "./source-toolchain.js";

const { values } = parseArgs({
  options: { "pack-report": { type: "string" }, baseline: { type: "string" } },
});

const counts = () => ({ playable: 0, unavailable: 0 });
const coverage = () => ({ works: counts(), movements: counts() });
type Coverage = ReturnType<typeof coverage>;
type VerificationTier = 1 | 2 | 3 | "unverified";
const totals = coverage();
const collections = new Map<string, Coverage>();
const genres = new Map<string, Coverage>();
const tiers: Record<VerificationTier, ReturnType<typeof counts>> = { 1: counts(), 2: counts(), 3: counts(), unverified: counts() };
let strictPlayableMovements = 0;

function group(groups: Map<string, Coverage>, name: string): Coverage {
  const existing = groups.get(name);
  if (existing) return existing;
  const row = coverage();
  groups.set(name, row);
  return row;
}

for (const work of works) {
  const rows = [totals, group(collections, work.collection), group(genres, work.genre)];
  for (const row of rows) row.works[work.availability]++;
  for (const { availability, verification } of work.movements) {
    for (const row of rows) row.movements[availability]++;
    tiers[verification?.tier ?? "unverified"][availability]++;
    if (availability === "playable" && isStrictVerification(verification)) strictPlayableMovements++;
  }
}

assert.equal(totals.movements.playable, movements.length, "Playable count and built asset count differ");
const manifest = readCompactCorpus();
const compactBinary = movements.reduce((total, movement) => {
  const binary = Buffer.from(readCompactMovement(manifest, movement).score, "base64");
  assert.equal(binary.subarray(0, 5).toString("hex"), "4a42495201", `Expected Schema v1 for ${movement.id}`);
  return total + binary.length;
}, 0);

interface PackReport {
  name: string;
  version: string;
  filename: string;
  size: number;
  unpackedSize: number;
  integrity: string;
}

const tarballPath = fileURLToPath(new URL(releaseFiles.npm, projectRoot));
const tarball = readFileSync(tarballPath);
const packReport = values["pack-report"]
  ? readFileSync(values["pack-report"], "utf8")
  : execFileSync(process.execPath, [npmEntry(), "pack", "--dry-run", "--ignore-scripts", "--json", tarballPath], { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
const packs = JSON.parse(packReport) as PackReport[];
assert.equal(packs.length, 1, "Expected one npm pack report");
const [pack] = packs;
assert.equal(pack.name, "@mokele-mbembe/js-bach");
assert.equal(pack.version, releaseManifest.version);
assert.equal(pack.filename, basename(tarballPath));
assert.equal(pack.size, tarball.length);
assert.equal(pack.integrity, `sha512-${createHash("sha512").update(tarball).digest("base64")}`, "npm pack report does not describe this tarball");
assert.ok(Number.isSafeInteger(pack.unpackedSize) && pack.unpackedSize > 0, "Invalid npm unpacked size");

const bytes = { compactBinary, tarball: pack.size, unpacked: pack.unpackedSize };
const published060 = {
  label: "Published 0.6.0 (fadaa5c)",
  bytes: { compactBinary: 1_077_706, tarball: 446_911, unpacked: 2_092_478 },
};
const baseline = values.baseline ? JSON.parse(readFileSync(values.baseline, "utf8")) as typeof published060 : published060;
assert.ok(typeof baseline.label === "string" && baseline.label.trim(), "Invalid corpus report baseline label");
for (const key of Object.keys(bytes) as (keyof typeof bytes)[]) {
  assert.ok(Number.isSafeInteger(baseline.bytes?.[key]) && baseline.bytes[key] >= 0, `Invalid baseline byte count for ${key}`);
}

const available = (row: Record<WorkAvailability, number>) => row.playable + row.unavailable;
const ordered = (groups: Map<string, Coverage>) => [...groups].sort(([a], [b]) => a.localeCompare(b, "en"));
const format = (n: number) => n.toLocaleString("en-US");
const delta = (n: number) => n > 0 ? `+${format(n)}` : format(n);
const cell = (value: string) => value.replaceAll("|", "\\|").replace(/[\r\n]/g, " ");
const coverageRow = (label: string, row: Coverage) =>
  `| ${cell(label)} | ${available(row.works)} | ${row.works.playable} | ${row.works.unavailable} | ${available(row.movements)} | ${row.movements.playable} | ${row.movements.unavailable} |`;
const coverageTable = (dimension: string, rows: [string, Coverage][]) => [
  `| ${dimension} | Works | Playable works | Unavailable works | Movements | Playable movements | Unavailable movements |`,
  "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
  ...rows.map(([name, row]) => coverageRow(name, row)),
];
const sizeLabels = {
  compactBinary: "Schema v1 movement binaries",
  tarball: "npm tarball download",
  unpacked: "npm tarball unpacked",
};
const report = {
  label: `${releaseManifest.version}${process.env.GITHUB_SHA ? ` (${process.env.GITHUB_SHA.slice(0, 7)})` : ""}`,
  schemaVersion: 1,
  totals,
  collections: Object.fromEntries(ordered(collections)),
  genres: Object.fromEntries(ordered(genres)),
  tiers,
  strictPlayableMovements,
  bytes,
  baseline: { label: baseline.label, bytes: baseline.bytes },
};
const markdown = [
  "## Corpus coverage and package size", "",
  ...coverageTable("Scope", [["Catalogue", totals]]), "",
  `**Playable-complete numerator** — ${strictPlayableMovements} playable movements with Tier 1 or Tier 2 verification.`, "",
  "| Verification | Playable movements | Unavailable movements |",
  "| --- | ---: | ---: |",
  ...([1, 2, 3, "unverified"] as const).map((tier) =>
    `| ${tier === "unverified" ? "Unverified" : `Tier ${tier}`} | ${tiers[tier].playable} | ${tiers[tier].unavailable} |`), "",
  ...coverageTable("Collection", ordered(collections)), "",
  ...coverageTable("Genre", ordered(genres)), "",
  `| Size (bytes) | Current | ${cell(baseline.label)} | Change |`,
  "| --- | ---: | ---: | ---: |",
  ...(Object.keys(bytes) as (keyof typeof bytes)[]).map((key) =>
    `| ${sizeLabels[key]} | ${format(bytes[key])} | ${format(baseline.bytes[key])} | ${delta(bytes[key] - baseline.bytes[key])} |`), "",
  "Binary sizes count each playable Schema v1 payload once, before Base64 encoding. Package sizes come from the npm pack report for the exact tarball.", "",
].join("\n");
writeFileSync(new URL("dist/corpus-report.json", projectRoot), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(new URL("dist/corpus-report.md", projectRoot), markdown);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
console.log(markdown);
