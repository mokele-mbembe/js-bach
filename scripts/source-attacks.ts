import assert from "node:assert/strict";
import { parseMidi } from "midi-file";
import { getScoreAttackMultiset, midiPitch, soundingNotes, type Attack, type NotationMark, type NoteEvent, type ScoreIR } from "../src/score-ir.js";
import { expandWrittenRepeats, planScoreVisits } from "../src/score-repeats.js";
import { soleInstrumentsByPart } from "../src/score-ties.js";
import { sliceScore } from "./score-slice.js";
import { attackKey, type CollapsedMidiUnison, type midiRepeatModes } from "./source-attack-anchors.js";

export { attackKey } from "./source-attack-anchors.js";

export interface MidiReferenceTiming {
  tickRange?: [start: number, end: number];
  repeatMode?: typeof midiRepeatModes[number];
  /** Quantize absolute onsets only when the reference export requires it. */
  tickRounding?: "nearest";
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
  const attackStreams = new Map<string, string>();
  const holds = new Map<number, { start: number; end: number }[]>();
  const redundantNoteOffs: (Attack & { track: number; channel: number })[] = [];
  const noteStreams = new Set<string>();
  let end = 0;
  for (const [trackIndex, track] of midi.tracks.entries()) {
    let tick = 0;
    let port = 0;
    const active = new Map<string, number[]>();
    const lastRelease = new Map<string, number>();
    for (const event of track) {
      tick += event.deltaTime;
      if (event.type === "portPrefix") port = event.port;
      if (event.type !== "noteOn" && event.type !== "noteOff") continue;
      const { noteNumber: midiPitch, channel } = event;
      const stream = `${trackIndex}:${port}:${channel}`;
      noteStreams.add(stream);
      const key = `${port}:${channel}:${midiPitch}`;
      if (event.type === "noteOn" && event.velocity > 0) {
        if (startTick <= tick && tick < endTick) {
          const attack = { tick: tick - startTick, midiPitch };
          const onset = attackKey(attack);
          attacks.set(onset, attack);
          attackCounts.set(onset, (attackCounts.get(onset) ?? 0) + 1);
          attackStreams.set(onset, stream);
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
  return { attacks, attackCounts, attackStreams, holds, ticksPerQuarter, startTick, end, redundantNoteOffs,
    singleNoteStream: noteStreams.size === 1, synchronousTracks: midi.header.format !== 2 };
}

/** One native MIDI plays both binary dances with reprises, stopping before the editorial return. */
function beforeDaCapo(written: ScoreIR, performed: ScoreIR) {
  const ends = written.measures.flatMap(({ repeatEnd }, index) => repeatEnd === 2 ? [index + 1] : []);
  assert.ok(ends.length === 4 && ends[3] === written.measures.length, "Expected two reprises per dance");
  const visits: number[] = [];
  let start = 0;
  for (const end of ends) {
    const section = Array.from({ length: end - start }, (_, index) => index + start);
    visits.push(...section, ...section);
    start = end;
  }
  for (const [index, { navigation }] of written.measures.entries()) {
    const expected = index + 1 === ends[1] ? [{ kind: "fine" }] :
      index + 1 === ends[3] ? [{ kind: "dacapo", passes: [2] }] : [];
    assert.deepEqual(navigation ?? [], expected, `Unexpected dance navigation at written measure ${index + 1}`);
  }
  const returnOfI = Array.from({ length: ends[1] }, (_, index) => index);
  assert.deepEqual(planScoreVisits(written.measures).map(({ measureIndex }) => measureIndex),
    [...visits, ...returnOfI], "Expected every reprise twice and one unrepeated return of I");
  return sliceScore(performed, [0, visits.length], "Dances before da capo");
}

export function compareSourceAttacks(writtenScore: ScoreIR, midi: Uint8Array,
  { tickRange, repeatMode = "performed", tickRounding }: MidiReferenceTiming = {}) {
  const performedScore = expandWrittenRepeats(writtenScore);
  const comparisonScore = repeatMode === "written" ? writtenScore :
    repeatMode === "before-da-capo" ? beforeDaCapo(writtenScore, performedScore) : performedScore;
  const reference = readReference(midi, tickRange);
  const toMidiTick = (tick: number) => {
    const projected = tick * reference.ticksPerQuarter / comparisonScore.ticksPerQuarter;
    return tickRounding === "nearest" ? Math.round(projected) : projected;
  };
  if (repeatMode === "before-da-capo") {
    const last = comparisonScore.measures.at(-1)!;
    assert.equal(reference.end, toMidiTick(last.startTick + last.durationTicks), "Native MIDI must cover both repeated dances exactly");
  }
  const projected = getScoreAttackMultiset(comparisonScore);
  const attacks = projected.map(({ tick, midiPitch }) => ({ tick, midiPitch }));
  const midiGrid = projected.map(({ tick, midiPitch }) => ({ tick: toMidiTick(tick), midiPitch, scoreTick: tick }));
  if (tickRounding) {
    assert.equal(new Set(midiGrid.map(a => a.tick)).size, new Set(midiGrid.map(a => a.scoreTick)).size,
      "Reference tick rounding merges distinct written onsets");
  }
  const scoreAttackCounts = new Map(midiGrid.map((attack, index) => [attackKey(attack), projected[index].count]));
  const scoreKeys = new Set(midiGrid.map(attackKey));
  const scoreOnly = midiGrid.filter((attack) => !reference.attacks.has(attackKey(attack)));
  const midiOnly = [...reference.attacks.values()].filter((attack) => !scoreKeys.has(attackKey(attack)))
    .sort((a, b) => a.tick - b.tick || a.midiPitch - b.midiPitch);
  return { performedScore, comparisonScore, reference, toMidiTick, attacks, midiGrid, scoreOnly, midiOnly, scoreAttackCounts };
}

type AttackComparison = ReturnType<typeof compareSourceAttacks>;

export function sharedAttackCountDifferences({ comparisonScore, midiGrid, scoreAttackCounts, reference }: AttackComparison) {
  const gaps = new Map(midiGrid.flatMap(({ scoreTick, tick, midiPitch }) => {
    const key = attackKey({ tick, midiPitch });
    const scoreCount = scoreAttackCounts.get(key)!;
    const midiCount = reference.attackCounts.get(key);
    if (midiCount === undefined || scoreCount === midiCount) return [];
    return [[attackKey({ tick: scoreTick, midiPitch }), {
      scoreTick, midiTick: tick + reference.startTick, midiPitch, scoreCount, midiCount,
      scoreVoices: [] as string[], scoreStaffs: [] as number[],
    }] as const];
  }));
  if (gaps.size > 0) {
    for (const { measure, note, pitch } of soundingNotes(comparisonScore)) {
      if (!note.tieStop && !note.grace) {
        const gap = gaps.get(attackKey({ tick: measure.startTick + note.offsetTicks, midiPitch: pitch }));
        if (gap) {
          gap.scoreVoices.push(note.voice);
          gap.scoreStaffs.push(note.staff);
        }
      }
    }
  }
  return gaps;
}

function writtenVoiceStreams({ comparisonScore, toMidiTick, scoreAttackCounts, reference }: AttackComparison) {
  const streams = new Map<string, Set<string>>();
  for (const { measure, note, pitch } of soundingNotes(comparisonScore)) {
    if (note.tieStop || note.grace) continue;
    const key = attackKey({ tick: toMidiTick(measure.startTick + note.offsetTicks), midiPitch: pitch });
    if (scoreAttackCounts.get(key) !== 1 || reference.attackCounts.get(key) !== 1) continue;
    const voice = `${note.staff}:${note.voice}`;
    const matches = streams.get(voice) ?? new Set<string>();
    matches.add(reference.attackStreams.get(key)!);
    streams.set(voice, matches);
  }
  return streams;
}

/** Check the complete set of shared count gaps against the independently reviewed anchors. */
export function verifyCollapsedMidiUnisons(comparison: AttackComparison, unisons: readonly CollapsedMidiUnison[]): void {
  const { comparisonScore, reference, toMidiTick } = comparison;
  if (unisons.length) {
    assert.ok(!comparisonScore.parts, "Collapsed MIDI unisons are unsupported for multipart scores");
    assert.ok(reference.synchronousTracks, "Collapsed MIDI unisons require synchronous MIDI tracks");
  }
  const voiceStreams = unisons.length > 0 && !reference.singleNoteStream ? writtenVoiceStreams(comparison) : undefined;
  const gaps = sharedAttackCountDifferences(comparison);
  for (const unison of unisons) {
    const key = attackKey(unison);
    const gap = gaps.get(key);
    assert.ok(gap && gap.scoreCount > 1 && gap.midiCount === 1, `Expected a collapsed MIDI unison at ${key}`);
    assert.ok(new Set(gap.scoreVoices).size === gap.scoreCount, `Collapsed MIDI unison at ${key} lacks distinct written voices`);
    assert.deepEqual([...gap.scoreVoices].sort(), [...unison.scoreVoices].sort(), `Collapsed MIDI unison voices differ at ${key}`);
    if (voiceStreams) {
      const stream = reference.attackStreams.get(attackKey({ tick: toMidiTick(unison.tick), midiPitch: unison.midiPitch }))!;
      for (const [index, voice] of gap.scoreVoices.entries()) {
        const matches = voiceStreams.get(`${gap.scoreStaffs[index]}:${voice}`);
        assert.ok(matches?.size === 1 && matches.has(stream), `Collapsed MIDI unison at ${key} lacks a shared MIDI note stream for voice ${voice}`);
      }
    }
    gaps.delete(key);
  }
  assert.deepEqual([...gaps.keys()], [], "Unexplained shared MIDI attack count differences");
}

export function reconcileShiftedMidiAttacks(
  { comparisonScore, scoreOnly, midiOnly, scoreAttackCounts, reference, toMidiTick }: AttackComparison,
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

// Studio's PrallDown in BWV 935 starts on the upper neighbour. Only the
// penultimate note may descend below the principal, before the final return.
function prallDownDeparture({ tick, midiPitch }: Attack, end: number, attacks: readonly Attack[]) {
  const run = attacks.filter(a => tick <= a.tick && a.tick < end).sort((a, b) => a.tick - b.tick);
  if (run.length < 4 || run.length % 2 || run[0].tick !== tick) return;
  const upper = run[0].midiPitch;
  const lower = run[run.length - 2];
  if (upper <= midiPitch || upper > midiPitch + 2 || lower.midiPitch >= midiPitch || lower.midiPitch < midiPitch - 2) return;
  if (run.at(-1)?.midiPitch !== midiPitch || run.some((a, i) => i > 0 && a.tick <= run[i - 1].tick)) return;
  if (run.slice(0, -2).every((a, i) => a.midiPitch === (i % 2 ? midiPitch : upper))) return lower;
}

// A measured mordent may cross an augmented second in harmonic minor.
// Require a written accidental on the correct side and the exact middle
// attack of the three-note figure. Preserve the usual two-semitone limit
// everywhere else.
function augmentedSecond(note: NoteEvent, mark: NotationMark, attack: Attack, span: number): Attack | undefined {
  const upper = mark.kind === "inverted-mordent";
  const attrs = mark.attributes;
  if ((!upper && mark.kind !== "mordent") || attrs.long === "yes" || attrs.beats !== "3" || attrs["start-note"] !== "main") return;
  const sign = note.notations.find(n => n.source === "ornaments" && n.kind === "accidental-mark" &&
    (n.attributes.placement ?? "above") === (upper ? "above" : "below"));
  const alter = sign?.text === "sharp" ? 1 : sign?.text === "flat" ? -1 : sign?.text === "natural" ? 0 : undefined;
  if (alter === undefined) return;
  const steps = ["C", "D", "E", "F", "G", "A", "B"] as const;
  const degree = steps.indexOf(note.pitch.step) + (upper ? 1 : -1);
  const delta = midiPitch({ step: steps[(degree + 7) % 7], octave: note.pitch.octave + Math.floor(degree / 7), alter }) - midiPitch(note.pitch);
  const percent = Number(attrs["second-beat"]);
  if (Math.abs(delta) !== 3 || !(percent > 0 && percent < Number(attrs["last-beat"]) && Number(attrs["last-beat"]) < 100)) return;
  const tick = attack.tick + Math.floor(Math.floor(percent * 10) * span / 1000);
  return { tick, midiPitch: attack.midiPitch + delta };
}

export function describeMidiDifferences(score: ScoreIR, toMidiTick: (tick: number) => number, midiOnly: Attack[],
  beforeShifts: readonly Attack[] = midiOnly) {
  const graceNotes: Attack[] = [];
  const continuations = new Set<string>();
  const arpeggiatedNotes: { start: number; end: number; midiPitch: number }[] = [];
  // A written Schleifer has two rising grace notes before the delayed principal.
  // Limit the match to that exact three-attack sequence. The ordinary grace rule
  // only covers the first note, which starts on the beat.
  const slides = new Map<Attack, { measure: string; kind: string; voice: string; start: number; midiPitch: number }>();
  const writtenOrnaments: {
    start: number; end: number; midiPitch: number; partId: string; instrumentId?: string; voice: string; tieStart: boolean;
    measure: string; kind: string; compound: boolean; approachBelow: boolean; departure?: Attack; augmented?: Attack;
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
    if (!note.grace && !note.tieStop && note.notations.some(({ kind }) => kind === "schleifer")) {
      const graces = [...soundingNotes(score)].filter(({ measure: m, note: n }) => m === measure && n.grace &&
        n.offsetTicks === note.offsetTicks && n.staff === note.staff && n.voice === note.voice &&
        n.partId === note.partId && n.instrumentId === note.instrumentId).map((n) => n.pitch);
      const pitches = [...graces, pitch];
      if (graces.length === 2 && pitches.slice(1).every((p, i) => p > pitches[i] && p - pitches[i] <= 2)) {
        const run = beforeShifts.filter((a) => attack.tick <= a.tick && a.tick < end && pitches.includes(a.midiPitch))
          .sort((a, b) => a.tick - b.tick);
        if (run.length === 3 && run[0].tick === attack.tick && run[0].tick < run[1].tick && run[1].tick < run[2].tick &&
            run.every((a, i) => a.midiPitch === pitches[i])) {
          for (const grace of run.slice(0, 2)) slides.set(grace, { measure: measure.number, kind: "schleifer",
            voice: note.voice, start: attack.tick, midiPitch: pitch });
        }
      }
    }
    const ornament = note.notations.find(({ kind }) => kind === "trill-mark" || kind === "inverted-mordent" || kind === "mordent" || kind === "turn");
    if (previous) {
      previous.end = end;
      previous.tieStart = note.tieStart;
    } else if (ornament) {
      const longPrall = !note.grace && !note.tieStop && ornament.kind === "inverted-mordent" && ornament.attributes.long === "yes";
      writtenOrnaments.push({ start: attack.tick, end, midiPitch: attack.midiPitch, partId: scope, instrumentId: instrument, voice: note.voice, tieStart: note.tieStart,
        measure: measure.number, kind: ornament.kind,
        augmented: augmentedSecond(note, ornament, attack, end - attack.tick),
        approachBelow: longPrall && ornament.attributes.approach === "below",
        departure: longPrall && (ornament.attributes.departure === "below" ||
          (ornament.attributes.departure === "above" && ornament.attributes.beats === "12" && ornament.attributes["start-note"] === "upper"))
          ? prallDownDeparture(attack, end, beforeShifts) : undefined,
        compound: ornament.kind === "turn" || (ornament.kind === "mordent" && ornament.attributes.long === "yes") });
    }
  }
  const differences = midiOnly.map((attack) => {
    const matches = writtenOrnaments.filter(({ start, end, midiPitch, kind, compound, approachBelow, departure, augmented }) => {
      const interval = attack.midiPitch - midiPitch;
      const prefix = approachBelow && attack.tick === start && (interval === -1 || interval === -2);
      const neighbor = compound ? Math.abs(interval) <= 2
        : kind === "mordent" ? -2 <= interval && interval <= 0 : 0 <= interval && interval <= 2;
      const suffix = departure?.tick === attack.tick && departure.midiPitch === attack.midiPitch;
      const marked = augmented?.tick === attack.tick && augmented.midiPitch === attack.midiPitch;
      return start <= attack.tick && attack.tick < end && (neighbor || prefix || suffix || marked);
    });
    const figure = slides.get(attack);
    const anchored = figure ? [...matches, figure] : matches;
    return {
      attack,
      ornaments: anchored.map(({ measure, kind, voice }) => ({ measure, kind, voice })),
      ornamentAnchors: anchored.map(({ start, midiPitch }) => ({ tick: start, midiPitch })),
      onBeatGrace: graceNotes.some((note) => note.midiPitch === attack.midiPitch && note.tick === attack.tick),
      earlyGrace: graceNotes.some((note) => note.midiPitch === attack.midiPitch && attack.tick < note.tick
        && note.tick - attack.tick <= toMidiTick(score.ticksPerQuarter) / 2),
      staggeredChord: arpeggiatedNotes.some(({ start, end, midiPitch }) =>
        midiPitch === attack.midiPitch && start < attack.tick && attack.tick < end,
      ),
      tieContinuation: continuations.has(attackKey(attack)),
    };
  });
  return { graceNotes, differences };
}
