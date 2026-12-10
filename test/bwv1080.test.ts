import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseMidi, writeMidi, type MidiEvent } from "midi-file";
import { writeCompactModules } from "../scripts/compact-package.js";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { verifyPartMidiAttacks, type PartMidiBaseline } from "../scripts/part-source-attacks.js";
import { projectWrittenMidiHolds } from "../scripts/strict-midi-holds.js";
import { soundingNotes, type NoteEvent, type ScoreIR } from "../src/score-ir.js";
import { expandWrittenRepeats } from "../src/score-repeats.js";

const ordered = [
  "contrapunctus-1", "contrapunctus-2", "contrapunctus-3", "contrapunctus-4",
  "contrapunctus-5", "contrapunctus-6", "contrapunctus-7", "contrapunctus-8",
  "contrapunctus-9", "contrapunctus-10", "contrapunctus-11",
  "contrapunctus-12-rectus", "contrapunctus-12-inversus",
  "contrapunctus-13-rectus", "contrapunctus-13-inversus",
  "canon-per-augmentationem-in-contrario-motu", "canon-alla-ottava", "canon-alla-decima", "canon-alla-duodecima",
  "fuga-a-2-clav-rectus", "fuga-a-2-clav-inversus", "contrapunctus-14",
];
const work = works.find(({ workId }) => workId === "bwv1080");
assert.ok(work);
const scores = movements.filter(({ workId }) => workId === work.workId);
const parts = ["Soprano", "Alto", "Tenor", "Bass"];

function verified(id: string) {
  const movement = scores.find(({ movementId }) => movementId === id);
  assert.ok(movement && isTier1Movement(movement), id);
  return movement;
}

test("BWV 1080 registers all 22 entries from BWV 1080.1–19 in order", () => {
  assert.equal(work.title, "The Art of Fugue");
  assert.equal(work.collection, "The Art of Fugue");
  assert.equal(work.genre, "counterpoint");
  assert.deepEqual(work.instrumentation, ["open score"]);
  assert.deepEqual(work.aliases, ["BWV 1080", "Die Kunst der Fuge", "The Art of Fugue"]);
  assert.equal(work.survival, "fragmentary");
  assert.deepEqual(work.movements.map(({ movementId }) => movementId), ordered);
  assert.equal(work.defaultMovementId, "contrapunctus-1");
  assert.equal(work.defaultMovementId, scores[0]?.movementId);
  assert.deepEqual(work.movements.filter(({ availability }) => availability === "unavailable").map(({ movementId }) => movementId), [
    "contrapunctus-8", "contrapunctus-13-rectus", "canon-alla-ottava", "canon-alla-decima", "fuga-a-2-clav-rectus",
  ]);
  for (const movement of work.movements) {
    if (movement.availability === "unavailable") {
      assert.ok(movement.verification?.tier === 3, movement.id);
      assert.ok(movement.verification.pending.every(({ measure }) => measure), movement.id);
    } else {
      const source = verified(movement.movementId);
      assert.ok(source.referenceMidi.partTracks?.length, movement.id);
    }
  }
});

test("BWV 1080 pending evidence stays in the work module", () => {
  const output = new Map<string, string>();
  writeCompactModules((file, text) => { output.set(file, text); }, [work], scores);
  const catalogue = output.get("dist/catalog.js");
  const details = output.get("dist/works/bwv1080.js");
  const all = output.get("dist/works/bwv1080/all.js");
  assert.ok(catalogue && details && all);
  for (const movement of work.movements) {
    if (movement.verification?.tier !== 3) continue;
    assert.equal(output.has(`dist/works/bwv1080/${movement.movementId}.js`), false);
    assert.ok(!all.includes(movement.movementId));
    for (const { description } of movement.verification.pending) {
      assert.ok(details.includes(description));
      assert.ok(!catalogue.includes(description));
    }
  }
});

