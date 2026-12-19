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

const original = locked("studio-6288912.mscz", "7c8567f5d74bf6f9d6ad0b91af7e9c9254bb6fc29594e27168a443d1c3c23d14");
const project = parse(original["temp_3529.mscx"]);
const score = first(project, "Score");
const [part] = children(score, "Part");
const staves = children(score, "Staff");
const measures = staves.map(staff => children(staff, "Measure"));
assert.deepEqual(measures.map(bars => bars.length), [255, 255]);

function add(node, tag, text) {
  const e = node.appendChild(project.createElement(tag));
  if (text !== undefined) e.textContent = text;
  return e;
}

// Zero-based source slot, MusicXML voice, note index, original and printed pitch.
const tpc = { 48: 14, 57: 17, 60: 14, 64: 18, 65: 13, 69: 17, 72: 14, 75: 11 };
for (const [slot, voice, index, before, after] of [
  [9, 5, 10, 49, 48],
  [35, 5, 4, 63, 64], [45, 1, 12, 67, 65], [56, 1, 4, 72, 75],
  [136, 2, 0, 70, 69], [136, 2, 1, 74, 72],
]) {
  const line = children(measures[voice > 4 ? 1 : 0][slot], "voice")[(voice - 1) % 4];
  const note = elements(line, "Note")[index];
  assert.equal(Number(first(note, "pitch").textContent), before);
  first(note, "pitch").textContent = String(after);
  first(note, "tpc").textContent = String(tpc[after]);
  for (const accidental of children(note, "Accidental")) remove(accidental);
}

// The extra G3 in Praeludium m. 8 has a voice to itself. In the first
// Sarabande cadence both prints have A3 and C4 under F4 on beat two.
const extra = children(measures[1][7], "voice")[1];
assert.deepEqual(elements(extra, "pitch").map(e => e.textContent), ["55"]);
remove(extra);
const cadence = elements(measures[0][134], "Chord")[1];
const top = first(cadence, "Note");
assert.equal(first(top, "pitch").textContent, "65");
for (const key of [57, 60]) {
  const note = cadence.insertBefore(project.createElement("Note"), top);
  add(note, "pitch", String(key));
  add(note, "tpc", String(tpc[key]));
}

// In Sarabande m. 4 tie the second D4 to the third, beginning on beat two.
for (const i of [1, 2]) {
  const note = elements(measures[0][126], "Note")[i];
  const tie = first(note, "Spanner");
  assert.equal(tie.getAttribute("type"), "Tie");
  assert.equal(first(tie, "fractions").textContent, i === 1 ? "1/16" : "-1/16");
  remove(tie);
}

