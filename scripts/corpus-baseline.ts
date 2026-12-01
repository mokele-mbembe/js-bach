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

export function sha256(data: Uint8Array | string): string {
  return createHash("sha256").update(data).digest("hex");
}
