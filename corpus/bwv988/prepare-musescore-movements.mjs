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
  // Variation 26 declares a meter for each staff, superseding the previous global 3/4.
  if (text(attributes, "staves") === "2" &&
      ["1", "2"].every((n) => children(attributes, "time").some((meter) => meter.getAttribute("number") === n))) {
    inherited.delete("time:");
  }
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

// Only Variation 12 has a manual consisting entirely of two doubled graces.
// Run after the locked project has accounted for all 661 play=0 noteheads.
function retainCanonAtFourth(score, [unused, manual], [from, to]) {
  const pitched = (part) => children(part, "measure").flatMap((bar) => children(bar, "note")
    .filter((note) => child(note, "pitch")).map((note) => [Number(bar.getAttribute("number")), note]));
  const graces = (part) => pitched(part).filter(([, note]) => child(note, "grace")).map(([bar, note]) =>
    [bar, text(note, "voice"), text(note, "staff"), text(note, "type"), text(child(note, "pitch"), "step"),
      text(child(note, "pitch"), "alter") ?? "0", text(child(note, "pitch"), "octave")]);
  assert.equal(pitched(unused).length, 2);
  assert.equal(pitched(manual).length, 663);
  assert.deepEqual(graces(unused), [[19, "5", "2", "16th", "F", "0", "3"], [20, "1", "1", "16th", "E", "0", "5"]]);
  assert.deepEqual(graces(manual), graces(unused));
  const packets = (index, pitch) => tracks[index].flatMap(({ tick, event }) =>
    from <= tick && tick < to && (event.type === "noteOn" || event.type === "noteOff") &&
      (pitch === undefined || event.noteNumber === pitch) ?
      [[tick, event.type, event.noteNumber, event.velocity, event.channel]] : []);
  for (const [track, onset, pitch] of [[0, 549120, 76], [1, 547680, 53]]) {
    const pair = (channel) => [[onset, "noteOn", pitch, 80, channel], [onset + 119, "noteOff", pitch, 0, channel]];
    assert.deepEqual(packets(track), pair(0));
    assert.deepEqual(packets(track + 2, pitch).filter(([tick]) => onset <= tick && tick < onset + 120), pair(1));
  }
  const before = children(unused, "measure");
  const after = children(manual, "measure");
  const tempo = child(before[0], "direction");
  assert.equal(child(tempo, "sound").getAttribute("tempo"), "84");
  assert.equal(before.flatMap((bar) => children(bar, "direction")).length, 1);
  assert.equal(after.flatMap((bar) => children(bar, "direction")).length, 0);
  after[0].insertBefore(tempo.cloneNode(true), child(after[0], "note"));
  const fermatas = children(child(before.at(-1), "barline"), "fermata");
  const finalBar = child(after.at(-1), "barline");
  assert.equal(fermatas.length, 2);
  assert.equal(children(finalBar, "fermata").length, 0);
  for (const fermata of fermatas) finalBar.insertBefore(fermata.cloneNode(true), child(finalBar, "repeat"));
  const list = child(score, "part-list");
  const declarations = children(list, "score-part");
  assert.deepEqual(declarations.map((part) => part.getAttribute("id")), ["P1", "P2"]);
  list.removeChild(declarations[0]);
  score.removeChild(unused);
}

