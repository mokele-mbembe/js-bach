import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DOMParser } from "@xmldom/xmldom";
import { parseMidi, writeMidi, type MidiEvent } from "midi-file";
import { isTier1Movement, movements, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { compareSourceAttacks } from "../scripts/source-attacks.js";
import { projectWrittenMidiHolds, readStrictMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { readMxlMusicXml } from "../src/import-mxl.js";
import { midiPitch, soundingNotes } from "../src/score-ir.js";

const plans = [
  {
    id: "bwv1049-andante", end: 102240, step: 30, trills: 25, extras: 543, shortened: 10,
    attacks: [234, 310, 290, 172, 201, 132, 173, 173, 173],
    tempos: [[0, 1200000], [100799, 1200000], [100800, 2399998]],
  },
  {
    id: "bwv1049-presto", end: 468480, step: 60, trills: 6, extras: 66, shortened: 37,
    attacks: [1311, 554, 547, 521, 747, 612, 651, 462, 671],
    tempos: [[0, 260870], [466559, 260870], [466560, 521740]],
  },
];

function timeline(events: MidiEvent[]) {
  let tick = 0;
  return events.map(({ deltaTime, ...event }) => ({ tick: tick += deltaTime, event }));
}

// Each attack on the first recorder track has its own CC2 at the same tick.
function firstRecorderBar41(notes: [pitch: number, length: number][]) {
  let tick = 57600;
  return notes.flatMap(([noteNumber, length]) => {
    const start = tick;
    tick += length;
    return [
      { tick: start, event: { type: "noteOn", channel: 3, noteNumber, velocity: 96, running: true } },
      { tick: start, event: { type: "controller", channel: 3, controllerType: 2, value: 96 } },
      { tick: tick - 1, event: { type: "noteOff", channel: 3, noteNumber, velocity: 0, byte9: true } },
    ];
  });
}

for (const plan of plans) {
  test(`${plan.id} retains every Studio event apart from the documented edits`, () => {
    const movement = movements.find(({ id }) => id === plan.id);
    assert.ok(movement && isTier1Movement(movement));
    const source = (file: string) => parseMidi(readFileSync(new URL(file, movement.referenceMidi.url)));
    const original = source(`studio-${movement.movementId}.mid`);
    const andante = movement.movementId === "andante";
    const edition = andante ? source("andante-m41.mid") : original;
    const reference = parseMidi(readCorpusFile(movement.referenceMidi));
    assert.deepEqual(edition.header, original.header);
    assert.deepEqual(reference.header, original.header);
    for (const [i, track] of original.tracks.entries()) {
      const before = timeline(track);
      const after = timeline(edition.tracks[i]);
      if (andante && i === 1) {
        const inBar = ({ tick }: { tick: number }) => tick >= 57600 && tick < 59040;
        assert.deepEqual(before.filter(inBar), firstRecorderBar41([[82, 240], [85, 240], [83, 480], [85, 480]]));
        assert.deepEqual(after.filter(inBar), firstRecorderBar41([
          [82, 240], [85, 240], [83, 240], [85, 240], [81, 240], [83, 240],
        ]));
        assert.deepEqual(after.filter((e) => !inBar(e)), before.filter((e) => !inBar(e)));
      } else if (andante) {
        assert.deepEqual(after, before, `Studio track ${i}`);
      }
      assert.deepEqual(timeline(reference.tracks[i]), after, `Reference track ${i}`);
    }
  });

  test(`${plan.id} accounts for every native interval in all nine Studio tracks`, () => {
    const movement = movements.find(({ id }) => id === plan.id);
    assert.ok(movement && isTier1Movement(movement));
    const score = readMovementScore(movement);
    const { header, tracks } = parseMidi(readCorpusFile(movement.referenceMidi));
    assert.deepEqual(header, { format: 1, numTracks: 9, ticksPerBeat: 480 });
    assert.deepEqual(score.parts?.map(({ id }) => id), ["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8", "P9"]);

    // The IR keeps the articulations container. Verify its child in the original XML
    // before attributing a short gate to staccatissimo.
    const doc = new DOMParser().parseFromString(readMxlMusicXml(readCorpusFile(movement.score)), "application/xml");
    const marks = Array.from(doc.getElementsByTagName("articulations"));
    assert.equal(marks.length, plan.shortened);
    for (const mark of marks) assert.deepEqual(Array.from(mark.children, (child) => child.localName), ["staccatissimo"]);

    let trills = 0;
    let extras = 0;
    let shortened = 0;
    for (const [track, events] of tracks.entries()) {
      const partId = `P${track + 1}`;
      const scoped = { ...score, measures: score.measures.map((m) => ({
        ...m, events: m.events.filter((e) => e.kind === "note" && e.partId === partId),
      })) };
      const midi = Uint8Array.from(writeMidi({ header: { ...header, numTracks: 1 }, tracks: [events] }));
      const { comparisonScore, reference, toMidiTick } = compareSourceAttacks(scoped, midi);
      // Each physical track becomes track zero here. Keep the original port and channel.
      const channel = [0, 3, 4, 5, 8, 12, 15, 2, 5][track];
      assert.deepEqual([...new Set(reference.attackStreams.values())], [`0:${track >= 7 ? 1 : 0}:${channel}`]);
      assert.equal(reference.end, plan.end);
      let tick = 0;
      assert.deepEqual(events.flatMap((event) => {
        tick += event.deltaTime;
        return event.type === "setTempo" ? [[tick, event.microsecondsPerBeat]] : [];
      }), track === 0 ? plan.tempos : []);

      const anchors = new Map([...soundingNotes(comparisonScore)].filter(({ note }) => !note.tieStop)
        .map((n) => [toMidiTick(n.measure.startTick + n.note.offsetTicks), n]));
      const written = projectWrittenMidiHolds(comparisonScore, 480);
      assert.equal(written.length, plan.attacks[track], partId);
      assert.equal(anchors.size, written.length);
      const expected: MidiHold[] = [];
      for (const { interval: [start, pitch, end] } of written) {
        const anchor = anchors.get(start);
        assert.ok(anchor && anchor.pitch === pitch);
        assert.equal(pitch, midiPitch(anchor.note.pitch) - (partId === "P8" ? 12 : 0));
        const signs = anchor.note.notations.map(({ kind }) => kind);
        const span = end - start;
        if (signs.includes("trill-mark")) {
          trills++;
          // The native trills begin on the principal. E and A have a whole-tone
          // upper neighbour here. Studio quantizes onset and gate independently.
          const upper = pitch + ([4, 9].includes(pitch % 12) ? 2 : 1);
          const quantize = (ticks: number) => Math.floor(Math.floor(ticks * 1000 / span) * span / 1000);
          assert.equal(span % (2 * plan.step), 0);
          for (let i = 0; i < span / plan.step; i++) {
            const onset = start + quantize(i * plan.step);
            expected.push([onset, i % 2 ? upper : pitch, onset + quantize(plan.step) - 1]);
            if (i) extras++;
          }
        } else if (signs.includes("articulations")) {
          shortened++;
          // Studio shortens the flute patches differently from strings and continuo.
          const gate = partId === "P2" || partId === "P3" ? 30 : 33;
          expected.push([start, pitch, start + Math.floor(span * gate / 100) - 1]);
        } else {
          expected.push([start, pitch, end - 1]);
        }
      }
      assert.deepEqual(readStrictMidiHolds(reference), expected, partId);
    }
    assert.deepEqual([trills, extras, shortened], [plan.trills, plan.extras, plan.shortened]);
  });
}
