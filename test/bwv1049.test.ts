import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DOMParser, XMLSerializer, type Element } from "@xmldom/xmldom";
import { strFromU8, unzipSync } from "fflate";
import { parseMidi } from "midi-file";
import { isTier1Movement, movements, performanceForMovement, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { importMxl, readMxlMusicXml } from "../src/import-mxl.js";
import { soundingNotes, type ScoreIR } from "../src/score-ir.js";

function entry(id: string) {
  const movement = movements.find((m) => m.id === "bwv1049-" + id);
  assert.ok(movement && isTier1Movement(movement));
  return movement;
}

function bar(score: ScoreIR, part: string, number: number) {
  return [...soundingNotes(score)].filter(({ note, measure }) => note.partId === part && measure.number === String(number));
}

test("BWV 1049 archives only the musical score and its native MIDI events", () => {
  const read = (name: string) => readFileSync(new URL(name, entry("andante").score.url));
  for (const [stem, directMxl] of [["studio-andante", "studio-andante"],
    ["andante-m41", "andante-m41-studio"], ["studio-presto", "studio-presto"]]) {
    const project = unzipSync(read(`${stem}.mscz`));
    const files = Object.keys(project);
    assert.ok(files.every((name) => !/^Thumbnails\//i.test(name)), stem);
    const score = files.find((name) => name.endsWith(".mscx"));
    assert.ok(score, stem);
    assert.match(strFromU8(project[score]), /<metaTag name="copyright">CC0 1\.0 Universal<\/metaTag>/);
    for (const name of files.filter((name) => /\.(?:mscx|mss|xml)$/.test(name))) {
      assert.doesNotMatch(strFromU8(project[name]), /<\/?(?:lyric\b|lyrics[\w-]*\b)|thumbnail\.png|Annotations:\s*CC[- ]BY[- ]SA/i, name);
    }

    const xml = readMxlMusicXml(read(`${directMxl}.mxl`));
    assert.match(xml, /<rights>CC0 1\.0 Universal<\/rights>/, directMxl);
    assert.doesNotMatch(xml, /<\/?lyric(?:-font|-language)?\b|<rights>[^<]*CC[- ]BY[- ]SA/i, directMxl);
    const midi = parseMidi(read(`${stem}.mid`));
    assert.ok(midi.tracks.every((track) => track.every(({ type }) => type !== "lyrics")), stem);
  }
});

test("BWV 1049 Andante changes only the four restored eighths in recorder I m. 41", () => {
  const parser = new DOMParser();
  const serializer = new XMLSerializer();
  const directory = entry("andante").score.url;
  const read = (name: string) => parser.parseFromString(readMxlMusicXml(readFileSync(new URL(name, directory))), "application/xml");
  const original = read("studio-andante.mxl");
  const corrected = read("andante-m41.mxl");
  function measure41(doc: typeof original) {
    const part = Array.from(doc.documentElement!.children).find((element) =>
      element.localName === "part" && element.getAttribute("id") === "P2");
    assert.ok(part);
    const measure = Array.from(part.children).find((element) =>
      element.localName === "measure" && element.getAttribute("number") === "41");
    assert.ok(measure);
    return measure;
  }

  const before = measure41(original);
  const after = measure41(corrected);
  const beforeNotes = Array.from(before.children).slice(2);
  const afterNotes = Array.from(after.children).slice(2);
  const studioNotes = Array.from(measure41(read("andante-m41-studio.mxl")).children).slice(2);
  const compact = (note: Element) => serializer.serializeToString(note).replace(/>\s+</g, "><");
  const originalQuarter = (step: string, alter: string, octave: number) => `<pitch><step>${step}</step>${alter}<octave>${octave}</octave></pitch>` +
    "<duration>4</duration><voice>1</voice><type>quarter</type><stem>down</stem>";
  assert.deepEqual(beforeNotes.map((note) => compact(note).replace(/^<note default-x="[\d.-]+" default-y="[\d.-]+">(.*)<\/note>$/, "$1")), [
    originalQuarter("B", "", 5), originalQuarter("C", "<alter>1</alter>", 6),
  ]);
  const restored = [
    ["B", "", 5, ""], ["C", "<alter>1</alter>", 6, ""],
    ["A", "", 5, "<accidental>natural</accidental>"], ["B", "", 5, ""],
  ] as const;
  assert.deepEqual(afterNotes.map(compact), restored.map(([step, alter, octave, accidental], index) => {
    const beam = ["begin", "continue", "continue", "end"][index];
    const slur = index % 2 ? "stop" : "start";
    return `<note><pitch><step>${step}</step>${alter}<octave>${octave}</octave></pitch>` +
      `<duration>2</duration><voice>1</voice><type>eighth</type>${accidental}<stem>down</stem>` +
      `<beam number="1">${beam}</beam><notations><slur type="${slur}" number="1"/></notations></note>`;
  }));
  for (const [index, note] of studioNotes.entries()) {
    note.removeAttribute("default-x");
    note.removeAttribute("default-y");
    const slur = note.getElementsByTagName("slur")[0];
    slur.removeAttribute("bezier-x");
    slur.removeAttribute("bezier-y");
    if (index === 0) note.getElementsByTagName("beam")[0].textContent = "begin";
  }
  assert.deepEqual(afterNotes.map(compact), studioNotes.map(compact),
    "Restored notes preserve the corrected Studio export apart from the beam seam and regenerated geometry");

  // Drop only the verified edit and its enclosing indentation. The full MusicXML,
  // including the first two notes, other staff content, and all layout, must agree.
  for (const [measure, tail] of [[before, beforeNotes], [after, afterNotes]] as const) {
    for (const note of tail) measure.removeChild(note);
    for (const child of Array.from(measure.childNodes)) {
      if (child.nodeType === 3 && /^\s*$/.test(child.nodeValue ?? "")) measure.removeChild(child);
    }
  }
  assert.ok(serializer.serializeToString(corrected) === serializer.serializeToString(original),
    "MusicXML outside the four restored eighths differs from the unedited Studio score");
});

for (const [id, tempo, notes, last] of [
  ["andante", 50, 1858, [83, 83, 75, 83, 75, 66, 47, 35, 47]],
  ["presto", 230, 6076, [79, 67, 67, 79, 71, 62, 43, 31, 43]],
] as const) {
  test(`BWV 1049 ${id} preserves the verified score and final fermatas`, () => {
    const movement = entry(id);
    const read = (name: string) => readFileSync(new URL(name, movement.score.url));
    const edition = importMxl(read(id === "andante" ? "andante-m41.mxl" : "studio-presto.mxl"));
    const score = readMovementScore(movement);
    assert.equal(movement.score.license, "CC0 1.0");
    assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: tempo }]);
    assert.equal(score.ticksPerQuarter, 4);
    assert.equal(performanceForMovement(score, movement).notes.length, notes);
    assert.equal(score.measures.flatMap((m) => m.events).some((e) => e.lyrics), false);

    const expected = edition.measures.map((m) => ({
      ...m, events: m.events.map((event) => {
        if (id === "andante" && m.number === "71" && ["P7", "P8", "P9"].includes(event.partId!)) {
          assert.deepEqual(event.notations, []);
          return { ...event, notations: [{ kind: "fermata", attributes: { type: "upright" }, text: "" }] };
        }
        return event;
      }),
    }));
    assert.deepEqual(score.measures, expected);
    const closing = [...soundingNotes(score)].filter(({ measure }) => measure === score.measures.at(-1));
    assert.deepEqual(closing.map(({ pitch }) => pitch), last);
    for (const { note, measure } of closing) {
      assert.equal(note.offsetTicks, 0);
      assert.equal(note.durationTicks, measure.durationTicks);
      assert.ok(note.notations.some((n) => n.kind === "fermata"));
    }
  });
}

