import type { CompactMovementAsset } from "./asset-player.js";
import { decodeScoreIRBase64 } from "./compact-score.js";
import { performanceForMovement } from "./score-voices.js";

export function compileCompactMovement(asset: CompactMovementAsset) {
  return performanceForMovement(decodeScoreIRBase64(asset.score), asset);
}
