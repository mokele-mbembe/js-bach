import assert from "node:assert/strict";
import { test } from "node:test";
import { DOMParser, type Element } from "@xmldom/xmldom";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { orderMidiHolds, projectWrittenMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { readMxlMusicXml } from "../src/import-mxl.js";
import { midiPitch, type NoteEvent, type ScoreIR } from "../src/score-ir.js";
import { expandWrittenRepeats, planScoreVisits } from "../src/score-repeats.js";

const sections = [
  { id: "fantaisie", start: 0, end: 86400, written: 1062, attacks: 1074 },
  { id: "allemande", start: 86400, end: 147840, written: 1152, attacks: 1214 },
  { id: "courante", start: 147840, end: 309120, written: 1852, attacks: 1888 },
  { id: "sarabande", start: 309120, end: 389760, written: 1130, attacks: 1206 },
  { id: "burlesca", start: 389760, end: 504960, written: 1195, attacks: 1243 },
  { id: "scherzo", start: 504960, end: 566400, written: 764, attacks: 776 },
  { id: "gigue", start: 566400, end: 855360, written: 1986, attacks: 1994 },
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

// Studio's piano sustains through slurs on the same staff, even when
// another voice carries the slur. The last attack returns to the ordinary gate.
function slurRanges(score: ScoreIR) {
  const open = new Map<string, { start: number; staff: number }>();
  const ranges: { start: number; end: number; staff: number }[] = [];
  for (const bar of score.measures) {
    for (const note of bar.events) {
      for (const mark of note.notations) {
        if (mark.kind !== "slur") continue;
        const tick = bar.startTick + note.offsetTicks;
        const { type, number } = mark.attributes;
        if (type === "start") {
          assert.ok(!open.has(number));
          open.set(number, { start: tick, staff: note.staff });
        } else if (type === "stop") {
          const begin = open.get(number);
          assert.ok(begin && begin.start < tick);
          ranges.push({ ...begin, end: tick });
          open.delete(number);
        }
      }
    }
  }
  assert.equal(open.size, 0);
  return ranges;
}

// The IR retains the articulations group. Read the individual gate
// marks from MusicXML. A mark on the chord head applies to all its pitches.
function gatePercent(head: Element, slurred: boolean) {
  const marks = head.getElementsByTagName("articulations")[0];
  const has = (tag: string) => marks?.getElementsByTagName(tag).length;
  return has("staccatissimo") ? 33 : has("staccato") ? 50 : has("strong-accent") ? 67 : slurred ? 100 : 95;
}

function realization(id: string, bar: string, note: NoteEvent, gate: number,
  span: number, sustain: number, [on, pitch, off]: MidiHold): MidiHold[] {
  const sign = note.notations.find(n => n.kind === "mordent" || n.kind === "inverted-mordent");
  if (!sign) return [[on, pitch, on + Math.floor(span * gate / 100) + sustain - 1]];

  // Studio quantizes ornament lengths and gates to thousandths of the
  // first written segment before rounding down a second time to MIDI ticks.
  const duration = (n: number) => Math.floor(Math.floor(n * gate / 100) * span / 1000);

  // A minor, with G sharp in II mm. 2 and 9 and C sharp in VI m. 18.
  const degree = "CDEFGAB".indexOf(note.pitch.step) + (sign.kind === "mordent" ? -1 : 1);
  const scale = [0, 2, 4, 5, 7, 9, 11];
  const raised = (id === "allemande" && (bar === "2" || bar === "9")) || (id === "scherzo" && bar === "18");
  const neighbour = 12 * (note.pitch.octave + 1 + Math.floor(degree / 7)) + scale[(degree + 7) % 7] + Number(raised);
  // The lower approach in II m. 6 uses F sharp, G, A, G, F sharp, G.
  const approach = sign.attributes.approach === "below";
  if (approach) assert.ok(id === "allemande" && bar === "6" && pitch === 79);
  const sequence = approach ? [pitch - 1, pitch, pitch + 2, pitch, pitch - 1, pitch] :
    sign.attributes.long === "yes" ? [neighbour, pitch, neighbour, pitch] : [pitch, neighbour, pitch];
  const unit = Math.min(id === "allemande" || id === "sarabande" ? 30 : 60, Math.floor(span / sequence.length));
  const perMille = (n: number) => Math.floor(1000 * n / span);
  return sequence.map((key, i) => {
    const attack = on + Math.floor(perMille(i * unit) * span / 1000);
    const ticks = i === sequence.length - 1 ? off - on - i * unit : unit;
    return [attack, key, attack + duration(perMille(ticks)) - 1];
  });
}

function secondChannel(id: string, bar: string, voice: number) {
  // Keep unisons between two odd-numbered voices on independent channels.
  if ((id === "allemande" && ["1", "11"].includes(bar)) ||
    (id === "courante" && ["20", "56"].includes(bar))) return [2, 3, 6].includes(voice);
  if (id === "allemande" && ["9", "10"].includes(bar)) return [2, 6, 7].includes(voice);
  if (id === "courante" && bar === "24") return [2, 5, 6].includes(voice);
  return voice % 2 === 0;
}

function project(score: ScoreIR, bars: Element[], { id, written, start, end }: typeof sections[number]) {
  const performed = expandWrittenRepeats(score);
  const visits = planScoreVisits(score.measures);
  const ticks = (x: number) => x * 480 / score.ticksPerQuarter;
  const last = performed.measures.at(-1)!;
  assert.equal(ticks(last.startTick + last.durationTicks), end - start);
  const principals = projectWrittenMidiHolds(performed, 480);
  const intervals = new Map(principals.map(({ interval, voice }) => [`${voice}:${interval[0]}:${interval[1]}`, interval]));
  assert.equal(principals.length, written);
  assert.equal(intervals.size, written);

  const slurs = slurRanges(score);
  const continuations = new Map<string, { length: number; gate: number }>();
  const gates = new Map<NoteEvent, number>();
  const tracks: MidiHold[][] = [[], [], [], []];
  assert.equal(bars.length, score.measures.length);
  for (const [i, measure] of performed.measures.entries()) {
    const source = visits[i].measureIndex;
    const notes = measure.events.filter(e => e.kind === "note");
    const heads = [...bars[source].getElementsByTagName("note")].filter(e => e.getElementsByTagName("pitch").length);
    assert.equal(notes.length, heads.length);
    let gate = 0;
    for (const [j, note] of notes.entries()) {
      assert.equal(heads[j].getElementsByTagName("voice")[0].textContent, note.voice);
      if (!note.chord) {
        const tick = score.measures[source].startTick + note.offsetTicks;
        gate = gatePercent(heads[j], slurs.some(s => s.staff === note.staff && s.start <= tick && tick < s.end));
      }
      gates.set(note, gate);
      if (note.tieStop) {
        const key = ticks(measure.startTick + note.offsetTicks) + ":" + midiPitch(note.pitch);
        assert.ok(!continuations.has(key));
        continuations.set(key, { length: ticks(note.durationTicks), gate });
      }
    }
  }
  for (const measure of performed.measures) {
    for (const note of measure.events) {
      if (note.kind !== "note" || note.tieStop) continue;
      const voice = Number(note.voice);
      const on = ticks(measure.startTick + note.offsetTicks);
      const key = `${voice}:${on}:${midiPitch(note.pitch)}`;
      const interval = intervals.get(key);
      assert.ok(interval, `Missing principal ${key}`);
      intervals.delete(key);

      // A slur or articulation can change within a single held note.
      // Studio gates each segment separately before joining the tie.
      let sustain = 0;
      const span = ticks(note.durationTicks);
      for (let at = on + span; at < interval[2];) {
        const stop = at + ":" + interval[1];
        const segment = continuations.get(stop);
        assert.ok(segment && segment.length > 0 && segment.length <= interval[2] - at);
        continuations.delete(stop);
        sustain += Math.floor(segment.length * segment.gate / 100);
        at += segment.length;
      }
      const track = (secondChannel(id, measure.number, voice) ? 2 : 0) + (voice >= 5 ? 1 : 0);
      tracks[track].push(...realization(id, measure.number, note, gates.get(note)!, span, sustain, interval));
    }
  }
  assert.equal(continuations.size, 0);
  assert.equal(intervals.size, 0);
  return tracks.map(track => track.sort(orderMidiHolds));
}

for (const section of sections) {
  const { id, attacks, start, end } = section;
  test(`BWV 827 ${id} matches all four Studio tracks through every repeat, attack and release`, () => {
    const movement = movements.find(m => m.id === "bwv827-" + id);
    assert.ok(movement && isTier1Movement(movement));
    assert.deepEqual(movement.referenceMidi.tickRange, [start, end]);
    const native = nativeTracks(readCorpusFile(movement.referenceMidi), start, end);
    assert.equal(native.flat().length, attacks);
    const xml = readMxlMusicXml(readCorpusFile(movement.score));
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const bars = [...doc.getElementsByTagName("measure")].slice(...(movement.score.measureRange ?? [0]));
    const expected = project(readMovementScore(movement), bars, section);
    for (const [index, track] of expected.entries()) {
      assert.deepEqual(native[index], track, `${id} physical track ${index}`);
    }
  });
}
