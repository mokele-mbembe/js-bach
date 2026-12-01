import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMidi, writeMidi } from "midi-file";
import { canonicalJson, readPerformanceHashes, sha256 } from "../scripts/corpus-baseline.js";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { compareSourceAttacks, describeMidiDifferences, reconcileShiftedMidiAttacks } from "../scripts/source-attacks.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { soloMusicalVoice } from "../src/playback-asset.js";
import { planScoreVisits } from "../src/score-navigation.js";
import type { SourceFeatureReport } from "../src/source-features.js";

const id = "bwv639-chorale";
const movement = movements.find((item) => item.id === id);
assert.ok(movement && isTier1Movement(movement), "BWV 639 must be a Tier 1 organ chorale");

const roles = [
  { partId: "P1", staff: 1, role: "manual" },
  { partId: "P1", staff: 2, role: "manual" },
  { partId: "P1", staff: 3, role: "pedal" },
];

test("BWV 639 preserves its original organ staves and alternate endings through the compact codec", () => {
  const work = works.find(({ workId }) => workId === "bwv639");
  assert.equal(work?.defaultMovementId, "chorale");
  assert.equal(movement.availability, "playable");
  assert.equal(movement.score.license, "CC0 1.0");
  assert.equal(movement.referenceMidi.license, "CC0 1.0");
  let inventory: SourceFeatureReport | undefined;
  const score = readMovementScore(movement, { onSourceFeatures: (report) => { inventory = report; } });
  assert.ok(inventory);
  assert.deepEqual(inventory.features.filter(({ disposition }) => disposition === "unreviewed"), []);
  const decoded = decodeScoreIR(encodeScoreIR(score));
  assert.deepEqual(decoded, score);
  assert.equal(decoded.partId, "P1");
  assert.equal(decoded.parts, undefined);
  assert.deepEqual(decoded.staffRoles, roles);
  assert.equal(decoded.measures.length, 16);
  assert.deepEqual(decoded.measures[4].endings, [{ type: "start", passes: [1] }, { type: "stop", passes: [1] }]);
  assert.equal(decoded.measures[4].repeatEnd, 2);
  assert.deepEqual(decoded.measures[5].endings, [{ type: "start", passes: [2] }, { type: "discontinue", passes: [2] }]);
  assert.deepEqual(planScoreVisits(decoded.measures).map(({ measureIndex, pass, startTick }) => [measureIndex + 1, pass, startTick]), [
    [1, 1, 0], [2, 1, 8], [3, 1, 40], [4, 1, 72], [5, 1, 104],
    [1, 2, 128], [2, 2, 136], [3, 2, 168], [4, 2, 200], [6, 1, 232],
    [7, 1, 264], [8, 1, 296], [9, 1, 328], [10, 1, 360], [11, 1, 392],
    [12, 1, 424], [13, 1, 456], [14, 1, 488], [15, 1, 520], [16, 1, 552],
  ]);

  const performance = performanceForMovement(decoded, movement);
  assert.equal(performance.notes.length, 527);
  assert.equal(sha256(canonicalJson(performance)), readPerformanceHashes()[id]);
  assert.deepEqual(performance.voices, [
    { ...roles[0], scoreVoice: "1", id: "P1:1:1", name: "Manual 1 · voice 1" },
    { ...roles[1], scoreVoice: "5", id: "P1:2:5", name: "Manual 2 · voice 5" },
    { ...roles[2], scoreVoice: "9", id: "P1:3:9", name: "Pedal 3 · voice 9" },
  ]);
  for (const [index, voice] of performance.voices!.entries()) {
    const solo = soloMusicalVoice(performance, voice.id, "movement");
    assert.equal(solo.durationSeconds, performance.durationSeconds);
    assert.equal(solo.notes.length, [97, 287, 143][index]);
    assert.ok(solo.notes.every((note) => note.staff === voice.staff && note.partId === voice.partId && note.voice === voice.scoreVoice));
  }
});

test("BWV 639's two manual staves and pedal match their own reference MIDI tracks and attack multiplicities", () => {
  const written = readMovementScore(movement);
  const sourceMidi = readCorpusFile(movement.referenceMidi);
  const comparison = compareSourceAttacks(written, sourceMidi, movement.referenceMidi);
  const { performedScore, scoreAttackCounts, reference } = comparison;
  assert.equal(reference.end, 34560);
  assert.equal(reference.ticksPerQuarter, 480);
  assert.equal(reference.redundantNoteOffs.length, 0);
  assert.deepEqual([...scoreAttackCounts.values()].filter((count) => count !== 1), []);
  assert.deepEqual([...reference.attackCounts.values()].filter((count) => count !== 1), []);

  const { header, tracks } = parseMidi(sourceMidi);
  assert.equal(tracks.length, roles.length);
  for (const [index, track] of tracks.entries()) {
    const staff = { ...performedScore, measures: performedScore.measures.map((measure) => ({
      ...measure, events: measure.events.filter((event) => event.staff === roles[index].staff),
    })) };
    const midi = Uint8Array.from(writeMidi({ header: { ...header, format: 0, numTracks: 1 }, tracks: [track] }));
    const perStaff = compareSourceAttacks(staff, midi);
    const shifted = index === 0 ? movement.expected.shiftedMidiAttacks : [];
    const { remainingScoreOnly, remainingMidiOnly } = reconcileShiftedMidiAttacks(perStaff, shifted);
    assert.equal(perStaff.attacks.length, [97, 287, 143][index]);
    assert.equal(perStaff.reference.attacks.size, [151, 287, 143][index]);
    assert.equal(remainingScoreOnly.size, 0);
    const { graceNotes, differences } = describeMidiDifferences(staff, perStaff.toMidiTick, [...remainingMidiOnly.values()]);
    const ornaments = differences.filter(({ ornaments }) => ornaments.length > 0);
    const other = differences.filter(({ ornaments }) => ornaments.length === 0);
    assert.equal(ornaments.length, index === 0 ? 52 : 0);
    assert.deepEqual(other.map(({ attack }) => attack), index === 0 ? movement.expected.midiOnlyAttacks : []);
    assert.equal(graceNotes.length, index === 0 ? 2 : 0);
    assert.ok(other.every(({ onBeatGrace }) => onBeatGrace));
  }
});
