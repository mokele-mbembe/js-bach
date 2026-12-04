import assert from "node:assert/strict";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { compactCatalogModule } from "../scripts/compact-package.js";
import type { CompactMovementSummary, CompactWorkMetadata } from "../src/asset-player.js";

const workCount = 1_000;
const collections = [
  { title: "Chorale", collection: "Organ chorales", genre: "chorale", instrumentation: ["organ"], movementCount: 1 },
  { title: "Cantata", collection: "Cantatas", genre: "cantata", instrumentation: ["soprano", "strings", "continuo"], movementCount: 6 },
  { title: "Suite", collection: "Instrumental works", genre: "suite", instrumentation: ["strings", "continuo"], movementCount: 4 },
] as const;
const keys = ["C major", "D minor", "E-flat major", "F major", "G minor", "A minor"];
const evidenceGaps = ["a missing staff", "an uncertain repeat", "disputed transposition", "incomplete notation", "a conflicting bass line"];

function syntheticWork(index: number): CompactWorkMetadata {
  const { title, collection, genre, instrumentation, movementCount } = collections[index % collections.length];
  const number = index + 1;
  const workId = `fixture-${number}`;
  const key = keys[index % keys.length];
  const unavailable = index % 5 === 0;
  const movements: CompactMovementSummary[] = Array.from({ length: movementCount }, (_, position) => {
    const movementNumber = position + 1;
    const movementId = `movement-${movementNumber}`;
    const pending = unavailable || (position !== 0 && (index + position) % 3 === 0);
    const reference = `${number} folio ${movementNumber}`;
    const measure = 1 + (index * 7 + position * 13) % 127;
    const gap = evidenceGaps[(index + position) % evidenceGaps.length];
    return {
      id: `${workId}-${movementId}`, movementId, kind: genre,
      availability: pending ? "unavailable" : "playable",
      verificationTier: pending ? 3 : 1,
      metadata: {
        title: `${title} ${number}, movement ${movementNumber}`, key,
        ...(pending && {
          verification: {
            tier: 3,
            edition: { name: `Source facsimile ${reference}`, source: `https://example.test/scan/${number}/${movementNumber}` },
            errata: [],
            pending: [
              { kind: "edition", measure: String(measure), description: `Compare ${reference} with the original manuscript. The current transcription has ${gap} in the ${key} movement, which prevents an independent score comparison.` },
              { kind: "onsets", description: `Verify the reading at measure ${measure + 2} against an independent edition for item ${number}. The temporary reference has no event-by-event audit of the ${instrumentation.join(" and ")} parts.` },
            ],
          },
        }),
      },
    };
  });
  return {
    id: workId, workId, bwv: String(number), aliases: [`Fixture appendix ${number}`, `Example collection item ${number}`],
    defaultMovementId: unavailable ? undefined : movements[0].movementId,
    catalogue: { number: String(number), label: `Fixture ${number}`, sortKey: number },
    title: `${title} fixture ${number}`, composer: "Fixture composer", collection, genre, instrumentation,
    attribution: "authentic", survival: "complete", availability: unavailable ? "unavailable" : "playable",
    key, borrowsFrom: [], movements,
  };
}

test("the catalog at 1,000 works keeps long pending evidence out of the initial index", (t) => {
  const works = Array.from({ length: workCount }, (_, index) => syntheticWork(index));
  const movements = works.flatMap((work) => work.movements);
  const playable = movements.filter(({ availability }) => availability === "playable").length;
  const unavailable = movements.length - playable;
  const full = `export default ${JSON.stringify(works)};\n`;
  const index = compactCatalogModule(works);
  const sizes = (content: string) => ({ raw: Buffer.byteLength(content), gzip: gzipSync(content).length });
  const fullSize = sizes(full);
  const indexSize = sizes(index);

  assert.ok(playable > 0 && unavailable > 0);
  assert.doesNotMatch(index, /"verification":/);
  assert.ok(indexSize.raw < fullSize.raw);
  assert.ok(indexSize.gzip < fullSize.gzip * 0.8);
  t.diagnostic(`Catalog size (B, Node default gzip) for ${works.length} synthetic works, ${playable} playable and ${unavailable} unavailable movements: ` +
    `full ${fullSize.raw} raw / ${fullSize.gzip} gzip; index ${indexSize.raw} raw / ${indexSize.gzip} gzip`);
});
