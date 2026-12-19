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

const original = locked("studio-41175867.mscz", "ec3fef3dffa9d58d52c85ac2ebf4e6b5b7f09f56c30c1c85cca57e4365c86f65");
const project = parse(original["general_41175867_6b0c8fbeb81e9.mscx"]);
const score = first(project, "Score");
const [part] = children(score, "Part");
const staves = children(score, "Staff");
const measures = staves.map(staff => children(staff, "Measure"));
assert.deepEqual(measures.map(bars => bars.length), [383, 383]);

function add(node, tag, text) {
  const e = node.appendChild(project.createElement(tag));
  if (text !== undefined) e.textContent = text;
  return e;
}

// The six red staff comments are transcription queries. Keep them in
// the original project and omit them from the corrected edition.
const comments = elements(score, "StaffText");
assert.equal(comments.length, 6);
for (const comment of comments) {
  assert.equal(first(comment, "style").textContent, "User-3");
  remove(comment);
}

// Zero-based source slot, MusicXML voice, note index, original and printed pitch.
const tpc = { 49: 9, 50: 16, 51: 11, 57: 17, 59: 19, 63: 11 };
for (const [slot, voice, index, before, after] of [
  [4, 6, 8, 50, 51], [74, 5, 8, 50, 49], [74, 5, 11, 50, 49],
  [95, 5, 13, 60, 59],
  [132, 5, 2, 56, 57], [135, 6, 0, 46, 50], [140, 6, 4, 65, 63],
]) {
  const line = children(measures[voice > 4 ? 1 : 0][slot], "voice")[(voice - 1) % 4];
  const note = elements(line, "Note")[index];
  assert.equal(Number(first(note, "pitch").textContent), before);
  first(note, "pitch").textContent = String(after);
  first(note, "tpc").textContent = String(tpc[after]);
  for (const accidental of children(note, "Accidental")) remove(accidental);
}

// Missing ties in Sinfonia m. 62 and Sarabande mm. 9–12.
for (const [slot, index, pitch] of [[61, 2, 60], [159, 6, 51], [160, 6, 50], [161, 6, 60], [162, 6, 46]]) {
  const notes = elements(first(measures[1][slot], "voice"), "Note");
  for (const head of [true, false]) {
    const note = notes[head ? index : index + 1];
    assert.equal(Number(first(note, "pitch").textContent), pitch);
    assert.equal(first(note, "Spanner"), undefined);
    const span = note.insertBefore(project.createElement("Spanner"), first(note, "pitch"));
    span.setAttribute("type", "Tie");
    if (head) add(span, "Tie");
    const location = add(add(span, head ? "next" : "prev"), "location");
    add(location, "fractions", head ? "1/8" : "-1/8");
  }
}

// Courante m. 5. Voice 5 already continues the cross-staff G4.
// Keep voice 2 silent for the first half note, including that eighth.
const inner = children(measures[0][130], "voice")[1];
const duplicate = first(inner, "Chord");
assert.equal(first(duplicate, "pitch").textContent, "67");
assert.equal(first(duplicate, "durationType").textContent, "eighth");
remove(duplicate);
const skip = first(first(inner, "location"), "fractions");
assert.equal(skip.textContent, "3/8");
skip.textContent = "1/2";

// Sinfonia m. 3, beat four. The E-natural5 has a separate quarter
// stem above the sixteenth D-flat5.
const third = measures[0][2];
assert.equal(children(third, "voice").length, 2);
const upper = add(third, "voice");
add(add(upper, "location"), "fractions", "3/4");
const chord = add(upper, "Chord");
add(chord, "durationType", "quarter");
const natural = add(chord, "Note");
add(natural, "pitch", "76");
add(natural, "tpc", "18");

