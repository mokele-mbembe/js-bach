import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import type { Browser, Page } from "playwright";
import type { BrowserPlayer } from "../src/browser-player.js";
import { encodeScoreIRBase64 } from "../src/compact-score.js";
import type { Instrument, ScheduledNote } from "../src/oscillator-player.js";
import type { PerformanceEvent } from "../src/playback-asset.js";
import { allegro, checkOrchestralAudio, concerto, kyrie, largo, organ, type OrchestralScore } from "./orchestral-audio-check.js";
import { catalogueAudioCases } from "./catalogue-audio-cases.js";
import { checkEnsembleAudio, type EnsembleAudioCase } from "./ensemble-audio-check.js";

const packageName = "@mokele-mbembe/js-bach";
const libraryName = `${packageName}/library`;
const fixturePath = "/browser-api-check/";
const seekTempoRate = 1.5;
const seekTranspose = 5;

interface OscillatorStart {
  type: OscillatorType;
  filtered: boolean;
  frequency: number;
  onset: number;
  scheduledAt: number;
  end?: number;
  voiceGain?: number;
  voicePan?: number;
}

declare global {
  interface Window {
    jsBachApiAudio: {
      contexts: number;
      pitches: number[];
      truncated: number;
      starts: OscillatorStart[];
      notes: ScheduledNote[];
      expected?: PerformanceEvent;
      nextStartSeconds?: number;
      seek?: { startSeconds: number; position(): number };
      readPan?(): number;
      callbackFailure?: { position: number; audioTime: number; callbacks: number; oscillators: number };
      callbackPosition?(): number;
      clock(): number;
    };
  }
}

function checkConsumerImport(packageRoot: string): Record<string, string> {
  const cwd = dirname(packageRoot);
  const installed = join(cwd, "node_modules", packageName);
  mkdirSync(dirname(installed), { recursive: true });
  symlinkSync(packageRoot, installed, "junction");
  execFileSync(process.execPath, ["--input-type=module", "--eval", `
    import assert from "node:assert/strict";
    Object.defineProperty(globalThis, "AudioContext", { get() { throw new Error("Touched Web Audio during import"); } });
    const { play, signature, stop, getVoices, getPerformance } = await import(${JSON.stringify(libraryName)});
    assert.equal(typeof play, "function");
    assert.equal(typeof signature, "function");
    assert.equal(typeof stop, "function");
    const options = { movement: "fugue" };
    const voices = await getVoices("BWV846", options);
    const timeline = await getPerformance("bwv846", options);
    assert.deepEqual(voices.map(({ id }) => id), ["soprano", "alto", "tenor", "bass"]);
    assert.ok(Object.isFrozen(voices) && voices.every(Object.isFrozen));
    assert.ok(Object.isFrozen(timeline) && Object.isFrozen(timeline.notes) && timeline.notes.every(Object.isFrozen));
    assert.deepEqual(new Set(timeline.notes.map(({ voiceId }) => voiceId)), new Set(voices.map(({ id }) => id)));
    assert.equal(timeline.notes.at(-1).endSeconds, timeline.durationSeconds);
    assert.ok(timeline.notes.find(({ voiceId }) => voiceId === "bass").startSeconds > 16);
    const voices847 = await getVoices("bwv847", options);
    const timeline847 = await getPerformance("bwv847", options);
    assert.deepEqual(voices847.map(({ id }) => id), ["soprano", "alto", "bass"]);
    assert.deepEqual(voices847.map(({ id }) => timeline847.notes.filter(({ voiceId }) => voiceId === id).length),
      [266, 252, 236]);
    const bassEntrance = timeline847.notes.find(({ voiceId }) => voiceId === "bass");
    assert.equal(bassEntrance.scoreVoice, "10");
    assert.ok(bassEntrance.startSeconds > 19 && bassEntrance.startSeconds < 20);

    const timeline848 = await getPerformance("bwv848", options);
    assert.deepEqual((await getVoices("bwv848", options)).map(({ id }) => id), ["soprano", "alto", "bass"]);
    assert.deepEqual(timeline848.notes.filter(({ startSeconds, midiPitch }) =>
      midiPitch === 61 && startSeconds >= 127.1875 && startSeconds < 127.65625), [{
      midiPitch: 61, startSeconds: 127.1875, endSeconds: 127.65625, voiceId: "alto", scoreVoice: "2",
    }]);
  `], { cwd, stdio: "inherit" });
  writeFileSync(join(cwd, "consumer.ts"), `
    import { play, signature, stop, getVoices, getPerformance, type Instrument, type MixedPlayback, type PlayOptions, type Playback, type PerformanceTimeline, type ScheduledNote, type Temperament, type Voice } from ${JSON.stringify(libraryName)};
    const muted: readonly string[] = ["Bass"];
    const onNote = (note: ScheduledNote) => {
      const voiceId: string | null = note.voiceId;
      const scoreVoice: string = note.scoreVoice;
      const part: string | undefined = note.partId;
      const pitch: number = note.midiPitch;
      const unvoiced: ScheduledNote = { ...note, voiceId: null };
      const times: number[] = [note.startSeconds, note.endSeconds, note.audioStartTime, note.audioEndTime];
      // @ts-expect-error Scheduled event timing is readonly.
      note.audioStartTime = 0;
    };
    const pan: Readonly<Record<string, number>> = { Bass: 0.5 };
    const temperament: Temperament = "vallotti";
    const instrument: Instrument = "harpsichord";
    const options: PlayOptions = {
      movement: "fugue", voice: "Bass", muted, onNote, pan, startSeconds: 0.125, tempoRate: 1.5, transpose: 5,
      temperament, a4: 432.25, instrument, ornaments: true,
    };
    const playback: Promise<MixedPlayback> = play("bwv846", options);
    void playback.then(handle => { handle.position(); handle.stop(); });
    void playback.then(handle => { handle.setVoiceMuted("Bass", true); handle.setVoicePan("bass", -1); });
    const plainPlayback: Promise<Playback> = playback;
    const motif: Promise<Playback> = signature();
    void motif.then(handle => { handle.position(); handle.stop(); });
    const groups: Promise<readonly Voice[]> = getVoices("bwv846", options);
    const timeline: Promise<PerformanceTimeline> = getPerformance("bwv846", options);
    void timeline.then(({ notes }) => {
      // @ts-expect-error Performance event timing is readonly.
      notes[0].startSeconds = 0;
    });
    stop();
  `);
  const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");
  execFileSync(process.execPath, [tsc, "--noEmit", "--strict", "--target", "ES2022", "--module", "ESNext",
    "--moduleResolution", "Bundler", "consumer.ts"], { cwd, stdio: "inherit" });

  const manifest = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8"));
  return Object.fromEntries([[packageName, "."], [libraryName, "./library"]].map(([name, subpath]) => {
    const entry = manifest.exports?.[subpath]?.import;
    assert.equal(typeof entry, "string", `Missing ${name} ESM export`);
    return [name, new URL(entry, `http://localhost${fixturePath}`).pathname];
  }));
}

