import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMidi, writeMidi } from "midi-file";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { compareSourceAttacks, sharedAttackCountDifferences, verifyCollapsedMidiUnisons } from "../scripts/source-attacks.js";
import { orderMidiHolds, projectWrittenMidiHolds, readStrictMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { canonicalJson, readPerformanceHashes, sha256 } from "../scripts/corpus-baseline.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";

const mutopiaCases = [
  { bwv: 604, notes: 272, matched: 271, missing: [[9216, 62, 9312]], held: [[9216, 62, 9600]], nativeExtra: [] },
  { bwv: 605, notes: 672, matched: 666,
    missing: [[7392, 67, 7440], [7488, 67, 7584], [15072, 67, 15120], [15168, 67, 15264], [23952, 55, 24000], [34176, 60, 34464], [34368, 60, 34560]],
    held: [[6912, 67, 7680], [6912, 67, 7680], [14592, 67, 15360], [14592, 67, 15360], [23808, 55, 24096], [34176, 60, 34560], [34176, 60, 34560]],
    nativeExtra: [[34176, 60, 34560]] },
  { bwv: 606, notes: 324, matched: 323, missing: [[7296, 66, 7392]], held: [[6912, 66, 7680]], nativeExtra: [] },
  { bwv: 609, notes: 367, matched: 361, missing: [[0, 67, 96], [288, 67, 384], [7680, 71, 7776], [11232, 67, 11328], [11616, 71, 11712], [12000, 74, 12096]],
    held: [[0, 67, 384], [0, 67, 384], [7680, 71, 7872], [11136, 67, 11328], [11520, 71, 11712], [11904, 74, 12288]], nativeExtra: [] },
] as const;

function nativeIntervals(data: Uint8Array): MidiHold[] {
  return parseMidi(data).tracks.flatMap((track) => {
    let tick = 0;
    const pending = new Map<string, number[]>(), notes: MidiHold[] = [];
    for (const e of track) {
      tick += e.deltaTime;
      if (e.type !== "noteOn" && e.type !== "noteOff") continue;
      const k = e.channel + ":" + e.noteNumber, q = pending.get(k) ?? [];
      if (e.type === "noteOn" && e.velocity) {
        q.push(tick);
        pending.set(k, q);
      } else {
        assert.ok(q.length, "unpaired release");
        notes.push([q.shift()!, e.noteNumber, tick]);
      }
    }
    assert.ok([...pending.values()].every((q) => q.length === 0), "unpaired attack");
    return notes;
  }).sort(orderMidiHolds);
}

for (const item of mutopiaCases) {
  test(`BWV ${item.bwv}: every written interval is exact or specifically anchored to a native merged unison`, () => {
    const m = movements.find((x) => x.id === `bwv${item.bwv}-chorale`);
    assert.ok(m && isTier1Movement(m));
    const written = readMovementScore(m);
    const decoded = decodeScoreIR(encodeScoreIR(written));
    assert.deepEqual(decoded, written);
    const raw = readCorpusFile(m.referenceMidi), comparison = compareSourceAttacks(decoded, raw);
    verifyCollapsedMidiUnisons(comparison, m.expected.collapsedMidiUnisons!);
    const src = projectWrittenMidiHolds(comparison.comparisonScore, 384).map((x) => x.interval).sort(orderMidiHolds);
    const native = nativeIntervals(raw);
    const remaining = [...native], missing: MidiHold[] = [];
    for (const interval of src) {
      const pos = remaining.findIndex((x) => orderMidiHolds(interval, x) === 0);
      if (pos < 0) missing.push(interval);
      else remaining.splice(pos, 1);
    }
    assert.equal(src.length, item.notes);
    assert.equal(native.length, item.matched);
    assert.deepEqual(remaining, item.nativeExtra);
    if (item.bwv === 605) {
      const merged = missing.filter(([start, pitch]) => pitch === 60 && start >= 34176);
      assert.deepEqual(merged, [[34176, 60, 34464], [34368, 60, 34560]]);
      assert.ok(merged[0][2] >= merged[1][0]);
      assert.deepEqual(remaining, [[merged[0][0], 60, merged[1][2]]]);
    }
    assert.deepEqual(missing, item.missing);
    for (const [i, [start, pitch, end]] of missing.entries()) {
      const anchor = item.held[i];
      assert.ok(native.some((x) => x[0] === anchor[0] && x[1] === anchor[1] && x[2] === anchor[2]));
      assert.ok(anchor[0] <= start && anchor[1] === pitch && anchor[2] >= end);
    }
    if (item.bwv === 604) {
      const signs = decoded.measures.flatMap((bar) => bar.events.flatMap((e) => e.notations ?? []));
      assert.equal(signs.filter((x) => x.kind === "other-ornament" && x.text === "prallprall").length, 1);
    }
    if (item.bwv === 605) {
      assert.equal(decoded.measures[0].repeatStart, true);
      assert.equal(decoded.measures[4].repeatEnd, 2);
    }
    assert.equal(sha256(canonicalJson(performanceForMovement(decoded, m))), readPerformanceHashes()[m.id]);
  });
}

test("BWV 603: all 426 BGA XXV/2 intervals, cross-staff alto arpeggios and five-voice final cadence match exactly", () => {
  const m = movements.find((x) => x.id === "bwv603-chorale");
  assert.ok(m && isTier1Movement(m));
  const written = readMovementScore(m);
  const decoded = decodeScoreIR(encodeScoreIR(written));
  assert.deepEqual(decoded, written);
  const raw = readCorpusFile(m.referenceMidi);
  const comparison = compareSourceAttacks(decoded, raw);
  assert.equal(sharedAttackCountDifferences(comparison).size, 0);
  const parsed = parseMidi(raw);
  assert.equal(parsed.header.ticksPerBeat, 384);
  const midiHolds: MidiHold[] = [];
  for (const track of parsed.tracks) {
    const single = Uint8Array.from(writeMidi({ header: { ...parsed.header, numTracks: 1 }, tracks: [track] }));
    const singleCmp = compareSourceAttacks(decoded, single);
    if (singleCmp.reference.attackStreams.size > 0) midiHolds.push(...readStrictMidiHolds(singleCmp.reference));
  }
  const expected = projectWrittenMidiHolds(comparison.performedScore, 384).map((x) => x.interval).sort(orderMidiHolds);
  assert.equal(expected.length, 426);
  assert.deepEqual(midiHolds.sort(orderMidiHolds), expected);

  const performance = performanceForMovement(decoded, m);
  const altoStaves = new Set(performance.notes.filter((n) => n.voice === "2").map((n) => n.staff));
  assert.deepEqual(altoStaves, new Set([1, 2]));
  assert.deepEqual(new Set(performance.voices?.map((v) => `${v.partId}:${v.staff}:${v.role}`)),
    new Set(["P1:1:manual", "P1:2:manual", "P1:3:pedal"]));
  assert.equal(sha256(canonicalJson(performance)), readPerformanceHashes()[m.id]);
});

function bwv611MordentIntervals([on, pitch, end]: MidiHold): MidiHold[] {
  const upper: Record<number, number> = { 2640: 76, 5040: 71, 18000: 79 };
  if (upper[on] !== undefined) {
    assert.equal(end - on, 120);
    return [[on, pitch, on + 29], [on + 30, upper[on], on + 59], [on + 60, pitch, end - 1]];
  }
  return [[on, pitch, end - 1]];
}

const studioCases = [
  { bwv: 607, measures: 19, tempo: 110, voices: ["1", "2", "5", "6", "9"], counts: [35, 89, 327, 24, 87] },
  { bwv: 608, measures: 37, tempo: 164, voices: ["1", "2", "5", "9", "10"], counts: [95, 266, 267, 65, 4] },
  { bwv: 611, measures: 15, tempo: 32, voices: ["1", "2", "4", "5", "9", "10"], counts: [190, 58, 1, 173, 110, 7] },
  { bwv: 612, measures: 16, tempo: 73.5, voices: ["1", "2", "5", "9"], counts: [42, 243, 159, 105] },
] as const;

for (const item of studioCases) {
  test(`BWV ${item.bwv}: Studio 4.7.8 routed organ export matches every BGA-audited interval by voice`, () => {
    const m = movements.find((x) => x.id === `bwv${item.bwv}-chorale`);
    assert.ok(m && isTier1Movement(m));
    const written = readMovementScore(m);
    const decoded = decodeScoreIR(encodeScoreIR(written));
    assert.deepEqual(decoded, written);
    assert.equal(decoded.measures.length, item.measures);
    assert.deepEqual(decoded.tempoChanges, [{ tick: 0, beatsPerMinute: item.tempo }]);

    const raw = readCorpusFile(m.referenceMidi);
    const comparison = compareSourceAttacks(decoded, raw);
    assert.equal(sharedAttackCountDifferences(comparison).size, 0);
    const { header, tracks } = parseMidi(raw);
    assert.deepEqual(header, { format: 1, numTracks: item.voices.length, ticksPerBeat: 480 });
    const projected = projectWrittenMidiHolds(comparison.performedScore, 480);

    for (const [trackIndex, voice] of item.voices.entries()) {
      const voiceNotes = projected.filter((n) => n.voice === voice);
      assert.equal(voiceNotes.length, item.counts[trackIndex]);
      const expected = voiceNotes.flatMap(({ interval }): MidiHold[] =>
        item.bwv === 611 && voice === "1" ? bwv611MordentIntervals(interval) : [[interval[0], interval[1], interval[2] - 1]],
      ).sort(orderMidiHolds);
      const single = Uint8Array.from(writeMidi({ header: { ...header, numTracks: 1 }, tracks: [tracks[trackIndex]] }));
      const { reference } = compareSourceAttacks(decoded, single);
      assert.deepEqual(readStrictMidiHolds(reference), expected);
    }

    const performance = performanceForMovement(decoded, m);
    assert.deepEqual(new Set(performance.voices?.map((v) => `${v.partId}:${v.staff}:${v.role}`)),
      new Set(["P1:1:manual", "P1:2:manual", "P1:3:pedal"]));
    if (item.bwv === 611) {
      const ornamented = performanceForMovement(decoded, m, { ornaments: true });
      assert.equal(ornamented.notes.length, performance.notes.length + 6);
    }
    assert.equal(sha256(canonicalJson(performance)), readPerformanceHashes()[m.id]);
  });
}
