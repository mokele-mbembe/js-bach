import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { orderMidiHolds, projectWrittenMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { midiPitch, type NoteEvent, type ScoreIR } from "../src/score-ir.js";
import { expandWrittenRepeats, planScoreVisits } from "../src/score-repeats.js";

const sections = [
  { id: "praeludium", start: 0, end: 40800, written: 622, attacks: 666, second: [2] },
  { id: "allemande", start: 40800, end: 186720, written: 1718, attacks: 1762, second: [2] },
  { id: "courante", start: 186720, end: 359520, written: 1666, attacks: 1732, second: [5] },
  { id: "sarabande", start: 359520, end: 440160, written: 1026, attacks: 1368, second: [1, 6] },
  { id: "menuet", start: 440160, end: 650400, written: 1287, attacks: 1291, second: [5] },
  { id: "gigue", start: 650400, end: 834720, written: 1132, attacks: 1140, second: [] },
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

// B-flat major, with E-natural for the second figure in I m. 9 and
// A-flat for the ornaments in II m. 16 and IV m. 17.
function neighbour(id: string, bar: string, note: NoteEvent, above: boolean) {
  const naturalE = id === "praeludium" && bar === "9" && note.offsetTicks === 120;
  const flatA = (id === "allemande" && bar === "16") || (id === "sarabande" && bar === "17");
  const scale = [0, 2, naturalE ? 4 : 3, 5, 7, flatA ? 8 : 9, 10];
  const degree = "CDEFGAB".indexOf(note.pitch.step) + (above ? 1 : -1);
  return 12 * (note.pitch.octave + 1 + Math.floor(degree / 7)) + scale[(degree + 7) % 7];
}

function realization(id: string, bar: string, note: NoteEvent, grace: NoteEvent | undefined,
  span: number, [on, pitch, off]: MidiHold): MidiHold[] {
  // The source schedules five of the six fermata notes by hand in
  // thousandths of a whole note, including the simultaneous D5 and F5.
  if (id === "praeludium" && bar === "21") {
    const delay = new Map([[34, 0], [46, 10], [70, 20], [74, 30], [77, 30], [82, 40]]).get(pitch);
    assert.ok(delay !== undefined && span === 1920);
    const tick = on + Math.floor(span * delay / 1000);
    return [[tick, pitch, tick + span - 1]];
  }
  // The two Menuet II eighth graces take time from the following chord.
  // In m. 8 a single D5 delays both the A4 and the C5.
  if (grace) {
    assert.ok(id === "menuet" && grace.grace?.type === "eighth");
    const share = Math.floor(240 * 1000 / span);
    const attack = on + Math.floor(share * span / 1000);
    const gate = Math.floor((1000 - share) * span / 1000);
    const intervals: MidiHold[] = [[attack, pitch, attack + gate - 1]];
    if (!note.chord) intervals.unshift([on, midiPitch(grace.pitch), attack - 1]);
    return intervals;
  }
  const sign = note.notations.find(n => n.kind === "mordent" || n.kind === "inverted-mordent");
  if (!sign) return [[on, pitch, off - 1]];
  // Studio quantizes ornament onset and duration separately to thousandths
  // of the first written note, including when a trill spans a chain of ties.
  const quantize = (x: number) => Math.floor(Math.floor(x * 1000 / span) * span / 1000);
  const upper = neighbour(id, bar, note, true);
  const lower = neighbour(id, bar, note, false);
  const inverted = sign.kind === "inverted-mordent";
  const long = sign.attributes.long === "yes";
  const { approach } = sign.attributes;
  const length = off - on;
  const count = approach ? length / 30 : long ? 4 : 3;
  const unit = Math.min(id === "sarabande" ? 30 : 60, Math.floor(length / count));
  // IV mm. 21–23, 25 and 26 start below the principal. In m. 24 the
  // upper note lasts three subdivisions before the alternation begins.
  const initial = approach === "above" ? 3 : 1;
  if (approach) {
    assert.equal(id, "sarabande");
    assert.ok(["21", "24", "25", "26"].includes(bar));
    assert.ok(Number.isInteger(count));
  }
  const result: MidiHold[] = [];
  for (let i = 0; i < count;) {
    const step = i === 0 ? initial : 1;
    let key = pitch;
    if (long && i === 0) key = approach === "below" ? lower : upper;
    else if (i % 2 === (long ? 0 : 1)) key = inverted ? upper : lower;
    const tick = on + quantize(i * unit);
    const duration = i + step === count ? length - i * unit : step * unit;
    result.push([tick, key, tick + quantize(duration) - 1]);
    i += step;
  }
  return result;
}

function project(score: ScoreIR, { id, second, written, start, end }: typeof sections[number]) {
  const performed = expandWrittenRepeats(score);
  const visits = planScoreVisits(score.measures);
  const ticks = (x: number) => x * 480 / score.ticksPerQuarter;
  const last = performed.measures.at(-1)!;
  // The spacer in the MIDI project must never extend the playable score.
  const spacer = id === "praeludium" ? 480 : 0;
  assert.equal(ticks(last.startTick + last.durationTicks) + spacer, end - start);
  const principals = projectWrittenMidiHolds(performed, 480);
  const intervals = new Map(principals.map(({ interval, voice }) => [`${voice}:${interval[0]}:${interval[1]}`, interval]));
  assert.equal(principals.length, written);
  assert.equal(intervals.size, written);

  const tracks: MidiHold[][] = [[], [], [], []];
  for (const [i, measure] of performed.measures.entries()) {
    // Use the written slot so the returning Menuet I regains its original routing.
    const routed = id === "menuet" && visits[i].measureIndex >= 40 ? [2, 6, 7] : second;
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
      tracks[track].push(...realization(id, measure.number, note, grace, ticks(note.durationTicks), interval));
    }
  }
  assert.equal(intervals.size, 0);
  return tracks.map(track => track.sort(orderMidiHolds));
}

for (const section of sections) {
  const { id, attacks, start, end } = section;
  test(`BWV 825 ${id} matches all four Studio tracks through every repeat, attack and release`, () => {
    const movement = movements.find(m => m.id === "bwv825-" + id);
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
