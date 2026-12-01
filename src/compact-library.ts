import type { CompactMovementAsset } from "./asset-player.js";
import { createBrowserLibrary, type BrowserPlayer } from "./browser-player.js";
import { defaultPlaybackSession } from "./default-player.js";

export function createCompactLibrary(
  findMovement: (id: string) => (() => Promise<CompactMovementAsset>) | undefined,
): BrowserPlayer {
  return createBrowserLibrary((id) => {
    const load = findMovement(id);
    if (load) return async () => {
      const asset = await load();
      return {
        id: asset.id,
        voices: asset.voices,
        async compile() {
          const { compileCompactMovement } = await import("./compact-performance.js");
          return compileCompactMovement(asset);
        },
      };
    };
  }, defaultPlaybackSession());
}
