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

const original = locked("studio-41177931.mscz", "28cf160fa618f47e2b7d4c80493028ce5b7fffdac9002cb48c4a0077984a9a8a");
const project = parse(original["general_41177931_6b0c9bdaafff4.mscx"]);
const score = first(project, "Score");
const [part] = children(score, "Part");
const staves = children(score, "Staff");
const measures = staves.map(staff => children(staff, "Measure"));
assert.deepEqual(measures.map(bars => bars.length), [353, 353]);

function add(node, tag, text) {
  const e = node.appendChild(project.createElement(tag));
  if (text !== undefined) e.textContent = text;
  return e;
}

// Use zero-based project slots and note indices, and MusicXML voice numbers.
const line = (slot, voice) => children(measures[voice > 4 ? 1 : 0][slot], "voice")[(voice - 1) % 4];
function at(slot, voice, index, pitch) {
  const note = elements(line(slot, voice), "Note")[index];
  assert.equal(Number(first(note, "pitch").textContent), pitch, [slot, voice, index].join("/"));
  return note;
}

for (const [slot, voice, index, before, after, tpc] of [
  [10, 5, 2, 57, 53, 13], [30, 5, 0, 48, 52, 18], [43, 5, 0, 59, 57, 17],
  [69, 1, 0, 81, 77, 13], [70, 1, 0, 81, 77, 13],
  [124, 1, 0, 77, 76, 18],
  [348, 2, 3, 72, 73, 21], [348, 2, 4, 72, 73, 21], [348, 2, 6, 72, 73, 21],
]) {
  const note = at(slot, voice, index, before);
  first(note, "pitch").textContent = String(after);
  first(note, "tpc").textContent = String(tpc);
  for (const accidental of children(note, "Accidental")) remove(accidental);
}

// Only the voice changes. Keep the original relative bar, chord and time.
function retarget(head, from, target, to, stop, endVoice) {
  for (const [note, tag, change] of [[head, "next", endVoice - to], [stop, "prev", to - endVoice]]) {
    const span = children(note, "Spanner").find(s => s.getAttribute("type") === "Tie" && first(s, tag));
    const location = first(span, "location");
    const old = first(location, "voices");
    assert.equal(Number(old?.textContent ?? 0), tag === "next" ? endVoice - from : from - endVoice);
    if (old) remove(old);
    if (change) location.insertBefore(project.createElement("voices"), location.firstChild).textContent = String(change);
    if (tag === "next") {
      target.insertBefore(span, first(target, "pitch"));
    }
  }
}

// The shorter unison releases independently in II mm. 3–4, III m. 56 and VII m. 13.
for (const [slot, from, index, to, other, endSlot, endVoice, endIndex, pitch] of [
  [123, 5, 11, 6, 0, 124, 5, 0, 56],
  [195, 1, 1, 3, 0, 195, 1, 4, 64],
  [314, 1, 6, 2, 1, 314, 2, 2, 67],
]) {
  retarget(at(slot, from, index, pitch), from, at(slot, to, other, pitch), to, at(endSlot, endVoice, endIndex, pitch), endVoice);
}

// Allemande m. 10. The D5 eighth continues into a thirty-second.
const d = at(131, 3, 0, 74).parentNode;
assert.equal(first(d, "durationType").textContent, "quarter");
first(d, "durationType").textContent = "eighth";

// Courante m. 20. The rising sixteenths share their heads with a
// quarter and a dotted eighth, both sustained into the closing chord.
const bass = line(158, 2);
remove(first(bass, "location"));
const inner = add(measures[0][158], "voice");
add(add(inner, "location"), "fractions", "1/16");
for (const [index, pitch, tpc, voice] of [[0, 56, 22, 2], [1, 59, 19, 3]]) {
  const chord = project.createElement("Chord");
  if (index) {
    inner.appendChild(chord);
    add(chord, "dots", "1");
  } else bass.insertBefore(chord, first(bass, "Chord"));
  add(chord, "durationType", index ? "eighth" : "quarter");
  const note = add(chord, "Note");
  add(note, "pitch", String(pitch));
  add(note, "tpc", String(tpc));
  retarget(at(158, 1, index, pitch), 1, note, voice, at(158, 2, index + 1, pitch), 2);
}

