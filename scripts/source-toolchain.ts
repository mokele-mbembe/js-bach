import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

export function npmEntry(): string {
  const npm = process.env.npm_execpath;
  assert.ok(npm, "Run this command through npm run");
  return npm;
}

export function sourceToolchain() {
  return {
    node: process.version,
    npm: execFileSync(process.execPath, [npmEntry(), "--version"], { encoding: "utf8" }).trim(),
    zlib: process.versions.zlib,
    platform: process.platform,
    arch: process.arch,
  };
}
