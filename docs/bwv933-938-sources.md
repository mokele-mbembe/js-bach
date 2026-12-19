# Six Little Preludes · BWV 933–938

The first two admissions are complete single-work editions. Each has a `prelude` movement, a Tier 1 reference and two mixer channels. The other four works are [planned separately](corpus-expansion-plan.md#batch-4--six-little-preludes-bwv-933938).

| Work | OpenScore project | Print | Written bars, played twice by section | Principal notes | Studio MIDI |
| --- | --- | --- | --- | ---: | ---: |
| [No. 3 in D minor](../corpus/bwv935/sources.json) | [#5737548](https://musescore.com/openscore-transcriptions/scores/5737548) | [p. 130](https://s9.imslp.org/files/imglnks/usimg/7/7f/IMSLP03296-Bach_-_BGA_-_BWV_933-938.pdf#page=3) | 1–24, 25–48 | 854 | 886 |
| [No. 4 in D major](../corpus/bwv936/sources.json) | [#5737550](https://musescore.com/openscore-transcriptions/scores/5737550) | [p. 131](https://s9.imslp.org/files/imglnks/usimg/7/7f/IMSLP03296-Bach_-_BGA_-_BWV_933-938.pdf#page=4) | 1–20, 21–48 | 948 | 948 |

## Source and replication

Both original MuseScore 3.2.3 projects credit OpenScore (CC0). Their embedded source links point to user 16916841 and the same score IDs as the OpenScore Transcriptions listings. The listings recorded CC0 1.0 on December 15 and 14, 2026 respectively. The independent reading is Ernst Naumann’s 1890 edition, [Bach-Gesellschaft Ausgabe XXXVI, pp. 128–133, IMSLP #03296](https://imslp.org/wiki/6_Kleine_Pr%C3%A4ludien,_BWV_933-938_(Bach,_Johann_Sebastian)). The six-page scan has SHA-256 `3bd472518cb3aa3498ecb584bb4b8cf199acf7424a9022198efb13b12de517b4`. The print serves only for comparison.

Each source directory includes the unchanged MSCZ, the complete Studio 4.7.8 (f40e076) MusicXML and MIDI exports, and an export job. To repeat the export, copy the project and `export.json` to an empty directory and run MuseScore Studio there with `-j export.json` and default settings in a fresh profile. Compare musical content, since export dates and ZIP metadata can vary. The package rebuild uses the hash-locked exports. No transposition, slicing or note correction was applied.

Both scores have one harpsichord part and two staves. The reference MIDIs use two physical tracks at 480 ticks per quarter. **Upper** and **Lower** follow those tracks across staff changes. They are channel labels. Independent contrapuntal voices can share a channel. The [interval tests](../test/bwv935-936.test.ts) expand each reprise separately, join written ties and check every onset, pitch and release on its own track. Ordinary note-offs occur one tick before the written end. Both scores retain the final barline fermatas. The playback tempi come from the exports.

## BWV 935

Page 130 has one flat, 3/8, a long ornament over the dotted A4 in bar 4, a trill on E4 in bar 23, and repeat signs after bars 24 and 48. At quarter = 82.5 the two reprises give 96 bar visits. Four written ties join the upper line at bars 41–44 and 46–47. The final D4 sounds above F3 and the descending D3–A2–F2–D2 figure.

Voice 1 supplies 450 principal notes on track 0. Voices 5 and 6 supply 404 on track 1. Studio plays 482 and 404. Each pass replaces the A4 with ten notes and the E4 with eight. The two replacements add 16 notes per pass.

- In bar 4, the first B♭4 starts at MIDI tick 2,160 or 19,440. The first A4 follows 59 ticks later. Studio plays four B♭4–A4 pairs, then G4–A4. The long inverted mordent specifies a lower departure. The verifier requires the complete alternating pattern and the return to A4 before accepting the penultimate G4.
- In bar 23, the E4 starts at MIDI tick 16,080 or 33,360. Studio plays four E4–F4 pairs in 60-tick slots. The first E4 coincides with the written attack.

The raw comparison finds two score-only and 34 MIDI-only onsets. Matching the two delayed A4s leaves 32 additional ornamental attacks. At the written tempo the optional player also schedules 886 notes, with eight in bar 4 and ten in bar 23 on each pass. The Studio timing and order remain independently checked against the retained MIDI.

## BWV 936

Page 131 has two sharps, 2/4 and repeats after bars 20 and 48. The opening D5 is tied into bar 2. In bars 9–10 the descending line crosses to the lower staff for G3–F♯3–E3–F♯3 and returns to the upper staff. All four notes remain in voice 1 on track 0. The final D5 holds above the A4–F♯4 figure and the bass D3–A3–D4.

At quarter = 80, the two reprises last 144 seconds. The written score contains 32 tie starts and 32 matching stops. Voices 1 and 2 account for 544 intervals on track 0 and voices 5 and 6 for 404 on track 1. All 948 agree with the reference at their original pitch, including the repeated cross-staff passage. Turning on ornament playback adds no notes.
