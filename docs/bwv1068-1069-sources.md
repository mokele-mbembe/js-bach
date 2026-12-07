# BWV 1068–1069 orchestral-suite source audit

Wave 2 Batch 3B registers the last two suites. The four suites now have 24 ordered movements in the catalogue. Tier 1 here requires a redistributable original-ensemble edition, an independently checked printed score, exact per-track MIDI accounting, and clean 48 kHz playback.

| Work | Listed | Tier 1 | Pending |
| --- | ---: | ---: | ---: |
| BWV 1066 | 7 | 2 | 5 |
| BWV 1067 | 7 | 0 | 7 |
| BWV 1068 | 5 | 1 | 4 |
| BWV 1069 | 5 | 0 | 5 |
| Total | 24 | 3 | 21 |

The brass and timpani writing belongs to the outer movements of BWV 1068 and the full ensemble of BWV 1069. For future candidates, verify the written D-trumpet interval (+2 semitones) against the sounding tracks. Verify that the timpani's written C3/G2 sounds D3/A2 (MIDI 50/45). A concert-pitch export must preserve the same sounding pitches without applying that interval twice.

### BWV 1068 Air

The adopted [PDMX v9](https://zenodo.org/records/15571083) pair is [MuseScore #2970446, EddAlfred](https://musescore.com/user/11316911/scores/2970446), revision `4798346`. The archived PDMX row and metadata mark it [Public Domain Mark 1.0](https://creativecommons.org/publicdomain/mark/1.0/) with `license_conflict=False`. The MusicXML identification has no `<rights>` declaration. The native MusicXML and MIDI are used byte for byte, with no preparation recipe or source edits.

| Archive member | SHA-256 |
| --- | --- |
| `mxl/5/47/QmfUU6ntFtMcXuS93cg8Q8H4fZ2caBgjBhQWjBnbGn3nxm.mxl` | `a650c7964becbc3ab38a892b6b95b0fd7c1b84a89a0f321bee4b0f6d391b02b4` |
| `mid/5/47/QmfUU6ntFtMcXuS93cg8Q8H4fZ2caBgjBhQWjBnbGn3nxm.mid` | `748b4f2f9c67401b7c5793509a28e54881a57c5eed28ec0163f6a6e9a1534da5` |
| `metadata/7/2970446.json` (audit only) | `955477ed74d1a54aadde4313fc9a41e69bb3f6ad1ce0e31de8e84ae0ea3e0e1b` |

[Dörffel, BGA Vol. 31.1 (1885), pp. 54–55](https://s9.imslp.org/files/imglnks/usimg/3/3b/IMSLP01468-BWV1068.pdf#page=15) shows four lines in common time and D major. The original parts are Violino I, Violino II, Viola and Continuo, starting on F♯5, D5, A4 and D3. The source's `Violoncello` is the single written continuo bass, without a separately realized keyboard part. Both the source and the print close with the four half notes D5, F♯4, A3 and D2. The PDMX pair omits the terminal fermata signs printed by Dörffel. The source uses 42 BPM.

The print's first strain uses alternate endings in mm. 6–7. The selected edition writes that strain out across source mm. 1–12. Source mm. 1–6 correspond to BGA mm. 1–6, source mm. 7–11 to BGA mm. 1–5, and source m. 12 to BGA m. 7. The source retains the second-strain repeat, its mm. 13–24 corresponding to BGA mm. 8–19. Thus its 24 written bars yield the same 36 played bars as the 19-bar layout in Dörffel. The source consolidates curved same-pitch pairs into single durations in Violin II at BGA mm. 6 and 7 (A4) and in Viola at mm. 3 (D♯4), 4 (B3) and 18 (A4). The corresponding combined durations agree. The embedded repeat and full track releases end at the same musical bar, with final MIDI note-offs at tick 69,119 and end-of-track at 69,120 on all four tracks (480 PPQ).

The higher-priority [CC0 pair #4013426, Jyel](https://musescore.com/user/6956301/scores/4013426) (revision `6526736`, no PDMX or embedded MusicXML rights conflict) reproduces the printed 19-bar repeat layout, but its MIDI reproduces four pitch deviations in its own score. Each row below was checked against the indicated BGA system and the independent [Bach-Gesellschaft-based Mutopia #242](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=242) engraving. Mutopia #242 is CC BY-SA 3.0 and was used only as comparison evidence. The offset is measured from the start of the BGA bar on a 480 PPQ grid.

| BGA bar and part | Offset | Dörffel, Mutopia and #2970446 | #4013426 |
| --- | ---: | --- | --- |
| m. 9, Viola, p. 55 system 1 bar 1 | 360 | F♯4 (66) | G4 (67) |
| m. 11, Viola, p. 55 system 1 bar 3 | 480 | G4 (67) | F♯4 (66) |
| m. 13, Viola, p. 55 system 2 bar 1 | 1,680 | E4 (64) | F♯4 (66) |
| m. 18, Violin I, p. 55 system 3 bar 3 | 720 | B4 (71) | D5 (74) |

The raw #4013426 MXL and MIDI hashes are `976675c29d0794d1b4b58977505f45ae375e728b83079b04c0a264785d68677f` and `ce9902ccfaf98f5ab64ca8d79a604540dbb25c32c99c59f56cd57e78fad1c826`. Its metadata hash is `8f7db542e1da0975d4b9d25eeca6c118a6b5d62dd0dfd831b1f794e898e12a36`. It also rearticulates some notes that the print connects, including Violin II's opening D5 across mm. 1–2. In an independent MIDI check for #2970446, we compared a single traversal of each printed bar to Mutopia's written-once per-part MIDI. Mutopia contains every #2970446 principal attack at its written position. The comparator's extras are its three anticipated Violin I graces, four same-pitch rearticulations (Violin II mm. 6–7 and viola mm. 3–4) and a Viola E4 onset from playing the second ending immediately after the first in a written-once export.

#### Track and ornament verification

| Physical part | Native track, channel (zero-based) | Performed principal attacks | Native attacks and releases | Accounting |
| --- | --- | ---: | ---: | --- |
| P1 · Violin I | 0, 0 | 276 | 288 | Six attacks added by appoggiaturas, six by two trills. Six principal attacks delayed. |
| P2 · Violin II | 1, 3 | 198 | 204 | Six attacks added by two trills. |
| P3 · Viola | 2, 6 | 210 | 210 | Exact. |
| P4 · written continuo bass | 3, 10 | 283 | 283 | Exact. |
| Total | | 967 | 985 | Zero unexplained positions, counts, or releases. |

The pooled baseline has 959 distinct written attack positions. The strict comparison uses each physical track before pooling. The six Violin I appoggiaturas are the two printed in BGA m. 2 and the one in m. 13, each performed twice. The unslashed graces in #2970446 take exactly half the written principal duration in its MIDI. Every grace releases one tick before the delayed principal, whose release is one tick before the principal's notated end. By comparison, the slashed #4013426 graces delay each principal by 15 ticks. All positions below are native performed MIDI ticks at 480 PPQ.

| BGA bar, source bar | Grace pitch at written principal onset | Delayed principal |
| --- | --- | --- |
| m. 2, source m. 2 | F♯5 at 2,400 | E5 at 2,460 |
| m. 2, source m. 2 | B4 at 3,360 | A4 at 3,600 |
| m. 2, source m. 8 | F♯5 at 13,920 | E5 at 13,980 |
| m. 2, source m. 8 | B4 at 14,880 | A4 at 15,120 |
| m. 13, source m. 18 first pass | F♯5 at 32,640 | E5 at 32,700 |
| m. 13, source m. 18 second pass | F♯5 at 55,680 | E5 at 55,740 |

The trills in BGA m. 19 (source m. 24) add three singleton native attacks to each unchanged principal. Each native note releases one tick before the next attack in the trill.

| Part | Trill anchor | Native MIDI-only attacks |
| --- | --- | --- |
| Violin I | C♯5 at 44,880 | D5 at 44,910, C♯5 at 44,940, D5 at 44,970 |
| Violin I | C♯5 at 67,920 | D5 at 67,950, C♯5 at 67,980, D5 at 68,010 |
| Violin II | G4 at 44,640 | A4 at 44,670, G4 at 44,700, A4 at 44,730 |
| Violin II | G4 at 67,680 | A4 at 67,710, G4 at 67,740, A4 at 67,770 |

The MusicXML source feature inventory reports zero unreviewed fields. The tight grace and trill exceptions apply only to the reference MIDI comparison. Playback uses the unchanged written note grid and preserves the existing policy for grace-note and trill realization.
### BWV 1068 outer movements

Dörffel's 1885 Bach-Gesellschaft Vol. 31.1 edition prints ten orchestral lines in each of these movements: three trumpets, timpani, two oboes, two violins, viola and continuo. The p. 40 fanfare has no key signature in the trumpet or timpani staves, against two sharps in the oboe and string staves. The timpani starts on written C3 and moves to G2 in the third bar. An export retaining the written pitches must sound D3 and A2 (MIDI 50 and 45) with the D/A tuning. A candidate already exported at concert pitch needs no second projection. MIDI 38 is D2 and supplies different evidence from the printed upper note. Check the three D-trumpet lines for the same written-to-sounding distinction, with written C sounding D. The BGA file SHA-256 is `d90babc9921805d1a05f4e82f880299f87785559c808bdd0a2036d0c41026fa5`. [1885 BGA score, p. 40](https://s9.imslp.org/files/imglnks/usimg/3/3b/IMSLP01468-BWV1068.pdf#page=1)

| Movement | BGA pages | Finding |
| --- | --- | --- |
| Ouverture | [40–54](https://s9.imslp.org/files/imglnks/usimg/3/3b/IMSLP01468-BWV1068.pdf#page=1) | **Tier 3 pending.** The first and second endings on p. 42 lead to the fast section (`vite`, printed duple meter `2`) and the segno at the next system. Common time returns on p. 52. The closing first ending directs the return to the segno and the second closes the movement on p. 54. Public-domain PDMX #4858115 has 25 bars for soprano recorder, C trumpet and two organs. No eligible digital pair for the ten orchestral lines and the full form was verified. |
| Gavotte I & II | [55–59](https://s9.imslp.org/files/imglnks/usimg/3/3b/IMSLP01468-BWV1068.pdf#page=16) | **Tier 3 pending.** Both cut-time dances have two reprises, with `Gavotte I. da Capo` at the end of II on p. 59. CC0 #5935018 uses four recorders and viola da gamba. CC0 #1068956 uses three harpsichords. The original-brass and timpani lines and their track-level evidence are still needed. |
| Bourrée | [59–61](https://s9.imslp.org/files/imglnks/usimg/3/3b/IMSLP01468-BWV1068.pdf#page=20) | **Tier 3 pending.** Check the opening pickup and first reprise on p. 59 and the second reprise on p. 61 against the original ten-line scoring. The redistributable arrangements found in the search do not supply the physical brass, timpani, oboe and string tracks. |
| Gigue | [61–65](https://s9.imslp.org/files/imglnks/usimg/3/3b/IMSLP01468-BWV1068.pdf#page=22) | **Tier 3 pending.** Check the 6/8 pickup, first reprise at the p. 62/63 boundary, and second reprise and final fermata on p. 65. Fritz Brodersen's orchestral MusicXML/MIDI is CC BY-NC 3.0. Paul-Gustav Feller's orchestral engraving is a CC BY-NC 4.0 PDF. |

The PDMX v9 title and work-number screen identified 28 rows for inspection, including three with license conflicts. Whole-suite labels did not establish ensemble completeness. [PDMX #591271](https://musescore.com/user/38235231/scores/591271) is a 25-bar wind quartet with oboe, oboe d'amore, English horn and bassoon. [#4818099](https://musescore.com/user/38235231/scores/4818099) is a 37-bar flute, B-flat clarinet and piano arrangement. The licenses for [#4858115](https://musescore.com/user/23616696/scores/4858115), [#5935018](https://musescore.com/user/91809/scores/5935018) and [#1068956](https://musescore.com/user/13172/scores/1068956) were checked against the archived PDMX records. The part lists above come from their actual MXL files. [PDMX v9](https://zenodo.org/records/15571083)

The [IMSLP work page](https://imslp.org/wiki/Orchestral_Suite_No.3_in_D_major,_BWV_1068_(Bach,_Johann_Sebastian)) lists the Dörffel print and surviving original parts as public-domain witnesses. Brodersen's complete MusicXML is #254645. His MIDI files for the four outer movements are #208792 and #208794–#208796. The score and MIDIs are CC BY-NC 3.0. Gouin's CC BY-SA 4.0 MIDI files accompany a two-keyboard arrangement. Mutopia lists [#461](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=461), [#1534](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1534) and [#242](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=242) for Air only. The published [OpenScore Orchestra catalogue](https://fourscoreandmore.org/openscore/orchestra/) lists BWV 232, 1048 and 1049 among its Bach scores and provides no BWV 1068 or BWV 1069 entry.

For manual acquisition, the [MuseScore set by user 3414606](https://musescore.com/user/3414606/sets/4376361) lists twelve-part versions of all four outer movements with trumpet, timpani, oboe and strings. The 12-part model also names harpsichord. Request the original downloaded score and MIDI only after confirming that the uploader permits redistribution under an eligible license. Then compare all orchestral lines and any separately written-out continuo realization with Dörffel and verify every physical MIDI track, including all reprise and return boundaries. The listing alone provides neither a licensed pair nor proof of the MIDI pitches.
## BWV 1069 · Orchestral Suite No. 4

The [Dörffel BGA score, Vol. 31.1, pp. 66–95](https://s9.imslp.org/files/imglnks/usimg/d/d7/IMSLP01469-BWV1069.pdf) gives the original ensemble as three trumpets, timpani, three oboes, bassoon, two violin parts, viola and continuo. Page 66 begins with three key-signature-free trumpet staves against the two-sharp wind and string parts. Match the written C of a D trumpet to sounding D before comparing with MIDI. Apply MusicXML `chromatic=2` to a written-pitch export and verify that a concert-pitch export has already applied this projection. The timpani staff opens with written C3 and reaches written G2 in the fourth full bar. In D/A tuning these sound D3 (MIDI 50) and A2 (MIDI 45). An unpitched export cannot verify these attacks. Check any D2 export for an octave discrepancy.

| Movement | Dörffel BGA | Decision and evidence |
| --- | --- | --- |
| Ouverture | pp. 66–82 | Tier 3 pending. Check the opening brass and timpani attacks, the alternate endings and 9/8 entry at p. 68, the return to common time on p. 80 and the closing alternate endings on p. 82. The Brodersen engraving and matching MIDI are CC BY-NC 3.0. The Gardner abridgement omits 9/8. |
| Bourrée I & II | pp. 83–86 | Tier 3 pending. Bourrée II has wind and string lines with an active bassoon and silent brass and timpani. Its closing instruction returns to Bourrée I. The readily identifiable original-ensemble MIDI and Capella pair is CC BY-NC 3.0. |
| Gavotte | pp. 87–88 | Tier 3 pending. Check the half-bar pickup, the repeat at the opening of the second section and at its close, and the brass and timpani in the opening and final cadence. No eligible same-edition orchestral pair was found. |
| Menuet I & II | pp. 89–92 | Tier 3 pending. PDMX #6322388 has one piano part. In Dörffel, Menuet I uses the woodwinds and strings, Menuet II is a trio for two violins, viola and continuo, and both dances have first and second endings. Preserve the return to Menuet I after the trio. |
| Réjouissance | pp. 92–95 | Tier 3 pending. Check the full ensemble opening, sectional repeat on p. 93 and closing fermata. No eligible same-edition orchestral pair was found. |

### Candidates and follow-up

- [PDMX v9](https://zenodo.org/records/15571083) yielded one relevant BWV 1069 result, Mario de Janeiro's [#6322388](https://musescore.com/user/12693251/scores/6322388). The dataset marks it CC0 1.0 and its 33-measure MusicXML has one `Klavier` part. The other result for the number 1069 is an unrelated jig.
- The [IMSLP work page](https://imslp.org/wiki/Orchestral_Suite_No.4,_BWV_1069_(Bach,_Johann_Sebastian)) lists Fritz Brodersen's Capella files (#208864) and five orchestral MIDI files (#208853–208857) under CC BY-NC 3.0. Herbert Straus Gardner's CC BY-SA 4.0 Ouverture (#544707) is an abridged PDF with no 9/8 section and the corresponding synthesized media (#544720) is MP3. Pierre Gouin's CC BY-SA 4.0 files are for two harpsichords. The historical scans provide independent note evidence.
- The [lmwhitelock MuseScore set](https://musescore.com/user/3414606/sets/4376361) lists candidate movement engravings. The [Ouverture](https://musescore.com/lukemossman/orchestral-suite-no-4-in-d-major-1) and [Bourrée](https://musescore.com/user/3414606/scores/4453121) show all rights reserved. The [Catboy2001 Réjouissance](https://musescore.com/user/27069094/sets/7728817) is a thirteen-part lead whose license and matching MIDI would need confirmation. No eligible original-ensemble pair was identified in the screened [Mutopia Bach index](https://github.com/MutopiaProject/MutopiaProject/tree/master/ftp/BachJS) or [OpenScore collections](https://fourscoreandmore.org/openscore/).
- The next candidate needs editable score and native reference MIDI from the same edition, with explicit redistribution permission for both. Seek an independent engraving or an explicit eligible release from its editor. Keep each sounding physical part auditable. Verify brass and timpani pitches in the Ouverture, Gavotte and Réjouissance, and confirm the quiet instrumental sections and da capo structure in the paired dances against the printed score.

No score or MIDI files from these candidates were admitted. Physical-track comparison and PCM measurements therefore have no BWV 1069 playback asset to evaluate in this batch.
