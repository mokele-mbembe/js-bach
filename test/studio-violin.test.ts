import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DOMParser, type Element } from "@xmldom/xmldom";
import { strFromU8, unzipSync } from "fflate";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { compareSourceAttacks, describeMidiDifferences } from "../scripts/source-attacks.js";
import { orderMidiHolds, projectWrittenMidiHolds, readStrictMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { soundingNotes } from "../src/score-ir.js";

// Principal and upper neighbour in sounding pitch, at movement-local MIDI ticks.
type Trill = [measure: number, voice: number, start: number, pitch: number, upper: number, length: number];
const grave: Trill[] = [
  [1, 1, 720, 71, 72, 120], [2, 1, 2640, 69, 71, 60], [2, 1, 2880, 68, 69, 240],
  [3, 1, 4320, 77, 79, 360], [3, 1, 5520, 70, 72, 60], [4, 1, 7200, 72, 74, 360],
  [15, 1, 27480, 76, 77, 120], [17, 1, 31440, 77, 79, 120], [18, 1, 33360, 72, 74, 180],
  [22, 1, 41280, 74, 76, 480], [22, 1, 41760, 75, 76, 480],
  [22, 2, 41280, 65, 67, 480], [22, 2, 41760, 66, 67, 480],
];
const largo: Trill[] = [
  [2, 1, 2880, 70, 72, 120], [4, 1, 6720, 69, 70, 240], [6, 1, 10800, 71, 72, 120],
  [7, 1, 12960, 71, 72, 360], [8, 1, 14400, 65, 67, 120], [9, 1, 16080, 65, 67, 120],
  [9, 1, 16320, 64, 65, 240], [12, 1, 22800, 79, 81, 60], [16, 1, 30000, 64, 65, 120],
  [17, 1, 30960, 65, 67, 120], [17, 1, 32160, 64, 65, 360], [21, 1, 38880, 76, 77, 360],
];

function verified(id: string) {
  const movement = movements.find((m) => m.id === id);
  assert.ok(movement && isTier1Movement(movement), id);
  return movement;
}

function events(bytes: Uint8Array) {
  const { header, tracks } = parseMidi(bytes);
  assert.deepEqual(header, { format: 1, numTracks: 1, ticksPerBeat: 480 });
  let tick = 0;
  return tracks[0].map(({ deltaTime, ...event }) => ({ tick: tick += deltaTime, event }));
}

for (const { id, number, window: [start, end], tempo, principals, count, trills } of [
  { id: "bwv1003-grave", number: 5598032, window: [0, 44160], tempo: 25, principals: 543, count: 766, trills: grave },
  { id: "bwv1003-allegro", number: 5598032, window: [400800, 623520], tempo: 90, principals: 2042, count: 2042, trills: [] },
  { id: "bwv1005-largo", number: 5623142, window: [750240, 790560], tempo: 40, principals: 416, count: 484, trills: largo },
]) {
  test(`${id} keeps the Studio project identity and complete native event window`, () => {
    const movement = verified(id);
    const { score, referenceMidi } = movement;
    for (const asset of [score, referenceMidi]) {
      assert.equal(asset.license, "CC0 1.0");
      assert.equal(asset.source, `https://musescore.com/user/13502736/scores/${number}`);
      assert.deepEqual(asset.conversion?.sources.map((s) => s.file),
        [`studio-${number}.mscz`, `studio-${number}.${asset === score ? "mxl" : "mid"}`]);
    }
    const raw = events(readFileSync(new URL(`studio-${number}.mid`, referenceMidi.url)));
    const actual = events(readCorpusFile(referenceMidi));
    const body = raw.filter(({ tick }) => tick >= start && tick < end);
    const setup = start === 0 ? [] : raw.filter(({ tick, event }) => tick === 0 &&
      (["trackName", "programChange", "portPrefix"].includes(event.type) ||
        (event.type === "controller" && event.controllerType !== 2)));
    if (id === "bwv1003-allegro") setup.push(...raw.filter(({ event }) => event.type === "keySignature"));
    assert.deepEqual(actual, [
      ...setup, ...body.map(({ tick, event }) => ({ tick: tick - start, event })),
      { tick: end - start, event: { type: "endOfTrack", meta: true } },
    ]);
    const tempoMap = actual.flatMap(({ tick, event }) => event.type === "setTempo" ? [[tick, event.microsecondsPerBeat]] : []);
    assert.deepEqual(tempoMap, id === "bwv1003-allegro"
      ? [[0, 666667], [156480, 1333333], [157439, 666667], [221760, 1333333], [222719, 666667]]
      : [[0, tempo === 25 ? 2399998 : 1499999]]);
  });

  test(`${id} accounts for every attack and release including simultaneous trills`, () => {
    const movement = verified(id);
    const score = readMovementScore(movement);
    assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: tempo }]);
    assert.deepEqual(score.measures[0].attributeChanges?.flatMap((change) => change.clefs ?? []), [{ sign: "G", line: 2 }]);
    const { performedScore, reference, toMidiTick, scoreOnly, midiOnly } =
      compareSourceAttacks(score, readCorpusFile(movement.referenceMidi));
    assert.equal(reference.end, end - start);
    assert.deepEqual(scoreOnly, []);
    assert.equal(midiOnly.length, count - principals);
    assert.ok(describeMidiDifferences(performedScore, toMidiTick, midiOnly).differences.every((d) => d.ornaments.length === 1));
    const marked = [...soundingNotes(performedScore)].filter(({ note }) => note.notations.some((n) => n.kind === "trill-mark"));
    assert.deepEqual(marked.map(({ note, measure, pitch }) => [Number(measure.number), Number(note.voice),
      toMidiTick(measure.startTick + note.offsetTicks), pitch, toMidiTick(note.durationTicks)]),
      trills.map(([bar, voice, tick, pitch, , length]) => [bar, voice, tick, pitch, length]));
    const written = projectWrittenMidiHolds(performedScore, 480);
    assert.equal(written.length, principals);
    const expected = written.flatMap(({ interval: [on, pitch, off], voice }): MidiHold[] => {
      const trill = trills.find(([, v, t, p]) => v === Number(voice) && t === on && p === pitch);
      if (!trill) return [[on, pitch, off - 1]];
      const [, , , , upper, span] = trill;
      assert.equal(off - on, span);
      // Studio quantizes onset and gate separately to thousandths of the note.
      // The Largo uses 30-tick units except the four-note trill in m. 12.
      const unit = tempo === 25 || span === 60 ? 15 : 30;
      const quantize = (value: number) => Math.floor(Math.floor(value * 1000 / span) * span / 1000);
      return Array.from({ length: span / unit }, (_, index) => {
        const tick = on + quantize(index * unit);
        return [tick, index % 2 ? upper : pitch, tick + quantize(unit) - 1];
      });
    }).sort(orderMidiHolds);
    assert.equal(expected.length, count);
    assert.deepEqual(readStrictMidiHolds(reference), expected);
  });
}

