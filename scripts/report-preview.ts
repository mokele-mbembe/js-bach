import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { appendFileSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { chromium, type Page, type Request } from "playwright";
import { checkBrowserApi } from "./browser-api-check.js";
import { catalogueAudioCases } from "./catalogue-audio-cases.js";
import { compactMovementFiles } from "./compact-package.js";
import { works, type CorpusWork } from "./corpus.js";
import { allegro, concerto, kyrie, largo, organ, type OrchestralScore } from "./orchestral-audio-check.js";
import { checkPianoRoll } from "./piano-roll-check.js";
import { checkPreviewRaces } from "./preview-races.js";
import { checkUnifiedDemo, measureColdSamples, measureTransfer } from "./unified-demo-check.js";

interface PackedPreview {
  name: string;
  version: string;
  filename: string;
  unpackedSize: number;
}

declare global {
  interface Window {
    jsBachOscillatorStarts: number;
    jsBachVoiceGainChanges: { bus: number; target: number; initialGain?: number }[];
    jsBachVoicePanChanges: { bus: number; target: number }[];
  }
}

const entry = "dist/scripts/serve-demo.js";
const catalog = "/corpus/catalog.js";
const prelude = "/corpus/works/bwv846/prelude.js";
const fugue = "/corpus/works/bwv846/fugue.js";
const fugue847 = "/corpus/works/bwv847/fugue.js";
const fugue848 = "/corpus/works/bwv848/fugue.js";
const repeatPrelude = "/corpus/works/bwv869/prelude.js";
const soloViolinCollection = "Sonatas and Partitas for Solo Violin";
const published030 = { download: 2_393_654, unpacked: 6_135_660, count: 7, body: 41_380, transfer: 42_929 };
const published060 = { count: 16, body: 47_418, transfer: 51_291, catalogBody: 3_630 };
const wave1Batch3 = { count: 16, body: 51_971, transfer: 55_844, catalogBody: 8_183 };
const wave1Batch4 = { count: 16, body: 53_064, transfer: 56_937, catalogBody: 9_276 };
const wave1Batch4b = { count: 16, body: 52_844, transfer: 56_717, catalogBody: 9_056 };
const wave1Batch5 = { count: 16, body: 55_936, transfer: 59_810, catalogBody: 12_148 };
const wave1Batch6a = { count: 16, body: 55_508, transfer: 59_382, catalogBody: 11_720 };
const compactFirstPlay = { count: 16, nonCatalogueTransferBudget: 52_000 - published060.catalogBody };

async function play(page: Page, title: string): Promise<void> {
  await page.evaluate(() => { window.jsBachOscillatorStarts = 0; });
  await page.locator("#play").click();
  await page.getByText(`Playing ${title}`, { exact: true }).waitFor();
  await page.waitForFunction(() => window.jsBachOscillatorStarts > 0);
}

async function waitForUnavailableMovement(page: Page, title: string): Promise<void> {
  await page.getByText(`${title} is unavailable for playback.`, { exact: true }).waitFor();
  await page.locator("#movement-review").getByText("Loading verification details…", { exact: true }).waitFor({ state: "hidden" });
  assert.ok(await page.locator("#retry").isHidden(), "Work metadata should load successfully");
  assert.ok(await page.locator("#play").isDisabled());
}

async function checkCelloDemo(page: Page, address: string, requests: Request[], workId: string): Promise<void> {
  const suite = works.find((work) => work.workId === workId);
  assert.ok(suite);
  const available = suite.movements.filter(({ availability }) => availability === "playable");
  const linked = available.at(-1);
  assert.ok(linked);
  const url = new URL(address);
  url.searchParams.set("work", suite.workId);
  url.searchParams.set("movement", linked.movementId);
  const firstRequest = requests.length;
  const route = (id: string) => `/corpus/works/${suite.workId}/${id}.js`;
  const suiteRequests = () => requests.slice(firstRequest).map((request) => new URL(request.url()));
  const corpusPaths = () => suiteRequests().map(({ pathname }) => pathname).filter((path) => path.startsWith("/corpus/"));
  const expectedPaths = new Set([catalog, route(linked.movementId)]);
  const choices = page.locator("#movement-choices");

  await page.goto(url.href);
  await page.getByRole("heading", { name: suite.title }).waitFor();
  assert.deepEqual(await choices.locator("input").evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value)),
    suite.movements.map(({ movementId }) => movementId));
  await play(page, linked.title);
  await page.locator("#stop").click();
  assert.deepEqual(corpusPaths(), [...expectedPaths], "Cold deep link must fetch only the catalog and selected score");

  for (const entry of suite.movements) {
    const playable = entry.availability === "playable";
    await choices.getByText(`${entry.title}${playable ? "" : " · Unavailable"}`, { exact: true }).click();
    if (playable) {
      await play(page, entry.title);
      assert.ok((await page.locator("#credits").innerText()).includes(suite.catalogue.label));
      await page.locator("#stop").click();
      expectedPaths.add(route(entry.movementId));
    } else {
      await waitForUnavailableMovement(page, entry.title);
      expectedPaths.add(`/corpus/works/${workId}.js`);
    }
    assert.equal(new URL(page.url()).searchParams.get("movement"), entry.movementId);
    assert.deepEqual(corpusPaths(), [...expectedPaths], `${entry.id} must fetch only its expected corpus files`);
  }
  assert.ok(suiteRequests().every(({ origin }) => origin === url.origin), "Cello playback should work offline");
}

