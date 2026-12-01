import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { nodeResolve } from "@rollup/plugin-node-resolve";
import { build as esbuild, version as esbuildVersion } from "esbuild";
import { chromium, type Browser } from "playwright";
import { rollup, VERSION as rollupVersion } from "rollup";
import { build as viteBuild, version as viteVersion } from "vite";

const packageName = "@mokele-mbembe/js-bach";
const target = `${packageName}/works/bwv846/prelude`;
const origin = "http://compact-package.test";
const scenarios = ["signature", "one-movement"] as const;
type Scenario = (typeof scenarios)[number];
type Files = Map<string, string | Uint8Array>;

interface Bundle {
  files: Files;
  modules: Set<string>;
}

type Output = {
  type: "asset";
  fileName: string;
  source: string | Uint8Array;
} | {
  type: "chunk";
  fileName: string;
  code: string;
  modules: Record<string, { renderedLength: number }>;
};

function html(entry: string): string {
  return `<!doctype html><meta charset="utf-8"><title>Installed compact package check</title><button id="play">Play</button><script type="module" src="${entry}"></script>`;
}

function fixture(directory: string, scenario: Scenario): void {
  mkdirSync(directory);
  writeFileSync(join(directory, "index.html"), html("./app.js"));
  const setup = scenario === "signature"
    ? `import { signature } from ${JSON.stringify(packageName)};\nconst start = () => signature();`
    : `import { play } from ${JSON.stringify(packageName)};\nimport asset from ${JSON.stringify(target)};\nconst start = () => play(asset);`;
  writeFileSync(join(directory, "app.js"), `${setup}
    const state = window.compactPackageCheck;
    document.querySelector("#play").onclick = async () => {
      try {
        const playback = await start();
        state.stop = () => playback.stop();
      } catch (error) {
        state.error = String(error);
      }
    };
    state.ready = true;
  `);
}

function modulePath(directory: string, id: string): string {
  return resolve(directory, id.split("?", 1)[0]);
}

function fromRollup(directory: string, outputs: readonly Output[]): Bundle {
  const files: Files = new Map();
  const modules = new Set<string>();
  for (const output of outputs) {
    if (output.type === "asset") files.set(output.fileName, output.source);
    else {
      files.set(output.fileName, output.code);
      for (const [id, { renderedLength }] of Object.entries(output.modules)) {
        if (renderedLength > 0) modules.add(modulePath(directory, id));
      }
    }
  }
  return { files, modules };
}

async function buildVite(directory: string): Promise<Bundle> {
  const result = await viteBuild({
    root: directory, configFile: false, logLevel: "error",
    build: { write: false, target: "es2022", minify: false },
  });
  assert.ok("output" in result, "Expected one Vite build output");
  return fromRollup(directory, result.output);
}

async function buildRollup(directory: string): Promise<Bundle> {
  const bundle = await rollup({
    input: join(directory, "app.js"),
    plugins: [nodeResolve({ browser: true })],
    onwarn(warning, warn) {
      if (warning.code === "UNRESOLVED_IMPORT") throw new Error(warning.message);
      warn(warning);
    },
  });
  try {
    const { output } = await bundle.generate({ format: "es", entryFileNames: "app.js" });
    const built = fromRollup(directory, output);
    built.files.set("index.html", html("./app.js"));
    return built;
  } finally {
    await bundle.close();
  }
}

async function buildEsbuild(directory: string): Promise<Bundle> {
  const outdir = join(directory, "esbuild-output");
  const built = await esbuild({
    absWorkingDir: directory, entryPoints: ["app.js"], outdir, write: false, metafile: true,
    bundle: true, format: "esm", platform: "browser", target: "es2022", splitting: true,
  });
  const files: Files = new Map([["index.html", html("./app.js")]]);
  for (const file of built.outputFiles) files.set(relative(outdir, file.path).split(sep).join("/"), file.contents);
  const modules = new Set(Object.values(built.metafile.outputs).flatMap(({ inputs }) =>
    Object.entries(inputs).flatMap(([id, { bytesInOutput }]) => bytesInOutput > 0 ? [modulePath(directory, id)] : [])));
  return { files, modules };
}

const bundlers = [
  { name: "Vite", version: viteVersion, build: buildVite },
  { name: "Rollup", version: rollupVersion, build: buildRollup },
  { name: "esbuild", version: esbuildVersion, build: buildEsbuild },
];

