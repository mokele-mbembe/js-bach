import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
const midiHelper = "./prepare-studio.mjs";
assert.equal(createHash("sha256").update(readFileSync(new URL(midiHelper, import.meta.url))).digest("hex"),
  "c06c8521c045689cdcd28d1542a56e7db04316cdb3d5a2416d7493376635448b");
const { prepareMidi } = await import(midiHelper);

const parser = new DOMParser({ onError: onErrorStopParsing });
const parse = (bytes) => parser.parseFromString(strFromU8(bytes), "application/xml");
const children = (node, name) => Array.from(node.children).filter((child) => child.localName === name);

function single(node, name) {
  const [item, extra] = children(node, name);
  assert.ok(item && !extra, `Expected one ${name} under ${node.localName}`);
  return item;
}

// The two sonatas use a single treble staff. Later movements can omit
// the key and clef if unchanged from the start of the work.
function scoreExcerpt(entries, sourceURL, total, { title, range: [start, end] }) {
  const doc = parse(entries["score.xml"]);
  const root = doc.documentElement;
  const info = single(root, "identification");
  assert.equal(single(info, "source").textContent, sourceURL);
  assert.equal(single(single(info, "encoding"), "software").textContent, "MuseScore Studio 4.7.7");
  const part = single(root, "part");
  const bars = children(part, "measure");
  assert.equal(bars.length, total);
  assert.deepEqual(bars.slice(start, end).map((bar) => Number(bar.getAttribute("number"))),
    Array.from({ length: end - start }, (_, i) => i + 1));
  const attributes = single(bars[start], "attributes");
  const first = single(bars[0], "attributes");
  for (const name of ["key", "clef"]) {
    if (children(attributes, name).length) continue;
    assert.ok(bars.slice(1, start).every((bar) => !bar.getElementsByTagName(name).length));
    attributes.insertBefore(single(first, name).cloneNode(true), name === "key" ? single(attributes, "time") : null);
  }
  const heading = doc.createElement("movement-title");
  heading.textContent = title;
  root.insertBefore(heading, info);
  for (const [index, bar] of bars.entries()) if (index < start || index >= end) part.removeChild(bar);
  return zipSync({
    "META-INF/container.xml": entries["META-INF/container.xml"],
    "score.xml": strToU8(new XMLSerializer().serializeToString(doc)),
  }, { level: 9, mtime: new Date(2000, 0, 1) });
}

export function prepareStudioViolin(source, { number, version, total, hashes, movements }) {
  const output = process.argv[2] ?? fileURLToPath(source);
  function locked(extension) {
    const bytes = readFileSync(new URL(`studio-${number}.${extension}`, source));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), hashes[extension]);
    return bytes;
  }
  const project = unzipSync(locked("mscz"));
  const files = Object.keys(project).filter((path) => path.endsWith(".mscx"));
  assert.equal(files.length, 1);
  const native = parse(project[files[0]]).documentElement;
  assert.equal(single(native, "programVersion").textContent, version);
  const score = single(native, "Score");
  const sourceURL = `http://musescore.com/user/13502736/scores/${number}`;
  const tags = Object.fromEntries(children(score, "metaTag").map((tag) => [tag.getAttribute("name"), tag.textContent]));
  assert.equal(tags.source, sourceURL);
  assert.equal(tags.copyright, "");
  assert.equal(children(single(score, "Staff"), "Measure").length, total);
  const entries = unzipSync(locked("mxl"));
  const midi = locked("mid");
  mkdirSync(output, { recursive: true });
  for (const plan of movements) {
    const mxl = scoreExcerpt(entries, sourceURL, total, plan);
    const mid = prepareMidi(midi, ...plan.window, plan.attacks);
    writeFileSync(join(output, `${plan.id}.mxl`), mxl);
    writeFileSync(join(output, `${plan.id}.reference.mid`), mid);
  }
}