test("BWV 1080 C-clef parts preserve the Rust pitches and independent mixer IDs", () => {
  const movement = verified("contrapunctus-1");
  const score = readMovementScore(movement);
  assert.deepEqual(score.parts?.map(({ name }) => name), parts);
  const performance = performanceForMovement(score, movement);
  assert.deepEqual(performance.voices?.map(({ id, name, partId }) => [id, name, partId]),
    parts.map((name, index) => [`P${index + 1}`, name, `P${index + 1}`]));
  assert.deepEqual(performance.voices?.map(({ id }) => performance.notes.find(({ voiceId }) => voiceId === id)?.midiPitch),
    [69, 62, 57, 50]);
  const tiedEb = [...soundingNotes(score)].filter(({ measure, note, pitch }) =>
    measure.number === "76" && note.partId === "P1" && pitch === 75);
  assert.deepEqual(tiedEb.map(({ note }) => [note.offsetTicks / score.ticksPerQuarter, note.tieStart, note.tieStop]),
    [[1.5, true, false], [2, false, true]]);
});

function partNotes(score: ScoreIR, partId: string) {
  return [...soundingNotes(score)].filter(({ note }) => note.partId === partId);
}

function notesInBar(score: ScoreIR, partId: string, bar: string) {
  return partNotes(score, partId).filter(({ measure }) => measure.number === bar);
}

function rhythmInBar(score: ScoreIR, partId: string, bar: string) {
  return notesInBar(score, partId, bar).map(({ pitch, note }) =>
    [pitch, note.offsetTicks / score.ticksPerQuarter, note.durationTicks / score.ticksPerQuarter]);
}

const diatonicDegree = ({ step, octave }: NoteEvent["pitch"]) => octave * 7 + "CDEFGAB".indexOf(step);

test("Contrapunctus 5 preserves the subject entries and both soprano voices at mm. 88–89", () => {
  const score = readMovementScore(verified("contrapunctus-5"));
  assert.deepEqual(rhythmInBar(score, "P2", "1"), [[69, 0, 2], [62, 2, 1.5], [64, 3.5, 0.5]]);
  assert.deepEqual([["P4", "4"], ["P1", "7"], ["P3", "10"]].map(([partId, bar]) =>
    rhythmInBar(score, partId, bar)[0]), [[50, 0, 2], [74, 0, 2], [62, 0, 2]]);
  for (const [bar, pitch, durations] of [["88", 69, [0.5, 1.5]], ["89", 70, [0.5, 0.5]]] as const) {
    assert.deepEqual(notesInBar(score, "P1", bar).filter(({ note }) => note.offsetTicks / score.ticksPerQuarter === 2.5)
      .map(({ note, pitch }) => [note.voice, pitch, note.durationTicks / score.ticksPerQuarter]),
    [["1", pitch, durations[0]], ["2", pitch, durations[1]]]);
  }
  // The two last bars transcribe the single printed breve in each line.
  const closing = projectWrittenMidiHolds(score, 384).filter(({ interval: [start] }) => start >= 89 * 1536);
  assert.deepEqual(closing.map(({ interval: [start, pitch, end] }) => [start, pitch, end - start]),
    [74, 66, 62, 54, 57, 50].map((pitch) => [89 * 1536, pitch, 3072]));
});

test("Contrapunctus 6 retains its French dotted rhythm and the split voices at the cadence", () => {
  const score = readMovementScore(verified("contrapunctus-6"));
  assert.deepEqual(rhythmInBar(score, "P4", "1"), [[50, 0, 2], [57, 2, 1.5], [55, 3.5, 0.5]]);
  assert.deepEqual(rhythmInBar(score, "P2", "15").slice(0, 4),
    [[76, 0, 1], [76, 1, 0.75], [74, 1.75, 0.125], [73, 1.875, 0.125]]);
  assert.deepEqual(notesInBar(score, "P2", "15").slice(0, 2).map(({ note }) => [note.tieStart, note.tieStop]),
    [[true, false], [false, true]]);
  assert.deepEqual(notesInBar(score, "P1", "76").filter(({ note }) => note.voice === "2").map(({ pitch }) => pitch), [74, 79, 78]);
  assert.deepEqual(notesInBar(score, "P3", "79").filter(({ note }) => note.offsetTicks / score.ticksPerQuarter === 2)
    .map(({ pitch, note }) => [pitch, note.voice]), [[57, "1"], [62, "1"], [54, "2"]]);
});

