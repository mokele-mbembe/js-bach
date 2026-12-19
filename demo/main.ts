import type { DemoMovement, DemoWork } from "../scripts/demo-assets.js";
import type { CompactMovementAsset } from "../src/asset-player.js";
import { playPerformance, type MixedPlayback, type PlayOptions } from "../src/oscillator-player.js";
import type { Performance } from "../src/performance.js";
import { describeVoices, soloMusicalVoice } from "../src/playback-asset.js";
import type { MovementVerification } from "../src/work-catalog.js";
import type { DemoAnalysis } from "./encoding.js";
import type { createPolyphony } from "./polyphony.js";
import type { createPracticeLoop, LoopPoints } from "./practice-loop.js";

const corpus = new URL("../corpus/", import.meta.url);

interface Movement {
  asset: CompactMovementAsset;
  work: DemoWork;
  entry: DemoMovement;
  performance: Performance;
  written: Performance;
  ornamented(): Performance;
  showMixerByDefault: boolean;
}

function element<T extends HTMLElement>(selector: string): T {
  const match = document.querySelector<T>(selector);
  if (!match) throw new Error(`Missing ${selector}`);
  return match;
}

const selection = element<HTMLFormElement>("#selection");
const workChoices = element("#works");
const workSearch = element<HTMLInputElement>("#work-search");
const collectionFilter = element<HTMLSelectElement>("#filter-collection");
const genreFilter = element<HTMLSelectElement>("#filter-genre");
const instrumentationFilter = element<HTMLSelectElement>("#filter-instrumentation");
const statusFilter = element<HTMLSelectElement>("#filter-status");
const filters = [collectionFilter, genreFilter, instrumentationFilter, statusFilter];
const filterCount = element("#filter-count");
const clearFilters = element<HTMLButtonElement>("#clear-filters");
const noWorks = element("#no-works");
const movementChoices = element("#movement-choices");
const movementField = element<HTMLFieldSetElement>("#movement-field");
const movementReview = element("#movement-review");
const workDetails = element(".work");
const composer = element(".composer");
const workTitle = element("#work-title");
const catalogue = element("#catalogue");
const workContext = element("#work-context");
const workRelationships = element("#work-relationships");
const voices = element<HTMLFieldSetElement>("#voices");
const voiceChoices = element("#voice-choices");
const voiceLegend = element("#voice-legend");
const play = element<HTMLButtonElement>("#play");
const pause = element<HTMLButtonElement>("#pause");
const stop = element<HTMLButtonElement>("#stop");
const retry = element<HTMLButtonElement>("#retry");
const rateInput = element<HTMLInputElement>("#tempo-rate");
const transposeInput = element<HTMLInputElement>("#transpose");
const temperamentInput = element<HTMLSelectElement>("#temperament");
const a4Input = element<HTMLSelectElement>("#a4");
const customA4 = element<HTMLInputElement>("#a4-custom");
const instrumentInput = element<HTMLSelectElement>("#instrument");
const ornaments = element<HTMLSelectElement>("#ornaments");
const ornamentCount = element<HTMLOutputElement>("#ornament-count");
const playbackOptionInputs = [rateInput, transposeInput, temperamentInput, a4Input, customA4, instrumentInput];
const status = element("#status");
const progress = element<HTMLProgressElement>("#progress");
const seekPosition = element<HTMLInputElement>("#seek-position");
const elapsed = element("#elapsed");
const duration = element("#duration");
const credits = element("#credits");
const encodingPanel = element("#encoding");
const polyphonyPanel = element("#polyphony");
const showScore = element<HTMLButtonElement>("#show-score");
const setLoopA = element<HTMLButtonElement>("#loop-set-a");
const setLoopB = element<HTMLButtonElement>("#loop-set-b");
const loopToggle = element<HTMLButtonElement>("#loop-toggle");
const loopRange = element<HTMLOutputElement>("#loop-range");

