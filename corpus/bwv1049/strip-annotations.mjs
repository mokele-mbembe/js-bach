import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { parseMidi, writeMidi } from "midi-file";

// Recreate the locked score-only inputs from external evidence kept outside
// the repository and corresponding-source archive.
const [source, output, extra] = process.argv.slice(2);
assert.ok(source && output && !extra, "Usage: node strip-annotations.mjs <external-inputs> <output-directory>");
const mixedRights = "Score: CC0 1.0 Universal; Annotations: CC-By-SA";
const scoreRights = "CC0 1.0 Universal";
const parser = new DOMParser({ onError: onErrorStopParsing });
const parse = (bytes) => parser.parseFromString(strFromU8(bytes), "application/xml");
const xml = (node) => strToU8(new XMLSerializer().serializeToString(node));
const elements = (node, name) => Array.from(node.getElementsByTagName(name));
const children = (node, name) => Array.from(node.children).filter((child) => child.localName === name);
const annotationText = /Annotations:|CC-By-SA|Hauptstimme|#FF0000/i;
const thumbnail = "Thumbnails/thumbnail.png";
const editions = [
  {
    file: "studio-andante", project: "Bach_BWV.1049_2.mscx", labels: [13, 25, 9, 0, 0, 0, 1, 0, 0],
    mscz: "7dc295b89402c0c4cde5a41f7fdc9468d1d3ceff02bf3f857f6bbdfac10bdb9a",
    mxl: "d036d11eabc0ab64770c51452ec1053a69d6fc6e410533c918d65974db9fd736",
    mid: "cb80964ee23fcf82664c85484417339d9187ab9d152bf588c45ef935bc05ea0c",
  },
  {
    file: "studio-presto", project: "Bach_BWV.1049_3.mscx", labels: [27, 26, 13, 6, 16, 11, 4, 0, 0],
    mscz: "60e9e95eb71867f92b7f9908d5a642bf45b8cd929fb2e7bf757df7c6bd38edd8",
    mxl: "71ad19f144f6c555e56816cef437cb2666742eb1f2f172f175d5ad26a99c0728",
    mid: "fd073d55bc784d8053dd4d6d1bdbb85f4caeb3d5ed0edd227164389e3851a754",
  },
  {
    file: "andante-m41", project: "Bach_BWV.1049_2.mscx", labels: [13, 25, 9, 0, 0, 0, 1, 0, 0],
    mscz: "43d8870c5d55fd5ff1627a537078f9d24a0f81e76883a64243f0e9e305a756e6",
    mxl: "98a0deca3e7a162839478f2f704fdc5ba6a8e3d91f35efb1f59837d76daeadcc",
    mid: "7a5ad68fdb68cc2741a235ac5a1863035e87124d0d93dcb57b1714b14c1a1deb",
  },
];

function one(node, name) {
  const [match, extra] = children(node, name);
  assert.ok(match && !extra, name);
  return match;
}

function locked(edition, extension) {
  const name = edition.file + "." + extension;
  const bytes = readFileSync(join(source, name));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), edition[extension], name);
  return bytes;
}

function publishZip(entries, name) {
  for (const [member, bytes] of Object.entries(entries)) {
    assert.doesNotMatch(strFromU8(bytes), annotationText, member);
  }
  writeFileSync(join(output, name), zipSync(entries, { level: 9, mtime: new Date(2000, 0, 1) }));
}

