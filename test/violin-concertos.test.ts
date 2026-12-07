import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import { parseMidi, type MidiEvent } from "midi-file";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { verifyPartMidiAttacks } from "../scripts/part-source-attacks.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { importMusicXml, readMxlMusicXml } from "../src/import-mxl.js";
import { soundingNotes } from "../src/score-ir.js";
import { expandWrittenRepeats } from "../src/score-repeats.js";

const newConcertos = new Set(["bwv1041", "bwv1042"]);

function verifiedMovement(id: string) {
  const movement = movements.find((entry) => entry.id === id);
  assert.ok(movement && isTier1Movement(movement), id);
  return movement;
}

type NoteSpan = [onset: number, pitch: number, release: number];

function compareSpans(a: NoteSpan, b: NoteSpan): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

function nativeSpans(track: MidiEvent[], partId: string): NoteSpan[] {
  let tick = 0;
  const active = new Map<number, number>();
  const spans: NoteSpan[] = [];
  for (const event of track) {
    tick += event.deltaTime;
    if (event.type !== "noteOn" && event.type !== "noteOff") continue;
    const pitch = event.noteNumber;
    if (event.type === "noteOn" && event.velocity > 0) {
      assert.ok(!active.has(pitch), partId);
      active.set(pitch, tick);
    } else {
      const onset = active.get(pitch);
      assert.ok(onset !== undefined, partId);
      spans.push([onset, pitch, tick]);
      active.delete(pitch);
    }
  }
  assert.equal(active.size, 0, partId);
  return spans;
}

test("the three violin concertos retain all nine ordered movements and the earliest playable default", () => {
  const concertos = works.filter(({ collection }) => collection === "Violin Concertos");
  assert.deepEqual(concertos.map(({ workId, genre, movements: entries }) => [
    workId, genre, entries.map(({ movementId }) => movementId),
  ]), [
    ["bwv1041", "concerto", ["allegro", "andante", "allegro-assai"]],
    ["bwv1042", "concerto", ["allegro", "adagio", "allegro-assai"]],
    ["bwv1043", "concerto", ["vivace", "largo-ma-non-tanto", "allegro"]],
  ]);
  for (const work of concertos) {
    assert.equal(work.defaultMovementId, work.movements.find(({ availability }) => availability === "playable")?.movementId);
    if (!newConcertos.has(work.workId)) continue;
    assert.deepEqual(work.instrumentation, ["solo violin", "strings", "continuo"]);
    for (const movement of work.movements) {
      if (movement.availability === "playable") {
        const scored = verifiedMovement(movement.id);
        assert.ok(scored.referenceMidi.partTracks?.length, movement.id);
        const score = readMovementScore(scored);
        assert.deepEqual(decodeScoreIR(encodeScoreIR(score)), score, movement.id);
      } else {
        assert.equal(movement.score, undefined, movement.id);
        assert.ok(movement.verification?.tier === 3 && movement.verification.pending.every(({ measure }) => measure), movement.id);
      }
    }
  }
});

test("BWV 1041 [Allegro] preserves the pickup, Rust's m. 60 solo pitch and all six MIDI lines", () => {
  const movement = verifiedMovement("bwv1041-allegro");
  const score = readMovementScore(movement);
  assert.equal(movement.title, "[Allegro]");
  assert.equal(score.measures.length, 172);
  assert.equal(score.measures[0].durationTicks, score.ticksPerQuarter / 2);
  const notes = [...soundingNotes(score)];
  assert.deepEqual(score.parts?.map(({ id }) => id), ["P1", "P2", "P3", "P4", "P5", "P6"]);
  assert.deepEqual(["P1", "P2", "P3", "P4", "P5", "P6"].map((partId) => notes.find(({ note }) => note.partId === partId)?.pitch),
    [76, 76, 72, 69, 45, 33]);
  assert.equal(notes.find(({ measure, note }) => measure.number === "60" && note.partId === "P1" && note.offsetTicks === 18)?.pitch, 80);
  assert.deepEqual(notes.filter(({ measure }) => measure === score.measures.at(-1)).map(({ pitch }) => pitch),
    [69, 69, 69, 60, 45, 33]);
  const performance = performanceForMovement(score, movement);
  assert.equal(performance.durationSeconds, 171.25);
  assert.equal(performance.notes.length, 3_825);
  assert.deepEqual(movement.referenceMidi.partTracks?.map(({ attacks }) => attacks), [1071, 546, 561, 441, 603, 603]);
});

