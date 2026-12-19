import assert from "node:assert/strict";
import test from "node:test";
import { playPerformance, type PlayOptions, type ScheduledNote } from "../src/oscillator-player.js";

class FakeGain {
  output?: FakeGain | FakeStereoPanner | FakeCompressor;
  readonly targets: [value: number, time: number][] = [];
  readonly automation: { kind: "set" | "linear" | "exponential"; value: number; time: number }[] = [];
  readonly gain = {
    value: 1,
    setValueAtTime: (value: number, time: number) => this.automation.push({ kind: "set", value, time }),
    linearRampToValueAtTime: (value: number, time: number) => this.automation.push({ kind: "linear", value, time }),
    exponentialRampToValueAtTime: (value: number, time: number) => this.automation.push({ kind: "exponential", value, time }),
    setTargetAtTime: (value: number, time: number) => this.targets.push([value, time]),
  };

  connect(output: FakeGain | FakeStereoPanner | FakeCompressor): void { this.output = output; }
  disconnect(): void { this.output = undefined; }
}

class FakeCompressor {
  output?: FakeGain;
  readonly threshold = { value: -24 };
  readonly knee = { value: 30 };
  readonly ratio = { value: 12 };
  readonly attack = { value: 0.003 };
  readonly release = { value: 0.25 };

  connect(output: FakeGain): void { this.output = output; }
  disconnect(): void { this.output = undefined; }
}

class FakeStereoPanner {
  output?: FakeGain;
  readonly targets: [value: number, time: number][] = [];
  readonly pan = {
    value: 0,
    setTargetAtTime: (value: number, time: number) => this.targets.push([value, time]),
  };

  connect(output: FakeGain): void { this.output = output; }
  disconnect(): void { this.output = undefined; }
}

class FakeBiquadFilter {
  output?: FakeGain;
  type = "lowpass";
  readonly Q = { value: 1 };
  readonly cutoffs: { kind: "set" | "exponential"; value: number; time: number }[] = [];
  readonly frequency = {
    setValueAtTime: (value: number, time: number) => this.cutoffs.push({ kind: "set", value, time }),
    exponentialRampToValueAtTime: (value: number, time: number) => this.cutoffs.push({ kind: "exponential", value, time }),
  };

  connect(output: FakeGain): void { this.output = output; }
  disconnect(): void { this.output = undefined; }
}

interface FakePeriodicWave {
  real: Float32Array;
  imag: Float32Array;
}

class FakeOscillator extends EventTarget {
  output?: FakeGain | FakeBiquadFilter;
  onset?: number;
  type = "sine";
  wave?: FakePeriodicWave;
  readonly stops: number[] = [];
  readonly frequency = { value: 0 };

  connect(output: FakeGain | FakeBiquadFilter): void { this.output = output; }
  disconnect(): void { this.output = undefined; }
  setPeriodicWave(wave: FakePeriodicWave): void {
    this.wave = wave;
    this.type = "custom";
  }
  start(time: number): void { this.onset = time; }
  stop(time: number): void { this.stops.push(time); }
}

function fakeAudio({ stereo = false, lowpass = false, compression = false } = {}) {
  const oscillators: FakeOscillator[] = [];
  const gains: FakeGain[] = [];
  const panners: FakeStereoPanner[] = [];
  const filters: FakeBiquadFilter[] = [];
  const compressors: FakeCompressor[] = [];
  const waves: FakePeriodicWave[] = [];
  const context = {
    currentTime: 0,
    sampleRate: 48_000,
    destination: new FakeGain(),
    createGain() {
      const node = new FakeGain();
      gains.push(node);
      return node;
    },
    createOscillator() {
      const oscillator = new FakeOscillator();
      oscillators.push(oscillator);
      return oscillator;
    },
    createPeriodicWave(real: Float32Array, imag: Float32Array) {
      const wave = { real, imag };
      waves.push(wave);
      return wave;
    },
    ...(stereo && {
      createStereoPanner() {
        const node = new FakeStereoPanner();
        panners.push(node);
        return node;
      },
    }),
    ...(lowpass && {
      createBiquadFilter() {
        const filter = new FakeBiquadFilter();
        filters.push(filter);
        return filter;
      },
    }),
    ...(compression && {
      createDynamicsCompressor() {
        const compressor = new FakeCompressor();
        compressors.push(compressor);
        return compressor;
      },
    }),
  };
  return { context, audio: context as unknown as AudioContext, oscillators, gains, panners, filters, waves, compressors };
}

test("mutes sustaining and scheduled notes through their shared voice gain", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { context, audio, oscillators } = fakeAudio();
  const voiceIds = ["Alto", "Soprano"];
  const playback = playPerformance(audio, {
    durationSeconds: 1,
    notes: [
      { startSeconds: 0, endSeconds: 0.8, midiPitch: 60, voice: "1", voiceId: "Alto" },
      { startSeconds: 0, endSeconds: 0.8, midiPitch: 60, voice: "1", voiceId: "Soprano" },
      { startSeconds: 0.08, endSeconds: 0.8, midiPitch: 64, voice: "5", voiceId: "Alto" },
      { startSeconds: 0.3, endSeconds: 0.8, midiPitch: 65, voice: "1", voiceId: "Alto" },
    ],
  }, () => assert.fail("The mixer should preserve the original end time"), voiceIds);
  assert.equal(oscillators.length, 3);
  const [sustaining, otherVoice, scheduled] = oscillators;
  const alto = sustaining.output?.output;
  const soprano = otherVoice.output?.output;
  assert.ok(alto instanceof FakeGain && soprano instanceof FakeGain);
  assert.notEqual(alto, soprano);
  assert.equal(alto, scheduled.output?.output);
  assert.equal(alto.output, soprano.output);
  assert.throws(() => playback.setVoiceMuted("Tenor", true), RangeError);

  context.currentTime = 0.1;
  assert.ok(sustaining.onset! < context.currentTime);
  assert.ok(scheduled.onset! > context.currentTime);
  const positionBeforeMute = playback.position();
  playback.setVoiceMuted("Alto", true);
  playback.setVoiceMuted("Alto", true);
  assert.equal(playback.position(), positionBeforeMute);
  assert.deepEqual(alto.targets, [[0, 0.1]]);
  assert.deepEqual(soprano.targets, []);

  context.currentTime = 0.25;
  t.mock.timers.tick(25);
  assert.equal(oscillators.length, 4);
  assert.equal(oscillators[3].output?.output, alto);
  context.currentTime = 0.4;
  playback.setVoiceMuted("Alto", false);
  assert.deepEqual(alto.targets, [[0, 0.1], [1, 0.4]]);
  assert.equal(playback.position(), 0.4 - 0.05);
  assert.deepEqual(oscillators.map(({ onset }) => onset), [0.05, 0.05, 0.13, 0.35]);

  playback.stop();
  for (const oscillator of oscillators) oscillator.dispatchEvent(new Event("ended"));
  assert.equal(alto.output, undefined);
  assert.equal(soprano.output, undefined);
});

