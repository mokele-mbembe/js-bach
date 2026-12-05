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

const movements = [
  { id: "allegro", measureRange: [0, 84], numbers: ["1", "84"], mark: "I. Allegretto.",
    start: 0, end: 161_280, attacks: [461, 426, 807, 653, 540, 676, 772, 755, 621, 497, 682, 659] },
  { id: "adagio", measureRange: [84, 123], numbers: ["1", "39"], mark: "II. Adagio.",
    start: 162_720, end: 218_880, attacks: [0, 0, 273, 96, 95, 197, 258, 116, 98, 97, 197, 197] },
];

function children(node, tag) {
  return Array.from(node.children).filter((child) => child.localName === tag);
}

function attributes(element) {
  return Array.from(element.attributes, ({ name }) => name).sort();
}

function reviewedScore() {
  const zip = unzipSync(readSource("verits99-5856348.mxl", "10c7fcccc9b5f257e89f7cadadf585d0f5cc697f548f94c8b5a5e053f86db192"));
  const member = "QmbBwXeQbDgTbHZg3aB6n2bXUhpVs9ZSMDX3awLdtEk9UU.xml";
  assert.deepEqual(Object.keys(zip), ["META-INF/container.xml", member]);
  const score = new DOMParser({ onError: onErrorStopParsing }).parseFromString(strFromU8(zip[member]), "application/xml");
  const parts = children(score.documentElement, "part");
  assert.deepEqual(parts.map((part) => part.getAttribute("id")),
    Array.from({ length: 12 }, (_, index) => `P${index + 1}`));

  for (const part of parts) {
    const measures = children(part, "measure");
    assert.equal(measures.length, 444);
    for (const { measureRange: [start, end], numbers, mark } of movements) {
      assert.deepEqual([measures[start], measures[end - 1]].map((measure) => measure.getAttribute("number")), numbers);
      if (part === parts[0]) assert.equal(measures[start].getElementsByTagName("words")[0].textContent, mark);
      for (const measure of measures.slice(start, end)) {
        assert.equal(measure.getElementsByTagName("repeat").length, 0);
        assert.equal(measure.getElementsByTagName("ending").length, 0);
      }
    }
    for (const measure of measures.slice(movements.at(-1).measureRange[1])) part.removeChild(measure);
  }

  let mezzoForte = 0;
  for (const dynamic of score.getElementsByTagName("dynamics").filter((item) => children(item, "mf").length > 0)) {
    const [mark, other] = dynamic.children;
    assert.ok(mark?.localName === "mf" && !other);
    assert.equal(mark.attributes.length, 0);
    assert.equal(mark.textContent, "");
    assert.equal(dynamic.parentNode.localName, "direction-type");
    assert.deepEqual(attributes(dynamic), ["default-x", "default-y", "relative-y"]);
    const words = score.createElement("words");
    for (const { name, value } of dynamic.attributes) words.setAttribute(name, value);
    words.textContent = "mf";
    dynamic.parentNode.replaceChild(words, dynamic);
    mezzoForte++;
  }
  assert.equal(mezzoForte, 128);

  const dashCount = { start: 0, stop: 0 };
  for (const dashes of Array.from(score.getElementsByTagName("dashes"))) {
    const type = dashes.getAttribute("type");
    assert.ok(type === "start" || type === "stop");
    assert.equal(dashes.getAttribute("number"), "1");
    assert.equal(dashes.textContent, "");
    assert.equal(dashes.parentNode.localName, "direction-type");
    assert.deepEqual(attributes(dashes), type === "start" ? ["default-y", "number", "type"] : ["number", "type"]);
    const bracket = score.createElement("bracket");
    for (const { name, value } of dashes.attributes) bracket.setAttribute(name, value);
    bracket.setAttribute("line-type", "dashed");
    bracket.setAttribute("line-end", "none");
    dashes.parentNode.replaceChild(bracket, dashes);
    dashCount[type]++;
  }
  assert.deepEqual(dashCount, { start: 41, stop: 41 });

  for (const [kind, partId, numbers] of [["caesura", "P1", ["39"]], ["detached-legato", "P12", ["36", "37", "38"]]]) {
    const positions = [];
    for (const indication of Array.from(score.getElementsByTagName(kind))) {
      const articulations = indication.parentNode;
      const notations = articulations.parentNode;
      const note = notations.parentNode;
      const measure = note.parentNode;
      assert.equal(articulations.localName, "articulations");
      assert.equal(notations.localName, "notations");
      assert.equal(note.localName, "note");
      assert.equal(measure.localName, "measure");
      assert.equal(measure.parentNode.getAttribute("id"), partId);
      positions.push(measure.getAttribute("number"));
      assert.equal(articulations.children.length, 1);
      assert.equal(articulations.attributes.length, 0);
      assert.equal(indication.attributes.length, 0);
      assert.equal(indication.textContent, "");
      if (kind === "caesura") assert.equal(children(note, "rest").length, 1);
      const annotation = score.createElement("other-notation");
      annotation.setAttribute("type", "single");
      annotation.textContent = kind;
      notations.replaceChild(annotation, articulations);
    }
    assert.deepEqual(positions, numbers);
  }

  zip[member] = strToU8(new XMLSerializer().serializeToString(score));
  return zipSync(zip, { level: 9, mtime: new Date(2000, 0, 1) });
}

