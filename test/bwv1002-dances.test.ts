import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { compareSourceAttacks, describeMidiDifferences } from "../scripts/source-attacks.js";
import { orderMidiHolds, projectWrittenMidiHolds, readStrictMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { midiPitch, soundingNotes, type MeasureIR } from "../src/score-ir.js";

function violinMovement(id: string) {
  const movement = movements.find((entry) => entry.id === id);
  assert.ok(movement && isTier1Movement(movement), id);
  return movement;
}

function dance(id: string) {
  const movement = violinMovement(id);
  const score = readMovementScore(movement);
  const bytes = readCorpusFile(movement.referenceMidi);
  const comparison = compareSourceAttacks(score, bytes, movement.referenceMidi);
  assert.equal(comparison.reference.ticksPerQuarter, 480);
  assert.equal(comparison.reference.end, 92_160);
  assert.deepEqual(comparison.scoreOnly, []);
  return { score, comparison };
}

function chord(measure: MeasureIR, offsetTicks: number) {
  return measure.events.flatMap((e) => e.kind === "note" && e.offsetTicks === offsetTicks ? [midiPitch(e.pitch)] : [])
    .sort((a, b) => a - b);
}

function bars(from: number, to: number) {
  return Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
}

test("BWV 1002 Allemanda preserves the pickup, alternate endings and all native trill intervals", () => {
  const { score, comparison } = dance("bwv1002-allemanda");
  const { performedScore, reference, toMidiTick, midiOnly } = comparison;
  assert.equal(score.ticksPerQuarter, 48);
  assert.equal(score.measures[0].durationTicks, 12);
  assert.deepEqual(chord(score.measures[0], 0), [78]);
  assert.deepEqual(score.measures[0].attributeChanges?.flatMap(({ meters }) => meters ?? []), [
    { groups: [{ beats: [4], beatType: 4 }] },
  ]);
  assert.deepEqual(chord(score.measures[1], 0), [59, 66, 74, 78]);
  assert.deepEqual(chord(score.measures[4], 162), [62]);
  assert.deepEqual(chord(score.measures[7], 96), [58, 66, 73, 76]);
  assert.deepEqual(performedScore.measures.map(({ number }) => number),
    ["0", ...bars(1, 12), ...bars(1, 11), "X1", ...bars(13, 24), ...bars(13, 23), "25"]);
  assert.equal(performedScore.measures.at(-1)!.durationTicks, 180);

  // Written bar, local offset, principal pitch, length in score ticks and upper neighbour.
  const first = [[1, 48, 79, 36, 81], [2, 72, 73, 18, 74], [5, 168, 79, 18, 81], [7, 168, 74, 6, 76]];
  const second = [[13, 72, 64, 18, 66], [17, 48, 79, 18, 81], [18, 48, 70, 36, 71],
    [18, 168, 75, 18, 76], [23, 168, 73, 6, 74]];
  const marks = [...first, ...first, ...second, ...second];
  const trills = [...soundingNotes(performedScore)].filter(({ note }) => note.notations.some(({ kind }) => kind === "trill-mark"));
  assert.deepEqual(trills.map(({ measure, note, pitch }) => [Number(measure.number), note.offsetTicks, pitch, note.durationTicks]),
    marks.map((mark) => mark.slice(0, 4)));
  const anchors = new Map(trills.map(({ measure, note }, i) => {
    assert.equal(note.voice, "1");
    return [toMidiTick(measure.startTick + note.offsetTicks), marks[i]];
  }));
  const { differences } = describeMidiDifferences(performedScore, toMidiTick, midiOnly);
  assert.equal(differences.length, 106);
  for (const { ornaments, ornamentAnchors } of differences) {
    assert.equal(ornaments.length, 1);
    const [{ tick, midiPitch }] = ornamentAnchors;
    const mark = anchors.get(tick);
    assert.ok(mark);
    assert.equal(mark[2], midiPitch);
    assert.deepEqual(ornaments, [{ kind: "trill-mark", measure: String(mark[0]), voice: "1" }]);
  }
  const written = projectWrittenMidiHolds(performedScore, 480);
  assert.equal(written.length, 1_006);
  const expected = written.flatMap(({ interval: [start, pitch, end], voice }): MidiHold[] => {
    const mark = anchors.get(start);
    if (!mark || voice !== "1") return [[start, pitch, end - 1]];
    anchors.delete(start);
    const [, , principal, length, upper] = mark;
    assert.deepEqual([pitch, end - start], [principal, toMidiTick(length)]);
    const offsets = length === 6 ? [0, 15, 30, 45] :
      [0, 29, 59, 90, 119, 149, 180, 209, 239, 270, 299, 329].slice(0, length / 3);
    return offsets.map((offset, i) => [start + offset, i % 2 ? upper : pitch, start + offset + (length === 6 ? 14 : 28)]);
  });
  assert.equal(anchors.size, 0);
  assert.deepEqual(readStrictMidiHolds(reference), expected.sort(orderMidiHolds));
});

test("BWV 1002 Sarabande retains all 527 holds through the second visit to m. 9", () => {
  const { score, comparison } = dance("bwv1002-sarabande");
  const { performedScore, reference, scoreAttackCounts } = comparison;
  assert.deepEqual(score.measures[0].attributeChanges?.flatMap(({ meters }) => meters ?? []), [
    { groups: [{ beats: [3], beatType: 4 }] },
  ]);
  assert.deepEqual(chord(score.measures[0], 0), [59, 66, 74, 78]);
  assert.deepEqual(chord(score.measures[0], score.ticksPerQuarter * 2), [69, 73, 78]);
  assert.deepEqual(chord(score.measures[4], 96), [59, 67]);
  assert.deepEqual(chord(score.measures[4], 108), [66]);
  assert.deepEqual(chord(score.measures[4], 120), [67]);
  assert.deepEqual(performedScore.measures.map(({ number }) => number),
    [...bars(1, 8), ...bars(1, 7), "X1", ...bars(9, 32), ...bars(9, 32)]);
  // Dörffel prints a trill here. Both #5588950 and Mutopia #180 give plain C-sharp5.
  const cadences = [...soundingNotes(performedScore)].filter(({ measure, note }) =>
    measure.number === "31" && note.offsetTicks === score.ticksPerQuarter && note.voice === "1");
  assert.deepEqual(cadences.map(({ measure, note, pitch }) =>
    [comparison.toMidiTick(measure.startTick + note.offsetTicks), pitch, note.durationTicks, note.notations]),
    [[55_200, 73, 72, []], [89_760, 73, 72, []]]);
  assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 60 }]);
  assert.ok(performedScore.tempoChanges.every(({ beatsPerMinute }) => beatsPerMinute === 60));
  assert.deepEqual(reference.attackCounts, scoreAttackCounts);
  const expected = projectWrittenMidiHolds(performedScore, 480)
    .map(({ interval: [start, pitch, end] }): MidiHold => [start, pitch, end - 1]);
  assert.equal(expected.length, 527);
  assert.equal(expected.filter(([start]) => start >= 57_600).length, 202);
  const native = readStrictMidiHolds(reference);
  const unadjusted = new Set(native.map(([start, pitch]) =>
    `${start < 57_600 ? start : start + 2_160}:${pitch}`));
  assert.equal(expected.filter(([start, pitch]) => !unadjusted.has(`${start}:${pitch}`)).length, 189);
  assert.deepEqual(native, expected.sort(orderMidiHolds));
});

