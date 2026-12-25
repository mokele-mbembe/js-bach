// Normalize Mutopia #706's physical organ registration tracks without changing any note timing.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {parseMidi,writeMidi} from "midi-file";
const input=parseMidi(readFileSync(new URL("./bwv610.mid",import.meta.url)));
assert.equal(input.header.ticksPerBeat,384);
assert.equal(input.tracks.length,7);
function intervals(track){
 let tick=0;const queue=new Map(),notes=[];
 for(const e of track){
  tick+=e.deltaTime;
  if(e.type!=="noteOn"&&e.type!=="noteOff")continue;
  const key=e.channel+":"+e.noteNumber;
  if(e.type==="noteOn"&&e.velocity){const a=queue.get(key)??[];a.push(tick);queue.set(key,a)}
  else {const a=queue.get(key)??[];assert.ok(a.length,"unpaired release");notes.push([a.shift(),e.noteNumber,tick]);}
 }
 assert.ok([...queue.values()].every(a=>a.length===0),"unpaired attack");
 return notes.sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);
}
assert.deepEqual(intervals(input.tracks[1]),intervals(input.tracks[2]),"soprano registration duplicate");
assert.deepEqual(intervals(input.tracks[5]),intervals(input.tracks[6]),"pedal registration duplicate");
const tracks=[0,1,3,4,5].map(i=>input.tracks[i].map(e=>
 i===5&&(e.type==="noteOn"||e.type==="noteOff")?{...e,noteNumber:e.noteNumber+12}:e));
assert.ok(tracks[4].every(e=>!("noteNumber" in e)||e.noteNumber<=127));
const output=Uint8Array.from(writeMidi({header:{...input.header,numTracks:tracks.length},tracks}));
writeFileSync(process.argv[2]??new URL("./chorale.reference.mid",import.meta.url),output);