const midi = parseMidi(readSource("verits99-5856348.mid", "5a760f7f0f2d6d411897604de5dc9f2d60e0042a6d9a0d4df3a8fd9324451ba2"));
assert.deepEqual(midi.header, { format: 1, numTracks: 12, ticksPerBeat: 480 });
assert.equal(midi.tracks.length, 12);
const originalTracks = midi.tracks.map((track) => {
  let position = 0;
  return track.map((event) => ({ tick: position += event.deltaTime, event }));
});

function isNote(event) {
  return event.type === "noteOn" || event.type === "noteOff";
}

function midiExcerpt({ id, start, end, attacks }) {
  const tracks = originalTracks.map((origin, index) => {
    const track = [];
    const active = new Map();
    let port = 0;
    let count = 0;
    let previous = start;
    for (const { tick, event } of origin) {
      if (tick < start) {
        if (event.type === "portPrefix") port = event.port;
        continue;
      }
      if (tick >= end) break;
      if (event.type === "endOfTrack") continue;
      if (event.type === "portPrefix") port = event.port;
      if (isNote(event)) {
        const key = `${port}:${event.channel}:${event.noteNumber}`;
        const sounding = active.get(key) ?? 0;
        if (event.type === "noteOn" && event.velocity > 0) {
          active.set(key, sounding + 1);
          count++;
        } else {
          assert.ok(sounding > 0, `${id} track ${index} has a release without an attack at native tick ${tick}`);
          if (sounding === 1) active.delete(key);
          else active.set(key, sounding - 1);
        }
      }
      track.push({ ...event, deltaTime: tick - previous });
      previous = tick;
    }
    assert.equal(count, attacks[index], `${id} track ${index} attack count`);
    assert.equal(active.size, 0, `${id} track ${index} ends with a sounding note`);
    track.push({ meta: true, type: "endOfTrack", deltaTime: end - previous });
    return track;
  });
  return Uint8Array.from(writeMidi({ header: midi.header, tracks }));
}

for (const [start, end] of [[161_280, 162_720], [218_880, 220_320]]) {
  for (const track of originalTracks) {
    assert.ok(track.every(({ tick, event }) => tick < start || tick >= end || !isNote(event)),
      `Sounding reference event between movements at native ticks ${start}–${end}`);
  }
}

mkdirSync(output, { recursive: true });
writeFileSync(join(output, "verits99-5856348-reviewed.mxl"), reviewedScore());
for (const movement of movements) writeFileSync(join(output, `${movement.id}.reference.mid`), midiExcerpt(movement));
