# Keyboard Partita No. 1 in B-flat major · BWV 825

The [manifest](../corpus/bwv825/sources.json) lists six Tier 1 movements in Keyboard Partitas. Select `bwv825` for the Praeludium and `bwv825/menuet` for the combined Menuets. Upper and Lower follow the two groups of written voices across staff changes.

## Movement boundaries

Score slots and MIDI ticks are zero-based, with exclusive end points. The MIDI uses 480 ticks per quarter. Each column of attacks counts independent unisons. The manifest counts distinct pitch and onset pairs in `expected.attacks`.

| Movement | Score slots | Reference ticks | Visits | Principals | With ornaments | Original zero-length pairs |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| I. Praeludium | [0, 21) | [0, 40800) | 21 | 622 | 666 | 0 |
| II. Allemande | [21, 61) | [40800, 186720) | 80 | 1,718 | 1,762 | 2 |
| III. Courante | [61, 123) | [186720, 359520) | 124 | 1,666 | 1,732 | 0 |
| IV. Sarabande | [123, 151) | [359520, 440160) | 56 | 1,026 | 1,368 | 13 |
| V. Menuet I & II | [151, 207) | [440160, 650400) | 146 | 1,287 | 1,291 | 20 |
| VI. Gigue | [207, 255) | [650400, 834720) | 96 | 1,132 | 1,140 | 0 |
| **Total** | **255** | | **523** | **7,451** | **7,959** | **35** |

## Printed readings

