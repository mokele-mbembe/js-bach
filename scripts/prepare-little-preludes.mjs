import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const parser = new DOMParser({ onError: onErrorStopParsing });
const root = bytes => parser.parseFromString(strFromU8(bytes), "application/xml").documentElement;
const children = (parent, name) => [...parent.children].filter(e => e.localName === name);
const child = (parent, name) => children(parent, name)[0];
const text = (parent, name) => child(parent, name)?.textContent;
const hasTie = (note, direction) => children(note, "Spanner").some(s => s.getAttribute("type") === "Tie" && child(s, direction));

// Measure, onset and duration at 480 PPQ, source voice, MIDI pitch.
// BWV 938 uses the corrected project with A-sharp in the cue at m. 3.
const cues = {
  4794827: [[9, 0, 480, 3, 66]],
  5737547: [[32, 480, 960, 2, 69]],
  5737553: [
    [1, 0, 240, 6, 51], [3, 0, 240, 6, 58], [20, 0, 720, 2, 70], [21, 0, 720, 2, 70],
    [22, 0, 240, 6, 58], [24, 0, 240, 6, 51], [33, 0, 480, 2, 68], [49, 0, 720, 2, 75], [50, 0, 720, 2, 75],
  ],
};
const durations = { "16th": 120, eighth: 240, quarter: 480, half: 960 };

function projectNotes(measure, staff) {
  const notes = [];
  for (const [index, layer] of children(measure, "voice").entries()) {
    let tick = 0;
    const voice = 4 * (staff - 1) + index + 1;
    for (const item of layer.children) {
      if (item.localName === "location") {
        assert.equal(text(item, "fractions"), "1/8");
        tick += 240;
      }
      if (item.localName !== "Chord" && item.localName !== "Rest") continue;
      const type = text(item, "durationType");
      const grace = child(item, "appoggiatura") || child(item, "grace16");
      const duration = grace ? 0 : durations[type] * (child(item, "dots") ? 1.5 : 1);
      assert.ok(Number.isInteger(duration));
      for (const [i, n] of children(item, "Note").entries()) {
        const pitch = Number(text(n, "pitch"));
        const tpc = Number(text(n, "tpc"));
        const start = hasTie(n, "next"), stop = hasTie(n, "prev");
        const muted = text(n, "play") === "0";
        if (muted) assert.equal(text(n, "visible"), "0");
        if (i) assert.equal(text(child(item, "Articulation"), "subtype"), "ornamentMordentInverted");
        notes.push({ tick, duration, staff, voice, type, pitch, tpc, start, stop, chord: i > 0, muted });
      }
      tick += duration;
    }
  }
  return notes;
}

function exportNotes(bar, unit) {
  let cursor = 0;
  let tick = 0;
  const notes = [];
  for (const element of bar.children) {
    const duration = Number(text(element, "duration") ?? 0) * unit;
    if (element.localName === "backup") cursor -= duration;
    if (element.localName === "forward") cursor += duration;
    if (element.localName !== "note") continue;
    const chord = Boolean(child(element, "chord"));
    if (!chord) {
      tick = cursor;
      cursor += duration;
    }
    const p = child(element, "pitch");
    if (!p) continue;
    const step = text(p, "step"), alter = Number(text(p, "alter") ?? 0);
    const pitch = 12 * (Number(text(p, "octave")) + 1) + [0, 2, 4, 5, 7, 9, 11]["CDEFGAB".indexOf(step)] + alter;
    const tpc = 13 + "FCGDAEB".indexOf(step) + 7 * alter;
    const staff = Number(text(element, "staff")), voice = Number(text(element, "voice"));
    const type = text(element, "type");
    const ties = children(element, "tie").map(tie => tie.getAttribute("type"));
    const start = ties.includes("start"), stop = ties.includes("stop");
    notes.push({ element, tick, duration, staff, voice, type, pitch, tpc, start, stop, chord });
  }
  return notes;
}