async function checkWorkDefaults(page: Page, address: string, requests: Request[]): Promise<void> {
  const url = new URL(address);
  const selectedMovement = page.locator("#movement-choices input:checked");
  const corpusPaths = (since: number) => requests.slice(since).map((request) => new URL(request.url()).pathname)
    .filter((path) => path.startsWith("/corpus/"));

  for (const [workId, expectedDefault] of [
    ["bwv825", "praeludium"], ["bwv826", "sinfonia"], ["bwv827", "fantaisie"], ["bwv828", "ouverture"], ["bwv829", "preambule"],
    ["bwv830", "toccata"], ["bwv1008"], ["bwv1009"], ["bwv1010"], ["bwv1011", "prelude"], ["bwv1012", "prelude"],
    ["bwv1048", "allegro"], ["bwv1049", "andante"],
  ] as const) {
    const work = works.find((item) => item.workId === workId);
    const selected = work?.movements.find(({ movementId }) => movementId === work.defaultMovementId);
    assert.ok(selected?.availability === "playable", `${workId} must have a playable default`);
    const { movementId, title } = selected;
    if (expectedDefault) assert.equal(movementId, expectedDefault);
    url.search = new URLSearchParams({ work: workId }).toString();
    const firstRequest = requests.length;
    await page.goto(url.href);
    await play(page, title);
    assert.equal(await selectedMovement.inputValue(), movementId);
    assert.deepEqual(corpusPaths(firstRequest), [catalog, `/corpus/works/${workId}/${movementId}.js`]);
    await page.locator("#stop").click();
  }

  // Work selection retains the previous movement type within the same genre.
  // Start from the WTC to exercise the suite default when selecting a work.
  await page.goto(address);
  await page.getByText("Ready", { exact: true }).waitFor();
  const firstRequest = requests.length;
  await page.locator("#works").getByText(/^BWV 1009 · /).click();
  await play(page, "Prelude");
  assert.equal(await selectedMovement.inputValue(), "prelude");
  assert.equal(new URL(page.url()).searchParams.get("movement"), "prelude");
  assert.deepEqual(corpusPaths(firstRequest), ["/corpus/works/bwv1009/prelude.js"]);
  await page.locator("#stop").click();
}

async function checkCollectionDeepLinks(page: Page, address: string, requests: Request[], collection: string) {
  const url = new URL(address);
  let played = 0;
  let unavailable = 0;
  for (const work of works.filter((work) => work.collection === collection)) {
    for (const movement of work.movements) {
      const { movementId, title } = movement;
      const key = movement.key ?? work.key;
      const suffix = ` in ${key}`;
      const label = key && title.endsWith(suffix) ? title.slice(0, -suffix.length) : title;
      url.search = new URLSearchParams({ work: work.workId, movement: movementId }).toString();
      const firstRequest = requests.length;
      await page.goto(url.href);
      const scorePaths = [catalog];
      if (movement.availability === "playable") {
        await play(page, label);
        if (collection === "Six Little Preludes" || collection === "Keyboard Partitas") {
          const mixer = page.locator("#mute-choices");
          assert.deepEqual(await mixer.locator('input[type="checkbox"]').evaluateAll(
            (inputs: HTMLInputElement[]) => inputs.map(({ value }) => value)), ["upper", "lower"]);
          await mixer.getByText("Mute Upper", { exact: true }).click();
          await mixer.getByText("Mute Lower", { exact: true }).click();
          await page.locator("#reset-mixer").click();
          assert.deepEqual(await page.evaluate(() => window.jsBachVoiceGainChanges),
            [0, 1].flatMap((target) => [0, 1].map((bus) => ({ bus, target, initialGain: 1 }))),
            `${movement.id} must mute and restore the two voices independently`);
        }
        await page.locator("#stop").click();
        await page.getByText("Stopped", { exact: true }).waitFor();
        scorePaths.push(`/corpus/works/${work.workId}/${movementId}.js`);
        played++;
      } else {
        const unavailableLabel = work.availability === "unavailable" ? work.title : label;
        await page.getByText(`${unavailableLabel} is unavailable for playback.`, { exact: true }).waitFor();
        assert.ok(await page.locator("#play").isDisabled(), `${movement.id} must be unavailable`);
        const review = page.locator("#movement-review");
        const verification = movement.verification;
        assert.ok(verification?.tier === 3 && verification.pending.length, `${movement.id} must have pending evidence`);
        for (const { measure, description } of verification.pending) {
          await review.getByText(measure ? `Measure ${measure} · ${description}` : description, { exact: true }).waitFor();
        }
        assert.equal(await review.getByRole("link", { name: verification.edition.name }).getAttribute("href"), verification.edition.source);
        scorePaths.push(`/corpus/works/${work.workId}.js`);
        unavailable++;
      }
      const requested = requests.slice(firstRequest).map((request) => new URL(request.url()));
      assert.ok(requested.every(({ origin }) => origin === url.origin), `${movement.id} must work offline`);
      assert.deepEqual(requested.map(({ pathname }) => pathname).filter((path) => path.startsWith("/corpus/")),
        scorePaths, `${movement.id} must request only its expected corpus files`);
    }
  }
  assert.ok(played > 0, `Expected playable movements in ${collection}`);
  return { collection, played, unavailable };
}

