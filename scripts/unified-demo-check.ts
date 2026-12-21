import assert from "node:assert/strict";
import type { Browser, Page, Request } from "playwright";
import { works } from "./corpus.js";

interface ColdTarget {
  workId: string;
  movementId: string;
  title: string;
}

const samples: readonly ColdTarget[] = [
  { workId: "bwv1007", movementId: "prelude", title: "Prelude" },
  { workId: "bwv1043", movementId: "vivace", title: "Vivace" },
  { workId: "bwv232", movementId: "kyrie-eleison-ii", title: "Kyrie eleison II" },
  { workId: "bwv639", movementId: "chorale", title: "Ich ruf zu dir, Herr Jesu Christ" },
];

declare global {
  interface Window {
    jsBachUnifiedFrequencies: number[];
  }
}

export async function measureTransfer(requests: readonly Request[]) {
  const resources = await Promise.all(requests.map(async (request) => {
    const response = await request.response();
    assert.ok(response && response.ok(), `Failed first-play request: ${request.url()}`);
    const size = await request.sizes();
    return {
      path: new URL(request.url()).pathname, encoding: await response.headerValue("content-encoding") ?? "identity",
      body: size.responseBodySize, headers: size.responseHeadersSize,
    };
  }));
  const body = resources.reduce((total, resource) => total + resource.body, 0);
  const headers = resources.reduce((total, resource) => total + resource.headers, 0);
  return { count: resources.length, body, transfer: body + headers, resources };
}

async function openOffline(browser: Browser, address: string): Promise<Page> {
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  const origin = new URL(address).origin;
  await page.route((url) => url.origin !== origin, (route) => route.abort());
  await page.addInitScript(() => {
    window.jsBachUnifiedFrequencies = [];
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      start.call(this, when);
      window.jsBachUnifiedFrequencies.push(this.frequency.value);
    };
  });
  return page;
}

async function play(page: Page, title: string): Promise<void> {
  await page.evaluate(() => { window.jsBachUnifiedFrequencies = []; });
  await page.locator("#play").click();
  await page.getByText(`Playing ${title}`, { exact: true }).waitFor();
  await page.waitForFunction(() => window.jsBachUnifiedFrequencies.length > 0);
}

function corpusResources(requests: readonly Request[]): string[] {
  return requests.map((request) => new URL(request.url()).pathname).filter((path) => path.startsWith("/corpus/"));
}

export async function measureColdSamples(browser: Browser, address: string, additionalSamples: readonly ColdTarget[] = []) {
  const rows = [];
  for (const { workId, movementId, title } of [...samples, ...additionalSamples]) {
    const page = await openOffline(browser, address);
    const requests: Request[] = [];
    page.on("request", (request) => requests.push(request));
    try {
      const target = new URL(address);
      target.search = new URLSearchParams({ work: workId, movement: movementId }).toString();
      await page.goto(target.href);
      await play(page, title);
      const cold = requests.slice();
      assert.deepEqual(corpusResources(cold), ["/corpus/catalog.js", `/corpus/works/${workId}/${movementId}.js`]);
      assert.ok(cold.every((request) => new URL(request.url()).origin === target.origin), "Cold playback must work offline");
      assert.ok(cold.every((request) => !/\/demo\/(?:encoding|fugue-entrances|practice-loop)\.js$/u.test(request.url())),
        "Cold playback must wait for analysis or practice data to be relevant");
      await page.locator("#seek-position").waitFor();
      await page.locator("#loop-set-a").waitFor();
      rows.push({ workId, movementId, ...await measureTransfer(cold) });
    } finally {
      await page.close();
    }
  }
  return rows;
}

