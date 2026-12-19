import type { CompactMovementAsset } from "./asset-player.js";
import { createBrowserLibrary, type BrowserPlayer } from "./browser-player.js";
import { defaultPlaybackSession } from "./default-player.js";
import { normalizeWorkAlias } from "./work-catalog.js";

export interface CompactLibraryWork {
  readonly workId: string;
  readonly aliases?: readonly string[];
  readonly defaultMovementId?: string;
  readonly movements: readonly {
    readonly id: string;
    readonly movementId: string;
    readonly load?: () => Promise<CompactMovementAsset>;
  }[];
}

export function createCompactLibrary(registry: readonly CompactLibraryWork[]): BrowserPlayer {
  const works = new Map(registry.flatMap((work) => {
    const entry = { work, movements: new Map(work.movements.map((movement) => [movement.movementId, movement])) };
    return [work.workId, ...(work.aliases ?? [])].map((name) => [normalizeWorkAlias(name), entry] as const);
  }));

  return createBrowserLibrary((requestedWork, requestedMovement) => {
    if (typeof requestedWork !== "string") throw new RangeError("Enter a work ID or alias.");
    const entry = works.get(normalizeWorkAlias(requestedWork));
    if (!entry) throw new RangeError(`Unknown work ${requestedWork.trim()}.`);
    if (requestedMovement !== undefined && typeof requestedMovement !== "string") throw new RangeError("Enter a movement ID.");
    const movementId = requestedMovement === undefined ? entry.work.defaultMovementId : normalizeWorkAlias(requestedMovement);
    if (movementId === undefined) throw new RangeError(`No playback data available for ${entry.work.workId}.`);
    const movement = entry.movements.get(movementId);
    if (!movement) throw new RangeError(`Unknown movement ${movementId} for ${entry.work.workId}.`);
    const load = movement.load;
    if (!load) throw new RangeError(`No playback data available for ${movement.id}.`);
    return {
      id: movement.id,
      async load() {
        const asset = await load();
        return {
          id: asset.id,
          voices: asset.voices,
          async compile(options) {
            const { compileCompactMovement } = await import("./compact-performance.js");
            return compileCompactMovement(asset, options);
          },
        };
      },
    };
  }, defaultPlaybackSession());
}
