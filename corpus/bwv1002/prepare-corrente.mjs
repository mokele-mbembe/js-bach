import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const source = new URL("verits99-partita.mxl", import.meta.url);
const output = process.argv[2] ?? fileURLToPath(new URL("./", import.meta.url));
const bytes = readFileSync(source);
assert.equal(createHash("sha256").update(bytes).digest("hex"),
  "cba7834319a3d80b712d5e9d30c483797b29b992054e1508f307d34129adeaa2");
const archive = unzipSync(bytes);
const parser = new DOMParser({ onError: onErrorStopParsing });
const container = parser.parseFromString(strFromU8(archive["META-INF/container.xml"]), "application/xml");
const file = container.getElementsByTagName("rootfile").item(0).getAttribute("full-path");
const score = parser.parseFromString(strFromU8(archive[file]), "application/xml");
const selected = (node, name) => Array.from(node.children).filter((child) => child.localName === name);
const [part, extra] = selected(score.documentElement, "part");
assert.ok(part && !extra);
const measures = selected(part, "measure");
assert.equal(measures.length, 824);
const [start, end] = [98, 259];
const first = measures[start];
const last = measures[end - 1];
assert.deepEqual([first.getAttribute("number"), last.getAttribute("number")], ["98", "258"]);
const opening = selected(measures[0], "attributes")[0];
const meter = selected(first, "attributes")[0];
assert.deepEqual(Array.from(opening.children).map(({ localName }) => localName),
  ["divisions", "key", "time", "staves", "clef", "clef"]);
const time = selected(meter, "time")[0];
for (const name of ["divisions", "key"]) meter.insertBefore(selected(opening, name)[0].cloneNode(true), time);
for (const name of ["staves", "clef"]) {
  for (const entry of selected(opening, name)) meter.appendChild(entry.cloneNode(true));
}

function voiceLayout(measure) {
  return Array.from(measure.children).filter(({ localName }) => localName === "note" || localName === "backup")
    .map((element) => ({ element, tag: element.localName, duration: selected(element, "duration")[0]?.textContent,
      pitch: selected(element, "pitch")[0]?.textContent?.replace(/\s/g, "") }));
}

const leading = voiceLayout(first);
const trailing = voiceLayout(last);
assert.deepEqual(leading.map(({ tag, duration, pitch }) => [tag, duration, pitch]), [
  ["note", "96", undefined], ["note", "24", undefined], ["note", "24", "B4"], ["backup", "144", undefined],
  ["note", "96", undefined], ["note", "24", undefined], ["note", "24", undefined],
]);
assert.deepEqual(trailing.map(({ tag, duration, pitch }) => [tag, duration, pitch]), [
  ["note", "96", "B5"], ["note", "48", undefined], ["backup", "144", undefined], ["note", "144", undefined],
]);
const closingRest = trailing[1].element;
assert.equal(selected(closingRest, "type")[0].textContent, "quarter");
// Dörffel p. 13 prints an eighth rest after the final B5 half note.
selected(closingRest, "duration")[0].textContent = "24";
selected(closingRest, "type")[0].textContent = "eighth";
for (const [measure, layout, kept] of [[first, leading, [2]], [last, trailing, [0, 1]]]) {
  for (const [index, { element, tag, pitch }] of layout.entries()) {
    if (kept.includes(index)) continue;
    assert.ok(tag === "backup" || (pitch === undefined && selected(element, "rest").length === 1));
    measure.removeChild(element);
  }
  measure.setAttribute("implicit", "yes");
}
for (const [index, measure] of measures.entries()) if (index < start || index >= end) part.removeChild(measure);

mkdirSync(output, { recursive: true });
const xml = new XMLSerializer().serializeToString(score);
writeFileSync(join(output, "corrente.mxl"), zipSync({
  "META-INF/container.xml": archive["META-INF/container.xml"], [file]: strToU8(xml),
}, { mtime: new Date(2000, 0, 1), level: 9 }));