function runNode(directory: string, code: string): string {
  return execFileSync(process.execPath, ["--input-type=module", "--eval", code], { cwd: directory, encoding: "utf8" });
}

function resolveExports(directory: string) {
  const works = Array.from({ length: 48 }, (_, index) => `${packageName}/works/bwv${846 + index}`);
  const movementSpecifiers = works.flatMap((work) => [`${work}/prelude`, `${work}/fugue`]);
  const aggregateSpecifiers = [`${packageName}/catalog`, `${packageName}/library`, ...works.flatMap((work) => [work, `${work}/all`])];
  const specifiers = [...movementSpecifiers, ...aggregateSpecifiers];
  const entries = JSON.parse(runNode(directory, `
    import { fileURLToPath } from "node:url";
    console.log(JSON.stringify(${JSON.stringify(specifiers)}.map((name) => [name, fileURLToPath(import.meta.resolve(name))])));
  `)) as [string, string][];
  const locations = new Map(entries);
  for (const [name, location] of locations) assert.ok(isAbsolute(location) && existsSync(location), `Missing installed export ${name}`);
  return {
    movements: new Map(movementSpecifiers.map((specifier) => [locations.get(specifier)!, specifier])),
    aggregate: new Set(aggregateSpecifiers.map((specifier) => locations.get(specifier)!)),
  };
}

function checkGraph(label: string, scenario: Scenario, { modules }: Bundle, installed: string, exports: ReturnType<typeof resolveExports>): string[] {
  const installedModules = [...modules].filter((path) => path.startsWith(installed + sep));
  assert.ok(installedModules.length > 0, `${label} expected contributing modules from the installed archive`);
  const loaded = installedModules.flatMap((path) => exports.movements.get(path) ?? []);
  assert.deepEqual(loaded, scenario === "signature" ? [] : [target], `${label} unexpected movement modules in emitted JavaScript`);
  if (scenario === "signature") {
    const corpusCode = installedModules.filter((path) => exports.aggregate.has(path) ||
      /(?:^|[/\\])(?:compact-(?:score(?:-bytes)?|performance|library)|performance|score-(?:ir|voices|ties|repeats))\.js$/.test(path));
    assert.deepEqual(corpusCode, [], `${label} included corpus or decoding modules`);
  }
  return loaded;
}

function fileText(contents: string | Uint8Array): string {
  return typeof contents === "string" ? contents : Buffer.from(contents).toString("utf8");
}

function checkScorePayloads(label: string, scenario: Scenario, files: Files, scores: ReadonlyMap<string, string>): string[] {
  const embedded: string[] = [];
  for (const contents of files.values()) {
    const text = fileText(contents);
    for (const [specifier, score] of scores) {
      for (let index = text.indexOf(score); index !== -1; index = text.indexOf(score, index + score.length)) {
        embedded.push(specifier);
      }
    }
  }
  assert.deepEqual(embedded, scenario === "signature" ? [] : [target], `${label} embedded unexpected score payloads`);
  return embedded;
}

function checkPayloadRegression(files: Files, scores: ReadonlyMap<string, string>): void {
  const fugue = `${packageName}/works/bwv846/fugue`;
  const preludeScore = scores.get(target);
  assert.ok(preludeScore);
  const preludeFile = [...files].find(([name, contents]) => name.endsWith(".js") && fileText(contents).includes(preludeScore));
  assert.ok(preludeFile, "Expected the actual prelude payload in emitted JavaScript");
  const [name, contents] = preludeFile;
  // The contributing module paths stay the same when the existing prelude bundle also embeds another score.
  for (const extra of [fugue, target]) {
    const score = scores.get(extra);
    assert.ok(score);
    const altered = new Map(files);
    altered.set(name, `${fileText(contents)}\nconst extraScore = ${JSON.stringify(score)};\n`);
    assert.throws(() => checkScorePayloads("Esbuild regression fixture", "one-movement", altered, scores), (error) =>
      error instanceof assert.AssertionError && error.message.includes("embedded unexpected score payloads") &&
      Array.isArray(error.actual) && error.actual.length === 2 && error.actual.includes(extra));
  }
}

