import assert from "node:assert/strict";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readCompactCorpus, readCompactFile } from "./compact-package.js";
import { currentCorpus } from "./corpus-output.js";
import { compactDemoAssets, demoAnalysisAssets, demoAssets, readDemoAnalysis, withDemoAnalysis, withDemoSourceLinks } from "./demo-assets.js";

const args = process.argv.slice(2);
assert.ok(args.length === 0 || (args.length === 1 && args[0] === "--analysis"), "Usage: npm run build:pages:built -- [--analysis]");

const root = new URL("../../", import.meta.url);
const manifest = readCompactCorpus();
const catalog = readCompactFile(manifest, "dist/catalog.js");
const compact = await compactDemoAssets(root, catalog.toString("utf8"));
const corpus = args.length === 1 ? currentCorpus() : undefined;
const destination = fileURLToPath(new URL("../pages/", import.meta.url));
const stage = mkdtempSync(fileURLToPath(new URL("../.pages-", import.meta.url)));

function stagePath(to: string): string {
  const path = join(stage, to);
  mkdirSync(dirname(path), { recursive: true });
  return path;
}

try {
  for (const [route, file] of Object.entries(demoAssets)) {
    if (route !== "/") copyFileSync(new URL(file, root), stagePath(route.slice(1)));
  }
  for (const route of compact.assets.keys()) {
    const file = `dist/${route.slice("/corpus/".length)}`;
    writeFileSync(stagePath(route.slice(1)), file === "dist/catalog.js" ? catalog : readCompactFile(manifest, file));
  }
  let hasAnalysis = false;
  if (corpus) {
    for (const [route, source] of demoAnalysisAssets(corpus, compact.movements)) {
      const sidecar = await readDemoAnalysis(source);
      if (sidecar === undefined) continue;
      writeFileSync(stagePath(route.slice(1)), sidecar);
      hasAnalysis = true;
    }
  }

  const html = withDemoSourceLinks(readFileSync(new URL(demoAssets["/"], root), "utf8"), process.env.JS_BACH_PAGES_SOURCE_URL);
  writeFileSync(join(stage, "index.html"), hasAnalysis ? withDemoAnalysis(html) : html);

  // Keep any preceding site intact until all files for its replacement are ready.
  chmodSync(stage, 0o755);
  rmSync(destination, { recursive: true, force: true });
  renameSync(stage, destination);
} finally {
  rmSync(stage, { recursive: true, force: true });
}

console.log(`Built GitHub Pages demo with ${compact.movements.length} movements at ${destination}`);
