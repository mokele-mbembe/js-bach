import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DOMParser, type Element } from "@xmldom/xmldom";
import { parseMidi, type MidiEvent } from "midi-file";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import type { MidiHold } from "../scripts/strict-midi-holds.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { importMxl, readMxlMusicXml } from "../src/import-mxl.js";
import { soloMusicalVoice } from "../src/playback-asset.js";
import { midiPitch, type ScoreIR } from "../src/score-ir.js";

const lines = [
  { name: "Violin 1",  channel: 4,  attacks: 116, ties: 9,  syllables: 0,   extensions: 0 },
  { name: "Violin 2",  channel: 0,  attacks: 108, ties: 8,  syllables: 0,   extensions: 0 },
  { name: "Soprano 1", channel: 7,  attacks: 118, ties: 14, syllables: 95,  extensions: 7 },
  { name: "Soprano 2", channel: 8,  attacks: 97,  ties: 7,  syllables: 84,  extensions: 2 },
  { name: "Alto",      channel: 10, attacks: 135, ties: 16, syllables: 96,  extensions: 3 },
  { name: "Tenor",     channel: 11, attacks: 144, ties: 12, syllables: 120, extensions: 1 },
  { name: "Bass",      channel: 3,  attacks: 115, ties: 18, syllables: 90,  extensions: 7 },
  { name: "Continuo",  channel: 12, attacks: 353, ties: 0,  syllables: 0,   extensions: 0 },
];
const ppq = 480;
const endTick = 45 * 8 * ppq;
type Syllable = [tick: number, text: string];

const movement = movements.find(m => m.id === "bwv232-credo-in-unum-deum");
assert.ok(movement && isTier1Movement(movement));
const { header, tracks } = parseMidi(readCorpusFile(movement.referenceMidi));
const score = decodeScoreIR(encodeScoreIR(readMovementScore(movement)));

function studioLine(track: MidiEvent[], channel: number) {
  const notes: MidiHold[] = [];
  const lyrics: Syllable[] = [];
  let tick = 0;
  let playing: [number, number] | undefined;
  for (const e of track) {
    tick += e.deltaTime;
    if (e.type === "portPrefix") assert.equal(e.port, 0);
    if (e.type === "lyrics") lyrics.push([tick, e.text]);
    if (e.type !== "noteOn" && e.type !== "noteOff") continue;
    assert.equal(e.channel, channel);
    if (e.type === "noteOn" && e.velocity) {
      assert.equal(playing, undefined, `Overlapping notes at tick ${tick}`);
      playing = [tick, e.noteNumber];
    } else {
      assert.ok(playing && playing[0] < tick && playing[1] === e.noteNumber, `Invalid release at tick ${tick}`);
      // Studio places note-off on the last occupied tick.
      notes.push([...playing, tick + 1]);
      playing = undefined;
    }
  }
  assert.equal(playing, undefined);
  assert.equal(tick, endTick);
  return { notes, lyrics };
}

// Each staff carries a single line. Merge ties directly from the written
// segments so the interval check is independent of the playback compiler.
function writtenLine(score: ScoreIR, xml: Element, partId: string) {
  const notes: MidiHold[] = [];
  const lyrics: Syllable[] = [];
  const fermatas: number[] = [];
  const bars = Array.from(xml.getElementsByTagName("measure"));
  assert.equal(xml.getAttribute("id"), partId);
  assert.equal(bars.length, 45);
  const scale = ppq / score.ticksPerQuarter;
  let tied = false;
  let ties = 0;
  let extensions = 0;
  for (const [i, bar] of score.measures.entries()) {
    const written = bar.events.filter(n => n.partId === partId);
    const source = Array.from(bars[i].getElementsByTagName("note"));
    assert.equal(source.length, written.length);
    assert.equal(bar.startTick * scale, i * 8 * ppq);
    assert.equal(bar.durationTicks * scale, 8 * ppq);
    for (const [j, note] of written.entries()) {
      const start = (bar.startTick + note.offsetTicks) * scale;
      const end = start + note.durationTicks * scale;
      const syllables = Array.from(source[j].getElementsByTagName("lyric"), lyric => {
        const syllabic = lyric.getElementsByTagName("syllabic")[0].textContent;
        const text = lyric.getElementsByTagName("text")[0].textContent;
        const extend = lyric.getElementsByTagName("extend").length;
        extensions += extend;
        // MIDI includes the word separator after a complete or final syllable.
        lyrics.push([start, text + (syllabic === "begin" ? "" : " ")]);
        return { number: "1", elements: [
          { kind: "syllabic", text: syllabic }, { kind: "text", text }, ...(extend ? [{ kind: "extend" }] : []),
        ] };
      });
      assert.deepEqual(note.lyrics ?? [], syllables, `${partId} m. ${bar.number}, event ${j + 1}`);
      assert.equal(note.kind === "note" && note.tieStop, tied);
      if (note.kind !== "note") continue;
      if (note.notations.some(n => n.kind === "fermata")) fermatas.push(start);
      const pitch = midiPitch(note.pitch);
      if (tied) {
        const previous = notes.at(-1)!;
        assert.equal(previous[1], pitch);
        assert.equal(previous[2], start);
        previous[2] = end;
        ties++;
      } else {
        notes.push([start, pitch, end]);
      }
      tied = note.tieStart;
    }
  }
  assert.equal(tied, false);
  return { notes, lyrics, ties, extensions, fermatas };
}

function playerTick(seconds: number) {
  const tick = seconds * 184 / 60 * ppq;
  assert.ok(Math.abs(tick - Math.round(tick)) < 1e-8);
  return Math.round(tick);
}

