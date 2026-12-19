import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createPlayer, getPerformance, type CompactMovementAsset, type PerformanceEvent, type Playback } from "../src/asset-player.js";
import { createBrowserLibrary } from "../src/browser-player.js";
import { createCompactLibrary } from "../src/compact-library.js";
import { encodeScoreIRBase64 } from "../src/compact-score.js";
import { signature, stop } from "../src/default-player.js";

class FakeOscillator extends EventTarget {
  type = "sine";
  readonly frequency = { value: 0 };
  onset = 0;
  readonly stops: number[] = [];

  connect(): void {}
  disconnect(): void {}
  setPeriodicWave(): void { this.type = "custom"; }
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
    createPeriodicWave() { return {}; },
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
  const player = createBrowserLibrary(() => assert.fail("The signature should not look up a movement"));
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
  const player = createBrowserLibrary((workId, movementId) => {
    assert.equal(workId, "example");
    assert.equal(movementId, undefined);
    return { id: "example-first", load: () => new Promise(() => {}) };
  });
  const movement = assert.rejects(player.play("example"), { name: "AbortError" });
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

const compactMovement: CompactMovementAsset = {
  id: "example-first", workId: "example", movementId: "first",
  metadata: {
    title: "First",
    score: { edition: "Test", source: "fixture", license: "Public Domain", changes: "Encoded" },
    referenceMidi: { edition: "Test", typesetter: "Test", source: "fixture" },
  },
  score: encodeScoreIRBase64({
    partId: "P1", ticksPerQuarter: 1, tempoChanges: [],
    measures: [{ number: "1", startTick: 0, durationTicks: 1, events: [{
      kind: "note", voice: "1", staff: 1, offsetTicks: 0, durationTicks: 1,
      pitch: { step: "C", octave: 4, alter: 0 }, tieStart: false, tieStop: false, notations: [],
    }] }],
  }),
};

test("an asset player accepts direct assets and validates the IDs returned by its loader", async () => {
  const requests: string[] = [];
  const player = createPlayer({ loadAsset: (id) => {
    requests.push(id);
    return compactMovement;
  } });
  const direct = await player.getPerformance(compactMovement);
  assert.equal(direct.durationSeconds, 0.5);
  assert.deepEqual(direct.notes, [{ midiPitch: 60, startSeconds: 0, endSeconds: 0.5, scoreVoice: "1", voiceId: null }]);
  assert.deepEqual(requests, []);
  assert.deepEqual(await player.getPerformance(compactMovement.id), direct);
  await assert.rejects(player.getVoices("wrong-id"), /Unexpected playback asset for wrong-id/);
  assert.deepEqual(requests, [compactMovement.id, "wrong-id"]);
});

test("voice instruments accept names and IDs and only the selected voice during a solo", async (t) => {
  const { resumeAudio, oscillatorStarts } = fakeBrowserAudio(t);
  const asset = { ...compactMovement, voices: [{ name: "Soprano", ids: ["1"] }, { name: "Bass", ids: ["2"] }] };
  const player = createPlayer({ loadAsset: () => asset });
  resumeAudio();
  for (const label of ["Soprano", "soprano"]) {
    const handle = await player.play(asset, { voice: "Soprano", voiceInstruments: { [label]: "organ" } });
    handle.stop();
  }
  assert.deepEqual(oscillatorStarts.map(({ type }) => type), ["custom", "custom"]);
  await assert.rejects(player.play(asset, { voiceInstruments: { Tenor: "flute" } }), /Unknown voice/);
  await assert.rejects(player.play(asset, { voice: "Soprano", voiceInstruments: { Bass: "cello" } }), /Unknown voice/);
  await assert.rejects(player.play(asset, { voiceInstruments: { Soprano: "invalid" as never } }), /Unknown instrument/);
});

test("ornament playback, loader and library queries share one timeline and preserve the plain default", async (t) => {
  const { context, resumeAudio } = fakeBrowserAudio(t);
  const note = {
    kind: "note", voice: "1", staff: 1, offsetTicks: 0, tieStart: false, tieStop: false,
  } as const;
  const asset: CompactMovementAsset = {
    ...compactMovement,
    voices: [{ name: "Soprano", ids: ["1"] }],
    score: encodeScoreIRBase64({
      partId: "P1", ticksPerQuarter: 480, tempoChanges: [],
      measures: [{ number: "1", startTick: 0, durationTicks: 480, events: [
        { ...note, durationTicks: 0, pitch: { step: "D", octave: 4, alter: 0 }, grace: { attributes: {} }, notations: [] },
        { ...note, durationTicks: 480, pitch: { step: "C", octave: 4, alter: 0 }, notations: [] },
      ] }],
    }),
  };
  const player = createPlayer({ loadAsset: () => asset });
  const library = createCompactLibrary([{
    workId: asset.workId, defaultMovementId: asset.movementId,
    movements: [{ id: asset.id, movementId: asset.movementId, load: async () => asset }],
  }]);
  const plain = await getPerformance(asset);
  assert.deepEqual(plain.notes.map(({ midiPitch }) => midiPitch), [60]);
  const ornaments = { ornaments: true };
  const expanded = await getPerformance(asset, ornaments);
  assert.equal(expanded.durationSeconds, plain.durationSeconds);
  assert.deepEqual(expanded.notes.map(({ midiPitch, voiceId }) => [midiPitch, voiceId]), [[62, "soprano"], [60, "soprano"]]);
  assert.deepEqual(await player.getPerformance(asset.id, ornaments), expanded);
  assert.deepEqual(await library.getPerformance(asset.workId, { movement: asset.movementId, ...ornaments }), expanded);
  assert.deepEqual(await library.getPerformance(asset.workId, { ornaments: false }), plain);

  const scheduled: PerformanceEvent[] = [];
  resumeAudio();
  const handle = await player.play(asset.id, {
    ...ornaments, voice: "Soprano",
    onNote({ audioStartTime, audioEndTime, ...event }) {
      scheduled.push(event);
    },
  });
  try {
    for (let ms = 25; ms <= 500; ms += 25) {
      context.currentTime = ms / 1_000;
      t.mock.timers.tick(25);
    }
    assert.deepEqual(scheduled, expanded.notes);
  } finally {
    handle.stop();
  }
  const invalid = { ornaments: "false" as unknown as boolean };
  await assert.rejects(player.play(asset, invalid), TypeError);
  await assert.rejects(library.getPerformance(asset.workId, invalid), TypeError);
  assert.deepEqual(await getPerformance(asset), plain);
});

test("signature cancels an in-progress asset lookup and ignores its late arrival", async (t) => {
  const { context, oscillatorStarts, resumeAudio, contexts } = fakeBrowserAudio(t);
  let signal: AbortSignal | undefined;
  let finishLoad!: (asset: CompactMovementAsset) => void;
  const lookup = new Promise<CompactMovementAsset>((resolve) => { finishLoad = resolve; });
  const player = createPlayer({ loadAsset: (id, options) => {
    assert.equal(id, compactMovement.id);
    signal = options.signal;
    return lookup;
  } });

  const canceled = assert.rejects(player.play(compactMovement.id), { name: "AbortError" });
  assert.equal(context.resumes, 1, "Resume must be requested before loading the asset");
  await Promise.resolve();
  assert.ok(signal);
  const signature = player.signature();
  assert.equal(signal.aborted, true);
  finishLoad(compactMovement);
  resumeAudio();
  await canceled;
  const handle = await signature;
  try {
    t.mock.timers.tick(25);
    assert.equal(contexts(), 1);
    assert.deepEqual(oscillatorStarts.map(({ frequency }) => Math.round(69 + 12 * Math.log2(frequency.value / 440))), [70]);
  } finally {
    handle.stop();
  }
});

test("a second stop cancels playback started in the loader's abort listener", async (t) => {
  const { oscillatorStarts, resumeAudio } = fakeBrowserAudio(t);
  let replacement: Promise<Playback> | undefined;
  const player = createPlayer({ loadAsset: (_id, { signal }) => {
    signal.addEventListener("abort", () => { replacement = player.signature(); }, { once: true });
    return new Promise(() => {});
  } });

  const first = assert.rejects(player.play(compactMovement.id), { name: "AbortError" });
  await Promise.resolve();
  player.stop();
  assert.ok(replacement, "The listener should start the replacement synchronously");
  const second = assert.rejects(replacement.then((handle) => handle.stop()), { name: "AbortError" });
  player.stop();
  resumeAudio();

  await Promise.all([first, second]);
  t.mock.timers.tick(25);
  assert.equal(oscillatorStarts.length, 0);
});

test("playback started in the abort listener supersedes the start that dispatched it", async (t) => {
  const { oscillatorStarts, resumeAudio } = fakeBrowserAudio(t);
  let replacement: Promise<Playback> | undefined;
  const player = createPlayer({ loadAsset: (_id, { signal }) => {
    signal.addEventListener("abort", () => { replacement = player.signature(); }, { once: true });
    return new Promise(() => {});
  } });

  const first = assert.rejects(player.play(compactMovement.id), { name: "AbortError" });
  await Promise.resolve();
  const superseded = assert.rejects(player.play(compactMovement).then((handle) => handle.stop()), { name: "AbortError" });
  assert.ok(replacement);
  resumeAudio();

  const handle = await replacement;
  try {
    await Promise.all([first, superseded]);
    assert.deepEqual(oscillatorStarts.map(({ frequency }) => Math.round(69 + 12 * Math.log2(frequency.value / 440))), [70]);
  } finally {
    handle.stop();
  }
});

test("the root and library cancel and stop playback on the same session", async (t) => {
  const { context, contexts, oscillatorStarts, resumeAudio } = fakeBrowserAudio(t);
  const library = createCompactLibrary([{
    workId: "bwv846",
    defaultMovementId: "prelude",
    movements: [{ id: "bwv846-prelude", movementId: "prelude", load: () => new Promise(() => {}) }],
  }]);

  const loading = assert.rejects(library.play("bwv846"), { name: "AbortError" });
  await Promise.resolve();
  const motif = signature();
  await loading;
  resumeAudio();
  await motif;
  assert.equal(contexts(), 1, "Root and library must use the same audio context");
  assert.equal(oscillatorStarts.length, 1);
  library.stop();
  assert.equal(oscillatorStarts[0].stops.length, 2, "The library must stop a motif started at the root");

  const next = assert.rejects(library.play("bwv846"), { name: "AbortError" });
  await Promise.resolve();
  stop();
  await next;
  context.currentTime = 1;
  t.mock.timers.tick(1000);
  assert.equal(oscillatorStarts.length, 1);
});
