import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { importMxl } from "../src/import-mxl.js";
import { scoreStaffRoles, type Attack, type NoteEvent, type ScoreIR, type ScoreStaffRole } from "../src/score-ir.js";
import { meteredNotesAt, type MovementVoiceMapping, type NoteLocation } from "../src/score-voices.js";
import {
  isMovementId, isWorkId, normalizeWorkAlias, type MovementMetadata, type MovementVerification, type VerificationEdition, type WorkMetadata,
} from "../src/work-catalog.js";
import { sliceScore } from "./score-slice.js";
import type { PartMidiBaseline } from "./part-source-attacks.js";
import { midiRepeatModes, readCollapsedMidiUnisons, type CollapsedMidiUnison } from "./source-attack-anchors.js";
import type { MidiReferenceTiming, ShiftedMidiAttack } from "./source-attacks.js";
import type { PartMidiIntervals, PartMidiGraceInterval } from "./part-midi-intervals.js";

export { performanceForMovement, resolveVoiceForMovement, type NoteOverride, type VoiceGroup } from "../src/score-voices.js";
export { isStrictVerification } from "../src/work-catalog.js";

interface CorpusFile {
  file: string;
  sha256: string;
  edition: string;
  source: string;
  license: string;
  licenseUrl?: string;
  attribution?: string;
}

interface LockedSourceFile {
  file: string;
  sha256: string;
}

interface SourceConversion {
  tool: { name: string; version: string };
  sources: (LockedSourceFile & { url: string; archiveMember?: LockedSourceFile })[];
  recipe: LockedSourceFile;
  steps: string[];
}

type ScoreSource = CorpusFile & {
  upstream?: string;
  licenseNotes?: string;
  measureRange?: [start: number, end: number];
  conversion?: SourceConversion & { inputFormat?: "musicxml" | "musescore" };
};
type ReferenceMidiSource = CorpusFile & MidiReferenceTiming & {
  typesetter: string;
  engraving?: string;
  conversion?: SourceConversion;
  partTracks?: PartMidiBaseline[];
  dancePair?: { splitMeasure: number; second: CorpusFile; attacks: [number, number] };
};

interface NoteErratum extends NoteLocation {
  expected: Pick<NoteEvent, "durationTicks" | "tieStart" | "tieStop">;
  replace: Partial<Pick<NoteEvent, "offsetTicks" | "tieStart" | "tieStop">>;
}

interface ExpectedAttacks {
  measures: number;
  attacks: number;
  scoreOnlyAttacks?: Attack[];
  unplayedScoreAttacks?: Attack[];
  overlappingScoreAttacks?: number;
  graceNotes?: number;
  midiOnlyAttacks?: Attack[];
  shiftedMidiAttacks?: ShiftedMidiAttack[];
  collapsedMidiUnisons?: CollapsedMidiUnison[];
  realizedOrnamentAttacks?: number;
  redundantMidiNoteOffs?: number;
}

type VerificationInput = { edition?: VerificationEdition } & (
  | { tier: 1 }
  | { tier: 2; reviewer: string; source: string; measures: string[] }
  | { tier: 3; pending: { kind: string; description: string; measure?: string }[] }
);

interface SourceMovement extends Omit<MovementMetadata, "id" | "verification">, MovementVoiceMapping {
  score?: ScoreSource;
  referenceMidi?: ReferenceMidiSource;
  expected?: ExpectedAttacks;
  noteErrata?: NoteErratum[];
  staffRoles?: ScoreStaffRole[];
}

type MovementSource = SourceMovement & { verification?: VerificationInput };
type NormalizedMovement = SourceMovement & { verification?: MovementVerification };

export interface WorkSource extends Omit<WorkMetadata, "aliases" | "borrowsFrom" | "movements"> {
  bwv?: string;
  aliases?: string[];
  borrowsFrom?: string[];
  movements: MovementSource[];
}

export interface CorpusWork extends Omit<WorkMetadata, "movements"> {
  /** Compatibility label number for the WTC research tools. Routes use workId. */
  readonly bwv: string;
  readonly sourceDirectory: string;
  readonly movements: NormalizedMovement[];
}

type ScoredSource = NormalizedMovement & {
  availability: "playable";
  score: ScoreSource;
  verification: MovementVerification;
};

export type ScoredMovement = ScoredSource & Pick<CorpusWork, "workId" | "bwv" | "catalogue" | "sourceDirectory" | "composer"> & {
  score: ScoreSource & { url: URL };
  referenceMidi?: ReferenceMidiSource & { url: URL };
};

export type Tier1Movement = ScoredMovement & {
  verification: Extract<MovementVerification, { tier: 1 }>;
  referenceMidi: ReferenceMidiSource & { url: URL };
  expected: ExpectedAttacks;
};

export function isTier1Movement(movement: ScoredMovement): movement is Tier1Movement {
  return movement.verification.tier === 1 && movement.referenceMidi !== undefined && movement.expected !== undefined;
}

function isScored(movement: NormalizedMovement): movement is ScoredSource {
  return movement.availability === "playable" && movement.score !== undefined && movement.verification !== undefined;
}

