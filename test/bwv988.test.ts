import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseMidi, type MidiEvent } from "midi-file";
import { isTier1Movement, movements, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { attackKey, compareSourceAttacks, describeMidiDifferences, reconcileShiftedMidiAttacks, type ShiftedMidiAttack } from "../scripts/source-attacks.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { importMusicXml } from "../src/import-mxl.js";
import { midiPitch, soundingNotes, type MeasureIR } from "../src/score-ir.js";
import { expandWrittenRepeats } from "../src/score-repeats.js";

const goldberg = works.find(({ workId }) => workId === "bwv988") ?? assert.fail("Missing BWV 988");
const source = new URL("../../corpus/bwv988/", import.meta.url);
const previouslyVerified = [7, 14, 18, 23, 27, 30].map((n) => `variation-${String(n).padStart(2, "0")}`);

interface Ornament {
  printedMeasure: number;
  partId: string;
  voice: string;
  sourceOnset: number;
  scoreTick: number;
  midiPitch: number;
  notation: string;
  shift?: ShiftedMidiAttack | null;
  extras: [midiTick: number, midiPitch: number][];
}

interface AuditedMovement {
  id: string;
  scoreRange: [start: number, end: number];
  midiRange: [start: number, end: number];
  midiRanges: [start: number, end: number][];
  writtenAttacks: number;
  writtenKeys: number;
  midiAttacks: number;
  ornaments: Ornament[];
}

const audit = JSON.parse(readFileSync(new URL("musescore-14014618-audit.json", source), "utf8")) as AuditedMovement[];

test("BWV 988 keeps all thirty-two movements in performance order", () => {
  assert.deepEqual(goldberg.movements.map(({ movementId }) => movementId), [
    "aria",
    ...Array.from({ length: 30 }, (_, i) => `variation-${String(i + 1).padStart(2, "0")}`),
    "aria-da-capo",
  ]);
  assert.deepEqual(goldberg.instrumentation, ["harpsichord"]);
  const playable = goldberg.movements.filter(({ availability }) => availability === "playable");
  const packed = movements.filter(({ workId }) => workId === goldberg.workId);
  assert.equal(audit.length, 12);
  assert.deepEqual(playable.map(({ movementId }) => movementId),
    [...previouslyVerified, ...audit.map(({ id }) => id)].sort());
  assert.equal(goldberg.defaultMovementId, "variation-01");
  assert.deepEqual(packed.map(({ id }) => id), playable.map(({ id }) => id));
  assert.ok(packed.every(isTier1Movement));
  for (const movement of goldberg.movements) {
    if (movement.availability === "unavailable") {
      assert.ok(!movement.score && movement.verification?.tier === 3);
      assert.ok(movement.verification.pending.every(({ measure }) => measure));
    }
  }
  for (const id of ["aria", "variation-16", "variation-25", "variation-26", "aria-da-capo"]) {
    assert.equal(goldberg.movements.find(({ movementId }) => movementId === id)?.availability, "unavailable");
  }
});

function noteMessages(track: MidiEvent[]) {
  let tick = 0;
  return track.flatMap((event) => {
    tick += event.deltaTime;
    return event.type === "noteOn" || event.type === "noteOff"
      ? [{ tick, type: event.type, channel: event.channel, midiPitch: event.noteNumber, velocity: event.velocity }]
      : [];
  });
}

test("BWV 988 regenerates revised MuseScore excerpts and copies every native note message", () => {
  const directory = mkdtempSync(join(tmpdir(), "js-bach-bwv988-"));
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL("prepare-musescore-movements.mjs", source)), directory]);
    const native = parseMidi(readFileSync(new URL("musescore-14014618.mid", source)));
    const tracks = native.tracks.map(noteMessages);
    for (const { id, midiRange: [from, to], midiRanges } of audit) {
      for (const file of [`${id}.mxl`, `${id}.reference.mid`]) {
        assert.deepEqual(readFileSync(join(directory, file)), readFileSync(new URL(file, source)), file);
      }
      const reference = parseMidi(readFileSync(join(directory, `${id}.reference.mid`)));
      assert.deepEqual(reference.header, native.header);
      const expected = tracks.map((track) => {
        const range = track.filter(({ tick }) => from <= tick && tick < to);
        let duration = 0;
        const excerpt = midiRanges.flatMap(([start, end]) => {
          const rebase = duration - start;
          duration += end - start;
          return range.filter(({ tick }) => start <= tick && tick < end)
            .map((message) => ({ ...message, tick: message.tick + rebase }));
        });
        assert.equal(excerpt.length, range.length, `${id} dropped an original note message`);
        return excerpt;
      });
      assert.deepEqual(reference.tracks.map(noteMessages), expected, id);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

function partAttackKey(partId: string, tick: number, midiPitch: number) {
  return `${partId}:${attackKey({ tick, midiPitch })}`;
}

function addOccurrence(occurrences: Map<string, number>, key: string) {
  occurrences.set(key, (occurrences.get(key) ?? 0) + 1);
}

test("compound ornaments match either neighbor only inside their written interval", () => {
  const score = importMusicXml(`<score-partwise version="4.0"><part id="P1"><measure number="1">
    <attributes><divisions>1</divisions></attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration>
      <notations><ornaments><mordent/></ornaments></notations></note>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration>
      <notations><ornaments><mordent long="yes"/></ornaments></notations></note>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration>
      <notations><ornaments><turn/></ornaments></notations></note>
  </measure></part></score-partwise>`);
  const attacks = [[0, 62], [0, 59], [1, 62], [1, 59], [1, 63], [2, 58], [2, 62], [3, 62]]
    .map(([tick, midiPitch]) => ({ tick, midiPitch }));
  assert.deepEqual(describeMidiDifferences(score, (tick) => tick, attacks).differences
    .map(({ ornaments }) => ornaments[0]?.kind),
  [undefined, "mordent", "mordent", "mordent", undefined, "turn", "turn", undefined]);
});

for (const { id, scoreRange: [start, end], writtenAttacks, writtenKeys, midiAttacks, ornaments } of audit) {
  test(`BWV 988 ${id} preserves notation and accounts for every native attack occurrence by manual`, () => {
    const movement = movements.find(({ id: movementId }) => movementId === `bwv988-${id}`);
    assert.ok(movement && isTier1Movement(movement));
    assert.equal(movement.referenceMidi.repeatMode, "written");
    const score = readMovementScore(movement);
    const decoded = decodeScoreIR(encodeScoreIR(score));
    assert.deepEqual(decoded, score);
    assert.equal(score.ticksPerQuarter, 480);
    assert.equal(score.measures.length, end - start);
    assert.equal(expandWrittenRepeats(score).measures.length, (end - start) * 2, "Both printed reprises repeat in playback");
    const partIds = score.parts?.map(({ id }) => id);
    assert.deepEqual(partIds, ["P1", "P2"]);

    const bytes = readCorpusFile(movement.referenceMidi);
    const comparison = compareSourceAttacks(score, bytes, movement.referenceMidi);
    assert.equal(comparison.attacks.length, writtenKeys);
    assert.equal(comparison.reference.redundantNoteOffs.length, 0);
    const notes = [...soundingNotes(score)].map(({ measure, note, pitch }) =>
      ({ measure, note, pitch, scoreTick: measure.startTick + note.offsetTicks }));
    const principals = notes.filter(({ note }) => !note.grace && !note.tieStop);
    assert.equal(principals.length, writtenAttacks);
    const expected = new Map<string, number>();
    for (const { note, pitch, scoreTick } of principals) {
      assert.ok(note.partId);
      addOccurrence(expected, partAttackKey(note.partId, scoreTick, pitch));
    }
    const shifts = ornaments.flatMap(({ shift }) => shift ? [shift] : []);
    assert.deepEqual(movement.expected.shiftedMidiAttacks ?? [], shifts);

    for (const ornament of ornaments) {
      const { partId, voice, scoreTick, midiPitch, printedMeasure, sourceOnset, notation, shift, extras } = ornament;
      const atAnchor = notes.filter(({ measure, note, scoreTick: tick }) =>
        tick === scoreTick && measure.number === String(printedMeasure) && note.offsetTicks === sourceOnset &&
        note.partId === partId && note.voice === voice);
      const label = `${id} m. ${printedMeasure} ${partId} voice ${voice} ${notation}`;
      assert.ok(extras.length, label);
      if (notation === "grace") {
        for (const [tick, pitch] of extras) {
          assert.equal(tick, scoreTick, label);
          assert.equal(atAnchor.filter(({ note, pitch: notePitch }) => note.grace && notePitch === pitch).length, 1, label);
          if (!shift) assert.equal(pitch, midiPitch, label);
        }
      } else {
        assert.equal(atAnchor.filter(({ note, pitch }) =>
          !note.grace && !note.tieStop && pitch === midiPitch &&
          note.notations.some(({ kind }) => kind === notation)).length, 1, label);
      }
      if (shift) {
        assert.equal(atAnchor.filter(({ note, pitch }) => !note.grace && !note.tieStop && pitch === midiPitch).length, 1, label);
        assert.equal(shift.scoreTick, scoreTick, label);
        assert.equal(shift.midiPitch, midiPitch, label);
        const key = partAttackKey(partId, scoreTick, midiPitch);
        const count = expected.get(key);
        assert.ok(count, `${label} cannot shift an absent written attack`);
        if (count === 1) expected.delete(key);
        else expected.set(key, count - 1);
        addOccurrence(expected, partAttackKey(partId, shift.midiTick, midiPitch));
      }
      for (const [tick, pitch] of extras) addOccurrence(expected, partAttackKey(partId, tick, pitch));
    }

    const reference = parseMidi(bytes);
    assert.deepEqual(reference.header, { format: 1, numTracks: 4, ticksPerBeat: 480 });
    const actual = new Map<string, number>();
    for (const [index, track] of reference.tracks.entries()) {
      const partId = partIds[index < 2 ? 0 : 1];
      for (const { type, tick, midiPitch, velocity } of noteMessages(track)) {
        if (type === "noteOn" && velocity > 0) addOccurrence(actual, partAttackKey(partId, tick, midiPitch));
      }
    }
    assert.equal([...actual.values()].reduce((sum, count) => sum + count, 0), midiAttacks);
    assert.deepEqual(actual, expected);
  });
}

function notatedAttacks({ events }: MeasureIR) {
  return events.flatMap((event) => event.kind === "note" ?
    [[event.staff, event.offsetTicks, event.durationTicks, midiPitch(event.pitch)]] : []);
}

test("BWV 988 Variation 18 preserves the BGA canon opening and plays its written-out reprises once", () => {
  const movement = movements.find(({ id }) => id === "bwv988-variation-18");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const decoded = decodeScoreIR(encodeScoreIR(score));
  assert.deepEqual(decoded, score);
  assert.equal(decoded.measures.length, 64);
  assert.strictEqual(expandWrittenRepeats(decoded), decoded, "The upstream export has already written out both reprises");

  const opening = decoded.measures[0];
  assert.deepEqual(opening.attributeChanges?.flatMap(({ meters = [] }) => meters),
    [{ groups: [{ beats: [2], beatType: 2 }] }]);
  const attacks = notatedAttacks(opening);
  assert.deepEqual(attacks.filter(([staff]) => staff === 1), [[1, 96, 96, 79], [1, 0, 192, 71]]);
  assert.deepEqual(attacks.filter(([staff]) => staff === 2), [
    [2, 48, 24, 55], [2, 72, 24, 57], [2, 96, 48, 59], [2, 144, 48, 60],
  ]);
  const reprises = [0, 16, 32, 48].map((start) => decoded.measures.slice(start, start + 16).map(notatedAttacks));
  assert.deepEqual(reprises[0], reprises[1]);
  assert.deepEqual(reprises[2], reprises[3]);
  assert.notDeepEqual(reprises[0], reprises[2]);
});

test("BWV 988 Variation 30 pins the Quodlibet pickup and all native ornament shifts", () => {
  const movement = movements.find(({ id }) => id === "bwv988-variation-30");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const comparison = compareSourceAttacks(score, readCorpusFile(movement.referenceMidi), movement.referenceMidi);
  assert.deepEqual(comparison.midiGrid[0], { tick: 1680, midiPitch: 50, scoreTick: 168 });
  assert.equal(score.measures.length, 33);
  assert.strictEqual(comparison.performedScore, score);
  const shifts = movement.expected.shiftedMidiAttacks ?? [];
  assert.equal(shifts.length, 28);
  for (const { scoreTick, midiTick, midiPitch } of shifts) {
    const tick = comparison.toMidiTick(scoreTick);
    assert.equal(Math.abs(tick - midiTick), 19);
    assert.equal(comparison.scoreAttackCounts.get(attackKey({ tick, midiPitch })), 1);
    assert.equal(comparison.reference.attackCounts.get(attackKey({ tick: midiTick, midiPitch })), 1);
  }
  const { remainingScoreOnly, remainingMidiOnly } = reconcileShiftedMidiAttacks(comparison, shifts);
  assert.equal(remainingScoreOnly.size + remainingMidiOnly.size, 0);
});
