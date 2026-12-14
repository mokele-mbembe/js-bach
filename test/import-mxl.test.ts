import assert from "node:assert/strict";
import { test } from "node:test";
import { writeMidi, type MidiEvent } from "midi-file";
import { isTier1Movement, applyNoteErrata, movements, performanceForMovement, readCorpusFile, readMovementScore } from "../scripts/corpus.js";
import { verifyDancePairReference } from "../scripts/dance-pair-reference.js";
import { wtcMovementIds } from "../scripts/corpus-baseline.js";
import { importMusicXml, importMxl } from "../src/import-mxl.js";
import { getScoreAttacks, midiPitch, type Attack, type NoteEvent, type ScoreIR } from "../src/score-ir.js";
import { readCollapsedMidiUnisons } from "../scripts/source-attack-anchors.js";
import { verifyPartMidiAttacks } from "../scripts/part-source-attacks.js";
import { attackKey, compareSourceAttacks, describeMidiDifferences, reconcileShiftedMidiAttacks,
  verifyCollapsedMidiUnisons } from "../scripts/source-attacks.js";

for (const movement of movements) {
  if (!isTier1Movement(movement)) {
    test(`${movement.id} imports and compiles the verified edition`, () => {
      const score = readMovementScore(movement);
      assert.ok(score.measures.length > 0);
      assert.ok(performanceForMovement(score, movement).notes.length > 0);
    });
    continue;
  }
  test(`${movement.id} matches the upstream MIDI attack baseline with documented differences`, () => {
    const score = readMovementScore(movement);
    if (wtcMovementIds.includes(movement.id)) assert.equal(score.workNumber, movement.catalogue.label);
    assert.equal(score.measures.length, movement.expected.measures);
    if (movement.referenceMidi.dancePair) {
      verifyDancePairReference(score, movement);
      return;
    }
    const midi = readCorpusFile(movement.referenceMidi);
    const comparison = compareSourceAttacks(score, midi, movement.referenceMidi);
    const { partTracks } = movement.referenceMidi;
    if (!partTracks && movement.expected.collapsedMidiUnisons !== undefined) {
      verifyCollapsedMidiUnisons(comparison, movement.expected.collapsedMidiUnisons);
    }
    const { comparisonScore, reference, toMidiTick, attacks, midiGrid } = comparison;
    assert.equal(attacks.length, movement.expected.attacks);
    assert.equal(reference.redundantNoteOffs.length, movement.expected.redundantMidiNoteOffs ?? 0);
    for (const { tick, scoreTick } of midiGrid) {
      assert.ok(Number.isSafeInteger(tick), `Score onset ${scoreTick} is outside the reference tick grid`);
    }
    if (partTracks) {
      verifyPartMidiAttacks(score, midi, movement.referenceMidi, partTracks);
      assert.equal(describeMidiDifferences(comparisonScore, toMidiTick, []).graceNotes.length, movement.expected.graceNotes ?? 0);
      return;
    }
    // Score-only pairs in the manifest use Score IR ticks. MIDI-only pairs use the reference's native ticks.
    const toMidiKey = (attack: Attack) => attackKey({ ...attack, tick: toMidiTick(attack.tick) });
    const { remainingScoreOnly, remainingMidiOnly } = reconcileShiftedMidiAttacks(comparison, movement.expected.shiftedMidiAttacks);
    const knownScoreOnly = new Set((movement.expected.scoreOnlyAttacks ?? []).map(toMidiKey));
    const unplayed = new Set((movement.expected.unplayedScoreAttacks ?? []).map(toMidiKey));
    assert.equal(remainingScoreOnly.size, unplayed.size + knownScoreOnly.size + (movement.expected.overlappingScoreAttacks ?? 0));
    for (const attack of remainingScoreOnly.values()) {
      const key = attackKey(attack);
      if (unplayed.delete(key)) continue;
      knownScoreOnly.delete(key);
      const { tick, midiPitch } = attack;
      assert.ok(reference.holds.get(midiPitch)?.some(({ start, end }) => start < tick && tick < end),
        `Score-only attack at MIDI tick ${tick}, pitch ${midiPitch} must occur during a held note of the same pitch`);
    }
    assert.equal(knownScoreOnly.size, 0, "Documented score-only attacks must be present");
    assert.equal(unplayed.size, 0, "Documented MIDI omissions must be present in the score");

    const { graceNotes, differences } = describeMidiDifferences(comparisonScore, toMidiTick,
      [...remainingMidiOnly.values()], comparison.midiOnly);
    assert.equal(graceNotes.length, movement.expected.graceNotes ?? 0);
    const other = differences.filter((difference) => difference.ornaments.length === 0);
    assert.equal(differences.length - other.length, movement.expected.realizedOrnamentAttacks ?? 0);
    assert.deepEqual(other.map(({ attack }) => attack), movement.expected.midiOnlyAttacks ?? []);
    for (const { attack, onBeatGrace, earlyGrace, staggeredChord, tieContinuation } of other) {
      assert.ok(onBeatGrace || earlyGrace || staggeredChord || tieContinuation,
        `MIDI-only attack at tick ${attack.tick}, pitch ${attack.midiPitch} must match a grace note, arpeggiated note or tie continuation`);
    }
  });
}

