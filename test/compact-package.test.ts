import assert from "node:assert/strict";
import { test } from "node:test";
import { writeCompactModules } from "../scripts/compact-package.js";
import { movements, works, type CorpusWork, type ScoredMovement } from "../scripts/corpus.js";
import type { CompactWorkMetadata, PackagedCompactMovementAsset } from "../src/asset-player.js";

test("compact work directories expose metadata and package only scored movements in manifest order", () => {
  const wtc = works.find(({ workId }) => workId === "bwv846");
  const prelude = movements.find(({ id }) => id === "bwv846-prelude");
  const fugue = movements.find(({ id }) => id === "bwv846-fugue");
  assert.ok(wtc && prelude && fugue);
  const first: ScoredMovement = {
    ...prelude, id: "folio-opening-token", workId: "sample.folio", movementId: "opening",
  };
  const second: ScoredMovement = {
    ...fugue, id: "later-appendix", workId: "sample.folio", movementId: "slow", referenceMidi: undefined,
    verification: {
      tier: 3, edition: fugue.verification.edition, errata: fugue.verification.errata,
      pending: [{ kind: "onsets", description: "Independent onset comparison pending." }],
    },
  };
  const lostVerification = {
    tier: 3 as const, edition: { name: "Catalogue reference", source: "https://example.test/catalogue" }, errata: [],
    pending: [{ kind: "survival", description: "Only the catalogue description survives." }],
  };
  const work: CorpusWork = {
    ...wtc, workId: "sample.folio", aliases: ["Catalogue 17"], defaultMovementId: "slow",
    movements: [first, {
      id: "known-missing", movementId: "inner", title: "Inner movement", kind: "dance", availability: "unavailable",
      verification: lostVerification,
    }, second],
  };
  const lost: CorpusWork = {
    ...wtc, workId: "lost.folio", aliases: [], defaultMovementId: undefined, availability: "unavailable", survival: "lost",
    movements: [{
      id: "lost-reference", movementId: "opening", title: "Opening", kind: "dance", availability: "unavailable",
      verification: lostVerification,
    }],
  };
  const files = new Map<string, string>();
  // Supply scored rows in a different order to check that the work drives publication order.
  writeCompactModules((path, text) => { files.set(path, text); }, [work, lost], [second, first]);

  function moduleText(path: string): string {
    const file = files.get(`dist/${path}`);
    assert.ok(file, `Missing generated ${path}`);
    return file;
  }

  function moduleData<T>(path: string): T {
    const match = /^export default (.+);\n$/.exec(moduleText(path));
    assert.ok(match, `Expected a data module at ${path}`);
    return JSON.parse(match[1]) as T;
  }

  const directory = moduleData<CompactWorkMetadata[]>("catalog.js");
  const details = [
    moduleData<CompactWorkMetadata>("works/sample.folio.js"),
    moduleData<CompactWorkMetadata>("works/lost.folio.js"),
  ];
  assert.deepEqual(directory, details.map((work) => ({
    ...work,
    movements: work.movements.map(({ metadata: { verification, ...metadata }, ...movement }) => ({ ...movement, metadata })),
  })));
  assert.equal(directory[0].id, "sample.folio");
  assert.equal(directory[0].defaultMovementId, "slow");
  assert.deepEqual(directory[0].movements.map(({ id, availability, verificationTier }) => [id, availability, verificationTier]), [
    ["folio-opening-token", "playable", 1], ["known-missing", "unavailable", 3], ["later-appendix", "playable", 3],
  ]);
  assert.equal(directory[1].availability, "unavailable");
  assert.equal(directory[1].movements[0].verificationTier, 3);
  assert.deepEqual(details[0].movements[1].metadata.verification, lostVerification);
  assert.deepEqual(details[1].movements[0].metadata.verification, lostVerification);
  assert.equal(details[0].movements[2].metadata.verification, undefined);
  assert.doesNotMatch(moduleText("catalog.js"), /"score"|"referenceMidi"|"verification"|"pending"/);
  assert.doesNotMatch(moduleText("works/sample.folio.js"), /"score"|"referenceMidi"/);

  const firstLeaf = moduleData<PackagedCompactMovementAsset>("works/sample.folio/opening.js");
  const secondLeaf = moduleData<PackagedCompactMovementAsset>("works/sample.folio/slow.js");
  assert.equal(firstLeaf.id, first.id);
  assert.equal(secondLeaf.id, second.id);
  assert.ok(firstLeaf.score && secondLeaf.score);
  assert.deepEqual(secondLeaf.metadata.verification, second.verification);
  assert.equal(secondLeaf.metadata.referenceMidi, undefined);

  assert.deepEqual(moduleText("works/sample.folio/all.js").match(/"\.\/\w+\.js"/g), ['"./opening.js"', '"./slow.js"']);
  assert.equal(moduleText("works/lost.folio/all.js"), "export default Object.freeze([]);\n");
  for (const path of ["works/sample.folio/inner", "works/lost.folio/opening"]) {
    assert.equal(files.has(`dist/${path}.js`), false);
    assert.equal(files.has(`dist/${path}.d.ts`), false);
    assert.ok(!moduleText("library.js").includes(`./${path}.js`));
  }
});
