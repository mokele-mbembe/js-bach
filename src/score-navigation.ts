import type { MeasureIR, ScoreNavigation } from "./score-ir.js";

export interface ScoreVisit {
  /** Zero-based index into the written measures. */
  measureIndex: number;
  /** One-based occurrence of this written measure. */
  pass: number;
  /** Tick on the unrolled performance timeline. */
  startTick: number;
  /** Re-enter the written tempo and transposition state on a directed jump. */
  restoreState: boolean;
}

interface Ending {
  start: number;
  end: number;
  passes: Set<number>;
}

interface Repeat {
  start: number;
  end: number;
  times: number;
  afterJump: boolean;
  endingStart?: number;
}

export const maxExpandedEvents = 1_000_000;
const maxExpandedMeasures = 100_000;

function navigationError(measure: MeasureIR, detail: string): never {
  throw new Error(`${detail} in measure ${measure.number}`);
}

function validPasses(passes: readonly number[]): boolean {
  return passes.length > 0 && passes.every((pass) => Number.isSafeInteger(pass) && pass >= 1) &&
    new Set(passes).size === passes.length;
}

function writtenEndings(measures: readonly MeasureIR[]): Map<number, Ending> {
  const endings = new Map<number, Ending>();
  let open: Omit<Ending, "end"> | undefined;
  for (const [index, measure] of measures.entries()) {
    for (const { type, passes } of measure.endings ?? []) {
      if (!validPasses(passes)) navigationError(measure, "Invalid ending passes");
      if (type === "start") {
        if (open) navigationError(measure, "Overlapping endings");
        open = { start: index, passes: new Set(passes) };
      } else {
        const openedPasses = open?.passes;
        if (!open || !openedPasses || passes.length !== openedPasses.size || passes.some((pass) => !openedPasses.has(pass))) {
          navigationError(measure, "Ending close does not match its start");
        }
        endings.set(open.start, { ...open, end: index + 1 });
        open = undefined;
      }
    }
  }
  if (open) navigationError(measures[open.start], "Unclosed ending");
  return endings;
}

function repeatRegions(measures: readonly MeasureIR[], endings: ReadonlyMap<number, Ending>): Repeat[] {
  const byMeasure: (Ending | undefined)[] = [];
  for (const ending of endings.values()) {
    for (let i = ending.start; i < ending.end; i++) byMeasure[i] = ending;
  }

  const repeats: Repeat[] = [];
  let impliedStart = 0;
  let explicitStart: number | undefined;
  for (let index = 0; index < measures.length; index++) {
    const measure = measures[index];
    if (measure.repeatStart) {
      if (explicitStart !== undefined) navigationError(measure, "Nested repeat");
      explicitStart = index;
    }
    const afterJump = measure.repeatAfterJump ?? false;
    if (measure.repeatAfterJump !== undefined && (measure.repeatEnd === undefined || byMeasure[index])) {
      navigationError(measure, "Conditional repeat requires a backward repeat outside an ending");
    }
    if (measure.repeatEnd === undefined) continue;
    if (!Number.isSafeInteger(measure.repeatEnd) || measure.repeatEnd < 1) {
      throw new RangeError(`Invalid repeat count in measure ${measure.number}`);
    }

    const start = explicitStart ?? impliedStart;
    const firstEnding = byMeasure[index];
    if (!firstEnding) {
      repeats.push({ start, end: index + 1, times: measure.repeatEnd, afterJump });
      impliedStart = index + 1;
      explicitStart = undefined;
      continue;
    }
    if (firstEnding.start < start || firstEnding.end !== index + 1) {
      navigationError(measure, "Backward repeat must close its ending");
    }
    let end = firstEnding.end;
    const alternatives = [firstEnding];
    const passes = new Set(firstEnding.passes);
    while (endings.has(end) && !measures[end].repeatStart) {
      const next = endings.get(end)!;
      for (let i = next.start; i < next.end; i++) {
        if (measures[i].repeatStart || (measures[i].repeatEnd !== undefined && i !== next.end - 1)) {
          navigationError(measures[i], "Conflicting repeat inside an alternative ending");
        }
        if (measures[i].repeatAfterJump !== undefined ||
            (measures[i].repeatEnd !== undefined && measures[i].repeatEnd !== 2)) {
          navigationError(measures[i], "Unsupported repeat condition inside an alternative ending");
        }
      }
      for (const pass of next.passes) {
        if (passes.has(pass)) navigationError(measures[next.start], `Ending pass ${pass} is ambiguous`);
        passes.add(pass);
      }
      alternatives.push(next);
      end = next.end;
    }
    const times = passes.size;
    if (times < 2 || [...passes].some((pass) => pass > times) ||
        (measure.repeatEnd !== 2 && measure.repeatEnd !== times)) {
      navigationError(measure, "Alternative endings must cover all repeat passes");
    }
    for (const ending of alternatives) {
      const backward = measures[ending.end - 1].repeatEnd !== undefined;
      if (!backward && [...ending.passes].some((pass) => pass < times)) {
        navigationError(measures[ending.end - 1], "Nonfinal ending requires a backward repeat");
      }
    }
    repeats.push({ start, end, times, afterJump, endingStart: firstEnding.start });
    impliedStart = end;
    explicitStart = undefined;
    index = end - 1;
  }
  if (explicitStart !== undefined) navigationError(measures[explicitStart], "Unclosed repeat");
  return repeats;
}

