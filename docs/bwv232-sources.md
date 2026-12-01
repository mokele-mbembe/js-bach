# BWV 232 Kyrie eleison II source and verification

This preview adds movement 03 of the Mass in B minor. The catalogue lists the imported movement. The other movements await admission.

## Source and rights

- The authoritative build input is the unchanged OpenScore Orchestra file [Bach_BWV.232_03.mxl](../corpus/bwv232/Bach_BWV.232_03.mxl), SHA-256 `6d2e774cc2e76cf486e846a8e0343ade088c01c4a7be1bc9dfb2e45b49dd5297`. It is pinned to upstream commit `9309b15c44b8e1e8c5ebce5b88173a16f72dd243`. The MusicXML identifies MuseScore score 5073154 as its upstream. [Pinned file](https://github.com/MarkGotham/Hauptstimme/blob/9309b15c44b8e1e8c5ebce5b88173a16f72dd243/data/Bach%2C_Johann_Sebastian/B_Minor_Mass%2C_BWV.232/03/Bach_BWV.232_03.mxl)
- The score contains **48 embedded Hauptstimme theme labels** (`a`, `b`, and `c`). The original file and project both identify the notation as CC0 1.0 and annotations as CC BY-SA. The upstream notice does not specify a ShareAlike version. The source archive retains the unmodified file and its notice. The compact adaptation uses CC BY-SA 4.0 with source and change attribution. It retains the music and written lyrics and figures, and leaves the analysis labels in the original source. [Upstream rights](https://github.com/MarkGotham/Hauptstimme/blob/9309b15c44b8e1e8c5ebce5b88173a16f72dd243/README.md#licence) · [Theme annotation table](https://github.com/MarkGotham/Hauptstimme/blob/9309b15c44b8e1e8c5ebce5b88173a16f72dd243/data/Bach%2C_Johann_Sebastian/B_Minor_Mass%2C_BWV.232/03/Bach_BWV.232_03_annotations.csv) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- Credit goes to OpenScore Orchestra and Hauptstimme contributors Mark Gotham, Matthew Blessing, Sophie Thomason, Andreas Feilen, James L. S. Hui and Peter Jonas. The compact leaf and packaged score notice carry the source link and attribution. [Upstream release credits](https://zenodo.org/records/15425749)

## Verification

**Tier 3, playable preview.** The admission tests compare the imported and decoded score with every lyric and figured-bass node of the locked MXL. The remaining verification is a human bar-by-bar comparison with the 1856 Bach-Gesellschaft print or a note-attack and multiplicity comparison against independent MIDI of the same edition. OpenScore's file does not identify that print as its exact transcription source. The Tier 3 preview is excluded from strict completion counts. [Source manifest](../corpus/bwv232/sources.json) · [Public-domain comparator](https://imslp.org/wiki/Mass_in_B_minor,_BWV_232_(Bach,_Johann_Sebastian))

The score has 59 aligned measures, 13 parts, 603 lyric nodes (Greek in Latin transliteration), 284 figured-bass nodes and 13 fermatas. The two oboes d’amore (P3 and P4) each have a written transposition of −3 chromatic semitones and −2 diatonic steps. The original notation gives their first sounding pitches as MIDI 73 and 66 after projection. The score compiles to 3,055 performed notes across 13 mixer buses.

Lyrics retain source element order and attach to the written event. Each figured-bass row attaches to a regular note and records its own onset and optional duration. Serial figures on a held bass note can change at successive offsets. The synth plays the written bass and pitched parts. The remaining preservation fixtures exercise German lyrics, grace chord groups, free meter and concurrent fermatas. Grace events do not consume score ticks. Free meter and fermatas leave the default compiled performance at the written durations.

## Compact asset measurements

Each row re-encodes the same imported score with only the indicated fields present. Sizes cover the binary IR before Base64 and ESM wrapping. The measurements use gzip level 9 and Brotli quality 11 in generic mode.

| Written fields | Raw bytes | gzip-9 bytes | Brotli-11 bytes |
| --- | ---: | ---: | ---: |
| Full score | 58,669 | 12,514 | 9,889 |
| Lyrics only | 54,409 | 11,050 | 8,631 |
| Figured bass only | 51,335 | 11,536 | 9,077 |
| Neither | 46,776 | 10,133 | 7,817 |

Both fields together account for 11,893 B of the raw binary and 2,072 B of the Brotli result by subtraction. Standalone contributions are not additive after compression, since both fields share the score dictionary and compression window. The 103 movement modules from the PR #45 baseline retain their exact bytes.
