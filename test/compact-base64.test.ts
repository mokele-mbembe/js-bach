import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import { decodeScoreIRBase64, encodeScoreIR, encodeScoreIRBase64 } from "../src/compact-score.js";
import type { ScoreIR } from "../src/score-ir.js";

test("Base64 spans writer chunks and preserves the complete written score", () => {
  const notesPerMeasure = 24;
  const score: ScoreIR = {
    partId: "P1", title: "Prélude — 変奏", ticksPerQuarter: 6,
    tempoChanges: [{ tick: 0, beatsPerMinute: 92.125 }],
    measures: Array.from({ length: 180 }, (_, measure) => ({
      number: String(measure + 1), startTick: measure * notesPerMeasure, durationTicks: notesPerMeasure,
      events: Array.from({ length: notesPerMeasure }, (_, offsetTicks) => ({
        kind: "note", offsetTicks, durationTicks: 1, staff: 1, voice: "声部1",
        pitch: { step: offsetTicks % 2 === 0 ? "C" : "E", alter: 0, octave: 4 },
        tieStart: false, tieStop: false, notations: [],
      })),
    })),
  };
  const bytes = encodeScoreIR(score);
  assert.ok(bytes.length > 24 * 1024, "fixture must cross the Base64 writer chunk boundary");
  const text = encodeScoreIRBase64(score);
  assert.equal(text, Buffer.from(bytes).toString("base64"));
  assert.deepEqual(decodeScoreIRBase64(text), score);
});

test("Base64 rejects omitted padding and nonzero padding bits", () => {
  const base: ScoreIR = { partId: "P", ticksPerQuarter: 1, tempoChanges: [], measures: [] };
  const padded = ["P", "P1", "P12"].map((partId) => encodeScoreIRBase64({ ...base, partId }))
    .find((text) => text.endsWith("="));
  assert.ok(padded);

  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const lastDigit = padded.indexOf("=") - 1;
  const changed = padded.slice(0, lastDigit) + alphabet[alphabet.indexOf(padded[lastDigit]) + 1] + padded.slice(lastDigit + 1);
  assert.deepEqual(Buffer.from(changed, "base64"), Buffer.from(padded, "base64"));
  assert.throws(() => decodeScoreIRBase64(changed), /noncanonical base64 padding/);
  assert.throws(() => decodeScoreIRBase64(padded.slice(0, -1)), /invalid base64/);
});