async function setSeek(page: Page, seconds: number): Promise<void> {
  await page.locator("#seek-position").evaluate((input: HTMLInputElement, value) => {
    input.value = String(value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, seconds);
}

export async function checkUnifiedDemo(browser: Browser, address: string): Promise<void> {
  const page = await openOffline(browser, address);
  const requests: Request[] = [];
  page.on("request", (request) => requests.push(request));
  try {
    await page.goto(address);
    await play(page, "Prelude");
    const search = page.locator("#work-search");
    const list = page.locator("#works");
    const clear = () => page.locator("#clear-filters").click();
    const choose = async (id: string) => {
      await list.locator(`label:has(input[value="${id}"])`).click();
      await page.waitForFunction((id) => new URL(location.href).searchParams.get("work") === id, id);
    };
    const before = corpusResources(requests);
    await search.fill("no such Bach work");
    await page.locator("#no-works").waitFor();
    assert.equal(await page.locator("#status").textContent(), "Playing Prelude", "Filtering must preserve the current playback");
    await search.fill("messe in h-moll");
    assert.equal(await list.locator("input").count(), 1, "A catalogue alias should find one work");
    await page.locator("#filter-status").selectOption("tier-3");
    await page.locator("#no-works").waitFor();
    assert.equal(await list.locator("input").count(), 0);
    await page.locator("#filter-status").selectOption("tier-1");
    assert.deepEqual(await list.locator("input").evaluateAll((inputs: HTMLInputElement[]) => inputs.map(({ value }) => value)), ["bwv232"]);
    assert.deepEqual(corpusResources(requests), before, "Filtering should not load scores until one is selected");
    await choose("bwv232");
    await play(page, "Kyrie eleison II");
    const review = page.locator("#movement-review");
    assert.equal(await review.innerText(), "Tier 1 · Reference MIDI");
    const kyrie = works.find(w => w.workId === "bwv232")?.movements.find(m => m.movementId === "kyrie-eleison-ii");
    assert.ok(kyrie?.verification?.tier === 1);
    assert.equal(await review.getByRole("link", { name: "Reference MIDI" }).getAttribute("href"), kyrie.verification.reference.source);
    const groups = page.locator("#mute-choices details");
    assert.deepEqual(await groups.evaluateAll((details: HTMLDetailsElement[]) => details.map(({ open }) => open)), [false, false, false]);
    await groups.last().locator("summary").click();
    await groups.last().getByText("Mute Continuo", { exact: true }).click();
    await page.getByRole("button", { name: "Spread voices" }).click();
    await page.locator("#reset-mixer").click();
    assert.ok(!await groups.last().getByRole("checkbox", { name: "Mute Continuo" }).isChecked());
    assert.equal(await groups.last().getByRole("slider", { name: "Stereo pan for Continuo" }).inputValue(), "0");

    await clear();
    await page.locator("#filter-genre").selectOption("concerto");
    await search.fill("1043");
    await choose("bwv1043");
    await play(page, "Vivace");
    await page.locator("#movement-choices").getByText("Largo ma non tanto", { exact: true }).click();
    await play(page, "Largo ma non tanto");
    assert.ok(corpusResources(requests).includes("/corpus/works/bwv1043/largo-ma-non-tanto.js"));

    await clear();
    await page.locator("#filter-instrumentation").selectOption("organ (two manuals and pedal)");
    await search.fill("f minor");
    await choose("bwv639");
    await play(page, "Ich ruf zu dir, Herr Jesu Christ");
    await page.getByText("Organ voices", { exact: true }).waitFor();

    await clear();
    await page.locator("#filter-collection").selectOption("Cello Suites");
    await search.fill("1007");
    await choose("bwv1007");
    await page.locator("#movement-choices").getByText("Gigue", { exact: true }).waitFor();
    assert.equal(await page.locator("#movement-choices input").count(), 6);
    await page.locator("#a4").selectOption("custom");
    await page.locator("#a4-custom").fill("379");
    await page.evaluate(() => { window.jsBachUnifiedFrequencies = []; });
    await page.locator("#play").click();
    assert.ok(await page.locator("#a4-custom:invalid").isVisible());
    assert.equal(await page.evaluate(() => window.jsBachUnifiedFrequencies.length), 0);
    await page.locator("#a4-custom").fill("432.25");
    await play(page, "Prelude");
    const frequency = await page.evaluate(() => window.jsBachUnifiedFrequencies[0]);
    assert.ok(Math.abs(frequency - 432.25 * 2 ** ((43 - 69) / 12)) < 0.001, "Custom A4 must change the rendered cello frequency");
    await page.locator("#stop").click();
    await setSeek(page, 0.5);
    await page.locator("#loop-set-a").click();
    await setSeek(page, 1.4);
    await page.locator("#loop-set-b").click();
    await page.locator("#loop-toggle").click();
    assert.equal(await page.locator("#loop-toggle").getAttribute("aria-pressed"), "true");
    await play(page, "Prelude");
    await page.waitForFunction(() => document.querySelector<HTMLProgressElement>("#progress")!.value > 1.15);
    await page.waitForFunction(() => {
      const value = document.querySelector<HTMLProgressElement>("#progress")!.value;
      return value >= 0.5 && value < 0.8;
    });
    await page.locator("#show-score").click();
    await page.locator("#polyphony canvas").waitFor();
    assert.equal(await page.locator("#mute-choices input[type=checkbox]").count(), 1);
    assert.ok(!await page.locator("#fugue-entrances").isVisible());

    await clear();
    await search.fill("BWV846");
    await choose("bwv846");
    await play(page, "Prelude");
    assert.equal(await page.locator("#loop-toggle").getAttribute("aria-pressed"), "false");
    const sequence = corpusResources(requests);
    assert.deepEqual(sequence, [
      "/corpus/catalog.js", "/corpus/works/bwv846/prelude.js", "/corpus/works/bwv232/kyrie-eleison-ii.js",
      "/corpus/works/bwv1043/vivace.js", "/corpus/works/bwv1043/largo-ma-non-tanto.js",
      "/corpus/works/bwv639/chorale.js", "/corpus/works/bwv1007/prelude.js",
    ]);

    await search.fill("1008");
    await choose("bwv1008");
    await page.locator("#movement-choices").getByText("Sarabande · Unavailable", { exact: true }).click();
    assert.ok(await page.locator("#play").isDisabled(), "Unavailable movements must disable transport");
    const sarabande = works.find(({ workId }) => workId === "bwv1008")?.movements
      .find(({ movementId }) => movementId === "sarabande");
    const pending = sarabande?.verification?.tier === 3 ? sarabande.verification.pending[0] : undefined;
    assert.ok(pending);
    await page.locator("#movement-review").getByText(pending.description, { exact: false }).waitFor();
    assert.ok(!corpusResources(requests).includes("/corpus/works/bwv1008/sarabande.js"));
    assert.ok(requests.every((request) => new URL(request.url()).origin === new URL(address).origin));
  } finally {
    await page.close();
  }
}
