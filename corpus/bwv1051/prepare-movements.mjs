import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { parseMidi } from "midi-file";

const output = process.argv[2] ?? fileURLToPath(new URL("./", import.meta.url));
const partIds = ["P1", "P2", "P3", "P4", "P5", "P6"];
const names = [
  ["Viola", "Viola da braccio I"], ["Viola", "Viola da braccio II"],
  ["Gamba", "Viola da gamba I"], ["Gamba", "Viola da gamba II"],
  ["Violoncello", "Violoncello"], ["Continuo", "Violone e Cembalo"],
];
const clefs = [["C", "3"], ["C", "3"], ["C", "4"], ["C", "4"], ["F", "4"], ["F", "4", "-1"]];
const movements = [
  { file: "allegro.mxl", range: [0, 130], startNumber: "1", endNumber: "130", pickup: false },
  { file: "allegro-finale.mxl", range: [192, 303], startNumber: "193", endNumber: "303", pickup: true },
];
const containers = ["META-INF/container.xml", "QmdFWyD7aBf7eW32rMbiRrksikSkrJhZxsZWp244bwL7hZ.xml"];

function readLocked(file, sha256) {
  const bytes = readFileSync(new URL(file, import.meta.url));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256, file);
  return bytes;
}

function children(node, name) {
  return Array.from(node.children).filter(({ localName }) => localName === name);
}

function childText(node, name) {
  return children(node, name)[0]?.textContent;
}

function restorePickup(measure, firstAttributes, index) {
  const [attributes] = children(measure, "attributes");
  assert.deepEqual(Array.from(attributes.children, ({ localName }) => localName), ["key", "time"]);
  const [time] = children(attributes, "time");
  assert.deepEqual([childText(time, "beats"), childText(time, "beat-type")], ["12", "8"]);
  const [divisions] = children(firstAttributes, "divisions");
  const [clef] = children(firstAttributes, "clef");
  assert.equal(divisions.textContent, "8");
  assert.deepEqual(Array.from(clef.children, ({ textContent }) => textContent), clefs[index]);
  attributes.insertBefore(divisions.cloneNode(true), attributes.firstChild);
  attributes.appendChild(clef.cloneNode(true));
  measure.setAttribute("implicit", "yes");

  const notes = children(measure, "note");
  if (index < 2) {
    assert.deepEqual(notes.map((note) => childText(note, "duration")), ["24", "12", "8", "4"]);
    for (const rest of notes.slice(0, 3)) {
      assert.deepEqual(Array.from(rest.children, ({ localName }) => localName)
        .filter((name) => name !== "dot"), ["rest", "duration", "voice", "type"]);
      measure.removeChild(rest);
    }
    const [pitch] = children(notes[3], "pitch");
    assert.deepEqual([childText(pitch, "step"), childText(pitch, "octave"), childText(notes[3], "type")], ["F", "4", "eighth"]);
    assert.equal(children(pitch, "alter").length, 0);
  } else {
    assert.equal(notes.length, 1);
    const [rest] = children(notes[0], "rest");
    const [duration] = children(notes[0], "duration");
    assert.equal(rest.getAttribute("measure"), "yes");
    assert.equal(duration.textContent, "48");
    duration.textContent = "4";
  }
}

const original = unzipSync(readLocked("verits99-4566751.mxl", "2419911bbc0f9259f02e2a7ccf1a9f3b62ce75123e3a92040a246f1f297d7227"));
assert.deepEqual(Object.keys(original), containers);
const nativeMidi = parseMidi(readLocked("verits99-4566751.mid", "652e869a0581b9a4cfdfa3a18a3fb5331119a46c7453f0c143ddb111c93a34d7"));
assert.deepEqual(nativeMidi.header, { format: 1, numTracks: 6, ticksPerBeat: 480 });
for (const [index, track] of nativeMidi.tracks.entries()) {
  let tick = 0;
  const notes = track.flatMap((event) => {
    tick += event.deltaTime;
    return 428_160 <= tick && tick <= 430_800 && (event.type === "noteOn" || event.type === "noteOff")
      ? [[tick, event.type, event.noteNumber]] : [];
  });
  assert.deepEqual(notes, index < 2 ? [[430_800, "noteOn", 65]] : [], "Native pickup window");
}

const parser = new DOMParser({ onError: onErrorStopParsing });
mkdirSync(output, { recursive: true });
for (const { file, range: [start, end], startNumber, endNumber, pickup } of movements) {
  const [container, scorePath] = containers;
  const document = parser.parseFromString(strFromU8(original[scorePath]), "application/xml");
  const root = document.documentElement;
  const [partList] = children(root, "part-list");
  const declarations = children(partList, "score-part");
  const parts = children(root, "part");
  assert.deepEqual(declarations.map((part) => part.getAttribute("id")), partIds);
  assert.deepEqual(parts.map((part) => part.getAttribute("id")), partIds);
  for (const [index, part] of parts.entries()) {
    const [name] = children(declarations[index], "part-name");
    assert.equal(name.textContent, names[index][0]);
    name.textContent = names[index][1];

    const measures = children(part, "measure");
    assert.equal(measures.length, 303);
    const selected = measures.slice(start, end);
    assert.deepEqual([selected[0].getAttribute("number"), selected.at(-1).getAttribute("number")], [startNumber, endNumber]);
    assert.ok(selected.every((measure) => !measure.getElementsByTagName("repeat").length && !measure.getElementsByTagName("ending").length));
    if (pickup) {
      assert.ok(measures.slice(1, start).every((measure) =>
        !measure.getElementsByTagName("clef").length && !measure.getElementsByTagName("divisions").length));
      restorePickup(selected[0], children(measures[0], "attributes")[0], index);
    }
    for (const measure of measures.slice(0, start).concat(measures.slice(end))) part.removeChild(measure);
  }

  const xml = strToU8(new XMLSerializer().serializeToString(document));
  writeFileSync(join(output, file), zipSync({ [container]: original[container], [scorePath]: xml },
    { level: 9, mtime: new Date(2000, 0, 1) }));
}