function object(input: unknown, label: string): Record<string, unknown> {
  assert.ok(input && typeof input === "object" && !Array.isArray(input), `Expected an object for ${label}`);
  return input as Record<string, unknown>;
}

function text(value: unknown, label: string): string {
  assert.ok(typeof value === "string" && value.trim(), `Expected nonempty ${label}`);
  return value;
}

function array(value: unknown, label: string): unknown[] {
  assert.ok(Array.isArray(value), `Expected a list for ${label}`);
  return value;
}

function strings(value: unknown, label: string): string[] {
  return array(value, label).map((item) => text(item, label));
}

function oneOf<T extends string>(value: unknown, options: readonly T[], label: string): T {
  assert.ok(typeof value === "string" && options.some((option) => option === value), `Invalid ${label}: ${String(value)}`);
  return value as T;
}

function count(value: unknown, label: string, minimum = 0): number {
  assert.ok(typeof value === "number" && Number.isSafeInteger(value) && value >= minimum,
    `Expected an integer >= ${minimum} for ${label}`);
  return value;
}

function safeId(value: unknown, label: string): string {
  assert.ok(isWorkId(value), `Invalid ${label}: ${String(value)}`);
  return value;
}

function sourcePath(value: unknown, label: string): string {
  const file = text(value, label);
  assert.ok(file.split("/").every((part) => /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(part)), `Unsafe ${label}: ${file}`);
  return file;
}

function hash(value: unknown, label: string): string {
  const sha256 = text(value, label);
  assert.match(sha256, /^[0-9a-f]{64}$/, `Invalid ${label}`);
  return sha256;
}

function range(value: unknown, label: string): [number, number] {
  const entries = array(value, label);
  assert.equal(entries.length, 2, `Expected [start, end] for ${label}`);
  const start = count(entries[0], label);
  return [start, count(entries[1], label, start + 1)];
}

function fileSource(value: unknown, label: string): CorpusFile {
  const file = object(value, label);
  return {
    ...file,
    file: sourcePath(file.file, `${label} filename`),
    sha256: hash(file.sha256, `${label} SHA-256`),
    edition: text(file.edition, `${label} edition`),
    source: text(file.source, `${label} source`),
    license: text(file.license, `${label} license`),
    ...(file.licenseUrl !== undefined && { licenseUrl: text(file.licenseUrl, `${label} license URL`) }),
    ...(file.attribution !== undefined && { attribution: text(file.attribution, `${label} attribution`) }),
  };
}

function sourceConversion(value: unknown, label: string): SourceConversion {
  const conversion = object(value, label);
  const lock = (input: unknown, description: string) => {
    const file = object(input, description);
    return { file: sourcePath(file.file, description), sha256: hash(file.sha256, `${description} SHA-256`) };
  };
  const tool = object(conversion.tool, `${label} tool`);
  const sources = array(conversion.sources, `${label} sources`).map((input) => {
    const source = object(input, `${label} source`);
    const url = new URL(text(source.url, `${label} source URL`));
    assert.ok(url.protocol === "https:" && !url.username && !url.password, `Invalid ${label} source URL`);
    return {
      ...lock(source, `${label} source`), url: url.href,
      ...(source.archiveMember !== undefined && { archiveMember: lock(source.archiveMember, `${label} member`) }),
    };
  });
  const recipe = lock(conversion.recipe, `${label} recipe`);
  const steps = strings(conversion.steps, `${label} steps`);
  const paths = [...sources, recipe].map(({ file }) => file.toLowerCase());
  assert.ok(sources.length && steps.length, `Missing ${label} sources or steps`);
  assert.equal(new Set(paths).size, paths.length, `Duplicate ${label} files`);
  return {
    tool: { name: text(tool.name, `${label} tool name`), version: text(tool.version, `${label} tool version`) },
    sources, recipe, steps,
  };
}

function scoreSource(value: unknown, id: string): ScoreSource {
  const score = object(value, `${id} score`);
  const label = `${id} score conversion`;
  const conversion = score.conversion === undefined ? undefined : object(score.conversion, label);
  return {
    ...fileSource(score, `${id} score`),
    ...(score.upstream !== undefined && { upstream: text(score.upstream, `${id} score upstream`) }),
    ...(score.licenseNotes !== undefined && { licenseNotes: text(score.licenseNotes, `${id} score license notes`) }),
    ...(score.measureRange !== undefined && { measureRange: range(score.measureRange, `${id} measure range`) }),
    ...(conversion && {
      conversion: {
        ...sourceConversion(conversion, label),
        ...(conversion.inputFormat !== undefined && {
          inputFormat: oneOf(conversion.inputFormat, ["musicxml", "musescore"] as const, `${label} input format`),
        }),
      },
    }),
  };
}

