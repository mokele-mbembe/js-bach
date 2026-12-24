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

const directory = new URL("../../corpus/bwv825/", import.meta.url);
const read = (name: string) => readFileSync(new URL(name, directory));
const dances = movements.filter(m => m.workId === "bwv825");
const ids = ["praeludium", "allemande", "courante", "sarabande", "menuet", "gigue"];

test("BWV 825 rebuilds both Studio projects and the two-staff performance edition", () => {
  const output = mkdtempSync(join(tmpdir(), "js-bach-bwv825-"));
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL("prepare-partita.mjs", directory)), output]);
    for (const name of ["partita.mscz", "routed.mscz", "partita.mxl"]) {
      assert.deepEqual(readFileSync(join(output, name)), read(name), name);
    }
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});

test("BWV 825 preserves all noteheads except the reviewed readings and ties", () => {
  function rows(file: string) {
    const score = importMxl(read(file));
    const slots = new Map(score.measures.map((m, i) => [m, i]));
    assert.equal(score.ticksPerQuarter, 48);
    assert.equal(slots.size, 255);
    return [...soundingNotes(score)].map(({ measure, note, pitch }) =>
      [slots.get(measure), note.offsetTicks, Number(note.voice), note.durationTicks, pitch,
        note.tieStop ? "stop" : note.tieStart ? "start" : ""].join("/"));
  }
  const original = rows("studio-6288912.mxl");
  const corrected = rows("partita.mxl");
  assert.equal(original.length, 3964);
  // Slot / offset / voice / duration / MIDI pitch / tie. Each replacement
  // must find a distinct note in the original, including repeated unisons.
  for (const [before, after] of [
    ["2/144/2/48/65/", "2/144/2/48/65/start"], ["3/0/2/24/65/", "3/0/2/24/65/stop"],
    ["7/0/6/96/55/", ""], ["9/144/5/24/49/", "9/144/5/24/48/"],
    ["19/24/5/24/62/", "19/24/5/24/62/start"], ["19/48/5/24/62/", "19/48/5/24/62/stop"],
    ["35/132/5/12/63/", "35/132/5/12/64/"], ["45/180/1/12/67/", "45/180/1/12/65/"],
    ["56/48/1/12/72/", "56/48/1/12/75/"],
    ["126/36/1/12/62/start", "126/36/1/12/62/"], ["126/48/1/24/62/stop", "126/48/1/24/62/start"],
    ["126/72/1/6/62/", "126/72/1/6/62/stop"],
    ["136/48/2/24/70/", "136/48/2/24/69/"], ["136/48/2/24/74/", "136/48/2/24/72/"],
    ["137/48/1/48/75/", "137/48/1/48/75/start"], ["137/96/1/12/75/", "137/96/1/12/75/stop"],
  ]) {
    const i = original.indexOf(before);
    assert.ok(i >= 0, before);
    original.splice(i, 1, ...(after ? [after] : []));
  }
  original.push("134/48/1/96/57/", "134/48/1/96/60/");
  assert.deepEqual(corrected.sort(), original.sort());
});

function events(bytes: Uint8Array) {
  const notes: { on: number; off: number; pitch: number; velocity: number }[] = [];
  for (const track of parseMidi(bytes).tracks) {
    let tick = 0;
    const held = new Map<number, { on: number; velocity: number }>();
    for (const e of track) {
      tick += e.deltaTime;
      if (e.type !== "noteOn" && e.type !== "noteOff") continue;
      const pitch = e.noteNumber;
      if (e.type === "noteOn" && e.velocity) {
        assert.ok(!held.has(pitch));
        held.set(pitch, { on: tick, velocity: e.velocity });
      } else {
        const attack = held.get(pitch);
        assert.ok(attack);
        notes.push({ ...attack, pitch, off: tick });
        held.delete(pitch);
      }
    }
    assert.equal(held.size, 0);
  }
  return notes;
}

test("BWV 825 routing preserves attack velocities, isolates the rolled chord and repairs 47 releases", () => {
  const original = events(read("studio-6288912.mid"));
  assert.equal(original.length, 6338);
  assert.equal(original.filter(n => n.on === n.off).length, 35);
  assert.equal(Math.max(...original.filter(n => n.on < 40440).map(n => n.off)), 40515);
  const control = events(read("partita-studio.mid")).map(n => {
    const delta = n.on < 40320 ? 0 : n.on < 595200 ? 480 : 480 + 38 * 1440;
    return { ...n, on: n.on + delta, off: n.off + delta };
  });
  const native = events(read("partita.reference.mid"));
  const sameVisits = native.filter(n => n.on < 595680 || n.on >= 650400);
  assert.equal(control.length, 7621);
  assert.equal(native.length, 7959);
  const attacks = (notes: typeof native) => notes.map(n => [n.on, n.pitch, n.velocity]).sort();
  assert.deepEqual(attacks(sameVisits), attacks(control));
  const zeros = control.filter(n => n.on === n.off);
  assert.equal(zeros.length, 38);
  const gaps = new Map<string, number>();
  for (const [notes, delta] of [[control, 1], [sameVisits, -1]] as const) {
    for (const { off, pitch } of notes) {
      const key = off + "/" + pitch;
      gaps.set(key, (gaps.get(key) ?? 0) + delta);
    }
  }
  const shortened = ["12240/70", "33720/70", "40320/77", "114480/70", "152880/70",
    "299920/58", "301360/60", "346000/58", "347440/60"];
  const removed = [...gaps].flatMap(([key, n]) => Array(Math.max(0, n)).fill(key));
  assert.deepEqual(removed.sort(), [...zeros.map(n => n.off + "/" + n.pitch), ...shortened].sort());
  const tail = native.filter(n => n.on >= 38400 && n.on < 40800);
  assert.deepEqual(tail.map(n => n.off).sort(), [40319, 40338, 40357, 40376, 40376, 40395]);
  assert.ok(tail.every(n => n.off - n.on === 1919));
  assert.deepEqual(native.filter(n => n.on === 40800).map(n => n.pitch), [77]);
});

