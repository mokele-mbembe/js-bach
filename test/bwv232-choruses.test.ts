import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DOMParser, onErrorStopParsing } from "@xmldom/xmldom";
import { parseMidi, type MidiEvent } from "midi-file";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { orderMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { importMxl, readMxlMusicXml } from "../src/import-mxl.js";
import { soloMusicalVoice } from "../src/playback-asset.js";
import { midiPitch, type ScoreIR } from "../src/score-ir.js";

const ppq = 480;
const cases = [
  { code: "06", name: "gratias", bars: 46, quarters: 8, attacks: 2776, ties: 174, lyrics: 485,
    channels: [1, 2, 3, 4, 5, 6, 7, 0, 8, 12, 15, 2, 3, 4, 5, 6], port2: 12,
    shortened: { P5: 204 }, tempos: [[0, 150]], midiTempo: [[0, 400000], [172800, 800000], [176639, 400000]] },
  { code: "13", name: "incarnatus", bars: 49, quarters: 3, attacks: 1059, ties: 26, lyrics: 374,
    channels: [0, 3, 6, 7, 8, 10, 11, 12], port2: Infinity,
    shortened: { P1: 56, P2: 56, P8: 2 }, tempos: [], midiTempo: [[0, 500000], [69120, 1000000], [70559, 500000]] },
  { code: "14", name: "crucifixus", bars: 53, quarters: 6, attacks: 1226, ties: 27, lyrics: 307,
    channels: [0, 1, 3, 6, 10, 2, 13, 14, 15, 0], port2: 10,
    shortened: { P1: 108, P2: 108 }, tempos: [], midiTempo: [[0, 500000], [149760, 1000000], [152639, 500000]] },
  { code: "17", name: "confiteor", bars: 251, quarters: 4, attacks: 7096, ties: 260, lyrics: 1937,
    channels: [0, 2, 1, 3, 4, 5, 6, 7, 8, 12, 15, 2, 3, 4, 5, 6, 7], port2: 12,
    shortened: { P5: 411, P6: 408 }, tempos: [[0, 196], [480, 78], [584, 230]],
    midiTempo: [[0, 306122], [230400, 769231], [280320, 260870]] },
] as const;
type Piece = typeof cases[number];
type Syllable = [tick: number, text: string];

function absolute(track: MidiEvent[]) {
  let tick = 0;
  return track.map(({ deltaTime, ...event }) => ({ tick: tick += deltaTime, event }));
}

// The second port reuses channels. Pair within physical tracks, including
// the simultaneous D3 and A3 in the Gratias continuo at m. 28.
function readTrack(piece: Piece, track: MidiEvent[], index: number) {
  const active = new Map<number, number>();
  const holds: MidiHold[] = [], lyrics: Syllable[] = [];
  let port: number | undefined;
  for (const { tick, event } of absolute(track)) {
    if (event.type === "portPrefix") port = event.port;
    if (event.type === "lyrics") lyrics.push([tick, event.text]);
    if (event.type !== "noteOn" && event.type !== "noteOff") continue;
    assert.equal(port, index + 1 >= piece.port2 ? 1 : 0);
    assert.equal(event.channel, piece.channels[index]);
    const pitch = event.noteNumber;
    if (event.type === "noteOn" && event.velocity) {
      assert.ok(!active.has(pitch));
      active.set(pitch, tick);
    } else {
      const start = active.get(pitch);
      assert.ok(start !== undefined && start < tick);
      holds.push([start, pitch, tick + 1]); // Studio releases on the final occupied tick.
      active.delete(pitch);
    }
  }
  assert.equal(active.size, 0);
  return { holds: holds.sort(orderMidiHolds), lyrics };
}

function writtenTrack(score: ScoreIR, part: string, transpose: number) {
  const holds: MidiHold[] = [], lyrics: Syllable[] = [];
  const tied = new Map<number, MidiHold>();
  const staccato = new Set<number>(), legato = new Set<number>();
  const scale = ppq / score.ticksPerQuarter;
  const flute = score.parts?.find(p => p.id === part)?.name?.startsWith("Traverso");
  let ties = 0, inWord = false, slurred = false;
  for (const bar of score.measures) {
    for (const n of bar.events) {
      if (n.partId !== part || n.kind !== "note") continue;
      const start = (bar.startTick + n.offsetTicks) * scale;
      const end = start + n.durationTicks * scale;
      const key = midiPitch(n.pitch) + transpose;
      const hold = tied.get(key) ?? [start, key, end];
      assert.equal(n.tieStop, tied.has(key));
      if (n.tieStop) {
        assert.equal(hold[2], start);
        hold[2] = end;
        ties++;
      } else holds.push(hold);
      if (n.tieStart) tied.set(key, hold);
      else tied.delete(key);
      for (const mark of n.notations) {
        if (mark.kind === "articulations") staccato.add(start);
        if (flute && mark.kind === "slur") {
          assert.equal(mark.attributes.type, slurred ? "stop" : "start");
          slurred = !slurred;
        }
      }
      // Only attacks followed by another note under the same slur sustain fully.
      if (slurred) legato.add(start);
      for (const { elements: [syllable, text] } of n.lyrics ?? []) {
        assert.ok(syllable.kind === "syllabic" && text.kind === "text");
        assert.equal(inWord, syllable.text === "middle" || syllable.text === "end");
        inWord = syllable.text === "begin" || syllable.text === "middle";
        lyrics.push([start, text.text + (inWord ? "" : " ")]);
      }
    }
  }
  assert.deepEqual([tied.size, slurred, inWord], [0, false, false]);
  const studio = holds.map(([start, pitch, end]): MidiHold => {
    const span = end - start;
    if (staccato.has(start)) {
      assert.equal(span, ppq / 2);
      return [start, pitch, start + span / 2];
    }
    if (flute && !legato.has(start)) return [start, pitch, start + span * 95 / 100];
    return [start, pitch, end];
  });
  const shortened = studio.filter((note, i) => note[2] < holds[i][2]).length;
  return { holds: holds.sort(orderMidiHolds), studio: studio.sort(orderMidiHolds), lyrics, ties, shortened, legato };
}

// Invert the three written tempo segments without using the player's clock.
function tickAt(piece: Piece, seconds: number) {
  let quarter = 0, rate = 120;
  for (const [at, bpm] of piece.tempos) {
    const span = (at - quarter) * 60 / rate;
    if (seconds < span) break;
    seconds -= span;
    quarter = at;
    rate = bpm;
  }
  const tick = (quarter + seconds * rate / 60) * ppq;
  assert.ok(Math.abs(tick - Math.round(tick)) < 1e-7);
  return Math.round(tick);
}

for (const piece of cases) {
  test(`BWV 232 ${piece.code} verifies every release, tie, syllable and solo against the printed reading and Studio`, () => {
    const movement = movements.find(m => m.workId === "bwv232" && m.score?.file === piece.name + ".mxl");
    assert.ok(movement && isTier1Movement(movement));
    const read = (suffix: string) => readFileSync(new URL(piece.name + "-studio." + suffix, movement.score.url));
    const score = readMovementScore(movement);
    const decoded = decodeScoreIR(encodeScoreIR(score));
    assert.deepEqual(decoded, score);
    const control = importMxl(read("mxl"));
    assert.deepEqual(decoded.measures.map(m => m.figuredBass), control.measures.map(m => m.figuredBass));
    assert.equal(decoded.measures.flatMap(m => m.figuredBass ?? []).length, piece.code === "06" ? 174 : 0);
    assert.equal(score.measures.length, piece.bars);
    const barTicks = piece.quarters * score.ticksPerQuarter;
    assert.ok(score.measures.every((m, i) => m.startTick === i * barTicks && m.durationTicks === barTicks));
    assert.deepEqual(score.tempoChanges.map(t => [t.tick / score.ticksPerQuarter, t.beatsPerMinute]), piece.tempos);
    const xml = new DOMParser({ onError: onErrorStopParsing }).parseFromString(
      readMxlMusicXml(readCorpusFile(movement.score)), "application/xml");
    const marks = Array.from(xml.getElementsByTagName("articulations"));
    assert.equal(marks.length, piece.code === "13" ? 114 : 0);
    assert.ok(marks.every(node => node.children.length === 1 && node.children[0].localName === "staccato"));

    const midi = parseMidi(readCorpusFile(movement.referenceMidi));
    const original = parseMidi(read("mid"));
    assert.deepEqual(midi.header, { format: 1, numTracks: piece.channels.length, ticksPerBeat: ppq });
    assert.deepEqual(midi.header, original.header);
    assert.deepEqual(midi.tracks.flatMap(t => absolute(t).flatMap(({ tick, event }) =>
      event.type === "setTempo" ? [[tick, event.microsecondsPerBeat]] : [])), piece.midiTempo);
    const performance = performanceForMovement(decoded, movement);
    assert.equal(performance.notes.length, piece.attacks);
    assert.equal(tickAt(piece, performance.durationSeconds), piece.bars * piece.quarters * ppq);
    const shortened: Record<string, number> = {};
    const lyricChanges: [string, number, string, string][] = [];
    let ties = 0, syllables = 0;
    for (const [i, track] of midi.tracks.entries()) {
      const part = "P" + (i + 1);
      const transpose = (piece.code === "06" || piece.code === "17") && i < 4 ? 2 : 0;
      const line = writtenTrack(decoded, part, transpose);
      const actual = readTrack(piece, track, i);
      assert.deepEqual(actual.holds, line.studio, part);
      assert.deepEqual(actual.lyrics, line.lyrics, part);
      if (line.shortened) shortened[part] = line.shortened;
      ties += line.ties;
      syllables += line.lyrics.length;
      if (piece.code === "17" && (i === 4 || i === 5)) {
        assert.deepEqual([...line.legato], [475200, 475440, 475680, 478560, 478680, 478800]);
      } else assert.equal(line.legato.size, 0);
      const solo = soloMusicalVoice(performance, part, "movement");
      assert.deepEqual(solo.notes.map((n): MidiHold => [
        tickAt(piece, n.startSeconds), n.midiPitch, tickAt(piece, n.endSeconds),
      ]).sort(orderMidiHolds), line.holds, part);
      const old = readTrack(piece, original.tracks[i], i);
      assert.equal(old.lyrics.length, actual.lyrics.length);
      for (const [j, [at, text]] of old.lyrics.entries()) {
        const [start, revised] = actual.lyrics[j];
        assert.equal(start, at);
        if (text !== revised) lyricChanges.push([part, at, text, revised]);
      }
      for (const note of old.holds) {
        if (piece.code === "13" && i < 2 && note[0] === 43440) {
          assert.deepEqual(note, [43440, 79, 43560]);
          note[1] = 78;
        }
        if (piece.code === "14" && i === 0 && note[0] === 59520) {
          assert.deepEqual(note, [59520, 76, 60432]);
          note[1] = 72;
        }
      }
      assert.deepEqual(actual.holds, old.holds, part);
    }
    assert.deepEqual(lyricChanges, {
      "06": [["P15", 39840, "mus", "mus "]],
      "13": [["P6", 34560, "es, ", "est, "]],
      "14": [["P6", 113280, "pro", "pro "]],
      "17": [
        ["P12", 67200, "nam ", "num "], ["P12", 82560, "ram, ", "rum, "],
        ["P12", 120960, "mi", "mis"], ["P12", 295680, "num. ", "rum. "],
        ["P12", 408480, "vem", "ven"], ["P13", 252480, "ti", "tu"],
        ["P13", 443040, "ve", "ven"], ["P15", 435840, "vit", "vi"],
      ],
    }[piece.code]);
    if (piece.code === "13") {
      const continuo = decoded.measures[45].events.filter(e => e.partId === "P8");
      assert.deepEqual(continuo.flatMap(e => e.notations.filter(n => n.kind === "slur")
        .map(n => [e.offsetTicks, n.attributes.type])), [[2, "start"], [3, "stop"], [4, "start"], [5, "stop"]]);
    }
    assert.deepEqual(shortened, piece.shortened);
    assert.deepEqual([ties, syllables], [piece.ties, piece.lyrics]);
  });
}
