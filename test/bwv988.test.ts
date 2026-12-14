import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { DOMParser, type Element } from "@xmldom/xmldom";
import { strFromU8, unzipSync } from "fflate";
import { parseMidi, writeMidi, type MidiEvent } from "midi-file";
import { isTier1Movement, movements, readCorpusFile, readMovementScore, works } from "../scripts/corpus.js";
import { verifyPartMidiAttacks } from "../scripts/part-source-attacks.js";
import { attackKey, compareSourceAttacks, describeMidiDifferences, reconcileShiftedMidiAttacks, type ShiftedMidiAttack } from "../scripts/source-attacks.js";
import { orderMidiHolds, projectWrittenMidiHolds, type MidiHold } from "../scripts/strict-midi-holds.js";
import { decodeScoreIR, encodeScoreIR } from "../src/compact-score.js";
import { importMusicXml, importMxl } from "../src/import-mxl.js";
import { midiPitch, soundingNotes, type MeasureIR } from "../src/score-ir.js";
import { expandWrittenRepeats } from "../src/score-repeats.js";

const goldberg = works.find(({ workId }) => workId === "bwv988") ?? assert.fail("Missing BWV 988");
const source = new URL("../../corpus/bwv988/", import.meta.url);
const previouslyVerified = [7, 14, 18, 23, 27, 30].map((n) => `variation-${String(n).padStart(2, "0")}`);

interface Ornament {
  printedMeasure: number;
  partId: string;
  voice: string;
  sourceOnset: number;
  scoreTick: number;
  midiPitch: number;
  notation: string;
  shift?: ShiftedMidiAttack | null;
  extras: [midiTick: number, midiPitch: number][];
}

interface AuditedMovement {
  id: string;
  scoreRange: [start: number, end: number];
  midiRange: [start: number, end: number];
  midiRanges: [start: number, end: number][];
  writtenAttacks: number;
  writtenKeys: number;
  midiAttacks: number;
  ornaments: Ornament[];
  nativeDelays?: (ShiftedMidiAttack & { partId: string; voice: string; ontime: number; release: number })[];
}

const audit = JSON.parse(readFileSync(new URL("musescore-14014618-audit.json", source), "utf8")) as AuditedMovement[];

test("BWV 988 keeps all thirty-two movements in performance order", () => {
  assert.deepEqual(goldberg.movements.map(({ movementId }) => movementId), [
    "aria",
    ...Array.from({ length: 30 }, (_, i) => `variation-${String(i + 1).padStart(2, "0")}`),
    "aria-da-capo",
  ]);
  assert.deepEqual(goldberg.instrumentation, ["harpsichord"]);
  const playable = goldberg.movements.filter(({ availability }) => availability === "playable");
  const packed = movements.filter(({ workId }) => workId === goldberg.workId);
  assert.equal(audit.length, 21);
  assert.deepEqual(playable.map(({ movementId }) => movementId),
    ["aria", ...[...previouslyVerified, ...audit.filter(({ id }) => id.startsWith("variation-")).map(({ id }) => id)].sort(), "aria-da-capo"]);
  assert.equal(goldberg.defaultMovementId, "aria");
  assert.deepEqual(packed.map(({ id }) => id), playable.map(({ id }) => id));
  assert.ok(packed.every(isTier1Movement));
  for (const movement of goldberg.movements) {
    if (movement.availability === "unavailable") {
      assert.ok(!movement.score && movement.verification?.tier === 3);
      assert.ok(movement.verification.pending.every(({ measure }) => measure));
    }
  }
  for (const id of ["variation-02", "variation-04", "variation-06", "variation-16", "variation-25"]) {
    assert.equal(goldberg.movements.find(({ movementId }) => movementId === id)?.availability, "unavailable");
  }
});

function noteMessages(track: MidiEvent[]) {
  let tick = 0;
  return track.flatMap((event) => {
    tick += event.deltaTime;
    return event.type === "noteOn" || event.type === "noteOff"
      ? [{ tick, type: event.type, channel: event.channel, midiPitch: event.noteNumber, velocity: event.velocity }]
      : [];
  });
}

