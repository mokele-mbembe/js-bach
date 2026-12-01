import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { importMusicXml } from "../src/import-mxl.js";
import { toPerformance } from "../src/performance.js";
import type { ScoreIR } from "../src/score-ir.js";
import { expandWrittenRepeats } from "../src/score-repeats.js";
import type { SourceFeatureReport } from "../src/source-features.js";
import { sliceScore } from "../scripts/score-slice.js";

const divisions = "<divisions>4</divisions>";
const pitch = (step: string) => `<pitch><step>${step}</step><octave>4</octave></pitch>`;
const note = (step: string, duration: number, other = "") =>
  `<note>${pitch(step)}<duration>${duration}</duration>${other}</note>`;
const grace = (step: string, attributes = "", chord = false) =>
  `<note><grace${attributes ? ` ${attributes}` : ""}/>${chord ? "<chord/>" : ""}${pitch(step)}<type>eighth</type></note>`;

function xml(parts: (string | string[])[]): string {
  const declarations = parts.map((_, index) =>
    `<score-part id="P${index + 1}"><part-name>Part ${index + 1}</part-name></score-part>`).join("");
  const written = parts.map((part, index) => {
    const measures = (Array.isArray(part) ? part : [part]).map((body, index) =>
      `<measure number="${index + 1}">${body}</measure>`).join("");
    return `<part id="P${index + 1}">${measures}</part>`;
  }).join("");
  return `<score-partwise version="4.0"><part-list>${declarations}</part-list>${written}</score-partwise>`;
}

function roundTrip(score: ScoreIR): void {
  const encoded = encodeScoreIR(score);
  const decoded = decodeScoreIR(encoded);
  assert.deepEqual(decoded, score);
  assert.deepEqual(encodeScoreIR(decoded), encoded);
}

test("written lyrics retain separate ordered stanzas, German UTF-8 text, elision and melisma", () => {
  const first = `<lyric number="1" name="Strophe">
    <syllabic>begin</syllabic><text>Jä</text><text>ger</text><elision>‿</elision>
    <syllabic>single</syllabic><text> grüßt </text><extend type="start"/><end-line/>
  </lyric><lyric number="2" name="Refrain"><text>schöne Füße</text></lyric>`;
  const stop = `<lyric number="1"><extend type="stop"/><end-paragraph/></lyric>`;
  const score = importMusicXml(xml([`<attributes>${divisions}</attributes>${note("C", 4, first)}${note("D", 4, stop)}`]));
  const [c, d] = score.measures[0].events;
  assert.deepEqual(c.lyrics, [{
    number: "1", name: "Strophe",
    elements: [{ kind: "syllabic", text: "begin" }, { kind: "text", text: "Jä" }, { kind: "text", text: "ger" },
      { kind: "elision", text: "‿" }, { kind: "syllabic", text: "single" }, { kind: "text", text: " grüßt " },
      { kind: "extend", type: "start" }, { kind: "end-line" }],
  }, { number: "2", name: "Refrain", elements: [{ kind: "text", text: "schöne Füße" }] }]);
  assert.deepEqual(d.lyrics, [{ number: "1", elements: [{ kind: "extend", type: "stop" }, { kind: "end-paragraph" }] }]);
  roundTrip(score);
});

