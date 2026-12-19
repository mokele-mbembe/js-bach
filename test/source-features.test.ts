import assert from "node:assert/strict";
import { test } from "node:test";
import { DOMParser } from "@xmldom/xmldom";
import { movements, readCorpusFile } from "../scripts/corpus.js";
import { encodeScoreIR } from "../src/compact-score.js";
import { importMusicXml, importMxl } from "../src/import-mxl.js";
import { createSourceFeatureInventory, type SourceFeatureDisposition, type SourceFeatureReport } from "../src/source-features.js";

test("placing a clef after a barline changes its engraving only", () => {
  const xml = (clef: string) => `<score-partwise version="4.0"><part id="P1"><measure number="1">
    <attributes><divisions>1</divisions><clef${clef}><sign>G</sign><line>2</line></clef></attributes>
    <note><pitch><step>G</step><octave>4</octave></pitch><duration>1</duration><type>quarter</type></note>
  </measure></part></score-partwise>`;
  const score = importMusicXml(xml(' after-barline="yes" vendor-scope="x"'), {
    onSourceFeatures: ({ features }) => {
      const disposition = (suffix: string) => features.find(({ path }) => path.endsWith(suffix))?.disposition;
      assert.equal(disposition("/clef/@after-barline"), "layout-drop");
      assert.equal(disposition("/clef/@vendor-scope"), "unreviewed");
    },
  });
  assert.deepEqual(score, importMusicXml(xml("")));
});

test("note type size is engraving only and leaves actual cue notes unsupported", () => {
  const xml = (size: string, cue = "") => `<score-partwise version="4.0"><part id="P1"><measure number="1">
    <attributes><divisions>1</divisions></attributes>
    <note>${cue}<pitch><step>G</step><octave>4</octave></pitch><duration>1</duration><type${size}>quarter</type></note>
  </measure></part></score-partwise>`;
  const score = importMusicXml(xml(' size="cue" vendor-size="x"'), {
    onSourceFeatures: ({ features }) => {
      const disposition = (suffix: string) => features.find(({ path }) => path.endsWith(suffix))?.disposition;
      assert.equal(disposition("/note/type/@size"), "layout-drop");
      assert.equal(disposition("/note/type/@vendor-size"), "unreviewed");
    },
  });
  assert.deepEqual(encodeScoreIR(score), encodeScoreIR(importMusicXml(xml(""))));
  assert.throws(() => importMusicXml(xml(' size="cue"', "<cue/>")), /Cue and explicitly retimed notes are unsupported/);
});

test("a printed dotted metronome mark does not override explicit sound tempo", () => {
  const fixture = (mark: string) => `<score-partwise version="4.0"><part id="P1"><measure number="1">
    <attributes><divisions>1</divisions></attributes>
    <direction><direction-type><metronome><beat-unit>quarter</beat-unit>${mark}<per-minute>60</per-minute>
    </metronome></direction-type><sound tempo="90"/></direction>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration></note>
  </measure></part></score-partwise>`;
  const score = importMusicXml(fixture("<beat-unit-dot/><vendor-mark/>"), {
    onSourceFeatures: ({ features }) => {
      const disposition = (tag: string) => features.find(({ path }) => path.endsWith(`/metronome/${tag}`))?.disposition;
      assert.equal(disposition("beat-unit-dot"), "deferred");
      assert.equal(disposition("vendor-mark"), "unreviewed");
    },
  });
  assert.deepEqual(score, importMusicXml(fixture("")));
  assert.equal(score.tempoChanges[0]?.beatsPerMinute, 90);
});