test("Contrapunctus 7 preserves the diminished and augmented subject entries", () => {
  const score = readMovementScore(verified("contrapunctus-7"));
  assert.deepEqual(rhythmInBar(score, "P3", "1").slice(0, 3), [[62, 0, 1], [69, 1, 0.75], [67, 1.75, 0.25]]);
  assert.deepEqual(rhythmInBar(score, "P1", "2"), [[81, 0, 2], [74, 2, 1.5], [76, 3.5, 0.5]]);
  const alto = rhythmInBar(score, "P2", "3").slice(0, 3);
  assert.deepEqual(alto, [[74, 0, 1], [69, 1, 0.75], [71, 1.75, 0.25]]);
  const bass = [...rhythmInBar(score, "P4", "5"),
    ...rhythmInBar(score, "P4", "6").map(([pitch, onset, hold]) => [pitch, onset + 4, hold])];
  assert.deepEqual(bass, alto.map(([pitch, onset, hold]) => [pitch - 24, onset * 4, hold * 4]));
  assert.deepEqual(notesInBar(score, "P1", "58").filter(({ note }) => note.offsetTicks === 0)
    .map(({ pitch, note }) => [pitch, note.voice, note.tieStart]), [[74, "1", true], [74, "2", false]]);
});

test("Contrapunctus 11 retains the subject, its two written grace eighths, and the closing lines", () => {
  const score = readMovementScore(verified("contrapunctus-11"));
  assert.deepEqual(rhythmInBar(score, "P2", "1"), [[62, 1, 1], [69, 2, 1], [67, 3, 1]]);
  for (const [partId, bar, grace, principal] of [["P2", "7", 65, 64], ["P1", "57", 74, 73]] as const) {
    assert.deepEqual(notesInBar(score, partId, bar).slice(0, 2).map(({ pitch, note }) =>
      [pitch, note.offsetTicks, note.grace?.type]), [[grace, 0, "eighth"], [principal, 0, undefined]]);
  }
  const closing = notesInBar(score, "P1", "183");
  assert.deepEqual(closing.map(({ pitch, note }) => [pitch, note.voice, note.offsetTicks / score.ticksPerQuarter]), [
    [77, "1", 1], [79, "1", 1.5], [77, "1", 2], [76, "1", 3],
    [74, "2", 1], [76, "2", 1.5], [74, "2", 2], [73, "2", 3],
  ]);
  assert.deepEqual([...soundingNotes(score)].filter(({ measure }) => measure.number === "184")
    .map(({ pitch, note }) => [pitch, note.notations.some(({ kind }) => kind === "fermata")]),
  [[74, true], [66, true], [57, true], [50, true]]);
});

