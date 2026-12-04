import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export const projectRoot = new URL("../../", import.meta.url);

export const releaseManifest = JSON.parse(readFileSync(new URL("package.json", projectRoot), "utf8")) as {
  version: string;
  description: string;
  keywords: string[];
  license: string;
  engines: { node: string };
  repository: { type: string; url: string };
};

const { version } = releaseManifest;
assert.match(version, /^\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/, "Invalid release version");

export const releaseFiles = {
  npm: `dist/npm/mokele-mbembe-js-bach-${version}.tgz`,
  source: `dist/source/js-bach-${version}-source.tar.gz`,
  sourceDirectory: `js-bach-${version}`,
} as const;

export const sourceArchiveURL = `https://github.com/mokele-mbembe/js-bach/releases/download/v${version}/js-bach-${version}-source.tar.gz`;
