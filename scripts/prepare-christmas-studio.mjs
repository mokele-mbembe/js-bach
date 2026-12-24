import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const parser = new DOMParser({ onError: onErrorStopParsing });
const serializer = new XMLSerializer();
const zip = entries => zipSync(entries, { level: 9, mtime: new Date(2000, 0, 1) });
const parseXml = text => parser.parseFromString(text, "application/xml");
const children = (parent, name) => [...parent.childNodes].filter(n => n.nodeType === 1 && n.tagName === name);
const child = (parent, name) => children(parent, name)[0];
const text = (parent, name) => child(parent, name)?.textContent ?? undefined;

function ensureTextChild(doc, parent, name, value) {
  let node = child(parent, name);
  if (!node) {
    node = doc.createElement(name);
    parent.appendChild(node);
  }
  node.textContent = value;
}

function parseFraction(fraction) {
  const [num, den] = fraction.split("/").map(Number);
  assert.ok(Number.isInteger(num) && Number.isInteger(den) && den > 0, `Invalid fraction: ${fraction}`);
  return [num, den];
}

function stripNonOpeningTempos(staff) {
  for (const [measureIndex, measure] of children(staff, "Measure").entries()) {
    if (measureIndex === 0) continue;
    for (const voice of children(measure, "voice")) {
      const tempos = children(voice, "Tempo");
      if (tempos.length === 0) continue;
      for (const tempo of tempos) voice.removeChild(tempo);

      // Remove trailing or zero-sum <location> offsets that existed solely to position <Tempo> steps.
      const elements = () => [...voice.childNodes].filter(n => n.nodeType === 1);
      while (elements().at(-1)?.tagName === "location") {
        voice.removeChild(elements().at(-1));
      }
      let changed = true;
      while (changed) {
        changed = false;
        const list = elements();
        for (let i = 0; i + 1 < list.length; i++) {
          if (list[i].tagName === "location" && list[i + 1].tagName === "location") {
            const [n1, d1] = parseFraction(text(list[i], "fractions"));
            const [n2, d2] = parseFraction(text(list[i + 1], "fractions"));
            if (n1 * d2 + n2 * d1 === 0) {
              voice.removeChild(list[i]);
              voice.removeChild(list[i + 1]);
              changed = true;
              break;
            }
          }
        }
      }
    }
  }
}

function appendElement(doc, parent, name, content) {
  const node = doc.createElement(name);
  if (content !== undefined) node.textContent = String(content);
  parent.appendChild(node);
  return node;
}

function appendRest(doc, voice, durationType) {
  const rest = appendElement(doc, voice, "Rest");
  appendElement(doc, rest, "durationType", durationType);
}

function appendChord(doc, voice, durationType, pitch, tpc, dots = 0) {
  const chord = appendElement(doc, voice, "Chord");
  if (dots > 0) appendElement(doc, chord, "dots", dots);
  appendElement(doc, chord, "durationType", durationType);
  const note = appendElement(doc, chord, "Note");
  appendElement(doc, note, "pitch", pitch);
  appendElement(doc, note, "tpc", tpc);
}

function restoreBwv608PedalEnding(doc, pedalStaff) {
  const measures = children(pedalStaff, "Measure");
  assert.equal(measures.length, 37);
  const m36 = measures[35];
  const m37 = measures[36];
  assert.equal(children(m36, "voice").length, 1);
  assert.equal(children(m37, "voice").length, 1);

  // BGA XXV/2, p. 13, mm. 36-37: second pedal voice under tied A3 (half rest, quarter rest, F#3, E3, D3 | E3.).
  const v36 = appendElement(doc, m36, "voice");
  appendRest(doc, v36, "half");
  appendRest(doc, v36, "quarter");
  appendChord(doc, v36, "quarter", 54, 20);
  appendChord(doc, v36, "quarter", 52, 18);
  appendChord(doc, v36, "quarter", 50, 16);

  const v37 = appendElement(doc, m37, "voice");
  appendChord(doc, v37, "whole", 52, 18, 1);
}

