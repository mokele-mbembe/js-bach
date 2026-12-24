import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { orderMidiHolds, projectWrittenMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { midiPitch, type NoteEvent, type ScoreIR } from "../src/score-ir.js";
import { expandWrittenRepeats } from "../src/score-repeats.js";

const sections = [
  { id: "ouverture", start: 0, end: 271200, written: 2758, attacks: 2847 },
  { id: "allemande", start: 271200, end: 486240, written: 2684, attacks: 2714 },
  { id: "courante", start: 486240, end: 716160, written: 1714, attacks: 1810 },
  { id: "aria", start: 716160, end: 816000, written: 1134, attacks: 1162 },
  { id: "sarabande", start: 816000, end: 925440, written: 1488, attacks: 1506 },
  { id: "menuet", start: 925440, end: 1006080, written: 668, attacks: 684 },
  { id: "gigue", start: 1006080, end: 1213440, written: 2376, attacks: 2376 },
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

// Diatonic auxiliaries use the two sharps of D major, with A sharp
// in the lower mordent in Courante m. 5.
function neighbour(note: NoteEvent, above: boolean) {
  const degree = "CDEFGAB".indexOf(note.pitch.step) + (above ? 1 : -1);
  const scale = [1, 2, 4, 6, 7, 9, 11];
  return 12 * (note.pitch.octave + 1 + Math.floor(degree / 7)) + scale[(degree + 7) % 7];
}

function realization(target: "studio" | "player", id: string, bar: string, note: NoteEvent, grace: NoteEvent | undefined,
  offset: number, span: number, [on, pitch, off]: MidiHold): MidiHold[] {
  // Studio releases on the last occupied tick. The player uses the
  // exact end of the interval, with both endpoints on the 480 PPQ grid.
  const studio = target === "studio";
  const release = (end: number) => studio ? end - 1 : end;
  // Only the Studio project has the two custom delays in I m. 4.
  // The player sounds the written E5 and A5 together with the bass.
  if (studio && id === "ouverture" && bar === "4" && offset === 1440 && (pitch === 76 || pitch === 81)) {
    const delay = pitch === 76 ? 100 : 250;
    const attack = on + Math.floor(span * delay / 1000);
    return [[attack, pitch, attack + Math.floor(span * (1000 - delay) / 1000) - 1]];
  }
  if (grace) {
    assert.ok(grace.grace?.type === "eighth" || grace.grace?.type === "16th");
    const length = grace.grace.type === "eighth" ? 240 : 120;
    if (!studio) return [[on, midiPitch(grace.pitch), on + length], [on + length, pitch, off]];
    const share = Math.floor(length * 1000 / span);
    const attack = on + Math.floor(share * span / 1000);
    const gate = Math.floor((1000 - share) * span / 1000);
    return [[on, midiPitch(grace.pitch), attack - 1], [attack, pitch, attack + gate + (off - on - span) - 1]];
  }

  // The Schleifer in Menuet m. 4 has no extra attacks in this export.
  const sign = note.notations.find(n => n.kind === "mordent" || n.kind === "inverted-mordent");
  if (!sign) return [[on, pitch, release(off)]];
  // Studio rounds each onset and duration separately in thousandths of
  // the first written note, even where a tie extends the last principal.
  const quantize = (x: number) => studio ? Math.floor(Math.floor(x * 1000 / span) * span / 1000) : x;
  const other = neighbour(note, sign.kind === "inverted-mordent") + Number(id === "courante" && bar === "5");
  // In Ouverture m. 12 the upper neighbour lasts three units before
  // nine alternating notes at the slower opening tempo.
  if (sign.attributes.approach === "above") {
    assert.ok(id === "ouverture" && bar === "12" && span === 360 && pitch === 80 && sign.attributes.long === "yes");
    return Array.from({ length: 10 }, (_, i) => {
      const attack = on + quantize(i === 0 ? 0 : (i + 2) * 30);
      return [attack, i % 2 ? pitch : other, release(attack + quantize(i ? 30 : 90))];
    });
  }
  const sequence = sign.attributes.long === "yes" ? [other, pitch, other, pitch] : [pitch, other, pitch];
  const slow = id === "allemande" || id === "sarabande" || (id === "ouverture" && Number(bar) <= 18);
  const unit = Math.min(slow ? 30 : 60, Math.floor(span / sequence.length));
  return sequence.map((key, i) => {
    const attack = on + quantize(i * unit);
    const duration = i === sequence.length - 1 ? off - on - i * unit : unit;
    return [attack, key, release(attack + quantize(duration))];
  });
}

function secondChannel(id: string, bar: string, voice: number) {
  // Keep the additional unisons independent where both principals
  // would otherwise share channel 0.
  if ((id === "ouverture" && ["2", "5", "10"].includes(bar)) ||
    (id === "gigue" && ["46", "94"].includes(bar))) return [2, 3, 4, 6].includes(voice);
  if ((id === "allemande" && bar === "16") ||
    (id === "sarabande" && bar === "38")) return [2, 4, 6, 7, 8].includes(voice);
  if (id === "gigue" && ["34", "35", "36", "48", "96"].includes(bar)) return [2, 4, 5].includes(voice);
  return [2, 4, 6].includes(voice);
}

function project(score: ScoreIR, { id, written, start, end }: typeof sections[number]) {
  const performed = expandWrittenRepeats(score);
  const ticks = (x: number) => x * 480 / score.ticksPerQuarter;
  const last = performed.measures.at(-1)!;
  assert.equal(ticks(last.startTick + last.durationTicks), end - start);
  const principals = projectWrittenMidiHolds(performed, 480);
  const intervals = new Map(principals.map(({ interval, voice }) => [`${voice}:${interval[0]}:${interval[1]}`, interval]));
  assert.equal(principals.length, written);
  assert.equal(intervals.size, written);

  const tracks: MidiHold[][] = [[], [], [], []];
  const hands: MidiHold[][] = [[], []];
  for (const measure of performed.measures) {
    let grace: NoteEvent | undefined;
    for (const note of measure.events) {
      if (note.kind !== "note") continue;
      if (note.grace) {
        assert.ok(!grace);
        grace = note;
        continue;
      }
      if (note.tieStop) continue;
      if (grace) assert.ok(grace.voice === note.voice && grace.offsetTicks === note.offsetTicks);
      const voice = Number(note.voice);
      const track = (secondChannel(id, measure.number, voice) ? 2 : 0) + (voice >= 5 ? 1 : 0);
      const on = ticks(measure.startTick + note.offsetTicks);
      const key = `${voice}:${on}:${midiPitch(note.pitch)}`;
      const interval = intervals.get(key);
      assert.ok(interval, `Missing principal ${key}`);
      intervals.delete(key);
      const args = [id, measure.number, note, grace, ticks(note.offsetTicks), ticks(note.durationTicks), interval] as const;
      tracks[track].push(...realization("studio", ...args));
      hands[voice >= 5 ? 1 : 0].push(...realization("player", ...args));
      grace = undefined;
    }
    assert.ok(!grace);
  }
  assert.equal(intervals.size, 0);
  return { tracks, hands };
}

function nativeTick(seconds: number) {
  const tick = seconds * 480;
  assert.ok(Math.abs(tick - Math.round(tick)) < 1e-8, `Playback outside the native grid at ${tick}`);
  return Math.round(tick);
}

for (const section of sections) {
  const { id, attacks, start, end } = section;
  test(`BWV 828 ${id} verifies every attack and release on four Studio tracks and both ornamented player voices`, () => {
    const movement = movements.find(m => m.id === "bwv828-" + id);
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
    assert.equal(nativeTick(player.durationSeconds), end - start);
    for (const [i, voice] of ["upper", "lower"].entries()) {
      const sounding = player.notes.filter(n => n.voiceId === voice).map((n): MidiHold =>
        [nativeTick(n.startSeconds), n.midiPitch, nativeTick(n.endSeconds)]);
      assert.deepEqual(sounding.sort(orderMidiHolds), hands[i].sort(orderMidiHolds), `${id} ${voice} playback`);
    }
  });
}
