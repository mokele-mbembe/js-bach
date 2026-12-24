import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const python = process.env.JS_BACH_SOURCE_PYTHON;
const lilypond = process.env.JS_BACH_SOURCE_LILYPOND;
const dir = (bwv: number) => fileURLToPath(new URL(`../../corpus/bwv${bwv}/`, import.meta.url));

for (const b of [603, 604, 605, 606, 609, 610]) {
  test(`BWV ${b} regenerates the archived MusicXML from the locked LilyPond and pinned event snapshot`, { skip: !(python && lilypond) }, () => {
    const tmp = mkdtempSync(join(tmpdir(), "js-bach-christmas-"));
    try {
      const output = join(tmp, "score.mxl");
      const args = [join(dir(b), "convert-chorale.py"), ...(b === 603 || b === 610 ? [] : [String(b)]), output, "--lilypond", lilypond!];
      execFileSync(python!, args);
      assert.deepEqual(readFileSync(output), readFileSync(join(dir(b), "chorale.mxl")));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
}

test("BWV 603 reproduces the locked reference MIDI directly from the public-domain LilyPond score", { skip: !lilypond }, () => {
  const tmp = mkdtempSync(join(tmpdir(), "js-bach-bwv603-midi-"));
  try {
    const prefix = join(tmp, "bwv603");
    execFileSync(lilypond!, ["-dno-print-pages", "-o", prefix, join(dir(603), "bwv603.ly")], { stdio: "pipe" });
    assert.deepEqual(readFileSync(`${prefix}.midi`), readFileSync(join(dir(603), "chorale.reference.mid")));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

for (const b of [604, 605, 606, 609, 610]) {
  test(`BWV ${b} reproduces the locked reference from the original MIDI registration`, () => {
    const tmp = mkdtempSync(join(tmpdir(), "js-bach-christmas-midi-"));
    try {
      const output = join(tmp, "reference.mid");
      execFileSync(process.execPath, [join(dir(b), "normalize-midi.mjs"), ...(b === 604 || b === 605 ? [String(b)] : []), output]);
      assert.deepEqual(readFileSync(output), readFileSync(join(dir(b), "chorale.reference.mid")));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
}

for (const [b, number] of [[607, 19759990], [608, 19760464], [611, 19789660], [612, 19789987]] as const) {
  test(`BWV ${b} regenerates the revised and routed Studio projects and three-staff organ MusicXML`, () => {
    const tmp = mkdtempSync(join(tmpdir(), `js-bach-bwv${b}-`));
    try {
      execFileSync(process.execPath, [join(dir(b), "prepare-chorale.mjs"), tmp]);
      for (const file of [`revised-${number}.mscz`, `routed-${number}.mscz`, "chorale.mxl"]) {
        assert.deepEqual(readFileSync(join(tmp, file)), readFileSync(join(dir(b), file)), `BWV ${b} ${file}`);
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
}
