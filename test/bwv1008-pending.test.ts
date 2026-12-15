import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMidi } from "midi-file";
import { readCorpusFile } from "../scripts/corpus.js";
import { sliceScore } from "../scripts/score-slice.js";
import { compareSourceAttacks } from "../scripts/source-attacks.js";
import { orderMidiHolds, projectWrittenMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { importMxl } from "../src/import-mxl.js";
import { soundingNotes } from "../src/score-ir.js";
import { expandWrittenRepeats } from "../src/score-repeats.js";

test("BWV 1008 Sarabande isolates two zero-length D3s and four unmatched auxiliary releases", () => {
  const source = new URL("../../corpus/bwv1008/", import.meta.url);
  const suite = importMxl(readCorpusFile({
    url: new URL("openscore-suite.mxl", source),
    sha256: "92dac2b00b166fd051c2d9b7e59c0637342fcbe48e5419134cde6151590437d8",
  }));
  const midi = readCorpusFile({
    url: new URL("openscore-suite.mid", source),
    sha256: "7e5efb71e40ea4c8f79dda3265dff47f2a6aa6b7f9a0cf3f9de30d88fe3f915a",
  });
  const score = sliceScore(suite, [123, 151], "bwv1008-sarabande");
  const first = 275_160, limit = 355_800;
  assert.throws(() => compareSourceAttacks(score, midi, { tickRange: [first, limit] }),
    /Unmatched MIDI note-off at tick 275160, pitch 50/);

  // Read the entire unmodified track so that ownership and pairing survive both slice boundaries.
  const { header, tracks } = parseMidi(midi);
  assert.deepEqual(header, { format: 1, numTracks: 1, ticksPerBeat: 480 });
  const active = new Map<number, number>();
  const auxiliary: number[][] = [];
  const native: MidiHold[] = [];
  let tick = 0;
  for (const event of tracks[0]) {
    tick += event.deltaTime;
    if (event.type === "portPrefix") assert.equal(event.port, 0);
    if (event.type !== "noteOn" && event.type !== "noteOff") continue;
    const { channel, noteNumber: pitch } = event;
    if (event.type === "noteOn" && event.velocity > 0) {
      assert.equal(channel, 0);
      assert.ok(!active.has(pitch));
      active.set(pitch, tick);
    } else if (channel !== 0) {
      auxiliary.push([tick, channel, pitch]);
    } else {
      const start = active.get(pitch);
      assert.ok(start !== undefined);
      active.delete(pitch);
      if (tick < first || start >= limit) continue;
      assert.ok(first <= start && tick < limit);
      native.push([start - first, pitch, tick - first]);
    }
  }
  assert.equal(active.size, 0);
  assert.deepEqual(auxiliary, [[275_160, 1, 50], [275_160, 2, 50], [292_440, 1, 50], [292_440, 2, 50]]);

  const performed = expandWrittenRepeats(score);
  const numbers = score.measures.map(({ number }) => number);
  assert.deepEqual(performed.measures.map(({ number }) => number),
    [...numbers.slice(0, 12), ...numbers.slice(0, 12), ...numbers.slice(12), ...numbers.slice(12)]);
  const written = projectWrittenMidiHolds(performed, 480);
  assert.equal(written.length, 408);
  assert.equal(native.length, 560);
  for (const start of [0, 17_280]) {
    const opening = written.filter(({ interval }) => interval[0] === start);
    assert.deepEqual(opening.map(({ interval: [, pitch, end], voice }) => [voice, pitch, end - start]),
      [["1", 50, 360], ["2", 50, 480]]);
  }

  const upperNotes = new Map([
    ["1", 53], ["3", 55], ["4", 50], ["5", 53], ["8", 53], ["13", 58], ["14", 55], ["16", 60], ["23", 55],
  ]);
  const anchors = new Map<number, { pitch: number; upper: number; mordent: boolean }>();
  for (const { measure, note, pitch } of soundingNotes(performed)) {
    const mark = note.notations.find(({ source }) => source === "ornaments");
    if (!mark) continue;
    const mordent = measure.number === "3";
    assert.equal(mark.kind, mordent ? "inverted-mordent" : "trill-mark");
    assert.equal(note.voice, "1");
    const upper = upperNotes.get(measure.number);
    assert.ok(upper, `Unexpected ornament in m. ${measure.number}`);
    anchors.set((measure.startTick + note.offsetTicks) * 480 / performed.ticksPerQuarter, { pitch, upper, mordent });
  }
  assert.equal(anchors.size, 18);

  // Pin the emitted ornaments at the written anchors. Ordinary notes release one tick early.
  const expected: MidiHold[] = [];
  for (const { interval: [start, pitch, end], voice } of written) {
    const anchor = anchors.get(start);
    if (!anchor || anchor.pitch !== pitch || voice !== "1") {
      expected.push([start, pitch, end - 1]);
      continue;
    }
    const duration = end - start;
    const offsets = anchor.mordent ? [0, 60, 120] : duration === 240 ? [0, 60, 120, 180]
      : [0, 59, 119, 180, 239, 299, 360, 419, 479, 540, 599, 659].filter((offset) => offset < duration);
    for (const [index, offset] of offsets.entries()) {
      const gate = duration === 240 ? (offsets[index + 1] ?? duration) - offset - 1 : 58;
      expected.push([start + offset, index % 2 ? anchor.upper : pitch, start + offset + gate]);
    }
  }
  expected.sort(orderMidiHolds);
  native.sort(orderMidiHolds);
  assert.equal(expected.length, native.length);
  const mismatches = expected.flatMap(([start, pitch, end], index) => {
    const [on, key, off] = native[index];
    assert.deepEqual([on, key], [start, pitch]);
    return off === end ? [] : [[first + start, pitch, end - start, off - start]];
  });
  assert.deepEqual(mismatches, [[275_160, 50, 359, 0], [292_440, 50, 359, 0]]);
});
