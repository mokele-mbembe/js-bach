import assert from "node:assert/strict";
import type { Browser, Page } from "playwright";

interface RollFill {
  color: string;
  opacity: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ScheduledOscillator {
  id: number;
  pitch: number;
  type: OscillatorType;
  frequency: number;
  bus: number | null;
  gain?: number;
  pan?: number;
  start: number;
  stops: number[];
}

declare global {
  interface Window {
    jsBachRollProbe: {
      time: number;
      pauseScheduler: boolean;
      fills: RollFill[];
      pitchLabels: Record<string, number>;
      oscillators: ScheduledOscillator[];
      gainChanges: { bus: number; target: number }[];
      initialPans: number[];
      panChanges: { panner: number; target: number }[];
    };
  }
}

async function startClock(page: Page): Promise<number> {
  await page.locator("#play").click();
  await page.getByText("Playing Fugue", { exact: true }).waitFor();
  await page.evaluate(() => { window.jsBachRollProbe.time++; });
  await page.waitForFunction(() => document.querySelector<HTMLProgressElement>("#progress")!.value > 0);
  return page.evaluate(() => window.jsBachRollProbe.time - document.querySelector<HTMLProgressElement>("#progress")!.value);
}

async function renderAt(page: Page, anchor: number, position: number, { tempoRate = 1, startSeconds = 0 } = {}): Promise<void> {
  await page.evaluate((time) => { window.jsBachRollProbe.time = time; }, anchor + (position - startSeconds) / tempoRate);
  await assertPosition(page, position);
}

async function assertPosition(page: Page, position: number): Promise<void> {
  await page.waitForFunction((target) =>
    Math.abs(document.querySelector<HTMLProgressElement>("#progress")!.value - target) < 1e-8, position);
  await assertPlayhead(page, position);
}

async function assertPlayhead(page: Page, position: number): Promise<void> {
  const { actual, expectedX } = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("#polyphony canvas")!;
    const progress = document.querySelector<HTMLProgressElement>("#progress")!;
    // The recorded fillRect arguments and the plot insets are in CSS pixels.
    const expectedX = 34 + (canvas.clientWidth - 34 - 8) * progress.value / progress.max;
    return { actual: window.jsBachRollProbe.fills.at(-1), expectedX };
  });
  assert.equal(actual?.color, "#f5f5eb", "The last Canvas fill should be the white playhead");
  assert.ok(Math.abs(actual.x - expectedX) <= 1,
    `Canvas playhead at ${actual.x}px should match the ${position}s transport position at ${expectedX}px`);
}

async function clickRollTime(page: Page, target: number): Promise<number> {
  const canvas = page.locator("#polyphony canvas");
  await canvas.scrollIntoViewIfNeeded();
  const plot = await canvas.evaluate((node: HTMLCanvasElement) => {
    const { left, top } = node.getBoundingClientRect();
    const duration = document.querySelector<HTMLProgressElement>("#progress")!.max;
    return { left: left + node.clientLeft + 34, width: node.clientWidth - 34 - 8,
      y: top + node.clientTop + node.clientHeight / 2, duration };
  });
  await page.mouse.click(plot.left + target / plot.duration * plot.width, plot.y);
  const position = await page.locator("#progress").evaluate((progress: HTMLProgressElement) => progress.value);
  assert.ok(Math.abs(position - target) <= plot.duration / plot.width, "A roll click should use the plot's time scale");
  await assertPlayhead(page, position);
  return position;
}

async function scheduledNote(page: Page, origin: number, pitch: number, onset: number, release: number) {
  const handle = await page.waitForFunction(({ pitch, start, end }) => {
    const matches = window.jsBachRollProbe.oscillators.filter((oscillator) =>
      oscillator.pitch === pitch && Math.abs(oscillator.start - start) < 1e-7 &&
      oscillator.stops.some((stop) => Math.abs(stop - end) < 1e-7),
    );
    return matches.length > 0 ? matches : false;
  }, { pitch, start: origin + onset, end: origin + release });
  const matches = await handle.jsonValue();
  await handle.dispose();
  assert.ok(matches);
  assert.equal(matches.length, 1, `Expected one MIDI ${pitch} oscillator for ${onset}–${release}s`);
  assert.equal(matches[0].stops.length, 1, `Expected one scheduled release for MIDI ${pitch}`);
  assert.notEqual(matches[0].bus, null, `Expected a voice gain bus for MIDI ${pitch}`);
  return matches[0];
}