function restoreBwv612SingleThroughForm(staves) {
  for (const staff of staves) {
    assert.equal(children(staff, "Measure").length, 17);
  }

  // BGA XXV/2, pp. 16-17: 16 measures without repeat. Remove double bar in m. 8,
  // startRepeat and hidden reattack voice in m. 9, duplicate 1st-ending m. 15, and Voltas.
  for (const staff of staves) {
    const m8Voice1 = children(children(staff, "Measure")[7], "voice")[0];
    for (const barLine of children(m8Voice1, "BarLine")) {
      assert.equal(text(barLine, "subtype"), "double");
      m8Voice1.removeChild(barLine);
    }
  }

  const s1Measures = children(staves[0], "Measure");
  const m9 = s1Measures[8];
  const startRepeat = child(m9, "startRepeat");
  assert.ok(startRepeat);
  m9.removeChild(startRepeat);
  const m9Voices = children(m9, "voice");
  assert.equal(m9Voices.length, 3);
  const hiddenNote = child(child(m9Voices[2], "Chord"), "Note");
  assert.equal(text(hiddenNote, "visible"), "0");
  assert.equal(text(hiddenNote, "pitch"), "60");
  m9.removeChild(m9Voices[2]);

  assert.equal(text(s1Measures[14], "endRepeat"), "2");
  for (const staff of staves) {
    const measures = children(staff, "Measure");
    staff.removeChild(measures[14]);
    assert.equal(children(staff, "Measure").length, 16);
  }

  const revisedS1Measures = children(staves[0], "Measure");
  for (const index of [14, 15]) {
    const v1 = children(revisedS1Measures[index], "voice")[0];
    for (const spanner of children(v1, "Spanner")) {
      if (spanner.getAttribute("type") === "Volta") v1.removeChild(spanner);
    }
  }
  const m15Voice2FirstChord = children(children(revisedS1Measures[14], "voice")[1], "Chord")[0];
  for (const spanner of children(m15Voice2FirstChord, "Spanner")) {
    if (spanner.getAttribute("type") === "Slur") m15Voice2FirstChord.removeChild(spanner);
  }
}

function buildRoutedMscx(revisedXml, manualPartTemplate, pedalPartTemplate) {
  const doc = parseXml(revisedXml);
  const score = child(doc.documentElement, "Score");
  const existingParts = children(score, "Part");
  const staves = children(score, "Staff");
  assert.equal(existingParts.length, 1);
  assert.equal(staves.length, 3);

  const m1v1 = children(children(staves[0], "Measure")[0], "voice")[0];
  const keySigTemplate = child(m1v1, "KeySig");
  const timeSigTemplate = child(m1v1, "TimeSig");
  assert.ok(timeSigTemplate);
  const defaultDuration = `${text(timeSigTemplate, "sigN")}/${text(timeSigTemplate, "sigD")}`;

  const activeRoutes = [];
  for (const [staffIndex, staff] of staves.entries()) {
    const maxVoices = Math.max(...children(staff, "Measure").map(m => children(m, "voice").length));
    for (let voiceIndex = 0; voiceIndex < maxVoices; voiceIndex++) {
      const hasChord = children(staff, "Measure").some(m => {
        const v = children(m, "voice")[voiceIndex];
        return v && children(v, "Chord").length > 0;
      });
      if (hasChord) activeRoutes.push({ staffIndex, voiceIndex });
    }
  }

  const anchor = staves[0];
  for (const part of existingParts) score.removeChild(part);

  for (const [routeIndex, { staffIndex, voiceIndex }] of activeRoutes.entries()) {
    const staffId = String(routeIndex + 1);
    const partXml = serializer.serializeToString(staffIndex < 2 ? manualPartTemplate : pedalPartTemplate);
    const part = doc.importNode(parseXml(partXml).documentElement, true);
    for (const s of children(part, "Staff")) part.removeChild(s);

    const partStaff = doc.createElement("Staff");
    partStaff.setAttribute("id", staffId);
    const staffType = appendElement(doc, partStaff, "StaffType");
    staffType.setAttribute("group", "pitched");
    appendElement(doc, staffType, "name", "stdNormal");
    if (staffIndex >= 1) appendElement(doc, partStaff, "defaultClef", "F");
    part.insertBefore(partStaff, part.firstChild);

    ensureTextChild(doc, part, "trackName", "Organ");
    const instrument = child(part, "Instrument");
    ensureTextChild(doc, instrument, "trackName", "Organ");
    for (const clef of children(instrument, "clef")) instrument.removeChild(clef);
    const channel = child(instrument, "Channel");
    ensureTextChild(doc, channel, "midiPort", "0");
    ensureTextChild(doc, channel, "midiChannel", String(routeIndex));
    score.insertBefore(part, anchor);

    const routedStaff = doc.createElement("Staff");
    routedStaff.setAttribute("id", staffId);
    for (const [measureIndex, sourceMeasure] of children(staves[staffIndex], "Measure").entries()) {
      const measure = appendElement(doc, routedStaff, "Measure");
      const len = sourceMeasure.getAttribute("len");
      if (len) measure.setAttribute("len", len);

      const sourceVoices = children(sourceMeasure, "voice");
      if (voiceIndex === 0) {
        assert.ok(sourceVoices[0]);
        measure.appendChild(sourceVoices[0].cloneNode(true));
      } else {
        const restVoice = appendElement(doc, measure, "voice");
        if (measureIndex === 0) {
          if (keySigTemplate) restVoice.appendChild(keySigTemplate.cloneNode(true));
          restVoice.appendChild(timeSigTemplate.cloneNode(true));
        }
        const rest = appendElement(doc, restVoice, "Rest");
        appendElement(doc, rest, "durationType", "measure");
        appendElement(doc, rest, "duration", len || defaultDuration);
        const targetVoice = sourceVoices[voiceIndex];
        if (targetVoice && [...targetVoice.childNodes].some(n => n.nodeType === 1)) {
          measure.appendChild(targetVoice.cloneNode(true));
        }
      }
    }
    score.appendChild(routedStaff);
  }

  for (const staff of staves) score.removeChild(staff);
  return serializer.serializeToString(doc);
}