function exactPartIntervals(value: unknown, label: string): PartMidiIntervals {
  const input = object(value, label);
  assert.ok(Object.keys(input).every((key) => ["collapsedUnisons", "graces"].includes(key)), `Unknown field in ${label}`);
  const collapsedUnisons = input.collapsedUnisons === undefined ? undefined : array(input.collapsedUnisons, label).map((value) => {
    const row = object(value, label);
    assert.ok(Object.keys(row).every((key) => ["tick", "midiPitch", "voices"].includes(key)), `Unknown unison field in ${label}`);
    const tick = count(row.tick, `${label} unison tick`);
    const voices = array(row.voices, label).map((value) => {
      const voice = object(value, label);
      assert.ok(Object.keys(voice).every((key) => ["voice", "endTick"].includes(key)), `Unknown voice field in ${label}`);
      return { voice: text(voice.voice, label), endTick: count(voice.endTick, label, tick + 1) };
    });
    assert.ok(voices.length === 2 && voices[0].voice !== voices[1].voice, `Unison requires two independent voices in ${label}`);
    return { tick, midiPitch: pitch(row.midiPitch, label), voices };
  });
  const graces = input.graces === undefined ? undefined : array(input.graces, label).map((value): PartMidiGraceInterval => {
    const row = object(value, label);
    assert.ok(Object.keys(row).every((key) =>
      ["anchorTick", "anchorPitch", "voice", "gracePitch", "midiTick", "releaseOffset", "preceding"].includes(key)),
    `Unknown grace field in ${label}`);
    const { releaseOffset } = row;
    assert.ok(releaseOffset === -1 || releaseOffset === 71 || releaseOffset === 142,
      `Unexpected grace release offset in ${label}`);
    const anchorTick = count(row.anchorTick, label);
    const midiTick = count(row.midiTick, label);
    assert.ok(midiTick < anchorTick && midiTick < anchorTick + releaseOffset, `Invalid grace interval in ${label}`);
    const preceding = row.preceding === undefined ? undefined : object(row.preceding, label);
    if (preceding) {
      assert.ok(Object.keys(preceding).every((key) => ["tick", "midiPitch"].includes(key)), `Unknown grace host field in ${label}`);
    }
    return {
      anchorTick, anchorPitch: pitch(row.anchorPitch, label), voice: text(row.voice, label),
      gracePitch: pitch(row.gracePitch, label), midiTick, releaseOffset,
      ...(preceding && { preceding: attack(preceding, label) }),
    };
  });
  return { ...(collapsedUnisons && { collapsedUnisons }), ...(graces && { graces }) };
}

