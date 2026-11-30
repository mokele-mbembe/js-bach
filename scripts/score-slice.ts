import type { MeasureIR, ScoreAttributeChange, ScoreIR } from "../src/score-ir.js";
import { writtenRepeats } from "../src/score-repeats.js";

function inheritedAttributes(measures: readonly MeasureIR[]): ScoreAttributeChange | undefined {
  let staves: number | undefined;
  const keys = new Map<number, NonNullable<ScoreAttributeChange["keys"]>[number]>();
  const meters = new Map<number, NonNullable<ScoreAttributeChange["meters"]>[number]>();
  const clefs = new Map<number, NonNullable<ScoreAttributeChange["clefs"]>[number]>();
  for (const measure of measures) {
    for (const change of measure.attributeChanges ?? []) {
      staves = change.staves ?? staves;
      for (const key of change.keys ?? []) {
        if (key.staff === undefined) keys.clear();
        keys.set(key.staff ?? 0, key);
      }
      for (const meter of change.meters ?? []) {
        if (meter.staff === undefined) meters.clear();
        meters.set(meter.staff ?? 0, meter);
      }
      for (const clef of change.clefs ?? []) clefs.set(clef.staff ?? 1, clef);
    }
  }
  if (staves === undefined && keys.size === 0 && meters.size === 0 && clefs.size === 0) return undefined;
  return {
    offsetTicks: 0,
    ...(staves !== undefined && { staves }),
    ...(keys.size > 0 && { keys: [...keys.values()] }),
    ...(meters.size > 0 && { meters: [...meters.values()] }),
    ...(clefs.size > 0 && { clefs: [...clefs.values()] }),
  };
}

export function sliceScore(score: ScoreIR, [start, end]: [number, number], id: string): ScoreIR {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= end || end > score.measures.length) {
    throw new Error(`Invalid measure range for ${id}`);
  }
  for (const repeat of writtenRepeats(score.measures)) {
    if (start < repeat.end && repeat.start < end && (start > repeat.start || end < repeat.end)) {
      throw new Error(`Measure range for ${id} cuts through a repeat`);
    }
  }
  const firstTick = score.measures[start].startTick;
  const last = score.measures[end - 1];
  const endTick = last.startTick + last.durationTicks;
  const tempoChanges = score.tempoChanges.filter(({ tick }) => firstTick <= tick && tick < endTick)
    .map((tempo) => ({ ...tempo, tick: tempo.tick - firstTick }));
  const inheritedTempo = score.tempoChanges.filter(({ tick }) => tick < firstTick).at(-1);
  if (inheritedTempo && tempoChanges[0]?.tick !== 0) tempoChanges.unshift({ ...inheritedTempo, tick: 0 });
  const inherited = inheritedAttributes(score.measures.slice(0, start));
  return {
    ...score,
    tempoChanges,
    measures: score.measures.slice(start, end).map((measure, index) => ({
      ...measure,
      startTick: measure.startTick - firstTick,
      ...(index === 0 && inherited && { attributeChanges: [inherited, ...measure.attributeChanges ?? []] }),
    })),
  };
}