test("reports the scheduled audio clock for all buses, including an initially muted voice", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { audio, context, oscillators } = fakeAudio();
  context.currentTime = 10;
  const scheduled: ScheduledNote[] = [];
  const playback = playPerformance(audio, {
    durationSeconds: 1,
    notes: [
      { startSeconds: 0, endSeconds: 0.5, midiPitch: 60, voice: "4", voiceId: "alto", partId: "P1", staff: 3 },
      { startSeconds: 0.13, endSeconds: 0.4, midiPitch: 64, voice: "2" },
      { startSeconds: 0.6, endSeconds: 0.8, midiPitch: 67, voice: "1", voiceId: "alto" },
    ],
  }, () => assert.fail("Stopped playback must not naturally end"), ["alto"], {
    muted: ["alto"],
    onNote: (note) => scheduled.push(note),
  });
  assert.equal(scheduled.length, 0);
  context.currentTime = 10.025;
  t.mock.timers.tick(25);
  assert.equal(scheduled.length, 1);
  assert.deepEqual(scheduled[0], {
    midiPitch: 60, startSeconds: 0, endSeconds: 0.5, scoreVoice: "4", voiceId: "alto", partId: "P1", staff: 3,
    audioStartTime: 10.05, audioEndTime: 10.55,
  });
  const first = oscillators[0];
  assert.equal(first.onset, scheduled[0].audioStartTime);
  assert.deepEqual(first.stops, [scheduled[0].audioEndTime]);
  const alto = first.output?.output;
  assert.ok(alto instanceof FakeGain);
  assert.equal(alto.gain.value, 0);
  assert.deepEqual(alto.targets, []);

  context.currentTime = 10.21;
  t.mock.timers.tick(25);
  assert.deepEqual(scheduled[1], {
    midiPitch: 64, startSeconds: 0.13, endSeconds: 0.4, scoreVoice: "2", voiceId: null,
    audioStartTime: 10.21, audioEndTime: 10.05 + 0.4,
  });
  assert.equal(oscillators[1].onset, scheduled[1].audioStartTime);
  assert.deepEqual(oscillators[1].stops, [scheduled[1].audioEndTime]);
  playback.setVoiceMuted("alto", false);
  assert.deepEqual(alto.targets, [[1, 10.21]]);
  assert.equal(oscillators[0], first);

  playback.stop();
  context.currentTime = 10.65;
  t.mock.timers.tick(75);
  assert.equal(scheduled.length, 2);
  assert.equal(oscillators.length, 2);
});

test("can stop from the first onNote callback without scheduling another note", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { audio, context, oscillators } = fakeAudio();
  const pitches: number[] = [];
  const playback = playPerformance(audio, {
    durationSeconds: 1,
    notes: [
      { startSeconds: 0, endSeconds: 0.5, midiPitch: 60, voice: "4" },
      { startSeconds: 0, endSeconds: 0.5, midiPitch: 64, voice: "2" },
    ],
  }, () => assert.fail("Stopped playback must not naturally end"), [], {
    onNote(note) {
      pitches.push(note.midiPitch);
      playback.stop();
    },
  });
  assert.deepEqual(pitches, []);
  context.currentTime = 0.025;
  t.mock.timers.tick(25);
  assert.deepEqual(pitches, [60]);
  assert.equal(oscillators.length, 1);
  assert.deepEqual(oscillators[0].stops, [0.55, 0.025]);
  context.currentTime = 1.1;
  t.mock.timers.tick(75);
  assert.deepEqual(pitches, [60]);
  assert.equal(oscillators.length, 1);
});

test("clears the interval and stops scheduled oscillators if onNote throws", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const clearInterval = t.mock.method(globalThis, "clearInterval");
  const { audio, context, oscillators, gains } = fakeAudio();
  const error = new Error("callback failed");
  playPerformance(audio, {
    durationSeconds: 1,
    notes: [
      { startSeconds: 0, endSeconds: 0.5, midiPitch: 60, voice: "4" },
      { startSeconds: 0, endSeconds: 0.5, midiPitch: 64, voice: "2" },
    ],
  }, () => assert.fail("Failed playback must not naturally end"), [], {
    onNote() { throw error; },
  });
  context.currentTime = 0.025;
  assert.throws(() => t.mock.timers.tick(25), error);
  assert.equal(clearInterval.mock.callCount(), 1);
  assert.equal(oscillators.length, 1);
  assert.deepEqual(oscillators[0].stops, [0.55, 0.025]);
  oscillators[0].dispatchEvent(new Event("ended"));
  assert.ok(gains.every((gain) => gain.output === undefined));
  context.currentTime = 1.1;
  t.mock.timers.tick(75);
  assert.equal(oscillators.length, 1);
});

