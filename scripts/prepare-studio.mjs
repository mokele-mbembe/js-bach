import assert from "node:assert/strict";
import { parseMidi, writeMidi } from "midi-file";

// These Studio 4.7.7 solo string exports use one track, port 0. Carry
// the initial instrument setup into later movements, excluding CC2
// which Studio emits with each note. A repeated key may be implicit.
export function prepareMidi(rawBytes, start, end, expectedAttacks) {
  const { header, tracks: [source] } = parseMidi(rawBytes);
  assert.deepEqual(header, { format: 1, numTracks: 1, ticksPerBeat: 480 });
  const setup = [];
  const body = [];
  const opening = new Set();
  const active = new Map();
  let priorKey;
  let tick = 0;
  let previous = start;
  let attacks = 0;
  for (const event of source) {
    tick += event.deltaTime;
    if (tick >= end) break;
    if (event.type === "portPrefix") assert.equal(event.port, 0);
    if (event.type === "noteOn" || event.type === "noteOff") {
      const key = event.channel + ":" + event.noteNumber;
      if (event.type === "noteOn" && event.velocity > 0) {
        assert.ok(!active.has(key), `Overlapping note ${key} at ${tick}`);
        active.set(key, tick);
        if (tick >= start) attacks++;
      } else {
        // Some earlier movements contain stray releases. Every release
        // inside this window must have its own positive-length interval.
        if (tick >= start) {
          const onset = active.get(key);
          assert.ok(onset >= start && onset < tick, `Invalid release of ${key} at ${tick}`);
        }
        active.delete(key);
      }
    }
    if (tick < start) {
      if (event.type === "keySignature") priorKey = event;
      if (["trackName", "programChange", "portPrefix"].includes(event.type) ||
          (event.type === "controller" && event.controllerType !== 2)) {
        assert.equal(tick, 0);
        setup.push(event);
      }
      continue;
    }
    if (tick === start) opening.add(event.type);
    body.push({ ...event, deltaTime: tick - previous });
    previous = tick;
  }
  assert.equal(attacks, expectedAttacks);
  assert.equal(active.size, 0, "A note crosses the end of the movement");
  assert.ok(opening.has("timeSignature") && opening.has("setTempo"));
  if (!opening.has("keySignature")) {
    assert.ok(priorKey);
    setup.push({ ...priorKey, deltaTime: 0 });
  }
  body.push({ deltaTime: end - previous, type: "endOfTrack", meta: true });
  return Uint8Array.from(writeMidi({ header, tracks: [[...setup, ...body]] }));
}