test("The augmentation canon doubles both endpoints in contrary motion and exchanges the leading voice", () => {
  const score = readMovementScore(verified("canon-per-augmentationem-in-contrario-motu"));
  const written = (partId: string) => partNotes(score, partId).filter(({ note }) => !note.grace && !note.tieStop);
  const holds = (partId: string) => projectWrittenMidiHolds({
    ...score,
    measures: score.measures.map((measure) => ({
      ...measure, events: measure.events.filter((event) => event.kind === "note" && event.partId === partId),
    })),
  }, 384).map(({ interval }) => interval);
  const pitches = [written("P1"), written("P2")];
  const [upper, lower] = [holds("P1"), holds("P2")];
  assert.deepEqual(upper.slice(0, 4), [[0, 62, 192], [192, 70, 384], [384, 69, 1152], [1152, 67, 1536]]);
  assert.deepEqual(lower.slice(0, 4), [[6144, 57, 6528], [6528, 49, 6912], [6912, 50, 8448], [8448, 52, 9216]]);
  for (let index = 0; index < 187; index++) {
    const [start, pitch, end] = upper[index];
    const [answerStart, answerPitch, answerEnd] = lower[index];
    assert.deepEqual([pitches[0][index].pitch, pitches[1][index].pitch], [pitch, answerPitch]);
    assert.deepEqual([answerStart, answerEnd], [start, end].map((tick) => 6144 + tick * 2));
    if (index < 147) assert.equal(diatonicDegree(pitches[0][index].note.pitch) + diatonicDegree(pitches[1][index].note.pitch), 55);
  }
  assert.deepEqual(rhythmInBar(score, "P2", "53"), [[50, 0, 0.5], [58, 0.5, 0.5], [57, 1, 2], [55, 3, 1]]);
  assert.deepEqual(rhythmInBar(score, "P1", "57"), [[81, 0, 1], [73, 1, 1], [74, 2, 2]]);
  assert.deepEqual(rhythmInBar(score, "P1", "58").slice(0, 2), [[74, 0, 2], [76, 2, 2]]);
  const printedOrnaments = [...soundingNotes(score)].filter(({ note }) =>
    note.notations.some(({ kind }) => kind === "other-ornament"));
  assert.deepEqual(printedOrnaments.map(({ measure, note, pitch }) => [measure.number, note.partId, pitch]),
    [["40", "P1", 78], ["53", "P1", 61], ["92", "P2", 66], ["105", "P2", 49]]);
  assert.deepEqual([upper.at(-1), lower.at(-1)], [[165888, 74, 167424], [165888, 50, 167424]]);
});

test("Contrapunctus 12 is a diatonic mirror across all four reversed parts", () => {
  const rectus = readMovementScore(verified("contrapunctus-12-rectus"));
  const inversus = readMovementScore(verified("contrapunctus-12-inversus"));
  for (const score of [rectus, inversus]) {
    assert.equal(score.measures.length, 56);
    assert.equal(score.measures[0].durationTicks, 6 * score.ticksPerQuarter);
  }
  assert.deepEqual(partNotes(rectus, "P4").slice(0, 7).map(({ pitch }) => pitch), [50, 57, 53, 50, 49, 50, 52]);
  assert.deepEqual(partNotes(inversus, "P1").slice(0, 7).map(({ pitch }) => pitch), [69, 62, 65, 69, 70, 69, 67]);

  for (let index = 1; index <= 4; index++) {
    const original = partNotes(rectus, `P${index}`);
    const reflected = partNotes(inversus, `P${5 - index}`);
    assert.equal(original.length, reflected.length);
    for (const [position, { measure, note }] of original.entries()) {
      const mirror = reflected[position];
      assert.equal(mirror.measure.number, measure.number);
      assert.equal(mirror.note.offsetTicks / inversus.ticksPerQuarter, note.offsetTicks / rectus.ticksPerQuarter);
      assert.equal(mirror.note.durationTicks / inversus.ticksPerQuarter, note.durationTicks / rectus.ticksPerQuarter);
      assert.equal(diatonicDegree(mirror.note.pitch) + diatonicDegree(note.pitch), 55);
    }
  }
});

