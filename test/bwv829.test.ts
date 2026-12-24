import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { importMxl } from "../src/import-mxl.js";
import { soundingNotes } from "../src/score-ir.js";
import { planScoreVisits } from "../src/score-repeats.js";

const directory = new URL("../../corpus/bwv829/", import.meta.url);
const read = (name: string) => readFileSync(new URL(name, directory));
const dances = movements.filter(m => m.workId === "bwv829");
const ids = ["preambule", "allemande", "courante", "sarabande", "tempo-di-minuetto", "passepied", "gigue"];

test("BWV 829 rebuilds both Studio projects and the two-staff performance edition", () => {
  const output = mkdtempSync(join(tmpdir(), "js-bach-bwv829-"));
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL("prepare-partita.mjs", directory)), output]);
    for (const name of ["partita.mscz", "routed.mscz", "partita.mxl"]) {
      assert.deepEqual(readFileSync(join(output, name)), read(name), name);
    }
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});

test("BWV 829 changes only the reviewed pitches and ties, preserving every notehead and its written position", () => {
  const original = importMxl(read("studio-41179629.mxl"));
  const revised = importMxl(read("partita.mxl"));
  const before = [...soundingNotes(original)];
  const after = [...soundingNotes(revised)];
  assert.equal(original.ticksPerQuarter, 24);
  assert.equal(revised.ticksPerQuarter, 24);
  assert.equal(before.length, 5546);
  assert.equal(after.length, before.length);
  const changes = [], starts = [], stops = [];
  const slots = new Map(revised.measures.map((m, i) => [m, i]));
  for (const [i, { note, measure, pitch }] of after.entries()) {
    const old = before[i], n = old.note;
    const key = [slots.get(measure), note.offsetTicks, Number(note.voice)];
    assert.deepEqual([measure.startTick, note.offsetTicks, note.durationTicks, note.staff, note.voice, note.chord, note.grace?.type],
      [old.measure.startTick, n.offsetTicks, n.durationTicks, n.staff, n.voice, n.chord, n.grace?.type]);
    if (old.pitch !== pitch) changes.push([...key, old.pitch, pitch]);
    if (note.tieStart !== n.tieStart) starts.push([...key, pitch, note.tieStart]);
    if (note.tieStop !== n.tieStop) stops.push([...key, pitch, note.tieStop]);
  }
  // Zero-based record, offset at 24 divisions, voice, original and printed pitch.
  assert.deepEqual(changes, [
    [9, 42, 1, 48, 49], [15, 48, 5, 78, 77], [33, 42, 5, 72, 73], [33, 54, 5, 72, 73],
    [34, 48, 5, 78, 77], [36, 24, 1, 72, 73], [140, 24, 5, 55, 52], [147, 30, 1, 84, 85],
    [176, 6, 5, 47, 45], [192, 24, 5, 54, 53], [198, 66, 1, 76, 72], [203, 66, 5, 60, 61],
    [209, 24, 5, 61, 60], [244, 0, 2, 69, 67], [289, 0, 5, 52, 47], [298, 0, 5, 59, 57],
    [308, 30, 5, 62, 60], [309, 30, 5, 62, 60], [310, 24, 1, 78, 77], [311, 0, 1, 78, 77],
    [323, 24, 5, 62, 60], [331, 0, 5, 50, 47], [380, 30, 1, 74, 71], [385, 18, 1, 84, 86],
    [398, 36, 6, 45, 48], [400, 36, 2, 62, 60],
  ]);
  assert.deepEqual(starts, [
    [286, 24, 2, 64, true], [298, 24, 6, 50, true], [316, 24, 2, 69, true],
    [351, 60, 1, 74, true], [394, 0, 1, 72, true], [400, 6, 2, 62, true],
  ]);
  assert.deepEqual(stops, [
    [287, 0, 2, 64, true], [299, 0, 6, 50, true], [317, 0, 2, 69, true],
    [352, 0, 1, 74, true], [394, 36, 1, 72, true], [400, 24, 2, 62, true],
  ]);
});

