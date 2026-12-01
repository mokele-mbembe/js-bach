import assert from "node:assert/strict";
import { test } from "node:test";
import { importMusicXml } from "../src/import-mxl.js";
import { toPerformance } from "../src/performance.js";
import { performanceTimeline, soloMusicalVoice } from "../src/playback-asset.js";
import type { ScoreIR, ScoreStaffRole } from "../src/score-ir.js";
import { performanceForMovement } from "../src/score-voices.js";

const xml = `<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Organ</part-name></score-part></part-list>
  <part id="P1"><measure number="1"><attributes><divisions>1</divisions><staves>3</staves></attributes>
    <note><pitch><step>C</step><octave>5</octave></pitch><duration>1</duration><voice>1</voice><staff>1</staff></note>
    <backup><duration>1</duration></backup>
    <note><pitch><step>G</step><octave>4</octave></pitch><duration>1</duration><voice>2</voice><staff>1</staff></note>
    <backup><duration>1</duration></backup>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><staff>2</staff></note>
    <backup><duration>1</duration></backup>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><tie type="start"/><voice>1</voice><staff>3</staff></note>
  </measure><measure number="2">
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><tie type="stop"/><voice>1</voice><staff>3</staff></note>
  </measure></part></score-partwise>`;
const staffRoles: ScoreStaffRole[] = [
  { partId: "P1", staff: 1, role: "manual" }, { partId: "P1", staff: 2, role: "manual" }, { partId: "P1", staff: 3, role: "pedal" },
];

test("audited organ staves distinguish coincident raw voice IDs and expose independent manual and pedal solos", () => {
  const score = importMusicXml(xml);
  const plain = toPerformance(score);
  assert.equal(plain.voices, undefined);
  assert.ok(plain.notes.every(({ partId, staff, voiceId }) => partId === undefined && staff === undefined && voiceId === undefined));

  const performance = toPerformance({ ...score, staffRoles });
  assert.deepEqual(performance.voices, [
    { id: "P1:1:1", name: "Manual 1 · voice 1", partId: "P1", staff: 1, role: "manual", scoreVoice: "1" },
    { id: "P1:1:2", name: "Manual 1 · voice 2", partId: "P1", staff: 1, role: "manual", scoreVoice: "2" },
    { id: "P1:2:1", name: "Manual 2 · voice 1", partId: "P1", staff: 2, role: "manual", scoreVoice: "1" },
    { id: "P1:3:1", name: "Pedal 3 · voice 1", partId: "P1", staff: 3, role: "pedal", scoreVoice: "1" },
  ]);
  assert.deepEqual(performanceTimeline(performance).notes.map(({ partId, staff, scoreVoice, voiceId }) =>
    [partId, staff, scoreVoice, voiceId]), [
    ["P1", 1, "1", "P1:1:1"], ["P1", 1, "2", "P1:1:2"], ["P1", 2, "1", "P1:2:1"], ["P1", 3, "1", "P1:3:1"],
  ]);
  assert.deepEqual(performance.notes.map(({ partId, staff, voiceId, ...note }) => note), plain.notes);

  const pedal = soloMusicalVoice(performance, "P1:3:1");
  const manual = soloMusicalVoice(performance, "P1:2:1");
  assert.deepEqual(pedal.notes.map(({ midiPitch, startSeconds, endSeconds }) => [midiPitch, startSeconds, endSeconds]), [[60, 0, 1]]);
  assert.deepEqual(manual.notes.map(({ midiPitch, startSeconds, endSeconds }) => [midiPitch, startSeconds, endSeconds]), [[60, 0, 0.5]]);
});

test("staff-role scores reject missing staves, unknown parts and conflicting channel declarations", () => {
  const score = importMusicXml(xml);
  const compile = (roles: ScoreIR["staffRoles"]) => toPerformance({ ...score, staffRoles: roles });
  assert.throws(() => compile([]), /Empty score staff roles/);
  assert.throws(() => compile([{ ...staffRoles[2], staff: 4 }]), /staff 4/);
  assert.throws(() => compile([{ ...staffRoles[2], partId: "P2" }]), /part P2/);
  assert.throws(() => compile([...staffRoles, staffRoles[2]]), /Duplicate score staff role/);
  assert.throws(() => performanceForMovement({ ...score, staffRoles }, { id: "organ", voices: [{ name: "Manual", ids: ["1"] }] }),
    /manual voice mappings on a staff-role score/);
});

test("identical unison ties in a manual and pedal with the same raw voice stay independent", () => {
  const score = importMusicXml(xml);
  const [opening, closing] = score.measures;
  const manual = opening.events[2];
  const pedalStop = closing.events[0];
  assert.equal(manual.kind, "note");
  assert.equal(pedalStop.kind, "note");
  opening.events[2] = { ...manual, tieStart: true };
  closing.events.unshift({ ...pedalStop, staff: 2 });
  const performance = toPerformance({ ...score, staffRoles });
  assert.deepEqual(performance.notes.filter(({ midiPitch }) => midiPitch === 60)
    .map(({ voice, voiceId, startSeconds, endSeconds }) => [voice, voiceId, startSeconds, endSeconds]), [
    ["1", "P1:2:1", 0, 1], ["1", "P1:3:1", 0, 1],
  ]);
});
