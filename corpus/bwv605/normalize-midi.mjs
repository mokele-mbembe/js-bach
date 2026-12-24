// Historical Mutopia organ registration names are reused in the original LilyPond
// (`right`, `left`). The reference contains transposed registration notes routed
// into the nominal untransposed tracks. Remove only proven native octave duplicates
// (identical start/end in same physical stream) and two locked 605 anchors where
// the lower pitch has a merged hold. Do not add notes or change any native timing.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {parseMidi,writeMidi} from "midi-file";
const b=Number(process.argv[2]);assert.ok(b===604||b===605);
const source=new URL(`./bwv${b}.mid`,import.meta.url);
const m=parseMidi(readFileSync(source));
assert.equal(m.header.ticksPerBeat,384);assert.equal(m.tracks.length,8);
function intervals(track){
 let tick=0;const active=new Map(),notes=[];
 for(const [idx,e] of track.entries()){
  tick+=e.deltaTime;
  if(e.type!=="noteOn"&&e.type!=="noteOff")continue;
  const k=e.channel+":"+e.noteNumber;
  if(e.type==="noteOn"&&e.velocity){const q=active.get(k)??[];q.push([tick,idx]);active.set(k,q);}
  else{const q=active.get(k)??[];assert.ok(q.length,"unmatched native note-off");const [start,on]=q.shift();notes.push({start,pitch:e.noteNumber,end:tick,on,off:idx,channel:e.channel});}
 }
 assert.ok([...active.values()].every(q=>q.length===0));
 return notes;
}
const pitchKey=(n,shift=0)=>[n.start,n.pitch+shift,n.end].join(":");
for(const [idx,shift] of [[6,-12],[7,12]])assert.deepEqual(intervals(m.tracks[idx]).map(n=>pitchKey(n,shift)).sort(),intervals(m.tracks[5]).map(n=>pitchKey(n)).sort());
const extraAnchors=b===605?[
 {track:1,start:34368,pitch:72,end:34560,lower:[34176,60,34560]},
 {track:3,start:23952,pitch:67,end:24000,lower:[23808,55,24096]}
]:[];
const counts=b===604?{1:20,3:7}:{1:95,3:28};
const tracks=[0,1,3,5].map(idx=>{
 const track=m.tracks[idx];if(idx===0||idx===5)return track;
 const notes=intervals(track),remove=new Set();
 for(const n of notes){
  const pair=notes.find(low=>low.channel===n.channel&&low.start===n.start&&low.pitch===n.pitch-12&&low.end===n.end);
  if(pair){remove.add(n.on);remove.add(n.off);}
 }
 for(const a of extraAnchors.filter(a=>a.track===idx)){
  const hits=notes.filter(n=>n.start===a.start&&n.pitch===a.pitch&&n.end===a.end);
  assert.equal(hits.length,1);
  assert.ok(notes.some(n=>n.start===a.lower[0]&&n.pitch===a.lower[1]&&n.end===a.lower[2]),"missing native merged lower hold");
  remove.add(hits[0].on);remove.add(hits[0].off);
 }
 assert.equal(remove.size/2,counts[idx],`track ${idx} registration count`);
 let carry=0;
 const filtered=track.flatMap((e,i)=>{
  carry+=e.deltaTime;if(remove.has(i))return [];
  const out={...e,deltaTime:carry};carry=0;return [out];
 });
 assert.equal(carry,0);intervals(filtered);
 return filtered;
});
const normalized=Uint8Array.from(writeMidi({header:{...m.header,numTracks:tracks.length},tracks}));
writeFileSync(process.argv[3],normalized);