test("figures under a held bass note keep a common anchor and advance their own tick spans", () => {
  const figures = `<figured-bass parentheses="no">
    <figure><prefix>flat</prefix><figure-number>6</figure-number><extend type="start"/></figure>
    <figure><figure-number>4</figure-number><suffix>cross</suffix></figure>
    <duration>2</duration>
  </figured-bass><figured-bass>
    <figure><figure-number>5</figure-number><extend type="stop"/></figure><duration>2</duration>
  </figured-bass>`;
  const otherPart = `<attributes>${divisions}</attributes>${note("A", 8)}`;
  const lead = `<attributes>${divisions}</attributes><note><rest/><duration>4</duration></note>`;
  const bass = `${grace("D")}${note("C", 4)}`;
  const score = importMusicXml(xml([otherPart, lead + figures + bass]));
  const measure = score.measures[0];
  assert.deepEqual(measure.figuredBass, [{
    partId: "P2", anchorEvent: 3, offsetTicks: 4, durationTicks: 2, parentheses: false,
    figures: [{ prefix: "flat", number: "6", extend: { type: "start" } }, { number: "4", suffix: "cross" }],
  }, { partId: "P2", anchorEvent: 3, offsetTicks: 6, durationTicks: 2, figures: [{ number: "5", extend: { type: "stop" } }] }]);
  assert.equal(measure.durationTicks, 8);
  assert.equal(measure.events[3].offsetTicks, 4);
  assert.deepEqual(toPerformance(score), toPerformance(importMusicXml(xml([otherPart, lead + bass]))),
    "Figured bass leaves the written bass and harmony unchanged");
  roundTrip(score);
});

test("figures attached to a written rest stay at that rest and add no sound", () => {
  const figure = "<figured-bass><figure><extend type=\"stop\"/></figure></figured-bass>";
  const score = importMusicXml(xml([`<attributes>${divisions}</attributes>${figure}<note><rest/><duration>4</duration></note>${note("D", 4)}`]));
  assert.deepEqual(score.measures[0].figuredBass, [{ anchorEvent: 0, offsetTicks: 0, figures: [{ extend: { type: "stop" } }] }]);
  assert.equal(score.measures[0].events[0].kind, "rest");
  assert.equal(toPerformance(score).notes.length, 1);
  roundTrip(score);
});

test("fractional figured bass durations must map exactly to the written integer tick grid", () => {
  const figure = (duration: string) =>
    `<figured-bass><figure><figure-number>6</figure-number></figure><duration>${duration}</duration></figured-bass>`;
  const attributes = `<attributes>${divisions}</attributes>`;
  const nextMeasure = `<attributes><divisions>8</divisions></attributes>${note("D", 8)}`;
  const scoreWithFigures = (first: string, second: string) =>
    xml([[attributes + figure(first) + figure(second) + note("C", 4), nextMeasure]]);
  const score = importMusicXml(scoreWithFigures("+1.50", ".5"));
  assert.equal(score.ticksPerQuarter, 8);
  assert.deepEqual(score.measures[0].figuredBass, [
    { anchorEvent: 0, offsetTicks: 0, durationTicks: 3, figures: [{ number: "6" }] },
    { anchorEvent: 0, offsetTicks: 3, durationTicks: 1, figures: [{ number: "6" }] },
  ]);
  roundTrip(score);
  for (const invalid of [".25", "1.50000000000000001"]) {
    assert.throws(() => importMusicXml(scoreWithFigures(invalid, ".5")), /off the integer tick grid/);
  }
});

test("grace chords retain their written grouping and principal note without stealing playback ticks", () => {
  const otherPart = `<attributes>${divisions}</attributes>${note("A", 8)}`;
  const lead = `<attributes>${divisions}</attributes>${note("C", 4)}`;
  const group = grace("D", 'slash="yes" steal-time-following="25"') + grace("F", "", true) + grace("E");
  const principal = note("G", 4);
  const score = importMusicXml(xml([otherPart, lead + group + principal]));
  const measure = score.measures[0];
  assert.deepEqual(measure.graceGroups, [{ eventIndices: [2, 3, 4], anchorEvent: 5 }]);
  assert.deepEqual(measure.events.slice(2, 5).map((event) => event.kind === "note" &&
    [event.offsetTicks, event.durationTicks, event.chord, event.grace?.attributes]), [
    [4, 0, undefined, { slash: "yes", "steal-time-following": "25" }], [4, 0, true, {}], [4, 0, undefined, {}],
  ]);
  assert.deepEqual(toPerformance(score), toPerformance(importMusicXml(xml([otherPart, lead + principal]))));
  roundTrip(score);
});