const works = new Map<string, DemoWork>();
const workSearchIndex = new Map<DemoWork, string>();
const movements = new Map<string, Movement>();
const workReviews = new Map<string, DemoWork>();
const availableAnalysis = new Set(document.body.dataset.analysis?.split(" "));
let activeWork: DemoWork | undefined;
let pendingMovement: { id: string; controller: AbortController; promise: Promise<Movement> } | undefined;
let pendingReview: { workId: string; controller: AbortController; promise: Promise<DemoWork> } | undefined;
let selected: Movement | undefined;
let selectionAttempt = 0;
let current: { performance: Performance; label: string; voiceIds: string[]; solo?: string } | undefined;
let audio: AudioContext | undefined;
let playback: MixedPlayback | undefined;
let polyphony: ReturnType<typeof createPolyphony> | undefined;
let visualized: Movement | undefined;
let practice: ReturnType<typeof createPracticeLoop> | undefined;
let draggingPosition = false;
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
  const formatted = formatTime(position);
  if (elapsed.textContent !== formatted) elapsed.textContent = formatted;
  if (!draggingPosition) {
    seekPosition.value = String(position);
    if (seekPosition.getAttribute("aria-valuetext") !== formatted) seekPosition.setAttribute("aria-valuetext", formatted);
  }
  if (visualized && visualized === selected && current?.voiceIds.length) {
    const points = practice?.points;
    const loopEnd = points?.enabled ? points.b : undefined;
    const sounding = playback !== undefined && position > startSeconds && (loopEnd === undefined || position < loopEnd);
    polyphony?.setPosition(position, sounding);
  }
}

type TransportState = "idle" | "playing" | "paused";
let transport: TransportState = "idle";

