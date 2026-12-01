import assert from "node:assert/strict";
import { test } from "node:test";
import { sliceScore } from "../scripts/score-slice.js";
import { importMusicXml } from "../src/import-mxl.js";
import { toPerformance } from "../src/performance.js";
import { encodeRhythmTemplates, expandRhythmTemplates } from "../src/rhythm-templates.js";

const pitch = "<pitch><step>C</step><octave>4</octave></pitch>";
const plainNote = `<note>${pitch}<duration>4</duration></note>`;
const divisions = "<divisions>4</divisions>";

function scoreXml(measures: string): string {
  return `<score-partwise version="4.0"><part id="P1">${measures}</part></score-partwise>`;
}

const xml = scoreXml(`
  <measure number="0" implicit="yes">
    <attributes>${divisions}
      <key number="2"><fifths>-2</fifths><mode>minor</mode></key>
      <time><beats>3+2</beats><beat-type>8</beat-type><beats>2</beats><beat-type>4</beat-type></time>
      <staves>2</staves>
      <clef number="2"><sign>F</sign><line>4</line><clef-octave-change>-1</clef-octave-change></clef>
    </attributes>
    <note>${pitch}<duration>4</duration><type>quarter</type><dot/>
      <time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes><normal-type>eighth</normal-type><normal-dot/></time-modification>
      <notations><fermata type="upright">angled</fermata></notations>
    </note>
    <barline location="right"><fermata type="inverted">square</fermata></barline>
  </measure>`);

test("written attributes and marks keep staff scope, tick position and notation independently of sound", () => {
  const score = importMusicXml(xml);
  const [measure] = score.measures;
  const [event] = measure.events;
  assert.equal(measure.implicit, true);
  assert.deepEqual(measure.attributeChanges, [{
    offsetTicks: 0, staves: 2,
    keys: [{ staff: 2, fifths: -2, mode: "minor" }],
    meters: [{ groups: [{ beats: [3, 2], beatType: 8 }, { beats: [2], beatType: 4 }] }],
    clefs: [{ staff: 2, sign: "F", line: 4, octaveChange: -1 }],
  }]);
  assert.deepEqual(event.noteValue, { type: "quarter", dots: 1 });
  assert.deepEqual(event.timeModification, { actualNotes: 3, normalNotes: 2, normalType: "eighth", normalDots: 1 });
  assert.deepEqual(event.notations, [{ kind: "fermata", attributes: { type: "upright" }, text: "angled" }]);
  assert.deepEqual(measure.barlineFermatas, [{
    location: "right", offsetTicks: 4, mark: { kind: "fermata", attributes: { type: "inverted" }, text: "square" },
  }]);
});

const changes = [
  ["pickup", 'implicit="yes"', 'implicit="no"'],
  ["staff count", "<staves>2", "<staves>3"],
  ["key", "<fifths>-2", "<fifths>-3"],
  ["mode", "<mode>minor", "<mode>major"],
  ["meter beat grouping", "<beats>3+2", "<beats>2+3"],
  ["meter denominator", "<beat-type>8", "<beat-type>16"],
  ["clef sign", "<sign>F", "<sign>G"],
  ["clef line", "<line>4", "<line>3"],
  ["clef octave change", "<clef-octave-change>-1", "<clef-octave-change>1"],
  ["note type", "<type>quarter", "<type>eighth"],
  ["note dots", "<dot/>", "<dot/><dot/>"],
  ["tuplet actual notes", "<actual-notes>3", "<actual-notes>5"],
  ["tuplet normal notes", "<normal-notes>2", "<normal-notes>4"],
  ["tuplet normal type", "<normal-type>eighth", "<normal-type>16th"],
  ["tuplet normal dots", "<normal-dot/>", "<normal-dot/><normal-dot/>"],
  ["note fermata", ">angled</fermata>", ">normal</fermata>"],
  ["barline fermata", ">square</fermata>", ">normal</fermata>"],
] as const;
for (const [name, before, after] of changes) {
  test(`changing only ${name} changes written IR without changing performance`, () => {
    const original = importMusicXml(xml);
    const changed = importMusicXml(xml.replace(before, after));
    assert.notDeepEqual(changed, original);
    assert.deepEqual(toPerformance(changed), toPerformance(original));
    assert.deepEqual(expandRhythmTemplates(encodeRhythmTemplates(changed)), changed);
  });
}

test("a chord marker distinguishes the same simultaneous pitches reached with a cursor backup", () => {
  const start = `<attributes>${divisions}</attributes>${plainNote}`;
  const chord = importMusicXml(scoreXml(`<measure number="1">${start}<note><chord/>${pitch}<duration>4</duration></note></measure>`));
  const simultaneous = importMusicXml(scoreXml(`<measure number="1">${start}<backup><duration>4</duration></backup>${plainNote}</measure>`));
  assert.notDeepEqual(chord, simultaneous);
  assert.deepEqual(toPerformance(chord), toPerformance(simultaneous));
});

