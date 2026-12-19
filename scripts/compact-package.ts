import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";
import type { CompactWorkMetadata, PackagedCompactMovementAsset } from "../src/asset-player.js";
import { encodeScoreIRBase64 } from "../src/compact-score.js";
import { sha256 } from "./corpus-baseline.js";
import { conversionFiles, movements, readCorpusFile, readMovementScore, works, type CorpusWork, type ScoredMovement } from "./corpus.js";
import { projectRoot, releaseManifest } from "./release-files.js";

function entry(path: string) {
  return { types: `./dist/${path}.d.ts`, import: `./dist/${path}.js` };
}

export const compactExports = {
  ".": entry("browser"),
  "./library": entry("library"),
  "./catalog": entry("catalog"),
  "./works/*": entry("works/*"),
};

export const compactRuntimeFiles = [
  "asset-player", "browser-player", "browser-transport", "compact-library", "compact-performance", "compact-score",
  "compact-score-bytes", "default-player", "ornaments", "oscillator-player", "performance", "playback-asset", "score-ir",
  "score-navigation", "score-repeats", "score-ties", "score-voices", "work-catalog",
].flatMap((module) => [`dist/src/${module}.js`, `dist/src/${module}.d.ts`]);

export const compactManifestPath = "dist/compact-corpus-manifest.json";

export const compactMovementFiles = movements.map(({ workId, movementId }) => `dist/works/${workId}/${movementId}.js`);

const generatedFiles = ["dist/browser.js", "dist/catalog.js", "dist/library.js", ...compactMovementFiles, ...works.flatMap(({ workId }) =>
  [`dist/works/${workId}.js`, `dist/works/${workId}/all.js`]),
].flatMap((file) => [file, `${file.slice(0, -3)}.d.ts`]).sort();

export interface CompactCorpusManifest {
  version: string;
  inputsSha256: string;
  files: Record<string, string>;
}

export function compactInputsSha256(): string {
  const buildInputs = ["package-lock.json",
    ...["compact-package", "corpus", "score-slice"].map((module) => `dist/scripts/${module}.js`),
    ...["compact-score", "compact-score-bytes", "import-mxl", "score-ir", "score-navigation", "score-repeats", "score-ties", "score-voices", "work-catalog"]
      .map((module) => `dist/src/${module}.js`),
  ];
  return sha256(JSON.stringify([
    releaseManifest.version, ...works.map(({ manifest }) => sha256(manifest)),
    ...buildInputs.map((file) => sha256(readFileSync(new URL(file, projectRoot)))),
  ]));
}

export function compactCorpusManifest(modules: ReadonlyMap<string, string>): CompactCorpusManifest {
  assert.deepEqual([...modules.keys()].sort(), generatedFiles, "Unexpected compact corpus files");
  return {
    version: releaseManifest.version,
    inputsSha256: compactInputsSha256(),
    files: Object.fromEntries(generatedFiles.map((file) => [file, sha256(modules.get(file)!)])),
  };
}

export function readCompactCorpus(): CompactCorpusManifest {
  const manifest = JSON.parse(readFileSync(new URL(compactManifestPath, projectRoot), "utf8")) as CompactCorpusManifest;
  assert.equal(manifest.version, releaseManifest.version, "Rebuild the compact corpus for this version");
  assert.equal(manifest.inputsSha256, compactInputsSha256(), "Compact corpus inputs changed. Rebuild the compact corpus.");
  assert.deepEqual(Object.keys(manifest.files).sort(), generatedFiles, "Unexpected built compact corpus files");
  return manifest;
}

export function readCompactFile(manifest: CompactCorpusManifest, file: string): Buffer {
  assert.ok(Object.hasOwn(manifest.files, file), `Missing generated compact corpus file: ${file}`);
  const data = readFileSync(new URL(file, projectRoot));
  assert.equal(sha256(data), manifest.files[file], `Compact corpus file changed since generation: ${file}`);
  return data;
}

export function readCompactMovement(
  manifest: CompactCorpusManifest,
  { id, workId, movementId }: Pick<ScoredMovement, "id" | "workId" | "movementId">,
): PackagedCompactMovementAsset {
  const file = `dist/works/${workId}/${movementId}.js`;
  const source = readCompactFile(manifest, file).toString("utf8");
  const prefix = "export default ";
  const suffix = ";\n";
  assert.ok(source.startsWith(prefix) && source.endsWith(suffix), `Invalid compact module: ${file}`);
  const asset = JSON.parse(source.slice(prefix.length, -suffix.length)) as PackagedCompactMovementAsset;
  assert.ok(asset.id === id && asset.workId === workId && asset.movementId === movementId
    && typeof asset.score === "string", `Invalid compact movement: ${file}`);
  return asset;
}

