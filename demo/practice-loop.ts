import type { Performance } from "../src/performance.js";

export interface LoopPoints {
  readonly a?: number;
  readonly b?: number;
  readonly enabled: boolean;
}

interface LoopRange {
  readonly a: number;
  readonly b: number;
}

export function containsPosition({ a, b }: LoopRange, position: number): boolean {
  return position >= a && position < b;
}

export function clipPerformanceAt(performance: Performance, endSeconds: number): Performance {
  if (endSeconds === performance.durationSeconds) return performance;
  const notes = [];
  for (const note of performance.notes) {
    if (note.startSeconds >= endSeconds) break;
    notes.push(note.endSeconds > endSeconds ? { ...note, endSeconds } : note);
  }
  return { durationSeconds: endSeconds, notes };
}

export function createPracticeLoop() {
  let points: LoopPoints = { enabled: false };

  function range(): LoopRange | undefined {
    const { a, b, enabled } = points;
    return enabled && a !== undefined && b !== undefined ? { a, b } : undefined;
  }

  function mark(boundary: "a" | "b", position: number, duration: number): boolean {
    if (!Number.isFinite(position) || position < 0 || position > duration || points[boundary] === position) return false;
    if (boundary === "a") {
      if (position === duration) return false;
      points = points.b !== undefined && position >= points.b ? { a: position, enabled: false } : { ...points, a: position };
    } else {
      if (points.a === undefined || position <= points.a) return false;
      points = { ...points, b: position };
    }
    return true;
  }

  function toggle(): boolean {
    if (points.b === undefined) return false;
    points = { ...points, enabled: !points.enabled };
    return true;
  }

  function positionForPlayback(position: number): number {
    const active = range();
    return active && !containsPosition(active, position) ? active.a : position;
  }

  return {
    get points() { return points; },
    get range() { return range(); },
    mark,
    toggle,
    reset: () => { points = { enabled: false }; },
    disable: () => { if (points.enabled) points = { ...points, enabled: false }; },
    positionForPlayback,
    prepare(performance: Performance, position: number) {
      const active = range();
      return active && {
        performance: clipPerformanceAt(performance, active.b),
        position: positionForPlayback(position),
        repeatAt: active.a,
      };
    },
  };
}
