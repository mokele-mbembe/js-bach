import assert from "node:assert/strict";
import { test } from "node:test";
import { DOMParser, type Element } from "@xmldom/xmldom";
import { canonicalJson, readPerformanceHashes, sha256 } from "../scripts/corpus-baseline.js";
import { movements, performanceForMovement, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { readMxlMusicXml } from "../src/import-mxl.js";
import type { SourceFeatureReport } from "../src/source-features.js";
import { isStrictVerification } from "../src/work-catalog.js";

const id = "bwv232-kyrie-eleison-ii";
const movement = movements.find((item) => item.id === id);
assert.ok(movement, "Kyrie eleison II is missing from the corpus");

function children(element: Element, tag?: string): Element[] {
  return Array.from(element.children).filter((child) => tag === undefined || child.localName === tag);
}

function entry(element: Element, key: string, attribute?: string): Record<string, string> {
  const value = attribute === undefined ? element.textContent : element.getAttribute(attribute);
  return value === null ? {} : { [key]: value };
}

test("Kyrie eleison II remains the default Mass movement with 13 verified tracks", () => {
  const work = works.find(({ workId }) => workId === "bwv232");
  assert.equal(work?.defaultMovementId, "kyrie-eleison-ii");
  assert.deepEqual(work.movements.map(m => m.movementId), [
    "kyrie-eleison-ii", "gratias-agimus-tibi", "credo-in-unum-deum",
    "et-incarnatus-est", "crucifixus", "confiteor-et-expecto",
  ]);
  assert.equal(movement.availability, "playable");
  assert.equal(movement.verification.tier, 1);
  assert.ok(isStrictVerification(movement.verification));
  assert.equal(movement.referenceMidi?.partTracks?.length, 13);
  assert.deepEqual(movement.verification.counts, { measures: 59, attacks: 1081 });
  assert.equal(movement.verification.differences.realizedOrnamentAttacks, 46);
  assert.equal(movement.verification.differences.unplayedScoreAttacks, 0);
  assert.equal(movement.verification.differences.midiOnlyAttacks, 0);
  assert.match(movement.score.source, /9309b15c44b8e1e8c5ebce5b88173a16f72dd243/);
  assert.equal(movement.score.license, "CC0 1.0");
  const source = readMxlMusicXml(readCorpusFile(movement.score));
  assert.match(source, /<rights>CC0 1\.0 Universal<\/rights>/);
  assert.doesNotMatch(source, /<words(?:\s[^>]*)?>[abc]<\/words>|Annotations:|CC-By-SA/i);
  assert.match(source, /Alla breve/);
});

test("the compact Kyrie preserves each lyric and bass figure at its written note", () => {
  let inventory: SourceFeatureReport | undefined;
  const score = readMovementScore(movement, { onSourceFeatures: (report) => { inventory = report; } });
  const binary = encodeScoreIR(score);
  assert.equal(sha256(binary), "6357f7f1163947665d63d7b5b3cfb7d2859d82c80c2edf4b380f4b58fcb221ff");
  const decoded = decodeScoreIR(binary);
  assert.deepEqual(decoded, score);
  assert.ok(inventory);
  assert.deepEqual(inventory.features.filter(({ disposition }) => disposition === "unreviewed"), []);
  assert.equal(decoded.measures.length, 59);
  assert.equal(decoded.parts?.length, 13);

  const xml = new DOMParser().parseFromString(readMxlMusicXml(readCorpusFile(movement.score)), "application/xml").documentElement;
  assert.ok(xml);
  const counts = { lyrics: 0, figures: 0 };
  for (const sourcePart of children(xml, "part")) {
    const partId = sourcePart.getAttribute("id");
    let divisions = 0;
    for (const [index, sourceMeasure] of children(sourcePart, "measure").entries()) {
      const measure = decoded.measures[index];
      assert.equal(measure.number, sourceMeasure.getAttribute("number"));
      const written = measure.events.map((event, index) => ({ event, index })).filter(({ event }) => event.partId === partId);
      const anchors = new Map<number, NonNullable<typeof measure.figuredBass>>();
      for (const bass of measure.figuredBass?.filter((bass) => bass.partId === partId) ?? []) {
        const atNote = anchors.get(bass.anchorEvent) ?? [];
        atNote.push(bass);
        anchors.set(bass.anchorEvent, atNote);
      }
      let noteIndex = 0;
      const pending: Element[] = [];
      for (const element of children(sourceMeasure)) {
        if (element.localName === "attributes") {
          const value = children(element, "divisions")[0];
          if (value) divisions = Number(value.textContent);
        } else if (element.localName === "figured-bass") {
          pending.push(element);
        } else if (element.localName === "note") {
          const { event, index: anchorEvent } = written[noteIndex++];
          const lyrics = children(element, "lyric").map((lyric) => ({
            ...entry(lyric, "number", "number"), ...entry(lyric, "name", "name"),
            elements: children(lyric).map((item) => item.localName === "extend"
              ? { kind: "extend", ...entry(item, "type", "type") }
              : { kind: item.localName, text: item.textContent }),
          }));
          assert.deepEqual(event.lyrics ?? [], lyrics, `${partId} m.${measure.number} event ${noteIndex}`);
          counts.lyrics += lyrics.length;

          if (event.kind !== "note" || event.grace || event.chord) continue;
          let offsetTicks = event.offsetTicks;
          const figures = pending.splice(0).map((bass) => {
            const rawDuration = children(bass, "duration")[0];
            const durationTicks = rawDuration ? Number(rawDuration.textContent) * decoded.ticksPerQuarter / divisions : undefined;
            const parentheses = bass.getAttribute("parentheses");
            const figure = {
              anchorEvent, offsetTicks, partId,
              ...(durationTicks !== undefined && { durationTicks }),
              ...(parentheses !== null && { parentheses: parentheses === "yes" }),
              figures: children(bass, "figure").map((figure) => Object.fromEntries(children(figure).map((item) => {
                switch (item.localName) {
                  case "figure-number": return ["number", item.textContent];
                  case "extend": return ["extend", entry(item, "type", "type")];
                  default: return [item.localName, item.textContent];
                }
              }))),
            };
            offsetTicks += durationTicks ?? 0;
            return figure;
          });
          assert.deepEqual(anchors.get(anchorEvent) ?? [], figures, `${partId} m.${measure.number} bass event ${noteIndex}`);
          anchors.delete(anchorEvent);
          counts.figures += figures.length;
        }
      }
      assert.equal(noteIndex, written.length);
      assert.equal(pending.length, 0);
      assert.equal(anchors.size, 0, "Bass figures must belong to regular note anchors");
    }
  }
  assert.deepEqual(counts, { lyrics: 603, figures: 284 });

  const transpositions = decoded.measures.flatMap(({ attributeChanges }) => (attributeChanges ?? [])
    .flatMap(({ partId, transposes }) => (transposes ?? []).map(({ chromatic, diatonic }) => ({ partId, chromatic, diatonic }))));
  assert.deepEqual(transpositions, [
    { partId: "P3", chromatic: -3, diatonic: -2 },
    { partId: "P4", chromatic: -3, diatonic: -2 },
  ]);
  const performance = performanceForMovement(decoded, movement);
  assert.equal(performance.voices?.length, 13);
  assert.equal(performance.notes.length, 3051);
  assert.deepEqual(["P3", "P4"].map((partId) => performance.notes.find((note) => note.partId === partId)?.midiPitch), [73, 66]);
  assert.equal(sha256(canonicalJson(performance)), readPerformanceHashes()[id]);
});
