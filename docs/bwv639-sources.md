# BWV 639 source audit

The MusicXML and reference MIDI are the paired PDMX v9 exports of MuseScore entry 6304139. The PDMX index assigns `cc-zero` with the CC0 1.0 URL and reports `license_conflict=False`. The archived MuseScore metadata confirms that license and credits `leonkopecny11` (account 30732005). The score does not identify a printed edition. [PDMX v9](https://doi.org/10.5281/zenodo.15571083) · [MuseScore entry](https://musescore.com/user/30732005/scores/6304139) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

Both upstream files are kept byte for byte with their archive paths and SHA-256 hashes in the [source manifest](../corpus/bwv639/sources.json). The PDMX metadata member `metadata/4/6304139.json` has SHA-256 `236c53cc94ab98842d5ae4b2f3008888c6bb8ab2a847b046288790c69ced5c10`.

The source identifies one Pipe Organ part and calls for two manuals and pedal. Its three staves use original voice IDs `1`, `5` and `9`. The manifest identifies the functions of the staves independently of the imported voice IDs. The first volta occupies written m. 5 and returns to the pickup in m. 1. The second occupies m. 6. The 16 written bars produce 20 visits, in order `1–5, 1–4, 6–16`.

Run `npm run audit:sources -- corpus/bwv639/sources.json` to reproduce the raw attack comparison. The reference uses 480 ticks per quarter and ends at tick 34,560. The Tier 1 corpus test verifies the documented differences and attack multiplicities for all three tracks.

| Staff | Score voice | Score attacks | MIDI attacks | MIDI realizations |
| --- | --- | ---: | ---: | --- |
| Manual 1 | `1` | 97 | 151 | 52 additional ornament attacks and 2 on-beat graces |
| Manual 2 | `5` | 287 | 287 | Exact |
| Pedal | `9` | 143 | 143 | Exact |
| Total | | 527 | 581 | 525 exact onsets and 2 shifted principal notes |

Each visit to written m. 3 has 23 additional attacks from its trill. The inverted mordents in written mm. 5, 6 and 7 each add two. The reference plays the written D♭5 grace on the beat at each visit to written m. 4 (MIDI ticks 4,800 and 12,480), then plays the principal C5 a half beat later (5,040 and 12,720). These differences are checked against the source marks and the two anchored onset shifts. There are no unexplained differences, multiplicity mismatches or redundant MIDI releases. The player preserves the written ornament marks and uses the standard synthesized playback durations.
