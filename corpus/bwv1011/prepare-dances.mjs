import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const output = process.argv[2] ?? fileURLToPath(new URL("./", import.meta.url));
mkdirSync(output, { recursive: true });
const original = readFileSync(new URL("studio-1109671.mscz", import.meta.url));
assert.equal(createHash("sha256").update(original).digest("hex"),
  "02f4c72b1219360d8a12f17969feeea7f0d27072a5fa0f03ed69cc2b6e68243c");
const source = strFromU8(unzipSync(original)["bwv1011.mscx"]);
const zip = entries => zipSync(entries, { level: 9, mtime: new Date(2000, 0, 1) });
const children = (node, tag) => [...node.children].filter(child => child.tagName === tag);
const first = (node, tag) => node.getElementsByTagName(tag)[0];
const remove = node => node.parentNode.removeChild(node);
const add = (node, tag, text) => {
  const child = node.appendChild(node.ownerDocument.createElement(tag));
  if (text !== undefined) child.textContent = text;
  return child;
};

function saveProject(doc, name) {
  writeFileSync(join(output, name + ".mscz"), zip({
    "META-INF/container.xml": strToU8('<container><rootfiles><rootfile full-path="bwv1011.mscx"/></rootfiles></container>'),
    "bwv1011.mscx": strToU8(new XMLSerializer().serializeToString(doc)),
  }));
}

// Only the retuned string moves. In MuseScore's circle-of-fifths spelling,
// subtracting two from TPC as well as MIDI pitch gives a descending major second.
function retune(bars, tieEnd) {
  let changed = 0;
  for (const bar of bars) {
    for (const note of bar.getElementsByTagName("Note")) {
      const tuning = first(note, "tuning");
      if (tuning) {
        assert.equal(tuning.textContent, "-200");
        remove(tuning);
        changed++;
      } else if (note !== tieEnd) continue;
      for (const tag of ["pitch", "tpc"]) {
        const value = first(note, tag);
        value.textContent = String(Number(value.textContent) - 2);
      }
      const accidental = first(note, "Accidental");
      if (accidental) remove(accidental);
    }
  }
  return changed;
}

// For MIDI only, move the complete second voice of the double-stop bar to
// a separate cello channel. The single-staff score retains both voices.
function separateUnison(score, bars, index, meter) {
  const part = children(score, "Part")[0];
  const copy = part.cloneNode(true);
  first(copy, "Staff").setAttribute("id", "2");
  score.insertBefore(copy, children(score, "Staff")[0]);
  const staff = add(score, "Staff");
  staff.setAttribute("id", "2");
  for (const [i, bar] of bars.entries()) {
    const measure = staff.appendChild(bar.cloneNode(false));
    const [irregular] = children(bar, "irregular");
    if (irregular) measure.appendChild(irregular.cloneNode(true));
    const voice = add(measure, "voice");
    if (i === 0) {
      for (const tag of ["KeySig", "TimeSig"]) voice.appendChild(first(bar, tag).cloneNode(true));
    }
    const rest = add(voice, "Rest");
    add(rest, "durationType", "measure");
    add(rest, "duration", bar.getAttribute("len") || meter);
    if (i === index) {
      const [melody, lower] = children(bar, "voice");
      for (const line of [melody, lower]) assert.equal(first(line, "pitch").textContent, "55");
      measure.appendChild(lower);
    }
  }
}

for (const [name, start, end] of [["allemande", 223, 261], ["courante", 261, 287], ["gavotte", 307, 369]]) {
  const doc = new DOMParser({ onError: onErrorStopParsing }).parseFromString(source, "application/xml");
  const score = first(doc, "Score");
  const [staff] = children(score, "Staff");
  const all = children(staff, "Measure");
  assert.equal(all.length, 443);
  const bars = all.slice(start, end);
  for (const node of [...staff.children]) if (!bars.includes(node)) remove(node);
  for (const tag of ["LayoutBreak", "StaffText", "Jump", "Marker"]) {
    for (const node of [...staff.getElementsByTagName(tag)]) remove(node);
  }
  remove(first(first(staff, "Tempo"), "visible"));
  if (name === "allemande") {
    // m. 6: the tied sixteenth lacks the quarter's tuning attribute.
    const [head, tail] = [...bars[6].getElementsByTagName("Note")];
    assert.equal(first(head, "tuning").textContent, "-200");
    assert.equal(first(tail, "tuning"), undefined);
    assert.ok(first(head, "next") && first(tail, "prev"));
    for (const note of [head, tail]) assert.equal(first(note, "pitch").textContent, "60");
    assert.equal(retune(bars, tail), 157);
  } else if (name === "courante") {
    assert.equal(retune(bars), 104);
  } else {
    assert.equal(retune(bars.slice(0, 38)), 103);
    assert.equal(retune(bars.slice(38)), 45);
    // The original coda target is the Gigue, outside this movement.
    const fine = add(bars[37], "Marker");
    add(fine, "text", "Fine");
    add(fine, "label", "fine");
    const jump = add(bars[61], "Jump");
    add(jump, "text", "D.C. al Fine");
    add(jump, "jumpTo", "start");
    add(jump, "playUntil", "fine");
    add(jump, "continueAt", "");
  }
  saveProject(doc, name);
  if (name !== "allemande") {
    if (name === "courante") separateUnison(score, bars, 12, "3/2");
    else separateUnison(score, bars, 38 + 9, "2/2");
    saveProject(doc, name + "-routed");
  }
}

// Studio's native MusicXML doesn't specify the timing heard in its MIDI.
// Keep every sign. Only the trills realized in the export get measured beats.
function prepareScore(name, digest, beats, gracePercent) {
  const raw = readFileSync(new URL(name + "-studio.mxl", import.meta.url));
  assert.equal(createHash("sha256").update(raw).digest("hex"), digest);
  const files = unzipSync(raw);
  let xml = strFromU8(files["score.xml"]);
  assert.equal(xml.split("<trill-mark/>").length, beats.length + 1);
  assert.equal(xml.split("<grace/>").length, gracePercent.length + 1);
  xml = xml.replaceAll("<trill-mark/>", sign => {
    const count = beats.shift();
    return count ? `<trill-mark start-note="main" beats="${count}"/>` : sign;
  });
  xml = xml.replaceAll("<grace/>", () => `<grace steal-time-following="${gracePercent.shift()}"/>`);
  if (name === "gavotte") {
    // Take the last repeat before returning to I. The Fine then ends playback.
    assert.equal(xml.split('<sound dacapo="yes"/>').length, 2);
    xml = xml.replace('<sound dacapo="yes"/>', '<sound dacapo="yes" time-only="2"/>');
  }
  files["score.xml"] = strToU8(xml);
  writeFileSync(join(output, name + ".mxl"), zip(files));
}

prepareScore("allemande", "ea9fed6ef3ce43d35b118909ed0711271a5c07b33a348b46aab8d0ebe138413b",
  [6, 6, 6, 12, 6, 6, 4, null, 6], [25]);
prepareScore("courante", "32392790023a8bfbd8499896b46fa779774bdf900eff3b217fc2fc2dc2bd6d7b",
  [12, null, 12, 12, 12], [50, 50]);
prepareScore("gavotte", "bdda4f324fc30ab4b8b3f537124a90b7faeae53e9482104cf29dbb44afb18a1c",
  [null], []);
