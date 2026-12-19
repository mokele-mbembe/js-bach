import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { orderMidiHolds, projectWrittenMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { midiPitch, type NoteEvent, type ScoreIR } from "../src/score-ir.js";
import { expandWrittenRepeats } from "../src/score-repeats.js";

const sections = [
  { id: "toccata", start: 0, end: 207360, written: 2635, attacks: 2683 },
  { id: "allemande", start: 207360, end: 284160, written: 1266, attacks: 1310 },
  { id: "courante", start: 284160, end: 451200, written: 2336, attacks: 2340 },
  { id: "air", start: 451200, end: 566400, written: 797, attacks: 808 },
  { id: "sarabande", start: 566400, end: 670080, written: 1628, attacks: 1810 },
  { id: "tempo-di-gavotta", start: 670080, end: 792960, written: 1198, attacks: 1206 },
  { id: "gigue", start: 792960, end: 1192320, written: 2406, attacks: 2504 },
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
      assert.ok(tick < sections.at(-1)!.end, "Note event after the Gigue");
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

// The key signature supplies F sharp. These three neighbours use
// the local accidental instead.
function neighbour(id: string, bar: string, note: NoteEvent, up: boolean) {
  const degree = "CDEFGAB".indexOf(note.pitch.step) + (up ? 1 : -1);
  const scale = [0, 2, 4, 6, 7, 9, 11];
  if ((id === "allemande" && bar === "4") || (id === "gigue" && bar === "48")) scale[3] = 5;
  if (id === "sarabande" && bar === "33") scale[4] = 8;
  return 12 * (note.pitch.octave + 1 + Math.floor(degree / 7)) + scale[(degree + 7) % 7];
}

// Movement, bar, offset in 480 PPQ units, then the pitch, onset and
// duration in thousandths of the written segment from the Studio project.
const rolledChords = [
  ["allemande", "2", 1440, [[67, 60, 1000], [71, 120, 880]]],
  ["allemande", "3", 0, [[52, 100, 1000], [55, 200, 872]]],
  ["allemande", "3", 480, [[72, 170, 830]]],
  ["allemande", "3", 1440, [[74, 170, 830]]],
  ["allemande", "9", 0, [[78, 256, 744]]],
  ["sarabande", "5", 960, [[71, 100, 900], [75, 150, 1000], [78, 200, 1000], [81, 300, 700]]],
  ["sarabande", "11", 0, [[46, 40, 1000], [49, 80, 964], [52, 120, 927],
    [58, 240, 760], [61, 300, 700], [67, 480, 520]]],
  ["sarabande", "17", 960, [[65, 50, 1000], [68, 100, 1000], [71, 150, 850], [74, 200, 800], [77, 340, 660]]],
  ["sarabande", "19", 960, [[57, 50, 1000], [60, 100, 1000], [63, 150, 850],
    [66, 200, 800], [69, 250, 750], [72, 400, 600]]],
  ["sarabande", "27", 0, [[55, 25, 1000], [59, 50, 973], [64, 75, 945]]],
] as const;

function realization(target: "studio" | "player", id: string, bar: string, note: NoteEvent, grace: NoteEvent | undefined,
  offset: number, span: number, [on, pitch, off]: MidiHold): MidiHold[] {
  const studio = target === "studio";
  // The exported MIDI releases on the last occupied tick.
  const release = (end: number) => studio ? end - 1 : end;
  if (studio) {
    const timing = rolledChords.find(([movement, measure, at]) => movement === id && measure === bar && at === offset)
      ?.[3].find(([key]) => key === pitch);
    if (timing) {
      const [, delay, gate] = timing;
      const attack = on + Math.floor(span * delay / 1000);
      return [[attack, pitch, attack + Math.floor(span * gate / 1000) + off - on - span - 1]];
    }
    if (note.chord && note.notations.some(n => n.kind === "arpeggiate")) {
      // Studio itself spreads the upper note of the remaining dyads.
      assert.ok((id === "allemande" && ["3", "9"].includes(bar)) || (id === "sarabande" && bar === "5"));
      const delay = id === "allemande" ? 30 : 26;
      return [[on + delay, pitch, off - 2]];
    }
    if (note.notations.some(n => n.kind === "articulations")) {
      assert.ok(id === "toccata" && ["37", "38", "39"].includes(bar) && span === 240);
      return [[on, pitch, on + 119]];
    }
  }
  const sign = note.notations.find(n => n.kind === "mordent" || n.kind === "inverted-mordent");
  if (grace && !sign) {
    assert.ok(grace.grace?.type === "eighth" || grace.grace?.type === "16th");
    const length = Math.min(span / 2, grace.grace.type === "16th" ? 120 : 240);
    const share = Math.floor(length * 1000 / span);
    const attack = on + (studio ? Math.floor(share * span / 1000) : length);
    const gate = studio ? Math.floor((1000 - share) * span / 1000) : span - length;
    const result: MidiHold[] = [[attack, pitch, release(attack + gate + off - on - span)]];
    if (!note.chord) result.unshift([on, midiPitch(grace.pitch), release(attack)]);
    return result;
  }
  if (!sign) return [[on, pitch, release(off)]];

  // Studio rounds the onset and gate down separately in thousandths of a note.
  const quantize = (x: number) => studio ? Math.floor(Math.floor(x * 1000 / span) * span / 1000) : x;
  const other = neighbour(id, bar, note, sign.kind === "inverted-mordent");
  const slow = id === "allemande" || id === "sarabande";
  const approach = sign.attributes.approach === "above", departure = sign.attributes.departure === "above";
  // An upper approach spends three units on the opening neighbour.
  // Sarabande m. 30 returns via the lower neighbour.
  const plainCount = departure ? 12 : sign.attributes.long === "yes" ? 4 : 3;
  const subdivision = approach && id === "gigue" ? 120 : slow ? 30 : 60;
  const unit = Math.min(subdivision, Math.floor(span / (approach ? 6 : plainCount)));
  const count = approach ? Math.floor(span / unit) - 2 : plainCount;
  if (departure) assert.ok(id === "sarabande" && bar === "30");
  if (grace) {
    assert.ok(id === "toccata" && bar === "25" && midiPitch(grace.pitch) === other && count === 4);
  }
  return Array.from({ length: count }, (_, i): MidiHold => {
    const key = departure && i === count - 2 ? neighbour(id, bar, note, false) :
      (count - i) % 2 === 0 ? other : pitch;
    const elapsed = unit * (i > 0 && approach ? i + 2 : i);
    const attack = on + quantize(elapsed);
    const length = i === count - 1 ? off - on - elapsed - (grace && studio ? unit : 0) :
      i === 0 && approach ? unit * 3 : unit;
    return [attack, key, release(attack + quantize(length))];
  });
}

function secondChannel(id: string, bar: string, voice: number) {
  if ((id === "toccata" && bar === "8") || (id === "sarabande" && ["2", "30"].includes(bar))) return [2, 3, 6].includes(voice);
  if ((id === "allemande" && ["8", "20"].includes(bar)) || (id === "sarabande" && bar === "8") ||
    (id === "tempo-di-gavotta" && ["3", "9", "10", "11"].includes(bar))) return [2, 4, 5].includes(voice);
  if (id === "sarabande" && bar === "6") return [2, 3, 4, 5].includes(voice);
  if (id === "sarabande" && bar === "7") return [2, 6].includes(voice);
  return [2, 4, 6].includes(voice);
}

// The least common grid for Studio's 480 PPQ and the written septuplets.
const ppq = 3360;
const units = ppq / 480;

function project(score: ScoreIR, { id, written, start, end }: typeof sections[number]) {
  const performed = expandWrittenRepeats(score);
  const ticks = (x: number) => x * ppq / score.ticksPerQuarter;
  const last = performed.measures.at(-1)!;
  assert.equal(ticks(last.startTick + last.durationTicks), (end - start) * units);
  const principals = projectWrittenMidiHolds(performed, ppq);
  const intervals = new Map(principals.map(({ interval, voice }) => [`${voice}:${interval[0]}:${interval[1]}`, interval]));
  assert.equal(principals.length, written);
  assert.equal(intervals.size, written);

  const tracks: MidiHold[][] = [[], [], [], []];
  const hands: MidiHold[][] = [[], []];
  let septuplets = 0;
  for (const measure of performed.measures) {
    let grace: NoteEvent | undefined;
    for (const note of measure.events) {
      if (note.kind !== "note") continue;
      if (note.grace) {
        grace = note;
        continue;
      }
      // A single appoggiatura in Sarabande mm. 2 and 28 delays both tones of a chord.
      if (grace && (grace.voice !== note.voice || grace.offsetTicks !== note.offsetTicks)) grace = undefined;
      if (note.tieStop) continue;
      const voice = Number(note.voice);
      const track = (secondChannel(id, measure.number, voice) ? 2 : 0) + (voice >= 5 ? 1 : 0);
      const key = `${voice}:${ticks(measure.startTick + note.offsetTicks)}:${midiPitch(note.pitch)}`;
      const interval = intervals.get(key);
      assert.ok(interval, `Missing principal ${key}`);
      intervals.delete(key);
      const [on, pitch, off] = interval;
      const hand = hands[voice >= 5 ? 1 : 0];
      const duration = ticks(note.durationTicks);
      // Every septuplet spans one seventh of a quarter. Studio rounds
      // its start and duration independently. Keep all 480 units in the player.
      if (duration % units) {
        assert.ok(id === "toccata" && duration === 480 && off - on === duration);
        septuplets++;
        const attack = Math.round(on / units);
        tracks[track].push([attack, pitch, attack + Math.round(duration / units) - 1]);
        hand.push(interval);
        continue;
      }
      const raw: MidiHold = [on / units, pitch, off / units];
      const args = [id, measure.number, note, grace, ticks(note.offsetTicks) / units, duration / units, raw] as const;
      tracks[track].push(...realization("studio", ...args));
      for (const [attack, k, release] of realization("player", ...args)) {
        hand.push([attack * units, k, release * units]);
      }
    }
  }
  assert.equal(septuplets, id === "toccata" ? 448 : 0);
  assert.equal(intervals.size, 0);
  return { tracks, hands };
}

function playerTick(seconds: number) {
  const tick = seconds * ppq;
  assert.ok(Math.abs(tick - Math.round(tick)) < 1e-8, `Playback outside the 3360 PPQ grid at ${tick}`);
  return Math.round(tick);
}

for (const section of sections) {
  const { id, attacks, start, end } = section;
  test(`BWV 830 ${id} verifies every attack and release on four Studio tracks and both ornamented player voices`, () => {
    const movement = movements.find(m => m.id === "bwv830-" + id);
    assert.ok(movement && isTier1Movement(movement));
    assert.deepEqual(movement.referenceMidi.tickRange, [start, end]);
    const native = nativeTracks(readCorpusFile(movement.referenceMidi), start, end);
    assert.equal(native.flat().length, attacks);
    const score = readMovementScore(movement);
    const { tracks, hands } = project(score, section);
    for (const [index, track] of tracks.entries()) {
      assert.deepEqual(native[index], track.sort(orderMidiHolds), `${id} physical track ${index}`);
    }

    // A constant tempo lets us compare exact ornamented intervals
    // without introducing the score's tempo changes into the conversion.
    const fixed = { ...score, tempoChanges: [{ tick: 0, beatsPerMinute: 60 }] };
    const player = performanceForMovement(fixed, movement, { ornaments: true });
    assert.equal(player.notes.length, attacks);
    assert.equal(playerTick(player.durationSeconds), (end - start) * units);
    for (const [i, voice] of ["upper", "lower"].entries()) {
      const sounding = player.notes.filter(n => n.voiceId === voice).map((n): MidiHold =>
        [playerTick(n.startSeconds), n.midiPitch, playerTick(n.endSeconds)]);
      assert.deepEqual(sounding.sort(orderMidiHolds), hands[i].sort(orderMidiHolds), `${id} ${voice} playback`);
    }
  });
}
