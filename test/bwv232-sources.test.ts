import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { strFromU8, unzipSync } from "fflate";
import { DOMParser, onErrorStopParsing } from "@xmldom/xmldom";
import { sha256 } from "../scripts/corpus-baseline.js";
import { works } from "../scripts/corpus.js";

const directory = fileURLToPath(new URL("../../corpus/bwv232/", import.meta.url));
const read = (name: string) => readFileSync(join(directory, name));
const sequence: { part: string; section: string; source: string; movementId: string; title: string }[] =
  JSON.parse(read("sequence.json").toString());
const audit: Record<string, {
  original: { mscz: string; mxl: string; mid: string };
  annotations: string; anchors: string; removed: number;
  clean: { mscz: string; mxl: string; lyrics: number; figures: number };
}> = JSON.parse(read("audit.json").toString());

test("BWV 232 maps four parts to 25 listening positions without duplicating the Osanna source", () => {
  const parts = {
    I: "01 02 03 04 05 06 07a 07b 08 09a 09b",
    II: "10 11 12 13 14 15 16 17",
    III: "18",
    IV: "19 20 21 22 23",
  };
  assert.deepEqual(sequence.map(row => [row.part, row.section]),
    Object.entries(parts).flatMap(([part, sections]) => sections.split(" ").map(section => [part, section])));
  assert.equal(new Set(sequence.map(row => row.movementId)).size, 25);
  assert.equal(Object.keys(audit).length, 24);
  for (const row of sequence) {
    assert.match(row.movementId, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.equal(row.source, ["19", "21"].includes(row.section) ? "19,21" : row.section);
    assert.ok(Object.hasOwn(audit, row.source));
  }
  const work = works.find(w => w.workId === "bwv232");
  assert.ok(work);
  assert.deepEqual(work.movements.map(m => [m.movementId, m.title]),
    sequence.filter(s => ["03", "06", "10", "13", "14", "17"].includes(s.section)).map(s => [s.movementId, s.title]));
  let removed = 0, lyrics = 0, figures = 0;
  for (const entry of Object.values(audit)) {
    for (const digest of [...Object.values(entry.original), entry.anchors, entry.annotations, entry.clean.mscz, entry.clean.mxl]) {
      assert.match(digest, /^[0-9a-f]{64}$/);
    }
    assert.notEqual(entry.original.mscz, entry.clean.mscz);
    assert.notEqual(entry.original.mxl, entry.clean.mxl);
    removed += entry.removed;
    lyrics += entry.clean.lyrics;
    figures += entry.clean.figures;
  }
  assert.deepEqual([removed, lyrics, figures], [1745, 15563, 3651]);
});

const choruses = [
  ["06", "gratias", 485, ["Alla breve. [", "]"]],
  ["13", "incarnatus", 374, []],
  ["14", "crucifixus", 307, []],
  ["17", "confiteor", 1937, ["[", "]", "Adagio [", "]", "Vivace e Allegro [", "]"]],
] as const;

test("BWV 232 distributes the score alone and retains sung text, tempo and continuo notation", () => {
  for (const [code, project, score, count] of [
    ["03", "kyrie-ii", "Bach_BWV.232_03", 603],
    ["03", "kyrie-revised", "kyrie-revised", 603],
    ["03", "kyrie-revised", "kyrie-ii", 603],
    ["10", "credo-studio", "credo-studio", 484],
    ["10", "credo", "credo", 485],
    ...choruses.flatMap(([code, name, lyrics]) =>
      [name + "-studio", name].map(file => [code, file, file, lyrics] as const)),
  ] as const) {
    const mscz = read(project + ".mscz"), mxl = read(score + ".mxl");
    if (project === "kyrie-ii" || project.endsWith("-studio")) {
      assert.equal(sha256(mscz), audit[code].clean.mscz);
      assert.equal(sha256(mxl), audit[code].clean.mxl);
    }
    const files = unzipSync(mscz);
    assert.deepEqual(Object.keys(files).sort(), [
      "Bach_BWV.232_" + code + ".mscx", "META-INF/container.xml", "audiosettings.json",
      "automation.json", "score_style.mss", "viewsettings.json",
    ]);
    const music = unzipSync(mxl);
    assert.deepEqual(Object.keys(music).sort(), ["META-INF/container.xml", "score.xml"]);
    for (const bytes of [...Object.values(files), ...Object.values(music)]) {
      assert.doesNotMatch(strFromU8(bytes), /Thumbnails\/|Annotations:|CC-By-SA|Hauptstimme|#FF0000/i);
    }
    const parser = new DOMParser({ onError: onErrorStopParsing });
    const xml = parser.parseFromString(strFromU8(music["score.xml"]), "application/xml");
    const source = parser.parseFromString(strFromU8(files["Bach_BWV.232_" + code + ".mscx"]), "application/xml");
    assert.equal(source.getElementsByTagName("StaffText").length, 0);
    assert.equal(source.getElementsByTagName("Lyrics").length, count);
    assert.equal(xml.getElementsByTagName("lyric").length, count);
    assert.equal(xml.getElementsByTagName("figured-bass").length, audit[code].clean.figures);
    assert.equal(xml.getElementsByTagName("rights")[0].textContent, "CC0 1.0 Universal");
    assert.deepEqual(Array.from(xml.getElementsByTagName("words"), w => w.textContent),
      choruses.find(([id]) => code === id)?.[3] ?? [code === "03" ? "Alla breve [" : "[", "]"]);
  }
  assert.equal(sha256(read("kyrie-studio.mid")), audit["03"].original.mid);
  assert.equal(sha256(read("credo-studio.mid")), audit["10"].original.mid);
  for (const [code, name] of choruses) assert.equal(sha256(read(name + "-studio.mid")), audit[code].original.mid);
});

test("the score-only Mass controls reproduce all six corrected projects and the measured Kyrie score", () => {
  const output = mkdtempSync(join(tmpdir(), "js-bach-mass-"));
  try {
    execFileSync(process.execPath, [join(directory, "prepare-credo.mjs"), output]);
    execFileSync(process.execPath, [join(directory, "prepare-kyrie.mjs"), output]);
    execFileSync(process.execPath, [join(directory, "prepare-choruses.mjs"), output]);
    for (const file of [...choruses.map(([, name]) => name + ".mscz"), "credo.mscz", "kyrie-revised.mscz", "kyrie-ii.mxl"]) {
      assert.deepEqual(readFileSync(join(output, file)), read(file), file);
    }
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});
