import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { CompactMovementAsset } from "../src/asset-player.js";
import type { BrowserPlayer } from "../src/browser-player.js";
import type { Voice } from "../src/playback-asset.js";
import type { EnsembleAudioCase } from "./ensemble-audio-check.js";

interface OrchestralPart extends Voice {
  notes: number;
  firstPitch?: { written: number; transpose: number };
}

export interface OrchestralScore {
  workId: string;
  movementId: string;
  label: string;
  durationSeconds: number;
  parts: readonly OrchestralPart[];
  /** Named voice groups in a single-part score have no separate part IDs. */
  manualVoices?: boolean;
  soloNotes?: number;
  usesCompressor?: boolean;
}

export const concerto: OrchestralScore = {
  workId: "bwv1043", movementId: "vivace", label: "BWV 1043 Vivace", durationSeconds: 211.2,
  parts: [
    { id: "P1", name: "Solo Violin I", notes: 860 },
    { id: "P2", name: "Solo Violin II", notes: 850 },
    { id: "P3", name: "Violin I", notes: 384 },
    { id: "P4", name: "Violin II", notes: 439 },
    { id: "P5", name: "Viola", notes: 401 },
    { id: "P6", name: "Continuo", notes: 557 },
  ],
};

export const largo: OrchestralScore = {
  workId: "bwv1043", movementId: "largo-ma-non-tanto", label: "BWV 1043 Largo ma non tanto", durationSeconds: 300,
  parts: [
    { id: "P1", name: "Solo Violin I", notes: 595, firstPitch: { written: 84, transpose: 0 } },
    { id: "P2", name: "Solo Violin II", notes: 639, firstPitch: { written: 77, transpose: 0 } },
    { id: "P3", name: "Violin I", notes: 218 },
    { id: "P4", name: "Violin II", notes: 217 },
    { id: "P5", name: "Viola", notes: 212 },
    { id: "P6", name: "Continuo", notes: 387 },
  ],
};

export const allegro: OrchestralScore = {
  workId: "bwv1043", movementId: "allegro", label: "BWV 1043 Allegro", durationSeconds: 212.0909090909091,
  parts: [
    { id: "P1", name: "Solo Violin I", notes: 1424, firstPitch: { written: 74, transpose: 0 } },
    { id: "P2", name: "Solo Violin II", notes: 1319, firstPitch: { written: 74, transpose: 0 } },
    { id: "P3", name: "Violin I", notes: 694 },
    { id: "P4", name: "Violin II", notes: 511 },
    { id: "P5", name: "Viola", notes: 475 },
    { id: "P6", name: "Continuo", notes: 666 },
  ],
};

export const kyrie: OrchestralScore = {
  workId: "bwv232", movementId: "kyrie-eleison-ii", label: "BWV 232 Kyrie eleison II", durationSeconds: 164.65116279069767,
  parts: [
    { id: "P1", name: "Traverso 1", notes: 212 },
    { id: "P2", name: "Traverso 2", notes: 212 },
    // The original MusicXML's first pitched notes in P3 m.11 and P4 m.9 are E5 and A4.
    { id: "P3", name: "Oboe d’amore 1", notes: 212, firstPitch: { written: 76, transpose: -3 } },
    { id: "P4", name: "Oboe d’amore 2", notes: 225, firstPitch: { written: 69, transpose: -3 } },
    { id: "P5", name: "Bassoon", notes: 221 },
    { id: "P6", name: "Violin 1", notes: 212 },
    { id: "P7", name: "Violin 2", notes: 225 },
    { id: "P8", name: "Viola", notes: 275 },
    { id: "P9", name: "Soprano", notes: 213 },
    { id: "P10", name: "Alto", notes: 228 },
    { id: "P11", name: "Tenor", notes: 279 },
    { id: "P12", name: "Bass", notes: 220 },
    { id: "P13", name: "Continuo", notes: 321 },
  ],
};

export const organ: OrchestralScore = {
  workId: "bwv639", movementId: "chorale", label: "BWV 639 Ich ruf zu dir", durationSeconds: 172.8, usesCompressor: false,
  parts: [
    { id: "P1:1:1", name: "Manual 1 · voice 1", partId: "P1", staff: 1, role: "manual", scoreVoice: "1",
      notes: 97, firstPitch: { written: 72, transpose: 0 } },
    { id: "P1:2:5", name: "Manual 2 · voice 5", partId: "P1", staff: 2, role: "manual", scoreVoice: "5",
      notes: 287, firstPitch: { written: 56, transpose: 0 } },
    { id: "P1:3:9", name: "Pedal 3 · voice 9", partId: "P1", staff: 3, role: "pedal", scoreVoice: "9",
      notes: 143, firstPitch: { written: 29, transpose: 0 } },
  ],
};

export async function checkOrchestralAudio(page: Page, libraryEntry: string, score: OrchestralScore): Promise<EnsembleAudioCase> {
  const result = await page.evaluate(async ({ libraryEntry, workId, movementId }) => {
    const library = await import(libraryEntry) as BrowserPlayer;
    const url = (file: string) => new URL(`./dist/${file}`, location.href).href;
    const [{ default: asset }, { compileCompactMovement }, { playPerformance }] = await Promise.all([
      import(url(`works/${workId}/${movementId}.js`)) as Promise<{ default: CompactMovementAsset }>,
      import(url("src/compact-performance.js")) as Promise<typeof import("../src/compact-performance.js")>,
      import(url("src/oscillator-player.js")) as Promise<typeof import("../src/oscillator-player.js")>,
    ]);
    const voices = await library.getVoices(workId, { movement: movementId });
    const timeline = await library.getPerformance(workId, { movement: movementId });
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
              note.staff !== expected.staff ||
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
      const pumpFrames = sampleRate / 10;
      const renderQuantumFrames = 128;
      // Integer frame steps avoid drift to the exact end, where Chromium rejects suspend().
      for (let frame = pumpFrames; frame + renderQuantumFrames < context.length; frame += pumpFrames) {
        steps.push(context.suspend(frame / sampleRate).then(async () => {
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
  }, { libraryEntry, workId: score.workId, movementId: score.movementId });

  const { label, parts, durationSeconds } = score;
  assert.deepEqual(result.voices, parts.map(({ notes: _notes, firstPitch: _firstPitch, ...voice }) =>
    score.manualVoices ? voice : { ...voice, partId: voice.partId ?? voice.id }), label);
  assert.deepEqual(result.notes, parts.map(({ notes }) => notes), label);
  assert.ok(Math.abs(result.durationSeconds - durationSeconds) < 1e-9, `${label} must use its written tempo`);
  assert.equal(result.callbacks, score.soloNotes ?? parts.reduce((total, { notes }) => total + notes, 0), label);
  assert.equal(result.mismatches, 0, `Every ${label} note callback must preserve its part and both clocks`);
  assert.equal(result.compressorCount, Number(score.usesCompressor ?? true), `${label} compressor use`);
  assert.equal(result.ended, 1);
  assert.equal(result.openOscillators, 0);
  assert.ok(result.peak > 0.05 && result.peak < 0.9, `${label} PCM peak ${result.peak} must leave headroom`);
  assert.ok(result.stereoDelta < 1e-6, `Centered ${label} must render symmetrically`);
  assert.equal(result.tailPeak, 0, `${label} must be silent after the final release`);
  return {
    scenario: `${label}, full movement at 48 kHz`,
    voiceCount: result.voices.length,
    oscillatorCount: result.callbacks,
    peak: result.peak,
  };
}