test("keeps scheduling while onNote is pending and stops on a rejection", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const clearInterval = t.mock.method(globalThis, "clearInterval");
  const reports: (() => void)[] = [];
  t.mock.method(globalThis, "queueMicrotask", (report: () => void) => { reports.push(report); });
  const { audio, context, oscillators } = fakeAudio();
  const error = new Error("async callback failed");
  let rejectNote!: (reason: unknown) => void;
  const pending = new Promise<void>((_, reject) => { rejectNote = reject; });
  const pitches: number[] = [];
  playPerformance(audio, {
    durationSeconds: 1,
    notes: [
      { startSeconds: 0, endSeconds: 0.5, midiPitch: 60, voice: "4" },
      { startSeconds: 0.08, endSeconds: 0.5, midiPitch: 64, voice: "2" },
      { startSeconds: 0.6, endSeconds: 0.8, midiPitch: 67, voice: "1" },
    ],
  }, () => assert.fail("Failed playback must not naturally end"), [], {
    async onNote(note) {
      pitches.push(note.midiPitch);
      if (note.midiPitch === 60) await pending;
    },
  });
  context.currentTime = 0.025;
  t.mock.timers.tick(25);
  assert.deepEqual(pitches, [60, 64]);
  assert.equal(oscillators.length, 2);
  assert.equal(clearInterval.mock.callCount(), 0);

  context.currentTime = 0.08;
  rejectNote(error);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(clearInterval.mock.callCount(), 1);
  assert.deepEqual(oscillators.map(({ stops }) => stops), [[0.55, 0.08 + 0.012], [0.55, 0.08]]);
  assert.equal(reports.length, 1);
  assert.throws(reports[0], (reported) => reported === error);

  context.currentTime = 0.65;
  t.mock.timers.tick(75);
  assert.deepEqual(pitches, [60, 64]);
  assert.equal(oscillators.length, 2);
});

test("rejects unknown initially muted IDs before creating the audio graph", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const setInterval = t.mock.method(globalThis, "setInterval");
  const { audio, gains, oscillators } = fakeAudio();
  assert.throws(() => playPerformance(audio, { durationSeconds: 0, notes: [] }, () => {}, ["alto"], {
    muted: ["soprano"],
  }), RangeError);
  assert.equal(setInterval.mock.callCount(), 0);
  assert.deepEqual(gains, []);
  assert.deepEqual(oscillators, []);
});

test("routes each voice through its own panner and moves it while the notes keep playing", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { context, audio, gains, panners, oscillators } = fakeAudio({ stereo: true });
  const playback = playPerformance(audio, {
    durationSeconds: 1,
    notes: [
      { startSeconds: 0, endSeconds: 1, midiPitch: 60, voice: "4", voiceId: "alto" },
      { startSeconds: 0, endSeconds: 1, midiPitch: 64, voice: "2", voiceId: "soprano" },
      { startSeconds: 0, endSeconds: 1, midiPitch: 67, voice: "1" },
    ],
  }, () => assert.fail("Stopped playback must not naturally end"), ["alto", "soprano"], {
    muted: ["alto"],
    pan: { alto: -1 },
  });
  const [master, altoGain, sopranoGain] = gains;
  const [altoPan, sopranoPan] = panners;
  assert.equal(panners.length, 2);
  assert.equal(master.output, context.destination);
  assert.equal(altoGain.output, altoPan);
  assert.equal(sopranoGain.output, sopranoPan);
  assert.equal(altoPan.output, master);
  assert.equal(sopranoPan.output, master);
  assert.equal(altoGain.gain.value, 0);
  assert.equal(altoPan.pan.value, -1);
  assert.equal(sopranoPan.pan.value, 0);
  assert.deepEqual(altoPan.targets, []);
  assert.equal(oscillators[0].output?.output, altoGain);
  assert.equal(oscillators[1].output?.output, sopranoGain);
  assert.equal(oscillators[2].output?.output, master);
  const originalOscillators = [...oscillators];

  context.currentTime = 0.25;
  assert.throws(() => playback.setVoicePan("bass", 0), RangeError);
  for (const invalid of [-1.01, 1.01, NaN, -Infinity, Infinity]) {
    assert.throws(() => playback.setVoicePan("alto", invalid), RangeError);
  }
  assert.deepEqual(altoPan.targets, []);
  playback.setVoicePan("alto", 1);
  assert.deepEqual(altoPan.targets, [[1, 0.25]]);
  assert.deepEqual(sopranoPan.targets, []);
  assert.equal(altoGain.gain.value, 0);
  assert.deepEqual(altoGain.targets, []);
  assert.equal(playback.position(), 0.25 - 0.05);
  assert.equal(oscillators.length, originalOscillators.length);
  oscillators.forEach((oscillator, index) => assert.equal(oscillator, originalOscillators[index]));
  assert.deepEqual(oscillators.map(({ stops }) => stops), [[1.05], [1.05], [1.05]]);

  playback.stop();
  for (const oscillator of oscillators) oscillator.dispatchEvent(new Event("ended"));
  assert.ok(gains.every((gain) => gain.output === undefined));
  assert.ok(panners.every((panner) => panner.output === undefined));
});

test("validates pan and keeps voice gain controls when stereo panning is unavailable", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { context, audio, gains, panners } = fakeAudio();
  const playback = playPerformance(audio, {
    durationSeconds: 1, notes: [],
  }, () => assert.fail("Stopped playback must not naturally end"), ["alto"], { pan: { alto: 1 } });
  const [master, gain] = gains;
  assert.equal(gain.output, master);
  assert.deepEqual(panners, []);
  assert.doesNotThrow(() => playback.setVoicePan("alto", -1));
  assert.throws(() => playback.setVoicePan("alto", NaN), RangeError);
  assert.throws(() => playback.setVoicePan("bass", 0), RangeError);

  context.currentTime = 0.2;
  playback.setVoiceMuted("alto", true);
  assert.deepEqual(gain.targets, [[0, 0.2]]);
  playback.stop();
  assert.equal(gain.output, undefined);
  assert.equal(master.output, undefined);
});

