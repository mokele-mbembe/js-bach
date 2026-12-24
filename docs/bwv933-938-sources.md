# Six Little Preludes · BWV 933–938

All six works have a playable `prelude` movement, a Tier 1 reference and two mixer channels.

| Work | OpenScore project | Print | Written sections | Principal notes | Studio MIDI |
| --- | --- | --- | --- | ---: | ---: |
| [No. 1 in C major](../corpus/bwv933/sources.json) | [#4794827](https://musescore.com/openscore-transcriptions/scores/4794827) | [p. 128](https://s9.imslp.org/files/imglnks/usimg/7/7f/IMSLP03296-Bach_-_BGA_-_BWV_933-938.pdf#page=1) | 1–8, 9–16 | 720 | 776 |
| [No. 2 in C minor](../corpus/bwv934/sources.json) | [#5737547](https://musescore.com/openscore-transcriptions/scores/5737547) | [pp. 128–129](https://s9.imslp.org/files/imglnks/usimg/7/7f/IMSLP03296-Bach_-_BGA_-_BWV_933-938.pdf#page=1) | 1–20, 21–40 | 696 | 704 |
| [No. 3 in D minor](../corpus/bwv935/sources.json) | [#5737548](https://musescore.com/openscore-transcriptions/scores/5737548) | [p. 130](https://s9.imslp.org/files/imglnks/usimg/7/7f/IMSLP03296-Bach_-_BGA_-_BWV_933-938.pdf#page=3) | 1–24, 25–48 | 854 | 886 |
| [No. 4 in D major](../corpus/bwv936/sources.json) | [#5737550](https://musescore.com/openscore-transcriptions/scores/5737550) | [p. 131](https://s9.imslp.org/files/imglnks/usimg/7/7f/IMSLP03296-Bach_-_BGA_-_BWV_933-938.pdf#page=4) | 1–20, 21–48 | 948 | 948 |
| [No. 5 in E major](../corpus/bwv937/sources.json) | [#5737552](https://musescore.com/openscore-transcriptions/scores/5737552) | [p. 132](https://s9.imslp.org/files/imglnks/usimg/7/7f/IMSLP03296-Bach_-_BGA_-_BWV_933-938.pdf#page=5) | 1–10, 11–20 | 948 | 958 |
| [No. 6 in E minor](../corpus/bwv938/sources.json) | [#5737553](https://musescore.com/openscore-transcriptions/scores/5737553) | [p. 133](https://s9.imslp.org/files/imglnks/usimg/7/7f/IMSLP03296-Bach_-_BGA_-_BWV_933-938.pdf#page=6) | 1–21, 22–50 with endings | 838 | 890 |

## Source and replication

All six original MuseScore 3.2.3 projects credit OpenScore (CC0). Their embedded source links point to user 16916841 and the same score IDs as the OpenScore Transcriptions listings. The listings recorded CC0 1.0 on December 14, 2026 for BWV 936 and 937 and December 15 for the other four works. The independent reading is Ernst Naumann’s 1890 edition, [Bach-Gesellschaft Ausgabe XXXVI, pp. 128–133, IMSLP #03296](https://imslp.org/wiki/6_Kleine_Pr%C3%A4ludien,_BWV_933-938_(Bach,_Johann_Sebastian)). The six-page scan has SHA-256 `3bd472518cb3aa3498ecb584bb4b8cf199acf7424a9022198efb13b12de517b4`. The print serves only for comparison.

All six scores use one harpsichord part on two staves. **Upper** and **Lower** follow the written voices across staff changes. Each can carry more than one voice. The [4A](../test/bwv935-936.test.ts), [4B](../test/little-preludes-midi.test.ts) and [4C](../test/bwv937.test.ts) tests check performed bars, pitches, attacks and releases by track at 480 ticks per quarter. Ordinary releases occur one tick before the written end. The scores retain final fermatas. Tempi come from MuseScore Studio 4.7.8 (f40e076).

- BWV 935 and 936 use complete unedited exports. Run Studio with `-j export.json` in a clean copy of either source directory to repeat the export.
- For BWV 933, 934 and 938, run `node corpus/bwv933/prepare-prelude.mjs <output-directory>` with the corresponding BWV number. The [shared preparation script](../scripts/prepare-little-preludes.mjs) checks the locked native project against the complete MusicXML export, including positions, durations, voices, pitches, spelling and ties. It replaces only the eleven verified silent accidental carriers with rests of identical duration. Each has a hidden notehead in MusicXML and both visibility and playback disabled in the project. The [source tests](../test/little-preludes-sources.test.ts) check every resulting note and regenerate each MXL byte for byte.
- For BWV 937, use the [separate-channel export below](#bwv-937). The 4B and 4C tests check that **Play ornaments** follows the MIDI pitch sequence on each track. Web Audio uses its own timing inside each principal. The duration stays the same in both modes.

## BWV 933

The C major prelude is in common time. Both eight-bar sections repeat, giving 32 visits at quarter = 80. The upper channel carries voices 1, 2 and 3, including the C5 in voice 3 in bar 11. The lower channel carries voice 5. The 410 upper and 310 lower principal notes yield 466 and 310 Studio attacks.

- Bars 1 and 9 have two decorated dyads apiece on beats 1 and 3. The project marks each chord as a whole. The export attaches the sign only to the first note, so the preparation copies it to the second. In bar 9 the F♯4 carrier on beat 1 is silent. Studio plays F♮4 below the first G4 and F♯4 below the second. Only the latter receives an explicit lower accidental in the prepared score.
- On beat 3 of bar 4 the slurred graces belong to two simultaneous figures. The upper line plays E4–D4–C4–D4 over B3–C4–B3. Counting the graces again would duplicate the openings. The first D4 on each pass comes 60 MIDI ticks late. Both figures finish 60 ticks before the normal release.
- In bar 12, F5 takes 120 ticks from E5. Across both reprises, the four shifted principal attacks leave 54 additional ornament attacks and two independent F5 grace attacks.

## BWV 934

The C minor prelude begins at the foot of p. 128. The two 20-bar sections in 3/4 repeat for 80 visits at quarter = 180. Voices 1 and 2 contribute 436 principal notes on the upper channel. Voice 5 supplies 260 on the lower channel. Studio plays 444 and 260.

The F4 and C5 graces in bars 2 and 4 each delay the following E♭4 and B4 by 120 MIDI ticks. In bar 32 the print places a parenthesized natural under the ornament. The project uses a silent A♮4 to display that sign. Its sounding figure is B♭4–A♭4–B♭4. The edition follows Studio here, including the fresh B♭4 attack in bar 33. On both passes only the A♮4 carrier is removed. Voice 2 still sounds in bars 20 and 40.

## BWV 935

Page 130 has one flat, 3/8, a long ornament over the dotted A4 in bar 4, a trill on E4 in bar 23, and repeat signs after bars 24 and 48. At quarter = 82.5 the two reprises give 96 bar visits. Four written ties join the upper line at bars 41–44 and 46–47. The final D4 sounds above F3 and the descending D3–A2–F2–D2 figure.

Voice 1 supplies 450 principal notes on track 0. Voices 5 and 6 supply 404 on track 1. Studio plays 482 and 404. Each pass replaces the A4 with ten notes and the E4 with eight. The two replacements add 16 notes per pass.

- In bar 4, the first B♭4 starts at MIDI tick 2,160 or 19,440. The first A4 follows 59 ticks later. Studio plays four B♭4–A4 pairs, then G4–A4. The long inverted mordent specifies a lower departure. The verifier requires the complete alternating pattern and the return to A4 before accepting the penultimate G4.
- In bar 23, the E4 starts at MIDI tick 16,080 or 33,360. Studio plays four E4–F4 pairs in 60-tick slots. The first E4 coincides with the written attack.

The raw comparison finds two score-only and 34 MIDI-only onsets. Matching the two delayed A4s leaves 32 additional ornamental attacks. At the written tempo the optional player also schedules 886 notes, with eight in bar 4 and ten in bar 23 on each pass. The Studio timing and order remain independently checked against the retained MIDI.

## BWV 936

Page 131 has two sharps, 2/4 and repeats after bars 20 and 48. The opening D5 is tied into bar 2. In bars 9–10 the descending line crosses to the lower staff for G3–F♯3–E3–F♯3 and returns to the upper staff. All four notes remain in voice 1 on track 0. The final D5 holds above the A4–F♯4 figure and the bass D3–A3–D4.

At quarter = 80, the two reprises last 144 seconds. The written score contains 32 tie starts and 32 matching stops. Voices 1 and 2 account for 544 intervals on track 0 and voices 5 and 6 for 404 on track 1. All 948 agree with the reference at their original pitch, including the repeated cross-staff passage. Turning on ornament playback adds no notes.

## BWV 937

Page 132 shows E major in common time, with reprises after bars 10 and 20. At quarter = 96 the 40 visits last 100 seconds. Voices 1 and 2 share **Upper** and voice 5 plays on **Lower**. Their 432, 20 and 496 sustained or single notes yield 948 principal attacks. Two pairs share a pitch and tick, giving 946 distinct attack positions. Both notes of each pair sound in both playback modes.

**Reference export.** The original project puts both staves on one MIDI channel. Re-exporting it reproduced the original MIDI byte for byte, including the truncated E4s and zero-length E5s. The [recipe](../corpus/bwv937/prepare-prelude.mjs) assigns each voice its own harpsichord channel in an export copy. It moves the complete second voices in bars 10, 19 and 20, including their original offsets and ties. Studio exported 442, 20 and 496 intervals on three separate tracks. All 958 onsets, pitches and attack velocities agree with the original. The four changed releases are shown below. Every interval now has a positive duration and exactly one release.

| Bar and voice | Attack ticks on the two passes | Original duration | New duration | Other sounding voice |
| --- | --- | ---: | ---: | --- |
| 2 · E4 in voice 1 | 1,920 and 21,120 | 120 | 239 | Voice 5 enters 120 ticks later and lasts 119 ticks. |
| 19 · E5 in voice 2 | 55,200 and 74,400 | 0 | 239 | Voice 1 begins at the same instant and holds for 959 ticks across the tie into bar 20. |

**Ornaments.** In bar 10 both Studio exports play C♯5–D♯5–C♯5. The only change to the original two-staff MusicXML is an explicit `start-note="main"` on the [short upper mordent](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/inverted-mordent/). The turn in bar 19 plays E5–D♯5–C♯5–D♯5 in four 60-tick slots. It delays the first D♯5 by 60 ticks on each pass. The two figures together add ten attacks across both repeats.

**Replication.** Run `node corpus/bwv937/prepare-prelude.mjs <output-directory>` to recreate `prelude.mxl` and `routed-5737552.mscz`. In that directory, use a fresh Studio 4.7.8 profile and default repeats to run `mscore -o prelude.reference.mid routed-5737552.mscz`. Retain the entire MIDI export. The source archive includes both projects, both MIDI files, the original MusicXML and the prepared score.

## BWV 938

The E minor prelude has 50 written bars in 3/8 at quarter = 80. Its two pairs of endings give 96 visits, in the order 1–20, 1–19 then 21, 22–49, 22–48 then 50. The four endings occur on visits 20, 40, 68 and 96. The 436 upper and 402 lower principal notes yield 472 and 418 Studio attacks. The last upper mordent releases at tick 69,118. Its independently rounded offsets and lengths account for the two-tick gap to the end of the lower track.

**Bar 3 correction.** Page 133 prints B3 in the bass with a small parenthesized sharp under the mordent. The original OpenScore project attached the sharp to the sounding B, giving B♯3–A3–B♯3. The separate PDMX v9 harp transcription #131308 also supports B3 as the principal. The [preparation recipe](../corpus/bwv938/prepare-prelude.mjs) restores the B3 and transfers the bracketed sharp to the silent A3 carrier using the equivalent two notes in bar 22. As in bar 22, Studio plays B3–A3–B3. The other silent carriers are in bars 1, 20, 21, 24, 33, 49 and 50.

The original project, MusicXML and MIDI are archived as `original-5737553.*`. From the BWV 938 source directory, run `node prepare-prelude.mjs --project <output.mscz>` to recreate the edited project. Export both projects in a fresh Studio profile with default repeats. The original MIDI was reproduced byte for byte. The corrected MIDI differs at exactly eight pitch bytes across two visits. Only the onsets and releases of the four B3s change from MIDI 60 to 59. All timing, velocities and other events agree. The package rebuild uses the locked Studio exports, avoiding changes in XML dates or ZIP metadata.