function setTransport(state: TransportState, message: string): void {
  transport = state;
  play.disabled = state === "playing" || !current;
  play.textContent = state === "paused" ? "Resume" : "Play";
  pause.disabled = state !== "playing";
  stop.disabled = state === "idle";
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

function movementLabel(work: DemoWork, movement: DemoMovement): string {
  const { title, key } = movement.metadata;
  const tonalKey = key ?? work.key;
  const suffix = ` in ${tonalKey}`;
  return tonalKey && title.endsWith(suffix) ? title.slice(0, -suffix.length) : title;
}

function catalogueLabel(work: DemoWork, key = work.key): string {
  return [work.catalogue.label, key, work.collection].filter(Boolean).join(" / ");
}

function genreLabel(genre: string): string {
  return genre.split("-").join(" ");
}

function searchText(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("ß", "ss")
    .replace(/[#♯]/g, " sharp ").replaceAll("♭", " flat ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function matchesStatus(work: DemoWork, status: string): boolean {
  if (!status) return true;
  if (status === "unavailable") return work.availability === "unavailable" || work.movements.some(({ availability }) => availability === "unavailable");
  return work.availability === "playable" && (status === "playable" || work.movements.some(({ availability, verificationTier }) =>
    availability === "playable" && status === `tier-${verificationTier}`));
}

function renderWorks(): void {
  const terms = searchText(workSearch.value).split(" ").filter(Boolean);
  const filtered = [...works.values()].filter((work) =>
    terms.every((term) => workSearchIndex.get(work)?.includes(term)) &&
    (!collectionFilter.value || work.collection === collectionFilter.value) &&
    (!genreFilter.value || work.genre === genreFilter.value) &&
    (!instrumentationFilter.value || work.instrumentation.includes(instrumentationFilter.value)) &&
    matchesStatus(work, statusFilter.value));
  const options = filtered.map((work) => radioOption("work", work.workId,
    `${work.catalogue.label} · ${work.title}${work.availability === "unavailable" ? " · Unavailable" : ""}`, work === activeWork));
  workChoices.replaceChildren(...options);
  workChoices.scrollTop = 0;
  filterCount.textContent = filtered.length === works.size ? `${works.size} works` : `${filtered.length} of ${works.size} works`;
  noWorks.hidden = filtered.length > 0;
  clearFilters.hidden = !workSearch.value && filters.every((filter) => !filter.value);
}

function populateFilter(select: HTMLSelectElement, values: readonly string[], label: (value: string) => string = (value) => value): void {
  const options = [...new Set(values)].filter(Boolean).sort((a, b) => a.localeCompare(b)).map((value) => new Option(label(value), value));
  select.replaceChildren(select.options[0], ...options);
}

function showWorkDetails(work: DemoWork): void {
  workDetails.hidden = false;
  workTitle.textContent = work.title;
  composer.textContent = work.composer;
  const details = [genreLabel(work.genre), work.instrumentation.join(", "),
    work.survival === "complete" ? "" : `${work.survival} score`,
    work.attribution === "authentic" ? "" : `Authorship ${work.attribution}`].filter(Boolean);
  workContext.textContent = details.join(" · ");
  workContext.hidden = details.length === 0;
  const relations = [["Version of", work.versionOf], ["Arrangement of", work.arrangementOf],
    ...work.borrowsFrom.map((id) => ["Borrows from", id])].flatMap<string | HTMLElement>(([label, id]) => {
    if (!id) return [];
    const related = works.get(id);
    if (!related) return [`${label} ${id}`];
    const url = new URL(location.href);
    url.searchParams.set("work", id);
    url.searchParams.delete("movement");
    const target = link(`${related.catalogue.label} · ${related.title}`, url.href);
    target.addEventListener("click", (event) => {
      if (event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      void chooseWork(related, undefined, true);
    });
    return [`${label} `, target];
  });
  workRelationships.replaceChildren(...relations.flatMap((item, index) =>
    typeof item === "string" && index > 0 ? [" · ", item] : [item]));
  workRelationships.hidden = relations.length === 0;
}

function showMovementReview(entry: DemoMovement | undefined, verification?: MovementVerification, notice?: string): void {
  movementReview.replaceChildren();
  const tier = verification?.tier ?? entry?.verificationTier;
  const unavailable = entry?.availability === "unavailable";
  movementReview.hidden = !tier && !unavailable;
  if (movementReview.hidden) return;
  const summary = document.createElement("p");
  const name = tier === 3 ? "Tier 3 preview" : `Tier ${tier}`;
  summary.textContent = unavailable ? "Unavailable for playback" : name;
  if (unavailable && verification) {
    summary.append(" · ", link(verification.edition.name, verification.edition.source));
  }
  if (verification?.tier === 1) {
    summary.append(" · ", link("Reference MIDI", verification.reference.source));
  } else if (verification?.tier === 2) {
    summary.append(" · ", link(`Review by ${verification.reviewer}`, verification.source));
  }
  movementReview.append(summary);
  if (notice) {
    const message = document.createElement("p");
    message.textContent = notice;
    movementReview.append(message);
  }
  if (verification?.tier !== 3 || !verification.pending.length) return;
  const pending = document.createElement("ul");
  for (const { measure, description } of verification.pending) {
    const item = document.createElement("li");
    item.textContent = measure ? `Measure ${measure} · ${description}` : description;
    pending.append(item);
  }
  movementReview.append(pending);
}

function chooseWork(work: DemoWork, preferred?: string, updateUrl = false): Promise<void> {
  activeWork = work;
  workChoices.querySelectorAll<HTMLInputElement>("input").forEach((input) => { input.checked = input.value === work.workId; });
  showWorkDetails(work);
  const movement = work.movements.find((entry) => entry.movementId === preferred)
    ?? work.movements.find((entry) => entry.movementId === work.defaultMovementId) ?? work.movements[0];
  movementField.hidden = work.movements.length === 0;
  movementChoices.replaceChildren(...work.movements.map((entry) => {
    const tier = entry.verificationTier;
    const unavailable = entry.availability === "unavailable";
    const label = radioOption("movement", entry.movementId,
      `${movementLabel(work, entry)}${unavailable ? " · Unavailable" : tier === 3 ? " · Tier 3 preview" : ""}`, entry === movement);
    if (!unavailable && (tier === 1 || tier === 2)) {
      const badge = document.createElement("small");
      badge.textContent = `Tier ${tier}`;
      label.append(badge);
    }
    return label;
  }));
  return loadSelection(updateUrl);
}

function showMovement(movement: Movement): void {
  const { asset, work, entry } = movement;
  const groups = selectableVoices(movement);
  const organVoices = groups.some(({ role }) => role !== undefined);
  voiceLegend.textContent = organVoices ? "Organ voices" : movement.performance.voices ? "Parts" : "Voices";
  voices.hidden = groups.length < 2;
  voices.disabled = voices.hidden;
  const choices = groups.map(({ id, name }) => radioOption("voice", id, name, false));
  voiceChoices.replaceChildren(
    radioOption("voice", "", "All voices", true),
    ...(polyphony?.groupControls(choices) ?? choices),
  );
  const { title, score, referenceMidi, verification } = asset.metadata;
  catalogue.textContent = `${catalogueLabel(work, asset.metadata.key ?? work.key)}${verification?.tier === 3 ? " / Tier 3 preview" : ""}`;
  showMovementReview(entry, verification);

  const attribution = score.attribution ?? (referenceMidi && `${referenceMidi.typesetter} (${referenceMidi.edition})`);
  const attributionUrl = score.upstream ?? referenceMidi?.source;
  const license = score.licenseUrl ? link(score.license, score.licenseUrl) : score.license.toLowerCase();
  credits.replaceChildren(
    `${work.composer}, ${title}, ${work.catalogue.label}. ${score.licenseNotes ? "Original MusicXML" : "MusicXML"} from `,
    link(score.edition, score.source),
    ...(score.licenseNotes ? [] : [" (", license, ")"]),
    ...(attribution ? [", based on the ", attributionUrl ? link(attribution, attributionUrl) : attribution] : []),
    ". ",
    score.changes,
    ...(score.licenseNotes ? [" ", score.licenseNotes, " Compact adaptation license ", license, "."] : []),
  );

  selected = movement;
  ornaments.disabled = false;
  polyphonyPanel.hidden = false;
  updateVoice();
}

function selectableVoices({ performance, asset }: Movement) {
  return performance.voices ?? describeVoices(asset.voices).voices;
}

function performanceForVoice(movement: Movement, voice: string): Performance {
  const performance = voice ? soloMusicalVoice(movement.performance, voice) : movement.performance;
  if (ornaments.value === "on") {
    const count = voice ? movement.written.notes.filter(n => n.voiceId === voice).length : movement.written.notes.length;
    const added = performance.notes.length - count;
    ornamentCount.value = added ? `+${added} notes` : "No added notes";
  } else ornamentCount.value = "";
  return performance;
}

ornaments.addEventListener("change", () => {
  if (!selected || !current) return;
  selected.performance = ornaments.value === "on" ? selected.ornamented() : selected.written;
  const voice = element<HTMLInputElement>('input[name="voice"]:checked').value;
  current.performance = performanceForVoice(selected, voice);
  if (visualized === selected) polyphony?.updateNotes(selected.performance);
  // The ornamented timeline shares the original bar boundaries, seek position and A–B marks.
  restartIfPlaying();
});

function updateVoice(): void {
  if (!selected) return;
  stopPlayback();
  resetPractice();
  const voice = element<HTMLInputElement>('input[name="voice"]:checked').value;
  const groups = selectableVoices(selected);
  const group = groups.find(({ id }) => id === voice);
  const label = movementLabel(selected.work, selected.entry);
  current = {
    performance: performanceForVoice(selected, voice),
    label: group ? `${label} · ${group.name}` : label,
    solo: group?.id,
    voiceIds: group ? [] : groups.map(({ id }) => id),
  };
  const showVisuals = visualized === selected && !group;
  polyphony?.setVisible(showVisuals);
  showScore.hidden = Boolean(group) || showVisuals;
  progress.max = current.performance.durationSeconds || 1;
  seekPosition.max = String(progress.max);
  seekPosition.disabled = current.performance.durationSeconds === 0;
  duration.textContent = formatTime(current.performance.durationSeconds);
  setTransport("idle", "Ready");
}

function restartIfPlaying(): void {
  if (transport === "playing") void startPlayback(playback?.position() ?? startSeconds);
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
    a4: a4Input.value === "custom" ? customA4.valueAsNumber : Number(a4Input.value),
    instrument: instrumentInput.value as NonNullable<PlayOptions["instrument"]>,
  };
}

async function startPlayback(position = startSeconds): Promise<void> {
  if (!current) return;
  const { performance, label, voiceIds, solo } = current;
  const view = visualized === selected ? polyphony : undefined;
  const mixer = voiceIds.length ? view : undefined;
  const loop = practice?.prepare(performance, position);
  stopPlayback(loop?.position ?? position);
  const request = attempt;
  setTransport("playing", "Starting audio…");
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
      setTransport("idle", `Finished ${label}`);
    };
    playback = playPerformance(audio, loop?.performance ?? performance, onEnded, voiceIds, {
      ...playbackOptions, muted: mixer && [...mixer.muted], pan: mixer?.pan, startSeconds,
      instrument: (solo && view?.instrumentFor(solo)) || playbackOptions.instrument,
      voiceInstruments: mixer?.voiceInstruments,
    });
    setTransport("playing", `Playing ${label}`);
    updateProgress();
  } catch (error) {
    if (request !== attempt) return;
    const message = error instanceof Error ? error.message : "Unknown audio error";
    setTransport("idle", `Could not play audio. ${message}`);
  }
}

function seek(seconds: number): void {
  if (transport === "playing" && !playbackOptionsAreValid()) return;
  if (practice && practice.positionForPlayback(seconds) !== seconds) {
    practice.disable();
    updateLoopControls();
  }
  if (transport !== "playing") stopPlayback(seconds);
  else void startPlayback(seconds);
}

function updateLoopControls({ a, b, enabled }: LoopPoints = practice?.points ?? { enabled: false }): void {
  const marker = (seconds: number | undefined) => seconds === undefined ? "—" : `${seconds.toFixed(2)} s`;
  loopRange.value = `A ${marker(a)} · B ${marker(b)}`;
  setLoopB.disabled = a === undefined;
  loopToggle.disabled = a === undefined || b === undefined;
  loopToggle.setAttribute("aria-pressed", String(enabled));
}

function resetPractice(): void {
  practice?.reset();
  updateLoopControls();
}

function changeLoop(boundary?: "a" | "b", position = playback?.position() ?? progress.value): void {
  if (!practice || !current) return;
  const wasEnabled = practice.points.enabled;
  const changed = boundary ? practice.mark(boundary, position, current.performance.durationSeconds) : practice.toggle();
  if (!changed) return;
  updateLoopControls();
  if (!wasEnabled && !practice.points.enabled) return;
  if (transport === "playing") void startPlayback(position);
  else {
    const target = practice.positionForPlayback(position);
    if (target !== position) stopPlayback(target);
  }
}

async function markLoopPoint(boundary: "a" | "b"): Promise<void> {
  const selection = current;
  if (!selection) return;
  const position = playback?.position() ?? progress.value;
  if (!practice) {
    const loop = await import("./practice-loop.js").catch(() => undefined);
    if (selection !== current) return;
    if (!loop) {
      status.textContent = "Could not load A–B loop controls.";
      return;
    }
    practice ??= loop.createPracticeLoop();
  }
  changeLoop(boundary, position);
}

function updatePlaybackOptions(): void {
  if (!playbackOptionsAreValid()) return;
  const next = readPlaybackOptions();
  if (next.tempoRate === playbackOptions.tempoRate && next.transpose === playbackOptions.transpose
    && next.temperament === playbackOptions.temperament && next.a4 === playbackOptions.a4
    && next.instrument === playbackOptions.instrument) return;
  playbackOptions = next;
  polyphony?.setTranspose(next.transpose);
  restartIfPlaying();
}

a4Input.addEventListener("change", () => {
  const custom = a4Input.value === "custom";
  customA4.hidden = !custom;
  customA4.disabled = !custom;
});
for (const input of playbackOptionInputs) input.addEventListener("change", updatePlaybackOptions);
seekPosition.addEventListener("pointerdown", () => { draggingPosition = true; });
window.addEventListener("pointerup", () => { draggingPosition = false; });
seekPosition.addEventListener("pointercancel", () => {
  draggingPosition = false;
  showPosition(progress.value);
});
seekPosition.addEventListener("input", () => seekPosition.setAttribute("aria-valuetext", formatTime(seekPosition.valueAsNumber)));
seekPosition.addEventListener("change", () => seek(seekPosition.valueAsNumber));
setLoopA.addEventListener("click", () => { void markLoopPoint("a"); });
setLoopB.addEventListener("click", () => { void markLoopPoint("b"); });
loopToggle.addEventListener("click", () => changeLoop());
play.addEventListener("click", () => { if (playbackOptionsAreValid()) void startPlayback(); });
pause.addEventListener("click", () => {
  stopPlayback(playback?.position() ?? startSeconds);
  setTransport("paused", "Paused");
});
stop.addEventListener("click", () => {
  stopPlayback();
  setTransport("idle", "Stopped");
});

selection.addEventListener("change", ({ target }) => {
  if (!(target instanceof HTMLInputElement)) return;
  if (target.name === "voice") {
    updateVoice();
  } else if (target.name === "work") {
    const work = works.get(target.value);
    if (!work) return;
    const preferred = activeWork?.genre === work.genre
      ? movementChoices.querySelector<HTMLInputElement>('input:checked')?.value : undefined;
    void chooseWork(work, preferred, true);
  } else if (target.name === "movement") {
    void loadSelection(true);
  }
});

selection.addEventListener("submit", (event) => event.preventDefault());
workSearch.addEventListener("input", renderWorks);
for (const filter of filters) filter.addEventListener("change", renderWorks);
clearFilters.addEventListener("click", () => {
  workSearch.value = "";
  for (const filter of filters) filter.value = "";
  renderWorks();
  workSearch.focus();
});

retry.addEventListener("click", () => {
  if (activeWork) void loadSelection();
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

function fetchWorkReview(workId: string): Promise<DemoWork> {
  if (pendingReview?.workId === workId) return pendingReview.promise;
  const controller = new AbortController();
  const promise = fetchModuleData<DemoWork>(`works/${workId}.js`, controller.signal).then((work) => {
    controller.signal.throwIfAborted();
    if (work.workId !== workId || !Array.isArray(work.movements)) throw new Error(`Unexpected review for ${workId}`);
    workReviews.set(workId, work);
    return work;
  }).finally(() => {
    if (pendingReview?.controller === controller) pendingReview = undefined;
  });
  pendingReview = { workId, controller, promise };
  return promise;
}

async function showUnavailableReview(workId: string, entry: DemoMovement, request: number): Promise<void> {
  const cached = workReviews.get(workId);
  if (!cached) showMovementReview(entry, undefined, "Loading verification details…");
  try {
    const work = cached ?? await fetchWorkReview(workId);
    if (request !== selectionAttempt) return;
    const detail = work.movements.find(({ id, movementId }) => id === entry.id && movementId === entry.movementId);
    if (detail?.availability !== "unavailable" || detail.metadata.verification?.tier !== entry.verificationTier) {
      throw new Error(`Unexpected review for ${entry.id}`);
    }
    showMovementReview(entry, detail.metadata.verification);
  } catch {
    if (request !== selectionAttempt) return;
    workReviews.delete(workId);
    showMovementReview(entry, undefined, "Could not load verification details. Retry to try again.");
    retry.hidden = false;
  }
}

async function fetchMovement(work: DemoWork, entry: DemoMovement): Promise<Movement> {
  const { id, movementId } = entry;
  if (pendingMovement?.id === id) return pendingMovement.promise;
  pendingMovement?.controller.abort();
  pendingMovement = undefined;

  const cached = movements.get(id);
  if (cached) return cached;

  const controller = new AbortController();
  const promise = Promise.all([
    fetchModuleData<CompactMovementAsset>(`works/${work.workId}/${movementId}.js`, controller.signal),
    import("../src/compact-performance.js"),
  ]).then(([asset, { compileCompactMovement }]) => {
    controller.signal.throwIfAborted();
    if (asset.id !== id || asset.workId !== work.workId || asset.movementId !== movementId) throw new Error(`Unexpected score for ${id}`);
    const performance = compileCompactMovement(asset);
    const showMixerByDefault = (performance.voices?.length ?? asset.voices?.length ?? 0) > 0;
    function forMixer(timeline: Performance): Performance {
      if (showMixerByDefault) return timeline;
      const voice = { id: "score", name: work.instrumentation?.length === 1 ? work.instrumentation[0] : "Score" };
      return {
        ...timeline, voices: [voice], notes: timeline.notes.map((note) => ({ ...note, voiceId: voice.id })),
      };
    }
    const written = forMixer(performance);
    let ornamented: Performance | undefined;
    const movement: Movement = {
      asset, work, entry, showMixerByDefault, written, performance: written,
      ornamented: () => ornamented ??= forMixer(compileCompactMovement(asset, { ornaments: true })),
    };
    movements.set(id, movement);
    return movement;
  }).finally(() => {
    if (pendingMovement?.controller === controller) pendingMovement = undefined;
  });
  pendingMovement = { id, controller, promise };
  return promise;
}

async function loadScoreView(movement: Movement, request: number): Promise<void> {
  const roll = await import("./polyphony.js").catch(() => undefined);
  if (!roll || request !== selectionAttempt) return;
  const entrances = await roll.loadEntranceAnnotations(movement.asset.id);
  if (request !== selectionAttempt) return;
  polyphony ??= roll.createPolyphony(polyphonyPanel, {
    mute: (id, muted) => playback?.setVoiceMuted(id, muted),
    pan: (id, pan) => playback?.setVoicePan(id, pan),
    presets: instrumentInput,
    instrumentsChanged: restartIfPlaying,
    seek,
  });
  polyphony.setTranspose(playbackOptions.transpose);
  polyphony.show(movement.performance, movement.asset, movement.work.catalogue.label, movementLabel(movement.work, movement.entry), entrances);
  visualized = movement;
}

showScore.addEventListener("click", async () => {
  const movement = selected;
  const view = current;
  if (!movement) return;
  showScore.disabled = true;
  await loadScoreView(movement, selectionAttempt);
  showScore.disabled = false;
  if (view !== current) return;
  if (visualized !== movement) {
    status.textContent = "Could not load the score view.";
    return;
  }
  showScore.hidden = true;
  polyphony?.setVisible(true);
  showPosition(playback?.position() ?? progress.value);
});

async function loadAnalysis(asset: CompactMovementAsset, request: number): Promise<void> {
  const path = `analysis/${asset.workId}/${asset.movementId}.json`;
  if (!availableAnalysis.has(path)) return;
  try {
    const response = await fetch(new URL(path, corpus));
    if (!response.ok || request !== selectionAttempt) return;
    const data = await response.json() as DemoAnalysis;
    if (!data.sizes || !data.analysis || request !== selectionAttempt) return;
    const { showEncoding } = await import("./encoding.js");
    if (request === selectionAttempt) showEncoding(data, asset);
  } catch {
    // Analysis is optional. Score playback and its transport status stay available.
  }
}

async function loadSelection(updateUrl = false): Promise<void> {
  const work = activeWork;
  if (!work) return;
  const selectedId = movementChoices.querySelector<HTMLInputElement>('input:checked')?.value;
  const entry = work.movements.find(({ movementId }) => movementId === selectedId);
  if (updateUrl) {
    const url = new URL(location.href);
    url.searchParams.set("work", work.workId);
    if (entry) url.searchParams.set("movement", entry.movementId);
    else url.searchParams.delete("movement");
    history.replaceState(history.state, "", url);
  }
  const request = ++selectionAttempt;
  const reviewWorkId = entry?.availability === "unavailable" ? work.workId : undefined;
  if (pendingReview && pendingReview.workId !== reviewWorkId) {
    pendingReview.controller.abort();
    pendingReview = undefined;
  }
  stopPlayback();
  resetPractice();
  current = undefined;
  selected = undefined;
  ornaments.disabled = true;
  ornamentCount.value = "";
  visualized = undefined;
  seekPosition.disabled = true;
  voices.hidden = true;
  voices.disabled = true;
  encodingPanel.hidden = true;
  polyphonyPanel.hidden = true;
  polyphony?.setVisible(false);
  catalogue.textContent = catalogueLabel(work, entry?.metadata.key ?? work.key);
  showMovementReview(entry);
  credits.replaceChildren();
  duration.textContent = formatTime(0);
  retry.hidden = true;
  if (work.availability !== "playable" || entry?.availability !== "playable") {
    pendingMovement?.controller.abort();
    pendingMovement = undefined;
    const label = work.availability === "playable" && entry ? movementLabel(work, entry) : work.title;
    setTransport("idle", `${label} is unavailable for playback.`);
    if (entry?.availability === "unavailable") await showUnavailableReview(work.workId, entry, request);
    return;
  }
  const label = movementLabel(work, entry);
  setTransport("idle", `Loading ${work.catalogue.label} ${label}…`);
  try {
    const movement = await fetchMovement(work, entry);
    if (request !== selectionAttempt) return;
    movement.performance = ornaments.value === "on" ? movement.ornamented() : movement.written;
    if (movement.showMixerByDefault) await loadScoreView(movement, request);
    if (request !== selectionAttempt) return;
    showMovement(movement);
    if (movement.showMixerByDefault && visualized !== movement) setTransport("idle", "Ready. Piano roll unavailable.");
    if (availableAnalysis.size) void loadAnalysis(movement.asset, request);
  } catch (error) {
    if (request !== selectionAttempt) return;
    movements.delete(entry.id);
    const message = error instanceof Error ? error.message : "Could not read the score";
    setTransport("idle", `${message}. Select another movement or retry.`);
    retry.hidden = false;
  }
}

async function loadCatalog(): Promise<void> {
  retry.hidden = true;
  setTransport("idle", "Loading catalog…");
  try {
    const catalog = await fetchModuleData<DemoWork[]>("catalog.js");
    for (const work of catalog) {
      works.set(work.workId, work);
      const catalogueTokens = [work.workId, work.catalogue.number, work.catalogue.label, ...work.aliases].map(searchText);
      const namesAndKeys = [work.title, work.key, ...work.movements.map(({ metadata }) => metadata.key)].filter(Boolean).join(" ");
      workSearchIndex.set(work, [...catalogueTokens, ...catalogueTokens.map((token) => token.replaceAll(" ", "")), searchText(namesAndKeys)].join(" "));
    }
    populateFilter(collectionFilter, catalog.map(({ collection }) => collection));
    populateFilter(genreFilter, catalog.map(({ genre }) => genre), genreLabel);
    populateFilter(instrumentationFilter, catalog.flatMap(({ instrumentation }) => instrumentation));
    const query = new URLSearchParams(location.search);
    const linkedWork = works.get(query.get("work") ?? "");
    const mainWork = linkedWork ?? catalog.find(({ workId, availability }) => workId === "bwv846" && availability === "playable")
      ?? catalog.find(({ availability }) => availability === "playable") ?? catalog[0];
    if (!mainWork) throw new Error("The catalog contains no works");
    const initial = chooseWork(mainWork, linkedWork ? query.get("movement") ?? undefined : undefined);
    renderWorks();
    await initial;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read the catalog";
    setTransport("idle", `${message}. Retry to load the catalog.`);
    retry.hidden = false;
  }
}

void loadCatalog();