test("rejects invalid playback options before creating an audio graph", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const setInterval = t.mock.method(globalThis, "setInterval");
  const { audio, gains, oscillators, panners, waves } = fakeAudio({ stereo: true });
  const performance = { durationSeconds: 2, notes: [] };
  const invalidOptions: unknown[] = [
    { pan: { bass: 0 } },
    { voiceInstruments: { bass: "organ" } },
    ...["unknown", "__proto__", ["piano"], null].map((alto) => ({ voiceInstruments: { alto } })),
    ...[-1.01, 1.01, NaN, -Infinity, Infinity].map((alto) => ({ pan: { alto } })),
    ...[-0.01, 2.01, NaN, -Infinity, Infinity].map((startSeconds) => ({ startSeconds })),
    ...[-1, 0, 0.49, 2.01, NaN, -Infinity, Infinity].map((tempoRate) => ({ tempoRate })),
    ...[-13, 13, 0.5, NaN, -Infinity, Infinity].map((transpose) => ({ transpose })),
    ...["meantone", "__proto__", null].map((temperament) => ({ temperament })),
    ...[379.99, 500.01, "440", NaN, -Infinity, Infinity, null].map((a4) => ({ a4 })),
    ...["unknown", "__proto__", ["piano"], null].map((instrument) => ({ instrument })),
  ];
  for (const options of invalidOptions) {
    assert.throws(() => playPerformance(audio, performance, () => {}, ["alto"], options as PlayOptions), RangeError);
  }
  assert.equal(setInterval.mock.callCount(), 0);
  assert.deepEqual(gains, []);
  assert.deepEqual(panners, []);
  assert.deepEqual(oscillators, []);
  assert.deepEqual(waves, []);
});

test("defaults to equal temperament at A4 = 440 and accepts finite references across the supported range", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const performance = {
    durationSeconds: 1,
    notes: [60, 69].map((midiPitch) => ({ midiPitch, startSeconds: 0, endSeconds: 1, voice: "1" })),
  };
  for (const reference of [undefined, 380, 415, 432.25, 442, 500]) {
    const { audio, oscillators } = fakeAudio();
    const playback = playPerformance(audio, performance, () => {}, undefined, { a4: reference });
    try {
      const a4 = reference ?? 440;
      assert.deepEqual(oscillators.map(({ frequency }) => frequency.value), [a4 * 2 ** (-9 / 12), a4]);
    } finally {
      playback.stop();
    }
  }
});

test("uses a fixed full-timeline gain for a doubled ensemble and cleans up the protected graph", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const ids = Array.from({ length: 20 }, (_, index) => `voice-${index}`);
  const [first] = ids;
  const performance = {
    durationSeconds: 1,
    notes: ids.flatMap((voiceId) => [0.4, voiceId === first ? 0.8 : 0.4].map((endSeconds) => ({
      midiPitch: 69, voice: voiceId, voiceId, startSeconds: 0, endSeconds,
    }))),
  };
  for (const startSeconds of [0, 0.5]) {
    const { audio, context, gains, panners, oscillators, filters, compressors } = fakeAudio({ stereo: true, lowpass: true, compression: true });
    const playback = playPerformance(audio, performance, () => assert.fail("Manual stop must not end naturally"), ids, {
      instrument: "harpsichord", startSeconds, tempoRate: 1.5, muted: [first], pan: { [first]: -1 },
    });
    const [master] = gains;
    const [compressor] = compressors;
    const [firstBus] = panners;
    const mix = firstBus.output;
    assert.ok(mix);
    assert.equal(compressors.length, 1);
    assert.equal(mix.output, compressor);
    assert.equal(compressor.output, master);
    assert.equal(master.output, context.destination);
    const expectedGain = 0.7 / (40 * 0.18 * Math.SQRT2);
    assert.ok(Math.abs(mix.gain.value * master.gain.value - expectedGain) < 1e-12);
    assert.equal(oscillators.length, startSeconds === 0 ? 40 : 1);
    assert.ok(oscillators.every(({ onset }) => onset === 0.05));
    assert.equal(gains[1].gain.value, 0);
    context.currentTime = 0.1;
    playback.setVoiceMuted(first, false);
    playback.setVoicePan(first, 1);
    assert.deepEqual(gains[1].targets, [[1, 0.1]]);
    assert.deepEqual(firstBus.targets, [[1, 0.1]]);
    assert.ok(Math.abs(mix.gain.value * master.gain.value - expectedGain) < 1e-12);
    playback.stop();
    for (const oscillator of oscillators) oscillator.dispatchEvent(new Event("ended"));
    assert.ok([...gains, ...panners, ...oscillators, ...filters, ...compressors].every((node) => node.output === undefined));
  }
});

test("counts release overlap and abutting attacks and keeps headroom if the compressor is absent", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const ids = ["alto"];
  const notes = (length: number, startSeconds: number, endSeconds: number) => Array.from({ length }, () => ({
    midiPitch: 69, voice: "alto", voiceId: "alto", startSeconds, endSeconds,
  }));
  const protectedAudio = fakeAudio();
  const protectedMix = playPerformance(protectedAudio.audio, {
    durationSeconds: 0.4, notes: [...notes(11, 0, 0.2), ...notes(14, 0.19, 0.3)],
  }, () => {}, ids);
  assert.equal(protectedAudio.gains[0].gain.value, 0.7 / (25 * 0.18));
  assert.equal(protectedAudio.gains[0].output, protectedAudio.context.destination);
  assert.equal(protectedAudio.compressors.length, 0);
  protectedMix.stop();

  const legacyAudio = fakeAudio({ stereo: true, compression: true });
  const legacyMix = playPerformance(legacyAudio.audio, {
    durationSeconds: 0.4, notes: [...notes(11, 0, 0.2), ...notes(11, 0.2, 0.3)],
  }, () => {}, ids);
  assert.equal(legacyAudio.gains[0].gain.value, 0.6);
  assert.equal(legacyAudio.compressors.length, 0);
  legacyMix.stop();
});