test("BWV 1003 Grave keeps the autograph G3 and the project's four sounding ornaments in m. 22", () => {
  const movement = verified("bwv1003-grave");
  const score = readMovementScore(movement);
  const notes = [...soundingNotes(score)];
  assert.deepEqual(notes.filter(({ measure, note }) => measure.number === "1" && note.offsetTicks === 0)
    .map(({ pitch }) => pitch).sort(), [57, 69, 72, 76]);
  assert.equal(notes.find(({ note }) => note.offsetTicks === 48 && note.voice === "1")?.pitch, 55);
  assert.deepEqual(notes.filter(({ measure }) => measure.number === "23").map(({ pitch }) => pitch), [64, 76]);
  const project = unzipSync(readFileSync(new URL("studio-5598032.mscz", movement.score.url)));
  const file = Object.keys(project).find((name) => name.endsWith(".mscx"));
  assert.ok(file);
  const doc = new DOMParser().parseFromString(strFromU8(project[file]), "application/xml");
  const m22 = doc.getElementsByTagName("Measure")[21];
  const field = (node: Element, key: string) => node.getElementsByTagName(key)[0]?.textContent;
  assert.deepEqual(Array.from(m22.getElementsByTagName("Trill"), (t) => field(t, "play")), ["0", "0"]);
  assert.deepEqual(Array.from(m22.getElementsByTagName("Chord")).flatMap((chord) => {
    const trill = chord.getElementsByTagName("Ornament")[0];
    return trill ? [[field(chord, "pitch"), field(trill, "subtype"), field(trill, "visible")]] : [];
  }), ["74", "75", "65", "66"].map((pitch) => [pitch, "ornamentTrill", "0"]));
});

test("BWV 1003 Allegro follows cut time and plays the corrected G5 in both visits to m. 22", () => {
  const movement = verified("bwv1003-allegro");
  const score = readMovementScore(movement);
  assert.deepEqual(score.measures[0].attributeChanges?.[0].meters, [{ groups: [{ beats: [2], beatType: 2 }] }]);
  const { performedScore } = compareSourceAttacks(score, readCorpusFile(movement.referenceMidi));
  const first = Array.from({ length: 24 }, (_, i) => i + 1);
  const second = Array.from({ length: 34 }, (_, i) => i + 25);
  assert.deepEqual(performedScore.measures.map((m) => Number(m.number)), [...first, ...first, ...second, ...second]);
  const notes = [...soundingNotes(performedScore)];
  assert.deepEqual(notes.filter(({ measure, note }) => measure.number === "22" && note.offsetTicks < 48)
    .map(({ pitch }) => pitch), [71, 75, 76, 79, 71, 75, 76, 79]);
  assert.deepEqual(notes.filter(({ note }) => note.notations.some((n) => n.kind === "fermata"))
    .map(({ measure, pitch }) => [measure.number, pitch]), [["58", 57], ["58", 57]]);
});

test("BWV 1005 Largo retains the F major reading of Dörffel p. 44 at mm. 4 and 5", () => {
  const score = readMovementScore(verified("bwv1005-largo"));
  assert.deepEqual(score.measures[0].attributeChanges?.[0].keys, [{ fifths: -1 }]);
  const upper = [...soundingNotes(score)].filter(({ note }) => note.voice === "1");
  assert.equal(upper.find(({ measure, note }) => measure.number === "4" && note.offsetTicks === 12)?.pitch, 74);
  assert.deepEqual(upper.filter(({ measure, note }) => measure.number === "5" && note.offsetTicks >= 56)
    .map(({ pitch }) => pitch), [74, 72]);
});
