import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { compactCorpusManifest, compactManifestPath, compactMovementFiles, verifyOriginalScores, writeCompactModules } from "./compact-package.js";
import { isStrictVerification, movements } from "./corpus.js";
import { projectRoot } from "./release-files.js";

const root = fileURLToPath(projectRoot);
const modules = new Map<string, string>();
verifyOriginalScores();
writeCompactModules((file, text) => { modules.set(file, text); });
const manifest = compactCorpusManifest(modules);
modules.set(compactManifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

const stage = mkdtempSync(join(root, "dist", ".compact-corpus-"));
try {
  for (const [file, text] of modules) {
    const target = join(stage, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  // Publish each file atomically, then expose the hashes for the finished set.
  for (const file of modules.keys()) {
    const target = join(root, file);
    mkdirSync(dirname(target), { recursive: true });
    renameSync(join(stage, file), target);
  }
} finally {
  rmSync(stage, { recursive: true, force: true });
}

console.log(`Built ${compactMovementFiles.length} compact movement modules`);
const byTier = [1, 2, 3].map((tier) => movements.filter(({ verification }) => verification.tier === tier).length);
const verified = movements.filter(({ verification }) => isStrictVerification(verification)).length;
console.log(`Playable movements by verification tier: ${byTier.join(" / ")} (Tier 1 / 2 / 3). ${verified} count towards playable completion.`);
