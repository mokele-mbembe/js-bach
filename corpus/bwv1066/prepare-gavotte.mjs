import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const output = process.argv[2] ?? fileURLToPath(new URL("./", import.meta.url));
const container = "META-INF/container.xml";
const scorePath = "QmPa2tFgAt9cm3JWjGqkvUFgo6L1ST2bsY1qsdiqbAcg1m.xml";
const parts = ["P1", "P2", "P3", "P4", "P5", "P6", "P7"];
// The first visit to each of Dörffel's four reprises is delimited at
// the starts of the written upbeats, halfway through these native bars.
const reprises = [[1, 9], [17, 33], [49, 57], [65, 81]];
const halfBar = 12;

const original = readFileSync(new URL("./albang-1872791.mxl", import.meta.url));
assert.equal(createHash("sha256").update(original).digest("hex"),
  "eef1a9a6ede553fcf05b006925c390e0b962ca72dbe2c131baa6dc705f9ebca6");
const archive = unzipSync(original);
assert.deepEqual(Object.keys(archive), [container, scorePath]);
const doc = new DOMParser({ onError: onErrorStopParsing }).parseFromString(strFromU8(archive[scorePath]), "application/xml");
function children(node, name) {
  return Array.from(node.children).filter(({ localName }) => localName === name);
}

function only(node, name) {
  const matches = children(node, name);
  assert.equal(matches.length, 1, name);
  return matches[0];
}

function half(measure, beginning) {
  const result = measure.cloneNode(true);
  result.setAttribute("implicit", "yes");
  let offset = 0;
  for (const note of children(result, "note")) {
    const duration = only(note, "duration");
    const start = offset;
    offset += Number(duration.textContent);
    if (start < halfBar && offset > halfBar) {
      assert.deepEqual(Array.from(note.children, ({ localName }) => localName), ["rest", "duration", "voice"]);
      const rest = only(note, "rest");
      assert.equal(rest.getAttribute("measure"), "yes");
      assert.deepEqual([start, offset], [0, 2 * halfBar]);
      rest.removeAttribute("measure");
      duration.textContent = String(halfBar);
      const type = doc.createElement("type");
      type.textContent = "half";
      note.appendChild(type);
    } else if (beginning ? start >= halfBar : offset <= halfBar) {
      result.removeChild(note);
    }
  }
  assert.equal(offset, 2 * halfBar);
  assert.equal(children(result, "note").reduce((sum, note) =>
    sum + Number(only(note, "duration").textContent), 0), halfBar);
  return result;
}

function repeat(measure, direction) {
  const barline = doc.createElement("barline");
  const forward = direction === "forward";
  barline.setAttribute("location", forward ? "left" : "right");
  const repeat = doc.createElement("repeat");
  repeat.setAttribute("direction", direction);
  barline.appendChild(repeat);
  if (forward) measure.insertBefore(barline, measure.firstChild);
  else measure.appendChild(barline);
}

function navigation(measure, attribute, text) {
  const direction = doc.createElement("direction");
  const kind = doc.createElement("direction-type");
  const words = doc.createElement("words");
  words.textContent = text;
  kind.appendChild(words);
  direction.appendChild(kind);
  const sound = doc.createElement("sound");
  sound.setAttribute(attribute, "yes");
  if (attribute === "dacapo") sound.setAttribute("time-only", "2");
  direction.appendChild(sound);
  const endings = children(measure, "barline");
  assert.equal(endings.length, 1);
  measure.insertBefore(direction, endings[0]);
}

const scoreParts = children(doc.documentElement, "part");
assert.deepEqual(scoreParts.map((part) => part.getAttribute("id")), parts);
for (const part of scoreParts) {
  const measures = children(part, "measure");
  assert.deepEqual(measures.map((measure) => Number(measure.getAttribute("number"))),
    Array.from({ length: 121 }, (_, index) => index + 1));
  assert.equal(only(only(measures[0], "attributes"), "divisions").textContent, "6");
  assert.ok(measures.slice(1, -1).every((measure) => Array.from(measure.children)
    .every(({ localName }) => localName === "print" || localName === "note")));
  assert.ok(!part.getElementsByTagName("chord").length && !part.getElementsByTagName("grace").length);

  const selected = reprises.map(([start, end]) => {
    const opening = half(measures[start - 1], false);
    const closing = half(measures[end - 1], true);
    repeat(opening, "forward");
    repeat(closing, "backward");
    return [opening, ...measures.slice(start, end - 1), closing];
  });

  // Play both repeats of each dance on the first visit. The single
  // da capo of Gavotte I stops at Fine without repeating its sections.
  if (part.getAttribute("id") === "P1") {
    navigation(selected[1].at(-1), "fine", "Fine");
    navigation(selected[3].at(-1), "dacapo", "Gavotte I da capo");
  }
  for (const measure of measures) part.removeChild(measure);
  for (const [index, measure] of selected.flat().entries()) {
    measure.setAttribute("number", String(index + 1));
    part.appendChild(measure);
  }
}

const xml = strToU8(new XMLSerializer().serializeToString(doc));
mkdirSync(output, { recursive: true });
writeFileSync(join(output, "gavotte.mxl"), zipSync({ [container]: archive[container], [scorePath]: xml },
  { level: 9, mtime: new Date(2000, 0, 1) }));
