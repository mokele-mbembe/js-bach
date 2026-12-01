import assert from "node:assert/strict";
import { test } from "node:test";
import { sliceScore } from "../scripts/score-slice.js";
import { importMusicXml } from "../src/import-mxl.js";
import { toPerformance } from "../src/performance.js";
import type { SourceFeatureReport } from "../src/source-features.js";

const divisions = "<divisions>1</divisions>";
const measurePath = "/score-partwise/part/measure";

function note(notation = ""): string {
  return `<note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration>${notation}</note>`;
}

function scoreXml(measures: string): string {
  return `<score-partwise version="4.0">
    <part-list><score-part id="P1"><part-name>Test</part-name></score-part></part-list>
    <part id="P1">${measures}</part>
  </score-partwise>`;
}

function importWithReport(xml: string) {
  let report: SourceFeatureReport | undefined;
  const score = importMusicXml(xml, { onSourceFeatures: (inventory) => { report = inventory; } });
  assert.ok(report);
  return { score, features: report.features };
}

test("ornament accidentals retain their attachment separately from note-level accidentals", () => {
  const accidental = '<accidental-mark placement="above">sharp</accidental-mark>';
  const trill = "<trill-mark/>";
  const fixture = (notations: string) => scoreXml(`<measure number="1">
    <attributes>${divisions}</attributes>${note(`<notations>${notations}</notations>`)}
  </measure>`);
  const nested = importWithReport(fixture(`<ornaments>${trill}${accidental}</ornaments>`));
  const detached = importWithReport(fixture(`<ornaments>${trill}</ornaments>${accidental}`));
  const trillMark = { kind: "trill-mark", attributes: {}, text: "", source: "ornaments" };
  const mark = { kind: "accidental-mark", attributes: { placement: "above" }, text: "sharp" };
  assert.deepEqual(nested.score.measures[0].events[0].notations, [trillMark, { ...mark, source: "ornaments" }]);
  assert.deepEqual(detached.score.measures[0].events[0].notations, [trillMark, mark]);
  assert.deepEqual(toPerformance(nested.score), toPerformance(detached.score));

  const notationPath = `${measurePath}/note/notations`;
  for (const [result, prefix] of [[nested, `${notationPath}/ornaments`], [detached, notationPath]] as const) {
    for (const suffix of ["accidental-mark", "accidental-mark/@placement"]) {
      const path = `${prefix}/${suffix}`;
      assert.deepEqual(result.features.filter((entry) => entry.path === path), [{
        path, disposition: "retained", count: 1, example: { partId: "P1", measureNumber: "1" },
      }]);
    }
  }
});

test("additional clefs retain their written role and do not replace inherited primary clefs", () => {
  const { score, features } = importWithReport(scoreXml(`
    <measure number="1">
      <attributes>${divisions}<staves>2</staves>
        <clef number="1" additional="no"><sign>G</sign><line>2</line></clef>
        <clef number="1" additional="yes"><sign>F</sign></clef>
        <clef number="2"><sign>F</sign><line>4</line></clef>
      </attributes>${note()}
    </measure>
    <measure number="2">${note()}</measure>`));
  const firstStaff = { staff: 1, sign: "G", line: 2, additional: false };
  const secondStaff = { staff: 2, sign: "F", line: 4 };
  assert.deepEqual(score.measures[0].attributeChanges?.[0].clefs, [
    firstStaff, { staff: 1, sign: "F", additional: true }, secondStaff,
  ]);
  const sliced = sliceScore(score, [1, 2], "clef-fixture");
  assert.deepEqual(sliced.measures[0].attributeChanges, [
    { offsetTicks: 0, staves: 2, clefs: [firstStaff, secondStaff] },
  ]);
  const path = `${measurePath}/attributes/clef/@additional`;
  assert.deepEqual(features.filter((entry) => entry.path === path), [{
    path, disposition: "retained", count: 2, example: { partId: "P1", measureNumber: "1" },
  }]);
});

test("invalid additional clefs name their part and measure", () => {
  const xml = scoreXml(`<measure number="7">
    <attributes>${divisions}<clef additional="maybe"><sign>F</sign></clef></attributes>
    ${note()}
  </measure>`);
  assert.throws(() => importMusicXml(xml), /Part P1, measure 7: .*additional/i);
});