test("BWV 889 corpus errata clear only the two bad tie flags in the written ornament", () => {
  const movement = movements.find(({ id }) => id === "bwv889-fugue");
  assert.ok(movement);
  const raw = importMxl(readCorpusFile(movement.score));
  assert.throws(() => performanceForMovement(raw, movement), /Unmatched tie continuation in measure 23, voice 5/);

  const corrected = readMovementScore(movement);
  const expected = raw.measures.map((measure) => measure.number === "23" ? {
    ...measure, events: measure.events.map((note) => {
      if (note.kind !== "note" || note.voice !== "5" || midiPitch(note.pitch) !== 48) return note;
      if (note.offsetTicks === 24) return { ...note, tieStart: false };
      if (note.offsetTicks === 26) return { ...note, tieStop: false };
      return note;
    }),
  } : measure);
  assert.deepEqual(corrected.measures, expected);
  assert.equal(performanceForMovement(corrected, movement).notes.length, 821);
});

test("BWV 891 corpus errata restore the three offsets and preserve the contiguous A-flat tie", () => {
  const movement = movements.find(({ id }) => id === "bwv891-fugue");
  assert.ok(movement);
  const raw = importMxl(readCorpusFile(movement.score));
  assert.throws(() => performanceForMovement(raw, movement), /Unmatched tie continuation in measure 52, voice 2/);

  const corrected = readMovementScore(movement);
  const expected = raw.measures.map((measure) => measure.number === "51" ? {
    ...measure, events: measure.events.map((note) => note.kind === "note" && note.voice === "2" &&
      [4, 12, 36].includes(note.offsetTicks) ? { ...note, offsetTicks: note.offsetTicks + 4 } : note),
  } : measure);
  assert.deepEqual(corrected.measures, expected);
  assert.equal(performanceForMovement(corrected, movement).notes.length, 1736);
});

test("note errata reject absent, ambiguous and stale anchors", () => {
  const movement = movements.find(({ id }) => id === "bwv889-fugue");
  assert.ok(movement?.noteErrata?.length);
  const [erratum] = movement.noteErrata;
  const raw = importMxl(readCorpusFile(movement.score));
  assert.throws(() => applyNoteErrata(raw, movement.id, [{ ...erratum, offsetTicks: 25 }]), /matched 0 .*expected 1/);

  const measure = raw.measures.find(({ number }) => number === "23");
  const duplicate = measure?.events.find((note) => note.kind === "note" && note.voice === "5" &&
    note.offsetTicks === 24 && midiPitch(note.pitch) === 48);
  assert.ok(measure && duplicate);
  const ambiguous = { ...raw, measures: raw.measures.map((item) => item === measure
    ? { ...item, events: [...item.events, { ...duplicate }] } : item) };
  assert.throws(() => applyNoteErrata(ambiguous, movement.id, [erratum]), /matched 2 .*expected 1/);
  assert.throws(() => applyNoteErrata(raw, movement.id, [{ ...erratum, expected: { ...erratum.expected, tieStart: false } }]),
    /did not match the expected original fields/);
  assert.throws(() => applyNoteErrata(raw, movement.id, [erratum, erratum]), /Duplicate .*note erratum/);
});

function compareUnison(writtenCount: number, midiTicks: number[]) {
  const events = Array.from({ length: writtenCount }, (_, index): NoteEvent => ({
    kind: "note", offsetTicks: 2, durationTicks: 1, voice: String(index + 1), staff: 1, notations: [],
    pitch: { step: "F", alter: 1, octave: 3 }, tieStart: false, tieStop: false,
  }));
  const score: ScoreIR = {
    partId: "P1", ticksPerQuarter: 4, tempoChanges: [],
    measures: [{ number: "1", startTick: 0, durationTicks: 4, events }],
  };
  const tracks = midiTicks.map((deltaTime): MidiEvent[] => [
    { type: "noteOn", deltaTime, channel: 0, noteNumber: 54, velocity: 64 },
    { type: "noteOff", deltaTime: 1, channel: 0, noteNumber: 54, velocity: 0 },
    { type: "endOfTrack", deltaTime: 0 },
  ]);
  const midi = Uint8Array.from(writeMidi({ header: { format: 1, numTracks: tracks.length, ticksPerBeat: 40 }, tracks }));
  return compareSourceAttacks(score, midi);
}

