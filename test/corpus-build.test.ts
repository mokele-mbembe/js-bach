import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { performanceForMovement, type WorkSource } from "../scripts/corpus.js";
import type { DemoWork } from "../scripts/demo-assets.js";
import { sliceScore } from "../scripts/score-slice.js";
import { importMxl } from "../src/import-mxl.js";
import { decodePlayback, type PlaybackAsset } from "../src/playback-asset.js";

const work = "bwv862";
const prelude = `${work}-prelude`;
const fugue = `${work}-fugue`;
const buildScript = "dist/scripts/build-corpus.js";

// Pause the real CLI at an exact filesystem operation so the tests can order writers deterministically.
const pauseBuild = `
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
const read = fs.readFileSync;
const write = fs.writeFileSync;
let paused = false;
function checkpoint() {
  if (paused) return;
  paused = true;
  write("paused", "");
  const wait = new Int32Array(new SharedArrayBuffer(4));
  const deadline = Date.now() + 15_000;
  while (!fs.existsSync("resume")) {
    if (Date.now() >= deadline) throw new Error("Build was not resumed");
    Atomics.wait(wait, 0, 0, 10);
  }
}
fs.readFileSync = (file, ...args) => {
  const result = read(file, ...args);
  if (process.env.PAUSE_BUILD === "import" && file.pathname?.endsWith(".mxl")) checkpoint();
  return result;
};
fs.writeFileSync = (file, ...args) => {
  write(file, ...args);
  if (process.env.PAUSE_BUILD === "stage" && file.pathname?.endsWith("/bwv862/sources.json")) checkpoint();
};
syncBuiltinESMExports();
`;

function setup(t: TestContext, configure?: (manifest: WorkSource) => void) {
  const root = mkdtempSync(join(tmpdir(), "js-bach-corpus-test-"));
  const children: ChildProcess[] = [];
  t.after(async () => {
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) {
        const exit = once(child, "exit");
        child.kill("SIGKILL");
        await exit;
      }
    }
    rmSync(root, { force: true, recursive: true });
  });

  for (const path of ["package.json", "LICENSE", `corpus/${work}`, "node_modules/@xmldom/xmldom", "node_modules/fflate",
    "dist/src", "dist/scripts", "demo/index.html", "demo/demo.css"]) {
    cpSync(new URL(`../../${path}`, import.meta.url), join(root, path), { recursive: true });
  }
  const output = join(root, "dist/corpus");
  const manifestFile = join(root, "corpus", work, "sources.json");
  const manifest: WorkSource = JSON.parse(readFileSync(manifestFile, "utf8"));
  const [preludeSource, fugueSource] = manifest.movements.map(({ score }) => score);
  assert.ok(preludeSource && fugueSource, "The BWV 862 fixture needs both scores");
  preludeSource.measureRange = [0, 1];
  fugueSource.measureRange = [44, 45];
  configure?.(manifest);
  const saveManifest = (credit: string) => {
    preludeSource.attribution = credit;
    const text = `${JSON.stringify(manifest, null, 2)}\n`;
    writeFileSync(manifestFile, text);
    return text;
  };
  const initial = saveManifest("Fixture credit A");
  const demoCatalog: DemoWork[] = [{
    workId: manifest.workId, catalogue: manifest.catalogue, title: manifest.title, key: manifest.key,
    composer: manifest.composer, collection: manifest.collection, genre: manifest.genre,
    availability: manifest.availability, defaultMovementId: manifest.defaultMovementId, instrumentation: manifest.instrumentation,
    aliases: manifest.aliases ?? [], attribution: manifest.attribution, survival: manifest.survival, borrowsFrom: manifest.borrowsFrom ?? [],
    movements: manifest.movements.map(({ id, movementId, kind, title, availability }) =>
      ({ id, movementId, kind, availability, metadata: { title } })),
  }];
  writeFileSync(join(root, "dist/catalog.js"), `export default ${JSON.stringify(demoCatalog)};\n`);
  mkdirSync(join(root, "dist/works", work), { recursive: true });
  writeFileSync(join(root, "dist/works", `${work}.js`), `export default ${JSON.stringify(demoCatalog[0])};\n`);
  for (const { id, movementId } of manifest.movements) {
    const asset = { id, workId: work, movementId };
    writeFileSync(join(root, "dist/works", work, `${movementId}.js`), `export default ${JSON.stringify(asset)};\n`);
  }
  const current = () => join(output, "builds", readFileSync(join(output, "current"), "utf8").trim());
  const build = (...args: string[]) => {
    const result = spawnSync(process.execPath, [buildScript, ...args], { cwd: root, encoding: "utf8", timeout: 10_000 });
    assert.equal(result.status, 0, result.stderr || String(result.error));
    return result.stdout;
  };
  const start = (args: string[], extra: Record<string, string>) => {
    const child = spawn(process.execPath, args, { cwd: root, env: { ...process.env, ...extra }, stdio: ["ignore", "pipe", "pipe"] });
    children.push(child);
    let output = "";
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding("utf8").on("data", (chunk) => { output += chunk; });
    }
    const closed = once(child, "close");
    return { child, closed, output: () => output };
  };
  const startPausedBuild = async (stage: "import" | "stage") => {
    writeFileSync(join(root, "pause.mjs"), pauseBuild);
    const running = start(["--import", "./pause.mjs", buildScript], { PAUSE_BUILD: stage });
    await until(() => existsSync(join(root, "paused")), running);
    return running;
  };
  const startDemo = async (...args: string[]) => {
    const server = start(["dist/scripts/serve-demo.js", ...args], { PORT: "0" });
    let address: string | undefined;
    await until(() => {
      address = server.output().match(/Demo at (http:\/\/127\.0\.0\.1:\d+)\//)?.[1];
      return address !== undefined;
    }, server);
    assert.ok(address);
    return address;
  };
  return { root, initial, current, saveManifest, build, startPausedBuild, startDemo };
}

