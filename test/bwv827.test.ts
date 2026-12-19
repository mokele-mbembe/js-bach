import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { describeMidiDifferences } from "../scripts/source-attacks.js";
import { importMxl } from "../src/import-mxl.js";
import { soundingNotes } from "../src/score-ir.js";
import { planScoreVisits } from "../src/score-repeats.js";

const directory = new URL("../../corpus/bwv827/", import.meta.url);
const read = (name: string) => readFileSync(new URL(name, directory));
const dances = movements.filter(m => m.workId === "bwv827");
const ids = ["fantaisie", "allemande", "courante", "sarabande", "burlesca", "scherzo", "gigue"];

test("BWV 827 rebuilds both Studio projects and the two-staff performance edition", () => {
  const output = mkdtempSync(join(tmpdir(), "js-bach-bwv827-"));
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL("prepare-partita.mjs", directory)), output]);
    for (const name of ["partita.mscz", "routed.mscz", "partita.mxl"]) {
      assert.deepEqual(readFileSync(join(output, name)), read(name), name);
    }
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});

test("BWV 827 preserves all noteheads except the reviewed readings and ties", () => {
  function rows(file: string) {
    const score = importMxl(read(file));
    const slots = new Map(score.measures.map((m, i) => [m, i]));
    assert.equal(score.ticksPerQuarter, 24);
    assert.equal(slots.size, 353);
    return [...soundingNotes(score)].map(({ measure, note, pitch }) =>
      [slots.get(measure), note.offsetTicks, Number(note.voice), note.durationTicks, pitch,
        note.tieStop && note.tieStart ? "both" : note.tieStop ? "stop" : note.tieStart ? "start" : ""].join("/"));
  }
  const original = rows("studio-41177931.mxl");
  const corrected = rows("partita.mxl");
  assert.equal(original.length, 5332);
  // Slot / offset / voice / duration / MIDI pitch / tie. "both" continues
  // one tie into another. Replace a single note at each reviewed position.
  for (const [before, after] of [
    ["10/24/5/12/57/", "10/24/5/12/53/"], ["30/0/5/6/48/", "30/0/5/6/52/"],
    ["43/0/5/6/59/", "43/0/5/6/57/"], ["69/0/1/36/81/start", "69/0/1/36/77/start"],
    ["70/0/1/6/81/stop", "70/0/1/6/77/stop"], ["122/93/1/3/72/", "122/93/1/3/72/start"],
    ["122/81/2/12/64/", "122/81/2/12/64/start"], ["123/0/1/24/72/", "123/0/1/24/72/both"],
    ["123/24/1/3/72/", "123/24/1/3/72/stop"], ["123/48/1/24/74/stop", "123/48/1/24/74/both"],
    ["123/72/1/3/74/", "123/72/1/3/74/stop"], ["123/33/2/12/66/", "123/33/2/12/66/start"],
    ["123/81/2/12/74/", "123/81/2/12/74/start"], ["123/72/5/12/56/start", "123/72/5/12/56/"],
    ["123/72/6/24/56/", "123/72/6/24/56/start"], ["124/0/1/18/77/", "124/0/1/18/76/"],
    ["124/0/2/3/74/", "124/0/2/3/74/stop"], ["125/72/1/24/83/", "125/72/1/24/83/start"],
    ["126/0/1/3/83/", "126/0/1/3/83/stop"], ["131/81/2/12/74/", "131/81/2/12/74/start"],
    ["131/60/3/24/74/start", "131/60/3/12/74/start"], ["132/81/2/12/70/", "132/81/2/12/70/start"],
    ["134/72/1/24/69/", "134/72/1/24/69/start"], ["135/0/1/3/69/", "135/0/1/3/69/stop"],
    ["135/12/2/12/64/", "135/12/2/12/64/start"], ["135/24/2/3/64/", "135/24/2/3/64/stop"],
    ["158/0/1/6/56/start", "158/0/1/6/56/"], ["158/6/1/6/59/start", "158/6/1/6/59/"],
    ["195/12/1/6/64/start", "195/12/1/6/64/"], ["195/12/3/12/64/", "195/12/3/12/64/start"],
    ["247/0/2/24/77/", ""], ["306/108/1/36/67/", "306/108/1/36/67/start"],
    ["307/0/1/12/67/", "307/0/1/12/67/stop"], ["309/36/2/36/69/", "309/36/2/36/69/start"],
    ["309/72/2/24/69/", "309/72/2/24/69/stop"], ["312/72/1/72/71/", "312/72/1/72/71/start"],
    ["313/0/1/12/71/", "313/0/1/12/71/stop"], ["314/72/1/12/67/start", "314/72/1/12/67/"],
    ["314/72/2/36/67/", "314/72/2/36/67/start"], ["315/36/1/36/78/", "315/36/1/36/78/start"],
    ["315/72/1/12/78/", "315/72/1/12/78/stop"], ["325/108/2/36/64/", "325/108/2/24/64/"],
    ["325/108/5/36/52/", "325/108/5/24/52/"], ["348/72/2/36/72/start", "348/72/2/36/73/start"],
    ["348/108/2/12/72/stop", "348/108/2/12/73/stop"], ["348/132/2/12/72/", "348/132/2/12/73/"],
    ["352/108/2/36/57/", "352/108/2/24/57/"], ["352/108/5/36/57/", "352/108/5/24/57/"],
  ]) {
    const i = original.indexOf(before);
    assert.ok(i >= 0, before);
    original.splice(i, 1, ...(after ? [after] : []));
  }
  // The five Allemande extensions, two sustained Courante unisons and
  // the restored cross-staff quarter in the Gigue.
  original.push(
    "122/93/2/3/64/stop", "123/45/2/3/66/stop",
    "123/93/2/3/74/both", "131/93/2/3/74/stop",
    "132/93/2/3/70/stop", "158/0/2/24/56/start",
    "158/6/3/18/59/start", "309/0/2/24/57/",
  );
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

test("BWV 827 routing preserves every attack and velocity and restores 100 releases", () => {
  const original = events(read("studio-41177931.mid"));
  assert.equal(original.length, 9413);
  assert.equal(original.filter(n => n.on === n.off).length, 72);
  const control = events(read("partita-studio.mid"));
  const native = events(read("partita.reference.mid"));
  assert.equal(native.length, 9395);
  assert.ok(native.every(n => n.on < n.off));
  const attacks = (notes: typeof native) => notes.map(n => [n.on, n.pitch, n.velocity]).sort();
  assert.deepEqual(attacks(native), attacks(control));
  const zeros = control.filter(n => n.on === n.off);
  assert.equal(zeros.length, 74);
  const gaps = new Map<string, number>();
  for (const [notes, delta] of [[control, 1], [native, -1]] as const) {
    for (const { off, pitch } of notes) {
      const key = off + "/" + pitch;
      gaps.set(key, (gaps.get(key) ?? 0) + delta);
    }
  }
  const mismatched = [
    "127860/72", "143220/72", "118620/57", "133980/57", "174480/59", "203280/59",
    "318120/79", "319840/72", "335400/79", "337120/72", "351040/77", "351120/77",
    "352480/76", "352560/76", "374080/77", "374160/77", "375520/76", "375600/76",
    "592080/77", "609360/78", "612240/76", "615120/74", "661440/77", "678720/78",
    "681600/76", "684480/74",
  ];
  const removed = [...gaps].flatMap(([key, n]) => Array(Math.max(0, n)).fill(key));
  assert.deepEqual(removed.sort(), [...zeros.map(n => n.off + "/" + n.pitch), ...mismatched].sort());
});

test("BWV 827 plays Fantaisie once and takes the Burlesca endings before starting Scherzo", () => {
  assert.equal(works.find(w => w.workId === "bwv827")?.defaultMovementId, ids[0]);
  assert.deepEqual(dances.map(m => m.movementId), ids);
  const run = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);
  const twice = (a: number, b: number) => [...run(a, b), ...run(a, b)];
  const binary = (cut: number, end: number) => [...twice(0, cut), ...twice(cut, end)];
  const paths = [
    run(0, 120), binary(9, 18), binary(21, 58), binary(13, 30),
    [...run(0, 16), ...run(0, 15), 16, ...twice(17, 41)], binary(13, 34), binary(25, 52),
  ];
  const offsets = [0, 120, 138, 196, 226, 267, 301];
  const whole = importMxl(read("partita.mxl"));
  assert.deepEqual(planScoreVisits(whole.measures).map(v => v.measureIndex),
    paths.flatMap((path, i) => path.map(slot => offsets[i] + slot)));
  for (const [i, m] of dances.entries()) {
    const score = readMovementScore(m);
    assert.ok(isTier1Movement(m));
    assert.equal(score.workNumber, "BWV 827");
    assert.equal(score.measures[0].durationTicks, [36, 24, 24, 36, 72, 24, 12][i]);
    assert.equal(score.tempoChanges[0].beatsPerMinute, [105, 43, 100, 43, 112, 126, 165][i]);
    assert.deepEqual(planScoreVisits(score.measures).map(v => v.measureIndex), paths[i], m.id);
    const main = performanceForMovement(score, m);
    assert.deepEqual(new Set(main.notes.map(n => n.voiceId)), new Set(["upper", "lower"]));
    assert.ok(main.notes.every(n => n.endSeconds > n.startSeconds));
  }
});

test("BWV 827 ornamented performance follows the Studio pitches and measured attack times", () => {
  for (const m of dances) {
    const score = readMovementScore(m);
    const performance = performanceForMovement(score, m, { ornaments: true });
    assert.ok(isTier1Movement(m) && m.referenceMidi.tickRange);
    const [from, to] = m.referenceMidi.tickRange;
    const ticksPerSecond = score.tempoChanges[0].beatsPerMinute * 8;
    const byPitch = ([t, k]: number[], [u, l]: number[]) => k - l || t - u;
    const native = events(readCorpusFile(m.referenceMidi)).filter(n => from <= n.on && n.on < to)
      .map(n => [n.on - from, n.pitch]).sort(byPitch);
    const played = performance.notes.map(n => [n.startSeconds, n.midiPitch]).sort(byPitch);
    assert.equal(played.length, native.length);
    assert.ok(performance.notes.every(n => n.endSeconds > n.startSeconds && n.endSeconds <= performance.durationSeconds));
    for (const [index, [tick, pitch]] of native.entries()) {
      const [at, key] = played[index];
      assert.equal(key, pitch);
      // Studio truncates each subdivision to thousandths of a note.
      const error = at * ticksPerSecond - tick;
      assert.ok(error >= -1e-7 && error <= 1 + 1e-7, m.id + " at " + tick + " pitch " + pitch);
    }
  }
});

test("an augmented second needs the marked pitch, direction and exact ornament subdivision", () => {
  const score = readMovementScore(dances[3]);
  const attacks = [{ tick: 270, midiPitch: 65 }, { tick: 271, midiPitch: 65 }, { tick: 270, midiPitch: 71 }];
  const check = () => describeMidiDifferences(score, t => t * 20, attacks).differences.map(d => d.ornaments.length);
  assert.deepEqual(check(), [1, 0, 0]);
  const marked = score.measures[0].events.find(n => n.notations.some(m => m.kind === "accidental-mark"));
  assert.ok(marked);
  marked.notations = marked.notations.filter(m => m.kind !== "accidental-mark");
  assert.deepEqual(check(), [0, 0, 0]);
});
