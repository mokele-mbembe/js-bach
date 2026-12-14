import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DOMParser } from "@xmldom/xmldom";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { compareSourceAttacks } from "../scripts/source-attacks.js";
import { orderMidiHolds, projectWrittenMidiHolds, readStrictMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { readMxlMusicXml } from "../src/import-mxl.js";
import { soundingNotes } from "../src/score-ir.js";

function edition(id: string) {
  const movement = movements.find((entry) => entry.id === id);
  assert.ok(movement && isTier1Movement(movement), id);
  const score = readMovementScore(movement);
  const bytes = readCorpusFile(movement.referenceMidi);
  const comparison = compareSourceAttacks(score, bytes, movement.referenceMidi);
  return { movement, score, bytes, ...comparison };
}

type Trill = [measure: number, offset: number, pitch: number, upper: number, strokes: number];

function verifyIntervals({ comparisonScore, reference, toMidiTick }: ReturnType<typeof edition>,
  trills: Trill[], passes: number, other: (interval: MidiHold) => MidiHold[]) {
  const written = projectWrittenMidiHolds(comparisonScore, 480);
  const marks = [...soundingNotes(comparisonScore)].filter(({ note }) =>
    note.notations.some(({ kind }) => kind === "trill-mark"));
  assert.equal(marks.length, trills.length * passes);
  const realized = new Map<MidiHold, MidiHold[]>();
  for (const [bar, offset, principal, upper, strokes] of trills) {
    const matching = marks.filter(({ measure, note, pitch }) =>
      Number(measure.number) === bar && toMidiTick(note.offsetTicks) === offset && pitch === principal);
    assert.equal(matching.length, passes, "trill in m. " + bar);
    for (const { measure, note } of matching) {
      const start = toMidiTick(measure.startTick) + offset;
      const anchors = written.filter(({ interval, voice }) =>
        interval[0] === start && interval[1] === principal && voice === note.voice);
      assert.equal(anchors.length, 1);
      const [{ interval }] = anchors;
      assert.ok(!realized.has(interval));
      // The native starts and gates fit thousandths of the initial note's value.
      // A tie extends the trill span. The final stroke takes any division remainder.
      const duration = toMidiTick(note.durationTicks);
      const span = interval[2] - start;
      const unit = Math.floor(span / strokes);
      const quantize = (ticks: number) => Math.floor(Math.floor(1000 * ticks / duration) * duration / 1000);
      realized.set(interval, Array.from({ length: strokes }, (_, i): MidiHold => {
        const onset = start + quantize(i * unit);
        const length = quantize(i === strokes - 1 ? span - i * unit : unit);
        return [onset, i % 2 ? upper : principal, onset + length - 1];
      }));
    }
  }
  assert.equal(realized.size, marks.length);
  const expected = written.flatMap(({ interval }) => realized.get(interval) ?? other(interval)).sort(orderMidiHolds);
  assert.deepEqual(readStrictMidiHolds(reference), expected);
}

test("BWV 1001 Adagio pairs the E-flat5 grace with D5 and checks every native note and release", () => {
  const selection = edition("bwv1001-adagio");
  const { movement, bytes, score, scoreOnly, reference } = selection;
  assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 25 }]);
  const original = parseMidi(readFileSync(new URL("musemeister-sonata.mid", movement.referenceMidi.url)));
  const local = parseMidi(bytes);
  let tick = 0;
  assert.deepEqual(local.header, original.header);
  assert.deepEqual(local.tracks[0].slice(0, -1), original.tracks[0].filter((e) => (tick += e.deltaTime) < 42_240));
  assert.deepEqual(local.tracks[0].flatMap((e) => e.type === "setTempo" ? [e.microsecondsPerBeat] : []), [2399998]);
  assert.equal(reference.end, 42_240);
  assert.equal(reference.attacks.size, 635);
  const notes = [...soundingNotes(score)];
  for (const bar of ["1", "22"]) {
    const chord = notes.filter(({ measure, note }) => measure.number === bar && note.offsetTicks === 0);
    assert.deepEqual(chord.map(({ pitch }) => pitch).sort(), [55, 62, 70, 79]);
    if (bar === "22") assert.ok(chord.some(({ note }) => note.notations.some(({ kind }) => kind === "fermata")));
  }
  assert.deepEqual(scoreOnly, [{ scoreTick: 4032, tick: 20160, midiPitch: 74 }]);
  const beat = notes.filter(({ measure, note }) => measure.number === "11" && note.offsetTicks === 192);
  assert.deepEqual(beat.map(({ pitch, note }) => [pitch, note.voice, note.durationTicks]),
    [[75, "1", 0], [74, "1", 36], [65, "2", 48], [56, "3", 48]]);
  assert.equal(beat[0].note.grace?.type, "16th");
  assert.deepEqual(beat.slice(0, 2).map(({ note }) => note.notations.find(({ kind }) => kind === "slur")?.attributes.type),
    ["start", "stop"]);
  // The XML marks the short F-sharp5 in the second bar independently of the trill in voice 3.
  const xml = new DOMParser().parseFromString(readMxlMusicXml(readCorpusFile(movement.score)), "application/xml");
  const first = xml.getElementsByTagName("measure")[1].getElementsByTagName("note")[0];
  assert.deepEqual(["step", "alter", "octave", "type"].map((name) => first.getElementsByTagName(name)[0].textContent),
    ["F", "1", "5", "quarter"]);
  assert.equal(first.getElementsByTagName("staccatissimo").length, 1);
  verifyIntervals(selection, [
    [2, 480, 72, 74, 12], [3, 1860, 72, 74, 4], [4, 240, 78, 79, 16], [5, 240, 77, 79, 12],
    [8, 1440, 73, 74, 24], [9, 840, 70, 72, 4], [12, 1680, 74, 75, 12], [13, 1740, 72, 74, 4],
    [14, 1200, 71, 72, 20], [16, 1680, 77, 79, 12], [21, 1800, 78, 79, 6],
  ], 1, ([start, pitch, end]) => {
    if (start === 1920 && pitch === 78) return [[1920, 78, 2077]];
    if (start === 20160 && pitch === 74) return [[20160, 75, 20279], [20280, 74, 20338]];
    return [[start, pitch, end - 1]];
  });
});

