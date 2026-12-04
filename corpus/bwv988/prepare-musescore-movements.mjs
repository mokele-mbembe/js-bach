import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { parseMidi, writeMidi } from "midi-file";
import { muteDisabledNotes } from "./musescore-muted-notes.mjs";

const directory = new URL("./", import.meta.url);
const output = process.argv[2] ?? fileURLToPath(directory);
const parser = new DOMParser({ onError: onErrorStopParsing });
const metadataOrder = ["divisions", "key", "time", "staves", "clef"];
const children = (node, name) => [...node.children].filter(({ localName }) => localName === name);
const child = (node, name) => children(node, name)[0];
const text = (node, name) => child(node, name)?.textContent;
const parseXml = (bytes) => parser.parseFromString(strFromU8(bytes), "application/xml");

function readLocked(file, sha256) {
  const bytes = readFileSync(new URL(file, directory));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256, file);
  return bytes;
}

function rangedTracks(tracks) {
  return tracks.map((events) => {
    let tick = 0;
    return events.map((event) => {
      tick += event.deltaTime;
      return { tick, event };
    });
  });
}

function toNativeTick(windows, tick) {
  for (const [start, end] of windows) {
    const duration = end - start;
    if (tick < duration) return start + tick;
    tick -= duration;
  }
  assert.fail("Written tempo falls outside the audited reference windows");
}

function restoreAttributes(measures, start) {
  const inherited = new Map();
  const scope = (element) => `${element.localName}:${element.getAttribute("number") ?? ""}`;
  for (const measure of measures.slice(0, start)) {
    for (const attributes of children(measure, "attributes")) {
      for (const field of attributes.children) {
        assert.ok(metadataOrder.includes(field.localName), `Unexpected inherited attribute ${field.localName}`);
        inherited.set(scope(field), field);
      }
    }
  }
  const attributes = child(measures[start], "attributes");
  assert.equal(text(attributes, "divisions"), "480");
  for (const field of attributes.children) inherited.delete(scope(field));
  for (const field of inherited.values()) {
    const before = [...attributes.children].find((item) => metadataOrder.indexOf(item.localName) > metadataOrder.indexOf(field.localName));
    attributes.insertBefore(field.cloneNode(true), before ?? null);
  }
}

function confirmedTempos(measures, windows, nativeTempo, fermataTempos = []) {
  const fermatas = new Map(fermataTempos.map((entry) => [entry.tick, entry]));
  let measureStart = 0;
  for (const measure of measures) {
    let cursor = 0;
    let farthest = 0;
    for (const element of measure.children) {
      const duration = Number(text(element, "duration") ?? 0);
      if (element.localName === "backup") cursor -= duration;
      if (element.localName === "forward" || (element.localName === "note" && !child(element, "chord"))) cursor += duration;
      farthest = Math.max(farthest, cursor);
      if (element.localName !== "direction") continue;
      const sound = child(element, "sound");
      const tempo = sound?.getAttribute("tempo");
      if (tempo == null) continue;
      const offset = child(element, "offset");
      assert.ok(!child(sound, "offset"));
      if (offset) assert.ok(!offset.hasAttribute("sound") && /^-\d+$/u.test(offset.textContent));
      const nativeTick = toNativeTick(windows, measureStart + cursor + Number(offset?.textContent ?? 0));
      const actual = nativeTempo.get(nativeTick);
      const written = 60_000_000 / Number(tempo);
      const fermata = fermatas.get(nativeTick);
      if (fermata) {
        assert.equal(Number(tempo), fermata.bpm);
        assert.ok(actual !== undefined && Math.abs(actual - written * 3) <= 2);
        assert.ok(Math.abs(nativeTempo.get(fermata.resumeTick) - written) <= 2);
        fermatas.delete(nativeTick);
      } else {
        assert.ok(actual !== undefined && Math.abs(actual - written) <= 2,
          `Native MIDI does not confirm tempo ${tempo} at ${nativeTick}`);
      }
      if (offset) offset.setAttribute("sound", "yes");
    }
    measureStart += farthest;
  }
  assert.equal(fermatas.size, 0, "Unused fermata tempo anchor");
  assert.equal(measureStart, windows.reduce((ticks, [start, end]) => ticks + end - start, 0));
}

