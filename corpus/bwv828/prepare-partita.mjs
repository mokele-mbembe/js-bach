import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { completeGigue } from "./gigue-continuation.mjs";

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

const original = locked("studio-41179380.mscz", "4b2b19a797194168682867693310d00108bcfcebe4861185ae3f125c172fb74c");
const project = parse(original["general_41179380_6b0ca4fed175a.mscx"]);
const score = first(project, "Score");
const [part] = children(score, "Part");
const staves = children(score, "Staff");
const measures = staves.map(staff => children(staff, "Measure"));
assert.deepEqual(measures.map(bars => bars.length), [381, 381]);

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
  [1, 2, 11, 64, 61, 21], [3, 2, 4, 67, 69, 17], [94, 1, 7, 67, 66, 20],
  [117, 1, 5, 72, 73, 21], [117, 1, 7, 72, 73, 21],
  [186, 5, 1, 55, 56, 22], [186, 5, 4, 55, 56, 22], [193, 5, 1, 62, 60, 14],
  [200, 5, 1, 55, 54, 20], [200, 6, 11, 52, 50, 16],
]) {
  const note = at(slot, voice, index, before);
  first(note, "pitch").textContent = String(after);
  first(note, "tpc").textContent = String(tpc);
  for (const accidental of children(note, "Accidental")) remove(accidental);
}

// Reattach the tie to the sustained stem. Keep the original relative bar, chord and time.
function retarget(head, from, target, to, stop, endVoice) {
  for (const [note, tag, change] of [[head, "next", endVoice - to], [stop, "prev", to - endVoice]]) {
    const span = children(note, "Spanner").find(s => s.getAttribute("type") === "Tie" && first(s, tag));
    const location = first(span, "location");
    const old = first(location, "voices");
    assert.equal(Number(old?.textContent ?? 0), tag === "next" ? endVoice - from : from - endVoice);
    if (old) remove(old);
    if (change) location.insertBefore(project.createElement("voices"), location.firstChild).textContent = String(change);
    if (target.parentNode !== head.parentNode) {
      const delta = children(stop.parentNode, "Note").indexOf(stop) - children(target.parentNode, "Note").indexOf(target);
      const notes = first(location, "notes");
      if (notes) remove(notes);
      if (delta) add(location, "notes", String(tag === "next" ? delta : -delta));
    }
    if (tag === "next") {
      target.insertBefore(span, first(target, "pitch"));
    }
  }
}

for (const [slot, i, to, j, endSlot, k, pitch] of [
  [9, 19, 2, 2, 10, 0, 73], [62, 12, 2, 7, 63, 1, 73],
  [65, 10, 2, 1, 65, 2, 78], [66, 12, 2, 7, 67, 1, 78],
  [378, 3, 2, 0, 378, 1, 64], [378, 4, 3, 0, 378, 2, 68], [378, 5, 4, 0, 378, 3, 71],
]) {
  retarget(at(slot, 1, i, pitch), 1, at(slot, to, j, pitch), to, at(endSlot, 2, k, pitch), 2);
}

function tie(start, stop, bars, distance) {
  for (const head of [true, false]) {
    const note = head ? start : stop;
    const direction = head ? "next" : "prev";
    assert.ok(!children(note, "Spanner").some(s => s.getAttribute("type") === "Tie" && first(s, direction)));
    const span = note.insertBefore(project.createElement("Spanner"), first(note, "pitch"));
    span.setAttribute("type", "Tie");
    if (head) add(span, "Tie");
    const location = add(add(span, direction), "location");
    const delta = children(stop.parentNode, "Note").indexOf(stop) - children(start.parentNode, "Note").indexOf(start);
    if (delta) add(location, "notes", String(head ? delta : -delta));
    if (bars) add(location, "measures", String(head ? bars : -bars));
    add(location, "fractions", (head === Boolean(bars) ? "-" : "") + distance);
  }
}

