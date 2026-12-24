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

const original = locked("studio-41179776.mscz", "501a594e9c35caa7475e1b9592a45fb70b651be449f14ffe03b7468b31d0199d");
const project = parse(original["general_41179776_6b0ca8975b16f.mscx"]);
const score = first(project, "Score");
const [part] = children(score, "Part");
const staves = children(score, "Staff");
const measures = staves.map(staff => children(staff, "Measure"));
assert.deepEqual(measures.map(bars => bars.length), [408, 408]);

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

function untie(note, direction) {
  remove(children(note, "Spanner").find(s => s.getAttribute("type") === "Tie" && first(s, direction)));
}

function tie(start, stop, bars, distance, voices = 0) {
  for (const head of [true, false]) {
    const note = head ? start : stop;
    const direction = head ? "next" : "prev";
    assert.ok(!children(note, "Spanner").some(s => s.getAttribute("type") === "Tie" && first(s, direction)));
    const span = note.insertBefore(project.createElement("Spanner"), first(note, "pitch"));
    span.setAttribute("type", "Tie");
    if (head) add(span, "Tie");
    const location = add(add(span, direction), "location");
    const delta = children(stop.parentNode, "Note").indexOf(stop) - children(start.parentNode, "Note").indexOf(start);
    if (voices) add(location, "voices", String(head ? voices : -voices));
    if (delta) add(location, "notes", String(head ? delta : -delta));
    if (bars) add(location, "measures", String(head ? bars : -bars));
    add(location, "fractions", (head === Boolean(bars) ? "-" : "") + distance);
  }
}

// Toccata m. 26. The inner E4 sustains through the four 64ths.
const e4 = at(25, 1, 0, 64);
const inner = first(line(25, 2), "location");
assert.equal(first(inner, "fractions").textContent, "1/4");
const quarter = project.createElement("Chord");
add(quarter, "durationType", "quarter");
quarter.appendChild(e4);
line(25, 2).replaceChild(quarter, inner);
untie(e4, "next");
untie(at(25, 2, 1, 64), "prev");
tie(e4, at(25, 2, 1, 64), 0, "1/4");

// Sarabande mm. 2, 6 and 30. Carry each inner voice to the barline.
const alto = add(measures[0][284], "voice");
add(add(alto, "location"), "fractions", "21/32");
const held = add(alto, "Chord");
add(held, "dots", "1");
add(held, "durationType", "16th");
const a4 = add(held, "Note");
add(a4, "pitch", "69");
add(a4, "tpc", "17");
untie(at(284, 1, 12, 69), "next");
untie(at(285, 2, 0, 69), "prev");
tie(a4, at(285, 2, 0, 69), 1, "21/32", -1);
const d5 = at(288, 3, 0, 74).parentNode;
assert.equal(first(d5, "durationType").textContent, "16th");
d5.insertBefore(project.createElement("dots"), first(d5, "durationType")).textContent = "1";
const extension = add(line(313, 3), "Chord");
add(extension, "durationType", "32nd");
const tail = add(extension, "Note");
add(tail, "pitch", "74");
add(tail, "tpc", "16");
untie(at(313, 1, 7, 74), "next");
untie(at(314, 2, 1, 74), "prev");
tie(at(313, 3, 5, 74), tail, 0, "1/8");
tie(tail, at(314, 2, 1, 74), 1, "23/32", -1);

// Use the written 32nds in Sarabande mm. 7–8. The custom MIDI
// events double their duration and cross the next voice entry.
for (const [slot, voice, i, pitch] of [[289, 3, 2, 72], [289, 3, 3, 76], [290, 2, 5, 74]]) {
  const events = first(at(slot, voice, i, pitch), "Events");
  assert.equal(first(events, "len").textContent, "2000");
  remove(events);
}

// Gigue mm. 47–48. The longer stems carry the ties.
for (const [slot, voice, i, j, endVoice, k, pitch, bars, distance] of [
  [402, 2, 2, 0, 3, 1, 64, 0, "1/4"],
  [402, 1, 9, 5, 1, 0, 67, 1, "13/8"],
  [403, 1, 10, 5, 2, 0, 65, 1, "13/8"],
]) {
  const stop = at(slot + bars, endVoice, k, pitch);
  untie(at(slot, voice, i, pitch), "next");
  untie(stop, "prev");
  tie(at(slot, voice + 1, j, pitch), stop, bars, distance, endVoice - voice - 1);
}

// Preserve the Toccata's cut time. Remove the Gigue's display glyph
// so Studio exports the underlying 2/1 meter as numbers.
for (const staff of measures) {
  const time = first(staff[356], "TimeSig");
  assert.deepEqual(["sigN", "sigD", "textN"].map(tag => first(time, tag).textContent), ["2", "1", "\uE912"]);
  remove(first(time, "textN"));
}
for (const slot of [108, 130, 248, 283, 321, 356]) {
  const bar = measures[0][slot];
  bar.insertBefore(project.createElement("startRepeat"), bar.firstChild);
}
remove(first(measures[0][334], "startRepeat"));
const last = measures[0][407];
last.insertBefore(project.createElement("endRepeat"), last.firstChild).textContent = "2";
for (const br of elements(score, "LayoutBreak")) {
  if (first(br, "subtype").textContent === "section") add(br, "pause", "0");
}