test("keeps triangle as the default and reuses the harpsichord wave within an audio context", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { audio, oscillators, filters, waves } = fakeAudio({ lowpass: true });
  const performance = {
    durationSeconds: 1,
    notes: [60, 64].map((midiPitch) => ({ midiPitch, startSeconds: 0, endSeconds: 1, voice: "1" })),
  };
  playPerformance(audio, performance, () => {}).stop();
  assert.deepEqual(oscillators.map(({ type }) => type), ["triangle", "triangle"]);
  assert.equal(filters.length, 0);
  assert.equal(waves.length, 0);

  const harpsichord = { instrument: "harpsichord" } as const;
  playPerformance(audio, performance, () => {}, undefined, harpsichord).stop();
  playPerformance(audio, performance, () => {}, undefined, harpsichord).stop();
  assert.equal(waves.length, 1);
  assert.equal(waves[0].real[0], 0);
  assert.equal(waves[0].imag[0], 0);
  assert.ok(waves[0].imag.slice(2).some((harmonic) => harmonic !== 0));
  assert.equal(oscillators.length, 6);
  for (const oscillator of oscillators.slice(2)) {
    assert.equal(oscillator.wave, waves[0]);
    assert.equal(oscillator.type, "custom");
  }

  const other = fakeAudio();
  playPerformance(other.audio, performance, () => {}, undefined, harpsichord).stop();
  assert.equal(other.waves.length, 1);
  assert.notEqual(other.waves[0], waves[0]);
  assert.equal(other.oscillators[0].wave, other.waves[0]);
});

test("shares waves across voices and uses the global instrument for unassigned and ungrouped notes", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { audio, oscillators, filters, waves } = fakeAudio({ lowpass: true });
  const ids = ["soprano", "alto", "tenor", "bass"];
  const notes = [...ids, undefined].map((voiceId, index) => ({
    voiceId, voice: String(index), midiPitch: 72 - index * 3, startSeconds: 0, endSeconds: 1,
  }));
  playPerformance(audio, { durationSeconds: 1, notes }, () => {}, ids, {
    instrument: "organ", voiceInstruments: { soprano: "violin", alto: "violin", bass: "triangle" },
    muted: ["alto"], startSeconds: 0.25,
  }).stop();
  assert.equal(waves.length, 2);
  assert.equal(filters.length, 2);
  assert.deepEqual(oscillators.map(({ wave }) => wave), [waves[0], waves[0], waves[1], undefined, waves[1]]);
  assert.equal(oscillators[3].type, "triangle");
});

const additionalInstruments = ["piano", "organ", "violin", "cello", "flute"] as const;

test("each synthesized timbre reuses a distinct wave and preserves tuning and the mixer on short notes", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { audio, oscillators, waves } = fakeAudio({ stereo: true, lowpass: true });
  const performance = {
    durationSeconds: 1.024,
    notes: [0, 1.012].map((startSeconds, i) => ({
      midiPitch: 57, startSeconds, endSeconds: 1.012 + i * 0.012, voice: "1", voiceId: "upper",
    })),
  };
  for (const instrument of additionalInstruments) {
    const before = oscillators.length;
    const playback = playPerformance(audio, performance, () => {}, ["upper"], {
      startSeconds: 1, tempoRate: 2, transpose: 12, a4: 415, muted: ["upper"], pan: { upper: 0.5 }, instrument,
    });
    const pair = oscillators.slice(before);
    assert.equal(pair.length, 2);
    assert.equal(pair[0].wave, pair[1].wave);
    for (const [index, oscillator] of pair.entries()) {
      assert.equal(oscillator.wave, waves.at(-1));
      assert.equal(oscillator.frequency.value, 415);
      const note = performance.notes[index];
      const onset = 0.05 + Math.max(0, note.startSeconds - 1) / 2;
      const end = 0.05 + (note.endSeconds - 1) / 2;
      assert.equal(oscillator.onset, onset);
      assert.deepEqual(oscillator.stops, [end]);
      const envelope = oscillator.output instanceof FakeBiquadFilter ? oscillator.output.output : oscillator.output;
      assert.ok(envelope instanceof FakeGain && envelope.output instanceof FakeGain);
      const bus = envelope.output;
      assert.equal(bus.gain.value, 0);
      assert.ok(bus.output instanceof FakeStereoPanner);
      assert.equal(bus.output.pan.value, 0.5);
      const points = envelope.automation;
      assert.deepEqual(points[0], { kind: "set", time: onset, value: 0 });
      assert.deepEqual(points.at(-1), { kind: "linear", time: end, value: 0 });
      assert.ok(points.slice(1, -1).every(({ time, value }, i) =>
        time > points[i].time && time < end && Number.isFinite(value) && value > 0));
    }
    playback.stop();
    for (const oscillator of pair) oscillator.dispatchEvent(new Event("ended"));
  }
  assert.equal(waves.length, additionalInstruments.length);
  assert.equal(new Set(waves.map(({ imag }) => imag.join(","))).size, additionalInstruments.length);
});

test("piano strings decay, bowed strings brighten, and wind and organ notes sustain", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  for (const instrument of additionalInstruments) {
    const { audio, filters, gains, oscillators } = fakeAudio({ lowpass: true });
    const playback = playPerformance(audio, {
      durationSeconds: 2, notes: [{ midiPitch: 69, startSeconds: 0, endSeconds: 2, voice: "1" }],
    }, () => {}, undefined, { instrument });
    const [, attack, ...tail] = gains[1].automation;
    const sustain = tail.at(-2)!;
    if (instrument === "piano") assert.ok(sustain.value < attack.value / 4);
    else assert.equal(sustain.value, attack.value);
    if (instrument === "organ") {
      assert.equal(filters.length, 0);
    } else {
      const [start, finish] = filters[0].cutoffs;
      assert.ok(start.time < finish.time && finish.time < sustain.time);
      if (instrument === "violin" || instrument === "cello") assert.ok(finish.value > start.value);
      else assert.ok(finish.value < start.value);
    }
    playback.stop();
    oscillators[0].dispatchEvent(new Event("ended"));
    assert.ok([...gains, ...filters].every((node) => !node.output));
  }
});

