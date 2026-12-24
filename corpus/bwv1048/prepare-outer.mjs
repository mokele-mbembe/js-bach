import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { parseMidi, writeMidi } from "midi-file";

const directory = new URL("./", import.meta.url);
const children = (node, tag) => [...node.children].filter(e => e.tagName === tag);
const elements = (node, tag) => [...node.getElementsByTagName(tag)];
const parse = bytes => new DOMParser({ onError: onErrorStopParsing }).parseFromString(strFromU8(bytes), "application/xml");
const encode = doc => strToU8(new XMLSerializer().serializeToString(doc));
const archive = files => zipSync(files, { level: 9, mtime: new Date(2000, 0, 1) });
const hash = data => createHash("sha256").update(data).digest("hex");

function one(node, tag) {
  const found = children(node, tag);
  assert.equal(found.length, 1, tag);
  return found[0];
}

function locked(file, digest) {
  const bytes = readFileSync(new URL(file, directory));
  assert.equal(hash(bytes), digest, file);
  return bytes;
}

// Both witnesses give the high D in all three cellos (Rust p. 60,
// Am.B. 78 scan 2) and C natural on beat two (Rust p. 77, scan 18).
// Change the two native noteheads before Studio generates either export.
function project() {
  const source = unzipSync(locked("studio-5090058.mscz",
    "82ee9defdffe84113b735c33e947e861badbb4d4d575339772a7610ea8c20cb7"));
  const name = "temp_45876.mscx";
  const doc = parse(source[name]);
  assert.equal(one(doc.documentElement, "programVersion").textContent, "2.2.1");
  const score = one(doc.documentElement, "Score");
  const staves = children(score, "Staff");
  assert.equal(staves.length, 11);
  function note(staff, index, number, chord, duration, pitch, tpc) {
    const measures = children(staves[staff - 1], "Measure");
    assert.equal(measures.length, 186);
    const bar = measures[index];
    assert.equal(bar.getAttribute("number"), String(number));
    const event = children(bar, "Chord")[chord];
    assert.equal(one(event, "durationType").textContent, duration);
    const n = one(event, "Note");
    assert.deepEqual(["pitch", "tpc"].map(tag => Number(one(n, tag).textContent)), [pitch, tpc]);
    return n;
  }
  for (const staff of [7, 8]) note(staff, 11, 11, 0, "quarter", 62, 16);
  const cello = note(9, 11, 11, 0, "quarter", 50, 16);
  one(cello, "pitch").textContent = "62";
  const violin = note(1, 152, 15, 6, "16th", 73, 21);
  const accidental = one(violin, "Accidental");
  assert.equal(one(accidental, "subtype").textContent, "sharp");
  violin.removeChild(accidental);
  one(violin, "pitch").textContent = "72";
  one(violin, "tpc").textContent = "14";

  // Leave OpenScore's front matter and images in the locked original.
  // Keep the movement title immediately preceding the pickup.
  const front = [...staves[0].children].slice(0, 15);
  for (const box of front) {
    assert.ok(["TBox", "VBox"].includes(box.tagName));
    staves[0].removeChild(box);
  }
  assert.match(staves[0].children[0].textContent, /Movement I/);
  assert.equal(elements(score, "Image").length, 0);
  const container = parse(source["META-INF/container.xml"]);
  for (const file of elements(container, "file")) file.parentNode.removeChild(file);
  return archive({ "META-INF/container.xml": encode(container), [name]: encode(doc) });
}

const revised = project();
if (process.argv[2] === "--project") {
  writeFileSync(process.argv[3], revised);
  process.exit(0);
}
assert.equal(hash(revised), "52c57bb7095c46b403139b8489604a42d6efe27b1db62983404586aed8e73f01");
const output = process.argv[2] ?? fileURLToPath(directory);
mkdirSync(output, { recursive: true });
const files = unzipSync(locked("rust-5090058.mxl",
  "518460b124f4df23184e95102c64ecce1b92e0e4c9c76a6bd6ce5e617496843c"));
assert.deepEqual(Object.keys(files).sort(), ["META-INF/container.xml", "score.xml"]);
const midi = parseMidi(locked("rust-5090058.mid",
  "967c3fc4fe9d8617185e9a02ba5d32f7c9cc489201861a4a92a607516f4acacc"));
assert.deepEqual(midi.header, { format: 1, numTracks: 11, ticksPerBeat: 480 });

