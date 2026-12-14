import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { parseMidi, writeMidi } from "midi-file";

const source = new URL("./", import.meta.url);
const output = process.argv[2] ?? fileURLToPath(source);
const parser = new DOMParser({ onError: onErrorStopParsing });

function readLocked(file, hash) {
  const bytes = readFileSync(new URL(file, source));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), hash, file);
  return bytes;
}

function children(element, name) {
  return Array.from(element.children).filter((child) => child.localName === name);
}

function singleChild(element, name) {
  const [child, extra] = children(element, name);
  assert.ok(child && !extra, `Expected one ${name} under ${element.localName}`);
  return child;
}

function removeGigaPadding(measures) {
  for (const measure of measures) {
    const backup = singleChild(measure, "backup");
    const [rest, extra] = children(measure, "note").filter((note) => singleChild(note, "staff").textContent === "2");
    assert.ok(rest && !extra);
    assert.equal(singleChild(rest, "voice").textContent, "5");
    assert.equal(singleChild(rest, "rest").getAttribute("measure"), "yes");
    assert.equal(singleChild(rest, "duration").textContent, "288");
    assert.equal(singleChild(backup, "duration").textContent, "288");
    measure.removeChild(rest);
    measure.removeChild(backup);
  }

  const first = measures[0];
  const last = measures.at(-1);
  const leading = children(first, "note");
  assert.deepEqual(leading.map((note) => singleChild(note, "duration").textContent), ["192", "48", "24", "24"]);
  assert.equal(singleChild(singleChild(leading[3], "pitch"), "step").textContent, "A");
  const trailing = children(last, "note").at(-1);
  assert.equal(singleChild(trailing, "duration").textContent, "24");
  for (const [bar, rests] of [[first, leading.slice(0, 3)], [last, [trailing]]]) {
    for (const rest of rests) {
      singleChild(rest, "rest");
      bar.removeChild(rest);
    }
    bar.setAttribute("implicit", "yes");
  }
}

function prepareScore({ id, title, input, scoreHash, measureCount, range, firstNumber, finalNumber, divisions, beats, beatType }) {
  const entries = unzipSync(readLocked(`${input}.mxl`, scoreHash));
  const container = parser.parseFromString(strFromU8(entries["META-INF/container.xml"]), "application/xml");
  const [rootfile] = container.getElementsByTagName("rootfile");
  const xmlPath = rootfile.getAttribute("full-path");
  const document = parser.parseFromString(strFromU8(entries[xmlPath]), "application/xml");
  const root = document.documentElement;
  const part = singleChild(root, "part");
  assert.equal(part.getAttribute("id"), "P1");
  const measures = children(part, "measure");
  assert.equal(measures.length, measureCount);
  const selected = measures.slice(...range);
  const [first] = selected;
  assert.deepEqual([first.getAttribute("number"), selected.at(-1).getAttribute("number")], [firstNumber, finalNumber]);
  const firstAttributes = singleChild(first, "attributes");
  const originalAttributes = singleChild(measures[0], "attributes");
  const meter = singleChild(firstAttributes, "time");
  assert.deepEqual([singleChild(meter, "beats").textContent, singleChild(meter, "beat-type").textContent], [beats, beatType]);
  assert.ok(measures.slice(1, range[0]).every((measure) =>
    !["key", "clef", "staves"].some((tag) => measure.getElementsByTagName(tag).length)));
  if (!children(firstAttributes, "divisions").length) {
    firstAttributes.insertBefore(singleChild(originalAttributes, "divisions").cloneNode(true), meter);
  }
  assert.equal(singleChild(firstAttributes, "divisions").textContent, divisions);
  const key = singleChild(originalAttributes, "key");
  assert.equal(singleChild(key, "fifths").textContent, "-1");
  firstAttributes.insertBefore(key.cloneNode(true), meter);
  const clef = children(originalAttributes, "clef")[0].cloneNode(true);
  assert.equal(singleChild(clef, "sign").textContent, "G");
  assert.equal(singleChild(clef, "line").textContent, "2");
  clef.removeAttribute("number");
  firstAttributes.appendChild(clef);
  if (id === "giga") {
    assert.equal(singleChild(originalAttributes, "staves").textContent, "2");
    assert.equal(selected.flatMap((measure) => Array.from(measure.getElementsByTagName("repeat"))).length, 0);
    removeGigaPadding(selected);
  }

  const movementTitle = document.createElement("movement-title");
  movementTitle.textContent = title;
  root.insertBefore(movementTitle, singleChild(root, "identification"));
  for (const [index, bar] of measures.entries()) {
    if (index < range[0] || index >= range[1]) part.removeChild(bar);
  }
  return zipSync({
    "META-INF/container.xml": entries["META-INF/container.xml"],
    [xmlPath]: strToU8(new XMLSerializer().serializeToString(document)),
  }, { mtime: new Date(2000, 0, 1), level: 9 });
}

