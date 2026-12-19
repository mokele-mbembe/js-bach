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

const directory = new URL("../../corpus/bwv828/", import.meta.url);
const read = (name: string) => readFileSync(new URL(name, directory));
const dances = movements.filter(m => m.workId === "bwv828");
const ids = ["ouverture", "allemande", "courante", "aria", "sarabande", "menuet", "gigue"];

test("BWV 828 rebuilds the three Studio projects and the two-staff performance edition", () => {
  const output = mkdtempSync(join(tmpdir(), "js-bach-bwv828-"));
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL("prepare-partita.mjs", directory)), output]);
    for (const name of ["partita.mscz", "control.mscz", "routed.mscz", "partita.mxl"]) {
      assert.deepEqual(readFileSync(join(output, name)), read(name), name);
    }
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});

test("BWV 828 preserves all noteheads except the reviewed readings and ties", () => {
  function rows(file: string) {
    const score = importMxl(read(file));
    const slots = new Map(score.measures.map((m, i) => [m, i]));
    assert.equal(score.ticksPerQuarter, 24);
    assert.equal(slots.size, file === "partita.mxl" ? 429 : 381);
    return [...soundingNotes(score)].map(({ measure, note, pitch }) =>
      [slots.get(measure), note.offsetTicks, Number(note.voice), note.durationTicks, pitch,
        note.tieStop && note.tieStart ? "both" : note.tieStop ? "stop" : note.tieStart ? "start" : ""].join("/"));
  }
  const original = rows("studio-41179380.mxl");
  const corrected = rows("partita.mxl");
  assert.equal(original.length, 7305);
  // Slot / offset / voice / duration / MIDI pitch / tie. "both" continues
  // one tie into another. Replace a single note at each reviewed position.
  for (const [before, after] of [
    ["1/90/2/6/64/", "1/90/2/6/61/"], ["3/48/2/24/67/", "3/48/2/24/69/"],
    ["9/72/1/6/73/start", "9/72/1/6/73/"], ["9/72/2/24/73/", "9/72/2/24/73/start"],
    ["16/72/2/24/74/", "16/72/2/24/74/start"], ["17/0/5/48/64/both", "17/0/5/48/64/stop"],
    ["17/90/5/3/74/start", "17/90/5/3/74/"], ["38/0/1/12/66/", "38/0/2/24/66/"],
    ["62/72/1/12/73/start", "62/72/1/12/73/"], ["62/72/2/36/73/", "62/72/2/36/73/start"],
    ["65/60/1/6/78/start", "65/60/1/6/78/"], ["65/72/1/36/81/", "65/72/1/36/81/start"],
    ["65/60/2/12/78/", "65/60/2/12/78/start"], ["66/0/1/6/81/", "66/0/1/6/81/stop"],
    ["66/72/1/12/78/start", "66/72/1/12/78/"], ["66/72/2/36/78/", "66/72/2/36/78/start"],
    ["94/72/1/24/67/", "94/72/1/24/66/"], ["104/0/1/36/69/", "104/0/1/36/69/start"],
    ["104/36/1/12/69/", "104/36/1/12/69/stop"], ["104/48/1/24/67/", "104/48/1/24/67/start"],
    ["104/72/1/12/67/", "104/72/1/12/67/stop"], ["104/84/1/24/66/", "104/84/1/24/66/start"],
    ["105/0/1/12/66/", "105/0/1/12/66/stop"], ["105/24/1/12/67/", "105/24/1/12/67/start"],
    ["105/36/1/12/67/", "105/36/1/12/67/stop"], ["105/48/1/24/66/", "105/48/1/24/66/start"],
    ["105/72/1/12/66/", "105/72/1/12/66/stop"], ["117/66/1/6/72/", "117/66/1/6/73/"],
    ["117/78/1/6/72/", "117/78/1/6/73/"], ["185/24/5/48/61/", "185/24/5/48/61/start"],
    ["185/72/5/24/61/", "185/72/5/24/61/stop"], ["186/24/5/24/55/", "186/24/5/24/56/"],
    ["186/120/5/24/55/", "186/120/5/24/56/"], ["187/0/6/72/45/", "187/0/6/72/45/start"],
    ["187/72/6/48/45/", "187/72/6/48/45/stop"], ["193/12/5/12/62/", "193/12/5/12/60/"],
    ["200/120/5/24/55/", "200/120/5/24/54/"], ["200/120/6/24/52/", "200/120/6/24/50/"],
    ["307/48/5/24/62/", "307/48/5/24/62/start"], ["308/0/5/24/62/", "308/0/5/24/62/stop"],
    ["332/0/6/24/50/", "332/0/6/36/50/"], ["364/12/2/6/73/", "364/12/2/6/73/start"],
    ["364/18/2/6/73/", "364/18/2/6/73/stop"], ["378/18/1/6/64/start", "378/18/1/6/64/"],
    ["378/24/1/6/68/start", "378/24/1/6/68/"], ["378/30/1/6/71/start", "378/30/1/6/71/"],
    ["378/18/2/18/64/", "378/18/2/18/64/start"], ["378/24/3/12/68/", "378/24/3/12/68/start"],
    ["378/30/4/6/71/", "378/30/4/6/71/start"],
  ]) {
    const i = original.indexOf(before);
    assert.ok(i >= 0, before);
    original[i] = after;
  }
  original.push("182/0/2/72/66/"); // Courante m. 11
  assert.deepEqual(corrected.filter(row => Number(row.split("/")[0]) < 381).sort(), original.sort());

  const continuation = corrected.slice(original.length);
  assert.equal(continuation.length, 683);
  assert.equal(continuation.filter(row => row.endsWith("/start") || row.endsWith("/both")).length, 52);
  assert.equal(continuation.filter(row => row.endsWith("/stop") || row.endsWith("/both")).length, 52);
  assert.ok(continuation.includes("381/0/5/6/61/"));
  assert.ok(continuation.includes("428/36/1/18/50/"));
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

test("BWV 828 routing preserves every attack and velocity and restores 138 releases", () => {
  const original = events(read("studio-41179380.mid"));
  assert.equal(original.length, 11849);
  assert.equal(original.filter(n => n.on === n.off).length, 104);
  const control = events(read("partita-studio.mid"));
  const native = events(read("partita.reference.mid"));
  assert.equal(native.length, 13099);
  assert.ok(native.every(n => n.on < n.off));
  const attacks = (notes: typeof native) => notes.map(n => [n.on, n.pitch, n.velocity]).sort();
  assert.deepEqual(attacks(native), attacks(control));
  const zeros = control.filter(n => n.on === n.off);
  assert.equal(zeros.length, 120);
  const gaps = new Map<string, number>();
  for (const [notes, delta] of [[control, 1], [native, -1]] as const) {
    for (const { off, pitch } of notes) {
      const key = off + "/" + pitch;
      gaps.set(key, (gaps.get(key) ?? 0) + delta);
    }
  }
  const mismatched = [
    "8400/74", "25400/74", "26840/73", "42960/74", "59960/74", "61400/73",
    "127920/71", "179400/71", "303120/69", "349200/69", "1142040/78", "1144200/76",
    "1146360/74", "1193880/78", "1196040/76", "1198200/74", "1320/62", "35880/62",
  ];
  const removed = [...gaps].flatMap(([key, n]) => Array(Math.max(0, n)).fill(key));
  assert.deepEqual(removed.sort(), [...zeros.map(n => n.off + "/" + n.pitch), ...mismatched].sort());
});

test("BWV 828 closes the second Ouverture ending in 9/8 and repeats both halves of the Gigue", () => {
  assert.equal(works.find(w => w.workId === "bwv828")?.defaultMovementId, ids[0]);
  assert.deepEqual(dances.map(m => m.movementId), ids);
  const run = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);
  const twice = (a: number, b: number) => [...run(a, b), ...run(a, b)];
  const binary = (cut: number, end: number) => [...twice(0, cut), ...twice(cut, end)];
  const paths = [
    [...run(0, 18), ...run(0, 17), ...run(18, 113)],
    binary(25, 58), binary(17, 42), binary(17, 54), binary(12, 38), binary(8, 28), binary(48, 96),
  ];
  const offsets = [0, 113, 171, 213, 267, 305, 333];
  const whole = importMxl(read("partita.mxl"));
  assert.equal(whole.measures[18].durationTicks, 108);
  assert.deepEqual(whole.measures[18].endings, [
    { type: "start", passes: [2], text: "2." }, { type: "discontinue", passes: [2] },
  ]);
  assert.deepEqual(whole.tempoChanges.slice(0, 2),
    [{ tick: 0, beatsPerMinute: 58 }, { tick: 1728, beatsPerMinute: 108 }]);
  assert.deepEqual(planScoreVisits(whole.measures).map(v => v.measureIndex),
    paths.flatMap((path, i) => path.map(slot => offsets[i] + slot)));
  for (const [i, m] of dances.entries()) {
    const score = readMovementScore(m);
    assert.ok(isTier1Movement(m));
    assert.equal(score.workNumber, "BWV 828");
    assert.equal(score.measures[0].durationTicks, [96, 12, 12, 12, 72, 72, 54][i]);
    assert.equal(score.tempoChanges[0].beatsPerMinute, [58, 58, 84, 64, 50, 112, 90][i]);
    assert.deepEqual(planScoreVisits(score.measures).map(v => v.measureIndex), paths[i], m.id);
    const main = performanceForMovement(score, m);
    assert.deepEqual(new Set(main.notes.map(n => n.voiceId)), new Set(["upper", "lower"]));
    assert.ok(main.notes.every(n => n.endSeconds > n.startSeconds));
  }
});

test("BWV 828 ornamented performance follows the Studio pitches and measured attack times", () => {
  for (const m of dances) {
    const score = readMovementScore(m);
    const performance = performanceForMovement(score, m, { ornaments: true });
    assert.ok(isTier1Movement(m) && m.referenceMidi.tickRange);
    const [from, to] = m.referenceMidi.tickRange;
    const ticksPerSecond = score.tempoChanges[0].beatsPerMinute * 8;
    const switchSeconds = 67200 / (58 * 8);
    const asTick = (seconds: number) => m.movementId === "ouverture" && seconds > switchSeconds
      ? 67200 + (seconds - switchSeconds) * 108 * 8 : seconds * ticksPerSecond;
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
      // Both visits to the rolled chord in m. 4 have hand-timed Studio
      // attacks. The player strikes E5 and A5 together on the written beat.
      let expected = tick;
      if (m.movementId === "ouverture") for (const beat of [7200, 41760]) {
        if ((pitch === 76 && tick === beat + 48) || (pitch === 81 && tick === beat + 90)) expected = beat;
      }
      const error = asTick(at) - expected;
      assert.ok(error >= -1e-7 && error <= 1 + 1e-7, m.id + " at " + tick + " pitch " + pitch);
    }
  }
});
