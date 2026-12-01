import type { DemoWork } from "../scripts/demo-assets.js";
import type { CompactMovementAsset } from "../src/asset-player.js";
import { playPerformance, type MixedPlayback, type PlayOptions } from "../src/oscillator-player.js";
import type { Performance } from "../src/performance.js";
import { describeVoices, soloMusicalVoice } from "../src/playback-asset.js";
import type { DemoAnalysis } from "./encoding.js";
import type { createPolyphony, createPracticeLoop } from "./polyphony.js";

const corpus = new URL("../corpus/", import.meta.url);

interface Movement {
  asset: CompactMovementAsset;
  work: DemoWork;
  performance: Performance;
}

function element<T extends HTMLElement>(selector: string): T {
  const match = document.querySelector<T>(selector);
  if (!match) throw new Error(`Missing ${selector}`);
  return match;
}

const selection = element<HTMLFormElement>("#selection");
const workChoices = element("#works");
const catalogue = element("#catalogue");
const voices = element<HTMLFieldSetElement>("#voices");
const voiceChoices = element("#voice-choices");
const play = element<HTMLButtonElement>("#play");
const stop = element<HTMLButtonElement>("#stop");
const retry = element<HTMLButtonElement>("#retry");
const rateInput = element<HTMLInputElement>("#tempo-rate");
const transposeInput = element<HTMLInputElement>("#transpose");
const temperamentInput = element<HTMLSelectElement>("#temperament");
const a4Input = element<HTMLSelectElement>("#a4");
const instrumentInput = element<HTMLSelectElement>("#instrument");
const playbackOptionInputs = [rateInput, transposeInput, temperamentInput, a4Input, instrumentInput];
const status = element("#status");
const progress = element<HTMLProgressElement>("#progress");
const elapsed = element("#elapsed");
const duration = element("#duration");
const credits = element("#credits");
const encodingPanel = element("#encoding");
const polyphonyPanel = element("#polyphony");

const works = new Map<string, DemoWork>();
const movements = new Map<string, Movement>();
const analysisEnabled = document.body.hasAttribute("data-analysis");
let pendingMovement: { id: string; controller: AbortController; promise: Promise<Movement> } | undefined;
let selected: Movement | undefined;
let selectionAttempt = 0;
let current: { performance: Performance; label: string } | undefined;
let audio: AudioContext | undefined;
let playback: MixedPlayback | undefined;
let polyphony: ReturnType<typeof createPolyphony> | undefined;
let practice: ReturnType<typeof createPracticeLoop> | undefined;
let startSeconds = 0;
let playbackOptions = readPlaybackOptions();
let attempt = 0;
let frame = 0;

