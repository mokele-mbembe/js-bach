import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMidi, writeMidi, type MidiEvent } from "midi-file";
import { conversionFiles, isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { compareSourceAttacks } from "../scripts/source-attacks.js";
import { projectWrittenMidiHolds, readStrictMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { readMxlMusicXml } from "../src/import-mxl.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { midiPitch, soundingNotes } from "../src/score-ir.js";

const plans = [
  {
    id: "allegro", start: 0, end: 261_120, tempo: 100,
    tempos: [[0, 599999], [260400, 1199998], [261119, 599999]],
    principals: [1418, 1306, 1175, 1151, 1133, 1110, 1038, 1035, 1033, 1015, 1015],
  },
  {
    id: "allegro-finale", start: 267_840, end: 544_320, tempo: 130,
    tempos: [[0, 461538]],
    principals: [1740, 1384, 1324, 1570, 1476, 1398, 1204, 1204, 1204, 1204, 1204],
  },
];

function entry(id: string) {
  const movement = movements.find(m => m.id === "bwv1048-" + id);
  assert.ok(movement && isTier1Movement(movement) && movement.referenceMidi.conversion);
  const files = conversionFiles(movement.referenceMidi.url, movement.referenceMidi.conversion);
  const source = (file: string) => {
    const asset = files.find(f => f.file === file);
    assert.ok(asset, file);
    return parseMidi(readCorpusFile(asset));
  };
  return { movement, source };
}

test("BWV 1048 re-export changes only three attack/release pairs across the complete concerto", () => {
  const { source } = entry("allegro");
  const original = source("studio-5090058.mid");
  const revised = source("rust-5090058.mid");
  const changes = [];
  for (const [track, events] of original.tracks.entries()) {
    let tick = 0;
    for (const [i, event] of events.entries()) {
      tick += event.deltaTime;
      const after = revised.tracks[track][i];
      if ((event.type === "noteOn" || event.type === "noteOff") &&
          after.type === event.type && after.noteNumber !== event.noteNumber) {
        changes.push([track, tick, event.type, event.noteNumber, after.noteNumber]);
        event.noteNumber = after.noteNumber;
      }
    }
  }
  assert.deepEqual(changes, [
    [0, 343440, "noteOn", 73, 72], [0, 343559, "noteOff", 73, 72],
    [0, 447120, "noteOn", 73, 72], [0, 447239, "noteOff", 73, 72],
    [8, 19440, "noteOn", 50, 62], [8, 19919, "noteOff", 50, 62],
  ]);
  assert.deepEqual(revised, original);
});

function noteEvents(events: MidiEvent[], start: number, end: number) {
  let tick = 0;
  return events.flatMap(event => {
    tick += event.deltaTime;
    if (tick < start || tick >= end || (event.type !== "noteOn" && event.type !== "noteOff")) return [];
    return [[tick - start, event.type, event.channel, event.noteNumber, event.velocity]];
  });
}

for (const plan of plans) {
  test(`BWV 1048 ${plan.id} retains all eleven Studio tracks, gates, and bass octaves`, () => {
    const { movement, source } = entry(plan.id);
    const edition = source("rust-5090058.mid");
    const { header, tracks } = parseMidi(readCorpusFile(movement.referenceMidi));
    assert.deepEqual(header, { format: 1, numTracks: 11, ticksPerBeat: 480 });
    assert.deepEqual(header, edition.header);
    const first = plan.id === "allegro";
    const score = readMovementScore(movement);
    assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: plan.tempo }]);
    assert.equal(score.measures.length, first ? 137 : 48);
    const playback = performanceForMovement(score, movement);
    assert.equal(playback.notes.length, first ? 12_429 : 14_912);
    const decorated = performanceForMovement(decodeScoreIR(encodeScoreIR(score)), movement, { ornaments: true });
    assert.equal(decorated.notes.length, first ? 12_457 : 14_912);
    assert.equal(decorated.durationSeconds, playback.durationSeconds);
    assert.deepEqual(score.parts?.map(part => part.id), tracks.map((_, i) => `P${i + 1}`));

    // The IR retains the articulation container. Check the actual mark in MusicXML.
    const xml = readMxlMusicXml(readCorpusFile(movement.score));
    assert.equal((xml.match(/<staccatissimo\b/g) ?? []).length, first ? 18 : 0);
    const trills = [];
    let shortened = 0;
    let bass: MidiHold[] = [];
    for (const [track, events] of tracks.entries()) {
      const partId = `P${track + 1}`;
      assert.deepEqual(noteEvents(events, 0, Infinity), noteEvents(edition.tracks[track], plan.start, plan.end), partId);
      let tick = 0;
      assert.deepEqual(events.flatMap(event => {
        tick += event.deltaTime;
        return event.type === "setTempo" ? [[tick, event.microsecondsPerBeat]] : [];
      }), track === 0 ? plan.tempos : []);
      assert.equal(tick, plan.end - plan.start);
      const scoped = { ...score, measures: score.measures.map(m => ({
        ...m, events: m.events.filter(e => e.kind === "note" && e.partId === partId),
      })) };
      const bytes = Uint8Array.from(writeMidi({ header: { ...header, numTracks: 1 }, tracks: [events] }));
      const { comparisonScore, reference, toMidiTick } = compareSourceAttacks(scoped, bytes);
      const port = track < 5 ? 0 : track < 10 ? 1 : 2;
      const channel = [0, 3, 6, 10, 13][track % 5];
      assert.deepEqual([...new Set(reference.attackStreams.values())], [`0:${port}:${channel}`]);
      const native = readStrictMidiHolds(reference);
      assert.deepEqual(decorated.notes.filter(n => n.voiceId === partId).map(n => n.midiPitch),
        native.map(([, pitch]) => pitch), partId);
      if (track === 9) bass = native;
      if (track === 10) assert.deepEqual(native, bass.map(([on, key, off]) => [on, key + 12, off]));

      const anchors = new Map([...soundingNotes(comparisonScore)].filter(({ note }) => !note.tieStop)
        .map(({ measure, note }) => [toMidiTick(measure.startTick + note.offsetTicks), note]));
      const written = projectWrittenMidiHolds(comparisonScore, 480);
      assert.equal(written.length, plan.principals[track]);
      assert.equal(anchors.size, written.length);
      assert.deepEqual(playback.notes.filter(n => n.voiceId === partId).map(n => n.midiPitch),
        written.map(n => n.interval[1]));
      const expected: MidiHold[] = [];
      for (const { interval: [on, key, end] } of written) {
        const note = anchors.get(on);
        assert.ok(note && midiPitch(note.pitch) === key, `${partId} at ${on}`);
        const signs = note.notations.map(n => n.kind);
        if (signs.includes("trill-mark")) {
          const span = end - on;
          const upper = key + (key === 76 ? 2 : 1);
          trills.push([partId, on, key, upper, span]);
          // Studio rounds offsets and lengths independently in thousandths of the written duration.
          const quantize = (ticks: number) => Math.floor(Math.floor(ticks * 1000 / span) * span / 1000);
          for (let i = 0; i < span / 60; i++) {
            const start = on + quantize(i * 60);
            expected.push([start, i % 2 ? upper : key, start + quantize(60) - 1]);
          }
        } else if (signs.includes("articulations")) {
          shortened++;
          assert.equal(end - on, 240);
          expected.push([on, key, on + 78]); // 33% staccatissimo gate, one tick early.
        } else {
          expected.push([on, key, end - 1]);
        }
      }
      assert.deepEqual(native, expected, partId);
    }
    assert.equal(shortened, first ? 18 : 0);
    assert.deepEqual(trills, first ? [
      ["P1", 137040, 76, 78, 360], ["P1", 146640, 73, 74, 360],
      ["P2", 137040, 76, 78, 360], ["P2", 146640, 70, 71, 360],
      ["P3", 137040, 76, 78, 360], ["P3", 146640, 66, 67, 240],
    ] : []);
  });
}