// Ties in the prints missing from the project.
for (const [slot, voice, i, j, pitch, crossing, distance] of [
  [65, 1, 12, 0, 81, 1, "3/4"],
  [104, 1, 0, 1, 69, 0, "3/8"], [104, 1, 2, 3, 67, 0, "1/4"], [104, 1, 4, 0, 66, 1, "7/8"],
  [105, 1, 2, 3, 67, 0, "1/8"], [105, 1, 4, 5, 66, 0, "1/4"],
  [185, 5, 1, 2, 61, 0, "1/2"], [187, 6, 0, 1, 45, 0, "3/4"],
  [307, 5, 7, 0, 62, 1, "1/2"], [364, 2, 2, 3, 73, 0, "1/16"],
]) {
  tie(at(slot, voice, i, pitch), at(slot + crossing, voice, j, pitch), crossing, distance);
}

// The second ending covers the whole 9/8 bar. Move its endpoint from
// the old 2/2 length to the start of m. 20.
const volta = children(line(18, 1), "Spanner").filter(s => s.getAttribute("type") === "Volta");
assert.equal(volta.length, 3);
const skip = children(line(18, 1), "location").at(-1);
assert.equal(first(skip, "fractions").textContent, "-1/8");
remove(skip);
for (const [span, length] of [[volta[1], "1"], [volta[2], "-1"]]) {
  remove(first(span, "fractions"));
  add(first(span, "location"), "measures", length);
}
line(19, 1).insertBefore(volta[2], line(19, 1).firstChild);

function untie(note, direction) {
  remove(children(note, "Spanner").find(s => s.getAttribute("type") === "Tie" && first(s, direction)));
}
untie(at(17, 5, 15, 74), "next");
untie(at(18, 2, 0, 74), "prev");
untie(at(17, 5, 0, 64), "next");
untie(at(18, 5, 0, 64), "prev");
tie(at(16, 2, 3, 74), at(18, 2, 0, 74), 2, "3/4");

for (const slot of [0, 113, 171, 213, 267, 305, 333]) {
  const bar = measures[0][slot];
  bar.insertBefore(project.createElement("startRepeat"), bar.firstChild);
}
for (const br of elements(score, "LayoutBreak")) {
  if (first(br, "subtype").textContent === "section") add(br, "pause", "0");
}
// The Gigue continues through a second reprise beyond the source's
// final cadence. Keep the pulse steady across the entire dance.
for (const slot of [377, 379, 380]) remove(first(line(slot, 1), "Tempo"));
remove(first(line(380, 1), "Fermata"));

// Ouverture m. 39. F-sharp shares the D4 quarter below the D5 eighth.
at(38, 2, 0, 62).parentNode.appendChild(at(38, 1, 0, 66));

// Courante m. 11. Restore the inner F-sharp under the running treble.
const inner = add(measures[0][182], "voice");
const sustain = add(inner, "Chord");
add(sustain, "dots", "1");
add(sustain, "durationType", "half");
const fSharp = add(sustain, "Note");
add(fSharp, "pitch", "66");
add(fSharp, "tpc", "20");
const rest = add(inner, "Rest");
add(rest, "dots", "1");
add(rest, "durationType", "half");

completeGigue(staves, project, tie);
for (const [i, staff] of staves.entries()) measures[i] = children(staff, "Measure");
assert.deepEqual(measures.map(bars => bars.length), [429, 429]);

// Menuet m. 28. Hold the bass until the D3 in the other voice.
const bass = at(332, 6, 0, 50).parentNode;
assert.equal(first(bass, "durationType").textContent, "quarter");
bass.insertBefore(project.createElement("dots"), first(bass, "durationType")).textContent = "1";

function save(name) {
  writeFileSync(join(output, name), archive({
    "META-INF/container.xml": strToU8('<container><rootfiles><rootfile full-path="partita.mscx"/></rootfiles></container>'),
    "partita.mscx": encode(project),
  }));
}
save("partita.mscz");