// Printed ties missing from the transcription. Locations are relative to
// the other endpoint in measures and fractions of a whole note.
for (const [slot, voice, i, j, pitch, crossing, distance] of [
  [2, 2, 5, 0, 65, 1, "1/4"], [19, 5, 1, 2, 62, 0, "1/8"],
  [126, 1, 2, 3, 62, 0, "1/8"], [137, 1, 5, 6, 75, 0, "1/4"],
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

// Make each initial repeat local to its dance. The three missing closing
// repeats appear in the first edition and Becker. A Studio section pause
// would insert silence inside the repeated section on the second pass.
for (const slot of [21, 61, 123, 151, 191, 207]) {
  const bar = measures[0][slot];
  bar.insertBefore(project.createElement("startRepeat"), bar.firstChild);
}
for (const slot of [122, 150, 254]) {
  const bar = measures[0][slot];
  bar.insertBefore(project.createElement("endRepeat"), bar.firstChild).textContent = "2";
  for (const staff of measures) {
    for (const line of elements(staff[slot], "BarLine")) {
      assert.equal(first(line, "subtype").textContent, "end");
      remove(line);
    }
  }
}
for (const br of elements(score, "LayoutBreak")) {
  if (first(br, "subtype").textContent === "section") add(br, "pause", "0");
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
const split = [
  [0, [2]], [61, [5]], [123, [1, 6]], [151, [5]], [191, [2, 6, 7]], [207, []],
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

// The last Praeludium chord has five hand-timed attacks after the bass.
// Give the latest release room before the Allemande, in the MIDI project only.
// Studio omits the return after Menuet II in a whole-work export. Write out
// Menuet I once with its second endings, from the already routed notes.
for (const staff of children(score, "Staff")) {
  const bars = children(staff, "Measure");
  const spacer = staff.insertBefore(project.createElement("Measure"), bars[20].nextSibling);
  spacer.setAttribute("len", "1/4");
  add(add(add(spacer, "voice"), "Rest"), "durationType", "quarter");
  const beforeGigue = bars[206].nextSibling;
  for (let slot = 151; slot <= 190; slot++) {
    if (slot === 166 || slot === 189) continue;
    const bar = bars[slot].cloneNode(true);
    for (const tag of ["startRepeat", "endRepeat", "LayoutBreak"]) {
      for (const mark of children(bar, tag)) remove(mark);
    }
    for (const span of elements(bar, "Spanner")) if (span.getAttribute("type") === "Volta") remove(span);
    staff.insertBefore(bar, beforeGigue);
  }
}
save("routed.mscz");

// The playback edition keeps the original 255 slots. Use a local target
// rather than a whole-score da capo. The final visit takes both second endings.
const files = locked("partita-studio.mxl", "72ec97acef779e9dc086e931eebbd883d0ab7d963d04e72e52a78e56b12b2bec");
const xml = parse(files["score.xml"]);
first(xml, "work-number").textContent = "BWV 825";
first(xml, "work-title").textContent = "Partita No. 1 in B-flat major";
const bars = elements(xml, "measure");
assert.equal(bars.length, 255);
// Leave the transcriber's red proofreading reminders in the archived export.
// These 13 directions contain text only. Keep all musical directions.
const comments = elements(xml, "direction").filter(d => first(d, "words")?.hasAttribute("color"));
assert.deepEqual(comments.map(d => bars.indexOf(d.parentNode)), [39, 60, 89, 112, 122, 130, 142, 143, 147, 148, 148, 206, 207]);
for (const d of comments) {
  assert.ok([...d.children].every(e => e.tagName === "direction-type" || e.tagName === "staff"));
  assert.ok(elements(d, "direction-type").every(e => [...e.children].every(t => t.tagName === "words")));
  remove(d);
}

function sound(slot, attrs) {
  const bar = bars[slot];
  const node = xml.createElement("sound");
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  bar.insertBefore(node, attrs.segno ? first(bar, "note") :
    children(bar, "barline").find(b => b.getAttribute("location") === "right"));
}
sound(151, { segno: "Menuet-I" });
sound(190, { fine: "yes" });
sound(206, { dalsegno: "Menuet-I", "time-only": "2" });

// The eighth graces take one eighth from the next attack, including the
// full A4–C5 chord in Menuet II m. 8.
for (const slot of [198, 205]) {
  const [grace, principal] = children(bars[slot], "note");
  assert.equal(first(grace, "type").textContent, "eighth");
  first(grace, "grace").setAttribute("steal-time-following", String(2400 / Number(first(principal, "duration").textContent)));
}

// Lock the performed subdivisions as MusicXML percentages. The compound
// tremblement in Sarabande m. 21 spans two complete bars and a sixteenth.
// In m. 24 the upper approach takes the first three 30-tick subdivisions.
assert.equal(first(xml, "divisions").textContent, "48");
for (const [slot, bar] of bars.entries()) {
  const signs = [...elements(bar, "mordent"), ...elements(bar, "inverted-mordent")];
  for (const [i, sign] of signs.entries()) {
    const note = sign.parentNode.parentNode.parentNode;
    const ticks = slot === 143 ? 3000 : Number(first(note, "duration").textContent) * 10;
    const long = sign.getAttribute("long") === "yes";
    const approach = sign.getAttribute("approach");
    const lead = approach === "above" ? 3 : 1;
    const count = approach ? ticks / 30 - lead + 1 : long ? 4 : 3;
    const unit = Math.min(slot >= 123 && slot < 151 ? 30 : 60, Math.floor(ticks / count));
    sign.setAttribute("start-note", approach === "below" ? "below" : long ? "upper" : "main");
    sign.setAttribute("beats", String(count));
    sign.setAttribute("second-beat", String(100 * unit * lead / ticks));
    sign.setAttribute("last-beat", String(100 * unit * (count + lead - 2) / ticks));
    if ((slot === 8 && i === 1) || (slot === 36 && i === 0) || slot === 139) {
      const accidental = sign.parentNode.appendChild(xml.createElement("accidental-mark"));
      accidental.setAttribute("placement", "above");
      accidental.textContent = slot === 8 ? "natural" : "flat";
    }
  }
}
files["score.xml"] = encode(xml);
writeFileSync(join(output, "partita.mxl"), archive(files));
