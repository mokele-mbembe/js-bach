import assert from "node:assert/strict";
import { test } from "node:test";
import { importMusicXml } from "../src/import-mxl.js";
import type { SourceFeatureReport } from "../src/source-features.js";

const partList = `<part-list>
  <part-group type="start" number="1"><group-name>Winds</group-name><group-symbol>bracket</group-symbol></part-group>
  <score-part id="P1"><part-name>Flute</part-name></score-part>
  <score-part id="P2"><part-name>Reeds</part-name>
    <score-instrument id="P2-I1"><instrument-name>Clarinet in B-flat</instrument-name></score-instrument>
    <score-instrument id="P2-I2"><instrument-name>Bass clarinet</instrument-name></score-instrument>
    <midi-instrument id="P2-I1"><midi-channel>2</midi-channel><midi-program>72</midi-program></midi-instrument>
  </score-part>
  <part-group type="stop" number="1"/>
</part-list>`;

function note(duration: number, instrumentId?: string): string {
  return `<note><pitch><step>C</step><octave>4</octave></pitch><duration>${duration}</duration>
    ${instrumentId ? `<instrument id="${instrumentId}"/>` : ""}<voice>1</voice><staff>1</staff></note>`;
}

const first = `<part id="P1">
  <measure number="0" implicit="yes">
    <attributes><divisions>2</divisions><time><beats>2</beats><beat-type>4</beat-type></time></attributes>
    <sound tempo="72"/>
    ${note(2)}
  </measure>
  <measure number="1">
    <barline location="left"><repeat direction="forward"/></barline>
    <direction><sound tempo="81"/></direction>
    <note><rest/><duration>4</duration></note>
    <barline location="right"><fermata>normal</fermata><repeat direction="backward" times="2"/></barline>
  </measure>
</part>`;

const second = `<part id="P2">
  <measure number="0" implicit="yes">
    <attributes><divisions>3</divisions>
      <transpose number="1"><diatonic>-1</diatonic><chromatic>-2</chromatic><octave-change>-1</octave-change></transpose>
    </attributes>
    <direction><sound tempo="72"/></direction>
    ${note(3, "P2-I1")}
  </measure>
  <measure number="1" implicit="no">
    <attributes><transpose><chromatic>-2</chromatic></transpose></attributes>
    ${note(3, "P2-I1")}
    <attributes><transpose><chromatic>-3</chromatic></transpose></attributes>
    ${note(3, "P2-I2")}
    <barline location="right"><fermata>angled</fermata></barline>
  </measure>
</part>`;

function xmlWithParts(firstPart = first, secondPart = second, declarations = partList): string {
  return `<score-partwise version="4.0">${declarations}${firstPart}${secondPart}</score-partwise>`;
}

test("aligned parts share a tick grid and keep source instruments, written events and scoped attributes", () => {
  let report: SourceFeatureReport | undefined;
  const score = importMusicXml(xmlWithParts(), { onSourceFeatures: (inventory) => { report = inventory; } });
  assert.deepEqual(score.parts, [
    { id: "P1", name: "Flute" },
    { id: "P2", name: "Reeds", instruments: [
      { id: "P2-I1", name: "Clarinet in B-flat", midiProgram: 72 }, { id: "P2-I2", name: "Bass clarinet" },
    ] },
  ]);
  assert.equal(score.partId, "P1");
  assert.equal(score.ticksPerQuarter, 6);
  assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 72 }, { tick: 6, beatsPerMinute: 81 }]);
  const [pickup, bar] = score.measures;
  assert.deepEqual([pickup.number, pickup.implicit, pickup.startTick, pickup.durationTicks], ["0", true, 0, 6]);
  assert.deepEqual([bar.number, bar.startTick, bar.durationTicks, bar.repeatStart, bar.repeatEnd], ["1", 6, 12, true, 2]);
  assert.deepEqual(pickup.attributeChanges, [
    { offsetTicks: 0, partId: "P1", meters: [{ groups: [{ beats: [2], beatType: 4 }] }] },
    { offsetTicks: 0, partId: "P2", transposes: [{ staff: 1, diatonic: -1, chromatic: -2, octaveChange: -1 }] },
  ]);
  assert.deepEqual(bar.attributeChanges, [
    { offsetTicks: 0, partId: "P2", transposes: [{ chromatic: -2 }] },
    { offsetTicks: 6, partId: "P2", transposes: [{ chromatic: -3 }] },
  ]);
  assert.deepEqual(bar.events.map((event) => [event.kind, event.partId, event.offsetTicks, event.durationTicks, event.voice, event.staff]), [
    ["rest", "P1", 0, 12, "1", 1], ["note", "P2", 0, 6, "1", 1], ["note", "P2", 6, 6, "1", 1],
  ]);
  assert.deepEqual(bar.events.filter((event) => event.kind === "note").map(({ instrumentId, pitch }) => [instrumentId, pitch]), [
    ["P2-I1", { step: "C", alter: 0, octave: 4 }], ["P2-I2", { step: "C", alter: 0, octave: 4 }],
  ]);
  assert.deepEqual(bar.barlineFermatas?.map(({ partId, offsetTicks, mark }) => [partId, offsetTicks, mark.text]), [
    ["P1", 12, "normal"], ["P2", 12, "angled"],
  ]);

  assert.ok(report);
  const statuses = new Map(report.features.map(({ path, disposition }) => [path, disposition]));
  assert.equal(statuses.get("/score-partwise/part-list/score-part/midi-instrument/midi-program"), "retained");
  assert.equal(statuses.get("/score-partwise/part-list/score-part/midi-instrument/midi-channel"), "deferred");
  assert.equal(statuses.get("/score-partwise/part-list/part-group/group-symbol"), "layout-drop");
  assert.equal(statuses.get("/score-partwise/part/measure/note/instrument/@id"), "retained");
  assert.equal(statuses.get("/score-partwise/part/measure/attributes/transpose/@number"), "retained");
});