async function checkSoloViolinSelection(page: Page, address: string, requests: Request[], work: CorpusWork): Promise<void> {
  const playable = work.movements.find(({ movementId }) => movementId === work.defaultMovementId);
  const pending = work.movements.filter(({ availability }) => availability === "unavailable");
  assert.ok(playable?.availability === "playable");

  const url = new URL(address);
  url.search = new URLSearchParams({ work: work.workId }).toString();
  const firstRequest = requests.length;
  const corpusPaths = () => requests.slice(firstRequest).map((request) => new URL(request.url()).pathname)
    .filter((path) => path.startsWith("/corpus/"));
  const scorePaths = [catalog, `/corpus/works/${work.workId}/${playable.movementId}.js`];
  const expected = [...scorePaths, `/corpus/works/${work.workId}.js`];
  const choices = page.locator("#movement-choices");
  const select = (id: string) => choices.locator(`label:has(input[value="${id}"])`).click();
  await page.goto(url.href);
  await page.getByText("Ready", { exact: true }).waitFor();
  assert.equal(await choices.locator("input:checked").inputValue(), playable.movementId);
  assert.deepEqual(corpusPaths(), scorePaths);
  for (const genre of ["sonata", "partita"]) {
    assert.equal(await page.locator(`#filter-genre option[value="${genre}"]`).textContent(), genre);
  }
  for (const entry of [...pending, pending[0]]) {
    await select(entry.movementId);
    await page.locator("#movement-review").getByText("Unavailable for playback", { exact: false }).waitFor();
    await page.locator("#movement-review ul li").first().waitFor();
    assert.ok(await page.locator("#play").isDisabled());
    assert.deepEqual(corpusPaths(), expected);
  }
  await select(playable.movementId);
  await page.getByText("Ready", { exact: true }).waitFor();
  assert.deepEqual(corpusPaths(), expected, "Returning to the solo violin movement should reuse its score");
}

async function checkCounterpointFilters(page: Page, address: string, work: CorpusWork, alias: string): Promise<void> {
  await page.goto(address);
  const genre = page.locator("#filter-genre");
  assert.equal(await genre.locator('option[value="counterpoint"]').textContent(), "counterpoint");
  await genre.selectOption("counterpoint");
  const collection = page.locator("#filter-collection");
  assert.equal(await collection.locator(`option[value="${work.collection}"]`).textContent(), work.collection);
  await collection.selectOption(work.collection);
  const instrumentation = page.locator("#filter-instrumentation");
  assert.equal(await instrumentation.locator('option[value="open score"]').textContent(), "open score");
  await instrumentation.selectOption("open score");
  const choices = page.locator("#works label");
  assert.equal(await choices.count(), 1);
  assert.equal(await choices.innerText(), `${work.catalogue.label} · ${work.title}`);
  await page.locator("#work-search").fill(alias);
  assert.equal(await choices.count(), 1, "The German alias must match the filtered work");
  assert.equal(await choices.locator("input").inputValue(), work.workId);
}

