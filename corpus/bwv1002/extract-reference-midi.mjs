import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseMidi, writeMidi } from "midi-file";

const source = new URL("musemeister-partita.reference.mid", import.meta.url);
const output = process.argv[2] ?? fileURLToPath(new URL("./", import.meta.url));
const bytes = readFileSync(source);
assert.equal(createHash("sha256").update(bytes).digest("hex"),
  "3f7e659a6ac5b5d2bde89c86377b6c4434101684eba34752f50041beb7f59838");
const midi = parseMidi(bytes);
assert.deepEqual(midi.header, { format: 1, numTracks: 1, ticksPerBeat: 480 });
assert.equal(midi.tracks.length, 1);
let tick = 0;
const events = midi.tracks[0].map((event) => ({ tick: tick += event.deltaTime, event }));

mkdirSync(output, { recursive: true });
for (const [id, start, end, firstPitch, attacks] of [
  ["sarabande-double", 745_320, 884_040, 71, 569],
  ["tempo-di-borea-double", 1_146_600, 1_407_480, 71, 1_108],
]) {
  let last = start;
  let count = 0;
  const active = new Map();
  const track = [];
  for (const { tick, event } of events) {
    if (tick < start || tick >= end) continue;
    if (event.type === "noteOn" && event.velocity > 0) {
      const key = `${event.channel}:${event.noteNumber}`;
      if (count === 0) assert.deepEqual([tick, event.noteNumber], [start, firstPitch], id);
      active.set(key, (active.get(key) ?? 0) + 1);
      count++;
    } else if (event.type === "noteOff" || event.type === "noteOn") {
      const key = `${event.channel}:${event.noteNumber}`;
      const notes = active.get(key) ?? 0;
      assert.ok(notes > 0, `${id} has an unmatched release at ${tick}`);
      if (notes === 1) active.delete(key);
      else active.set(key, notes - 1);
    }
    track.push({ ...event, deltaTime: tick - last });
    last = tick;
  }
  assert.equal(count, attacks, id);
  assert.equal(active.size, 0, `${id} cuts through an active note`);
  track.push({ deltaTime: end - last, type: "endOfTrack", meta: true });
  writeFileSync(join(output, `${id}.reference.mid`), Uint8Array.from(writeMidi({ header: midi.header, tracks: [track] })));
}