async function checkRenderedPanLevels(page: Page): Promise<void> {
  const cases = await page.evaluate(async () => {
    const url = new URL("./dist/src/oscillator-player.js", location.href).href;
    const { playPerformance } = await import(url) as typeof import("../src/oscillator-player.js");
    const sampleRate = 48_000;
    const performance = { durationSeconds: 0.5, notes: [
      { midiPitch: 69, voice: "1", voiceId: "alto", startSeconds: 0, endSeconds: 0.45 },
    ] };
    async function render(instrument: Instrument, channels: number,
      route: "direct" | "center" | "fallback" | "left" | "right" | "recenter") {
      const context = new OfflineAudioContext(channels, sampleRate / 4, sampleRate);
      if (route === "fallback") Object.defineProperty(context, "createStereoPanner", { value: undefined });
      const voiceIds = route === "direct" ? [] : ["alto"];
      const pan = route === "right" ? { alto: 1 }
        : route === "left" || route === "fallback" || route === "recenter" ? { alto: -1 } : undefined;
      // The scheduler uses the Web Audio graph and clock shared by both context types.
      const playback = playPerformance(context as unknown as AudioContext, performance, () => {}, voiceIds, { instrument, pan });
      try {
        const recenter = route === "recenter" ? context.suspend(0.1).then(async () => {
          playback.setVoicePan("alto", 0);
          await context.resume();
        }) : undefined;
        const [audio] = await Promise.all([context.startRendering(), recenter]);
        return Array.from({ length: channels }, (_, channel) => {
          // Sample the held note after the attack and any live pan transition.
          const samples = audio.getChannelData(channel).subarray(sampleRate * 0.19, sampleRate * 0.23);
          return Math.sqrt(samples.reduce((sum, sample) => sum + sample ** 2, 0) / samples.length);
        });
      } finally {
        playback.stop();
      }
    }
    return Promise.all((["triangle", "harpsichord"] as const).map(async (instrument) => {
      const levels = async (channels: number) => ({
        direct: await render(instrument, channels, "direct"),
        center: await render(instrument, channels, "center"),
        fallback: await render(instrument, channels, "fallback"),
      });
      return {
        instrument, mono: await levels(1), stereo: await levels(2),
        left: await render(instrument, 2, "left"), right: await render(instrument, 2, "right"),
        recentered: await render(instrument, 2, "recenter"),
      };
    }));
  });
  for (const { instrument, mono, stereo, left, right, recentered } of cases) {
    const minimumLevel = instrument === "triangle" ? 0.01 : 0.003;
    for (const [output, { direct, center, fallback }] of [["Mono", mono], ["Stereo", stereo]] as const) {
      direct.forEach((level, channel) => {
        assert.ok(level > minimumLevel, `${output} ${instrument} direct route must produce audible samples`);
        assert.ok(Math.abs(center[channel] / level - 1) < 0.002, `${output} ${instrument} centered pan must match direct RMS`);
        assert.ok(Math.abs(fallback[channel] / level - 1) < 0.002, `${output} ${instrument} fallback must preserve direct RMS`);
      });
    }
    assert.ok(left[0] > minimumLevel && left[1] < 0.000_001, `${instrument} hard-left pan must silence the right channel`);
    assert.ok(right[1] > minimumLevel && right[0] < 0.000_001, `${instrument} hard-right pan must silence the left channel`);
    const stereoRms = Math.hypot(...stereo.direct);
    for (const endpoint of [left, right]) {
      assert.ok(Math.abs(Math.hypot(...endpoint) / stereoRms - 1) < 0.002, `${instrument} hard pan must preserve total stereo RMS`);
    }
    recentered.forEach((level, channel) => {
      assert.ok(Math.abs(level / stereo.direct[channel] - 1) < 0.002, `${instrument} live recentering must restore direct RMS`);
    });
  }
}

