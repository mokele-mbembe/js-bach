# Written Score IR

Score IR represents the written notation of each corpus movement. Integer ticks locate events before repeat expansion. The original MusicXML and source manifests record each edition. The frozen Compact Score IR Schema v1 defines how to encode the written score in a versioned, deterministic binary payload. [Schema v1 specification](compact-score-ir.md)

| MusicXML notation | Written Score IR |
| --- | --- |
| Key, time, and clef declarations | `measure.attributeChanges` orders changes by `offsetTicks` and preserves source order at the same offset. It keeps staff count, scoped traditional keys, paired beat groups and denominators, and clef sign, line, octave, and explicit additional-clef status. A slice inherits the declarations still in effect after accounting for its own tick-zero declarations. Additional clefs leave the active primary clef intact. |
| Implicit measure and chord membership | `measure.implicit` preserves the implicit measure flag. `event.chord` identifies an explicit chord member that shares the previous note's onset. |
| Note or rest value | `event.noteValue` preserves the written note type and dots. |
| Note or rest `time-modification` | `event.timeModification` stores the ratio and normal note information where present. The source's `<duration>` determines elapsed ticks. |
| Fermata | Note and rest fermatas are retained in `notations`. Barline fermatas are retained in `measure.barlineFermatas` with their location and tick offset. |
| Ornament marks | `NotationMark.source: "ornaments"` identifies entries within `<ornaments>`. Direct marks omit `source`, keeping note-level accidentals distinct from ornament-relative accidentals. |
| Parts and instruments | Ordered part declarations and event scope keep simultaneous lines separate. Staff-scoped transposition changes keep written pitch distinct from sounding pitch. |
| Lyrics and continuo | Each `lyrics` entry holds the ordered elements of a strophe. `figuredBass` entries have part, timed event, and written tick anchors. Free-meter text and cross-bar grace links retain their original scopes. |
| Form and staff roles | `endings`, `navigation`, and conditional repeats define played measure visits. `staffRoles` identifies organ manuals and pedal separately from the part and numbered score voices. |

The written IR records pitches, voices, rests, ties, repeats, grace notes, and ornament marks. Optional score-context changes belong on the written measure timeline. Event-level notation belongs on the particular note or rest. `Performance` uses strict tie joining and repeat expansion. It reads the note durations directly and leaves the written fermata shape and tuplet ratio for score consumers. [MusicXML notation guide](https://www.w3.org/2021/06/musicxml40/tutorial/notation-basics/) · [Time modification](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/time-modification/)

## Inspect the source inventory

The inventory walks the XML in each distinct checked-in `.mxl` archive independently of the score reader. It reports occurrences by element or attribute path, with a sample location. A specific read marks an occurrence `retained`, including equivalent normalization such as conversion to score ticks. Layout fields are `layout-drop`, known fields outside this score model are `deferred`, and unexpected fields are `unreviewed`. A path can have both retained and unread occurrences when the reader handles only some forms. Run `npm test` to check coverage against the checked-in sources.

## Verify the WTC baseline

```sh
npm test
npm run baseline:semantic
npm run check:corpus
npm run build:corpus
```

The baseline command checks the written Score IR and legacy `Performance` hashes for each movement against [the checked-in snapshot](../corpus/wtc-semantic-baseline.json). It writes `dist/semantic-baseline.json` with raw, gzip level 9, and Brotli quality 11 text-mode sizes for compact Score IR JSON with sorted object keys. It also reports the archived `0.3.0` playback file sizes, which total 3,004,023 raw bytes across 96 movements. Use the recorded toolchain to compare compressed sizes consistently. Run `npm run baseline:semantic -- --check-playback` after `npm run build:analysis` to compare all 96 legacy playback files with the release snapshot by SHA-256.

For an intentional Score IR change, inspect the affected fields and run `npm run baseline:semantic -- --accept-score-ir`. This updates the written Score IR hashes while still checking the archived performance hashes. The corpus build checks both lossless encodings and playback decoding. Playback packaging uses the legacy score projection for its compression and analysis metadata. Run `npm run pack:preview:built` and `npm run report:preview` after the corpus build for installed-package playback and cold-first-play checks.
