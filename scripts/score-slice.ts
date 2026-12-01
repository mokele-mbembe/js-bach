import { applyTranspositions, transpositionChanges, type MeasureIR, type ScoreAttributeChange, type ScoreIR, type Transpositions } from "../src/score-ir.js";
import { writtenRepeats } from "../src/score-repeats.js";

function lastStaffInSlice(measures: readonly MeasureIR[], openingStaves: number, partId: string | undefined): number {
  let lastStaff = openingStaves;
  for (const measure of measures) {
    for (const event of measure.events) {
      if (event.partId === partId) lastStaff = Math.max(lastStaff, event.staff);
    }
    for (const { partId: scope, staves = 0, keys = [], meters = [], clefs = [], transposes = [] } of measure.attributeChanges ?? []) {
      if (scope !== partId) continue;
      lastStaff = Math.max(lastStaff, staves);
      for (const { staff = 0 } of [...keys, ...meters, ...clefs, ...transposes]) lastStaff = Math.max(lastStaff, staff);
    }
  }
  return lastStaff;
}

function removeOverriddenSignatures<T extends { staff?: number }>(
  inherited: Map<number, T>, declarations: readonly T[], lastStaff: number,
): void {
  const covered = new Set<number>();
  for (const { staff } of declarations) {
    if (staff === undefined) {
      inherited.clear();
      return;
    }
    inherited.delete(staff);
    if (staff >= 1 && staff <= lastStaff) covered.add(staff);
  }
  // An unscoped declaration still applies to any staff not covered at the slice start.
  if (covered.size === lastStaff) inherited.delete(0);
}

function inheritedAttributes(measures: readonly MeasureIR[], selected: readonly MeasureIR[],
  state: Transpositions, defaultPart: string, partId?: string): ScoreAttributeChange | undefined {
  let staves: number | undefined;
  const keys = new Map<number, NonNullable<ScoreAttributeChange["keys"]>[number]>();
  const meters = new Map<number, NonNullable<ScoreAttributeChange["meters"]>[number]>();
  const clefs = new Map<number, NonNullable<ScoreAttributeChange["clefs"]>[number]>();
  for (const measure of measures) {
    for (const change of measure.attributeChanges ?? []) {
      if (change.partId !== partId) continue;
      staves = change.staves ?? staves;
      for (const key of change.keys ?? []) {
        if (key.staff === undefined) keys.clear();
        keys.set(key.staff ?? 0, key);
      }
      for (const meter of change.meters ?? []) {
        if (meter.staff === undefined) meters.clear();
        meters.set(meter.staff ?? 0, meter);
      }
      for (const clef of change.clefs ?? []) {
        if (!clef.additional) clefs.set(clef.staff ?? 1, clef);
      }
    }
  }

  const transposes = state.get(partId ?? defaultPart) ?? new Map();
  const explicit = (selected[0].attributeChanges ?? []).filter((change) => change.partId === partId && change.offsetTicks === 0);
  const declaredStaves = explicit.flatMap(({ staves }) => staves === undefined ? [] : [staves]).at(-1);
  const openingStaves = declaredStaves ?? staves ?? Math.max(1, ...keys.keys(), ...meters.keys(), ...clefs.keys(), ...transposes.keys());
  const lastStaff = lastStaffInSlice(selected, openingStaves, partId);
  removeOverriddenSignatures(keys, explicit.flatMap(({ keys }) => keys ?? []), lastStaff);
  removeOverriddenSignatures(meters, explicit.flatMap(({ meters }) => meters ?? []), lastStaff);
  removeOverriddenSignatures(transposes, explicit.flatMap(({ transposes }) => transposes ?? []), lastStaff);
  for (const { staff = 1, additional } of explicit.flatMap(({ clefs }) => clefs ?? [])) {
    if (!additional) clefs.delete(staff);
  }
  if (declaredStaves !== undefined) staves = undefined;

  if (staves === undefined && keys.size === 0 && meters.size === 0 && clefs.size === 0 && transposes.size === 0) return undefined;
  return {
    offsetTicks: 0,
    ...(partId !== undefined && { partId }),
    ...(staves !== undefined && { staves }),
    ...(keys.size > 0 && { keys: [...keys.values()] }),
    ...(meters.size > 0 && { meters: [...meters.values()] }),
    ...(clefs.size > 0 && { clefs: [...clefs.values()] }),
    ...(transposes.size > 0 && { transposes: [...transposes.values()] }),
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
  const selected = score.measures.slice(start, end);
  for (const [index, measure] of selected.entries()) {
    for (const { anchorMeasureOffset = 0 } of measure.graceGroups ?? []) {
      const target = index + anchorMeasureOffset;
      if (target < 0 || target >= selected.length) {
        throw new Error(`Measure range for ${id} omits a grace group anchor in measure ${measure.number}`);
      }
    }
  }
  const before = score.measures.slice(0, start);
  const state: Transpositions = new Map();
  for (const measure of before) {
    for (const change of transpositionChanges(measure)) applyTranspositions(state, change, score.partId);
  }
  const inherited = (score.parts?.map(({ id }) => id) ?? [undefined]).flatMap((partId) => {
    const change = before.length && inheritedAttributes(before, selected, state, score.partId, partId);
    return change ? [change] : [];
  });
  return {
    ...score,
    tempoChanges,
    measures: selected.map((measure, index) => ({
      ...measure,
      startTick: measure.startTick - firstTick,
      ...(index === 0 && inherited.length > 0 && { attributeChanges: [...inherited, ...(measure.attributeChanges ?? [])] }),
    })),
  };
}