function midiSource(value: unknown, id: string): ReferenceMidiSource {
  const midi = object(value, `${id} reference MIDI`);
  const label = `${id} MIDI track baseline`;
  const partTracks = midi.partTracks === undefined ? undefined : array(midi.partTracks, label).map((value) => {
    const row = object(value, label);
    assert.ok(Object.keys(row).every((key) =>
      ["partId", "track", "attacks", "ornaments", "measuredTurns", "graceAttacks", "earlyGraceAttacks", "exactIntervals"].includes(key)),
      `Unknown field in ${label}`);
    return {
      partId: text(row.partId, `${label} part ID`),
      track: count(row.track, `${label} track`),
      attacks: count(row.attacks, `${label} attacks`),
      ...(row.exactIntervals !== undefined && { exactIntervals: exactPartIntervals(row.exactIntervals, `${label} held intervals`) }),
      ...(row.measuredTurns !== undefined && { measuredTurns: array(row.measuredTurns, `${label} measured turns`).map((value) => {
        const turn = object(value, label);
        assert.ok(Object.keys(turn).every((key) => ["anchorTick", "anchorPitch", "upperPitch", "lowerPitch"].includes(key)),
          `Unknown turn field in ${label}`);
        return { anchorTick: count(turn.anchorTick, label), anchorPitch: pitch(turn.anchorPitch, label),
          upperPitch: pitch(turn.upperPitch, label), lowerPitch: pitch(turn.lowerPitch, label) };
      }) }),
      ...(row.ornaments !== undefined && { ornaments: array(row.ornaments, `${label} ornaments`).map((value) => {
        const group = object(value, `${label} ornament`);
        assert.ok(Object.keys(group).every((key) => ["anchorTick", "anchorPitch", "attacks"].includes(key)),
          `Unknown ornament field in ${label}`);
        const attacks = array(group.attacks, `${label} ornament attacks`).map((value) => attack(value, `${label} ornament attack`));
        assert.ok(attacks.length > 0, `Empty ornament attack group in ${label}`);
        return { anchorTick: count(group.anchorTick, `${label} ornament tick`), anchorPitch: pitch(group.anchorPitch, label), attacks };
      }) }),
      ...(row.graceAttacks !== undefined && { graceAttacks: array(row.graceAttacks, `${label} grace attacks`).map((value) => {
        const grace = object(value, `${label} grace attack`);
        assert.ok(Object.keys(grace).every((key) => ["anchorTick", "anchorPitch", "principalMidiTick", "gracePitch"].includes(key)),
          `Unknown grace attack field in ${label}`);
        const anchorTick = count(grace.anchorTick, `${label} grace anchor tick`);
        const principalMidiTick = count(grace.principalMidiTick, `${label} delayed principal tick`);
        assert.ok(principalMidiTick > anchorTick, `Grace must delay its principal in ${label}`);
        return { anchorTick, anchorPitch: pitch(grace.anchorPitch, label), principalMidiTick, gracePitch: pitch(grace.gracePitch, label) };
      }) }),
      ...(row.earlyGraceAttacks !== undefined && { earlyGraceAttacks: array(row.earlyGraceAttacks, `${label} early grace attacks`).map((value) => {
        const grace = object(value, `${label} early grace attack`);
        assert.ok(Object.keys(grace).every((key) => ["anchorTick", "anchorPitch", "midiTick", "gracePitch"].includes(key)),
          `Unknown early grace attack field in ${label}`);
        const anchorTick = count(grace.anchorTick, `${label} grace anchor tick`);
        const midiTick = count(grace.midiTick, `${label} early grace tick`);
        assert.ok(midiTick < anchorTick, `Early grace must precede its principal in ${label}`);
        return { anchorTick, anchorPitch: pitch(grace.anchorPitch, label), midiTick, gracePitch: pitch(grace.gracePitch, label) };
      }) }),
    };
  });
  if (partTracks) {
    assert.ok(partTracks.length > 0, `Empty ${label}`);
    assert.equal(new Set(partTracks.map(({ partId }) => partId)).size, partTracks.length, `Duplicate score part in ${label}`);
    assert.equal(new Set(partTracks.map(({ track }) => track)).size, partTracks.length, `Duplicate physical track in ${label}`);
    if (partTracks.some(({ exactIntervals }) => exactIntervals !== undefined)) {
      assert.ok(midi.tickRange === undefined &&
        partTracks.every(({ exactIntervals, ornaments, measuredTurns, graceAttacks, earlyGraceAttacks }) =>
          exactIntervals !== undefined && ornaments === undefined && measuredTurns === undefined &&
          graceAttacks === undefined && earlyGraceAttacks === undefined),
      `Every track needs exact intervals and one set of notation anchors in ${label}`);
    }
  }
  const dancePair = midi.dancePair === undefined ? undefined : object(midi.dancePair, `${label} dance pair`);
  const danceAttacks = dancePair && array(dancePair.attacks, `${label} dance attacks`);
  const secondDance = dancePair && fileSource(dancePair.second, `${label} second dance`);
  const reference = fileSource(midi, `${id} reference MIDI`);
  if (midi.repeatMode === "before-da-capo") {
    assert.ok(!partTracks && !dancePair && midi.tickRange === undefined,
      `A reference before the da capo requires a single complete dance pair for ${id}`);
  }
  if (dancePair) {
    assert.ok(!partTracks && midi.tickRange === undefined && midi.conversion === undefined,
      `Dance pairs require separate unmodified reference MIDI files for ${id}`);
    assert.equal(danceAttacks?.length, 2, `Expected two dance attack counts for ${id}`);
    assert.notEqual(secondDance?.file.toLowerCase(), reference.file.toLowerCase(), `Expected distinct dance MIDI files for ${id}`);
  }
  return {
    ...reference,
    typesetter: text(midi.typesetter, `${id} reference MIDI typesetter`),
    ...(midi.engraving !== undefined && { engraving: text(midi.engraving, `${id} reference MIDI engraving`) }),
    ...(midi.tickRange !== undefined && { tickRange: range(midi.tickRange, `${id} reference MIDI tick range`) }),
    ...(midi.repeatMode !== undefined && { repeatMode: oneOf(midi.repeatMode, midiRepeatModes, `${id} repeat mode`) }),
    ...(midi.tickRounding !== undefined && { tickRounding: oneOf(midi.tickRounding, ["nearest"] as const, `${id} tick rounding`) }),
    ...(midi.conversion !== undefined && { conversion: sourceConversion(midi.conversion, `${id} MIDI conversion`) }),
    ...(partTracks && { partTracks }),
    ...(dancePair && secondDance && danceAttacks && { dancePair: {
      splitMeasure: count(dancePair.splitMeasure, `${label} dance split measure`, 1),
      second: secondDance,
      attacks: [count(danceAttacks[0], `${label} first dance attacks`, 1), count(danceAttacks[1], `${label} second dance attacks`, 1)],
    } }),
  };
}

function pitch(value: unknown, label: string): number {
  const result = count(value, label);
  assert.ok(result <= 127, `Invalid MIDI pitch for ${label}`);
  return result;
}

function attack(value: unknown, label: string): Attack {
  const entry = object(value, label);
  return { tick: count(entry.tick, `${label} tick`), midiPitch: pitch(entry.midiPitch, label) };
}

function shiftedAttack(value: unknown, label: string): ShiftedMidiAttack {
  const entry = object(value, label);
  return {
    scoreTick: count(entry.scoreTick, `${label} score tick`),
    midiTick: count(entry.midiTick, `${label} MIDI tick`),
    midiPitch: pitch(entry.midiPitch, label),
  };
}

