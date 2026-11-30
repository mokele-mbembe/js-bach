import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { importMxl } from "../src/import-mxl.js";
import { toPerformance, type Performance, type ResolveVoice } from "../src/performance.js";
import { describeVoices } from "../src/playback-asset.js";
import { midiPitch, type Attack, type NoteEvent, type ScoreIR } from "../src/score-ir.js";
import { sliceScore } from "./score-slice.js";
import type { MidiReferenceTiming, ShiftedMidiAttack } from "./source-attacks.js";

interface CorpusFile {
  file: string;
  sha256: string;
  edition: string;
  source: string;
  license: string;
  licenseUrl?: string;
  attribution?: string;
}

export interface VoiceGroup {
  name: string;
  ids: string[];
}

interface VoiceOverride {
  scoreVoice: string;
  measures: string[];
  voiceId: string;
}

interface NoteLocation {
  measure: string;
  offsetTicks: number;
  scoreVoice: string;
  midiPitch: number;
}

export interface NoteOverride extends NoteLocation {
  voiceId: string;
}

interface NoteErratum extends NoteLocation {
  expected: Pick<NoteEvent, "durationTicks" | "tieStart" | "tieStop">;
  replace: Partial<Pick<NoteEvent, "offsetTicks" | "tieStart" | "tieStop">>;
}

interface MovementSource {
  id: string;
  kind: "prelude" | "fugue";
  title: string;
  key?: string;
  voices?: VoiceGroup[];
  voiceOverrides?: VoiceOverride[];
  noteOverrides?: NoteOverride[];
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

function meteredNotesAt(score: ScoreIR, { measure: number, offsetTicks, scoreVoice, midiPitch: pitch }: NoteLocation) {
  return score.measures.filter((measure) => measure.number === number).flatMap((measure) =>
    measure.events.flatMap((note) =>
      note.kind === "note" && !note.grace && note.durationTicks > 0 && note.voice === scoreVoice &&
        note.offsetTicks === offsetTicks && midiPitch(note.pitch) === pitch ? [{ measure, note }] : [],
    ),
  );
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

function noteOverrideKey(measure: string, offsetTicks: number, scoreVoice: string, pitch: number): string {
  return JSON.stringify([measure, offsetTicks, scoreVoice, pitch]);
}

type MovementVoiceMapping = Pick<MovementSource, "id" | "voices" | "voiceOverrides" | "noteOverrides">;

export function resolveVoiceForMovement(
  score: ScoreIR,
  { id, voices: groups = [], voiceOverrides = [], noteOverrides = [] }: MovementVoiceMapping,
): ResolveVoice | undefined {
  if (groups.length === 0) {
    assert.equal(voiceOverrides.length, 0, `${id} has voice overrides without voice groups`);
    assert.equal(noteOverrides.length, 0, `${id} has note overrides without voice groups`);
    return undefined;
  }

  const { voices, byScoreVoice } = describeVoices(groups);
  const voiceIds = new Set(voices.map(({ id }) => id));
  assert.equal(voiceIds.size, groups.length, `${id} has duplicate musical voice IDs`);
  assert.equal(byScoreVoice.size, groups.flatMap(({ ids }) => ids).length, `${id} has duplicate score voice IDs`);

  const overrides = new Map<string, Map<string, string>>();
  for (const { scoreVoice, measures, voiceId } of voiceOverrides) {
    assert.ok(voiceIds.has(voiceId), `${id} has unknown musical voice ${voiceId}`);
    assert.ok(measures.length > 0, `${id} has an empty voice override for ${scoreVoice}`);
    for (const number of measures) {
      assert.ok(score.measures.some((measure) => measure.number === number && measure.events.some((event) =>
        event.kind === "note" && !event.grace && event.durationTicks > 0 && event.voice === scoreVoice,
      )), `${id} has no metered notes for score voice ${scoreVoice} in measure ${number}`);
      const scoped = overrides.get(number) ?? new Map<string, string>();
      assert.ok(!scoped.has(scoreVoice), `${id} has duplicate score voice ${scoreVoice} overrides in measure ${number}`);
      scoped.set(scoreVoice, voiceId);
      overrides.set(number, scoped);
    }
  }

  const noteVoices = new Map<string, string>();
  for (const { measure, offsetTicks, scoreVoice, midiPitch: pitch, voiceId } of noteOverrides) {
    assert.ok(voiceIds.has(voiceId), `${id} has unknown musical voice ${voiceId}`);
    const key = noteOverrideKey(measure, offsetTicks, scoreVoice, pitch);
    const location = `measure ${measure}, offset ${offsetTicks}, score voice ${scoreVoice}, MIDI pitch ${pitch}`;
    assert.ok(!noteVoices.has(key), `${id} has duplicate note override in ${location}`);
    const matches = meteredNotesAt(score, { measure, offsetTicks, scoreVoice, midiPitch: pitch });
    assert.equal(matches.length, 1, `${id} note override in ${location} matched ${matches.length} non-grace metered note segments, expected 1`);
    noteVoices.set(key, voiceId);
  }

  return (measure, scoreVoice, note) => {
    const exact = noteVoices.size > 0 && note.durationTicks > 0
      ? noteVoices.get(noteOverrideKey(measure, note.offsetTicks, scoreVoice, midiPitch(note.pitch)))
      : undefined;
    const voiceId = exact ?? overrides.get(measure)?.get(scoreVoice) ?? byScoreVoice.get(scoreVoice);
    assert.ok(voiceId, `${id} has unassigned score voice ${scoreVoice} in measure ${measure}`);
    return voiceId;
  };
}

export function performanceForMovement(score: ScoreIR, mapping: MovementVoiceMapping): Performance {
  return toPerformance(score, resolveVoiceForMovement(score, mapping));
}