test("sweeps a lowpass per harpsichord note and disconnects it on ended", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { audio, context, oscillators, filters, gains, panners } = fakeAudio({ stereo: true, lowpass: true });
  const playback = playPerformance(audio, {
    durationSeconds: 1,
    notes: [
      { midiPitch: 60, startSeconds: 0, endSeconds: 0.08, voice: "1", voiceId: "alto" },
      { midiPitch: 64, startSeconds: 0, endSeconds: 1, voice: "1", voiceId: "alto" },
    ],
  }, () => {}, ["alto"], { instrument: "harpsichord" });
  try {
    const [master, voice, ...envelopes] = gains;
    assert.equal(oscillators.length, 2);
    assert.equal(filters.length, oscillators.length);
    assert.notEqual(filters[0], filters[1]);
    for (const [index, filter] of filters.entries()) {
      const oscillator = oscillators[index];
      assert.equal(oscillator.output, filter);
      assert.equal(filter.output, envelopes[index]);
      assert.equal(filter.type, "lowpass");
      assert.equal(envelopes[index].output, voice);
      const [initialCutoff] = filter.cutoffs;
      assert.equal(initialCutoff.kind, "set");
      assert.equal(initialCutoff.time, oscillator.onset);
      assert.ok(filter.cutoffs.every(({ value, time }) => Number.isFinite(value) && value > 0
        && time >= oscillator.onset! && time <= oscillator.stops[0]));
      const tailCutoff = filter.cutoffs.at(-1)!;
      assert.equal(tailCutoff.kind, "exponential");
      assert.ok(tailCutoff.value < initialCutoff.value && tailCutoff.time > oscillator.onset!);
    }
    assert.equal(voice.output, panners[0]);
    assert.equal(panners[0].output, master);

    context.currentTime = oscillators[0].stops[0];
    oscillators[0].dispatchEvent(new Event("ended"));
    assert.equal(oscillators[0].output, undefined);
    assert.equal(filters[0].output, undefined);
    assert.equal(envelopes[0].output, undefined);
    assert.equal(filters[1].output, envelopes[1]);
    assert.equal(voice.output, panners[0]);

    playback.stop();
    oscillators[1].dispatchEvent(new Event("ended"));
    assert.equal(oscillators[1].output, undefined);
    assert.equal(filters[1].output, undefined);
    assert.ok(gains.every((gain) => gain.output === undefined));
    assert.equal(panners[0].output, undefined);
  } finally {
    playback.stop();
  }
});

test("harpsichord bass rings longer than treble according to the sounding pitch", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const performance = {
    durationSeconds: 1,
    notes: [50, 74].map((midiPitch) => ({ midiPitch, startSeconds: 0, endSeconds: 1, voice: "1" })),
  };
  function tailLevels(transpose: number): number[] {
    const { audio, oscillators } = fakeAudio();
    const playback = playPerformance(audio, performance, () => {}, undefined, { instrument: "harpsichord", transpose });
    try {
      assert.equal(oscillators.length, performance.notes.length);
      return oscillators.map(({ output }) => {
        assert.ok(output instanceof FakeGain);
        const decay = output.automation.filter(({ kind }) => kind === "exponential");
        assert.ok(decay.length > 0);
        assert.ok(decay.every(({ value }) => Number.isFinite(value) && value > 0));
        return decay.at(-1)!.value;
      });
    } finally {
      playback.stop();
    }
  }
  const [bass, midFromHigh] = tailLevels(-12);
  const [midFromLow, treble] = tailLevels(12);
  assert.equal(midFromHigh, midFromLow, "The same sounding pitch must have the same decay after either transposition");
  assert.ok(bass > midFromHigh && midFromLow > treble, `${bass} > ${midFromHigh} > ${treble}`);
});

test("long harpsichord notes decay at their register's rate before holding the gain floor until release", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  // BWV 846 fugue bass C3 and a C6 comparison with the same written length.
  const startSeconds = 83.63636363636364;
  const endSeconds = 98.18181818181817;
  const performance = {
    durationSeconds: endSeconds,
    notes: [48, 84].map((midiPitch) => ({ midiPitch, startSeconds, endSeconds, voice: "6" })),
  };
  const bassTimeConstant = 0.75 * Math.cbrt(2);
  const timeConstants = [bassTimeConstant, bassTimeConstant / 2];

  for (const tempoRate of [1, 0.5]) {
    const { audio, oscillators } = fakeAudio();
    const playback = playPerformance(audio, performance, () => {}, undefined,
      { instrument: "harpsichord", startSeconds, tempoRate });
    try {
      assert.equal(oscillators.length, performance.notes.length);
      for (const [index, oscillator] of oscillators.entries()) {
        assert.ok(oscillator.output instanceof FakeGain);
        const { automation } = oscillator.output;
        assert.deepEqual(automation.map(({ kind }) => kind),
          ["set", "linear", "exponential", "exponential", "set", "linear"]);
        const [, attack, ring, floor, hold, damping] = automation;
        assert.equal(floor.value, attack.value * 0.0001);
        const timeConstant = (floor.time - ring.time) / Math.log(ring.value / floor.value);
        assert.ok(Math.abs(timeConstant - timeConstants[index]) < 1e-12,
          `MIDI ${performance.notes[index].midiPitch} at ${tempoRate}× should keep its decay time constant`);

        const release = oscillator.onset! + (endSeconds - startSeconds) / tempoRate;
        assert.ok(floor.time < release - 0.016, "The held note should reach the gain floor before damping");
        assert.deepEqual(hold, { kind: "set", value: floor.value, time: release - 0.016 });
        assert.deepEqual(damping, { kind: "linear", value: 0, time: release });
        assert.deepEqual(oscillator.stops, [release]);
      }
    } finally {
      playback.stop();
    }
  }
});

