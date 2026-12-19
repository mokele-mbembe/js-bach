import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DOMParser, type Element } from "@xmldom/xmldom";
import { strFromU8, unzipSync } from "fflate";
import { readMxlMusicXml } from "../src/import-mxl.js";
import { midiPitch, type WrittenPitch } from "../src/score-ir.js";

const directory = new URL("../../corpus/bwv1011/", import.meta.url);
const field = (node: Element, name: string) => node.getElementsByTagName(name)[0]?.textContent;

function musicXml(file: string) {
  const xml = readMxlMusicXml(readFileSync(new URL(file, directory)));
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  assert.equal(doc.getElementsByTagName("part").length, 1);
  let divisions = 0;
  return Array.from(doc.getElementsByTagName("measure"), bar => {
    divisions = Number(field(bar, "divisions") ?? divisions);
    assert.ok(divisions > 0);
    // Include rests and cursor moves so a voice cannot silently change its onset.
    const rhythm = Array.from(bar.children).filter(e => ["note", "backup", "forward"].includes(e.tagName))
      .map(e => ({
        kind: e.tagName, voice: field(e, "voice"), duration: Number(field(e, "duration") ?? 0) / divisions,
        rest: field(e, "rest") != null, chord: field(e, "chord") != null, grace: field(e, "grace") != null,
        ties: Array.from(e.getElementsByTagName("tie"), tie => tie.getAttribute("type")),
      }));
    return { rhythm, pitches: Array.from(bar.getElementsByTagName("pitch")) };
  });
}

// MuseScore numbers the circle of fifths from F natural = 13. Verify spelling as well as sound.
function pitch(node: Element) {
  const step = field(node, "step") as WrittenPitch["step"];
  const alter = Number(field(node, "alter") ?? 0);
  const octave = Number(field(node, "octave"));
  return [midiPitch({ step, alter, octave }), 13 + "FCGDAEB".indexOf(step) + 7 * alter];
}

test("BWV 1011 derives every sounding pitch from the individual string tuning and preserves all voices", () => {
  const archive = unzipSync(readFileSync(new URL("studio-1109671.mscz", directory)));
  const doc = new DOMParser().parseFromString(strFromU8(archive["bwv1011.mscx"]), "application/xml");
  const native = Array.from(doc.getElementsByTagName("Measure"));
  const original = musicXml("studio-1109671.mxl");
  const allemande = musicXml("allemande.mxl"), courante = musicXml("courante.mxl"), gavotte = musicXml("gavotte.mxl");
  assert.deepEqual([native.length, original.length, allemande.length, courante.length, gavotte.length],
    [443, 443, 38, 26, 62]);

  for (const [start, bars, expected] of [
    [223, allemande, [417, 157, 1]], [261, courante, [269, 104, 0]],
    [307, gavotte.slice(0, 38), [309, 103, 0]], [345, gavotte.slice(38), [245, 45, 0]],
  ] as const) {
    let heads = 0, retuned = 0, repaired = 0;
    for (const [index, bar] of bars.entries()) {
      const slot = start + index;
      const source = original[slot];
      const notes = Array.from(native[slot].getElementsByTagName("Note"));
      assert.deepEqual(bar.rhythm, source.rhythm, `rhythm at source slot ${slot}`);
      assert.deepEqual([bar.pitches.length, source.pitches.length], [notes.length, notes.length]);
      for (const [j, note] of notes.entries()) {
        const key = Number(field(note, "pitch")), tpc = Number(field(note, "tpc"));
        const tuning = Number(field(note, "tuning") ?? 0);
        const label = `source slot ${slot}, note ${j + 1}`;
        assert.ok(tuning === 0 || tuning === -200, label);
        // The original export folds cents into <alter> but keeps the fingered letter name.
        assert.deepEqual(pitch(source.pitches[j]), [key + tuning / 100, tpc + 7 * tuning / 100], label);
        const repair = slot === 229 && j === 1; // Allemande m. 6, continuation of the first C4.
        if (repair) {
          assert.deepEqual([key, tpc, tuning], [60, 14, 0]);
          assert.deepEqual(source.rhythm.slice(0, 2).map(e => e.ties), [["start"], ["stop"]]);
          assert.deepEqual(pitch(source.pitches[0]), [58, 0]);
        }
        const shift = repair ? -2 : tuning / 100;
        assert.deepEqual(pitch(bar.pitches[j]), [key + shift, tpc + shift], label);
        heads++;
        if (tuning) retuned++;
        if (repair) repaired++;
      }
    }
    assert.deepEqual([heads, retuned, repaired], expected);
  }
});
