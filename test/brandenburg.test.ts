import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { writeMidi, type MidiEvent } from "midi-file";
import { isTier1Movement, movements, readMovementScore, works } from "../scripts/corpus.js";
import { verifyPartMidiAttacks } from "../scripts/part-source-attacks.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { importMusicXml } from "../src/import-mxl.js";
import { midiPitch, soundingNotes, type ScoreIR } from "../src/score-ir.js";

const batch = new Set(["bwv1046", "bwv1047", "bwv1048"]);
const worksInBatch = works.filter(({ workId }) => batch.has(workId));
const scores = movements.filter((movement) => worksInBatch.some(({ workId }) => movement.workId === workId));

test("the first three Brandenburg concertos preserve all ten catalogue positions", () => {
  assert.deepEqual(worksInBatch.map(({ workId, genre, movements }) => [workId, genre, movements.length]), [
    ["bwv1046", "concerto", 4], ["bwv1047", "concerto", 3], ["bwv1048", "concerto", 3],
  ]);
  for (const work of worksInBatch) {
    assert.equal(work.collection, "Brandenburg Concertos");
    const first = work.movements.find(({ availability }) => availability === "playable");
    assert.equal(work.defaultMovementId, first?.movementId, work.workId);
    for (const movement of work.movements) {
      if (movement.availability === "playable") {
        assert.equal(movement.verification?.tier, 1, movement.id);
        assert.ok(movement.referenceMidi?.partTracks?.length, movement.id);
      } else {
        assert.equal(movement.score, undefined, movement.id);
        assert.ok(movement.verification?.tier === 3 && movement.verification.pending.every(({ measure }) => measure), movement.id);
      }
    }
  }
});

test("the admitted Brandenburg scores preserve their Score IR and have reviewed source fields", () => {
  assert.ok(scores.length > 0);
  for (const movement of scores) {
    assert.ok(isTier1Movement(movement), movement.id);
    const score = readMovementScore(movement, { onSourceFeatures: ({ features }) => {
      assert.deepEqual(features.filter(({ disposition }) => disposition === "unreviewed"), [], movement.id);
    } });
    assert.deepEqual(decodeScoreIR(encodeScoreIR(score)), score, movement.id);
  }
});

function writtenScore(id: string): ScoreIR {
  const movement = scores.find((entry) => entry.id === id);
  assert.ok(movement && isTier1Movement(movement), id);
  return readMovementScore(movement);
}

test("the source hunting horns and violino piccolo project the printed pitches once", () => {
  for (const [id, anchors] of [
    ["bwv1046-allegro", [["P1", 67, 60], ["P2", 60, 53], ["P7", 62, 65]]],
    ["bwv1046-adagio", [["P7", 70, 73]]],
  ] as const) {
    const notes = [...soundingNotes(writtenScore(id))];
    for (const [part, written, sounding] of anchors) {
      const attack = notes.find(({ note }) => note.partId === part && !note.tieStop && !note.grace);
      assert.ok(attack, `${id} ${part}`);
      assert.deepEqual([midiPitch(attack.note.pitch), attack.pitch], [written, sounding], `${id} ${part}`);
    }
  }
});

test("the BWV 1047 Rust trumpet opening maps written C4, E4 and G4 to one F transposition", () => {
  const notes = ["C", "E", "G"].map((step) =>
    `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice></note>`).join("");
  const score = importMusicXml(`<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Tromba in F</part-name></score-part></part-list>
    <part id="P1"><measure number="1"><attributes><divisions>1</divisions><transpose><diatonic>3</diatonic><chromatic>5</chromatic></transpose></attributes>
    ${notes}</measure></part></score-partwise>`);
  assert.deepEqual([...soundingNotes(decodeScoreIR(encodeScoreIR(score)))].map(({ note, pitch }) => [midiPitch(note.pitch), pitch]),
    [[60, 65], [64, 69], [67, 72]]);
});

