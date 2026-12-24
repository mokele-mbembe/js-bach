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

const directory = new URL("../../corpus/bwv826/", import.meta.url);
const read = (name: string) => readFileSync(new URL(name, directory));
const dances = movements.filter(m => m.workId === "bwv826");
const ids = ["sinfonia", "allemande", "courante", "sarabande", "rondeau", "capriccio"];

test("BWV 826 rebuilds both Studio projects and the two-staff performance edition", () => {
  const output = mkdtempSync(join(tmpdir(), "js-bach-bwv826-"));
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL("prepare-partita.mjs", directory)), output]);
    for (const name of ["partita.mscz", "routed.mscz", "partita.mxl"]) {
      assert.deepEqual(readFileSync(join(output, name)), read(name), name);
    }
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});

test("BWV 826 preserves all noteheads except the reviewed readings and ties", () => {
  function rows(file: string) {
    const score = importMxl(read(file));
    const slots = new Map(score.measures.map((m, i) => [m, i]));
    assert.equal(score.ticksPerQuarter, 48);
    assert.equal(slots.size, 383);
    return [...soundingNotes(score)].map(({ measure, note, pitch }) =>
      [slots.get(measure), note.offsetTicks, Number(note.voice), note.durationTicks, pitch,
        note.tieStop ? "stop" : note.tieStart ? "start" : ""].join("/"));
  }
  const original = rows("studio-41175867.mxl");
  const corrected = rows("partita.mxl");
  assert.equal(original.length, 5967);
  // Slot / offset / voice / duration / MIDI pitch / tie.
  for (const [before, after] of [
    ["4/186/6/6/50/", "4/186/6/6/51/"],
    ["61/24/5/24/60/", "61/24/5/24/60/start"], ["61/48/5/12/60/", "61/48/5/12/60/stop"],
    ["74/96/5/12/50/", "74/96/5/12/49/"], ["74/132/5/12/50/", "74/132/5/12/49/"],
    ["95/168/5/24/60/", "95/168/5/24/59/"],
    ["107/96/1/48/67/", "107/96/1/48/67/start"], ["107/96/6/48/43/", "107/96/6/48/43/start"],
    ["130/0/2/24/67/", ""], ["132/240/5/48/56/", "132/240/5/48/57/"],
    ["135/0/6/12/46/", "135/0/6/12/50/"], ["140/84/6/12/65/", "140/84/6/12/63/"],
    ...[51, 50, 60, 46].flatMap((pitch, i) => {
      const a = `${159 + i}/72/5/24/${pitch}/`;
      const b = `${159 + i}/96/5/12/${pitch}/`;
      return [[a, a + "start"], [b, b + "stop"]];
    }),
  ]) {
    const i = original.indexOf(before);
    assert.ok(i >= 0, before);
    original.splice(i, 1, ...(after ? [after] : []));
  }
  original.push("2/144/3/48/76/", "107/144/1/12/67/stop", "107/144/6/12/43/stop");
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

test("BWV 826 routing preserves every attack and velocity and restores 45 releases", () => {
  const original = events(read("studio-41175867.mid"));
  assert.equal(original.length, 9307);
  assert.equal(original.filter(n => n.on === n.off).length, 27);
  const control = events(read("partita-studio.mid"));
  const native = events(read("partita.reference.mid"));
  assert.equal(native.length, 8806);
  assert.ok(native.every(n => n.on < n.off));
  const attacks = (notes: typeof native) => notes.map(n => [n.on, n.pitch, n.velocity]).sort();
  assert.deepEqual(attacks(native), attacks(control));
  const zeros = control.filter(n => n.on === n.off);
  assert.equal(zeros.length, 30);
  const gaps = new Map<string, number>();
  for (const [notes, delta] of [[control, 1], [native, -1]] as const) {
    for (const { off, pitch } of notes) {
      const key = off + "/" + pitch;
      gaps.set(key, (gaps.get(key) ?? 0) + delta);
    }
  }
  const shortened = ["2580/77", "5460/70", "12180/72", "283440/72", "318000/72",
    "339419/65", "340920/67", "373979/65", "375480/67", "586920/53", "601080/60",
    "633000/53", "647160/60", "670200/69", "716280/69"];
  const removed = [...gaps].flatMap(([key, n]) => Array(Math.max(0, n)).fill(key));
  assert.deepEqual(removed.sort(), [...zeros.map(n => n.off + "/" + n.pitch), ...shortened].sort());
});

test("BWV 826 takes the Sinfonia and Rondeau once and repeats each dance from its own start", () => {
  assert.equal(works.find(w => w.workId === "bwv826")?.defaultMovementId, ids[0]);
  assert.deepEqual(dances.map(m => m.movementId), ids);
  const run = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);
  const twice = (a: number, b: number) => [...run(a, b), ...run(a, b)];
  const binary = (cut: number, end: number) => [...twice(0, cut), ...twice(cut, end)];
  const paths = [run(0, 91), binary(17, 34), binary(13, 26), binary(8, 24), run(0, 112), binary(48, 96)];
  const offsets = [0, 91, 125, 151, 175, 287];
  const whole = importMxl(read("partita.mxl"));
  assert.deepEqual(planScoreVisits(whole.measures).map(v => v.measureIndex),
    paths.flatMap((path, i) => path.map(slot => offsets[i] + slot)));
  for (const [i, m] of dances.entries()) {
    const score = readMovementScore(m);
    assert.ok(isTier1Movement(m));
    assert.equal(score.workNumber, "BWV 826");
    assert.equal(score.measures[0].durationTicks, [192, 36, 24, 144, 72, 96][i]);
    assert.equal(score.tempoChanges[0].beatsPerMinute, [66, 92, 92, 92, 120, 120][i]);
    assert.deepEqual(planScoreVisits(score.measures).map(v => v.measureIndex), paths[i], m.id);
    const main = performanceForMovement(score, m);
    assert.deepEqual(new Set(main.notes.map(n => n.voiceId)), new Set(["upper", "lower"]));
    assert.ok(main.notes.every(n => n.endSeconds > n.startSeconds));
  }
});

test("BWV 826 ornamented performance follows the Studio pitches and measured attack times", () => {
  for (const m of dances) {
    const score = readMovementScore(m);
    const performance = performanceForMovement(score, m, { ornaments: true });
    assert.ok(isTier1Movement(m) && m.referenceMidi.tickRange);
    const [from, to] = m.referenceMidi.tickRange;
    // The player uses written tempo, without Studio's two fermata stretches.
    const tempos = m.movementId === "sinfonia" ? [[0, 66], [13440, 92]] :
      [[0, score.tempoChanges[0].beatsPerMinute]];
    // Two manually rolled chords in Studio sound together in the player.
    const rolled = new Map<number, number>();
    if (m.movementId === "allemande") {
      for (const t of [90840, 121680]) for (const d of [24, 48, 72]) rolled.set(t + d, t);
    } else if (m.movementId === "courante") {
      for (const t of [17520, 52080]) for (const d of [48, 96, 144]) rolled.set(t + d, t);
    }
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
      const expected = rolled.get(tick) ?? tick;
      rolled.delete(tick);
      // Studio quantizes subdivisions to thousandths before truncating to ticks.
      assert.ok(at >= seconds(expected) - 1e-7 && at <= seconds(expected + 1.1) + 1e-7,
        m.id + " at " + tick + " pitch " + pitch);
    }
    assert.equal(rolled.size, 0);
  }
});