test("Contrapunctus 13 inversus and its two-clavier version retain their distinct printed scoring", () => {
  const threePart = readMovementScore(verified("contrapunctus-13-inversus"));
  const twoClavier = readMovementScore(verified("fuga-a-2-clav-inversus"));
  for (const score of [threePart, twoClavier]) {
    assert.equal(score.measures.length, 72, "The 71 numbered bars follow the opening pickup");
    assert.equal(score.measures[0].number, "0");
    assert.deepEqual(partNotes(score, "P1").slice(0, 3).map(({ pitch }) => pitch), [74, 69, 81]);
  }
  const middle = partNotes(threePart, "P2");
  for (const [bar, pitch] of [["14", 60], ["16", 62]] as const) {
    assert.deepEqual(middle.filter(({ measure, note }) => measure.number === bar &&
      [2, 5].includes(3 * note.offsetTicks / threePart.ticksPerQuarter)).map((note) => note.pitch), [pitch, pitch]);
  }
  assert.ok(middle.some(({ measure, note, pitch }) => measure.number === "48" &&
    note.offsetTicks === 2 * threePart.ticksPerQuarter && note.durationTicks === 2 * threePart.ticksPerQuarter && pitch === 70));
  assert.deepEqual(twoClavier.parts?.map(({ name }) => name),
    ["Clavier I right hand", "Clavier I left hand", "Clavier II right hand", "Clavier II left hand"]);
  const opening = partNotes(twoClavier, "P1").slice(0, 3);
  // Rust p. 85 starts the rectus on the second clavier, p. 89 its reflection on the first.
  const rectusOpening = [
    { step: "A", alter: 0, octave: 4 }, { step: "D", alter: 0, octave: 5 }, { step: "D", alter: 0, octave: 4 },
  ] satisfies NoteEvent["pitch"][];
  assert.deepEqual(opening.map(({ note }, index) => diatonicDegree(note.pitch) + diatonicDegree(rectusOpening[index])),
    [69, 69, 69]);
  // The dotted response in the opposite hand agrees with both printed orientations.
  assert.deepEqual(rhythmInBar(twoClavier, "P4", "17").slice(0, 2), [[50, 0, 1.5], [52, 1.5, 0.5]]);
  assert.deepEqual(rhythmInBar(threePart, "P3", "17").slice(0, 2), [[50, 0, 1.5], [52, 1.5, 0.5]]);
  const last = twoClavier.measures.at(-1);
  assert.ok(last);
  assert.deepEqual([...soundingNotes(twoClavier)].filter(({ measure }) => measure === last).map(({ pitch }) => pitch),
    [78, 62, 69, 62]);
});

test("Fuga a 3 Soggetti retains the tenor B–A–C–H and the autograph break in bar 239", () => {
  const movement = verified("contrapunctus-14");
  const score = readMovementScore(movement);
  assert.equal(score.measures.length, 239);
  const tenor = partNotes(score, "P3");
  const theme = tenor.findIndex(({ measure, note }) => measure.number === "193" && note.offsetTicks === 2 * score.ticksPerQuarter);
  assert.ok(theme >= 0);
  assert.deepEqual(tenor.slice(theme, theme + 4).map(({ measure, note, pitch }) =>
    [measure.number, note.offsetTicks / score.ticksPerQuarter, pitch]),
  [["193", 2, 58], ["194", 0, 57], ["194", 2, 60], ["195", 0, 59]]);

  const last = score.measures.at(-1);
  assert.ok(last);
  assert.equal(last.number, "239");
  assert.deepEqual([...soundingNotes(score)].filter(({ measure }) => measure === last).map(({ note, pitch }) =>
    [note.partId, note.offsetTicks / score.ticksPerQuarter, pitch, note.durationTicks / score.ticksPerQuarter]), [
    ["P2", 0, 65, 1], ["P3", 0, 62, 0.5], ["P3", 0.5, 64, 0.5], ["P3", 1, 62, 0.5],
    ["P3", 1.5, 60, 0.5], ["P3", 2, 59, 0.5], ["P3", 2.5, 57, 0.5], ["P3", 3, 59, 0.5],
    ["P3", 3.5, 62, 0.5], ["P4", 0, 50, 1],
  ]);
});

test("Canon alla Duodecima preserves the 12th, the printed repeat and the Finale", () => {
  const movement = verified("canon-alla-duodecima");
  const score = readMovementScore(movement);
  const opening = (partId: string) => partNotes(score, partId).slice(0, 4).map(({ measure, note, pitch }) =>
    [(measure.startTick + note.offsetTicks) * 384 / score.ticksPerQuarter, pitch]);
  assert.deepEqual(opening("P2"), [[0, 50], [128, 52], [256, 50], [384, 49]]);
  assert.deepEqual(opening("P1"), [[12288, 69], [12416, 71], [12544, 69], [12672, 68]]);
  assert.equal(score.measures.length, 78);
  assert.deepEqual(score.measures.filter(({ repeatStart }) => repeatStart).map(({ number }) => number), ["9"]);
  assert.deepEqual(score.measures.filter(({ repeatEnd }) => repeatEnd).map(({ number, repeatEnd }) => [number, repeatEnd]), [["75", 2]]);
  const performed = expandWrittenRepeats(score).measures;
  assert.equal(performed.length, 145);
  assert.deepEqual(performed.slice(73, 77).map(({ number }) => number), ["74", "75", "9", "10"]);
  assert.deepEqual(performed.slice(-4).map(({ number }) => number), ["75", "76", "77", "78"]);
  const last = performed.at(-1);
  assert.ok(last);
  assert.deepEqual([...soundingNotes({ ...score, measures: [last] })].map(({ pitch }) => pitch), [74, 38]);
});