test("a shifted unison consumes only the written note left over from an exact match", () => {
  const comparison = compareUnison(2, [20, 19]);
  const shift = { scoreTick: 2, midiTick: 19, midiPitch: 54 };
  assert.deepEqual(comparison.attacks, [{ tick: 2, midiPitch: 54 }]);
  assert.deepEqual(comparison.scoreOnly, []);
  assert.equal(comparison.scoreAttackCounts.get("20:54"), 2);
  assert.equal(comparison.reference.attackCounts.get("20:54"), 1);
  const { remainingScoreOnly, remainingMidiOnly } = reconcileShiftedMidiAttacks(comparison, [shift]);
  assert.equal(remainingScoreOnly.size, 0);
  assert.equal(remainingMidiOnly.size, 0);
});

test("shift claims cannot consume more written or MIDI notes than are available", () => {
  const shift = { scoreTick: 2, midiTick: 19, midiPitch: 54 };
  assert.throws(() => reconcileShiftedMidiAttacks(compareUnison(2, [20, 20, 19]), [shift]), /Missing surplus written attack/);
  assert.throws(() => reconcileShiftedMidiAttacks(compareUnison(2, [20, 19, 18]), [shift, { ...shift, midiTick: 18 }]),
    /Missing surplus written attack/);
  assert.throws(() => reconcileShiftedMidiAttacks(compareUnison(3, [20, 19]), [shift, shift]), /Missing MIDI-only attack/);
});

test("single-stream unison anchors require exact counted attacks from distinct written voices", () => {
  const anchor = { tick: 2, midiPitch: 54, scoreVoices: ["1", "2"] };
  const comparison = compareUnison(2, [20]);
  verifyCollapsedMidiUnisons(comparison, [anchor]);
  assert.throws(() => verifyCollapsedMidiUnisons(comparison, []), /Unexplained shared MIDI attack count/);
  assert.throws(() => verifyCollapsedMidiUnisons(comparison, [anchor, anchor]), /Expected a collapsed MIDI unison/);
  assert.throws(() => verifyCollapsedMidiUnisons(comparison, [{ ...anchor, tick: 3 }]), /Expected a collapsed MIDI unison/);
  assert.throws(() => verifyCollapsedMidiUnisons(comparison, [{ ...anchor, scoreVoices: ["1", "5"] }]), /voices differ/);
  assert.throws(() => verifyCollapsedMidiUnisons(compareUnison(3, [20]), [anchor]), /voices differ/);
  assert.throws(() => verifyCollapsedMidiUnisons(compareUnison(2, [20, 19]), [anchor]), /lacks a shared MIDI note stream/);
  assert.throws(() => verifyCollapsedMidiUnisons(compareUnison(2, [20, 20]), [anchor]), /Expected a collapsed MIDI unison/);
  comparison.comparisonScore.measures[0].events[1].voice = "1";
  assert.throws(() => verifyCollapsedMidiUnisons(comparison, [anchor]), /lacks distinct written voices/);
  assert.throws(() => readCollapsedMidiUnisons([anchor, anchor]), /Duplicate collapsed MIDI unison/);
  assert.throws(() => readCollapsedMidiUnisons([{ ...anchor, scoreVoices: ["1", "1"] }]), /distinct written voices/);
});

test("unison collapse cannot excuse a missing attack in a multipart score", () => {
  const comparison = compareUnison(2, [20]);
  comparison.comparisonScore.parts = [];
  assert.throws(() => verifyCollapsedMidiUnisons(comparison, [{ tick: 2, midiPitch: 54, scoreVoices: ["1", "2"] }]), /multipart scores/);
  assert.throws(() => reconcileShiftedMidiAttacks(comparison), /Multipart attack count mismatch/);
});

