# js-bach compact package experiment

This guide uses the locally built experimental tarball for `@mokele-mbembe/js-bach`. It includes the complete Well-Tempered Clavier, with 48 works and 96 movements. All code and score data needed for playback are available from the installation or the assets your app builds from it. The npm `preview` tag uses the API in the [published preview guide](https://github.com/mokele-mbembe/js-bach/blob/main/docs/npm-preview.md).

## Install the experiment

The installed package requires Node.js 22 or later. Use Node.js 22.12 or later for the repository build and consumer checks. From a checkout, build the corpus and pack it.

```sh
npm ci
npm run build:corpus
npm run pack:compact:built
```

The output is `dist/npm-compact/mokele-mbembe-js-bach-0.3.0.tgz`. The branch and pull request verification workflow also provides it in the `compact-package` artifact. This experiment uses the same package name and version as the npm preview. Install it by local tarball path from your browser app's directory.

```sh
npm install --offline --no-audit /absolute/path/to/mokele-mbembe-js-bach-0.3.0.tgz
```

## Play one movement

Import the browser runtime from the root and the score from its movement path. Call `play` from a user interaction so Web Audio can start.

```js
import { play, stop } from "@mokele-mbembe/js-bach";
import prelude from "@mokele-mbembe/js-bach/works/bwv846/prelude";

document.querySelector("#play").addEventListener("click", async () => {
  try {
    await play(prelude);
  } catch (error) {
    if (error.name !== "AbortError") console.error(error);
  }
});
document.querySelector("#stop").addEventListener("click", stop);
```

`play(asset, options)` resolves to a playback handle. You can use the usual playback options, including `voice`, `muted`, `pan`, `startSeconds`, `tempoRate`, and `onNote`. `getVoices(asset)` and `getPerformance(asset)` provide the verified voices and the performed timeline without starting Web Audio. `signature()` plays B–A–C–H from the runtime without loading a movement. These methods share the default player. Starting another movement replaces the current playback, and `stop()` cancels a pending start with `AbortError`.

## Choose what to import

| Subpath | Default export |
| --- | --- |
| `/catalog` | Metadata for the 48 works and their movements. |
| `/works/bwv846` | Metadata for a single work, including its movement IDs. |
| `/works/bwv846/prelude` or `/works/bwv846/fugue` | One compact movement asset with its source credits and verified voice mapping where available. |
| `/works/bwv846/all` | A readonly array of the work's movement assets. |

The root entry and metadata exports have no score payloads. Use a movement import for one score or `/all` for a complete work. The experimental package includes TypeScript declarations for both metadata and assets.

## Load an asset on demand

`createPlayer({ loadAsset })` creates an independent player. Its `play`, `getVoices`, and `getPerformance` methods accept an asset or a string ID resolved by your loader. When the loader receives an ID, return an asset with that same ID. Use the supplied abort signal to stop waiting when a playback start is superseded or stopped.

```js
import { createPlayer } from "@mokele-mbembe/js-bach";

const player = createPlayer({
  async loadAsset(id, { signal }) {
    if (id !== "bwv846-fugue") throw new RangeError(`Unknown movement ${id}`);
    signal.throwIfAborted();
    const { default: asset } = await import("@mokele-mbembe/js-bach/works/bwv846/fugue");
    signal.throwIfAborted();
    return asset;
  },
});

document.querySelector("#play-alto").addEventListener("click", async () => {
  try {
    await player.play("bwv846-fugue", { voice: "Alto" });
  } catch (error) {
    if (error.name !== "AbortError") console.error(error);
  }
});
```

## Keep work-ID calls during migration

The `/library` entry exposes the existing string API and makes the full WTC available through lazy imports. Use the same import for `play` and `stop` so both act on the same player.

```js
import { play, stop } from "@mokele-mbembe/js-bach/library";

document.querySelector("#play").onclick = () => play("bwv846", { movement: "fugue" });
document.querySelector("#stop").onclick = stop;
```

The library entry can produce chunks for all 96 movements in a bundled app. Prefer explicit movement imports when your app uses a limited selection.

## Run the offline CLI

```sh
npm exec --offline -- js-bach
```

Open the loopback address printed in the terminal. The CLI serves the existing JSON catalog and playback files. The experimental tarball contains those files alongside the compact browser movement modules. Source archive and release packaging follow in a separate phase.

## Rebuild and licenses

The `source/` directory contains the matching code, build scripts, source manifests, original MusicXML and reference MIDI. Run the build commands above from that directory to recreate the experimental tarball.

The package includes `LICENSE` for the GPL-3.0-only player code. `SCORE-LICENSES.md` documents the terms for the bundled scores, generated movement data and each reference MIDI.
