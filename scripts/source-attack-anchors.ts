import assert from "node:assert/strict";
import type { Attack } from "../src/score-ir.js";

export const midiRepeatModes = ["performed", "written", "before-da-capo"] as const;

export function attackKey({ tick, midiPitch }: Attack): string {
  return `${tick}:${midiPitch}`;
}

export interface CollapsedMidiUnison extends Attack {
  scoreVoices: string[];
}

export function readCollapsedMidiUnisons(value: unknown): CollapsedMidiUnison[] {
  assert.ok(Array.isArray(value), "Expected a list of collapsed MIDI unison anchors");
  const seen = new Set<string>();
  return value.map((item) => {
    assert.ok(item && typeof item === "object" && !Array.isArray(item), "Invalid collapsed MIDI unison anchor");
    assert.deepEqual(Object.keys(item).sort(), ["midiPitch", "scoreVoices", "tick"], "Invalid collapsed MIDI unison fields");
    const { tick, midiPitch, scoreVoices } = item as CollapsedMidiUnison;
    assert.ok(Number.isSafeInteger(tick) && tick >= 0, "Invalid collapsed MIDI unison tick");
    assert.ok(Number.isInteger(midiPitch) && midiPitch >= 0 && midiPitch <= 127, "Invalid collapsed MIDI unison pitch");
    assert.ok(Array.isArray(scoreVoices) && scoreVoices.length > 1 &&
      scoreVoices.every((voice) => typeof voice === "string" && voice.trim() === voice && voice.length > 0) &&
      new Set(scoreVoices).size === scoreVoices.length, "Collapsed MIDI unison requires distinct written voices");
    const key = attackKey({ tick, midiPitch });
    assert.ok(!seen.has(key), `Duplicate collapsed MIDI unison at ${key}`);
    seen.add(key);
    return { tick, midiPitch, scoreVoices: [...scoreVoices].sort() };
  });
}
