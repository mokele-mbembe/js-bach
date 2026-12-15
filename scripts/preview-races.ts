import assert from "node:assert/strict";
import type { Browser, Route } from "playwright";
import type { DemoWork } from "./demo-assets.js";

export async function checkPreviewRaces(browser: Browser, address: string): Promise<void> {
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  const ready = () => page.getByText("Ready", { exact: true }).waitFor();
  const work848 = page.locator("#works").getByText(/^BWV 848 · /);
  const work847 = page.locator("#works").getByText(/^BWV 847 · /);
  const work846 = page.locator("#works").getByText(/^BWV 846 · /);
  const panel = page.locator("#polyphony");
  const fugue847 = "**/corpus/works/bwv847/fugue.js";
  const fugue848 = "/corpus/works/bwv848/fugue.js";
  const polyphonyModule = "**/demo/polyphony.js";
  let closing = false;
  let releaseCatalog!: () => void;
  const pendingCatalog = new Promise<void>((resolve) => { releaseCatalog = resolve; });
  let releasePolyphony!: () => void;
  const pendingPolyphony = new Promise<void>((resolve) => { releasePolyphony = resolve; });
  let releaseFugue847!: () => void;
  const pendingFugue847 = new Promise<void>((resolve) => { releaseFugue847 = resolve; });

  try {
    await page.route("**/corpus/catalog.js", async (route) => {
      await pendingCatalog;
      if (!closing) await route.continue();
    }, { times: 1 });
    await page.route(polyphonyModule, async (route) => {
      await pendingPolyphony;
      if (!closing) await route.continue();
    }, { times: 1 });
    await page.route(fugue847, async (route) => {
      await pendingFugue847;
      if (!closing) await route.continue();
    });
    await page.goto(address, { waitUntil: "domcontentloaded" });
    assert.ok(!await page.locator("#movement-field").isVisible(), "Movement choices should come from the catalog");
    releaseCatalog();
    await ready();
    const [moduleRequest] = await Promise.all([
      page.waitForRequest(polyphonyModule), page.getByText("Fugue", { exact: true }).click(),
    ]);
    await Promise.all([page.waitForRequest(fugue847), work847.click()]);
    releasePolyphony();
    await page.evaluate(async (url) => { await import(url); }, moduleRequest.url());
    assert.ok(!await panel.isVisible(), "The old piano roll must stay hidden after its import completes");
    releaseFugue847();
    await ready();
    assert.equal(await page.locator('input[name="movement"]:checked').inputValue(), "fugue",
      "A late piano roll import should preserve the selected movement");
    assert.match(await panel.getByRole("heading").textContent() ?? "", /BWV 847 fugue/i,
      "A late piano roll import should show the selected work");
    assert.equal(await panel.getByRole("checkbox").count(), 3);
    assert.equal(await panel.locator("#fugue-entrances li").count(), 3);

    // Leave the first two downloads pending until the page aborts them.
    await page.route(`**${fugue848}`, () => {}, { times: 2 });
    const [first] = await Promise.all([page.waitForRequest(`**${fugue848}`), work848.click()]);
    const [canceled, replacement] = await Promise.all([
      page.waitForEvent("requestfailed", (request) => request === first),
      page.waitForRequest((request) => request !== first && request.url().endsWith(fugue848)),
      page.evaluate(() => {
        document.querySelector<HTMLInputElement>('input[name="work"][value="bwv846"]')!.click();
        document.querySelector<HTMLInputElement>('input[name="work"][value="bwv848"]')!.click();
      }),
    ]);
    assert.equal(canceled.failure()?.errorText, "net::ERR_ABORTED");

    const [canceledReplacement] = await Promise.all([
      page.waitForEvent("requestfailed", (request) => request === replacement),
      work846.click(),
    ]);
    assert.equal(canceledReplacement.failure()?.errorText, "net::ERR_ABORTED");
    await ready();
    assert.match(await panel.getByRole("heading").textContent() ?? "", /BWV 846 fugue/i);
    assert.equal(await panel.getByRole("checkbox").count(), 4);

    await work848.click();
    await ready();
    assert.match(await page.locator("#catalogue").textContent() ?? "", /^BWV 848 \/ /);
    assert.match(await panel.getByRole("heading").textContent() ?? "", /BWV 848 fugue/i);
    assert.equal(await panel.getByRole("checkbox").count(), 3);
    assert.equal(await panel.locator("#fugue-entrances li").count(), 3);
    assert.equal(await page.locator("#retry").isVisible(), false);
  } finally {
    closing = true;
    releaseCatalog();
    releasePolyphony();
    releaseFugue847();
    await page.close();
  }

  await checkMissingPianoRoll(browser, address);
  await checkRetry(browser, address);
  await checkGeneralCatalog(browser, address);
  await checkPendingWorkMetadata(browser, new URL(address));
}