function expectedAttacks(value: unknown, id: string): ExpectedAttacks {
  const expected = object(value, `${id} expected MIDI baseline`);
  const countFields = ["overlappingScoreAttacks", "graceNotes", "realizedOrnamentAttacks", "redundantMidiNoteOffs"] as const;
  const attackFields = ["scoreOnlyAttacks", "unplayedScoreAttacks", "midiOnlyAttacks"] as const;
  const knownFields = ["measures", "attacks", "shiftedMidiAttacks", "collapsedMidiUnisons", ...countFields, ...attackFields];
  assert.ok(Object.keys(expected).every((field) => knownFields.includes(field)), `Unknown MIDI baseline field for ${id}`);
  const result: ExpectedAttacks = {
    measures: count(expected.measures, `${id} expected measures`, 1),
    attacks: count(expected.attacks, `${id} expected attacks`),
  };
  for (const field of countFields) {
    if (expected[field] !== undefined) result[field] = count(expected[field], `${id} expected ${field}`);
  }
  for (const field of attackFields) {
    if (expected[field] === undefined) continue;
    const label = `${id} expected ${field}`;
    result[field] = array(expected[field], label).map((item) => attack(item, label));
  }
  if (expected.shiftedMidiAttacks !== undefined) {
    const label = `${id} expected shiftedMidiAttacks`;
    result.shiftedMidiAttacks = array(expected.shiftedMidiAttacks, label).map((item) => shiftedAttack(item, label));
  }
  if (expected.collapsedMidiUnisons !== undefined) {
    result.collapsedMidiUnisons = readCollapsedMidiUnisons(expected.collapsedMidiUnisons);
  }
  return result;
}

function noteLocation(value: Record<string, unknown>, label: string): NoteLocation {
  return {
    measure: text(value.measure, `${label} measure`),
    offsetTicks: count(value.offsetTicks, `${label} offset`),
    scoreVoice: text(value.scoreVoice, `${label} score voice`),
    midiPitch: pitch(value.midiPitch, label),
    ...(value.partId !== undefined && { partId: text(value.partId, `${label} part ID`) }),
  };
}

function bool(value: unknown, label: string): boolean {
  assert.equal(typeof value, "boolean", `Expected a boolean for ${label}`);
  return value as boolean;
}

function noteErratum(value: unknown, id: string): NoteErratum {
  const label = `${id} note erratum`;
  const rule = object(value, label);
  const expected = object(rule.expected, `${label} expected fields`);
  const replace = object(rule.replace, `${label} replacement fields`);
  assert.ok(Object.keys(replace).length > 0 && Object.keys(replace).every((field) =>
    field === "offsetTicks" || field === "tieStart" || field === "tieStop"), `${label} has invalid replacement fields`);
  assert.deepEqual(Object.keys(expected).sort(), ["durationTicks", "tieStart", "tieStop"], `${label} has invalid expected fields`);
  return {
    ...noteLocation(rule, label),
    expected: {
      durationTicks: count(expected.durationTicks, `${label} expected duration`, 1),
      tieStart: bool(expected.tieStart, `${label} expected tieStart`),
      tieStop: bool(expected.tieStop, `${label} expected tieStop`),
    },
    replace: {
      ...(replace.offsetTicks !== undefined && { offsetTicks: count(replace.offsetTicks, `${label} replacement offset`) }),
      ...(replace.tieStart !== undefined && { tieStart: bool(replace.tieStart, `${label} replacement tieStart`) }),
      ...(replace.tieStop !== undefined && { tieStop: bool(replace.tieStop, `${label} replacement tieStop`) }),
    },
  };
}

function voiceMapping(movement: Record<string, unknown>, id: string): MovementVoiceMapping {
  const groups = movement.voices === undefined ? undefined : array(movement.voices, `${id} voices`).map((item) => {
    const group = object(item, `${id} voice group`);
    return { name: text(group.name, `${id} voice name`), ids: strings(group.ids, `${id} voice IDs`) };
  });
  const voiceOverrides = movement.voiceOverrides === undefined ? undefined : array(movement.voiceOverrides, `${id} voice overrides`).map((item) => {
    const rule = object(item, `${id} voice override`);
    return { scoreVoice: text(rule.scoreVoice, `${id} score voice`),
      measures: strings(rule.measures, `${id} override measures`), voiceId: text(rule.voiceId, `${id} musical voice`) };
  });
  const noteOverrides = movement.noteOverrides === undefined ? undefined : array(movement.noteOverrides, `${id} note overrides`).map((item) => {
    const rule = object(item, `${id} note override`);
    return { ...noteLocation(rule, `${id} note override`), voiceId: text(rule.voiceId, `${id} musical voice`) };
  });
  return {
    id, ...(groups !== undefined && { voices: groups }), ...(voiceOverrides !== undefined && { voiceOverrides }),
    ...(noteOverrides !== undefined && { noteOverrides }),
  };
}

function parseStaffRoles(value: unknown, id: string): ScoreStaffRole[] {
  const label = `${id} staff roles`;
  const roles = array(value, label).map((item) => {
    const role = object(item, label);
    return {
      partId: text(role.partId, `${label} part ID`),
      staff: count(role.staff, `${label} staff`, 1),
      role: oneOf(role.role, ["manual", "pedal"], label),
    };
  });
  assert.ok(roles.length > 0, `Empty ${label}`);
  return roles;
}

function editionEvidence(value: unknown, id: string): VerificationEdition {
  const edition = object(value, `${id} verification edition`);
  return {
    name: text(edition.name, `${id} verification edition name`),
    source: text(edition.source, `${id} verification edition source`),
    ...(edition.sha256 !== undefined && { sha256: hash(edition.sha256, `${id} verification edition SHA-256`) }),
  };
}