test("a harpsichord seek replucks the tuned destination note and damps it at the scheduled release", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { audio, context, gains, oscillators } = fakeAudio();
  const carryIn = { midiPitch: 61, startSeconds: 127.1875, endSeconds: 127.65625, voice: "2", voiceId: "alto" };
  const seek = 127.55;
  const tempoRate = 1.5;
  const scheduled: ScheduledNote[] = [];
  const playback = playPerformance(audio, { durationSeconds: 128, notes: [carryIn] }, () => {}, ["alto"], {
    instrument: "harpsichord", temperament: "werckmeister-iii", a4: 415, transpose: 11,
    startSeconds: seek, tempoRate, onNote: (note) => scheduled.push(note),
  });
  try {
    context.currentTime = 0.025;
    t.mock.timers.tick(25);
    const onset = 0.05;
    const release = onset + (carryIn.endSeconds - seek) / tempoRate;
    assert.equal(playback.position(), seek);
    assert.deepEqual(scheduled, [{ midiPitch: 72, startSeconds: carryIn.startSeconds, endSeconds: carryIn.endSeconds,
      voiceId: "alto", scoreVoice: "2", audioStartTime: onset, audioEndTime: release }]);
    assert.equal(oscillators.length, 1);
    const [oscillator] = oscillators;
    assert.equal(oscillator.type, "custom");
    assert.ok(Math.abs(oscillator.frequency.value - 496.876166) < 1e-6);
    assert.equal(oscillator.onset, onset);
    assert.deepEqual(oscillator.stops, [release]);

    const [, voice, envelope] = gains;
    assert.equal(oscillator.output, envelope, "Without createBiquadFilter the oscillator connects directly to its envelope");
    assert.equal(envelope.output, voice);
    const { automation } = envelope;
    assert.deepEqual(automation[0], { kind: "set", value: 0, time: onset });
    assert.deepEqual(automation.at(-1), { kind: "linear", value: 0, time: release });
    const attack = automation[1];
    assert.ok(attack.value > 0 && attack.time > onset && attack.time <= onset + 0.003);
    assert.ok(automation.slice(2, -1).some(({ value }) => value > 0 && value < attack.value));
    assert.ok(automation.every(({ time }, index) => time >= onset && time <= release
      && (index === 0 || time >= automation[index - 1].time)));
    assert.equal(carryIn.midiPitch, 61);
  } finally {
    playback.stop();
  }
});

for (const { temperament, comma, commaShare, narrowed, schismaFrom } of [
  { temperament: "werckmeister-iii", comma: 531441 / 524288, commaShare: 1 / 4, narrowed: [0, 2, 7, 11] },
  { temperament: "kirnberger-iii", comma: 81 / 80, commaShare: 1 / 4, narrowed: [0, 2, 7, 9], schismaFrom: 6 },
  { temperament: "vallotti", comma: 531441 / 524288, commaShare: 1 / 6, narrowed: [5, 0, 7, 2, 9, 4] },
] as const) {
  test(`${temperament} uses the specified fifths and A4 reference after transposition`, (t) => {
    t.mock.timers.enable({ apis: ["setInterval"] });
    const notes = Array.from({ length: 22 }, (_, index) => ({
      midiPitch: 57 + index, startSeconds: 0, endSeconds: 1, voice: "1",
    }));
    for (const a4 of [415, 440] as const) {
      const { audio, oscillators } = fakeAudio();
      const playback = playPerformance(audio, { durationSeconds: 1, notes }, () => {}, undefined,
        { temperament, a4, transpose: 3 });
      try {
        const frequencies = oscillators.map(({ frequency }) => frequency.value);
        assert.equal(frequencies.length, notes.length);
        assert.equal(frequencies[9], a4, "The transposed A4 must use the selected reference exactly");
        assert.equal(frequencies[21], a4 * 2, "A5 must be one pure octave above A4");
        for (let pitchClass = 0; pitchClass < 12; pitchClass++) {
          const actual = frequencies[pitchClass + 7] / frequencies[pitchClass];
          let expected = 3 / 2;
          if (narrowed.some((start) => start === pitchClass)) expected /= comma ** commaShare;
          if (pitchClass === schismaFrom) expected /= 32805 / 32768;
          assert.ok(Math.abs(actual - expected) < 1e-12, `Fifth above pitch class ${pitchClass} at A4=${a4}: ${actual}`);
        }
        if (temperament === "kirnberger-iii") {
          assert.ok(Math.abs(frequencies[4] / frequencies[0] - 5 / 4) < 1e-12, "C–E must be a pure major third");
        }
        assert.equal(notes[0].midiPitch, 57);
      } finally {
        playback.stop();
      }
    }
  });
}