// Allemande m. 16. The project uses a hidden tuplet, a silent sixteenth
// and a 125% gate for both Gs. Write the same five sixteenths as a tie.
// This preserves Studio's duration in both main-note and ornament playback.
for (const [staff, index, pitch] of [[0, 0, "67"], [1, 1, "43"]]) {
  const voice = children(measures[staff][107], "voice")[index];
  const chord = children(voice, "Chord").at(-1);
  const rest = children(voice, "Rest").at(-1);
  assert.equal(first(chord, "pitch").textContent, pitch);
  assert.equal(first(chord, "len").textContent, "1250");
  assert.equal(first(rest, "durationType").textContent, "16th");
  assert.equal(first(rest, "visible").textContent, "0");
  remove(first(voice, "Tuplet"));
  remove(first(voice, "endTuplet"));
  remove(first(chord, "dots"));
  remove(first(chord, "Events"));
  const tail = chord.cloneNode(true);
  first(tail, "durationType").textContent = "16th";
  voice.replaceChild(tail, rest);
  for (const c of [chord, tail]) {
    const note = first(c, "Note");
    const span = note.insertBefore(project.createElement("Spanner"), first(note, "pitch"));
    span.setAttribute("type", "Tie");
    if (c === chord) add(span, "Tie");
    const location = add(add(span, c === chord ? "next" : "prev"), "location");
    add(location, "fractions", c === chord ? "1/4" : "-1/4");
  }
}

// Start each binary dance at its own pickup. The Sinfonia has no repeat.
for (const slot of [91, 125, 151, 287]) {
  const bar = measures[0][slot];
  bar.insertBefore(project.createElement("startRepeat"), bar.firstChild);
}
// Restore the Courante's closing repeat and take the fully written Rondeau
// once, following the 1731 print at its final bar.
const close = measures[0][150];
close.insertBefore(project.createElement("endRepeat"), close.firstChild).textContent = "2";
for (const staff of measures) {
  const bar = first(staff[150], "BarLine");
  assert.equal(first(bar, "subtype").textContent, "end");
  remove(bar);
}
remove(first(measures[0][286], "endRepeat"));
for (const staff of measures) add(add(first(staff[286], "voice"), "BarLine"), "subtype", "end");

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
// At the start of the Courante's second reprise the lower neighbour of
// the mordent in m. 13 and the sustained G4 in m. 14 need separate hands.
const split = [
  [0, [2, 6]], [139, [1, 2]], [141, [2, 6]], [151, [2]], [175, []], [287, [1, 6]],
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

// Playback metadata only. The native two-staff export remains available.
const files = locked("partita-studio.mxl", "62459ccdcf1931afb92c0e4ea7b649060318d2171ee13e49613856fabe518713");
const xml = parse(files["score.xml"]);
first(xml, "work-number").textContent = "BWV 826";
first(xml, "work-title").textContent = "Partita No. 2 in C minor";
const bars = elements(xml, "measure");
assert.equal(bars.length, 383);
assert.equal(first(xml, "divisions").textContent, "48");

// Sinfonia m. 5. The trill runs across the two tied quarters.
const trill = first(bars[4], "trill-mark");
trill.setAttribute("start-note", "main");
trill.setAttribute("beats", "16");

// Rondeau m. 85. Take one sixteenth from the first dotted quarter.
const grace = first(bars[259], "grace");
assert.equal(first(grace.parentNode, "type").textContent, "16th");
grace.setAttribute("steal-time-following", String(100 / 6));

// Each measured figure starts in its own segment of a tie. The final
// principal takes the remainder after the short, even subdivisions.
for (const tag of ["mordent", "inverted-mordent"]) {
  const signs = elements(xml, tag);
  assert.equal(signs.length, tag === "mordent" ? 4 : 20);
  for (const sign of signs) {
    const note = sign.parentNode.parentNode.parentNode;
    const ticks = Number(first(note, "duration").textContent) * 10;
    const long = sign.getAttribute("long") === "yes";
    const count = long ? 4 : 3;
    const unit = Math.min(60, Math.floor(ticks / count));
    sign.setAttribute("start-note", long ? "upper" : "main");
    sign.setAttribute("beats", String(count));
    sign.setAttribute("second-beat", String(100 * unit / ticks));
    sign.setAttribute("last-beat", String(100 * unit * (count - 1) / ticks));
  }
}
files["score.xml"] = encode(xml);
writeFileSync(join(output, "partita.mxl"), archive(files));