test("static sound dynamics and explicit fingering leave playback and compact IR unchanged", () => {
  const fixture = (directions: string, technical = "") => `<score-partwise version="4.0"><part id="P1"><measure number="1">
    <attributes><divisions>1</divisions></attributes>
    ${directions}
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration>${technical}</note>
  </measure></part></score-partwise>`;
  let report: SourceFeatureReport | undefined;
  const score = importMusicXml(fixture(
    '<sound dynamics="106.67"/><direction><sound dynamics="0"/></direction>',
    '<notations><technical><fingering placement="below" alternate="yes">3</fingering></technical></notations>',
  ), { onSourceFeatures: (inventory) => { report = inventory; } });
  assert.deepEqual(encodeScoreIR(score), encodeScoreIR(importMusicXml(fixture(""))));
  assert.ok(report);
  const fields = new Map(report.features.map(({ path, disposition }) => [path, disposition]));
  const measure = "/score-partwise/part/measure";
  for (const path of ["sound", "sound/@dynamics", "direction/sound/@dynamics",
    "note/notations/technical", "note/notations/technical/fingering", "note/notations/technical/fingering/@alternate"]) {
    assert.equal(fields.get(`${measure}/${path}`), "deferred", path);
  }
  assert.ok([...fields.values()].every((disposition) => disposition !== "unreviewed"));
  for (const invalid of [
    '<sound dynamics="80" tempo="96"/>', '<sound dynamics="80" dacapo="yes"/>',
    '<sound dynamics="80" pan="5"/>', '<sound dynamics="80" time-only="2"/>',
    '<sound dynamics="80"><offset>1</offset></sound>',
    '<direction><offset>1</offset><sound dynamics="80"/></direction>',
  ]) {
    assert.throws(() => importMusicXml(fixture(invalid)), /Unsupported playback direction/);
  }
  for (const invalid of ["-1", "Infinity", "1e2", ""]) {
    assert.throws(() => importMusicXml(fixture(`<sound dynamics="${invalid}"/>`)), /Invalid sound dynamics/);
  }
  importMusicXml(fixture("", '<notations><technical><fingering vendor-scope="x">3</fingering></technical></notations>'),
    { onSourceFeatures: (inventory) => assert.equal(inventory.features.find(({ path }) => path.endsWith("/@vendor-scope"))?.disposition, "unreviewed") });
});

test("source feature evidence applies to individual fields and counts unread occurrences", () => {
  const root = new DOMParser().parseFromString(`
    <score-partwise version="4.0">
      <part id="P1"><measure number="17">
        <note dynamics="80" default-x="1" attack="2" print-object="no" vendor-attr="x">
          <pitch><step>C</step><vendor-data/></pitch>
        </note>
        <note dynamics="70" default-x="2"/>
        <print new-system="yes"><vendor-layout/></print>
      </measure></part>
    </score-partwise>`, "application/xml").documentElement;
  assert.ok(root);
  const inventory = createSourceFeatureInventory(root);
  const [first] = Array.from(root.getElementsByTagName("note"));
  inventory.retain(root, ["version"]);
  inventory.retain(first, ["dynamics"]);
  const { features } = inventory.report();
  const measure = "/score-partwise/part/measure";
  const note = `${measure}/note`;
  const entries = (path: string) => features.filter((feature) => feature.path === path);
  const expected = (path: string) => entries(path).map(({ disposition, count }) => ({ disposition, count }));

  assert.deepEqual(expected("/score-partwise/@version"), [{ disposition: "retained", count: 1 }]);
  assert.deepEqual(expected(note), [{ disposition: "retained", count: 1 }, { disposition: "unreviewed", count: 1 }]);
  assert.deepEqual(expected(`${note}/@dynamics`), [{ disposition: "deferred", count: 1 }, { disposition: "retained", count: 1 }]);
  assert.deepEqual(expected(`${note}/@default-x`), [{ disposition: "layout-drop", count: 2 }]);
  assert.deepEqual(expected(`${measure}/print/@new-system`), [{ disposition: "layout-drop", count: 1 }]);
  assert.deepEqual(expected(`${note}/@attack`), [{ disposition: "deferred", count: 1 }]);
  assert.deepEqual(expected(`${note}/@print-object`), [{ disposition: "deferred", count: 1 }]);
  assert.deepEqual(expected(`${note}/@vendor-attr`), [{ disposition: "unreviewed", count: 1 }]);
  assert.deepEqual(expected(`${note}/pitch/vendor-data`), [{ disposition: "unreviewed", count: 1 }]);
  assert.deepEqual(expected(`${measure}/print/vendor-layout`), [{ disposition: "unreviewed", count: 1 }]);
  assert.deepEqual(entries(`${note}/pitch/vendor-data`)[0].example, { partId: "P1", measureNumber: "17" });
  assert.ok(entries(`${note}/@attack`)[0].reason);
});