async function until(check: () => boolean, running: { child: ChildProcess; output: () => string }): Promise<void> {
  const deadline = Date.now() + 10_000;
  while (!check()) {
    assert.equal(running.child.exitCode, null, running.output());
    assert.ok(Date.now() < deadline, `Child did not reach checkpoint. ${running.output()}`);
    await delay(10);
  }
}

function assertGeneration(directory: string, manifest: string): void {
  const source: WorkSource = JSON.parse(manifest);
  assert.equal(readFileSync(join(directory, work, "sources.json"), "utf8"), manifest);
  assert.deepEqual(JSON.parse(readFileSync(join(directory, "catalog.json"), "utf8")), {
    works: [{ workId: source.workId, bwv: source.catalogue.number, key: source.key }],
  });
  assert.deepEqual(readdirSync(join(directory, work)).filter((file) => file.endsWith(".json")).sort(), [
    `${fugue}.playback.json`, `${prelude}.playback.json`, "sources.json",
  ]);
  const report = readFileSync(join(directory, "compression.md"), "utf8");
  for (const movement of source.movements) {
    const { id, title, score } = movement;
    assert.ok(score, `Missing score for ${id}`);
    const playback: PlaybackAsset = JSON.parse(readFileSync(join(directory, work, `${id}.playback.json`), "utf8"));
    assert.equal(playback.source.score.attribution, score.attribution);
    assert.equal(playback.source.score.license, score.license);
    assert.equal(playback.source.score.licenseUrl, score.licenseUrl);
    assert.equal(playback.source.score.source, score.source);
    assert.match(playback.source.score.changes, /Converted from .* to js-bach playback data/);
    const original = importMxl(readFileSync(new URL(`../../corpus/${work}/${score.file}`, import.meta.url)));
    const scoreIR = score.measureRange ? sliceScore(original, score.measureRange, id) : original;
    assert.deepEqual(decodePlayback(playback), performanceForMovement(scoreIR, movement));
    const { eventStream, rhythmEncoding, transposedEncoding } = playback.sizes;
    assert.ok(report.includes(`| ${source.catalogue.label} ${title} | ${eventStream.brotliBytes} | ${rhythmEncoding.brotliBytes} | ${transposedEncoding.brotliBytes} |`));
  }
}

test("a build packs note overrides and marks both kinds of scoped score voice", (t) => {
  const f = setup(t, ({ movements: [movement] }) => {
    movement.voices = [{ name: "Soprano", ids: ["1"] }, { name: "Alto", ids: [] }, { name: "Bass", ids: ["5"] }];
    movement.voiceOverrides = [{ measures: ["1"], scoreVoice: "1", voiceId: "alto" }];
    movement.noteOverrides = [{ measure: "1", offsetTicks: 0, scoreVoice: "5", midiPitch: 60, voiceId: "alto" }];
  });
  f.build();
  assertGeneration(f.current(), f.initial);
  const playback: PlaybackAsset = JSON.parse(readFileSync(join(f.current(), work, `${prelude}.playback.json`), "utf8"));
  assert.deepEqual(playback.source.scopedScoreVoices, ["1", "5"]);
  const firstChord = playback.performance.notes.filter(([, startSeconds]) => startSeconds === 0);
  assert.deepEqual(firstChord.map((note) => [note[0], note.length, note[4]]), [
    [56, 4, undefined], [60, 5, 1], [63, 4, undefined],
  ]);
});

