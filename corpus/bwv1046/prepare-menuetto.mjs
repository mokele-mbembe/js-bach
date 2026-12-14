import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { parseMidi, writeMidi } from "midi-file";

const output = process.argv[2] ?? fileURLToPath(new URL("./", import.meta.url));
const elements = (node, tag) => Array.from(node.getElementsByTagName(tag));
function locked(file, digest) {
  const bytes = readFileSync(new URL(file, import.meta.url));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), digest, file);
  return bytes;
}

function menuettoScore() {
  const zip = unzipSync(locked("verits99-5856348.mxl", "10c7fcccc9b5f257e89f7cadadf585d0f5cc697f548f94c8b5a5e053f86db192"));
  const member = "QmbBwXeQbDgTbHZg3aB6n2bXUhpVs9ZSMDX3awLdtEk9UU.xml";
  assert.deepEqual(Object.keys(zip), ["META-INF/container.xml", member]);
  const score = new DOMParser({ onError: onErrorStopParsing }).parseFromString(strFromU8(zip[member]), "application/xml");
  const title = score.createElement("movement-title");
  title.textContent = "Menuetto – Trio I – Polacca – Trio II";
  score.documentElement.insertBefore(title, elements(score, "identification")[0]);
  const parts = elements(score, "part");
  assert.deepEqual(parts.map((part) => part.getAttribute("id")), Array.from({ length: 12 }, (_, i) => `P${i + 1}`));
  for (const part of parts) {
    const bars = elements(part, "measure");
    assert.equal(bars.length, 444);
    const starts = bars.flatMap((bar, i) => i >= 247 && bar.getAttribute("number") === "1" ? [i] : []);
    assert.deepEqual(starts, [247, 274, 304, 328, 363, 387, 420]);
    const [first] = elements(bars[247], "attributes");
    // The written meter, divisions and transposition restart in each dance.
    // Key and clef are inherited from movement I on all twelve staves.
    for (const [kind, before] of [["key", "time"], ["clef", "transpose"]]) {
      const declarations = elements(part, kind);
      assert.equal(declarations.length, 1);
      assert.ok(bars[0].contains(declarations[0]));
      first.insertBefore(declarations[0].cloneNode(true), elements(first, before)[0] ?? null);
    }
    for (const bar of bars.slice(0, 247)) part.removeChild(bar);
    assert.equal(elements(part, "repeat").length, 16);
    assert.equal(elements(part, "ending").length, 28);
  }
  // Preserve the otherwise flattened articulations on their original notes.
  for (const [kind, count] of [["detached-legato", 360], ["tenuto", 5], ["staccatissimo", 84]]) {
    const marks = elements(score, kind);
    assert.equal(marks.length, count);
    for (const mark of marks) {
      const wrapper = mark.parentNode;
      assert.equal(wrapper.localName, "articulations");
      assert.equal(wrapper.parentNode.localName, "notations");
      assert.equal(wrapper.children.length, 1);
      assert.equal(wrapper.attributes.length + mark.attributes.length + mark.textContent.length, 0);
      const label = score.createElement("other-notation");
      label.setAttribute("type", "single");
      label.textContent = kind;
      wrapper.parentNode.replaceChild(label, wrapper);
    }
  }
  zip[member] = strToU8(new XMLSerializer().serializeToString(score));
  return zipSync(zip, { level: 9, mtime: new Date(2000, 0, 1) });
}

// Each of the seven sections has its own written visits. Only the six silent
// separators between sections are omitted, including exactly one tempo apiece.
const pauses = [
  [469440, 470880, 333333], [551520, 552960, 333333], [587520, 587760, 2000000],
  [633840, 635280, 333333], [669840, 670800, 500000], [732240, 733680, 333333],
];
const attacks = [602, 570, 1220, 868, 370, 688, 780, 1142, 792, 694, 729, 729];

function menuettoTrack(source, index) {
  const prefixes = source.filter((event) => event.type === "portPrefix");
  assert.deepEqual([...new Set(prefixes.map((e) => e.port))], [index < 9 ? 0 : 1]);
  const track = [{ ...prefixes[0], deltaTime: 0 }];
  const active = new Set();
  const removed = [];
  let tick = 0;
  let last = 0;
  let count = 0;
  for (const event of source) {
    tick += event.deltaTime;
    if (event.type === "portPrefix") assert.equal(tick, 0);
    if (tick < 400320) {
      if (tick >= 398880) assert.ok(event.type !== "noteOn" && event.type !== "noteOff");
      continue;
    }
    const gap = pauses.find(([start, end]) => start <= tick && tick < end);
    if (gap) {
      assert.equal(active.size, 0);
      assert.equal(event.type, "setTempo");
      removed.push([tick, event.microsecondsPerBeat]);
      continue;
    }
    if (event.type === "noteOn" || event.type === "noteOff") {
      const key = `${event.channel}:${event.noteNumber}`;
      if (event.type === "noteOn" && event.velocity > 0) {
        assert.ok(!active.has(key), `Overlapping MIDI pitch at ${tick}`);
        active.add(key);
        count++;
      } else {
        assert.ok(active.delete(key), `Unmatched MIDI release at ${tick}`);
      }
    }
    const skipped = pauses.reduce((n, [a, b]) => n + (tick >= b ? b - a : 0), 0);
    const local = tick - 400320 - skipped;
    track.push({ ...event, deltaTime: local - last });
    last = local;
  }
  assert.deepEqual(removed, index === 0 ? pauses.map(([start, , tempo]) => [start, tempo]) : []);
  assert.equal(count, attacks[index]);
  assert.equal(active.size, 0);
  assert.equal(track.at(-1).type, "endOfTrack");
  assert.equal(last, 360960);
  return track;
}

const midi = parseMidi(locked("verits99-5856348.mid", "5a760f7f0f2d6d411897604de5dc9f2d60e0042a6d9a0d4df3a8fd9324451ba2"));
assert.deepEqual(midi.header, { format: 1, numTracks: 12, ticksPerBeat: 480 });
const tracks = midi.tracks.map(menuettoTrack);
const score = menuettoScore();
mkdirSync(output, { recursive: true });
writeFileSync(join(output, "menuetto.mxl"), score);
writeFileSync(join(output, "menuetto.reference.mid"), Uint8Array.from(writeMidi({ header: midi.header, tracks })));