test("source feature reporting does not inherit retention from a parsed note or notation", () => {
  const xml = `<score-partwise version="4.0">
    <part-list><score-part id="P1"><part-name>Cello</part-name>
      <part-abbreviation custom-label="1">Vc.</part-abbreviation>
    </score-part></part-list><part id="P1"><measure number="3">
    <attributes><divisions>1</divisions></attributes>
    <note custom-timing="1"><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration>
      <notations><ornaments><trill-mark placement="above"><custom-playback/></trill-mark></ornaments></notations>
    </note>
  </measure></part></score-partwise>`;
  let report: SourceFeatureReport | undefined;
  const score = importMusicXml(xml, { onSourceFeatures: (inventory) => { report = inventory; } });
  assert.deepEqual(score, importMusicXml(xml));
  assert.ok(report);
  const root = "/score-partwise/part/measure/note";
  const dispositions = new Map(report.features.map(({ path, disposition }) => [path, disposition]));
  const abbreviation = "/score-partwise/part-list/score-part/part-abbreviation";
  assert.equal(dispositions.get(abbreviation), "layout-drop");
  assert.equal(dispositions.get(`${abbreviation}/@custom-label`), "unreviewed");
  assert.equal(dispositions.get(`${root}/@custom-timing`), "unreviewed");
  assert.equal(dispositions.get(`${root}/pitch/step`), "retained");
  assert.equal(dispositions.get(`${root}/notations/ornaments/trill-mark/@placement`), "retained");
  assert.equal(dispositions.get(`${root}/notations/ornaments/trill-mark/custom-playback`), "unreviewed");
});

test("Studio print fields and editorial parentheses leave unknown text and attributes visible to the audit", () => {
  const xml = `<score-partwise version="4.0">
    <identification><miscellaneous><miscellaneous-field name="platform">Linux</miscellaneous-field></miscellaneous></identification>
    <part-list><score-part id="P1"><part-name>Cello</part-name><part-abbreviation print-object="no">Vc.</part-abbreviation></score-part></part-list>
    <part id="P1"><measure number="1">
      <print><measure-layout><measure-distance>20</measure-distance><extra/></measure-layout></print>
      <attributes><divisions>1</divisions></attributes>
      <direction><direction-type><dynamics>
        <other-dynamics>(</other-dynamics><f/><other-dynamics>)</other-dynamics>
        <other-dynamics timing="1">subito</other-dynamics>
      </dynamics></direction-type></direction>
      <note><pitch><step>D</step><octave>3</octave></pitch><duration>1</duration>
        <notations print-object="no"><ornaments><trill-mark/></ornaments></notations>
      </note>
    </measure></part></score-partwise>`;
  let report: SourceFeatureReport | undefined;
  const score = importMusicXml(xml, { onSourceFeatures: (inventory) => { report = inventory; } });
  assert.ok(report);
  const entries = report.features;
  const fields = (suffix: string) => entries.filter(({ path }) => path.endsWith(suffix))
    .map(({ disposition, count }) => [disposition, count]);
  for (const name of ["miscellaneous-field", "miscellaneous-field/@name"]) {
    assert.deepEqual(fields("/identification/miscellaneous/" + name), [["deferred", 1]]);
  }
  for (const name of ["part-abbreviation/@print-object", "notations/@print-object",
    "print/measure-layout", "print/measure-layout/measure-distance"]) {
    assert.deepEqual(fields("/" + name), [["layout-drop", 1]]);
  }
  assert.deepEqual(fields("/dynamics/other-dynamics"), [["layout-drop", 2], ["unreviewed", 1]]);
  assert.deepEqual(fields("/other-dynamics/@timing"), [["unreviewed", 1]]);
  assert.deepEqual(fields("/measure-layout/extra"), [["unreviewed", 1]]);
  assert.deepEqual(fields("/ornaments/trill-mark"), [["retained", 1]]);
  assert.deepEqual(score, importMusicXml(xml.replaceAll(' print-object="no"', "")));
});