for (const [slot, voice, index, before, after, tpc] of [
  [111, 6, 15, 43, 42, 20], [112, 2, 0, 66, 64, 18], [118, 2, 1, 74, 75, 23],
  [127, 5, 4, 55, 54, 20], [160, 1, 1, 78, 79, 15], [228, 1, 3, 59, 60, 14],
]) {
  const note = at(slot, voice, index, before);
  first(note, "pitch").textContent = String(after);
  first(note, "tpc").textContent = String(tpc);
  for (const accidental of children(note, "Accidental")) remove(accidental);
}

// Preserve the staggered attacks and release at the written end.
for (const [slot, voice, index, pitch, offset, length] of [
  [110, 1, 12, 71, 120], [111, 1, 4, 72, 170], [111, 1, 10, 74, 170],
  [118, 1, 0, 78, 256], [287, 1, 6, 81, 300], [287, 2, 2, 71, 100],
  [300, 2, 2, 71, 150, 945], [300, 2, 3, 74, 200, 890],
]) {
  const event = first(at(slot, voice, index, pitch), "Event");
  assert.equal(Number(first(event, "ontime").textContent), offset);
  const len = first(event, "len");
  assert.equal(len?.textContent, length?.toString());
  (len ?? add(event, "len")).textContent = String(1000 - offset);
}

// Sarabande m. 22. Restore the natural on the descending bass C4.
const c4 = at(305, 6, 3, 61);
first(c4, "pitch").textContent = "60";
first(c4, "tpc").textContent = "14";
first(first(c4, "Accidental"), "subtype").textContent = "accidentalNatural";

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
  if ([7, 284, 313].includes(slot)) return [2, 3, 6];
  if ([116, 129, 290, 323, 329, 330, 331].includes(slot)) return [2, 4, 5];
  if (slot === 288) return [2, 3, 4, 5];
  if (slot === 289) return [2, 6];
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

// Keep the two red transcription comments in the Studio archive.
const files = locked("partita-studio.mxl", "1476fda6524012f37d2b50ea07c68e722b9db786c25255c63716efc3a56d94e9");
const xml = parse(files["score.xml"]);
first(xml, "work-title").textContent = "Partita No. 6 in E minor";
first(xml, "work-number").textContent = "BWV 830";
const bars = elements(xml, "measure");
assert.equal(bars.length, 408);
assert.equal(first(xml, "divisions").textContent, "336");
for (const slot of [129, 280]) {
  const comment = children(bars[slot], "direction").find(d => first(d, "words")?.getAttribute("color") === "#FF0000");
  assert.ok(comment && !first(comment, "sound"));
  remove(comment);
}

for (const [slot, bar] of bars.entries()) {
  // At I m. 25 the grace is the first of four measured attacks.
  // In V mm. 2 and 28 it delays both notes in the following chord.
  const grace = first(bar, "grace");
  if (grace && [24, 100, 284, 311].includes(slot)) {
    const percent = slot === 24 ? 100 / 6 : slot === 100 ? 25 : slot === 284 ? 50 : 100 / 3;
    grace.setAttribute("steal-time-following", String(percent));
  }
  for (const sign of [...elements(bar, "mordent"), ...elements(bar, "inverted-mordent")]) {
    const note = sign.parentNode.parentNode.parentNode;
    const ticks = Number(first(note, "duration").textContent) * 480 / 336;
    const approach = sign.getAttribute("approach") === "above";
    const long = sign.getAttribute("long") === "yes";
    const slow = (slot >= 108 && slot < 130) || (slot >= 283 && slot < 321);
    const count = slot === 24 ? 3 : slot === 313 && sign.hasAttribute("departure") ? 12 :
      approach ? (ticks === 960 || slot === 251 ? 6 : ticks === 360 ? 10 : 4) : long ? 4 : 3;
    const unit = Math.min(slow ? 30 : slot >= 356 && approach ? 120 : 60, Math.floor(ticks / (count + (approach ? 2 : 0))));
    const initial = approach ? 3 * unit : unit;
    const span = slot === 24 ? ticks - unit : ticks;
    sign.setAttribute("start-note", count % 2 ? "main" : "upper");
    sign.setAttribute("beats", String(count));
    sign.setAttribute("second-beat", String(100 * initial / span));
    sign.setAttribute("last-beat", String(100 * (initial + unit * (count - 2)) / span));
    if ([112, 316, 403].includes(slot)) {
      const accidental = sign.parentNode.appendChild(xml.createElement("accidental-mark"));
      accidental.setAttribute("placement", "above");
      accidental.textContent = slot === 316 ? "sharp" : "natural";
    }
  }
}
files["score.xml"] = encode(xml);
writeFileSync(join(output, "partita.mxl"), archive(files));
