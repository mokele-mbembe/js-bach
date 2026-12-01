import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { importMusicXml } from "../src/import-mxl.js";
import { midiPitch } from "../src/score-ir.js";
import { expandWrittenRepeats } from "../src/score-repeats.js";

const attrs = "<attributes><divisions>4</divisions></attributes>";
const note = (step: string) => `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>4</duration></note>`;

function xml(measures: string[], secondPart?: string[]): string {
  const part = (id: string, bars: string[]) => `<part id="${id}">${bars.map((body, index) =>
    `<measure number="${index + 1}">${body}</measure>`).join("")}</part>`;
  return `<score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Manual</part-name></score-part>${
    secondPart ? '<score-part id="P2"><part-name>Continuo</part-name></score-part>' : ""}</part-list>${
    part("P1", measures)}${secondPart ? part("P2", secondPart) : ""}</score-partwise>`;
}

test("MusicXML D.C. al Fine keeps the written score and ends on Fine only after the jump", () => {
  const source = xml([attrs + note("C"), note("D") + '<sound fine="yes"/>',
    '<direction><direction-type><words>D.C. al Fine</words></direction-type><sound dacapo="yes"><offset>4</offset></sound></direction>' + note("E")]);
  const score = importMusicXml(source);
  assert.deepEqual(score.measures.map(({ navigation }) => navigation), [undefined, [{ kind: "fine" }], [{ kind: "dacapo" }]]);
  const bytes = encodeScoreIR(score);
  const decoded = decodeScoreIR(bytes);
  assert.deepEqual(decoded, score);
  assert.deepEqual(encodeScoreIR(decoded), bytes);
  const performed = expandWrittenRepeats(decoded);
  assert.deepEqual(performed.measures.map(({ number, startTick }) => [number, startTick]),
    [["1", 0], ["2", 4], ["3", 8], ["1", 12], ["2", 16]]);
  assert.equal(score.measures.length, 3);
});

test("MusicXML named Segno and Coda targets drive the performed pitches", () => {
  const source = xml([attrs + note("C") + '<barline coda="separate"><coda/></barline>',
    '<direction><direction-type><segno/></direction-type><sound segno="sign"/></direction>' + note("D"),
    note("E") + '<sound tocoda="tail"/>', note("F") + '<sound dalsegno="sign" time-only="1"/>',
    '<barline location="left" coda="tail"><coda/></barline>' + note("G")]);
  const score = importMusicXml(source);
  assert.deepEqual(score.measures[1].navigation, [{ kind: "coda", label: "separate" }, { kind: "segno", label: "sign" }]);
  assert.deepEqual(score.measures[3].navigation, [{ kind: "dalsegno", label: "sign", passes: [1] }]);
  const decoded = decodeScoreIR(encodeScoreIR(score));
  assert.deepEqual(decoded, score);
  assert.deepEqual(expandWrittenRepeats(decoded).measures.flatMap(({ events }) => events.flatMap((event) =>
    event.kind === "note" ? midiPitch(event.pitch) : [])), [60, 62, 64, 65, 62, 64, 67]);
});

test("written alternate endings preserve pass lists, labels and the conditional repeat flag", () => {
  const score = importMusicXml(xml([
    attrs + '<barline location="left"><repeat direction="forward"/></barline>' + note("C") +
      '<barline><repeat direction="backward" after-jump="no"/></barline>',
    '<barline location="left"><ending number="1, 2" type="start">1–2.</ending></barline>' + note("D") +
      '<barline><ending number="1,2" type="stop"/><repeat direction="backward"/></barline>',
    '<barline location="left"><ending number="3" type="start"/></barline>' + note("E") +
      '<barline><ending number="3" type="discontinue"/></barline>',
  ]));
  assert.equal(score.measures[0].repeatAfterJump, false);
  assert.deepEqual(score.measures[1].endings, [{ type: "start", passes: [1, 2], text: "1–2." }, { type: "stop", passes: [1, 2] }]);
  assert.deepEqual(score.measures[2].endings, [{ type: "start", passes: [3] }, { type: "discontinue", passes: [3] }]);
  assert.deepEqual(decodeScoreIR(encodeScoreIR(score)), score);
});

test("the importer identifies unsupported positions and conflicting part instructions by measure", () => {
  const partial = attrs + note("C") + '<sound dacapo="yes"/>' + note("D");
  assert.throws(() => importMusicXml(xml([partial])), /Part P1, measure 1: dacapo must be at a playable measure boundary/);
  assert.throws(() => importMusicXml(xml([attrs + note("C") + '<sound fine="yes"/>'],
    [attrs + note("C") + '<sound dacapo="yes"/>'])), /Part P2, measure 1: Parts disagree on jump navigation/);
  assert.throws(() => importMusicXml(xml([attrs + note("C") + '<barline><ending number="1" type="start"/></barline>'])),
    /Part P1, measure 1: Ending must start at a left barline/);
  assert.throws(() => importMusicXml(xml([attrs + note("C") + '<sound dacapo="yes" time-only="2,1"/>'])),
    /Part P1, measure 1: time-only must list positive pass numbers in ascending order/);
});

test("required compact navigation and staff-role chunks reject missing or malformed payloads", () => {
  const basic = importMusicXml(xml([attrs + note("C")]));
  const base = encodeScoreIR(basic);
  const capabilities = base[5];
  const added = (tag: number, payload: number[], extraCapability = 0) => {
    const bytes = Uint8Array.from([...base, tag, payload.length, ...payload]);
    bytes[5] = capabilities + extraCapability;
    return bytes;
  };
  for (const [tag, capability, label] of [[7, 8, "navigation"], [9, 16, "staff role"]] as const) {
    const missing = base.slice();
    missing[5] += capability;
    assert.throws(() => decodeScoreIR(missing), new RegExp(`missing ${label} chunk`));
    assert.throws(() => decodeScoreIR(added(tag, [0])), /without its required capability/);
    assert.throws(() => decodeScoreIR(added(tag, [0], capability)), /empty required/);
  }
  // One row for measure 1, no ending/direction, explicit after-jump=true without a repeat.
  assert.throws(() => decodeScoreIR(added(7, [1, 0, 0, 0, 2, 1], 8)), /after-jump without a backward repeat/);
  assert.throws(() => encodeScoreIR({ ...basic, staffRoles: [{ partId: "unknown", staff: 1, role: "pedal" }] }), /staff role|part/i);
});
