import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { appendFileSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { chromium, type Page, type Request } from "playwright";
import { checkBrowserApi } from "./browser-api-check.js";
import { wtcMovementIds } from "./corpus-baseline.js";
import { checkPianoRoll } from "./piano-roll-check.js";
import { checkPreviewRaces } from "./preview-races.js";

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
  }
}

const entry = "dist/scripts/serve-demo.js";
const catalog = "/corpus/catalog.js";
const prelude = "/corpus/works/bwv846/prelude.js";
const fugue = "/corpus/works/bwv846/fugue.js";
const fugue847 = "/corpus/works/bwv847/fugue.js";
const fugue848 = "/corpus/works/bwv848/fugue.js";
const repeatPrelude = "/corpus/works/bwv869/prelude.js";
const published030 = { download: 2_393_654, unpacked: 6_135_660, count: 7, body: 41_380, transfer: 42_929 };

async function measure(requests: Request[]) {
  const sizes = await Promise.all(requests.map(async (request) => {
    const response = await request.response();
    assert.ok(response?.ok(), `Failed first-play request: ${request.url()}`);
    return request.sizes();
  }));
  const body = sizes.reduce((total, size) => total + size.responseBodySize, 0);
  const headers = sizes.reduce((total, size) => total + size.responseHeadersSize, 0);
  return { count: requests.length, body, transfer: body + headers };
}

async function play(page: Page, title: string): Promise<void> {
  await page.evaluate(() => { window.jsBachOscillatorStarts = 0; });
  await page.locator("#play").click();
  await page.getByText(`Playing ${title}`, { exact: true }).waitFor();
  await page.waitForFunction(() => window.jsBachOscillatorStarts > 0);
}