The playback edition starts from [OpenScore #6288912](https://musescore.com/openscore-transcriptions/scores/6288912). The two principal witnesses are Bach’s [1731 Leipzig print of *Clavier-Übung I*, pp. 1–10](https://s9.imslp.org/files/imglnks/usimg/9/91/IMSLP395118-PMLP03276-bach_clavieruebung_I_445478306.pdf#page=4) and Carl Ferdinand Becker’s [Bach-Gesellschaft Ausgabe III, pp. 46–55](https://s9.imslp.org/files/imglnks/usimg/b/bf/IMSLP00789-BWV0825.pdf#page=1) (Leipzig, Breitkopf und Härtel, 1853). These page ranges begin at PDF pages 4 and 1 respectively. The table uses OpenScore measure numbers before repeats, including numbered pickups.

Carl Bolstad’s public domain [Mutopia #474](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=474) transcribes the BGA. Its [LilyPond files](https://www.mutopiaproject.org/ftp/BachJS/BWV825/1-Partita/1-Partita-lys.zip) and [MIDI](https://www.mutopiaproject.org/ftp/BachJS/BWV825/1-Partita/1-Partita-mids.zip) helped locate disagreements for visual review. In the Gigue the comparison expands the repeated accompaniment indicated by *simile*. The [Peters edition, plate 9792](https://s9.imslp.org/files/imglnks/usimg/b/bb/IMSLP18992-PMLP03276-Bach_-_Partitas_Peters_-_Partita_1.pdf#page=1) provides an additional check on accidentals and ties.

| Movement | 1731 | BGA | Corrections and decisions |
| --- | --- | --- | --- |
| I. Praeludium | 1–2 | 46–47 | Tie F4 across mm. 3–4 and the two D4 eighths in m. 20. Remove the extra G3 half note in m. 8. Keep the dotted C5 and sixteenth B♭4 at the end of that bar. In m. 10 the first C3 is sharp. The later C3 on beat 4 has an explicit natural in Peters p. 4, also the reading in Mutopia. Use C♮3 there. Keep the printed E♭3 in m. 18. The last six notes form a whole-note chord under a fermata. |
| II. Allemande | 3–4 | 48–49 | In m. 15 read E♮4 below E♮5 at the end of beat 3. The 1731 print repeats the natural. End m. 25 on F4 and begin beat 2 of m. 36 on E♭5. Retain the later E♭4 in m. 6, E♮5 in m. 8, the second F4 as F♮4 in m. 23 and F4 at the end of beat 1 in m. 37. |
| III. Courante (*Corrente* in 1731) | 5–6 | 50–51 | Keep B♮2 at the end of m. 13, E♮2 at the start of m. 23, F4–C4–F4 on beat 2 of m. 25, G5 in the final triplet of m. 35, A♭4 at the end of m. 38, E♮4 in m. 44 and D4 in the bass on beat 2 of m. 50. The F4 pickup marked X1 starts the second reprise. Restore its closing repeat. |
| IV. Sarabande | 7 | 52–53 | In m. 4 tie the D4 eighth on beat 2 to the following thirty-second. The preceding sixteenth remains separate. In m. 12 add A3 and C4 below F4 on beat 2 for a half note. In m. 14 read A4–C5 below F5 on beat 2. Tie E♭5 across beats 2 and 3 in m. 15. The short groups in mm. 7, 11 and 24 follow the printed dotted notes. In m. 24 G3–F3–E♭3 share the last sixteenth of beat 2. Restore the final repeat. |
| V. Menuet I and II | 8 | 53–54 | Follow the BGA’s two pairs of numbered endings in I and the two eight-bar reprises in II. Preserve the independent lines at shared pitches in II, including the E♭4s in mm. 2 and 6. |
| VI. Gigue | 9–10 | 54–55 | In m. 19 the upper note of the accompaniment changes from D5 to C5 halfway through the bar. Keep A5 at the end of beat 3 in m. 26 and E♮4 in all four groups of m. 40. Restore the repeat at m. 48. |

### Menuet return

Neither the 1731 print nor Becker adds a written *da capo* after Menuet II. The chosen I–II–I performance follows [Jung Won Kim’s discussion of BWV 825, p. 10](https://krex.k-state.edu/bitstreams/cc4d1ad6-a3df-4665-ae77-347426bc1ed4/download#page=18), citing Paul Badura-Skoda’s *Interpreting Bach at the Keyboard*, p. 483. This is an editorial performance choice. The two Menuets occupy one catalogue entry.

| Pass | Written measures in order | Visits |
| --- | --- | ---: |
| Menuet I | 1–16, 1–15 then 17, 18–39, 18–38 then 40 | 76 |
| Menuet II | 1–8 twice, 9–16 twice | 32 |
| Return to Menuet I | 1–15 then 17, 18–38 then 40, taking only the second endings | 38 |
| **Total** | | **146** |

| Comparison file | SHA-256 |
| --- | --- |
| 1731 print, SLUB Dresden, IMSLP #395118 | `9a2cce0d75e865b62c26e3d0a69d2b5e921dd937e71169aec103288887597b47` |
| BGA III, IMSLP #00789 | `25b919187661bee98a3479f448b9847abefe577dd91f1ed45b54323d3d10380a` |
| Peters, IMSLP #18992 | `949fa802b0b2c12034b26c2e6686ede35c75040445f12d78f7beb1c8e00bd73d` |
| Mutopia #474, LilyPond ZIP | `336864471379e1f114d7262871a49e67eb9125c109de95cc9a7db86135e70928` |
| Mutopia #474, MIDI ZIP | `b393de10d417e323e8e2028546dd9ecaa2145597137b81469a04501540a11f8c` |

## Source and reproduction

OpenScore Transcriptions released #6288912 under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The December 14 intake records the page licence. The original MuseScore 3.5.0 project and MusicXML carry the same waiver. The three `studio-6288912.*` files preserve the project and unmodified Studio 4.7.7 exports. A control export from 4.7.8 gave identical MIDI bytes.

1. From the repository root run `node corpus/bwv825/prepare-partita.mjs /tmp/bwv825`. The [recipe](../corpus/bwv825/prepare-partita.mjs) generates both projects from the locked original and the playback MusicXML from the locked two-staff export.
2. To reproduce the Studio exports, use Studio 4.7.8 (f40e076), a fresh profile and default repeats. Export `partita.mscz` to `partita-studio.mxl` and `partita-studio.mid`, then `routed.mscz` to `partita.reference.mid`. Compare MIDI directly and the enclosed MusicXML allowing for the encoding date.
3. Run `npm run build` and `node --test dist/test/bwv825*.test.js`. The [edition tests](../test/bwv825.test.ts) rebuild the three derived archives, check every changed note, compare control and routed MIDI and verify the playback path. The [interval tests](../test/bwv825-intervals.test.ts) independently reconstruct all 7,959 attacks and releases by physical track and check for same-channel collisions.

## Separation and timing

The original MIDI ends the last Praeludium chord at tick 40,515, after the Allemande at 40,440. Studio's section pauses can also appear inside a repeated section. The corrected project disables these pauses. The MIDI-only project inserts one quarter rest after the 40,320 written ticks. The six notes at the end retain their individual onset delays of 0, 19, 38, 57, 57 and 76 ticks. Each lasts 1,919 ticks, with the last release at 40,395 and the Allemande pickup at 40,800.

The control has 7,621 attacks after the score corrections. Restoring the Sarabande repeat brings the original 35 zero-length pairs to 38. Two harpsichord channels separate the colliding pitches while preserving every note's attack and velocity. The second channel takes voice 2 in I and II, 5 in III, 1 and 6 in IV, 5 in Menuet I and 2, 6 and 7 in Menuet II. VI uses the first channel alone. Routing and spacing correct 47 releases, including nine early releases in I mm. 7, 18 and 21, II m. 23 and III mm. 52–53.

Studio omitted the return in whole-score jump trials. The reference project writes out the 38 returning bars from their original voices, excluding the first endings. Studio renders the additional 338 attacks directly. The player reads 56 written Menuet bars and navigates them with a local segno, a return on the second pass of II and a Fine at the close of I. At the source tempo of 160 quarters per minute, II starts at 85.5 seconds, I returns at 121.5 seconds and the pair ends at 164.25 seconds.

## Playback interpretation

The single grand staff in `partita.mxl` retains the written pickups, tempo changes, repeats and alternate endings. The preparation step omits 13 red proofreading comments, preserves the musical directions and specifies the grace and mordent timing. The Sarabande's long figure in mm. 21–23 spans 3,000 ticks across two ties and sounds 100 times on each visit. In Menuet II m. 8 the single D5 grace delays both A4 and C5.

With ornaments enabled, the player reproduces all 7,959 pitches. Apart from the last Praeludium chord, the onsets agree within two ticks of Studio's per-mille rounding. The player strikes that chord together and sustains all six notes to the written end. It follows the written ritardando and leaves Studio's additional fermata stretch and manually staggered attacks in the reference.