function checkInstalledApi(directory: string, modules: ReturnType<typeof resolveExports>): Map<string, string> {
  const canonical = new URL("./canonical-json.js", import.meta.url).href;
  const baseline = fileURLToPath(new URL("../../corpus/wtc-semantic-baseline.json", import.meta.url));
  const inventory = join(directory, "installed-score-payloads.json");
  const movementSpecifiers = [...modules.movements.values()];
  runNode(directory, `
    import assert from "node:assert/strict";
    import { createHash } from "node:crypto";
    import { readFileSync, writeFileSync } from "node:fs";
    import { canonicalJson } from ${JSON.stringify(canonical)};
    Object.defineProperty(globalThis, "AudioContext", { get() { throw new Error("Touched Web Audio during import or query"); } });

    const packageName = ${JSON.stringify(packageName)};
    const root = await import(packageName);
    const { default: catalog } = await import(packageName + "/catalog");
    const { default: work } = await import(packageName + "/works/bwv846");
    const { default: all } = await import(packageName + "/works/bwv846/all");
    const { default: prelude } = await import(${JSON.stringify(target)});
    const legacy = await import(packageName + "/library");
    for (const name of ["play", "signature", "stop", "getVoices", "getPerformance"]) {
      assert.equal(typeof root[name], "function", name);
      assert.equal(typeof legacy[name], "function", "library " + name);
    }
    assert.equal(catalog.length, 48);
    assert.deepEqual(catalog.find((item) => String(item.bwv) === "846"), work);
    assert.deepEqual(all.map(({ id }) => id), ["bwv846-prelude", "bwv846-fugue"]);
    assert.strictEqual(all[0], prelude);
    const voices = await legacy.getVoices("bwv846", { movement: "fugue" });
    assert.deepEqual(voices.map(({ id }) => id), ["soprano", "alto", "tenor", "bass"]);
    assert.deepEqual(await root.getVoices(all[1]), voices);
    assert.deepEqual(await legacy.getPerformance("bwv846"), await root.getPerformance(prelude));

    const calls = [];
    const custom = root.createPlayer({ loadAsset(id, { signal }) {
      assert.ok(signal instanceof AbortSignal && !signal.aborted);
      calls.push(id);
      return prelude;
    } });
    assert.deepEqual(await custom.getPerformance("bwv846-prelude"), await root.getPerformance(prelude));
    assert.deepEqual(calls, ["bwv846-prelude"]);

    const baseline = JSON.parse(readFileSync(${JSON.stringify(baseline)}, "utf8"));
    const specifiers = ${JSON.stringify(movementSpecifiers)};
    const scores = [];
    for (const specifier of specifiers) {
      const { default: asset } = await import(specifier);
      const id = specifier.split("/").slice(-2).join("-");
      assert.equal(asset.id, id);
      assert.ok(typeof asset.score === "string" && asset.score.length > 0, specifier);
      const { durationSeconds, notes } = await root.getPerformance(asset);
      const performance = { durationSeconds, notes: notes.map(({ scoreVoice, voiceId, ...note }) => ({
        ...note, voice: scoreVoice, ...(voiceId === null ? {} : { voiceId }),
      })) };
      const hash = createHash("sha256").update(canonicalJson(performance)).digest("hex");
      assert.equal(hash, baseline.movements[id].performanceSha256, id);
      scores.push([specifier, asset.score]);
    }
    writeFileSync(${JSON.stringify(inventory)}, JSON.stringify(scores));
  `);
  return new Map(JSON.parse(readFileSync(inventory, "utf8")) as [string, string][]);
}

const typeModes = [{ module: "ESNext", moduleResolution: "Bundler" }, { module: "NodeNext", moduleResolution: "NodeNext" }];

