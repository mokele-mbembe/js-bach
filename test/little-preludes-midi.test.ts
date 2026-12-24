import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMidi, writeMidi } from "midi-file";
import { conversionFiles, isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { compareSourceAttacks, sharedAttackCountDifferences } from "../scripts/source-attacks.js";
import { orderMidiHolds, projectWrittenMidiHolds, readStrictMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { midiPitch, type MeasureIR, type NoteEvent } from "../src/score-ir.js";

// Studio stores offsets and lengths separately in thousandths of the principal's
// duration. The rounding shifts some events on 720- and 960-tick notes.
function mordent([start, pitch, end]: MidiHold, lower: number): MidiHold[] {
  const duration = end - start;
  const quantize = (ticks: number) => Math.floor(Math.floor(ticks * 1000 / duration) * duration / 1000);
  return [pitch, lower, pitch].map((key, i) => {
    const on = start + quantize(60 * i);
    return [on, key, on + quantize(i === 2 ? duration - 120 : 60) - 1];
  });
}

function studioHolds(bwv: number, measure: MeasureIR, offset: number, voice: string, interval: MidiHold): MidiHold[] {
  const [on, pitch, end] = interval;
  // Both tones of the BWV 933 dyads in mm. 1 and 9 play the figure.
  const group = measure.events.filter((n): n is NoteEvent =>
    n.kind === "note" && n.voice === voice && n.offsetTicks === offset);
  const principal = group.find(n => !n.grace && midiPitch(n.pitch) === pitch);
  assert.ok(principal);
  const graces = group.filter(n => n.grace).map(n => midiPitch(n.pitch));
  const mark = principal.notations.find(n => n.source === "ornaments" && n.kind !== "accidental-mark");
  if (bwv === 933 && measure.number === "4" && offset === 8 && voice !== "5") {
    // The two simultaneous graces are folded into a turn and an upper mordent.
    // Studio leaves the last 60 ticks of this beat silent on both voices.
    assert.equal(end - on, 480);
    if (voice === "1") {
      assert.deepEqual([pitch, graces, mark?.kind], [62, [64], "turn"]);
      return [[on, 64, on + 59], [on + 60, 62, on + 119], [on + 120, 60, on + 179], [on + 180, 62, end - 61]];
    }
    assert.deepEqual([voice, pitch, graces, mark?.kind], ["2", 59, [60], "inverted-mordent"]);
    return [[on, 59, on + 59], [on + 60, 60, on + 119], [on + 120, 59, end - 61]];
  }
  if (graces.length) {
    assert.equal(graces.length, 1);
    assert.equal(mark, undefined);
    assert.equal(end - on, 240);
    return [[on, graces[0], on + 119], [on + 120, pitch, end - 1]];
  }
  if (!mark) return [[on, pitch, end - 1]];
  assert.equal(mark.kind, "mordent");
  // In BWV 933 m. 9 the first G4 takes F natural, the second takes F sharp.
  if (bwv === 933 && (pitch === 60 || pitch === 65 || (pitch === 67 && offset === 8))) return mordent(interval, pitch - 1);
  return mordent(interval, pitch - 2);
}

function bars(first: number, last: number) {
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

test("BWV 938 corrects only the B sharp principal and its return in bar 3 on each pass", () => {
  const movement = movements.find(m => m.id === "bwv938-prelude");
  assert.ok(movement && isTier1Movement(movement) && movement.score.conversion);
  const original = conversionFiles(movement.score.url, movement.score.conversion)
    .find(f => f.file === "original-5737553.mid");
  assert.ok(original);
  const before = readCorpusFile(original);
  const after = readCorpusFile(movement.referenceMidi);
  assert.equal(after.length, before.length);
  const changes = [...after].flatMap((byte, i) => byte === before[i] ? [] : [[i, before[i], byte]]);
  assert.deepEqual(changes, [3144, 3147, 3156, 3159, 3764, 3767, 3776, 3779].map(i => [i, 60, 59]));

  // Only the four B3 on/off pairs change. The intervening A3s and all
  // timing, velocities, upper-track and non-note events are untouched.
  const oldMidi = parseMidi(before);
  const newMidi = parseMidi(after);
  let tick = 0;
  const ticks: number[] = [];
  oldMidi.tracks[1].forEach((event, i) => {
    tick += event.deltaTime;
    const edited = newMidi.tracks[1][i];
    if ((event.type === "noteOn" || event.type === "noteOff") && edited.type === event.type &&
        event.noteNumber !== edited.noteNumber) {
      assert.deepEqual([event.noteNumber, edited.noteNumber], [60, 59]);
      ticks.push(tick);
      event.noteNumber = edited.noteNumber;
    }
  });
  assert.deepEqual(ticks, [1440, 1499, 1560, 1679, 15_840, 15_899, 15_960, 16_079]);
  assert.deepEqual(newMidi, oldMidi);
});

for (const { bwv, fifths, beats, beatType, tempo, visits, principalCounts, midiCounts, trackEnds } of [
  { bwv: 933, fifths: 0, beats: 4, beatType: 4, tempo: 80,
    visits: [...bars(1, 8), ...bars(1, 8), ...bars(9, 16), ...bars(9, 16)],
    principalCounts: [410, 310], midiCounts: [466, 310], trackEnds: [60_960, 61_440] },
  { bwv: 934, fifths: -3, beats: 3, beatType: 4, tempo: 180,
    visits: [...bars(1, 20), ...bars(1, 20), ...bars(21, 40), ...bars(21, 40)],
    principalCounts: [436, 260], midiCounts: [444, 260], trackEnds: [115_200, 115_200] },
  { bwv: 938, fifths: 1, beats: 3, beatType: 8, tempo: 80,
    visits: [...bars(1, 20), ...bars(1, 19), 21, ...bars(22, 49), ...bars(22, 48), 50],
    principalCounts: [436, 402], midiCounts: [472, 418], trackEnds: [69_118, 69_120] },
]) {
  test(`BWV ${bwv} matches every Studio onset, pitch and release on both tracks through all repeats`, () => {
    const movement = movements.find(m => m.id === `bwv${bwv}-prelude`);
    assert.ok(movement && isTier1Movement(movement));
    const score = readMovementScore(movement);
    assert.equal(score.measures.length, visits.at(-1));
    assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: tempo }]);
    assert.deepEqual(score.measures[0].attributeChanges, [{
      offsetTicks: 0, staves: 2, keys: [{ fifths }], meters: [{ groups: [{ beats: [beats], beatType }] }],
      clefs: [{ staff: 1, sign: "G", line: 2 }, { staff: 2, sign: "F", line: 4 }],
    }]);
    assert.deepEqual(score.measures.at(-1)?.barlineFermatas?.map(f => f.mark.attributes.type), ["upright", "inverted"]);
    if (bwv === 938) {
      assert.deepEqual(score.measures.flatMap(m => (m.endings ?? []).filter(e => e.type === "start")
        .map(e => [m.number, e.passes])), [["20", [1]], ["21", [2]], ["49", [1]], ["50", [2]]]);
    }
    const midi = readCorpusFile(movement.referenceMidi);
    const { header, tracks } = parseMidi(midi);
    assert.deepEqual(header, { format: 1, numTracks: 2, ticksPerBeat: 480 });
    const comparison = compareSourceAttacks(score, midi, movement.referenceMidi);
    const { performedScore } = comparison;
    assert.deepEqual(performedScore.measures.map(m => Number(m.number)), visits);
    assert.equal(sharedAttackCountDifferences(comparison).size, 0);
    const written = projectWrittenMidiHolds(performedScore, 480);
    const played = performanceForMovement(score, movement);
    const decorated = performanceForMovement(score, movement, { ornaments: true });
    assert.equal(decorated.durationSeconds, played.durationSeconds);
    assert.equal(played.notes.length, principalCounts[0] + principalCounts[1]);
    const barTicks = 480 * beats * 4 / beatType;
    assert.equal(comparison.reference.end, visits.length * barTicks);
    for (const [track, events] of tracks.entries()) {
      const channel = track === 0 ? "upper" : "lower";
      const voices = track === 0 ? ["1", "2", "3"] : ["5"];
      const principals = written.filter(n => voices.includes(n.voice));
      assert.equal(principals.length, principalCounts[track]);
      assert.deepEqual(played.notes.filter(n => n.voiceId === channel), played.notes.filter(n => voices.includes(n.voice)));
      // The optional interpretation has its own timing. Every pitch on the
      // two mixer channels should follow the original track's attack order.
      assert.deepEqual(decorated.notes.filter(n => n.voiceId === channel).map(n => n.midiPitch),
        events.flatMap(e => e.type === "noteOn" && e.velocity > 0 ? [e.noteNumber] : []));
      const expected = principals.flatMap(({ interval, voice }) => {
        const measure = performedScore.measures[Math.floor(interval[0] / barTicks)];
        const offset = interval[0] * score.ticksPerQuarter / 480 - measure.startTick;
        return studioHolds(bwv, measure, offset, voice, interval);
      });
      assert.equal(expected.length, midiCounts[track]);
      // Studio assigns both physical tracks to port 0, channel 1.
      const single = writeMidi({ header: { ...header, numTracks: 1 }, tracks: [events] });
      const { reference } = compareSourceAttacks(score, Uint8Array.from(single));
      assert.deepEqual(new Set(reference.attackStreams.values()), new Set(["0:0:1"]));
      assert.equal(reference.end, trackEnds[track]);
      assert.deepEqual(readStrictMidiHolds(reference), expected.sort(orderMidiHolds));
    }
  });
}