function normalizeVerification(value: unknown, movement: SourceMovement): MovementVerification {
  const { id, score, referenceMidi, expected, noteErrata } = movement;
  const verification = object(value, `${id} verification`);
  const edition = score ? { name: score.edition, source: score.source, sha256: score.sha256 } : editionEvidence(verification.edition, id);
  const errata = (noteErrata ?? []).map(({ measure, offsetTicks, scoreVoice, midiPitch, partId }) =>
    ({ measure, offsetTicks, scoreVoice, midiPitch, ...(partId !== undefined && { partId }) }));
  if (score && verification.edition !== undefined) {
    const declared = editionEvidence(verification.edition, id);
    assert.ok(declared.name === edition.name && declared.source === edition.source &&
      (declared.sha256 === undefined || declared.sha256 === edition.sha256), `${id} verification edition conflicts with the score`);
  }
  assert.ok(verification.tier === 1 || expected === undefined, `An expected MIDI baseline requires Tier 1 for ${id}`);

  switch (verification.tier) {
    case 1:
      assert.ok(score && referenceMidi && expected, `Tier 1 ${id} requires a score, reference MIDI, and an expected attack baseline`);
      const pair = referenceMidi.dancePair;
      if (pair) {
        assert.ok(pair.splitMeasure < expected.measures, `Dance split must lie inside ${id}`);
        assert.equal(pair.attacks[0] + pair.attacks[1], expected.attacks, `Dance attack baseline differs for ${id}`);
        assert.ok(Object.keys(expected).every((field) => field === "measures" || field === "attacks"),
          `Dance pairs require exact attacks and releases for ${id}`);
      }
      if (referenceMidi.partTracks) {
        assert.ok(!expected.redundantMidiNoteOffs && !expected.overlappingScoreAttacks && !expected.scoreOnlyAttacks?.length &&
          !expected.unplayedScoreAttacks?.length && !expected.shiftedMidiAttacks?.length && !expected.collapsedMidiUnisons?.length &&
          !expected.midiOnlyAttacks?.length && !expected.realizedOrnamentAttacks,
        `Track baselines require exact principal attacks and releases for ${id}`);
      }
      const trackGraces = referenceMidi.partTracks?.reduce((total, { graceAttacks }) => total + (graceAttacks?.length ?? 0), 0);
      const turns = referenceMidi.partTracks?.reduce((total, { measuredTurns }) => total + (measuredTurns?.length ?? 0), 0) ?? 0;
      const earlyTrackGraces = referenceMidi.partTracks?.reduce((total, { earlyGraceAttacks }) => total + (earlyGraceAttacks?.length ?? 0), 0);
      const intervalGraces = referenceMidi.partTracks?.reduce((total, { exactIntervals }) => total + (exactIntervals?.graces?.length ?? 0), 0) ?? 0;
      const collapsedUnisons = referenceMidi.partTracks?.reduce((total, { exactIntervals }) =>
        total + (exactIntervals?.collapsedUnisons?.length ?? 0), 0) || expected.collapsedMidiUnisons?.length;
      return {
        tier: 1, edition, errata,
        reference: { edition: referenceMidi.edition, source: referenceMidi.source, sha256: referenceMidi.sha256 },
        counts: { measures: expected.measures, attacks: expected.attacks },
        differences: {
          scoreOnlyAttacks: expected.scoreOnlyAttacks?.length ?? 0,
          unplayedScoreAttacks: expected.unplayedScoreAttacks?.length ?? 0,
          overlappingScoreAttacks: expected.overlappingScoreAttacks ?? 0,
          midiOnlyAttacks: (trackGraces ?? expected.midiOnlyAttacks?.length ?? 0) + (earlyTrackGraces ?? 0) + intervalGraces,
          shiftedMidiAttacks: (trackGraces ?? expected.shiftedMidiAttacks?.length ?? 0) + turns,
          ...(collapsedUnisons && { collapsedMidiUnisons: collapsedUnisons }),
          graceNotes: expected.graceNotes ?? 0,
          realizedOrnamentAttacks: referenceMidi.partTracks?.reduce((total, { ornaments }) =>
            total + (ornaments ?? []).reduce((count, { attacks }) => count + attacks.length, 0), 3 * turns) ?? expected.realizedOrnamentAttacks ?? 0,
          redundantMidiNoteOffs: expected.redundantMidiNoteOffs ?? 0,
        },
      };
    case 2: {
      assert.ok(score, `Tier 2 ${id} requires a score`);
      const measures = strings(verification.measures, `${id} human-reviewed measures`);
      assert.ok(measures.length > 0, `Tier 2 ${id} requires a measure-by-measure review`);
      return { tier: 2, edition, errata, reviewer: text(verification.reviewer, `${id} human reviewer`),
        source: text(verification.source, `${id} review source`), measures };
    }
    case 3: {
      const pending = array(verification.pending, `${id} pending verification items`).map((item) => {
        const entry = object(item, `${id} pending verification item`);
        return {
          kind: text(entry.kind, `${id} pending item kind`), description: text(entry.description, `${id} pending item description`),
          ...(entry.measure !== undefined && { measure: text(entry.measure, `${id} pending item measure`) }),
        };
      });
      assert.ok(pending.length > 0, `Tier 3 ${id} requires pending verification items`);
      return { tier: 3, edition, errata, pending };
    }
    default:
      throw new Error(`Invalid verification tier for ${id}`);
  }
}

