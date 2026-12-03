import type { NoteLocation } from "./score-voices.js";

export interface CatalogueReference {
  readonly number: string;
  readonly label: string;
  readonly sortKey: number;
}

export type WorkAttribution = "authentic" | "attributed" | "disputed" | "spurious" | "unknown";
export type WorkSurvival = "complete" | "fragmentary" | "lost" | "unknown";
export type WorkAvailability = "playable" | "unavailable";

export interface VerificationEdition {
  readonly name: string;
  readonly source: string;
  readonly sha256?: string;
}

export interface MidiVerificationCounts {
  readonly measures: number;
  readonly attacks: number;
}

export interface MidiVerificationDifferences {
  readonly scoreOnlyAttacks: number;
  readonly unplayedScoreAttacks: number;
  readonly overlappingScoreAttacks: number;
  readonly midiOnlyAttacks: number;
  readonly shiftedMidiAttacks: number;
  readonly collapsedMidiUnisons?: number;
  readonly graceNotes: number;
  readonly realizedOrnamentAttacks: number;
  readonly redundantMidiNoteOffs: number;
}

export interface PendingVerification {
  readonly kind: string;
  readonly description: string;
  readonly measure?: string;
}

interface EditionVerification {
  readonly edition: VerificationEdition;
  readonly errata: readonly NoteLocation[];
}

export type MovementVerification = EditionVerification & (
  | {
    readonly tier: 1;
    readonly reference: { readonly edition: string; readonly source: string; readonly sha256: string };
    readonly counts: MidiVerificationCounts;
    readonly differences: MidiVerificationDifferences;
  }
  | { readonly tier: 2; readonly reviewer: string; readonly source: string; readonly measures: readonly string[] }
  | { readonly tier: 3; readonly pending: readonly PendingVerification[] }
);

export interface MovementMetadata {
  readonly id: string;
  readonly movementId: string;
  readonly title: string;
  readonly kind: string;
  readonly key?: string;
  readonly availability: WorkAvailability;
  readonly verification?: MovementVerification;
}

export interface WorkMetadata {
  readonly workId: string;
  readonly catalogue: CatalogueReference;
  readonly title: string;
  readonly composer: string;
  readonly collection: string;
  readonly genre: string;
  readonly instrumentation: readonly string[];
  readonly aliases: readonly string[];
  readonly attribution: WorkAttribution;
  readonly survival: WorkSurvival;
  readonly availability: WorkAvailability;
  readonly defaultMovementId?: string;
  readonly key?: string;
  readonly versionOf?: string;
  readonly arrangementOf?: string;
  readonly borrowsFrom: readonly string[];
  readonly movements: readonly MovementMetadata[];
}

export function isWorkId(id: unknown): id is string {
  return typeof id === "string" && /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(id);
}

export function isMovementId(id: unknown): id is string {
  return typeof id === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && id !== "all" && id !== "index";
}

export function normalizeWorkAlias(alias: string): string {
  return alias.trim().toLowerCase().replace(/\s+/g, " ");
}

export function isStrictVerification(verification?: MovementVerification): boolean {
  return verification?.tier === 1 || verification?.tier === 2;
}
