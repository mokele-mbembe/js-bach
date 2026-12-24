// Use an external intake tree. Never copy the mixed-rights originals into the corpus.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { parseMidi } from "midi-file";

const [input, out, ...selection] = process.argv.slice(2);
assert.ok(input && out, "Usage: node strip-annotations.mjs <inbox> <out> [source ...]");
const locks = JSON.parse(readFileSync(new URL("audit.json", import.meta.url)));
const order = JSON.parse(readFileSync(new URL("sequence.json", import.meta.url)));
const folders = new Map(order.map(({ source, part }) => [source, part]));
assert.deepEqual(new Set(folders.keys()), new Set(Object.keys(locks)));
const mixed = "Score: CC0 1.0 Universal; Annotations: CC-By-SA";
const rights = "CC0 1.0 Universal";
const theme = /^[a-fx]$/;
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const parse = bytes => new DOMParser({ onError: onErrorStopParsing }).parseFromString(strFromU8(bytes), "application/xml");
const xml = doc => strToU8(new XMLSerializer().serializeToString(doc));
const all = (node, tag) => Array.from(node.getElementsByTagName(tag));
const children = (node, tag) => Array.from(node.children).filter(el => el.localName === tag);
const remove = node => node.parentNode.removeChild(node);
function one(node, tag) {
  const elements = children(node, tag);
  assert.equal(elements.length, 1, tag);
  return elements[0];
}
function credit(node) {
  assert.equal(node.textContent, mixed);
  node.textContent = rights;
}
function zip(entries) {
  for (const [name, bytes] of Object.entries(entries)) {
    assert.doesNotMatch(strFromU8(bytes), /Thumbnails\/|Annotations:|CC-By-SA|Hauptstimme|#FF0000/i, name);
  }
  return zipSync(entries, { level: 9, mtime: new Date(2000, 0, 1) });
}

function project(bytes, name, source) {
  const files = unzipSync(bytes);
  const container = "META-INF/container.xml";
  const thumbnail = "Thumbnails/thumbnail.png";
  const expected = ["score_style.mss", name, thumbnail, "automation.json", "audiosettings.json", "viewsettings.json"];
  assert.deepEqual(Object.keys(files), [...expected, container]);
  const doc = parse(files[container]);
  const paths = all(doc, "rootfile");
  assert.deepEqual(paths.map(p => p.getAttribute("full-path")), expected);
  remove(paths[2]);
  delete files[thumbnail];
  files[container] = xml(doc);

  const score = parse(files[name]);
  const root = one(score.documentElement, "Score");
  const copyrights = children(root, "metaTag").filter(n => n.getAttribute("name") === "copyright");
  assert.equal(copyrights.length, 1);
  credit(copyrights[0]);
  const labels = [];
  let empty = 0;
  for (const [staff, s] of children(root, "Staff").entries()) {
    for (const [slot, bar] of children(s, "Measure").entries()) {
      for (const text of all(bar, "StaffText")) {
        const value = one(text, "text").textContent;
        if (theme.test(value)) labels.push([staff, slot + 1, value]);
        else if (value === "") empty++;
        else continue;
        remove(text);
      }
    }
  }
  assert.equal(empty, source === "01" ? 1 : 0);
  const lyrics = all(score, "Lyrics").length;
  files[name] = xml(score);
  return { mscz: zip(files), labels, lyrics };
}

function scoreOnly(bytes, midi, control, lock) {
  const files = unzipSync(bytes);
  assert.deepEqual(Object.keys(files), ["META-INF/container.xml", "score.xml"]);
  const doc = parse(files["score.xml"]);
  const root = doc.documentElement;
  credit(one(one(root, "identification"), "rights"));
  for (const block of children(root, "credit")) {
    if (children(block, "credit-type").some(n => n.textContent === "rights")) credit(one(block, "credit-words"));
  }
  const tracks = parseMidi(midi).tracks;
  const parts = children(root, "part");
  assert.equal(tracks.length, parts.length);
  const labels = [], anchors = [];
  for (const [i, part] of parts.entries()) {
    // Match text to its voice and absolute position even in polyphonic measures.
    let divisions, start = 0;
    for (const [slot, bar] of children(part, "measure").entries()) {
      let cursor = 0, end = 0;
      for (const e of Array.from(bar.children)) {
        if (e.localName === "attributes" && children(e, "divisions").length) divisions = Number(one(e, "divisions").textContent);
        if (e.localName === "direction" && all(e, "words").some(n => theme.test(n.textContent))) {
          const type = one(e, "direction-type");
          const label = one(type, "words").textContent;
          // Do not remove a direction that also supplies a tempo or playing instruction.
          assert.equal(e.children.length, 1);
          assert.equal(type.children.length, 1);
          labels.push([i, slot + 1, label]);
          anchors.push([i, slot + 1, Math.round(480 * (start + cursor / divisions)), label]);
          remove(e);
        }
        const duration = Number(children(e, "duration")[0]?.textContent ?? 0);
        if (e.localName === "backup") cursor -= duration;
        if (e.localName === "forward" || (e.localName === "note" && !children(e, "chord").length)) cursor += duration;
        end = Math.max(cursor, end);
      }
      start += end / divisions;
    }

    // Studio puts sung syllables in MIDI lyric events. The theme labels
    // are staff text, so the entire timed MIDI stream must survive unchanged.
    const text = tracks[i].filter(e => "text" in e);
    assert.ok(text.every(e => e.type === "lyrics" || e.type === "trackName"));
    const names = text.filter(e => e.type === "trackName");
    assert.ok(names.every(e => !theme.test(e.text.trim()) && !/annotations|hauptstimme|by-sa/i.test(e.text)));
    const lyrics = text.filter(e => e.type === "lyrics").map(e => Buffer.from(e.text, "latin1").toString("utf8").trim());
    assert.deepEqual(lyrics, all(part, "lyric").map(n => all(n, "text").map(t => t.textContent).join("").trim()));
  }
  assert.deepEqual(labels, control.labels);
  assert.equal(labels.length, lock.removed);
  anchors.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3].localeCompare(b[3]));
  assert.equal(hash(JSON.stringify(anchors)), lock.anchors, "Check the independent theme index");
  const lyrics = all(root, "lyric").length;
  assert.equal(lyrics, control.lyrics);
  const figures = all(root, "figured-bass").length;
  files["score.xml"] = xml(doc);
  return { mxl: zip(files), lyrics, figures };
}

mkdirSync(out, { recursive: true });
for (const source of selection.length ? selection : folders.keys()) {
  assert.ok(Object.hasOwn(locks, source));
  const lock = locks[source];
  const part = folders.get(source);
  const base = "Bach_BWV.232_" + source;
  function read(ext) {
    const data = readFileSync(join(input, part, ext === "mscz" ? "" : "studio-4.7.7", base + "." + ext));
    assert.equal(hash(data), lock.original[ext], base + "." + ext);
    return data;
  }
  const control = project(read("mscz"), base + ".mscx", source);
  const mid = read("mid");
  const { mxl, lyrics, figures } = scoreOnly(read("mxl"), mid, control, lock);
  const clean = { mscz: hash(control.mscz), mxl: hash(mxl), lyrics, figures };
  assert.deepEqual(clean, lock.clean, base);
  for (const [ext, bytes] of Object.entries({ mscz: control.mscz, mxl, mid })) {
    writeFileSync(join(out, source + "." + ext), bytes);
  }
  console.log(JSON.stringify({ source, clean }));
}