function parseMovement(value: unknown, workId: string): NormalizedMovement {
  const input = object(value, `${workId} movement`);
  const id = safeId(input.id, `${workId} movement record ID`);
  assert.ok(isMovementId(input.movementId), `Invalid movement ID for ${id}: ${String(input.movementId)}`);
  const availability = oneOf(input.availability, ["playable", "unavailable"], `${id} availability`);
  const score = input.score === undefined ? undefined : scoreSource(input.score, id);
  assert.equal(score !== undefined, availability === "playable", `${id} must have a score exactly when playable`);
  const movement: SourceMovement = {
    ...voiceMapping(input, id),
    movementId: input.movementId,
    title: text(input.title, `${id} title`),
    kind: text(input.kind, `${id} kind`),
    availability,
    ...(input.key !== undefined && { key: text(input.key, `${id} key`) }),
    ...(score && { score }),
    ...(input.referenceMidi !== undefined && { referenceMidi: midiSource(input.referenceMidi, id) }),
    ...(input.expected !== undefined && { expected: expectedAttacks(input.expected, id) }),
    ...(input.noteErrata !== undefined && { noteErrata: array(input.noteErrata, `${id} note errata`).map((item) => noteErratum(item, id)) }),
    ...(input.staffRoles !== undefined && { staffRoles: parseStaffRoles(input.staffRoles, id) }),
  };
  assert.ok(score || movement.noteErrata === undefined, `Note errata require a score for ${id}`);
  assert.ok(score || movement.staffRoles === undefined, `Staff roles require a score for ${id}`);
  assert.ok(!movement.staffRoles || !(movement.voices?.length || movement.voiceOverrides?.length || movement.noteOverrides?.length),
    `Staff roles require automatic voice channels for ${id}`);
  assert.ok(score || movement.referenceMidi === undefined, `Reference MIDI requires a score for ${id}`);
  assert.ok(score || movement.expected === undefined, `An expected MIDI baseline requires a score for ${id}`);
  if (input.verification === undefined) {
    assert.ok(!score, `Playable movement ${id} requires a verification record`);
    return movement;
  }
  return { ...movement, verification: normalizeVerification(input.verification, movement) };
}

export function parseWorkSource(input: unknown, sourceDirectory = "fixture"): CorpusWork {
  assert.match(sourceDirectory, /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/, "Unsafe corpus source directory");
  const work = object(input, sourceDirectory);
  const workId = safeId(work.workId, `${sourceDirectory} work ID`);
  const catalogue = object(work.catalogue, `${workId} catalogue`);
  const number = text(catalogue.number, `${workId} catalogue number`);
  const sortKey = catalogue.sortKey;
  assert.ok(typeof sortKey === "number" && Number.isFinite(sortKey) && sortKey >= 0, `Invalid catalogue sort key for ${workId}`);
  if (work.bwv !== undefined) assert.equal(work.bwv, number, `${workId} BWV compatibility label must match the catalogue number`);
  const availability = oneOf(work.availability, ["playable", "unavailable"], `${workId} availability`);
  const survival = oneOf(work.survival, ["complete", "fragmentary", "lost", "unknown"], `${workId} survival`);
  assert.ok(survival !== "lost" || availability === "unavailable", `Lost work ${workId} cannot be playable`);
  const movements = array(work.movements, `${workId} movements`).map((movement) => parseMovement(movement, workId));
  assert.equal(new Set(movements.map(({ movementId }) => movementId)).size, movements.length, `Duplicate movement paths for ${workId}`);
  assert.equal(new Set(movements.map(({ id }) => id)).size, movements.length, `Duplicate movement record IDs for ${workId}`);
  const defaultMovementId = work.defaultMovementId;
  if (availability === "playable") {
    assert.ok(isMovementId(defaultMovementId) && movements.some(({ movementId, availability }) =>
      movementId === defaultMovementId && availability === "playable"), `A playable default movement is required for ${workId}`);
  } else {
    assert.equal(defaultMovementId, undefined, `Unavailable work ${workId} cannot have a default movement`);
    assert.ok(movements.every(({ availability }) => availability === "unavailable"), `Unavailable work ${workId} has playable movements`);
  }

  const aliases = work.aliases === undefined ? [] : strings(work.aliases, `${workId} aliases`);
  assert.equal(new Set([workId, ...aliases].map(normalizeWorkAlias)).size, aliases.length + 1, `Duplicate alias for ${workId}`);
  const borrowsFrom = work.borrowsFrom === undefined ? [] : array(work.borrowsFrom, `${workId} borrowsFrom`)
    .map((item) => safeId(item, `${workId} borrowsFrom ID`));
  const versionOf = work.versionOf === undefined ? undefined : safeId(work.versionOf, `${workId} versionOf ID`);
  const arrangementOf = work.arrangementOf === undefined ? undefined : safeId(work.arrangementOf, `${workId} arrangementOf ID`);
  assert.ok(![versionOf, arrangementOf, ...borrowsFrom].includes(workId), `${workId} cannot refer to itself`);
  assert.equal(new Set(borrowsFrom).size, borrowsFrom.length, `Duplicate borrowsFrom entries for ${workId}`);
  const instrumentation = strings(work.instrumentation, `${workId} instrumentation`);
  assert.ok(availability === "unavailable" || instrumentation.length > 0, `Expected instrumentation for ${workId}`);

  return {
    workId, sourceDirectory,
    catalogue: { number, label: text(catalogue.label, `${workId} catalogue label`), sortKey },
    bwv: number,
    title: text(work.title, `${workId} title`),
    composer: text(work.composer, `${workId} composer`),
    collection: text(work.collection, `${workId} collection`),
    genre: text(work.genre, `${workId} genre`),
    instrumentation, aliases, survival, availability,
    attribution: oneOf(work.attribution, ["authentic", "attributed", "disputed", "spurious", "unknown"], `${workId} attribution`),
    ...(typeof defaultMovementId === "string" && { defaultMovementId }),
    ...(work.key !== undefined && { key: text(work.key, `${workId} key`) }),
    ...(versionOf !== undefined && { versionOf }),
    ...(arrangementOf !== undefined && { arrangementOf }),
    borrowsFrom, movements,
  };
}

