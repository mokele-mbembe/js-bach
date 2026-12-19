import type { CompactMovementAsset } from "./asset-player.js";
import { decodeScoreIRBase64 } from "./compact-score.js";
import type { PerformanceOptions } from "./performance.js";
import { performanceForMovement } from "./score-voices.js";

export function compileCompactMovement(asset: CompactMovementAsset, options?: PerformanceOptions) {
  return performanceForMovement(decodeScoreIRBase64(asset.score), asset, options);
}
