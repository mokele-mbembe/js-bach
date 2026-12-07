import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseMidi, writeMidi } from "midi-file";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { verifyPartMidiAttacks } from "../scripts/part-source-attacks.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { soundingNotes } from "../src/score-ir.js";
import { expandWrittenRepeats } from "../src/score-repeats.js";

const suites = works.filter(({ collection }) => collection === "Orchestral Suites");

test("all four orchestral suites retain 24 ordered movements and the earliest verified default", () => {
  assert.deepEqual(suites.map(({ workId, genre, movements }) => [workId, genre, movements.map(({ movementId }) => movementId)]), [
    ["bwv1066", "suite", ["ouverture", "courante", "gavotte", "forlane", "menuet", "bourree", "passepied"]],
    ["bwv1067", "suite", ["ouverture", "rondeau", "sarabande", "bourree", "polonaise", "menuet", "badinerie"]],
    ["bwv1068", "suite", ["ouverture", "air", "gavotte", "bourree", "gigue"]],
    ["bwv1069", "suite", ["ouverture", "bourree", "gavotte", "menuet", "rejouissance"]],
  ]);
  for (const work of suites) {
    assert.equal(work.collection, "Orchestral Suites");
    assert.equal(work.defaultMovementId, work.movements.find(({ availability }) => availability === "playable")?.movementId);
    for (const movement of work.movements) {
      if (movement.availability === "playable") {
        assert.ok(movement.verification?.tier === 1 && movement.referenceMidi?.partTracks?.length, movement.id);
      } else {
        assert.equal(movement.score, undefined, movement.id);
        assert.ok(movement.verification?.tier === 3 && movement.verification.pending.every(({ measure }) => measure), movement.id);
      }
    }
  }
});

test("BWV 1068 Air retains the four original written lines and both traversals of each strain", () => {
  const movement = verifiedMovement("bwv1068-air");
  const score = readMovementScore(movement);
  const decoded = decodeScoreIR(encodeScoreIR(score));
  assert.deepEqual(decoded, score);
  const performed = expandWrittenRepeats(decoded);
  assert.deepEqual(performed.measures.map(({ number }) => number), ranges([1, 24], [13, 24]));
  const performance = performanceForMovement(decoded, movement);
  assert.deepEqual(performance.voices?.map(({ id, name }) => [id, name]),
    [["P1", "Violin I"], ["P2", "Violin II"], ["P3", "Viola"], ["P4", "Violoncello"]]);
  assert.deepEqual(performance.notes.filter(({ startSeconds }) => startSeconds === 0).map(({ midiPitch }) => midiPitch).sort((a, b) => a - b),
    [50, 69, 74, 78]);
  assert.deepEqual([...soundingNotes(performed)].filter(({ measure, note }) =>
    measure === performed.measures.at(-1) && note.offsetTicks === 2 * performed.ticksPerQuarter &&
    note.durationTicks === 2 * performed.ticksPerQuarter).map(({ pitch }) => pitch), [74, 66, 57, 38]);
  // Four pitches where the higher-priority CC0 edition diverges from the BGA print.
  const written = [...soundingNotes(score)];
  for (const [number, partId, offset, expected] of [
    ["14", "P3", 360, 66], ["16", "P3", 480, 67], ["18", "P3", 1680, 64], ["23", "P1", 720, 71],
  ] as const) {
    assert.deepEqual(written.filter(({ measure, note }) => measure.number === number && note.partId === partId &&
      note.offsetTicks * 480 === offset * score.ticksPerQuarter).map(({ pitch }) => pitch), [expected], `source m. ${number}, ${partId}`);
  }
  assert.deepEqual(movement.referenceMidi.partTracks?.map(({ attacks }) => attacks), [276, 198, 210, 283]);
});