function checkTypes(directory: string): void {
  writeFileSync(join(directory, "consumer.ts"), `
    import { createPlayer, getPerformance, getVoices, play, signature, stop,
      type AssetLoader, type AssetPlayer, type CompactMovementAsset, type MixedPlayback, type PerformanceTimeline, type Playback,
      type PlayOptions, type Voice } from ${JSON.stringify(packageName)};
    import catalog from ${JSON.stringify(`${packageName}/catalog`)};
    import work from ${JSON.stringify(`${packageName}/works/bwv846`)};
    import prelude from ${JSON.stringify(target)};
    import all from ${JSON.stringify(`${packageName}/works/bwv846/all`)};
    import * as library from ${JSON.stringify(`${packageName}/library`)};

    const asset: CompactMovementAsset = prelude;
    const workId: string = work.id;
    const firstId: string = catalog[0].id;
    const pieces: readonly CompactMovementAsset[] = all;
    const options: PlayOptions = { tempoRate: 1.5, onNote(note) {
      const pitch: number = note.midiPitch;
      // @ts-expect-error Scheduled note timing is readonly.
      note.startSeconds = 0;
    } };
    const loader: AssetLoader = async (id, { signal }) => { signal.throwIfAborted(); return asset; };
    const custom: AssetPlayer = createPlayer({ loadAsset: loader });
    const playback: Promise<MixedPlayback> = play(asset, options);
    const loaded: Promise<MixedPlayback> = custom.play("bwv846-prelude", options);
    const motif: Promise<Playback> = signature();
    const voices: Promise<readonly Voice[]> = getVoices(asset);
    const performance: Promise<PerformanceTimeline> = getPerformance(asset);
    const old: Promise<MixedPlayback> = library.play("bwv846", { movement: "fugue" });
    // @ts-expect-error The root API requires an imported movement asset.
    play("bwv846");
    // @ts-expect-error The exported array is readonly.
    all.push(asset);
    stop();
  `);
  const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");
  for (const mode of typeModes) {
    const config = `tsconfig.${mode.moduleResolution.toLowerCase()}.json`;
    writeFileSync(join(directory, config), JSON.stringify({
      compilerOptions: { ...mode, target: "ES2022", lib: ["ES2022", "DOM"], types: [], noEmit: true, strict: true },
      include: ["consumer.ts"],
    }));
    execFileSync(process.execPath, [tsc, "--project", config], { cwd: directory, stdio: "inherit" });
  }
}

async function checkCli(installed: string, entry: string): Promise<void> {
  const child = spawn(process.execPath, [join(installed, entry)], {
    env: { ...process.env, PORT: "0" }, stdio: ["ignore", "pipe", "inherit"],
  });
  const output = createInterface({ input: child.stdout });
  const closed = once(child, "close");
  try {
    const [line] = await Promise.race([
      once(output, "line", { signal: AbortSignal.timeout(8_000) }),
      closed.then(([code, signal]) => { throw new Error(`Installed CLI exited before listening (${code ?? signal})`); }),
    ]);
    const address = /^Demo at (http:\/\/127\.0\.0\.1:\d+\/)$/u.exec(line)?.[1];
    assert.ok(address, `Unrecognized installed CLI address: ${line}`);
    const [catalog, playback] = await Promise.all([
      fetch(`${address}corpus/catalog.json`, { signal: AbortSignal.timeout(5_000) }),
      fetch(`${address}corpus/bwv846/bwv846-prelude.playback.json`, { signal: AbortSignal.timeout(5_000) }),
    ]);
    assert.ok(catalog.ok && playback.ok, "Installed compact package CLI failed to serve the legacy demo files");
    assert.equal((await catalog.json()).works.length, 48);
    assert.equal((await playback.json()).source.id, "bwv846-prelude");
  } finally {
    output.close();
    child.kill();
    await closed;
  }
}

declare global {
  interface Window {
    compactPackageCheck: { contexts: number; pitches: number[]; ready: boolean; stop?(): void; error?: string };
  }
}

async function checkBrowser(browser: Browser, { files }: Bundle, scenario: Scenario) {
  const page = await browser.newPage();
  const requests: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.addInitScript(() => {
      const state = window.compactPackageCheck = { contexts: 0, pitches: [] as number[], ready: false };
      const OriginalContext = AudioContext;
      window.AudioContext = class extends OriginalContext {
        constructor(options?: AudioContextOptions) { super(options); state.contexts++; }
      };
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (when) {
        state.pitches.push(Math.round(69 + 12 * Math.log2(this.frequency.value / 440)));
        return start.call(this, when);
      };
    });
    await page.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const path = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
      if (path === "favicon.ico" && url.origin === origin) return route.fulfill({ status: 404 });
      requests.push(url.origin === origin ? path : url.href);
      const code = url.origin === origin ? files.get(path) : undefined;
      if (code === undefined) return route.abort();
      const contentType = path.endsWith(".html") ? "text/html" : "application/javascript";
      return route.fulfill({ contentType, body: typeof code === "string" ? code : Buffer.from(code) });
    });
    await page.goto(origin);
    await page.waitForFunction(() => window.compactPackageCheck.ready, undefined, { timeout: 5_000 });
    assert.equal(await page.evaluate(() => window.compactPackageCheck.contexts), 0, "Import created an AudioContext");
    const before = requests.length;
    await page.locator("#play").click();
    const minimum = scenario === "signature" ? 4 : 1;
    await page.waitForFunction((notes) => {
      const { error, pitches, stop } = window.compactPackageCheck;
      return error !== undefined || (stop !== undefined && pitches.length >= notes);
    }, minimum, { timeout: 5_000 });
    const result = await page.evaluate((notes) => {
      const { pitches, contexts, stop, error } = window.compactPackageCheck;
      stop?.();
      return { pitches: pitches.slice(0, notes), contexts, error };
    }, minimum);
    assert.deepEqual(errors, []);
    assert.equal(result.error, undefined);
    assert.equal(result.contexts, 1);
    assert.deepEqual(result.pitches, scenario === "signature" ? [70, 69, 72, 71] : [60]);
    assert.ok(requests.every((file) => files.has(file)), `Requested something outside the bundle: ${requests.join(", ")}`);
    if (scenario === "signature") assert.equal(requests.length, before, "Motif playback requested more files");
    return { requestsBeforePlay: before, requestsAfterPlay: requests.length - before, pitches: result.pitches };
  } finally {
    await page.close();
  }
}