test("BWV 1041 Node recipe recreates the admitted score and MIDI excerpt byte for byte", () => {
  const { score, referenceMidi } = verifiedMovement("bwv1041-allegro");
  assert.ok(score.conversion && referenceMidi.conversion);
  assert.deepEqual(score.conversion.recipe, referenceMidi.conversion.recipe);
  const directory = mkdtempSync(join(tmpdir(), "js-bach-violin-concerto-"));
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL(score.conversion.recipe.file, score.url)), directory]);
    for (const asset of [score, referenceMidi]) {
      assert.deepEqual(readFileSync(join(directory, asset.file)), readCorpusFile(asset), asset.file);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("BWV 1042 Adagio preserves the split solo line and all five native attack and release streams", () => {
  const movement = movements.find(({ id }) => id === "bwv1042-adagio");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const reference = readCorpusFile(movement.referenceMidi);
  const performance = performanceForMovement(score, movement);
  assert.equal(score.measures.length, 57);
  assert.ok(score.measures.every(({ durationTicks }) => durationTicks === 3 * score.ticksPerQuarter));
  assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 60 }]);
  assert.equal(performance.durationSeconds, 171);

  const pitches = Array.from(soundingNotes(score));
  const solo = (number: string, voice: string) => pitches.filter(({ measure, note }) =>
    measure.number === number && note.partId === "P1" && note.voice === voice);
  assert.deepEqual(solo("18", "2").map(({ pitch, note }) => [pitch, note.offsetTicks, note.tieStart, note.tieStop]),
    [[77, 0, true, false], [77, score.ticksPerQuarter, false, true]]);
  assert.deepEqual(solo("20", "2").map(({ pitch }) => pitch), [81, 80]);
  assert.deepEqual(pitches.filter(({ measure, note }) =>
    measure.number === "22" && note.notations.some(({ kind }) => kind === "fermata")).map(({ note }) => note.partId),
  ["P1", "P2", "P3", "P4", "P5"]);
  assert.deepEqual(pitches.filter(({ measure }) => measure.number === "57").map(({ pitch }) => pitch), [61, 61, 61, 49]);

  const midi = parseMidi(reference);
  assert.equal(midi.header.ticksPerBeat, 384);
  assert.equal(midi.tracks.length, 6);
  const counts = [478, 247, 256, 232, 379];
  for (const [index, count] of counts.entries()) {
    const partId = `P${index + 1}`;
    const written = performance.notes.filter((note) => note.partId === partId)
      .map(({ startSeconds, midiPitch, endSeconds }): NoteSpan => [384 * startSeconds, midiPitch, 384 * endSeconds]);
    assert.equal(written.length, count);
    if (partId === "P4") {
      const reallocated = written.findIndex(([tick, pitch]) => tick === 29_856 && pitch === 61);
      assert.deepEqual(written[reallocated], [29_856, 61, 29_952]);
      written.splice(reallocated, 1, [29_856, 61, 29_908], [29_908, 61, 29_951]);
    }
    assert.deepEqual(nativeSpans(midi.tracks[index + 1], partId).sort(compareSpans), written.sort(compareSpans), partId);
  }
});

