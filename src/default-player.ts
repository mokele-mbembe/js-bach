import { createPlaybackSession } from "./browser-transport.js";
import type { Playback } from "./oscillator-player.js";

let session: ReturnType<typeof createPlaybackSession> | undefined;

export function defaultPlaybackSession() {
  return session ??= createPlaybackSession();
}

/** Play the B–A–C–H motif from a browser user gesture. */
export function signature(): Promise<Playback> {
  return defaultPlaybackSession().signature();
}

/** Stop active playback or cancel a pending start. */
export function stop(): void {
  session?.stop();
}
