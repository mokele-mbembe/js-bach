import assert from "node:assert/strict";
import type { Page } from "playwright";
import type { Instrument, ScheduledNote } from "../src/oscillator-player.js";

export interface EnsembleAudioCase {
  readonly scenario: string;
  readonly voiceCount: number;
  readonly oscillatorCount: number;
  readonly peak: number;
}

/** Render the packaged scheduler on Chromium's real Web Audio graph. */
export async function checkEnsembleAudio(page: Page): Promise<EnsembleAudioCase[]> {
  const results = await page.evaluate(async () => {
    const url = new URL("./dist/src/oscillator-player.js", location.href).href;
    const { playPerformance } = await import(url) as typeof import("../src/oscillator-player.js");
    const sampleRate = 48_000;
    const durationSeconds = 0.6;

    async function render(scenario: string, voiceCount: number, instrument: Instrument) {
      const changing = scenario === "seek, mute and pan";
      const fallback = scenario === "no panner or compressor";
      const hardLeft = scenario === "hard left without compressor";
      const seek = changing ? 0.18 : 0;
      const tempoRate = changing ? 1.5 : 1;
      const end = 0.05 + (durationSeconds - seek) / tempoRate;
      const context = new OfflineAudioContext(2, Math.ceil((end + 0.12) * sampleRate), sampleRate);
      const nodes: AudioNode[] = [];
      const disconnected = new Set<AudioNode>();
      const oscillatorEnds: Promise<void>[] = [];
      const oscillators: OscillatorNode[] = [];
      const compressors: DynamicsCompressorNode[] = [];
      const track = <Node extends AudioNode>(node: Node): Node => {
        nodes.push(node);
        const disconnect = node.disconnect;
        node.disconnect = function () {
          disconnected.add(node);
          Reflect.apply(disconnect, node, arguments);
        } as typeof disconnect;
        return node;
      };
      const createOscillator = context.createOscillator.bind(context);
      const createGain = context.createGain.bind(context);
      const createFilter = context.createBiquadFilter.bind(context);
      const createPanner = context.createStereoPanner.bind(context);
      const createCompressor = context.createDynamicsCompressor.bind(context);
      context.createGain = () => track(createGain());
      context.createBiquadFilter = () => track(createFilter());
      context.createOscillator = () => {
        const oscillator = track(createOscillator());
        oscillators.push(oscillator);
        oscillatorEnds.push(new Promise<void>((resolve) => {
          oscillator.addEventListener("ended", () => resolve(), { once: true });
        }));
        return oscillator;
      };
      if (fallback) Object.defineProperty(context, "createStereoPanner", { value: undefined });
      else context.createStereoPanner = () => track(createPanner());
      if (fallback || hardLeft) {
        Object.defineProperty(context, "createDynamicsCompressor", { value: undefined });
      } else {
        context.createDynamicsCompressor = () => {
          const compressor = track(createCompressor());
          compressors.push(compressor);
          return compressor;
        };
      }

      const ids = Array.from({ length: voiceCount }, (_, index) => `part-${index}`);
      const right = ids.filter((_, index) => index % 2 === 1);
      const left = ids.filter((_, index) => index % 2 === 0);
      const pan = changing || hardLeft
        ? Object.fromEntries(ids.map((id, index) => [id, hardLeft || index % 2 === 0 ? -1 : 1])) : undefined;
      const performance = { durationSeconds, notes: ids.flatMap((voiceId) => Array.from({ length: 2 }, () => ({
        midiPitch: 68, voice: "1", voiceId, partId: `score-${voiceId}`, startSeconds: 0, endSeconds: durationSeconds,
      }))) };
      const scheduled: ScheduledNote[] = [];
      let ended = 0;
      let pump: (() => void) | undefined;
      const setInterval = window.setInterval;
      // Offline rendering can outpace wall-clock timers. Drive the scheduler at
      // its initial and final audio times while rendering the graph normally.
      window.setInterval = ((callback: () => void) => {
        pump = callback;
        return -1;
      }) as typeof window.setInterval;
      let playback;
      try {
        playback = playPerformance(context as unknown as AudioContext, performance, () => { ended++; }, ids, {
          onNote: (note) => scheduled.push(note), startSeconds: seek, tempoRate, transpose: 1, a4: 432.25, instrument,
          muted: changing ? right : undefined, pan,
        });
      } finally {
        window.setInterval = setInterval;
      }
      const updates: Promise<void>[] = [];
      const positions: { actual: number; expected: number }[] = [];
      if (changing) {
        updates.push(context.suspend(0.12).then(async () => {
          for (const id of right) playback.setVoiceMuted(id, false);
          for (const id of left) playback.setVoiceMuted(id, true);
          positions.push({ actual: playback.position(), expected: seek + (context.currentTime - 0.05) * tempoRate });
          await context.resume();
        }));
        updates.push(context.suspend(0.2).then(async () => {
          for (const id of left) playback.setVoiceMuted(id, false);
          for (const id of ids) playback.setVoicePan(id, 0);
          await context.resume();
        }));
        updates.push(context.suspend(0.28).then(async () => {
          playback.stop();
          await context.resume();
        }));
      }
      try {
        pump?.();
        const [audio] = await Promise.all([context.startRendering(), ...updates]);
        await Promise.all(oscillatorEnds);
        pump?.();
        const channels = [audio.getChannelData(0), audio.getChannelData(1)];
        const pcmPeak = (from: number, to: number) => channels.map((channel) =>
          channel.subarray(Math.floor(from * sampleRate), Math.floor(to * sampleRate)).reduce((peak, amplitude) =>
            Math.max(peak, Math.abs(amplitude)), 0));
        return {
          scenario, voiceCount, oscillatorCount: oscillators.length, compressorCount: compressors.length,
          firstFrequency: oscillators[0].frequency.value, scheduled, expectedAudioEnd: end, positions, ended,
          disconnected: disconnected.size, nodes: nodes.length,
          peak: Math.max(...pcmPeak(0, audio.duration)),
          initial: pcmPeak(0.08, 0.1), swapped: pcmPeak(0.16, 0.19), recentered: pcmPeak(0.24, 0.275),
          silence: pcmPeak(changing ? 0.31 : end + 0.02, audio.duration),
        };
      } finally {
        playback.stop();
      }
    }

    return [
      await render("centered triangle", 15, "triangle"),
      await render("seek, mute and pan", 25, "triangle"),
      await render("centered harpsichord", 25, "harpsichord"),
      await render("hard left without compressor", 25, "triangle"),
      await render("no panner or compressor", 25, "triangle"),
    ];
  });

  for (const result of results) {
    const { scenario, voiceCount, oscillatorCount, compressorCount, peak, firstFrequency, scheduled, expectedAudioEnd, ended } = result;
    assert.equal(oscillatorCount, voiceCount * 2, `${scenario} must retain all doubled voices`);
    assert.equal(compressorCount, ["hard left without compressor", "no panner or compressor"].includes(scenario) ? 0 : 1, scenario);
    assert.equal(firstFrequency, 432.25, `${scenario} must apply the custom A4 to the transposed pitch`);
    assert.equal(scheduled.length, oscillatorCount, scenario);
    assert.ok(scheduled.every((note) => note.midiPitch === 69 && note.startSeconds === 0 && note.endSeconds === 0.6 &&
      note.partId === `score-${note.voiceId}` && note.scoreVoice === "1" &&
      note.audioStartTime === 0.05 && Math.abs(note.audioEndTime - expectedAudioEnd) < 1e-12),
    `${scenario} must keep score and audio clock coordinates`);
    assert.ok(peak > 0.06 && peak < 0.9, `${scenario} PCM peak ${peak} must leave headroom`);
    assert.deepEqual(result.silence, [0, 0], `${scenario} must release without a sustained tail`);
    assert.equal(result.disconnected, result.nodes, `${scenario} must disconnect every created node`);
    if (scenario === "seek, mute and pan") {
      assert.equal(ended, 0);
      assert.equal(result.positions.length, 1);
      assert.equal(result.positions[0].actual, result.positions[0].expected);
      assert.ok(result.initial[0] > 0.06 && result.initial[1] < 1e-5, "Initial mute must leave only the left channel");
      assert.ok(result.swapped[1] > 0.06 && result.swapped[0] < 1e-5, "Live mute must leave only the right channel");
      assert.ok(result.recentered.every((level) => level > 0.06) &&
        Math.abs(result.recentered[0] / result.recentered[1] - 1) < 0.025, "Live recentering must restore both channels");
    } else {
      assert.equal(ended, 1);
      if (scenario === "hard left without compressor") {
        assert.ok(result.initial[0] > 0.06 && result.initial[1] < 1e-5, "Hard pan must isolate the left channel without compression");
      } else {
        assert.ok(Math.abs(result.initial[0] / result.initial[1] - 1) < 0.001, `${scenario} must preserve centered stereo`);
      }
    }
  }
  return results.map(({ scenario, voiceCount, oscillatorCount, peak }) => ({ scenario, voiceCount, oscillatorCount, peak }));
}
