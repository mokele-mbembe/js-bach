# Corpus expansion plan · 2026-12-24

**All ten Christmas *Orgelbüchlein* chorales ([BWV 603–612](bwv603-612-sources.md)) and six choruses from the [Mass in B minor](#batch-8--mass-in-b-minor-bwv-232) now meet Tier 1.** The `0.9.2` source build has 16 collections, 130 works and 120 works with playback. Of **378 listed movements**, **300 are playable** and all 300 meet Tier 1. The next review covers the missing brass and timpani in section 11, *Patrem omnipotentem*.

## Release baseline and counting

[0.8.1](../README.md) includes the eight Tier 1 admissions from [batches 1–3](#release-history) in PR #74. The 0.9.0 playback update retains the same catalogue. There are **14 collections, 108 works and 234/317 playable movements**. Of these, 233 meet Tier 1 and BWV 232 Kyrie II is a Tier 3 preview. There are 98 works with playback. The new intake changes none of these figures.

The release had **83 pending movements**. Batches 5 and 6 resolved five of the 28 with candidates in the December inventories. Of the **78 still pending**, 23 have candidates there, six have only earlier candidates and 49 still need files. The new keyboard works and the rest of the Mass fall outside the original 83.

| Verified milestone | Collections / works | Playable / listed | Tier 1 | Pending |
| --- | ---: | ---: | ---: | ---: |
| 0.8.1 and 0.9.0 | 14 / 108 | 234 / 317 | 233 | 83 |
| 4A · BWV 936 and 935 verified | 15 / 110 | 236 / 319 | 235 | 83 |
| 4B · BWV 934, 933 and 938 verified | 15 / 113 | 239 / 322 | 238 | 83 |
| 4C · BWV 937 verified, set complete | 15 / 114 | 240 / 323 | 239 | 83 |
| 5 · BWV 1048 I and III verified | 15 / 114 | 242 / 323 | 241 | 81 |
| 6 · BWV 1011 verified, suite complete | 15 / 114 | 245 / 323 | 244 | 78 |
| 7A · BWV 829 verified, partita complete | 16 / 115 | 252 / 330 | 251 | 78 |
| 7B · BWV 825 verified, partita complete | 16 / 116 | 258 / 336 | 257 | 78 |
| 7C · BWV 826 verified, partita complete | 16 / 117 | 264 / 342 | 263 | 78 |
| 7D · BWV 827 verified, partita complete | 16 / 118 | 271 / 349 | 270 | 78 |
| 7E · BWV 828 verified, partita complete | 16 / 119 | 278 / 356 | 277 | 78 |
| 7F · BWV 830 verified, collection complete | 16 / 120 | 285 / 363 | 284 | 78 |
| 8 · BWV 232 mapped, Credo verified | 16 / 120 | 286 / 364 | 285 | 78 |
| 8 · BWV 232 Kyrie II verified | 16 / 120 | 286 / 364 | 286 | 78 |
| 8 · BWV 232 sections 06, 13, 14 and 17 verified | 16 / 120 | 290 / 368 | 290 | 78 |
| 9 · BWV 603–612 Christmas Orgelbüchlein verified | 16 / 130 | 300 / 378 | 300 | 78 |

Batch 4 added six works and six playable movements in one new collection. Batch 7 added six partitas with 40 playable movements in another. Batch 9 added the ten Christmas *Orgelbüchlein* chorale preludes (`BWV 603–612`) alongside `BWV 639`, bringing *Orgelbüchlein* to 11 works and 11 playable Tier 1 movements. Each verified movement within an existing gap reduces the backlog by one. The totals include six choruses from the Mass. The other 19 listening positions are outside the listed catalogue. Kyrie II was already playable, so its promotion changed only the Tier 1 count.

## Batch 4 · Six Little Preludes, BWV 933–938

All six CC0 1.0 projects use Studio 4.7.8. The December 15 exports provided the initial comparison. Five MIDI files had clean note pairing. Only BWV 936 matched every written interval immediately. BWV 937 needed separate channels for the reference and BWV 938 needed a correction to the project before re-export.

| Order | BWV · OpenScore ID | Written bars → visits | MIDI attacks | Score-only / MIDI-only | Result or next check |
| --- | --- | ---: | ---: | ---: | --- |
| 4A.1 | 936 · #5737550 | 48 → 96 | 948 | 0 / 0 | Verified against BGA p. 131. All 544 upper and 404 lower intervals match, including four cross-staff notes in mm. 9–10. |
| 4A.2 | 935 · #5737548 | 48 → 96 | 886 | 2 / 34 | Verified against BGA p. 130. Two delayed A4s and 32 additional attacks in mm. 4 and 23 account for the differences. |
| 4B.1 | 934 · #5737547 | 40 → 80 | 704 | 6 / 12 | Verified against BGA pp. 128–129. A♮4 in m. 32 is a silent accidental carrier. The reference plays A♭4. |
| 4B.2 | 933 · #4794827 | 16 → 32 | 776 | 6 / 60 | Verified against BGA p. 128. Checked both tones of four dyads, the combined ornaments in m. 4 and the silent F♯4 carrier in m. 9. |
| 4B.3 | 938 · #5737553 | 50 → 96 | 890 | 14 / 52 | Verified against BGA p. 133. Restored B3 in m. 3, checked nine silent carriers and confirmed the endings on visits 20, 40, 68 and 96. |
| 4C | 937 · #5737552 | 20 → 40 | 958 | 2 / 12 | Verified against BGA p. 132. Studio exported all three voices independently. Checked all releases, the mordent in m. 10 and the turn in m. 19. |

The difference columns retain the original intake counts of distinct performed tick and pitch pairs from the unmodified [attack comparison](../scripts/source-attacks.ts). Shared pairs have matching multiplicities. A cue marked `play=0` in the project can still appear as a note with `notehead=none` in MusicXML. Confirm each occurrence before excluding anything from playback. Preserve the written ornaments and test any treatment of muted notes locally.

The [BWV 937 check](bwv933-938-sources.md#bwv-937) uses physical track, port, channel and pitch for releases. The fresh export preserved all 958 attacks and corrected four releases. Both visits to m. 2 retain the overlapping E4s. On visits 29 and 39 the simultaneous E5s now last 959 and 239 MIDI ticks, matching the tied and untied voices with the usual one-tick release gap.

## Batches 5 and 6 · existing gaps

### 5 · BWV 1048, Brandenburg Concerto No. 3

The [outer movements](bwv1046-1048-sources.md#outer-movements--openscore-5090058) use the direct CC0 OpenScore #5090058 project. The original 11-track export agreed with the three Hauptstimme exports on all 27,391 attacks and releases after rebasing. Rust and the dedication manuscript independently confirm two changes to that shared reading. The verified [II. Adagio](bwv1046-1048-sources.md#adagio-source-and-physical-track-checks) and its explicit movement link are unchanged. Work-only links now start with I.

| Movement | MXL slots | MIDI ticks at 480 PPQ | Evidence and decision |
| --- | --- | --- | --- |
| I | [0,137) | [0,261120) | Verified. Restored D4 in Cello III at m. 11, retained the dotted-quarter G2 with fermata in Cello I at m. 136. Checked 12,429 principal attacks, 28 additional trill attacks and 18 shortened releases. |
| III | [138,186) | [267840,544320) | Verified. Restored C5 in Violin I at m. 15, second compound beat. The 48 written bars give 96 visits and 14,912 attacks. |

Both formats were exported again from one corrected project. The [11-track tests](../test/bwv1048-outer.test.ts) verify each interval, including the two bass lines an octave apart. The ranges above are zero-based and half-open. The 2,856,821-byte original project is archived once and excluded from the compact package. Compared with 4C, the local source archive grew from 10.30 to 13.74 MB. The compressed npm preview grew by 33,034 bytes, from 994,733 to 1,027,767 bytes.

### 6 · BWV 1011, Cello Suite No. 5

[Batch 6 verification](bwv1011-sources.md#batch-6--sounding-pitch-dances) covers three new Tier 1 entries. The original [verits99 #1109671](https://musescore.com/user/13172/scores/1109671) project identifies the lowered string note by note. Studio applies these adjustments to MusicXML and leaves MIDI at fingered pitch. We rebuilt the pitches in the project, checked them against independent editions and exported fresh references. The Prelude remains the default. Its data and those of the Sarabande and Gigue are unchanged.

| Movement | Written records / visits | Main notes / native attacks | Verified reading |
| --- | ---: | ---: | --- |
| Allemande | 38 / 76 | 794 / 884 | Eighth pickups, tied B♭3 in m. 6, full final F2 sixteenth in m. 10 and E♭4 grace in m. 11. |
| Courante | 26 / 52 | 532 / 624 | Two G3s at m. 12 with distinct 480- and 600-tick durations. |
| Gavotte I & II | 62 / 162 | 1,409 / 1,409 | C3 bass, both G3s in II m. 8 and one straight return to I. Stop at Fine. |

The [pitch checks](../test/bwv1011-sounding.test.ts) cover 1,240 written noteheads. The [interval checks](../test/bwv1011-dances.test.ts) cover 2,917 performed attacks and releases at 480 PPQ, including 953 lowered notes. The cello collection now plays 30 of 36 movements.

## Batch 7 · Keyboard Partitas, BWV 825–830

**[BWV 829 · 7/7 verified](bwv829-sources.md).** The corrected two-staff score supplies playback. A separate two-channel export preserves independent releases on unisons. All 9,579 performed intervals passed review, including 185 zero-length notes and six early releases in the original routing.

**[BWV 825 · 6/6 verified](bwv825-sources.md).** A rest in the reference project isolates the six-note Praeludium chord from the Allemande pickup. The playback score contains no spacer. The Menuets share one entry and play I–II–I, with second endings on the return. All 7,959 performed intervals passed review after restoring the final repeats in the Courante, Sarabande and Gigue and separating the unisons.

**[BWV 826 · 6/6 verified](bwv826-sources.md).** The Sinfonia plays once. The Allemande repeats from its own pickup, and the Courante now repeats its second section. The Rondeau follows the 1731 print and plays all 112 bars once. All 8,806 reference intervals match across 563 visits. The verification covers the extended Sinfonia trill and the two upper mordents on tied continuations in the Courante.

**[BWV 827 · 7/7 verified](bwv827-sources.md).** Play the Fantaisie once. Start each dance at its own pickup or first bar. Take the Burlesca endings on separate passes and keep Scherzo independent. The score and four-track reference agree on 9,395 performed intervals over 584 visits. The two-channel export restores 74 zero-length notes and 26 other incorrect releases.

**[BWV 828 · 7/7 verified](bwv828-sources.md).** The Ouverture returns after m. 18, then skips to m. 19 from m. 17 with D5 and E4 still sounding. The second ending covers all nine eighths. The project ends halfway through the Gigue. Restoring mm. 49–96 from the 1731 print brings the full work to 429 written measures and 762 visits. All 13,099 reference intervals are accounted for.

**[BWV 830 · 7/7 verified](bwv830-sources.md).** All three prints confirm cut time (2/2) at the opening of the Toccata. The non-numeric meter appears at the start of the Gigue, slot 356. Exporting its underlying 2/1 preserves eight quarters per bar. Restoring the repeat of mm. 25–52 gives the Gigue 104 visits. Across the partita, 408 score slots expand to 700 visits. The [interval tests](../test/bwv830-intervals.test.ts) verify all 12,661 reference attacks and releases.

All six original Studio 4.7.7 exports had zero orphan releases and at least one zero-length note. The table uses the original project slots and counts before corrections.

| BWV · OpenScore ID | Zero-based section starts, then exclusive end | Original zero-length pairs | Verification result |
| --- | --- | ---: | --- |
| 825 · #6288912 | 0, 21, 61, 123, 151, 191, 207 → 255 | 35 | Complete. All 38 zero-length pairs after repeat restoration and nine early releases are fixed. The Menuets have 76 + 32 + 38 visits. |
| 826 · #41175867 | 0, 91, 125, 151, 175, 287 → 383 | 27 | Complete. Restoring the Courante repeat brings the count to 30. The routed reference fixes all 30 and 15 early releases. |
| 827 · #41177931 | 0, 120, 138, 196, 226, 267, 301 → 353 | 72 | Complete. Restored the sustained unisons at the Courante cadence and removed one duplicate F5 in the Burlesca. All 100 release corrections are verified. |
| 828 · #41179380 | 0, 113, 171, 213, 267, 305, 333 → 381 | 104 | Complete. Closed the second ending and restored the missing Gigue reprise through slot 428. The full control has 120 zero-length pairs and 18 other incorrect releases, all fixed. |
| 829 · #41179629 | 0, 95, 125, 191, 233, 285, 335 → 401 | 185 | Complete. Both B3 releases at m. 39 and all 132 short articulations in the Preambule are covered by interval tests. |
| 830 · #41179776 | 0, 108, 130, 248, 283, 321, 356 → 408 | 80 | Complete. The corrected score exported with the original routing has 85 zero-length pairs and 41 other incorrect releases. The two-channel reference fixes all 126. |

## Batch 8 · Mass in B minor, BWV 232

**Mapping complete.** The [four-part sequence](bwv232-sequence.md) assigns stable IDs to 25 listening positions across 24 files. Sections 07 and 09 each have separate a/b files. The same Osanna score serves 19 and 21, separated by Benedictus. The [playback manifest](../corpus/bwv232/sources.json) lists 03, 06, 10, 13, 14 and 17 in listening order. Section 03 remains the default.

**Score extraction complete.** The [upstream notice](https://github.com/MarkGotham/Hauptstimme/blob/9309b15c44b8e1e8c5ebce5b88173a16f72dd243/README.md#licence) assigns CC0 1.0 to the music and gives no version for the CC BY-SA analysis. The [Mass preparation script](../corpus/bwv232/strip-annotations.mjs) checks the [input hashes and label positions](../corpus/bwv232/audit.json) against external originals. It removed 1,745 labels from each of the MSCZ and MXL sets, along with the annotated thumbnails and analysis metadata. It preserved 15,563 lyric nodes and 3,651 figured-bass nodes. The 24 MIDI files retained their original bytes after checking track names and sung syllables. These counts precede the musical corrections.

**10 · Credo in unum Deum, Tier 1.** Removing 21 labels left 484 lyric nodes. The [source review](bwv232-sources.md) restored an alto A4 tied through the following quarter on *u* in m. 20, corrected soprano I to E♯5 and later F♯5 in m. 31, and moved the tenor’s second *do* to D4 in m. 43. The revised score has 485 lyric nodes. All 1,186 note intervals were checked across eight tracks and 45 measures. Open `?work=bwv232&movement=credo-in-unum-deum`.

**03 · Kyrie eleison II, Tier 1.** The [revised score](../corpus/bwv232/kyrie-ii.mxl) removes four hidden, muted C♯4 placeholders. Bassoon and vocal bass rest throughout mm. 15 and 20. In m. 12 the second oboe d’amore and second violin each play a 24-note trill, adding 46 attacks to the 3,051 principals. In m. 56 both parts double the alto on sounding F♯4. The [interval tests](../test/bwv232-kyrie-intervals.test.ts) check all 3,097 ornamented intervals across 13 tracks and 59 bars.

The [source review](bwv232-sources.md) corrected three syllable spellings and five syllabic tags while retaining all 603 lyric nodes and 284 figured-bass nodes. The [score-only control](../corpus/bwv232/Bach_BWV.232_03.mxl) preserves the original Schema v1 fixture after removal of 48 theme labels. Both `?work=bwv232` and `?work=bwv232&movement=kyrie-eleison-ii` still select Kyrie II.

**06, 13, 14 and 17 · Tier 1.** The [score review](bwv232-sources.md) accounts for 1,353 early releases in the Studio MIDI files. Studio halves the staccato notes in 13 and shortens affected traverso notes to 95% in the other three choruses. The player retains the written durations in all four.

| Section | Shortened releases | Verified reading |
| --- | ---: | --- |
| 06 · Gratias agimus tibi | 204 | The bass separates *agimus* and *tibi* in m. 11. The continuo plays D3 and A3 together in m. 28. |
| 13 · Et incarnatus est | 114 | Both violins begin m. 31 on F♯5 in place of G5. The continuo slur over F♯3–G3 returns in m. 46. |
| 14 · Crucifixus | 216 | The first traverso plays C5 in place of E5 on the third half note of m. 21. |
| 17 · Confiteor – Et expecto | 819 | All 251 bars share one timeline. The Adagio begins in m. 121, the first *Et expecto* in m. 123 and the Vivace e Allegro in m. 147. |

### Next verification tasks

1. **Check the scoring of 11, Patrem omnipotentem.** The ten-part export omits three trumpets and timpani that play in the [BGA print](bwv232-sequence.md#ii--symbolum-nicenum). Establish a source for these lines before admission.
2. **Resolve import and release blockers.** Of 24 exports, 23 have clean MIDI pairing and 21 import as supplied. Section 04 has 12 zero-length pairs. Check the missing figure in 01 (P14 m. 14), the duration between figure changes in 02 (P4 m. 22) and the unsupported playback direction in 07a (P7 m. 1). Use the [alternate scan for 09b](bwv232-sequence.md#i--missa) when reviewing mm. 60–64.

## Remaining backlog

The four new choruses expand the catalogue and leave 78 listed movements pending. The first four groups account for the 23 with December candidates.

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
| `intake-2026-12-24-christmas.json` | 4.7.8 `f40e076` | 12 | `2638a0b34211bc2bd59a5612bf6b63f6c49e648a68141836deb1efc2aea369ac` |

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
