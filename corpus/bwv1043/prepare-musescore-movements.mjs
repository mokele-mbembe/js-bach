import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { parseMidi, writeMidi } from "midi-file";

const source = new URL("./", import.meta.url);
const output = process.argv[2] ?? fileURLToPath(source);
const partIds = ["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8"];
const names = ["Solo Violin I", "Solo Violin II", "Violin I", "Violin II", "Viola", "Continuo"];
const trackNames = ["VIolin", "violin", "Violin 1", "Violin 2", "Viola", "Continuo", "Harpsichord", "Harpsichord", "Harp", "Harp"];
const movements = [
  { slug: "largo-ma-non-tanto", title: "Largo ma non tanto", measures: [88, 138], midi: [171_840, 316_320] },
  { slug: "allegro", title: "Allegro", measures: [138, 293], midi: [316_320, 537_600] },
];

function readLocked(file, sha256) {
  const bytes = readFileSync(new URL(file, source));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256, file);
  return bytes;
}

function children(node, tag) {
  return Array.from(node.children).filter((child) => child.localName === tag);
}

function restoreAttributes(measures, start, partIndex) {
  const [attributes] = children(measures[start], "attributes");
  assert.deepEqual([...attributes.children].map(({ localName }) => localName), ["divisions", "time"]);
  for (const tag of ["key", "clef"]) {
    const prior = measures.slice(0, start).flatMap((measure) => children(measure, "attributes"))
      .flatMap((entry) => children(entry, tag));
    const inherited = prior.at(-1);
    assert.ok(inherited && !inherited.hasAttribute("number"), `Expected inherited ${tag} on ${partIds[partIndex]}`);
    if (tag === "key") attributes.insertBefore(inherited.cloneNode(true), children(attributes, "time")[0]);
    else attributes.appendChild(inherited.cloneNode(true));
  }
}

function reconcileLargoTempo(measure) {
  const directions = children(measure, "direction").filter((direction) =>
    children(direction, "sound").some((sound) => sound.hasAttribute("tempo")));
  assert.equal(directions.length, 2);
  const [text, metronome] = directions;
  const [textSound] = children(text, "sound");
  assert.equal(text.getElementsByTagName("words")[0].textContent, "Largo");
  assert.equal(textSound.attributes.length, 1);
  assert.equal(textSound.getAttribute("tempo"), "96");
  assert.equal(children(metronome, "sound")[0].getAttribute("tempo"), "60");
  assert.equal(metronome.getElementsByTagName("beat-unit")[0].textContent, "quarter");
  assert.equal(metronome.getElementsByTagName("per-minute")[0].textContent, "60");
  text.removeChild(textSound);
}

function scoreExcerpt(entries, { title, measures: [start, end] }) {
  const document = new DOMParser({ onError: onErrorStopParsing }).parseFromString(strFromU8(entries["score.xml"]), "application/xml");
  const score = document.documentElement;
  const [partList] = children(score, "part-list");
  const definitions = children(partList, "score-part");
  const parts = children(score, "part");
  for (const entries of [definitions, parts]) assert.deepEqual(entries.map((part) => part.getAttribute("id")), partIds);
  const movementTitle = document.createElement("movement-title");
  movementTitle.textContent = title;
  score.insertBefore(movementTitle, children(score, "identification")[0]);

  // The last two parts each double the viola and continuo. The BGA score prints those lines once.
  for (const [index, part] of parts.entries()) {
    const definition = definitions[index];
    if (index >= names.length) {
      partList.removeChild(definition);
      score.removeChild(part);
      continue;
    }
    children(definition, "part-name")[0].textContent = names[index];
    const measures = children(part, "measure");
    assert.equal(measures.length, 293);
    assert.equal(measures[start].getAttribute("number"), "1");
    assert.equal(measures[end - 1].getAttribute("number"), String(end - start));
    restoreAttributes(measures, start, index);
    if (start === 88 && index === 0) reconcileLargoTempo(measures[start]);
    for (const [index, measure] of measures.entries()) {
      if (index < start || index >= end) part.removeChild(measure);
    }
  }

  const xml = new XMLSerializer().serializeToString(document);
  return zipSync({ "META-INF/container.xml": entries["META-INF/container.xml"], "score.xml": strToU8(xml) },
    { mtime: new Date(2000, 0, 1), level: 9 });
}

function midiExcerpt(events, start, end) {
  let tick = 0;
  let previous = start;
  let port = 0;
  const track = [];
  for (const event of events) {
    tick += event.deltaTime;
    if (tick >= end) break;
    if (tick < start) {
      if (event.type === "portPrefix") port = event.port;
      continue;
    }
    if (!["noteOn", "noteOff", "setTempo", "portPrefix"].includes(event.type)) continue;
    if (!track.length && port !== 0) track.push({ deltaTime: 0, type: "portPrefix", port, meta: true });
    track.push({ ...event, deltaTime: tick - previous });
    previous = tick;
  }
  assert.ok(track.some(({ type }) => type === "noteOn"), "Expected a sounding part in the reference excerpt");
  track.push({ deltaTime: end - previous, type: "endOfTrack", meta: true });
  return track;
}

const midi = parseMidi(readLocked("musescore-3524781.mid", "fe992026cc5137d1e04f31d36c38b6202a237949dae6215d5dfcd467729d2da2"));
assert.deepEqual(midi.header, { format: 1, numTracks: 10, ticksPerBeat: 480 });
assert.deepEqual(midi.tracks.map((events) => events.find(({ type }) => type === "trackName").text.replace(/\0+$/u, "")), trackNames);
const score = unzipSync(readLocked("musescore-3524781.mxl", "d6cc531555be31fe7734f879ec2151826bab3129d52d04669aa354a7195d9089"));
mkdirSync(output, { recursive: true });
for (const movement of movements) {
  const tracks = midi.tracks.slice(0, names.length).map((events) => midiExcerpt(events, ...movement.midi));
  const reference = writeMidi({ header: { ...midi.header, numTracks: tracks.length }, tracks });
  writeFileSync(resolve(output, `${movement.slug}.reference.mid`), Uint8Array.from(reference));
  writeFileSync(resolve(output, `${movement.slug}.mxl`), scoreExcerpt(score, movement));
}