async function checkOrchestralDemo(page: Page, address: string, requests: Request[], score: OrchestralScore): Promise<void> {
  const { workId, movementId, parts } = score;
  const work = works.find((entry) => entry.workId === workId);
  const movement = work?.movements.find((entry) => entry.movementId === movementId);
  assert.ok(work && movement?.score);
  const { title, score: provenance, verification } = movement;
  const label = `${work.catalogue.label} ${title}`;
  const url = new URL(address);
  url.search = new URLSearchParams({ work: workId, movement: movementId }).toString();
  const requestIndex = requests.length;
  const workRequests = () => requests.slice(requestIndex).map((request) => new URL(request.url()));
  const corpusPaths = () => workRequests().map(({ pathname }) => pathname).filter((path) => path.startsWith("/corpus/"));
  const expectedPaths = new Set([catalog, `/corpus/works/${workId}/${movementId}.js`]);
  await page.route((urlToLoad) => urlToLoad.origin !== url.origin, (route) => route.abort());
  await page.goto(url.href);
  await page.getByRole("heading", { name: work.title }).waitFor();
  if (verification?.tier === 3) {
    await page.locator("#movement-choices").getByText(`${title} · Tier 3 preview`, { exact: true }).waitFor();
    await page.locator("#catalogue").filter({ hasText: "Tier 3 preview" }).waitFor();
    for (const { description } of verification.pending) {
      await page.locator("#movement-review").filter({ hasText: description }).waitFor();
    }
  }
  if (verification?.tier === 3 || workId === "bwv232") {
    const credits = page.locator("#credits");
    if (provenance.licenseNotes) {
      await credits.filter({ hasText: provenance.licenseNotes }).waitFor();
    }
    const sourceLink = credits.getByRole("link", { name: provenance.edition, exact: true });
    assert.equal(await sourceLink.getAttribute("href"), provenance.source, "The preview must identify the pinned source");
    if (provenance.licenseUrl) {
      const licenseLink = credits.getByRole("link", { name: provenance.license, exact: true });
      assert.equal(await licenseLink.getAttribute("href"), provenance.licenseUrl, "The preview must link to the score licence");
      if (provenance.licenseNotes) {
        assert.match(await sourceLink.evaluate((anchor) => anchor.previousSibling?.textContent ?? ""),
          /Score from $/);
        assert.match(await licenseLink.evaluate((anchor) => anchor.previousSibling?.textContent ?? ""),
          /Compact adaptation license $/);
      }
    }
  }
  const panel = page.locator("#polyphony");
  await panel.getByRole("heading", { name: `${label} · piano roll` }).waitFor();
  if (parts.some(({ role }) => role)) await page.getByText("Organ voices", { exact: true }).waitFor();
  for (const summary of await panel.locator("#mute-choices details summary").all()) await summary.click();
  const muteButtons = panel.locator('input[type="checkbox"]');
  assert.deepEqual(await muteButtons.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value)),
    parts.map(({ id }) => id));
  const swatches = await panel.locator("#mute-choices label").evaluateAll((labels: HTMLLabelElement[]) =>
    labels.map((label) => label.style.getPropertyValue("--voice-color")));
  assert.equal(new Set(swatches).size, parts.length, "Each part must have its own piano-roll color");
  const gainBefore = await page.evaluate(() => window.jsBachVoiceGainChanges.length);
  const panBefore = await page.evaluate(() => window.jsBachVoicePanChanges.length);
  if (score.durationSeconds < 10) {
    const rate = page.locator("#tempo-rate");
    await rate.fill("0.5");
    await rate.press("Tab");
  }
  await play(page, title);
  const spread = panel.getByRole("button", { name: "Spread voices" });
  await spread.click();
  assert.equal(await spread.getAttribute("aria-pressed"), "true");
  for (const { name } of parts) await panel.getByText(`Mute ${name}`, { exact: true }).click();
  await page.waitForFunction(() => document.querySelector<HTMLProgressElement>("#progress")!.value > 0);
  for (const { name } of parts) await panel.getByText(`Mute ${name}`, { exact: true }).click();
  await spread.click();
  const { gains, pans } = await page.evaluate(({ gainBefore, panBefore }) => ({
    gains: window.jsBachVoiceGainChanges.slice(gainBefore), pans: window.jsBachVoicePanChanges.slice(panBefore),
  }), { gainBefore, panBefore });
  const buses = gains.slice(0, parts.length).map(({ bus }) => bus);
  assert.equal(new Set(buses).size, parts.length, "Each part checkbox must update a separate GainNode");
  assert.deepEqual(gains, [0, 1].flatMap((target) => buses.map((bus) => ({ bus, target, initialGain: 1 }))));
  assert.deepEqual(pans, [true, false].flatMap((spread) => parts.map((_, bus) => ({
    bus: panBefore + bus, target: spread ? 2 * bus / (parts.length - 1) - 1 : 0,
  }))), "Spread and reset must update each independent stereo panner");
  await page.locator("#stop").click();

  const solo = parts.find(({ firstPitch }) => firstPitch) ?? parts[1];
  for (const summary of await page.locator("#voice-choices details summary").all()) await summary.click();
  await page.locator("#voice-choices").getByText(solo.name, { exact: true }).click();
  await play(page, `${title} · ${solo.name}`);
  assert.deepEqual(corpusPaths(), [...expectedPaths], "Playback and solo must share the selected score");
  const unavailable = work.movements.filter(({ availability }) => availability === "unavailable");
  const chooseMovement = (id: string) => page.locator(`#movement-choices label:has(input[value="${id}"])`).click();
  for (const entry of unavailable) {
    await chooseMovement(entry.movementId);
    await waitForUnavailableMovement(page, entry.title);
    assert.ok(await page.locator("#stop").isDisabled());
    assert.ok(await panel.isHidden());
    assert.equal(new URL(page.url()).searchParams.get("movement"), entry.movementId);
    expectedPaths.add(`/corpus/works/${workId}.js`);
    assert.deepEqual(corpusPaths(), [...expectedPaths], `${entry.id} must fetch only work metadata on the first unavailable selection`);
  }
  if (unavailable.length > 0) {
    await chooseMovement(movementId);
    await play(page, title);
  }
  await page.locator("#stop").click();
  assert.ok(workRequests().every(({ origin }) => origin === url.origin), `${label} must work offline`);
  assert.deepEqual(corpusPaths(), [...expectedPaths], "Returning to the selected score must use the cache");
}