test("Air's grace shift must match the written note and one complete native MIDI grace in the same stream", () => {
  const movement = verifiedMovement("bwv1068-air");
  const score = readMovementScore(movement);
  const midi = readCorpusFile(movement.referenceMidi);
  const [violin, ...others] = movement.referenceMidi.partTracks ?? [];
  const [grace, ...rest] = violin.graceAttacks ?? [];
  assert.equal(rest.length, 5);
  const verify = (graceAttacks: typeof rest, bytes: Uint8Array = midi) => verifyPartMidiAttacks(score, bytes, movement.referenceMidi,
    [{ ...violin, graceAttacks }, ...others]);
  verify([grace, ...rest]);
  assert.throws(() => verify(rest), /Missing written attacks in P1/);
  assert.throws(() => verify([{ ...grace, gracePitch: 79 }, ...rest]), /one written grace/);
  assert.throws(() => verify([{ ...grace, principalMidiTick: grace.principalMidiTick + 1 }, ...rest]), /one displaced principal/);
  assert.throws(() => verify([grace, grace, ...rest]), /one displaced principal/);

  const backward = structuredClone(score);
  const writtenGrace = [...soundingNotes(backward)].find(({ note, measure, pitch }) =>
    note.partId === violin.partId && note.grace && pitch === grace.gracePitch &&
    (measure.startTick + note.offsetTicks) * 480 === grace.anchorTick * backward.ticksPerQuarter)?.note.grace;
  assert.ok(writtenGrace);
  writtenGrace.attributes["steal-time-previous"] = "50";
  assert.throws(() => verifyPartMidiAttacks(backward, midi, movement.referenceMidi, [violin, ...others]), /one written grace/);

  const parsed = parseMidi(midi);
  let tick = 0;
  let matched = 0;
  for (const event of parsed.tracks[0]) {
    tick += event.deltaTime;
    if ((event.type === "noteOn" || event.type === "noteOff") && event.noteNumber === grace.gracePitch &&
        tick === (event.type === "noteOn" ? grace.anchorTick : grace.principalMidiTick - 1)) {
      event.channel = 15;
      matched++;
    }
  }
  assert.equal(matched, 2);
  assert.throws(() => verify([grace, ...rest], Uint8Array.from(writeMidi(parsed))), /share the same stream/);

  function moveRelease(pitch: number, from: number, to: number) {
    const changed = parseMidi(midi);
    let absolute = 0;
    const events = changed.tracks[0].map((event) => {
      absolute += event.deltaTime;
      const move = event.type === "noteOff" && event.noteNumber === pitch && absolute === from;
      return { event, tick: move ? to : absolute };
    }).sort((a, b) => a.tick - b.tick);
    changed.tracks[0] = events.map(({ event, tick }, index) => ({ ...event, deltaTime: tick - (events[index - 1]?.tick ?? 0) }));
    return Uint8Array.from(writeMidi(changed));
  }
  assert.throws(() => verify([grace, ...rest], moveRelease(78, 2459, 2461)), /must release by the principal attack/);
  assert.throws(() => verify([grace, ...rest], moveRelease(76, 2519, 2460)), /must have positive duration/);
});

function verifiedMovement(id: string) {
  const movement = movements.find((entry) => entry.id === id);
  assert.ok(movement && isTier1Movement(movement), id);
  return movement;
}

function ranges(...pairs: readonly [first: number, last: number][]): string[] {
  return pairs.flatMap(([first, last]) => Array.from({ length: last - first + 1 }, (_, index) => String(first + index)));
}

test("BWV 1066 Ouverture retains the opening pitches, both volta reprises and the written slow return", () => {
  const score = readMovementScore(verifiedMovement("bwv1066-ouverture"));
  const played = expandWrittenRepeats(decodeScoreIR(encodeScoreIR(score)));
  assert.deepEqual(played.measures.map(({ number }) => number), ranges([1, 16], [1, 15], [17, 115], [18, 114], [116, 116]));
  assert.deepEqual(played.tempoChanges.map(({ beatsPerMinute }) => beatsPerMinute), [48, 48, 90, 45, 90, 45]);
  for (const [measureNumber, beats] of [[1, 4], [17, 2], [100, 4]]) {
    const measure = score.measures.find(({ number }) => Number(number) === measureNumber);
    assert.ok(measure?.attributeChanges);
    const meters = measure.attributeChanges.flatMap(({ meters }) => meters ?? []);
    assert.deepEqual(meters, Array.from({ length: 7 }, () => ({ groups: [{ beats: [beats], beatType: beats }] })));
  }
  const notes = [...soundingNotes(score)];
  const opening = notes.filter(({ measure, note }) => measure === score.measures[0] && note.offsetTicks === 0);
  for (const [part, pitch] of [["P1", 76], ["P2", 76], ["P3", 36], ["P4", 76], ["P7", 36]]) {
    assert.equal(opening.find(({ note }) => note.partId === part)?.pitch, pitch, String(part));
  }
  assert.deepEqual(notes.filter(({ measure }) => measure === score.measures.at(-1)).map(({ pitch }) => pitch), [72, 72, 36, 72, 67, 64, 36]);
});

test("BWV 1066 Gavotte preserves both written pickups, all four reprises and one da capo", () => {
  const movement = verifiedMovement("bwv1066-gavotte");
  const score = readMovementScore(movement);
  assert.equal(score.measures.length, 52);
  const notes = [...soundingNotes(score)];
  const oboe = (number: string) => notes.filter(({ measure, note }) => measure.number === number && note.partId === "P1")
    .map(({ pitch }) => pitch);
  assert.equal(score.measures[0].durationTicks, 2 * score.ticksPerQuarter);
  assert.deepEqual(oboe("1"), [76, 77]);
  assert.deepEqual(oboe("27"), [67, 69, 71]);
  assert.deepEqual(movement.referenceMidi.tickRange, [960, 231360]);
  assert.deepEqual(expandWrittenRepeats(decodeScoreIR(encodeScoreIR(score))).measures.map(({ number }) => number),
    ranges([1, 9], [1, 9], [10, 26], [10, 26], [27, 35], [27, 35], [36, 52], [36, 52], [1, 26]));
});

test("the BWV 1066 Gavotte source recipe regenerates the registered MXL byte for byte", () => {
  const { score } = verifiedMovement("bwv1066-gavotte");
  assert.ok(score.conversion);
  const directory = mkdtempSync(join(tmpdir(), "js-bach-orchestral-suite-"));
  try {
    const recipe = fileURLToPath(new URL(score.conversion.recipe.file, score.url));
    execFileSync(process.execPath, [recipe, directory]);
    assert.deepEqual(readFileSync(join(directory, score.file)), readCorpusFile(score));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
