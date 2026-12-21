import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const output = process.argv[2] ?? fileURLToPath(new URL("./", import.meta.url));
const audit = JSON.parse(readFileSync(new URL("audit.json", import.meta.url)));
const children = (node, tag) => Array.from(node.children).filter(e => e.localName === tag);
function one(node, tag) {
  const list = children(node, tag);
  assert.equal(list.length, 1, tag);
  return list[0];
}
function replace(node, tag, from, to) {
  const field = one(node, tag);
  assert.equal(field.textContent, String(from));
  field.textContent = String(to);
}

// These are zero-based chord indices within the named bar, excluding rests.
// The Studio controls keep all native articulation and playback settings.
function revise(code, name, edit) {
  const input = readFileSync(new URL(name + "-studio.mscz", import.meta.url));
  assert.equal(createHash("sha256").update(input).digest("hex"), audit[code].clean.mscz);
  const files = unzipSync(input);
  const score = "Bach_BWV.232_" + code + ".mscx";
  const doc = new DOMParser({ onError: onErrorStopParsing }).parseFromString(strFromU8(files[score]), "application/xml");
  const staves = children(one(doc.documentElement, "Score"), "Staff");
  function chord(part, bar, index) {
    const measure = children(staves[part - 1], "Measure")[bar - 1];
    return children(one(measure, "voice"), "Chord")[index];
  }
  function pitch(part, bar, index, before, after, oldTpc, newTpc) {
    const note = one(chord(part, bar, index), "Note");
    replace(note, "pitch", before, after);
    replace(note, "tpc", oldTpc, newTpc);
  }
  function text(part, bar, index, before, after) {
    replace(one(chord(part, bar, index), "Lyrics"), "text", before, after);
  }
  function position(part, bar, index, syllable, before, after) {
    const lyric = one(chord(part, bar, index), "Lyrics");
    const value = one(lyric, "text");
    assert.equal(value.textContent, syllable);
    if (before === "single") {
      assert.equal(children(lyric, "syllabic").length, 0);
      lyric.insertBefore(doc.createElement("syllabic"), value).textContent = after;
    } else if (after === "single") {
      const field = one(lyric, "syllabic");
      assert.equal(field.textContent, before);
      lyric.removeChild(field);
    } else replace(lyric, "syllabic", before, after);
  }
  edit({ pitch, text, position, chord });
  files[score] = strToU8(new XMLSerializer().serializeToString(doc));
  writeFileSync(join(output, name + ".mscz"), zipSync(files, { level: 9, mtime: new Date(2000, 0, 1) }));
}

mkdirSync(output, { recursive: true });
revise("06", "gratias", ({ position }) => {
  // BGA VI p. 86. Separate agimus and tibi.
  position(15, 11, 3, "mus", "middle", "end");
  position(15, 11, 4, "ti", "middle", "begin");
});
revise("13", "incarnatus", ({ pitch, text, chord }) => {
  // BGA VI p. 184. Keep the staccato on the first F sharp in both violins.
  for (const part of [1, 2]) pitch(part, 31, 0, 79, 78, 15, 20);
  text(6, 25, 0, "es,", "est,");
  // BGA VI p. 185. Restore the continuo slur over F♯3–G3 with the same
  // eighth-note span as the following bar, without copying its element ID.
  for (const [index, key] of [[1, 54], [2, 55]]) {
    const target = chord(8, 46, index);
    const note = one(target, "Note");
    assert.equal(one(note, "pitch").textContent, String(key));
    assert.equal(children(target, "Spanner").length, 0);
    const arc = one(chord(8, 47, index), "Spanner").cloneNode(true);
    assert.equal(arc.getAttribute("type"), "Slur");
    if (index === 1) {
      const slur = one(arc, "Slur");
      slur.removeChild(one(slur, "eid"));
    }
    target.insertBefore(arc, note);
  }
});
revise("14", "crucifixus", ({ pitch, position }) => {
  // BGA VI pp. 187–189. Third minim in traverso I and the boundary pro / nobis.
  pitch(1, 21, 2, 76, 72, 18, 14);
  position(6, 40, 1, "pro", "begin", "single");
  position(6, 41, 0, "no", "middle", "begin");
});
revise("17", "confiteor", ({ text, position }) => {
  // Keep each syllable attached to its original note through the tempo changes.
  text(12, 36, 0, "nam", "num");
  text(12, 44, 0, "ram,", "rum,");
  text(12, 64, 0, "mi", "mis");
  text(12, 155, 0, "num.", "rum.");
  text(12, 213, 3, "vem", "ven");
  text(13, 132, 2, "ti", "tu");
  text(13, 231, 1, "ve", "ven");
  text(15, 228, 0, "vit", "vi");
  position(13, 197, 2, "cti", "begin", "middle");
  position(13, 218, 5, "cu", "begin", "middle");
  position(14, 72, 1, "ca", "begin", "middle");
  position(14, 216, 5, "cu", "begin", "middle");
  position(14, 222, 1, "men,", "single", "end");
  position(15, 146, 0, "rum,", "single", "end");
  position(15, 232, 1, "ri", "single", "end");
  position(16, 244, 4, "men,", "single", "end");
});