test("multipart timing rejects divergent measures, pickups, tempos and partial repeat schedules", () => {
  for (const [changedPart, message] of [
    [second.replace('<measure number="1"', '<measure number="2"'), /Part P2, measure 2: Expected aligned measure number 1/],
    [second.replace(note(3, "P2-I2"), note(4, "P2-I2")), /Part P2, measure 1: Expected aligned duration/],
    [second.replace('implicit="yes"', 'implicit="no"'), /Part P2, measure 0: Parts disagree on the implicit measure flag/],
    [second.replace('implicit="yes"', 'implicit="yes" non-controlling="yes"'), /Part P2, measure 0: Non-controlling/],
    [second.replace('tempo="72"', 'tempo="90"'), /Part P2 declares a tempo at tick 0 that differs from the first part/],
    [second.replace("<fermata>angled</fermata>", '<fermata>angled</fermata><repeat direction="backward"/>'), /Part P2, measure 1: Parts disagree on the repeat schedule/],
  ] as const) {
    assert.throws(() => importMusicXml(xmlWithParts(first, changedPart)), message);
  }
  assert.throws(() => importMusicXml(xmlWithParts(first.replace('<sound tempo="72"/>', '<sound tempo="72"/><sound tempo="90"/>'))),
    /Part P1, measure 0: Conflicting tempos/);

  const exactRepeats = second.replace('<measure number="1" implicit="no">', '<measure number="1" implicit="no"><barline location="left"><repeat direction="forward"/></barline>')
    .replace("<fermata>angled</fermata>", '<fermata>angled</fermata><repeat direction="backward"/>');
  assert.deepEqual(importMusicXml(xmlWithParts(first, exactRepeats)), importMusicXml(xmlWithParts()));
});

test("multipart import rejects undeclared instruments, doubles, fractions and unhandled sound directives", () => {
  for (const [changedPart, message] of [
    [second.replace('id="P2-I1"', 'id="unknown"'), /Part P2, measure 0: Unknown note instrument/],
    [second.replace(note(3, "P2-I1"), note(3)), /Part P2, measure 0: Pitched notes .* require an instrument ID/],
    [second.replace('<instrument id="P2-I1"/>', '<instrument id="P2-I1"/><instrument id="P2-I2"/>'), /Multiple instruments on one note/],
    [second.replace('</transpose>', '<double/></transpose>'), /Part P2, measure 0: Doubled instrument transposition/],
    [second.replace('<chromatic>-2</chromatic>', '<chromatic>-1.5</chromatic>'), /Part P2, measure 0: Invalid chromatic transposition/],
    [second.replace('<sound tempo="72"/>', '<sound tempo="72"><midi-instrument id="P2-I1"><midi-program>5</midi-program></midi-instrument></sound>'), /Part P2, measure 0: Unsupported playback direction/],
    [second.replace('<sound tempo="72"/>', '<sound tempo="72" pizzicato="yes"/>'), /Part P2, measure 0: Unsupported playback direction/],
  ] as const) {
    assert.throws(() => importMusicXml(xmlWithParts(first, changedPart)), message);
  }
  assert.throws(() => importMusicXml(xmlWithParts(first, second.replace('<part id="P2">', '<part id="P1">'))), /Duplicate part ID: P1/);
  assert.throws(() => importMusicXml(xmlWithParts(first, second, partList.replace("<midi-program>72</midi-program>", "<midi-program>129</midi-program>"))),
    /Invalid MIDI program in part P2/);
});
