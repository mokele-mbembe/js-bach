import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { importMxl } from "../src/import-mxl.js";
import type { Attack, NoteEvent, ScoreIR } from "../src/score-ir.js";
import { meteredNotesAt, type MovementVoiceMapping, type NoteLocation } from "../src/score-voices.js";
import { sliceScore } from "./score-slice.js";
import type { MidiReferenceTiming, ShiftedMidiAttack } from "./source-attacks.js";

export { performanceForMovement, resolveVoiceForMovement, type NoteOverride, type VoiceGroup } from "../src/score-voices.js";

interface CorpusFile {
  file: string;
  sha256: string;
  edition: string;
  source: string;
  license: string;
  licenseUrl?: string;
  attribution?: string;
}

interface NoteErratum extends NoteLocation {
  expected: Pick<NoteEvent, "durationTicks" | "tieStart" | "tieStop">;
  replace: Partial<Pick<NoteEvent, "offsetTicks" | "tieStart" | "tieStop">>;
}

interface MovementSource extends MovementVoiceMapping {
  kind: "prelude" | "fugue";
  title: string;
  key?: string;
  noteErrata?: NoteErratum[];
  score: CorpusFile & { upstream?: string; measureRange?: [start: number, end: number] };
  referenceMidi: CorpusFile & MidiReferenceTiming & { typesetter: string; engraving?: string };
  expected: {
    measures: number;
    attacks: number;
    scoreOnlyAttacks?: Attack[];
    unplayedScoreAttacks?: Attack[];
    overlappingScoreAttacks?: number;
    graceNotes?: number;
    midiOnlyAttacks?: Attack[];
    shiftedMidiAttacks?: ShiftedMidiAttack[];
    realizedOrnamentAttacks?: number;
    redundantMidiNoteOffs?: number;
  };
}

export interface WorkSource {
  bwv: string;
  key: string;
  composer: string;
  collection: string;
  movements: MovementSource[];
}

const corpusDirectory = new URL("../../corpus/", import.meta.url);
const workNumbers = readdirSync(corpusDirectory, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && /^bwv[1-9]\d*$/.test(entry.name))
  .map((entry) => entry.name.slice(3))
  .sort((a, b) => Number(a) - Number(b));
assert.ok(workNumbers.length > 0, "No BWV directories found in corpus/");

export const works = workNumbers.map((bwv) => {
  const manifestFile = new URL(`bwv${bwv}/sources.json`, corpusDirectory);
  const manifest = readFileSync(manifestFile);
  const work = JSON.parse(manifest.toString("utf8")) as WorkSource;
  assert.equal(work.bwv, bwv, `BWV number in ${manifestFile.pathname} must match its directory`);
  assert.deepEqual(
    work.movements.map(({ kind, id }) => `${kind}:${id}`).sort(),
    [`fugue:bwv${bwv}-fugue`, `prelude:bwv${bwv}-prelude`],
    `BWV ${bwv} must contain its prelude and fugue with their canonical IDs`,
  );
  return { ...work, manifestFile, manifest };
});

export const movements = works.flatMap(({ bwv, composer, manifestFile, movements }) => movements.map((movement) => ({
  ...movement, bwv, composer,
  score: { ...movement.score, url: new URL(movement.score.file, manifestFile) },
  referenceMidi: { ...movement.referenceMidi, url: new URL(movement.referenceMidi.file, manifestFile) },
})));

export function readCorpusFile({ url, sha256 }: CorpusFile & { url: URL }): Buffer {
  const data = readFileSync(url);
  if (createHash("sha256").update(data).digest("hex") !== sha256) {
    throw new Error(`SHA-256 mismatch for ${url.pathname}`);
  }
  return data;
}

export function readMovementScore(
  { bwv, id, title, composer, score: input, noteErrata }: (typeof movements)[number],
  options?: Parameters<typeof importMxl>[1],
): ScoreIR {
  const original = importMxl(readCorpusFile(input), options);
  // The manifest uses zero-based, half-open measure indices for a combined score.
  const movement = input.measureRange ? sliceScore(original, input.measureRange, id) : original;
  const score = applyNoteErrata(movement, id, noteErrata);
  return {
    ...score,
    workNumber: score.workNumber ?? `BWV ${bwv}`,
    title: input.measureRange ? title : score.title ?? title,
    composer: score.composer ?? composer,
  };
}

export function applyNoteErrata(score: ScoreIR, id: string, errata: readonly NoteErratum[] = []): ScoreIR {
  assert.ok(Array.isArray(errata), `${id} note errata must be a list`);
  if (errata.length === 0) return score;

  // Resolve all anchors against the imported notes before applying any replacements.
  const replacements = new Map<NoteEvent, NoteEvent>();
  for (const erratum of errata) {
    const { measure: number, offsetTicks, scoreVoice, midiPitch: pitch, expected, replace } = erratum;
    const location = `${id} note erratum in measure ${number}, offset ${offsetTicks}, score voice ${scoreVoice}, MIDI pitch ${pitch}`;
    const matches = meteredNotesAt(score, erratum);
    assert.equal(matches.length, 1, `${location} matched ${matches.length} non-grace metered note segments, expected 1`);
    const [{ measure, note }] = matches;
    assert.ok(!replacements.has(note), `Duplicate ${location}`);
    const { durationTicks, tieStart, tieStop } = note;
    assert.deepEqual({ durationTicks, tieStart, tieStop }, expected, `${location} did not match the expected original fields`);

    const fields = Object.keys(replace ?? {});
    assert.ok(fields.length > 0 && fields.every((field) => field === "offsetTicks" || field === "tieStart" || field === "tieStop"),
      `${location} must replace only offsetTicks, tieStart or tieStop`);
    const corrected = { ...note, ...replace };
    assert.ok(Number.isSafeInteger(corrected.offsetTicks) && corrected.offsetTicks >= 0 &&
      corrected.offsetTicks + durationTicks <= measure.durationTicks, `${location} has a replacement outside the measure`);
    assert.ok(typeof corrected.tieStart === "boolean" && typeof corrected.tieStop === "boolean", `${location} requires boolean tie flags`);
    assert.ok(corrected.offsetTicks !== offsetTicks || corrected.tieStart !== tieStart || corrected.tieStop !== tieStop,
      `${location} does not change the note`);
    replacements.set(note, corrected);
  }

  return {
    ...score,
    measures: score.measures.map((measure) => ({
      ...measure, events: measure.events.map((event) => event.kind === "note" ? replacements.get(event) ?? event : event),
    })),
  };
}
