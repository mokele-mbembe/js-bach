import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { parseMidi, writeMidi } from "midi-file";

const output = process.argv[2] ?? fileURLToPath(new URL("./", import.meta.url));
function locked(file, digest) {
  const bytes = readFileSync(new URL(file, import.meta.url));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), digest, file);
  return bytes;
}

const entries = unzipSync(locked("musemeister-sonata.mxl", "b18a2f172c184e813c8d8ac9b7fae4773055091bc100720d460354084cfbd456"));
const parser = new DOMParser({ onError: onErrorStopParsing });
const container = parser.parseFromString(strFromU8(entries["META-INF/container.xml"]), "application/xml");
const path = container.getElementsByTagName("rootfile")[0].getAttribute("full-path");
const document = parser.parseFromString(strFromU8(entries[path]), "application/xml");
const root = document.documentElement;
const [part, extra] = root.getElementsByTagName("part");
assert.ok(!extra && part.getAttribute("id") === "P1");
const bars = Array.from(part.getElementsByTagName("measure"));
assert.equal(bars.length, 272);
assert.equal(bars[0].getElementsByTagName("words")[0].textContent, "Adagio");
assert.equal(bars[22].getElementsByTagName("words")[0].textContent, "Fuga");
assert.deepEqual(bars.slice(0, 22).map((bar) => Number(bar.getAttribute("number"))), Array.from({ length: 22 }, (_, i) => i + 1));
for (const bar of bars.slice(22)) part.removeChild(bar);
const title = document.createElement("movement-title");
title.textContent = "Adagio";
root.insertBefore(title, root.getElementsByTagName("identification")[0]);
const score = zipSync({ "META-INF/container.xml": entries["META-INF/container.xml"],
  [path]: strToU8(new XMLSerializer().serializeToString(document)) }, { mtime: new Date(2000, 0, 1), level: 9 });

// Preserve the complete native event prefix, including setup, tempo and all releases.
const { header, tracks } = parseMidi(locked("musemeister-sonata.mid", "146cdee7b15d777f72cd9cc4744a7aea92841af7d9759da57eab18efb0393f68"));
assert.deepEqual(header, { format: 1, numTracks: 1, ticksPerBeat: 480 });
const track = [];
const active = new Set();
let tick = 0;
const end = 22 * 4 * 480;
for (const event of tracks[0]) {
  if (tick + event.deltaTime >= end) break;
  tick += event.deltaTime;
  if (event.type === "portPrefix") assert.equal(event.port, 0);
  if (event.type === "noteOn" || event.type === "noteOff") {
    assert.equal(event.channel, 0);
    if (event.type === "noteOn" && event.velocity > 0) {
      assert.ok(!active.has(event.noteNumber), `Overlapping MIDI pitch at ${tick}`);
      active.add(event.noteNumber);
    } else {
      assert.ok(active.delete(event.noteNumber), `Unmatched MIDI release at ${tick}`);
    }
  }
  track.push(event);
}
assert.equal(active.size, 0);
assert.equal(tick, end - 1);
assert.equal(track.filter((event) => event.type === "noteOn" && event.velocity > 0).length, 635);
track.push({ deltaTime: end - tick, type: "endOfTrack", meta: true });
mkdirSync(output, { recursive: true });
writeFileSync(resolve(output, "adagio.mxl"), score);
writeFileSync(resolve(output, "adagio.reference.mid"), Uint8Array.from(writeMidi({ header, tracks: [track] })));
