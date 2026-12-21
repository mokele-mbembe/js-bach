import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const output = process.argv[2] ?? fileURLToPath(new URL("./", import.meta.url));
mkdirSync(output, { recursive: true });
const archive = files => zipSync(files, { level: 9, mtime: new Date(2000, 0, 1) });
const parse = bytes => new DOMParser({ onError: onErrorStopParsing }).parseFromString(strFromU8(bytes), "application/xml");
const xml = doc => strToU8(new XMLSerializer().serializeToString(doc));
const children = (node, tag) => Array.from(node.children).filter(c => c.localName === tag);
function one(node, tag) {
  const list = children(node, tag);
  assert.equal(list.length, 1, tag);
  return list[0];
}
function read(name, digest) {
  const data = readFileSync(new URL(name, import.meta.url));
  assert.equal(createHash("sha256").update(data).digest("hex"), digest);
  return unzipSync(data);
}
function replace(node, tag, before, after) {
  const field = one(node, tag);
  assert.equal(field.textContent, before);
  field.textContent = after;
}

const audit = JSON.parse(readFileSync(new URL("audit.json", import.meta.url)));
const files = read("kyrie-ii.mscz", audit["03"].clean.mscz);
const name = "Bach_BWV.232_03.mscx";
const doc = parse(files[name]);
const staves = children(one(doc.documentElement, "Score"), "Staff");
const voices = (part, bar) => children(children(staves[part - 1], "Measure")[bar - 1], "voice");
const chord = (part, bar, index) => children(voices(part, bar)[0], "Chord")[index];

// BGA VI pp. 42–43. Preserve the printed rests in both silent parts.
// Studio exports the hidden, muted layout notes as pitched MusicXML notes.
for (const part of [5, 12]) {
  for (const bar of [15, 20]) {
    const [rest, hidden] = voices(part, bar);
    assert.equal(one(one(rest, "Rest"), "durationType").textContent, "measure");
    assert.deepEqual(Array.from(hidden.children, c => c.localName), ["location", "Chord"]);
    assert.equal(one(one(hidden, "location"), "fractions").textContent, "1/1");
    const item = one(hidden, "Chord");
    const note = one(item, "Note");
    assert.equal(one(item, "durationType").textContent, "quarter");
    assert.equal(one(one(item, "Stem"), "visible").textContent, "0");
    assert.deepEqual(["pitch", "visible", "play"].map(t => one(note, t).textContent), ["61", "0", "0"]);
    hidden.parentNode.removeChild(hidden);
  }
}

// BGA VI p. 46. At the third minim the oboe d’amore and violin double
// the alto on sounding F sharp. The transposing part reads A natural.
for (const part of [4, 7]) {
  const half = chord(part, 56, 4);
  assert.equal(one(half, "durationType").textContent, "half");
  const note = one(half, "Note");
  replace(note, "pitch", "64", "66");
  replace(note, "tpc", "18", "20");
  if (part === 4) replace(note, "tpc2", "15", "17");
}

// Keep every sung syllable on its existing note.
const lyric = (...args) => one(chord(...args), "Lyrics");
for (const [part, bar, index, before, after] of [
  [9, 44, 4, "lr", "le"], [11, 20, 0, "lr", "le"], [11, 22, 4, "r", "ri"],
]) replace(lyric(part, bar, index), "text", before, after);
for (const [part, bar, index, value] of [[9, 16, 3, "le"], [11, 41, 1, "i"], [11, 46, 2, "i"], [12, 51, 1, "i"]]) {
  const syllable = lyric(part, bar, index);
  assert.equal(one(syllable, "text").textContent, value);
  replace(syllable, "syllabic", "begin", "middle");
}
const end = lyric(10, 15, 2);
assert.equal(one(end, "text").textContent, "son,");
assert.equal(children(end, "syllabic").length, 0);
end.insertBefore(doc.createElement("syllabic"), end.firstChild).textContent = "end";

files[name] = xml(doc);
writeFileSync(join(output, "kyrie-revised.mscz"), archive(files));

// Studio exports a bare trill sign. Record its measured playback on the
// two affected notes without writing out extra principals into the score.
const exportFiles = read("kyrie-revised.mxl", "a534cb6a394c0a6f1c0f88d51d7fe316acd840270aed2d723bfb04dfbc089036");
const score = parse(exportFiles["score.xml"]);
assert.equal(score.getElementsByTagName("trill-mark").length, 2);
for (const id of ["P4", "P7"]) {
  const part = children(score.documentElement, "part").find(p => p.getAttribute("id") === id);
  const bar = children(part, "measure").find(m => m.getAttribute("number") === "12");
  const mark = bar.getElementsByTagName("trill-mark")[0];
  const principal = mark.parentNode.parentNode.parentNode;
  assert.equal(one(principal, "duration").textContent, "6");
  assert.equal(mark.attributes.length, 0);
  mark.setAttribute("start-note", "main");
  mark.setAttribute("beats", "24");
}
exportFiles["score.xml"] = xml(score);
writeFileSync(join(output, "kyrie-ii.mxl"), archive(exportFiles));