/** Full span of each repeat, including alternatives, also used to validate written slices. */
export function writtenRepeats(measures: readonly MeasureIR[]) {
  return repeatRegions(measures, writtenEndings(measures));
}

type Jump = Exclude<ScoreNavigation, { kind: "segno" | "coda" }>;

function isJump(mark: ScoreNavigation): mark is Jump {
  return mark.kind !== "segno" && mark.kind !== "coda";
}

function navigationTargets(measures: readonly MeasureIR[]) {
  const targets = new Map<string, number>();
  for (const [index, measure] of measures.entries()) {
    const marks = measure.navigation ?? [];
    for (const mark of marks) {
      if (isJump(mark)) {
        if (mark.passes && !validPasses(mark.passes)) navigationError(measure, "Invalid navigation passes");
        continue;
      }
      const key = `${mark.kind}:${mark.label}`;
      if (!mark.label.trim() || targets.has(key)) navigationError(measure, `Invalid or ambiguous ${mark.kind} target ${mark.label}`);
      targets.set(key, index);
    }
  }

  for (const [index, measure] of measures.entries()) {
    for (const mark of measure.navigation ?? []) {
      if (mark.kind !== "dalsegno" && mark.kind !== "tocoda") continue;
      const target = targets.get(targetKey(mark));
      if (target === undefined) navigationError(measure, `Missing ${mark.kind} target ${mark.label}`);
      if (mark.kind === "dalsegno" ? target > index : target <= index) {
        navigationError(measure, `Invalid direction for ${mark.kind} target ${mark.label}`);
      }
    }
  }
  return targets;
}

function targetKey(mark: Extract<ScoreNavigation, { kind: "dalsegno" | "tocoda" }>): string {
  return `${mark.kind === "dalsegno" ? "segno" : "coda"}:${mark.label}`;
}

/** A movement slice may not cut repeat alternatives or detach a jump from its destination. */
export function assertNavigationSlice(measures: readonly MeasureIR[], start: number, end: number, id: string): void {
  const endings = writtenEndings(measures);
  for (const region of [...repeatRegions(measures, endings), ...endings.values()]) {
    if (start < region.end && region.start < end && (start > region.start || end < region.end)) {
      throw new Error(`Measure range for ${id} cuts through a repeat in measure ${measures[region.start].number}`);
    }
  }
  if ((start === 0 && end === measures.length) || !measures.some(({ navigation }) => navigation?.length)) return;
  const targets = navigationTargets(measures);
  const inside = (index: number) => start <= index && index < end;
  for (const [index, measure] of measures.entries()) {
    for (const mark of measure.navigation ?? []) {
      if (mark.kind === "segno" || mark.kind === "coda" || mark.kind === "fine") continue;
      const target = mark.kind === "dacapo" ? 0 : targets.get(targetKey(mark))!;
      if (inside(index) !== inside(target)) navigationError(measure, `Measure range for ${id} cuts through a ${mark.kind} jump`);
    }
  }
}

export function hasScoreNavigation(measures: readonly MeasureIR[]): boolean {
  return measures.some(({ repeatStart, repeatEnd, repeatAfterJump, endings, navigation }) =>
    repeatStart || repeatEnd !== undefined || repeatAfterJump !== undefined || endings?.length || navigation?.length);
}

