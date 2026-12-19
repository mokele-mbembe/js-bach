import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compareSourceAttacks } from "../scripts/source-attacks.js";
import { parseMidi, writeMidi } from "midi-file";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { importMxl, importMusicXml, readMxlMusicXml } from "../src/import-mxl.js";
import { soundingNotes } from "../src/score-ir.js";
import { planScoreVisits } from "../src/score-repeats.js";

const directory = new URL("../../corpus/bwv830/", import.meta.url);
const read = (name: string) => readFileSync(new URL(name, directory));
const dances = movements.filter(m => m.workId === "bwv830");
const ids = ["toccata", "allemande", "courante", "air", "sarabande", "tempo-di-gavotta", "gigue"];

test("BWV 830 rebuilds both Studio projects and the two-staff performance edition", () => {
  const output = mkdtempSync(join(tmpdir(), "js-bach-bwv830-"));
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL("prepare-partita.mjs", directory)), output]);
    for (const name of ["partita.mscz", "routed.mscz", "partita.mxl"]) {
      assert.deepEqual(readFileSync(join(output, name)), read(name), name);
    }
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});

test("BWV 830 preserves all noteheads except the reviewed readings and ties", () => {
  function rows(file: string) {
    // The original contains one private-use glyph in the Gigue numerator.
    const xml = readMxlMusicXml(read(file));
    if (file.startsWith("studio-")) {
      assert.equal(xml.split("\uE912").length, 2);
      assert.throws(() => importMusicXml(xml), /Invalid beats/);
    }
    const score = importMusicXml(xml.replace("<beats>\uE912</beats>", "<beats>2</beats>"));
    const slots = new Map(score.measures.map((m, i) => [m, i]));
    assert.equal(score.ticksPerQuarter, 336);
    assert.equal(slots.size, 408);
    return [...soundingNotes(score)].map(({ measure, note, pitch }) =>
      [slots.get(measure), note.offsetTicks, Number(note.voice), note.durationTicks, pitch,
        note.tieStop && note.tieStart ? "both" : note.tieStop ? "stop" : note.tieStart ? "start" : ""].join("/"));
  }
  const original = rows("studio-41179776.mxl");
  const corrected = rows("partita.mxl");
  assert.equal(original.length, 7945);
  // Slot / offset / voice / duration / MIDI pitch / tie. "both" continues
  // one tie into another. Replace a single note at each reviewed position.
  for (const [before, after] of [
    ["25/0/1/252/64/start", "25/0/2/336/64/start"], ["111/1134/6/42/43/", "111/1134/6/42/42/"],
    ["112/0/2/168/66/", "112/0/2/168/64/"], ["118/0/2/168/74/", "118/0/2/168/75/"],
    ["127/336/5/84/55/", "127/336/5/84/54/"], ["160/42/1/42/78/", "160/42/1/42/79/"],
    ["228/126/1/42/59/", "228/126/1/42/60/"], ["284/882/1/42/69/start", "284/882/1/42/69/"],
    ["288/882/3/84/74/start", "288/882/3/126/74/start"], ["305/588/6/84/61/", "305/588/6/84/60/"],
    ["313/798/1/42/74/start", "313/798/1/42/74/"], ["313/798/3/168/74/", "313/798/3/168/74/start"],
    ["402/2184/1/168/67/start", "402/2184/1/168/67/"], ["402/1344/2/168/64/both", "402/1344/2/168/64/stop"],
    ["402/2184/2/504/67/", "402/2184/2/504/67/start"], ["402/1344/3/336/64/", "402/1344/3/336/64/start"],
    ["403/2184/1/168/65/start", "403/2184/1/168/65/"], ["403/2184/2/504/65/", "403/2184/2/504/65/start"],
  ]) {
    const i = original.indexOf(before);
    assert.ok(i >= 0, before);
    original[i] = after;
  }
  // Sarabande mm. 2 and 30. An additional sustained A4 and the
  // continuation of D5 under the moving upper voice.
  original.push("284/882/3/126/69/start", "313/966/3/42/74/both");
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

test("BWV 830 routing preserves every attack and velocity and restores 126 releases", () => {
  const original = events(read("studio-41179776.mid"));
  assert.equal(original.length, 11996);
  assert.equal(original.filter(n => n.on === n.off).length, 80);
  const control = events(read("partita-studio.mid"));
  const native = events(read("partita.reference.mid"));
  assert.equal(native.length, 12661);
  assert.ok(native.every(n => n.on < n.off));
  const attacks = (notes: typeof native) => notes.map(n => [n.on, n.pitch, n.velocity]).sort();
  assert.deepEqual(attacks(native), attacks(control));
  const zeros = control.filter(n => n.on === n.off);
  assert.equal(zeros.length, 85);
  const gaps = new Map<string, number>();
  for (const [notes, delta] of [[control, 1], [native, -1]] as const) {
    for (const { off, pitch } of notes) {
      const key = off + "/" + pitch;
      gaps.set(key, (gaps.get(key) ?? 0) + delta);
    }
  }
  const mismatched = [
    "15240/66", "38280/71", "47460/71", "164280/73", "572040/71", "572640/75",
    "572640/78", "574920/69", "575220/69", "589320/71", "589920/75", "589920/78",
    "592200/69", "592500/69", "606600/64", "607200/68", "641160/64", "641760/68",
    "685760/55", "686720/57", "687680/59", "688640/60", "708800/55", "709760/57",
    "710720/59", "711680/60", "822240/76", "914400/76", "1063680/64", "1067520/62",
    "1171200/64", "1175040/62", "69000/47", "573240/71", "576060/69", "590520/71",
    "593340/69", "673440/64", "685280/55", "696480/64", "708320/55",
  ];
  const removed = [...gaps].flatMap(([key, n]) => Array(Math.max(0, n)).fill(key));
  assert.deepEqual(removed.sort(), [...zeros.map(n => n.off + "/" + n.pitch), ...mismatched].sort());
});

test("BWV 830 keeps the Toccata in cut time and plays both Gigue reprises in 2/1", () => {
  assert.equal(works.find(w => w.workId === "bwv830")?.defaultMovementId, ids[0]);
  assert.deepEqual(dances.map(m => m.movementId), ids);
  const run = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);
  const twice = (a: number, b: number) => [...run(a, b), ...run(a, b)];
  const binary = (cut: number, end: number) => [...twice(0, cut), ...twice(cut, end)];
  const paths = [
    run(0, 108), binary(9, 22), binary(55, 118),
    [...twice(0, 13), ...run(13, 30), ...run(13, 29), ...run(30, 35)],
    binary(13, 38), [...run(0, 13), ...run(0, 12), 13, ...twice(14, 35)], binary(24, 52),
  ];
  const offsets = [0, 108, 130, 248, 283, 321, 356];
  const whole = importMxl(read("partita.mxl"));
  for (const [i, beatType, bars] of [[0, 2, 108], [356, 1, 52]]) {
    const meter = whole.measures[i].attributeChanges?.[0].meters?.[0];
    assert.deepEqual(meter?.groups, [{ beats: [2], beatType }]);
    for (const bar of whole.measures.slice(i, i + bars)) {
      assert.equal(bar.durationTicks, whole.ticksPerQuarter * 8 / beatType);
    }
  }
  assert.deepEqual(planScoreVisits(whole.measures).map(v => v.measureIndex),
    paths.flatMap((path, i) => path.map(slot => offsets[i] + slot)));
  for (const [i, m] of dances.entries()) {
    const score = readMovementScore(m);
    assert.ok(isTier1Movement(m));
    assert.equal(score.workNumber, "BWV 830");
    assert.equal(score.measures[0].durationTicks, [1344, 168, 84, 672, 336, 672, 2688][i]);
    assert.equal(score.tempoChanges[0].beatsPerMinute, [90, 58, 76, 92, 50, 120, 160][i]);
    assert.deepEqual(planScoreVisits(score.measures).map(v => v.measureIndex), paths[i], m.id);
    const main = performanceForMovement(score, m);
    assert.deepEqual(new Set(main.notes.map(n => n.voiceId)), new Set(["upper", "lower"]));
    assert.ok(main.notes.every(n => n.endSeconds > n.startSeconds));
  }
});

test("only the Toccata projects septuplets onto the nearest MIDI tick", () => {
  const first = dances[0];
  assert.ok(isTier1Movement(first));
  const score = readMovementScore(first);
  const midi = readCorpusFile(first.referenceMidi);
  const { tickRange, tickRounding } = first.referenceMidi;
  assert.equal(tickRounding, "nearest");
  for (const m of dances.slice(1)) {
    assert.ok(isTier1Movement(m));
    assert.equal(m.referenceMidi.tickRounding, undefined);
  }
  const exact = compareSourceAttacks(score, midi, { tickRange });
  const rounded = compareSourceAttacks(score, midi, first.referenceMidi);
  assert.equal(exact.midiGrid.filter(a => !Number.isInteger(a.tick)).length, 384);
  assert.deepEqual(rounded.midiGrid, exact.midiGrid.map(a => ({ ...a, tick: Math.round(a.tick) })));
  const coarse = Uint8Array.from(writeMidi({ header: { format: 0, numTracks: 1, ticksPerBeat: 1 },
    tracks: [[{ deltaTime: 1, meta: true, type: "endOfTrack" }]] }));
  assert.throws(() => compareSourceAttacks(score, coarse, { tickRounding }), /merges distinct written onsets/);
});

test("BWV 830 ornamented performance follows the Studio pitches and measured attack times", () => {
  for (const m of dances) {
    const score = readMovementScore(m);
    const performance = performanceForMovement(score, m, { ornaments: true });
    assert.ok(isTier1Movement(m) && m.referenceMidi.tickRange);
    const [from, to] = m.referenceMidi.tickRange;
    const ticksPerSecond = score.tempoChanges[0].beatsPerMinute * 8;
    const asTick = (seconds: number) => seconds * ticksPerSecond;
    const byPitch = ([t, k]: number[], [u, l]: number[]) => k - l || t - u;
    const native = events(readCorpusFile(m.referenceMidi)).filter(n => from <= n.on && n.on < to)
      .map(n => [n.on - from, n.pitch]).sort(byPitch);
    const played = performance.notes.map(n => [n.startSeconds, n.midiPitch]).sort(byPitch);
    assert.equal(played.length, native.length);
    assert.ok(performance.notes.every(n => n.endSeconds > n.startSeconds && n.endSeconds <= performance.durationSeconds));
    let rolled = 0;
    for (const [index, [tick, pitch]] of native.entries()) {
      const [at, key] = played[index];
      assert.equal(key, pitch);
      const error = asTick(at) - tick;
      if (Math.abs(error) <= 1 + 1e-7) continue;
      // The native export staggers the rolled chords. The player's
      // principals start together. The interval tests check each delay.
      assert.ok(error < 0 && m.expected.shiftedMidiAttacks?.some(shift =>
        shift.midiPitch === pitch && shift.midiTick === tick &&
        Math.abs(asTick(at) - shift.scoreTick * 480 / score.ticksPerQuarter) < 1e-7),
      m.id + " at " + tick + " pitch " + pitch);
      rolled++;
    }
    assert.equal(rolled, m.movementId === "allemande" ? 20 : m.movementId === "sarabande" ? 50 : 0);
  }
});
