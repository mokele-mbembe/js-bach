import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { parseMidi, writeMidi } from "midi-file";

const sourceDirectory = new URL("./", import.meta.url);
const output = process.argv[2] ?? fileURLToPath(sourceDirectory);
const midiStart = 227_520;
const midiEnd = 285_840;

function readLocked(file, sha256) {
  const bytes = readFileSync(new URL(file, sourceDirectory));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256, file);
  return bytes;
}

function children(node, tag) {
  return Array.from(node.children).filter((child) => child.localName === tag);
}

function sicilianaScore(entries) {
  const parser = new DOMParser({ onError: onErrorStopParsing });
  const container = parser.parseFromString(strFromU8(entries["META-INF/container.xml"]), "application/xml");
  const [rootfile] = container.getElementsByTagName("rootfile");
  const path = rootfile.getAttribute("full-path");
  const score = parser.parseFromString(strFromU8(entries[path]), "application/xml");
  const root = score.documentElement;
  const [part, extra] = children(root, "part");
  assert.ok(part && !extra && part.getAttribute("id") === "P1", "Expected one violin part");
  const measures = children(part, "measure");
  assert.equal(measures.length, 272);
  const excerpt = measures.slice(116, 136);
  assert.deepEqual(excerpt.map((measure) => measure.getAttribute("number")),
    Array.from({ length: 20 }, (_, index) => String(index + 1)));
  assert.equal(excerpt[0].getElementsByTagName("words")[0].textContent, "Siciliana");
  assert.equal(excerpt[0].getElementsByTagName("beats")[0].textContent, "12");
  assert.equal(excerpt[0].getElementsByTagName("beat-type")[0].textContent, "8");
  assert.ok(excerpt.every((measure) => measure.getElementsByTagName("repeat").length === 0));
  const inherited = children(measures[0], "attributes")[0];
  const attributes = children(excerpt[0], "attributes")[0];
  assert.deepEqual([...attributes.children].map(({ localName }) => localName), ["divisions", "time"]);
  assert.equal(inherited.getElementsByTagName("fifths")[0].textContent, "-1");
  assert.equal(inherited.getElementsByTagName("sign")[0].textContent, "G");
  assert.equal(inherited.getElementsByTagName("line")[0].textContent, "2");
  assert.ok(measures.slice(1, 116).every((measure) =>
    measure.getElementsByTagName("key").length === 0 && measure.getElementsByTagName("clef").length === 0));
  attributes.insertBefore(children(inherited, "key")[0].cloneNode(true), children(attributes, "time")[0]);
  attributes.appendChild(children(inherited, "clef")[0].cloneNode(true));
  const title = score.createElement("movement-title");
  title.textContent = "Siciliana";
  root.insertBefore(title, children(root, "identification")[0]);
  for (const [index, measure] of measures.entries()) {
    if (index < 116 || index >= 136) part.removeChild(measure);
  }
  return zipSync({ "META-INF/container.xml": entries["META-INF/container.xml"],
    [path]: strToU8(new XMLSerializer().serializeToString(score)) }, { mtime: new Date(2000, 0, 1), level: 9 });
}

function sicilianaMidi(midi) {
  const { header, tracks: [sonata] } = midi;
  assert.deepEqual(header, { format: 1, numTracks: 1, ticksPerBeat: 480 });
  assert.equal(midi.tracks.length, 1);
  const track = [];
  let timestamp = 0;
  let previous = midiStart;
  for (const event of sonata) {
    timestamp += event.deltaTime;
    if (timestamp >= midiEnd) break;
    if (timestamp < midiStart || !["noteOn", "noteOff", "setTempo", "portPrefix"].includes(event.type)) continue;
    track.push({ ...event, deltaTime: timestamp - previous });
    previous = timestamp;
  }
  assert.equal(track.filter((event) => event.type === "noteOn" && event.velocity > 0).length, 508);
  track.push({ deltaTime: midiEnd - previous, type: "endOfTrack", meta: true });
  return Uint8Array.from(writeMidi({ header, tracks: [track] }));
}

const score = unzipSync(readLocked("musemeister-sonata.mxl", "b18a2f172c184e813c8d8ac9b7fae4773055091bc100720d460354084cfbd456"));
const midi = parseMidi(readLocked("musemeister-sonata.mid", "146cdee7b15d777f72cd9cc4744a7aea92841af7d9759da57eab18efb0393f68"));
mkdirSync(output, { recursive: true });
writeFileSync(resolve(output, "siciliana.mxl"), sicilianaScore(score));
writeFileSync(resolve(output, "siciliana.reference.mid"), sicilianaMidi(midi));