// In these two Aria copies the visible principals are silent only because a hidden
// voice realizes the entire marked figure. Retain the printed line, never both.
function ariaNotation(document, nativeScore, [start, end]) {
  assert.ok((start === 0 || start === 959) && end === start + 32);
  const next = (element) => {
    const siblings = [...element.parentNode.children];
    return siblings[siblings.indexOf(element) + 1];
  };
  const bars = children(children(document.documentElement, "part")[0], "measure").slice(start, end);
  const staves = children(child(nativeScore.documentElement, "Score"), "Staff");
  const nativeVoice = (bar, voice) =>
    children(children(staves[Math.floor((voice - 1) / 4)], "Measure")[start + bar - 1], "voice")[(voice - 1) % 4];
  const substitutions = [[8, 67, 960, 66], [12, 73, 720, 74], [19, 76, 720, 75]];
  const printed = substitutions.map(([bar]) => bars[bar - 1].cloneNode(true));
  assert.deepEqual(muteDisabledNotes(document, nativeScore, [start, end]), {
    count: 3,
    nonDuplicatedMutes: substitutions.map(([bar, pitch, duration]) =>
      ({ index: start + bar - 1, part: 1, tick: 480, pitch, duration, staff: 1, voice: 1 })),
  });
  for (const [index, [bar, pitch, duration, prefix]] of substitutions.entries()) {
    const measure = printed[index];
    const voice = nativeVoice(bar, 2);
    assert.equal(text(child(voice, "location"), "fractions"), "1/4");
    assert.deepEqual(children(voice, "Chord").map((c) => {
      const note = child(c, "Note");
      return [Number(text(note, "pitch")), text(note, "visible"), text(c, "durationType")];
    }), [[prefix, "0", bar === 8 ? "quarter" : "eighth"], [pitch, "0", "quarter"]]);
    const hidden = children(measure, "note").filter((note) => text(note, "voice") === "2");
    assert.deepEqual(hidden.map((n) => [n.getAttribute("print-object"), Number(text(n, "duration"))]),
      [["no", duration - 480], ["no", 480]]);
    const [before, after] = children(measure, "backup");
    assert.deepEqual([Number(text(before, "duration")), Number(text(after, "duration"))], [960, 480 + duration]);
    assert.ok(next(before) === hidden[0] && next(hidden[0]) === hidden[1] &&
      next(hidden[1]) === after);
    for (const item of [before, ...hidden]) measure.removeChild(item);
    child(after, "duration").textContent = "1440";
    bars[bar - 1].parentNode.replaceChild(measure, bars[bar - 1]);
    bars[bar - 1] = measure;
  }

  // MuseScore's custom Symbol glyphs are absent in the web MusicXML.
  // Each belongs to an exact native Note with its own programmed Events.
  const glyphs = {
    ornamentPrecompMordentUpperPrefix: "mordent",
    ornamentTremblement: "inverted-mordent",
    ornamentPrecompSlide: "schleifer",
  };
  const found = [];
  for (const [i, measure] of bars.entries()) {
    for (const voice of [1, 2, 5]) {
      const native = nativeVoice(i + 1, voice);
      if (!native) continue;
      const pitches = children(measure, "note").filter((n) => child(n, "pitch") && Number(text(n, "voice")) === voice);
      const notes = children(native, "Chord").flatMap((chord) => children(chord, "Note"));
      for (const [ordinal, note] of notes.entries()) {
        const symbol = child(note, "Symbol");
        if (!symbol) continue;
        const kind = glyphs[text(symbol, "name")];
        const written = pitches[ordinal];
        assert.ok(kind && written && child(note, "Events"));
        assert.equal(notes.length, pitches.length);
        const pitch = child(written, "pitch");
        const semitone = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[text(pitch, "step")];
        const value = 12 * (1 + Number(text(pitch, "octave"))) + semitone + Number(text(pitch, "alter") ?? 0);
        assert.equal(value, Number(text(note, "pitch")));
        const notations = child(written, "notations") ?? written.appendChild(document.createElement("notations"));
        assert.ok(!child(notations, "ornaments"));
        const mark = notations.appendChild(document.createElement("ornaments")).appendChild(document.createElement(kind));
        if (kind === "mordent") {
          mark.setAttribute("long", "yes");
          mark.setAttribute("approach", "above");
        }
        found.push([i + 1, value, kind]);
      }
    }
  }
  assert.deepEqual(found, [
    [3, 67, "mordent"], [10, 54, "inverted-mordent"], [11, 79, "mordent"], [17, 69, "mordent"],
    [19, 66, "inverted-mordent"], [21, 79, "schleifer"], [21, 55, "inverted-mordent"],
    [22, 55, "inverted-mordent"], [23, 81, "schleifer"],
  ]);

  if (start === 0) {
    // Two coincident directions at m. 32 beat 3. The MIDI follows the second.
    const [a, b] = children(nativeVoice(32, 1), "Tempo").slice(-2);
    assert.equal(next(a), b);
    assert.deepEqual([a, b].map((e) => Math.round(60 * Number(text(e, "tempo")))), [46, 22]);
    const duplicate = children(bars[31], "direction").filter((e) => child(e, "sound")?.getAttribute("tempo") === "46");
    assert.equal(duplicate.length, 2);
    assert.equal(child(next(duplicate[1]), "sound").getAttribute("tempo"), "22");
    assert.equal(nativeTempo.get(46920), 1304348);
    assert.equal(nativeTempo.get(47040), 2727273);
    bars[31].removeChild(duplicate[1]);
  }
}

