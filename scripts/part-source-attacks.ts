import assert from "node:assert/strict";
import { parseMidi, writeMidi } from "midi-file";
import type { ScoreIR } from "../src/score-ir.js";
import { compareSourceAttacks, verifyCollapsedMidiUnisons, type MidiReferenceTiming } from "./source-attacks.js";

export interface PartMidiBaseline {
  partId: string;
  track: number;
  attacks: number;
}

/** Compare physical source tracks before pooling concurrent pitches from different parts. */
export function verifyPartMidiAttacks(score: ScoreIR, bytes: Uint8Array, timing: MidiReferenceTiming,
  baselines: readonly PartMidiBaseline[]): void {
  assert.ok(score.parts, "Per-track MIDI verification requires a multipart score");
  assert.deepEqual(baselines.map(({ partId }) => partId), score.parts.map(({ id }) => id),
    "MIDI track baselines must cover the physical score parts in order");
  const { header, tracks } = parseMidi(bytes);
  assert.notEqual(header.format, 2, "Per-track MIDI verification requires a shared timeline");
  const trackIndices = new Set(baselines.map(({ track }) => track));
  assert.equal(trackIndices.size, baselines.length, "A physical MIDI track must be assigned once");
  const [start, end] = timing.tickRange ?? [0, Infinity];
  for (const [index, events] of tracks.entries()) {
    if (trackIndices.has(index)) continue;
    let tick = 0;
    assert.ok(!events.some((event) => {
      tick += event.deltaTime;
      return start <= tick && tick < end && (event.type === "noteOn" || event.type === "noteOff");
    }), `Unassigned sounding MIDI track ${index}`);
  }

  for (const { partId, track, attacks } of baselines) {
    const label = `${partId} vs MIDI track ${track}`;
    assert.ok(tracks[track], `Missing ${label}`);
    const scopedScore = { ...score, measures: score.measures.map((measure) => ({
      ...measure, events: measure.events.filter((event) => event.kind === "note" && event.partId === partId),
    })) };
    const scopedMidi = Uint8Array.from(writeMidi({ header: { ...header, numTracks: 1 }, tracks: [tracks[track]] }));
    const comparison = compareSourceAttacks(scopedScore, scopedMidi, timing);
    assert.equal([...comparison.scoreAttackCounts.values()].reduce((total, count) => total + count, 0), attacks, label);
    assert.deepEqual(comparison.scoreOnly, [], `Missing written attacks in ${label}`);
    assert.deepEqual(comparison.midiOnly, [], `Extra MIDI attacks in ${label}`);
    verifyCollapsedMidiUnisons(comparison, []);
    assert.deepEqual(comparison.reference.redundantNoteOffs, [], `Redundant releases in ${label}`);
  }
}