test("BWV 988 regenerates revised MuseScore excerpts and copies every native note message", () => {
  const directory = mkdtempSync(join(tmpdir(), "js-bach-bwv988-"));
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL("prepare-musescore-movements.mjs", source)), directory]);
    const native = parseMidi(readFileSync(new URL("musescore-14014618.mid", source)));
    const tracks = native.tracks.map(noteMessages);
    for (const { id, midiRange: [from, to], midiRanges } of audit) {
      for (const file of [`${id}.mxl`, `${id}.reference.mid`]) {
        assert.deepEqual(readFileSync(join(directory, file)), readFileSync(new URL(file, source)), file);
      }
      const reference = parseMidi(readFileSync(join(directory, `${id}.reference.mid`)));
      assert.deepEqual(reference.header, native.header);
      const expected = tracks.map((track) => {
        const range = track.filter(({ tick }) => from <= tick && tick < to);
        let duration = 0;
        const excerpt = midiRanges.flatMap(([start, end]) => {
          const rebase = duration - start;
          duration += end - start;
          return range.filter(({ tick }) => start <= tick && tick < end)
            .map((message) => ({ ...message, tick: message.tick + rebase }));
        });
        assert.equal(excerpt.length, range.length, `${id} dropped an original note message`);
        return excerpt;
      });
      if (id === "variation-13") {
        for (const [tick, midiPitch] of [[616878, 50], [616920, 55]]) {
          const release = tracks[3].filter((m) => m.type === "noteOff" && m.tick === tick && m.midiPitch === midiPitch && m.channel === 1);
          assert.equal(release.length, 1);
          expected[3].push({ ...release[0], tick: tick - from });
        }
      }
      assert.deepEqual(reference.tracks.map(noteMessages), expected, id);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

function partAttackKey(partId: string, tick: number, midiPitch: number) {
  return `${partId}:${attackKey({ tick, midiPitch })}`;
}

function addOccurrence(occurrences: Map<string, number>, key: string) {
  occurrences.set(key, (occurrences.get(key) ?? 0) + 1);
}

test("compound ornaments match either neighbor only inside their written interval", () => {
  const score = importMusicXml(`<score-partwise version="4.0"><part id="P1"><measure number="1">
    <attributes><divisions>1</divisions></attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration>
      <notations><ornaments><mordent/></ornaments></notations></note>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration>
      <notations><ornaments><mordent long="yes"/></ornaments></notations></note>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration>
      <notations><ornaments><turn/></ornaments></notations></note>
  </measure></part></score-partwise>`);
  const attacks = [[0, 62], [0, 59], [1, 62], [1, 59], [1, 63], [2, 58], [2, 62], [3, 62]]
    .map(([tick, midiPitch]) => ({ tick, midiPitch }));
  assert.deepEqual(describeMidiDifferences(score, (tick) => tick, attacks).differences
    .map(({ ornaments }) => ornaments[0]?.kind),
  [undefined, "mordent", "mordent", "mordent", undefined, "turn", "turn", undefined]);
});

for (const { id, scoreRange: [start, end], writtenAttacks, writtenKeys, midiAttacks, ornaments, nativeDelays = [] } of audit) {
  if (id === "aria" || id === "aria-da-capo") continue; // Separate interval audit below.
  test(`BWV 988 ${id} preserves notation and accounts for every native attack occurrence by manual`, () => {
    const movement = movements.find(({ id: movementId }) => movementId === `bwv988-${id}`);
    assert.ok(movement && isTier1Movement(movement));
    assert.equal(movement.referenceMidi.repeatMode, "written");
    const score = readMovementScore(movement);
    const decoded = decodeScoreIR(encodeScoreIR(score));
    assert.deepEqual(decoded, score);
    assert.equal(score.ticksPerQuarter, 480);
    assert.equal(score.measures.length, end - start);
    assert.equal(expandWrittenRepeats(score).measures.length, (end - start) * 2, "Both printed reprises repeat in playback");
    const partIds = score.parts?.map(({ id }) => id) ?? [score.partId];
    assert.deepEqual(partIds, id === "variation-12" ? ["P2"] : ["P1", "P2"]);

    const bytes = readCorpusFile(movement.referenceMidi);
    const comparison = compareSourceAttacks(score, bytes, movement.referenceMidi);
    assert.equal(comparison.attacks.length, writtenKeys);
    assert.equal(comparison.reference.redundantNoteOffs.length, 0);
    const notes = [...soundingNotes(score)].map(({ measure, note, pitch }) =>
      ({ measure, note, pitch, scoreTick: measure.startTick + note.offsetTicks }));
    const principals = notes.filter(({ note }) => !note.grace && !note.tieStop);
    assert.equal(principals.length, writtenAttacks);
    const expected = new Map<string, number>();
    for (const { note, pitch, scoreTick } of principals) {
      if (score.parts) assert.ok(note.partId);
      addOccurrence(expected, partAttackKey(note.partId ?? score.partId, scoreTick, pitch));
    }
    const shifts = ornaments.flatMap(({ shift }) => shift ? [shift] : []);
    for (const { partId, voice, scoreTick, midiPitch, midiTick, ontime } of nativeDelays) {
      assert.equal(id, "variation-13");
      assert.equal(principals.filter(({ note, pitch, scoreTick: tick }) =>
        note.partId === partId && note.voice === voice && pitch === midiPitch && tick === scoreTick).length, 1);
      assert.equal(midiTick, scoreTick + Math.floor(480 * ontime / 1000));
      const key = partAttackKey(partId, scoreTick, midiPitch);
      assert.equal(expected.get(key), 1);
      expected.delete(key);
      addOccurrence(expected, partAttackKey(partId, midiTick, midiPitch));
      shifts.push({ scoreTick, midiPitch, midiTick });
    }
    assert.equal(movement.verification.differences.shiftedMidiAttacks, shifts.length);
    if (!movement.referenceMidi.partTracks) assert.deepEqual(movement.expected.shiftedMidiAttacks ?? [], shifts);

    for (const ornament of ornaments) {
      const { partId, voice, scoreTick, midiPitch, printedMeasure, sourceOnset, notation, shift, extras } = ornament;
      const atAnchor = notes.filter(({ measure, note, scoreTick: tick }) =>
        tick === scoreTick && measure.number === String(printedMeasure) && note.offsetTicks === sourceOnset &&
        (note.partId ?? score.partId) === partId && note.voice === voice);
      const label = `${id} m. ${printedMeasure} ${partId} voice ${voice} ${notation}`;
      assert.ok(extras.length, label);
      if (notation === "grace") {
        for (const [tick, pitch] of extras) {
          assert.equal(tick, scoreTick, label);
          assert.equal(atAnchor.filter(({ note, pitch: notePitch }) => note.grace && notePitch === pitch).length, 1, label);
          if (!shift) assert.equal(pitch, midiPitch, label);
        }
      } else {
        assert.equal(atAnchor.filter(({ note, pitch }) =>
          !note.grace && !note.tieStop && pitch === midiPitch &&
          note.notations.some(({ kind }) => kind === notation)).length, 1, label);
      }
      if (shift) {
        assert.equal(atAnchor.filter(({ note, pitch }) => !note.grace && !note.tieStop && pitch === midiPitch).length, 1, label);
        assert.equal(shift.scoreTick, scoreTick, label);
        assert.equal(shift.midiPitch, midiPitch, label);
        const key = partAttackKey(partId, scoreTick, midiPitch);
        const count = expected.get(key);
        assert.ok(count, `${label} cannot shift an absent written attack`);
        if (count === 1) expected.delete(key);
        else expected.set(key, count - 1);
        addOccurrence(expected, partAttackKey(partId, shift.midiTick, midiPitch));
      }
      for (const [tick, pitch] of extras) addOccurrence(expected, partAttackKey(partId, tick, pitch));
    }

    if (id === "variation-12") {
      // Manual 2 contains only two doubled graces. Their releases and velocities
      // are checked against the complete part on Manual 1 in a separate test.
      addOccurrence(expected, partAttackKey("P1", 25920, 53));
      addOccurrence(expected, partAttackKey("P1", 27360, 76));
    }
    const reference = parseMidi(bytes);
    assert.deepEqual(reference.header, { format: 1, numTracks: 4, ticksPerBeat: 480 });
    const actual = new Map<string, number>();
    for (const [index, track] of reference.tracks.entries()) {
      const partId = index < 2 ? "P1" : "P2";
      for (const { type, tick, midiPitch, velocity } of noteMessages(track)) {
        if (type === "noteOn" && velocity > 0) addOccurrence(actual, partAttackKey(partId, tick, midiPitch));
      }
    }
    assert.equal([...actual.values()].reduce((sum, count) => sum + count, 0), midiAttacks);
    assert.deepEqual(actual, expected);
  });
}

function notatedAttacks({ events }: MeasureIR) {
  return events.flatMap((event) => event.kind === "note" ?
    [[event.staff, event.offsetTicks, event.durationTicks, midiPitch(event.pitch)]] : []);
}

test("BWV 988 Variation 18 preserves the BGA canon opening and plays its written-out reprises once", () => {
  const movement = movements.find(({ id }) => id === "bwv988-variation-18");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const decoded = decodeScoreIR(encodeScoreIR(score));
  assert.deepEqual(decoded, score);
  assert.equal(decoded.measures.length, 64);
  assert.strictEqual(expandWrittenRepeats(decoded), decoded, "The upstream export has already written out both reprises");

  const opening = decoded.measures[0];
  assert.deepEqual(opening.attributeChanges?.flatMap(({ meters = [] }) => meters),
    [{ groups: [{ beats: [2], beatType: 2 }] }]);
  const attacks = notatedAttacks(opening);
  assert.deepEqual(attacks.filter(([staff]) => staff === 1), [[1, 96, 96, 79], [1, 0, 192, 71]]);
  assert.deepEqual(attacks.filter(([staff]) => staff === 2), [
    [2, 48, 24, 55], [2, 72, 24, 57], [2, 96, 48, 59], [2, 144, 48, 60],
  ]);
  const reprises = [0, 16, 32, 48].map((start) => decoded.measures.slice(start, start + 16).map(notatedAttacks));
  assert.deepEqual(reprises[0], reprises[1]);
  assert.deepEqual(reprises[2], reprises[3]);
  assert.notDeepEqual(reprises[0], reprises[2]);
});

test("BWV 988 Variation 30 pins the Quodlibet pickup and all native ornament shifts", () => {
  const movement = movements.find(({ id }) => id === "bwv988-variation-30");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const comparison = compareSourceAttacks(score, readCorpusFile(movement.referenceMidi), movement.referenceMidi);
  assert.deepEqual(comparison.midiGrid[0], { tick: 1680, midiPitch: 50, scoreTick: 168 });
  assert.equal(score.measures.length, 33);
  assert.strictEqual(comparison.performedScore, score);
  const shifts = movement.expected.shiftedMidiAttacks ?? [];
  assert.equal(shifts.length, 28);
  for (const { scoreTick, midiTick, midiPitch } of shifts) {
    const tick = comparison.toMidiTick(scoreTick);
    assert.equal(Math.abs(tick - midiTick), 19);
    assert.equal(comparison.scoreAttackCounts.get(attackKey({ tick, midiPitch })), 1);
    assert.equal(comparison.reference.attackCounts.get(attackKey({ tick: midiTick, midiPitch })), 1);
  }
  const { remainingScoreOnly, remainingMidiOnly } = reconcileShiftedMidiAttacks(comparison, shifts);
  assert.equal(remainingScoreOnly.size + remainingMidiOnly.size, 0);
});

const children = (node: Element, name: string) => Array.from(node.children).filter((e) => e.localName === name);
const child = (node: Element, name: string) => children(node, name)[0];

let projectStaves: Element[] | undefined;
function nativeStaves(): Element[] {
  if (projectStaves) return projectStaves;
  const archive = unzipSync(readFileSync(new URL("musescore-14014618.mscz", source)));
  const originals = Object.keys(archive).filter((name) => name.endsWith(".mscx"));
  assert.equal(originals.length, 1);
  const xml = new DOMParser().parseFromString(strFromU8(archive[originals[0]]), "application/xml").documentElement;
  assert.ok(xml);
  projectStaves = children(child(xml, "Score"), "Staff");
  assert.equal(projectStaves.length, 4);
  return projectStaves;
}

function checkTrackHolds(midi: ReturnType<typeof parseMidi>, expected: MidiHold[][]) {
  assert.equal(midi.tracks.length, 4);
  for (const [i, track] of midi.tracks.entries()) {
    const active = new Map<number, number>();
    const actual: MidiHold[] = [];
    for (const { tick, type, channel, midiPitch, velocity } of noteMessages(track)) {
      assert.equal(channel, Math.floor(i / 2));
      if (type === "noteOn" && velocity > 0) {
        assert.ok(!active.has(midiPitch));
        active.set(midiPitch, tick);
      } else {
        const start = active.get(midiPitch);
        assert.ok(start !== undefined);
        actual.push([start, midiPitch, tick]);
        active.delete(midiPitch);
      }
    }
    assert.equal(active.size, 0);
    assert.deepEqual(actual.sort(orderMidiHolds), expected[i].sort(orderMidiHolds));
  }
}

test("BWV 988 Variation 11 preserves both ties and the original manual-specific ornament releases", () => {
  const movement = movements.find(({ id }) => id === "bwv988-variation-11");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  assert.deepEqual(new Set([...soundingNotes(score)].map(({ note }) => [note.partId, note.staff, note.voice].join("/"))),
    new Set(["P1/1/1", "P2/2/5"]));
  const written = projectWrittenMidiHolds(score, 480);
  const midi = parseMidi(readCorpusFile(movement.referenceMidi));
  const staves = nativeStaves();
  const expected: MidiHold[][] = [[], [], [], []];
  const { ornaments, scoreRange } = audit.find(({ id }) => id === "variation-11")!;
  assert.equal(ornaments.length, 6);
  for (const { voice, interval: [start, pitch, end] } of written) {
    const track = voice === "1" ? 0 : 3;
    const ornament = ornaments.find((o) => o.scoreTick === start && o.voice === voice);
    if (!ornament) {
      expected[track].push([start, pitch, end - 1]);
      continue;
    }
    const bar = ornament.printedMeasure;
    assert.equal(end - start, bar === 7 || bar === 15 ? 840 : 960);
    const measure = children(staves[track], "Measure")[scoreRange[0] + bar - 1];
    const chord = child(child(measure, "voice"), "Chord");
    const note = child(chord, "Note");
    assert.equal(Number(child(note, "pitch").textContent), pitch);
    assert.notEqual(child(note, "play")?.textContent, "0");
    const kind = child(child(chord, "Articulation"), "subtype").textContent;
    const events = child(note, "Events");
    if (events) {
      assert.equal(kind, "ornamentUpPrall");
      // Per-note events use thousandths of the initial dotted quarter, excluding its tied continuation.
      for (const event of children(events, "Event")) {
        const scale = (field: string) => Math.floor(Number(child(event, field)?.textContent ?? 0) * 720 / 1000);
        const tick = start + scale("ontime");
        const nativePitch = pitch + Number(child(event, "pitch")?.textContent ?? 0);
        expected[track].push([tick, nativePitch, tick + scale("len") - 1]);
      }
    } else {
      // The built-in upper-prefix ornaments extend across the tie. Pin their complete native spans.
      assert.equal(kind, bar === 5 ? "ornamentTremblement" : "ornamentPrecompMordentUpperPrefix");
      const starts = bar === 5 ? [0, 59, 119, 180] : [0, 180, 239, 299, 360, 419, 479, 540, 599, 659, 720, 779, 839, 900];
      const stops = bar === 5 ? [58, 117, 177, 958] : [179, 238, 297, 357, 418, 477, 537, 598, 657, 717, 778, 837, 897, 958];
      starts.forEach((at, index) => expected[track].push([start + at, pitch + (index % 2 ? 0 : 2), start + stops[index]]));
    }
  }
  assert.deepEqual(expected.map((track) => track.length), [342, 0, 0, 321]);
  for (const [i, track] of midi.tracks.entries()) {
    const messages = noteMessages(track);
    assert.deepEqual(messages.map(({ tick, midiPitch, type }) => [tick, midiPitch, type]),
      expected[i].flatMap(([start, pitch, end]) => [[start, pitch, "noteOn"], [end, pitch, "noteOff"]]));
  }
  assert.ok(expected[0].some(([start, pitch, end]) => start === 21000 && pitch === 76 && end === 21119),
    "BGA m. 15 at +840 has an independent E5");
});

let oldScore: ReturnType<typeof importMxl> | undefined;
function veritsScore() {
  return oldScore ??= importMxl(readFileSync(new URL("goldberg.mxl", source)));
}

test("BWV 988 Variation 17 compares both written-out passes of verits99 with the revised score", () => {
  const movement = movements.find(({ id }) => id === "bwv988-variation-17");
  assert.ok(movement && isTier1Movement(movement));
  const old = veritsScore();
  const revised = readMovementScore(movement);
  const visits = expandWrittenRepeats(revised).measures;
  assert.equal(visits.length, 64);
  assert.deepEqual(visits.map(({ number }) => Number(number)),
    [1, 1, 17, 17].flatMap((first) => Array.from({ length: 16 }, (_, i) => first + i)));

  // Keep staff, onset, pitch, duration and both tie flags on a common 480 PPQ grid.
  type Segment = [staff: number, onset: number, pitch: number, duration: number, tie?: string];
  const segments = (bar: MeasureIR, ppq: number): Segment[] => bar.events.flatMap((note): Segment[] => {
    if (note.kind !== "note") return [];
    assert.equal(note.voice, note.staff === 1 ? "1" : "5");
    const value: Segment = [note.staff, note.offsetTicks * 480 / ppq, midiPitch(note.pitch), note.durationTicks * 480 / ppq];
    if (note.tieStart || note.tieStop) value.push([note.tieStart && "start", note.tieStop && "stop"].filter(Boolean).join("+"));
    return [value];
  });
  // The older edition writes out both mordents, two short graces and the turn.
  // BGA p. 287 supports the revision's C-natural5 in m. 17 and B3 in m. 29.
  const changes = new Map<number, [Segment[], Segment[]]>([
    [10, [[[1, 960, 81, 60], [1, 1020, 79, 60], [1, 1080, 81, 120]], [[1, 960, 81, 240]]]],
    [12, [[[1, 960, 76, 60], [1, 1020, 74, 60], [1, 1080, 76, 360, "start"]], [[1, 960, 76, 480, "start"]]]],
    [14, [[[1, 720, 74, 60], [1, 780, 73, 60], [1, 960, 73, 60], [1, 1020, 71, 60]],
      [[1, 720, 74, 0], [1, 720, 73, 120], [1, 960, 73, 0], [1, 960, 71, 120]]]],
    [17, [[[1, 840, 73, 120]], [[1, 840, 72, 120]]]],
    [20, [[[2, 1200, 64, 60], [2, 1260, 63, 60], [2, 1320, 60, 60], [2, 1380, 63, 60]], [[2, 1200, 63, 240]]]],
    [29, [[[2, 0, 55, 240]], [[2, 0, 59, 240]]]],
  ]);
  for (const [index, bar] of visits.entries()) {
    const before = segments(old.measures[1032 + index], old.ticksPerQuarter);
    const after = segments(bar, revised.ticksPerQuarter);
    const differences = before.filter((segment) => {
      const match = after.findIndex((other) => other.join() === segment.join());
      if (match < 0) return true;
      after.splice(match, 1);
      return false;
    });
    assert.deepEqual([differences, after], changes.get(Number(bar.number)) ?? [[], []], "visit " + (index + 1));
  }
});

test("BWV 988 Variation 17 reproduces every native interval and tempo after six documented realizations", () => {
  const movement = movements.find(({ id }) => id === "bwv988-variation-17");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const midi = parseMidi(readCorpusFile(movement.referenceMidi));
  assert.equal(midi.header.ticksPerBeat, 480);
  assert.equal(score.ticksPerQuarter, 480);
  for (const { note } of soundingNotes(score)) {
    assert.deepEqual([note.partId, note.staff, note.voice], note.staff === 1 ? ["P1", 1, "1"] : ["P2", 2, "5"]);
  }
  type Run = [track: number, onset: number, pitch: number, endExclusive: number];
  const runs: Run[] = projectWrittenMidiHolds(score, 480)
    .map(({ interval, voice }) => [voice === "1" ? 0 : 3, ...interval]);
  assert.equal(runs.length, 705);
  type Realization = [track: number, onset: number, pitch: number, notes: [pitch: number, length: number][]];
  const figures: Realization[] = [
    [0, 13920, 81, [[81, 60], [79, 60], [81, 120]]],
    [0, 16800, 76, [[76, 60], [74, 60], [76, 480]]],
    [0, 19440, 73, [[74, 60], [73, 60]]],
    [0, 19680, 71, [[73, 60], [71, 60]]],
    [3, 28560, 63, [[64, 60], [63, 60], [60, 60], [63, 60]]],
    [0, 39840, 74, [[76, 240], [74, 360]]],
  ];
  for (const [track, onset, pitch, notes] of figures) {
    const index = runs.findIndex(([tr, t, p]) => tr === track && t === onset && p === pitch);
    assert.ok(index >= 0);
    const [[, , , end]] = runs.splice(index, 1);
    let cursor = onset;
    for (const [played, duration] of notes) {
      runs.push([track, cursor, played, cursor + duration]);
      cursor += duration;
    }
    assert.equal(cursor, end);
  }
  // This export releases each key one tick before its nominal end. Keep both
  // E5s at 16920 separate, even though the short E5 ends inside the tied E5.
  const expected = runs.flatMap(([track, start, pitch, end]) =>
    [[track, start, pitch, 1], [track, end - 1, pitch, 0]]);
  const actual = midi.tracks.flatMap((track, index) =>
    noteMessages(track).map(({ tick, channel, type, velocity, midiPitch }) => {
      assert.equal(channel, index === 0 ? 0 : 1);
      return [index, tick, midiPitch, Number(type === "noteOn" && velocity > 0)];
    }));
  assert.equal(runs.length, 715);
  assert.deepEqual(actual.sort(), expected.sort());
  let tick = 0;
  const tempos = midi.tracks[0].flatMap((event) => {
    tick += event.deltaTime;
    return event.type === "setTempo" ? [[tick, event.microsecondsPerBeat]] : [];
  });
  assert.equal(tempos.length, 24);
  assert.deepEqual(tempos, score.tempoChanges.map(({ tick, beatsPerMinute }) =>
    [tick, Math.round(60_000_000 / beatsPerMinute)]));
});

test("only an explicit lower approach can prefix a long inverted mordent from below", () => {
  const marks = ['long="yes" approach="below"', 'long="yes"', 'approach="below"', 'long="yes" approach="above"'];
  const score = importMusicXml(`<score-partwise version="4.0"><part id="P1"><measure number="1">
    <attributes><divisions>2</divisions></attributes>
    ${marks.map((mark) => `<note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration>
      <notations><ornaments><inverted-mordent ${mark}/></ornaments></notations></note>`).join("")}
  </measure></part></score-partwise>`);
  const attacks = [[0, 57], [0, 58], [0, 59], [1, 59], [2, 59], [4, 59], [6, 59]]
    .map(([tick, midiPitch]) => ({ tick, midiPitch }));
  assert.deepEqual(describeMidiDifferences(score, (tick) => tick, attacks).differences.map(({ ornaments }) => ornaments.length),
    [0, 1, 1, 0, 0, 0, 0]);
});

test("Variation 17 requires an exactly timed four-note turn on the lower manual", () => {
  const movement = movements.find(({ id }) => id === "bwv988-variation-17");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const source = movement.referenceMidi;
  const bytes = readCorpusFile(source);
  assert.ok(source.partTracks);
  const [upper, lower] = source.partTracks;
  assert.deepEqual(lower.measuredTurns, [{ anchorTick: 28560, anchorPitch: 63, upperPitch: 64, lowerPitch: 60 }]);
  const [turn] = lower.measuredTurns;
  verifyPartMidiAttacks(score, bytes, source, [upper, lower]);
  assert.throws(() => verifyPartMidiAttacks(score, bytes, source, [upper, { ...lower, measuredTurns: [] }]),
    /Missing written attacks/);
  assert.throws(() => verifyPartMidiAttacks(score, bytes, source, [upper,
    { ...lower, measuredTurns: [{ ...turn, lowerPitch: 61 }] }]), /measured turn interval/);
  assert.throws(() => verifyPartMidiAttacks(score, bytes, source, [upper, { ...lower, ornaments: [
    { anchorTick: 28560, anchorPitch: 63, attacks: [{ tick: 28600, midiPitch: 64 }] },
  ] }]), /additional ornament attacks/);

  // Shorten just the C4 release, preserving every note attack.
  const midi = parseMidi(bytes);
  const events = midi.tracks[lower.track];
  let tick = 0;
  const index = events.findIndex((event) => {
    tick += event.deltaTime;
    return tick === 28739 && event.type === "noteOff" && event.noteNumber === 60;
  });
  assert.ok(index >= 0);
  events[index].deltaTime--;
  events[index + 1].deltaTime++;
  assert.throws(() => verifyPartMidiAttacks(score, Uint8Array.from(writeMidi(midi)), source, [upper, lower]),
    /measured turn interval/);
});

// Both revisions preserve every physical key event, including MuseScore's
// immediate note-offs when voices sharing one channel reach a unison.
for (const id of ["variation-08", "variation-12"]) {
  test(`BWV 988 ${id} reconciles each voice with its physical MIDI track and releases`, () => {
    const movement = movements.find((m) => m.id === `bwv988-${id}`);
    assert.ok(movement && isTier1Movement(movement));
    const score = readMovementScore(movement);
    const midi = parseMidi(readCorpusFile(movement.referenceMidi));
    const expected: MidiHold[][] = [[], [], [], []];
    const canon = id === "variation-12";
    // Each interval includes the physical release tick. The usual gate is one tick short.
    for (const part of score.parts?.map((part) => part.id) ?? [score.partId]) {
      const scoped = { ...score, measures: score.measures.map((bar) => ({
        ...bar, events: bar.events.filter((e) => (e.partId ?? score.partId) === part),
      })) };
      for (const { voice, interval: [start, pitch, end] } of projectWrittenMidiHolds(scoped, 480)) {
        assert.ok((canon ? ["1", "2", "5", "6"] : ["1", "5"]).includes(voice));
        const track = (part === "P1" ? 0 : 2) + Number(Number(voice) > 4);
        expected[track].push([start, pitch, end - 1]);
      }
    }
    function replace(track: number, before: MidiHold, ...after: MidiHold[]) {
      const matches = expected[track].filter((interval) => interval.join() === before.join());
      assert.equal(matches.length, 1, `track ${track}: ${before}`);
      expected[track].splice(expected[track].indexOf(matches[0]), 1, ...after);
    }
    if (!canon) {
      assert.deepEqual(expected.map((track) => track.length), [344, 154, 0, 299]);
      assert.deepEqual(expected[1], expected[3].filter(([start]) => start >= 23040));
      for (const [start, pitch] of [[27120, 63], [27480, 63], [27840, 63], [29040, 64]]) {
        // These unisons involve both staves of P1 and a third copy on P2.
        assert.ok(expected[1].some(([t, p, end]) => t === start && p === pitch && end === start + 119));
        replace(0, [start, pitch, start + 119], [start, pitch, start]);
      }
      replace(0, [33120, 79, 33239],
        [33120, 81, 33149], [33150, 79, 33179], [33180, 81, 33209], [33210, 79, 33239]);
      replace(0, [34080, 64, 34799], [34080, 66, 34319], [34320, 64, 34799]);
      const packets = (track: number) => noteMessages(midi.tracks[track]).filter((m) => m.tick >= 23040)
        .map(({ tick, midiPitch, type, velocity }) => [tick, midiPitch, type, velocity]);
      assert.deepEqual(packets(1), packets(3));
      assert.equal(packets(1).length, 308);
      assert.deepEqual(expected.map((track) => track.length), [348, 154, 0, 299]);
    } else {
      assert.equal(score.partId, "P2");
      assert.equal(score.parts, undefined);
      assert.deepEqual(score.tempoChanges, [{ tick: 0, beatsPerMinute: 84 }]);
      assert.deepEqual(expected.map((track) => track.length), [0, 0, 291, 344]);
      // At a simultaneous unison, the longer hold retains its full release.
      for (const [track, start, pitch, short, long] of [
        [3, 4560, 50, 120, 240], [3, 17280, 50, 240, 480],
        [2, 32640, 66, 240, 600], [3, 43200, 47, 120, 240],
      ]) {
        assert.ok(expected[track].some(([t, p, end]) => t === start && p === pitch && end === start + long - 1));
        replace(track, [start, pitch, start + short - 1], [start, pitch, start]);
      }
      // At a nested unison the later attack takes over until the earlier written release.
      for (const [track, first, second, pitch, end] of [
        [3, 3360, 3600, 52, 3839], [2, 18240, 18720, 64, 18959], [2, 37440, 37560, 60, 39119],
      ]) {
        replace(track, [first, pitch, end], [first, pitch, second]);
        replace(track, [second, pitch, second + 119], [second, pitch, end]);
      }
      replace(2, [4560, 66, 4679], [4560, 67, 4589], [4590, 66, 4619], [4620, 67, 4649], [4650, 66, 4679]);
      replace(2, [41280, 55, 41639], [41280, 57, 41338], [41339, 55, 41397], [41399, 57, 41457], [41460, 55, 41639]);
      replace(2, [42720, 74, 43079], [42720, 74, 42778], [42779, 72, 42837], [42839, 74, 43077]);
      for (const [track, start, grace, principal] of [[3, 25920, 53, 52], [2, 27360, 76, 78]]) {
        const copy: MidiHold = [start, grace, start + 119];
        replace(track, [start, principal, start + 299], copy, [start + 120, principal, start + 299]);
        expected[track - 2].push(copy);
        const notes = (index: number) => noteMessages(midi.tracks[index]).filter((m) => m.midiPitch === grace &&
          m.tick >= start && m.tick <= start + 119).map(({ tick, type, velocity }) => [tick, type, velocity]);
        assert.deepEqual(notes(track - 2), notes(track));
      }
      assert.deepEqual(expected.map((track) => track.length), [1, 1, 300, 345]);
    }
    checkTrackHolds(midi, expected);
  });
}

test("BWV 988 Variation 10 keeps both manuals, the five written unisons and every native release", () => {
  const movement = movements.find(({ id }) => id === "bwv988-variation-10");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const midi = parseMidi(readCorpusFile(movement.referenceMidi));
  const staves = nativeStaves();
  const entry = audit.find(({ id }) => id === "variation-10")!;
  assert.deepEqual(entry.scoreRange, [296, 328]);
  const expected: MidiHold[][] = [[], [], [], []];
  const written = ["P1", "P2"].map((partId) => projectWrittenMidiHolds({
    ...score, measures: score.measures.map((m) => ({ ...m, events: m.events.filter((e) => e.partId === partId) })),
  }, 480));
  assert.deepEqual(written[0], written[1]);
  assert.equal(written[0].length, 322);
  const key = ({ voice, interval }: (typeof written)[number][number]) => [voice, ...interval].join("/");
  assert.deepEqual(projectWrittenMidiHolds(score, 480).map(key).sort(), written.flat().map(key).sort());
  for (const [manual, notes] of written.entries()) {
    const ornaments = entry.ornaments.filter((o) => o.partId === "P" + (manual + 1));
    assert.equal(ornaments.length, 21);
    const unisons = [];
    let eventCount = 0;
    for (const note of notes) {
      const { voice, interval: [start, pitch, end] } = note;
      const track = manual * 2 + (Number(voice) >= 5 ? 1 : 0);
      const pair = notes.filter(({ interval: [t, p] }) => t === start && p === pitch);
      if (pair.length > 1) {
        if (note !== pair[0]) continue;
        // Within one channel the earlier track closes immediately, even if its written voice is longer.
        const byVoice = pair.sort((a, b) => Number(a.voice) - Number(b.voice));
        unisons.push(byVoice.map(key));
        expected[manual * 2].push([start, pitch, start]);
        const lastTrack = manual * 2 + (byVoice[1].voice === "5" ? 1 : 0);
        expected[lastTrack].push([start, pitch, Math.max(...pair.map((a) => a.interval[2])) - 1]);
        continue;
      }
      const mark = ornaments.find((o) => o.scoreTick === start && o.voice === voice && o.midiPitch === pitch);
      if (!mark) {
        expected[track].push([start, pitch, end - 1]);
        continue;
      }
      const bar = mark.printedMeasure;
      const measure = children(staves[track], "Measure")[entry.scoreRange[0] + bar - 1];
      const layer = children(measure, "voice")[(Number(voice) - 1) % 4];
      const lower = mark.notation === "mordent";
      const kind = lower ? "ornamentMordent" : "ornamentTremblement";
      const chords = children(layer, "Chord").filter((c) => children(c, "Articulation")
        .some((a) => child(a, "subtype").textContent === kind));
      assert.equal(chords.length, 1);
      const native = child(chords[0], "Note");
      assert.equal(Number(child(native, "pitch").textContent), pitch);
      assert.notEqual(child(native, "play")?.textContent, "0");
      const events = child(native, "Events");
      if (events) {
        // Includes the three explicit same-pitch C#3 attacks in m. 25.
        for (const event of children(events, "Event")) {
          const scale = (field: string) => Math.floor(Number(child(event, field)?.textContent ?? 0) * (end - start) / 1000);
          const tick = start + scale("ontime");
          expected[track].push([tick, pitch + Number(child(event, "pitch")?.textContent ?? 0), tick + scale("len") - 1]);
          eventCount++;
        }
      } else {
        const neighbor = new Map([[1, 54], [5, 60], [9, 78], [17, 76], [16, 67], [20, 76], [24, 69], [28, 55], [32, 60]]).get(bar);
        assert.ok(neighbor);
        assert.equal(end - start, lower ? 960 : 480);
        const spans = lower ? [[0, pitch, 58], [59, neighbor, 117], [120, pitch, 959]]
          : [[0, neighbor, 59], [60, pitch, 119], [120, neighbor, 179], [180, pitch, 479]];
        for (const [at, p, off] of spans) expected[track].push([start + at, p, start + off]);
      }
    }
    assert.equal(eventCount, 63);
    assert.deepEqual(unisons, [
      ["1/20160/64/20640", "5/20160/64/21600"], ["2/27840/57/28320", "5/27840/57/29040"],
      ["2/43200/59/43680", "5/43200/59/43440"], ["2/55680/64/57120", "5/55680/64/56160"],
      ["1/59520/67/61440", "2/59520/67/59760"],
    ]);
    assert.ok(expected[manual * 2 + 1].some(([t, p, e]) => t === 13920 && p === 57 && e === 14159), "m. 8 independent A3");
  }
  assert.deepEqual(expected.map((track) => track.length), [170, 226, 170, 226]);
  checkTrackHolds(midi, expected);
});

test("BWV 988 Variation 13 leaves D3 and G3 sounding across the Variation 14 boundary", () => {
  const movement = goldberg.movements.find(({ movementId }) => movementId === "variation-13");
  assert.ok(movement?.availability === "playable" && movement.verification?.tier === 1);
  const measures = children(nativeStaves()[3], "Measure");
  const voices = children(measures[423], "voice"); // Variation 13, m. 32
  const upper = children(voices[0], "Chord");
  assert.deepEqual(upper.map((c) => child(c, "durationType").textContent), ["eighth", "eighth", "eighth", "eighth", "quarter"]);
  assert.equal(child(child(voices[3], "location"), "fractions").textContent, "1/2");
  const midi = parseMidi(readFileSync(new URL("musescore-14014618.mid", source)));
  assert.equal(midi.header.ticksPerBeat, 480);
  const chordTick = 613920 + 960;
  const boundary = 616800;
  const messages = noteMessages(midi.tracks[3]).filter(({ tick }) => tick >= chordTick);
  assert.deepEqual(messages.slice(0, 5).map(({ tick, type, midiPitch }) => [tick, type, midiPitch]), [
    [chordTick, "noteOn", 43], [614959, "noteOn", 50], [615007, "noteOn", 55],
    [615359, "noteOff", 43], [boundary, "noteOn", 59],
  ]);
  for (const [chord, pitch, delay, off] of [
    [child(voices[3], "Chord"), 50, 166, 616878], [upper[4], 55, 266, 616920],
  ] as const) {
    assert.equal(child(chord, "durationType").textContent, "quarter");
    const note = child(chord, "Note");
    assert.equal(Number(child(note, "pitch").textContent), pitch);
    const events = children(child(note, "Events"), "Event");
    assert.deepEqual(events.map((e) => Number(child(e, "ontime").textContent)), [delay]);
    const on = chordTick + Math.floor(480 * delay / 1000);
    const samePitch = messages.filter((m) => m.midiPitch === pitch).slice(0, 3);
    assert.deepEqual(samePitch.map((m) => [m.channel, m.tick, m.type]), [
      [1, on, "noteOn"], [1, off, "noteOff"], [1, pitch === 55 ? 616920 : 617040, "noteOn"],
    ]);
    assert.ok(on < boundary && off > boundary);
  }
});

test("BWV 988 Variation 13 accounts for every release, including two delayed notes across the next boundary", () => {
  const movement = movements.find(({ id }) => id === "bwv988-variation-13");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const notes = [...soundingNotes(score)];
  const written = projectWrittenMidiHolds(score, 480);
  assert.equal(written.length, 797);
  assert.equal(notes.filter(({ note }) => note.tieStart).length, 44);
  assert.deepEqual(new Set(notes.map(({ note: n }) => [n.partId, n.staff, n.voice].join("/"))),
    new Set(["P1/1/1", "P1/1/2", "P2/2/5", "P2/2/6", "P2/2/8"]));
  const midi = parseMidi(readCorpusFile(movement.referenceMidi));
  // The 19 BPM ritardando ends before both late releases. Retain the separator's tempo reset.
  const tempos = (track: MidiEvent[], origin: number) => {
    let tick = -origin;
    return track.flatMap((event) => {
      tick += event.deltaTime;
      return event.type === "setTempo" && tick >= 0 && tick <= 47640 ? [[tick, event.microsecondsPerBeat]] : [];
    });
  };
  const full = parseMidi(readFileSync(new URL("musescore-14014618.mid", source)));
  const clock = tempos(midi.tracks[0], 0);
  assert.deepEqual(clock.slice(-2), [[45480, 3157895], [46080, 666667]]);
  // Variation 14 repeats the same tempo before either release. No change in elapsed time.
  assert.deepEqual(tempos(full.tracks[0], 569280), [...clock, [47520, 666667]]);
  const expected: MidiHold[][] = [[], [], [], []];
  const staccatos: number[][] = [];
  const graces: number[][] = [];
  const figures: number[][] = [];
  for (const { voice, interval: [start, pitch, end] } of written) {
    const track = Number(voice) < 5 ? 0 : 3;
    const at = notes.filter(({ measure, note }) => note.voice === voice && measure.startTick + note.offsetTicks === start);
    const principal = at.find((n) => !n.note.grace && n.pitch === pitch && !n.note.tieStop);
    assert.ok(principal);
    const { measure, note } = principal;
    const bar = Number(measure.number);
    const grace = at.find((n) => n.note.grace);
    const has = (kind: string) => note.notations.some((n) => n.kind === kind);
    const spans = (...holds: MidiHold[]) => {
      for (const [on, p, off] of holds) expected[track].push([start + on, p, start + off]);
    };
    if (grace) {
      // The grace borrows half of the initial written note, before joining its tie.
      const length = note.durationTicks / 2;
      graces.push([bar, grace.pitch, pitch, length]);
      spans([0, grace.pitch, length - 1], [length, pitch, end - start - 1]);
    } else if (has("articulations")) {
      staccatos.push([bar, pitch, end - start]);
      spans([0, pitch, (end - start) / 2 - 1]);
    } else if (has("mordent")) {
      const lower = new Map([[5, 76], [20, 73], [24, 66]]).get(bar);
      assert.ok(lower);
      figures.push([bar, pitch, end - start]);
      spans([0, pitch, 29], [30, lower, 59], [60, pitch, end - start - 1]);
    } else if (has("inverted-mordent")) {
      figures.push([bar, pitch, end - start]);
      spans([0, 71, 28], [29, 69, 57], [59, 71, 87], [90, 69, 778]);
    } else if (has("turn")) {
      figures.push([bar, pitch, end - start]);
      spans([0, 81, 29], [30, 79, 59], [60, 78, 89], [90, 79, 119]);
    } else if (voice === "6" && (start === 36000 || start === 37440)) {
      // Each written unison gives two paired note-ons. One ends immediately, one keeps the longer duration.
      assert.equal(pitch, start === 36000 ? 59 : 57);
      const pair = written.filter(({ interval: [t, p] }) => t === start && p === pitch);
      assert.deepEqual(pair.map((n) => [n.voice, n.interval[2] - start]).sort(),
        [["5", start === 36000 ? 360 : 240], ["6", 240]]);
      spans([0, pitch, 0]);
    } else if (start === 45600 && (pitch === 50 || pitch === 55)) {
      assert.deepEqual([voice, track, end], [pitch === 50 ? "8" : "5", 3, 46080]);
      expected[track].push(pitch === 50 ? [45679, 50, 47598] : [45727, 55, 47640]);
    } else {
      expected[track].push([start, pitch, end - 1]);
    }
  }
  assert.deepEqual(graces, [
    [1, 74, 72, 60], [2, 81, 79, 60], [4, 79, 78, 30], [6, 74, 76, 120], [17, 84, 83, 60],
    [18, 74, 72, 60], [25, 71, 69, 60], [25, 69, 67, 60], [26, 69, 67, 60], [26, 67, 65, 60],
  ]);
  assert.deepEqual(figures, [[5, 77, 300], [12, 69, 780], [12, 79, 120], [20, 75, 540], [24, 67, 300]]);
  const top = children(nativeStaves()[0], "Measure").slice(392, 424);
  const marked = top.flatMap((bar, index) => children(child(bar, "voice"), "Chord").flatMap((c) => {
    if (!children(c, "Articulation").some((a) => /^articStaccato(Above|Below)$/.test(child(a, "subtype").textContent ?? ""))) return [];
    const type = child(c, "durationType").textContent;
    assert.ok(type === "16th" || type === "32nd");
    return [[index + 1, Number(child(child(c, "Note"), "pitch").textContent), type === "16th" ? 120 : 60]];
  }));
  assert.equal(marked.length, 25);
  assert.deepEqual(staccatos, marked);
  assert.deepEqual(expected.map((track) => track.length), [566, 0, 0, 253]);
  checkTrackHolds(midi, expected);
});

test("BWV 988 Variations 8, 12 and 13 cross-check both old passes against the revised pitches and ties", () => {
  const old = veritsScore();
  // Compare onsets, pitches, durations and both tie flags independently of the older staff layout.
  const segments = (bar: MeasureIR, ppq: number, oneCopy = false) => bar.events.flatMap((event) => {
    if (event.kind !== "note" || (oneCopy && event.partId === "P1" && event.staff === 2)) return [];
    const tie = (event.tieStart ? "+" : "") + (event.tieStop ? "-" : "");
    return [`${event.offsetTicks * 480 / ppq}/${midiPitch(event.pitch)}/${event.durationTicks * 480 / ppq}${tie}`];
  });
  type Change = [older: string[], revised: string[]];
  // #1671046 writes out most ornaments. It measures the m. 24 grace only on the last visit.
  const changes8: Record<number, Change> = {
    3: [["120/64/120"], ["120/62/120"]],
    12: [["240/73/120"], ["240/69/120"]],
    24: [["0/81/60", "60/79/60"], ["0/79/120"]],
    31: [["1320/57/120"], ["1320/54/120"]],
  };
  const changes12: Record<number, Change> = {
    4: [["240/67/60", "300/66/60"], ["240/66/120"]],
    15: [["0/67/480+", "480/67/240-"], ["0/67/720"]],
    20: [["0/78/240", "240/78/60"], ["0/78/240+", "240/78/60-"]],
    23: [["0/62/480"], ["0/63/480"]],
    28: [["0/69/960+", "960/69/480+-"], ["0/69/1440+"]],
    29: [["960/57/60", "1020/55/60", "1080/57/60", "1140/55/60", "1200/57/60", "1260/55/60"], ["960/55/360"]],
    30: [["960/74/60", "1020/72/60", "1080/74/240"], ["960/74/360"]],
  };
  const changes13: Record<number, Change> = {
    1: [["960/74/60", "1020/72/60"], ["960/74/0", "960/72/120"]],
    2: [["960/81/60", "1020/79/60"], ["960/81/0", "960/79/120"]],
    4: [["0/79/30", "30/78/30"], ["0/79/0", "0/78/60"]],
    5: [["240/77/60", "300/76/60", "360/77/120+"], ["240/77/240+"]],
    6: [["240/74/120", "360/76/120+"], ["240/74/0", "240/76/240+"]],
    7: [["1380/72/60+"], ["1380/72/60"]],
    8: [["0/72/60-", "360/54/120"], ["0/72/60", "360/50/120"]],
    9: [["0/55/480"], ["0/55/720"]],
    11: [["240/57/240"], ["240/59/240"]],
    12: [[...Array.from({ length: 12 }, (_, i) => `${60 * i}/${i % 2 ? 69 : 71}/60`), "720/69/60",
      "1320/81/30", "1350/79/30", "1380/78/30", "1410/79/30"], ["0/69/720+", "720/69/60-", "1320/79/120"]],
    17: [["960/84/60", "1020/83/60"], ["960/84/0", "960/83/120"]],
    18: [["960/74/60", "1020/72/60"], ["960/74/0", "960/72/120"]],
    20: [["240/75/60", "300/73/60", "360/75/120+"], ["240/75/240+"]],
    24: [["960/67/60", "1020/66/60", "1080/67/180"], ["960/67/240+", "1200/67/60-"]],
    25: [["720/71/60", "780/69/60", "960/69/60", "1020/67/60"], ["720/71/0", "720/69/120", "960/69/0", "960/67/120"]],
    26: [["720/69/60", "780/67/60", "840/66/120", "960/67/60", "1020/65/60"],
      ["720/69/0", "720/67/120", "840/65/120", "960/67/0", "960/65/120"]],
    31: [["0/50/480+", "480/50/240-"], ["0/50/720"]],
  };
  // Additional discrepancies only in the older edition's second visit to the first reprise.
  const second13: Record<number, Change> = {
    20: [["360/54/120", "480/57/960"], ["360/50/120", "480/55/960+"]],
    21: [["0/55/360"], ["0/55/360-"]],
    26: [["0/62/240"], ["0/62/240-"]],
    31: [["960/62/480-"], ["960/62/480"]],
  };
  for (const [id, start, ledger] of [["variation-08", 488, changes8], ["variation-12", 716, changes12], ["variation-13", 781, changes13]] as const) {
    const movement = movements.find((m) => m.id === "bwv988-" + id);
    assert.ok(movement && isTier1Movement(movement));
    const revised = readMovementScore(movement);
    for (const [index, bar] of expandWrittenRepeats(revised).measures.entries()) {
      const older = segments(old.measures[start + index], old.ticksPerQuarter);
      const current = segments(bar, revised.ticksPerQuarter, id === "variation-08");
      const [removed, added] = ledger[Number(bar.number)] ?? [[], []];
      const before = [...removed], after = [...added];
      if (id === "variation-08" && index === 55) {
        before.push("960/66/240", "1200/64/240+");
        after.push("960/66/0", "960/64/480+");
      }
      if (id === "variation-12" && index === 37) {
        before.push("0/64/240", "240/64/120-");
        after.push("0/64/240-", "240/64/120");
      }
      if (id === "variation-13" && second13[index]) {
        before.push(...second13[index][0]);
        after.push(...second13[index][1]);
      }
      const missing = older.filter((value) => {
        const found = current.indexOf(value);
        if (found < 0) return true;
        current.splice(found, 1);
        return false;
      });
      assert.deepEqual([missing.sort(), current.sort()], [before.sort(), after.sort()], id + " visit " + (index + 1));
    }
  }
});

test("only a marked ascending Schleifer matches two successive graces before a delayed principal", () => {
  const movement = movements.find((m) => m.id === "bwv988-aria");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const hints = (run: [number, number][]) => describeMidiDifferences(score, (t) => t,
    run.map(([tick, midiPitch]) => ({ tick, midiPitch }))).differences.filter(({ ornaments }) =>
    ornaments.some(({ kind }) => kind === "schleifer")).map(({ attack }) => attack.tick);
  assert.deepEqual(hints([[28800, 76], [28853, 78], [28908, 79]]), [28800, 28853]);
  assert.deepEqual(hints([[28800, 76], [28853, 78]]), []);
  assert.deepEqual(hints([[28800, 76], [28853, 77], [28908, 79]]), []);
  assert.deepEqual(hints([[28800, 76], [28909, 78], [28908, 79]]), []);
  assert.deepEqual(hints([[28801, 76], [28853, 78], [28908, 79]]), []);
});

test("BWV 988 both Aria copies retain the written ornaments and reproduce all 502 native intervals", () => {
  const copies = ["aria", "aria-da-capo"].map((id, index) => {
    const movement = movements.find((m) => m.id === "bwv988-" + id);
    assert.ok(movement && isTier1Movement(movement));
    const score = readMovementScore(movement);
    assert.deepEqual(decodeScoreIR(encodeScoreIR(score)), score);
    assert.equal(score.partId, "P1");
    assert.equal(score.parts, undefined);
    assert.deepEqual(score.measures.filter((m) => m.repeatEnd).map((m) => m.number), ["16", "32"]);
    assert.deepEqual(score.measures[31].navigation, index ? [{ kind: "fine" }] : undefined);
    assert.equal(score.measures[31].barlineFermatas?.length ?? 0, index ? 0 : 2);
    const bytes = readCorpusFile(movement.referenceMidi);
    const comparison = compareSourceAttacks(score, bytes, movement.referenceMidi);
    assert.equal(comparison.performedScore.measures.length, 64);
    assert.equal(comparison.attacks.length, 391);
    assert.equal(comparison.scoreOnly.length, 42);
    assert.equal(comparison.midiOnly.length, 145);
    assert.deepEqual(comparison.reference.redundantNoteOffs, []);
    const midi = parseMidi(bytes);
    let tick = 0;
    const tempos = midi.tracks[0].flatMap((e) => {
      tick += e.deltaTime;
      return e.type === "setTempo" ? [[tick, e.microsecondsPerBeat]] : [];
    });
    assert.deepEqual(tempos.map(([t]) => t), score.tempoChanges.map((t) => t.tick));
    assert.deepEqual([tempos.length, tempos[0][1], tempos.at(-1)![1]],
      index ? [34, 1200000, 5454545] : [45, 1071429, 2727273]);
    for (const [i, [, tempo]] of tempos.entries()) {
      assert.ok(Math.abs(60000000 / score.tempoChanges[i].beatsPerMinute - tempo) <= 2);
    }

    const notes = [...soundingNotes(score)];
    const written = projectWrittenMidiHolds(score, 480);
    assert.equal(written.length, 399);
    assert.equal(notes.filter(({ note }) => note.grace).length, 31);
    const staves = nativeStaves().slice(0, 2).map((s) => children(s, "Measure").slice(index ? 959 : 0));
    const expected: MidiHold[][] = [[], [], [], []];
    const unisons: number[][] = [];
    const shifts: ShiftedMidiAttack[] = [];
    for (const { voice, interval: [start, pitch, end] } of written) {
      const sameVoice = notes.filter((n) => n.note.voice === voice && n.measure.startTick + n.note.offsetTicks === start);
      const principal = sameVoice.find((n) => !n.note.grace && !n.note.tieStop && n.pitch === pitch);
      assert.ok(principal);
      const { note, measure } = principal;
      const bar = Number(measure.number);
      const track = Number(voice) < 5 ? 0 : 1;
      const duration = note.durationTicks;
      const realized: MidiHold[] = [];
      // MuseScore's Event offsets and gates use thousandths of the initial note value.
      const events = (element: Element) => child(element, "Events") ? children(child(element, "Events"), "Event") : [];
      const program = (native: Element, base: number, value: number, length: number, tie = 0) => {
        const sequence = events(native);
        assert.ok(sequence.length);
        for (const [i, event] of sequence.entries()) {
          const scale = (field: string, fallback: number) =>
            Math.floor(length * Number(child(event, field)?.textContent ?? fallback) / 1000);
          const on = base + scale("ontime", 0);
          realized.push([on, value + Number(child(event, "pitch")?.textContent ?? 0),
            on + scale("len", 1000) - 1 + (i === sequence.length - 1 ? tie : 0)]);
        }
      };
      const nativeNotes = (v: number) => children(children(staves[track][bar - 1], "voice")[(v - 1) % 4],
        "Chord").flatMap((c) => children(c, "Note"));
      const native = nativeNotes(Number(voice));
      const line = notes.filter((n) => n.measure === measure && n.note.voice === voice);
      assert.equal(native.length, line.length);
      const projectNote = native[line.indexOf(principal)];
      assert.equal(Number(child(projectNote, "pitch").textContent), pitch);
      const graces = sameVoice.filter((n) => n.note.grace);
      const mark = (kind: string) => note.notations.some((n) => n.kind === kind);
      const mordent = (on: number, span: number, below: number) => {
        const quantize = (portion: number) => Math.floor(Math.floor(portion * 1000 / span) * span / 1000);
        for (const offset of [0, 30, 60]) {
          const onset = on + quantize(offset);
          realized.push([onset, offset === 30 ? below : pitch, onset + quantize(offset === 60 ? span - 60 : 30) - 1]);
        }
      };
      const pair = written.filter(({ interval: [t, p] }) => t === start && p === pitch);
      if (pair.length === 2 && pair.some((p) => p.interval[2] > end)) {
        // Both key-downs survive. The native stream releases the shorter one immediately.
        unisons.push([start, pitch, end - start, Math.max(...pair.map((p) => p.interval[2])) - start]);
        realized.push([start, pitch, start]);
      } else if (child(projectNote, "play")?.textContent === "0") {
        assert.equal(note.offsetTicks, 480);
        const [prefix, main] = nativeNotes(2);
        const leading = Number(child(prefix, "pitch").textContent);
        assert.deepEqual([child(prefix, "visible").textContent, child(main, "visible").textContent,
          Number(child(main, "pitch").textContent)], ["0", "0", pitch]);
        const offset = end - 480;
        realized.push([start, leading, offset - 1]);
        if (bar === 12) {
          assert.ok(mark("inverted-mordent"));
          program(main, offset, pitch, 480);
        } else {
          assert.ok((bar === 8 || bar === 19) && mark("mordent"));
          assert.deepEqual(graces.map((g) => g.pitch), [leading]);
          mordent(offset, 480, leading);
        }
      } else if (events(projectNote).length) {
        for (const grace of graces) program(native[line.indexOf(grace)], start, grace.pitch, duration);
        program(projectNote, start, pitch, duration, end - start - duration);
        if (bar === 11 && pitch === 79) {
          // The arpeggiated G5 and the first G5 of the following ornament overlap on
          // channel 0. The exporter sends off then on at 14,927 and the last off at 15,005.
          if (note.offsetTicks === 0) {
            assert.deepEqual(realized[0], [14526, 79, 15005]);
            realized[0][2] = 14927;
          } else {
            assert.deepEqual(realized[1], [14927, 79, 14973]);
            realized[1][2] = 15005;
          }
        }
      } else if (graces.length) {
        assert.equal(graces.length, 1);
        const borrowed = duration === 720 ? 480 : duration / 2;
        realized.push([start, graces[0].pitch, start + borrowed - 1],
          [start + borrowed, pitch, end - (duration === 720 ? 2 : 1)]);
      } else if (mark("turn")) {
        assert.deepEqual([bar, pitch, end - start], [6, 78, 240]);
        realized.push([start, 79, start + 29], [start + 30, 78, start + 59],
          [start + 60, 76, start + 89], [start + 90, 78, end - 1]);
      } else if (mark("mordent")) {
        mordent(start, end - start, pitch - (pitch === 67 ? 1 : 2));
      } else {
        realized.push([start, pitch, end - 1]);
      }
      const first = realized.find(([, p]) => p === pitch);
      assert.ok(first);
      if (first[0] !== start) shifts.push({ scoreTick: start, midiTick: first[0], midiPitch: pitch });
      expected[track].push(...realized);
    }
    assert.deepEqual(unisons, [[31680, 66, 360, 720], [33120, 52, 240, 480], [38160, 64, 120, 360],
      [39600, 66, 120, 720], [41040, 62, 120, 360], [41400, 67, 120, 840], [42480, 67, 120, 360], [42840, 72, 120, 360]]);
    assert.deepEqual(shifts.sort((a, b) => a.scoreTick - b.scoreTick || a.midiPitch - b.midiPitch),
      movement.expected.shiftedMidiAttacks);
    assert.deepEqual(expected.map((t) => t.length), [323, 179, 0, 0]);
    checkTrackHolds(midi, expected);
    return { pitches: score.measures.map(notatedAttacks), intervals: expected };
  });
  assert.deepEqual(copies[0], copies[1]);
});

test("BWV 988 Variation 26 keeps the independent meters on the common 480 PPQ clock", () => {
  const movement = movements.find(({ id }) => id === "bwv988-variation-26");
  assert.ok(movement && isTier1Movement(movement));
  const score = readMovementScore(movement);
  const bars = score.measures;
  assert.deepEqual(bars.map((m) => m.number), [...Array.from({ length: 24 }, (_, i) => String(i + 1)),
    "X1", "25", "26", "27", "28", "29", "30", "31", "32"]);
  assert.deepEqual(bars.filter((m) => m.durationTicks !== 1440).map((m) => [m.number, m.durationTicks]),
    [["24", 960], ["X1", 480]]);
  assert.deepEqual(bars.filter((m) => m.repeatEnd).map((m) => m.number), ["16", "32"]);
  const meters = bars.flatMap((bar) => (bar.attributeChanges ?? []).flatMap((a) =>
    a.partId === "P1" ? (a.meters ?? []).map(({ staff, groups }) =>
      [bar.number, staff, groups[0].beats[0], groups[0].beatType]) : []));
  assert.deepEqual(meters, [
    ["1", 1, 18, 16], ["1", 2, 3, 4], ["9", 1, 3, 4], ["9", 2, 18, 16],
    ["17", 1, 18, 16], ["17", 2, 3, 4], ["X1", 2, 18, 16],
    ["25", 1, 3, 4], ["25", 2, 18, 16], ["28", 1, 18, 16], ["28", 2, 18, 16],
  ]);
  const notes = [...soundingNotes(score)];
  // Points of disagreement with the older 3/4 export, checked against BGA pp. 300–301.
  for (const [bar, offset, pitch, ticks] of [
    [3, 1200, 57, 240], [11, 240, 47, 80], [14, 0, 83, 320], [14, 320, 78, 160], [20, 1200, 75, 240],
    [21, 240, 59, 80], [21, 320, 57, 80], [21, 400, 59, 80], [23, 800, 66, 80], [23, 880, 67, 80],
    [24, 0, 78, 320], [24, 880, 75, 80], [26, 800, 59, 80], [28, 0, 72, 160], [28, 960, 66, 160],
    [29, 0, 67, 160], [29, 960, 71, 160], [30, 0, 72, 160],
  ]) {
    assert.equal(notes.filter((n) => n.measure.number === String(bar) && n.note.offsetTicks === offset &&
      n.pitch === pitch && n.note.durationTicks === ticks).length, 1, "m. " + bar + " at " + offset);
  }
  assert.deepEqual(notes.filter((n) => n.measure.number === "X1" && n.note.offsetTicks === 80)
    .map((n) => n.pitch).sort(), [52, 72]);

  const expected: MidiHold[][] = [[], [], [], []];
  for (const [index, partId] of ["P1", "P2"].entries()) {
    const written = projectWrittenMidiHolds({
      ...score, measures: bars.map((bar) => ({ ...bar, events: bar.events.filter((e) => e.partId === partId) })),
    }, 480);
    const partNotes = notes.filter((n) => n.note.partId === partId);
    const graces = partNotes.filter((n) => n.note.grace);
    assert.equal(graces.length, 19);
    for (const { note, measure, pitch } of graces) {
      const track = index * 2 + note.staff - 1;
      const start = measure.startTick + note.offsetTicks;
      // In m. 6 the other staff reattacks D4 on this channel at +640.
      const last = measure.number === "6" && index === 0 ? 160 :
        measure.number === "27" && index === 1 ? 479 :
        note.offsetTicks === 960 ? 212 : 239;
      expected[track].push([start, pitch, start + last]);
    }
    for (const { voice, interval: [start, pitch, end] } of written) {
      const track = index * 2 + (Number(voice) >= 5 ? 1 : 0);
      const anchor = partNotes.find((n) => !n.note.grace && !n.note.tieStop && n.note.voice === voice &&
        n.measure.startTick + n.note.offsetTicks === start && n.pitch === pitch);
      assert.ok(anchor);
      const { measure, note } = anchor;
      const bar = Number(measure.number);
      const grace = graces.find((n) => n.measure === measure && n.note.offsetTicks === note.offsetTicks && n.note.voice === voice);
      if (grace) {
        const short = note.durationTicks === 320;
        const delay = bar === 27 && index === 1 ? 480 : short ? 213 : 240;
        if (bar === 27) assert.deepEqual([pitch, start, end], [72, 37440, 38720]);
        expected[track].push([start + delay, pitch, end - (short ? 2 : 1)]);
      } else if (note.notations.some((n) => n.kind === "inverted-mordent")) {
        assert.deepEqual([bar, pitch], [3, 73]);
        expected[track].push([start, 74, start + 59], [start + 60, 73, start + 119],
          [start + 120, 74, start + 179], [start + 180, 73, end - 1]);
      } else if (note.notations.some((n) => n.kind === "mordent")) {
        const lower = new Map([[10, 76], [11, 75], [16, 85], [24, 75]]).get(bar);
        assert.ok(lower);
        expected[track].push([start, pitch, start + 59], [start + 60, lower, start + 119], [start + 120, pitch, end - 1]);
      } else {
        expected[track].push([start, pitch, end - 1]);
      }
    }
  }
  assert.deepEqual(expected.map((track) => track.length), [382, 282, 93, 131]);
  checkTrackHolds(parseMidi(readCorpusFile(movement.referenceMidi)), expected);
});