function formatTime(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function showPosition(position: number): void {
  progress.value = position;
  elapsed.textContent = formatTime(position);
  if (!polyphonyPanel.hidden) {
    const points = practice?.points;
    const loopEnd = points?.enabled ? points.b : undefined;
    const sounding = playback !== undefined && position > startSeconds && (loopEnd === undefined || position < loopEnd);
    polyphony?.setPosition(position, sounding);
  }
}

function setTransport(isPlaying: boolean, message: string): void {
  play.disabled = isPlaying || !current;
  stop.disabled = !isPlaying;
  status.textContent = message;
}

function stopPlayback(position = 0): void {
  attempt++;
  playback?.stop();
  playback = undefined;
  cancelAnimationFrame(frame);
  startSeconds = position;
  showPosition(position);
}

function link(label: string, url: string): HTMLAnchorElement {
  const anchor = document.createElement("a");
  anchor.textContent = label;
  anchor.href = url;
  return anchor;
}

function radioOption(name: string, value: string, label: string, checked: boolean): HTMLLabelElement {
  const option = document.createElement("label");
  const input = document.createElement("input");
  input.type = "radio";
  input.name = name;
  input.value = value;
  input.checked = checked;
  const text = document.createElement("span");
  text.textContent = label;
  option.append(input, text);
  return option;
}

function showMovement(movement: Movement): void {
  const { asset, work } = movement;
  const groups = asset.voices ?? [];
  voices.hidden = groups.length === 0;
  voices.disabled = groups.length === 0;
  voiceChoices.replaceChildren(
    radioOption("voice", "all", "All voices", true),
    ...groups.map(({ name }) => radioOption("voice", name, name, false)),
  );
  catalogue.textContent = `BWV ${work.bwv} / ${asset.metadata.key ?? work.key} / ${work.collection}`;

  const { title, score, referenceMidi } = asset.metadata;
  const attribution = score.attribution ?? `${referenceMidi.typesetter} (${referenceMidi.edition})`;
  credits.replaceChildren(
    `${work.composer}, ${title}, BWV ${work.bwv}. MusicXML from `,
    link(score.edition, score.source),
    " (",
    score.licenseUrl ? link(score.license, score.licenseUrl) : score.license.toLowerCase(),
    "), based on the ",
    link(attribution, score.upstream ?? referenceMidi.source),
    ". ",
    score.changes,
  );

  selected = movement;
  updateVoice();
}

function updateVoice(): void {
  if (!selected) return;
  stopPlayback();
  const { movementId, voices } = selected.asset;
  const voice = element<HTMLInputElement>('input[name="voice"]:checked').value;
  const { voices: groups } = describeVoices(voices);
  const group = groups.find(({ name }) => name === voice);
  const label = movementId === "fugue" ? "Fugue" : "Prelude";
  current = {
    performance: group ? soloMusicalVoice(selected.performance, group.id) : selected.performance,
    label: group ? `${label} · ${group.name}` : label,
  };
  polyphony?.setVisible(groups.length > 0 && !group);
  progress.max = current.performance.durationSeconds;
  duration.textContent = formatTime(current.performance.durationSeconds);
  setTransport(false, "Ready");
}

function updateProgress(): void {
  if (!playback) return;
  showPosition(playback.position());
  frame = requestAnimationFrame(updateProgress);
}

function playbackOptionsAreValid(): boolean {
  return playbackOptionInputs.every((input) => input.reportValidity());
}

function readPlaybackOptions() {
  return {
    tempoRate: rateInput.valueAsNumber,
    transpose: transposeInput.valueAsNumber,
    temperament: temperamentInput.value as NonNullable<PlayOptions["temperament"]>,
    a4: Number(a4Input.value) as NonNullable<PlayOptions["a4"]>,
    instrument: instrumentInput.value as NonNullable<PlayOptions["instrument"]>,
  };
}

async function startPlayback(position = startSeconds): Promise<void> {
  if (!current) return;
  const { performance, label } = current;
  const mixer = polyphonyPanel.hidden ? undefined : polyphony;
  const loop = mixer && practice?.prepare(performance, position);
  stopPlayback(loop?.position ?? position);
  const request = attempt;
  setTransport(true, "Starting audio…");
  try {
    audio ??= new AudioContext();
    if (audio.state !== "running") await audio.resume();
    if (request !== attempt) return;
    const onEnded = () => {
      if (request !== attempt) return;
      if (loop) {
        void startPlayback(loop.repeatAt);
        return;
      }
      playback = undefined;
      startSeconds = 0;
      cancelAnimationFrame(frame);
      showPosition(performance.durationSeconds);
      setTransport(false, `Finished ${label}`);
    };
    playback = playPerformance(audio, loop?.performance ?? performance, onEnded, mixer?.voiceIds ?? [], {
      ...playbackOptions, muted: mixer && [...mixer.muted], pan: mixer?.pan, startSeconds,
    });
    setTransport(true, `Playing ${label}`);
    updateProgress();
  } catch (error) {
    if (request !== attempt) return;
    const message = error instanceof Error ? error.message : "Unknown audio error";
    setTransport(false, `Could not play audio. ${message}`);
  }
}

function seek(seconds: number): void {
  if (!stop.disabled && !playbackOptionsAreValid()) return;
  if (practice && practice.positionForPlayback(seconds) !== seconds) {
    practice.disable();
    polyphony?.setLoop(practice.points);
  }
  if (stop.disabled) stopPlayback(seconds);
  else void startPlayback(seconds);
}

function changeLoop(boundary?: "a" | "b"): void {
  if (!practice || !current) return;
  const position = playback?.position() ?? progress.value;
  const wasEnabled = practice.points.enabled;
  const changed = boundary ? practice.mark(boundary, position, current.performance.durationSeconds) : practice.toggle();
  if (!changed) return;
  polyphony?.setLoop(practice.points);
  if (!wasEnabled && !practice.points.enabled) return;
  if (!stop.disabled) void startPlayback(position);
  else {
    const target = practice.positionForPlayback(position);
    if (target !== position) stopPlayback(target);
  }
}

function updatePlaybackOptions(): void {
  if (!playbackOptionsAreValid()) return;
  const next = readPlaybackOptions();
  if (next.tempoRate === playbackOptions.tempoRate && next.transpose === playbackOptions.transpose
    && next.temperament === playbackOptions.temperament && next.a4 === playbackOptions.a4
    && next.instrument === playbackOptions.instrument) return;
  playbackOptions = next;
  polyphony?.setTranspose(next.transpose);
  if (!stop.disabled) void startPlayback(playback?.position() ?? startSeconds);
}

for (const input of playbackOptionInputs) input.addEventListener("change", updatePlaybackOptions);
play.addEventListener("click", () => { if (playbackOptionsAreValid()) void startPlayback(); });
stop.addEventListener("click", () => {
  stopPlayback();
  setTransport(false, "Stopped");
});

selection.addEventListener("change", ({ target }) => {
  if (!(target instanceof HTMLInputElement)) return;
  if (target.name === "voice") updateVoice();
  else void loadSelection();
});

retry.addEventListener("click", () => {
  if (workChoices.childElementCount > 0) void loadSelection();
  else void loadCatalog();
});

async function fetchModuleData<T>(file: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(new URL(file, corpus), { signal });
  if (!response.ok) throw new Error(`Could not load ${file}`);
  // The generated ESM files contain one JSON literal. Fetching that literal
  // preserves cancellation and retry without executing modules as code.
  const prefix = "export default ";
  const text = (await response.text()).trimEnd();
  if (!text.startsWith(prefix) || !text.endsWith(";")) throw new Error(`Unexpected data in ${file}`);
  return JSON.parse(text.slice(prefix.length, -1)) as T;
}

async function fetchMovement(work: DemoWork, movementId: string, id: string): Promise<Movement> {
  if (pendingMovement?.id === id) return pendingMovement.promise;
  pendingMovement?.controller.abort();
  pendingMovement = undefined;

  const cached = movements.get(id);
  if (cached) return cached;

  const controller = new AbortController();
  const promise = Promise.all([
    fetchModuleData<CompactMovementAsset>(`works/${work.id}/${movementId}.js`, controller.signal),
    import("../src/compact-performance.js"),
  ]).then(([asset, { compileCompactMovement }]) => {
    controller.signal.throwIfAborted();
    if (asset.id !== id || asset.workId !== work.id || asset.movementId !== movementId) throw new Error(`Unexpected score for ${id}`);
    const movement = { asset, work, performance: compileCompactMovement(asset) };
    movements.set(id, movement);
    return movement;
  }).finally(() => {
    if (pendingMovement?.controller === controller) pendingMovement = undefined;
  });
  pendingMovement = { id, controller, promise };
  return promise;
}

async function loadAnalysis(asset: CompactMovementAsset, request: number): Promise<void> {
  try {
    const response = await fetch(new URL(`analysis/${asset.workId}/${asset.movementId}.json`, corpus));
    if (!response.ok || request !== selectionAttempt) return;
    const data = await response.json() as DemoAnalysis;
    if (!data.sizes || !data.analysis || request !== selectionAttempt) return;
    const { showEncoding } = await import("./encoding.js");
    if (request === selectionAttempt) showEncoding(data, asset);
  } catch {
    // Analysis is optional. Score playback and its transport status stay available.
  }
}

async function loadSelection(): Promise<void> {
  const bwv = document.querySelector<HTMLInputElement>('input[name="work"]:checked')?.value;
  if (!bwv) return;
  const work = works.get(bwv);
  if (!work) return;
  const kind = element<HTMLInputElement>('input[name="movement"]:checked').value;
  const id = `${work.id}-${kind}`;
  const request = ++selectionAttempt;
  stopPlayback();
  if (practice) {
    practice.reset();
    polyphony?.setLoop(practice.points);
  }
  current = undefined;
  selected = undefined;
  voices.hidden = true;
  voices.disabled = true;
  encodingPanel.hidden = true;
  polyphony?.setVisible(false);
  catalogue.textContent = `BWV ${bwv}`;
  credits.replaceChildren();
  duration.textContent = formatTime(0);
  retry.hidden = true;
  setTransport(false, `Loading BWV ${bwv} ${kind}…`);
  try {
    const movement = await fetchMovement(work, kind, id);
    if (request !== selectionAttempt) return;
    const hasVoices = Boolean(movement.asset.voices?.length);
    if (hasVoices) {
      if (!polyphony) {
        const roll = await import("./polyphony.js").catch(() => undefined);
        if (request !== selectionAttempt) return;
        practice = roll?.createPracticeLoop();
        polyphony = roll?.createPolyphony(polyphonyPanel, {
          mute: (id, muted) => playback?.setVoiceMuted(id, muted),
          pan: (id, pan) => playback?.setVoicePan(id, pan),
          seek,
          markLoopPoint: (boundary) => changeLoop(boundary),
          toggleLoop: () => changeLoop(),
        });
        polyphony?.setTranspose(playbackOptions.transpose);
      }
      polyphony?.show(movement.performance, movement.asset, work.bwv);
    }
    showMovement(movement);
    if (hasVoices && !polyphony) setTransport(false, "Ready. Piano roll unavailable.");
    if (analysisEnabled) void loadAnalysis(movement.asset, request);
  } catch (error) {
    if (request !== selectionAttempt) return;
    movements.delete(id);
    const message = error instanceof Error ? error.message : "Could not read the score";
    setTransport(false, `${message}. Select another movement or retry.`);
    retry.hidden = false;
  }
}

async function loadCatalog(): Promise<void> {
  retry.hidden = true;
  setTransport(false, "Loading catalog…");
  try {
    const catalog = await fetchModuleData<DemoWork[]>("catalog.js");
    const mainWork = catalog.find(({ bwv }) => bwv === "846") ?? catalog[0];
    if (!mainWork) throw new Error("The catalog contains no works");
    for (const work of catalog) works.set(work.bwv, work);
    workChoices.replaceChildren(...catalog.map(({ bwv, key }) => radioOption("work", bwv, `BWV ${bwv} · ${key}`, bwv === mainWork.bwv)));
    await loadSelection();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read the catalog";
    setTransport(false, `${message}. Retry to load the catalog.`);
    retry.hidden = false;
  }
}

void loadCatalog();