test("BWV 1049 Andante follows Rust pp. 106–109 and the six recorder eighths in Am.B. 78", () => {
  const movement = entry("andante");
  const score = readMovementScore(movement);
  const pitches = (part: string, m: number) => bar(score, part, m).map(({ pitch }) => pitch);
  assert.equal(score.measures.length, 71);
  assert.ok(score.measures.every(({ durationTicks }) => durationTicks === 12));
  assert.deepEqual(pitches("P9", 1), [40, 52, 64]);
  for (const part of ["P1", "P2", "P4"]) assert.deepEqual(pitches(part, 6), [78, 76, 78, 79, 76, 78]);
  assert.equal(pitches("P5", 16).at(-1), 71);
  const trill = bar(score, "P4", 27).find(({ note }) => note.offsetTicks === 8);
  assert.ok(trill?.pitch === 83 && trill.note.notations.some((n) => n.kind === "trill-mark"));
  const original = importMxl(readFileSync(new URL("studio-andante.mxl", movement.score.url)));
  assert.deepEqual(bar(original, "P2", 41).map(({ pitch, note }) => [pitch, note.durationTicks]),
    [[82, 2], [85, 2], [83, 4], [85, 4]]);
  const restored = bar(score, "P2", 41);
  assert.deepEqual(restored.map(({ pitch }) => pitch), [82, 85, 83, 85, 81, 83]);
  for (const [i, { note }] of restored.entries()) {
    assert.deepEqual([note.offsetTicks, note.durationTicks], [2 * i, 2]);
    assert.equal(note.notations.find((n) => n.kind === "slur")?.attributes.type, i % 2 ? "stop" : "start");
  }
  const raw = readMxlMusicXml(readCorpusFile(movement.score));
  assert.doesNotMatch(raw, /<other-dynamics/);
  assert.equal((raw.match(/<dynamics\b/g) ?? []).length, 69);
});

test("BWV 1049 Presto preserves the quarter rests and the single D5 across the barline", () => {
  const score = readMovementScore(entry("presto"));
  assert.equal(score.measures.length, 244);
  assert.ok(score.measures.every(({ durationTicks }) => durationTicks === 16));
  for (const part of ["P7", "P9"]) {
    const first = score.measures[0].events.find((e) => e.partId === part);
    assert.ok(first?.kind === "rest" && first.durationTicks === 4);
    assert.equal(bar(score, part, 1)[0].note.offsetTicks, 4);
  }
  assert.deepEqual([bar(score, "P5", 5).at(-1)!, bar(score, "P5", 6)[0]].map(({ note, pitch }) =>
    [note.offsetTicks, pitch, note.durationTicks, note.tieStart, note.tieStop]),
  [[8, 74, 8, true, false], [0, 74, 4, false, true]]);
});
