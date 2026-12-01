import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { CompactMovementAsset, CompactMovementMetadata } from "../src/asset-player.js";
import { encodeScoreIRBase64 } from "../src/compact-score.js";
import { sha256 } from "./corpus-baseline.js";
import { movements, readCorpusFile, readMovementScore, works } from "./corpus.js";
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
  "compact-score-bytes", "default-player", "oscillator-player", "performance", "playback-asset", "score-ir", "score-repeats", "score-ties", "score-voices",
].flatMap((module) => [`dist/src/${module}.js`, `dist/src/${module}.d.ts`]);

export const compactManifestPath = "dist/compact-corpus-manifest.json";

export const compactMovementFiles = works.flatMap(({ bwv, movements }) => {
  const workId = `bwv${bwv}`;
  return movementIds(workId, movements.map(({ id }) => id)).map((id) => `dist/works/${workId}/${id}.js`);
});

const generatedFiles = ["dist/browser.js", "dist/catalog.js", "dist/library.js", ...compactMovementFiles, ...works.flatMap(({ bwv }) =>
  [`dist/works/bwv${bwv}.js`, `dist/works/bwv${bwv}/all.js`]),
].flatMap((file) => [file, `${file.slice(0, -3)}.d.ts`]).sort();

export interface CompactCorpusManifest {
  version: string;
  inputsSha256: string;
  files: Record<string, string>;
}

