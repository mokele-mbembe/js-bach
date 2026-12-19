import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSync, transformSync } from "esbuild";
import { compactExports, compactRuntimeFiles, readCompactCorpus, readCompactFile, verifyOriginalScores } from "./compact-package.js";
import { works } from "./corpus.js";
import { demoAssets, withDemoSourceLinks } from "./demo-assets.js";
import { projectRoot, releaseFiles, releaseManifest, sourceArchiveURL } from "./release-files.js";

assert.equal(process.argv.length, 2, "Usage: npm run pack:preview:built");
const npm = process.env.npm_execpath;
assert.ok(npm, "Run this script through npm run pack:preview");

const { version, description, keywords, license, engines, repository } = releaseManifest;
const corpus = readCompactCorpus();
verifyOriginalScores();

const tarball = fileURLToPath(new URL(releaseFiles.npm, projectRoot));
const destination = dirname(tarball);
mkdirSync(destination, { recursive: true });
const staging = mkdtempSync(join(destination, ".pack-"));
const stage = join(staging, "package");

function write(file: string, data: string | Uint8Array, mode = 0o644): void {
  const path = join(stage, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
  chmodSync(path, mode);
}

function scoreLicense({ license, licenseUrl }: { license: string; licenseUrl?: string }, id: string): string {
  if (license === "Public Domain") return "Public Domain";
  const url = license === "CC BY-SA 4.0" ? "https://creativecommons.org/licenses/by-sa/4.0/" :
    /^CC0[ -]1\.0$/.test(license) ? "https://creativecommons.org/publicdomain/zero/1.0/" : undefined;
  assert.ok(url && licenseUrl === url, `Review ${id}'s redistribution terms before packaging`);
  return `[${license}](${url})`;
}

try {
  const cliEntry = "dist/scripts/serve-demo.js";
  write("package.json", `${JSON.stringify({
    name: "@mokele-mbembe/js-bach", version, description, keywords, type: "module", license, engines, repository,
    bin: { "js-bach": cliEntry },
    sideEffects: false,
    exports: compactExports,
    files: ["demo/", "dist/", "SCORE-LICENSES.md", "CORRESPONDING-SOURCE.md"],
    publishConfig: { access: "public", tag: "preview" },
  }, null, 2)}\n`);
  const readme = readFileSync(new URL("docs/npm-preview.md", projectRoot), "utf8");
  write("README.md", `${readme.trimEnd()}\n\n## Corresponding source\n\n[Download the source and original score files for js-bach ${version}](${sourceArchiveURL}).\n`);
  write("CORRESPONDING-SOURCE.md", [
    "# Corresponding source",
    "",
    `[Download the corresponding source for js-bach ${version}](${sourceArchiveURL}).`,
    "",
    "The archive includes the code, locked dependencies, build instructions, source manifests, MusicXML build inputs and reference MIDI. Where js-bach converts a source to MusicXML, it also includes the upstream notation files and conversion recipe.",
    "",
  ].join("\n"));

  const runtime = new Set([cliEntry, "dist/scripts/demo-assets.js", "dist/scripts/corpus-output.js",
    "LICENSE", ...Object.values(demoAssets), ...compactRuntimeFiles]);
  for (const file of runtime) {
    if (file === demoAssets["/demo/main.js"]) {
      // Inline the scheduler only in the CLI demo. Preserve lazy imports and
      // the shared playback-asset module at their existing browser URLs.
      const bundle = buildSync({
        absWorkingDir: dirname(fileURLToPath(new URL(file, projectRoot))),
        entryPoints: [basename(file)],
        external: ["./*.js", "../src/compact-performance.js", "../src/playback-asset.js"],
        format: "esm", target: "es2022", bundle: true, minify: true, write: false,
      });
      write(file, bundle.outputFiles[0].contents);
      continue;
    }
    const data = readFileSync(new URL(file, projectRoot));
    if (file === "dist/src/ornaments.js") {
      write(file, transformSync(data, { format: "esm", target: "es2022", minify: true }).code);
      continue;
    }
    if (file === demoAssets["/demo.css"]) {
      write(file, transformSync(data, { loader: "css", minify: true }).code);
      continue;
    }
    write(file, file === "demo/index.html" ? withDemoSourceLinks(data.toString("utf8"), sourceArchiveURL) : data,
      file === cliEntry ? 0o755 : 0o644);
  }
  for (const file of Object.keys(corpus.files)) write(file, readCompactFile(corpus, file));

  const notices = [
    "# Score licenses", "",
    "The player code is GPL-3.0-only. Each digital score and its converted playback data retain the terms below.", "",
    "js-bach converts MusicXML to compact Score IR, selects the documented measure ranges, and applies the note errata recorded in the corresponding source manifests. The source manifests credit upstream engravers and document any additional changes.", "",
    `The MusicXML build inputs, reference MIDI, original sources and recipes for local conversions are in the [corresponding source archive](${sourceArchiveURL}).`, "",
    "| Movement | Edition credit | Compact score terms and MusicXML source | Reference MIDI |",
    "| --- | --- | --- | --- |",
  ];
  for (const { catalogue, movements } of works) {
    for (const { id, title, score, referenceMidi } of movements) {
      if (!score) continue;
      if (score.license === "CC BY-SA 4.0") assert.ok(score.attribution, `Missing ShareAlike attribution for ${id}`);
      const credit = score.attribution ?? score.edition;
      const midiCredit = referenceMidi && (referenceMidi.attribution ?? `${referenceMidi.typesetter} / ${referenceMidi.edition}`);
      const secondDance = referenceMidi?.dancePair?.second;
      const midiNotice = referenceMidi
        ? `${midiCredit} · ${scoreLicense(referenceMidi, id)} · [MIDI source](${referenceMidi.source})${referenceMidi.conversion
          ? " · Movement excerpt and recipe in the corresponding source archive" : ""}${secondDance
          ? ` · [Dance II MIDI source](${secondDance.source}) · ${secondDance.attribution ?? secondDance.edition} · ${scoreLicense(secondDance, id)}` : ""}`
        : "—";
      const format = score.conversion?.inputFormat;
      const sourceName = format === "musescore" ? "MuseScore" : format === "musicxml" ? "MusicXML" : "LilyPond";
      const scoreNotice = score.conversion
        ? `[${sourceName} source](${score.source}) · MusicXML preparation with ${score.conversion.tool.name} ${score.conversion.tool.version} · Recipe in the corresponding source archive`
        : `[MusicXML source](${score.source})`;
      const licenseNotes = score.licenseNotes ? ` · ${score.licenseNotes}` : "";
      notices.push(`| ${catalogue.label} ${title} | ${credit} | ${scoreLicense(score, id)} · ${scoreNotice}${licenseNotes} | ${midiNotice} |`);
    }
  }
  write("SCORE-LICENSES.md", `${notices.join("\n")}\n`);

  const result = execFileSync(process.execPath, [npm, "pack", "--ignore-scripts", "--json", "--silent", "--pack-destination", staging], {
    cwd: stage, encoding: "utf8",
  });
  const archives = JSON.parse(result) as { filename: string }[];
  assert.equal(archives.length, 1, "Expected one npm archive");
  const [{ filename: packed }] = archives;
  assert.equal(packed, basename(tarball), "Unexpected npm archive filename");
  renameSync(join(staging, packed), tarball);
  console.log(`Packed ${tarball}`);
} finally {
  rmSync(staging, { recursive: true, force: true });
}