function events(bytes: Uint8Array) {
  const attacks: number[][] = [], releases: string[] = [], zero: string[] = [];
  for (const track of parseMidi(bytes).tracks) {
    let tick = 0;
    const held = new Map<number, number>();
    for (const e of track) {
      tick += e.deltaTime;
      if (e.type === "noteOn" && e.velocity) {
        attacks.push([tick, e.noteNumber, e.velocity]);
        held.set(e.noteNumber, tick);
      } else if (e.type === "noteOff" || e.type === "noteOn") {
        const key = tick + "/" + e.noteNumber;
        if (held.get(e.noteNumber) === tick) zero.push(key);
        releases.push(key);
        held.delete(e.noteNumber);
      }
    }
  }
  return { attacks: attacks.sort(), releases: releases.sort(), zero: zero.sort() };
}

test("BWV 829 channel routing preserves attacks and velocities and moves exactly 191 releases", () => {
  const original = events(read("studio-41179629.mid"));
  const printed = events(read("partita-studio.mid"));
  const routed = events(read("partita.reference.mid"));
  assert.equal(original.attacks.length, 9591);
  assert.equal(original.zero.length, 185);
  assert.equal(printed.attacks.length, 9579);
  assert.deepEqual(routed.attacks, printed.attacks);
  assert.deepEqual(routed.zero, []);
  const gaps = new Map<string, number>();
  for (const key of printed.releases) gaps.set(key, (gaps.get(key) ?? 0) + 1);
  for (const key of routed.releases) gaps.set(key, (gaps.get(key) ?? 0) - 1);
  const removed = [...gaps].flatMap(([key, n]) => Array(Math.max(0, n)).fill(key)).sort();
  const cut = ["158960/62", "182000/62", "606960/67", "618480/67", "701400/69", "747480/69"];
  assert.deepEqual(removed, [...printed.zero, ...cut].sort());
  assert.equal(removed.length, 191);
});

test("BWV 829 keeps both voice groups, correct pickups and the complete ornamented attack sequence", () => {
  const work = works.find(w => w.workId === "bwv829");
  assert.equal(work?.defaultMovementId, ids[0]);
  assert.deepEqual(dances.map(m => m.movementId), ids);
  const tempo = [138, 55, 126, 72, 160, 77, 108];
  const cuts = [[95], [13, 30], [33, 66], [17, 42], [12, 52], [17, 50], [33, 66]];
  for (const [i, m] of dances.entries()) {
    assert.ok(isTier1Movement(m) && m.referenceMidi.tickRange);
    const score = readMovementScore(m);
    assert.equal(score.workNumber, "BWV 829");
    assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: tempo[i] }]);
    assert.equal(score.measures[0].durationTicks, [72, 6, 18, 30, 72, 12, 12][i]);
    const order = cuts[i].flatMap((stop, k) => {
      const start = cuts[i][k - 1] ?? 0;
      const section = Array.from({ length: stop - start }, (_, j) => start + j);
      return i ? [...section, ...section] : section;
    });
    assert.deepEqual(planScoreVisits(score.measures).map(visit => visit.measureIndex), order);
    const performed = performanceForMovement(score, m, { ornaments: true });
    assert.deepEqual(new Set(performed.notes.map(n => n.voiceId)), new Set(["upper", "lower"]));
    const [from, to] = m.referenceMidi.tickRange;
    const sort = ([t, p]: number[], [u, q]: number[]) => p - q || t - u;
    const played = performed.notes.map(n => [Math.round(n.startSeconds * tempo[i] * 8), n.midiPitch]).sort(sort);
    const native = events(readCorpusFile(m.referenceMidi)).attacks.filter(([t]) => from <= t && t < to)
      .map(([t, p]) => [t - from, p]).sort(sort);
    assert.equal(played.length, native.length);
    for (const [index, [tick, pitch]] of native.entries()) {
      const [on, key] = played[index];
      assert.equal(key, pitch);
      // Studio truncates ornament subdivisions. Only the arpeggiated
      // E5 of Allemande m. 21 starts later than its written chord.
      if (i === 1 && pitch === 76 && [60624, 91344].includes(tick)) assert.equal(on, tick - 24);
      else assert.ok(on === tick || on === tick + 1, m.id + " attack at " + tick);
    }
  }
});
