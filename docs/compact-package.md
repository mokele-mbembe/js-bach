# js-bach compact package

The `0.4.0` package includes the complete Well-Tempered Clavier, with 48 works and 96 movements. The installed package works offline. Its compact Score IR format remains experimental pending the cross-genre validation scheduled for `0.6.x`. [Npm preview guide](npm-preview.md)

## Install the candidate

The installed package requires Node.js 22 or later. Use Node.js 22.12 or later for the repository build and consumer checks. From a checkout, build the corpus and pack it.

```sh
npm ci
npm run pack:preview
```

The output is `dist/npm/mokele-mbembe-js-bach-0.4.0.tgz`. GitHub Actions also provides the tarball in the `npm-preview` artifact. Install it by local tarball path from your browser app's directory.

```sh
npm install --offline --no-audit /absolute/path/to/mokele-mbembe-js-bach-0.4.0.tgz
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

The root entry and metadata exports have no score payloads. Use a movement import for one score or `/all` for a complete work. The package includes TypeScript declarations for both metadata and assets.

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

When upgrading from `0.3.0`, move imports that use string IDs to `/library`. This entry makes the full WTC available through lazy imports. It shares playback, `signature()`, and `stop()` with the root entry.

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

Open the loopback address printed in the terminal. The CLI serves the installed compact catalog and movement modules. The development player can also display rhythm and transposition research. Run `npm run build:analysis`, then `npm run demo:serve -- --analysis` in the checkout.

## Rebuild and licenses

The runtime package includes `LICENSE` for GPL-3.0-only and `SCORE-LICENSES.md` for the scores and reference MIDI. Movement exports carry their own attribution, license, conversion notes, and source checksums. The package points to the immutable Release archive with the matching source, manifests, MusicXML, MIDI, and rebuild instructions.

To verify a candidate, run `npm run pack:source:built` after packing the npm tarball. Run `npm run verify:source:built` to extract the resulting source archive in a clean directory, install locked dependencies, rebuild, and compare the 96 compiled modules and npm tarball byte for byte. See the [release steps](../README.md#release-a-preview-on-npm) before publishing. [GPLv3 §6](https://www.gnu.org/licenses/gpl-3.0.en.html#section6) · [CC BY-SA 4.0 §3](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en#s3)
