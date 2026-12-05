import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { parseMidi, writeMidi } from "midi-file";

const sourceDirectory = new URL("./", import.meta.url);
const outputDirectory = process.argv[2] ?? fileURLToPath(sourceDirectory);
const midiStart = 261_120;
const midiEnd = 263_040;

// Rust, BGA Vol. 19, p. 74. The cembalo shares the last written stave.
const partNames = [
  "Violino I", "Violino II", "Violino III",
  "Viola I", "Viola II", "Viola III",
  "Violoncello I", "Violoncello II", "Violoncello III",
  "Violone", "Clavicembalo",
];
const writtenPitches = [
  ["A4", "B4"], ["E4", "F#4"], ["E4", "D#4"],
  ["A4", "D#4"], ["C4", "F#3"], ["C3", "G3"],
  ["C3", "B2"], ["C3", "B2"], ["C3", "B2"],
  ["C3", "B2"], ["C3", "B2"],
];
const soundingPitches = [
  [69, 71], [64, 66], [64, 63], [69, 63], [60, 54], [48, 55],
  [48, 47], [48, 47], [48, 47], [36, 35], [48, 47],
];
const channels = [0, 3, 6, 10, 13, 0, 3, 6, 10, 13, 0];

function readLocked(file, sha256) {
  const bytes = readFileSync(new URL(file, sourceDirectory));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256, file);
  return bytes;
}

const children = (element, name) => [...element.children].filter(({ localName }) => localName === name);
const firstText = (element, name) => children(element, name)[0]?.textContent;

function extractScore(archive) {
  const parser = new DOMParser({ onError: onErrorStopParsing });
  const containerFile = "META-INF/container.xml";
  const container = parser.parseFromString(strFromU8(archive[containerFile]), "application/xml");
  const scoreFile = container.getElementsByTagName("rootfile")[0].getAttribute("full-path");
  const document = parser.parseFromString(strFromU8(archive[scoreFile]), "application/xml");
  const root = document.documentElement;
  const [partList] = children(root, "part-list");
  const declarations = children(partList, "score-part");
  const parts = children(root, "part");
  const partIds = partNames.map((_, index) => `P${index + 1}`);
  assert.deepEqual(declarations.map((part) => part.getAttribute("id")), partIds);
  assert.deepEqual(parts.map((part) => part.getAttribute("id")), partIds);
  assert.deepEqual(declarations.map((part) => firstText(part, "part-name")), partNames);

  for (const [index, part] of parts.entries()) {
    const measures = children(part, "measure");
    assert.equal(measures.length, 186);
    const adagio = measures[137];
    assert.equal(adagio.getAttribute("number"), "137");
    assert.equal(adagio.getElementsByTagName("repeat").length, 0);
    const notes = children(adagio, "note");
    assert.equal(notes.length, 2);
    assert.deepEqual(notes.map((note) => firstText(note, "duration")), ["16", "16"]);
    assert.deepEqual(notes.map((note) => firstText(note, "type")), ["half", "half"]);
    assert.deepEqual(notes.map((note) => note.getElementsByTagName("fermata").length), [0, 1]);
    assert.deepEqual(notes.map((note) => {
      const [pitch] = children(note, "pitch");
      const alter = firstText(pitch, "alter");
      assert.ok(alter === undefined || alter === "1");
      return firstText(pitch, "step") + (alter === "1" ? "#" : "") + firstText(pitch, "octave");
    }), writtenPitches[index]);

    if (index === 10) {
      // The extra playback track duplicates the printed bass at written pitch.
      partList.removeChild(declarations[index]);
      root.removeChild(part);
      continue;
    }

    const [attributes] = children(adagio, "attributes");
    assert.deepEqual([...attributes.children].map(({ localName }) => localName), ["time"]);
    const [meter] = children(attributes, "time");
    assert.deepEqual([firstText(meter, "beats"), firstText(meter, "beat-type")], ["4", "4"]);
    assert.ok(measures.slice(1, 137).every((measure) => children(measure, "attributes").length === 0));
    const [inherited] = children(measures[0], "attributes");
    const [divisions] = children(inherited, "divisions");
    const [key] = children(inherited, "key");
    const [clef] = children(inherited, "clef");
    const transposes = children(inherited, "transpose");
    assert.equal(divisions.textContent, "8");
    assert.equal(firstText(key, "fifths"), "1");
    assert.equal(transposes.length, index === 9 ? 1 : 0);
    if (index === 9) {
      const [transpose] = transposes;
      assert.deepEqual(["diatonic", "chromatic", "octave-change"].map((tag) => firstText(transpose, tag)),
        ["0", "0", "-1"]);
    }
    attributes.insertBefore(divisions.cloneNode(true), meter);
    attributes.insertBefore(key.cloneNode(true), meter);
    attributes.appendChild(clef.cloneNode(true));
    for (const transpose of transposes) attributes.appendChild(transpose.cloneNode(true));
    for (const measure of measures) if (measure !== adagio) part.removeChild(measure);
  }

  assert.equal(root.getElementsByTagName("words")[0].textContent, "Adagio");
  const title = document.createElement("movement-title");
  title.textContent = "Adagio";
  root.insertBefore(title, children(root, "identification")[0]);
  const xml = strToU8(new XMLSerializer().serializeToString(document));
  return zipSync({ [containerFile]: archive[containerFile], [scoreFile]: xml }, { level: 9, mtime: new Date(2000, 0, 1) });
}