function excerpt(first, last) {
  const doc = parse(files["score.xml"]);
  const root = doc.documentElement;
  const info = one(root, "identification");
  assert.equal(one(info, "rights").textContent, "OpenScore (CC0)");
  assert.equal(one(info, "source").textContent, "https://musescore.com/score/5090058");
  assert.equal(one(one(info, "encoding"), "software").textContent, "MuseScore Studio 4.7.8");
  for (const credit of children(root, "credit")) root.removeChild(credit);
  const parts = children(root, "part");
  const declarations = children(one(root, "part-list"), "score-part");
  assert.equal(parts.length, 11);
  assert.equal(declarations.length, 11);
  // P10 already sounds an octave below the shared written line. The
  // separate P11 doubling carries a doubly escaped combined label.
  const keyboard = declarations[10];
  assert.equal(one(one(keyboard, "score-instrument"), "instrument-name").textContent, "Harpsichord");
  one(keyboard, "part-name").textContent = "Harpsichord";
  one(keyboard, "part-abbreviation").textContent = "Hch.";
  assert.equal(elements(root, "transpose").length, 0);

  for (const [i, part] of parts.entries()) {
    assert.equal(part.getAttribute("id"), "P" + (i + 1));
    assert.equal(declarations[i].getAttribute("id"), part.getAttribute("id"));
    const bars = children(part, "measure");
    assert.equal(bars.length, 186);
    const initial = one(bars[0], "attributes");
    const head = one(bars[first], "attributes");
    if (first && i < 10) {
      assert.equal(children(head, "clef").length, 0);
      head.appendChild(one(initial, "clef").cloneNode(true));
    }
    for (const [index, bar] of bars.entries()) {
      if (index < first || index >= last) part.removeChild(bar);
    }
    // Only the violone staff is concealed behind the combined bass stave.
    for (const detail of elements(part, "staff-details")) {
      assert.equal(i, 9);
      assert.equal(detail.getAttribute("print-object"), "no");
      assert.ok([...detail.children].every(n => n.tagName === "staff-lines" && n.textContent === "5"));
      const attributes = detail.parentNode;
      attributes.removeChild(detail);
      if (!attributes.children.length) attributes.parentNode.removeChild(attributes);
    }
  }

  // Drop the paired editorial brackets, preserving the f/p and sound.
  for (const group of elements(root, "dynamics")) {
    if (!children(group, "other-dynamics").length) continue;
    const [left, mark, right] = group.children;
    assert.equal(group.children.length, 3);
    assert.ok(["()", "[]"].includes(left.textContent.trim() + right.textContent.trim()));
    assert.ok(["p", "f"].includes(mark.tagName));
    group.removeChild(left);
    group.removeChild(right);
  }
  if (!first) {
    // The invisible caesura is an inter-movement pause. The dotted
    // quarter and its fermata stay intact in all eleven parts.
    const ending = children(children(parts[0], "measure").at(-1), "note").at(-1);
    const [fermata, hidden] = children(ending, "notations");
    one(fermata, "fermata");
    assert.equal(hidden.getAttribute("print-object"), "no");
    one(one(hidden, "articulations"), "caesura");
    ending.removeChild(hidden);
    assert.equal(elements(root, "fermata").length, 11);
    // Studio begins all six trills on the principal, one attack
    // per MusicXML division (60 ticks at 480 PPQ).
    assert.equal(elements(root, "trill-mark").length, 6);
    for (const part of parts.slice(0, 3)) {
      const bars = children(part, "measure");
      for (const index of [72, 77]) {
        const [sign] = elements(bars[index], "trill-mark");
        const note = sign.parentNode.parentNode.parentNode;
        const duration = Number(one(note, "duration").textContent);
        assert.ok([4, 6].includes(duration));
        sign.setAttribute("start-note", "main");
        sign.setAttribute("beats", String(duration));
      }
    }
  }
  return archive({ ...files, "score.xml": encode(doc) });
}

// Both movements use the complete physical track set. Carry initial
// track setup into III, which already has its own meter, key and tempo.
function reference(start, end) {
  const setup = new Set(["trackName", "portPrefix", "programChange", "controller"]);
  const tracks = midi.tracks.map(track => {
    let tick = 0, previous = start;
    const result = [];
    for (const event of track) {
      tick += event.deltaTime;
      if (tick >= end) break;
      if (tick < start) {
        if (!tick && setup.has(event.type)) result.push({ ...event, deltaTime: 0 });
        continue;
      }
      result.push({ ...event, deltaTime: tick - previous });
      previous = tick;
    }
    result.push({ type: "endOfTrack", meta: true, deltaTime: end - previous });
    return result;
  });
  return Uint8Array.from(writeMidi({ header: midi.header, tracks }));
}

for (const [id, first, last, start, end] of [
  ["allegro", 0, 137, 0, 261_120],
  ["allegro-finale", 138, 186, 267_840, 544_320],
]) {
  writeFileSync(join(output, id + ".mxl"), excerpt(first, last));
  writeFileSync(join(output, id + ".reference.mid"), reference(start, end));
}
