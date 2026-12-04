import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { parseMidi, writeMidi } from "midi-file";

const sourceDirectory = new URL("./", import.meta.url);
const output = process.argv[2] ?? fileURLToPath(sourceDirectory);
const midiStart = 794_880;
const midiEnd = 941_760;

function readLocked(file, sha256) {
  const bytes = readFileSync(new URL(file, sourceDirectory));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256, file);
  return bytes;
}

const children = (element, name) => Array.from(element.children).filter(({ localName }) => localName === name);

function excerptScore(archive) {
  const parser = new DOMParser({ onError: onErrorStopParsing });
  const containerFile = "META-INF/container.xml";
  const container = parser.parseFromString(strFromU8(archive[containerFile]), "application/xml");
  const path = container.getElementsByTagName("rootfile")[0].getAttribute("full-path");
  const document = parser.parseFromString(strFromU8(archive[path]), "application/xml");
  const root = document.documentElement;
  const [part, surplus] = children(root, "part");
  assert.ok(part && !surplus && part.getAttribute("id") === "P1");
  assert.equal(root.getElementsByTagName("midi-program")[0].textContent, "41");
  const measures = children(part, "measure");
  assert.equal(measures.length, 528);
  const scoreStart = 426;
  const excerpt = measures.slice(scoreStart);
  assert.deepEqual(excerpt.map((measure) => Number(measure.getAttribute("number"))),
    Array.from({ length: 102 }, (_, index) => scoreStart + index + 1));
  const [first] = excerpt;
  assert.equal(first.getElementsByTagName("words")[0].textContent, "Allegro");
  const [attributes] = children(first, "attributes");
  assert.deepEqual(Array.from(attributes.children, ({ localName }) => localName), ["key", "time"]);
  assert.equal(attributes.getElementsByTagName("fifths")[0].textContent, "0");
  assert.deepEqual(["beats", "beat-type"].map((tag) => attributes.getElementsByTagName(tag)[0].textContent), ["3", "4"]);
  const [inherited] = children(measures[0], "attributes");
  const [divisions] = children(inherited, "divisions");
  assert.equal(divisions.textContent, "16");
  const [staves] = children(inherited, "staves");
  assert.equal(staves.textContent, "2");
  const clefs = children(inherited, "clef");
  assert.deepEqual(clefs.map((clef) => [clef.getAttribute("number"), ...Array.from(clef.children, ({ textContent }) => textContent)]),
    [["1", "G", "2"], ["2", "G", "2"]]);
  assert.ok(measures.slice(1, scoreStart).every((measure) => ["divisions", "staves", "clef"]
    .every((name) => measure.getElementsByTagName(name).length === 0)));
  attributes.insertBefore(divisions.cloneNode(true), attributes.firstElementChild);
  for (const field of [staves, ...clefs]) attributes.appendChild(field.cloneNode(true));

  // Dörffel pp. 45–47 and P 967 mark reprisals after mm. 42 and 102.
  const [firstEnd, secondStart, secondEnd] = [excerpt[41], excerpt[42], excerpt[101]];
  assert.equal(part.getElementsByTagName("repeat").length, 0);
  assert.deepEqual([firstEnd, secondStart, secondEnd].map((measure) => measure.getAttribute("number")), ["468", "469", "528"]);
  assert.equal(children(firstEnd, "barline").length, 0);
  assert.equal(children(secondStart, "barline").length, 0);
  const [finalBarline, surplusBarline] = children(secondEnd, "barline");
  assert.ok(finalBarline && !surplusBarline && finalBarline.getAttribute("location") === "right");
  assert.equal(children(finalBarline, "bar-style")[0].textContent, "light-heavy");
  function makeBarline(location, style) {
    const barline = document.createElement("barline");
    barline.setAttribute("location", location);
    const barStyle = document.createElement("bar-style");
    barStyle.textContent = style;
    barline.appendChild(barStyle);
    return barline;
  }
  const firstEndBarline = makeBarline("right", "light-heavy");
  const secondStartBarline = makeBarline("left", "heavy-light");
  firstEnd.appendChild(firstEndBarline);
  secondStart.insertBefore(secondStartBarline, secondStart.firstElementChild);
  for (const [barline, direction] of [[firstEndBarline, "backward"], [secondStartBarline, "forward"], [finalBarline, "backward"]]) {
    const repeat = document.createElement("repeat");
    repeat.setAttribute("direction", direction);
    barline.appendChild(repeat);
  }
  const title = document.createElement("movement-title");
  title.textContent = "Allegro assai";
  root.insertBefore(title, children(root, "identification")[0]);
  for (const measure of measures.slice(0, scoreStart)) part.removeChild(measure);
  for (const [index, measure] of excerpt.entries()) measure.setAttribute("number", String(index + 1));

  const xml = strToU8(new XMLSerializer().serializeToString(document));
  return zipSync({ [containerFile]: archive[containerFile], [path]: xml }, { level: 9, mtime: new Date(2000, 0, 1) });
}

function excerptMidi({ header, tracks }) {
  assert.deepEqual(header, { format: 1, numTracks: 2, ticksPerBeat: 480 });
  assert.equal(tracks.length, 2);
  const outputTracks = tracks.map((track, index) => {
    const selected = [];
    let tick = 0;
    let previous = midiStart;
    let activePitch;
    let attacks = 0;
    let releases = 0;
    for (const event of track) {
      tick += event.deltaTime;
      if (tick < midiStart || tick >= midiEnd || event.type === "endOfTrack") continue;
      if (event.type === "noteOn" && event.velocity > 0) {
        assert.equal(activePitch, undefined, `Overlapping note at native tick ${tick}`);
        assert.equal(event.channel, 0);
        if (attacks === 0) assert.deepEqual([tick, event.noteNumber], [midiStart, 72]);
        activePitch = event.noteNumber;
        attacks++;
      } else if (event.type === "noteOff" || event.type === "noteOn") {
        assert.equal(event.channel, 0);
        assert.equal(activePitch, event.noteNumber, `Unmatched release at native tick ${tick}`);
        activePitch = undefined;
        releases++;
      }
      selected.push({ ...event, deltaTime: tick - previous });
      previous = tick;
    }
    assert.equal(activePitch, undefined, "The MIDI excerpt cuts through an active note");
    assert.deepEqual([attacks, releases], index === 0 ? [1196, 1196] : [0, 0]);
    if (index === 0) assert.equal(previous, 941_749);
    selected.push({ type: "endOfTrack", meta: true, deltaTime: midiEnd - previous });
    return selected;
  });
  return Uint8Array.from(writeMidi({ header, tracks: outputTracks }));
}

const originalMxl = unzipSync(readLocked("verits99-sonata.mxl", "32501962fc5455e90de2c85896b3f97c51bd9b7202f50b3f202a4ebb8e4116d2"));
const originalMidi = parseMidi(readLocked("verits99-sonata.mid", "18fa0f175ea93d553f32569428394947d61c080080298c08b811bea8833c7924"));
mkdirSync(output, { recursive: true });
writeFileSync(join(output, "allegro-assai.mxl"), excerptScore(originalMxl));
writeFileSync(join(output, "allegro-assai.reference.mid"), excerptMidi(originalMidi));
