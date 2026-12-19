import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import type { CompactMovementSummary } from "../src/asset-player.js";
import type { PlaybackAsset } from "../src/playback-asset.js";
import { isMovementId, isWorkId, type WorkMetadata } from "../src/work-catalog.js";

export const demoAssets = {
  "/": "demo/index.html",
  "/LICENSE": "LICENSE",
  "/demo.css": "demo/demo.css",
  "/demo/main.js": "dist/demo/main.js",
  "/demo/polyphony.js": "dist/demo/polyphony.js",
  "/demo/piano-roll.js": "dist/demo/piano-roll.js",
  "/demo/fugue-entrances.js": "dist/demo/fugue-entrances.js",
  "/demo/practice-loop.js": "dist/demo/practice-loop.js",
  "/demo/encoding.js": "dist/demo/encoding.js",
  "/src/compact-performance.js": "dist/src/compact-performance.js",
  "/src/compact-score.js": "dist/src/compact-score.js",
  "/src/compact-score-bytes.js": "dist/src/compact-score-bytes.js",
  "/src/performance.js": "dist/src/performance.js",
  "/src/ornaments.js": "dist/src/ornaments.js",
  "/src/score-voices.js": "dist/src/score-voices.js",
  "/src/score-ir.js": "dist/src/score-ir.js",
  "/src/score-ties.js": "dist/src/score-ties.js",
  "/src/score-navigation.js": "dist/src/score-navigation.js",
  "/src/score-repeats.js": "dist/src/score-repeats.js",
  "/src/oscillator-player.js": "dist/src/oscillator-player.js",
  "/src/playback-asset.js": "dist/src/playback-asset.js",
};

export type DemoMovement = CompactMovementSummary;

export interface DemoWork extends Omit<WorkMetadata, "movements"> {
  readonly movements: readonly DemoMovement[];
}

export async function compactDemoAssets(root: URL, catalogText?: string) {
  const catalog = new URL("dist/catalog.js", root);
  const prefix = "export default ";
  const text = (catalogText ?? await readFile(catalog, "utf8")).trimEnd();
  assert.ok(text.startsWith(prefix) && text.endsWith(";"), "Invalid generated compact catalog");
  const works = JSON.parse(text.slice(prefix.length, -1)) as DemoWork[];
  assert.ok(Array.isArray(works) && works.length > 0, "The compact catalog must include at least one work");
  const assets = new Map([["/corpus/catalog.js", catalog]]);
  const movements = [];
  const workIds = new Set<string>();
  const ids = new Set<string>();
  for (const { workId, availability, defaultMovementId, movements: leaves } of works) {
    assert.ok(isWorkId(workId) && !workIds.has(workId), `Invalid or duplicate work ID ${workId}`);
    workIds.add(workId);
    const workPath = `works/${workId}.js`;
    assets.set(`/corpus/${workPath}`, new URL(`dist/${workPath}`, root));
    assert.ok(availability === "playable" || availability === "unavailable", `Invalid availability for ${workId}`);
    assert.ok(Array.isArray(leaves), `Missing movements for ${workId}`);
    if (availability === "playable") {
      assert.ok(leaves.some((movement) => movement.movementId === defaultMovementId && movement.availability === "playable"),
        `Missing playable default movement for ${workId}`);
    }
    const local = new Set<string>();
    for (const { id, movementId, availability: movementAvailability } of leaves) {
      assert.ok(isMovementId(movementId) && !local.has(movementId), `Invalid or duplicate movement ID ${movementId} in ${workId}`);
      local.add(movementId);
      assert.ok(isWorkId(id) && !ids.has(id), `Invalid or duplicate movement ID ${id}`);
      ids.add(id);
      assert.ok(movementAvailability === "playable" || movementAvailability === "unavailable", `Invalid availability for ${id}`);
      if (availability !== "playable" || movementAvailability !== "playable") continue;
      const path = `works/${workId}/${movementId}.js`;
      const route = `/corpus/${path}`;
      assets.set(route, new URL(`dist/${path}`, root));
      movements.push({ workId, movementId, id });
    }
  }
  await Promise.all([...assets.values()].map((asset) => access(asset)));
  return { assets, movements };
}

export async function demoAnalysisAssets(corpus: URL | undefined, movements: readonly { workId: string; movementId: string; id: string }[]) {
  const assets = new Map<string, string>();
  if (corpus) {
    for (const { workId, movementId, id } of movements) {
      const data = await readDemoAnalysis(new URL(`${workId}/${id}.playback.json`, corpus));
      if (data !== undefined) assets.set(`/corpus/analysis/${workId}/${movementId}.json`, data);
    }
  }
  return assets;
}

async function readDemoAnalysis(asset: URL): Promise<string | undefined> {
  try {
    const { analysis, sizes } = JSON.parse(await readFile(asset, "utf8")) as Partial<PlaybackAsset>;
    if (analysis && sizes) return `${JSON.stringify({ analysis, sizes })}\n`;
  } catch (error) {
    if (!(error instanceof SyntaxError) && (error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

export function withDemoAnalysis(html: string, paths: Iterable<string>): string {
  const available = Array.from(paths, (path) => path.slice("/corpus/".length));
  return available.length ? html.replace("<body>", `<body data-analysis="${available.join(" ")}">`) : html;
}

export function withDemoSourceLinks(html: string, sourceUrl?: string): string {
  let sourceLink = "";
  if (sourceUrl) {
    const url = new URL(sourceUrl);
    assert.equal(url.protocol, "https:", "Use an HTTPS archive URL for the corresponding source");
    assert.ok(!url.username && !url.password, "The source archive URL must be available without credentials");
    const href = url.href.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
    sourceLink = ` · <a id="corresponding-source" href="${href}">Corresponding source</a>`;
  }
  const marker = "<!-- static-site-links -->";
  assert.ok(html.includes(marker), "The demo must provide a slot for the license and source links");
  return html.replace(marker, () =>
    `<footer aria-label="Project license"><a id="project-license" href="./LICENSE">GPL-3.0-only license</a>${sourceLink}</footer>`);
}