export function compactInputsSha256(): string {
  const buildInputs = ["package-lock.json",
    ...["compact-package", "corpus", "score-slice"].map((module) => `dist/scripts/${module}.js`),
    ...["compact-score", "compact-score-bytes", "import-mxl", "score-ir", "score-repeats", "score-ties", "score-voices"]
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

type MovementMetadata = Pick<CompactMovementAsset, "id" | "movementId"> & {
  readonly metadata: Pick<CompactMovementMetadata, "title" | "key">;
};

interface CompactWorkMetadata {
  readonly id: string;
  readonly bwv: string;
  readonly key: string;
  readonly composer: string;
  readonly collection: string;
  readonly movements: readonly MovementMetadata[];
}

const workMetadataType = [
  'import type { CompactMovementAsset, CompactMovementMetadata } from "./src/asset-player.js";',
  'type MovementMetadata = Pick<CompactMovementAsset, "id" | "movementId"> & {',
  '  readonly metadata: Pick<CompactMovementMetadata, "title" | "key">;',
  '};',
  "export interface CompactWorkMetadata {",
  "  readonly id: string;",
  "  readonly bwv: string;",
  "  readonly key: string;",
  "  readonly composer: string;",
  "  readonly collection: string;",
  "  readonly movements: readonly MovementMetadata[];",
  "}",
  "declare const catalog: readonly CompactWorkMetadata[];",
  "export default catalog;",
  "",
].join("\n");

function toMetadata({ title, key, score, referenceMidi, noteErrata }: (typeof movements)[number]): CompactMovementMetadata {
  return {
    title, key,
    score: {
      edition: score.edition, source: score.source, sha256: score.sha256, license: score.license, licenseUrl: score.licenseUrl,
      upstream: score.upstream, attribution: score.attribution,
      changes: [`Converted from ${score.edition} MusicXML to js-bach compact Score IR.`,
        ...(score.measureRange ? ["Selected the documented measure range."] : []),
        ...(noteErrata?.length ? ["Applied the documented note errata."] : []),
      ].join(" "),
    },
    referenceMidi: {
      typesetter: referenceMidi.typesetter, edition: referenceMidi.edition, source: referenceMidi.source,
      sha256: referenceMidi.sha256, license: referenceMidi.license, licenseUrl: referenceMidi.licenseUrl,
      attribution: referenceMidi.attribution, changes: "Used as an unmodified reference for onset verification.",
    },
  };
}

function movementIds(workId: string, ids: readonly string[]): string[] {
  const prefix = `${workId}-`;
  const local = ids.map((id) => {
    assert.ok(id.startsWith(prefix), `Movement ID ${id} must start with ${prefix}`);
    const movementId = id.slice(prefix.length);
    assert.match(movementId, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `Unsafe movement ID ${id}`);
    assert.ok(movementId !== "all" && movementId !== "index", `Reserved movement ID ${id}`);
    return movementId;
  });
  assert.equal(new Set(local).size, local.length, `Duplicate movement ID in ${workId}`);
  return local;
}

export function writeCompactModules(write: (path: string, text: string) => void): void {
  const byId = new Map(movements.map((movement) => [movement.id, movement]));
  const workIds = works.map(({ bwv }) => `bwv${bwv}`);
  for (const id of workIds) assert.match(id, /^bwv[1-9]\d*$/, `Unsafe work ID ${id}`);
  assert.equal(new Set(workIds).size, workIds.length, "Duplicate work ID");

  const catalog: CompactWorkMetadata[] = [];
  const registry: string[] = [];
  const rootEntry = 'export * from "./src/asset-player.js";\nexport { signature, stop } from "./src/default-player.js";\n';
  write("dist/browser.js", rootEntry);
  write("dist/browser.d.ts", rootEntry);

  for (const [index, work] of works.entries()) {
    const workId = workIds[index];
    const localIds = movementIds(workId, work.movements.map(({ id }) => id));
    const metadata: MovementMetadata[] = [];
    const imports: string[] = [];
    const directory = `dist/works/${workId}`;
    for (const [position, { id }] of work.movements.entries()) {
      const movement = byId.get(id);
      assert.ok(movement && movement.bwv === work.bwv, `Missing compact movement ${id}`);
      const { voices, voiceOverrides, noteOverrides } = movement;
      const movementId = localIds[position];
      const detail = { id, movementId, metadata: toMetadata(movement) };
      const asset: CompactMovementAsset = {
        ...detail, workId, voices, voiceOverrides, noteOverrides,
        score: encodeScoreIRBase64(readMovementScore(movement)),
      };
      const file = `${movementId}.js`;
      write(`${directory}/${file}`, `export default ${JSON.stringify(asset)};\n`);
      write(`${directory}/${movementId}.d.ts`, [
        'import type { CompactMovementAsset } from "../../src/asset-player.js";',
        "declare const movement: CompactMovementAsset;",
        "export default movement;",
        "",
      ].join("\n"));

      registry.push(`  [${JSON.stringify(id)}, () => import(${JSON.stringify(`./works/${workId}/${file}`)}).then(({ default: asset }) => asset)],`);
      imports.push(`import movement${position} from ${JSON.stringify(`./${file}`)};`);
      const { title, key } = detail.metadata;
      metadata.push({ id, movementId, metadata: { title, key } });
    }

    const details: CompactWorkMetadata = {
      id: workId, bwv: work.bwv, key: work.key, composer: work.composer, collection: work.collection, movements: metadata,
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
      `export default Object.freeze([${localIds.map((_, position) => `movement${position}`).join(", ")}]);`,
      "",
    ].join("\n"));
    write(`${directory}/all.d.ts`, [
      'import type { CompactMovementAsset } from "../../src/asset-player.js";',
      "declare const movements: readonly CompactMovementAsset[];",
      "export default movements;",
      "",
    ].join("\n"));
  }

  write("dist/catalog.js", `export default ${JSON.stringify(catalog)};\n`);
  write("dist/catalog.d.ts", workMetadataType);
  write("dist/library.js", [
    'import { createCompactLibrary } from "./src/compact-library.js";',
    "const movements = new Map([",
    ...registry,
    "]);",
    "export const { play, signature, stop, getVoices, getPerformance } = createCompactLibrary((id) => movements.get(id));",
    "",
  ].join("\n"));
  write("dist/library.d.ts", [
    'import type { BrowserPlayer } from "./src/browser-player.js";',
    'export type { BrowserPlayer, Instrument, MovementOptions, PlayOptions, ScheduledNote, PerformanceEvent, PerformanceTimeline, Temperament, Voice } from "./src/browser-player.js";',
    'export type { Playback, MixedPlayback } from "./src/oscillator-player.js";',
    ...["play", "signature", "stop", "getVoices", "getPerformance"].map((name) => `export declare const ${name}: BrowserPlayer["${name}"];`),
    "",
  ].join("\n"));
}

export function verifyOriginalScores() {
  const checked = new Set<string>();
  for (const movement of movements) {
    for (const file of [movement.score, movement.referenceMidi]) {
      const key = JSON.stringify([file.url.href, file.sha256]);
      if (checked.has(key)) continue;
      readCorpusFile(file);
      checked.add(key);
    }
  }
}