const workMetadataType = [
  'import type { CompactWorkMetadata } from "./src/asset-player.js";',
  'export type { CompactMovementSummary, CompactWorkMetadata } from "./src/asset-player.js";',
  "declare const catalog: readonly CompactWorkMetadata[];",
  "export default catalog;",
  "",
].join("\n");

export function compactCatalogModule(works: readonly CompactWorkMetadata[]): string {
  const index = works.map((work) => ({
    ...work,
    movements: work.movements.map((movement) => ({
      ...movement,
      metadata: { title: movement.metadata.title, key: movement.metadata.key },
    })),
  }));
  return `export default ${JSON.stringify(index)};\n`;
}

function toMetadata({ title, key, score, referenceMidi, noteErrata, verification }: ScoredMovement): PackagedCompactMovementAsset["metadata"] {
  const conversion = score.conversion;
  let preparation = `Converted from ${score.edition} MusicXML to js-bach compact Score IR.`;
  if (conversion) {
    const tool = `${conversion.tool.name} ${conversion.tool.version}`;
    if (conversion.inputFormat === "musescore") {
      preparation = `Exported MusicXML and reference MIDI with ${tool}. Converted the complete MusicXML to js-bach compact Score IR.`;
    } else if (conversion.inputFormat === "musicxml") {
      preparation = `Prepared a standalone MusicXML movement from ${score.edition} with the documented ${tool} recipe, then converted it to js-bach compact Score IR.`;
    } else {
      preparation = `Converted from ${score.edition} LilyPond to MusicXML with ${tool} and the documented normalization recipe, then to js-bach compact Score IR.`;
    }
  }
  return {
    title, key, verification,
    score: {
      edition: score.edition, source: score.source, sha256: score.sha256, license: score.license, licenseUrl: score.licenseUrl,
      upstream: score.upstream, attribution: score.attribution,
      ...(score.licenseNotes !== undefined && { licenseNotes: score.licenseNotes }),
      changes: [preparation,
        ...(score.measureRange ? ["Selected the documented measure range."] : []),
        ...(noteErrata?.length ? ["Applied the documented note errata."] : []),
      ].join(" "),
    },
    ...(referenceMidi && { referenceMidi: {
      typesetter: referenceMidi.typesetter, edition: referenceMidi.edition, source: referenceMidi.source,
      sha256: referenceMidi.sha256, license: referenceMidi.license, licenseUrl: referenceMidi.licenseUrl,
      attribution: referenceMidi.attribution, changes: referenceMidi.dancePair
        ? `Compared both dances against their separate unmodified MIDI references. The second reference SHA-256 is ${referenceMidi.dancePair.second.sha256}. Both references are in the corresponding source archive.`
        : referenceMidi.conversion
          ? "Extracted the documented movement from the original MIDI for onset verification. The original and recipe are in the corresponding source archive."
          : "Used as an unmodified reference for onset verification.",
    } }),
  };
}

function assetDeclaration(all: boolean, hasMidi: boolean): string {
  const types = hasMidi ? "CompactMovementMetadata, PackagedCompactMovementAsset" : "PackagedCompactMovementAsset";
  const asset = hasMidi
    ? 'PackagedCompactMovementAsset & { readonly metadata: Required<Pick<CompactMovementMetadata, "referenceMidi">> }'
    : "PackagedCompactMovementAsset";
  return [
    `import type { ${types} } from "../../src/asset-player.js";`,
    `declare const ${all ? "movements" : "movement"}: ${all ? `readonly (${asset})[]` : asset};`,
    `export default ${all ? "movements" : "movement"};`,
    "",
  ].join("\n");
}