function timeline(events: MidiEvent[]) {
  let tick = 0;
  return events.map(({ deltaTime, ...event }) => ({ tick: tick += deltaTime, event }));
}

test("BWV 232 Credo preserves the 484 original syllables and limits changes to the three reviewed bars", () => {
  const control = (file: string) => readFileSync(new URL(file, movement.score.url));
  const mxl = control("credo-studio.mxl");
  const source = importMxl(mxl);
  const parts = new DOMParser().parseFromString(readMxlMusicXml(mxl), "application/xml").getElementsByTagName("part");
  const midi = parseMidi(control("credo-studio.mid"));
  assert.deepEqual(midi.header, header);
  const spelling = (s: ScoreIR) => s.measures[30].events
    .filter(n => n.partId === "P3" && [2, 14].includes(n.offsetTicks))
    .map(n => n.kind === "note" && n.pitch);
  assert.deepEqual(spelling(source), Array(2).fill({ step: "F", alter: 0, octave: 5 }));
  assert.deepEqual(spelling(score), [{ step: "E", alter: 1, octave: 5 }, { step: "F", alter: 1, octave: 5 }]);
  for (const [i, line] of lines.entries()) {
    const partId = `P${i + 1}`;
    const { notes, lyrics, ties } = writtenLine(source, parts[i], partId);
    assert.equal(lyrics.length, partId === "P5" ? 95 : line.syllables);
    assert.equal(ties, partId === "P5" ? 15 : line.ties);
    assert.deepEqual(studioLine(midi.tracks[i], line.channel), { notes, lyrics }, partId);
    const expected = timeline(midi.tracks[i]);
    if (partId === "P5") {
      // The downbeat A4 and its CC2 move together. The tied quarter keeps its original release.
      const pos = expected.findIndex(e => e.tick === 74880);
      assert.ok(pos >= 0);
      const attack = expected[pos].event;
      assert.ok(attack.type === "noteOn" && attack.noteNumber === 69);
      const cc = expected[pos + 1];
      assert.ok(cc.tick === 74880 && cc.event.type === "controller" && cc.event.controllerType === 2);
      expected[pos].tick = expected[pos + 1].tick = 72960;
      expected.splice(pos + 2, 0, { tick: 72960, event: { meta: true, type: "lyrics", text: "u" } });
    } else if (partId === "P3") {
      // The E sharp keeps its sound. Only the final quarter on "in" moves up a semitone.
      for (const [at, type] of [[118560, "noteOn"], [119039, "noteOff"]] as const) {
        const note = expected.find(e => e.tick === at && e.event.type === type)?.event;
        assert.ok(note && note.type === type && note.noteNumber === 77);
        note.noteNumber = 78;
      }
    } else if (partId === "P6") {
      // Finish "cre-do" on D4 after the slurred pair F sharp and E.
      const pos = expected.findIndex(e => e.tick === 163680 && e.event.type === "lyrics");
      assert.ok(pos >= 0);
      const [syllable] = expected.splice(pos, 1);
      assert.deepEqual(syllable.event, { meta: true, type: "lyrics", text: "do " });
      const cc = expected.findIndex(e => e.tick === 164160 && e.event.type === "controller");
      assert.ok(cc > pos);
      expected.splice(cc + 1, 0, { ...syllable, tick: 164160 });
    }
    assert.deepEqual(timeline(tracks[i]), expected, partId);
  }
});

test("BWV 232 Credo verifies 1,186 intervals, 84 ties and 485 lyric anchors across all eight parts", () => {
  const doc = new DOMParser().parseFromString(readMxlMusicXml(readCorpusFile(movement.score)), "application/xml");
  const parts = doc.getElementsByTagName("part");
  assert.deepEqual(header, { format: 1, numTracks: 8, ticksPerBeat: ppq });
  assert.equal(parts.length, 8);
  assert.equal(score.measures.length, 45);
  assert.deepEqual(score.measures[0].attributeChanges?.[0].meters?.[0].groups, [{ beats: [4], beatType: 2 }]);
  // The player keeps half note = 92. Studio slows briefly at the staggered
  // fermatas of m. 45 without changing the note positions on its tick grid.
  assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 184 }]);
  const playback = performanceForMovement(score, movement);
  assert.deepEqual(performanceForMovement(score, movement, { ornaments: true }), playback);
  assert.equal(playback.notes.length, 1186);
  assert.equal(playerTick(playback.durationSeconds), endTick);
  assert.deepEqual(playback.voices?.map(v => v.name), lines.map(line => line.name));
  for (const [i, line] of lines.entries()) {
    const partId = `P${i + 1}`;
    const tempos = timeline(tracks[i]).flatMap(({ tick, event }) =>
      event.type === "setTempo" ? [[tick, event.microsecondsPerBeat]] : []);
    assert.deepEqual(tempos, i === 0 ? [[0, 326087], [168960, 652173], [169439, 326087], [170880, 652173], [172799, 326087]] : []);
    const { notes, lyrics, ties, extensions, fermatas } = writtenLine(score, parts[i], partId);
    assert.deepEqual([notes.length, lyrics.length, ties, extensions], [line.attacks, line.syllables, line.ties, line.extensions]);
    assert.deepEqual(fermatas, [partId === "P7" ? 168960 : 170880]);
    assert.deepEqual(studioLine(tracks[i], line.channel), { notes, lyrics }, partId);
    const solo = soloMusicalVoice(playback, partId, "movement");
    assert.ok(solo.notes.every(n => n.partId === partId));
    assert.deepEqual(solo.notes.map(n => [playerTick(n.startSeconds), n.midiPitch, playerTick(n.endSeconds)]), notes, line.name);
  }
});
