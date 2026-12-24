import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseMidi, type MidiEvent } from "midi-file";
import { sha256 } from "../scripts/corpus-baseline.js";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import type { MidiHold } from "../scripts/strict-midi-holds.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { importMxl } from "../src/import-mxl.js";
import { soloMusicalVoice } from "../src/playback-asset.js";
import { midiPitch, type ScoreIR } from "../src/score-ir.js";

// The two ports reuse channel numbers. Compare each physical line independently,
// including coincident attacks by the singers and doubling instruments.
const lines = [
  // Name, port, channel, principals, tied continuations, syllables.
  ["Traverso 1",     0,  1, 212, 15,   0],
  ["Traverso 2",     0,  2, 212, 15,   0],
  ["Oboe d’amore 1", 0,  3, 212, 15,   0],
  ["Oboe d’amore 2", 0,  4, 225, 16,   0],
  ["Bassoon",        0,  0, 219,  3,   0],
  ["Violin 1",       0,  5, 212, 15,   0],
  ["Violin 2",       0,  8, 225, 16,   0],
  ["Viola",          0, 12, 275, 15,   0],
  ["Soprano",        0, 15, 213, 15, 130],
  ["Alto",           1,  0, 228, 15, 150],
  ["Tenor",          1,  1, 279, 14, 189],
  ["Bass",           1,  2, 218,  3, 134],
  ["Continuo",       1,  3, 321, 11,   0],
] as const;
const ppq = 480;
const barTicks = 8 * ppq;
const endTick = 59 * barTicks;
type Syllable = [tick: number, text: string];
const movement = movements.find(m => m.id === "bwv232-kyrie-eleison-ii");
assert.ok(movement && isTier1Movement(movement));
const score = decodeScoreIR(encodeScoreIR(readMovementScore(movement)));
const midi = parseMidi(readCorpusFile(movement.referenceMidi));

function timeline(track: MidiEvent[]) {
  let tick = 0;
  return track.map(({ deltaTime, ...event }) => ({ tick: tick += deltaTime, event }));
}

test("Kyrie II drops only the four silent second-voice cues and confines MIDI edits to the reviewed readings", () => {
  const read = (file: string) => readFileSync(new URL(file, movement.score.url));
  const preview = importMxl(read("Bach_BWV.232_03.mxl"));
  const cues = preview.measures.flatMap(bar => bar.events.flatMap(n =>
    n.kind === "note" && n.voice === "2" ? [[n.partId, bar.number, midiPitch(n.pitch),
      (bar.startTick + n.offsetTicks) * ppq / preview.ticksPerQuarter, n.durationTicks * ppq / preview.ticksPerQuarter]] : []));
  assert.deepEqual(cues, [
    ["P5", "15", 61, 55680, 480], ["P12", "15", 61, 55680, 480],
    ["P5", "20", 61, 74880, 480], ["P12", "20", 61, 74880, 480],
  ]);
  for (const id of ["P5", "P12"]) {
    for (let i = 14; i < 24; i++) {
      const events = score.measures[i].events.filter(e => e.partId === id);
      assert.deepEqual(events.map(e => [e.kind, e.durationTicks]), [["rest", 8 * score.ticksPerQuarter]]);
    }
  }

  // Removing cues shifts event indices. Resolve them before comparing continuo anchors.
  const figures = (source: ScoreIR) => source.measures.map(bar => bar.figuredBass?.map(bass =>
    ({ ...bass, anchorEvent: bar.events[bass.anchorEvent] })));
  assert.deepEqual(figures(score), figures(preview));

  const bytes = read("kyrie-studio.mid");
  assert.equal(sha256(bytes), JSON.parse(read("audit.json").toString())["03"].original.mid);
  const control = parseMidi(bytes);
  assert.deepEqual(control.header, midi.header);
  for (const [i, track] of control.tracks.entries()) {
    const part = "P" + (i + 1);
    const expected = timeline(track);
    if (part === "P4" || part === "P7") {
      // At m. 56 both parts double the alto on the same concert F sharp.
      for (const [tick, type] of [[213120, "noteOn"], [214079, "noteOff"]] as const) {
        const e = expected.find(row => row.tick === tick && row.event.type === type)?.event;
        assert.ok(e && e.type === type && e.noteNumber === 64);
        e.noteNumber = 66;
      }
    }
    for (const [id, tick, before, after] of [
      ["P9", 167040, "lr", "le"], ["P11", 72960, "lr", "le"], ["P11", 84000, "r", "ri"],
    ] as const) {
      if (part !== id) continue;
      const e = expected.find(row => row.tick === tick && row.event.type === "lyrics")?.event;
      assert.ok(e?.type === "lyrics" && e.text === before);
      e.text = after;
    }
    assert.deepEqual(timeline(midi.tracks[i]), expected, part);
  }
});

