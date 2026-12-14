import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const output = process.argv[2] ?? fileURLToPath(new URL("./", import.meta.url));
function locked(file, sha256) {
  const bytes = readFileSync(new URL(file, import.meta.url));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256, file);
  return bytes;
}

const helper = "../../scripts/prepare-studio.mjs";
locked(helper, "c06c8521c045689cdcd28d1542a56e7db04316cdb3d5a2416d7493376635448b");
const { prepareMidi } = await import(helper);

const parser = new DOMParser({ onError: onErrorStopParsing });
const xml = (bytes) => parser.parseFromString(strFromU8(bytes), "application/xml");
const elements = (el, tag) => Array.from(el.getElementsByTagName(tag));
const project = unzipSync(locked("studio-5073025.mscz", "72b96b5d9bc90e98d8fb38ca935c9aa7bc56d4cad7ebffbbce4a4290374f4926"));
const native = xml(project["temp_16916.mscx"]);
const metadata = Object.fromEntries(elements(native, "metaTag").map((e) => [e.getAttribute("name"), e.textContent]));
assert.equal(metadata.copyright, "OpenScore (CC0)");
assert.equal(metadata.source, "http://musescore.com/user/16916841/scores/5073025");

// The source marks both trills. Only the ornament on D4 is enabled for playback.
const bars = elements(native, "Measure").slice(199, 231);
const trills = bars.flatMap((bar, i) => elements(bar, "Articulation")
  .filter((a) => elements(a, "subtype")[0].textContent === "ornamentTrill")
  .map((a) => [i + 1, elements(a, "play")[0]?.textContent]));
assert.deepEqual(trills, [[12, "0"], [19, undefined]]);

const entries = unzipSync(locked("studio-5073025.mxl", "0b35f9771b00bfa4dfe4ac921c086cbc8ed7b74b7cf18b27da9d5a8d5f5ddf36"));
const score = xml(entries["score.xml"]);
assert.equal(elements(score, "rights")[0].textContent, metadata.copyright);
assert.equal(elements(score, "source")[0].textContent, metadata.source);
assert.equal(elements(score, "software")[0].textContent, "MuseScore Studio 4.7.7");
const measures = elements(score, "measure");
assert.equal(measures.length, 339);
const selected = measures.slice(199, 231);
assert.deepEqual(selected.map((m) => m.getAttribute("number")), Array.from({ length: 32 }, (_, i) => String(i + 1)));
assert.equal(elements(selected[0], "words")[0].textContent, "Sarabande.");
const clefs = measures.slice(0, 231).flatMap((m) => elements(m, "clef"));
assert.equal(clefs.length, 1);
const [clef] = clefs;
assert.equal(elements(clef, "sign")[0].textContent, "F");
assert.equal(elements(clef, "line")[0].textContent, "4");
elements(selected[0], "attributes")[0].appendChild(clef.cloneNode(true));
elements(score, "movement-title")[0].textContent = "Sarabande";
for (const bar of measures) if (!selected.includes(bar)) bar.parentNode.removeChild(bar);
entries["score.xml"] = strToU8(new XMLSerializer().serializeToString(score));
const midi = locked("studio-5073025.mid", "aa6f8dc7787c818374f3c346ea5d712c747ba52247681999169cf40ccb980ac6");
const reference = prepareMidi(midi, 512880, 605040, 446);
mkdirSync(output, { recursive: true });
writeFileSync(join(output, "sarabande.mxl"), zipSync(entries, { mtime: new Date(2000, 0, 1), level: 9 }));
writeFileSync(join(output, "sarabande.reference.mid"), reference);
