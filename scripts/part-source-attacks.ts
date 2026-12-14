import assert from "node:assert/strict";
import { parseMidi, writeMidi } from "midi-file";
import { soundingNotes, type Attack, type MeasureIR, type NoteEvent, type ScoreIR } from "../src/score-ir.js";
import { attackKey, compareSourceAttacks, describeMidiDifferences, reconcileShiftedMidiAttacks, verifyCollapsedMidiUnisons,
  type MidiReferenceTiming } from "./source-attacks.js";
import { verifyPartMidiIntervals, type PartMidiIntervals } from "./part-midi-intervals.js";

export interface PartMidiOrnament {
  anchorTick: number;
  anchorPitch: number;
  attacks: Attack[];
}

/** Four equal notes filling one written turn, starting on the upper neighbour. */
export interface PartMidiTurn {
  anchorTick: number;
  anchorPitch: number;
  upperPitch: number;
  lowerPitch: number;
}

export interface PartMidiBaseline {
  partId: string;
  track: number;
  attacks: number;
  ornaments?: PartMidiOrnament[];
  measuredTurns?: PartMidiTurn[];
  graceAttacks?: PartMidiGraceAttack[];
  earlyGraceAttacks?: PartMidiEarlyGraceAttack[];
  exactIntervals?: PartMidiIntervals;
}

/** Track-local native MIDI ticks measured from the start of the comparison. */
interface PartMidiGraceAnchor {
  anchorTick: number;
  anchorPitch: number;
  gracePitch: number;
}

export interface PartMidiGraceAttack extends PartMidiGraceAnchor {
  principalMidiTick: number;
}

export interface PartMidiEarlyGraceAttack extends PartMidiGraceAnchor {
  midiTick: number;
}