test("each admitted BWV 1080 part matches every native MIDI onset and tie-joined release", () => {
  for (const { movementId } of scores) {
    const movement = verified(movementId);
    const score = readMovementScore(movement);
    const { referenceMidi } = movement;
    const bytes = readCorpusFile(referenceMidi);
    assert.ok(referenceMidi.partTracks, movement.id);
    verifyPartMidiAttacks(score, bytes, referenceMidi, referenceMidi.partTracks);
    // The corpus verifier already compares all held intervals on exact tracks.
    if (referenceMidi.partTracks.every(({ exactIntervals }) => exactIntervals !== undefined)) continue;
    const { header, tracks } = parseMidi(bytes);
    assert.ok(header.ticksPerBeat);
    const ppq = header.ticksPerBeat;
    const performance = performanceForMovement({ ...score, tempoChanges: [{ tick: 0, beatsPerMinute: 60 }] }, movement);
    const sortNotes = ([aStart, aPitch, aEnd]: number[], [bStart, bPitch, bEnd]: number[]) =>
      aStart - bStart || aPitch - bPitch || aEnd - bEnd;
    function toTick(quarters: number): number {
      const tick = quarters * ppq;
      assert.ok(Math.abs(tick - Math.round(tick)) < 1e-8, `${movement.id} has an off-grid note`);
      return Math.round(tick);
    }
    for (const { partId, track, attacks } of referenceMidi.partTracks) {
      const active = new Map<string, number>();
      const native: number[][] = [];
      let tick = 0;
      for (const event of tracks[track]) {
        tick += event.deltaTime;
        if (event.type !== "noteOn" && event.type !== "noteOff") continue;
        const key = `${event.channel}:${event.noteNumber}`;
        if (event.type === "noteOn" && event.velocity > 0) {
          assert.ok(!active.has(key), `${movement.id} track ${track} contains an overlapping unison`);
          active.set(key, tick);
        } else {
          const start = active.get(key);
          assert.ok(start !== undefined && tick > start, `${movement.id} track ${track} contains an invalid release`);
          native.push([start, event.noteNumber, tick]);
          active.delete(key);
        }
      }
      assert.equal(active.size, 0);
      assert.equal(native.length, attacks);
      const written = performance.notes.filter((note) => note.partId === partId)
        .map(({ startSeconds, midiPitch, endSeconds }) => [toTick(startSeconds), midiPitch, toTick(endSeconds)]);
      assert.deepEqual(written.sort(sortNotes), native.sort(sortNotes), `${movement.id} ${partId}`);
    }
  }
});

