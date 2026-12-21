import assert from "node:assert/strict";
import { test } from "node:test";
import { assertPackagedVerification } from "../scripts/check-packaged-verification.js";
import {
  isTier1Movement, movements, parseWorkSource, validateWorkCatalogue, verifyReviewedMeasures, works,
} from "../scripts/corpus.js";
import type { ScoreIR } from "../src/score-ir.js";
import { isStrictVerification, normalizeWorkAlias } from "../src/work-catalog.js";

const scoreSource = {
  file: "invention.mxl",
  edition: "Fixture MusicXML",
  source: "https://example.test/score",
  license: "CC0-1.0",
  sha256: "a".repeat(64),
};
const referenceMidi = {
  ...scoreSource,
  file: "invention.mid",
  edition: "Fixture MIDI",
  typesetter: "Example Typesetter",
  source: "https://example.test/midi",
  sha256: "b".repeat(64),
};
const playable = {
  id: "bach-invention-a",
  movementId: "opening",
  title: "Invention",
  kind: "invention",
  availability: "playable",
  score: scoreSource,
  referenceMidi,
  expected: { measures: 2, attacks: 11, shiftedMidiAttacks: [{ midiPitch: 60, scoreTick: 5, midiTick: 4 }] },
  verification: { tier: 1 },
};
const unavailable = {
  id: "invention-fragment",
  movementId: "fragment",
  title: "Fragment",
  kind: "invention",
  availability: "unavailable",
};
const manifest = {
  workId: "bwv772.a",
  catalogue: { number: "772a", label: "BWV 772a", sortKey: 772.1 },
  title: "Invention in C major, early version",
  composer: "Johann Sebastian Bach",
  collection: "Inventions",
  genre: "invention",
  instrumentation: ["keyboard"],
  aliases: ["Early C Major Invention"],
  attribution: "authentic",
  survival: "complete",
  availability: "playable",
  versionOf: "bwv772",
  arrangementOf: "bwv772",
  borrowsFrom: ["bwv773"],
  defaultMovementId: "opening",
  movements: [playable, unavailable],
};

test("work, source directory, movement path, and asset record IDs are independent", () => {
  const work = parseWorkSource(manifest, "edition-A");
  assert.equal(work.workId, manifest.workId);
  assert.equal(work.sourceDirectory, "edition-A");
  assert.deepEqual(work.catalogue, manifest.catalogue);
  assert.equal(work.defaultMovementId, "opening");
  assert.equal(work.genre, "invention");
  assert.deepEqual(work.instrumentation, ["keyboard"]);
  assert.equal(work.versionOf, "bwv772");
  assert.equal(work.arrangementOf, "bwv772");
  assert.deepEqual(work.borrowsFrom, ["bwv773"]);
  assert.deepEqual(work.movements.map(({ id, movementId, availability }) => [id, movementId, availability]), [
    ["bach-invention-a", "opening", "playable"], ["invention-fragment", "fragment", "unavailable"],
  ]);
  assert.equal(work.movements[1].score, undefined);
  assert.equal(work.movements[1].verification, undefined);
  assert.equal(normalizeWorkAlias("  EARLY c   Major invention "), "early c major invention");
  assert.throws(() => parseWorkSource({ ...manifest, defaultMovementId: "fragment" }), /playable default movement/);
  assert.throws(() => parseWorkSource({ ...manifest, workId: "../bwv772" }), /work ID/);
  assert.throws(() => parseWorkSource({ ...manifest, movements: [{ ...playable, movementId: "all" }] }), /movement ID/);
  assert.throws(() => parseWorkSource({ ...manifest, movements: [playable, { ...unavailable, movementId: "opening" }] }), /movement paths/);
  assert.throws(() => parseWorkSource({ ...manifest, movements: [{ ...playable, score: { ...scoreSource, file: "../score.mxl" } }] }), /Unsafe/);
});

