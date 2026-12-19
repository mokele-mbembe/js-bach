# Corpus expansion plan · 2026-12-20

**Batches 4A and 4B are complete in the source build.** [BWV 933–936 and 938](bwv933-938-sources.md) add five Tier 1 works after 0.9.0. The build has 15 collections, 113 works, 103 works with playback and 239 of 322 movements playable. For 4C, investigate the E5 collision in BWV 937 before admitting the last prelude. In parallel, investigate two readings in BWV 1048 and find a sounding-pitch reference for BWV 1011. Continue with the Partitas if either investigation needs more material.

## Release baseline and counting

[0.8.1](../README.md) includes the eight Tier 1 admissions from [batches 1–3](#release-history) in PR #74. The 0.9.0 playback update retains the same catalogue. There are **14 collections, 108 works and 234/317 playable movements**. Of these, 233 meet Tier 1 and BWV 232 Kyrie II is a Tier 3 preview. There are 98 works with playback. The new intake changes none of these figures.

Of the **83 pending movements**, 28 have candidates in the two inventories, six have only earlier candidates and 49 still need files. The December 15 additions revisit BWV 1011, 1048 and 1049 within those 28. The new keyboard works and the rest of the Mass fall outside the 83.

| Milestone, assuming every listed admission passes | Collections / works | Playable / listed | Tier 1 | Pending |
| --- | ---: | ---: | ---: | ---: |
| 0.8.1 and 0.9.0 | 14 / 108 | 234 / 317 | 233 | 83 |
| 4A · BWV 936 and 935 verified | 15 / 110 | 236 / 319 | 235 | 83 |
| 4B · BWV 934, 933 and 938 verified | 15 / 113 | 239 / 322 | 238 | 83 |
| 4C · add BWV 937 to complete the set | 15 / 114 | 240 / 323 | 239 | 83 |
| 5 · also clear BWV 1048 I and III | 15 / 114 | 242 / 323 | 241 | 81 |
| 6 · also clear all three pending BWV 1011 movements | 15 / 114 | 245 / 323 | 244 | 78 |

These scenarios count one new work and one listed movement per admitted prelude, in a single new collection. A blocked prelude stays outside the forecast until admitted. Each verified movement within an existing gap reduces the backlog by one. Upgrading Kyrie II changes the tier count only. Batches 7 and 8 have provisional grouping and are excluded from these projections.

## Batch 4 · Six Little Preludes, BWV 933–938

Use the December 15 keyboard exports from Studio 4.7.8 throughout. Keep the earlier PDMX pairs, harp #131308 and Studio 4.7.7 exports for comparison. The six direct CC0 1.0 projects all import. Five MIDI files have clean note pairing. Only BWV 936 also matches every written interval in the initial comparison.

| Order | BWV · OpenScore ID | Written bars → visits | MIDI attacks | Score-only / MIDI-only | Result or next check |
| --- | --- | ---: | ---: | ---: | --- |
| 4A.1 | 936 · #5737550 | 48 → 96 | 948 | 0 / 0 | Verified against BGA p. 131. All 544 upper and 404 lower intervals match, including four cross-staff notes in mm. 9–10. |
| 4A.2 | 935 · #5737548 | 48 → 96 | 886 | 2 / 34 | Verified against BGA p. 130. Two delayed A4s and 32 additional attacks in mm. 4 and 23 account for the differences. |
| 4B.1 | 934 · #5737547 | 40 → 80 | 704 | 6 / 12 | Verified against BGA pp. 128–129. A♮4 in m. 32 is a silent accidental carrier. The reference plays A♭4. |
| 4B.2 | 933 · #4794827 | 16 → 32 | 776 | 6 / 60 | Verified against BGA p. 128. Checked both tones of four dyads, the combined ornaments in m. 4 and the silent F♯4 carrier in m. 9. |
| 4B.3 | 938 · #5737553 | 50 → 96 | 890 | 14 / 52 | Verified against BGA p. 133. Restored B3 in m. 3, checked nine silent carriers and confirmed the endings on visits 20, 40, 68 and 96. |
| 4C | 937 · #5737552 | 20 → 40 | 958 | 2 / 12 | Resolve the E5 collision in m. 19, the shortened E4 in m. 2 and ornaments in mm. 10 and 19. |

The difference columns retain the original intake counts of distinct performed tick and pitch pairs from the unmodified [attack comparison](../scripts/source-attacks.ts). Shared pairs have matching multiplicities. A cue marked `play=0` in the project can still appear as a note with `notehead=none` in MusicXML. Confirm each occurrence before excluding anything from playback. Preserve the written ornaments and test any treatment of muted notes locally.

Use physical track, port, channel and pitch for releases. At 480 PPQ the 948 releases in BWV 936 precede the written endpoints by one tick. In BWV 937 the two zero-length E5s are the same site on visits 29 and 39 (ticks 55,200 and 74,400). Concurrent 960- and 240-tick voices produce 959 and 0 ticks. Seek a same-edition export that preserves both voices. Defer 937 alone if this remains unresolved.

## Batches 5 and 6 · existing gaps

### 5 · BWV 1048, Brandenburg Concerto No. 3

Keep the verified [II. Adagio](bwv1046-1048-sources.md) and its movement link intact. Prefer the direct CC0 OpenScore #5090058 project (format 2.2.1, 2,856,821 bytes) for the outer movements. Store one locked source and measure its impact on the source archive separately from the compact player. After resetting each movement to tick zero, all 27,391 intervals match the three Hauptstimme exports by track, onset, pitch and release. They supply the same musical reading.

| Movement | MXL slots | MIDI ticks at 480 PPQ | Evidence and decision |
| --- | --- | --- | --- |
| I | [0,137) | [0,261120) | Rust p. 60, m. 11 (XML 12 after the pickup) gives D4 for all three cellos. Cello III still plays D3 at tick 19,440. Cello I's dotted-quarter G2 with fermata at m. 136 agrees with p. 74. Account for 12,429 principals and 28 additional trill attacks in mm. 72 and 77. |
| III | [138,186) | [267840,544320) | Both reprises give 96 visits and 14,912 matching attacks. Violin I still has C♯5 at m. 15, second compound beat, against C5 on Rust p. 77. Check ticks 343,440 and 447,120. |

Cut the MusicXML before expanding repeats. Ranges are zero-based and half-open. Retain all 11 tracks for comparison and check the two bass lines an octave apart. The Violone is already at sounding pitch. Confirm each disputed note against independent evidence, document any correction in a copy and re-export **both** files from that revision, following the [BWV 1049 Andante precedent](bwv1049-1051-sources.md). Admit each movement separately.

### 6 · BWV 1011, Cello Suite No. 5

The new verits99 #1109671 opens in C minor and has clean MIDI pairing. The project lowers 1,007 notes by 200 cents. MusicXML applies that tuning, while the MIDI uses fingered pitches. The same ID's archived PDMX MIDI has **5,108** actual attacks against **5,022** in Studio 4.7.8, a difference of 86. The archive field `n_notes=5169` is a different measure. Keep the fingered OpenScore #5073026 PDMX export separate.

Compare with the [fingered and sounding witnesses](bwv1011-sources.md). Require independent sounding-pitch evidence for each movement. A global transposition would change unaffected notes.

1. **Allemande** · Confirm the eighth-note pickup (C4 sounding, D4 in MIDI), full final F2 sixteenth in m. 10 and grace timing in m. 11.
2. **Gavotte I & II** · Preserve the C3 bass and I–II–I return. Account for the 960-tick gaps after Gavotte I. Of 1,409 attacks aligned to the fingered part, 397 differ from the sounding pitches.
3. **Courante** · Check the printed accidentals at m. 12 and preserve two separately timed G3s. The new MIDI gives G3 and A3. Keep the three already playable movements unchanged.

## Batch 7 · Keyboard Partitas, BWV 825–830

Start with BWV 829, then check BWV 825. The six Studio 4.7.7 projects contain 41 section headings. The working estimate is **six works and 40 movements** if BWV 825 Menuets I and II form one entry. Check their return before fixing the count. Each project has zero orphan releases, yet all six contain zero-length notes. Split at the following source slots, preserve pickup and instrument state, then establish the native tick range and repeat path for each excerpt.

| BWV · OpenScore ID | Zero-based section starts, then exclusive end | Zero-length pairs | First task |
| --- | --- | ---: | --- |
| 825 · #6288912 | 0, 21, 61, 123, 151, 191, 207 → 255 | 35 | The Praeludium’s last chord lasts until tick 40,515, past the next opening at 40,440. Isolate the chord without cutting its releases. Check the whole-file repeat error. |
| 826 · #41175867 | 0, 91, 125, 151, 175, 287 → 383 | 27 | Inspect two zero-length notes in the opening Sinfonia. |
| 827 · #41177931 | 0, 120, 138, 196, 226, 267, 301 → 353 | 72 | Check Fantaisie releases and keep Burlesca and Scherzo distinct. |
| 828 · #41179380 | 0, 113, 171, 213, 267, 305, 333 → 381 | 104 | Resolve the unclosed ending at Ouverture m. 19. |
| 829 · #41179629 | 0, 95, 125, 191, 233, 285, 335 → 401 | 185 | Preambule [0,136800) ticks. All 1,407 attacks match. Pin 132 staccato or staccatissimo releases. Resolve the zero-length B3 at m. 39, tick 54,720, where voices 2 and 5 coincide. |
| 830 · #41179776 | 0, 108, 130, 248, 283, 321, 356 → 408 | 80 | Verify the non-numeric opening meter against the print before interpreting the Toccata. |

## Batch 8 · Mass in B minor, BWV 232

Map all four parts first. The 24 files include the existing 03, split 07 and 09 into a/b files and share one Osanna for 19 and 21. Decide the listening sequence and stable movement IDs before counting additions. Keep the existing Kyrie II link.

**Separate the score from the analysis before admission.** The [upstream notice](https://github.com/MarkGotham/Hauptstimme/blob/9309b15c44b8e1e8c5ebce5b88173a16f72dd243/README.md#licence) assigns CC0 1.0 to the score and gives no version for the CC BY-SA annotations. Distribute only the CC0 score layer. Keep unmodified inputs outside distribution and record their hashes for provenance.

Adapt the [PR #74 stripping recipe](../corpus/bwv1049/strip-annotations.mjs) to the Mass. The instrumental recipe treats all lyric events as labels. Applying that rule here would remove sung text. Identify each theme label in MSCZ `StaffText` and MXL `words` by position and content. Preserve musical directions, syllables, figured bass, transpositions and all timed musical events. Check MIDI text and lyrics separately. Remove annotated thumbnails, their container entries and analysis-specific metadata. Test the score-only MSCZ, MXL, MIDI, compact modules and corresponding source archive for residual labels.

1. **Pilot 10, Credo in unum Deum.** Verify 1,186 matching intervals over eight tracks and 45 bars against an independent print. Remove 21 theme labels while preserving all 484 lyric nodes.
2. **Migrate [03, Kyrie II](bwv232-sources.md) separately.** The released Tier 3 preview still references the annotated source. Rebuild from a score-only copy. Remove 48 labels, preserve 603 lyrics and 284 figures, and check four muted C♯4s in P5 and P12 at mm. 15 and 20 plus 46 ornamental attacks. Review the existing hash, attribution, licence records and [preview tests](../test/bwv232.test.ts) together before changing its tier.
3. **Next compare 13, 14, 06 and 17.** Principal attacks match. Explain 114, 216, 204 and 819 shortened releases respectively. Then audit the other sections individually.
4. **Resolve import and release blockers.** Of 24 exports, 23 have clean MIDI pairing and 21 import as supplied. Section 04 has 12 zero-length pairs. Check the missing figure in 01 (P14 m. 14), the duration between figure changes in 02 (P4 m. 22) and the unsupported playback direction in 07a (P7 m. 1).

## Remaining backlog

After setting aside the five movements in batches 5 and 6, the following groups account for the other 78 pending entries in 0.8.1.

- **[BWV 988](bwv988-sources.md) · 5 movements.** Start with #48072 for Variation 2. After supplying a diagnostic name for the empty instrument and isolating the movements, the two endings unfold. Variation 2 has 800 principals and eight additional attacks, Variation 4 has 505 and four. Investigate eight and two zero-length notes respectively. In Variation 4 the last first ending (source m. 33, +600 ticks) gives C♮4 against the printed C♯4. Keep it behind Variation 2. Variation 6 lacks two attacks at relative ticks 12240 and 35280. Variation 16 skips the first reprise and has an unclosed ending. Variation 25 fails the tie check in m. 2. Keep #15911 as an Aria comparison only.
- **[BWV 1012](bwv1012-sources.md) · 4 movements.** Check the Sarabande's four disputed pitches in mm. 11, 24 and 29. The MIDI returns to Gavotte II where the score calls for I. Allemande m. 8 and Gigue m. 54 retain A3 failures.
- **Other strings · 12 movements.** BWV 1010 Prelude restores A♮2 in m. 59 but still fails at m. 61. The repeated D3 issue survives the BWV 1008 Sarabande export. Ten other solo violin movements still have bad releases. The BWV 1004 Ciaccona also has 24 cue notes in m. 88. Check the original voice assignments before commissioning another export. [Earlier release audit](unmatched-midi-release-audit.md)
- **Concertos · 2 movements.** BWV 1046 III retains 16 orphan releases on the piccolo track. Keep BWV 1049 #5855137 for comparison. Its 78 orphan releases fall in II and III (36 and 42), both already verified from other projects. Movement I still needs G♯5 in the first recorder at m. 162.
- **Earlier candidates only · 6 movements.** Revisit BWV 776 (1), 1041 (2), 1051 (1) and 1080 (2) when new evidence addresses the previous rejections.
- **Files needed · 49 movements.** Seek paired sources for the Orchestral Suites (21), The Musical Offering (14), BWV 1047 and 1050 (6), Sinfonias 789, 791, 797, 798 and 800 (5), and The Art of Fugue (3).

## Intake and verification

The external inventories live in `~/bach-inbox/`. Pin the original files, page evidence, attribution, revision, SHA-256 and export settings for each selected source. Keep archive versions separate. Seven of the eight PDMX pairs carry a conflict flag. The recorded paywalled or unavailable pages provide no new files.

| Inventory | Studio build | Added files | Inventory SHA-256 |
| --- | --- | ---: | --- |
| `intake-2026-12-14.json` | 4.7.7 `b750c43` | 168 | `cba4ba9a9d26a9e3b6ab6ef8c0fb508c9433e0d9bf7fdeca3368e79cf90f1d91` |
| `intake-2026-12-15.json` | 4.7.8 `f40e076` | 25 | `02d3824682afc8fe540819224264db73d57856195a32be4f87b23e3daa8a62c7` |

Including the earlier BWV 1008 original and counting the shared 936 and 937 projects once, **194 distinct files** passed size and SHA-256 checks (58 MSCZ, 68 MXL and 68 MIDI). ZIP integrity and XML parsing passed. All 68 MIDI counts reproduce by physical track, port, channel and pitch. Of these, 45 have clean pairing, 12 have orphan releases and 19 have zero-length notes, with eight in both groups. None leaves notes open. The 0.8.1 importer reads 61 raw MXL files before repeat expansion.

The 4.7.8 retests of #5073021 (BWV 1008) and #48072 (BWV 988) reproduce their 4.7.7 MIDI bytes. Investigate voice assignment and repeat paths before another export. These two comparisons establish equivalence only for the tested files and settings.

### Gate for each admission

For listening checks, loop the same passage with **Main notes only** and **Play ornaments**. Compare the principal attacks with the source first. Then listen to grace timing and auxiliary pitches at reduced speed. Harpsichord makes attacks distinct and organ exposes shortened holds. The optional interpretation is a listening aid. Keep the independent score and MIDI evidence for tier decisions.

1. Check the independent print, key, tempo, written voices, transposition and performed repeat sequence. Verify both excerpt boundaries and preserve the initial state.
2. Compare attacks, multiplicities and releases per track. Explain each ornament, articulation, muted event and exception in reproducible tests. Never fabricate a missing reference event. Defer unresolved movements individually.
3. Check the source and licence manifests, catalogue IDs, default selection, deep links and compact assets. Run targeted tests, `npm run check:corpus` and `npm run verify`. Test offline playback and reproduce the source package. Compare the 234 released movement modules by hash and review any intentional changes separately.

## Release history

### Intake snapshot before batches 1 and 2

Before the December 14 batches, 36 of 91 pending movements had candidates in that intake. The 59 export pairs comprised 21 direct MuseScore projects, 30 Hauptstimme projects and eight PDMX v9 pairs.

| Pending movements | Already had a repository candidate | First candidate here | Total reached by this intake |
| --- | ---: | ---: | ---: |
| [Goldberg Variations](bwv988-sources.md) | 5 | 0 | 5 |
| [Solo violin I](bwv1001-1003-sources.md) and [II](bwv1004-1006-sources.md) | 9 | 4 | 13 |
| [Cello Suites II–IV](bwv1008-1010-sources.md), [V](bwv1011-sources.md) and [VI](bwv1012-sources.md) | 6 | 6 | 12 |
| [Brandenburg Concertos I–III](bwv1046-1048-sources.md) and [IV–VI](bwv1049-1051-sources.md) | 3 | 3 | 6 |
| Total | 23 | 13 | 36 |

The 13 newly covered movements were all four in BWV 1003, all six in BWV 1012 and all three in BWV 1049. The working tree initially had candidates for 28 pending movements. Adding the intake gave 41 distinct movements. The older BWV 776 files in the inbox also match the [previously rejected ClassicLAL hashes](bwv772-786-sources.md#batch-6a--classiclal), bringing the local total to 42. The other 49 still need files. Candidate coverage includes disputed readings and incomplete playback.

### Batches 1 and 2 · six Tier 1 solo movements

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

### Batch 3 · BWV 1049 II and III verified at Tier 1

The [edition audit](bwv1049-1051-sources.md) and [source manifest](../corpus/bwv1049/sources.json) cover both OpenScore Orchestra projects. The original PDMX pairs are comparison material only. Each admitted movement uses its own score-only nine-track Studio 4.7.7 export. The archived projects and exports omit the Hauptstimme analysis layer.

| Movement | Written bars | Principal attacks | Additional trill attacks | Staccatissimo releases | Decisive reading |
| --- | ---: | ---: | ---: | ---: | --- |
| III. Presto | 244 | 6,076 | 66 | 37 | Rust p. 110 confirms a tied D5 in the second ripieno violin across mm. 5–6. |
| II. Andante | 71 | 1,858 | 543 | 10 | Rust p. 108 and the autograph confirm six eighths in the first recorder at m. 41. Both exports come from a corrected copy of the project. |

Andante is the default. The player keeps the written durations and tempi. The [native release tests](../test/bwv1049-holds.test.ts) verify every interval, including the trill and articulation gates. The [score tests](../test/bwv1049.test.ts) cover the printed readings, bass octave, final fermatas and separation of the analysis labels. The first movement still needs G♯5 in the first recorder at m. 162.
