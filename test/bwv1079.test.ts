import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseMidi, writeMidi } from "midi-file";
import { writeCompactModules } from "../scripts/compact-package.js";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore, works, type Tier1Movement } from "../scripts/corpus.js";
import { verifyPartMidiAttacks } from "../scripts/part-source-attacks.js";
import { compareSourceAttacks } from "../scripts/source-attacks.js";
import type { PerformanceNote } from "../src/performance.js";
import { soundingNotes } from "../src/score-ir.js";

const work = works.find(({ workId }) => workId === "bwv1079");
assert.ok(work);
const scores = movements.filter(({ workId }) => workId === work.workId);
const order = [
  "ricercar-a-3", "ricercar-a-6",
  "canon-cancrizans", "canon-violini-in-unisono", "canon-per-motum-contrarium", "canon-per-augmentationem",
  "canon-per-tonos", "fuga-canonica-in-epidiapente", "canon-perpetuus-super-thema-regium",
  "canon-perpetuus-per-giusti-intervalli", "canon-a-2-quaerendo-invenietis", "canon-a-4-quaerendo-invenietis",
  "sonata-largo", "sonata-allegro", "sonata-andante", "sonata-allegro-finale",
];

function verified(movementId: string): Tier1Movement {
  const movement = scores.find((candidate) => candidate.movementId === movementId);
  assert.ok(movement && isTier1Movement(movement), movementId);
  return movement;
}

function inQuarters(movement: Tier1Movement) {
  return performanceForMovement({ ...readMovementScore(movement), tempoChanges: [{ tick: 0, beatsPerMinute: 60 }] }, movement);
}

test("BWV 1079 retains the 16-movement order and distinguishes the fully printed canon", () => {
  assert.equal(work.collection, "The Musical Offering");
  assert.equal(work.genre, "counterpoint");
  assert.equal(work.key, "C minor");
  assert.deepEqual(work.aliases, ["BWV 1079", "Musikalisches Opfer", "The Musical Offering"]);
  assert.deepEqual(work.instrumentation, ["keyboard", "open score", "flute", "violin", "continuo"]);
  assert.deepEqual(work.movements.map(({ movementId }) => movementId), order);
  const canons = work.movements.slice(2, 12);
  assert.equal(canons.filter(({ kind }) => kind === "puzzle-canon").length, 9);
  assert.deepEqual(canons.filter(({ kind }) => kind === "written-canon").map(({ movementId }) => movementId),
    ["canon-perpetuus-per-giusti-intervalli"]);
  assert.deepEqual(work.movements.slice(-4).map(({ title }) => title), ["Largo", "Allegro", "Andante", "Allegro"]);
  assert.equal(work.defaultMovementId, "ricercar-a-6");
  assert.equal(work.defaultMovementId, work.movements.find(({ availability }) => availability === "playable")?.movementId);
  assert.deepEqual(scores.map(({ movementId }) => movementId), ["ricercar-a-6", "canon-per-tonos"]);
});

