import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { parseMidi } from "midi-file";

const directory = new URL("./", import.meta.url);
const output = process.argv[2] ?? fileURLToPath(directory);
const parser = new DOMParser({ onError: onErrorStopParsing });
const parse = (text) => parser.parseFromString(text, "application/xml");
const serialize = (node) => new XMLSerializer().serializeToString(node);
const children = (node, name) => Array.from(node.children).filter((child) => child.localName === name);
const elements = (node, name) => Array.from(node.getElementsByTagName(name));
const zip = (entries) => zipSync(entries, { level: 9, mtime: new Date(2000, 0, 1) });
const rights = "CC0 1.0 Universal";

function one(node, name) {
  const items = children(node, name);
  assert.equal(items.length, 1, name);
  return items[0];
}

function locked(file, hash) {
  const bytes = readFileSync(new URL(file, directory));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), hash, file);
  return bytes;
}

// Rust p. 108 and Am.B. 78, PDF p. 22, give three slurred pairs in Flute 1.
// Preserve the first pair. Restore beats 2 and 3 in the native engraving
// before asking Studio to export both formats. Never derive MIDI from the IR.
function correctAndante(bytes) {
  const entries = unzipSync(bytes);
  const file = "Bach_BWV.1049_2.mscx";
  const original = strFromU8(entries[file]);
  const score = one(parse(original).documentElement, "Score");
  const staff = children(score, "Staff")[1];
  assert.equal(staff.getAttribute("id"), "2");
  const voice = one(children(staff, "Measure")[40], "voice");
  const chords = children(voice, "Chord");
  const fields = (chord) => [one(chord, "durationType").textContent,
    one(one(chord, "Note"), "pitch").textContent, one(one(chord, "Note"), "tpc").textContent];
  assert.deepEqual(chords.map(fields), [
    ["eighth", "82", "24"], ["eighth", "85", "21"], ["quarter", "83", "19"], ["quarter", "85", "21"],
  ]);
  const before = serialize(voice);
  assert.equal(original.split(before).length, 2);
  // Reuse the first pair's slur geometry. New elements get their own IDs on load.
  for (const [i, [pitch, tpc]] of [[83, 19], [85, 21], [81, 17], [83, 19]].entries()) {
    const chord = chords[2 + i % 2].cloneNode(true);
    const note = one(chord, "Note");
    one(chord, "durationType").textContent = "eighth";
    one(note, "pitch").textContent = String(pitch);
    one(note, "tpc").textContent = String(tpc);
    chord.insertBefore(one(chords[i % 2], "Spanner").cloneNode(true), note);
    for (const id of elements(chord, "eid")) id.parentNode.removeChild(id);
    voice.appendChild(chord);
  }
  voice.removeChild(chords[2]);
  voice.removeChild(chords[3]);
  entries[file] = strToU8(original.replace(before, serialize(voice)));
  return zip(entries);
}

function cleanScore(file, hash, number) {
  const entries = unzipSync(locked(file, hash));
  assert.deepEqual(Object.keys(entries), ["META-INF/container.xml", "score.xml"]);
  const doc = parse(strFromU8(entries["score.xml"]));
  const metadata = one(doc.documentElement, "identification");
  assert.equal(one(metadata, "rights").textContent, rights);
  assert.equal(one(metadata, "source").textContent, "https://musescore.com/user/16916841/scores/" + number);
  assert.equal(one(one(metadata, "encoding"), "software").textContent, "MuseScore Studio 4.7.7");
  assert.equal(elements(doc, "lyric").length, 0);
  assert.equal(elements(doc, "lyric-font").length, 0);
  return { entries, doc };
}

function recorderBar(doc) {
  const part = children(doc.documentElement, "part")[1];
  assert.equal(part.getAttribute("id"), "P2");
  const measure = children(part, "measure")[40];
  assert.equal(measure.getAttribute("number"), "41");
  assert.ok(Array.from(measure.children).every((element) => element.localName === "note"));
  return measure;
}

function spelling(note) {
  const pitch = one(note, "pitch");
  return [one(pitch, "step").textContent, children(pitch, "alter")[0]?.textContent ?? "0",
    one(pitch, "octave").textContent, one(note, "duration").textContent, one(note, "type").textContent];
}