function scoreExcerpt(original, nativeScore, { id, midiRange, title, scoreRange, midiRanges, mutes, fermataTempos }, nativeTempo) {
  const document = parseXml(original["score.xml"]);
  const score = document.documentElement;
  const parts = children(score, "part");
  assert.deepEqual(parts.map((part) => part.getAttribute("id")), ["P1", "P2"]);
  const [start, end] = scoreRange;
  const aria = id === "aria" || id === "aria-da-capo";
  if (aria) ariaNotation(document, nativeScore, scoreRange);
  else assert.deepEqual(muteDisabledNotes(document, nativeScore, scoreRange, id === "variation-26"), { count: mutes, nonDuplicatedMutes: [] });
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
  if (id === "variation-12") retainCanonAtFourth(score, parts, midiRange);
  if (aria) {
    const empty = parts[1];
    assert.equal(empty.getElementsByTagName("pitch").length, 0);
    assert.equal(empty.getElementsByTagName("direction").length, 0);
    const list = child(score, "part-list");
    const declaration = children(list, "score-part")[1];
    assert.equal(declaration.getAttribute("id"), "P2");
    list.removeChild(declaration);
    score.removeChild(empty);
  }
  const xml = new XMLSerializer().serializeToString(document);
  return zipSync({ "META-INF/container.xml": original["META-INF/container.xml"], "score.xml": strToU8(xml) },
    { mtime: new Date(2000, 0, 1), level: 9 });
}

// The final Variation 13 chord outlasts the separator. Only its own two releases
// and the native tempo reset are needed, even where G3 is played again at the same tick.
function variation13Tail(track, index, { midiRange: [from, to], midiRanges, nativeDelays }) {
  assert.deepEqual([from, to], [569280, 616800]);
  assert.deepEqual(midiRanges, [[569280, 592320], [592320, 615360]]);
  if (index === 0) {
    const reset = track.filter(({ tick, event }) => tick === 615360 && event.type === "setTempo");
    assert.deepEqual(reset.map(({ event }) => event.microsecondsPerBeat), [666667]);
    return reset;
  }
  if (index !== 3) return [];
  assert.deepEqual(nativeDelays.map(({ midiPitch, release }) => [midiPitch, release]), [[50, 616878], [55, 616920]]);
  return nativeDelays.map(({ scoreTick, midiPitch, midiTick, ontime, release }) => {
    assert.equal(midiTick, scoreTick + Math.floor(480 * ontime / 1000));
    const [on, off] = track.filter(({ tick, event }) => tick >= from + midiTick &&
      event.channel === 1 && event.noteNumber === midiPitch && (event.type === "noteOn" || event.type === "noteOff"));
    assert.deepEqual([on.tick, on.event.type, off.tick, off.event.type], [from + midiTick, "noteOn", release, "noteOff"]);
    assert.ok(on.tick < to && off.tick > to);
    return off;
  });
}

function midiExcerpt(track, index, entry) {
  const { midiRange, midiRanges: windows } = entry;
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
  if (entry.id === "variation-13") {
    for (const { tick, event } of variation13Tail(track, index, entry)) {
      assert.ok(tick - from >= writtenTick && tick - from >= last);
      output.push({ ...event, deltaTime: tick - from - last });
      last = tick - from;
    }
  }
  output.push({ type: "endOfTrack", meta: true, deltaTime: Math.max(writtenTick, last) - last });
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
  assert.match(entry.id, /^(?:aria(?:-da-capo)?|variation-(?:0[1-9]|[12][0-9]|30))$/u);
  const reference = writeMidi({ header: midi.header, tracks: tracks.map((track, index) => midiExcerpt(track, index, entry)) });
  writeFileSync(resolve(output, `${entry.id}.reference.mid`), Uint8Array.from(reference));
  writeFileSync(resolve(output, `${entry.id}.mxl`), scoreExcerpt(original, nativeScore, entry, nativeTempo));
}