function cachedSearches(log: string): string[] {
  return [...log.matchAll(/^(\S+) — .*\(cached search\)$/gm)].map((match) => match[1]);
}

test("warm builds reuse intact encodings and recompute changed or corrupt entries", (t) => {
  const f = setup(t);
  assert.deepEqual(cachedSearches(f.build()), []);
  const report = () => readFileSync(join(f.current(), "compression.md"), "utf8");
  const first = report();
  assert.deepEqual(cachedSearches(f.build()), [prelude, fugue]);
  assert.equal(report(), first);
  appendFileSync(join(f.current(), work, `.${prelude}.transposed.cache`), "corrupt");
  assert.deepEqual(cachedSearches(f.build()), [fugue]);
  assert.equal(report(), first);
  const edited = f.saveManifest("Fixture credit B");
  assert.deepEqual(cachedSearches(f.build()), [fugue]);
  const editedReport = report();
  assert.deepEqual(cachedSearches(f.build("--fresh")), []);
  assert.equal(report(), editedReport);
  assertGeneration(f.current(), edited);
});

test("a restored search cache selectively reuses validated results in a fresh checkout", (t) => {
  const first = setup(t);
  const cacheDirectory = join(first.root, "transposition-cache");
  const cacheArgs = ["--cache-dir", cacheDirectory];
  assert.deepEqual(cachedSearches(first.build(...cacheArgs)), []);
  assert.deepEqual(readdirSync(cacheDirectory), [work]);
  assert.deepEqual(readdirSync(join(cacheDirectory, work)).sort(), [
    `.${fugue}.transposed.cache`, `.${prelude}.transposed.cache`,
  ]);

  const files = ["catalog.json", "compression.md", `${work}/sources.json`, `${work}/${prelude}.playback.json`, `${work}/${fugue}.playback.json`];
  const output = (directory: string) => files.map((file) => readFileSync(join(directory, file), "utf8"));
  const restored = setup(t);
  assert.equal(existsSync(join(restored.root, "dist/corpus")), false);
  assert.deepEqual(cachedSearches(restored.build(...cacheArgs)), [prelude, fugue]);
  assert.deepEqual(output(restored.current()), output(first.current()));

  const edited = restored.saveManifest("Fixture credit B");
  assert.deepEqual(cachedSearches(restored.build(...cacheArgs)), [fugue]);
  const editedOutput = output(restored.current());

  const record = join(cacheDirectory, work, `.${fugue}.transposed.cache`);
  const saved = readFileSync(record, "utf8");
  const headerEnd = saved.indexOf("\n");
  const [inputHash] = saved.slice(0, headerEnd).split(" ");
  // A record can have a valid fingerprint and checksum but still describe the wrong score.
  const wrongScore = JSON.stringify({ ...JSON.parse(saved.slice(headerEnd + 1)), sourceId: prelude });
  const outputHash = createHash("sha256").update(wrongScore).digest("hex");
  writeFileSync(record, `${inputHash} ${outputHash}\n${wrongScore}`);
  assert.deepEqual(cachedSearches(restored.build(...cacheArgs)), [prelude]);
  assert.deepEqual(output(restored.current()), editedOutput);
  assert.equal(readFileSync(record, "utf8"), saved);

  assert.deepEqual(cachedSearches(restored.build("--fresh")), []);
  assert.deepEqual(output(restored.current()), editedOutput);
  assertGeneration(restored.current(), edited);
});

test("publishing uses the same manifest bytes as the score import", async (t) => {
  const f = setup(t);
  const running = await f.startPausedBuild("import");
  const edited = f.saveManifest("Fixture credit B");
  writeFileSync(join(f.root, "resume"), "");
  assert.deepEqual(await running.closed, [0, null], running.output());
  assertGeneration(f.current(), f.initial);
  f.build();
  assertGeneration(f.current(), edited);
});