test("BWV 1048 keeps the pickup, three cello D4s, dotted closing G2 and both finale reprises", () => {
  const first = readMovementScore(entry("allegro").movement);
  const unit = first.ticksPerQuarter;
  assert.equal(first.measures[0].durationTicks, unit / 2);
  assert.equal(first.measures[136].durationTicks, 3.5 * unit);
  for (const part of ["P7", "P8", "P9"]) {
    const cello = first.measures[11].events.find(e => e.partId === part);
    assert.ok(cello?.kind === "note" && cello.offsetTicks === 0 && cello.durationTicks === unit);
    assert.deepEqual(cello.pitch, { step: "D", alter: 0, octave: 4 });
  }
  const closing = first.measures[136].events.filter(e => e.notations.some(n => n.kind === "fermata"));
  assert.deepEqual(closing.map(n => n.partId), first.parts?.map(p => p.id));
  assert.ok(closing.every(n => n.offsetTicks === 2 * unit && n.durationTicks === 1.5 * unit));
  const g2 = closing.find(n => n.partId === "P7");
  assert.ok(g2?.kind === "note");
  assert.deepEqual(g2.pitch, { step: "G", alter: 0, octave: 2 });

  const { movement } = entry("allegro-finale");
  const score = readMovementScore(movement);
  const { performedScore } = compareSourceAttacks(score, readCorpusFile(movement.referenceMidi));
  const numbers = score.measures.map(m => m.number);
  const a = numbers.slice(0, 12), b = numbers.slice(12);
  assert.deepEqual(performedScore.measures.map(m => m.number), [...a, ...a, ...b, ...b]);
  for (const visit of [27, 63]) {
    const m = performedScore.measures[visit - 1];
    assert.equal(m.number, "15");
    const c5 = m.events.find(e => e.partId === "P1" && e.offsetTicks === 1.5 * score.ticksPerQuarter);
    assert.ok(c5?.kind === "note" && c5.durationTicks === score.ticksPerQuarter / 4);
    assert.deepEqual(c5.pitch, { step: "C", alter: 0, octave: 5 });
  }
});