export function writeCompactModules(
  write: (path: string, text: string) => void,
  workSources: readonly CorpusWork[] = works,
  movementSources: readonly ScoredMovement[] = movements,
): void {
  const byId = new Map(movementSources.map((movement) => [movement.id, movement]));

  const catalog: CompactWorkMetadata[] = [];
  const registry: string[] = [];
  const rootEntry = 'export * from "./src/asset-player.js";\nexport { signature, stop } from "./src/default-player.js";\n';
  write("dist/browser.js", rootEntry);
  write("dist/browser.d.ts", rootEntry);

  for (const work of workSources) {
    const { workId, aliases, defaultMovementId } = work;
    const metadata: CompactWorkMetadata["movements"][number][] = [];
    const imports: string[] = [];
    const selectors: string[] = [];
    let allHaveReferenceMidi = true;
    const directory = `dist/works/${workId}`;
    for (const { id, movementId, title, key, kind, availability, verification } of work.movements) {
      const selector = { id, movementId };
      metadata.push({
        ...selector, kind, availability, verificationTier: verification?.tier,
        metadata: { title, key, ...(availability === "unavailable" && { verification }) },
      });
      if (availability !== "playable") {
        selectors.push(JSON.stringify(selector));
        continue;
      }

      const movement = byId.get(id);
      assert.ok(movement?.workId === workId && movement.movementId === movementId, `Missing compact movement ${id}`);
      const { voices, voiceOverrides, noteOverrides, referenceMidi } = movement;
      const asset: PackagedCompactMovementAsset = {
        ...selector, workId, voices, voiceOverrides, noteOverrides, metadata: toMetadata(movement),
        score: encodeScoreIRBase64(readMovementScore(movement)),
      };
      const file = `${movementId}.js`;
      write(`${directory}/${file}`, `export default ${JSON.stringify(asset)};\n`);
      write(`${directory}/${movementId}.d.ts`, assetDeclaration(false, referenceMidi !== undefined));

      selectors.push(`{ ...${JSON.stringify(selector)}, load: () => import(${JSON.stringify(`./works/${workId}/${file}`)}).then(({ default: asset }) => asset) }`);
      imports.push(`import movement${imports.length} from ${JSON.stringify(`./${file}`)};`);
      allHaveReferenceMidi &&= referenceMidi !== undefined;
    }
    registry.push(`  { ...${JSON.stringify({ workId, aliases, defaultMovementId })}, movements: [${selectors.join(", ")}] },`);

    const details: CompactWorkMetadata = {
      id: workId, workId, bwv: work.bwv, aliases, defaultMovementId, catalogue: work.catalogue,
      title: work.title, composer: work.composer, collection: work.collection, genre: work.genre, instrumentation: work.instrumentation,
      attribution: work.attribution, survival: work.survival, availability: work.availability, key: work.key,
      versionOf: work.versionOf, arrangementOf: work.arrangementOf, borrowsFrom: work.borrowsFrom, movements: metadata,
    };
    catalog.push(details);
    write(`${directory}.js`, `export default ${JSON.stringify(details)};\n`);
    write(`${directory}.d.ts`, [
      'import type { CompactWorkMetadata } from "../catalog.js";',
      "declare const work: CompactWorkMetadata;",
      "export default work;",
      "",
    ].join("\n"));
    write(`${directory}/all.js`, [
      ...imports,
      `export default Object.freeze([${imports.map((_, position) => `movement${position}`).join(", ")}]);`,
      "",
    ].join("\n"));
    write(`${directory}/all.d.ts`, assetDeclaration(true, imports.length > 0 && allHaveReferenceMidi));
  }

  write("dist/catalog.js", compactCatalogModule(catalog));
  write("dist/catalog.d.ts", workMetadataType);
  write("dist/library.js", [
    'import { createCompactLibrary } from "./src/compact-library.js";',
    "const works = [",
    ...registry,
    "];",
    "export const { play, signature, stop, getVoices, getPerformance } = createCompactLibrary(works);",
    "",
  ].join("\n"));
  write("dist/library.d.ts", [
    'import type { BrowserPlayer } from "./src/browser-player.js";',
    'export type { BrowserPlayer, Instrument, MovementOptions, PlayOptions, ScheduledNote, PerformanceEvent, PerformanceOptions, PerformanceTimeline, Temperament, Voice } from "./src/browser-player.js";',
    'export type { Playback, MixedPlayback } from "./src/oscillator-player.js";',
    ...["play", "signature", "stop", "getVoices", "getPerformance"].map((name) => `export declare const ${name}: BrowserPlayer["${name}"];`),
    "",
  ].join("\n"));
}

export function verifyOriginalScores() {
  const checked = new Set<string>();
  function verify(url: URL, sha: string, member?: { file: string; sha256: string }) {
    const key = JSON.stringify([url.href, sha, member]);
    if (checked.has(key)) return;
    const data = readCorpusFile({ url, sha256: sha });
    if (member) {
      const entries = unzipSync(data, { filter: ({ name }) => name === member.file });
      assert.ok(Object.hasOwn(entries, member.file), `Missing ${member.file} in ${url.pathname}`);
      assert.equal(sha256(entries[member.file]), member.sha256, `SHA-256 mismatch for ${member.file} in ${url.pathname}`);
    }
    checked.add(key);
  }

  for (const { manifestFile, movements } of works) {
    for (const { score, referenceMidi } of movements) {
      const secondDance = referenceMidi?.dancePair?.second;
      if (secondDance) verify(new URL(secondDance.file, manifestFile), secondDance.sha256);
      for (const file of [score, referenceMidi]) {
        if (!file) continue;
        verify(new URL(file.file, manifestFile), file.sha256);
        if (file.conversion) {
          for (const { url, sha256, archiveMember } of conversionFiles(manifestFile, file.conversion)) {
            verify(url, sha256, archiveMember);
          }
        }
      }
    }
  }
}
