import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { parseMidi, writeMidi } from "midi-file";

const output = process.argv[2] ?? fileURLToPath(new URL("./", import.meta.url));
function readSource(file, digest) {
  const bytes = readFileSync(new URL(file, import.meta.url));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), digest, file);
  return bytes;
}

const mxl = unzipSync(readSource("musemeister-partita.mxl", "c0b8507e500975f3a97503c27917b66bdd773f9781eb070a0cf687fb5368e713"));
const midi = parseMidi(readSource("musemeister-partita.mid", "85ae02c352fd607add14bcafe1d5b28d89ea01718a06510d67c90397f1ce0e0c"));
assert.deepEqual(midi.header, { format: 1, numTracks: 1, ticksPerBeat: 480 });
assert.equal(midi.tracks.length, 1);

let tick = 0;
const events = midi.tracks[0].map((event) => ({ tick: tick += event.deltaTime, event }));
const movements = [
  { id: "preludio", title: "Preludio", bars: [0, 138], numbers: ["1", "138"], meter: ["3", "4"], repeats: 0,
    start: 0, end: 198_720, attacks: 1_635, first: 88, pickup: 240 },
  { id: "bourree", title: "Bourrée", bars: [332, 370], numbers: ["0", "36"], meter: ["2", "2"], repeats: 3,
    start: 742_320, end: 880_800, attacks: 550, first: 71, pickup: 0,
    pause: { start: 842_160, end: 842_400, tempo: 2_000_000, restoredTempo: 500_000 } },
  { id: "gigue", title: "Gigue", bars: [370, 404], numbers: ["0", "32"], meter: ["6", "8"], repeats: 3, terminalFermata: true,
    start: 881_040, end: 973_200, attacks: 666, first: 83, pickup: 0 },
];

function children(node, tag) {
  return Array.from(node.children).filter((child) => child.localName === tag);
}

const parser = new DOMParser({ onError: onErrorStopParsing });
const container = parser.parseFromString(strFromU8(mxl["META-INF/container.xml"]), "application/xml");
const [rootfile] = container.getElementsByTagName("rootfile");
const xmlPath = rootfile.getAttribute("full-path");
const sourceXml = strFromU8(mxl[xmlPath]);

function scoreExcerpt({ title, bars: [start, end], numbers, meter, repeats, terminalFermata }) {
  const score = parser.parseFromString(sourceXml, "application/xml");
  const root = score.documentElement;
  const [part, extra] = children(root, "part");
  assert.ok(part && !extra && part.getAttribute("id") === "P1", "Expected one violin part");
  const measures = children(part, "measure");
  assert.equal(measures.length, 404);
  const first = measures[start];
  const last = measures[end - 1];
  assert.deepEqual([first, last].map((measure) => measure.getAttribute("number")), numbers);
  assert.equal(first.getElementsByTagName("words")[0].textContent, title);
  assert.equal(measures.slice(start, end).reduce((count, m) => count + m.getElementsByTagName("repeat").length, 0), repeats);
  const attributes = children(first, "attributes")[0];
  const [time] = children(attributes, "time");
  assert.deepEqual(["beats", "beat-type"].map((tag) => children(time, tag)[0].textContent), meter);
  if (start > 0) {
    assert.deepEqual(Array.from(attributes.children, ({ localName }) => localName), ["divisions", "time"]);
    assert.ok(measures.slice(1, start).every((measure) =>
      measure.getElementsByTagName("key").length === 0 && measure.getElementsByTagName("clef").length === 0));
    const initial = children(measures[0], "attributes")[0];
    const [key] = children(initial, "key");
    const [clef] = children(initial, "clef");
    assert.equal(children(key, "fifths")[0].textContent, "4");
    assert.deepEqual(["sign", "line"].map((tag) => children(clef, tag)[0].textContent), ["G", "2"]);
    attributes.insertBefore(key.cloneNode(true), time);
    attributes.appendChild(clef.cloneNode(true));
  }
  if (terminalFermata) {
    // Dörffel p. 56 and Bach P 967 place the mark over the final repeat barline.
    const [barline, other] = children(last, "barline");
    assert.ok(barline && !other && barline.getAttribute("location") === "right");
    assert.deepEqual(Array.from(barline.children, ({ localName }) => localName), ["bar-style", "repeat"]);
    assert.equal(children(barline, "bar-style")[0].textContent, "light-heavy");
    const [repeat] = children(barline, "repeat");
    assert.equal(repeat.getAttribute("direction"), "backward");
    const fermata = score.createElement("fermata");
    fermata.setAttribute("type", "upright");
    fermata.textContent = "normal";
    barline.insertBefore(fermata, repeat);
  }
  const [previousTitle] = children(root, "movement-title");
  if (previousTitle) root.removeChild(previousTitle);
  const heading = score.createElement("movement-title");
  heading.textContent = title;
  root.insertBefore(heading, children(root, "identification")[0]);
  for (const [index, measure] of measures.entries()) {
    if (index < start || index >= end) part.removeChild(measure);
  }
  return zipSync({ "META-INF/container.xml": mxl["META-INF/container.xml"],
    [xmlPath]: strToU8(new XMLSerializer().serializeToString(score)) }, { mtime: new Date(2000, 0, 1), level: 9 });
}

