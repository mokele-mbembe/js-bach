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
const comparisonRanges = [
  ["prelude", 0, 90_840],
  ["allemande", 90_840, 183_000],
  ["courante", 183_000, 275_160],
  ["menuet", 355_800, 528_600],
  ["gigue", 528_600, 638_040],
];
const suiteMidiHash = "7e5efb71e40ea4c8f79dda3265dff47f2a6aa6b7f9a0cf3f9de30d88fe3f915a";
const suiteScoreHash = "92dac2b00b166fd051c2d9b7e59c0637342fcbe48e5419134cde6151590437d8";

function readLocked(file, sha256) {
  const bytes = readFileSync(new URL(file, sourceDirectory));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256, file);
  return bytes;
}

function midiExcerpt({ header, tracks: [suiteTrack] }, start, end) {
  let tick = 0;
  let previous = start;
  let port = 0;
  const track = [];
  for (const event of suiteTrack) {
    tick += event.deltaTime;
    if (tick >= end) break;
    if (tick < start) {
      if (event.type === "portPrefix") port = event.port;
      continue;
    }
    if (!["noteOn", "noteOff", "setTempo", "portPrefix"].includes(event.type)) continue;
    if (track.length === 0 && port !== 0) track.push({ deltaTime: 0, type: "portPrefix", port, meta: true });
    track.push({ ...event, deltaTime: tick - previous });
    previous = tick;
  }
  assert.ok(track.length > 0, "Empty MIDI excerpt");
  track.push({ deltaTime: end - previous, type: "endOfTrack", meta: true });
  return Uint8Array.from(writeMidi({ header, tracks: [track] }));
}

function children(node, tag) {
  return Array.from(node.children).filter((child) => child.localName === tag);
}

function scoreExcerpt(entries, [start, end], title) {
  const score = new DOMParser({ onError: onErrorStopParsing }).parseFromString(strFromU8(entries["score.xml"]), "application/xml");
  const [part, extra] = children(score.documentElement, "part");
  assert.ok(part && !extra && part.getAttribute("id") === "P1", "Expected one cello part");
  const measures = children(part, "measure");
  assert.equal(measures.length, 277);
  const [movementTitle] = children(score.documentElement, "movement-title");
  assert.equal(movementTitle.textContent, "Cello Suite No. 2 in D minor");
  movementTitle.textContent = title;
  const first = measures[start];

  if (title === "Allemande") {
    assert.equal(first.getAttribute("number"), "0");
    assert.equal(first.getAttribute("implicit"), "yes");
    assert.equal(first.getElementsByTagName("repeat").length, 0);
    const [secondReprise] = children(measures[76], "barline");
    assert.equal(secondReprise.getAttribute("location"), "left");
    assert.equal(children(secondReprise, "repeat")[0].getAttribute("direction"), "forward");
    first.insertBefore(secondReprise.cloneNode(true), first.firstChild);
  }

  const isMenuet = title === "Menuet I & II";
  if (isMenuet || title === "Gigue") {
    const label = isMenuet ? "segno" : "coda";
    const markers = children(first, "direction").filter((node) => node.getElementsByTagName(label).length > 0);
    assert.equal(markers.length, 1, `Expected the ${title} entry ${label} marker`);
    const [marker] = markers;
    const [directionType, sound] = [...marker.children];
    assert.deepEqual([...marker.children].map(({ localName }) => localName), ["direction-type", "sound"]);
    assert.deepEqual([...directionType.children].map(({ localName }) => localName), [label]);
    assert.equal(sound.attributes.length, 1);
    assert.equal(sound.getAttribute(label), label);
    first.removeChild(marker);
  }

  if (isMenuet) {
    const menuetIEnding = measures[174];
    const menuetIIEnding = measures[198];
    assert.equal(menuetIEnding.getAttribute("number"), "24");
    assert.equal(menuetIIEnding.getAttribute("number"), "48");
    const [toCoda] = menuetIEnding.getElementsByTagName("sound");
    const [daCapo] = menuetIIEnding.getElementsByTagName("sound");
    assert.equal(toCoda.attributes.length, 1);
    assert.equal(toCoda.getAttribute("tocoda"), "coda");
    assert.equal(daCapo.attributes.length, 1);
    assert.equal(daCapo.getAttribute("dacapo"), "yes");
    const [words] = menuetIEnding.getElementsByTagName("words");
    assert.equal(words.textContent, "To Coda");
    words.textContent = "Fine";
    toCoda.removeAttribute("tocoda");
    toCoda.setAttribute("fine", "yes");
    daCapo.setAttribute("time-only", "2");
  }

  if (start > 0) {
    const clefs = part.getElementsByTagName("clef");
    assert.equal(clefs.length, 1);
    const clef = clefs[0];
    assert.equal(clef.getElementsByTagName("sign")[0].textContent, "F");
    assert.equal(clef.getElementsByTagName("line")[0].textContent, "4");
    const [attributes] = children(first, "attributes");
    assert.equal(children(attributes, "clef").length, 0);
    attributes.appendChild(clef.cloneNode(true));
  }

  for (const [index, measure] of measures.entries()) {
    if (index < start || index >= end) part.removeChild(measure);
  }
  const xml = new XMLSerializer().serializeToString(score);
  // ZIP uses local DOS date components. A fixed local timestamp keeps the bytes stable across time zones.
  return zipSync({ "META-INF/container.xml": entries["META-INF/container.xml"], "score.xml": strToU8(xml) },
    { mtime: new Date(2000, 0, 1), level: 9 });
}

mkdirSync(output, { recursive: true });
const midi = parseMidi(readLocked("openscore-suite.mid", suiteMidiHash));
assert.deepEqual(midi.header, { format: 1, numTracks: 1, ticksPerBeat: 480 });
assert.equal(midi.tracks.length, 1);
const originalScore = unzipSync(readLocked("openscore-suite.mxl", suiteScoreHash));
for (const [slug, start, end] of comparisonRanges) {
  writeFileSync(resolve(output, `${slug}.reference.mid`), midiExcerpt(midi, start, end));
}
writeFileSync(resolve(output, "prelude.mxl"), scoreExcerpt(originalScore, [0, 63], "Prelude"));
writeFileSync(resolve(output, "allemande.mxl"), scoreExcerpt(originalScore, [63, 89], "Allemande"));
writeFileSync(resolve(output, "menuet.mxl"), scoreExcerpt(originalScore, [151, 199], "Menuet I & II"));
writeFileSync(resolve(output, "gigue.mxl"), scoreExcerpt(originalScore, [199, 277], "Gigue"));