function activeJump(mark: Jump, pass: number, occurrence: number, afterJump: boolean): boolean {
  if (mark.passes) return mark.passes.includes(pass);
  if (mark.kind === "fine") return afterJump;
  if (mark.kind === "tocoda") return occurrence === 2;
  return occurrence === 1;
}

/** Resolve written control marks into ordered visits before expanding any individual notes. */
export function planScoreVisits(measures: readonly MeasureIR[]): ScoreVisit[] {
  if (!hasScoreNavigation(measures)) {
    return measures.map(({ startTick }, measureIndex) => ({ measureIndex, pass: 1, startTick, restoreState: false }));
  }

  const endings = writtenEndings(measures);
  const repeats = repeatRegions(measures, endings);
  const targets = navigationTargets(measures);
  const endingAt: (Ending | undefined)[] = [];
  const repeatAt: (Repeat | undefined)[] = [];
  for (const repeat of repeats) {
    for (let i = repeat.start; i < repeat.end; i++) repeatAt[i] = repeat;
  }
  const hasReturn = measures.some(({ navigation }) => navigation?.some(({ kind }) => kind === "dacapo" || kind === "dalsegno"));
  for (const ending of endings.values()) {
    const repeat = repeatAt[ending.start];
    if (repeat !== repeatAt[ending.end - 1] ||
        (repeat && (repeat.endingStart === undefined || ending.start < repeat.endingStart))) {
      navigationError(measures[ending.start], "Ending overlaps a repeat without belonging to its alternatives");
    }
    if (!repeat && !hasReturn) navigationError(measures[ending.start], "Ending has no repeat or return jump");
    for (let i = ending.start; i < ending.end; i++) endingAt[i] = ending;
  }

  const occurrences = new Array<number>(measures.length).fill(0);
  const visits: ScoreVisit[] = [];
  let tick = 0;
  let events = 0;
  let index = 0;
  let formPass = 1;
  let restoreState = false;
  let activeRepeat: Repeat | undefined;
  let repeatPass = 1;
  while (index < measures.length) {
    const measure = measures[index];
    const repeat = repeatAt[index];
    if (repeat !== activeRepeat) {
      activeRepeat = repeat;
      repeatPass = formPass > 1 && repeat && !repeat.afterJump ? repeat.times : 1;
    }
    const pass = repeat ? repeatPass : formPass;
    const ending = endingAt[index];
    if (ending && !ending.passes.has(pass)) {
      index = ending.end;
      continue;
    }
    if (!Number.isSafeInteger(measure.durationTicks) || measure.durationTicks < 0) {
      throw new RangeError(`Invalid duration for repeat expansion in measure ${measure.number}`);
    }
    const occurrence = ++occurrences[index];
    visits.push({ measureIndex: index, pass: occurrence, startTick: tick, restoreState });
    restoreState = false;
    tick += measure.durationTicks;
    events += measure.events.length;
    const exceeded = visits.length > maxExpandedMeasures ? `${maxExpandedMeasures} measures` :
      events > maxExpandedEvents ? `${maxExpandedEvents} events` :
      !Number.isSafeInteger(tick) ? `${Number.MAX_SAFE_INTEGER} ticks` : undefined;
    if (exceeded) throw new RangeError(`Repeat expansion exceeds ${exceeded} in measure ${measure.number}`);

    const jumps = (measure.navigation ?? []).filter(isJump).filter((mark) => activeJump(mark, repeat ? pass : occurrence, occurrence, formPass > 1));
    const repeatBack = repeat && measure.repeatEnd !== undefined && repeatPass < repeat.times;
    if (jumps.length > 1 || (jumps.length && repeatBack)) navigationError(measure, "Conflicting playback jumps");
    const jump = jumps[0];
    if (jump?.kind === "fine") break;
    if (jump) {
      if (jump.kind !== "tocoda") formPass++;
      index = jump.kind === "dacapo" ? 0 : targets.get(targetKey(jump))!;
      activeRepeat = undefined;
      restoreState = true;
    } else if (repeatBack) {
      index = repeat.start;
      repeatPass++;
      restoreState = true;
    } else {
      index++;
    }
  }
  if (visits.length === 0) navigationError(measures[0], "Navigation never visits a written measure");
  return visits;
}
