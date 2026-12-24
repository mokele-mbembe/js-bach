import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { compareSourceAttacks, sharedAttackCountDifferences } from "../scripts/source-attacks.js";
import { orderMidiHolds, projectWrittenMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { planScoreVisits } from "../src/score-repeats.js";

const directory = new URL("../../corpus/bwv1011/", import.meta.url);
const dances = [
  { id: "allemande", tempo: 66, cuts: [19, 38], start: 192000, end: 330240, lowered: 326, count: 884, principals: 794 },
  { id: "courante", tempo: 160, cuts: [13, 26], start: 330240, end: 468480, lowered: 230, count: 624, principals: 532 },
  { id: "gavotte", tempo: 144, cuts: [13, 38, 43, 62], start: 526080, end: 820800, lowered: 397, count: 1409, principals: 1409 },
];

test("BWV 1011 rebuilds the sounding projects, MIDI routing and playback scores byte for byte", () => {
  const output = mkdtempSync(join(tmpdir(), "js-bach-bwv1011-"));
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL("prepare-dances.mjs", directory)), output]);
    const files = dances.flatMap(({ id }) => [id + ".mscz", id + ".mxl"]);
    for (const file of [...files, "courante-routed.mscz", "gavotte-routed.mscz"]) {
      assert.deepEqual(readFileSync(join(output, file)), readFileSync(new URL(file, directory)), file);
    }
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});

// A simultaneous G3 must open and close once on *each* physical channel.
function holds(bytes: Uint8Array) {
  const { header, tracks } = parseMidi(bytes);
  assert.equal(header.ticksPerBeat, 480);
  const channels = new Map<number, number>();
  const intervals = tracks.flatMap((track, index) => {
    const active = new Map<string, number>();
    const result: MidiHold[] = [];
    let tick = 0;
    for (const event of track) {
      tick += event.deltaTime;
      if (event.type !== "noteOn" && event.type !== "noteOff") continue;
      const key = event.channel + "/" + event.noteNumber;
      if (event.type === "noteOn" && event.velocity) {
        const trackIndex = channels.get(event.channel);
        assert.ok(trackIndex === undefined || trackIndex === index);
        channels.set(event.channel, index);
        assert.ok(!active.has(key), `Overlapping ${key} at ${tick}`);
        active.set(key, tick);
      } else {
        const start = active.get(key);
        assert.ok(start !== undefined && start < tick, `Invalid release of ${key} at ${tick}`);
        result.push([start, event.noteNumber, tick]);
        active.delete(key);
      }
    }
    assert.equal(active.size, 0);
    return result;
  });
  assert.equal(channels.size, tracks.length);
  // At the Courante unison the shorter note is higher only in the fingered MIDI.
  return intervals.sort(([a, p, b], [c, q, d]) => a - c || b - d || p - q);
}

