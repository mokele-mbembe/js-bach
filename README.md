# js-bach
A verified, music-aware compiler and JavaScript runtime for the works of J.S. Bach.

[Listen online](https://mokele-mbembe.github.io/js-bach/)

The `@mokele-mbembe/js-bach` 0.9.2 npm preview catalogues **130 works** in **16 collections**, with playback for **120 works**. Of **378 listed movements**, **300 are playable** and all 300 meet **Tier 1** verification. The remaining **78 movements** are pending verification. Version 0.9.2 (**Christmas with Bach**) adds all ten Christmas *Orgelbüchlein* chorale preludes (BWV 603–612) at Tier 1 on unified three-staff organ scores with two manuals and pedal, alongside BWV 639. Compact scores use the frozen Schema v1. [Schema v1 specification](docs/compact-score-ir.md) · [Stage 1 benchmark](docs/schema-v1-baseline.md)

With `@mokele-mbembe/js-bach@preview` installed in your browser app, attach the B–A–C–H motif to a button.

```js
import { signature } from "@mokele-mbembe/js-bach";
document.querySelector("button").onclick = () => signature();
```

## Browse, listen and practise

Install the preview on Node.js 22 or later and open the address printed by the CLI. The catalogue and all playable scores are available offline after installation.

```sh
npm install @mokele-mbembe/js-bach@preview
npm exec --offline -- js-bach
```

To run the demo from a checkout, use Node.js 22.12 or later.

```sh
npm ci
npm run demo
```

Search by BWV number, title, alias or key. The four dropdowns offer 16 collections, 12 genres, 45 instrumentation choices and five playback and verification status options. The Tier 2 option has no matches in this release. Choose a work and movement from the results. Every playable movement has timeline seeking, an A–B loop, tempo, transposition, historical temperament and A4 controls. The A4 control offers 415 Hz, 440 Hz and custom values from 380 to 500 Hz. [Local player](http://127.0.0.1:4173/)

Append a query to the player address to open a playable movement directly.

| Collection | Works | Playable / listed movements | Offline entry | Source audits |
| --- | ---: | ---: | --- | --- |
| The Well-Tempered Clavier, Book I · BWV 846–869 | 24 | 48 / 48 | `?work=bwv846&movement=prelude` | — |
| The Well-Tempered Clavier, Book II · BWV 870–893 | 24 | 48 / 48 | `?work=bwv870&movement=prelude` | — |
| Two-Part Inventions · BWV 772–786 | 15 | 14 / 15 | `?work=bwv772&movement=invention` | [772–786](docs/bwv772-786-sources.md) |
| Three-Part Sinfonias · BWV 787–801 | 15 | 10 / 15 | `?work=bwv787&movement=sinfonia` | [787–801](docs/bwv787-801-sources.md) |
| Keyboard Partitas · BWV 825–830 | 6 | 40 / 40 | `?work=bwv825` opens Praeludium | [825](docs/bwv825-sources.md) · [826](docs/bwv826-sources.md) · [827](docs/bwv827-sources.md) · [828](docs/bwv828-sources.md) · [829](docs/bwv829-sources.md) · [830](docs/bwv830-sources.md) |
| Six Little Preludes · BWV 933–938 | 6 | 6 / 6 | `?work=bwv937&movement=prelude` | [933–938](docs/bwv933-938-sources.md) |
| Goldberg Variations · BWV 988 | 1 | 27 / 32 | `?work=bwv988` opens Aria | [988](docs/bwv988-sources.md) |
| Sonatas and Partitas for Solo Violin · BWV 1001–1006 | 6 | 21 / 31 | `?work=bwv1001&movement=adagio` | [1001–1003](docs/bwv1001-1003-sources.md) · [1004–1006](docs/bwv1004-1006-sources.md) |
| Cello Suites · BWV 1007–1012 | 6 | 30 / 36 | `?work=bwv1011&movement=gavotte` | [1007](docs/bwv1007-sources.md) · [1008–1010](docs/bwv1008-1010-sources.md) · [1011](docs/bwv1011-sources.md) · [1012](docs/bwv1012-sources.md) |
| Violin Concertos · BWV 1041–1043 | 3 | 7 / 9 | `?work=bwv1041&movement=allegro` | [1041–1042](docs/bwv1041-1042-sources.md) · [1043](docs/bwv1043-sources.md) |
| Brandenburg Concertos · BWV 1046–1051 | 6 | 10 / 19 | `?work=bwv1046&movement=menuetto` | [1046–1048](docs/bwv1046-1048-sources.md) · [1049–1051](docs/bwv1049-1051-sources.md) |
| Orchestral Suites · BWV 1066–1069 | 4 | 3 / 24 | `?work=bwv1066&movement=ouverture` | [1066–1067](docs/bwv1066-1067-sources.md) · [1068–1069](docs/bwv1068-1069-sources.md) |
| Masses · BWV 232 excerpts | 1 | 6 / 6 (Tier 1) | `?work=bwv232&movement=credo-in-unum-deum` | [232](docs/bwv232-sources.md) · [Full sequence](docs/bwv232-sequence.md) |
| Orgelbüchlein · BWV 603–612, 639 | 11 | 11 / 11 | `?work=bwv608&movement=chorale` | [603–612](docs/bwv603-612-sources.md) · [639](docs/bwv639-sources.md) |
| The Musical Offering · BWV 1079 | 1 | 2 / 16 | `?work=bwv1079&movement=ricercar-a-6` | [1079](docs/bwv1079-sources.md) |
| The Art of Fugue · BWV 1080 | 1 | 17 / 22 | `?work=bwv1080&movement=contrapunctus-1` | [1080](docs/bwv1080-sources.md) |
| **Total (16 collections)** | **130** | **300 / 378** | | |

In BWV 846–849 and BWV 855, choose **Fugue → All voices** to see the parts together or choose a solo. Notes brighten while they sound. The mixer groups large ensembles into collapsible sections and **Reset mixer** unmutes and centres all channels. In BWV 846–848, the dashed markers identify the opening subject and answer entrances. [Ebenezer Prout's analysis, Fugues 1–3](https://waltercosand.com/CosandScores/Composers%20L-P/Composers_P/Prout%2C%20Ebenezer/Prout-Analysis_of_Bach%27s_48_Fugues.pdf)

The player follows written repeats and numbered alternate endings, and resolves machine-readable D.C. and D.S. instructions with Fine and Coda. Playback and reference-MIDI checks use the same performed measure sequence. At a jump, a tie continues when the next performed measure supplies its matching continuation. A tie stop whose start was skipped sounds as a new note. The default performance uses written principal notes and the score's tempo. The player also offers [optional ornament playback](docs/npm-preview.md#ornament-playback). [Performance conversion](src/performance.ts) · [Navigation](src/score-navigation.ts) · [Web Audio scheduler](src/oscillator-player.ts)

The player loads the catalogue and selects the BWV 846 prelude by default. It requests one compact score at a time, cancels an unfinished download on selection changes, and keeps completed movements available for return visits. The default solo view defers the piano roll until **Show score and mixer** and loads loop logic on the first marker. Run `npm run build:analysis` and then `npm run demo:serve -- --analysis` to see the analysis panels for movements with published research data.

**BWV 825, Partita No. 1 in B-flat major**, opens on Praeludium. Use `?work=bwv825&movement=menuet` to hear Menuet I and II as a single movement. Both dances play their repeats, then Menuet I returns once with the second endings. [BWV 825 source audit](docs/bwv825-sources.md)

**BWV 826, Partita No. 2 in C minor**, opens on Sinfonia. Its 91 measures play once. In **Allemande** each repeat returns to its own pickup. The 112 bars of **Rondeau** include the written returns of the refrain. [BWV 826 source audit](docs/bwv826-sources.md)

**BWV 827, Partita No. 3 in A minor**, opens on Fantaisie. Choose `?work=bwv827&movement=burlesca` for the two alternate endings of the first section. **Scherzo** follows as a separate movement. [BWV 827 source audit](docs/bwv827-sources.md)

**BWV 828, Partita No. 4 in D major**, opens on Ouverture. The first ending returns to the opening, and the second leads into 9/8 at m. 19. Choose `?work=bwv828&movement=gigue` to hear both halves of the Gigue, including mm. 49–96 restored from the 1731 print. [BWV 828 source audit](docs/bwv828-sources.md)

**BWV 829, Partita No. 5 in G major**, opens on Preambule. Use `?work=bwv829&movement=tempo-di-minuetto` to hear both voices enter on D4. Solo **Upper** or **Lower** to follow each line as it crosses between staves. [BWV 829 source audit](docs/bwv829-sources.md)

**BWV 830, Partita No. 6 in E minor**, opens on Toccata in cut time. Listen for the septuplets in m. 3. Choose `?work=bwv830&movement=gigue` to hear the two repeated sections in 2/1. [BWV 830 source audit](docs/bwv830-sources.md)

Work-only links open Grave for BWV 1003, Largo for BWV 1005 and Prelude for BWV 1012. The sixth suite also includes Courante. BWV 1010 has five playable movements and still opens on Allemande. [Sixth suite source audit](docs/bwv1012-sources.md)

**BWV 1011, Cello Suite No. 5 in C minor**, opens on Prelude. All six movements play at sounding pitch with the top string tuned down from A to G. Choose **Gavotte I & II** to hear both dances with repeats, then Gavotte I once more without repeats. [Fifth suite source audit](docs/bwv1011-sources.md)

**BWV 1048, Brandenburg Concerto No. 3**, opens on the first Allegro. Use `?work=bwv1048&movement=adagio` for the two-chord Adagio or `?work=bwv1048&movement=allegro-finale` for the finale. Each outer movement has eleven mixer channels. Solo **Violone** and **Harpsichord** to hear the bass line an octave apart. The Adagio retains its ten channels. [Source audit](docs/bwv1046-1048-sources.md#bwv-1048--brandenburg-concerto-no-3-in-g-major)

**BWV 1049, Brandenburg Concerto No. 4**, opens on Andante. Use `?work=bwv1049&movement=presto` for the finale. Both movements have nine independent mixer channels. The opening Allegro awaits verification. [Source audit](docs/bwv1049-1051-sources.md)

**BWV 1007, Cello Suite No. 1 in G major**, includes all six movements. Choose the suite in the catalogue, or append `?work=bwv1007&movement=gigue` to the local player URL to open a single movement. Work and movement selections update the address so it can be opened again from the offline CLI. [BWV 1007 score audit](docs/bwv1007-sources.md)

All three movements of **BWV 1043, Concerto for Two Violins in D minor**, are playable. Open `?work=bwv1043&movement=vivace` and use the mixer to hear the two soloists and four orchestral parts together or separately. [BWV 1043 source audit](docs/bwv1043-sources.md)

**BWV 232, Mass in B minor**, includes six Tier 1 choruses. All six use the CC0 score layer. Open `?work=bwv232` for *Kyrie eleison II*. The 13-part score preserves 603 lyric nodes and 284 figured-bass nodes. Enable ornaments to hear oboe d’amore 2 and violin 2 trill together in m. 12.

| Section | Player link | Listening cue |
| --- | --- | --- |
| 03 · Kyrie eleison II | `?work=bwv232&movement=kyrie-eleison-ii` | The bassoon and vocal bass fall silent in mm. 15–24. |
| 06 · Gratias agimus tibi | `?work=bwv232&movement=gratias-agimus-tibi` | Bassoon, bass and continuo enter together. Trumpet I joins in m. 15. |
| 10 · Credo in unum Deum | `?work=bwv232&movement=credo-in-unum-deum` | The tenor leads, followed by the bass, alto and two sopranos. |
| 13 · Et incarnatus est | `?work=bwv232&movement=et-incarnatus-est` | The two violins play F♯5 together at the start of m. 31. |
| 14 · Crucifixus | `?work=bwv232&movement=crucifixus` | Listen for C5 in the first traverso in m. 21. |
| 17 · Confiteor – Et expecto | `?work=bwv232&movement=confiteor-et-expecto` | The Adagio in m. 121 leads into Vivace e Allegro in m. 147 without a track change. |

[Source audit](docs/bwv232-sources.md) · [Listening order for all four parts](docs/bwv232-sequence.md)

**BWV 603–612, Christmas *Orgelbüchlein* chorale preludes**, all play on two manuals and pedal at 8' written pitch with independent solo, mute and pan controls per organ voice. Open `?work=bwv608&movement=chorale` for the double octave canon *In dulci jubilo*, `?work=bwv603&movement=chorale` for *Puer natus in Bethlehem*, `?work=bwv610&movement=chorale` for *Jesu, meine Freude*, or `?work=bwv611&movement=chorale` with **Play ornaments** enabled to hear the three upper mordents in *Christum wir sollen loben schon*. Open **BWV 639, Ich ruf zu dir, Herr Jesu Christ** at `?work=bwv639&movement=chorale` for its first and second endings. [BWV 603–612 source audit](docs/bwv603-612-sources.md) · [BWV 639 source audit](docs/bwv639-sources.md)

### Build the static demo

`npm run build:pages` writes the player and its compact catalog and movement modules to `dist/pages/`. The relative URLs work under a project path. `npm run test:pages` serves that directory under a nested path and checks playback in Chromium. Install the Playwright browser with `npm exec -- playwright install --only-shell chromium` when running this check for the first time.

The **Verify corpus** workflow builds and tests the static demo from the verified compact corpus. On `main`, **Deploy browser demo** uses that workflow and deploys the checked artifact to GitHub Pages. The live player links to its license and the corresponding source archive for the deployed commit. [Pages deployment workflow](.github/workflows/pages.yml)

## Play from a browser app

The preview package includes offline CLI playback and TypeScript declarations. Call `play` from a user interaction. The root API accepts a compact movement asset. Move existing `play("bwv846")` imports to `@mokele-mbembe/js-bach/library` when upgrading from `0.3.0`. Both entries share playback and `stop()`.

```js
import { play, stop } from "@mokele-mbembe/js-bach";
import prelude from "@mokele-mbembe/js-bach/works/bwv846/prelude";

document.querySelector("#play").addEventListener("click", () => {
  play(prelude).catch((error) => {
    if (error.name !== "AbortError") console.error(error);
  });
});
document.querySelector("#stop").addEventListener("click", stop);
```

Import `/catalog` for metadata, a movement path for one score, or a work’s `/all` path for all its playable movements. To hear just the alto, import the fugue and pass `{ voice: "Alto" }`. [Compact package guide](docs/compact-package.md)

The preview also exports `getVoices` and `getPerformance` for voice controls and visualization. `play` returns a handle with `setVoiceMuted` for movements with named voices. [Programmable voices](docs/npm-preview.md#programmable-voices)

```js
import fugue from "@mokele-mbembe/js-bach/works/bwv846/fugue";

const scheduled = [];
const playback = await play(fugue, {
  muted: ["Alto"],
  onNote: (note) => scheduled.push(note),
});
```

Run this from a user interaction. `onNote` runs up to 150 ms before the oscillator starts, including for muted voices. Scheduling continues while a callback promise is pending. A thrown error or rejected promise stops that playback. Compare `startSeconds` and `endSeconds` with `playback.position()` to highlight the notes as they sound. `audioStartTime` and `audioEndTime` give the Web Audio times for scheduling against the same audio clock. [Callback, mute, and solo semantics](docs/npm-preview.md#programmable-voices)

Use `play(fugue, { startSeconds: 20, pan: { Alto: -0.6, bass: 0.6 } })` to start 20 seconds into the fugue with two voices panned apart. Change a voice live with `playback.setVoicePan("Alto", 0)`. In the demo, select **Spread voices** to widen the stereo field and click the piano roll to choose a start time. Clicking during playback continues from that point with the current mute and pan settings. [Seek and stereo pan](docs/npm-preview.md#seek-and-stereo-pan)

Use **Set A** and **Set B**, then turn on **Loop A–B** to repeat a passage in any playable movement. Annotated fugues also let you click a subject or answer entrance to jump to it. Both controls use the full movement timeline at any playback speed. [Practice with the piano roll](docs/npm-preview.md#practice-with-the-piano-roll)

Use **Tempo** and **Transpose** in the demo to change the speed and sounding pitch during playback. The browser API accepts the same settings when starting playback, for example `play(fugue, { tempoRate: 1.5, transpose: 2 })`. Seek and note positions stay on the movement timeline. [Tempo and transposition](docs/npm-preview.md#tempo-and-transposition)

Use the **Temperament** and **Concert pitch (A4)** controls to compare twelve-tone equal temperament, Werckmeister III, Kirnberger III, and Vallotti. Equal temperament at A4 = 440 Hz is the default. [Historical temperaments](docs/npm-preview.md#historical-temperaments)

Open `?work=bwv988&movement=aria` and choose **Harpsichord**. Loop the first six seconds and switch **Ornaments** between **Main notes only** and **Play ornaments**. Listen for A5–G5–A5 in bar 1 and the G5 and E5 grace notes in bar 2. The note count shows the additional attacks in the selected movement or solo. The piano roll follows the selected performance.

Choose **Triangle** (default), **Harpsichord**, **Piano**, **Organ**, **Violin**, **Cello** or **Flute**. All seven sounds use offline synthesis. Use the channel mixer to assign a different instrument to each voice. **Pause** keeps your place while you change sounds or ornament settings. **Resume** continues there and **Stop** rewinds. [Instruments](docs/npm-preview.md#instruments)

## Pack the npm preview

Run `npm run pack:preview` to build the tarball in `dist/npm/`. It includes the compact corpus, player, and per-movement licensing. Run `npm run pack:source:built` to create the corresponding source and original score archive in `dist/source/`, then run `npm run verify:source:built` to reproduce the package from that archive. After installation, run `npm exec --offline -- js-bach`. [Installed preview guide](docs/npm-preview.md)

The `0.9.2` package's `CORRESPONDING-SOURCE.md` points to the archive on the immutable `v0.9.2` GitHub Release. Publish the verified archive from the exact `main` commit and confirm its public download before publishing to npm. [js-bach-0.9.2-source.tar.gz](https://github.com/mokele-mbembe/js-bach/releases/download/v0.9.2/js-bach-0.9.2-source.tar.gz)

### Release a preview on npm

Set the version with `npm version <version> --no-git-tag-version` and merge the reviewed commit to `main`. Use the workflow artifacts built for that exact commit. **Verify corpus** uploads `npm-preview` with the packed tarball and cold-playback comparison, `compact-package-consumers` with bundler measurements, and `corresponding-source` with the source archive and its rebuild report.

Enable immutable releases for the repository. Create a draft Release tagged `v<version>` at the checked commit, attach `js-bach-<version>-source.tar.gz` from **corresponding-source**, and publish the Release. Check that its archive downloads without signing in. [GitHub immutable releases](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases)

Configure npm Trusted Publishing for repository `mokele-mbembe/js-bach` and workflow `publish.yml`. Run **Publish npm preview** on `main` after the archive is public. The workflow rebuilds the artifacts, verifies the immutable Release and its public source download against the rebuilt archive, and publishes the matching tarball to `preview` through OIDC. [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) · [Release workflow](.github/workflows/publish.yml)

## Import the corpus

With Node.js 22.12 or later installed, run `npm ci` from the repository root. To add a work, create a directory under `corpus/` with a `sources.json` manifest and any locked source files. The manifest declares a stable `workId`, separately records the catalogue number and ordering, and lists movements in order with a default for playback. Each available movement has its own verification record. [Catalogue and tiers](docs/compact-package.md#catalogue-and-verification) · [Split-score manifest](corpus/bwv861/sources.json) · [Combined-score manifest](corpus/bwv862/sources.json)

### Audit candidate sources

Run the audit with `curl` on your `PATH`. PDMX sources also use `tar`.

```sh
npm run audit:sources -- corpus/bwv876/sources.json corpus/bwv877/sources.json
```

The command accepts candidate JSON files anywhere on disk. Give each file a `workId` and an ordered `movements` list. Each movement needs a `movementId`, a `kind`, a `score` object, and a `referenceMidi` object. Existing WTC candidates with `bwv` and `kind` as identifiers continue to work.

| Source pair | Required input per movement |
| --- | --- |
| Noctave / Mutopia | The direct `.mxl` URL in `score.download` and the direct `.mid` URL in `referenceMidi.download`. |
| Artform / PDMX v9 | The direct `.mxl` URL in `score.download` and the exact MuseScore ID as a string in `referenceMidi.pdmxScoreId`. Existing manifest fields `pdmxMetadata` and `archiveMember` also work. |
| PDMX v9 MusicXML / MIDI | The exact MuseScore ID as a string in `score.pdmxScoreId` and `referenceMidi.pdmxScoreId`. Each asset also accepts its own `pdmxMetadata` or `archiveMember` selector. |

When movements share a file, give each its own `score.measureRange` or `referenceMidi.tickRange`. Use half-open `[start, end]` bounds with zero-based MusicXML measure indices and native MIDI ticks. An optional `source` URL provides the upstream page for review. An optional SHA-256 pins the expected bytes.

The audit compares MIDI against the performed repeat order by default. Set `referenceMidi.repeatMode` to `"written"` when the upstream MIDI plays each written measure once, as in the BWV 871 prelude. Use `"before-da-capo"` for a dance pair whose MIDI plays both reprises of each dance and ends before the return of the first dance. The audit checks that the score still performs that return once without repeats.

The audit downloads the files into `dist/source-audit/<workId>-*/` and writes `attack-diff.md` and `attack-diff.json` with the calculated SHA-256 values, exact attack differences, possible notation matches, and separate license evidence for the MusicXML and MIDI. Use filenames that are unique even when compared without regard to case. In a batch, the command writes reports for successful candidates and exits with an error if any candidate failed. It verifies the PDMX v9 release files against their published sizes and MD5 checksums before caching them under `dist/source-audit/cache/`. The first audit using PDMX MusicXML also downloads the 1.9 GB MusicXML archive. Confirm the edition, redistribution terms, and explanations for differences before creating the final corpus manifest. [PDMX v9 release](https://zenodo.org/records/15571083)

### Audit musical voices

Run `audit:voices` with `curl` on your `PATH` to compare a corpus movement with a voice-separated engraving.

```sh
npm run audit:voices -- bwv849-fugue
npm run audit:voices -- bwv867-fugue
```

The command writes `voice-audit.md` and `voice-audit.json` in a new directory under `dist/voice-audit/`. It compares written onset, duration, and MIDI pitch on a common integer tick grid, retaining each simultaneous unison and both ends of every written tie. For unisons spanning several reference voices, it assigns a voice only when matching tie evidence distinguishes it. The report lists unresolved assignments, differences in note multiplicity, and differences in written ties. It flags score labels that identify different musical voices within one measure, including cases at the same onset. When the full assignment fits the current manifest format, it checks that the playback compiler preserves the performed note spans. For movements with curated voice groups, it verifies the existing mapping separately against the reference's written segments and ties.

BWV 849 uses the credited Mutopia engraving. BWV 867 uses the five-staff BWV 867 engraving from Kyle Rother's Book I archive. The presets verify the downloaded SHA-256 checksums. [Mutopia](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=596) · [University of Cape Town](https://open.uct.ac.za/items/d2a6887b-7196-4fbe-8b56-a469bf557f93)

To check a different corpus movement, pass `--reference <config.json>`. The config gives `source`, `credit`, `license`, and a `voices` object mapping LilyPond variables to musical voice IDs. Supply either `download` or a `file` path relative to the config. Use `archiveMember` for a ZIP input, `sha256` to pin the input, and `memberSha256` to pin the extracted file. The reader supports selected, inline `\relative` voice lines with explicit starting pitches and written notes, rests, skips, and ties. Unsupported LilyPond notation produces an error.

For a Humdrum reference, set `"format": "kern"` and use `spines` to map 1-based columns to musical voice IDs. Supply `sha256` for the file or archive and `memberSha256` if selecting an archive member. The reader supports a single written score with fixed, monophonic `**kern` spines, explicit rests, held-note null tokens, and reciprocal durations representable on a 256-tick quarter grid. It preserves each segment of a tie. Chords, changing spine paths, and unsupported editorial or timing tokens produce a line-specific error. [Humdrum notation reference](https://www.humdrum.org/rep/kern/) · [Spine and record syntax](https://www.humdrum.org/guide/ch05/)

The following local configuration checks BWV 849 against the pinned David Huron encoding. Save the linked file as `wtc1f04.krn` beside the config and run `npm run audit:voices -- bwv849-fugue --reference <config.json>`. The upstream repository has no license file. The encoding identifies David Huron's 1994 copyright and reserves rights to derivative electronic formats. Keep these comparison files and generated audit reports local. [Pinned `**kern` source and copyright notice](https://github.com/humdrum-tools/bach-wtc/blob/0b4f4d84b90b254615e7ac09730ec473c9611cb6/kern/wtc1f04.krn#L8-L9)

```json
{
  "format": "kern",
  "source": "https://github.com/humdrum-tools/bach-wtc/blob/0b4f4d84b90b254615e7ac09730ec473c9611cb6/kern/wtc1f04.krn",
  "credit": "David Huron, based on the 1866 Bach-Gesellschaft edition",
  "license": "Copyright 1994 David Huron. Rights to derivative electronic formats reserved.",
  "file": "wtc1f04.krn",
  "sha256": "49bd58e5de6c3ede53b737cc99bc24b9c63cb7051f7475bf3ca27ac3c91fbcc1",
  "spines": { "1": "bass", "2": "baritone", "3": "tenor", "4": "alto", "5": "soprano" }
}
```

This reference produces seven BWV 849 manifest disagreements. The credited Mutopia edition remains the five-voice baseline.

Mutopia audit batches two through seven deferred voice assignments for the fugues BWV 856–877.

| Fugue | Audit evidence |
| --- | --- |
| BWV 856 | The Mutopia engraving uses absolute-pitch staff blocks that split and rejoin parallel music. The current reader requires named relative voice blocks. [Mutopia 964](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=964) |
| BWV 857 | The original uses `articulate.ly`. A diagnostic copy stripped of wrappers and display commands still hits unsupported chords in the Bass. [Mutopia 2225](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2225) |
| BWV 858 | The score and MIDI are from PDMX/OpenWTC, and the manifest has no Mutopia voice reference. [BWV 858 sources](corpus/bwv858/sources.json) |
| BWV 859 | The Artform/OpenWTC score has a PDMX MIDI reference, and the manifest has no Mutopia voice reference. [BWV 859 sources](corpus/bwv859/sources.json) |
| BWV 860 | The recorded Mutopia engraving uses absolute pitches and splits the upper staff into three parallel branches. The reader requires named relative voice blocks. [Mutopia 605](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=605) |
| BWV 861 | The recorded Mutopia engraving uses absolute pitches, embedded voices and chords within its staff blocks. The reader requires named relative voice blocks. [Mutopia 805](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=805) |
| BWV 862 | The manifest records an Artform/OpenWTC score with PDMX MIDI. A separate Mutopia edition has inline key directives and chords that the current reader rejects. [BWV 862 sources](corpus/bwv862/sources.json) · [Mutopia 1375](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1375) |
| BWV 863 | The manifest records an Artform/OpenWTC score with PDMX MIDI. The Mutopia catalogue has no matching fugue entry. [BWV 863 sources](corpus/bwv863/sources.json) · [Mutopia catalogue](https://www.mutopiaproject.org/piece-list.html) |
| BWV 864 | The manifest records an Artform/OpenWTC score with PDMX MIDI. The Mutopia catalogue has no matching fugue entry. [BWV 864 sources](corpus/bwv864/sources.json) · [Mutopia catalogue](https://www.mutopiaproject.org/piece-list.html) |
| BWV 865 | The recorded Mutopia engraving uses absolute pitches in parallel staff blocks, embedded cross-staff voices, and chords, including an octave chord at the end of a pedal tie. The reader cannot extract the written voices. [Mutopia 807](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=807) |
| BWV 866 | The manifest records an Artform/OpenWTC score with PDMX MIDI, and the Mutopia catalogue has no matching fugue. A diagnostic audit of a separate Rother engraving found a pitch difference at m. 27. [BWV 866 sources](corpus/bwv866/sources.json) · [Rother archive](https://open.uct.ac.za/items/d2a6887b-7196-4fbe-8b56-a469bf557f93) |
| BWV 867 | The manifest has no Mutopia reference. The Rother audit still reports seven unresolved exact unisons and five within-measure voice conflicts. [BWV 867 sources](corpus/bwv867/sources.json) · [Rother archive](https://open.uct.ac.za/items/d2a6887b-7196-4fbe-8b56-a469bf557f93) |
| BWV 868 | The score and MIDI are from PDMX/OpenWTC, and the Mutopia catalogue has no matching fugue. [BWV 868 sources](corpus/bwv868/sources.json) · [Mutopia catalogue](https://www.mutopiaproject.org/piece-list.html) |
| BWV 869 | The manifest records an Artform/OpenWTC score with PDMX MIDI. The separate Mutopia edition wraps the relative voice lines and includes parallel music and a cross-voice tie in the Alto. [BWV 869 sources](corpus/bwv869/sources.json) · [Mutopia 1563](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1563) |
| BWV 870 | The recorded Mutopia engraving uses named voice contexts inside relative declarations. A diagnostic copy with compatible context and meter syntax still hits a written chord in the Comes. [Mutopia 209](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=209) |
| BWV 871 | The recorded Mutopia engraving uses German pitch names. With pitch spellings converted for a diagnostic audit, the Soprano still hits a written chord and the Alto has parallel music the reader cannot extract. [Mutopia 9](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=9) |
| BWV 872 | The score and MIDI come from the same PDMX/MuseScore entry (130945). The Mutopia catalogue has no corresponding fugue. [BWV 872 sources](corpus/bwv872/sources.json) · [Mutopia catalogue](https://www.mutopiaproject.org/piece-list.html) |
| BWV 873 | The score and MIDI come from the same PDMX/MuseScore entry (130948). The Mutopia catalogue has no corresponding fugue. [BWV 873 sources](corpus/bwv873/sources.json) · [Mutopia catalogue](https://www.mutopiaproject.org/piece-list.html) |
| BWV 874 | The fugue is a slice of a combined PDMX/MuseScore edition (1193551) with MIDI from the same entry. The Mutopia catalogue has no corresponding fugue. [BWV 874 sources](corpus/bwv874/sources.json) · [Mutopia catalogue](https://www.mutopiaproject.org/piece-list.html) |
| BWV 875 | The fugue uses PDMX/MuseScore (130952) for the score and MIDI. The work's Mutopia catalogue entry and registered engraving cover only the prelude. [BWV 875 sources](corpus/bwv875/sources.json) · [Mutopia 974](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=974) |
| BWV 876 | The score and MIDI come from the same PDMX/MuseScore entry (131062). The Mutopia catalogue has no corresponding fugue. [BWV 876 sources](corpus/bwv876/sources.json) · [Mutopia catalogue](https://www.mutopiaproject.org/piece-list.html) |
| BWV 877 | The score and MIDI come from the same PDMX/MuseScore entry (131064). The Mutopia catalogue has no corresponding fugue. [BWV 877 sources](corpus/bwv877/sources.json) · [Mutopia catalogue](https://www.mutopiaproject.org/piece-list.html) |

### Verify and build

Check just the works you are reviewing, then rebuild the compact demo data.

```sh
npm run check:corpus -- 876 877
npm run build:corpus
```

Use work IDs, catalogue numbers, or unambiguous aliases to select works. Omit them to check every available asset. `npm run build:corpus` generates the compact modules. For demo changes using already generated scores, `npm run demo:serve` recompiles TypeScript and starts the player with those modules.

`npm run verify` runs the test suite, builds compact modules and checks the semantic baseline. `npm run build:analysis` runs the q11 experiments separately for single-part scores. It validates cached transposition records against the imported score, encoder fingerprint and checksum, checks both lossless round trips, and recomputes Brotli sizes. Pass `-- --fresh` to recompute every transposition search.

Routine CI verifies the compact corpus and package. To include q11 analysis in the deployed demo, manually run **Deploy browser demo** on `main` with **Include optional q11 analysis by recomputing all transposition searches** enabled.

The optional analysis build writes one comparison JSON per movement, the catalog, the report, and the local manifest snapshots and transposition cache to a new directory under `dist/corpus/builds/`. It atomically updates `dist/corpus/current` once every file is ready. Older directories remain available to running demos. The importer accepts the pitched MusicXML 3.1 and 4.0 subsets used by the corpus, including aligned multipart scores with integer instrument transposition. When several movements share one MusicXML file, the manifest gives the measure range for each. Score IR uses integer ticks and retains each note’s written pitch, voice, staff, ties, and notation marks. The compiler expands repeats and joins ties when preparing a movement for playback. [MVP plan](docs/mvp.md)

For the fugues with voice groups, the manifest maps exported labels to musical voices. `voiceOverrides` records cases where the same exported label belongs to a different musical voice in specific written measures. The BWV 847–849 and BWV 855 assignments were checked against the independently written lines in the credited Mutopia engravings. A tied note keeps the export label of its attack, and the build checks that the continuation stays in the same musical voice. [BWV 847 engraving](https://www.mutopiaproject.org/ftp/BachJS/BWV847/fuga2/fuga2.ly) · [BWV 848 engraving](https://www.mutopiaproject.org/ftp/BachJS/BWV848/bwv848b/bwv848b.ly) · [BWV 849 engraving](https://www.mutopiaproject.org/ftp/BachJS/BWV849/bwv849b/bwv849b.ly) · [BWV 855 engraving](https://www.mutopiaproject.org/ftp/BachJS/BWV855/bwv855b/bwv855b.ly)

`noteOverrides` assigns a `voiceId` to an individual written segment using `measure`, measure-relative `offsetTicks`, `scoreVoice`, and `midiPitch`. Each rule must select exactly one positive-duration, non-grace note before repeats are expanded. The compiler uses `noteOverrides` first, then measure-level `voiceOverrides`, then the default `voices` mapping. Every segment in a tie chain must resolve to the same musical voice.

The tests check the original file hashes and compare distinct metered `(start tick, MIDI pitch)` pairs against the upstream reference MIDI using its repeat order. The Score IR keeps repeat marks on their written measures. The manifests record expected differences from overlapping notes, realized ornaments, played grace notes, an arpeggiated chord, and reattacks at written ties. The BWV 876 and 877 preludes also pin each shifted attack to its exact written tick, MIDI tick, and pitch. The BWV 870 fugue's reference MIDI contains a redundant note-off, which the audit reports separately. The BWV 852 prelude also pins the 15 attacks omitted from the PDMX MIDI and verified against the printed OpenWTC edition in measures 63–64. [Importer tests](test/import-mxl.test.ts) · [OpenWTC printed edition](https://upload.wikimedia.org/wikipedia/commons/d/d8/J.S._Bach_-_The_Well-Tempered_Clavier%2C_Book_1_-_OpenWTC.pdf#page=58)

## Compare rhythm encoding

`npm run build:analysis` expands the rhythm encoding and checks every field against the original Score IR. A template shares timing, rests, voices, ties, and notation marks only when those fields match. Each reference stores its own written pitches in event order. [Rhythm codec](src/rhythm-templates.ts) · [Round-trip tests](test/rhythm-templates.test.ts)

The build prints the Brotli sizes and the path to the published `compression.md` table, which covers all 96 Well-Tempered Clavier movements. The comparison uses compact UTF-8 JSON for the event stream and each encoding, with Brotli text mode and quality 11. The optional analysis panels display these measurements after an analysis build.

## Compare transposed fragments

The transposition search groups metered pitched notes by exported voice ID and slides over 4–16 successive note positions on the score timeline, including written tie continuations. Matches share relative onset, duration, chromatic and diatonic intervals, ties, notation, and relative staff changes. Occurrences carry absolute anchors and event positions, which let the decoder restore spelling and event order across barlines. Rests and grace notes stay in their original positions.

Each search step excludes already claimed events, ranks candidates by estimated JSON savings, and Brotli-compresses the 24 best candidates with the same parameters as the report. It keeps the best strict improvement per step. The build checks the expanded Score IR and reports fragment bytes alongside the event stream and rhythm encoding. [Fragment codec](src/transposed-fragments.ts) · [Fragment tests](test/transposed-fragments.test.ts)

## Score credits

The redistributed files retain their upstream terms. In the Well-Tempered Clavier, BWV 846 includes CC0 and public-domain scores. The BWV 847 and 850 preludes and both movements of BWV 848, 849, 851, 853, 855, 856, 860, 861, and 865 are marked public domain. Each manifest records the edition and typesetter. [BWV 846 sources](corpus/bwv846/sources.json) · [BWV 847 sources](corpus/bwv847/sources.json) · [BWV 848 sources](corpus/bwv848/sources.json) · [BWV 849 sources](corpus/bwv849/sources.json) · [BWV 850 sources](corpus/bwv850/sources.json) · [BWV 851 sources](corpus/bwv851/sources.json) · [BWV 853 sources](corpus/bwv853/sources.json) · [BWV 855 sources](corpus/bwv855/sources.json) · [BWV 856 sources](corpus/bwv856/sources.json) · [BWV 860 sources](corpus/bwv860/sources.json) · [BWV 861 sources](corpus/bwv861/sources.json) · [BWV 865 sources](corpus/bwv865/sources.json)

For Book II, BWV 870 and 871 use public-domain Noctave MusicXML and MIDI from the same Mutopia editions. [BWV 870 sources](corpus/bwv870/sources.json) · [BWV 871 sources](corpus/bwv871/sources.json)

BWV 872 and 873 use verits99's CC0 1.0 MuseScore edition. PDMX v9 supplies both MusicXML and MIDI from the same entry for each movement. The original exports use Harp as the playback instrument and retain the keyboard staves and written keys. [BWV 872 sources](corpus/bwv872/sources.json) · [BWV 873 sources](corpus/bwv873/sources.json)

BWV 874 uses verits99's combined harpsichord edition. The BWV 875 fugue uses verits99's separate MuseScore edition. PDMX v9 supplies the CC0 MusicXML and MIDI for both. The BWV 875 prelude uses the public-domain Noctave MusicXML and the corresponding Mutopia MIDI from Gwenaël Joret's engraving of the 1866 Bach-Gesellschaft edition. [BWV 874 sources](corpus/bwv874/sources.json) · [BWV 875 sources](corpus/bwv875/sources.json)

BWV 876 and 877 use verits99's CC0 1.0 MuseScore edition. PDMX v9 supplies separate MusicXML and MIDI files for each movement. Their written attacks agree with both combined editions for each work in PDMX. [BWV 876 sources](corpus/bwv876/sources.json) · [BWV 877 sources](corpus/bwv877/sources.json)

BWV 878–881 use matching MusicXML and MIDI files from verits99's CC0 1.0 MuseScore editions in PDMX v9. Each movement has separate files and SHA-256 checksums. [BWV 878 sources](corpus/bwv878/sources.json) · [BWV 879 sources](corpus/bwv879/sources.json) · [BWV 880 sources](corpus/bwv880/sources.json) · [BWV 881 sources](corpus/bwv881/sources.json) · [PDMX v9](https://zenodo.org/records/15571083)

BWV 882, 883, and 885 use the same PDMX v9 source series. Their written attacks agree with the corresponding combined verits99 editions, and the manifests record the grace notes and shifted MIDI attacks in the BWV 882 and 883 preludes. [BWV 882 sources](corpus/bwv882/sources.json) · [BWV 883 sources](corpus/bwv883/sources.json) · [BWV 885 sources](corpus/bwv885/sources.json)

BWV 884 and 886–888 use verits99's CC0 1.0 editions in PDMX v9. BWV 887 uses the two movements of a single harpsichord edition. The manifests identify each original file and document the MIDI grace notes and shifted attacks. [BWV 884 sources](corpus/bwv884/sources.json) · [BWV 886 sources](corpus/bwv886/sources.json) · [BWV 887 sources](corpus/bwv887/sources.json) · [BWV 888 sources](corpus/bwv888/sources.json)

BWV 890, 892, and 893 use verits99's CC0 1.0 MusicXML and MIDI pairs from PDMX v9. BWV 890 preserves the prelude's written-out repeats. BWV 893 uses the original combined harpsichord edition with separate measure and MIDI ranges for the two movements. [BWV 890 sources](corpus/bwv890/sources.json) · [BWV 892 sources](corpus/bwv892/sources.json) · [BWV 893 sources](corpus/bwv893/sources.json)

BWV 889 and 891 use verits99's original CC0 1.0 MusicXML and MIDI. Their manifests document note errata applied during corpus import. The BWV 889 fugue removes the erroneous tie across B2 in measure 23. The BWV 891 fugue moves three notes in measure 51 an eighth note later so the A♭4 tie reaches measure 52. The manifests record the resulting differences from the archived MIDI and link the independent editions. [BWV 889 sources](corpus/bwv889/sources.json) · [BWV 891 sources](corpus/bwv891/sources.json)

BWV 852, 854, 858, 859, 862–864, and 866–869 use Olivier Miquel’s CC0 Open Well-Tempered Clavier edition. PDMX supplies the reference MIDI for these works and the MusicXML for BWV 858 and 868. Artform supplies the MusicXML for BWV 852, 854, 859, 862–864, 866, 867, and 869. [BWV 852 sources](corpus/bwv852/sources.json) · [BWV 854 sources](corpus/bwv854/sources.json) · [BWV 858 sources](corpus/bwv858/sources.json) · [BWV 859 sources](corpus/bwv859/sources.json) · [BWV 862 sources](corpus/bwv862/sources.json) · [BWV 863 sources](corpus/bwv863/sources.json) · [BWV 864 sources](corpus/bwv864/sources.json) · [BWV 866 sources](corpus/bwv866/sources.json) · [BWV 867 sources](corpus/bwv867/sources.json) · [BWV 868 sources](corpus/bwv868/sources.json) · [BWV 869 sources](corpus/bwv869/sources.json) · [OpenWTC edition](https://welltemperedclavier.org/) · [PDMX data release](https://doi.org/10.5281/zenodo.15571083)

The MusicXML, reference MIDI, and generated score data for the BWV 847 and 850 fugues and both BWV 857 movements are distributed under CC BY-SA 4.0. The BWV 847 edition is credited to Urs Metzger / Mutopia Project (Mutopia-2014/03/02-1941). The BWV 850 fugue (Mutopia-2018/10/08-2233) and the BWV 857 prelude (Mutopia-2018/06/04-2226) and fugue (Mutopia-2018/06/04-2225) are credited to Sven Reichard / Mutopia Project. Noctave converted the Mutopia engravings to MusicXML, and js-bach converts the MusicXML into score data. The project code uses GPLv3. [BWV 847 Noctave edition](https://noctavepiano.com/en/free-library/bach-das-wohltemperierte-clavier-i-fuga-ii-bwv-847/) · [BWV 850 Noctave edition](https://noctavepiano.com/en/free-library/bach-das-wohltemperierte-clavier-i-fuga-v-bwv-850/) · [BWV 857 sources](corpus/bwv857/sources.json) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) · [Code license](LICENSE)
