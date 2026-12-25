import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { compareSourceAttacks } from "../scripts/source-attacks.js";
import { projectWrittenMidiHolds, orderMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { canonicalJson, readPerformanceHashes, sha256 } from "../scripts/corpus-baseline.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { planScoreVisits } from "../src/score-navigation.js";

function trackIntervals(data: Uint8Array, trackIndex: number): MidiHold[] {
  const track = parseMidi(data).tracks[trackIndex];
  let tick = 0;
  const pending = new Map<string, number[]>();
  const notes: MidiHold[] = [];
  for (const e of track) {
    tick += e.deltaTime;
    if (e.type !== "noteOn" && e.type !== "noteOff") continue;
    const key = `${e.channel}:${e.noteNumber}`;
    const q = pending.get(key) ?? [];
    if (e.type === "noteOn" && e.velocity > 0) {
      q.push(tick);
      pending.set(key, q);
    } else {
      assert.ok(q.length, "unpaired release");
      notes.push([q.shift()!, e.noteNumber, tick]);
    }
  }
  assert.ok([...pending.values()].every(q => q.length === 0), "unpaired attack");
  return notes.sort(orderMidiHolds);
}

test("BWV 610 preserves the first six bars' repeat, seven alto manual switches and all 671 four-voice note intervals", () => {
  const m = movements.find(({ id }) => id === "bwv610-chorale");
  assert.ok(m && isTier1Movement(m));
  const score = readMovementScore(m);
  assert.equal(score.measures.length, 13);
  const visits = planScoreVisits(score.measures).map(({ measureIndex }) => measureIndex + 1);
  assert.deepEqual(visits, [1,2,3,4,5,6,1,2,3,4,5,6,7,8,9,10,11,12,13]);
  const compact = decodeScoreIR(encodeScoreIR(score));
  assert.deepEqual(compact, score);
  const midi = readCorpusFile(m.referenceMidi);
  const comparison = compareSourceAttacks(score, midi);
  assert.equal(comparison.attacks.length, 658);
  assert.equal([...comparison.scoreAttackCounts.values()].reduce((x,y) => x+y, 0), 671);
  assert.deepEqual(comparison.scoreAttackCounts, comparison.reference.attackCounts);

  const holds = projectWrittenMidiHolds(comparison.comparisonScore, 384);
  for (const [voiceIndex, expectedCount] of [[1, 57], [2, 215], [3, 213], [4, 186]] as const) {
    const writtenVoice = holds.filter(h => h.voice === String(voiceIndex)).map(h => h.interval).sort(orderMidiHolds);
    assert.equal(writtenVoice.length, expectedCount);
    assert.deepEqual(writtenVoice, trackIntervals(midi, voiceIndex));
  }

  const performance = performanceForMovement(compact, m);
  assert.equal(performance.notes.length, 671);
  assert.deepEqual(performance.voices?.map(v => v.name), [
    "Manual 1 · voice 1",
    "Manual 1 · voice 2",
    "Manual 2 · voice 3",
    "Manual 2 · voice 2",
    "Pedal 3 · voice 4",
  ]);
  assert.deepEqual(["1","2","3","4"].map(v => performance.notes.filter(n => n.voice === v).length), [57, 215, 213, 186]);
  assert.ok(performance.notes.some(n => n.voice === "2" && n.staff === 1));
  assert.ok(performance.notes.some(n => n.voice === "2" && n.staff === 2));
  assert.equal(sha256(canonicalJson(performance)), readPerformanceHashes()[m.id]);
});
