import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore } from "../scripts/corpus.js";

test("BWV 1043 Vivace matches the original Mutopia MIDI in all six orchestral parts", () => {
  const movement = movements.find(({ id }) => id === "bwv1043-vivace");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const midi = parseMidi(readCorpusFile(movement.referenceMidi));
  const [control, ...tracks] = midi.tracks;
  assert.equal(midi.header.ticksPerBeat, 384);
  assert.equal(tracks.length, 6);
  const tempo = control.filter((event) => event.type === "setTempo");
  assert.equal(tempo.length, 1);
  assert.equal(tempo[0].deltaTime, 0);
  const secondsPerBeat = tempo[0].microsecondsPerBeat / 1_000_000;
  assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 60 / secondsPerBeat }]);
  assert.equal(score.measures.length, 88);
  assert.ok(score.measures.every(({ durationTicks }) => durationTicks === 4 * score.ticksPerQuarter));
  const performance = performanceForMovement(score, movement);
  assert.equal(performance.durationSeconds, 211.2);
  function midiTick(seconds: number) {
    const raw = seconds * 384 / secondsPerBeat;
    const tick = Math.round(raw);
    assert.ok(Math.abs(raw - tick) < 1e-8, "Playback event must lie on the reference MIDI grid");
    return tick;
  }

  const parts = [
    ["P1", "Solo Violin I", 860],
    ["P2", "Solo Violin II", 850],
    ["P3", "Violin I", 384],
    ["P4", "Violin II", 439],
    ["P5", "Viola", 401],
    ["P6", "Continuo", 557],
  ] as const;
  assert.deepEqual(score.parts?.map(({ id, name }) => [id, name]), parts.map(([id, name]) => [id, name]));
  for (const [index, [id, name, count]] of parts.entries()) {
    let tick = 0;
    const active = new Map<number, number>();
    const midiNotes: [number, number, number][] = [];
    for (const event of tracks[index]) {
      tick += event.deltaTime;
      if (event.type !== "noteOn" && event.type !== "noteOff") continue;
      const { noteNumber } = event;
      if (event.type === "noteOn" && event.velocity > 0) {
        assert.ok(!active.has(noteNumber), `Overlapping MIDI note in ${name}`);
        active.set(noteNumber, tick);
      } else {
        const start = active.get(noteNumber);
        assert.ok(start !== undefined, `Unmatched MIDI release in ${name}`);
        midiNotes.push([start, noteNumber, tick]);
        active.delete(noteNumber);
      }
    }
    assert.equal(active.size, 0, name);
    assert.equal(midiNotes.length, count, name);
    const compareNotes = ([aTick, aPitch]: number[], [bTick, bPitch]: number[]) => aTick - bTick || aPitch - bPitch;
    const scoreNotes = performance.notes.filter(({ partId }) => partId === id).map(({ startSeconds, midiPitch, endSeconds }) =>
      [midiTick(startSeconds), midiPitch, midiTick(endSeconds)]);
    assert.deepEqual(scoreNotes.sort(compareNotes), midiNotes.sort(compareNotes), name);
  }
});