test("BWV 1048 Adagio preserves just the two printed chords on all ten staves", () => {
  const score = writtenScore("bwv1048-adagio");
  assert.deepEqual(score.parts?.map(({ name }) => name), [
    "Violino I", "Violino II", "Violino III", "Viola I", "Viola II", "Viola III",
    "Violoncello I", "Violoncello II", "Violoncello III", "Violone",
  ]);
  assert.equal(score.measures.length, 1);
  const all = [...soundingNotes(score)];
  for (const [onset, written, bass] of [
    [0, [69, 64, 64, 69, 60, 48, 48, 48, 48, 48], 36],
    [2, [71, 66, 63, 63, 54, 55, 47, 47, 47, 47], 35],
  ] as const) {
    const chord = all.filter(({ note }) => note.offsetTicks === onset * score.ticksPerQuarter);
    assert.deepEqual(chord.map(({ note }) => midiPitch(note.pitch)), written);
    assert.deepEqual(chord.map(({ pitch }) => pitch), [...written.slice(0, -1), bass]);
    assert.ok(chord.every(({ note }) => note.durationTicks === 2 * score.ticksPerQuarter));
    assert.ok(chord.every(({ note }) => note.notations.some(({ kind }) => kind === "fermata") === (onset === 2)));
  }
  assert.equal(all.length, 20);
});

test("physical tracks reject swaps and missing unisons that pooled pitch locations cannot detect", () => {
  const note = (partId: string, step: "C" | "D", offsetTicks: number) => ({
    kind: "note" as const, pitch: { step, alter: 0, octave: 5 }, partId, offsetTicks, durationTicks: 2,
    voice: "1", staff: 1, tieStart: false, tieStop: false, notations: [],
  });
  const score: ScoreIR = {
    partId: "P1", parts: [{ id: "P1" }, { id: "P2" }], ticksPerQuarter: 4, tempoChanges: [],
    measures: [{ number: "1", startTick: 0, durationTicks: 4, events: [note("P1", "C", 0), note("P1", "D", 2), note("P2", "D", 2)] }],
  };
  const tone = (pitch: number, delay: number): MidiEvent[] => [
    { type: "noteOn", deltaTime: delay, channel: 0, noteNumber: pitch, velocity: 64 },
    { type: "noteOff", deltaTime: 2, channel: 0, noteNumber: pitch, velocity: 0 },
  ];
  const tracks = [[...tone(72, 0), ...tone(74, 0)], tone(74, 2)];
  const encode = (tracks: MidiEvent[][]) =>
    Uint8Array.from(writeMidi({ header: { format: 1, numTracks: tracks.length, ticksPerBeat: 4 }, tracks }));
  const midi = encode(tracks);
  const baseline = [{ partId: "P1", track: 0, attacks: 2 }, { partId: "P2", track: 1, attacks: 1 }];
  verifyPartMidiAttacks(score, midi, {}, baseline);
  assert.throws(() => verifyPartMidiAttacks(score, midi, {}, baseline.map((row) => ({ ...row, track: 1 - row.track }))),
    /Missing written attacks/);
  assert.throws(() => verifyPartMidiAttacks(score, encode([tracks[0], []]), {}, baseline), /Missing written attacks in P2/);
});

test("Brandenburg Node source recipes reproduce their locked outputs", () => {
  const recipes = new Map<string, Set<string>>();
  for (const { score, referenceMidi } of scores) {
    for (const asset of [score, referenceMidi]) {
      if (!asset?.conversion?.recipe.file.endsWith(".mjs")) continue;
      const url = new URL(asset.conversion.recipe.file, asset.url);
      const files = recipes.get(url.href) ?? new Set<string>();
      files.add(asset.file);
      recipes.set(url.href, files);
    }
  }
  assert.ok(recipes.size > 0);
  for (const [recipe, files] of recipes) {
    const directory = mkdtempSync(join(tmpdir(), "js-bach-brandenburg-recipe-"));
    try {
      execFileSync(process.execPath, [fileURLToPath(recipe), directory]);
      for (const file of files) {
        assert.deepEqual(readFileSync(join(directory, file)), readFileSync(new URL(file, recipe)), file);
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }
});
