// Mutopia #705's single score block used bass_8 and contrabass at 16' pitch.
// Normalize only the note numbers on physical pedal track 3 to BGA 8' written pitch; retain all timings.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {parseMidi,writeMidi} from "midi-file";
const m=parseMidi(readFileSync(new URL("./bwv609.mid",import.meta.url)));
assert.equal(m.header.ticksPerBeat,384);
assert.equal(m.tracks.length,4);
assert.equal(m.tracks[3].find(e=>e.type==="trackName")?.text,"pedal");
m.tracks[3]=m.tracks[3].map(e=>e.type==="noteOn"||e.type==="noteOff"?{...e,noteNumber:e.noteNumber+12}:e);
assert.ok(m.tracks[3].every(e=>!("noteNumber" in e)||e.noteNumber<=127));
writeFileSync(process.argv[2]??new URL("./chorale.reference.mid",import.meta.url),Uint8Array.from(writeMidi(m)));