test("BWV 1079 pending evidence is confined to its work module and unavailable scores have no leaf", () => {
  const files = new Map<string, string>();
  writeCompactModules((path, source) => { files.set(path, source); }, [work], scores);
  const catalogue = files.get("dist/catalog.js");
  const details = files.get("dist/works/bwv1079.js");
  const all = files.get("dist/works/bwv1079/all.js");
  assert.ok(catalogue && details && all);
  for (const { movementId, availability, verification } of work.movements) {
    if (availability === "playable") continue;
    assert.ok(verification?.tier === 3, movementId);
    assert.match(verification.edition.source, /IMSLP10042-BWV1079-b\.pdf#page=\d+$/);
    assert.equal(files.has(`dist/works/bwv1079/${movementId}.js`), false);
    assert.ok(!all.includes(movementId));
    for (const { measure, description } of verification.pending) {
      assert.ok(measure && description);
      assert.ok(details.includes(description));
      assert.ok(!catalogue.includes(description));
    }
  }
});

test("Ricercar a 6 preserves the C-minor Royal Theme and the six entries in their sounding registers", () => {
  const movement = verified("ricercar-a-6");
  const score = readMovementScore(movement);
  const performance = inQuarters(movement);
  assert.equal(score.measures.length, 206);
  assert.deepEqual(performance.voices?.map(({ id, name }) => [id, name]), [
    ["P1", "Bass"], ["P2", "Tenor II"], ["P3", "Tenor I"], ["P4", "Alto"], ["P5", "Soprano II"], ["P6", "Soprano I"],
  ]);
  const firstEntries = performance.voices?.map(({ id }) => {
    const note = performance.notes.find(({ voiceId }) => voiceId === id);
    assert.ok(note);
    return [1 + note.startSeconds / 4, note.midiPitch];
  });
  // Dörffel p. 12 and Bologna's 1747 impression, with C clefs read at their sounding octaves.
  assert.deepEqual(firstEntries, [[49, 43], [17, 48], [25, 55], [1, 60], [9, 67], [37, 72]]);
  const royalTheme = performance.notes.filter(({ voiceId, startSeconds }) => voiceId === "P4" && startSeconds < 32);
  assert.deepEqual(royalTheme.map(({ startSeconds, midiPitch }) => [startSeconds, midiPitch]), [
    [0, 60], [2, 63], [4, 67], [6, 68], [8, 59], [11, 67], [12, 66], [14, 65], [16, 64], [18, 63],
    [21, 62], [22, 61], [23, 60], [24, 59], [25, 55], [26, 60], [27, 65], [28, 63], [30, 62],
  ]);
  // Dörffel p. 19 prints one breve per line. Mutopia divides them into two tied wholes.
  assert.deepEqual(performance.notes.filter(({ startSeconds }) => startSeconds === 816)
    .map(({ midiPitch, endSeconds }) => [midiPitch, endSeconds]), [[48, 824], [52, 824], [55, 824], [60, 824], [67, 824], [72, 824]]);
});

function interval({ startSeconds, midiPitch, endSeconds }: PerformanceNote) {
  return [startSeconds, midiPitch, endSeconds];
}

test("Per tonos realizes Dörffel's canon at the fifth and repeats the Royal Theme six times rising by whole tones", () => {
  const movement = verified("canon-per-tonos");
  const score = readMovementScore(movement);
  const { notes } = inQuarters(movement);
  const byPart = (id: string) => notes.filter(({ partId }) => partId === id);
  const leader = byPart("P3");
  const answer = byPart("P2");
  // Dörffel p. 43 writes out the first traversal and marks the rising return.
  assert.deepEqual(leader.slice(0, 4).map(interval), [[0.25, 48, 0.5], [0.5, 51, 0.75], [0.75, 55, 1], [1, 60, 3]]);
  assert.deepEqual(answer.map(interval), leader.filter(({ startSeconds }) => startSeconds < 188)
    .map(({ startSeconds, midiPitch, endSeconds }) => [startSeconds + 4, midiPitch + 7, endSeconds + 4]));
  const theme = byPart("P1");
  const original = theme.filter(({ startSeconds }) => startSeconds < 32);
  assert.equal(original.length, 25);
  assert.deepEqual(original.slice(0, 6).map(interval), [
    [0, 60, 1.5], [1.5, 62, 2], [2, 63, 2.5], [2.5, 64, 3], [3, 65, 3.5], [3.5, 66, 4],
  ]);
  for (let cycle = 0; cycle < 6; cycle++) {
    const start = cycle * 32;
    assert.deepEqual(theme.filter(({ startSeconds }) => start <= startSeconds && startSeconds < start + 32).map(interval),
      original.map(({ startSeconds, midiPitch, endSeconds }) => [startSeconds + start, midiPitch + 2 * cycle, endSeconds + start]));
  }
  assert.equal(Math.max(...notes.map(({ endSeconds }) => endSeconds)), 192);
  const last = score.measures.at(-1);
  assert.equal(last?.number, "49");
  assert.ok(![...soundingNotes(score)].some(({ measure }) => measure === last), "The export's final bar contains rests only");
});

test("all admitted BWV 1079 voices retain native track attacks, multiplicities and tie-merged releases", () => {
  for (const movementId of ["ricercar-a-6", "canon-per-tonos"]) {
    const movement = verified(movementId);
    const score = readMovementScore(movement);
    const { referenceMidi } = movement;
    const bytes = readCorpusFile(referenceMidi);
    assert.ok(referenceMidi.partTracks);
    verifyPartMidiAttacks(score, bytes, referenceMidi, referenceMidi.partTracks);
    const { header, tracks } = parseMidi(bytes);
    assert.equal(header.ticksPerBeat, movementId === "ricercar-a-6" ? 384 : 480);
    const ppq = header.ticksPerBeat!;
    // MuseScore's native export releases uniformly one tick before the written endpoint.
    const releaseOffset = movementId === "canon-per-tonos" ? -1 : 0;
    const { notes } = inQuarters(movement);
    const order = ([aStart, aPitch, aEnd]: number[], [bStart, bPitch, bEnd]: number[]) =>
      aStart - bStart || aPitch - bPitch || aEnd - bEnd;
    for (const { partId, track, attacks } of referenceMidi.partTracks) {
      const scoped = Uint8Array.from(writeMidi({ header: { ...header, numTracks: 1 }, tracks: [tracks[track]] }));
      const { reference } = compareSourceAttacks(score, scoped, referenceMidi);
      const intervals = [...reference.holds].flatMap(([pitch, ranges]) => ranges.map(({ start, end }) => {
        assert.ok(start < end, `${movement.id} ${partId} has a zero-length or reversed MIDI hold`);
        return [start, pitch, end];
      }));
      assert.equal(intervals.length, attacks, `${movement.id} ${partId}`);
      const expected = notes.filter((note) => note.partId === partId)
        .map(({ startSeconds, midiPitch, endSeconds }) => [startSeconds * ppq, midiPitch, endSeconds * ppq + releaseOffset]);
      assert.deepEqual(intervals.sort(order), expected.sort(order), `${movement.id} ${partId}`);
    }
  }
});

const python = process.env.JS_BACH_SOURCE_PYTHON;
test("Ricercar a 6 reproduces the locked MusicXML from the original six-staff LilyPond score",
  { skip: python ? false : "Run with JS_BACH_SOURCE_PYTHON set to Python and JS_BACH_SOURCE_LILYPOND set for native replay" }, () => {
    assert.ok(python);
    const { score } = verified("ricercar-a-6");
    assert.ok(score.conversion);
    const directory = mkdtempSync(join(tmpdir(), "js-bach-bwv1079-"));
    try {
      const output = join(directory, score.file);
      const args = [fileURLToPath(new URL(score.conversion.recipe.file, score.url)), "ricercar-a-6", output];
      const lilypond = process.env.JS_BACH_SOURCE_LILYPOND;
      if (lilypond) args.push("--lilypond", lilypond);
      execFileSync(python, args);
      assert.deepEqual(readFileSync(output), readCorpusFile(score));
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
