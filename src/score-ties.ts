import type { ScoreIR, WrittenPitch } from "./score-ir.js";

export function soleInstrumentsByPart(parts: ScoreIR["parts"]): ReadonlyMap<string, string> {
  const ids = new Map<string, string>();
  for (const { id, instruments } of parts ?? []) {
    if (instruments?.length === 1) ids.set(id, instruments[0].id);
  }
  return ids;
}

export function tieKey(
  tick: number, { step, alter, octave }: WrittenPitch, partId: string, soundingPitch: number, instrumentId?: string, staff?: number,
): string {
  return JSON.stringify([tick, partId, instrumentId, step, alter, octave, soundingPitch, staff]);
}

export function tieStartVoice(continuations: ReadonlyMap<string, unknown> | undefined, voice: string): string | undefined {
  // A single matching tie can continue under a different exported voice ID.
  if (continuations?.has(voice)) return voice;
  if (continuations?.size === 1) return continuations.keys().next().value;
}