test("BWV 825 takes both reprises, then returns to Menuet I with the two second endings", () => {
  assert.equal(works.find(w => w.workId === "bwv825")?.defaultMovementId, ids[0]);
  assert.deepEqual(dances.map(m => m.movementId), ids);
  const run = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);
  const twice = (a: number, b: number) => [...run(a, b), ...run(a, b)];
  const paths = [
    run(0, 21), [...twice(0, 19), ...twice(19, 40)], [...twice(0, 29), ...twice(29, 62)],
    [...twice(0, 12), ...twice(12, 28)],
    [...run(0, 16), ...run(0, 15), 16, ...run(17, 39), ...run(17, 38), 39,
      ...twice(40, 48), ...twice(48, 56), ...run(0, 15), 16, ...run(17, 38), 39],
    [...twice(0, 16), ...twice(16, 48)],
  ];
  for (const [i, m] of dances.entries()) {
    const score = readMovementScore(m);
    assert.ok(isTier1Movement(m));
    assert.equal(score.workNumber, "BWV 825");
    assert.equal(score.measures[0].durationTicks, [192, 12, 24, 144, 144, 192][i]);
    assert.equal(score.tempoChanges[0].beatsPerMinute, [66, 84, 108, 58, 160, 160][i]);
    assert.deepEqual(planScoreVisits(score.measures).map(v => v.measureIndex), paths[i], m.id);
    const main = performanceForMovement(score, m);
    assert.deepEqual(new Set(main.notes.map(n => n.voiceId)), new Set(["upper", "lower"]));
    assert.ok(main.notes.every(n => n.endSeconds > n.startSeconds));
    if (i === 0) {
      const tail = main.notes.filter(n => n.endSeconds === main.durationSeconds);
      assert.deepEqual(tail.map(n => n.midiPitch).sort(), [34, 46, 70, 74, 77, 82]);
      assert.ok(tail.every(n => Math.abs(n.endSeconds - n.startSeconds - 240 / 62) < 1e-8));
    }
    if (i === 4) {
      assert.equal(main.durationSeconds, 164.25);
      for (const [time, pitches] of [[0, [74, 58]], [85.5, [70, 58]], [121.5, [74, 58]]] as const) {
        assert.deepEqual(main.notes.filter(n => n.startSeconds === time).map(n => n.midiPitch), pitches);
      }
    }
  }
});

test("BWV 825 ornamented performance follows the Studio pitches and measured attack times", () => {
  for (const m of dances) {
    const score = readMovementScore(m);
    const performance = performanceForMovement(score, m, { ornaments: true });
    assert.ok(isTier1Movement(m) && m.referenceMidi.tickRange);
    const [from, to] = m.referenceMidi.tickRange;
    // Map the Praeludium ritardando and each dance's constant tempo back
    // to the 480 PPQ grid. Studio's fermata stretch belongs to its tempo map.
    const tempos = m.movementId === "praeludium" ? [[0, 66], [34560, 65.5], [37440, 64], [38160, 62]] :
      [[0, score.tempoChanges[0].beatsPerMinute]];
    const seconds = (tick: number) => tempos.reduce((total, [start, bpm], i) =>
      total + Math.max(0, Math.min(tick, tempos[i + 1]?.[0] ?? tick) - start) / (8 * bpm), 0);
    const byPitch = ([t, k]: number[], [u, l]: number[]) => k - l || t - u;
    const native = events(readCorpusFile(m.referenceMidi)).filter(n => from <= n.on && n.on < to)
      .map(n => [n.on - from, n.pitch]).sort(byPitch);
    const played = performance.notes.map(n => [n.startSeconds, n.midiPitch]).sort(byPitch);
    assert.equal(played.length, native.length);
    assert.ok(performance.notes.every(n => n.endSeconds > n.startSeconds && n.endSeconds <= performance.durationSeconds));
    for (const [index, [tick, pitch]] of native.entries()) {
      const [at, key] = played[index];
      assert.equal(key, pitch);
      // The player strikes the final Praeludium chord together. Other
      // offsets come from Studio's per-mille subdivision rounding.
      const expected = m.movementId === "praeludium" && tick >= 38400 ? 38400 : tick;
      const error = (at - seconds(expected)) * 8 * tempos[0][1];
      const bound = m.movementId === "sarabande" ? 2 : 1.1;
      assert.ok(error >= -1e-7 && error <= bound + 1e-7, m.id + " at " + tick + " pitch " + pitch);
    }
  }
});
