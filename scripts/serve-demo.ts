#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname } from "node:path";
import { gzipSync } from "node:zlib";
import { currentCorpus } from "./corpus-output.js";
import { compactDemoAssets, demoAnalysisAssets, demoAssets, readDemoAnalysis, withDemoAnalysis } from "./demo-assets.js";

const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== "--analysis")) {
  console.error("Usage: js-bach [--analysis]");
  process.exit(1);
}

const root = new URL("../../", import.meta.url);
const compact = await compactDemoAssets(root).catch((error: unknown) => {
  console.error("The compact demo assets are unavailable. Rebuild with npm run build:corpus or start with npm run demo.", error);
  process.exit(1);
});
const assets = new Map(Object.entries(demoAssets).map(([route, file]) => [route, new URL(file, root)]));
for (const [route, file] of compact.assets) assets.set(route, file);
const corpus = args.length === 1 ? currentCorpus() : undefined;
const analysis = corpus && demoAnalysisAssets(corpus, compact.movements);

const types = new Map([
  [".html", "text/html"], [".css", "text/css"], [".js", "text/javascript"], [".json", "application/json"],
  ["", "text/plain"],
]);

function selectEncoding(acceptEncoding: string | undefined): "gzip" | "identity" | undefined {
  const weights = new Map<string, number>();
  for (const entry of acceptEncoding?.split(",") ?? []) {
    const coding = /^\s*([^;\s]+)\s*(?:;\s*q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?\s*$/iu.exec(entry);
    if (coding) weights.set(coding[1].toLowerCase(), Number(coding[2] ?? 1));
  }
  const wildcard = weights.get("*");
  const gzip = weights.get("gzip") ?? wildcard ?? 0;
  const identity = weights.get("identity");
  if (gzip > 0 && gzip >= (identity ?? 0)) return "gzip";
  if ((identity ?? (wildcard === 0 ? 0 : 1)) > 0) return "identity";
}

const server = createServer(async (request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  const path = request.url?.split("?", 1)[0] ?? "";
  const asset = assets.get(path);
  const sidecar = analysis?.get(path);
  if (!asset && !sidecar) {
    response.writeHead(404).end("Not found");
    return;
  }

  const extension = asset ? extname(asset.pathname) : ".json";
  const compressible = extension === ".js" || extension === ".css" || extension === ".json";
  const encoding = compressible ? selectEncoding(request.headers["accept-encoding"]) : "identity";
  if (encoding === undefined) {
    response.writeHead(406, { Vary: "Accept-Encoding" }).end();
    return;
  }

  try {
    const data = asset ? await readFile(asset) : await readDemoAnalysis(sidecar!);
    if (data === undefined) {
      response.writeHead(404).end("Not found");
      return;
    }
    const contents = analysis && path === "/" ? withDemoAnalysis(data.toString()) : data;
    const compressed = encoding === "gzip";
    const body = compressed ? gzipSync(contents) : typeof contents === "string" ? Buffer.from(contents) : contents;
    response.writeHead(200, {
      "Content-Type": `${types.get(extension)}; charset=utf-8`,
      "Content-Length": body.length,
      "Cache-Control": "no-store",
      ...(compressible ? { Vary: "Accept-Encoding" } : {}),
      ...(compressed ? { "Content-Encoding": "gzip" } : {}),
    }).end(request.method === "HEAD" ? undefined : body);
  } catch (error) {
    console.error(error);
    response.writeHead(500).end("Demo assets unavailable");
  }
});

server.listen(Number(process.env.PORT ?? 4173), "127.0.0.1", () => {
  const address = server.address();
  if (address && typeof address !== "string") console.log(`Demo at http://127.0.0.1:${address.port}/`);
});