export function prepareChristmasChorale(source, { bwv, number, title, mordents = 0, hashes }) {
  function verifyFile(filename, expectedHash) {
    const bytes = readFileSync(new URL(filename, source));
    if (expectedHash) {
      assert.equal(createHash("sha256").update(bytes).digest("hex"), expectedHash, `SHA-256 mismatch for ${filename}`);
    }
    return bytes;
  }

  const originalMscz = unzipSync(verifyFile(`original-${number}.mscz`, hashes.originalMscz));
  verifyFile(`studio-${number}.mxl`, hashes.studioMxl);
  verifyFile(`original-${number}.mid`, hashes.originalMid);

  const mscxNames = Object.keys(originalMscz).filter(name => name.endsWith(".mscx"));
  assert.equal(mscxNames.length, 1);
  const mscxName = mscxNames[0];

  const doc = parseXml(strFromU8(originalMscz[mscxName]));
  assert.equal(text(doc.documentElement, "programVersion"), "3.6.2");
  const score = child(doc.documentElement, "Score");
  const metaTags = Object.fromEntries(children(score, "metaTag").map(tag => [tag.getAttribute("name"), tag]));
  assert.equal(metaTags.source?.textContent, `http://musescore.com/user/5391656/scores/${number}`);
  assert.ok(metaTags.workTitle);
  metaTags.workTitle.textContent = title;

  const parts = children(score, "Part");
  assert.ok(parts.length >= 2);
  const manualPart = parts[0];
  const pedalPartTemplate = parts[1].cloneNode(true);
  const manualPartTemplate = manualPart.cloneNode(true);

  const pedalPartStaff = child(parts[1], "Staff");
  assert.equal(pedalPartStaff.getAttribute("id"), "3");
  for (const tag of ["bracket", "barLineSpan"]) {
    const node = child(pedalPartStaff, tag);
    if (node) pedalPartStaff.removeChild(node);
  }
  if (!child(pedalPartStaff, "defaultClef")) {
    appendElement(doc, pedalPartStaff, "defaultClef", "F");
  }
  manualPart.insertBefore(pedalPartStaff, child(manualPart, "trackName"));
  ensureTextChild(doc, manualPart, "trackName", "Organ");
  ensureTextChild(doc, child(manualPart, "Instrument"), "trackName", "Organ");

  for (const part of parts.slice(1)) {
    if (part !== parts[1]) assert.equal(text(part, "show"), "0");
    score.removeChild(part);
  }

  for (const staff of children(score, "Staff")) {
    if (Number(staff.getAttribute("id")) > 3) score.removeChild(staff);
  }
  const staves = children(score, "Staff");
  assert.deepEqual(staves.map(s => s.getAttribute("id")), ["1", "2", "3"]);

  if (bwv === 608) restoreBwv608PedalEnding(doc, staves[2]);
  if (bwv === 612) restoreBwv612SingleThroughForm(staves);
  for (const staff of staves) stripNonOpeningTempos(staff);

  const revisedXml = serializer.serializeToString(doc);
  const revisedEntries = { ...originalMscz, [mscxName]: strToU8(revisedXml) };
  delete revisedEntries["Thumbnails/thumbnail.png"];

  const routedXml = buildRoutedMscx(revisedXml, manualPartTemplate, pedalPartTemplate);
  const routedEntries = { ...originalMscz, [mscxName]: strToU8(routedXml) };
  delete routedEntries["Thumbnails/thumbnail.png"];

  const output = process.argv[2] ?? fileURLToPath(source);
  mkdirSync(output, { recursive: true });
  writeFileSync(join(output, `revised-${number}.mscz`), zip(revisedEntries));
  writeFileSync(join(output, `routed-${number}.mscz`), zip(routedEntries));

  const revisedMxlUrl = new URL(`revised-${number}.mxl`, source);
  if (hashes.revisedMxl || existsSync(revisedMxlUrl)) {
    const mxlEntries = unzipSync(verifyFile(`revised-${number}.mxl`, hashes.revisedMxl));
    let xml = strFromU8(mxlEntries["score.xml"]);
    const sign = "<inverted-mordent/>";
    assert.equal(xml.split(sign).length - 1, mordents, `Expected ${mordents} inverted mordents in BWV ${bwv}`);
    if (mordents > 0) {
      xml = xml.replaceAll(sign, '<inverted-mordent start-note="main"/>');
    }
    mxlEntries["score.xml"] = strToU8(xml);
    writeFileSync(join(output, "chorale.mxl"), zip(mxlEntries));
  }
}
