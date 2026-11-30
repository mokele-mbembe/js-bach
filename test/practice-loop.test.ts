import assert from "node:assert/strict";
import { test } from "node:test";
import { clipPerformanceAt, containsPosition, createPracticeLoop } from "../demo/practice-loop.js";
import type { Performance } from "../src/performance.js";

test("practice loop requires two ordered points on the movement timeline", () => {
  const loop = createPracticeLoop();
  const duration = 16;
  assert.equal(loop.toggle(), false);
  assert.equal(loop.mark("b", 8, duration), false);
  for (const invalid of [NaN, Infinity, -1, duration, duration + 1]) {
    assert.equal(loop.mark("a", invalid, duration), false);
  }
  assert.equal(loop.mark("a", 0, duration), true);
  assert.equal(loop.points.a, 0);
  assert.equal(loop.toggle(), false);
  assert.equal(loop.mark("a", 5, duration), true);
  for (const invalid of [NaN, Infinity, 4, 5, duration + 1]) {
    assert.equal(loop.mark("b", invalid, duration), false);
  }
  assert.equal(loop.points.b, undefined);
  assert.equal(loop.mark("b", duration, duration), true);
  assert.equal(loop.range, undefined);
  assert.equal(loop.toggle(), true);
  assert.deepEqual(loop.range, { a: 5, b: duration });
  assert.equal(loop.toggle(), true);
  assert.equal(loop.range, undefined);
  assert.deepEqual([loop.points.a, loop.points.b], [5, duration]);
});

test("practice loop keeps its points when disabled and clears stale bounds", () => {
  const loop = createPracticeLoop();
  loop.mark("a", 5, 16);
  loop.mark("b", 9, 16);
  assert.equal(loop.toggle(), true);
  assert.ok(loop.range);
  assert.ok(!containsPosition(loop.range, 4.99));
  assert.ok(containsPosition(loop.range, 5));
  assert.ok(containsPosition(loop.range, 8.99));
  assert.ok(!containsPosition(loop.range, 9));

  loop.disable();
  assert.equal(loop.range, undefined);
  assert.deepEqual([loop.points.a, loop.points.b, loop.points.enabled], [5, 9, false]);
  assert.equal(loop.toggle(), true);
  assert.equal(loop.mark("a", 7, 16), true);
  assert.deepEqual(loop.range, { a: 7, b: 9 });
  assert.equal(loop.mark("a", 9, 16), true);
  assert.deepEqual([loop.points.a, loop.points.b, loop.points.enabled], [9, undefined, false]);
  assert.equal(loop.range, undefined);

  loop.mark("b", 12, 16);
  assert.equal(loop.toggle(), true);
  loop.reset();
  assert.deepEqual([loop.points.a, loop.points.b, loop.points.enabled], [undefined, undefined, false]);
  assert.equal(loop.range, undefined);
});

test("clipping a loop at B keeps tied carry-in on the full movement timeline", () => {
  const a = 127.5625;
  const b = 127.625;
  // BWV 848's tied Alto C-sharp crosses score voice numbers after its initial attack.
  const tie = { midiPitch: 61, voice: "2", voiceId: "alto", startSeconds: 127.1875, endSeconds: 127.65625 };
  const before = { midiPitch: 68, voice: "1", voiceId: "soprano", startSeconds: 126, endSeconds: a };
  const inside = { midiPitch: 61, voice: "6", voiceId: "bass", startSeconds: a, endSeconds: 127.75 };
  const atEnd = { midiPitch: 63, voice: "2", voiceId: "alto", startSeconds: b, endSeconds: 127.75 };
  const afterEnd = { ...inside, startSeconds: 127.75, endSeconds: 128 };
  const performance: Performance = { durationSeconds: 128, notes: [before, tie, inside, atEnd, afterEnd] };
  const original = structuredClone(performance);

  const clipped = clipPerformanceAt(performance, b);
  assert.deepEqual(clipped, {
    durationSeconds: b,
    notes: [before, { ...tie, endSeconds: b }, { ...inside, endSeconds: b }],
  });

  const loop = createPracticeLoop();
  loop.mark("a", a, performance.durationSeconds);
  loop.mark("b", b, performance.durationSeconds);
  assert.equal(loop.prepare(performance, 0), undefined);
  loop.toggle();
  assert.deepEqual(loop.prepare(performance, 0), { performance: clipped, position: a, repeatAt: a });
  assert.deepEqual(loop.prepare(performance, b), { performance: clipped, position: a, repeatAt: a });
  const midpoint = (a + b) / 2;
  assert.deepEqual(loop.prepare(performance, midpoint), { performance: clipped, position: midpoint, repeatAt: a });
  assert.deepEqual(performance, original);
});
