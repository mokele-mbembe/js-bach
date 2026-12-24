# Keyboard Partita No. 5 in G major · BWV 829

All seven movements are Tier 1. Select `bwv829` to start the Preambule. The [manifest](../corpus/bwv829/sources.json) records the movement IDs, ranges, credits and hashes. The two playback groups follow the upper and lower lines, including ties that move between staves.

## Movement boundaries

Both ranges are zero-based and exclude the right endpoint. Score slots count written measure records, including pickups. MIDI ticks count all performed repeats at 480 ticks per quarter. The 120 ticks between I and II belong to neither movement. The Preambule plays once. Each of the two sections in every dance plays twice.

| Movement | Score slots | Reference ticks | Visits | Principal attacks | With ornaments | Original zero-length pairs |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| I. Preambule | [0, 95) | [0, 136800) | 95 | 1,407 | 1,407 | 1 |
| II. Allemande | [95, 125) | [136920, 244440) | 60 | 1,824 | 1,876 | 8 |
| III. Courante | [125, 191) | [244440, 336600) | 132 | 1,124 | 1,134 | 0 |
| IV. Sarabande | [191, 233) | [336600, 451560) | 84 | 968 | 1,024 | 4 |
| V. Tempo di Minuetto | [233, 285) | [451560, 601320) | 104 | 820 | 828 | 156 |
| VI. Passepied | [285, 335) | [601320, 670440) | 100 | 792 | 824 | 8 |
| VII. Gigue | [335, 401) | [670440, 854760) | 132 | 2,354 | 2,486 | 8 |
| **Total** | **401** | | **707** | **9,289** | **9,579** | **185** |

The table counts simultaneous unisons separately. The manifest's `expected.attacks` counts distinct pitch and onset pairs.

## Printed readings