function studioLine(index: number) {
  const [, port, channel] = lines[index];
  const notes: MidiHold[] = [], lyrics: Syllable[] = [];
  const track = timeline(midi.tracks[index]);
  let active: [number, number] | undefined;
  let currentPort: number | undefined;
  for (const { tick, event } of track) {
    if (event.type === "portPrefix") currentPort = event.port;
    if (event.type === "lyrics") lyrics.push([tick, event.text]);
    if (event.type !== "noteOn" && event.type !== "noteOff") continue;
    assert.equal(currentPort, port);
    assert.equal(event.channel, channel);
    if (event.type === "noteOn" && event.velocity) {
      assert.equal(active, undefined);
      active = [tick, event.noteNumber];
    } else {
      assert.ok(active && active[0] < tick && active[1] === event.noteNumber);
      notes.push([...active, tick + 1]); // Studio releases on the final occupied tick.
      active = undefined;
    }
  }
  assert.equal(active, undefined);
  return { notes, lyrics };
}

// Count from the written events, independently of the compiler’s tie merging,
// pitch transposition, trill generation and conversion to seconds.
function writtenLine(score: ScoreIR, part: string) {
  const scale = ppq / score.ticksPerQuarter;
  const transpose = part === "P3" || part === "P4" ? -3 : 0;
  const principal: MidiHold[] = [], lyrics: Syllable[] = [];
  const slurs = new Set<number>(), trills = new Set<number>();
  const fermatas: number[] = [];
  let ties = 0, cursor = 0, tied = false, word = "";
  for (const bar of score.measures) {
    for (const n of bar.events.filter(e => e.partId === part)) {
      assert.equal(n.voice, "1");
      const start = (bar.startTick + n.offsetTicks) * scale;
      assert.equal(cursor, start);
      cursor += n.durationTicks * scale;
      if (n.kind === "rest") {
        assert.equal(tied, false);
        continue;
      }
      const key = midiPitch(n.pitch) + transpose;
      assert.equal(n.tieStop, tied);
      if (tied) {
        const last = principal.at(-1);
        assert.ok(last && last[1] === key && last[2] === start);
        last[2] = cursor;
        ties++;
      } else principal.push([start, key, cursor]);
      tied = n.tieStart;
      for (const mark of n.notations) {
        if (mark.kind === "fermata") fermatas.push(start);
        if (mark.kind === "slur" && mark.attributes.type === "start") slurs.add(start);
        if (mark.kind === "trill-mark") {
          assert.deepEqual(mark.attributes, { "start-note": "main", beats: "24" });
          assert.deepEqual([start, key, cursor], [44160, 60, 45600]);
          assert.deepEqual(n.pitch, part === "P4"
            ? { step: "D", alter: 1, octave: 4 } : { step: "B", alter: 1, octave: 3 });
          trills.add(start);
        }
      }
      for (const { elements } of n.lyrics ?? []) {
        const [syllable, text] = elements;
        assert.ok(syllable.kind === "syllabic" && text.kind === "text");
        if (word === "") assert.equal(syllable.text, "begin");
        else assert.ok(syllable.text === "middle" || syllable.text === "end");
        word += text.text;
        const end = syllable.text === "end";
        lyrics.push([start, text.text + (end ? " " : "")]);
        if (end) {
          assert.match(word, /^(?:Kyrie|eleison[,.]?)$/u);
          word = "";
        }
      }
    }
  }
  assert.equal(word, "");
  assert.equal(tied, false);
  assert.equal(cursor, endTick);
  assert.deepEqual(fermatas, [224640]);
  assert.equal(trills.size, part === "P4" || part === "P7" ? 1 : 0);
  const traverso = part === "P1" || part === "P2";
  if (traverso) assert.equal(slurs.size, 22);

  const studio: MidiHold[] = [], ornamented: MidiHold[] = [];
  for (const note of principal) {
    const [on, key, off] = note;
    if (trills.has(on)) {
      // Each trill spans one dotted half. Studio truncates both event offsets
      // and lengths in thousandths of that span before projecting onto MIDI.
      const span = off - on;
      const quantize = (i: number) => Math.floor(Math.floor(i * 1000 / 24) * span / 1000);
      for (let i = 0; i < 24; i++) {
        const pitch = key + i % 2;
        const attack = on + quantize(i);
        studio.push([attack, pitch, attack + quantize(1)]);
        ornamented.push([on + 60 * i, pitch, on + 60 * (i + 1)]);
      }
    } else {
      ornamented.push(note);
      // In each traverso, 22 slur starts sustain fully. Studio shortens the
      // other 190 intervals to 95% after joining all their tied segments.
      studio.push(traverso && !slurs.has(on) ? [on, key, on + (off - on) * 95 / 100] : note);
    }
  }
  return { principal, ornamented, studio, lyrics, ties };
}