// In these inner parts a printed dotted eighth starts three
// thirty-seconds into the beat. Sustain to the boundary, extending the
// D5 in m. 3 by a further thirty-second across the printed tie.
for (const [slot, index, pitch] of [
  [122, 9, 64], [123, 9, 74], [123, 4, 66], [131, 1, 74], [132, 8, 70],
]) {
  const chord = at(slot, 2, index, pitch).parentNode;
  assert.equal(first(chord, "durationType").textContent, "eighth");
  if (slot === 123 && index === 4) {
    const skip = children(line(slot, 2), "location")[1];
    assert.equal(first(skip, "fractions").textContent, "1/32");
    remove(skip);
  }
  const tail = project.createElement("Chord");
  add(tail, "durationType", "32nd");
  const note = add(tail, "Note");
  add(note, "pitch", String(pitch));
  add(note, "tpc", first(chord, "tpc").textContent);
  chord.parentNode.insertBefore(tail, chord.nextSibling);
}

// Printed ties omitted from the project. Distances across a barline are
// measured between the two offsets within their respective bars.
for (const [slot, voice, i, j, pitch, crossing, distance] of [
  [122, 1, 13, 0, 72, 1, "31/32"], [123, 1, 0, 1, 72, 0, "1/4"],
  [123, 1, 8, 9, 74, 0, "1/4"], [123, 2, 10, 11, 74, 0, "1/8"],
  [123, 2, 11, 0, 74, 1, "31/32"], [125, 1, 15, 0, 83, 1, "3/4"],
  [122, 2, 9, 10, 64, 0, "1/8"], [123, 2, 4, 5, 66, 0, "1/8"],
  [131, 2, 1, 2, 74, 0, "1/8"], [132, 2, 8, 9, 70, 0, "1/8"],
  [134, 1, 15, 0, 69, 1, "3/4"], [135, 2, 1, 2, 64, 0, "1/8"],
  [306, 1, 9, 0, 67, 1, "9/8"], [309, 2, 1, 2, 69, 0, "3/8"],
  [312, 1, 6, 0, 71, 1, "3/4"], [315, 1, 2, 3, 78, 0, "3/8"],
]) {
  for (const head of [true, false]) {
    const note = at(slot + (head ? 0 : crossing), voice, head ? i : j, pitch);
    const direction = head ? "next" : "prev";
    assert.ok(!children(note, "Spanner").some(s => s.getAttribute("type") === "Tie" && first(s, direction)));
    const span = note.insertBefore(project.createElement("Spanner"), first(note, "pitch"));
    span.setAttribute("type", "Tie");
    if (head) add(span, "Tie");
    const location = add(add(span, direction), "location");
    if (crossing) add(location, "measures", head ? "1" : "-1");
    add(location, "fractions", (head === Boolean(crossing) ? "-" : "") + distance);
  }
}

// Burlesca m. 22. The slur starts on a single F5 sixteenth. The D4
// below it has both stems and keeps both independent durations.
const extra = at(247, 2, 0, 77).parentNode;
assert.equal(first(extra, "durationType").textContent, "quarter");
const skip = project.createElement("location");
add(skip, "fractions", "1/4");
extra.parentNode.replaceChild(skip, extra);

// Gigue m. 8. Restore the A3 quarter above the running bass.
const rest = first(line(309, 2), "Rest");
assert.equal(first(rest, "durationType").textContent, "quarter");
const a = project.createElement("Chord");
add(a, "staffMove", "1");
add(a, "durationType", "quarter");
const head = add(a, "Note");
add(head, "pitch", "57");
add(head, "tpc", "17");
rest.parentNode.replaceChild(a, rest);

// Retain the dotted half in the upper voice at both Gigue cadences.
// The other voices end on quarters and leave the final eighth free.
for (const slot of [325, 352]) {
  for (const voice of [2, 5]) {
    const part = line(slot, voice);
    const last = children(part, "Chord").at(-1);
    assert.equal(first(last, "durationType").textContent, "quarter");
    remove(first(last, "dots"));
    for (const dot of elements(last, "NoteDot")) remove(dot);
    const gap = add(part, "Rest");
    add(gap, "visible", "0");
    add(gap, "durationType", "eighth");
  }
}

