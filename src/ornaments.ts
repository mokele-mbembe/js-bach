import type { PerformanceNote } from "./performance.js";
import { midiPitch, soundingNotes, type MeasureIR, type NoteEvent, type ScoreIR, type WrittenPitch } from "./score-ir.js";
import { planScoreVisits } from "./score-navigation.js";

type Neighbours = { above: number; below: number };
type GraceRun = { chords: number[][]; fraction: number };
interface Decoration {
  neighbours?: Neighbours;
  leading?: GraceRun;
  trailing?: GraceRun;
  combinedSteps?: number[];
}

const steps = ["C", "D", "E", "F", "G", "A", "B"] as const;
const alterations = new Map([["flat", -1], ["natural", 0], ["sharp", 1], ["double-sharp", 2], ["flat-flat", -2]]);

function keyAlteration(step: WrittenPitch["step"], fifths: number): number {
  const order = fifths < 0 ? "BEADGCF" : "FCGDAEB";
  return order.indexOf(step) < Math.abs(fifths) ? Math.sign(fifths) : 0;
}

// Resolve auxiliary intervals in written order. A later key change must not leak
// back through a repeat. Adding intervals to the sounding principal transposes once.
function writtenNeighbours(score: ScoreIR) {
  const keys = new Map<string, Map<number, number>>();
  return score.measures.map(({ attributeChanges = [], events }) => {
    const result = new Map<number, Neighbours>();
    const changes = attributeChanges.filter(c => c.keys?.length).sort((a, b) => a.offsetTicks - b.offsetTicks);
    const local = new Map<string, number>();
    let cursor = 0;
    function advance(tick: number) {
      while (cursor < changes.length && changes[cursor].offsetTicks <= tick) {
        const change = changes[cursor++];
        const part = change.partId ?? score.partId;
        const staffKeys = keys.get(part) ?? new Map<number, number>();
        for (const { staff, fifths } of change.keys!) {
          if (!staff) staffKeys.clear();
          staffKeys.set(staff ?? 0, fifths);
          for (const id of local.keys()) if (id.startsWith(staff ? part + ":" + staff + ":" : part + ":")) local.delete(id);
        }
        keys.set(part, staffKeys);
      }
    }
    // Most measures have no ornament at all. Only key changes carry across bars.
    if (events.some(e => e.notations.some(n => n.source === "ornaments"))) {
      const ordered = [...events.entries()].sort(([, a], [, b]) => a.offsetTicks - b.offsetTicks);
      for (const [i, e] of ordered) {
        if (e.kind !== "note") continue;
        advance(e.offsetTicks);
        const part = e.partId ?? score.partId;
        const staffKeys = keys.get(part);
        const fifths = staffKeys?.get(e.staff) ?? staffKeys?.get(0) ?? 0;
        const scope = part + ":" + e.staff + ":";
        const pitch = e.pitch;
        local.set(scope + pitch.step + pitch.octave, pitch.alter);
        if (!e.notations.some(n => n.source === "ornaments")) continue;
        const interval = (direction: number) => {
          const degree = steps.indexOf(pitch.step) + direction;
          const step = steps[(degree + 7) % 7];
          const octave = pitch.octave + Math.floor(degree / 7);
          const accidental = e.notations.find(n => n.source === "ornaments" && n.kind === "accidental-mark" &&
            (n.attributes.placement ?? "above") === (direction > 0 ? "above" : "below"));
          const alter = alterations.get(accidental?.text ?? "") ?? local.get(scope + step + octave) ?? keyAlteration(step, fifths);
          return midiPitch({ step, octave, alter }) - midiPitch(pitch);
        };
        result.set(i, { above: interval(1), below: interval(-1) });
      }
    }
    advance(Infinity);
    return result;
  });
}