test("a trailing grace chord can explicitly anchor to its preceding note", () => {
  const score = importMusicXml(xml([`<attributes>${divisions}</attributes>${note("C", 4)}` +
    grace("D", 'steal-time-previous="20"') + grace("F", "", true) + note("G", 4)]));
  assert.deepEqual(score.measures[0].graceGroups, [{ eventIndices: [1, 2], anchorEvent: 0 }]);
  roundTrip(score);
});

test("consecutive grace chords at the same tick keep their separate borrow directions", () => {
  const first = `<attributes>${divisions}</attributes>${note("C", 4)}`;
  const afterPrevious = grace("D", 'steal-time-previous="20"') + grace("F", "", true);
  const beforeNext = grace("E", 'steal-time-following="20"') + grace("B", "", true);
  const last = note("G", 4);
  const score = importMusicXml(xml([[first, afterPrevious + beforeNext + last]]));
  assert.deepEqual(score.measures[1].graceGroups, [
    { eventIndices: [0, 1], anchorEvent: 0, anchorMeasureOffset: -1 },
    { eventIndices: [2, 3], anchorEvent: 4 },
  ]);
  assert.deepEqual(score.measures[1].events.slice(0, 4).map(({ offsetTicks }) => offsetTicks), [0, 0, 0, 0]);
  assert.deepEqual(toPerformance(score), toPerformance(importMusicXml(xml([[first, last]]))));
  roundTrip(score);

  const sameMeasure = importMusicXml(xml([first + beforeNext + afterPrevious + last]));
  assert.deepEqual(sameMeasure.measures[0].graceGroups, [
    { eventIndices: [1, 2], anchorEvent: 5 }, { eventIndices: [3, 4], anchorEvent: 0 },
  ]);
  roundTrip(sameMeasure);
});

test("barline grace chords link across the boundary with the target measure's multipart indices", () => {
  const attrs = `<attributes>${divisions}<staves>2</staves></attributes>`;
  const direction = "<direction><direction-type><words>Gruppe</words></direction-type></direction>";
  const crossStaffChord = grace("F", "", true).replace("</note>", "<staff>2</staff></note>");
  const leading = grace("D", 'slash="yes" steal-time-previous="20"') + direction + crossStaffChord;
  const score = importMusicXml(xml([[attrs + note("A", 2) + note("B", 2), note("C", 4)], [attrs + note("C", 4), leading + note("G", 4)]]));
  assert.deepEqual(score.measures[1].graceGroups, [{ eventIndices: [1, 2], anchorEvent: 2, anchorMeasureOffset: -1 }]);
  assert.deepEqual(score.measures[1].events.slice(1, 3).map(({ staff }) => staff), [1, 2]);
  roundTrip(score);
});

test("repeat jumps detach skipped grace anchors only from copies and slices cannot orphan a group", () => {
  const attrs = `<attributes>${divisions}</attributes>`;
  const forward = '<barline location="left"><repeat direction="forward"/></barline>';
  const backward = '<barline location="right"><repeat direction="backward"/></barline>';
  const afterPrevious = grace("D", 'steal-time-previous="20"') + grace("F", "", true);
  const beforeNext = grace("G", 'steal-time-following="20"') + grace("B", "", true);
  const score = importMusicXml(xml([[attrs + note("C", 4), forward + afterPrevious + note("E", 4) + beforeNext + backward, note("A", 4)]]));
  const both = [{ eventIndices: [0, 1], anchorEvent: 0, anchorMeasureOffset: -1 }, { eventIndices: [3, 4], anchorEvent: 0, anchorMeasureOffset: 1 }];
  assert.deepEqual(score.measures[1].graceGroups, both);
  roundTrip(score);
  const performed = expandWrittenRepeats(score);
  assert.deepEqual(performed.measures.map(({ graceGroups }) => graceGroups), [undefined, both.slice(0, 1), both.slice(1), undefined]);
  assert.deepEqual(score.measures[1].graceGroups, both);
  assert.deepEqual(sliceScore(score, [0, 3], "full").measures[1].graceGroups, both);
  assert.throws(() => sliceScore(score, [0, 2], "leading slice"), /omits a grace group anchor in measure 2/);
  assert.throws(() => sliceScore(score, [1, 3], "trailing slice"), /omits a grace group anchor in measure 2/);
});