// Anchor each dance's first repeat at its own opening.
for (const slot of [120, 138, 196, 226, 267, 301]) {
  const bar = measures[0][slot];
  bar.insertBefore(project.createElement("startRepeat"), bar.firstChild);
}
const pickup = line(138, 1);
pickup.insertBefore(first(pickup, "Tempo"), first(pickup, "Rest"));

function save(name) {
  writeFileSync(join(output, name), archive({
    "META-INF/container.xml": strToU8('<container><rootfiles><rootfile full-path="partita.mscx"/></rootfiles></container>'),
    "partita.mscx": encode(project),
  }));
}
save("partita.mscz");

// Two copies of the grand staff for MIDI only. Keep the original cross-staff
// beams, dynamics and ties in both copies. Each note plays on exactly one.
function routedVoices(slot) {
  if ([121, 132, 158, 195].includes(slot)) return [2, 3, 6];
  if ([130, 131].includes(slot)) return [2, 6, 7];
  if (slot === 163) return [2, 5, 6];
  return [2, 4, 6];
}
const second = part.cloneNode(true);
for (const [i, staff] of children(second, "Staff").entries()) staff.setAttribute("id", String(i + 3));
score.insertBefore(second, staves[0]);
for (const [s, staff] of staves.entries()) {
  const copy = score.appendChild(staff.cloneNode(true));
  copy.setAttribute("id", String(s + 3));
  for (const child of [...copy.children]) if (child.tagName !== "Measure") remove(child);
  for (const [slot, bar] of children(copy, "Measure").entries()) {
    const selected = routedVoices(slot);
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

// The archived Studio export keeps the visual metronome text alongside
// its sounding tempo. The player follows MusicXML sound tempo throughout.
const files = locked("partita-studio.mxl", "a9ed37bdaa2d8bd42e00e10e0f5ee5a51454aa06331b973c91d17b6fcdb40603");
const xml = parse(files["score.xml"]);
first(xml, "work-title").textContent = "Partita No. 3 in A minor";
const bars = elements(xml, "measure");
assert.equal(bars.length, 353);
assert.equal(first(xml, "divisions").textContent, "24");

// Lock the 62 figures to the subdivisions played by Studio. Percentages
// refer to the first written segment even when the principal is tied.
for (const [slot, bar] of bars.entries()) {
  for (const sign of [...elements(bar, "mordent"), ...elements(bar, "inverted-mordent")]) {
    const note = sign.parentNode.parentNode.parentNode;
    const ticks = Number(first(note, "duration").textContent) * 20;
    const approach = sign.getAttribute("approach") === "below";
    const long = sign.getAttribute("long") === "yes";
    const count = approach ? 6 : long ? 4 : 3;
    const slow = (slot >= 120 && slot < 138) || (slot >= 196 && slot < 226);
    const unit = Math.min(slow ? 30 : 60, Math.floor(ticks / count));
    sign.setAttribute("start-note", approach ? "below" : long ? "upper" : "main");
    sign.setAttribute("beats", String(count));
    sign.setAttribute("second-beat", String(100 * unit / ticks));
    sign.setAttribute("last-beat", String(100 * unit * (count - 1) / ticks));

    // Spell the altered neighbours explicitly. In particular, F-natural
    // and G-sharp are adjacent degrees a minor third apart in semitones.
    const mark = (side, text) => {
      const accidental = sign.parentNode.appendChild(xml.createElement("accidental-mark"));
      accidental.setAttribute("placement", side);
      accidental.textContent = text;
    };
    if (slot === 122) mark("above", "sharp");
    if ([126, 130, 287].includes(slot)) mark("below", "sharp");
    if (slot >= 196 && slot < 226 && first(note, "step").textContent === "G" &&
      first(note, "alter")?.textContent === "1") mark("below", "natural");
  }
}
files["score.xml"] = encode(xml);
writeFileSync(join(output, "partita.mxl"), archive(files));