function prepareMidi({ id, input, midiHash, window: [start, end], firstPitches, nativeAttacks, pause }) {
  const midi = parseMidi(readLocked(`${input}.mid`, midiHash));
  assert.equal(midi.header.format, 1);
  assert.equal(midi.header.ticksPerBeat, 480);
  const first = [];
  let attacks = 0;
  const tracks = midi.tracks.map((track) => {
    const result = [];
    const inherited = new Map();
    const active = new Map();
    let tick = 0;
    let previous = start;
    let skipped = 0;
    let started = false;
    let port = 0;
    for (const event of track) {
      tick += event.deltaTime;
      if (event.type === "portPrefix") port = event.port;
      if (tick < start) {
        if (["trackName", "setTempo", "timeSignature", "portPrefix"].includes(event.type)) {
          inherited.set(event.type, { ...event, deltaTime: 0 });
        } else if (event.type === "programChange") {
          inherited.set(`${event.type}:${port}:${event.channel}`, { ...event, deltaTime: 0 });
        }
        continue;
      }
      if (tick >= end || event.type === "endOfTrack") break;
      if (!started) {
        // The Corrente supplies its own meter and tempo at the pickup.
        if (id === "corrente") {
          inherited.delete("timeSignature");
          inherited.delete("setTempo");
        }
        result.push(...inherited.values());
        started = true;
      }
      if (pause && pause.start <= tick && tick < pause.end) {
        // The only event between the two passes is the exporter's temporary tempo.
        assert.equal(active.size, 0);
        assert.equal(skipped, 0);
        assert.deepEqual([tick, event.type, event.microsecondsPerBeat], [pause.start, "setTempo", pause.tempo]);
        skipped = pause.end - pause.start;
        continue;
      }
      if (event.type === "noteOn" || event.type === "noteOff") {
        const key = `${port}:${event.channel}:${event.noteNumber}`;
        const open = active.get(key) ?? 0;
        if (event.type === "noteOn" && event.velocity > 0) {
          if (tick === start) first.push(event.noteNumber);
          active.set(key, open + 1);
          attacks++;
        } else {
          assert.ok(open > 0, `Unexpected note release at ${tick} in ${input}`);
          if (open === 1) active.delete(key);
          else active.set(key, open - 1);
        }
      }
      result.push({ ...event, deltaTime: tick - skipped - previous });
      previous = tick - skipped;
    }
    assert.equal(skipped, pause ? pause.end - pause.start : 0);
    assert.equal(active.size, 0, `Excerpt of ${input} has an active note at its end`);
    result.push({ deltaTime: end - skipped - previous, type: "endOfTrack", meta: true });
    return result;
  });
  assert.equal(attacks, nativeAttacks);
  assert.deepEqual(first.sort((a, b) => a - b), firstPitches);
  return Uint8Array.from(writeMidi({ header: midi.header, tracks }));
}

const plans = [
  {
    id: "corrente", title: "Corrente", input: "musemeister-partita",
    scoreHash: "92c89fa412e2d2cd6d0ae8f6b9c8901833c6fe05b48bd3e680e33c0c43673ffa",
    midiHash: "2309207789b9cd9ad7d7082fe395dd6990ccf3050757905e1e2536fc0adba831",
    measureCount: 419, range: [34, 90], firstNumber: "0", finalNumber: "54", divisions: "24", beats: "3", beatType: "4",
    window: [123_120, 280_080], firstPitches: [69], nativeAttacks: 872,
    pause: { start: 235_440, end: 236_880, tempo: 1_000_000 },
  },
  {
    id: "sarabanda", title: "Sarabanda", input: "musemeister-partita",
    scoreHash: "92c89fa412e2d2cd6d0ae8f6b9c8901833c6fe05b48bd3e680e33c0c43673ffa",
    midiHash: "2309207789b9cd9ad7d7082fe395dd6990ccf3050757905e1e2536fc0adba831",
    measureCount: 419, range: [90, 120], firstNumber: "1", finalNumber: "28", divisions: "24", beats: "3", beatType: "4",
    window: [281_520, 356_400], firstPitches: [62, 69, 74, 77], nativeAttacks: 642,
  },
  {
    id: "giga", title: "Giga", input: "verits99-partita",
    scoreHash: "5e8d4df2380e6603a9ddfde1bbcea4681cc0ce2c882a390a899b8f036ae3a168",
    midiHash: "ac6f2fb43ac0455ed0ee23f09896bf8afa54ea2377b62444a20ef2087ed0f89f",
    measureCount: 565, range: [227, 308], firstNumber: "227", finalNumber: "307", divisions: "48", beats: "12", beatType: "8",
    window: [358_920, 589_320], firstPitches: [69], nativeAttacks: 1_816,
  },
];
mkdirSync(output, { recursive: true });
for (const plan of plans) {
  writeFileSync(join(output, `${plan.id}.mxl`), prepareScore(plan));
  writeFileSync(join(output, `${plan.id}.reference.mid`), prepareMidi(plan));
}