async function checkRenderedInstruments(page: Page): Promise<void> {
  const { triangle, harpsichord, presets } = await page.evaluate(async () => {
    const url = new URL("./dist/src/oscillator-player.js", location.href).href;
    const { playPerformance } = await import(url) as typeof import("../src/oscillator-player.js");
    const sampleRate = 48_000;
    const performance = { durationSeconds: 0.8, notes: [
      { midiPitch: 69, voice: "1", startSeconds: 0, endSeconds: 0.8 },
    ] };
    const rms = (samples: Float32Array) =>
      Math.sqrt(samples.reduce((sum, sample) => sum + sample ** 2, 0) / samples.length);

    const partialPowers = (samples: Float32Array) => Array.from({ length: 8 }, (_, index) => {
      const frequency = 440 * (index + 1);
      let real = 0;
      let imaginary = 0;
      for (const [frame, sample] of samples.entries()) {
        const angle = 2 * Math.PI * frequency * frame / sampleRate;
        real += sample * Math.cos(angle);
        imaginary += sample * Math.sin(angle);
      }
      return real ** 2 + imaginary ** 2;
    });
    // Normalizing by total measured harmonic power distinguishes darkening from a quieter envelope.
    const highPartialShare = (powers: number[]) =>
      powers.slice(2).reduce((sum, power) => sum + power, 0) / powers.reduce((sum, power) => sum + power, 0);

    async function render(instrument: Instrument) {
      const context = new OfflineAudioContext(1, sampleRate, sampleRate);
      const playback = playPerformance(context as unknown as AudioContext, performance, () => {}, undefined, { instrument });
      try {
        const samples = (await context.startRendering()).getChannelData(0);
        // The oscillator starts at 50 ms. Use a 50 ms window with an integer number of A4 cycles.
        const early = samples.subarray(sampleRate * 0.07, sampleRate * 0.12);
        const late = samples.subarray(sampleRate * 0.41, sampleRate * 0.46);
        const earlyPowers = partialPowers(early);
        const earlyLevel = rms(early);
        return {
          earlyLevel,
          secondHarmonic: Math.sqrt(earlyPowers[1] / earlyPowers[0]),
          earlyHighPartialShare: highPartialShare(earlyPowers),
          lateHighPartialShare: highPartialShare(partialPowers(late)),
          lateToEarly: rms(late) / earlyLevel,
          afterRelease: rms(samples.subarray(sampleRate * 0.9)),
        };
      } finally {
        playback.stop();
      }
    }

    const presets = {
      piano: await render("piano"), organ: await render("organ"),
      violin: await render("violin"), cello: await render("cello"), flute: await render("flute"),
    };
    return { triangle: await render("triangle"), harpsichord: await render("harpsichord"), presets };
  });
  for (const [name, { earlyLevel, afterRelease }] of Object.entries(presets)) {
    assert.ok(earlyLevel > 0.003, `${name} should render an audible attack`);
    assert.ok(afterRelease < 1e-6, `${name} must finish at the scheduled release`);
  }
  const { piano, organ, violin, cello, flute } = presets;
  assert.ok(piano.lateToEarly < 0.85, "The piano should decay during the held note");
  assert.ok(Math.abs(organ.lateToEarly - 1) < 0.03, "The organ should sustain the held note");
  assert.ok(violin.lateHighPartialShare > cello.lateHighPartialShare, "The violin should retain brighter upper partials");
  assert.ok(cello.secondHarmonic > violin.secondHarmonic, "The cello should emphasize the second harmonic");
  assert.ok(flute.lateHighPartialShare < 0.025, "The flute should sustain a near-pure tone");
  assert.ok(triangle.earlyLevel > 0.003 && harpsichord.earlyLevel > 0.003, "Both instruments must render an audible attack");
  assert.ok(triangle.secondHarmonic < 0.02, "Triangle should retain its odd-harmonic spectrum");
  assert.ok(harpsichord.secondHarmonic > 0.1, "The synthesized pluck should add a distinct second harmonic");
  assert.ok(Math.abs(triangle.lateToEarly - 1) < 0.02, "Triangle should retain its sustained output");
  assert.ok(harpsichord.lateToEarly < 0.5, "The synthesized pluck should decay during a held note");
  assert.ok(harpsichord.earlyHighPartialShare > 0.03, "The pluck attack should retain higher harmonics");
  assert.ok(harpsichord.lateHighPartialShare < 0.7 * harpsichord.earlyHighPartialShare,
    `The harpsichord should darken as it rings (attack ${harpsichord.earlyHighPartialShare}, ring ${harpsichord.lateHighPartialShare})`);
  assert.ok(harpsichord.afterRelease < 1e-6, "The synthesized pluck must finish at the scheduled release");
}

async function checkLongHarpsichordDecay(page: Page, entry: string): Promise<void> {
  const cases = await page.evaluate(async (entry) => {
    const { getPerformance } = await import(entry) as Pick<BrowserPlayer, "getPerformance">;
    const url = new URL("./dist/src/oscillator-player.js", location.href).href;
    const { playPerformance } = await import(url) as typeof import("../src/oscillator-player.js");
    const { notes } = await getPerformance("bwv846", { movement: "fugue" });
    const bass = notes.find(({ voiceId, midiPitch, startSeconds }) =>
      voiceId === "bass" && midiPitch === 48 && Math.abs(startSeconds - 83.63636) < 0.001);
    if (!bass) throw new Error("Missing BWV 846 fugue's long bass C3");
    const { scoreVoice } = bass;
    const durationSeconds = bass.endSeconds - bass.startSeconds;
    const sampleRate = 48_000;

    async function render(midiPitch: number, tempoRate: number) {
      const performance = { durationSeconds, notes: [
        { midiPitch, voice: scoreVoice, startSeconds: 0, endSeconds: durationSeconds },
      ] };
      const releaseEnd = 0.05 + durationSeconds / tempoRate;
      const context = new OfflineAudioContext(1, Math.ceil((releaseEnd + 0.25) * sampleRate), sampleRate);
      const playback = playPerformance(context as unknown as AudioContext, performance, () => {}, undefined,
        { instrument: "harpsichord", tempoRate });
      try {
        const samples = (await context.startRendering()).getChannelData(0);
        const rms = (start: number, end: number) => {
          const window = samples.subarray(Math.ceil(start * sampleRate), Math.ceil(end * sampleRate));
          return Math.sqrt(window.reduce((sum, sample) => sum + sample ** 2, 0) / window.length);
        };
        // These windows follow the pluck and filter sweep and precede the gain floor, even for C6.
        const decay = rms(3, 3.25) / rms(1, 1.25);
        return {
          decay,
          floor: rms(releaseEnd - 1.3, releaseEnd - 1.1),
          beforeRelease: rms(releaseEnd - 0.3, releaseEnd - 0.1),
          afterRelease: rms(releaseEnd + 0.02, releaseEnd + 0.2),
        };
      } finally {
        playback.stop();
      }
    }

    return Promise.all([1, 0.5].map(async (rate) => ({ rate, durationSeconds,
      low: await render(48, rate), high: await render(84, rate),
    })));
  }, entry);
  for (const { rate, durationSeconds, low, high } of cases) {
    assert.ok(Math.abs(durationSeconds - 14.54545) < 0.001, "The BWV 846 bass should retain its written hold");
    const bassDecay = Math.exp(-2 / (0.75 * Math.cbrt(2)));
    for (const [pitch, { decay, floor, beforeRelease, afterRelease }, expected] of [
      ["C3", low, bassDecay], ["C6", high, bassDecay ** 2],
    ] as const) {
      const description = `${pitch} at ${rate}×`;
      assert.ok(Math.abs(decay / expected - 1) < 0.02,
        `${description} RMS ratio over 2 seconds should be ${expected}, received ${decay}`);
      assert.ok(floor > 1e-6 && Math.abs(beforeRelease / floor - 1) < 0.02,
        `${description} should retain a positive, steady gain floor until release`);
      assert.equal(afterRelease, 0, `${description} should be silent after release`);
    }
  }
}