test("printed dynamics, accents and staccato are deferred without hiding unknown marks", () => {
  const xml = `<score-partwise version="4.0"><part id="P1"><measure number="1">
    <attributes><divisions>1</divisions></attributes>
    <direction><direction-type><dynamics><p/><f/><custom-dynamic/></dynamics></direction-type></direction>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration>
      <notehead filled="yes">normal</notehead>
      <notations><tied type="start" orientation="under"/><articulations>
        <staccato/><tenuto/><accent/><strong-accent type="down" vendor-gain="2"/><custom-articulation/>
      </articulations></notations>
    </note>
  </measure></part></score-partwise>`;
  let report: SourceFeatureReport | undefined;
  importMusicXml(xml, { onSourceFeatures: (inventory) => { report = inventory; } });
  assert.ok(report);
  const entries = new Map(report.features.map((entry) => [entry.path, entry]));
  const measure = "/score-partwise/part/measure";
  for (const field of [
    "direction/direction-type/dynamics", "direction/direction-type/dynamics/p", "direction/direction-type/dynamics/f",
    "note/notations/articulations/staccato", "note/notations/articulations/tenuto",
    "note/notations/articulations/accent", "note/notations/articulations/strong-accent",
  ]) {
    const entry = entries.get(`${measure}/${field}`);
    assert.equal(entry?.disposition, "deferred", field);
    assert.ok(entry.reason);
  }
  for (const field of ["note/notehead/@filled", "note/notations/tied/@orientation", "note/notations/articulations/strong-accent/@type"]) {
    assert.equal(entries.get(`${measure}/${field}`)?.disposition, "layout-drop", field);
  }
  for (const field of [
    "direction/direction-type/dynamics/custom-dynamic", "note/notations/articulations/custom-articulation",
    "note/notations/articulations/strong-accent/@vendor-gain",
  ]) {
    assert.equal(entries.get(`${measure}/${field}`)?.disposition, "unreviewed", field);
  }
});

test("orchestral dynamics and dashed continuation lines do not change compact music or hide unknown fields", () => {
  const xml = (start: string, end: string) => `<score-partwise version="4.0"><part id="P1"><measure number="1">
    <attributes><divisions>1</divisions></attributes>
    <direction><direction-type><words>Allegro</words>${start}</direction-type><sound tempo="100"/></direction>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration></note>
    <direction><direction-type><words>Fine phrase</words>${end}</direction-type></direction>
  </measure></part></score-partwise>`;
  let report: SourceFeatureReport | undefined;
  const score = importMusicXml(xml('<dynamics><pp/><mf/><ff timing="custom"/></dynamics><dashes type="start" number="1"/>',
    '<dashes type="stop" number="1" playback="custom"/>'), { onSourceFeatures: (inventory) => { report = inventory; } });
  assert.deepEqual(encodeScoreIR(score), encodeScoreIR(importMusicXml(xml("", ""))));
  assert.ok(report);
  const prefix = "/score-partwise/part/measure/direction/direction-type/";
  const dispositions = new Map(report.features.map(({ path, disposition }) => [path, disposition]));
  for (const name of ["dynamics/pp", "dynamics/mf", "dynamics/ff", "dashes", "dashes/@type", "dashes/@number"]) {
    assert.equal(dispositions.get(prefix + name), "deferred", name);
  }
  for (const name of ["dynamics/ff/@timing", "dashes/@playback"]) {
    assert.equal(dispositions.get(prefix + name), "unreviewed", name);
  }
});