async function checkDemo(address: string, packageRoot: string) {
  const browser = await chromium.launch({ channel: process.env.JS_BACH_BROWSER_CHANNEL });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10_000);
    await page.addInitScript(() => {
      window.jsBachOscillatorStarts = 0;
      window.jsBachVoiceGainChanges = [];
      window.jsBachVoicePanChanges = [];
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (when) {
        start.call(this, when);
        window.jsBachOscillatorStarts++;
      };
      const masters = new WeakSet<GainNode>();
      const initialGains = new WeakMap<AudioParam, number>();
      const pans = new WeakSet<AudioParam>();
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (this: AudioNode, destination: AudioNode | AudioParam) {
        if (this instanceof GainNode) {
          if (destination === this.context.destination) masters.add(this);
          else if (destination instanceof StereoPannerNode || (destination instanceof GainNode && masters.has(destination))) {
            initialGains.set(this.gain, this.gain.value);
          }
        }
        if (destination instanceof StereoPannerNode) pans.add(destination.pan);
        return Reflect.apply(connect, this, arguments);
      } as typeof connect;
      const buses = new WeakMap<AudioParam, number>();
      const panners = new WeakMap<AudioParam, number>();
      const setTarget = AudioParam.prototype.setTargetAtTime;
      AudioParam.prototype.setTargetAtTime = function (target, time, timeConstant) {
        const initialGain = initialGains.get(this);
        if (initialGain !== undefined) {
          if (!buses.has(this)) buses.set(this, window.jsBachVoiceGainChanges.length);
          window.jsBachVoiceGainChanges.push({ bus: buses.get(this)!, target, initialGain });
        }
        if (pans.has(this)) {
          if (!panners.has(this)) panners.set(this, window.jsBachVoicePanChanges.length);
          window.jsBachVoicePanChanges.push({ bus: panners.get(this)!, target });
        }
        return setTarget.call(this, target, time, timeConstant);
      };
    });
    const requests: Request[] = [];
    page.on("request", (request) => requests.push(request));
    const scoreRequests = () => requests.filter((request) => new URL(request.url()).pathname.startsWith("/corpus/"));
    const scorePaths = () => scoreRequests().map((request) => new URL(request.url()).pathname);

    await page.goto(address);
    await play(page, "Prelude");
    assert.doesNotMatch(await page.locator("#catalogue").textContent() ?? "", /Tier 3 preview/,
      "The verified WTC prelude must not appear as a Tier 3 preview");
    assert.deepEqual(scorePaths(), [catalog, prelude], "Cold playback should request only the catalog and BWV 846 prelude");
    const [firstPlay, firstScore] = await Promise.all([measureTransfer(requests.slice()), measureTransfer(scoreRequests())]);
    assert.equal(firstPlay.count, compactFirstPlay.count, "Cold playback request count changed");
    const catalogBody = firstScore.resources.find(({ path }) => path === catalog)?.body;
    assert.ok(catalogBody !== undefined, "Expected the catalogue response in the cold trace");
    const otherTransfer = firstPlay.transfer - catalogBody;
    assert.ok(otherTransfer <= compactFirstPlay.nonCatalogueTransferBudget,
      `Cold playback transferred ${otherTransfer} B outside the catalogue body, above the ${compactFirstPlay.nonCatalogueTransferBudget} B budget`);
    assert.ok(requests.every((request) => new URL(request.url()).origin === new URL(address).origin),
      "The installed demo should play without network access beyond the local CLI");
    assert.ok(requests.every((request) => !/\/demo\/(?:polyphony|practice-loop)\.js$/u.test(request.url())),
      "The piano roll and loop logic should stay deferred until requested or needed");
    assert.equal(firstPlay.resources.find(({ path }) => path === "/")?.encoding, "gzip", "Cold HTML should use gzip when accepted");

    await page.getByText("Fugue", { exact: true }).click();
    const panel = page.locator("#polyphony");
    await panel.waitFor();
    assert.equal(await panel.getByRole("checkbox").count(), 4);
    assert.equal(await panel.locator("#fugue-entrances li").count(), 4);
    await play(page, "Fugue");
    const timeline = () => page.locator("#progress").evaluate((progress: HTMLProgressElement) => ({
      value: progress.value, max: progress.max,
    }));
    await page.waitForFunction(() => document.querySelector<HTMLProgressElement>("#progress")!.value > 0.5);
    const beforeMute = await timeline();
    await panel.getByText("Mute Alto", { exact: true }).click();
    assert.ok(await panel.getByRole("checkbox", { name: "Mute Alto" }).isChecked());
    const muted = await timeline();
    assert.ok(muted.value >= beforeMute.value);
    await page.waitForFunction((value) => document.querySelector<HTMLProgressElement>("#progress")!.value > value, muted.value);
    await panel.getByText("Mute Alto", { exact: true }).click();
    assert.ok(!await panel.getByRole("checkbox", { name: "Mute Alto" }).isChecked());
    assert.equal(await page.locator("#status").textContent(), "Playing Fugue");
    const afterRestore = await timeline();
    assert.ok(afterRestore.value > muted.value);
    assert.equal(afterRestore.max, beforeMute.max);
    assert.deepEqual(await page.evaluate(() => window.jsBachVoiceGainChanges), [
      { bus: 0, target: 0, initialGain: 1 }, { bus: 0, target: 1, initialGain: 1 },
    ]);
    await page.locator("#stop").click();

    for (const voice of ["Soprano", "Alto", "Tenor", "Bass"]) {
      await page.getByText(voice, { exact: true }).click();
      assert.ok(await panel.locator("#score-visuals").isHidden());
      assert.ok(await panel.locator("#loop-set-a").isVisible(), "Solo playback should retain practice controls");
      await play(page, `Fugue · ${voice}`);
      await page.locator("#stop").click();
      await page.getByText("Stopped", { exact: true }).waitFor();
    }
    assert.deepEqual(scorePaths(), [catalog, prelude, fugue], "The fugue and voice changes should share one payload");

    await page.locator("#works").getByText(/^BWV 847 · /).click();
    await panel.getByRole("heading", { name: /BWV 847 fugue/i }).waitFor();
    const bass = panel.getByRole("checkbox", { name: "Mute Bass" });
    await panel.getByText("Mute Bass", { exact: true }).click();
    assert.ok(await bass.isChecked());
    await play(page, "Fugue");
    const preMuted = await timeline();
    assert.ok(preMuted.max > 97 && preMuted.max < 98, "Muting bass should preserve the full BWV 847 timeline");
    await page.waitForFunction((value) => document.querySelector<HTMLProgressElement>("#progress")!.value > value, preMuted.value);
    assert.deepEqual(await page.evaluate(() => window.jsBachVoiceGainChanges.slice(2)), [],
      "A voice muted before play should start without a live gain ramp");
    await panel.getByText("Mute Bass", { exact: true }).click();
    const restoredBass = await page.evaluate(() => window.jsBachVoiceGainChanges.slice(2).map(({ target, initialGain }) => ({ target, initialGain })));
    assert.deepEqual(restoredBass, [{ target: 1, initialGain: 0 }],
      "Restoring the Bass should turn up the bus that started at zero gain");
    await panel.getByText("Mute Bass", { exact: true }).click();
    assert.ok(await bass.isChecked());

    await page.locator("#works").getByText(/^BWV 848 · /).click();
    await panel.getByRole("heading", { name: /BWV 848 fugue/i }).waitFor();
    assert.ok(!await bass.isChecked(), "Mute selections should belong to the current movement");
    assert.ok(await page.locator("#stop").isDisabled(), "Switching works should stop the old playback");
    assert.equal((await timeline()).value, 0);

    await page.locator("#works").getByText(/^BWV 846 · /).click();
    await panel.getByRole("heading", { name: /BWV 846 fugue/i }).waitFor();
    await page.getByText("Prelude", { exact: true }).click();
    await page.locator("#works").getByText(/^BWV 869 · /).click();
    await play(page, "Prelude");
    await page.locator("#stop").click();
    await page.locator("#works").getByText(/^BWV 846 · /).click();
    await play(page, "Prelude");
    assert.deepEqual(scorePaths(), [catalog, prelude, fugue, fugue847, fugue848, repeatPrelude],
      "Work changes should fetch only the current movement and cache prior loads");
    for (const workId of ["bwv1007", "bwv1008", "bwv1011"]) await checkCelloDemo(page, address, requests, workId);
    const origin = new URL(address).origin;
    await page.route((target) => target.origin !== origin, (route) => route.abort());
    await checkWorkDefaults(page, address, requests);
    const collectionChecks = [
      await checkCollectionDeepLinks(page, address, requests, "Two-Part Inventions"),
      await checkCollectionDeepLinks(page, address, requests, "Three-Part Sinfonias"),
      await checkCollectionDeepLinks(page, address, requests, "Keyboard Partitas"),
      await checkCollectionDeepLinks(page, address, requests, "Six Little Preludes"),
      await checkCollectionDeepLinks(page, address, requests, "Orgelbüchlein"),
      await checkCollectionDeepLinks(page, address, requests, "Cello Suites"),
      await checkCollectionDeepLinks(page, address, requests, "Goldberg Variations"),
      await checkCollectionDeepLinks(page, address, requests, "Violin Concertos"),
      await checkCollectionDeepLinks(page, address, requests, "Brandenburg Concertos"),
      await checkCollectionDeepLinks(page, address, requests, "Orchestral Suites"),
      await checkCollectionDeepLinks(page, address, requests, soloViolinCollection),
      await checkCollectionDeepLinks(page, address, requests, "The Art of Fugue"),
      await checkCollectionDeepLinks(page, address, requests, "The Musical Offering"),
    ];
    for (const [workId, alias] of [["bwv1080", "Die Kunst der Fuge"], ["bwv1079", "Musikalisches Opfer"]]) {
      const work = works.find((entry) => entry.workId === workId);
      assert.ok(work);
      await checkCounterpointFilters(page, address, work, alias);
    }
    const mixedViolinWorks = works.filter(({ collection, availability, movements }) => collection === soloViolinCollection &&
      availability === "playable" && movements.some((movement) => movement.availability === "unavailable"));
    for (const work of mixedViolinWorks) await checkSoloViolinSelection(page, address, requests, work);
    for (const score of [concerto, largo, allegro, kyrie, organ, ...catalogueAudioCases()]) {
      if (score.parts.length > 0) await checkOrchestralDemo(page, address, requests, score);
    }
    await checkPreviewRaces(browser, address);
    await checkUnifiedDemo(browser, address);
    const goldberg = works.find(({ workId }) => workId === "bwv988");
    const goldbergDefault = goldberg?.movements.find(({ movementId }) => movementId === goldberg.defaultMovementId);
    assert.ok(goldberg && goldbergDefault?.availability === "playable", "Expected a playable Goldberg default movement");
    const goldbergStart = requests.length;
    await page.goto(`${address}?work=bwv988`);
    assert.equal(await page.locator("#movement-choices input:checked").inputValue(), goldbergDefault.movementId);
    await play(page, goldbergDefault.title);
    assert.deepEqual(requests.slice(goldbergStart).map((request) => new URL(request.url()).pathname)
      .filter((path) => path.startsWith("/corpus/")), [catalog, `/corpus/works/bwv988/${goldbergDefault.movementId}.js`]);
    await page.locator("#stop").click();
    const additional = [
      { workId: goldberg.workId, movementId: goldbergDefault.movementId, title: goldbergDefault.title },
      { workId: "bwv988", movementId: "variation-07", title: "Variation 7" },
      { workId: "bwv1008", movementId: "courante", title: "Courante" },
      { workId: largo.workId, movementId: largo.movementId, title: "Largo ma non tanto" },
      { workId: allegro.workId, movementId: allegro.movementId, title: "Allegro" },
    ];
    const coldSamples = [{ workId: "bwv846", movementId: "prelude", ...firstPlay }, ...await measureColdSamples(browser, address, additional)];
    const ensembleAudio = await checkBrowserApi(browser, address, packageRoot);
    await checkPianoRoll(browser, address);
    return { firstPlay, firstScore, catalogBody, coldSamples, ensembleAudio, collectionChecks };
  } finally {
    await browser.close();
  }
}

