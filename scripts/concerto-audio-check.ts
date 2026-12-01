import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { CompactMovementAsset } from "../src/asset-player.js";
import type { BrowserPlayer } from "../src/browser-player.js";
import type { EnsembleAudioCase } from "./ensemble-audio-check.js";

export const concertoParts = [
  { id: "P1", name: "Solo Violin I", notes: 860 },
  { id: "P2", name: "Solo Violin II", notes: 850 },
  { id: "P3", name: "Violin I", notes: 384 },
  { id: "P4", name: "Violin II", notes: 439 },
  { id: "P5", name: "Viola", notes: 401 },
  { id: "P6", name: "Continuo", notes: 557 },
] as const;

export async function checkConcertoAudio(page: Page, libraryEntry: string): Promise<EnsembleAudioCase> {
  const result = await page.evaluate(async (libraryEntry) => {
    const library = await import(libraryEntry) as BrowserPlayer;
    const url = (file: string) => new URL(`./dist/${file}`, location.href).href;
    const [{ default: asset }, { compileCompactMovement }, { playPerformance }] = await Promise.all([
      import(url("works/bwv1043/vivace.js")) as Promise<{ default: CompactMovementAsset }>,
      import(url("src/compact-performance.js")) as Promise<typeof import("../src/compact-performance.js")>,
      import(url("src/oscillator-player.js")) as Promise<typeof import("../src/oscillator-player.js")>,
    ]);
    const voices = await library.getVoices("bwv1043");
    const timeline = await library.getPerformance("bwv1043", { movement: "vivace" });
    const performance = compileCompactMovement(asset);
    const sampleRate = 48_000;
    const start = 0.05;
    const duration = start + performance.durationSeconds + 0.1;
    const context = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
    const oscillators = new Set<OscillatorNode>();
    let ended = 0;
    let compressorCount = 0;
    const createOscillator = context.createOscillator.bind(context);
    const createCompressor = context.createDynamicsCompressor.bind(context);
    context.createOscillator = () => {
      const oscillator = createOscillator();
      oscillators.add(oscillator);
      oscillator.addEventListener("ended", () => { oscillators.delete(oscillator); }, { once: true });
      return oscillator;
    };
    context.createDynamicsCompressor = () => {
      compressorCount++;
      return createCompressor();
    };

    let pump: (() => void) | undefined;
    const setInterval = window.setInterval;
    // Offline rendering advances the audio clock independently of wall time.
    // Use audio-clock suspensions to run the actual lookahead scheduler.
    window.setInterval = ((callback: () => void) => {
      pump = callback;
      return -1;
    }) as typeof window.setInterval;
    let callbacks = 0;
    let mismatches = 0;
    let playback;
    try {
      playback = playPerformance(context as unknown as AudioContext, performance, () => { ended++; },
        voices.map(({ id }) => id), { onNote(note) {
          const expected = timeline.notes[callbacks++];
          if (!expected || note.partId !== expected.partId || note.voiceId !== expected.voiceId ||
              note.scoreVoice !== expected.scoreVoice || note.midiPitch !== expected.midiPitch ||
              note.startSeconds !== expected.startSeconds || note.endSeconds !== expected.endSeconds ||
              Math.abs(note.audioStartTime - start - expected.startSeconds) > 1e-9 ||
              Math.abs(note.audioEndTime - start - expected.endSeconds) > 1e-9) mismatches++;
        } });
    } finally {
      window.setInterval = setInterval;
    }
    try {
      pump?.();
      const steps: Promise<void>[] = [];
      for (let time = 0.1; time < duration; time += 0.1) {
        steps.push(context.suspend(time).then(async () => {
          pump?.();
          await context.resume();
        }));
      }
      const [audio] = await Promise.all([context.startRendering(), ...steps]);
      pump?.();
      const left = audio.getChannelData(0);
      const right = audio.getChannelData(1);
      let peak = 0;
      let stereoDelta = 0;
      let tailPeak = 0;
      const tail = Math.ceil((start + performance.durationSeconds + 0.03) * sampleRate);
      for (let sample = 0; sample < audio.length; sample++) {
        const amplitude = Math.max(Math.abs(left[sample]), Math.abs(right[sample]));
        peak = Math.max(peak, amplitude);
        stereoDelta = Math.max(stereoDelta, Math.abs(left[sample] - right[sample]));
        if (sample >= tail) tailPeak = Math.max(tailPeak, amplitude);
      }
      return {
        peak, stereoDelta, tailPeak, callbacks, mismatches, ended, compressorCount,
        openOscillators: oscillators.size,
        voices,
        durationSeconds: timeline.durationSeconds,
        notes: voices.map(({ id, partId }) =>
          timeline.notes.filter((note) => note.voiceId === id && note.partId === partId).length),
      };
    } finally {
      playback.stop();
    }
  }, libraryEntry);

  assert.deepEqual(result.voices, concertoParts.map(({ id, name }) => ({ id, name, partId: id })));
  assert.deepEqual(result.notes, concertoParts.map(({ notes }) => notes));
  assert.ok(Math.abs(result.durationSeconds - 211.2) < 1e-9, "Vivace must use the Mutopia reference tempo over 88 bars");
  assert.equal(result.callbacks, result.notes.reduce((total, notes) => total + notes, 0));
  assert.equal(result.mismatches, 0, "Every Vivace note callback must preserve its part and both clocks");
  assert.equal(result.compressorCount, 1, "The six real parts should use the ensemble protection bus");
  assert.equal(result.ended, 1);
  assert.equal(result.openOscillators, 0);
  assert.ok(result.peak > 0.05 && result.peak < 0.9, `Vivace PCM peak ${result.peak} must leave headroom`);
  assert.ok(result.stereoDelta < 1e-6, "Centered Vivace must render symmetrically");
  assert.equal(result.tailPeak, 0, "Vivace must be silent after the final release");
  return {
    scenario: "BWV 1043 Vivace, full movement at 48 kHz",
    voiceCount: result.voices.length,
    oscillatorCount: result.callbacks,
    peak: result.peak,
  };
}