function andanteScore() {
  const number = 5382630;
  const original = cleanScore("studio-andante.mxl",
    "df1c2add699841eb76219d66ced5cf222d943e71c5009d82e17d1b971c7aaf4f", number);
  const direct = cleanScore("andante-m41-studio.mxl",
    "b889e64583c69071c36c0dbd0ec08d4269186c8d83b3d964246ffbfb8745c103", number);
  const measure = recorderBar(original.doc);
  const old = children(measure, "note");
  const fresh = children(recorderBar(direct.doc), "note");
  assert.deepEqual(old.map(spelling), [
    ["A", "1", "5", "2", "eighth"], ["C", "1", "6", "2", "eighth"],
    ["B", "0", "5", "4", "quarter"], ["C", "1", "6", "4", "quarter"],
  ]);
  assert.deepEqual(fresh.map(spelling), [
    ...old.slice(0, 2).map(spelling),
    ["B", "0", "5", "2", "eighth"], ["C", "1", "6", "2", "eighth"],
    ["A", "0", "5", "2", "eighth"], ["B", "0", "5", "2", "eighth"],
  ]);
  assert.deepEqual(fresh.map((note) => one(one(note, "notations"), "slur").getAttribute("type")),
    ["start", "stop", "start", "stop", "start", "stop"]);

  // Keep every other measure, including the first pair in this one, from
  // the original export. Studio reflows the larger score after the edit.
  for (const [index, note] of fresh.slice(2).entries()) {
    const replacement = original.doc.importNode(note, true);
    replacement.removeAttribute("default-x");
    replacement.removeAttribute("default-y");
    const slur = one(one(replacement, "notations"), "slur");
    slur.removeAttribute("bezier-x");
    slur.removeAttribute("bezier-y");
    // The untouched first pair ends its own beam. The four inserted
    // eighths retain the direct export's grouping with a new beginning.
    if (index === 0) one(replacement, "beam").textContent = "begin";
    measure.insertBefore(replacement, old[2]);
  }
  for (const note of old.slice(2)) measure.removeChild(note);
  return original;
}

mkdirSync(output, { recursive: true });
const corrected = correctAndante(locked("studio-andante.mscz",
  "8af9fa786af377b8db6d2cc24aa8eac111952a45b7deefa0ad2e866568678079"));
writeFileSync(join(output, "andante-m41.mscz"), corrected);
if (process.argv[3] === "--project-only") process.exit(0);

const editions = [
  {
    id: "presto",
    score: cleanScore("studio-presto.mxl", "b842d18a8a7c3ba624cff7125730b49e3d97767b03eca2e05e58ebbe239ccdc3", 5382631),
    measures: 244,
    reference: locked("studio-presto.mid", "353c6001872d61d7c2a5951981aa2adde6f5ad942939a77e9e31fd928ef19742"),
  },
  {
    id: "andante",
    score: andanteScore(),
    measures: 71,
    reference: locked("andante-m41.mid", "bfd8efb07910c0b12e0be897bd57eccc112b64d354864a47732a8120b6305713"),
  },
];

function prepare({ id, score: { entries, doc }, measures, reference }) {
  const parts = children(doc.documentElement, "part");
  assert.equal(parts.length, 9);
  for (const [index, part] of parts.entries()) {
    assert.equal(part.getAttribute("id"), "P" + (index + 1));
    assert.equal(children(part, "measure").length, measures);
  }
  const midi = parseMidi(reference);
  assert.deepEqual(midi.header, { format: 1, numTracks: 9, ticksPerBeat: 480 });
  assert.ok(midi.tracks.every((track) => track.every((event) => !("text" in event) || event.type === "trackName")));

  if (id === "andante") {
    writeFileSync(join(output, "andante-m41.mxl"), zip({ ...entries, "score.xml": strToU8(serialize(doc)) }));
    // Only the matched square brackets are editorial layout. Keep every f/p.
    const brackets = elements(doc, "other-dynamics");
    assert.equal(brackets.length, 40);
    for (let i = 0; i < brackets.length; i += 2) {
      const [left, right] = brackets.slice(i, i + 2);
      const group = left.parentNode;
      assert.equal(group.localName, "dynamics");
      assert.equal(group.children.length, 3);
      assert.ok(group.children[0] === left && group.children[2] === right);
      assert.deepEqual([left.textContent.trim(), right.textContent.trim()], ["[", "]"]);
      assert.ok(["f", "p"].includes(group.children[1].localName));
      group.removeChild(left);
      group.removeChild(right);
    }
    // Rust p. 109 also places the final fermata over the three bass parts.
    assert.equal(elements(doc, "fermata").length, 6);
    for (const part of parts.slice(6)) {
      const last = children(part, "measure").at(-1);
      assert.equal(last.getAttribute("number"), "71");
      const note = one(last, "note");
      assert.equal(one(note, "duration").textContent, "12");
      const pitch = one(note, "pitch");
      assert.deepEqual([one(pitch, "step").textContent, one(pitch, "octave").textContent], ["B", "2"]);
      assert.equal(children(note, "notations").length, 0);
      const fermata = doc.createElement("fermata");
      fermata.setAttribute("type", "upright");
      note.appendChild(doc.createElement("notations")).appendChild(fermata);
    }
  }
  assert.equal(elements(doc, "fermata").length, 9);
  entries["score.xml"] = strToU8(serialize(doc));
  writeFileSync(join(output, id + ".mxl"), zip(entries));
  writeFileSync(join(output, id + ".reference.mid"), reference);
}

for (const edition of editions) prepare(edition);