test("printed wedges and editorial accidentals leave the sounding pitch intact", () => {
  const fixture = (directions: string, accidental: string) => `<score-partwise version="4.0"><part id="P1"><measure number="1">
    <attributes><divisions>1</divisions></attributes>${directions}
    <note><pitch><step>C</step><alter>1</alter><octave>4</octave></pitch><duration>1</duration>${accidental}</note>
  </measure></part></score-partwise>`;
  const xml = fixture(`<direction><direction-type>
    <dynamics><other-dynamics>più </other-dynamics><fp/><fz/><sf/></dynamics>
    <wedge type="crescendo" number="1" spread="12" vendor-gain="1"/>
  </direction-type></direction>`, '<accidental bracket="yes" editorial="yes">sharp</accidental>');
  let report: SourceFeatureReport | undefined;
  const score = importMusicXml(xml, { onSourceFeatures: inventory => { report = inventory; } });
  assert.deepEqual(encodeScoreIR(score), encodeScoreIR(importMusicXml(fixture("", ""))));
  assert.ok(report);
  const status = (name: string) => report?.features.find(f => f.path.endsWith("/" + name))?.disposition;
  for (const name of ["wedge", "wedge/@type", "wedge/@number", "dynamics/other-dynamics",
    "dynamics/fp", "dynamics/fz", "dynamics/sf", "accidental/@editorial"]) {
    assert.equal(status(name), "deferred", name);
  }
  assert.equal(status("wedge/@spread"), "layout-drop");
  assert.equal(status("accidental/@bracket"), "layout-drop");
  assert.equal(status("wedge/@vendor-gain"), "unreviewed");
});

test("a credit underline and a breath mark do not change the written timing", () => {
  const fixture = (credit: string, marks: string) => `<score-partwise version="4.0">
    <credit><credit-words${credit}>Edition</credit-words></credit>
    <part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration>
      <notations><articulations>${marks}</articulations></notations></note>
    </measure></part></score-partwise>`;
  const score = importMusicXml(fixture(' underline="1" vendor-format="x"', '<breath-mark/><vendor-pause/>'), {
    onSourceFeatures: ({ features }) => {
      const disposition = (suffix: string) => features.find(({ path }) => path.endsWith(suffix))?.disposition;
      assert.equal(disposition("/credit-words/@underline"), "layout-drop");
      assert.equal(disposition("/breath-mark"), "deferred");
      assert.equal(disposition("/@vendor-format"), "unreviewed");
      assert.equal(disposition("/vendor-pause"), "unreviewed");
    },
  });
  assert.deepEqual(encodeScoreIR(score), encodeScoreIR(importMusicXml(fixture("", ""))));
});

test("every checked-in corpus source feature has reader evidence or a reviewed disposition", () => {
  const scores = new Map(movements.map(({ score }) => [score.url.href, score]));
  const unreviewed = new Map<string, { first: string; count: number }>();
  const dispositions = new Map<string, Set<SourceFeatureDisposition>>();

  for (const score of scores.values()) {
    let report: SourceFeatureReport | undefined;
    importMxl(readCorpusFile(score), { onSourceFeatures: (inventory) => { report = inventory; } });
    assert.ok(report?.features.length, `Missing source inventory for ${score.url.pathname}`);

    for (const { path, disposition, count, example } of report.features) {
      const statuses = dispositions.get(path) ?? new Set();
      statuses.add(disposition);
      dispositions.set(path, statuses);
      if (disposition === "unreviewed") {
        const existing = unreviewed.get(path);
        if (existing) existing.count += count;
        else {
          const location = example.measureNumber === undefined ? "" : `, measure ${example.measureNumber}`;
          unreviewed.set(path, { first: `${score.url.pathname}${location}`, count });
        }
      }
    }
  }

  assert.equal(unreviewed.size, 0, Array.from(unreviewed, ([path, { first, count }]) =>
    `${path} (${count} occurrences, first in ${first})`).join("\n"));

  assert.deepEqual(dispositions.get("/score-partwise/@version"), new Set(["deferred"]));
  const measure = "/score-partwise/part/measure";
  for (const field of [
    "@implicit", "attributes/key/fifths", "attributes/time/beats", "attributes/clef/sign", "attributes/staves", "note/type",
    "note/dot", "note/chord", "note/time-modification/actual-notes", "note/notations/fermata/@type",
    "note/notations/ornaments/inverted-mordent/@long",
  ]) {
    assert.deepEqual(dispositions.get(`${measure}/${field}`), new Set(["retained"]), field);
  }
  assert.deepEqual(dispositions.get(`${measure}/note/notations`), new Set(["retained", "deferred"]));
  assert.deepEqual(dispositions.get(`${measure}/note/@dynamics`), new Set(["deferred"]));
  assert.deepEqual(dispositions.get(`${measure}/print/system-layout/system-distance`), new Set(["layout-drop"]));
});