function graceRuns(score: ScoreIR, decorate: (bar: MeasureIR, note: NoteEvent) => Decoration) {
  const pitches = new Map<MeasureIR, Map<NoteEvent, number>>();
  for (const { measure, note, pitch } of soundingNotes(score)) {
    if (!note.grace) continue;
    if (!pitches.has(measure)) pitches.set(measure, new Map());
    pitches.get(measure)!.set(note, pitch);
  }
  for (const [index, bar] of score.measures.entries()) {
    const native = pitches.get(bar);
    if (!native) continue;
    const { events } = bar;
    function attach(tones: NoteEvent[], target: MeasureIR, anchor: NoteEvent) {
      const before = bar.startTick + tones[0].offsetTicks === target.startTick + anchor.offsetTicks;
      if (before ? anchor.tieStop : anchor.tieStart) return;
      const key = before ? "leading" : "trailing";
      const attributes = tones[0].grace!.attributes;
      const percent = Number(attributes[before ? "steal-time-following" : "steal-time-previous"]);
      const beats = attributes.slash === "yes" ? 1 / 8 : 1 / 2;
      const fraction = percent > 0 && percent < 100 ? percent / 100 :
        Math.min(0.5, beats * score.ticksPerQuarter / anchor.durationTicks);
      const run = decorate(target, anchor)[key] ??= { chords: [], fraction };
      for (const tone of tones) {
        if (!tone.chord || !run.chords.length) run.chords.push([]);
        run.chords.at(-1)!.push(native!.get(tone)!);
      }
    }

    const linked = new Set<number>();
    for (const group of bar.graceGroups ?? []) {
      const target = score.measures[index + (group.anchorMeasureOffset ?? 0)];
      const anchor = target?.events[group.anchorEvent];
      for (const i of group.eventIndices) linked.add(i);
      if (anchor?.kind !== "note") continue;
      const tones = group.eventIndices.map(i => events[i] as NoteEvent);
      // A timed grace chord can resolve onto an entire chord (BWV 829,
      // Sarabande). Delay each paired tone, leaving other voices alone.
      const chord = target.events.slice(group.anchorEvent, group.anchorEvent + tones.length);
      if (tones.length > 1 && tones.every((tone, i) => {
        const note = chord[i];
        return tone.grace?.attributes["steal-time-following"] && (!i || tone.chord) &&
          note?.kind === "note" && !note.grace && (!i || note.chord) && note.voice === anchor.voice &&
          note.partId === anchor.partId && note.offsetTicks === anchor.offsetTicks;
      })) {
        tones.forEach((tone, i) => attach([tone], target, chord[i] as NoteEvent));
      } else attach(tones, target, anchor);
    }

    // Simple graces have no group in Schema v1. Match an actual principal
    // in the same part, staff and voice. Never infer a chord link lost at a jump.
    const leaders = new Map<string, NoteEvent>();
    const releases = new Map<string, NoteEvent>();
    const key = (e: NoteEvent, tick: number) => JSON.stringify([e.partId, e.staff, e.voice, tick]);
    for (const e of events) if (e.kind === "note" && !e.grace && !e.chord) {
      leaders.set(key(e, e.offsetTicks), e);
      releases.set(key(e, e.offsetTicks + e.durationTicks), e);
    }
    for (const [i, e] of events.entries()) {
      if (linked.has(i) || e.kind !== "note" || !e.grace || e.chord) continue;
      const next = events[i + 1];
      if (next?.kind === "note" && next.grace && next.chord) continue;
      const previous = "steal-time-previous" in e.grace.attributes && !("steal-time-following" in e.grace.attributes);
      const anchor = (previous ? releases : leaders).get(key(e, e.offsetTicks));
      if (!anchor) continue;
      attach([e], bar, anchor);

      // A single timed appoggiatura can displace a chord. Sound the
      // grace once and reserve the same interval for each chord member.
      if (next === anchor && e.grace.attributes["steal-time-following"] && !anchor.tieStop) {
        const run = decorate(bar, anchor).leading;
        for (let j = i + 2; run && j < events.length; j++) {
          const n = events[j];
          if (n.kind !== "note" || !n.chord || n.grace || n.tieStop ||
              n.voice !== anchor.voice || n.offsetTicks !== anchor.offsetTicks || n.partId !== anchor.partId) break;
          decorate(bar, n).leading = { chords: [], fraction: run.fraction };
        }
      }

      // In a slurred turn or short upper mordent the written grace can
      // supply the ornament's upper neighbour (BWV 933, m. 4). Keep
      // grouped, explicitly timed and tied graces independent.
      if (next !== anchor || anchor.tieStart || anchor.tieStop || Object.keys(e.grace.attributes).length) continue;
      const plan = decorate(bar, anchor);
      if (!plan.neighbours || plan.leading?.chords.length !== 1 || e.instrumentId !== anchor.instrumentId ||
          midiPitch(e.pitch) !== midiPitch(anchor.pitch) + plan.neighbours.above) continue;
      const slur = e.notations.find(n => n.kind === "slur" && n.attributes.type === "start");
      if (!slur || !anchor.notations.some(n => n.kind === "slur" && n.attributes.type === "stop" &&
        n.attributes.number === slur.attributes.number)) continue;
      const sign = anchor.notations.find(n => n.source === "ornaments" && n.kind !== "accidental-mark");
      if (sign?.kind === "inverted-mordent" && sign.attributes.long !== "yes") plan.combinedSteps = [0, plan.neighbours.above];
      else if (sign?.kind !== "turn") continue;
      delete plan.leading;
    }
  }
}