test("the early BWV 1042 Adagio grace requires one adjacent written anchor and its exact native onset", () => {
  const movement = verifiedMovement("bwv1042-adagio");
  const score = readMovementScore(movement);
  const tracks = movement.referenceMidi.partTracks;
  assert.ok(tracks);
  const viola = tracks.find(({ partId }) => partId === "P4");
  const grace = viola?.earlyGraceAttacks?.[0];
  assert.deepEqual(grace, { anchorTick: 29_952, anchorPitch: 59, midiTick: 29_908, gracePitch: 61 });
  assert.ok(grace);
  const midi = readCorpusFile(movement.referenceMidi);
  verifyPartMidiAttacks(score, midi, movement.referenceMidi, tracks);
  assert.throws(() => verifyPartMidiAttacks(score, midi, movement.referenceMidi,
    tracks.map((track) => track === viola ? { ...track, earlyGraceAttacks: [] } : track)), /Unexpected MIDI-only attacks in P4/);
  assert.throws(() => verifyPartMidiAttacks(score, midi, movement.referenceMidi,
    tracks.map((track) => track === viola ? { ...track, earlyGraceAttacks: [{ ...grace, midiTick: 29_909 }] } : track)), /distinct MIDI grace/);
  assert.throws(() => verifyPartMidiAttacks(score, midi, movement.referenceMidi,
    tracks.map((track) => track === viola ? { ...track, earlyGraceAttacks: [grace, grace] } : track)), /one on-time principal/);
});

test("the early BWV 1042 Adagio grace rejects explicit MusicXML timing rules", () => {
  const movement = verifiedMovement("bwv1042-adagio");
  const midi = readCorpusFile(movement.referenceMidi);
  const tracks = movement.referenceMidi.partTracks;
  assert.ok(tracks);
  const xml = readMxlMusicXml(readCorpusFile(movement.score));
  const document = new DOMParser().parseFromString(xml, "application/xml");
  const viola = Array.from(document.getElementsByTagName("part")).find((part) => part.getAttribute("id") === "P4");
  const measure = Array.from(viola?.getElementsByTagName("measure") ?? []).find((bar) => bar.getAttribute("number") === "27");
  const grace = measure?.getElementsByTagName("grace").item(0);
  assert.ok(grace);
  const serializer = new XMLSerializer();

  for (const attribute of ["steal-time-following", "make-time"]) {
    grace.setAttribute(attribute, "50");
    const score = importMusicXml(serializer.serializeToString(document));
    const written = [...soundingNotes(score)].find(({ measure, note }) => measure.number === "27" && note.partId === "P4" && note.grace);
    assert.equal(written?.note.grace?.attributes[attribute], "50");
    assert.throws(() => verifyPartMidiAttacks(score, midi, movement.referenceMidi, tracks),
      new RegExp(`Early MIDI grace .* unsupported MusicXML timing attribute ${attribute}`));
    grace.removeAttribute(attribute);
  }

  grace.setAttribute("slash", "yes");
  verifyPartMidiAttacks(importMusicXml(serializer.serializeToString(document)), midi, movement.referenceMidi, tracks);
});

test("BWV 1042 Allegro gives the first pass its continuo pickup and closes at Fine on the da capo", () => {
  const movement = verifiedMovement("bwv1042-allegro");
  const score = readMovementScore(movement);
  const played = expandWrittenRepeats(decodeScoreIR(encodeScoreIR(score)));
  assert.equal(score.measures.length, 123);
  assert.deepEqual(played.measures.map(({ number }) => number), [
    ...Array.from({ length: 122 }, (_, index) => String(index + 1)),
    ...Array.from({ length: 51 }, (_, index) => String(index + 1)), "52b",
  ]);
  const bass = (number: string) => [...soundingNotes(played)].filter(({ measure, note }) => measure.number === number && note.partId === "P5");
  assert.deepEqual(bass("52").slice(-4).map(({ pitch, note }) => [pitch, note.offsetTicks]),
    [[56, 80], [54, 88], [52, 96], [51, 112]]);
  assert.deepEqual(bass("52b").slice(-1).map(({ pitch, note }) => [pitch, note.offsetTicks, note.durationTicks]), [[40, 64, 32]]);
  assert.deepEqual(movement.referenceMidi.partTracks?.map(({ attacks }) => attacks), [2455, 1269, 929, 970, 1260]);
});

