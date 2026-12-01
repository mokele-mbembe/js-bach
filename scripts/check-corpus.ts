import { fileURLToPath } from "node:url";
import { run } from "node:test";
import { spec } from "node:test/reporters";
import { normalizeWorkAlias } from "../src/work-catalog.js";
import { movements, works } from "./corpus.js";

const selected = new Set<string>();
for (const request of process.argv.slice(2)) {
  const alias = normalizeWorkAlias(request);
  const matches = works.filter(({ workId, catalogue, aliases }) =>
    [workId, catalogue.number, catalogue.label, ...aliases].some((name) => normalizeWorkAlias(name) === alias));
  if (matches.length !== 1) {
    console.error(matches.length ? `Ambiguous work: ${request}` : `Unknown work: ${request}`);
    process.exit(1);
  }
  selected.add(matches[0].workId);
}

const ids = movements.filter(({ workId }) => selected.size === 0 || selected.has(workId)).map(({ id }) => id);
if (!ids.length) {
  console.log("The selected works have no score assets to check.");
} else {
  const alternatives = ids.map((id) => id.replace(/\./g, "\\.")).join("|");
  const tests = run({
    files: [fileURLToPath(new URL("../test/import-mxl.test.js", import.meta.url))],
    testNamePatterns: new RegExp(`^(?:${alternatives}) `),
  });
  tests.on("test:fail", () => { process.exitCode = 1; });
  tests.compose(spec).pipe(process.stdout);
}
