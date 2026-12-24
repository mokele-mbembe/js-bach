# Keyboard Partita No. 2 in C minor · BWV 826

The [manifest](../corpus/bwv826/sources.json) lists six Tier 1 movements in Keyboard Partitas. Select `bwv826` to start with Sinfonia. The Upper and Lower mixer groups follow the written voices through staff crossings.

## Movement boundaries

The score uses 48 ticks per quarter and the reference MIDI uses 480. Ranges start at zero and exclude their right endpoints. Counts include independent voices sounding the same pitch together. The manifest counts distinct pitch and onset pairs in `expected.attacks`.

| Movement | Score slots | Reference ticks | Visits | Principals | With ornaments | Original zero-length pairs |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| I. Sinfonia | [0, 91) | [0, 144960) | 91 | 1,933 | 1,958 | 2 |
| II. Allemande | [91, 125) | [144960, 268080) | 68 | 1,694 | 1,716 | 4 |
| III. Courante | [125, 151) | [268080, 406320) | 52 | 1,046 | 1,108 | 7 |
| IV. Sarabande | [151, 175) | [406320, 475440) | 48 | 852 | 856 | 12 |
| V. Rondeau | [175, 287) | [475440, 556080) | 112 | 781 | 784 | 0 |
| VI. Capriccio | [287, 383) | [556080, 740400) | 192 | 2,378 | 2,384 | 2 |
| **Total** | **383** | | **563** | **8,684** | **8,806** | **27** |

## Printed readings