test("BWV 1006 Loure reproduces all nine trills in both passes and preserves the native return tempo", () => {
  const selection = edition("bwv1006-loure");
  const { score, bytes, performedScore, reference, scoreOnly, midiOnly } = selection;
  assert.deepEqual(score.measures.filter((m) => m.repeatEnd).map((m) => m.number), ["11", "24"]);
  assert.equal(performedScore.measures.length, 52);
  const notes = [...soundingNotes(score)];
  assert.deepEqual(notes.filter(({ measure }) => measure.number === "0")
    .map(({ note, pitch }) => [note.offsetTicks, pitch, note.durationTicks]), [[0, 71, 12], [12, 83, 24]]);
  // P 967 and the electronic edition share two trills absent from Dörffel p. 52.
  assert.deepEqual(notes.filter(({ measure, note }) => ["15", "16"].includes(measure.number) &&
    note.notations.some(({ kind }) => kind === "trill-mark")).map(({ note }) => note.pitch),
  [{ step: "E", alter: 1, octave: 5 }, { step: "D", alter: 1, octave: 5 }]);
  assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 80 }]);
  let tick = 0;
  const tempos = parseMidi(bytes).tracks[0].flatMap((event) => {
    tick += event.deltaTime;
    return event.type === "setTempo" ? [[tick, event.microsecondsPerBeat]] : [];
  });
  assert.deepEqual(tempos, [[0, 750002], [100800, 375000]]);
  assert.equal(reference.end, 138240);
  assert.equal(reference.attacks.size, 694);
  assert.equal(midiOnly.length, 118);
  assert.deepEqual(scoreOnly, []);
  verifyIntervals(selection, [
    [1, 960, 78, 80, 8], [2, 1920, 75, 76, 8], [12, 1440, 80, 81, 8], [14, 960, 80, 81, 4],
    [15, 480, 77, 78, 8], [16, 0, 75, 76, 12], [20, 2400, 81, 83, 6], [22, 2400, 73, 75, 6],
    [24, 480, 75, 76, 8],
  ], 2, ([start, pitch, end]) => [[start, pitch, end - 1]]);
});
