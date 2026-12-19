# js-bach compact package

The published `0.4.0` package includes the complete Well-Tempered Clavier, with 48 works and 96 movements. A tarball built from the Stage 1 checkout includes 105 playable movements and uses the frozen Compact Score IR Schema v1. The installed player works offline. [Npm preview guide](npm-preview.md) · [Schema v1 specification](compact-score-ir.md) · [Schema v1 benchmark](schema-v1-baseline.md)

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

For an ornamented timeline, use `getPerformance(asset, { ornaments: true })` and pass the same option to `play(asset, { ornaments: true, instrument: "harpsichord" })`. The loader and `/library` APIs accept the same option. The default preserves the verified principal-note timeline. [Ornament playback](npm-preview.md#ornament-playback)

## Choose what to import

| Subpath | Default export |
| --- | --- |
| `/catalog` | Lightweight index of all included works and movements, with search and filter fields. |
| `/works/bwv846` | Metadata for a single work, including its movement IDs and any review records for unavailable movements. |
| `/works/bwv846/prelude` or `/works/bwv846/fugue` | One compact movement asset with its verification record, source credits, and verified voice mapping where available. |
| `/works/bwv846/all` | A readonly array of the work's movement assets. |

The root entry and metadata exports have no score payloads. Use a movement import for one score or `/all` for a complete work. The package includes TypeScript declarations for both metadata and assets.

For the cello suite, import `/works/bwv1007/gigue` for one score or `/works/bwv1007/all` for the six movements in order. In `/library`, `play("bwv1007")` selects Prelude and `play("bwv1007", { movement: "gigue" })` selects Gigue.

### Catalogue and verification

The catalogue uses `catalogue.number`, `catalogue.label`, and `catalogue.sortKey` for display and ordering. It uses the manifest's `workId` for URLs and module paths. IDs can represent entries such as `bwv1046a`, `bwv-1046-1`, and `bwv-anh-114`. A work records its title, genre, instrumentation, collection, aliases, and any `versionOf`, `arrangementOf`, or `borrowsFrom` links. Attribution, survival, and asset availability are independent. A surviving fragment can have a playable asset, and a complete work can await digitization.

The manifest supplies the ordered `movements` and sets `defaultMovementId` for a playable work. Each movement has a local `movementId` and a globally unique asset `id`. The reserved local IDs are `all` and `index`. Work and movement listings may include unavailable entries. Each has metadata, and only movements with locked score assets have leaf imports. The work’s `/all` export lists its available assets in manifest order.

| Tier | Evidence | Counts towards playable completion |
| --- | --- | --- |
| 1 | Locked score and reference MIDI with checked onset counts and documented differences. | Yes |
| 2 | Locked score, a named reviewer, a review source, and the complete list of written measures reviewed. | Yes |
| 3 | Edition and an explicit list of unresolved issues. | Excluded |

The readonly `/catalog` index and individual `/works/<workId>` exports both use `CompactWorkMetadata` and expose `verificationTier` for filtering. The work export provides `movements[].metadata.verification` for unavailable movements with a review record, including the edition and outstanding issues. Playable movement assets provide their own `metadata.verification` with the edition, tier evidence, and locations of any score errata. Source manifests retain the detailed expected differences and exact edits. All 96 WTC movements carry Tier 1 records.

### Multipart scores and sounding pitch

The MusicXML reader aligns measures and pickups across parts on one integer tick grid while retaining each part’s own voice labels, staff attributes, and written pitches. The first part supplies the global repeat and tempo schedule. Secondary parts can omit the repeat signs or repeat the same schedule, and their playback tempo markings must agree with the first part. Ties stay within their own part. The compiler allows a tie to change its source voice label when the continuation has a single match.

Integer MusicXML transposition can affect a single staff or the whole part. The compiler and MIDI audit share that projection, including octave changes and the restoration of transposition state at repeats and movement cuts. The codec uses a required extension block for part declarations, event and fermata ownership, instrument IDs, and transposition changes. The 102 existing single-part score payloads use the original encoding. [MusicXML transposition](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/transpose/)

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

`play(workId, { movement })` accepts the work ID or a declared alias and the movement’s local ID. Omitting `movement` selects the work’s declared default, such as the prelude for BWV 846. An unavailable work or movement raises `RangeError`.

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

Open the loopback address printed in the terminal. The CLI and static demo load the catalog index, then load a single movement asset for playback or the work's metadata for an unavailable movement's review details. The development player can also display rhythm and transposition research. Run `npm run build:analysis`, then `npm run demo:serve -- --analysis` in the checkout.

## Rebuild and licenses

The runtime package includes `LICENSE` for GPL-3.0-only and `SCORE-LICENSES.md` for the scores and reference MIDI. Movement exports carry their own attribution, license, conversion notes, and source checksums. The package points to the immutable Release archive with the matching source, manifests, MusicXML, MIDI, and rebuild instructions.

To verify a candidate, run `npm run pack:source:built` after packing the npm tarball. Run `npm run verify:source:built` to extract the resulting source archive in a clean directory, install locked dependencies, rebuild, and compare every compiled movement module and the npm tarball byte for byte. See the [release steps](../README.md#release-a-preview-on-npm) before publishing. [GPLv3 §6](https://www.gnu.org/licenses/gpl-3.0.en.html#section6) · [CC BY-SA 4.0 §3](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en#s3)