The edition starts from [OpenScore #41175867](https://musescore.com/openscore-transcriptions/scores/41175867). The table gives printed page numbers for Bach’s [1731 Leipzig print of *Clavier-Übung I*](https://s9.imslp.org/files/imglnks/usimg/9/91/IMSLP395118-PMLP03276-bach_clavieruebung_I_445478306.pdf#page=14) and Carl Ferdinand Becker’s [Bach-Gesellschaft Ausgabe III](https://s9.imslp.org/files/imglnks/usimg/6/6d/IMSLP00790-BWV0826.pdf#page=1) (Leipzig, Breitkopf und Härtel, 1853). Partita II begins on PDF pages 14 and 1 respectively. Measure numbers follow the written OpenScore bars before repeats. The two pickups in each of II and III are numbered `0` and `X1`.

| Movement | 1731 | BGA | Corrections and decisions |
| --- | --- | --- | --- |
| I. Sinfonia | 11–14 | 56–59 | Play all 91 bars once. Both prints close with a double bar. Restore the separate E♮5 quarter above the D♭5 sixteenth on beat 4 of m. 3. The last bass note of m. 5 is E♭3. Tie the C4 eighth to the next sixteenth in the left hand in m. 62. Both bass Ds in m. 75 are D♭3. |
| II. Allemande | 15–16 | 60–61 | Start the first repeat at the A♭5 pickup and the second at the E♭5 pickup. The last bass eighth in m. 4 is B♮3. At m. 16 fit the closing G4 and G2 to the five remaining sixteenths by tying a quarter to a sixteenth. Keep the longer dotted quarters at the close of m. 32 as printed in the BGA. |
| III. Courante | 17–18 | 62 | Carry the single G4 across mm. 4–5 with the BGA tie. Remove the duplicate attack on the upper staff. At the end of m. 7 the natural on A3 still applies to the second A3. Begin m. 10 on D3 in the bass. In m. 14 the left hand descends G4–F4–E♭4–D4. Restore the closing repeat at m. 24 back to the D5 pickup. |
| IV. Sarabande | 18 | 63 | Repeat mm. 1–8 and 9–24 separately. In each of mm. 9–12 tie the bass eighth on the second half of beat 2 to the first sixteenth on beat 3. The four pitches are E♭3, D3, C4 and B♭2. |
| V. Rondeau | 19–20 | 64–65 | Keep F5 as the third sixteenth of m. 56 and the D5 grace before C5 in m. 85. The refrain returns in full in the written music. The 1731 print ends with a plain double bar, while the BGA and OpenScore add repeat dots. Follow the 1731 ending and play the 112 bars once. |
| VI. Capriccio | 21–22 | 66–69 | Keep the inner A♮4 on the last eighth of m. 10 and the ornament on A♭2 in m. 47. Retain OpenScore’s dot on the first C6 in m. 81, matching the figure in m. 82. Repeat mm. 1–48 and 49–96 separately. |

The [Peters edition, plate 9792](https://s9.imslp.org/files/imglnks/usimg/6/68/IMSLP18993-PMLP03276-Bach_-_Partitas_Peters_-_Partita_2.pdf#page=1) makes two details in the Sinfonia particularly clear. The E♮5 in m. 3 has its own upward stem on p. 18. The flat before the first bass D in m. 75 is clear on [p. 23](https://s9.imslp.org/files/imglnks/usimg/6/68/IMSLP18993-PMLP03276-Bach_-_Partitas_Peters_-_Partita_2.pdf#page=6) and in the 1731 print on p. 14.

Carl Bolstad’s public domain [Mutopia #602](https://www.mutopiaproject.org/ftp/BachJS/BWV826/2-Partita/) covers the Sinfonia and Allemande. Its LilyPond and MIDI files and the six [Bach Central MIDI files](https://www.bachcentral.com/midiindexcomplete.html) helped locate passages to check against the prints. Comparisons aligned the written sections by pitch and onset, allowing for repeats, ornament realizations and changes of time scale. All comparison material stays outside the corpus.

| Comparison file | SHA-256 |
| --- | --- |
| 1731 print, SLUB Dresden, IMSLP #395118 | `9a2cce0d75e865b62c26e3d0a69d2b5e921dd937e71169aec103288887597b47` |
| BGA III, IMSLP #00790 | `a3e1269c2bddf2c50a70b959df8bd326c8e5ac0bc6ffad226a79fc67bfc9a55b` |
| Peters, IMSLP #18993 | `762138ccb4ae1618c4e153e0881f74d33e0a690f2707619a8d7d663a91305bf7` |
| Mutopia #602, [LilyPond ZIP](https://www.mutopiaproject.org/ftp/BachJS/BWV826/2-Partita/2-Partita-lys.zip) | `17b45df84a7459f425f624b2030a713740ecb3dc98246904ff1e4848020fc30d` |
| Mutopia #602, [MIDI ZIP](https://www.mutopiaproject.org/ftp/BachJS/BWV826/2-Partita/2-Partita-mids.zip) | `d33332a332fe16a860f368741e30c42b7d64108f2af11bed44d69a717f395c1b` |
| Bach Central, [sin2.mid](https://www.bachcentral.com/partitas/sin2.mid) | `589cf7077d4464de9bdc0b4b80cdfe1e2da22626d89b77d6dca9610e975e5693` |
| Bach Central, [all2.mid](https://www.bachcentral.com/partitas/all2.mid) | `b6d2e51f8c0e4ec9025a63a245351512669a091123d70c7a64afd26ad6b736de` |
| Bach Central, [cou2.mid](https://www.bachcentral.com/partitas/cou2.mid) | `09a498ee73685127c339b6e67b463ef7620f11377eeb917047bc6fa5781b6b9e` |
| Bach Central, [sar2.mid](https://www.bachcentral.com/partitas/sar2.mid) | `dc540fb8539640caec203d4e37e73e7b6c26c4d67eb93a74fe85d191de99e998` |
| Bach Central, [ron2.mid](https://www.bachcentral.com/partitas/ron2.mid) | `b10ae2b6a4c71f4f4ba9ee5cfd0cf60d864eebc9f244171246e07fe0c221b9d6` |
| Bach Central, [cap2.mid](https://www.bachcentral.com/partitas/cap2.mid) | `61ffb0f061f41d381fefd8e2c5dc8c65cd7a07789c0a787f3a28902068a6428c` |

## Source and reproduction

The 2026-12-14 intake recorded CC0 1.0 for OpenScore Transcriptions #41175867. The project and MusicXML carry the waiver. The three `studio-41175867.*` files preserve the original MuseScore 3.6.2 project and both Studio 4.7.7 exports. A Studio 4.7.8 control export of that project produced byte-identical MIDI. The manifest locks the recipe and all score and reference files by SHA-256.

1. Run `node corpus/bwv826/prepare-partita.mjs /tmp/bwv826` from the repository root. The [recipe](../corpus/bwv826/prepare-partita.mjs) rebuilds the two projects from the original and the playback MusicXML from the archived two-staff export. It omits six red proofreading comments from both derived projects and sets the section pauses to zero.
2. To reproduce the Studio exports, use Studio 4.7.8 (f40e076) with a fresh profile and default repeats. Export `partita.mscz` to `partita-studio.mxl` and `partita-studio.mid`. Export `routed.mscz` to `partita.reference.mid`. Compare the MIDI files byte for byte and the enclosed MusicXML allowing for the encoding date.
3. Run `npm run build` and `node --test dist/test/bwv826*.test.js`. The [edition tests](../test/bwv826.test.ts) check the three rebuilt archives, the changes to the 5,967 original noteheads, the repeat paths and both playback modes. The [interval tests](../test/bwv826-intervals.test.ts) independently project the four physical tracks from the written edition and check every onset, pitch and release.

## Repeats and independent releases

The original Allemande lacks an opening repeat. A whole-score reader can therefore take its first backward repeat to the start of the Sinfonia. Explicit starts at slots 91, 125, 151 and 287 anchor each binary dance. Both the whole score and the individual movement slices give the same 563 visits. The two reprises of II contain 17 slots each, including the pickups. Those of III have 13 slots each, IV has 8 and 16, and VI has 48 and 48.

The original MIDI has 9,307 attacks with 27 zero-length pairs. Correcting the score and the repeat paths gives 8,806 attacks. The second pass through the end of the Courante adds three more zero-length pairs. The two-staff control also has 15 early releases with positive durations, three in I, six in III and six in VI.

The MIDI-only project duplicates the grand staff and sounds each note on exactly one of two harpsichord channels. The second channel takes voices 2 and 6 in I–III, except for III mm. 13–14 where it takes 1 and 2 to separate the overlapping F4s and G4s. It takes voice 2 in IV, none in V and 1 and 6 in VI. This restores all 45 releases while preserving every attack time, pitch and velocity from the corrected control. The player uses a single grand staff and keeps the independent gates, including the simultaneous short and long notes in IV mm. 1–3.

## Playback interpretation

The Sinfonia begins at 66 quarters per minute and changes to 92 at m. 8. The meter changes to 3/4 at m. 30. The next three dances inherit 92. The Rondeau sets 120, which carries into the Capriccio. The player follows the written tempi. Studio also stretches two fermatas in the Sinfonia at reference ticks 51,840 and 143,520.

With ornaments enabled, the Sinfonia trill in m. 5 alternates F3 and G3 for 16 attacks across both tied quarters. The upper mordents in III mm. 11 and 23 start on the tied continuation. The preceding pitch sustains until its reattack under the first upper neighbour. The D5 grace in V m. 85 takes a sixteenth from the following C5.

The player reproduces all 8,806 pitches. In II m. 32 Studio delays the top three notes of the chord by 24, 48 and 72 ticks. In III m. 7 it delays them by 48, 96 and 144 ticks. The player strikes each written chord together on both visits. The other 8,794 onsets match within 1.1 ticks on the written tempo grid, allowing for Studio's rounding to thousandths of a note.