function midiExcerpt({ id, start, end, attacks, first, pickup, pause }) {
  const track = [];
  const active = new Map();
  let count = 0;
  let last = 0;
  let port = 0;
  let removed = 0;
  for (const { tick, event } of events) {
    if (tick < start || tick >= end || event.type === "endOfTrack") continue;
    if (pause && pause.start <= tick && tick < pause.end) {
      // MuseScore places a one-second section pause before this repeat return.
      // Dörffel p. 55 and the autograph go straight to the reprise pickup.
      assert.equal(active.size, 0, `No note may bridge the exporter pause in ${id}`);
      assert.deepEqual([tick, event.type, event.microsecondsPerBeat], [pause.start, "setTempo", pause.tempo]);
      removed++;
      continue;
    }
    const absolute = tick - start - (pause && tick >= pause.end ? pause.end - pause.start : 0);
    if (event.type === "portPrefix") port = event.port;
    if (event.type === "noteOn" || event.type === "noteOff") {
      const key = `${port}:${event.channel}:${event.noteNumber}`;
      const sounding = active.get(key) ?? 0;
      if (event.type === "noteOn" && event.velocity > 0) {
        if (count === 0) assert.deepEqual([absolute, event.noteNumber], [pickup, first], id);
        count++;
        active.set(key, sounding + 1);
      } else {
        assert.ok(sounding > 0, `${id} has an unmatched release at native tick ${tick}`);
        if (sounding === 1) active.delete(key);
        else active.set(key, sounding - 1);
      }
    }
    track.push({ ...event, deltaTime: absolute - last });
    last = absolute;
  }
  if (pause) {
    assert.equal(removed, 1);
    assert.ok(events.some(({ tick, event }) =>
      tick === pause.end && event.type === "setTempo" && event.microsecondsPerBeat === pause.restoredTempo));
  }
  assert.equal(count, attacks, id);
  assert.equal(active.size, 0, `${id} ends with a sounding reference note`);
  const duration = end - start - (pause ? pause.end - pause.start : 0);
  track.push({ deltaTime: duration - last, type: "endOfTrack", meta: true });
  return Uint8Array.from(writeMidi({ header: midi.header, tracks: [track] }));
}

mkdirSync(output, { recursive: true });
for (const movement of movements) {
  writeFileSync(join(output, `${movement.id}.mxl`), scoreExcerpt(movement));
  writeFileSync(join(output, `${movement.id}.reference.mid`), midiExcerpt(movement));
}
