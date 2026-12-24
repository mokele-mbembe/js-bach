import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Page, type Request } from "playwright";
import { checkPendingWorkMetadata } from "./preview-races.js";

declare global {
  interface Window {
    jsBachPagesPitches: number[];
    jsBachPagesFirstWave: OscillatorType;
  }
}

const staticRoot = fileURLToPath(new URL("../pages", import.meta.url));
const projectPath = "/js-bach-test/";
const types = new Map([
  [".html", "text/html"],
  [".css", "text/css"],
  [".js", "text/javascript"],
  [".json", "application/json"],
  ["", "text/plain"],
]);

async function serveStaticPages() {
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    const file = resolve(staticRoot, pathname.slice(projectPath.length) || "index.html");
    const type = types.get(extname(file));
    if (!pathname.startsWith(projectPath) || !file.startsWith(`${staticRoot}${sep}`) || !type) {
      response.writeHead(404).end();
      return;
    }

    try {
      const contents = await readFile(file);
      response.writeHead(200, { "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "no-store" }).end(contents);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      response.writeHead(code === "ENOENT" || code === "EISDIR" ? 404 : 500).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return {
    url: new URL(`http://127.0.0.1:${address.port}${projectPath}`),
    stop: () => new Promise<void>((done, reject) => server.close((error) => error ? reject(error) : done())),
  };
}

async function play(page: Page, label: string) {
  await page.evaluate(() => { window.jsBachPagesPitches = []; });
  await page.locator("#play").click();
  await page.getByText(`Playing ${label}`, { exact: true }).waitFor();
  await page.waitForFunction(() => window.jsBachPagesPitches.length > 0);
  return page.evaluate(() => window.jsBachPagesPitches[0]);
}

async function stop(page: Page) {
  await page.locator("#stop").click();
  await page.getByText("Stopped", { exact: true }).waitFor();
  assert.ok(await page.locator("#stop").isDisabled());
  assert.ok(await page.locator("#play").isEnabled());
}

async function checkPages(url: URL, local: boolean) {
  const browser = await chromium.launch({ channel: process.env.JS_BACH_BROWSER_CHANNEL });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(15_000);
    await page.addInitScript(() => {
      window.jsBachPagesPitches = [];
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (when) {
        start.call(this, when);
        if (!window.jsBachPagesPitches.length) window.jsBachPagesFirstWave = this.type;
        window.jsBachPagesPitches.push(Math.round(69 + 12 * Math.log2(this.frequency.value / 440)));
      };
    });

    const corpusRequests: Request[] = [];
    const analysisRequests: Request[] = [];
    const externalRequests: string[] = [];
    page.on("request", (request) => {
      const requested = new URL(request.url());
      if (requested.origin !== url.origin) externalRequests.push(request.url());
      if (requested.pathname.includes("/corpus/analysis/")) analysisRequests.push(request);
      else if (requested.pathname.includes("/corpus/")) corpusRequests.push(request);
    });
    const checkCorpus = (paths: string[]) => assert.deepEqual(
      corpusRequests.map((request) => request.url()), paths.map((path) => new URL(`corpus/${path}`, url).href),
    );
    const initial = ["catalog.js", "works/bwv846/prelude.js"];

    const response = await page.goto(url.href);
    assert.ok(response?.ok(), `Could not open ${url.href}`);
    const analysis = await page.locator("body").getAttribute("data-analysis") !== null;
    await play(page, "Prelude");
    checkCorpus(initial);
    const sizes = await Promise.all(corpusRequests.map((request) => request.sizes()));
    const firstScoreBytes = sizes.reduce((total, size) => total + size.responseBodySize + size.responseHeadersSize, 0);
    await stop(page);

    await page.getByText("Fugue", { exact: true }).click();
    await page.locator("#polyphony canvas").waitFor();
    assert.equal(await page.locator("#fugue-entrances li").count(), 4);
    const instruments = page.locator("#mute-choices select");
    const channelSettings = () => instruments.evaluateAll((selects: HTMLSelectElement[]) => selects.map(({ value }) => value));
    assert.deepEqual(await channelSettings(), ["", "", "", ""]);
    const alto = page.locator('#mute-choices .mixer-channel:has(input[value="alto"]) select');
    await alto.selectOption("cello");
    assert.equal(await alto.inputValue(), "cello");
    assert.equal(await play(page, "Fugue"), 60);
    assert.equal(await page.evaluate(() => window.jsBachPagesFirstWave), "custom", "The opening alto should use the cello wave");
    await stop(page);
    await page.locator("#reset-mixer").click();
    assert.deepEqual(await channelSettings(), ["", "", "", ""]);
    await play(page, "Fugue");
    assert.equal(await page.evaluate(() => window.jsBachPagesFirstWave), "triangle", "Reset should restore the global instrument");
    await stop(page);
    await page.getByText("Bass", { exact: true }).click();
    assert.equal(await play(page, "Fugue · Bass"), 48, "The BWV 846 fugue bass should begin on MIDI pitch 48");
    await stop(page);

    await page.getByText("Prelude", { exact: true }).click();
    await page.locator("#works").getByText(/^BWV 869 · /).click();
    await play(page, "Prelude");
    await stop(page);
    assert.match(await page.locator("#credits").innerText(), /BWV 869/);
    checkCorpus([...initial, "works/bwv846/fugue.js", "works/bwv869/prelude.js"]);
    assert.deepEqual(externalRequests, [], "Playing from Pages should only request local assets");
    if (!analysis) {
      assert.deepEqual(analysisRequests, [], "Default Pages playback should not request analysis");
      assert.ok(!await page.locator("#encoding").isVisible());
    }

    const licenseHref = await page.locator("#project-license").getAttribute("href");
    const licenseURL = new URL(licenseHref ?? "", url);
    assert.equal(licenseURL.href, new URL("LICENSE", url).href);
    const license = await page.request.get(licenseURL.href);
    assert.ok(license.ok(), `Could not load ${licenseURL.href}`);
    assert.match(await license.text(), /GNU GENERAL PUBLIC LICENSE/);

    const source = process.env.JS_BACH_PAGES_SOURCE_URL;
    if (source || !local) {
      const sourceHref = await page.locator("#corresponding-source").getAttribute("href");
      assert.ok(sourceHref?.startsWith("https://"), "Missing HTTPS corresponding source link");
      if (source) assert.equal(sourceHref, new URL(source).href);
    }

    const celloLink = new URL("?work=bwv1007&movement=gigue", url);
    corpusRequests.length = 0;
    assert.ok((await page.goto(celloLink.href))?.ok(), "Open the movement deep link under the project path");
    assert.equal(await play(page, "Gigue"), 50, "The BWV 1007 Gigue should begin on D3");
    await stop(page);
    checkCorpus(["catalog.js", "works/bwv1007/gigue.js"]);
    assert.deepEqual(externalRequests, [], "The deep link should only request local assets");

    for (const [movement, label, opening] of [
      ["allemande", "Allemande", [60, 60, 36, 51, 43]],
      ["courante", "Courante", [48, 48, 36]],
      ["gavotte", "Gavotte I & II", [55, 48, 51, 60]],
    ] as const) {
      corpusRequests.length = 0;
      await page.goto(new URL(`?work=bwv1011&movement=${movement}`, url).href);
      await page.locator("#instrument").selectOption("cello");
      await play(page, label);
      await page.waitForFunction((n) => window.jsBachPagesPitches.length >= n, opening.length);
      assert.deepEqual(await page.evaluate((n) => window.jsBachPagesPitches.slice(0, n), opening.length), opening,
        `BWV 1011 ${label} must open at sounding pitch`);
      assert.equal(await page.evaluate(() => window.jsBachPagesFirstWave), "custom");
      await stop(page);
      checkCorpus(["catalog.js", `works/bwv1011/${movement}.js`]);
      assert.deepEqual(externalRequests, [], "BWV 1011 should use only local assets");
    }

    corpusRequests.length = 0;
    await page.goto(new URL("?work=bwv988&movement=aria", url).href);
    const ornaments = page.locator("#ornaments");
    assert.equal(await ornaments.inputValue(), "off");
    await page.locator("#show-score").click();
    const pan = page.locator("#mute-choices input[type=range]").first();
    await pan.fill("0.5");
    await page.locator("#loop-set-a").click();
    await page.locator("#loop-set-b").waitFor();
    await page.waitForFunction(() => !document.querySelector<HTMLButtonElement>("#loop-set-b")!.disabled);
    await page.locator("#seek-position").fill("8");
    await page.locator("#loop-set-b").click();
    await page.locator("#loop-toggle").click();
    await page.locator("#instrument").selectOption("piano");
    await play(page, "Aria");
    const position = () => page.locator("#progress").evaluate((progress: HTMLProgressElement) => progress.value);
    await page.waitForFunction(() => document.querySelector<HTMLProgressElement>("#progress")!.value > 0.15);
    const before = await position();
    await ornaments.selectOption("on");
    assert.match(await page.locator("#ornament-count").innerText(), /^\+\d+ notes$/);
    assert.ok(await position() >= before);
    assert.equal(await pan.inputValue(), "0.5");
    assert.equal(await page.locator("#loop-toggle").getAttribute("aria-pressed"), "true");
    const pause = page.locator("#pause");
    await pause.click();
    const paused = await position();
    assert.ok(paused >= before);
    assert.ok(await pause.isDisabled());
    assert.ok(await page.locator("#stop").isEnabled());
    assert.equal(await page.locator("#play").innerText(), "Resume");
    const starts = await page.evaluate(() => window.jsBachPagesPitches.length);
    await ornaments.selectOption("off");
    assert.equal(await page.locator("#ornament-count").innerText(), "");
    await page.locator("#instrument").selectOption("flute");
    await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
    assert.equal(await position(), paused, "Changing playback options while paused should keep the playhead still");
    assert.equal(await page.evaluate(() => window.jsBachPagesPitches.length), starts);
    assert.equal(await page.locator("#play").innerText(), "Resume");
    await play(page, "Aria");
    assert.ok(await position() >= paused, "Resume should continue from the paused position");
    await page.waitForFunction((start) => document.querySelector<HTMLProgressElement>("#progress")!.value > start, paused);
    await stop(page);
    assert.equal(await position(), 0);
    assert.equal(await page.locator("#play").innerText(), "Play");
    assert.ok(await pause.isDisabled());
    checkCorpus(["catalog.js", "works/bwv988/aria.js"]);
    assert.deepEqual(externalRequests, [], "Changing the performance must use local assets only");

    corpusRequests.length = 0;
    await page.goto(new URL("?work=bwv825", url).href);
    assert.equal(await play(page, "Praeludium"), 62);
    await stop(page);
    const seek = page.locator("#seek-position");
    await seek.fill(String(Math.floor(Number(await seek.getAttribute("max"))) - 1));
    await play(page, "Praeludium");
    await page.getByText("Finished Praeludium", { exact: true }).waitFor();
    assert.deepEqual(await page.evaluate(() => window.jsBachPagesPitches), [82, 70, 74, 77, 46, 34],
      "The entire final chord should sustain without the Allemande pickup");
    await page.locator('#movement-choices label:has(input[value="menuet"])').click();
    await page.getByText("Ready", { exact: true }).waitFor();
    // At 160 quarters per minute, Menuet I takes 76 bars, II takes 32, and the return takes 38.
    const barSeconds = 3 * 60 / 160;
    assert.equal(Number(await seek.getAttribute("max")), (76 + 32 + 38) * barSeconds);
    for (const [bars, opening] of [[0, [74, 58]], [76, [70, 58]], [108, [74, 58]]] as const) {
      await seek.fill(String(bars * barSeconds));
      await play(page, "Menuet I & II");
      assert.deepEqual(await page.evaluate(() => window.jsBachPagesPitches.slice(0, 2)), opening);
      await stop(page);
    }
    checkCorpus(["catalog.js", "works/bwv825/praeludium.js", "works/bwv825/menuet.js"]);
    assert.deepEqual(externalRequests, [], "The Menuet return should reuse its local score");

    corpusRequests.length = 0;
    await page.goto(new URL("?work=bwv826", url).href);
    assert.equal(await play(page, "Sinfonia"), 72);
    await stop(page);
    // Seven bars at 66, then 22 bars of four quarters and 62 bars of three at 92.
    const sinfoniaSeconds = 7 * 4 * 60 / 66 + (22 * 4 + 62 * 3) * 60 / 92;
    assert.ok(Math.abs(Number(await seek.getAttribute("max")) - sinfoniaSeconds) < 1e-6);
    await seek.fill(String(sinfoniaSeconds - 1));
    await play(page, "Sinfonia");
    await page.getByText("Finished Sinfonia", { exact: true }).waitFor();
    assert.deepEqual(await page.evaluate(() => window.jsBachPagesPitches), [72, 63, 67, 36]);
    await page.locator('#movement-choices label:has(input[value="allemande"])').click();
    await page.getByText("Ready", { exact: true }).waitFor();
    for (const start of [0, 16 * 4 * 60 / 92 + 0.01]) {
      await seek.fill(String(start));
      await play(page, "Allemande");
      await page.waitForFunction(() => window.jsBachPagesPitches.length >= 3);
      assert.deepEqual(await page.evaluate(() => window.jsBachPagesPitches.slice(0, 3)), [80, 79, 77],
        "The first repeat must go back to the Allemande pickup");
      await stop(page);
    }
    await page.locator('#movement-choices label:has(input[value="rondeau"])').click();
    assert.equal(await play(page, "Rondeau"), 84);
    assert.equal(Number(await seek.getAttribute("max")), 84, "The Rondeau plays its 112 written bars once");
    await stop(page);
    checkCorpus(["catalog.js", "works/bwv826/sinfonia.js", "works/bwv826/allemande.js", "works/bwv826/rondeau.js"]);
    assert.deepEqual(externalRequests, [], "BWV 826 repeats should use only the local movement score");

    corpusRequests.length = 0;
    await page.goto(new URL("?work=bwv827", url).href);
    assert.equal(await play(page, "Fantaisie"), 57);
    await stop(page);
    await page.locator('#movement-choices label:has(input[value="burlesca"])').click();
    await page.getByText("Ready", { exact: true }).waitFor();
    // The first ending returns to the opening. The second goes to m. 18.
    const burlescaBar = 3 * 60 / 112;
    assert.ok(Math.abs(Number(await seek.getAttribute("max")) - 80 * burlescaBar) < 1e-6);
    for (const [bars, opening] of [[16, [69, 52, 57, 45, 48]], [32, [71, 56, 52]]] as const) {
      await seek.fill(String(bars * burlescaBar + 0.01));
      await play(page, "Burlesca");
      assert.deepEqual(await page.evaluate((n) => window.jsBachPagesPitches.slice(0, n), opening.length), opening);
      await stop(page);
    }
    await page.locator('#movement-choices label:has(input[value="scherzo"])').click();
    await page.getByText("Ready", { exact: true }).waitFor();
    assert.equal(await play(page, "Scherzo"), 76);
    assert.deepEqual(await page.evaluate(() => window.jsBachPagesPitches.slice(0, 5)), [76, 52, 57, 45, 48]);
    await stop(page);
    checkCorpus(["catalog.js", "works/bwv827/fantaisie.js", "works/bwv827/burlesca.js", "works/bwv827/scherzo.js"]);
    assert.deepEqual(externalRequests, [], "BWV 827 should load Burlesca and Scherzo as separate local scores");

    corpusRequests.length = 0;
    await page.goto(new URL("?work=bwv828", url).href);
    assert.equal(await play(page, "Ouverture"), 74);
    await stop(page);
    // On a seek, held notes resume before the new attacks. E4 carries
    // into both endings. D5 carries only into the 9/8 second ending.
    const ouvertureBar = 4 * 60 / 58;
    for (const [bars, pitches] of [[17, [64, 81, 73, 57]], [18, [74, 78, 69, 38, 50]], [35, [74, 64, 81, 57]]] as const) {
      await seek.fill(String(bars * ouvertureBar + 0.01));
      await play(page, "Ouverture");
      assert.deepEqual(await page.evaluate((n) => window.jsBachPagesPitches.slice(0, n), pitches.length), pitches);
      await stop(page);
    }
    await page.locator('#movement-choices label:has(input[value="gigue"])').click();
    await page.getByText("Ready", { exact: true }).waitFor();
    // The lower voice begins m. 49 on C sharp after two passes through mm. 1–48.
    await seek.fill(String(2 * 48 * (9 / 4) * 60 / 90 + 0.01));
    assert.equal(await play(page, "Gigue"), 61);
    await stop(page);
    checkCorpus(["catalog.js", "works/bwv828/ouverture.js", "works/bwv828/gigue.js"]);
    assert.deepEqual(externalRequests, [], "BWV 828 should play both reprises from the local scores");

    corpusRequests.length = 0;
    await page.goto(new URL("?work=bwv829", url).href);
    assert.equal(await play(page, "Preambule"), 74);
    await stop(page);
    assert.match(await page.locator("#catalogue").innerText(), /Keyboard Partitas/);
    await page.locator('#movement-choices label:has(input[value="tempo-di-minuetto"])').click();
    await play(page, "Tempo di Minuetto");
    assert.deepEqual(await page.evaluate(() => window.jsBachPagesPitches.slice(0, 2)), [62, 62],
      "BWV 829 Tempo di Minuetto must play both D4s");
    await stop(page);
    for (const hand of ["Upper", "Lower"]) {
      await page.locator("#voice-choices").getByText(hand, { exact: true }).click();
      assert.equal(await play(page, `Tempo di Minuetto · ${hand}`), 62);
      await stop(page);
    }
    checkCorpus(["catalog.js", "works/bwv829/preambule.js", "works/bwv829/tempo-di-minuetto.js"]);
    assert.deepEqual(externalRequests, [], "BWV 829 solos should use the same local score");

    corpusRequests.length = 0;
    await page.goto(new URL("?work=bwv830", url).href);
    assert.equal(await play(page, "Toccata"), 52);
    await stop(page);
    // Two cut-time bars lead to the first group of seven equal notes.
    await seek.fill(String(2 * 4 * 60 / 90 + 0.01));
    await play(page, "Toccata");
    await page.waitForFunction(() => window.jsBachPagesPitches.length >= 7);
    assert.deepEqual(await page.evaluate(() => window.jsBachPagesPitches.slice(0, 7)), [64, 67, 71, 72, 74, 72, 71]);
    await stop(page);
    await page.locator('#movement-choices label:has(input[value="gigue"])').click();
    await page.getByText("Ready", { exact: true }).waitFor();
    const gigueBar = 8 * 60 / 160;
    assert.equal(Number(await seek.getAttribute("max")), 2 * (24 + 28) * gigueBar);
    for (const [bars, pitch] of [[24, 64], [48, 59], [76, 59]]) {
      await seek.fill(String(bars * gigueBar));
      assert.equal(await play(page, "Gigue"), pitch);
      await stop(page);
    }
    checkCorpus(["catalog.js", "works/bwv830/toccata.js", "works/bwv830/gigue.js"]);
    assert.deepEqual(externalRequests, [], "BWV 830 should play the local Toccata and Gigue");

    corpusRequests.length = 0;
    await page.goto(new URL("?work=bwv232&movement=credo-in-unum-deum", url).href);
    assert.equal(await play(page, "Credo in unum Deum"), 64);
    await stop(page);
    assert.doesNotMatch(await page.locator("#catalogue").innerText(), /Tier 3/);
    assert.equal(await page.locator('#voice-choices input[type="radio"]').count(), 9);
    await page.locator('#movement-choices label:has(input[value="kyrie-eleison-ii"])').click();
    await page.getByText("Ready", { exact: true }).waitFor();
    assert.equal(await play(page, "Kyrie eleison II"), 54);
    await stop(page);
    assert.doesNotMatch(await page.locator("#catalogue").innerText(), /Tier 3/);
    assert.equal(await page.locator('#voice-choices input[type="radio"]').count(), 14);
    await ornaments.selectOption("on");
    assert.equal(await page.locator("#ornament-count").innerText(), "+46 notes");
    await ornaments.selectOption("off");
    const choruses = [
      ["gratias-agimus-tibi", "Gratias agimus tibi", 50, 16],
      ["et-incarnatus-est", "Et incarnatus est", 47, 8],
      ["crucifixus", "Crucifixus", 71, 10],
      ["confiteor-et-expecto", "Confiteor – Et expecto", 54, 17],
    ] as const;
    assert.equal(await page.locator("#movement-choices input").count(), 6);
    for (const [id, title, pitch, parts] of choruses) {
      await page.locator(`#movement-choices label:has(input[value="${id}"])`).click();
      await page.getByText("Ready", { exact: true }).waitFor();
      assert.equal(await play(page, title), pitch);
      await stop(page);
      assert.match(await page.locator("#movement-review").innerText(), /Tier 1 · Reference MIDI/);
      assert.equal(await page.locator('#voice-choices input[type="radio"]').count(), parts + 1);
    }
    // The Adagio and the Vivace share one timeline, including the overlapping text in m. 146.
    const adagio = 120 * 4 * 60 / 196;
    const vivace = adagio + 26 * 4 * 60 / 78;
    assert.ok(Math.abs(Number(await seek.getAttribute("max")) - (vivace + 105 * 4 * 60 / 230)) < 1e-7);
    for (const [start, pitches] of [[adagio, [70, 67, 58, 52, 49, 49]], [vivace, [69, 69, 38]]] as const) {
      await seek.fill(String(start + 0.001));
      await play(page, "Confiteor – Et expecto");
      await page.waitForFunction(count => window.jsBachPagesPitches.length >= count, pitches.length);
      assert.deepEqual(await page.evaluate(count => window.jsBachPagesPitches.slice(0, count), pitches.length), pitches);
      await stop(page);
    }
    checkCorpus(["catalog.js", "works/bwv232/credo-in-unum-deum.js", "works/bwv232/kyrie-eleison-ii.js",
      ...choruses.map(([id]) => `works/bwv232/${id}.js`)]);
    assert.deepEqual(externalRequests, [], "BWV 232 must work offline");

    const addedNotes = /^\+[1-9]\d* notes$/;
    for (const [work, title, additions] of [
      ["bwv933", "Little Prelude No. 1 in C major", addedNotes],
      ["bwv934", "Little Prelude No. 2 in C minor", addedNotes],
      ["bwv935", "Little Prelude No. 3 in D minor", addedNotes],
      ["bwv936", "Little Prelude No. 4 in D major", /^No added notes$/],
      ["bwv937", "Little Prelude No. 5 in E major", addedNotes],
      ["bwv938", "Little Prelude No. 6 in E minor", addedNotes],
    ] as const) {
      corpusRequests.length = 0;
      await page.goto(new URL(`?work=${work}&movement=prelude`, url).href);
      await page.getByRole("heading", { name: title, exact: true }).waitFor();
      await page.locator("#mute-choices").getByLabel("Instrument for Upper").selectOption("flute");
      await page.locator("#mute-choices").getByLabel("Instrument for Lower").selectOption("cello");
      assert.match(await page.locator("#catalogue").innerText(), /Six Little Preludes/);
      await ornaments.selectOption("on");
      assert.match(await page.locator("#ornament-count").innerText(), additions);
      await play(page, "Prelude");
      assert.equal(await page.evaluate(() => window.jsBachPagesFirstWave), "custom");
      await ornaments.selectOption("off");
      assert.equal(await page.locator("#ornament-count").innerText(), "");
      assert.deepEqual(await channelSettings(), ["flute", "cello"]);
      await stop(page);
      checkCorpus(["catalog.js", `works/${work}/prelude.js`]);
      assert.deepEqual(externalRequests, [], `${work} should use only local assets`);
    }

    for (const [movement, label, bass] of [
      ["allegro", "I. [Allegro]", 31],
      ["adagio", "Adagio", 36],
      ["allegro-finale", "III. Allegro", 43],
    ] as const) {
      corpusRequests.length = 0;
      await page.goto(new URL(`?work=bwv1048&movement=${movement}`, url).href);
      await play(page, label);
      await stop(page);
      const adagio = movement === "adagio";
      assert.equal(await instruments.count(), adagio ? 10 : 11);
      const voices = page.locator("#voice-choices");
      for (const summary of await voices.locator("details summary").all()) await summary.click();
      await voices.getByText("Violone", { exact: true }).click();
      assert.equal(await play(page, `${label} · Violone`), bass);
      await stop(page);
      if (!adagio) {
        await voices.getByText("Harpsichord", { exact: true }).click();
        assert.equal(await play(page, `${label} · Harpsichord`), bass + 12);
        await stop(page);
      }
      checkCorpus(["catalog.js", `works/bwv1048/${movement}.js`]);
      assert.deepEqual(externalRequests, [], "BWV 1048 playback and solos should share one local score");
    }

    // Verify all ten Christmas chorales through their published-style query routes.
    for (const [bwv, label] of [
      [603, "Puer natus in Bethlehem"],
      [604, "Gelobet seist du, Jesu Christ"],
      [605, "Der Tag, der ist so freudenreich"],
      [606, "Vom Himmel hoch, da komm' ich her"],
      [607, "Vom Himmel kam der Engel Schaar"],
      [608, "In dulci jubilo"],
      [609, "Lobt Gott, ihr Christen allzugleich"],
      [610, "Jesu, meine Freude"],
      [611, "Christum wir sollen loben schon"],
      [612, "Wir Christenleut'"],
    ] as const) {
      corpusRequests.length = 0;
      await page.goto(new URL(`?work=bwv${bwv}&movement=chorale`, url).href);
      await play(page, label);
      await stop(page);
      checkCorpus(["catalog.js", `works/bwv${bwv}/chorale.js`]);
      assert.deepEqual(externalRequests, [], `BWV ${bwv} should play entirely from local assets`);
    }

    if (local) {
      for (const path of ["corpus/catalog.json", "corpus/bwv846/bwv846-prelude.playback.json"]) {
        assert.equal((await page.request.get(new URL(path, url).href)).status(), 404);
      }
    }
    await checkPendingWorkMetadata(browser, url);
    console.log(`Pages smoke passed at ${url.href}: ${initial.length} initial corpus requests, ${firstScoreBytes} response bytes with headers, playback, stop, voice solo, work switch, licensing, and pending verification without score requests.`);
  } finally {
    await browser.close();
  }
}

const publishedURL = process.argv[2];
const local = publishedURL ? undefined : await serveStaticPages();
try {
  const url = local?.url ?? new URL(publishedURL);
  if (!url.pathname.endsWith("/")) url.pathname += "/";
  await checkPages(url, Boolean(local));
} finally {
  await local?.stop();
}
