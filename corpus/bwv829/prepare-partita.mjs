import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const output = process.argv[2] ?? fileURLToPath(new URL("./", import.meta.url));
mkdirSync(output, { recursive: true });
const archive = entries => zipSync(entries, { level: 9, mtime: new Date(2000, 0, 1) });
const elements = (node, tag) => [...node.getElementsByTagName(tag)];
const children = (node, tag) => [...node.children].filter(e => e.tagName === tag);
const first = (node, tag) => node.getElementsByTagName(tag)[0];
const remove = node => node.parentNode.removeChild(node);
const parse = bytes => new DOMParser({ onError: onErrorStopParsing }).parseFromString(strFromU8(bytes), "application/xml");
const encode = doc => strToU8(new XMLSerializer().serializeToString(doc));
function locked(name, digest) {
  const bytes = readFileSync(new URL(name, import.meta.url));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), digest);
  return unzipSync(bytes);
}

const original = locked("studio-41179629.mscz", "207a240f121248bf5fb5a582dbc9416d81a646c4ef571a260343a63cd2463116");
const project = parse(original["general_41179629_6b0ca711734e4.mscx"]);
const score = first(project, "Score");
const [part] = children(score, "Part");
const staves = children(score, "Staff");
const measures = staves.map(staff => children(staff, "Measure"));
assert.deepEqual(measures.map(bars => bars.length), [401, 401]);

// Becker III, pp. 102–115 and the first edition. Zero-based source measure,
// MusicXML voice, zero-based notehead in that voice, original and revised MIDI.
// The two F5 noteheads in Passepied mm. 24–25 are a single tied note.
const readings = [
  [9, 1, 6, 48, 49], [15, 5, 8, 78, 77], [33, 5, 6, 72, 73],
  [33, 5, 8, 72, 73], [34, 5, 7, 78, 77], [36, 1, 3, 72, 73],
  [140, 5, 2, 55, 52], [147, 1, 5, 84, 85], [176, 5, 1, 47, 45],
  [192, 5, 1, 54, 53], [198, 1, 6, 76, 72], [203, 5, 4, 60, 61], [209, 5, 1, 61, 60],
  [244, 2, 0, 69, 67],
  [289, 5, 0, 52, 47], [298, 5, 0, 59, 57], [308, 5, 5, 62, 60], [309, 5, 5, 62, 60],
  [310, 1, 1, 78, 77], [311, 1, 0, 78, 77], [323, 5, 4, 62, 60], [331, 5, 0, 50, 47],
  [380, 1, 5, 74, 71], [385, 1, 3, 84, 86], [398, 6, 5, 45, 48], [400, 2, 3, 62, 60],
];
for (const [slot, voice, index, from, to] of readings) {
  const bar = measures[voice > 4 ? 1 : 0][slot];
  const line = children(bar, "voice")[(voice - 1) % 4];
  const note = elements(line, "Note")[index];
  const pitch = first(note, "pitch");
  assert.equal(Number(pitch.textContent), from);
  pitch.textContent = String(to);
  const tpc = { 0: 14, 1: 21, 2: 16, 4: 18, 5: 13, 7: 15, 9: 17, 11: 19 }[to % 12];
  assert.ok(tpc);
  first(note, "tpc").textContent = String(tpc);
  for (const accidental of children(note, "Accidental")) remove(accidental);
}

function add(node, tag, text) {
  const e = node.appendChild(project.createElement(tag));
  if (text !== undefined) e.textContent = text;
  return e;
}

// Printed ties missing from the transcription. Locations are relative to
// the other endpoint in measures and fractions of a whole note.
for (const [slot, voice, i, j, pitch, crossing, distance] of [
  [286, 2, 1, 0, 64, 1, "1/4"], [298, 6, 2, 0, 50, 1, "1/4"], [316, 2, 2, 0, 69, 1, "1/4"],
  [351, 1, 2, 0, 74, 1, "5/8"], [394, 1, 0, 1, 72, 0, "3/8"], [400, 2, 1, 2, 62, 0, "3/16"],
]) {
  for (const head of [true, false]) {
    const bar = measures[voice > 4 ? 1 : 0][slot + (head ? 0 : crossing)];
    const line = children(bar, "voice")[(voice - 1) % 4];
    const note = elements(line, "Note")[head ? i : j];
    assert.equal(Number(first(note, "pitch").textContent), pitch);
    assert.equal(first(note, "Spanner"), undefined);
    const span = project.createElement("Spanner");
    note.insertBefore(span, first(note, "pitch"));
    span.setAttribute("type", "Tie");
    if (head) add(span, "Tie");
    const location = add(add(span, head ? "next" : "prev"), "location");
    if (crossing) add(location, "measures", head ? "1" : "-1");
    add(location, "fractions", (head === Boolean(crossing) ? "-" : "") + distance);
  }
}

function save(name) {
  writeFileSync(join(output, name), archive({
    "META-INF/container.xml": strToU8('<container><rootfiles><rootfile full-path="partita.mscx"/></rootfiles></container>'),
    "partita.mscx": encode(project),
  }));
}
save("partita.mscz");