function reconcilePartFigures(comparison: ReturnType<typeof compareSourceAttacks>,
  graces: readonly (PartMidiGraceAttack | PartMidiEarlyGraceAttack)[], turns: readonly PartMidiTurn[], label: string) {
  const { comparisonScore, reference, toMidiTick, scoreOnly, midiOnly } = comparison;
  if (!graces.length && !turns.length) return { remainingScoreOnly: scoreOnly, remainingMidiOnly: midiOnly };
  const anchorTicks = new Set([...graces, ...turns].map(({ anchorTick }) => anchorTick));
  const byTick = new Map<number, { measure: MeasureIR; note: NoteEvent; pitch: number; scoreTick: number }[]>();
  for (const { measure, note, pitch } of soundingNotes(comparisonScore)) {
    const scoreTick = measure.startTick + note.offsetTicks;
    const tick = toMidiTick(scoreTick);
    if (!anchorTicks.has(tick)) continue;
    const entries = byTick.get(tick) ?? [];
    entries.push({ measure, note, pitch, scoreTick });
    byTick.set(tick, entries);
  }
  const extraKeys = new Set<string>();
  const principalKeys = new Set<string>();
  const missing = new Set(scoreOnly.map(attackKey));
  const extra = new Set(midiOnly.map(attackKey));
  const shifts = graces.flatMap((grace) => {
    const { anchorTick, anchorPitch, gracePitch } = grace;
    const onBeat = "principalMidiTick" in grace;
    const graceTick = onBeat ? anchorTick : grace.midiTick;
    const principalMidiTick = onBeat ? grace.principalMidiTick : anchorTick;
    const anchorKey = attackKey({ tick: anchorTick, midiPitch: anchorPitch });
    const graceKey = attackKey({ tick: graceTick, midiPitch: gracePitch });
    const principalKey = attackKey({ tick: principalMidiTick, midiPitch: anchorPitch });
    const atAnchor = byTick.get(anchorTick) ?? [];
    const principals = atAnchor.filter(({ note, pitch }) => !note.grace && !note.tieStop && pitch === anchorPitch);
    assert.equal(principals.length, 1, `Grace shift must identify one written principal ${anchorKey} in ${label}`);
    const [{ measure, note, scoreTick }] = principals;
    const previousEvent = measure.events[measure.events.indexOf(note) - 1];
    const writtenGrace = atAnchor.find(({ note: grace, pitch }) => grace === previousEvent && pitch === gracePitch &&
      grace.grace && !grace.chord && !note.chord && !("steal-time-previous" in grace.grace.attributes) &&
      grace.voice === note.voice && grace.staff === note.staff && grace.instrumentId === note.instrumentId);
    assert.ok(writtenGrace?.note.grace,
      `Grace shift must identify one written grace immediately before its principal ${graceKey} in ${label}`);
    if (onBeat) {
      assert.ok(anchorTick < principalMidiTick && principalMidiTick < toMidiTick(scoreTick + note.durationTicks),
        `Grace shift must stay within principal duration ${anchorKey} in ${label}`);
      assert.ok(missing.has(anchorKey) && extra.has(principalKey) && reference.attackCounts.get(principalKey) === 1 &&
        !extraKeys.has(principalKey) && !principalKeys.has(principalKey),
        `Grace shift requires one displaced principal ${anchorKey} in ${label}`);
    } else {
      const attributes = writtenGrace.note.grace.attributes;
      const explicitTiming = ["steal-time-following", "make-time"].find((attribute) => attribute in attributes);
      assert.ok(explicitTiming === undefined,
        `Early MIDI grace ${graceKey} has unsupported MusicXML timing attribute ${explicitTiming} in ${label}`);
      assert.ok(graceTick >= 0 && graceTick < anchorTick && anchorTick - graceTick <= reference.ticksPerQuarter / 2,
        `Early MIDI grace ${graceKey} must precede its anchor by at most half a quarter note in ${label}`);
      assert.ok(reference.attackCounts.get(anchorKey) === 1 && !principalKeys.has(principalKey),
        `Early MIDI grace ${graceKey} requires one on-time principal in ${label}`);
    }
    assert.ok(!extraKeys.has(graceKey) && !principalKeys.has(graceKey) && extra.has(graceKey) && reference.attackCounts.get(graceKey) === 1,
      `Grace shift requires one distinct MIDI grace ${graceKey} in ${label}`);
    assert.equal(reference.attackStreams.get(graceKey), reference.attackStreams.get(principalKey),
      `MIDI grace ${graceKey} and its principal must share the same stream in ${label}`);
    assert.ok(reference.holds.get(gracePitch)?.some(({ start, end }) => start === graceTick && start < end && end <= principalMidiTick),
      `MIDI grace ${graceKey} must release by the principal attack in ${label}`);
    assert.ok(reference.holds.get(anchorPitch)?.some(({ start, end }) => start === principalMidiTick && start < end),
      `MIDI principal ${principalKey} must have positive duration in ${label}`);
    extraKeys.add(graceKey);
    principalKeys.add(principalKey);
    return onBeat ? [{ scoreTick, midiTick: principalMidiTick, midiPitch: anchorPitch }] : [];
  });
  for (const { anchorTick, anchorPitch, upperPitch, lowerPitch } of turns) {
    const anchor = attackKey({ tick: anchorTick, midiPitch: anchorPitch });
    const atAnchor = (byTick.get(anchorTick) ?? []).filter(({ note, pitch }) =>
      !note.grace && !note.tieStop && pitch === anchorPitch);
    assert.ok(missing.has(anchor) && atAnchor.length === 1 && !atAnchor[0].note.tieStart &&
      atAnchor[0].note.notations.some(({ kind }) => kind === "turn"), `Expected one displaced written turn ${anchor} in ${label}`);
    const [{ note, scoreTick }] = atAnchor;
    const unit = toMidiTick(note.durationTicks) / 4;
    // A raised principal can be an augmented second above its lower neighbour.
    // Allow that interval only in this fully specified and independently timed figure.
    const lower = anchorPitch - lowerPitch;
    assert.ok(Number.isSafeInteger(unit) && unit > 1 && upperPitch > anchorPitch && upperPitch <= anchorPitch + 2 &&
      (lower === 1 || lower === 2 || (lower === 3 && note.pitch.alter === 1 && upperPitch === anchorPitch + 1)),
    `Invalid measured turn ${anchor} in ${label}`);
    const stream = reference.attackStreams.get(attackKey({ tick: anchorTick, midiPitch: upperPitch }));
    for (const [index, midiPitch] of [upperPitch, anchorPitch, lowerPitch, anchorPitch].entries()) {
      const tick = anchorTick + index * unit;
      const key = attackKey({ tick, midiPitch });
      assert.ok(extra.has(key) && !extraKeys.has(key) && !principalKeys.has(key) && reference.attackCounts.get(key) === 1 &&
        reference.attackStreams.get(key) === stream &&
        reference.holds.get(midiPitch)?.some(({ start, end }) => start === tick && end === tick + unit - 1),
      `Expected a distinct measured turn interval at ${key} in ${label}`);
      if (index === 1) {
        shifts.push({ scoreTick, midiTick: tick, midiPitch });
        principalKeys.add(key);
      } else {
        extraKeys.add(key);
      }
    }
  }
  const remaining = reconcileShiftedMidiAttacks(comparison, shifts);
  return { remainingScoreOnly: [...remaining.remainingScoreOnly.values()],
    remainingMidiOnly: [...remaining.remainingMidiOnly.values()].filter((attack) => !extraKeys.has(attackKey(attack))) };
}