test("free meters and same-position fermatas keep independent part scopes and written timing", () => {
  const free = `<attributes>${divisions}<time number="1"><senza-misura>Frei</senza-misura></time></attributes>`;
  const fermata = '<notations><fermata type="upright">angled</fermata></notations>';
  const pause = '<barline location="right"><fermata type="inverted">square</fermata></barline>';
  const score = importMusicXml(xml([free + note("C", 5, fermata) + pause, free + note("E", 5, fermata) + pause]));
  const measure = score.measures[0];
  assert.deepEqual(measure.attributeChanges, ["P1", "P2"].map((partId) => ({
    offsetTicks: 0, partId, meters: [{ staff: 1, groups: [], senzaMisura: "Frei" }],
  })));
  assert.deepEqual(measure.events.map(({ partId, offsetTicks, notations }) => [partId, offsetTicks, notations]),
    ["P1", "P2"].map((partId) => [partId, 0, [{ kind: "fermata", attributes: { type: "upright" }, text: "angled" }]]));
  assert.deepEqual(measure.barlineFermatas, ["P1", "P2"].map((partId) => ({
    partId, location: "right", offsetTicks: 5, mark: { kind: "fermata", attributes: { type: "inverted" }, text: "square" },
  })));
  const plain = `<attributes>${divisions}<time><beats>2</beats><beat-type>4</beat-type></time></attributes>`;
  assert.deepEqual(toPerformance(score), toPerformance(importMusicXml(xml([plain + note("C", 5), plain + note("E", 5)]))));
  roundTrip(score);
});

test("new source features report evidence without accepting unreviewed sibling paths", () => {
  const first = `<attributes>${divisions}<time><senza-misura/></time></attributes>
    <figured-bass><figure><figure-number>6</figure-number><vendor-figure/></figure></figured-bass>`;
  const lyrics = '<lyric number="2"><text>schön</text><vendor-lyric/></lyric>';
  let inventory: SourceFeatureReport | undefined;
  importMusicXml(xml([first + note("D", 4, lyrics)]), { onSourceFeatures: (report) => { inventory = report; } });
  assert.ok(inventory);
  const prefix = "/score-partwise/part/measure/";
  const byPath = new Map(inventory.features.map(({ path, disposition }) => [path, disposition]));
  for (const path of ["attributes/time/senza-misura", "figured-bass/figure/figure-number", "note/lyric/text"]) {
    assert.equal(byPath.get(prefix + path), "retained", path);
  }
  for (const path of ["figured-bass/figure/vendor-figure", "note/lyric/vendor-lyric"]) {
    assert.equal(byPath.get(prefix + path), "unreviewed", path);
  }
});

test("invalid figured bass, grace chord and meter combinations are rejected in score context", () => {
  const attrs = `<attributes>${divisions}</attributes>`;
  const figure = "<figured-bass><figure><figure-number>6</figure-number></figure></figured-bass>";
  assert.throws(() => importMusicXml(xml([attrs + note("C", 4) + figure])), /Part P1, measure 1: Figured bass has no following/);
  assert.throws(() => importMusicXml(xml([attrs + figure + figure + note("C", 4)])), /Expected a duration before the next figured bass/);
  const fullFigure = figure.replace("</figured-bass>", "<duration>4</duration></figured-bass>");
  assert.throws(() => importMusicXml(xml([attrs + fullFigure + figure + note("C", 4)])), /Figured bass change starts outside its anchored note/);
  assert.throws(() => importMusicXml(xml([attrs + grace("C", "", true) + note("D", 4)])), /Chord tone has no preceding/);
  assert.throws(() => importMusicXml(xml([attrs + note("D", 4) + grace("C", 'steal-time-following="50"') + grace("F", "", true)])),
    /Grace chord group has no principal note/);
  assert.throws(() => importMusicXml(xml([`<attributes>${divisions}<time>
    <beats>3</beats><beat-type>4</beat-type><senza-misura/></time></attributes>` + note("C", 4)])), /senza-misura with no beat groups/);
});