test("BWV 1042 Allegro assai retains the five written ritornello returns and split solo line", () => {
  const movement = verifiedMovement("bwv1042-allegro-assai");
  const score = readMovementScore(movement);
  assert.equal(score.measures.length, 160);
  assert.equal(expandWrittenRepeats(score).measures.length, 160);
  const notes = [...soundingNotes(score)];
  const solo = (number: string) => notes.filter(({ measure, note }) => measure.number === number && note.partId === "P1");
  for (const number of [1, 33, 65, 97, 145]) {
    assert.deepEqual(notes.filter(({ note, measure }) => note.partId === "P1" && Number(measure.number) >= number)
      .slice(0, 5).map(({ pitch }) => pitch), [64, 66, 68, 71, 76], `ritornello at m. ${number}`);
  }
  assert.deepEqual(solo("82").filter(({ note }) => note.offsetTicks === 0).map(({ pitch }) => pitch).sort((a, b) => a - b), [68, 71]);
  assert.deepEqual(notes.filter(({ measure }) => measure === score.measures.at(-1)).map(({ pitch }) => pitch), [76, 76, 71, 68, 52]);
  assert.deepEqual(movement.referenceMidi.partTracks?.map(({ attacks }) => attacks), [906, 502, 334, 320, 352]);
});

test("BWV 1042 outer movements retain every native pitch, onset and release in its physical track", () => {
  const nativeTick = (seconds: number) => {
    const tick = seconds * 384 * 110 / 60;
    const rounded = Math.round(tick);
    assert.ok(Math.abs(tick - rounded) < 1e-6, "Performance must stay on the 384 PPQ source grid");
    return rounded;
  };
  for (const id of ["bwv1042-allegro", "bwv1042-allegro-assai"]) {
    const movement = verifiedMovement(id);
    const score = readMovementScore(movement);
    const performance = performanceForMovement(score, movement);
    const midi = parseMidi(readCorpusFile(movement.referenceMidi));
    assert.equal(midi.header.ticksPerBeat, 384);
    for (const { partId, track, attacks } of movement.referenceMidi.partTracks ?? []) {
      const written = performance.notes.filter((note) => note.partId === partId)
        .map(({ startSeconds, midiPitch, endSeconds }): NoteSpan => [nativeTick(startSeconds), midiPitch, nativeTick(endSeconds)]);
      assert.equal(written.length, attacks, `${id} ${partId}`);
      assert.deepEqual(nativeSpans(midi.tracks[track], partId).sort(compareSpans), written.sort(compareSpans), `${id} ${partId}`);
    }
  }
});

const python = process.env.JS_BACH_SOURCE_PYTHON;
test("BWV 1042 python-ly recipes recreate the admitted MusicXML files byte for byte",
  { skip: python ? false : "Run with JS_BACH_SOURCE_PYTHON pointing to Python with python-ly 0.9.10" }, () => {
    assert.ok(python);
    const directory = mkdtempSync(join(tmpdir(), "js-bach-mutopia-29-"));
    const adagio = verifiedMovement("bwv1042-adagio").score;
    const allegro = verifiedMovement("bwv1042-allegro").score;
    const finale = verifiedMovement("bwv1042-allegro-assai").score;
    assert.ok(adagio.conversion && allegro.conversion && finale.conversion);
    assert.deepEqual(allegro.conversion.recipe, finale.conversion.recipe);
    try {
      execFileSync(python, [fileURLToPath(new URL(adagio.conversion.recipe.file, adagio.url)), join(directory, adagio.file)]);
      execFileSync(python, [fileURLToPath(new URL(allegro.conversion.recipe.file, allegro.url)), directory]);
      for (const score of [adagio, allegro, finale]) {
        assert.deepEqual(readFileSync(join(directory, score.file)), readCorpusFile(score), score.file);
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