test("unavailable works can describe known movements without audio or a default", () => {
  const lost = {
    ...manifest, availability: "unavailable", survival: "lost", instrumentation: [], defaultMovementId: undefined,
    attribution: "disputed", movements: [unavailable],
  };
  const work = parseWorkSource(lost);
  assert.deepEqual([work.availability, work.survival, work.attribution], ["unavailable", "lost", "disputed"]);
  assert.deepEqual(work.instrumentation, []);
  assert.equal(work.defaultMovementId, undefined);
  assert.throws(() => parseWorkSource({ ...lost, defaultMovementId: "fragment" }), /cannot have a default/);
  assert.throws(() => parseWorkSource({ ...lost, survival: "fragmentary", movements: [playable] }), /has playable movements/);
  assert.throws(() => parseWorkSource({ ...lost, movements: [{ ...unavailable, referenceMidi }] }), /Reference MIDI requires a score/);
});

test("staff roles require an available score and use separate part and staff scopes", () => {
  const staffRoles = [{ partId: "P1", staff: 1, role: "manual" }, { partId: "P1", staff: 3, role: "pedal" }];
  const movement = { ...playable, staffRoles };
  assert.deepEqual(parseWorkSource({ ...manifest, movements: [movement] }).movements[0].staffRoles, staffRoles);
  assert.throws(() => parseWorkSource({ ...manifest, movements: [playable, { ...unavailable, staffRoles }] }), /Staff roles require a score/);
  assert.throws(() => parseWorkSource({ ...manifest, movements: [{ ...movement, staffRoles: [{ ...staffRoles[0], staff: 0 }] }] }),
    /integer >= 1/);
  assert.throws(() => parseWorkSource({ ...manifest, movements: [{ ...movement, staffRoles: [{ ...staffRoles[0], role: "bass" }] }] }),
    /Invalid .* staff roles/);
  assert.throws(() => parseWorkSource({ ...manifest, movements: [{ ...movement, voices: [{ name: "Bass", ids: ["1"] }] }] }),
    /Staff roles require automatic voice channels/);
});

test("catalogue validation rejects normalized alias collisions and duplicate asset IDs", () => {
  const first = parseWorkSource(manifest, "edition-A");
  const second = {
    ...manifest, workId: "bwv772.b", movements: [{ ...playable, id: "bach-invention-b" }],
  };
  assert.throws(() => validateWorkCatalogue([first, parseWorkSource({
    ...second, aliases: [" EARLY C   MAJOR INVENTION "],
  })]), /Duplicate work ID or alias/);
  assert.throws(() => validateWorkCatalogue([first, parseWorkSource({ ...second, aliases: [], movements: [playable] })]),
    /Duplicate movement record ID/);
  validateWorkCatalogue([first, parseWorkSource({ ...second, aliases: [] })]);
});

test("Tier 1 binds score and MIDI hashes to the existing exact attack baseline", () => {
  const { verification } = parseWorkSource(manifest).movements[0];
  assert.ok(verification?.tier === 1);
  assert.equal(isStrictVerification(verification), true);
  assert.deepEqual(verification.edition, { name: scoreSource.edition, source: scoreSource.source, sha256: scoreSource.sha256 });
  assert.equal(verification.reference.sha256, referenceMidi.sha256);
  assert.deepEqual(verification.counts, { measures: 2, attacks: 11 });
  assert.equal(verification.differences.shiftedMidiAttacks, 1);
  assert.equal(verification.differences.midiOnlyAttacks, 0);
  assert.throws(() => parseWorkSource({ ...manifest, movements: [{ ...playable, referenceMidi: undefined }] }), /Tier 1/);
  assert.throws(() => parseWorkSource({ ...manifest, movements: [{ ...playable, expected: undefined }] }), /Tier 1/);
  assert.throws(() => parseWorkSource({ ...manifest, movements: [{
    ...playable, expected: { ...playable.expected, unknownDifference: 1 },
  }] }), /Unknown MIDI baseline field/);
  assert.throws(() => parseWorkSource({ ...manifest, movements: [{
    ...playable, referenceMidi: { ...referenceMidi, sha256: "not-a-hash" },
  }] }), /SHA-256/);
});