test("overlapping research builds publish whole generations and optional demo analysis stays pinned", async (t) => {
  const f = setup(t);
  f.build();
  const initial = f.current();
  const address = await f.startDemo("--analysis");

  const second = f.saveManifest("Fixture credit B for the alternate approved edition of the Well-Tempered Clavier");
  const running = await f.startPausedBuild("stage");
  assert.equal(f.current(), initial);
  assertGeneration(initial, f.initial);

  const third = f.saveManifest("Fixture credit C");
  f.build();
  const other = f.current();
  assert.notEqual(other, initial);
  assertGeneration(other, third);

  writeFileSync(join(f.root, "resume"), "");
  assert.deepEqual(await running.closed, [0, null], running.output());
  assertGeneration(f.current(), second);
  assertGeneration(other, third);

  rmSync(join(f.root, "corpus"), { recursive: true });
  const analysisContents = (directory: string) => {
    const { analysis, sizes } = JSON.parse(readFileSync(join(directory, work, `${prelude}.playback.json`), "utf8")) as PlaybackAsset;
    return { analysis, sizes };
  };
  assert.notDeepEqual(analysisContents(initial), analysisContents(f.current()));
  const sidecar = `/corpus/analysis/${work}/prelude.json`;
  const oldResponse = await fetch(`${address}${sidecar}`);
  assert.equal(oldResponse.status, 200);
  assert.deepEqual(await oldResponse.json(), analysisContents(initial));
  const nextAddress = await f.startDemo("--analysis");
  const catalog = await fetch(`${nextAddress}/corpus/catalog.js`);
  assert.equal(catalog.status, 200);
  assert.equal(await catalog.text(), readFileSync(join(f.root, "dist/catalog.js"), "utf8"));
  const playback = await fetch(`${nextAddress}/corpus/works/${work}/prelude.js`);
  assert.equal(playback.status, 200);
  assert.equal(await playback.text(), readFileSync(join(f.root, "dist/works", work, "prelude.js"), "utf8"));
  const optional = await fetch(`${nextAddress}${sidecar}`);
  assert.equal(optional.status, 200);
  assert.deepEqual(await optional.json(), analysisContents(f.current()));
  const html = await (await fetch(nextAddress)).text();
  assert.ok(html.includes(`data-analysis="analysis/${work}/prelude.json analysis/${work}/fugue.json"`));
  for (const path of ["catalog.json", `${work}/${prelude}.playback.json`, `${work}/sources.json`, `${work}/${prelude}.transposed.json`]) {
    assert.equal((await fetch(`${nextAddress}/corpus/${path}`)).status, 404);
  }
});

test("an interrupted staging write leaves the previous generation usable", async (t) => {
  const f = setup(t);
  f.build();
  const initial = f.current();
  const edited = f.saveManifest("Fixture credit B");
  const running = await f.startPausedBuild("stage");
  running.child.kill("SIGKILL");
  const [status] = await running.closed;
  assert.notEqual(status, 0);
  assert.equal(f.current(), initial);
  assertGeneration(initial, f.initial);
  f.build();
  assert.notEqual(f.current(), initial);
  assertGeneration(f.current(), edited);
});

test("the demo negotiates gzip and identity for HTML, scripts, styles and compact data without a research build", async (t) => {
  const f = setup(t);
  const address = await f.startDemo();
  assert.doesNotMatch(await (await fetch(address)).text(), /<body data-analysis\b/);
  assert.equal((await fetch(`${address}/corpus/analysis/${work}/prelude.json`)).status, 404);

  for (const [route, asset] of [
    ["", "demo/index.html"],
    ["src/oscillator-player.js", "dist/src/oscillator-player.js"],
    ["demo.css", "demo/demo.css"],
    ["corpus/catalog.js", "dist/catalog.js"],
    [`corpus/works/${work}.js`, `dist/works/${work}.js`],
    [`corpus/works/${work}/prelude.js`, `dist/works/${work}/prelude.js`],
  ] as const) {
    const url = `${address}/${route}`;
    const original = readFileSync(join(f.root, asset), "utf8");
    for (const [acceptEncoding, encoding] of [
      ["gzip;q=1, identity;q=0", "gzip"],
      ["*;q=0.5, identity;q=0", "gzip"],
      ["gzip;q=0, *;q=1", null],
      ["gzip;q=0.5, identity;q=1", null],
      ["", null],
    ] as const) {
      const headers = { "Accept-Encoding": acceptEncoding };
      const response = await fetch(url, { headers });
      assert.equal(response.status, 200, acceptEncoding);
      assert.equal(response.headers.get("content-encoding"), encoding, acceptEncoding);
      assert.equal(response.headers.get("vary"), "Accept-Encoding");
      assert.equal(await response.text(), original);

      const head = await fetch(url, { method: "HEAD", headers });
      assert.equal(head.status, 200);
      assert.equal(head.headers.get("content-encoding"), encoding);
      assert.equal(head.headers.get("content-length"), response.headers.get("content-length"));
      assert.equal(await head.text(), "");
    }
    const rejected = await fetch(url, { headers: { "Accept-Encoding": "gzip;q=0, identity;q=0" } });
    assert.equal(rejected.status, 406);
    assert.equal(rejected.headers.get("vary"), "Accept-Encoding");
  }
});

