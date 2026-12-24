import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { DOMParser, onErrorStopParsing, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const here = new URL("./", import.meta.url);
const sha256 = data => createHash("sha256").update(data).digest("hex");

// BGA XXXVI p. 133 places the small parenthesized sharp under the mordent.
// Restore B3 as the principal and put the sharp on the silent A3 cue,
// exactly as the same two Note elements are encoded in bar 22.
function correctedProject() {
  const bytes = readFileSync(new URL("original-5737553.mscz", here));
  assert.equal(sha256(bytes), "180638e8013619e60073397d391f5287efaed31bcd508429ec7fd54096b20743");
  const files = unzipSync(bytes);
  const name = "temp_32974.mscx";
  const doc = new DOMParser({ onError: onErrorStopParsing }).parseFromString(strFromU8(files[name]), "application/xml");
  const staff = Array.from(doc.getElementsByTagName("Staff")).find(s =>
    s.parentNode.nodeName === "Score" && s.getAttribute("id") === "2");
  const bars = staff.getElementsByTagName("Measure");
  function firstNotes(measure) {
    const voices = Array.from(bars[measure - 1].getElementsByTagName("voice"));
    assert.equal(voices.length, 2);
    return voices.map(v => v.getElementsByTagName("Note")[0]);
  }
  const pitches = notes => notes.map(n => ["pitch", "tpc", "play"].map(t => n.getElementsByTagName(t)[0]?.textContent));
  const original = firstNotes(3);
  const model = firstNotes(22);
  assert.deepEqual(pitches(original), [["60", "26", undefined], ["57", "17", "0"]]);
  assert.deepEqual(pitches(model), [["59", "19", undefined], ["58", "24", "0"]]);
  original.forEach((note, i) => note.parentNode.replaceChild(model[i].cloneNode(true), note));
  files[name] = strToU8(new XMLSerializer().serializeToString(doc));
  delete files["Thumbnails/thumbnail.png"];
  return zipSync(files, { level: 9, mtime: new Date(2000, 0, 1) });
}

if (process.argv[2] === "--project") {
  writeFileSync(process.argv[3], correctedProject());
  process.exit(0);
}
assert.deepEqual(Buffer.from(correctedProject()), readFileSync(new URL("studio-5737553.mscz", here)));

const helper = "../../scripts/prepare-little-preludes.mjs";
assert.equal(sha256(readFileSync(new URL(helper, here))),
  "fd782f916d22e214c1c85e32a0aabcd7f187f87a8e834f9d353e6b938e081513");
const { prepareLittlePrelude } = await import(helper);
prepareLittlePrelude(here, {
  number: 5737553,
  hashes: {
    mscz: "e1368cf6225cb3efd755fecd3ad2232ea9b94d747cfb737bb02442cb682a57c3",
    mxl: "8be599b7b407f8733a56573fbe16201d2dfe34917d2fa4e03733d15bed985fb5",
  },
});