test("seeks through a sustained note and preserves the performance and audio clocks", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { audio, context, oscillators } = fakeAudio();
  context.currentTime = 10;
  const scheduled: ScheduledNote[] = [];
  let completions = 0;
  const playback = playPerformance(audio, {
    durationSeconds: 4,
    notes: [
      { startSeconds: 0, endSeconds: 1, midiPitch: 59, voice: "4", voiceId: "alto" },
      { startSeconds: 0, endSeconds: 3, midiPitch: 60, voice: "4", voiceId: "alto" },
      { startSeconds: 1, endSeconds: 2, midiPitch: 62, voice: "2" },
      { startSeconds: 1.5, endSeconds: 2.5, midiPitch: 63, voice: "3" },
      { startSeconds: 2, endSeconds: 3, midiPitch: 64, voice: "2" },
      { startSeconds: 2.25, endSeconds: 2.75, midiPitch: 67, voice: "1", voiceId: "alto" },
    ],
  }, () => { completions++; }, ["alto"], {
    startSeconds: 2,
    muted: ["alto"],
    onNote: (note) => scheduled.push(note),
  });
  assert.equal(playback.position(), 2);
  assert.equal(scheduled.length, 0);

  context.currentTime = 10.025;
  t.mock.timers.tick(25);
  assert.equal(playback.position(), 2);
  assert.deepEqual(scheduled, [
    { midiPitch: 60, startSeconds: 0, endSeconds: 3, voiceId: "alto", scoreVoice: "4",
      audioStartTime: 10.05, audioEndTime: 11.05 },
    { midiPitch: 63, startSeconds: 1.5, endSeconds: 2.5, voiceId: null, scoreVoice: "3",
      audioStartTime: 10.05, audioEndTime: 10.55 },
    { midiPitch: 64, startSeconds: 2, endSeconds: 3, voiceId: null, scoreVoice: "2",
      audioStartTime: 10.05, audioEndTime: 11.05 },
  ]);
  const [sustaining] = oscillators;
  const alto = sustaining.output?.output;
  assert.ok(alto instanceof FakeGain);
  assert.equal(alto.gain.value, 0);

  context.currentTime = 10.2;
  t.mock.timers.tick(25);
  assert.ok(Math.abs(playback.position() - 2.15) < 1e-9);
  assert.deepEqual(scheduled[3], {
    midiPitch: 67, startSeconds: 2.25, endSeconds: 2.75, voiceId: "alto", scoreVoice: "1",
    audioStartTime: 10.3, audioEndTime: 10.8,
  });
  assert.deepEqual(oscillators.map(({ onset }) => onset), scheduled.map((note) => note.audioStartTime));
  assert.deepEqual(oscillators.map(({ stops }) => stops), scheduled.map((note) => [note.audioEndTime]));
  playback.setVoiceMuted("alto", false);
  assert.deepEqual(alto.targets, [[1, 10.2]]);
  assert.equal(oscillators[0], sustaining);
  assert.equal(oscillators[3].output?.output, alto);

  for (const oscillator of oscillators) oscillator.dispatchEvent(new Event("ended"));
  context.currentTime = 12.04;
  t.mock.timers.tick(25);
  assert.equal(completions, 0);
  context.currentTime = 12.06;
  t.mock.timers.tick(50);
  assert.equal(playback.position(), 4);
  assert.equal(completions, 1);
});

for (const { tempoRate, transpose, carryRelease, nextOnset, nextRelease, finish, hertz, position } of [
  { tempoRate: 0.5, transpose: -12, carryRelease: 1.5, nextOnset: 1, nextRelease: 2, finish: 3, hertz: 220, position: 2.03125 },
  { tempoRate: 2, transpose: 12, carryRelease: 0.375, nextOnset: 0.25, nextRelease: 0.5, finish: 0.75, hertz: 880, position: 2.125 },
]) {
  test(`keeps the original movement timeline at ${tempoRate}× with a ${transpose}-semitone shift after a seek`, (t) => {
    t.mock.timers.enable({ apis: ["setInterval"] });
    const { audio, context, oscillators } = fakeAudio();
    context.currentTime = 8;
    const start = 8.05;
    const scheduled: ScheduledNote[] = [];
    let completions = 0;
    const performance = {
      durationSeconds: 3.5,
      notes: [
        { startSeconds: 1, endSeconds: 2, midiPitch: 65, voice: "1" },
        { startSeconds: 1.25, endSeconds: 2.75, midiPitch: 69, voice: "4", voiceId: "alto" },
        { startSeconds: 2.5, endSeconds: 3, midiPitch: 72, voice: "2" },
      ],
    };
    const playback = playPerformance(audio, performance, () => { completions++; }, ["alto"], {
      startSeconds: 2,
      tempoRate,
      transpose,
      onNote: (note) => scheduled.push(note),
    });

    context.currentTime = 8.025;
    t.mock.timers.tick(25);
    assert.equal(playback.position(), 2);
    assert.deepEqual(scheduled, [{
      midiPitch: 69 + transpose, startSeconds: 1.25, endSeconds: 2.75, scoreVoice: "4", voiceId: "alto",
      audioStartTime: start, audioEndTime: start + carryRelease,
    }]);
    assert.equal(oscillators[0].frequency.value, hertz);

    context.currentTime = start + 0.0625;
    t.mock.timers.tick(25);
    assert.equal(playback.position(), position);
    assert.equal(scheduled.length, 1);

    context.currentTime = start + nextOnset - 0.08;
    t.mock.timers.tick(25);
    assert.deepEqual(scheduled[1], {
      midiPitch: 72 + transpose, startSeconds: 2.5, endSeconds: 3, scoreVoice: "2", voiceId: null,
      audioStartTime: start + nextOnset, audioEndTime: start + nextRelease,
    });
    assert.deepEqual(oscillators.map(({ onset }) => onset), scheduled.map((note) => note.audioStartTime));
    assert.deepEqual(oscillators.map(({ stops }) => stops), scheduled.map((note) => [note.audioEndTime]));
    assert.deepEqual(performance.notes.map(({ midiPitch }) => midiPitch), [65, 69, 72]);

    for (const oscillator of oscillators) oscillator.dispatchEvent(new Event("ended"));
    context.currentTime = start + finish - 0.01;
    t.mock.timers.tick(25);
    assert.equal(completions, 0);
    context.currentTime = start + finish;
    t.mock.timers.tick(50);
    assert.equal(completions, 1);
    assert.equal(playback.position(), 3.5);
  });
}

test("accepts the exact movement end as a silent seek position", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { audio, context, oscillators } = fakeAudio();
  let completions = 0;
  const playback = playPerformance(audio, {
    durationSeconds: 2,
    notes: [{ startSeconds: 1, endSeconds: 2, midiPitch: 60, voice: "1" }],
  }, () => { completions++; }, [], {
    startSeconds: 2,
    onNote: () => assert.fail("The last note has already ended"),
  });
  assert.equal(playback.position(), 2);
  context.currentTime = 0.1;
  t.mock.timers.tick(100);
  assert.equal(playback.position(), 2);
  assert.equal(completions, 1);
  assert.deepEqual(oscillators, []);
});
