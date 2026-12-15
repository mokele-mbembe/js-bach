# Corpus expansion plan · 2026-12-14

**Batches 1–3 are complete.** The catalogue lists 317 movements in 108 works. Of these, **234 are playable** (233 Tier 1 and the BWV 232 Kyrie II Tier 3 preview) and **83 remain unavailable**. There are 98 works with at least one playable movement. Solo violin covers 21/31 movements, cello 27/36 and the Brandenburg Concertos 8/19.

Of the 83 remaining, 28 have candidates in this intake and six have only earlier candidates. The other 49 still need files. These counts include disputed readings and incomplete exports. The repository holds the original Studio projects and exports for the six solo movements, and score-only copies of the two OpenScore Orchestra projects and exports for BWV 1049.

## Intake snapshot before batches 1 and 2

The external inventory `intake-2026-12-14.json` has SHA-256 `cba4ba9a9d26a9e3b6ab6ef8c0fb508c9433e0d9bf7fdeca3368e79cf90f1d91`. All 169 referenced files passed size and SHA-256 checks. These are 168 additions (50 MSCZ, 59 MXL and 59 MIDI) and the retained BWV 1008 MSCZ. The 59 pairs comprise 21 direct MuseScore projects, 30 Hauptstimme projects and eight PDMX v9 pairs. The 51 projects have Studio 4.7.7 exports, build `b750c43`. Keep the PDMX exports separate.

The 59 MIDI files reproduced the inventory's attack and release counts by physical track, port, channel and pitch. Eleven files contain orphan releases, 18 contain zero-length notes and eight have both. None leaves notes open. The 38 files without those findings still require score comparison. Conversely, a bad neighbouring movement need not invalidate a closed excerpt. The current importer reads 52 of the 59 raw MXL files before repeat expansion and performance compilation.

| Pending movements | Already had a repository candidate | First candidate here | Total reached by this intake |
| --- | ---: | ---: | ---: |
| [Goldberg Variations](bwv988-sources.md) | 5 | 0 | 5 |
| [Solo violin I](bwv1001-1003-sources.md) and [II](bwv1004-1006-sources.md) | 9 | 4 | 13 |
| [Cello Suites II–IV](bwv1008-1010-sources.md), [V](bwv1011-sources.md) and [VI](bwv1012-sources.md) | 6 | 6 | 12 |
| [Brandenburg Concertos I–III](bwv1046-1048-sources.md) and [IV–VI](bwv1049-1051-sources.md) | 3 | 3 | 6 |
| Total | 23 | 13 | 36 |

