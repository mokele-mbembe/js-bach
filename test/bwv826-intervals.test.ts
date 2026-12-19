import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { orderMidiHolds, projectWrittenMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { midiPitch, type NoteEvent, type ScoreIR } from "../src/score-ir.js";
import { expandWrittenRepeats, planScoreVisits } from "../src/score-repeats.js";

const sections = [
  { id: "sinfonia", start: 0, end: 144960, written: 1933, attacks: 1958, second: [2, 6] },
  { id: "allemande", start: 144960, end: 268080, written: 1694, attacks: 1716, second: [2, 6] },
  { id: "courante", start: 268080, end: 406320, written: 1046, attacks: 1108, second: [2, 6] },
  { id: "sarabande", start: 406320, end: 475440, written: 852, attacks: 856, second: [2] },
  { id: "rondeau", start: 475440, end: 556080, written: 781, attacks: 784, second: [] },
  { id: "capriccio", start: 556080, end: 740400, written: 2378, attacks: 2384, second: [1, 6] },
];

// Check each physical hand separately, then check both hands sharing a channel.
function nativeTracks(bytes: Uint8Array, start: number, end: number) {
  const { header, tracks } = parseMidi(bytes);
  assert.deepEqual(header, { format: 1, numTracks: 4, ticksPerBeat: 480 });
  const intervals = tracks.map((track, index) => {
    const held = new Map<number, number>();
    const result: MidiHold[] = [];
    let tick = 0;
    for (const e of track) {
      tick += e.deltaTime;
      if (e.type === "portPrefix") assert.equal(e.port, 0);
      if (e.type !== "noteOn" && e.type !== "noteOff") continue;
      assert.equal(e.channel, Math.floor(index / 2));
      const pitch = e.noteNumber;
      if (e.type === "noteOn" && e.velocity) {
        assert.ok(!held.has(pitch), `Overlapping pitch ${pitch} on track ${index} at ${tick}`);
        held.set(pitch, tick);
      } else {
        const on = held.get(pitch);
        assert.ok(on !== undefined && on < tick, `Invalid release of ${pitch} on track ${index} at ${tick}`);
        held.delete(pitch);
        if (tick < start || on >= end) continue;
        assert.ok(on >= start && tick < end, "A sounding note crosses a movement boundary");
        result.push([on - start, pitch, tick - start]);
      }
    }
    assert.equal(held.size, 0);
    return result.sort(orderMidiHolds);
  });
  for (const first of [0, 2]) {
    const releases = new Map<number, number>();
    const channel = intervals[first].concat(intervals[first + 1]).sort(orderMidiHolds);
    for (const [on, pitch, off] of channel) {
      assert.ok((releases.get(pitch) ?? -1) < on, `Channel collision at ${on}, pitch ${pitch}`);
      releases.set(pitch, off);
    }
  }
  return intervals;
}

// All the auxiliary pitches here follow the C minor key signature.
function neighbour(note: NoteEvent, above: boolean) {
  const degree = "CDEFGAB".indexOf(note.pitch.step) + (above ? 1 : -1);
  const scale = [0, 2, 3, 5, 7, 8, 10];
  return 12 * (note.pitch.octave + 1 + Math.floor(degree / 7)) + scale[(degree + 7) % 7];
}

function realization(id: string, bar: string, note: NoteEvent, grace: NoteEvent | undefined,
  offset: number, span: number, [on, pitch, off]: MidiHold): MidiHold[] {
  // The two rolled chords use explicit per-note offsets and gates in
  // thousandths. The top note in III m. 7 carries into a tied sixteenth.
  const rolled = id === "allemande" && bar === "32" && offset === 240 ?
    [[67, 0, 1000], [72, 100, 900], [75, 200, 800], [79, 300, 700]] :
    id === "courante" && bar === "7" && offset === 0 ?
      [[70, 0, 1000], [75, 101, 899], [79, 200, 797], [82, 300, 700]] : [];
  if (rolled.length && Number(note.voice) < 5) {
    const entry = rolled.find(([key]) => key === pitch);
    assert.ok(entry);
    const attack = on + Math.floor(span * entry[1] / 1000);
    const gate = Math.floor(span * entry[2] / 1000);
    return [[attack, pitch, attack + gate + (off - on - span) - 1]];
  }

  if (grace) {
    assert.ok(id === "rondeau" && bar === "85" && grace.grace?.type === "16th");
    assert.equal(midiPitch(grace.pitch), 74);
    assert.equal(pitch, 72);
    const share = Math.floor(120 * 1000 / span);
    const attack = on + Math.floor(share * span / 1000);
    const gate = Math.floor((1000 - share) * span / 1000);
    return [[on, 74, attack - 1], [attack, pitch, attack + gate + (off - on - span) - 1]];
  }

  // The wavy line continues over the tied F3 in Sinfonia m. 5.
  if (note.notations.some(n => n.kind === "trill-mark")) {
    assert.ok(id === "sinfonia" && bar === "5" && pitch === 53 && off - on === 960);
    return Array.from({ length: 16 }, (_, i) => [on + i * 60, i % 2 ? 55 : 53, on + (i + 1) * 60 - 1]);
  }

  const sign = note.notations.find(n => n.kind === "mordent" || n.kind === "inverted-mordent");
  if (!sign) return [[on, pitch, off - 1]];
  // Studio rounds each onset and duration separately in thousandths of
  // the first written note, even where a tie extends the last principal.
  const quantize = (x: number) => Math.floor(Math.floor(x * 1000 / span) * span / 1000);
  const other = neighbour(note, sign.kind === "inverted-mordent");
  const sequence = sign.attributes.long === "yes" ? [neighbour(note, true), pitch, other, pitch] : [pitch, other, pitch];
  const unit = Math.min(60, Math.floor(span / sequence.length));
  return sequence.map((key, i) => {
    const attack = on + quantize(i * unit);
    const duration = i === sequence.length - 1 ? off - on - i * unit : unit;
    return [attack, key, attack + quantize(duration) - 1];
  });
}

function project(score: ScoreIR, { id, second, written, start, end }: typeof sections[number]) {
  const performed = expandWrittenRepeats(score);
  const visits = planScoreVisits(score.measures);
  const ticks = (x: number) => x * 480 / score.ticksPerQuarter;
  const last = performed.measures.at(-1)!;
  assert.equal(ticks(last.startTick + last.durationTicks), end - start);
  const principals = projectWrittenMidiHolds(performed, 480);
  const intervals = new Map(principals.map(({ interval, voice }) => [`${voice}:${interval[0]}:${interval[1]}`, interval]));
  assert.equal(principals.length, written);
  assert.equal(intervals.size, written);

  const tracks: MidiHold[][] = [[], [], [], []];
  for (const [i, measure] of performed.measures.entries()) {
    // In III mm. 13–14 separate the F4 lower auxiliary from the held
    // bass F4 and the sustained G4 from an inner G4.
    const routed = id === "courante" && [14, 15].includes(visits[i].measureIndex) ? [1, 2] : second;
    let grace: NoteEvent | undefined;
    for (const note of measure.events) {
      if (note.kind !== "note") continue;
      if (note.grace) {
        grace = note;
        continue;
      }
      if (grace && (grace.voice !== note.voice || grace.offsetTicks !== note.offsetTicks)) grace = undefined;
      if (note.tieStop) continue;
      const voice = Number(note.voice);
      const track = (routed.includes(voice) ? 2 : 0) + (voice >= 5 ? 1 : 0);
      const on = ticks(measure.startTick + note.offsetTicks);
      const key = `${voice}:${on}:${midiPitch(note.pitch)}`;
      const interval = intervals.get(key);
      assert.ok(interval, `Missing principal ${key}`);
      intervals.delete(key);
      // The mark in III mm. 11 and 23 belongs to the second note
      // of the tie. The first principal rings under the upper neighbour
      // until Studio reattacks the same pitch on the second subdivision.
      const continuation = note.tieStart && measure.events.find((e): e is NoteEvent =>
        e.kind === "note" && e.tieStop && e.voice === note.voice && midiPitch(e.pitch) === interval[1] &&
        e.offsetTicks === note.offsetTicks + note.durationTicks &&
        e.notations.some(n => n.kind === "inverted-mordent"));
      if (continuation) {
        assert.ok(id === "courante" && (measure.number === "11" || measure.number === "23"));
        const at = on + ticks(note.durationTicks);
        const turn = realization(id, measure.number, continuation, undefined, ticks(continuation.offsetTicks),
          ticks(continuation.durationTicks), [at, interval[1], interval[2]]);
        assert.equal(turn.length, 4);
        assert.equal(turn[1][1], interval[1]);
        tracks[track].push([on, interval[1], turn[1][0] - 1], ...turn);
      } else {
        tracks[track].push(...realization(id, measure.number, note, grace, ticks(note.offsetTicks), ticks(note.durationTicks), interval));
      }
    }
  }
  assert.equal(intervals.size, 0);
  return tracks.map(track => track.sort(orderMidiHolds));
}

for (const section of sections) {
  const { id, attacks, start, end } = section;
  test(`BWV 826 ${id} matches all four Studio tracks through every repeat, attack and release`, () => {
    const movement = movements.find(m => m.id === "bwv826-" + id);
    assert.ok(movement && isTier1Movement(movement));
    assert.deepEqual(movement.referenceMidi.tickRange, [start, end]);
    const native = nativeTracks(readCorpusFile(movement.referenceMidi), start, end);
    assert.equal(native.flat().length, attacks);
    const expected = project(readMovementScore(movement), section);
    for (const [index, track] of expected.entries()) {
      assert.deepEqual(native[index], track, `${id} physical track ${index}`);
    }
  });
}
