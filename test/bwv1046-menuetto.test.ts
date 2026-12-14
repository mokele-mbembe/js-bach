import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseMidi, writeMidi, type MidiEvent } from "midi-file";
import { isTier1Movement, movements, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { compareSourceAttacks } from "../scripts/source-attacks.js";
import { projectWrittenMidiHolds, readStrictMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { soundingNotes } from "../src/score-ir.js";
import { planScoreVisits } from "../src/score-repeats.js";

const source = new URL("../../corpus/bwv1046/", import.meta.url);
function menuetto() {
  const movement = movements.find(({ id }) => id === "bwv1046-menuetto");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const bytes = readCorpusFile(movement.referenceMidi);
  return { score, bytes, movement };
}

function timed(track: MidiEvent[]) {
  let tick = 0;
  return track.map(({ deltaTime, ...event }) => ({ tick: tick += deltaTime, event }));
}

test("BWV 1046 IV keeps every native message outside six empty pauses", () => {
  const native = parseMidi(readFileSync(new URL("verits99-5856348.mid", source)));
  const reference = parseMidi(menuetto().bytes);
  assert.deepEqual(reference.header, native.header);
  const sections = [[400320, 469440], [470880, 551520], [552960, 587520], [587760, 633840],
    [635280, 669840], [670800, 732240], [733680, 768240]];
  for (const [i, original] of native.tracks.entries()) {
    const events = timed(original);
    let duration = 0;
    const expected = sections.flatMap(([start, end], index) => {
      const offset = duration - start;
      duration += end - start;
      const latest = index === sections.length - 1;
      return events.filter(({ tick }) => tick >= start && (tick < end || (latest && tick === end)))
        .map(({ tick, event }) => ({ tick: tick + offset, event }));
    });
    const skipped = events.filter(({ tick }) => tick >= 400320).length - expected.length;
    assert.equal(skipped, i === 0 ? 6 : 0);
    assert.equal(duration, 360960);
    const [prefix, ...actual] = timed(reference.tracks[i]);
    assert.deepEqual(prefix, events.find(({ event }) => event.type === "portPrefix"));
    // The first channel event must emit its own status byte after extraction.
    const first = expected.find(({ event }) => "channel" in event);
    if (first && "running" in first.event) delete first.event.running;
    assert.deepEqual(actual, expected, "track " + i);
  }
});

test("BWV 1046 IV follows every alternate ending and each written-out Menuetto return", () => {
  const { score } = menuetto();
  const span = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  // Zero-based indices in the complete MusicXML, including the one-eighth Polacca pickup.
  assert.deepEqual(planScoreVisits(score.measures).map(({ measureIndex }) => 247 + measureIndex), [
    ...span(247, 259), ...span(248, 257), ...span(260, 272), ...span(261, 271), 273,
    ...span(274, 281), ...span(274, 280), ...span(282, 302), ...span(283, 301), 303,
    ...span(304, 327),
    ...span(328, 344), ...span(329, 343), ...span(345, 361), ...span(346, 360), 362,
    ...span(363, 386),
    ...span(387, 402), ...span(387, 402), ...span(403, 418), ...span(403, 417), 419,
    ...span(420, 443),
  ]);
  assert.equal(score.ticksPerQuarter, 48);
  assert.deepEqual([328, 362].map((i) => score.measures[i - 247].durationTicks), [24, 48]);
  const written = [...soundingNotes(score)];
  const pitches = (first: number, last: number) => score.measures.slice(first - 247, last - 246).map((bar) =>
    written.filter(({ measure }) => measure === bar).map(({ note, pitch }) =>
      [note.partId, note.offsetTicks, pitch, note.durationTicks, note.notations.some((n) => n.kind === "trill-mark")]));
  assert.deepEqual(pitches(304, 327), pitches(363, 386));
  assert.deepEqual(pitches(304, 327), pitches(420, 443));
  // The two digital endings give the same last bar that Rust prints once.
  assert.deepEqual(pitches(418, 418), pitches(419, 419));
  const parts = (a: number, b: number) => [...new Set(pitches(a, b).flat().map(([id]) => id))].sort();
  assert.deepEqual(parts(274, 303), ["P3", "P4", "P6"]);
  assert.deepEqual(parts(328, 362), ["P10", "P11", "P12", "P8", "P9"]);
  assert.deepEqual(parts(387, 419), ["P1", "P2", "P3"]);
  assert.deepEqual(score.tempoChanges.map(({ tick, beatsPerMinute }) => [tick, beatsPerMinute]),
    [[0, 100], [11664, 52.5], [14112, 120], [17568, 120], [20736, 100]]);
});

test("BWV 1046 IV reproduces all twelve tracks from the trills, articulation signs and tied intervals", () => {
  const { movement, score, bytes } = menuetto();
  const { header, tracks } = parseMidi(bytes);
  const slides: (number | string)[][] = [];
  let principals = 0;
  let trills = 0;
  let total = 0;
  const baselines = score.parts!.map(({ id: partId }, track) => {
    const scoped = { ...score, measures: score.measures.map((m) => ({
      ...m, events: m.events.filter((e) => e.kind === "note" && e.partId === partId),
    })) };
    const midi = Uint8Array.from(writeMidi({ header: { ...header, numTracks: 1 }, tracks: [tracks[track]] }));
    const { comparisonScore, reference, toMidiTick } = compareSourceAttacks(scoped, midi, movement.referenceMidi);
    const notation = new Map([...soundingNotes(comparisonScore)].filter(({ note }) => !note.tieStop)
      .map((n) => [toMidiTick(n.measure.startTick + n.note.offsetTicks), n]));
    const written = projectWrittenMidiHolds(comparisonScore, 480);
    assert.equal(notation.size, written.length);
    const expected: MidiHold[] = [];
    const ornaments = [];
    for (const { interval: [start, pitch, end] } of written) {
      const anchor = notation.get(start);
      assert.ok(anchor && anchor.pitch === pitch);
      const signs = anchor.note.notations.map((n) => n.kind === "other-notation" ? n.text : n.kind);
      if (signs.includes("schleifer")) slides.push([partId, anchor.measure.number, start, pitch, end - start]);
      const length = end - start;
      const gate = signs.includes("detached-legato") ? 67 : signs.includes("staccatissimo") ? 33 : 100;
      const count = signs.includes("trill-mark") ? length / 60 : 1;
      assert.ok(Number.isInteger(count));
      // Each trill starts on the written pitch. C♯, E, F♯, A and B take semitone upper neighbours here.
      const upper = pitch + ([1, 4, 6, 9, 11].includes(pitch % 12) ? 1 : 2);
      const unit = length / count;
      const quantize = (ticks: number) => Math.floor(Math.floor(ticks * 1000 / length) * length / 1000);
      const attacks = [];
      for (let i = 0; i < count; i++) {
        const tick = start + quantize(i * unit);
        const midiPitch = i % 2 ? upper : pitch;
        expected.push([tick, midiPitch, tick + Math.floor(quantize(unit) * gate / 100) - 1]);
        if (i) attacks.push({ tick, midiPitch });
      }
      if (attacks.length) ornaments.push({ anchorTick: start, anchorPitch: pitch, attacks });
    }
    principals += written.length;
    trills += ornaments.length;
    total += expected.length;
    assert.deepEqual(readStrictMidiHolds(reference), expected, partId);
    return { partId, track, attacks: written.length, ...(ornaments.length ? { ornaments } : {}) };
  });
  assert.deepEqual(movement.referenceMidi.partTracks, baselines);
  assert.deepEqual([principals, trills, total], [6855, 213, 9184]);
  assert.deepEqual(slides, [["P3", "12", 95520, 74, 480], ["P3", "12", 124320, 74, 480]]);
});
