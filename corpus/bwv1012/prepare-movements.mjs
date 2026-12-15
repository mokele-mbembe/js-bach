import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const directory = new URL("./", import.meta.url);
const output = process.argv[2] ?? fileURLToPath(directory);
function locked(file, sha256) {
  const bytes = readFileSync(new URL(file, directory));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256, file);
  return bytes;
}

const parser = new DOMParser({ onError: onErrorStopParsing });
const elements = (node, tag) => Array.from(node.getElementsByTagName(tag));
const project = unzipSync(locked("studio-5073039.mscz", "73e59869a7e0aacdf810a2455c9c304f12ed9ff351641a91df2393bc95920428"));
const native = parser.parseFromString(strFromU8(project["temp_43888.mscx"]), "application/xml");
const tags = Object.fromEntries(elements(native, "metaTag").map((tag) => [tag.getAttribute("name"), tag.textContent]));
assert.equal(tags.source, "http://musescore.com/user/16916841/scores/5073039");
assert.equal(tags.copyright, "OpenScore (CC0)");
assert.equal(tags.movementTitle, "Cello Suite No. 6 in D major");
const bars = elements(native, "Measure");
assert.equal(bars.length, 358);
assert.deepEqual([126, 154, 155, 199].map((i) => bars[i].getAttribute("len")), ["1/8", "5/8", "1/8", "5/8"]);
assert.equal(elements(bars[155], "startRepeat").length, 1);
assert.deepEqual([154, 199].map((i) => elements(bars[i], "endRepeat")[0].textContent), ["2", "2"]);

const mxl = unzipSync(locked("studio-5073039.mxl", "af33475f9397b4d717ff5e6b82e13b5e2d9456d2162ce1516d44f11556b907cc"));
const midi = locked("studio-5073039.mid", "ded4d86b30f66b9096b04e00b8f4e3a03b483bb58e680ecfc4d30ee9ede5d980");

function excerpt(title, start, end) {
  const doc = parser.parseFromString(strFromU8(mxl["score.xml"]), "application/xml");
  const part = elements(doc, "part")[0];
  const measures = elements(part, "measure");
  assert.equal(measures.length, bars.length);
  assert.equal(elements(doc, "rights")[0].textContent, tags.copyright);
  assert.equal(elements(doc, "source")[0].textContent, tags.source);
  assert.equal(elements(doc, "software")[0].textContent, "MuseScore Studio 4.7.7");
  const heading = elements(doc, "movement-title")[0];
  assert.equal(heading.textContent, tags.movementTitle);
  heading.textContent = title;

  // One front-page subtitle disagrees with the work metadata and both two-sharp signatures.
  const subtitle = elements(doc, "credit-words").find((node) => node.textContent === "No. 6 in C minor, BWV 1012");
  assert.ok(subtitle);
  assert.equal(elements(measures[start], "fifths")[0].textContent, "2");
  subtitle.textContent = "No. 6 in D major, BWV 1012";
  if (title === "Courante") {
    // The active bass clef comes from the preceding Allemande's m. 19.
    const clef = elements(measures[124], "clef")[0];
    assert.equal(measures[124].getAttribute("number"), "19");
    assert.deepEqual(["sign", "line"].map((tag) => elements(clef, tag)[0].textContent), ["F", "4"]);
    assert.ok(measures.slice(125, start + 1).every((m) => !elements(m, "clef").length));
    elements(measures[start], "attributes")[0].appendChild(clef.cloneNode(true));
  }
  for (const [index, bar] of measures.entries()) {
    if (index < start || index >= end) part.removeChild(bar);
  }
  return zipSync({
    "META-INF/container.xml": mxl["META-INF/container.xml"],
    "score.xml": strToU8(new XMLSerializer().serializeToString(doc)),
  }, { mtime: new Date(2000, 0, 1), level: 9 });
}

const helper = "../../scripts/prepare-studio.mjs";
locked(helper, "c06c8521c045689cdcd28d1542a56e7db04316cdb3d5a2416d7493376635448b");
const { prepareMidi } = await import(helper);
mkdirSync(output, { recursive: true });
for (const [id, title, first, limit, start, end, attacks] of [
  ["prelude", "Prelude", 0, 104, 0, 299_520, 1_349],
  ["courante", "Courante", 126, 200, 376_440, 583_800, 1_278],
]) {
  writeFileSync(join(output, id + ".mxl"), excerpt(title, first, limit));
  writeFileSync(join(output, id + ".reference.mid"), prepareMidi(midi, start, end, attacks));
}