The edition follows [OpenScore #41179629](https://musescore.com/openscore-transcriptions/scores/41179629) with the pitch and tie corrections below. The two prints used for comparison are Bach’s [1731 Leipzig edition of *Clavier-Übung I*, pp. 47–58](https://s9.imslp.org/files/imglnks/usimg/9/91/IMSLP395118-PMLP03276-bach_clavieruebung_I_445478306.pdf#page=50) and Carl Ferdinand Becker’s [Bach-Gesellschaft Ausgabe III, pp. 102–115](https://s9.imslp.org/files/imglnks/usimg/4/47/IMSLP00794-BWV0829.pdf#page=1) (Leipzig, Breitkopf und Härtel, 1853). The Dresden scan of the first edition begins Partita V on PDF page 50. The BGA extract begins on PDF page 1.

[Mutopia #421](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=421) is Carl Bolstad’s public domain transcription of the BGA, typeset with LilyPond 2.8.6. Its [notation](https://www.mutopiaproject.org/ftp/BachJS/BWV829/5-Partita/5-Partita-lys.zip) and [MIDI](https://www.mutopiaproject.org/ftp/BachJS/BWV829/5-Partita/5-Partita-mids.zip) helped locate differences for inspection in the prints. The table uses printed page numbers and OpenScore measure numbers before repeats. In the Allemande, the A4 pickup to the second reprise has its own number, m. 13.

| Movement | 1731 | BGA | Changes to OpenScore | Comparison with Mutopia |
| --- | --- | --- | --- | --- |
| I. Preambule | 47–50 | 102–105 | Carry the earlier sharp to C♯3 in m. 10, both later C♯5s in m. 34 and the second-beat C♯5 in m. 37. Read F♮5 on beat 3 of mm. 16 and 35. | In m. 39 the two stems on B3 give a sixteenth in voice 2 and an eighth in voice 5. The last bass sixteenth in m. 61 is C3. Mutopia gives G2. |
| II. Allemande | 51–52 | 106–107 | None. | Strike F♯4 again at m. 8. End m. 10 with a dotted sixteenth E5 and a thirty-second D5. The printed naturals give C♮5 in the last triplet of m. 22 and both G♮3s on beat 4 of m. 23. |
| III. Courante (*Corrente* in 1731) | 53 | 108–109 | The bass reads D4–B3–E3 in m. 15 and E3–A2–F♯3–A2–G3–A2 in m. 50. The first edition repeats the sharp in the final C♯6–B5 pair of m. 22. | Both prints support the three readings in Mutopia. |
| IV. Sarabande | 54 | 109–110 | On beat 2 the bass has F♮3 in m. 1 and C♮4 in m. 17. The final sixteenth of m. 7 has C5 above F♯4. The lower line ends m. 12 on C♯4, with the sharp repeated in 1731. | The top voice on beat 3 of m. 20 has D♯5. Mutopia gives F♯5. The closing rhythms follow OpenScore as described below. |
| V. Tempo di Minuetto | 55 | 110–111 | In m. 12 the inner voice starts on G4 and resolves to F♯4 above the sustained D4. | Keep C♮5 in m. 15, including the tie into m. 16, and G♮5 in m. 25. The prints give no sharp at either place. |
| VI. Passepied | 56 | 111–112 | Open mm. 4 and 45 with B2 and m. 13 with A3. Read C4 on the last bass sixteenth of mm. 22 and 23 and the penultimate one of m. 37. Carry F♮5 through the tie in mm. 24–25. Tie E4 into m. 2, D3 into m. 14 and A4 into m. 31. | Keep the opening A2 in m. 26 and E4 in m. 39. Mutopia gives B2 and G4. |
| VII. Gigue | 57–58 | 112–115 | Read B4 on the sixth sixteenth of m. 44 and D6 on the fourth of m. 49. The second beat begins with C3 in the bass in m. 62 and C4 in the inner voice in m. 64. Tie D5 across mm. 16–17, C5 within m. 58 and D4 within m. 64. | Keep C♯5 in m. 14, the later A♮3 in m. 16 and the first G♯3 in m. 17. At A4 in m. 22, G3 in m. 35 and D5 in m. 52, one voice enters while another sustains the same pitch. Keep both lines. |

**Sarabande cadences.** Each reprise has a 5/16 pickup. The BGA prints a single dot on the closing quarter notes in mm. 16 and 40. Mutopia adds a second dot at both closes. Playback follows OpenScore, which keeps both dotted quarters and adds a sixteenth rest only in m. 40.

| Comparison file | SHA-256 |
| --- | --- |
| 1731 first edition, SLUB Dresden, IMSLP #395118 | `9a2cce0d75e865b62c26e3d0a69d2b5e921dd937e71169aec103288887597b47` |
| BGA III, IMSLP #00794 | `9c08ff791f999b5282869486f2eea7e1b70e3d57cff813e519cb906e912682d3` |
| Mutopia #421, LilyPond ZIP | `644c5c4cba2f66ff36e8fd000c0123bf5b1d11f1f65b27fe65b675f159d42dcb` |
| Mutopia #421, MIDI ZIP | `2c2d6b1713db205ef6b68da16b0ceac794aa01ebf975f24954469e03dfc1217d` |

## Source and reproduction

OpenScore Transcriptions released #41179629 under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The December 14 intake records the page licence. The MuseScore 3.6.2 project and exported MusicXML also carry the waiver. The original project and the two Studio 4.7.7 exports are kept as `studio-41179629.*`. Exporting the unchanged project in 4.7.8 produced identical MIDI bytes.

1. From the repository root run `node corpus/bwv829/prepare-partita.mjs /tmp/bwv829`. The [recipe](../corpus/bwv829/prepare-partita.mjs) checks its input hashes. It generates the corrected project, a copy for MIDI verification and the playback MusicXML from the archived Studio export.
2. To repeat the Studio step, use 4.7.8 (f40e076) with a fresh profile and default repeats. Export `partita.mscz` as `partita-studio.mxl` and `partita-studio.mid`. Export `routed.mscz` as `partita.reference.mid`. Compare the MIDI bytes directly. Compare the MusicXML inside the ZIP allowing for its encoding date.
3. Run `npm run build` and `node --test dist/test/bwv829*.test.js`. The [source tests](../test/bwv829.test.ts) rebuild the three derived archives byte for byte, check all edits and repeat paths, then compare ornamented playback with the reference. The [interval tests](../test/bwv829-intervals.test.ts) reconstruct each track from score events and verify every attack and release.

## Independent releases

The print corrections affect 26 of 5,546 noteheads. They preserve the written timing and voice assignments. Restoring six ties eliminates twelve repeated attacks across the two reprises, reducing the original 9,591 to 9,579.

The MIDI project duplicates the two-staff harpsichord and enables each note on exactly one copy. Both copies retain the original beams, ties and dynamics. The second channel takes voice 5 in I m. 39 and II, voice 6 in IV, voice 1 in V, voices 2 and 6 in VI and voices 1 and 6 in VII. III needs no separation. At tick 54,720 in I, the two B3s now sound for 119 and 239 ticks. The 132 short articulations in I retain Studio's gate lengths.

Routing preserves every corrected attack, including velocity. It moves 191 releases. These comprise the 185 zero-length pairs and two visits each to D4 in II m. 12, G4 in VI m. 8 and A4 in VII m. 22. All four physical tracks pair cleanly. Every one of the 9,579 intervals matches the independent projection, including the arpeggio and ornament timing.

## Playback

The player reads the single grand staff in `partita.mxl`. The preparation step restores the work title, makes the forward repeat at the Allemande pickup explicit and records grace durations and measured ornament subdivisions. The sign on the G5–B5 chord in V m. 4 applies to both notes. In II m. 28 the first note of the four-note figure is already a grace. In IV m. 22 both grace notes sound together and resolve to their respective principals.

Default playback uses written principals. With ornaments enabled all 9,579 pitches match. Onsets agree to within one tick except for the two visits to II m. 21, where Studio delays the arpeggiated E5 by 24 ticks (about 55 ms). The player strikes the chord together. It uses written note durations and does not reproduce Studio's articulation gates or accent velocities.