async function takeGainChanges(page: Page) {
  return page.evaluate(() => window.jsBachRollProbe.gainChanges.splice(0));
}

async function voiceColors(page: Page): Promise<Map<string, string>> {
  const colors = await page.locator("#mute-choices label").evaluateAll((labels: HTMLLabelElement[]) =>
    labels.map((label): [string, string] => [
      label.querySelector("input")!.value,
      label.style.getPropertyValue("--voice-color"),
    ]));
  return new Map(colors);
}

async function stripe(page: Page, color: string, opacity: number): Promise<RollFill> {
  const fills = await page.evaluate((color) =>
    window.jsBachRollProbe.fills.filter((fill) => fill.color === color), color);
  assert.equal(fills.length, 1, `Expected one active stripe for ${color}`);
  assert.equal(fills[0].opacity, opacity);
  return fills[0];
}

async function assertNoHighlights(page: Page, colors: Map<string, string>): Promise<void> {
  const drawn = await page.evaluate(() => window.jsBachRollProbe.fills.map(({ color }) => color));
  for (const color of colors.values()) assert.ok(!drawn.includes(color), `Roll still has an active highlight for ${color}`);
}

async function checkPausedFallbackContrast(page: Page): Promise<void> {
  const { notes, background, colors } = await page.evaluate(async () => {
    const moduleUrl = new URL("./demo/piano-roll.js", location.href).href;
    const { createPianoRoll, createPianoRollPalette } = await import(moduleUrl) as typeof import("../demo/piano-roll.js");
    const canvas = document.createElement("canvas");
    canvas.style.width = "320px";
    canvas.style.height = "160px";
    document.body.append(canvas);
    try {
      const voiceIds = ["soprano", "alto", "tenor", "baritone", "bass", "mezzo", "one", "two", "three", "four", "five", "six"];
      const voiceColor = createPianoRollPalette(voiceIds);
      const roll = createPianoRoll(canvas);
      roll.setMovement({
        durationSeconds: 4, entries: [], voiceColor,
        notes: [
          { voiceId: "five", midiPitch: 61, startSeconds: 0.75, endSeconds: 1.75 },
          { voiceId: "six", midiPitch: 61, startSeconds: 2.25, endSeconds: 3.25 },
        ],
      });
      await new Promise<void>((resolve) => {
        const observer = new ResizeObserver(() => {
          observer.disconnect();
          requestAnimationFrame(() => resolve());
        });
        observer.observe(canvas);
      });
      const context = canvas.getContext("2d")!;
      // The sole C-sharp row is centered. Sample each note and an unpainted part of the same row.
      const pixelAt = (fraction: number) => Array.from(context.getImageData(
        Math.floor(canvas.width * fraction), Math.floor(canvas.height / 2), 1, 1,
      ).data.slice(0, 3));
      return { notes: [pixelAt(0.35), pixelAt(0.68)], background: pixelAt(0.9), colors: voiceIds.map(voiceColor) };
    } finally {
      canvas.remove();
    }
  });
  const luminance = (rgb: number[]) => {
    const [red, green, blue] = rgb.map((byte) => {
      const channel = byte / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  assert.equal(colors.length, new Set(colors).size, "The six fallback swatches must differ from all named swatches");
  const backgroundLight = luminance(background);
  for (const [index, note] of notes.entries()) {
    const noteLight = luminance(note);
    const contrast = (Math.max(noteLight, backgroundLight) + 0.05) / (Math.min(noteLight, backgroundLight) + 0.05);
    assert.ok(contrast >= 3, `Paused fallback color ${index + 5} on a black-key row should reach 3:1 contrast, got ${contrast.toFixed(2)}:1`);
    assert.notDeepEqual(note, [245, 245, 235], "The composited note must differ from the playhead");
  }
}

export async function checkPianoRoll(browser: Browser, address: string): Promise<void> {
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  const panel = page.locator("#polyphony");
  const altoMute = panel.getByText("Mute Alto", { exact: true });
  const progress = page.locator("#progress");
  const setLoopA = panel.locator("#loop-set-a");
  const setLoopB = panel.locator("#loop-set-b");
  const loopToggle = panel.locator("#loop-toggle");
  const loopRange = panel.locator("#loop-range");
  const stop = () => page.locator("#stop").click();
  const selectFugue = async (bwv: number) => {
    await page.locator("#works").getByText(new RegExp(`^BWV ${bwv} · `)).click();
    await panel.getByRole("heading", { name: `BWV ${bwv} fugue · piano roll` }).waitFor();
  };

  try {
    await page.addInitScript(() => {
      const probe: Window["jsBachRollProbe"] = {
        time: 0, pauseScheduler: false, fills: [], pitchLabels: {}, oscillators: [], gainChanges: [], initialPans: [], panChanges: [],
      };
      window.jsBachRollProbe = probe;
      const OriginalContext = AudioContext;
      // Advance the demo's actual playback clock without waiting through each movement.
      window.AudioContext = class extends OriginalContext {
        override get currentTime(): number { return probe.time; }
      };

      // Hold the 25 ms audio scheduler independently of animation frames when testing a loop boundary.
      const setInterval = window.setInterval;
      window.setInterval = ((callback: TimerHandler, delay?: number, ...args: unknown[]) => {
        if (delay !== 25 || typeof callback !== "function") return setInterval(callback, delay, ...args);
        return setInterval(() => { if (!probe.pauseScheduler) callback(...args); }, delay);
      }) as typeof setInterval;

      const outputs = new WeakMap<AudioNode, AudioNode>();
      const panners = new WeakMap<AudioParam, number>();
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (this: AudioNode, destination: AudioNode | AudioParam) {
        const result = Reflect.apply(connect, this, arguments);
        if (destination instanceof AudioNode) outputs.set(this, destination);
        if (this instanceof StereoPannerNode) {
          panners.set(this.pan, probe.initialPans.length);
          probe.initialPans.push(this.pan.value);
        }
        return result;
      };
      const buses = new WeakMap<AudioParam, number>();
      let nextBus = 0;
      function busId(gain: AudioParam): number {
        if (!buses.has(gain)) buses.set(gain, nextBus++);
        return buses.get(gain)!;
      }
      const setTarget = AudioParam.prototype.setTargetAtTime;
      AudioParam.prototype.setTargetAtTime = function (target, time, timeConstant) {
        const result = setTarget.call(this, target, time, timeConstant);
        const panner = panners.get(this);
        if (panner === undefined) probe.gainChanges.push({ bus: busId(this), target });
        else probe.panChanges.push({ panner, target });
        return result;
      };

      const oscillators = new WeakMap<OscillatorNode, ScheduledOscillator>();
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (when = 0) {
        start.call(this, when);
        const next = outputs.get(this);
        const envelope = next instanceof BiquadFilterNode ? outputs.get(next) : next;
        const voice = envelope && outputs.get(envelope);
        const panner = voice && outputs.get(voice);
        const scheduled = {
          id: probe.oscillators.length,
          pitch: Math.round(69 + 12 * Math.log2(this.frequency.value / 440)),
          type: this.type,
          frequency: this.frequency.value,
          bus: voice instanceof GainNode ? busId(voice.gain) : null,
          gain: voice instanceof GainNode ? voice.gain.value : undefined,
          pan: panner instanceof StereoPannerNode ? panner.pan.value : undefined,
          start: when,
          stops: [],
        };
        oscillators.set(this, scheduled);
        probe.oscillators.push(scheduled);
      };
      const stop = OscillatorNode.prototype.stop;
      OscillatorNode.prototype.stop = function (when = 0) {
        stop.call(this, when);
        oscillators.get(this)?.stops.push(when);
      };

      const pitchLabels = new WeakMap<HTMLCanvasElement, Record<string, number>>();
      const fillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, _x, y) {
        if (/^C-?\d+$/.test(text)) {
          const labels = pitchLabels.get(this.canvas) ?? {};
          labels[text] = y;
          pitchLabels.set(this.canvas, labels);
        }
        Reflect.apply(fillText, this, arguments);
      };
      const drawImage = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (image: CanvasImageSource) {
        if (this.canvas.matches("#polyphony canvas")) {
          probe.fills = [];
          probe.pitchLabels = image instanceof HTMLCanvasElement ? pitchLabels.get(image) ?? {} : {};
        }
        Reflect.apply(drawImage, this, arguments);
      };
      const fillRect = CanvasRenderingContext2D.prototype.fillRect;
      CanvasRenderingContext2D.prototype.fillRect = function (x, y, width, height) {
        if (x === 0 && y === 0) pitchLabels.delete(this.canvas);
        if (this.canvas.matches("#polyphony canvas") && typeof this.fillStyle === "string") {
          probe.fills.push({ color: this.fillStyle, opacity: this.globalAlpha, x, y, width, height });
        }
        fillRect.call(this, x, y, width, height);
      };
    });

    await page.goto(address);
    const instrument = page.locator("#instrument");
    assert.equal(await instrument.inputValue(), "triangle", "The demo should still default to triangle");
    await page.getByText("Fugue", { exact: true }).click();
    await panel.getByRole("heading", { name: "BWV 846 fugue · piano roll" }).waitFor();
    const colors846 = await voiceColors(page);
    const origin846 = await startClock(page);
    // Enter the scheduler's lookahead before the shared C4 attack.
    await renderAt(page, origin846, 12.65);
    const altoC4 = await scheduledNote(page, origin846, 60, 12.727272727, 13.181818182);
    const tenorC4 = await scheduledNote(page, origin846, 60, 12.727272727, 13.409090909);
    assert.notEqual(altoC4.bus, tenorC4.bus, "Same-pitch Alto and Tenor must use separate gain buses");
    await renderAt(page, origin846, 12.8);
    // Alto and Tenor both enter on C4 at 12.727... s, with different release times.
    const alto846 = await stripe(page, colors846.get("alto")!, 1);
    const tenor846 = await stripe(page, colors846.get("tenor")!, 1);
    assert.equal(alto846.x, tenor846.x);
    assert.ok(alto846.y + alto846.height <= tenor846.y || tenor846.y + tenor846.height <= alto846.y,
      "Simultaneous unison voices must retain separate visible bands");
    await altoMute.click();
    assert.deepEqual(await stripe(page, alto846.color, 0.26), { ...alto846, opacity: 0.26 });
    assert.deepEqual(await stripe(page, tenor846.color, 1), tenor846);
    assert.deepEqual(await takeGainChanges(page), [{ bus: altoC4.bus, target: 0 }], "Only the Alto C4 gain should mute");
    await altoMute.click();
    assert.deepEqual(await stripe(page, alto846.color, 1), alto846);
    assert.deepEqual(await takeGainChanges(page), [{ bus: altoC4.bus, target: 1 }], "Only the Alto C4 gain should restore");
    await stop();
    await assertNoHighlights(page, colors846);

    const entrances = panel.locator("#fugue-entrances");
    assert.equal(await entrances.getByRole("button").count(), 4, "Every BWV 846 entrance should be interactive");
    const jumpToEntrance = (name: RegExp) => entrances.getByRole("button", { name });
    const beforeEntrance = await page.evaluate(() => window.jsBachRollProbe.oscillators.length);
    for (const [name, position] of [[/Alto subject/, 5 / 11], [/Tenor answer/, 125 / 11],
      [/Bass subject/, 185 / 11]] as const) {
      await jumpToEntrance(name).click();
      await assertPosition(page, position);
    }
    const answer = 65 / 11;
    await jumpToEntrance(/Soprano answer/).press("Enter");
    await assertPosition(page, answer);
    await assertNoHighlights(page, colors846);
    assert.equal(await page.evaluate(() => window.jsBachRollProbe.oscillators.length), beforeEntrance,
      "An entrance click while stopped should select the exact onset without playing audio");

    await page.locator("#play").click();
    await page.getByText("Playing Fugue", { exact: true }).waitFor();
    const answerOrigin = await page.evaluate(() => window.jsBachRollProbe.time + 0.05);
    const answerNote = await scheduledNote(page, answerOrigin, 67, 0, 5 / 11);
    await renderAt(page, answerOrigin, answer + 0.1, { startSeconds: answer });
    const subject = 185 / 11;
    await jumpToEntrance(/Bass subject/).click();
    await page.getByText("Playing Fugue", { exact: true }).waitFor();
    await assertPosition(page, subject);
    const subjectOrigin = await page.evaluate(() => window.jsBachRollProbe.time + 0.05);
    await scheduledNote(page, subjectOrigin, 48, 0, 5 / 11);
    assert.ok(await page.evaluate((id) => window.jsBachRollProbe.oscillators[id].stops.length > 1, answerNote.id),
      "Jumping to an entrance while playing should stop the previous oscillator");
    await stop();

    // Finish without seeking to the end. The visible position is the endpoint, while replay starts at zero.
    await jumpToEntrance(/Soprano answer/).click();
    await setLoopA.click();
    const duration846 = await progress.evaluate((node: HTMLProgressElement) => node.max);
    await page.locator("#play").click();
    await page.getByText("Playing Fugue", { exact: true }).waitFor();
    await page.evaluate((remaining) => { window.jsBachRollProbe.time += remaining + 0.051; }, duration846 - answer);
    await page.getByText("Finished Fugue", { exact: true }).waitFor();
    await assertPosition(page, duration846);
    await setLoopB.click();
    const endpointRange = `A ${answer.toFixed(2)} s · B ${duration846.toFixed(2)} s`;
    assert.equal(await loopRange.textContent(), endpointRange, "Set B should use the visible endpoint after finishing");
    assert.ok(await loopToggle.isEnabled(), "The movement endpoint should be a valid B marker");
    await setLoopA.click();
    assert.equal(await loopRange.textContent(), endpointRange, "Set A at the endpoint should leave the earlier A in place");
    await assertPosition(page, duration846);
    await page.locator("#play").click();
    await page.getByText("Playing Fugue", { exact: true }).waitFor();
    await assertPosition(page, 0);
    const replayOrigin = await page.evaluate(() => window.jsBachRollProbe.time + 0.05);
    await renderAt(page, replayOrigin, 0.4);
    await scheduledNote(page, replayOrigin, 60, 5 / 11, 10 / 11);
    await stop();

    await selectFugue(848);
    const colors848 = await voiceColors(page);
    const origin848 = await startClock(page);
    // The C-sharp 4 span attacks under score voice 2 and continues under 6 at 127.5 s.
    await renderAt(page, origin848, 127.1);
    const tiedCSharp = await scheduledNote(page, origin848, 61, 127.1875, 127.65625);
    await renderAt(page, origin848, 127.3);
    const alto848 = await stripe(page, colors848.get("alto")!, 1);
    await altoMute.click();
    assert.deepEqual(await takeGainChanges(page), [{ bus: tiedCSharp.bus, target: 0 }], "The tied Alto C-sharp gain should mute");
    await renderAt(page, origin848, 127.6);
    assert.deepEqual(await stripe(page, alto848.color, 0.26), { ...alto848, opacity: 0.26 });
    await altoMute.click();
    assert.deepEqual(await stripe(page, alto848.color, 1), alto848);
    assert.deepEqual(await takeGainChanges(page), [{ bus: tiedCSharp.bus, target: 1 }], "The same tied Alto C-sharp gain should restore");
    await renderAt(page, origin848, 127.66);
    assert.notEqual((await stripe(page, alto848.color, 1)).y, alto848.y,
      "The cross-number tie highlight must release before the following Alto note");
    // Observe a new Alto note entering the scheduler after restoration before inspecting the tie.
    await renderAt(page, origin848, 127.75);
    const laterAlto = await scheduledNote(page, origin848, 58, 127.8125, 127.96875);
    assert.equal(laterAlto.bus, tiedCSharp.bus, "Score voice 6 should continue on the original Alto bus");
    const tiedOscillators = await page.evaluate((origin) => window.jsBachRollProbe.oscillators.filter(({ pitch, start }) =>
      pitch === 61 && start >= origin + 127 && start < origin + 128), origin848);
    assert.deepEqual(tiedOscillators, [tiedCSharp], "Restoring Alto must not restart or truncate the original C-sharp 4 oscillator");

    await stop();
    const beforePreview = await page.evaluate(() => window.jsBachRollProbe.oscillators.length);
    const paused = await clickRollTime(page, 20);
    await assertNoHighlights(page, colors848);
    assert.equal(await page.evaluate(() => window.jsBachRollProbe.oscillators.length), beforePreview,
      "A stopped roll click should only select a playback position");
    await altoMute.click();
    await page.locator("#play").click();
    await page.getByText("Playing Fugue", { exact: true }).waitFor();
    assert.equal(await page.locator("#progress").evaluate((progress: HTMLProgressElement) => progress.value), paused,
      "Play must honor the position selected while stopped");
    const spread = panel.getByRole("button", { name: "Spread voices" });
    await spread.click();
    assert.equal(await spread.getAttribute("aria-pressed"), "true");
    const live = await page.evaluate(() => {
      const { oscillators, initialPans, panChanges } = window.jsBachRollProbe;
      const first = initialPans.length - 3;
      return { count: oscillators.length, pan: panChanges.filter(({ panner }) => panner >= first) };
    });
    assert.ok(live.count > beforePreview, "Playback should have scheduled audio at the selected position");
    assert.deepEqual(live.pan.filter(({ target }) => target !== 0).map(({ target }) => target), [-1, 1],
      "The spread control must pan the current voice buses outward");

    const position = () => progress.evaluate((node: HTMLProgressElement) => node.value);
    const changeSetting = async (selector: string, value: number) => {
      const input = page.locator(selector);
      await input.fill(String(value));
      await input.press("Tab");
    };
    await page.evaluate(() => { window.jsBachRollProbe.time += 0.25; });
    await page.waitForFunction((start) => document.querySelector<HTMLProgressElement>("#progress")!.value > start, paused);
    const beforeTransform = await position();
    const tempoRate = 1.5;
    const transpose = 11; // C-sharp 4 moves to the labelled C5 row.
    await changeSetting("#tempo-rate", tempoRate);
    assert.equal(await position(), beforeTransform, "Changing tempo should preserve the current movement position");
    const beforeTranspose = await page.evaluate(() => window.jsBachRollProbe.oscillators.length);
    await changeSetting("#transpose", transpose);
    assert.equal(await position(), beforeTransform, "Changing pitch should preserve the current movement position");
    assert.ok(await page.evaluate(() => window.jsBachRollProbe.oscillators.length) > beforeTranspose,
      "Live transposition should schedule replacement oscillators");
    await page.locator("#temperament").selectOption("vallotti");
    assert.equal(await position(), beforeTransform, "Changing temperament should preserve the current movement position");
    const beforeReference = await page.evaluate(() => window.jsBachRollProbe.oscillators.length);
    await page.locator("#a4").selectOption("415");
    assert.equal(await position(), beforeTransform, "Changing A4 should preserve the current movement position");
    const beforeInstrument = await page.evaluate(() => window.jsBachRollProbe.oscillators.length);
    assert.ok(beforeInstrument > beforeReference, "Changing A4 during playback should schedule replacement oscillators");
    await instrument.selectOption("harpsichord");
    assert.equal(await position(), beforeTransform, "Changing instrument should preserve the current movement position");
    await page.waitForFunction((count) => window.jsBachRollProbe.oscillators.slice(count).some(({ type }) => type === "custom"),
      beforeInstrument);

    // Widen the roll for this check so one click pixel is shorter than the end of the tie after score voice 6 enters.
    const originalViewport = page.viewportSize()!;
    const widened = await page.addStyleTag({ content: "main { max-width: none }" });
    await page.setViewportSize({ width: 2200, height: originalViewport.height });
    await page.waitForFunction(() => document.querySelector<HTMLCanvasElement>("#polyphony canvas")!.width > 2000);
    const beforeJump = await page.evaluate(() => window.jsBachRollProbe.oscillators.length);
    const jumped = await clickRollTime(page, 127.58);
    assert.ok(jumped > 127.5 && jumped < 127.65625, "The click should seek into the tie after its score-voice handoff");
    await page.getByText("Playing Fugue", { exact: true }).waitFor();
    const restarted = await page.evaluate(({ beforeJump, beforeInstrument }) => {
      const { oscillators, initialPans } = window.jsBachRollProbe;
      return { notes: oscillators.slice(beforeJump), previous: oscillators.slice(beforeInstrument, beforeJump), pans: initialPans.slice(-3) };
    }, { beforeJump, beforeInstrument });
    assert.deepEqual(restarted.pans, [-1, 0, 1], "Seeking should preserve spread on the replacement buses");
    assert.ok(restarted.previous.some(({ stops }) => stops.length > 1), "Seeking should stop the old playback");
    // In Vallotti, C to A spans three fifths narrowed by a sixth of a Pythagorean comma each.
    const pythagoreanComma = (3 / 2) ** 12 / 2 ** 7;
    const vallottiC5 = 415 * (32 / 27) * pythagoreanComma ** (3 / 6);
    const resumedTies = restarted.notes.filter(({ frequency, stops, start }) =>
      Math.abs(frequency - vallottiC5) < 0.001 && Math.abs(stops[0] - start - (127.65625 - jumped) / tempoRate) < 1e-7);
    assert.equal(resumedTies.length, 1, "The tie should play once as a Vallotti C5 at A4 = 415 Hz for the scaled duration");
    const [resumedTie] = resumedTies;
    assert.equal(resumedTie.type, "custom", "Seeking must retain the harpsichord timbre");
    assert.equal(resumedTie.gain, 0, "The replacement Alto bus must start muted");
    assert.ok(await panel.getByRole("checkbox", { name: "Mute Alto" }).isChecked());
    const tiePosition = Math.min(jumped + 0.03, (jumped + 127.65625) / 2);
    await renderAt(page, resumedTie.start, tiePosition, { tempoRate, startSeconds: jumped });
    const shiftedAlto = await stripe(page, alto848.color, 0.26);
    const c5Row = await page.evaluate(() => window.jsBachRollProbe.pitchLabels.C5);
    assert.ok(Math.abs(shiftedAlto.y + shiftedAlto.height / 2 - c5Row) < 1,
      "The active Alto highlight should align with the transposed C5 pitch label");
    await spread.click();
    assert.equal(await spread.getAttribute("aria-pressed"), "false");
    const centeredPans = await page.evaluate(() => {
      const { initialPans, panChanges } = window.jsBachRollProbe;
      return panChanges.filter(({ panner }) => panner >= initialPans.length - 3).map(({ target }) => target);
    });
    assert.ok(centeredPans.length >= 2 && centeredPans.every((target) => target === 0),
      "Centering should return the replacement buses to zero pan");
    assert.deepEqual(await takeGainChanges(page), [], "Pan and seek must not change the voice mute settings via live gain");
    await altoMute.click();
    assert.deepEqual(await stripe(page, alto848.color, 1), { ...shiftedAlto, opacity: 1 });
    assert.deepEqual(await takeGainChanges(page), [{ bus: resumedTie.bus, target: 1 }],
      "Restoring the sought tie should use the replacement Alto bus");

    await renderAt(page, resumedTie.start, 127.66, { tempoRate, startSeconds: jumped });
    assert.notEqual((await stripe(page, alto848.color, 1)).y, shiftedAlto.y,
      "The transposed tie should release at the original score position");
    await stop();
    await page.locator("#temperament").selectOption("12-tet");
    await page.locator("#a4").selectOption("440");
    await altoMute.click();
    await spread.click();

    assert.ok(await loopToggle.isDisabled(), "The loop requires both markers");
    const loopA = await clickRollTime(page, 127.58);
    await setLoopA.click();
    assert.ok(await loopToggle.isDisabled(), "A single marker should leave looping unavailable");
    const loopB = await clickRollTime(page, 128.04);
    await setLoopB.click();
    assert.ok(loopA > 127.5 && loopA < 127.65625, "A should split the tied Alto note after its score voice changes");
    assert.ok(loopB > 127.96875 && loopB < 128.125, "B should split the sustaining Bass note");
    await loopToggle.click();
    assert.equal(await loopToggle.getAttribute("aria-pressed"), "true");
    await assertPosition(page, loopA);
    assert.equal(await progress.evaluate((node: HTMLProgressElement) => node.max), 137.5,
      "The progress scale should still cover the whole movement");
    const beforeLoop = await page.evaluate(() => window.jsBachRollProbe.oscillators.length);
    await page.locator("#play").click();
    await page.getByText("Playing Fugue", { exact: true }).waitFor();
    const loopOrigin = await page.evaluate(() => window.jsBachRollProbe.time + 0.05);
    const loopLength = (loopB - loopA) / tempoRate;
    const loopTieLength = (127.65625 - loopA) / tempoRate;
    const firstLoopTie = await scheduledNote(page, loopOrigin, 72, 0, loopTieLength);
    assert.equal(firstLoopTie.gain, 0, "The cross-numbered tie should start on the muted Alto bus at A");
    const firstLoopBass = await scheduledNote(page, loopOrigin, 65, 0, loopLength);
    assert.equal(firstLoopBass.pan, 1, "The Bass note clipped at B should retain its spread position");

    await renderAt(page, loopOrigin, loopB - 0.02, { tempoRate, startSeconds: loopA });
    await stripe(page, colors848.get("bass")!, 1);
    const boundary = loopOrigin + loopLength;
    const firstPass = await page.evaluate((index) => window.jsBachRollProbe.oscillators.slice(index), beforeLoop);
    assert.ok(firstPass.every(({ start, stops }) => start < boundary && stops[0] <= boundary + 1e-7),
      "The lookahead must keep the first pass within the half-open loop window");
    const wrapClock = boundary + 0.001;
    await page.evaluate((time) => {
      window.jsBachRollProbe.pauseScheduler = true;
      window.jsBachRollProbe.time = time;
    }, wrapClock);
    await assertPosition(page, loopB);
    await assertNoHighlights(page, colors848);
    await page.evaluate(() => { window.jsBachRollProbe.pauseScheduler = false; });
    await assertPosition(page, loopA);
    const wrapOrigin = wrapClock + 0.05;
    const wrappedTie = await scheduledNote(page, wrapOrigin, 72, 0, loopTieLength);
    assert.equal(wrappedTie.gain, 0, "Loop wrap should retain Alto mute without a live gain change");
    const wrappedBass = await scheduledNote(page, wrapOrigin, 65, 0, loopLength);
    assert.equal(wrappedBass.pan, 1, "Loop wrap should retain the continued Bass note's stereo position");
    assert.equal(await loopToggle.getAttribute("aria-pressed"), "true");
    const loopTiePosition = (loopA + 127.65625) / 2;
    await renderAt(page, wrapOrigin, loopTiePosition, { tempoRate, startSeconds: loopA });
    const wrappedAlto = await stripe(page, alto848.color, 0.26);
    assert.ok(Math.abs(wrappedAlto.y + wrappedAlto.height / 2 - c5Row) < 1,
      "The muted tie highlight should return to the transposed C5 row after the wrap");
    await altoMute.click();
    assert.deepEqual(await stripe(page, alto848.color, 1), { ...wrappedAlto, opacity: 1 });
    assert.deepEqual(await takeGainChanges(page), [{ bus: wrappedTie.bus, target: 1 }],
      "Restoring the Alto after a wrap should use the wrapped tie's gain bus");

    await clickRollTime(page, 126.8);
    assert.equal(await loopToggle.getAttribute("aria-pressed"), "false", "An explicit seek outside the loop disables looping");
    assert.ok(await loopToggle.isEnabled(), "An explicit seek should keep the loop markers available");
    await loopToggle.click();
    await assertPosition(page, loopA);
    assert.equal(await loopToggle.getAttribute("aria-pressed"), "true");
    const switchOrigin = await page.evaluate(() => window.jsBachRollProbe.time + 0.05);
    const switchingBass = await scheduledNote(page, switchOrigin, 65, 0, loopLength);
    await renderAt(page, switchOrigin, loopA + 0.02, { tempoRate, startSeconds: loopA });
    const beforeSwitch = await page.evaluate(() => window.jsBachRollProbe.oscillators.length);
    await selectFugue(849);
    assert.ok(await loopToggle.isDisabled(), "Switching during a loop should clear both markers");
    assert.equal(await loopToggle.getAttribute("aria-pressed"), "false");
    assert.equal(await loopRange.textContent(), "A — · B —");
    assert.ok(await page.locator("#stop").isDisabled(), "Switching during a loop should stop playback");
    await assertPosition(page, 0);
    const switchStops = await page.evaluate((id) => window.jsBachRollProbe.oscillators[id].stops, switchingBass.id);
    assert.equal(switchStops.length, 2, "Switching during a loop should cancel its sounding Bass note");
    assert.ok(switchStops[1] < switchStops[0], "The Bass note should stop before the old B point");
    await page.evaluate(async (time) => {
      window.jsBachRollProbe.time = time;
      // Give any surviving scheduler several chances to send the old loop back to A.
      await new Promise((resolve) => setTimeout(resolve, 75));
    }, switchOrigin + loopLength + 1);
    await page.getByText("Ready", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.jsBachRollProbe.oscillators.length), beforeSwitch,
      "The old loop must not schedule any more notes after a switch");

    await changeSetting("#tempo-rate", 1);
    await changeSetting("#transpose", 0);
    await instrument.selectOption("triangle");
    await widened.evaluate((style) => style.parentNode?.removeChild(style));
    await page.setViewportSize(originalViewport);

    const colors849 = await voiceColors(page);
    assert.deepEqual([...colors849.keys()], ["soprano", "alto", "tenor", "baritone", "bass"]);
    assert.equal(new Set(colors849.values()).size, 5);
    assert.ok(![...colors849.values()].includes("#f5f5eb"), "All five voices must differ from the playhead");
    await assertNoHighlights(page, colors849);
    const origin849 = await startClock(page);
    await renderAt(page, origin849, 7);
    const baritone = await stripe(page, colors849.get("baritone")!, 1);
    await panel.getByText("Mute Baritone", { exact: true }).click();
    assert.deepEqual(await stripe(page, baritone.color, 0.26), { ...baritone, opacity: 0.26 });
    await page.getByText("Baritone", { exact: true }).click();
    const previousOscillators = await page.evaluate(() => window.jsBachRollProbe.oscillators.length);
    await page.locator("#play").click();
    await page.getByText("Playing Fugue · Baritone", { exact: true }).waitFor();
    assert.equal(await page.evaluate((index) => window.jsBachRollProbe.oscillators[index]?.pitch, previousOscillators),
      56, "The Baritone solo should start on G-sharp 3");
    await stop();
    await checkPausedFallbackContrast(page);
  } finally {
    await page.close();
  }
}