function stripProject(edition) {
  const entries = unzipSync(locked(edition, "mscz"));
  const containerName = "META-INF/container.xml";
  const expected = ["score_style.mss", edition.project, thumbnail, "automation.json", "audiosettings.json", "viewsettings.json"];
  assert.deepEqual(Object.keys(entries), [...expected, containerName]);
  const container = parse(entries[containerName]);
  const rootfiles = one(container.documentElement, "rootfiles");
  const paths = children(rootfiles, "rootfile");
  assert.deepEqual(paths.map((path) => path.getAttribute("full-path")), expected);
  rootfiles.removeChild(paths[2]);
  entries[containerName] = xml(container);
  delete entries[thumbnail];

  const project = parse(entries[edition.project]);
  const score = one(project.documentElement, "Score");
  const copyright = children(score, "metaTag").filter((tag) => tag.getAttribute("name") === "copyright");
  assert.equal(copyright.length, 1);
  assert.equal(copyright[0].textContent, mixedRights);
  copyright[0].textContent = scoreRights;
  const staffs = children(score, "Staff");
  assert.equal(staffs.length, edition.labels.length);
  for (const [index, staff] of staffs.entries()) {
    const lyrics = elements(staff, "Lyrics");
    assert.equal(lyrics.length, edition.labels[index]);
    for (const lyric of lyrics) {
      assert.equal(lyric.parentNode.localName, "Chord");
      assert.match(one(lyric, "text").textContent, /^[a-h]'?$/);
      lyric.parentNode.removeChild(lyric);
    }
  }
  assert.equal(elements(project, "Lyrics").length, 0);
  entries[edition.project] = xml(project);

  const styleFile = "score_style.mss";
  const styleDoc = parse(entries[styleFile]);
  const style = one(styleDoc.documentElement, "Style");
  const lyricStyle = Array.from(style.children).filter((field) => field.localName.startsWith("lyrics"));
  assert.ok(lyricStyle.some((field) => field.localName === "lyricsOddColor" && field.getAttribute("r") === "255"));
  for (const field of lyricStyle) style.removeChild(field);
  entries[styleFile] = xml(styleDoc);
  publishZip(entries, edition.file + ".mscz");
}

function stripExports(edition) {
  const entries = unzipSync(locked(edition, "mxl"));
  assert.deepEqual(Object.keys(entries), ["META-INF/container.xml", "score.xml"]);
  const doc = parse(entries["score.xml"]);
  const score = doc.documentElement;
  const rights = one(one(score, "identification"), "rights");
  assert.equal(rights.textContent, mixedRights);
  rights.textContent = scoreRights;
  const creditFooters = children(score, "credit").filter((credit) => one(credit, "credit-type").textContent === "rights");
  assert.ok(creditFooters.length > 0);
  for (const footer of creditFooters) {
    const words = one(footer, "credit-words");
    assert.equal(words.textContent, mixedRights);
    words.textContent = scoreRights;
  }
  const lyricFont = elements(score, "lyric-font");
  assert.equal(lyricFont.length, 1);
  assert.equal(lyricFont[0].parentNode.localName, "defaults");
  lyricFont[0].parentNode.removeChild(lyricFont[0]);

  const parts = children(score, "part");
  assert.equal(parts.length, edition.labels.length);
  const midi = parseMidi(locked(edition, "mid"));
  assert.deepEqual(midi.header, { format: 1, numTracks: 9, ticksPerBeat: 480 });
  for (const [index, part] of parts.entries()) {
    const lyrics = elements(part, "lyric");
    assert.equal(lyrics.length, edition.labels[index]);
    const themes = lyrics.map((lyric) => {
      assert.equal(lyric.parentNode.localName, "note");
      assert.equal(lyric.getAttribute("color"), "#FF0000");
      assert.equal(one(lyric, "syllabic").textContent, "single");
      const text = one(lyric, "text").textContent;
      assert.match(text, /^[a-h]'?$/);
      lyric.parentNode.removeChild(lyric);
      return text;
    });
    let delta = 0;
    const removed = [];
    midi.tracks[index] = midi.tracks[index].flatMap((event) => {
      delta += event.deltaTime;
      if (event.type === "lyrics") {
        removed.push(event.text.trim());
        return [];
      }
      if ("text" in event) assert.equal(event.type, "trackName");
      const retained = { ...event, deltaTime: delta };
      delta = 0;
      return [retained];
    });
    assert.equal(delta, 0);
    assert.deepEqual(removed, themes);
  }
  assert.equal(elements(doc, "lyric").length, 0);
  entries["score.xml"] = xml(doc);
  const exported = edition.file === "andante-m41" ? "andante-m41-studio" : edition.file;
  publishZip(entries, exported + ".mxl");
  writeFileSync(join(output, edition.file + ".mid"), Uint8Array.from(writeMidi(midi)));
}

mkdirSync(output, { recursive: true });
for (const edition of editions) {
  stripProject(edition);
  stripExports(edition);
}
