import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { parseMidi, writeMidi } from "midi-file";

const directory = new URL("./", import.meta.url);
const output = process.argv[2] ?? fileURLToPath(directory);
const xmlMember = "QmPGKZT3zj3XkHxgt3EkKVToMaD7MBgGhbcEKMLYBZENA5.xml";
const partIds = ["P1", "P2", "P3", "P4", "P5", "P6"];
const originalNames = ["ヴァイオリン", "ヴァイオリン", "ヴァイオリン", "ヴィオラ", "チェロ", "コントラバス"];
const partNames = ["Solo Violin", "Violin I", "Violin II", "Viola", "Cello", "Double Bass"];
const endTick = 164_400;
const endMeasure = 172;

function readLocked(file, expected) {
  const bytes = readFileSync(new URL(file, directory));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), expected, file);
  return bytes;
}

function children(node, tag) {
  return Array.from(node.children).filter(({ localName }) => localName === tag);
}

const source = unzipSync(readLocked("1650616-source.mxl", "ca9c1a816ccfc0a0a79d3f9e230f2f31536e7e38f44703bc7fac499f8d2159da"));
assert.deepEqual(Object.keys(source), ["META-INF/container.xml", xmlMember]);
const document = new DOMParser({ onError: onErrorStopParsing }).parseFromString(strFromU8(source[xmlMember]), "application/xml");
const root = document.documentElement;
const [partList] = children(root, "part-list");
const definitions = children(partList, "score-part");
const parts = children(root, "part");
for (const entries of [definitions, parts]) assert.deepEqual(entries.map((part) => part.getAttribute("id")), partIds);
assert.equal(children(root, "movement-title").length, 0);
const title = document.createElement("movement-title");
title.textContent = "[Allegro]";
root.insertBefore(title, children(root, "identification")[0]);

for (const [index, part] of parts.entries()) {
  const [name] = children(definitions[index], "part-name");
  assert.equal(name.textContent, originalNames[index]);
  name.textContent = partNames[index];
  const measures = children(part, "measure");
  assert.deepEqual(measures.map((measure) => measure.getAttribute("number")),
    Array.from({ length: 360 }, (_, number) => String(number)));
  for (const measure of measures.slice(endMeasure)) part.removeChild(measure);
}

const originalMidi = parseMidi(readLocked("1650616-source.mid", "22784abdbf5f27ed45488a06289fbcede9cd702044e485eecd104ed259a02530"));
assert.deepEqual(originalMidi.header, { format: 1, numTracks: partIds.length, ticksPerBeat: 480 });
const tracks = originalMidi.tracks.map((events, index) => {
  let tick = 0;
  let previous = 0;
  let port = 0;
  const active = new Map();
  const track = [{ type: "trackName", meta: true, deltaTime: 0, text: partNames[index] }];
  for (const event of events) {
    tick += event.deltaTime;
    if (tick >= endTick) break;
    if (!["noteOn", "noteOff", "setTempo", "portPrefix"].includes(event.type)) continue;
    if (event.type === "portPrefix") port = event.port;
    if (event.type === "noteOn" || event.type === "noteOff") {
      const key = `${port}:${event.channel}:${event.noteNumber}`;
      if (event.type === "noteOn" && event.velocity > 0) {
        const starts = active.get(key) ?? [];
        starts.push(tick);
        active.set(key, starts);
      } else {
        const start = active.get(key)?.shift();
        assert.ok(start !== undefined && start < tick, `Unpaired release at ${partIds[index]} tick ${tick}, MIDI ${event.noteNumber}`);
      }
    }
    track.push({ ...event, deltaTime: tick - previous });
    previous = tick;
  }
  assert.ok([...active.values()].every((starts) => starts.length === 0), `Notes cross the Allegro boundary in ${partIds[index]}`);
  assert.ok(track.some(({ type }) => type === "noteOn"), `No attacks in ${partIds[index]}`);
  track.push({ type: "endOfTrack", meta: true, deltaTime: endTick - previous });
  return track;
});

const mxl = zipSync({ "META-INF/container.xml": source["META-INF/container.xml"],
  [xmlMember]: strToU8(new XMLSerializer().serializeToString(document)) }, { mtime: new Date(2000, 0, 1), level: 9 });
mkdirSync(output, { recursive: true });
writeFileSync(join(output, "allegro.mxl"), mxl);
writeFileSync(join(output, "allegro.reference.mid"), Uint8Array.from(writeMidi({ header: originalMidi.header, tracks })));