test("Tier 2 requires complete written-measure review and Tier 3 preserves pending issues", () => {
  const human = { tier: 2, reviewer: "Editor", source: "https://example.test/review", measures: ["0", "1"] };
  const noMidi = { ...playable, referenceMidi: undefined, expected: undefined };
  const tier2 = parseWorkSource({ ...manifest, movements: [{ ...noMidi, verification: human }] }).movements[0].verification;
  assert.ok(tier2?.tier === 2);
  assert.equal(isStrictVerification(tier2), true);
  const writtenScore: ScoreIR = {
    partId: "P1", ticksPerQuarter: 4, tempoChanges: [],
    measures: [
      { number: "0", startTick: 0, durationTicks: 1, implicit: true, events: [] },
      { number: "1", startTick: 1, durationTicks: 4, events: [] },
    ],
  };
  verifyReviewedMeasures(writtenScore, tier2, playable.id);
  assert.throws(() => verifyReviewedMeasures(writtenScore, { ...tier2, measures: ["1"] }, playable.id), /every imported measure/);
  assert.throws(() => verifyReviewedMeasures(writtenScore, { ...tier2, measures: ["1", "0"] }, playable.id), /in order/);
  assert.throws(() => parseWorkSource({ ...manifest, movements: [{ ...noMidi, verification: { ...human, measures: [] } }] }),
    /measure-by-measure review/);
  assert.throws(() => parseWorkSource({ ...manifest, movements: [{ ...playable, verification: human }] }), /requires Tier 1/);
  const pending = [{ kind: "edition-difference", description: "Compare the final cadence with the manuscript.", measure: "1" }];
  const tier3 = parseWorkSource({ ...manifest, movements: [{ ...noMidi, verification: { tier: 3, pending } }] }).movements[0].verification;
  assert.ok(tier3?.tier === 3);
  assert.equal(isStrictVerification(tier3), false);
  assert.deepEqual(tier3.pending, pending);
  assert.throws(() => parseWorkSource({ ...manifest, movements: [{ ...noMidi, verification: { tier: 3, pending: [] } }] }), /pending verification items/);
});

test("packaged verification accepts new Tier 2 and Tier 3 evidence while preserving frozen tiers", () => {
  const noMidi = { ...playable, referenceMidi: undefined, expected: undefined };
  const human = { tier: 2, reviewer: "Editor", source: "https://example.test/review", measures: ["0", "1"] };
  const preview = { tier: 3, pending: [{ kind: "edition-difference", description: "Compare the final cadence." }] };
  const { verification: tier2 } = parseWorkSource({
    ...manifest, movements: [{ ...noMidi, verification: human }],
  }).movements[0];
  const { verification: tier3 } = parseWorkSource({
    ...manifest, movements: [{ ...noMidi, verification: preview }],
  }).movements[0];
  assert.equal(tier2?.tier, 2);
  assert.equal(tier3?.tier, 3);

  assertPackagedVerification(playable.id, structuredClone(tier2), tier2);
  assertPackagedVerification(playable.id, structuredClone(tier3), tier3);
  assert.throws(() => assertPackagedVerification(playable.id, { ...tier2, measures: ["0"] }, tier2), /source manifest/);
  assert.throws(() => assertPackagedVerification(playable.id, { ...tier3, pending: [] }, tier3), /source manifest/);
  assert.throws(() => assertPackagedVerification("bwv846-prelude", tier2, tier2), /frozen verification tier/);
  assert.throws(() => assertPackagedVerification("bwv232-kyrie-eleison-ii", tier2, tier2), /frozen verification tier/);
  assert.throws(() => assertPackagedVerification("bwv232-kyrie-eleison-ii", tier3, tier3), /frozen verification tier/);
});

test("all 96 WTC movements retain Tier 1 evidence and both Book II errata stay linked", () => {
  const workIds = new Set(Array.from({ length: 48 }, (_, index) => `bwv${846 + index}`));
  assert.deepEqual(works.filter(({ workId }) => workIds.has(workId)).map(({ workId }) => workId), [...workIds]);
  const wtcMovements = movements.filter(({ workId }) => workIds.has(workId));
  assert.equal(wtcMovements.length, 96);
  assert.ok(wtcMovements.every(isTier1Movement));
  const errata = wtcMovements.filter(({ verification }) => verification.errata.length).map(({ id, verification }) =>
    [id, verification.errata.map(({ measure, offsetTicks, scoreVoice, midiPitch }) => [measure, offsetTicks, scoreVoice, midiPitch])]);
  assert.deepEqual(errata, [
    ["bwv889-fugue", [["23", 24, "5", 48], ["23", 26, "5", 48]]],
    ["bwv891-fugue", [["51", 4, "2", 61], ["51", 12, "2", 70], ["51", 36, "2", 68]]],
  ]);
});