const metadata = resolve(process.argv[2] ?? "dist/npm/pack.json");
const reports: PackedPreview[] = JSON.parse(readFileSync(metadata, "utf8"));
assert.equal(reports.length, 1, "Inspect exactly one npm archive");
const [archive] = reports;
const project = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
assert.equal(archive.name, "@mokele-mbembe/js-bach");
assert.equal(archive.version, project.version);
const tarball = join(dirname(metadata), archive.filename);
const download = statSync(tarball).size;
// npm's JSON logger may redact the UUID in generated paths. Inspect the archive itself.
const paths = new Set(execFileSync("tar", ["-tzf", tarball], { encoding: "utf8" }).trimEnd().split("\n")
  .map((path) => path.replace(/^package\//, "")));
for (const path of ["LICENSE", "README.md", "SCORE-LICENSES.md", entry, "dist/catalog.js", "dist/library.js"]) {
  assert.ok(paths.has(path), `Missing ${path} from the npm tarball`);
}
assert.ok([...paths].every((path) => !path.startsWith("source/") && !/\.(?:mxl|mid|playback\.json)$/u.test(path)),
  "The runtime package must leave originals and legacy playback files out of the tarball");
const leaves = [...paths].filter((path) => /^dist\/works\/[^/]+\/[^/]+\.js$/u.test(path) && !path.endsWith("/all.js")).sort();
assert.deepEqual(leaves, [...compactMovementFiles].sort());
const directory = mkdtempSync(join(tmpdir(), "js-bach-preview-report-"));
try {
  execFileSync("tar", ["-xzf", tarball, "-C", directory]);
  const packageRoot = join(directory, "package");

  const server = spawn(process.execPath, [join(packageRoot, entry)], {
    env: { ...process.env, PORT: "0" }, stdio: ["ignore", "pipe", "inherit"],
  });
  const closed = once(server, "close");
  const output = createInterface({ input: server.stdout });
  try {
    const [line] = await once(output, "line", { signal: AbortSignal.timeout(10_000) });
    const address = /^Demo at (http:\/\/127\.0\.0\.1:\d+\/)$/u.exec(line)?.[1];
    assert.ok(address, `Could not locate preview server: ${line}`);
    const { firstPlay, firstScore, catalogBody, coldSamples, ensembleAudio, collectionChecks } = await checkDemo(address, packageRoot);
    const report = [
      "## npm preview and cold first play", "",
      `Measured from the packed ${archive.name}@${archive.version} in a fresh Chromium page playing the BWV 846 prelude.`,
      "Requests are counted from navigation until Playwright detects the first scheduled oscillator. Browser-internal requests such as the implicit favicon may be omitted. Byte totals cover the complete HTTP responses for the observed requests.", "",
      "The installed CLI negotiates gzip for HTML, JavaScript and CSS, including the catalog and compact movement modules. The 0.3.0 preview served its catalog and playback JSON without compression.", "",
      "| npm package | Published 0.3.0 (B) | Candidate (B) | Change (B) |", "| --- | ---: | ---: | ---: |",
      `| Download (.tgz) | ${published030.download} | ${download} | ${download - published030.download} |`,
      `| Unpacked files | ${published030.unpacked} | ${archive.unpackedSize} | ${archive.unpackedSize - published030.unpacked} |`, "",
      `The published 0.3.0 archive matches the npm integrity recorded in the corpus baseline. Against the earlier 2,393,738 B comparison figure, the download changes by ${download - 2_393_738} B.`, "",
      "| First play | Requests | Response body bytes | Response bytes with headers |", "| --- | ---: | ---: | ---: |",
      `| Published 0.3.0 | ${published030.count} | ${published030.body} | ${published030.transfer} |`,
      `| Published 0.6.0 | ${published060.count} | ${published060.body} | ${published060.transfer} |`,
      `| Wave 1 Batch 3 (PR #54) | ${wave1Batch3.count} | ${wave1Batch3.body} | ${wave1Batch3.transfer} |`,
      `| Wave 1 Batch 4 | ${wave1Batch4.count} | ${wave1Batch4.body} | ${wave1Batch4.transfer} |`,
      `| Wave 1 Batch 4b (eca5624) | ${wave1Batch4b.count} | ${wave1Batch4b.body} | ${wave1Batch4b.transfer} |`,
      `| Wave 1 Batch 5 (fe80df3) | ${wave1Batch5.count} | ${wave1Batch5.body} | ${wave1Batch5.transfer} |`,
      `| Wave 1 Batch 6A (c9f3228) | ${wave1Batch6a.count} | ${wave1Batch6a.body} | ${wave1Batch6a.transfer} |`,
      `| Playwright-observed page requests | ${firstPlay.count} | ${firstPlay.body} | ${firstPlay.transfer} |`,
      `| Catalog and movement | ${firstScore.count} | ${firstScore.body} | ${firstScore.transfer} |`, "",
      `The gzipped catalogue body is ${catalogBody} B, a change of ${catalogBody - published060.catalogBody} B from 0.6.0 and ${catalogBody - wave1Batch6a.catalogBody} B from Batch 6A. The ${compactFirstPlay.nonCatalogueTransferBudget} B budget covers all other cold-transfer bytes.`, "",
      "### Cold first play by sample", "",
      "| Movement | Requests | Response body bytes | Response bytes with headers |", "| --- | ---: | ---: | ---: |",
      ...coldSamples.map(({ workId, movementId, count, body, transfer }) => `| ${workId}/${movementId} | ${count} | ${body} | ${transfer} |`), "",
      "Offline Chromium exercised keyword and catalogue filters, all five score families, the grouped Kyrie mixer reset, unavailable movement reasons, custom A4 tuning, and a cello A–B loop without loading unrelated scores.", "",
      "Playback checks covered the lazy piano rolls for BWV 846–849, unison and tied-note highlights during live mute and restore, click seeking at adjusted speed and pitch, stereo spread, solos, and rapid switches.",
      "Chromium checked subject and answer jumps and marking after the movement finished in BWV 846. A 1.5× loop in BWV 848 covered the carry-in Alto tie, releases and highlights at B, mute and pan across the wrap, and switching works while the loop was active.", "",
      "The packaged /library API passed Node import, read-only voice and event queries including the BWV 848 tie across source voice IDs, and TypeScript declaration checks. Chromium verified scheduled note clocks and seeking, initial mute and stereo pan, name and ID voice controls, callback stops and rejections, and cancellation.", "",
      "Chromium verified the packaged signature API's four triangle oscillator pitches in order, early stop, and playback without score requests.", "",
      "The installed CLI opened movement deep links for BWV 1007, 1008 and 1011 with only the local catalog and selected score. Chromium then checked each movement selection, including all six movements of BWV 1011, and verified that unavailable movements loaded only work metadata.", "",
      "Work-only links played the BWV 825 Praeludium, BWV 826 Sinfonia, BWV 827 Fantaisie, BWV 828 Ouverture, BWV 829 Preambule, BWV 830 Toccata and the catalogue defaults for BWV 1008–1012, 1048 and 1049. Switching from the WTC to BWV 1009 loaded only the suite's Prelude.", "",
      ...collectionChecks.map(({ collection, played, unavailable }) =>
        `Chromium played and stopped ${played} available movements in ${collection} from offline CLI deep links. Each requested only the local catalogue and its own score. The ${unavailable} unavailable movements loaded only the catalogue and their work metadata, displaying the edition and pending evidence.`), "",
      "The installed CLI combined the counterpoint, collection and open score filters and found BWV 1079 and BWV 1080 by their German aliases.", "",
      "Rapid switches between unavailable movements shared the pending request for the same work, canceled it when leaving the work, and reused cached evidence. A failed metadata request kept playback disabled and retried without fetching a score.", "",
      "The installed CLI opened all three BWV 1043 movements and mixed six independent part buses offline. The packaged browser API isolated each part in solo and checked every full-movement note callback against the published timeline.", "",
      "The installed CLI mixed eleven parts in each BWV 1048 outer movement, ten in the Adagio and nine in each playable BWV 1049 movement. The packaged browser API checked the first sounding pitch of every solo part, including the violone and harpsichord an octave apart.", "",
      "The installed CLI opened all six verified BWV 232 deep links offline, including the 17-part Confiteor – Et expecto. The browser API isolated every part and checked the sounding pitches of the oboes d’amore, trumpets and timpani against their written transpositions.", "",
      "The installed CLI opened the BWV 639 deep link offline. Chromium independently muted, panned and soloed both manual voices and the pedal voice, and checked the staff, part and score-voice IDs on scheduled notes.", "",
      "Offline Chromium rendering confirmed that centered pan and the no-panner fallback match the direct output level, and that hard pan isolates the intended channel at constant stereo power.", "",
      "Chromium checked that tempo changes scale the audio clock while seeking, note callbacks, and the Canvas playhead retain their movement positions. The transposed oscillator and highlighted pitch were checked for BWV 848's cross-voice tie.", "",
      "Chromium measured oscillator frequencies for BWV 846 in equal temperament, Kirnberger III and Vallotti, and for the transposed BWV 848 tie in Werckmeister III. The tests exercised both A4 reference pitches.", "",
      "Offline Chromium rendering checked the harpsichord's harmonics, the drop in upper-harmonic energy share as notes ring, silence after release, and levels with and without the stereo panner. The BWV 846 and 848 checks also covered the selected instrument with tuning, transposition and seeking.", "",
      "A long-note PCM check used the duration of the BWV 846 fugue's sustained Bass note to verify register-dependent decay and silence after release at original and half tempo.", "",
      "### PCM output in Chromium", "",
      "| Scenario | Part buses | Oscillators | Absolute PCM peak |",
      "| --- | ---: | ---: | ---: |",
      ...ensembleAudio.map(({ scenario, voiceCount, oscillatorCount, peak }) =>
        `| ${scenario} | ${voiceCount} | ${oscillatorCount} | ${peak.toFixed(6)} |`), "",
    ].join("\n");
    writeFileSync(join(dirname(metadata), "cold-playback.json"), `${JSON.stringify(coldSamples, null, 2)}\n`);
    writeFileSync(join(dirname(metadata), "size-report.md"), report);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
    console.log(report);
  } finally {
    output.close();
    server.kill();
    await closed;
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
