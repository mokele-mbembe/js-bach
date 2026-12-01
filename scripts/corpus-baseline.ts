import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
export { canonicalJson } from "./canonical-json.js";

export interface BaselineEntry {
  scoreIrSha256: string;
  performanceSha256: string;
  legacyPlaybackSha256: string;
  legacyPlaybackBytes: number;
}

export interface Baseline {
  legacyPreview: { version: string; revision: string; tarballIntegrity: string };
  movements: Record<string, BaselineEntry>;
}

export const baselineFile = new URL("../../corpus/wtc-semantic-baseline.json", import.meta.url);
export const wtcMovementIds = Array.from({ length: 48 }, (_, index) => index + 846).flatMap((bwv) =>
  [`bwv${bwv}-prelude`, `bwv${bwv}-fugue`]);

export function readBaseline(): Baseline {
  return JSON.parse(readFileSync(baselineFile, "utf8")) as Baseline;
}

export function readPerformanceHashes(): Record<string, string> {
  const other = JSON.parse(readFileSync(new URL("../../corpus/non-wtc-performance-baseline.json", import.meta.url), "utf8")) as Record<string, string>;
  return {
    ...Object.fromEntries(Object.entries(readBaseline().movements).map(([id, { performanceSha256 }]) => [id, performanceSha256])),
    ...other,
  };
}

export function sha256(data: Uint8Array | string): string {
  return createHash("sha256").update(data).digest("hex");
}