const fingered = holds(readFileSync(new URL("studio-1109671.mid", directory)));
for (const { id, tempo, cuts, start, end, lowered, count, principals } of dances) {
  test(`BWV 1011 ${id} preserves every fingered interval and both sounding strings through the reprises`, () => {
    const movement = movements.find(m => m.id === "bwv1011-" + id);
    assert.ok(movement && isTier1Movement(movement));
    const score = readMovementScore(movement);
    assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: tempo }]);
    const visits = cuts.flatMap((stop, i) => {
      const from = cuts[i - 1] ?? 0;
      const section = Array.from({ length: stop - from }, (_, k) => from + k);
      return [...section, ...section];
    });
    if (id === "gavotte") visits.push(...Array.from({ length: 38 }, (_, i) => i));
    assert.deepEqual(planScoreVisits(score.measures).map(v => v.measureIndex), visits);

    const bytes = readCorpusFile(movement.referenceMidi);
    const comparison = compareSourceAttacks(score, bytes, movement.referenceMidi);
    assert.equal(sharedAttackCountDifferences(comparison).size, 0);
    const length = id === "gavotte" ? 291840 : 138240;
    const all = holds(bytes);
    const native = all.filter(([on]) => on < length);
    assert.equal(native.length, count);
    assert.ok(native.every(([, , off]) => off < length));
    if (id === "gavotte") {
      assert.deepEqual(movement.referenceMidi.tickRange, [0, length]);
      assert.equal(all.length - count, 241); // Studio continues into II again after Fine.
    }
    const gaps = id === "gavotte" ? [618240, 665280, 819840] : [];
    const local = (tick: number) => {
      assert.ok(gaps.every(gap => tick < gap || tick >= gap + 960));
      return tick - start - 960 * gaps.filter(gap => tick > gap).length;
    };
    const source = fingered.filter(([on]) => on >= start && on < end);
    assert.equal(source.length, count);
    let changes = 0;
    for (const [i, [on, pitch, off]] of source.entries()) {
      const [a, p, b] = native[i];
      assert.deepEqual([a, b], [local(on), local(off)]);
      assert.ok(p === pitch || p === pitch - 2);
      if (p !== pitch) changes++;
    }
    assert.equal(changes, lowered);

    const projected = projectWrittenMidiHolds(comparison.performedScore, 480);
    assert.equal(projected.length, principals);
    // First visits only. Each section repeats after 34560 ticks in these two dances.
    // Each trill specifies the sounding principal, upper neighbour and attack count.
    const trills = id === "allemande" ? [
      [13200, 52, 53, 6], [24720, 53, 55, 6], [28080, 46, 48, 6], [31920, 57, 58, 12],
      [72240, 47, 48, 6], [76560, 57, 58, 6], [84240, 53, 55, 4], [92400, 47, 48, 6],
    ] : id === "courante" ? [
      [28080, 54, 55, 12], [78000, 52, 53, 12], [94320, 57, 58, 12], [100080, 50, 51, 12],
    ] : [];
    const graces = id === "allemande" ? [[20400, 62, 63, 120]] :
      id === "courante" ? [[9840, 59, 60, 240], [30000, 58, 60, 240]] : [];
    const expected = projected.flatMap(({ interval: [on, pitch, off] }): MidiHold[] => {
      const anchor = ([tick, key]: number[]) => key === pitch && (tick === on || tick + 34560 === on);
      const grace = graces.find(anchor);
      if (grace) return [[on, grace[2], on + grace[3] - 1], [on + grace[3], pitch, off - 1]];
      const trill = trills.find(anchor);
      if (!trill) return [[on, pitch, off - 1]];
      // Studio truncates the onset and gate separately to thousandths of the written span.
      const span = off - on, unit = span / trill[3];
      const quantize = (x: number) => Math.floor(Math.floor(x * 1000 / span) * span / 1000);
      return Array.from({ length: trill[3] }, (_, i) => {
        const tick = on + quantize(i * unit);
        return [tick, i % 2 ? trill[2] : pitch, tick + quantize(unit) - 1];
      });
    });
    assert.deepEqual(native.sort(orderMidiHolds), expected.sort(orderMidiHolds));
    const main = performanceForMovement(score, movement);
    assert.equal(main.notes.length, principals);
    assert.equal(Math.round(main.durationSeconds * tempo * 8), length);
    const played = performanceForMovement(score, movement, { ornaments: true });
    const sounding = played.notes.map(n => [Math.round(n.startSeconds * tempo * 8), n.midiPitch]);
    const at = (t: number, p: number) => sounding.some(([a, k]) => a === t && k === p);
    for (const [tick, pitch, grace, delay] of graces) {
      for (const on of [tick, tick + 34560]) assert.ok(at(on, grace) && at(on + delay, pitch));
    }
    for (const [tick, pitch, upper, beats] of trills) {
      const unit = beats === 4 ? 30 : 60;
      for (const on of [tick, tick + 34560]) {
        for (let i = 0; i < beats; i++) assert.ok(at(on + i * unit, i % 2 ? upper : pitch));
      }
    }
  });
}
