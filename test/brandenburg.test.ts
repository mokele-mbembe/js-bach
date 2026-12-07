import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseMidi, writeMidi, type MidiEvent } from "midi-file";
import { isTier1Movement, movements, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { verifyPartMidiAttacks } from "../scripts/part-source-attacks.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { importMusicXml } from "../src/import-mxl.js";
import { midiPitch, soundingNotes, type ScoreIR } from "../src/score-ir.js";

const collection = "Brandenburg Concertos";
const worksInBatch = works.filter((work) => work.collection === collection);
const scores = movements.filter((movement) => worksInBatch.some(({ workId }) => movement.workId === workId));

test("the six Brandenburg concertos preserve all 19 catalogue positions", () => {
  assert.deepEqual(worksInBatch.map(({ workId, genre, movements }) => [workId, genre, movements.length]), [
    ["bwv1046", "concerto", 4], ["bwv1047", "concerto", 3], ["bwv1048", "concerto", 3],
    ["bwv1049", "concerto", 3], ["bwv1050", "concerto", 3], ["bwv1051", "concerto", 3],
  ]);
  for (const work of worksInBatch) {
    const first = work.movements.find(({ availability }) => availability === "playable");
    assert.equal(work.defaultMovementId, first?.movementId, work.workId);
    for (const movement of work.movements) {
      if (movement.availability === "playable") {
        assert.equal(movement.verification?.tier, 1, movement.id);
        assert.ok(movement.referenceMidi?.partTracks?.length, movement.id);
      } else {
        assert.equal(movement.score, undefined, movement.id);
        assert.ok(movement.verification?.tier === 3 && movement.verification.pending.every(({ measure }) => measure), movement.id);
      }
    }
  }
});

test("the admitted Brandenburg scores preserve their Score IR and have reviewed source fields", () => {
  assert.ok(scores.length > 0);
  for (const movement of scores) {
    assert.ok(isTier1Movement(movement), movement.id);
    const score = readMovementScore(movement, { onSourceFeatures: ({ features }) => {
      assert.deepEqual(features.filter(({ disposition }) => disposition === "unreviewed"), [], movement.id);
    } });
    assert.deepEqual(decodeScoreIR(encodeScoreIR(score)), score, movement.id);
  }
});

function writtenScore(id: string): ScoreIR {
  const movement = scores.find((entry) => entry.id === id);
  assert.ok(movement && isTier1Movement(movement), id);
  return readMovementScore(movement);
}

test("the source hunting horns and violino piccolo project the printed pitches once", () => {
  for (const [id, anchors] of [
    ["bwv1046-allegro", [["P1", 67, 60], ["P2", 60, 53], ["P7", 62, 65]]],
    ["bwv1046-adagio", [["P7", 70, 73]]],
  ] as const) {
    const notes = [...soundingNotes(writtenScore(id))];
    for (const [part, written, sounding] of anchors) {
      const attack = notes.find(({ note }) => note.partId === part && !note.tieStop && !note.grace);
      assert.ok(attack, `${id} ${part}`);
      assert.deepEqual([midiPitch(attack.note.pitch), attack.pitch], [written, sounding], `${id} ${part}`);
    }
  }
});

test("the BWV 1047 Rust trumpet opening maps written C4, E4 and G4 to one F transposition", () => {
  const notes = ["C", "E", "G"].map((step) =>
    `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice></note>`).join("");
  const score = importMusicXml(`<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Tromba in F</part-name></score-part></part-list>
    <part id="P1"><measure number="1"><attributes><divisions>1</divisions><transpose><diatonic>3</diatonic><chromatic>5</chromatic></transpose></attributes>
    ${notes}</measure></part></score-partwise>`);
  assert.deepEqual([...soundingNotes(decodeScoreIR(encodeScoreIR(score)))].map(({ note, pitch }) => [midiPitch(note.pitch), pitch]),
    [[60, 65], [64, 69], [67, 72]]);
});

test("BWV 1048 Adagio preserves just the two printed chords on all ten staves", () => {
  const score = writtenScore("bwv1048-adagio");
  assert.deepEqual(score.parts?.map(({ name }) => name), [
    "Violino I", "Violino II", "Violino III", "Viola I", "Viola II", "Viola III",
    "Violoncello I", "Violoncello II", "Violoncello III", "Violone",
  ]);
  assert.equal(score.measures.length, 1);
  const all = [...soundingNotes(score)];
  for (const [onset, written, bass] of [
    [0, [69, 64, 64, 69, 60, 48, 48, 48, 48, 48], 36],
    [2, [71, 66, 63, 63, 54, 55, 47, 47, 47, 47], 35],
  ] as const) {
    const chord = all.filter(({ note }) => note.offsetTicks === onset * score.ticksPerQuarter);
    assert.deepEqual(chord.map(({ note }) => midiPitch(note.pitch)), written);
    assert.deepEqual(chord.map(({ pitch }) => pitch), [...written.slice(0, -1), bass]);
    assert.ok(chord.every(({ note }) => note.durationTicks === 2 * score.ticksPerQuarter));
    assert.ok(chord.every(({ note }) => note.notations.some(({ kind }) => kind === "fermata") === (onset === 2)));
  }
  assert.equal(all.length, 20);
});

test("BWV 1051 retains the independent gamba, cello and low continuo registers", () => {
  for (const [id, first] of [
    ["bwv1051-allegro", [70, 70, 62, 53, 46, 34]],
    ["bwv1051-allegro-finale", [65, 65, 65, 62, 58, 46]],
  ] as const) {
    const score = writtenScore(id);
    assert.deepEqual(score.parts?.map(({ name }) => name), [
      "Viola da braccio I", "Viola da braccio II", "Viola da gamba I", "Viola da gamba II", "Violoncello", "Violone e Cembalo",
    ]);
    const notes = [...soundingNotes(score)];
    assert.deepEqual(score.parts?.map(({ id }) => notes.find(({ note }) => note.partId === id && !note.grace && !note.tieStop)?.pitch),
      first);
    assert.ok(score.measures.every(({ attributeChanges }) => !attributeChanges?.some(({ transposes }) => transposes?.length)));
  }
});

test("BWV 1051 finale restores the eighth pickup and retains the audited digital cadence", () => {
  const movement = scores.find(({ id }) => id === "bwv1051-allegro-finale");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const pickup = score.measures[0];
  const closing = score.measures.at(-1)!;
  assert.equal(pickup.implicit, true);
  assert.equal(pickup.durationTicks, score.ticksPerQuarter / 2);
  assert.equal(closing.durationTicks, 6 * score.ticksPerQuarter);

  const pitches = [70, 70, 65, 62, 46, 34];
  const closingChord = [...soundingNotes(score)].filter(({ measure, note }) =>
    measure === closing && note.notations.some(({ kind }) => kind === "fermata"));
  assert.deepEqual(closingChord.map(({ note, pitch }) => [note.partId, pitch]), pitches.map((pitch, index) => [`P${index + 1}`, pitch]));
  for (const { note } of closingChord) {
    assert.equal(note.durationTicks, 1.5 * score.ticksPerQuarter);
    assert.equal(note.offsetTicks + note.durationTicks, closing.durationTicks);
  }

  const { header, tracks } = parseMidi(readCorpusFile(movement.referenceMidi));
  assert.equal(header.ticksPerBeat, 480);
  const finalPairs = tracks.map((track) => {
    let tick = 0;
    return track.flatMap((event) => {
      tick += event.deltaTime;
      if (event.type !== "noteOn" && event.type !== "noteOff") return [];
      return [{ tick, pitch: event.noteNumber, attack: event.type === "noteOn" && event.velocity > 0 }];
    }).slice(-2);
  });
  // The native gate releases one tick before the digital score's dotted-quarter endpoint.
  assert.deepEqual(finalPairs, pitches.map((pitch) => [
    { tick: 747_120, pitch, attack: true }, { tick: 747_839, pitch, attack: false },
  ]));
});

test("physical tracks reject swaps and missing unisons that pooled pitch locations cannot detect", () => {
  const note = (partId: string, step: "C" | "D", offsetTicks: number) => ({
    kind: "note" as const, pitch: { step, alter: 0, octave: 5 }, partId, offsetTicks, durationTicks: 2,
    voice: "1", staff: 1, tieStart: false, tieStop: false, notations: [],
  });
  const score: ScoreIR = {
    partId: "P1", parts: [{ id: "P1" }, { id: "P2" }], ticksPerQuarter: 4, tempoChanges: [],
    measures: [{ number: "1", startTick: 0, durationTicks: 4, events: [note("P1", "C", 0), note("P1", "D", 2), note("P2", "D", 2)] }],
  };
  const tone = (pitch: number, delay: number): MidiEvent[] => [
    { type: "noteOn", deltaTime: delay, channel: 0, noteNumber: pitch, velocity: 64 },
    { type: "noteOff", deltaTime: 2, channel: 0, noteNumber: pitch, velocity: 0 },
  ];
  const tracks = [[...tone(72, 0), ...tone(74, 0)], tone(74, 2)];
  const encode = (tracks: MidiEvent[][]) =>
    Uint8Array.from(writeMidi({ header: { format: 1, numTracks: tracks.length, ticksPerBeat: 4 }, tracks }));
  const midi = encode(tracks);
  const baseline = [{ partId: "P1", track: 0, attacks: 2 }, { partId: "P2", track: 1, attacks: 1 }];
  verifyPartMidiAttacks(score, midi, {}, baseline);
  assert.throws(() => verifyPartMidiAttacks(score, midi, {}, baseline.map((row) => ({ ...row, track: 1 - row.track }))),
    /Missing written attacks/);
  assert.throws(() => verifyPartMidiAttacks(score, encode([tracks[0], []]), {}, baseline), /Missing written attacks in P2/);
});

test("a physical-track ornament exception locks the written anchor, attack and multiplicity", () => {
  const notes = `<note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration>
    <notations><ornaments><trill-mark/></ornaments></notations></note>`;
  const score = importMusicXml(`<score-partwise version="4.0"><part-list>
    <score-part id="P1"><part-name>Trill part</part-name></score-part><score-part id="P2"><part-name>Other part</part-name></score-part>
    </part-list><part id="P1"><measure number="1"><attributes><divisions>4</divisions></attributes>${notes}</measure></part>
    <part id="P2"><measure number="1"><attributes><divisions>4</divisions></attributes>
    <forward><duration>1</duration></forward><note><pitch><step>D</step><octave>5</octave></pitch><duration>3</duration></note>
    </measure></part></score-partwise>`);
  const noteOn = (deltaTime: number, noteNumber: number): MidiEvent => ({ type: "noteOn", channel: 0, velocity: 64, deltaTime, noteNumber });
  const noteOff = (deltaTime: number, noteNumber: number): MidiEvent => ({ type: "noteOff", channel: 0, velocity: 0, deltaTime, noteNumber });
  const firstTrack = [noteOn(0, 72), noteOn(1, 74), noteOff(1, 74), noteOff(2, 72)];
  const midi = (track: MidiEvent[]) => Uint8Array.from(writeMidi({ header: { format: 1, numTracks: 2, ticksPerBeat: 4 },
    tracks: [track, [noteOn(1, 74), noteOff(3, 74)]] }));
  const exact = { anchorTick: 0, anchorPitch: 72, attacks: [{ tick: 1, midiPitch: 74 }] };
  const baseline = (ornaments: typeof exact[]) => [{ partId: "P1", track: 0, attacks: 1, ornaments }, { partId: "P2", track: 1, attacks: 1 }];
  verifyPartMidiAttacks(score, midi(firstTrack), {}, baseline([exact]));
  assert.throws(() => verifyPartMidiAttacks(score, midi(firstTrack), {}, baseline([])), /Unexpected MIDI-only attacks in P1/);
  assert.throws(() => verifyPartMidiAttacks(score, midi(firstTrack), {}, baseline([{ ...exact, anchorTick: 1 }])), /match one written anchor/);
  assert.throws(() => verifyPartMidiAttacks(score, midi([noteOn(0, 72), noteOn(1, 74), noteOn(0, 74),
    noteOff(1, 74), noteOff(0, 74), noteOff(2, 72)]), {}, baseline([exact])), /must have multiplicity one/);
});

test("Brandenburg Node source recipes reproduce their locked outputs", () => {
  const recipes = new Map<string, Set<string>>();
  for (const { score, referenceMidi } of scores) {
    for (const asset of [score, referenceMidi]) {
      if (!asset?.conversion?.recipe.file.endsWith(".mjs")) continue;
      const url = new URL(asset.conversion.recipe.file, asset.url);
      const files = recipes.get(url.href) ?? new Set<string>();
      files.add(asset.file);
      recipes.set(url.href, files);
    }
  }
  assert.ok(recipes.size > 0);
  for (const [recipe, files] of recipes) {
    const directory = mkdtempSync(join(tmpdir(), "js-bach-brandenburg-recipe-"));
    try {
      execFileSync(process.execPath, [fileURLToPath(recipe), directory]);
      for (const file of files) {
        assert.deepEqual(readFileSync(join(directory, file)), readFileSync(new URL(file, recipe)), file);
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }
});