The 13 newly covered movements were all four in BWV 1003, all six in BWV 1012 and all three in BWV 1049. The working tree initially had candidates for 28 pending movements. Adding the intake gave 41 distinct movements. The older BWV 776 files in the inbox also match the [previously rejected ClassicLAL hashes](bwv772-786-sources.md#batch-6a--classiclal), bringing the local total to 42. The other 49 still need files. Candidate coverage includes disputed readings and incomplete playback.

## Batches 1 and 2 · six Tier 1 solo movements

The ranges are zero-based half-open MusicXML measure slots and absolute MIDI ticks at 480 PPQ. Each recipe locks the original MSCZ and its Studio 4.7.7 export pair, preserves the starting state and checks both cut boundaries. All six windows close without unmatched releases or zero-length notes.

| Batch | Movement and source | MXL slots | MIDI ticks | Verification result |
| --- | --- | --- | --- | --- |
| 1 | [BWV 1003 Allegro](bwv1001-1003-sources.md) · #5598032 | [341,399) | [400800,623520) | 2,042 exact intervals in 116 visits. P 967 confirms cut time. Both witnesses give G5 at m. 22 and both reprises. |
| 1 | [BWV 1012 Prelude](bwv1012-sources.md) · #5073039 | [0,104) | [0,299520) | 1,349 exact intervals. Dörffel confirms D major, the C clefs at mm. 9 and 71 and the closing fermata. The following 120 ticks of silence are excluded. |
| 1 | [BWV 1012 Courante](bwv1012-sources.md) · #5073039 | [126,200) | [376440,583800) | 1,278 exact intervals. Dörffel p. 92 confirms the second pickup, A4 at 457080 and 520440. |
| 2 | [BWV 1010 Sarabande](bwv1008-1010-sources.md) · #5073025 | [199,231) | [512880,605040) | 400 principals and 46 extra attacks. The A♭3 tie and dotted E♭2 agree with the print. The m. 19 trill accounts for both shortened principals. |
| 2 | [BWV 1005 Largo](bwv1004-1006-sources.md) · #5623142 | [402,423) | [750240,790560) | 416 principals and 68 extra attacks at 12 trills. The selected revision restores D5 and D5–C5 in mm. 4–5. |
| 2 | [BWV 1003 Grave](bwv1001-1003-sources.md) · #5598032 | [0,23) | [0,44160) | 543 principals and 223 extra attacks at 13 trills. The opening G3 follows P 967. Four hidden trill symbols resolve the two voices in m. 22. |

The [violin](../test/studio-violin.test.ts), [fourth suite](../test/studio-bwv1010.test.ts) and [sixth suite](../test/studio-bwv1012.test.ts) tests account for 6,365 native intervals. The player uses the 6,028 written principal attacks with repeats and ties, at the score tempo. The 337 extra trill attacks and the native fermata tempo changes stay in the references. The original 226 playable movement modules retained their hashes.

## Batch 3 · BWV 1049 II and III verified at Tier 1

The [edition audit](bwv1049-1051-sources.md) and [source manifest](../corpus/bwv1049/sources.json) cover both OpenScore Orchestra projects. The original PDMX pairs are comparison material only. Each admitted movement uses its own score-only nine-track Studio 4.7.7 export. The archived projects and exports omit the Hauptstimme analysis layer.

| Movement | Written bars | Principal attacks | Additional trill attacks | Staccatissimo releases | Decisive reading |
| --- | ---: | ---: | ---: | ---: | --- |
| III. Presto | 244 | 6,076 | 66 | 37 | Rust p. 110 confirms a tied D5 in the second ripieno violin across mm. 5–6. |
| II. Andante | 71 | 1,858 | 543 | 10 | Rust p. 108 and the autograph confirm six eighths in the first recorder at m. 41. Both exports come from a corrected copy of the project. |

Andante is the default. The player keeps the written durations and tempi. The [native release tests](../test/bwv1049-holds.test.ts) verify every interval, including the trill and articulation gates. The [score tests](../test/bwv1049.test.ts) cover the printed readings, bass octave, final fermatas and separation of the analysis labels. The first movement still needs G♯5 in the first recorder at m. 162.

## Separate work on editions and playback

- **BWV 988.** Start with #48072 for Variation 2. After supplying a diagnostic name for the empty instrument and isolating the movements, the two endings unfold. Variation 2 has 800 principals and eight additional attacks, Variation 4 has 505 and four. Investigate eight and two zero-length notes respectively. In Variation 4 the last first ending (source m. 33, +600 ticks) gives C♮4 against the printed C♯4. Keep it behind Variation 2. Variation 6 lacks two attacks at relative ticks 12240 and 35280. Variation 16 skips the first reprise and has an unclosed ending. Variation 25 fails the tie check in m. 2. Keep #15911 as an Aria comparison only.
- **BWV 1011.** PDMX #5073026 is a fingered score. Verify the Allemande eighth pickup, m. 10 F2 and the Gavotte I C3 bass against both fingered and sounding editions. The Courante m. 12 pitches still conflict. Preserve the established sounding-pitch convention.
- **BWV 1012.** Check the Sarabande's four disputed pitches in mm. 11, 24 and 29. The MIDI returns to Gavotte II where the score calls for I. Allemande m. 8 and Gigue m. 54 retain A3 failures.
- **Other strings.** BWV 1010 Prelude restores A♮2 in m. 59 but still fails at m. 61. The repeated D3 issue survives the BWV 1008 Sarabande export. Ten other solo violin movements still have bad releases. The BWV 1004 Ciaccona also has 24 cue notes in m. 88. Check the original voice assignments before commissioning another export. [Earlier release audit](unmatched-midi-release-audit.md)
- **Concertos.** BWV 1046 III retains 16 orphan releases on the piccolo track. BWV 1048 I and III retain the D3/D4 and C♯5/C5 differences. BWV 1049 I still has G♮5 against G♯5 in m. 162. Keep these four pending.

## Expansion beyond the current catalogue

| Order | Work | Decision |
| --- | --- | --- |
| 1 | BWV 936 · #5737550 | Pilot the six little preludes. All 948 intervals match across both tracks (544 and 404) in 96 visits. Check an independent print, credit, key and catalogue grouping. |
| 2 | BWV 232 · 10, Credo in unum Deum | All 1,186 intervals match across eight tracks. Verify text, transpositions, analytical labels and print. Then check 13 and 14 for 114 and 216 shortened notes. Sections 06 and 17 also have matching per-track attacks but need articulation review. |
| 3 | BWV 933–935, 937 and 938 | Review 935, 934 and 933 for ornaments and the PDMX flags. Check 937's two zero-length notes. #131308 is for harp. Seek the keyboard project #5737553 for 938. |
| 4 | BWV 825–830 | Establish movement boundaries and repeat maps separately for each Partita. Start with BWV 829's first 95 slots, with 1,407 matching attacks but one zero-length note. Compare BWV 825 as a second pilot. Isolate 828's ending problem and 830's opening meter glyph. Count logical movements only after reviewing paired dances. |

The [existing BWV 232 Kyrie II](bwv232-sources.md) is a separate upgrade. Check the four hidden, muted C♯4 notes in P5 and P12, mm. 15 and 20, and the 46 ornamental attacks. Compare the new export to the original locked score before changing any performance hash. An upgrade adds no playable movement. The 24 Mass files include this existing entry, split 7 and 9, and share the Osanna for 19 and 21. Reconcile that numbering before adding catalogue entries.

## Gate for each change

Record original credit, licence evidence, revision, SHA-256, export build and settings. Seven of eight PDMX pairs have a conflict flag. Keep those checks explicit. The pinned Hauptstimme README specifies CC0 1.0 for scores and gives no version for CC BY-SA annotations. Preserve the distinction and confirm attribution. Never repair a missing note by fabricating a reference event. [Pinned upstream licence](https://github.com/MarkGotham/Hauptstimme/blob/9309b15c44b8e1e8c5ebce5b88173a16f72dd243/README.md#licence)

Compare the independent score, repeats, transposition, per-track attacks, multiplicities and releases. Pin every accepted ornament and reproduce each excerpt from its locked inputs. Run the targeted corpus checks and `npm run verify`, then check compact assets, offline playback, deep links and source-package reproduction. Compare against the 234 existing movement hashes. Review any intentional correction to an existing movement separately.
