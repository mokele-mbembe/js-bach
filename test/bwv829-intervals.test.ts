import assert from "node:assert/strict";
import { test } from "node:test";
import { DOMParser, type Element } from "@xmldom/xmldom";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { orderMidiHolds, projectWrittenMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { readMxlMusicXml } from "../src/import-mxl.js";
import { midiPitch, type NoteEvent } from "../src/score-ir.js";
import { expandWrittenRepeats, planScoreVisits } from "../src/score-repeats.js";

const sections = [
  { id: "preambule", start: 0, end: 136800, principals: 1407, attacks: 1407, second: [5] },
  { id: "allemande", start: 136920, end: 244440, principals: 1824, attacks: 1876, second: [5] },
  { id: "courante", start: 244440, end: 336600, principals: 1124, attacks: 1134, second: [] },
  { id: "sarabande", start: 336600, end: 451560, principals: 968, attacks: 1024, second: [6] },
  { id: "tempo-di-minuetto", start: 451560, end: 601320, principals: 820, attacks: 828, second: [1] },
  { id: "passepied", start: 601320, end: 670440, principals: 792, attacks: 824, second: [2, 6] },
  { id: "gigue", start: 670440, end: 854760, principals: 2354, attacks: 2486, second: [1, 6] },
];

// The four physical tracks are the upper and lower voices of each harpsichord.
// Match releases within each physical track, even at a unison between hands.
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
  // Both hands still share a channel within each instrument. A collision
  // across two tracks on that channel would also cut off a sounding note.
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

// The IR retains the articulations group. Read its individual gate signs from
// the source, including the staccatissimo applying to every note of a chord.
function gatePercent(note: Element) {
  const marks = note.getElementsByTagName("articulations")[0];
  const has = (tag: string) => marks?.getElementsByTagName(tag).length;
  return has("staccatissimo") ? 33 : has("staccato") ? 50 : has("strong-accent") ? 67 : 100;
}

function neighbour(note: NoteEvent, pitch: number, up: boolean, raisedC: boolean) {
  // G major, including the local C sharp in the right hand of Gigue m. 53.
  const degree = "CDEFGAB".indexOf(note.pitch.step) + (up ? 1 : -1);
  const scale = [raisedC ? 1 : 0, 2, 4, 6, 7, 9, 11];
  const result = 12 * (note.pitch.octave + 1 + Math.floor(degree / 7)) + scale[(degree + 7) % 7];
  assert.ok([1, 2].includes(up ? result - pitch : pitch - result));
  return result;
}

function realization(id: string, bar: string, note: NoteEvent, grace: NoteEvent | undefined,
  gate: number, span: number, [on, pitch, off]: MidiHold): MidiHold[] {
  // Studio truncates both onset and gate to thousandths of the first note,
  // even when the principal continues across a tie.
  const quantize = (x: number) => Math.floor(Math.floor(x * 1000 / span) * span / 1000);
  const sign = note.notations.find(n => n.kind === "mordent" || n.kind === "inverted-mordent");
  if (sign) {
    const upper = sign.kind === "inverted-mordent";
    const other = neighbour(note, pitch, upper, id === "gigue" && bar === "53");
    const long = sign.attributes.long === "yes";
    const unit = id === "allemande" ? 30 : 60;
    const sequence = long ? [other, pitch, other, pitch] : [pitch, other, pitch];
    // Allemande m. 28 combines an upper grace with the tremblement. Its last
    // principal has a shorter gate by one unit and no separate grace attack.
    if (grace) {
      assert.ok(id === "allemande" && bar === "28" && long);
      assert.equal(midiPitch(grace.pitch), other);
    }
    return sequence.map((key, i) => {
      const tick = on + quantize(i * unit);
      const duration = i < sequence.length - 1 ? unit : off - on - i * unit - (grace ? unit : 0);
      return [tick, key, tick + quantize(duration) - 1];
    });
  }
  if (grace) {
    const length = new Map([["32nd", 60], ["16th", 120], ["eighth", 240]]).get(grace.grace?.type ?? "");
    assert.ok(length);
    const share = Math.floor(length * 1000 / span);
    const principal = on + Math.floor(share * span / 1000);
    const gateTicks = Math.floor((1000 - share) * span / 1000);
    const tieTicks = off - on - span;
    return [[on, midiPitch(grace.pitch), principal - 1], [principal, pitch, principal + gateTicks + tieTicks - 1]];
  }
  if (note.chord && note.notations.some(n => n.kind === "arpeggiate")) {
    assert.ok(id === "allemande" && bar === "21" && pitch === 76);
    return [[on + 24, pitch, on + 24 + quantize(off - on - 24) - 1]];
  }
  return [[on, pitch, on + Math.floor((off - on) * gate / 100) - 1]];
}

for (const { id, start, end, principals, attacks, second } of sections) {
  test(`BWV 829 ${id} matches all four Studio tracks through every repeat, attack and release`, () => {
    const movement = movements.find(m => m.id === "bwv829-" + id);
    assert.ok(movement && isTier1Movement(movement));
    assert.deepEqual(movement.referenceMidi.tickRange, [start, end]);
    const native = nativeTracks(readCorpusFile(movement.referenceMidi), start, end);
    assert.equal(native.flat().length, attacks);

    const score = readMovementScore(movement);
    const performed = expandWrittenRepeats(score);
    const visits = planScoreVisits(score.measures);
    const ticks = (x: number) => x * 480 / score.ticksPerQuarter;
    const last = performed.measures.at(-1)!;
    assert.equal(ticks(last.startTick + last.durationTicks), end - start);
    const written = projectWrittenMidiHolds(performed, 480);
    const intervals = new Map(written.map(({ interval, voice }) => [`${voice}:${interval[0]}:${interval[1]}`, interval]));
    assert.equal(written.length, principals);
    assert.equal(intervals.size, principals);

    const xml = readMxlMusicXml(readCorpusFile(movement.score));
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const bars = Array.from(doc.getElementsByTagName("measure")).slice(...(movement.score.measureRange ?? [0]));
    assert.equal(bars.length, score.measures.length);
    const expected: MidiHold[][] = [[], [], [], []];
    for (const [i, measure] of performed.measures.entries()) {
      const source = bars[visits[i].measureIndex];
      const notes = measure.events.filter(e => e.kind === "note");
      const heads = Array.from(source.getElementsByTagName("note")).filter(e => e.getElementsByTagName("pitch").length);
      assert.equal(notes.length, heads.length);
      const graces: NoteEvent[] = [];
      let gate = 100;
      for (const [j, note] of notes.entries()) {
        const voice = Number(note.voice);
        assert.equal(heads[j].getElementsByTagName("voice")[0].textContent, note.voice);
        if (!note.chord) gate = gatePercent(heads[j]);
        if (note.grace) {
          graces.push(note);
          continue;
        }
        if (note.tieStop) continue;
        const on = ticks(measure.startTick + note.offsetTicks);
        const key = `${voice}:${on}:${midiPitch(note.pitch)}`;
        const interval = intervals.get(key);
        assert.ok(interval, `Missing principal ${key}`);
        intervals.delete(key);
        const grace = graces.shift();
        if (grace) assert.deepEqual([grace.voice, grace.offsetTicks], [note.voice, note.offsetTicks]);
        const routed = second.includes(voice) && (id !== "preambule" || measure.number === "39");
        const track = (routed ? 2 : 0) + (voice >= 5 ? 1 : 0);
        expected[track].push(...realization(id, measure.number, note, grace, gate, ticks(note.durationTicks), interval));
      }
      assert.equal(graces.length, 0);
    }
    assert.equal(intervals.size, 0);
    for (const [index, track] of expected.entries()) {
      assert.deepEqual(native[index], track.sort(orderMidiHolds), `${id} physical track ${index}`);
    }
  });
}