test("a merged keyboard staff requires a consistent track and channel for each written voice", () => {
  const note = (voice: string, staff: number, offsetTicks: number, step: "C" | "D" | "F", octave: number): NoteEvent => ({
    kind: "note", voice, staff, offsetTicks, durationTicks: 1, pitch: { step, alter: 0, octave },
    notations: [], tieStart: false, tieStop: false,
  });
  const score: ScoreIR = { partId: "P1", ticksPerQuarter: 4, tempoChanges: [],
    measures: [{ number: "1", startTick: 0, durationTicks: 4, events: [
      note("1", 1, 0, "C", 4), note("2", 1, 1, "D", 4),
      note("1", 1, 2, "F", 4), note("2", 1, 2, "F", 4), note("5", 2, 3, "C", 3),
    ] }] };
  const reference = (separateVoices: boolean) => {
    const track = (channel: number, notes: readonly [tick: number, pitch: number][]): MidiEvent[] => {
      let previousEnd = 0;
      const events = notes.flatMap(([tick, noteNumber]): MidiEvent[] => {
        const deltaTime = tick - previousEnd;
        previousEnd = tick + 1;
        return [{ type: "noteOn", channel, noteNumber, deltaTime, velocity: 64 },
          { type: "noteOff", channel, noteNumber, deltaTime: 1, velocity: 0 }];
      });
      return [...events, { type: "endOfTrack", deltaTime: 0 }];
    };
    return Uint8Array.from(writeMidi({
      header: { format: 1, numTracks: 2, ticksPerBeat: 4 },
      tracks: separateVoices
        ? [track(1, [[0, 60], [2, 65]]), track(2, [[1, 62], [3, 48]])]
        : [track(1, [[0, 60], [1, 62], [2, 65]]), track(2, [[3, 48]])],
    }));
  };
  const unisons = [{ tick: 2, midiPitch: 65, scoreVoices: ["1", "2"] }];
  verifyCollapsedMidiUnisons(compareSourceAttacks(score, reference(false)), unisons);
  assert.throws(() => verifyCollapsedMidiUnisons(compareSourceAttacks(score, reference(true)), unisons), /shared MIDI note stream for voice 2/);
});

test("the Prelude retains the attacks and durations of the five-note final chord", () => {
  const prelude = movements.find(({ id }) => id === "bwv846-prelude");
  assert.ok(prelude);
  const score = importMxl(readCorpusFile(prelude.score));
  assert.equal(score.ticksPerQuarter, 4);
  assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 66 }]);

  const finale = score.measures[34];
  assert.equal(finale.number, "35");
  assert.deepEqual(
    finale.events.map((event) => {
      assert.equal(event.kind, "note");
      return [midiPitch(event.pitch), event.offsetTicks, event.durationTicks, event.staff];
    }),
    [[64, 0, 16, 1], [67, 0, 16, 1], [72, 0, 16, 1], [48, 0, 16, 2], [36, 0, 16, 2]],
  );
});

test("the Fugue retains four voices, a cross-bar tie, and the source ornament marks", () => {
  const fugue = movements.find(({ id }) => id === "bwv846-fugue");
  assert.ok(fugue);
  const score = importMxl(readCorpusFile(fugue.score));
  assert.equal(score.ticksPerQuarter, 8);
  assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 66 }]);
  assert.deepEqual(new Set(score.measures.flatMap(({ events }) => events.map(({ voice }) => voice))), new Set(["1", "2", "5", "6"]));

  const [first, second] = [score.measures[3], score.measures[4]];
  const tail = first.events.find((event) => event.kind === "note" && event.voice === "2" && event.offsetTicks === 28);
  const continuation = second.events.find((event) => event.kind === "note" && event.voice === "2" && event.offsetTicks === 0);
  assert.ok(tail?.kind === "note" && continuation?.kind === "note");
  assert.equal(tail.tieStart, true);
  assert.equal(continuation.tieStop, true);
  assert.equal(first.startTick + tail.offsetTicks + tail.durationTicks, second.startTick);
  assert.equal(continuation.durationTicks, 4);
  assert.deepEqual(tail.pitch, { step: "G", alter: 0, octave: 4 });
  assert.deepEqual(continuation.pitch, tail.pitch);

  const decoratedMeasures = score.measures.filter(({ events }) =>
    events.some(({ notations }) => notations.some(({ kind }) => kind === "inverted-mordent")),
  );
  assert.deepEqual(decoratedMeasures.map(({ number }) => number), ["18", "19"]);
});

test("the score tick grid preserves exact positions when divisions change", () => {
  const score = importMusicXml(`
    <score-partwise version="4.0"><part id="P1">
      <measure number="0" implicit="yes">
        <attributes><divisions>3</divisions></attributes>
        <note><pitch><step>D</step><alter>-1</alter><octave>4</octave></pitch><duration>1</duration></note>
      </measure>
      <measure number="1">
        <attributes><divisions>2</divisions></attributes>
        <forward><duration>1</duration></forward>
        <note><pitch><step>C</step><alter>1</alter><octave>4</octave></pitch><duration>1</duration></note>
      </measure>
    </part></score-partwise>`);
  assert.equal(score.ticksPerQuarter, 6);
  assert.deepEqual(score.measures.map(({ startTick, durationTicks }) => [startTick, durationTicks]), [[0, 2], [2, 6]]);
  assert.deepEqual(getScoreAttacks(score), [{ tick: 0, midiPitch: 61 }, { tick: 5, midiPitch: 61 }]);
  assert.deepEqual(score.measures.map(({ events }) => events[0].kind === "note" && events[0].pitch), [
    { step: "D", alter: -1, octave: 4 }, { step: "C", alter: 1, octave: 4 },
  ]);
});