export function prepareLittlePrelude(source, { number, hashes }) {
  function locked(extension) {
    const bytes = readFileSync(new URL(`studio-${number}.${extension}`, source));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), hashes[extension]);
    return unzipSync(bytes);
  }
  const project = locked("mscz");
  const files = Object.keys(project).filter(name => name.endsWith(".mscx"));
  assert.equal(files.length, 1);
  const native = root(project[files[0]]);
  assert.equal(text(native, "programVersion"), "3.2.3");
  const score = child(native, "Score");
  const tags = Object.fromEntries(children(score, "metaTag").map(e => [e.getAttribute("name"), e.textContent]));
  assert.equal(tags.source, `http://musescore.com/user/16916841/scores/${number}`);
  assert.equal(tags.copyright, "OpenScore (CC0)");
  const entries = locked("mxl");
  const xml = root(entries["score.xml"]);
  const document = xml.ownerDocument;
  const info = child(xml, "identification");
  assert.equal(text(info, "source"), tags.source);
  assert.equal(text(info, "rights"), tags.copyright);
  assert.equal(text(child(info, "encoding"), "software"), "MuseScore Studio 4.7.8");
  const bars = children(child(xml, "part"), "measure");
  const staves = children(score, "Staff").map(s => children(s, "Measure"));
  assert.deepEqual(staves.map(s => s.length), [bars.length, bars.length]);
  const unit = 480 / Number(text(child(bars[0], "attributes"), "divisions"));
  const hidden = [];
  const chords = [];
  for (const [i, bar] of bars.entries()) {
    const m = i + 1;
    assert.equal(Number(bar.getAttribute("number")), m);
    const original = staves.flatMap((staff, j) => projectNotes(staff[i], j + 1));
    const exported = exportNotes(bar, unit);
    assert.equal(exported.length, original.length);
    for (const [j, { element, ...note }] of exported.entries()) {
      const { muted, ...expected } = original[j];
      assert.deepEqual(note, expected, `Project and MusicXML differ in m. ${m}, note ${j + 1}`);
      assert.equal(text(element, "notehead") === "none", muted);
      if (muted) {
        hidden.push([m, note.tick, note.duration, note.voice, note.pitch]);
        assert.ok(!note.chord && !child(element, "notations") && text(element, "stem") === "none");
        element.setAttribute("print-object", "no");
        element.replaceChild(document.createElement("rest"), child(element, "pitch"));
        for (const name of ["stem", "notehead", "accidental"]) {
          const field = child(element, name);
          if (field) element.removeChild(field);
        }
      }
      if (note.chord) {
        // Studio applies the chord's mordent to both tones but labels only the first.
        const lower = exported[j - 1];
        chords.push([m, note.tick, note.voice, lower.pitch, note.pitch]);
        const marks = child(lower.element, "notations");
        const ornaments = child(marks, "ornaments");
        assert.ok(child(ornaments, "mordent") && !child(element, "notations"));
        element.appendChild(marks.cloneNode(true));
        // On beat three only, the lower G4 takes F-sharp. Beat one's upper G4 takes F-natural.
        if (m === 9 && note.tick === 960) {
          const accidental = document.createElement("accidental-mark");
          accidental.setAttribute("placement", "below");
          accidental.textContent = "sharp";
          ornaments.appendChild(accidental);
        }
      }
    }
  }
  assert.deepEqual(hidden, cues[number]);
  assert.deepEqual(chords, number === 4794827 ? [
    [1, 0, 2, 55, 60], [1, 960, 2, 60, 64], [9, 0, 2, 62, 67], [9, 960, 2, 67, 71],
  ] : []);
  entries["score.xml"] = strToU8(new XMLSerializer().serializeToString(document));
  const output = process.argv[2] ?? fileURLToPath(source);
  mkdirSync(output, { recursive: true });
  writeFileSync(join(output, "prelude.mxl"), zipSync(entries, { level: 9, mtime: new Date(2000, 0, 1) }));
}
