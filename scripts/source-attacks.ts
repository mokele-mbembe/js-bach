import assert from "node:assert/strict";
import { parseMidi } from "midi-file";
import { getScoreAttackMultiset, soundingNotes, type Attack, type ScoreIR } from "../src/score-ir.js";
import { expandWrittenRepeats } from "../src/score-repeats.js";
import { soleInstrumentsByPart } from "../src/score-ties.js";

export function attackKey({ tick, midiPitch }: Attack): string {
  return `${tick}:${midiPitch}`;
}

export interface MidiReferenceTiming {
  tickRange?: [start: number, end: number];
  repeatMode?: "performed" | "written";
}

export interface ShiftedMidiAttack {
  scoreTick: number;
  midiTick: number;
  midiPitch: number;
}

function readReference(data: Uint8Array, [startTick, endTick]: [number, number] = [0, Infinity]) {
  const midi = parseMidi(data);
  const ticksPerQuarter = midi.header.ticksPerBeat;
  assert.ok(ticksPerQuarter, "Expected a MIDI reference with quarter-note timing");

  const attacks = new Map<string, Attack>();
  const attackCounts = new Map<string, number>();
  const holds = new Map<number, { start: number; end: number }[]>();
  const redundantNoteOffs: (Attack & { track: number; channel: number })[] = [];
  let end = 0;
  for (const [trackIndex, track] of midi.tracks.entries()) {
    let tick = 0;
    const active = new Map<string, number[]>();
    const lastRelease = new Map<string, number>();
    for (const event of track) {
      tick += event.deltaTime;
      if (event.type !== "noteOn" && event.type !== "noteOff") continue;
      const { noteNumber: midiPitch, channel } = event;
      const key = `${channel}:${midiPitch}`;
      if (event.type === "noteOn" && event.velocity > 0) {
        if (startTick <= tick && tick < endTick) {
          const attack = { tick: tick - startTick, midiPitch };
          const onset = attackKey(attack);
          attacks.set(onset, attack);
          attackCounts.set(onset, (attackCounts.get(onset) ?? 0) + 1);
        }
        const starts = active.get(key) ?? [];
        starts.push(tick);
        active.set(key, starts);
      } else {
        const start = active.get(key)?.shift();
        if (start === undefined) {
          // Older MIDI exports can send a second release for the same note at the same tick.
          assert.equal(lastRelease.get(key), tick, `Unmatched MIDI note-off at tick ${tick}, pitch ${midiPitch}`);
          if (startTick <= tick && tick < endTick) redundantNoteOffs.push({ tick, midiPitch, track: trackIndex, channel });
          continue;
        }
        lastRelease.set(key, tick);
        const intervals = holds.get(midiPitch) ?? [];
        intervals.push({ start: start - startTick, end: tick - startTick });
        holds.set(midiPitch, intervals);
      }
    }
    assert.ok([...active.values()].every((starts) => starts.length === 0), "Unclosed note in MIDI reference");
    end = Math.max(end, tick);
  }
  return { attacks, attackCounts, holds, ticksPerQuarter, startTick, end, redundantNoteOffs };
}

export function compareSourceAttacks(writtenScore: ScoreIR, midi: Uint8Array, { tickRange, repeatMode = "performed" }: MidiReferenceTiming = {}) {
  const performedScore = expandWrittenRepeats(writtenScore);
  const comparisonScore = repeatMode === "written" ? writtenScore : performedScore;
  const reference = readReference(midi, tickRange);
  const toMidiTick = (tick: number) => tick * reference.ticksPerQuarter / comparisonScore.ticksPerQuarter;
  const projected = getScoreAttackMultiset(comparisonScore);
  const attacks = projected.map(({ tick, midiPitch }) => ({ tick, midiPitch }));
  const midiGrid = projected.map(({ tick, midiPitch }) => ({ tick: toMidiTick(tick), midiPitch, scoreTick: tick }));
  const scoreAttackCounts = new Map(midiGrid.map((attack, index) => [attackKey(attack), projected[index].count]));
  const scoreKeys = new Set(midiGrid.map(attackKey));
  const scoreOnly = midiGrid.filter((attack) => !reference.attacks.has(attackKey(attack)));
  const midiOnly = [...reference.attacks.values()].filter((attack) => !scoreKeys.has(attackKey(attack)))
    .sort((a, b) => a.tick - b.tick || a.midiPitch - b.midiPitch);
  return { performedScore, comparisonScore, reference, toMidiTick, attacks, midiGrid, scoreOnly, midiOnly, scoreAttackCounts };
}

