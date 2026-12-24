import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const python=process.env.JS_BACH_SOURCE_PYTHON;
const lilypond=process.env.JS_BACH_SOURCE_LILYPOND;
const dir=(bwv:number)=>fileURLToPath(new URL(`../../corpus/bwv${bwv}/`,import.meta.url));
for(const b of [604,605,606,609,610]){
  test(`BWV ${b} regenerates the archived MusicXML from the original LilyPond and pinned snapshot`, {skip:!(python&&lilypond)},()=>{
    const tmp=mkdtempSync(join(tmpdir(),"js-bach-christmas-"));
    try {
      const output=join(tmp,"score.mxl");
      const args=[join(dir(b),"convert-chorale.py"),...(b===610?[]:[String(b)]),output,"--lilypond",lilypond!];
      execFileSync(python!,args);
      assert.deepEqual(readFileSync(output),readFileSync(join(dir(b),"chorale.mxl")));
    }finally{rmSync(tmp,{recursive:true,force:true})}
  });
  test(`BWV ${b} reproduces the locked reference from the original MIDI registration`,()=>{
    if(b===609){
      assert.deepEqual(readFileSync(join(dir(b),"bwv609.mid")),readFileSync(join(dir(b),"chorale.reference.mid")));
      return;
    }
    const tmp=mkdtempSync(join(tmpdir(),"js-bach-christmas-midi-"));
    try{
      const output=join(tmp,"reference.mid");
      execFileSync(process.execPath,[join(dir(b),"normalize-midi.mjs"),...(b===604||b===605?[String(b)]:[]),output]);
      assert.deepEqual(readFileSync(output),readFileSync(join(dir(b),"chorale.reference.mid")));
    }finally{rmSync(tmp,{recursive:true,force:true})}
  });
}