test("attribute changes follow written ticks and sliced movements inherit the active settings", () => {
  const score = importMusicXml(scoreXml(`
    <measure number="1">
      <attributes>${divisions}<key number="2"><fifths>2</fifths></key><clef><sign>G</sign><line>2</line></clef></attributes>
      ${plainNote}
      <attributes><key><fifths>-1</fifths></key><clef number="1"><sign>F</sign><line>4</line></clef></attributes>
      ${plainNote}
      <backup><duration>8</duration></backup>
      <attributes><time number="2"><beats>3</beats><beat-type>4</beat-type></time></attributes>
      ${plainNote}
      <barline><fermata/></barline>
    </measure>
    <measure number="2">
      <attributes><key number="2"><fifths>0</fifths></key></attributes>
      ${plainNote}
    </measure>`));
  assert.deepEqual(score.measures[0].attributeChanges?.map(({ offsetTicks }) => offsetTicks), [0, 0, 4]);
  assert.equal(score.measures[0].barlineFermatas?.[0].offsetTicks, 8);
  const sliced = sliceScore(score, [1, 2], "fixture");
  assert.equal(sliced.measures[0].startTick, 0);
  assert.deepEqual(sliced.measures[0].attributeChanges, [
    {
      offsetTicks: 0, keys: [{ fifths: -1 }], meters: [{ staff: 2, groups: [{ beats: [3], beatType: 4 }] }],
      clefs: [{ staff: 1, sign: "F", line: 4 }],
    },
    { offsetTicks: 0, keys: [{ staff: 2, fifths: 0 }] },
  ]);
  assert.equal(score.measures[1].attributeChanges?.length, 1);
});

test("global opening declarations remove inherited key and meter scopes", () => {
  const score = importMusicXml(scoreXml(`
    <measure number="1">
      <attributes>${divisions}
        <key><fifths>0</fifths></key><key number="2"><fifths>2</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <time number="2"><beats>3</beats><beat-type>4</beat-type></time>
        <staves>2</staves>
      </attributes>${plainNote}
    </measure>
    <measure number="2">
      <attributes>
        <key><fifths>-1</fifths></key><time><beats>2</beats><beat-type>4</beat-type></time>
        <staves>2</staves>
      </attributes>${plainNote}
    </measure>`));
  const sliced = sliceScore(score, [1, 2], "global");
  assert.deepEqual(sliced.measures[0].attributeChanges, score.measures[1].attributeChanges);
});

test("a staff-one opening key replaces the global default in an implicit one-staff score", () => {
  const score = importMusicXml(scoreXml(`
    <measure number="1">
      <attributes>${divisions}<key><fifths>0</fifths></key></attributes>${plainNote}
    </measure>
    <measure number="2">
      <attributes><key number="1"><fifths>-1</fifths></key></attributes>${plainNote}
    </measure>`));
  const sliced = sliceScore(score, [1, 2], "one staff");
  assert.deepEqual(sliced.measures[0].attributeChanges, score.measures[1].attributeChanges);
});

test("scoped opening settings remove shadows and retain defaults for other staves", () => {
  const score = importMusicXml(scoreXml(`
    <measure number="1">
      <attributes>${divisions}
        <key><fifths>0</fifths></key><key number="2"><fifths>2</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <time number="2"><beats>3</beats><beat-type>4</beat-type></time>
        <staves>2</staves>
        <clef number="1"><sign>G</sign><line>2</line></clef>
        <clef number="2"><sign>F</sign><line>4</line></clef>
      </attributes>${plainNote}
    </measure>
    <measure number="2">
      <attributes>
        <key number="2"><fifths>-1</fifths></key>
        <time number="2"><beats>6</beats><beat-type>8</beat-type></time>
        <clef><sign>C</sign><line>3</line></clef>
        <clef number="2" additional="yes"><sign>G</sign></clef>
      </attributes>${plainNote}
      <attributes><clef number="2"><sign>G</sign><line>2</line></clef></attributes>
      ${plainNote}
    </measure>`));
  const sliced = sliceScore(score, [1, 2], "scoped");
  assert.deepEqual(sliced.measures[0].attributeChanges, [
    {
      offsetTicks: 0, staves: 2, keys: [{ fifths: 0 }], meters: [{ groups: [{ beats: [4], beatType: 4 }] }],
      clefs: [{ staff: 2, sign: "F", line: 4 }],
    },
    ...score.measures[1].attributeChanges!,
  ]);
});

test("fully scoped opening signatures keep a global fallback for a later staff", () => {
  const score = importMusicXml(scoreXml(`
    <measure number="1">
      <attributes>${divisions}
        <key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves>
      </attributes>${plainNote}
    </measure>
    <measure number="2">
      <attributes>
        <key number="1"><fifths>1</fifths></key><key number="2"><fifths>-1</fifths></key>
        <time number="1"><beats>3</beats><beat-type>4</beat-type></time>
        <time number="2"><beats>6</beats><beat-type>8</beat-type></time>
      </attributes>${plainNote}
    </measure>
    <measure number="3"><attributes><staves>3</staves></attributes>${plainNote}</measure>`));
  const short = sliceScore(score, [1, 2], "two staves");
  const long = sliceScore(score, [1, 3], "three staves");
  assert.deepEqual(short.measures[0].attributeChanges, [
    { offsetTicks: 0, staves: 2 },
    ...score.measures[1].attributeChanges!,
  ]);
  assert.deepEqual(long.measures[0].attributeChanges, [
    { offsetTicks: 0, staves: 2, keys: [{ fifths: 0 }], meters: [{ groups: [{ beats: [4], beatType: 4 }] }] },
    ...score.measures[1].attributeChanges!,
  ]);
});

test("invalid written declarations identify the part and measure", () => {
  for (const invalid of [
    xml.replace("<beats>3+2", "<beats>3++2"),
    xml.replace("<fifths>-2", "<fifths>one"),
    xml.replace("<actual-notes>3", "<actual-notes>0"),
  ]) {
    assert.throws(() => importMusicXml(invalid), /Part P1, measure 0: Invalid/);
  }
});