test("Exact MIDI anchors preserve same-part voices, max release, and every unrelated interval", () => {
  const note = (
    partId: string, voice: string, step: NoteEvent["pitch"]["step"], offsetTicks: number, durationTicks: number,
  ): NoteEvent => ({
    kind: "note", offsetTicks, durationTicks, voice, partId, staff: 1, pitch: { step, alter: 0, octave: 4 },
    tieStart: false, tieStop: false, notations: [],
  });
  const score: ScoreIR = {
    partId: "P1", ticksPerQuarter: 384, tempoChanges: [], parts: [{ id: "P1", name: "Upper" }, { id: "P2", name: "Lower" }],
    measures: [{
      number: "1", startTick: 0, durationTicks: 1536, events: [
        note("P1", "1", "D", 0, 192), note("P1", "2", "D", 0, 384), note("P1", "1", "E", 384, 192),
        { ...note("P1", "1", "F", 768, 0), grace: { type: "eighth", attributes: {} } },
        note("P1", "1", "G", 768, 192), note("P2", "1", "D", 0, 384), note("P2", "1", "A", 384, 384),
      ],
    }],
  };
  const evidence: PartMidiBaseline[] = [{
    partId: "P1", track: 0, attacks: 4, exactIntervals: {
      collapsedUnisons: [{ tick: 0, midiPitch: 62, voices: [{ voice: "1", endTick: 192 }, { voice: "2", endTick: 384 }] }],
      graces: [{ anchorTick: 768, anchorPitch: 67, voice: "1", gracePitch: 65, midiTick: 718, releaseOffset: 142 }],
    },
  }, { partId: "P2", track: 1, attacks: 2, exactIntervals: {} }];
  function renderMidi({ unisonEnd = 384, otherRelease = 576, lowerUnison = true, grace = true } = {}) {
    function track(intervals: number[][]): MidiEvent[] {
      const absolute = intervals.flatMap(([start, end, noteNumber]) => [
        { tick: start, type: "noteOn" as const, noteNumber, channel: 0, velocity: 90 },
        { tick: end, type: "noteOff" as const, noteNumber, channel: 0, velocity: 0 },
      ]).sort((a, b) => a.tick - b.tick || a.velocity - b.velocity);
      return [
        ...absolute.map(({ tick, ...event }, index) => ({ ...event, deltaTime: tick - (absolute[index - 1]?.tick ?? 0) })),
        { deltaTime: 0, type: "endOfTrack" },
      ];
    }
    const upper = [[0, unisonEnd, 62], [384, otherRelease, 64], [768, 960, 67]];
    if (grace) upper.push([718, 910, 65]);
    const lower = [[384, 768, 69]];
    if (lowerUnison) lower.push([0, 384, 62]);
    return Uint8Array.from(writeMidi({ header: { format: 1, numTracks: 2, ticksPerBeat: 384 }, tracks: [track(upper), track(lower)] }));
  }
  verifyPartMidiAttacks(score, renderMidi(), {}, evidence);
  for (const rejected of [{ unisonEnd: 192 }, { otherRelease: 718 }, { lowerUnison: false }, { grace: false }]) {
    assert.throws(() => verifyPartMidiAttacks(score, renderMidi(rejected), {}, evidence), /native onsets, multiplicities and releases/);
  }
  const withoutGrace = {
    ...score, measures: score.measures.map((measure) => ({
      ...measure, events: measure.events.filter((event) => event.kind !== "note" || !event.grace),
    })),
  };
  assert.throws(() => verifyPartMidiAttacks(withoutGrace, renderMidi(), {}, evidence), /immediately preceding written grace/);
});

const python = process.env.JS_BACH_SOURCE_PYTHON;
test("the BWV 1080 recipes rebuild the MusicXML and retained reference MIDI byte for byte",
  { skip: python ? false : "Run with JS_BACH_SOURCE_PYTHON pointing to Python with python-ly 0.9.10" }, () => {
    assert.ok(python);
    const directory = mkdtempSync(join(tmpdir(), "js-bach-bwv1080-"));
    try {
      for (const { movementId } of scores) {
        const { score, referenceMidi } = verified(movementId);
        assert.ok(score.conversion);
        const { recipe, tool } = score.conversion;
        const scorePath = join(directory, score.file);
        const midiPath = join(directory, referenceMidi.file);
        const args = [fileURLToPath(new URL(recipe.file, score.url)), movementId, scorePath];
        const exact = referenceMidi.partTracks?.every(({ exactIntervals }) => exactIntervals !== undefined);
        if (referenceMidi.conversion || exact) args.push("--reference-midi", midiPath);
        const lilypond = process.env.JS_BACH_SOURCE_LILYPOND;
        if (lilypond && tool.name === "LilyPond and Python") args.push("--lilypond", lilypond);
        execFileSync(python, args);
        assert.deepEqual(readFileSync(scorePath), readCorpusFile(score), score.file);
        if (referenceMidi.conversion || exact) assert.deepEqual(readFileSync(midiPath), readCorpusFile(referenceMidi), referenceMidi.file);
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