export function validateWorkCatalogue(works: readonly WorkMetadata[]): void {
  const aliases = new Map<string, string>();
  const records = new Set<string>();
  for (const { workId, aliases: labels, movements } of works) {
    for (const alias of [workId, ...labels]) {
      const normalized = normalizeWorkAlias(alias);
      const existing = aliases.get(normalized);
      assert.ok(existing === undefined, `Duplicate work ID or alias ${alias} for ${workId} and ${existing}`);
      aliases.set(normalized, workId);
    }
    for (const { id } of movements) {
      assert.ok(!records.has(id), `Duplicate movement record ID ${id}`);
      records.add(id);
    }
  }
}

const corpusDirectory = fileURLToPath(new URL("../../corpus/", import.meta.url));
export const works = readdirSync(corpusDirectory, { withFileTypes: true }).flatMap((entry) => {
  if (!entry.isDirectory()) return [];
  const local = join(corpusDirectory, entry.name, "sources.json");
  if (!existsSync(local)) return [];
  const manifest = readFileSync(local);
  return [{ ...parseWorkSource(JSON.parse(manifest.toString("utf8")), entry.name), manifestFile: pathToFileURL(local), manifest }];
}).sort((a, b) => a.catalogue.sortKey - b.catalogue.sortKey || (a.workId < b.workId ? -1 : a.workId === b.workId ? 0 : 1));
assert.ok(works.length > 0, "No source manifests found in corpus/");
validateWorkCatalogue(works);

export const movements: ScoredMovement[] = works.flatMap(({ workId, bwv, catalogue, composer, sourceDirectory, manifestFile, movements }) =>
  movements.filter(isScored).map(({ score, referenceMidi, ...movement }) => ({
    ...movement, workId, bwv, catalogue, composer, sourceDirectory,
    score: { ...score, url: new URL(score.file, manifestFile) },
    ...(referenceMidi && { referenceMidi: { ...referenceMidi, url: new URL(referenceMidi.file, manifestFile) } }),
  })),
);

export function conversionFiles(workManifest: URL, conversion: SourceConversion) {
  return [
    ...conversion.sources.map(({ file, sha256, archiveMember }) => ({ file, sha256, archiveMember })),
    { ...conversion.recipe, archiveMember: undefined },
  ].map((file) => ({ ...file, url: new URL(file.file, workManifest) }));
}

export function readCorpusFile({ url, sha256 }: { url: URL; sha256: string }): Buffer {
  const data = readFileSync(url);
  if (createHash("sha256").update(data).digest("hex") !== sha256) {
    throw new Error(`SHA-256 mismatch for ${url.pathname}`);
  }
  return data;
}

export function verifyReviewedMeasures(score: ScoreIR, verification: MovementVerification, id: string): void {
  if (verification.tier !== 2) return;
  assert.deepEqual(verification.measures, score.measures.map(({ number }) => number),
    `Tier 2 review for ${id} must cover every imported measure in order`);
}

export function readMovementScore(
  { catalogue, id, title, composer, score: input, noteErrata, verification, staffRoles }: ScoredMovement,
  options?: Parameters<typeof importMxl>[1],
): ScoreIR {
  const original = importMxl(readCorpusFile(input), options);
  // The manifest uses zero-based, half-open measure indices for a combined score.
  const movement = input.measureRange ? sliceScore(original, input.measureRange, id) : original;
  const score = applyNoteErrata(movement, id, noteErrata);
  verifyReviewedMeasures(score, verification, id);
  const result: ScoreIR = {
    ...score,
    workNumber: score.workNumber ?? catalogue.label,
    title: input.measureRange ? title : score.title ?? title,
    composer: score.composer ?? composer,
    ...(staffRoles !== undefined && { staffRoles }),
  };
  if (staffRoles !== undefined) scoreStaffRoles(result);
  return result;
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