function extractMidi({ header, tracks }) {
  assert.deepEqual(header, { format: 1, numTracks: 11, ticksPerBeat: 480 });
  assert.equal(tracks.length, 11);
  const inheritedTypes = new Set(["trackName", "keySignature", "portPrefix", "programChange", "setTempo"]);
  const excerpt = tracks.map((track, index) => {
    let absoluteTick = 0;
    let previous = midiStart;
    const selected = [];
    const attacks = [];
    const releases = [];
    for (const event of track) {
      absoluteTick += event.deltaTime;
      if (absoluteTick < midiStart || absoluteTick >= midiEnd || event.type === "endOfTrack") {
        if (absoluteTick === 0 && inheritedTypes.has(event.type)) selected.push({ ...event, deltaTime: 0 });
        continue;
      }
      if (event.type === "noteOn" && event.velocity > 0) {
        attacks.push([absoluteTick, event.channel, event.noteNumber]);
      } else if (event.type === "noteOff" || event.type === "noteOn") {
        releases.push([absoluteTick, event.channel, event.noteNumber]);
      }
      selected.push({ ...event, deltaTime: absoluteTick - previous });
      previous = absoluteTick;
    }
    const channel = channels[index];
    const [first, second] = soundingPitches[index];
    assert.deepEqual(attacks, [[midiStart, channel, first], [midiStart + 960, channel, second]]);
    assert.deepEqual(releases, [[midiStart + 959, channel, first], [midiEnd - 1, channel, second]]);
    selected.push({ type: "endOfTrack", meta: true, deltaTime: midiEnd - previous });
    return selected;
  });
  // The original P11 MIDI track has the same two attacks at written bass pitch.
  return Uint8Array.from(writeMidi({ header: { ...header, numTracks: 10 }, tracks: excerpt.slice(0, 10) }));
}

const originalMxl = unzipSync(readLocked("openscore-4927174.mxl", "eea87b4c88be75c9dd6f46d41150981822effc9b4d8388a427b421b6d0a95bc0"));
const originalMidi = parseMidi(readLocked("openscore-4927174.mid", "2e553513931d9e22fffbb7149cacd591babe11b32aa177805812a8f18e369ce8"));
const mxl = extractScore(originalMxl);
const midi = extractMidi(originalMidi);
mkdirSync(outputDirectory, { recursive: true });
writeFileSync(join(outputDirectory, "adagio.mxl"), mxl);
writeFileSync(join(outputDirectory, "adagio.reference.mid"), midi);