/** Compare physical source tracks before pooling concurrent pitches from different parts. */
export function verifyPartMidiAttacks(score: ScoreIR, bytes: Uint8Array, timing: MidiReferenceTiming,
  baselines: readonly PartMidiBaseline[]): void {
  assert.ok(score.parts, "Per-track MIDI verification requires a multipart score");
  assert.deepEqual(baselines.map(({ partId }) => partId), score.parts.map(({ id }) => id),
    "MIDI track baselines must cover the physical score parts in order");
  const { header, tracks } = parseMidi(bytes);
  assert.notEqual(header.format, 2, "Per-track MIDI verification requires a shared timeline");
  const trackIndices = new Set(baselines.map(({ track }) => track));
  assert.equal(trackIndices.size, baselines.length, "A physical MIDI track must be assigned once");
  const [start, end] = timing.tickRange ?? [0, Infinity];
  for (const [index, events] of tracks.entries()) {
    if (trackIndices.has(index)) continue;
    let tick = 0;
    assert.ok(!events.some((event) => {
      tick += event.deltaTime;
      return start <= tick && tick < end && (event.type === "noteOn" || event.type === "noteOff");
    }), `Unassigned sounding MIDI track ${index}`);
  }

  for (const { partId, track, attacks, ornaments = [], graceAttacks = [], earlyGraceAttacks = [], measuredTurns = [], exactIntervals } of baselines) {
    const label = `${partId} vs MIDI track ${track}`;
    assert.ok(tracks[track], `Missing ${label}`);
    const scopedScore = { ...score, measures: score.measures.map((measure) => ({
      ...measure, events: measure.events.filter((event) => event.kind === "note" && event.partId === partId),
    })) };
    const scopedMidi = Uint8Array.from(writeMidi({ header: { ...header, numTracks: 1 }, tracks: [tracks[track]] }));
    const comparison = compareSourceAttacks(scopedScore, scopedMidi, timing);
    assert.equal([...comparison.scoreAttackCounts.values()].reduce((total, count) => total + count, 0), attacks, label);
    if (exactIntervals) {
      assert.ok(!timing.tickRange && !ornaments.length && !graceAttacks.length && !earlyGraceAttacks.length && !measuredTurns.length,
        `Exact held intervals require an uncut reference and one set of notation anchors in ${label}`);
      verifyPartMidiIntervals(comparison, exactIntervals, label);
      continue;
    }
    verifyCollapsedMidiUnisons(comparison, []);
    assert.deepEqual(comparison.reference.redundantNoteOffs, [], `Redundant releases in ${label}`);
    for (const { anchorTick, anchorPitch } of measuredTurns) {
      assert.ok(!ornaments.some((o) => o.anchorTick === anchorTick && o.anchorPitch === anchorPitch),
        `Measured turn cannot have additional ornament attacks in ${label}`);
    }
    const { remainingScoreOnly, remainingMidiOnly } = reconcilePartFigures(comparison, [...graceAttacks, ...earlyGraceAttacks], measuredTurns, label);
    assert.deepEqual(remainingScoreOnly, [], `Missing written attacks in ${label}`);

    const expected = new Map(ornaments.flatMap((ornament) => ornament.attacks.map((attack) => [attackKey(attack), ornament] as const)));
    assert.equal(expected.size, ornaments.reduce((total, ornament) => total + ornament.attacks.length, 0),
      `Duplicate ornament MIDI attacks in ${label}`);
    assert.deepEqual(remainingMidiOnly.map(attackKey).sort(), [...expected.keys()].sort(), `Unexpected MIDI-only attacks in ${label}`);
    if (expected.size) {
      const { comparisonScore, toMidiTick, reference } = comparison;
      for (const { attack, ornamentAnchors } of describeMidiDifferences(comparisonScore, toMidiTick, remainingMidiOnly).differences) {
        const key = attackKey(attack);
        const { anchorTick, anchorPitch } = expected.get(key)!;
        assert.equal(ornamentAnchors.filter(({ tick, midiPitch }) => tick === anchorTick && midiPitch === anchorPitch).length, 1,
          `MIDI ornament ${key} must match one written anchor in ${label}`);
        assert.equal(reference.attackCounts.get(key), 1, `MIDI ornament ${key} must have multiplicity one in ${label}`);
      }
    }
  }
}
