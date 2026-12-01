import assert from "node:assert/strict";
import type { CompactMovementAsset, CompactMovementMetadata } from "../src/asset-player.js";
import { encodeScoreIRBase64 } from "../src/compact-score.js";
import { movements, readMovementScore, works } from "./corpus.js";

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
  "compact-score-bytes", "default-player", "performance", "score-ir", "score-repeats", "score-ties", "score-voices",
].flatMap((module) => [`dist/src/${module}.js`, `dist/src/${module}.d.ts`]);

type MovementMetadata = Pick<CompactMovementAsset, "id" | "movementId" | "metadata">;

interface CompactWorkMetadata {
  readonly id: string;
  readonly bwv: string;
  readonly key: string;
  readonly composer: string;
  readonly collection: string;
  readonly movements: readonly MovementMetadata[];
}

const workMetadataType = [
  'import type { CompactMovementAsset } from "./src/asset-player.js";',
  "export interface CompactWorkMetadata {",
  "  readonly id: string;",
  "  readonly bwv: string;",
  "  readonly key: string;",
  "  readonly composer: string;",
  "  readonly collection: string;",
  '  readonly movements: readonly Pick<CompactMovementAsset, "id" | "movementId" | "metadata">[];',
  "}",
  "declare const catalog: readonly CompactWorkMetadata[];",
  "export default catalog;",
  "",
].join("\n");

function toMetadata({ title, key, score, referenceMidi }: (typeof movements)[number]): CompactMovementMetadata {
  return {
    title, key,
    score: {
      edition: score.edition, source: score.source, license: score.license, licenseUrl: score.licenseUrl,
      upstream: score.upstream, attribution: score.attribution,
      changes: `Converted from ${score.edition} MusicXML to js-bach compact Score IR.`,
    },
    referenceMidi: { typesetter: referenceMidi.typesetter, edition: referenceMidi.edition, source: referenceMidi.source },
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
      metadata.push(detail);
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
}