// Steps preceding the final principal. The last attack holds through any tie.
function pattern(note: NoteEvent, { above, below }: Neighbours, seconds: number): number[] {
  for (const { kind, attributes, source, text } of note.notations) {
    if (source !== "ornaments") continue;
    switch (kind) {
      case "turn": return [above, 0, below];
      case "inverted-turn": return [below, 0, above];
      case "trill-mark": {
        const pairs = Math.max(1, Math.min(32, Math.round(seconds / 0.14)));
        return Array.from({ length: pairs * 2 - 1 }, (_, i) => i % 2 ? 0 : above);
      }
      case "mordent":
      case "inverted-mordent": {
        const inverted = kind === "inverted-mordent";
        if (attributes.long !== "yes") {
          if (!inverted) return [0, below];
          return attributes["start-note"] === "main" ? [0, above] : [above, 0, above];
        }
        // A counted mordent may have a separate leading grace.
        const count = Number(attributes.beats);
        const first = attributes["start-note"];
        // The measured upper trill in BWV 830 ends with a lower neighbour.
        if (inverted && attributes.departure === "above" && first === "upper" && count === 12) {
          return [...Array.from({ length: 10 }, (_, i) => i % 2 ? 0 : above), below];
        }
        if (!attributes.departure && Number.isInteger(count) && count >= 3 && count <= 128) {
          if (count === 3 && first === "main") return [0, inverted ? above : below];
          // The six-note lower approach circles the principal before the mordent.
          if (!inverted && count === 6 && first === "below" && attributes.approach === "below") {
            return [below, 0, above, 0, below];
          }
          if (count % 2 === 0 && (first === "upper" || first === "below")) {
            return Array.from({ length: count - 1 }, (_, i) => i === 0 ? first === "below" ? below : above
              : i % 2 ? 0 : inverted ? above : below);
          }
        }
        const approach = attributes.approach === "below" ? below : above;
        const prefix = [approach, 0, inverted ? above : below, 0, above];
        if (attributes.departure === "below") prefix.push(0, below);
        return prefix;
      }
      case "other-ornament":
        if (text === "prallprall") return [0, above, 0, above];
        if (text === "prall") return [0, above];
    }
  }
  return [];
}

/** Expand only inside the principal's time slot. All generated notes inherit
 * its resolved mixer channel. No written or reference data is changed. */