test("the demo reports how to rebuild when a compact movement module is missing", (t) => {
  const f = setup(t);
  rmSync(join(f.root, "dist/works", work, "prelude.js"));
  const result = spawnSync(process.execPath, ["dist/scripts/serve-demo.js"], { cwd: f.root, encoding: "utf8", timeout: 10_000 });
  assert.equal(result.status, 1, result.stderr || String(result.error));
  assert.match(result.stderr, /Rebuild with npm run build:corpus/);
});

test("explicit analysis remains optional when no research generation is installed", async (t) => {
  const f = setup(t);
  const address = await f.startDemo("--analysis");
  assert.doesNotMatch(await (await fetch(address)).text(), /<body data-analysis\b/);
  assert.equal((await fetch(`${address}/corpus/analysis/${work}/prelude.json`)).status, 404);
  assert.equal((await fetch(`${address}/corpus/works/${work}/prelude.js`)).status, 200);
});

test("demo routes use explicit compact IDs and never expose unavailable movement files", async (t) => {
  const f = setup(t);
  const details = { instrumentation: [], aliases: [], attribution: "authentic", survival: "complete", borrowsFrom: [] } as const;
  const catalog: DemoWork[] = [{
    ...details,
    workId: "fixture.suite", catalogue: { number: "X-1", label: "Example X-1", sortKey: 1 },
    title: "Suite", collection: "Test catalogue", composer: "Test composer", genre: "suite",
    availability: "playable", defaultMovementId: "second",
    movements: [
      { id: "suite-first-opaque", movementId: "first", kind: "dance", availability: "unavailable", metadata: { title: "First" } },
      { id: "suite-second-opaque", movementId: "second", kind: "dance", availability: "playable", metadata: { title: "Second" } },
    ],
  }, {
    ...details,
    workId: "fixture.catalogue-only", catalogue: { number: "X-2", label: "Example X-2", sortKey: 2 },
    title: "Catalogue only", collection: "Test catalogue", composer: "Test composer", genre: "suite",
    availability: "unavailable", movements: [],
  }];
  const bytes = `export default ${JSON.stringify(catalog)};\n`;
  writeFileSync(join(f.root, "dist/catalog.js"), bytes);
  for (const workEntry of catalog) {
    writeFileSync(join(f.root, "dist/works", `${workEntry.workId}.js`), `export default ${JSON.stringify(workEntry)};\n`);
  }
  const folder = join(f.root, "dist/works/fixture.suite");
  mkdirSync(folder);
  writeFileSync(join(folder, "first.js"), "export default {};\n");
  const leaf = 'export default {"id":"suite-second-opaque"};\n';
  writeFileSync(join(folder, "second.js"), leaf);

  const address = await f.startDemo();
  assert.equal(await (await fetch(`${address}/corpus/catalog.js`)).text(), bytes);
  for (const workEntry of catalog) {
    const data = await fetch(`${address}/corpus/works/${workEntry.workId}.js`);
    assert.equal(data.status, 200);
    assert.equal(await data.text(), `export default ${JSON.stringify(workEntry)};\n`);
  }
  assert.equal(await (await fetch(`${address}/corpus/works/fixture.suite/second.js`)).text(), leaf);
  assert.equal((await fetch(`${address}/corpus/works/fixture.suite/first.js`)).status, 404);
  assert.equal((await fetch(`${address}/corpus/works/fixture.catalogue-only/index.js`)).status, 404);
  assert.equal((await fetch(`${address}/corpus/works/X-1/second.js`)).status, 404);
});