function playerTick(seconds: number) {
  const tick = seconds * 172 * ppq / 60;
  assert.ok(Math.abs(tick - Math.round(tick)) < 1e-8);
  return Math.round(tick);
}

test("Kyrie II verifies 3,051 principals, 46 trill attacks and all 603 syllables across thirteen parts", () => {
  assert.deepEqual(midi.header, { format: 1, numTracks: 13, ticksPerBeat: ppq });
  assert.equal(score.measures.length, 59);
  assert.deepEqual(score.measures[0].attributeChanges?.[0].meters?.[0].groups, [{ beats: [4], beatType: 2 }]);
  const barLength = 8 * score.ticksPerQuarter;
  assert.ok(score.measures.every((m, i) => m.startTick === i * barLength && m.durationTicks === barLength));
  assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 172 }]);
  // All thirteen final fermatas start together. Studio halves the tempo
  // over the last whole note. The player uses the written half note = 86.
  const tempos = midi.tracks.flatMap(t => timeline(t).flatMap(({ tick, event }) =>
    event.type === "setTempo" ? [[tick, event.microsecondsPerBeat]] : []));
  assert.deepEqual(tempos, [[0, 348837], [224640, 697674], [226559, 348837]]);
  const plain = performanceForMovement(score, movement);
  const expanded = performanceForMovement(score, movement, { ornaments: true });
  assert.deepEqual([plain.notes.length, expanded.notes.length], [3051, 3097]);
  for (const [i, [name, , , count, ties, syllables]] of lines.entries()) {
    const part = "P" + (i + 1);
    const projected = writtenLine(score, part);
    assert.deepEqual([projected.principal.length, projected.ties, projected.lyrics.length], [count, ties, syllables], name);
    assert.deepEqual(studioLine(i), { notes: projected.studio, lyrics: projected.lyrics }, name);
    for (const [performance, expected] of [[plain, projected.principal], [expanded, projected.ornamented]] as const) {
      assert.equal(performance.voices?.[i].name, name);
      const solo = soloMusicalVoice(performance, part, "movement");
      assert.equal(playerTick(solo.durationSeconds), endTick);
      assert.ok(solo.notes.every(n => n.partId === part));
      assert.deepEqual(solo.notes.map(n => [playerTick(n.startSeconds), n.midiPitch, playerTick(n.endSeconds)]), expected, name);
    }
  }
});