export async function checkPendingWorkMetadata(browser: Browser, address: URL): Promise<void> {
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  const suite = "works/bwv1012.js";
  const suitePrelude = "works/bwv1012/prelude.js";
  const invention = "works/bwv776.js";
  const corpus = new URL("corpus/", address);
  const path = (file: string) => new URL(file, corpus).href;
  const requested: string[] = [];
  const external: string[] = [];
  const expected = (...files: string[]) => assert.deepEqual(requested, files.map(path),
    "Selections should fetch only the catalogue and their own movement or work files");
  const select = (name: string, id: string) => page.locator(`label:has(input[name="${name}"][value="${id}"])`).click();
  const review = page.locator("#movement-review");
  const pending = review.locator("li");
  const sixthSarabande = /four written attacks.*C-sharp4 in m\. 11/;
  const allemande = /an opening reprise includes the preceding Prelude/;
  const inventionReason = /ClassicLAL's two visible staves and MIDI have D-natural5/;

  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.origin !== address.origin) external.push(url.href);
    if (url.pathname.startsWith(corpus.pathname)) requested.push(url.href);
  });
  try {
    await page.route((url) => url.origin !== address.origin, (route) => route.abort());
    await page.goto(new URL("?work=bwv1008&movement=sarabande", address).href);
    const secondSarabande = pending.filter({ hasText: /OpenScore #5073021 MIDI sends unmatched D3 releases on channels 1 and 2/ });
    await secondSarabande.waitFor();
    assert.match(await secondSarabande.innerText(), /one zero duration.*other D3 releases normally at 275639 and 292919/s);
    await review.getByRole("link", { name: /Dörffel \/ Bach-Gesellschaft/ }).waitFor();
    assert.ok(await page.locator("#play").isDisabled());
    expected("catalog.js", "works/bwv1008.js");

    requested.length = 0;
    // Leave this metadata request pending until a different work is selected.
    await page.route(path(suite), () => {}, { times: 1 });
    const [initial] = await Promise.all([
      page.waitForRequest(path(suite)),
      page.goto(new URL("?work=bwv1012&movement=sarabande", address).href, { waitUntil: "domcontentloaded" }),
    ]);
    await review.getByText("Loading verification details…", { exact: true }).waitFor();
    assert.ok(await page.locator("#play").isDisabled());
    expected("catalog.js", suite);

    await select("movement", "allemande");
    await review.getByText("Loading verification details…", { exact: true }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get("movement"), "allemande");
    assert.equal(await pending.count(), 0);

    const [canceled] = await Promise.all([
      page.waitForEvent("requestfailed", (request) => request === initial), select("work", "bwv776"),
    ]);
    assert.equal(canceled.failure()?.errorText, "net::ERR_ABORTED");
    await pending.filter({ hasText: inventionReason }).waitFor();
    assert.equal(await pending.filter({ hasText: sixthSarabande }).count(), 0);
    expected("catalog.js", suite, invention);

    let pauseSuite!: (route: Route) => void;
    const pausedSuite = new Promise<Route>((resolve) => { pauseSuite = resolve; });
    await page.route(path(suite), pauseSuite, { times: 1 });
    await Promise.all([page.waitForRequest(path(suitePrelude)), select("work", "bwv1012")]);
    await page.getByText("Ready", { exact: true }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get("movement"), "prelude");
    assert.ok(await page.locator("#play").isEnabled());
    expected("catalog.js", suite, invention, suitePrelude);
    await Promise.all([page.waitForRequest(path(suite)), select("movement", "sarabande")]);
    await select("movement", "allemande");
    await (await pausedSuite).continue();
    await pending.filter({ hasText: allemande }).waitFor();
    assert.equal(await pending.filter({ hasText: sixthSarabande }).count(), 0);
    assert.ok(await page.locator("#play").isDisabled());
    await select("movement", "sarabande");
    await pending.filter({ hasText: sixthSarabande }).waitFor();
    assert.equal(await pending.filter({ hasText: allemande }).count(), 0);
    assert.ok(await page.locator("#play").isDisabled());
    await select("movement", "prelude");
    await page.getByText("Ready", { exact: true }).waitFor();
    assert.equal(await pending.count(), 0);
    assert.ok(await page.locator("#play").isEnabled());
    await select("work", "bwv776");
    await pending.filter({ hasText: inventionReason }).waitFor();
    assert.equal(await pending.filter({ hasText: allemande }).count(), 0);
    assert.ok(await page.locator("#play").isDisabled());
    expected("catalog.js", suite, invention, suitePrelude, suite);

    requested.length = 0;
    await page.route(path(invention), (route) => route.fulfill({ status: 503 }), { times: 1 });
    await page.goto(new URL("?work=bwv776&movement=invention", address).href);
    await review.getByText(/Could not load verification details/).waitFor();
    assert.ok(await page.locator("#play").isDisabled());
    assert.equal(await pending.count(), 0);
    expected("catalog.js", invention);
    await page.locator("#retry").click();
    await pending.filter({ hasText: inventionReason }).waitFor();
    assert.ok(await page.locator("#retry").isHidden());
    assert.ok(await page.locator("#play").isDisabled());
    expected("catalog.js", invention, invention);
    assert.deepEqual(external, [], "Pending verification should render offline on both hosts");
  } finally {
    await page.close();
  }
}

async function checkGeneralCatalog(browser: Browser, address: string): Promise<void> {
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  try {
    const source = await page.request.get(new URL("corpus/works/bwv846/prelude.js", address).href);
    assert.ok(source.ok());
    const original = JSON.parse((await source.text()).trimEnd().slice("export default ".length, -1));
    const base = {
      composer: "Fixture composer", collection: "Fixture catalogue", genre: "suite", instrumentation: ["cello"],
      aliases: [], attribution: "authentic", survival: "complete", borrowsFrom: [],
    } as const;
    const edition = { name: "Fixture edition", source: "https://example.org/edition" };
    const humanReview = { tier: 2, edition, errata: [], reviewer: "Fixture reviewer", source: "https://example.org/review", measures: ["1"] } as const;
    const pendingReview = { tier: 3, edition, errata: [], pending: [{ kind: "alignment", measure: "12", description: "Verify the source measure alignment." }] } as const;
    const moves = [
      { id: "different-id-one", movementId: "one", kind: "dance", availability: "playable", verificationTier: 2, metadata: { title: "Allemande" } },
      { id: "different-id-two", movementId: "two", kind: "dance", availability: "playable", metadata: { title: "Sarabande" } },
      { id: "different-id-three", movementId: "three", kind: "dance", availability: "unavailable", verificationTier: 3,
        metadata: { title: "Gigue" } },
    ] as const;
    const catalog: DemoWork[] = [{
      ...base, workId: "fixture.suite", title: "Suite", catalogue: { number: "X-1", label: "Example X-1", sortKey: 1 },
      availability: "playable", defaultMovementId: "two", movements: moves,
      versionOf: "fixture.unavailable", arrangementOf: "missing-early-version",
    }, {
      ...base, workId: "fixture.unavailable", title: "Lost suite", catalogue: { number: "X-2", label: "Example X-2", sortKey: 2 },
      availability: "unavailable", survival: "lost", movements: [],
    }];
    const fulfill = (value: unknown) => ({ contentType: "text/javascript", body: `export default ${JSON.stringify(value)};\n` });
    const requested: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/corpus/works/")) requested.push(new URL(request.url()).pathname);
    });
    await page.route("**/corpus/catalog.js", (route) => route.fulfill(fulfill(catalog)));
    await page.route("**/corpus/works/fixture.suite.js", (route) => route.fulfill(fulfill({
      ...catalog[0], movements: moves.map((move) => move.availability === "unavailable"
        ? { ...move, metadata: { ...move.metadata, verification: pendingReview } } : move),
    })));
    for (const move of moves.filter(({ availability }) => availability === "playable")) {
      await page.route(`**/corpus/works/fixture.suite/${move.movementId}.js`, (route) => route.fulfill(fulfill({
        ...original, id: move.id, workId: "fixture.suite", movementId: move.movementId,
        metadata: { ...original.metadata, title: move.metadata.title, referenceMidi: undefined,
          verification: move.movementId === "one" ? humanReview : undefined },
      })));
    }

    await page.goto(address);
    await page.getByText("Ready", { exact: true }).waitFor();
    assert.deepEqual(await page.locator("#movement-choices label span").allTextContents(), ["Allemande", "Sarabande", "Gigue · Unavailable"]);
    assert.equal(await page.locator('input[name="movement"]:checked').inputValue(), "two");
    assert.match(await page.locator("#credits").textContent() ?? "", /Sarabande, Example X-1/);
    await page.getByText("Gigue · Unavailable", { exact: true }).click();
    await page.getByText("Gigue is unavailable for playback.", { exact: true }).waitFor();
    assert.ok(await page.locator("#play").isDisabled());
    const movementReview = page.locator("#movement-review");
    await movementReview.getByText("Measure 12 · Verify the source measure alignment.", { exact: true }).waitFor();
    assert.equal(await movementReview.getByRole("link", { name: edition.name }).getAttribute("href"), edition.source);
    await page.getByText("Allemande", { exact: true }).click();
    await page.getByText("Ready", { exact: true }).waitFor();
    assert.match(await movementReview.innerText(), /Tier 2/);
    assert.equal(await movementReview.getByRole("link", { name: "Review by Fixture reviewer" }).getAttribute("href"), humanReview.source);
    const relations = page.locator("#work-relationships");
    assert.match(await relations.innerText(), /Version of Example X-2 · Lost suite · Arrangement of missing-early-version/);
    await relations.getByRole("link", { name: "Example X-2 · Lost suite" }).click();
    await page.getByText("Lost suite is unavailable for playback.", { exact: true }).waitFor();
    assert.ok(await page.locator("#play").isDisabled());
    assert.equal(new URL(page.url()).searchParams.get("work"), "fixture.unavailable");
    assert.deepEqual(requested, [
      "/corpus/works/fixture.suite/two.js", "/corpus/works/fixture.suite.js", "/corpus/works/fixture.suite/one.js",
    ]);
  } finally {
    await page.close();
  }
}