async function checkTransposedPart(page: Page): Promise<void> {
  const score = encodeScoreIRBase64({
    partId: "Cl", parts: [{ id: "Cl", name: "Wind" }, { id: "Bn", name: "Wind" }],
    ticksPerQuarter: 1, tempoChanges: [],
    measures: [{ number: "1", startTick: 0, durationTicks: 1,
      attributeChanges: [{ offsetTicks: 0, partId: "Cl", transposes: [{ chromatic: -2 }] }],
      events: [
        { kind: "note", offsetTicks: 0, durationTicks: 1, voice: "1", staff: 1, partId: "Cl", notations: [],
          pitch: { step: "C", alter: 0, octave: 4 }, tieStart: false, tieStop: false },
        { kind: "note", offsetTicks: 0, durationTicks: 1, voice: "1", staff: 1, partId: "Bn", notations: [],
          pitch: { step: "B", alter: -1, octave: 3 }, tieStart: false, tieStop: false },
      ],
    }],
  });
  await page.evaluate(async (score) => {
    const { play, stop, getVoices } = await import(new URL("./dist/browser.js", location.href).href) as
      typeof import("../src/asset-player.js") & Pick<typeof import("../src/default-player.js"), "stop">;
    const asset = { id: "fixture", workId: "fixture", movementId: "unison", score,
      metadata: { title: "Unison", score: { edition: "Test", source: "fixture", license: "Public Domain", changes: "Encoded" } } };
    const button = document.createElement("button");
    button.id = "transposed-part";
    button.textContent = (await getVoices(asset)).map(({ id }) => id).join("/");
    button.onclick = () => {
      const audio = window.jsBachApiAudio;
      audio.starts = [];
      audio.notes = [];
      void play(asset, { voice: "Cl", a4: 432.25, transpose: 2, temperament: "vallotti", onNote(note) {
        audio.notes.push(note);
        stop();
      } }).catch((error: Error) => { button.textContent = error.message; });
    };
    document.body.append(button);
  }, score);
  assert.equal(await page.locator("#transposed-part").textContent(), "Cl/Bn");
  await page.locator("#transposed-part").click();
  await page.waitForFunction(() => window.jsBachApiAudio.notes.length > 0);
  const { starts, notes } = await page.evaluate(() => {
    const { starts, notes } = window.jsBachApiAudio;
    return { starts, notes };
  });
  assert.equal(starts.length, 1, "Selecting one part should schedule only its oscillator");
  assert.deepEqual(notes.map(({ partId, voiceId, scoreVoice, midiPitch }) => [partId, voiceId, scoreVoice, midiPitch]), [["Cl", "Cl", "1", 60]]);
  const comma = (3 / 2) ** 12 / 2 ** 7;
  assert.ok(Math.abs(starts[0].frequency - 432.25 * (16 / 27) * comma ** (3 / 6)) < 0.001,
    "Written C4 becomes MIDI 58, then user transpose selects Vallotti C4 at the chosen A4");
}

async function checkPartSolos(page: Page, entry: string, score: OrchestralScore): Promise<void> {
  const parts = score.parts.filter(({ notes }) => notes > 0);
  await page.evaluate(async ({ entry, workId, movementId, label, soloIds }) => {
    const { getVoices, play } = await import(entry) as BrowserPlayer;
    const voices = await getVoices(workId, { movement: movementId });
    const button = document.createElement("button");
    button.id = "part-solo";
    button.textContent = `Play ${label} solo`;
    let index = 0;
    button.onclick = async () => {
      const soloId = soloIds[index++];
      const part = voices.find(({ id }) => id === soloId)!;
      const audio = window.jsBachApiAudio;
      audio.starts = [];
      const notes: ScheduledNote[] = [];
      try {
        let firstNote!: () => void;
        const scheduled = new Promise<void>((resolve) => { firstNote = resolve; });
        const pan = index % 2 === 0 ? 1 : -1;
        const playback = await play(workId, { movement: movementId, voice: part.name, muted: [part.id], pan: { [part.name]: pan },
          onNote(note) {
            notes.push(note);
            firstNote();
          },
        });
        try {
          await scheduled;
          playback.setVoiceMuted(part.name, false);
          playback.setVoicePan(part.id, 0);
          const otherPart = voices.find(({ id }) => id !== part.id)!;
          const rejectsOtherPart = [() => playback.setVoiceMuted(otherPart.id, true),
            () => playback.setVoicePan(otherPart.name, 0)].every((call) => {
            try {
              call();
              return false;
            } catch (error) {
              return error instanceof RangeError;
            }
          });
          button.dataset.result = JSON.stringify({ notes, starts: audio.starts, rejectsOtherPart });
        } finally {
          playback.stop();
        }
      } catch (error) {
        button.dataset.result = JSON.stringify({ error: String(error) });
      } finally {
        button.dataset.done = String(index);
      }
    };
    document.body.append(button);
  }, { entry, workId: score.workId, movementId: score.movementId, label: score.label, soloIds: parts.map(({ id }) => id) });

  const button = page.locator("#part-solo");
  for (const [index, { id, name, partId = score.manualVoices ? undefined : id, staff, scoreVoice, firstPitch }] of parts.entries()) {
    await button.click();
    const completed = await page.waitForFunction((index) => {
      const { dataset } = document.querySelector<HTMLButtonElement>("#part-solo")!;
      return dataset.done === String(index) ? dataset.result : undefined;
    }, index + 1);
    const result: { error?: string; notes: ScheduledNote[]; starts: OscillatorStart[]; rejectsOtherPart: boolean } =
      JSON.parse((await completed.jsonValue())!);
    await completed.dispose();
    assert.equal(result.error, undefined, name);
    assert.ok(result.notes.length > 0 && result.notes.every((note) => note.partId === partId && note.voiceId === id &&
      note.staff === staff && (scoreVoice === undefined || note.scoreVoice === scoreVoice)), name);
    assert.equal(result.notes[0].startSeconds, 0, `${name} solo should start at its own entrance`);
    assert.equal(result.rejectsOtherPart, true, `${name} solo should expose only its own bus`);
    assert.equal(result.starts.length, result.notes.length, name);
    if (firstPitch) {
      const sounding = firstPitch.written + firstPitch.transpose;
      assert.equal(result.notes[0].midiPitch, sounding, `${name} must report the sounding pitch from the written transposition`);
      assert.ok(Math.abs(result.starts[0].frequency - 440 * 2 ** ((sounding - 69) / 12)) < 0.001,
        `${name} oscillator must sound at the transposed frequency`);
    }
    for (const [noteIndex, note] of result.notes.entries()) {
      const oscillator = result.starts[noteIndex];
      assert.equal(oscillator.onset, note.audioStartTime, name);
      assert.equal(oscillator.end, note.audioEndTime, name);
      assert.equal(Math.round(69 + 12 * Math.log2(oscillator.frequency / 440)), note.midiPitch, name);
      assert.equal(oscillator.voiceGain, 0, `${name} must start muted`);
      assert.equal(oscillator.voicePan, index % 2 === 0 ? -1 : 1, `${name} must start panned`);
    }
  }
  await button.evaluate((element) => element.remove());
}