// Two copies of the grand staff for MIDI only. Keep the original cross-staff
// beams, dynamics and ties in both copies. Each note plays on exactly one.
// The preambule needs the second channel in m. 39 alone. Splitting all of
// voice 5 would break its ties into other voices in mm. 35–36.
const split = [
  [0, []], [38, [5]], [39, []], [95, [5]], [125, []], [191, [6]],
  [233, [1]], [285, [2, 6]], [335, [1, 6]],
];
const second = part.cloneNode(true);
for (const [i, staff] of children(second, "Staff").entries()) staff.setAttribute("id", String(i + 3));
score.insertBefore(second, staves[0]);
for (const [s, staff] of staves.entries()) {
  const copy = score.appendChild(staff.cloneNode(true));
  copy.setAttribute("id", String(s + 3));
  for (const child of [...copy.children]) if (child.tagName !== "Measure") remove(child);
  for (const [slot, bar] of children(copy, "Measure").entries()) {
    const [, selected] = split.findLast(([start]) => start <= slot);
    const originalVoices = children(measures[s][slot], "voice");
    for (const [i, line] of children(bar, "voice").entries()) {
      const silent = selected.includes(4 * s + i + 1) ? originalVoices[i] : line;
      for (const note of elements(silent, "Note")) {
        assert.equal(first(note, "play"), undefined);
        note.appendChild(project.createElement("play")).textContent = "0";
      }
    }
  }
}
save("routed.mscz");

// Playback uses the ordinary two-staff export, never the doubling used for MIDI.
const files = locked("partita-studio.mxl", "d7529e2982b21164f3239c71e831db4de51d0b5b06389acec96ae2e44053cb58");
const xml = parse(files["score.xml"]);
first(xml, "work-number").textContent = "BWV 829";
first(xml, "work-title").textContent = "Partita No. 5 in G major";
const bars = elements(xml, "measure");
assert.equal(bars.length, 401);
// Mark the start of the implicit repeat *after* the Preambule.
const pickup = bars[95];
assert.equal(pickup.getAttribute("implicit"), "yes");
const left = xml.createElement("barline");
left.setAttribute("location", "left");
const repeat = xml.createElement("repeat");
repeat.setAttribute("direction", "forward");
left.appendChild(repeat);
pickup.insertBefore(left, first(pickup, "attributes"));

// Tempo di Minuetto m. 4: the sign belongs to the whole G5–B5 chord.
// Studio performs G–A–G and B–C–B, but labels only G in MusicXML.
const [lower, upper] = children(bars[236], "note");
assert.ok(first(upper, "chord"));
assert.equal(first(upper, "step").textContent, "B");
upper.appendChild(first(lower, "notations").cloneNode(true));
const marks = elements(xml, "inverted-mordent");
assert.equal(marks.length, 36);
for (const mark of marks) {
  if (mark.getAttribute("long") !== "yes") {
    mark.setAttribute("start-note", "main");
    continue;
  }
  // The first of four alternating notes in Allemande m. 28 is already
  // present as a grace. All other tremblements start on the upper note.
  const grace = first(bars[123], "inverted-mordent") === mark;
  mark.setAttribute("start-note", grace ? "main" : "upper");
  mark.setAttribute("beats", grace ? "3" : "4");
}

// MusicXML measures ornament landings as percentages of the principal.
// The Allemande alternates every 30 ticks, the other dances every 60.
for (const [slot, bar] of bars.entries()) {
  for (const sign of [...elements(bar, "mordent"), ...elements(bar, "inverted-mordent")]) {
    const note = sign.parentNode.parentNode.parentNode;
    const ticks = Number(first(note, "duration").textContent) * 20;
    const interval = slot < 125 ? 30 : 60;
    const percent = 100 * interval / (ticks - (slot === 123 ? interval : 0));
    const count = Number(sign.getAttribute("beats") || 3);
    sign.setAttribute("second-beat", String(percent));
    sign.setAttribute("last-beat", String(percent * (count - 1)));
  }
}

// The written grace value determines the share of the first tied segment.
// In the combined tremblement the leading grace takes one 30-tick attack.
for (const [slot, bar] of bars.entries()) {
  const notes = children(bar, "note");
  for (const [i, note] of notes.entries()) {
    const grace = first(note, "grace");
    if (!grace) continue;
    const anchor = notes.slice(i + 1).find(n => !first(n, "grace"));
    assert.equal(first(anchor, "voice").textContent, first(note, "voice").textContent);
    const value = slot === 123 ? 1.5 : { "32nd": 3, "16th": 6, eighth: 12 }[first(note, "type").textContent];
    const fraction = value / Number(first(anchor, "duration").textContent);
    assert.ok(fraction > 0 && fraction <= 0.5);
    grace.setAttribute("steal-time-following", String(fraction * 100));
  }
}
files["score.xml"] = encode(xml);
writeFileSync(join(output, "partita.mxl"), archive(files));