test("BWV 1002 excerpts retain every native event outside one silent Sarabande pause", () => {
  function events(data: Uint8Array) {
    const { header, tracks } = parseMidi(data);
    assert.deepEqual(header, { format: 1, numTracks: 1, ticksPerBeat: 480 });
    let tick = 0;
    return tracks[0].map(({ deltaTime, ...event }) => ({ tick: tick += deltaTime, event }))
      .filter(({ event }) => event.type !== "endOfTrack");
  }
  const raw = events(readFileSync(new URL("../../corpus/bwv1002/musemeister-partita.reference.mid", import.meta.url)));
  const start = 706_440, end = 708_600;
  assert.deepEqual(raw.filter(({ tick }) => start <= tick && tick < end), [
    { tick: start, event: { type: "setTempo", meta: true, microsecondsPerBeat: 666_667 } },
  ]);
  assert.deepEqual(events(readCorpusFile(violinMovement("bwv1002-allemanda").referenceMidi)), raw.filter(({ tick }) => tick < 92_160));
  const sarabande = raw.filter(({ tick }) => 648_840 <= tick && tick < 743_160 && (tick < start || tick >= end))
    .map(({ tick, event }) => ({ tick: tick - 648_840 - (tick >= end ? end - start : 0), event }));
  assert.deepEqual(events(readCorpusFile(violinMovement("bwv1002-sarabande").referenceMidi)), sarabande);
});