async function checkRetry(browser: Browser, address: string): Promise<void> {
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  const path = "**/corpus/works/bwv846/prelude.js";
  try {
    await page.route(path, (route) => route.fulfill({ status: 503 }), { times: 1 });
    await page.goto(address);
    await page.getByRole("button", { name: "Retry" }).click();
    await page.getByText("Ready", { exact: true }).waitFor();
    assert.ok(await page.getByRole("button", { name: "Play", exact: true }).isEnabled());
  } finally {
    await page.close();
  }
}

async function checkMissingPianoRoll(browser: Browser, address: string): Promise<void> {
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  const fallbackReady = page.getByText("Ready. Piano roll unavailable.", { exact: true });
  const fugue = page.getByText("Fugue", { exact: true });
  let scoreRequests = 0;
  let moduleRequests = 0;

  try {
    page.on("request", (request) => {
      if (request.url().endsWith("/corpus/works/bwv846/fugue.js")) scoreRequests++;
    });
    await page.route("**/demo/polyphony.js", async (route) => {
      moduleRequests++;
      await route.abort();
    });
    await page.goto(address);
    await fugue.click();
    await fallbackReady.waitFor();
    assert.equal(moduleRequests, 1);
    assert.ok(!await page.locator("#score-visuals").isVisible());
    assert.ok(await page.locator("#seek-position").isEnabled());
    assert.ok(await page.locator("#loop-set-a").isEnabled());
    assert.ok(!await page.locator("#retry").isVisible());

    await page.getByRole("button", { name: "Play", exact: true }).click();
    await page.getByText("Playing Fugue", { exact: true }).waitFor();
    await page.waitForFunction(() => document.querySelector<HTMLProgressElement>("#progress")!.value > 0.45);

    await page.getByText("Prelude", { exact: true }).click();
    await page.getByText("Ready", { exact: true }).waitFor();
    await fugue.click();
    await fallbackReady.waitFor();
    assert.equal(scoreRequests, 1, "A piano roll load failure must not evict the fugue's playback data");
  } finally {
    await page.close();
  }
}