async function checkDemo(address: string, packageRoot: string) {
  const browser = await chromium.launch({ channel: process.env.JS_BACH_BROWSER_CHANNEL });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10_000);
    await page.addInitScript(() => {
      window.jsBachOscillatorStarts = 0;
      window.jsBachVoiceGainChanges = [];
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (when) {
        start.call(this, when);
        window.jsBachOscillatorStarts++;
      };
      const masters = new WeakSet<GainNode>();
      const initialGains = new WeakMap<AudioParam, number>();
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (this: AudioNode, destination: AudioNode | AudioParam) {
        if (this instanceof GainNode) {
          if (destination === this.context.destination) masters.add(this);
          else if (destination instanceof StereoPannerNode || (destination instanceof GainNode && masters.has(destination))) {
            initialGains.set(this.gain, this.gain.value);
          }
        }
        return Reflect.apply(connect, this, arguments);
      } as typeof connect;
      const buses = new WeakMap<AudioParam, number>();
      const setTarget = AudioParam.prototype.setTargetAtTime;
      AudioParam.prototype.setTargetAtTime = function (target, time, timeConstant) {
        const initialGain = initialGains.get(this);
        if (initialGain !== undefined) {
          if (!buses.has(this)) buses.set(this, window.jsBachVoiceGainChanges.length);
          window.jsBachVoiceGainChanges.push({ bus: buses.get(this)!, target, initialGain });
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
    assert.deepEqual(scorePaths(), [catalog, prelude], "Cold playback should request only the catalog and BWV 846 prelude");
    const [firstPlay, firstScore] = await Promise.all([measure(requests.slice()), measure(scoreRequests())]);
    assert.ok(firstPlay.transfer <= published030.transfer,
      `Cold playback transferred ${firstPlay.transfer} B across ${firstPlay.count} requests, above the ${published030.transfer} B baseline`);
    assert.ok(requests.every((request) => new URL(request.url()).origin === new URL(address).origin),
      "The installed demo should play without network access beyond the local CLI");
    assert.ok(requests.every((request) => !/\/demo\/(?:polyphony|practice-loop)\.js$/u.test(request.url())),
      "The piano roll and loop controls should load only when an eligible fugue is selected");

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
      assert.ok(!await panel.isVisible());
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
    await checkPreviewRaces(browser, address);
    await checkBrowserApi(browser, address, packageRoot);
    await checkPianoRoll(browser, address);
    return { firstPlay, firstScore };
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
const leaves = [...paths].filter((path) => /^dist\/works\/bwv\d+\/(?:prelude|fugue)\.js$/u.test(path)).sort();
assert.deepEqual(leaves, wtcMovementIds.map((id) => `dist/works/${id.replace("-", "/")}.js`).sort());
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
    const { firstPlay, firstScore } = await checkDemo(address, packageRoot);
    const report = [
      "## npm preview and cold first play", "",
      `Measured from the packed ${archive.name}@${archive.version} in a fresh Chromium page playing the BWV 846 prelude.`,
      "Requests are counted from navigation until Playwright detects the first scheduled oscillator. Browser-internal requests such as the implicit favicon may be omitted. Byte totals cover the complete HTTP responses for the observed requests.", "",
      "The installed CLI negotiates gzip for JavaScript and CSS, including the catalog and compact movement modules. The 0.3.0 preview served its catalog and playback JSON without compression.", "",
      "| npm package | Published 0.3.0 (B) | Candidate (B) | Change (B) |", "| --- | ---: | ---: | ---: |",
      `| Download (.tgz) | ${published030.download} | ${download} | ${download - published030.download} |`,
      `| Unpacked files | ${published030.unpacked} | ${archive.unpackedSize} | ${archive.unpackedSize - published030.unpacked} |`, "",
      `The published 0.3.0 archive matches the npm integrity recorded in the corpus baseline. Against the earlier 2,393,738 B comparison figure, the download changes by ${download - 2_393_738} B.`, "",
      "| First play | Requests | Response body bytes | Response bytes with headers |", "| --- | ---: | ---: | ---: |",
      `| Published 0.3.0 | ${published030.count} | ${published030.body} | ${published030.transfer} |`,
      `| Playwright-observed page requests | ${firstPlay.count} | ${firstPlay.body} | ${firstPlay.transfer} |`,
      `| Catalog and movement | ${firstScore.count} | ${firstScore.body} | ${firstScore.transfer} |`, "",
      "Playback checks covered the lazy piano rolls for BWV 846–849, unison and tied-note highlights during live mute and restore, click seeking at adjusted speed and pitch, stereo spread, solos, and rapid switches.",
      "Chromium checked subject and answer jumps and marking after the movement finished in BWV 846. A 1.5× loop in BWV 848 covered the carry-in Alto tie, releases and highlights at B, mute and pan across the wrap, and switching works while the loop was active.", "",
      "The packaged /library API passed Node import, read-only voice and event queries including the BWV 848 tie across source voice IDs, and TypeScript declaration checks. Chromium verified scheduled note clocks and seeking, initial mute and stereo pan, name and ID voice controls, callback stops and rejections, and cancellation.", "",
      "Chromium verified the packaged signature API's four triangle oscillator pitches in order, early stop, and playback without score requests.", "",
      "Offline Chromium rendering confirmed that centered pan and the no-panner fallback match the direct output level, and that hard pan isolates the intended channel at constant stereo power.", "",
      "Chromium checked that tempo changes scale the audio clock while seeking, note callbacks, and the Canvas playhead retain their movement positions. The transposed oscillator and highlighted pitch were checked for BWV 848's cross-voice tie.", "",
      "Chromium measured oscillator frequencies for BWV 846 in equal temperament, Kirnberger III and Vallotti, and for the transposed BWV 848 tie in Werckmeister III. The tests exercised both A4 reference pitches.", "",
      "Offline Chromium rendering checked the harpsichord's harmonics, the drop in upper-harmonic energy share as notes ring, silence after release, and levels with and without the stereo panner. The BWV 846 and 848 checks also covered the selected instrument with tuning, transposition and seeking.", "",
      "A long-note PCM check used the duration of the BWV 846 fugue's sustained Bass note to verify register-dependent decay and silence after release at original and half tempo.", "",
    ].join("\n");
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