export function reconcileShiftedMidiAttacks(
  { comparisonScore, scoreOnly, midiOnly, scoreAttackCounts, reference, toMidiTick }: ReturnType<typeof compareSourceAttacks>,
  shifts: readonly ShiftedMidiAttack[] = [],
) {
  const remainingScoreOnly = new Map(scoreOnly.map((attack) => [attackKey(attack), attack]));
  const remainingMidiOnly = new Map(midiOnly.map((attack) => [attackKey(attack), attack]));
  const remainingScoreCounts = shifts.length ? new Map(scoreAttackCounts) : scoreAttackCounts;
  const remainingMidiCounts = shifts.length ? new Map(reference.attackCounts) : reference.attackCounts;
  for (const { scoreTick, midiTick, midiPitch } of shifts) {
    const written = attackKey({ tick: toMidiTick(scoreTick), midiPitch });
    const performed = attackKey({ tick: midiTick, midiPitch });
    const scoreCount = remainingScoreCounts.get(written) ?? 0;
    const exactMidiCount = reference.attackCounts.get(written) ?? 0;
    const midiCount = remainingMidiCounts.get(performed) ?? 0;
    // Reserve the written and MIDI notes that already agree at the original onset.
    assert.ok(scoreCount > exactMidiCount, `Missing surplus written attack for shift ${written} to ${performed}`);
    assert.ok(remainingMidiOnly.has(performed) && midiCount > 0, `Missing MIDI-only attack for shift ${written} to ${performed}`);
    remainingScoreCounts.set(written, scoreCount - 1);
    remainingMidiCounts.set(performed, midiCount - 1);
    if (scoreCount - 1 === exactMidiCount) remainingScoreOnly.delete(written);
    if (midiCount === 1) remainingMidiOnly.delete(performed);
  }
  if (comparisonScore.parts) {
    for (const [onset, written] of remainingScoreCounts) {
      const performed = remainingMidiCounts.get(onset) ?? 0;
      if (written > 0 && performed > 0) {
        assert.equal(written, performed, `Multipart attack count mismatch at ${onset}: score ${written}, MIDI ${performed}`);
      }
    }
  }
  return { remainingScoreOnly, remainingMidiOnly };
}

export function describeMidiDifferences(score: ScoreIR, toMidiTick: (tick: number) => number, midiOnly: Attack[]) {
  const graceNotes: Attack[] = [];
  const continuations = new Set<string>();
  const arpeggiatedNotes: { start: number; end: number; midiPitch: number }[] = [];
  const writtenOrnaments: {
    start: number; end: number; midiPitch: number; partId: string; instrumentId?: string; voice: string; tieStart: boolean;
    measure: string; kind: string;
  }[] = [];
  const soleInstruments = soleInstrumentsByPart(score.parts);
  for (const { measure, note, pitch } of soundingNotes(score)) {
    const attack = { tick: toMidiTick(measure.startTick + note.offsetTicks), midiPitch: pitch };
    const scope = note.partId ?? score.partId;
    const instrument = note.instrumentId ?? soleInstruments.get(scope);
    if (note.grace) {
      assert.equal(note.durationTicks, 0);
      graceNotes.push(attack);
    }
    if (note.tieStop) continuations.add(attackKey(attack));
    const previous = note.tieStop ? writtenOrnaments.find(({ end, midiPitch, partId, instrumentId, voice, tieStart }) =>
      tieStart && end === attack.tick && midiPitch === attack.midiPitch && partId === scope && instrumentId === instrument && voice === note.voice,
    ) : undefined;
    const end = attack.tick + toMidiTick(note.durationTicks);
    if (note.notations.some(({ kind }) => kind === "arpeggiate")) {
      arpeggiatedNotes.push({ start: attack.tick, end, midiPitch: attack.midiPitch });
    }
    const ornament = note.notations.find(({ kind }) => kind === "trill-mark" || kind === "inverted-mordent" || kind === "mordent");
    if (previous) {
      previous.end = end;
      previous.tieStart = note.tieStart;
    } else if (ornament) {
      writtenOrnaments.push({ start: attack.tick, end, midiPitch: attack.midiPitch, partId: scope, instrumentId: instrument, voice: note.voice, tieStart: note.tieStart,
        measure: measure.number, kind: ornament.kind });
    }
  }
  const differences = midiOnly.map((attack) => ({
    attack,
    ornaments: writtenOrnaments.filter(({ start, end, midiPitch, kind }) => {
      const interval = kind === "mordent" ? midiPitch - attack.midiPitch : attack.midiPitch - midiPitch;
      return start <= attack.tick && attack.tick < end && interval >= 0 && interval <= 2;
    }).map(({ measure, kind, voice }) => ({ measure, kind, voice })),
    onBeatGrace: graceNotes.some((note) => note.midiPitch === attack.midiPitch && note.tick === attack.tick),
    earlyGrace: graceNotes.some((note) => note.midiPitch === attack.midiPitch && attack.tick < note.tick
      && note.tick - attack.tick <= toMidiTick(score.ticksPerQuarter) / 2),
    staggeredChord: arpeggiatedNotes.some(({ start, end, midiPitch }) =>
      midiPitch === attack.midiPitch && start < attack.tick && attack.tick < end,
    ),
    tieContinuation: continuations.has(attackKey(attack)),
  }));
  return { graceNotes, differences };
}