export function ornamentRenderer(written: ScoreIR, score: ScoreIR, secondsAt: (tick: number) => number) {
  const plans = new Map<MeasureIR, Map<NoteEvent, Decoration>>();
  function decorate(bar: MeasureIR, note: NoteEvent) {
    if (!plans.has(bar)) plans.set(bar, new Map());
    const row = plans.get(bar)!;
    if (!row.has(note)) row.set(note, {});
    return row.get(note)!;
  }

  const neighbours = writtenNeighbours(written);
  const visits = written === score ? undefined : planScoreVisits(written.measures);
  for (const [i, bar] of score.measures.entries()) {
    for (const [index, intervals] of neighbours[visits?.[i].measureIndex ?? i]) {
      const note = bar.events[index];
      if (note.kind === "note") decorate(bar, note).neighbours = intervals;
    }
  }
  graceRuns(score, decorate);

  return (bar: MeasureIR, note: NoteEvent, principal: PerformanceNote, output: PerformanceNote[],
    tail?: { bar: MeasureIR; note: NoteEvent }) => {
    // A measured upper mordent on the last tied segment starts there.
    // Never displace a grace or ornament already attached to the attack.
    if (tail && !plans.get(bar)?.has(note) && tail.note.notations.some(n =>
      n.source === "ornaments" && n.kind === "inverted-mordent" && n.attributes.long === "yes" &&
      n.attributes["start-note"] === "upper" && n.attributes.beats === "4")) {
      ({ bar, note } = tail);
    }
    const plan = plans.get(bar)?.get(note);
    if (!plan) {
      output.push(principal);
      return;
    }
    const { startSeconds, endSeconds, midiPitch: pitch } = principal;
    const tick = bar.startTick + note.offsetTicks;
    const leading = plan.leading?.fraction ?? 0;
    const trailing = plan.trailing?.fraction ?? 0;
    const scale = Math.max(1, (leading + trailing) / 0.8);
    const start = secondsAt(tick + note.durationTicks * leading / scale);
    const end = plan.trailing ? secondsAt(tick + note.durationTicks * (1 - trailing / scale)) : endSeconds;
    const attackEnd = Math.min(end, secondsAt(tick + note.durationTicks));
    function play(key: number, from: number, to: number) {
      if (to > from && key >= 0 && key <= 127) output.push({ ...principal, midiPitch: key, startSeconds: from, endSeconds: to });
    }
    function grace(run: GraceRun, from: number, to: number) {
      const count = run.chords.length;
      const at = (i: number) => i === count ? to : from + (to - from) * i / count;
      run.chords.forEach((chord, i) => chord.forEach(key => play(key, at(i), at(i + 1))));
    }
    if (plan.leading) grace(plan.leading, startSeconds, start);
    const trill = note.notations.find(n => n.source === "ornaments" && n.kind === "trill-mark");
    // Only an extended trill continues across the tie.
    const beats = Number(trill?.attributes.beats);
    const extended = note.tieStart && note.notations.some(n => n.kind === "wavy-line" && n.attributes.type === "start");
    const measured = trill?.attributes["start-note"] === "main" && (!note.tieStart || extended) &&
      Number.isInteger(beats) && beats >= 2 && beats <= 64 && plan.neighbours;
    const seconds = (extended && measured ? end : attackEnd) - start;
    const steps = measured
      ? Array.from({ length: beats - 1 }, (_, i) => i % 2 ? measured.above : 0)
      : plan.combinedSteps ?? (plan.neighbours ? pattern(note, plan.neighbours, seconds) : []);
    const mordent = note.notations.find(n => n.source === "ornaments" && (n.kind === "mordent" || n.kind === "inverted-mordent"));
    const second = Number(mordent?.attributes["second-beat"]);
    const lastBeat = Number(mordent?.attributes["last-beat"]);
    // Measured compound figures can span a tie and have a slower approach.
    // MusicXML gives the second and last attack as percentages of the span.
    const timed = second > 0 && second < lastBeat && lastBeat < 100 &&
      steps.length > 1 && Number(mordent?.attributes.beats ?? 3) === steps.length + 1;
    if (note.tieStop && !timed) {
      output.push(principal);
      return;
    }
    const span = mordent?.attributes.approach ? end - start : seconds;
    const slice = !timed ? Math.min(trill ? Infinity : 0.067, seconds / (steps.length + 1))
      : second * steps.length === lastBeat ? span * second / 100
      : span * (lastBeat - second) / (100 * (steps.length - 1));
    const initial = timed ? span * second / 100 : slice;
    let cursor = start;
    const last = measured && beats % 2 === 0 ? pitch + measured.above : pitch;
    if (Math.min(initial, slice) >= 0.018 && last >= 0 && last <= 127 && steps.every(delta => pitch + delta >= 0 && pitch + delta <= 127)) {
      // Sustain the tied pitch until its first reattack under the upper neighbour.
      if (note.tieStop) play(pitch, startSeconds, start + initial);
      for (const [i, delta] of steps.entries()) {
        const next = start + (initial === slice ? (i + 1) * slice : initial + i * slice);
        play(pitch + delta, cursor, next);
        cursor = next;
      }
      play(last, cursor, end);
    } else {
      play(pitch, note.tieStop ? startSeconds : cursor, end);
    }
    if (plan.trailing) grace(plan.trailing, end, endSeconds);
  };
}