// For the MIDI controls only, write out the two passes. Studio otherwise
// carries the second ending's D5 into the first and restrikes E4 in the second.
untie(at(16, 2, 3, 74), "next");
untie(at(18, 2, 0, 74), "prev");
remove(first(measures[0][0], "startRepeat"));
remove(first(measures[0][17], "endRepeat"));
for (const span of elements(score, "Spanner")) if (span.getAttribute("type") === "Volta") remove(span);
for (const [s, bars] of measures.entries()) {
  const reprise = bars.slice(0, 17).map(bar => staves[s].insertBefore(bar.cloneNode(true), bars[18]));
  bars.splice(18, 0, ...reprise);
}
untie(at(34, 5, 6, 64), "next");
tie(at(34, 5, 6, 64), at(35, 5, 0, 64), 1, "3/4");
tie(at(34, 2, 3, 74), at(35, 2, 0, 74), 1, "3/4");
save("control.mscz");

// Two copies of the grand staff for MIDI only. Keep the original cross-staff
// beams, dynamics and ties in both copies. Each note plays on exactly one.
function routedVoices(slot) {
  if ([1, 4, 9, 378, 426].includes(slot)) return [2, 3, 4, 6];
  if ([129, 304].includes(slot)) return [2, 4, 6, 7, 8];
  if ([366, 367, 368, 380, 428].includes(slot)) return [2, 4, 5];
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
    const written = slot < 18 ? slot : slot < 35 ? slot - 18 : slot - 17;
    const selected = routedVoices(written);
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

// The written score keeps both voltas. MSCX 3 can encode only one
// destination for m. 17's E4. Carry it into the second ending as well.
const files = locked("partita-studio.mxl", "d45ce030c18620d0512c7a981708fea233eaa6434b92609d66ff4e031d698c56");
const xml = parse(files["score.xml"]);
first(xml, "work-title").textContent = "Partita No. 4 in D major";
first(xml, "work-number").textContent = "BWV 828";
const bars = elements(xml, "measure");
assert.equal(bars.length, 429);
assert.equal(first(xml, "divisions").textContent, "24");
const e4 = children(bars[18], "note").find(n => first(n, "voice").textContent === "5");
assert.equal(first(e4, "step").textContent + first(e4, "octave").textContent, "E4");
e4.insertBefore(xml.createElement("tie"), first(e4, "voice")).setAttribute("type", "stop");
e4.appendChild(xml.createElement("notations")).appendChild(xml.createElement("tied")).setAttribute("type", "stop");

// Keep the transcriber’s four layout reminders in the native export only.
for (const slot of [56, 187, 196, 247]) {
  const comment = children(bars[slot], "direction").find(d => first(d, "words")?.getAttribute("color") === "#FF0000");
  assert.ok(comment && !first(comment, "sound"));
  remove(comment);
}

for (const [slot, bar] of bars.entries()) {
  for (const sign of [...elements(bar, "mordent"), ...elements(bar, "inverted-mordent")]) {
    const note = sign.parentNode.parentNode.parentNode;
    const ticks = Number(first(note, "duration").textContent) * 20;
    const approach = sign.getAttribute("approach") === "above";
    const long = sign.getAttribute("long") === "yes";
    const count = approach ? 10 : long ? 4 : 3;
    const slow = slot < 18 || (slot >= 113 && slot < 171) || (slot >= 267 && slot < 305);
    const unit = Math.min(slow ? 30 : 60, Math.floor(ticks / count));
    sign.setAttribute("start-note", long ? "upper" : "main");
    sign.setAttribute("beats", String(count));
    const initial = approach ? 90 : unit;
    sign.setAttribute("second-beat", String(100 * initial / ticks));
    sign.setAttribute("last-beat", String(100 * (initial + unit * (count - 2)) / ticks));
    if (slot === 176) {
      const accidental = sign.parentNode.appendChild(xml.createElement("accidental-mark"));
      accidental.setAttribute("placement", "below");
      accidental.textContent = "sharp";
    }
  }

  // A sixteenth appoggiatura borrows one sixteenth from its anchor.
  const notes = children(bar, "note");
  for (const [i, note] of notes.entries()) {
    const grace = first(note, "grace");
    if (!grace || first(note, "type").textContent !== "16th") continue;
    const next = notes[i + 1];
    assert.equal(first(next, "voice").textContent, first(note, "voice").textContent);
    grace.setAttribute("steal-time-following", String(600 / Number(first(next, "duration").textContent)));
  }
}
files["score.xml"] = encode(xml);
writeFileSync(join(output, "partita.mxl"), archive(files));