export async function checkBrowserApi(browser: Browser, address: string, packageRoot: string): Promise<EnsembleAudioCase[]> {
  const imports = checkConsumerImport(packageRoot);
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  const waitForStatus = (status: string) => page.getByText(status, { exact: true }).waitFor();
  const movements: string[] = [];
  const slowPrelude = `**${fixturePath}dist/works/bwv847/prelude.js`;
  let releaseSlow!: () => void;
  const pending = new Promise<void>((resolve) => { releaseSlow = resolve; });
  try {
    await page.addInitScript(() => {
      window.jsBachApiAudio = { contexts: 0, pitches: [], truncated: 0, starts: [], notes: [], clock: () => 0 };
      const audio = window.jsBachApiAudio;
      const OriginalContext = AudioContext;
      window.AudioContext = class extends OriginalContext {
        constructor(options?: AudioContextOptions) {
          super(options);
          audio.contexts++;
          audio.clock = () => this.currentTime;
        }
      };
      const outputs = new WeakMap<AudioNode, AudioNode>();
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (this: AudioNode, destination: AudioNode | AudioParam) {
        if (destination instanceof AudioNode) outputs.set(this, destination);
        return Reflect.apply(connect, this, arguments);
      } as typeof connect;
      const start = OscillatorNode.prototype.start;
      const stop = OscillatorNode.prototype.stop;
      const stopTimes = new WeakMap<OscillatorNode, number>();
      const starts = new WeakMap<OscillatorNode, OscillatorStart>();
      OscillatorNode.prototype.start = function (when = 0) {
        start.call(this, when);
        audio.pitches.push(Math.round(69 + 12 * Math.log2(this.frequency.value / 440)));
        const next = outputs.get(this);
        const filtered = next instanceof BiquadFilterNode;
        const envelope = filtered ? outputs.get(next) : next;
        const voice = envelope && outputs.get(envelope);
        const panner = voice && outputs.get(voice);
        const voiceGain = voice instanceof GainNode ? voice.gain.value : undefined;
        const voicePan = panner instanceof StereoPannerNode ? panner.pan.value : undefined;
        if (panner instanceof StereoPannerNode) audio.readPan = () => panner.pan.value;
        const started = { type: this.type, filtered, frequency: this.frequency.value, onset: when,
          scheduledAt: this.context.currentTime, voiceGain, voicePan };
        starts.set(this, started);
        audio.starts.push(started);
      };
      OscillatorNode.prototype.stop = function (when = 0) {
        stop.call(this, when);
        const started = starts.get(this);
        if (started) started.end ??= when;
        const previous = stopTimes.get(this);
        if (previous !== undefined && when < previous) audio.truncated++;
        stopTimes.set(this, when);
      };
    });
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      const prefix = `${fixturePath}dist/works/`;
      if (path.startsWith(prefix)) movements.push(path.slice(prefix.length));
    });
    await page.route(`**${fixturePath}**`, async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path !== fixturePath) {
        assert.match(path, /^\/browser-api-check\/dist\/[\w./-]+\.(?:js|json)$/);
        await route.fulfill({ path: join(packageRoot, path.slice(fixturePath.length)),
          contentType: path.endsWith(".json") ? "application/json" : "text/javascript" });
        return;
      }
      await route.fulfill({ contentType: "text/html", body: `<!doctype html>
        <button id="signature">B–A–C–H</button><button id="stop-signature">Play and stop B–A–C–H</button>
        <button id="prelude">Prelude</button><button id="kirnberger">Kirnberger III harpsichord</button>
        <button id="vallotti">Vallotti harpsichord</button>
        <button id="bass">Bass</button><button id="slow">Slow</button>
        <button id="scheduled">Schedule and stop</button><button id="invalid-mute">Check invalid mute</button>
        <button id="seek">Seek with tempo and transposition</button><button id="invalid-mix">Check invalid playback options</button>
        <button id="rejecting">Reject callback</button>
        <button id="inspect">Inspect fugue</button><button id="stop">Stop</button><output id="status"></output>
        <script type="importmap">${JSON.stringify({ imports })}</script>
        <script type="module">
          import { signature } from ${JSON.stringify(packageName)};
          import { play, stop, getVoices, getPerformance } from ${JSON.stringify(libraryName)};
          const element = id => document.getElementById(id);
          const status = element("status");
          const audio = window.jsBachApiAudio;
          async function expectRangeError(action) {
            try { await action(); }
            catch (error) {
              if (error instanceof RangeError) return;
              throw error;
            }
            throw new Error("Expected a RangeError");
          }
          function bind(id, start, finish) {
            element(id).onclick = async () => {
              try {
                const playback = await start();
                // Stop just after scheduling so this check does not depend on browser-driver timing.
                finish?.(playback);
                status.textContent = "Started " + id;
              }
              catch (error) { status.textContent = error.name; }
            };
          }
          bind("signature", signature);
          bind("stop-signature", signature, stop);
          bind("prelude", () => play("bwv846"), stop);
          bind("kirnberger", () => play("bwv846", {
            startSeconds: 0.25, temperament: "kirnberger-iii", a4: 415, instrument: "harpsichord",
          }), stop);
          bind("vallotti", () => play("bwv846", {
            startSeconds: 0.25, temperament: "vallotti", a4: 415, instrument: "harpsichord",
          }), stop);
          bind("bass", () => play("bwv846", { movement: "fugue", voice: "Bass" }), handle => {
            handle.setVoiceMuted("Bass", true);
            handle.setVoiceMuted("bass", false);
            handle.stop();
          });
          bind("scheduled", async () => {
            const options = { movement: "fugue", voice: "bass", muted: ["Bass"] };
            const { notes } = await getPerformance("bwv846", options);
            const [first, second] = notes.filter(({ voiceId }) => voiceId === "bass");
            audio.expected = { ...first, startSeconds: 0, endSeconds: first.endSeconds - first.startSeconds };
            audio.nextStartSeconds = second.startSeconds - first.startSeconds;
            await new Promise((resolve, reject) => {
              let handle;
              play("bwv846", { ...options, onNote(note) {
                audio.notes.push(note);
                try {
                  handle.setVoiceMuted("Bass", false);
                  stop();
                  resolve();
                } catch (error) { reject(error); }
              } }).then(playback => { handle = playback; }, reject);
            });
          });
          bind("invalid-mute", async () => {
            const options = { movement: "fugue", voice: "Bass" };
            await expectRangeError(() => play("bwv846", { movement: "fugue", muted: ["Missing"] }));
            await expectRangeError(() => play("bwv846", { ...options, muted: ["Alto"] }));
            const handle = await play("bwv846", options);
            try { await expectRangeError(() => handle.setVoiceMuted("alto", true)); }
            finally { handle.stop(); }
          });
          bind("seek", async () => {
            const options = { movement: "fugue", voice: "Bass" };
            const { notes } = await getPerformance("bwv846", options);
            const first = notes.find(({ voiceId }) => voiceId === "bass");
            audio.expected = first;
            const startSeconds = (first.startSeconds + first.endSeconds) / 2;
            let handle;
            await new Promise((resolve, reject) => {
              play("bwv846", { ...options, startSeconds, tempoRate: ${seekTempoRate}, transpose: ${seekTranspose},
                temperament: "werckmeister-iii", instrument: "harpsichord", pan: { Bass: -0.75 }, onNote(note) {
                audio.notes.push(note);
                if (audio.notes.length === 1) {
                  try { handle.setVoicePan("bass", 0.5); resolve(); }
                  catch (error) { reject(error); }
                }
              } }).then(playback => {
                handle = playback;
                audio.seek = { startSeconds, position: handle.position };
              }, reject);
            });
          });
          bind("invalid-mix", async () => {
            const options = { movement: "fugue", voice: "bass" };
            await expectRangeError(() => play("bwv846", { ...options, pan: { Alto: 0 } }));
            await expectRangeError(() => play("bwv846", { ...options, pan: { Bass: Infinity } }));
            await expectRangeError(() => play("bwv846", { ...options, pan: { bass: 2, Bass: 0 } }));
            await expectRangeError(() => play("bwv846", { ...options, startSeconds: -1 }));
            await expectRangeError(() => play("bwv846", { ...options, startSeconds: 1000 }));
            for (const tempoRate of [0, 0.49, 2.01, Infinity, NaN]) {
              await expectRangeError(() => play("bwv846", { ...options, tempoRate }));
            }
            for (const transpose of [-13, 13, 0.5, Infinity, NaN]) {
              await expectRangeError(() => play("bwv846", { ...options, transpose }));
            }
            await expectRangeError(() => play("bwv846", { ...options, temperament: "meantone" }));
            await expectRangeError(() => play("bwv846", { ...options, instrument: "unknown" }));
            for (const a4 of [379.99, 500.01, Infinity, "415"]) {
              await expectRangeError(() => play("bwv846", { ...options, a4 }));
            }
            const handle = await play("bwv846", { ...options, pan: { bass: -1 } });
            try {
              handle.setVoicePan("Bass", 1);
              await expectRangeError(() => handle.setVoicePan("Alto", 0));
              await expectRangeError(() => handle.setVoicePan("bass", 1.1));
              await expectRangeError(() => handle.setVoicePan("bass", NaN));
            } finally { handle.stop(); }
          });
          bind("rejecting", async () => {
            const failure = new Error("Scheduled callback rejected");
            const handle = await play("bwv846", { movement: "fugue", voice: "Bass", async onNote(note) {
              audio.notes.push(note);
              if (audio.notes.length === 1) throw failure;
            } });
            audio.callbackPosition = () => handle.position();
            window.addEventListener("error", event => {
              if (event.error === failure) {
                audio.callbackFailure = { position: handle.position(), audioTime: audio.clock(),
                  callbacks: audio.notes.length, oscillators: audio.starts.length };
              }
            }, { once: true });
          });
          bind("inspect", async () => {
            const options = { movement: "fugue" };
            const [voices, timeline] = await Promise.all([getVoices("bwv846", options), getPerformance("bwv846", options)]);
            if (voices.length !== 4 || !timeline.notes.some(({ voiceId }) => voiceId === "bass")) throw new Error("Missing voices");
          });
          bind("slow", () => play("bwv847"));
          element("stop").onclick = () => { stop(); status.textContent = "Stopped"; };
          status.textContent = "Ready";
        </script>` });
    });
    await page.goto(new URL(fixturePath, address).href);
    await waitForStatus("Ready");
    assert.equal(await page.evaluate(() => window.jsBachApiAudio.contexts), 0, "Import created an AudioContext");
    assert.deepEqual(movements, [], "Import loaded playback data");

    await page.locator("#signature").click();
    await waitForStatus("Started signature");
    await page.waitForFunction(() => {
      const { starts, clock } = window.jsBachApiAudio;
      const end = starts[3]?.end;
      return end !== undefined && clock() >= end;
    });
    const motif = await page.evaluate(() => {
      const { pitches, starts } = window.jsBachApiAudio;
      return { pitches, starts };
    });
    assert.deepEqual(motif.pitches, [70, 69, 72, 71], "B–A–C–H should play B♭4, A4, C5 and B♮4 in order");
    for (const [index, note] of motif.starts.entries()) {
      const expected = 440 * 2 ** ((motif.pitches[index] - 69) / 12);
      assert.ok(Math.abs(note.frequency - expected) < 0.001 && note.type === "triangle" && !note.filtered,
        "The signature should use the default synthesized triangle and tuning");
      assert.ok(note.end !== undefined && note.end > note.onset, "Every signature note must have a positive duration");
      if (index > 0) assert.ok(note.onset >= motif.starts[index - 1].end!, "Signature notes should sound in sequence");
    }

    await page.evaluate(() => {
      window.jsBachApiAudio.pitches = [];
      window.jsBachApiAudio.starts = [];
      window.jsBachApiAudio.truncated = 0;
    });
    await page.locator("#stop-signature").click();
    await waitForStatus("Started stop-signature");
    const canceledOnset = await page.evaluate(() => window.jsBachApiAudio.starts[0].onset);
    await page.waitForFunction((end) => window.jsBachApiAudio.clock() >= end,
      canceledOnset + motif.starts[3].end! - motif.starts[0].onset);
    assert.deepEqual(await page.evaluate(() => window.jsBachApiAudio.pitches), [70], "stop() should prevent the remaining motif notes");
    assert.equal(await page.evaluate(() => window.jsBachApiAudio.truncated), 1, "stop() should truncate the first motif oscillator");
    assert.deepEqual(movements, [], "Playing the signature should require no movement payload");
    await page.evaluate(() => {
      window.jsBachApiAudio.pitches = [];
      window.jsBachApiAudio.starts = [];
      window.jsBachApiAudio.truncated = 0;
    });

    await page.locator("#prelude").click();
    await waitForStatus("Started prelude");
    const defaultC4 = await page.evaluate(() => window.jsBachApiAudio.starts[0]);
    assert.ok(defaultC4 && Math.abs(defaultC4.frequency - 440 * 2 ** (-9 / 12)) < 0.001,
      "The prelude should default to 12-TET at A4 = 440 Hz");
    assert.equal(defaultC4.type, "triangle", "The prelude should still default to a triangle oscillator");
    assert.equal(defaultC4.filtered, false, "The default triangle should bypass the pluck's filter");
    assert.deepEqual(movements, ["bwv846/prelude.js"]);
    assert.ok(await page.evaluate(() => window.jsBachApiAudio.truncated > 0), "stop() should stop scheduled oscillators");

    await page.evaluate(() => { window.jsBachApiAudio.starts = []; });
    await page.locator("#kirnberger").click();
    await waitForStatus("Started kirnberger");
    const [c4, e4] = await page.evaluate(() => window.jsBachApiAudio.starts);
    // C to A spans three fifths at one quarter syntonic comma each. C to E is pure.
    const kirnbergerC4 = 415 * (16 / 27) * (81 / 80) ** (3 / 4);
    assert.ok(Math.abs(c4.frequency - kirnbergerC4) < 0.001, "Kirnberger III C4 should use A4 = 415 Hz");
    assert.ok(Math.abs(e4.frequency - kirnbergerC4 * 5 / 4) < 0.001, "Kirnberger III should sound a pure C4–E4 third");
    assert.deepEqual([c4.type, e4.type], ["custom", "custom"], "The prelude should use the synthesized pluck");
    assert.ok(c4.filtered && e4.filtered, "The harpsichord should filter both notes");

    await page.evaluate(() => { window.jsBachApiAudio.starts = []; });
    await page.locator("#vallotti").click();
    await waitForStatus("Started vallotti");
    const [vallottiC, vallottiE] = await page.evaluate(() => window.jsBachApiAudio.starts);
    const comma = (3 / 2) ** 12 / 2 ** 7;
    // C to A spans three narrowed fifths and A to E spans one.
    const vallottiC4 = 415 * (16 / 27) * comma ** (3 / 6);
    const vallottiE4 = 415 * (3 / 4) / comma ** (1 / 6);
    assert.ok(Math.abs(vallottiC.frequency - vallottiC4) < 0.001, "Vallotti C4 should use A4 = 415 Hz");
    assert.ok(Math.abs(vallottiE.frequency - vallottiE4) < 0.001, "Vallotti E4 should use one narrowed fifth from A");
    assert.deepEqual(movements, ["bwv846/prelude.js"]);

    await page.evaluate(() => { window.jsBachApiAudio.pitches = []; window.jsBachApiAudio.truncated = 0; });
    await page.locator("#inspect").click();
    await waitForStatus("Started inspect");
    assert.deepEqual(movements, ["bwv846/prelude.js", "bwv846/fugue.js"]);
    assert.equal(await page.evaluate(() => window.jsBachApiAudio.pitches.length), 0, "Queries should not schedule audio");
    await page.locator("#bass").click();
    await waitForStatus("Started bass");
    assert.equal(await page.evaluate(() => window.jsBachApiAudio.pitches[0]), 48, "BWV 846 fugue bass starts at C3");
    assert.equal(await page.evaluate(() => window.jsBachApiAudio.contexts), 1, "Playback should reuse its AudioContext");
    assert.deepEqual(movements, ["bwv846/prelude.js", "bwv846/fugue.js"]);
    assert.ok(await page.evaluate(() => window.jsBachApiAudio.truncated > 0), "Stopping the handle should stop scheduled oscillators");

    await page.evaluate(() => {
      window.jsBachApiAudio.starts = [];
      window.jsBachApiAudio.truncated = 0;
    });
    await page.locator("#scheduled").click();
    await waitForStatus("Started scheduled");
    const scheduled = await page.evaluate(() => {
      const { notes, starts, nextStartSeconds, expected, truncated } = window.jsBachApiAudio;
      return { notes, starts, nextStartSeconds, expected, truncated };
    });
    assert.equal(scheduled.notes.length, 1);
    assert.equal(scheduled.starts.length, 1);
    const [{ audioStartTime, audioEndTime, ...event }] = scheduled.notes;
    const [{ onset, scheduledAt, end, voiceGain }] = scheduled.starts;
    assert.deepEqual(event, scheduled.expected, "The callback should report the rebased solo timeline");
    assert.equal(audioStartTime, onset);
    assert.equal(audioEndTime, end);
    assert.ok(audioStartTime - scheduledAt < 0.15, "onNote should follow the scheduler's lookahead");
    assert.equal(voiceGain, 0, "The voice should already have zero gain when its first oscillator is scheduled");
    assert.equal(scheduled.truncated, 1, "stop() from onNote should truncate the scheduled oscillator");
    assert.ok(scheduled.nextStartSeconds && scheduled.nextStartSeconds > 0);
    await page.waitForFunction((past) => window.jsBachApiAudio.clock() >= past, audioStartTime + scheduled.nextStartSeconds);
    assert.equal(await page.evaluate(() => window.jsBachApiAudio.notes.length), 1, "No callbacks should fire after stop()");
    assert.equal(await page.evaluate(() => window.jsBachApiAudio.starts.length), 1, "No oscillators should start after stop()");

    await page.locator("#invalid-mute").click();
    await waitForStatus("Started invalid-mute");

    await page.evaluate(() => {
      window.jsBachApiAudio.notes = [];
      window.jsBachApiAudio.starts = [];
      window.jsBachApiAudio.pitches = [];
      window.jsBachApiAudio.readPan = undefined;
    });
    await page.locator("#seek").click();
    await waitForStatus("Started seek");
    const seek = await page.evaluate(() => {
      const { notes, starts, pitches, expected, seek } = window.jsBachApiAudio;
      return { note: notes[0], oscillator: starts[0], pitch: pitches[0], expected, start: seek!.startSeconds };
    });
    const { audioStartTime: seekOnset, audioEndTime: seekEnd, ...seekEvent } = seek.note;
    assert.ok(seek.expected);
    assert.deepEqual(seekEvent, { ...seek.expected, midiPitch: seek.expected.midiPitch + seekTranspose },
      "A transformed solo seek must report the sounding pitch on the original movement timeline");
    assert.equal(seekEvent.midiPitch, seek.pitch, "The callback must report the actual oscillator pitch");
    // The destination F3 is a pure fifth below C4, which is three tempered fifths from A4.
    const pythagoreanComma = (3 / 2) ** 12 / 2 ** 7;
    const werckmeisterF3 = 440 * (32 / 81) * pythagoreanComma ** (3 / 4);
    assert.ok(Math.abs(seek.oscillator.frequency - werckmeisterF3) < 0.001,
      "Werckmeister III should tune the transposed F3 at the default A4 = 440 Hz");
    assert.equal(seek.oscillator.type, "custom", "The transposed F3 should retain the harpsichord timbre");
    assert.equal(seekOnset, seek.oscillator.onset);
    assert.equal(seekEnd, seek.oscillator.end);
    const seekAnchor = seekEnd - (seekEvent.endSeconds - seek.start) / seekTempoRate;
    assert.ok(Math.abs(seekOnset - Math.max(seekAnchor, seek.oscillator.scheduledAt)) < 0.015,
      "A note spanning the seek point should start on the new audio anchor, or immediately if scheduling is late");
    assert.equal(seek.oscillator.voicePan, -0.75, "The panner must apply the initial value before the oscillator starts");
    await page.waitForFunction(({ anchor, start, rate }) => {
      const { clock, seek, readPan } = window.jsBachApiAudio;
      const elapsed = clock() - anchor;
      return elapsed >= 0.05 && Math.abs(seek!.position() - start - elapsed * rate) < 0.015 &&
        Math.abs((readPan?.() ?? 0) - 0.5) < 0.01;
    }, { anchor: seekAnchor, start: seek.start, rate: seekTempoRate });
    await page.locator("#invalid-mix").click();
    await waitForStatus("Started invalid-mix");

    await page.evaluate(() => {
      window.jsBachApiAudio.notes = [];
      window.jsBachApiAudio.starts = [];
    });
    const [uncaught] = await Promise.all([page.waitForEvent("pageerror"), page.locator("#rejecting").click()]);
    assert.equal(uncaught.message, "Scheduled callback rejected");
    await waitForStatus("Started rejecting");
    const failure = await page.evaluate(() => window.jsBachApiAudio.callbackFailure);
    assert.ok(failure, "The original rejection should surface as a browser error");
    assert.ok(failure.callbacks > 0);
    await page.waitForFunction((past) => window.jsBachApiAudio.clock() >= past,
      failure.audioTime + scheduled.nextStartSeconds);
    assert.deepEqual(await page.evaluate(() => {
      const { notes, starts, callbackPosition } = window.jsBachApiAudio;
      return { callbacks: notes.length, oscillators: starts.length, position: callbackPosition?.() };
    }), { callbacks: failure.callbacks, oscillators: failure.oscillators, position: failure.position },
    "An async callback rejection should stop scheduling and freeze the playback handle");

    await page.route(slowPrelude, async (route) => { await pending; await route.fallback(); }, { times: 1 });
    const [held] = await Promise.all([page.waitForRequest(slowPrelude), page.locator("#slow").click()]);
    await page.locator("#stop").click();
    await waitForStatus("AbortError");
    const played = await page.evaluate(() => window.jsBachApiAudio.pitches.length);
    releaseSlow();
    await page.evaluate(async (url) => { await import(url); }, held.url());
    assert.equal(await page.evaluate(() => window.jsBachApiAudio.pitches.length), played, "A canceled import started playback");
    assert.deepEqual(movements, ["bwv846/prelude.js", "bwv846/fugue.js", "bwv847/prelude.js"]);
    await checkRenderedPanLevels(page);
    await checkRenderedInstruments(page);
    await checkLongHarpsichordDecay(page, imports[libraryName]);
    await checkTransposedPart(page);
    const ensemble = await checkEnsembleAudio(page);
    for (const score of [concerto, largo, allegro, kyrie, organ, ...catalogueAudioCases()]) {
      await checkPartSolos(page, imports[libraryName], score);
      ensemble.push(await checkOrchestralAudio(page, imports[libraryName], score));
    }
    return ensemble;
  } finally {
    releaseSlow();
    await page.close();
  }
}