function scoreExcerpt(original, nativeScore, { title, scoreRange, midiRanges, mutes, fermataTempos }, nativeTempo) {
  const document = parseXml(original["score.xml"]);
  const score = document.documentElement;
  const parts = children(score, "part");
  assert.deepEqual(parts.map((part) => part.getAttribute("id")), ["P1", "P2"]);
  const [start, end] = scoreRange;
  assert.deepEqual(muteDisabledNotes(document, nativeScore, scoreRange), { count: mutes, nonDuplicatedMutes: [] });
  const movementTitle = document.createElement("movement-title");
  movementTitle.textContent = title;
  score.insertBefore(movementTitle, child(score, "identification"));
  for (const part of parts) {
    const measures = children(part, "measure");
    assert.equal(measures.length, 991);
    restoreAttributes(measures, start);
    for (const [index, measure] of measures.entries()) {
      if (index < start || index >= end) part.removeChild(measure);
    }
  }
  confirmedTempos(children(parts[0], "measure"), midiRanges, nativeTempo, fermataTempos);
  const xml = new XMLSerializer().serializeToString(document);
  return zipSync({ "META-INF/container.xml": original["META-INF/container.xml"], "score.xml": strToU8(xml) },
    { mtime: new Date(2000, 0, 1), level: 9 });
}

function midiExcerpt(track, midiRange, windows) {
  const playable = ["noteOn", "noteOff", "setTempo", "keySignature", "timeSignature"];
  const [from, to] = midiRange;
  const title = track.find(({ event }) => event.type === "trackName").event;
  const output = [{ ...title, deltaTime: 0 }];
  let writtenTick = 0;
  let last = 0;
  for (const [start, end] of windows) {
    assert.ok(from <= start && start < end && end <= to);
    for (const { tick, event } of track) {
      if (start <= tick && tick < end && playable.includes(event.type)) {
        const position = writtenTick + tick - start;
        output.push({ ...event, deltaTime: position - last });
        last = position;
      }
    }
    writtenTick += end - start;
  }
  // A native edit may remove a silent separator, never an attack or release from the movement.
  for (const { tick, event } of track) {
    if (from <= tick && tick < to && (event.type === "noteOn" || event.type === "noteOff")) {
      assert.ok(windows.some(([start, end]) => start <= tick && tick < end), `Excluded note message at ${tick}`);
    }
  }
  output.push({ type: "endOfTrack", meta: true, deltaTime: writtenTick - last });
  return output;
}

const midi = parseMidi(readLocked("musescore-14014618.mid", "7e7596173c81af7af91ccbabb9cd99d3eb0f2b32e7a8e62256f9779302d324c8"));
assert.deepEqual(midi.header, { format: 1, numTracks: 4, ticksPerBeat: 480 });
const tracks = rangedTracks(midi.tracks);
assert.deepEqual(tracks.map((track) => track.find(({ event }) => event.type === "trackName").event.text.replace(/\0+$/u, "")),
  ["Manual 2", "Manual 2", "Manual 1", "Manual 1"]);
assert.ok(tracks.every((track) => track.every(({ event }) => event.type !== "portPrefix" || event.port === 0)));
const nativeTempo = new Map(tracks[0].flatMap(({ tick, event }) => event.type === "setTempo" ? [[tick, event.microsecondsPerBeat]] : []));
const original = unzipSync(readLocked("musescore-14014618.mxl", "5b86e7b1c6f00fc8c8887cfdd433c7ce08393477fa3b12d858ba49f6f7c43415"));
const project = unzipSync(readLocked("musescore-14014618.mscz", "9290688a38b566001383a199713985dedbd06400c5c127977e34f92570913b9e"));
const projectScores = Object.keys(project).filter((name) => name.endsWith(".mscx"));
assert.equal(projectScores.length, 1);
const nativeScore = parseXml(project[projectScores[0]]);
const plan = JSON.parse(readFileSync(new URL("musescore-14014618-audit.json", directory), "utf8"));

mkdirSync(output, { recursive: true });
for (const entry of plan) {
  assert.match(entry.id, /^variation-(?:0[1-9]|[12][0-9]|30)$/u);
  const reference = writeMidi({ header: midi.header, tracks: tracks.map((track) => midiExcerpt(track, entry.midiRange, entry.midiRanges)) });
  writeFileSync(resolve(output, `${entry.id}.reference.mid`), Uint8Array.from(reference));
  writeFileSync(resolve(output, `${entry.id}.mxl`), scoreExcerpt(original, nativeScore, entry, nativeTempo));
}
