import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const output = process.argv[2] ?? fileURLToPath(new URL("./", import.meta.url));
const input = readFileSync(new URL("credo-studio.mscz", import.meta.url));
const audit = JSON.parse(readFileSync(new URL("audit.json", import.meta.url)));
assert.equal(createHash("sha256").update(input).digest("hex"), audit["10"].clean.mscz);
const files = unzipSync(input);
const name = "Bach_BWV.232_10.mscx";
const doc = new DOMParser({ onError: onErrorStopParsing }).parseFromString(strFromU8(files[name]), "application/xml");
const children = (parent, tag) => Array.from(parent.children).filter(e => e.localName === tag);
const child = (parent, tag) => children(parent, tag)[0];
const staves = children(child(doc.documentElement, "Score"), "Staff");
function voice(part, measure) {
  return child(children(staves[part - 1], "Measure")[measure - 1], "voice");
}
function add(parent, tag, value) {
  const node = parent.appendChild(doc.createElement(tag));
  if (value !== undefined) node.textContent = value;
  return node;
}

// P5 m. 20. Sustain "u" through the following quarter on the same A4.
const alto = voice(5, 20);
const rest = child(alto, "Rest");
const continuation = child(child(alto, "Chord"), "Note");
assert.equal(child(rest, "durationType").textContent, "whole");
assert.equal(child(continuation, "pitch").textContent, "69");
const chord = doc.createElement("Chord");
alto.replaceChild(chord, rest);
add(chord, "durationType", "whole");
const lyric = add(chord, "Lyrics");
add(lyric, "syllabic", "begin");
add(lyric, "text", "u");
const note = add(chord, "Note");
add(note, "pitch", "69");
add(note, "tpc", "17");
for (const [target, direction, duration] of [[note, "next", "1/1"], [continuation, "prev", "-1/1"]]) {
  const spanner = target.insertBefore(doc.createElement("Spanner"), child(target, "pitch"));
  spanner.setAttribute("type", "Tie");
  if (direction === "next") add(spanner, "Tie");
  add(add(add(spanner, direction), "location"), "fractions", duration);
}

// P3 m. 31. E sharp on "um" leaves the F sharp in the signature intact.
const soprano = children(voice(3, 31), "Chord");
const [um, entering] = [soprano[1], soprano.at(-1)].map(c => child(c, "Note"));
for (const n of [um, entering]) {
  assert.equal(child(n, "pitch").textContent, "77");
  assert.equal(child(n, "tpc").textContent, "13");
}
child(child(um, "Accidental"), "subtype").textContent = "accidentalSharp";
child(um, "tpc").textContent = "25";
child(entering, "pitch").textContent = "78";
child(entering, "tpc").textContent = "20";

// P6 m. 43. Finish the melisma on E4 before singing "do" on D4.
const tenor = children(voice(6, 43), "Chord");
const end = child(tenor[3], "Lyrics");
assert.equal(child(end, "text").textContent, "do");
assert.equal(child(child(tenor[4], "Note"), "pitch").textContent, "62");
tenor[4].insertBefore(end, child(tenor[4], "Note"));
files[name] = strToU8(new XMLSerializer().serializeToString(doc));
mkdirSync(output, { recursive: true });
writeFileSync(join(output, "credo.mscz"), zipSync(files, { level: 9, mtime: new Date(2000, 0, 1) }));