const project = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
const artifactName = `mokele-mbembe-js-bach-${project.version}.tgz`;
const tarball = resolve(process.argv[2] ?? fileURLToPath(new URL(`../npm-compact/${artifactName}`, import.meta.url)));
assert.ok(existsSync(tarball), "Run npm run pack:compact:built before checking compact package consumers");
const npm = process.env.npm_execpath;
assert.ok(npm, "Run through npm run test:compact-package");
const directory = realpathSync(mkdtempSync(join(tmpdir(), "js-bach-compact-consumer-")));
try {
  writeFileSync(join(directory, "package.json"), JSON.stringify({ private: true, type: "module" }));
  execFileSync(process.execPath, [npm, "install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund",
    "--cache", join(directory, "npm-cache"), tarball], { cwd: directory, stdio: "inherit" });
  const installed = join(directory, "node_modules", packageName);
  const manifest = JSON.parse(readFileSync(join(installed, "package.json"), "utf8"));
  assert.equal(manifest.name, packageName);
  assert.equal(manifest.version, project.version);
  const exports = resolveExports(directory);
  assert.equal(exports.movements.size, 96, "Each movement should resolve to its own module");
  const scores = checkInstalledApi(directory, exports);
  const movements = scores.size;
  assert.equal(movements, 96);
  checkTypes(directory);
  await checkCli(installed, manifest.bin["js-bach"]);

  const browser = await chromium.launch({ channel: process.env.JS_BACH_BROWSER_CHANNEL });
  const results = [];
  try {
    for (const scenario of scenarios) {
      const app = join(directory, scenario);
      fixture(app, scenario);
      for (const { name, version, build } of bundlers) {
        const label = `${name} ${version} ${scenario}`;
        console.log(`Checking ${label}`);
        const bundle = await build(app);
        const movementModules = checkGraph(label, scenario, bundle, installed, exports);
        const scorePayloads = checkScorePayloads(label, scenario, bundle.files, scores);
        if (scenario === "one-movement" && name === "esbuild") checkPayloadRegression(bundle.files, scores);
        const playback = await checkBrowser(browser, bundle, scenario);
        const scripts = [...bundle.files].filter(([file]) => file.endsWith(".js"));
        const javascriptBytes = scripts.reduce((sum, [, body]) => sum + Buffer.byteLength(body), 0);
        results.push({ bundler: name, version, scenario, movementModules, scorePayloads, javascriptFiles: scripts.length, javascriptBytes, ...playback });
      }
    }
  } finally {
    await browser.close();
  }

  writeFileSync(new URL("../compact-package-consumer-report.json", import.meta.url), `${JSON.stringify({
    packageVersion: manifest.version, movements, typeModes, cli: "legacy catalog and playback JSON", results,
  }, null, 2)}\n`);
  const summary = ["## Installed compact npm package", "",
    `Verified ${movements} installed movement exports against the WTC performance baseline, checked declarations with Bundler and NodeNext, and started the installed legacy CLI.`, "",
    "| Bundler | Consumer | JavaScript files | JavaScript bytes | Movement modules | Score payloads | Requests after play |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: |",
    ...results.map(({ bundler, version, scenario, javascriptFiles, javascriptBytes, movementModules, scorePayloads, requestsAfterPlay }) =>
      `| ${bundler} ${version} | ${scenario} | ${javascriptFiles} | ${javascriptBytes} | ${movementModules.length} | ${scorePayloads.length} | ${requestsAfterPlay} |`),
  ].join("\n");
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  console.log(summary);
} finally {
  rmSync(directory, { recursive: true, force: true });
}
