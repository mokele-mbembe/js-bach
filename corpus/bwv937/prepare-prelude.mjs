import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const output = process.argv[2] ?? fileURLToPath(new URL("./", import.meta.url));
const zip = entries => zipSync(entries, { level: 9, mtime: new Date(2000, 0, 1) });

// MIDI export only. Studio cuts off a sounding note at a new attack on the
// same channel and pitch, even when the two notes belong to different staves.
const original = readFileSync(new URL("studio-5737552.mscz", import.meta.url));
assert.equal(createHash("sha256").update(original).digest("hex"),
  "0d75728a87f63a60f4c3f802e6d1d2ae1fe3f2ba0f0aa5cc1058313c922426a6");
const files = unzipSync(original);
const name = "temp_72933.mscx";
const doc = new DOMParser({ onError: onErrorStopParsing }).parseFromString(strFromU8(files[name]), "application/xml");
const children = (node, tag) => [...node.children].filter(child => child.tagName === tag);
const first = (node, tag) => node.getElementsByTagName(tag)[0];
const score = first(doc, "Score");
const [part] = children(score, "Part");
const [upper, lower] = children(score, "Staff");

// Keep three identical harpsichords, one per original voice (1, 2, 5).
for (const id of [1, 2, 3]) {
  const copy = part.cloneNode(true);
  const [treble, bass] = children(copy, "Staff");
  copy.removeChild(id === 3 ? treble : bass);
  const staff = first(copy, "Staff");
  staff.setAttribute("id", String(id));
  for (const tag of ["bracket", "barLineSpan"]) {
    const node = first(staff, tag);
    if (node) staff.removeChild(node);
  }
  const instrument = first(copy, "Instrument");
  instrument.removeChild(first(instrument, "clef"));
  first(instrument, "midiChannel").textContent = String(id);
  score.insertBefore(copy, part);
}
score.removeChild(part);
lower.setAttribute("id", "3");
const inner = doc.createElement("Staff");
inner.setAttribute("id", "2");
score.insertBefore(inner, lower);

// Move the complete voice elements, including the pickup offset in bar 10.
// Full-measure rests occupy the empty first voice of the new staff.
const moved = [];
for (const [index, bar] of children(upper, "Measure").entries()) {
  const [melody, second] = children(bar, "voice");
  const measure = inner.appendChild(doc.createElement("Measure"));
  const restVoice = measure.appendChild(doc.createElement("voice"));
  if (index === 0) {
    for (const tag of ["KeySig", "TimeSig"]) restVoice.appendChild(first(melody, tag).cloneNode(true));
  }
  const rest = restVoice.appendChild(doc.createElement("Rest"));
  rest.appendChild(doc.createElement("durationType")).textContent = "measure";
  rest.appendChild(doc.createElement("duration")).textContent = "4/4";
  if (second) {
    moved.push(index + 1);
    measure.appendChild(second);
  }
}
assert.deepEqual(moved, [10, 19, 20]);
files[name] = strToU8(new XMLSerializer().serializeToString(doc));
delete files["Thumbnails/thumbnail.png"];

// Keep the original two-staff MusicXML for playback. Make the main-note
// start of the only short upper mordent explicit (both Studio exports, m. 10).
const mxl = readFileSync(new URL("studio-5737552.mxl", import.meta.url));
assert.equal(createHash("sha256").update(mxl).digest("hex"),
  "271b2839b944e283de4fc70d65bd8e247519a51446ccb08a8ed097605e2b75f2");
const entries = unzipSync(mxl);
const xml = strFromU8(entries["score.xml"]);
const sign = "<inverted-mordent/>";
assert.equal(xml.split(sign).length, 2);
entries["score.xml"] = strToU8(xml.replace(sign, '<inverted-mordent start-note="main"/>'));

mkdirSync(output, { recursive: true });
writeFileSync(join(output, "routed-5737552.mscz"), zip(files));
writeFileSync(join(output, "prelude.mxl"), zip(entries));
