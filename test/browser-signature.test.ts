import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createBrowserPlayer } from "../src/browser-player.js";

class FakeOscillator extends EventTarget {
  type = "sine";
  readonly frequency = { value: 0 };
  onset = 0;
  readonly stops: number[] = [];

  connect(): void {}
  disconnect(): void {}
  start(time: number): void { this.onset = time; }
  stop(time: number): void { this.stops.push(time); }
}

function fakeBrowserAudio(t: TestContext) {
  let resumeAudio!: () => void;
  const resumed = new Promise<void>((resolve) => { resumeAudio = resolve; });
  const oscillatorStarts: FakeOscillator[] = [];
  let contextCount = 0;
  const context = {
    currentTime: 0,
    destination: {},
    resumes: 0,
    resume() {
      this.resumes++;
      return resumed;
    },
    createOscillator() {
      const oscillator = new FakeOscillator();
      oscillatorStarts.push(oscillator);
      return oscillator;
    },
    createGain() {
      return { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, disconnect() {} };
    },
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, "AudioContext");
  Object.defineProperty(globalThis, "AudioContext", {
    configurable: true,
    value: function AudioContext() {
      contextCount++;
      return context;
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "AudioContext", original);
    else Reflect.deleteProperty(globalThis, "AudioContext");
  });
  t.mock.timers.enable({ apis: ["setInterval"] });
  return { context, oscillatorStarts, resumeAudio, contexts: () => contextCount };
}

test("signature schedules B-flat, A, C, B-natural in order and can be stopped without loading a movement", async (t) => {
  const { context, oscillatorStarts, resumeAudio } = fakeBrowserAudio(t);
  const player = createBrowserPlayer(() => assert.fail("The signature should not look up a movement"));
  const started = player.signature();
  assert.equal(context.resumes, 1, "Audio should resume within the user gesture");
  assert.equal(oscillatorStarts.length, 0, "Scheduling should wait for audio to resume");
  resumeAudio();
  const playback = await started;
  try {
    for (let ms = 25; ms <= 1_000 && oscillatorStarts.length < 4; ms += 25) {
      context.currentTime = ms / 1_000;
      t.mock.timers.tick(25);
    }
    assert.deepEqual(oscillatorStarts.map(({ frequency }) => Math.round(69 + 12 * Math.log2(frequency.value / 440))),
      [70, 69, 72, 71]);
    assert.ok(oscillatorStarts.every(({ type }) => type === "triangle"));
    for (const [i, oscillator] of oscillatorStarts.entries()) {
      const release = oscillator.stops[0];
      assert.ok(release > oscillator.onset);
      if (i > 0) assert.ok(oscillatorStarts[i - 1].stops[0] <= oscillator.onset);
    }

    const position = playback.position();
    const last = oscillatorStarts.at(-1)!;
    player.stop();
    assert.equal(last.stops.length, 2);
    assert.ok(last.stops[1] < last.stops[0], "Stopping should cancel the scheduled final note");
    context.currentTime += 0.5;
    t.mock.timers.tick(500);
    assert.equal(playback.position(), position);
    assert.equal(oscillatorStarts.length, 4);
  } finally {
    playback.stop();
  }
});

test("signature replaces a pending movement and stop cancels a signature waiting for the audio context", async (t) => {
  const { context, oscillatorStarts, resumeAudio, contexts } = fakeBrowserAudio(t);
  const player = createBrowserPlayer((id) => {
    assert.equal(id, "bwv846-prelude");
    return () => new Promise(() => {});
  });
  const movement = assert.rejects(player.play("bwv846"), { name: "AbortError" });
  await Promise.resolve();
  const motif = assert.rejects(player.signature(), { name: "AbortError" });
  await movement;
  player.stop();
  resumeAudio();
  await motif;

  assert.equal(contexts(), 1, "Both entry points should share the audio context");
  assert.equal(context.resumes, 2);
  assert.equal(oscillatorStarts.length, 0);
});
