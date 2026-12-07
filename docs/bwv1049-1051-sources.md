# Brandenburg Concertos, BWV 1049–1051

Wave 2 Batch 2B registers Concertos 4–6 in the order of Bach's dedication. The independent edition is Wilhelm Rust's 1871 Bach-Gesellschaft Ausgabe, Vol. 19, plate B.W. XIX. Bar references are local to the printed movement unless an upstream measure number or an absolute native MIDI tick is specified. The 1721 dedication manuscript, Am.B. 78, serves as a second witness for disputed notes. [Rust edition](https://imslp.org/wiki/Special:ImagefromIndex/773258) · [Dedication manuscript](https://imslp.org/wiki/Special:ImagefromIndex/758684) · [Batch 2A audit](bwv1046-1048-sources.md)

## Verification standard

The physical-track verifier locks one score part per native MIDI track, compares each onset and its multiplicity, and rejects missing principal pitches or unmatched releases. A realized ornament requires an explicit native tick, sounding pitch and unique written anchor in the same part. The approved, counted extras remain in the original MIDI and do not become added notes in Score IR. Source inventory defers the exact printed paths for `pp`, `mf`, `ff` and dashed continuation lines. Their unknown children and attributes still require review.

## Full collection

| Work | Playable / listed | Batch decision |
| --- | ---: | --- |
| BWV 1046 · Concerto No. 1 | 2 / 4 | I and II verified in Batch 2A. |
| BWV 1047 · Concerto No. 2 | 0 / 3 | The candidate trumpet and slow-movement pitches still need a clean source pair. |
| BWV 1048 · Concerto No. 3 | 1 / 3 | II verified in Batch 2A. |
| BWV 1049 · Concerto No. 4 | 0 / 3 | I has a recorder pitch discrepancy. II and III also have bad native MIDI releases. |
| BWV 1050 · Concerto No. 5 | 0 / 3 | PDMX adds keyboard notes. Mutopia III has a conflicting flute note and a conversion blocker. |
| BWV 1051 · Concerto No. 6 | 2 / 3 | I and III verified in Batch 2B. II awaits a reviewed original-meter reference. |

## BWV 1049 · Brandenburg Concerto No. 4 in G major

Rust's score presents nine lines: principal violin, two *Flûtes à bec*, two ripieno violins, viola, violoncello, violone and continuo. The Allegro opens in 3/8 on p. 85, the Andante in E minor and 3/4 on p. 106, and the Presto in G major and cut time on p. 110. Their written closing cadences are on pp. 105, 109 and 124 respectively. No reprise or da capo changes the playback sequence. [Rust, BGA Vol. 19, IMSLP #02042](https://s9.imslp.org/files/imglnks/usimg/8/8d/IMSLP02042-BWV1049.pdf)

| Movement | BGA and physical-MIDI audit | Decision |
| --- | --- | --- |
| I. Allegro | Source mm. 1–427 end at the printed p. 105 cadence, a G-major chord with a quarter-note fermata and an eighth rest on each stave. All 8,944 principal attacks have a matching physical-track attack and multiplicity. At m. 162, however, Rust p. 92 and Bach's dedication autograph both mark G♯5 under the first recorder's trill. #5855137 writes G5 and plays MIDI 79 at native tick 116,160. The return to the principal at tick 116,580 is also G5. | Tier 3 pending |
| II. Andante | Rust p. 106 opens a full 3/4 bar, including the rising continuo E2–E3–E4 and the upper voices' quarter rests. The full candidate misplaces its 3/4 change after the initial Andante material in source m. 428. There are 36 unmatched native releases in this section, beginning with A5 at native tick 326,880 (source m. 14) on the principal and first ripieno violin tracks. | Tier 3 pending |
| III. Presto | The opening quarter rests before the cello and continuo figures on Rust p. 110 are absent from the candidate's opening. Rust p. 124 ends each part under a fermata, while candidate m. 244 is an all-rest bar. The native reference has 42 unmatched releases in this section, beginning with A4 at native tick 478,560 (source m. 35) on the principal and first ripieno violin tracks. | Tier 3 pending |

### Allegro boundary and track evidence

Verits99's [MuseScore #5855137](https://musescore.com/user/13172/scores/5855137) is marked CC0 in PDMX v9, with `license_conflict=False`. The score contains no internal `rights` statement. The nine physical MIDI tracks follow the written part order. Both recorder parts are at concert pitch. The D-violone opening is already written an octave below the cello in this digital source, and native track 7 starts at G2 (43) while cello and continuo start at G3 (55). Applying a second octave shift would disagree with the native witness. [PDMX v9 archive](https://zenodo.org/records/15571083)

| Original PDMX v9 member | SHA-256 |
| --- | --- |
| `mxl/0/55/QmaYxGJNWezJD9VZ89n8eNirEZXg1x4WMEaahVqU34We3q.mxl` | `0692151826609b68032863faeabbe876618128bfead97859fd7bed39054187ec` |
| `mid/0/55/QmaYxGJNWezJD9VZ89n8eNirEZXg1x4WMEaahVqU34We3q.mid` | `6751028dbfcb1fc05a84b07685ae8e30d7649be15082c29f7386f817c8fd42ca` |
| `metadata/6/5855137.json` | `06430d36a7335267deacad794e79daa3353044f388975cafc842786369e2f042` |

The winding-down bass belongs to the **Andante**. The Allegro's last chord attacks at tick 306,720 and releases on all nine native tracks at 307,199 (480 PPQ). Its printed end is tick 307,440. At that exact boundary the cello, violone and continuo attack E in source m. 428. Their next E notes at tick 307,920 and the viola's simultaneous E4 release at 309,839. The first Andante bar and its notation and tempo are independently visible on Rust p. 106. The late Andante label at indexed tick 308,160 would pull those entries into the wrong movement. Using the printed boundary keeps the Allegro's entire release stream on the original tracks and excludes the Andante attacks.

| Written part | Zero-based MIDI track | Principal attacks in Allegro | Extra ornament attacks |
| --- | ---: | ---: | ---: |
| Principal violin | 0 | 1,870 | 5 |
| Recorder I | 1 | 1,210 | 8 |
| Recorder II | 2 | 1,245 | 8 |
| Ripieno violin I | 3 | 840 | 0 |
| Ripieno violin II | 4 | 827 | 0 |
| Viola | 5 | 685 | 0 |
| Violoncello | 6 | 830 | 0 |
| D violone | 7 | 483 | 0 |
| Continuo | 8 | 954 | 0 |

The nine-track comparison has 6,977 distinct pooled onset positions, 8,944 principal occurrences, zero missing principal attacks and zero shared count gaps. The 21 extra attacks cluster within five written trill spans. The first violin's D♯5 trill in m. 156, Recorder II's A4 trill in m. 160, Recorder I's A5 trill in m. 184 and Recorder II's C♯6 trill in m. 291 are visible at Rust pp. 92, 92, 93 and 99. The trill at Recorder I m. 162 is the substantive disagreement. Rust p. 92 puts a sharp on the second G5, and the dedication autograph shows the same sharp immediately before the marked note (IMSLP PDF p. 9). The first G5 at tick 115,920 is natural. #5855137 leaves the second G natural and uses MIDI 79 for its principal at 116,160, its alternations at 116,279 and 116,399, and its returning thirty-second note at tick 116,580. Those differences are written pitch errors, so none of the 21 extra attacks were approved as admission exceptions. The four standalone `<pp/>` glyphs in ripieno violins I/II at mm. 235 and 251 carry ordinary static `sound dynamics="36.67"` values. They are separate from the pitch blocker. [Bach's dedication autograph, Am.B. 78, IMSLP #247189](https://s9.imslp.org/files/imglnks/usimg/a/af/IMSLP247189-PMLP82081-D_B_Am._B._78_%28BWV_1049%29.pdf#page=9)

### Candidate recovery

The [pinned Hauptstimme repository](https://github.com/MarkGotham/Hauptstimme/tree/9309b15c44b8e1e8c5ebce5b88173a16f72dd243/data/Bach%2C_Johann_Sebastian/Brandenburg_Concerto_No.4%2C_BWV.1049) provides the OpenScore movements as separate MXL and MSCZ files. There is no native MIDI on that revision. The MXL files distinguish CC0 on the score from CC BY-SA on annotations. The OpenScore project's published CC0 policy covers the scores. PDMX's rows for all three OpenScore MuseScore IDs have an unresolved `license_conflict=True`. Verify the license of any new authorized download and its matching native MIDI directly from the uploader before redistribution. [Hauptstimme license](https://github.com/MarkGotham/Hauptstimme/blob/9309b15c44b8e1e8c5ebce5b88173a16f72dd243/README.md#license) · [OpenScore policy](https://fourscoreandmore.org/openscore/)

| Candidate | Pinned MXL SHA-256 | Evidence to resolve before admission |
| --- | --- | --- |
| [I, #5382627](https://musescore.com/openscore-transcriptions/scores/5382627) | `caaea72f821ba33825e0adac509992e9d2cfd10e23b6b7be8ffbed67ba2aae3e` | The pinned score also writes G natural at the m. 162 trill. Verify that the freshly downloaded engraving and same-edition MIDI use the autograph's sharp and end on the m. 427 ensemble fermata. |
| [II, #5382630](https://musescore.com/openscore-transcriptions/scores/5382630) | `a96022ed61eb5444ad05a19145b1849abcb8e7da9a2137e507e150a67a116952` | The pinned score has 71 bars, with the printed E2–E3–E4 opening and B2 ending instead of combined-export spillover. Check the nine-track native note pairing, including the principal and ripieno violin releases near the PDMX m. 14 failure. |
| [III, #5382631](https://musescore.com/openscore-transcriptions/scores/5382631) | `a6a202fb0f051e2e0b947e88c4a0e01a68cfa45883a540569403b1cb6aaa5145` | The pinned score restores the first quarter rest and the terminal fermata on written G2 in the continuo. Verify corresponding native timing, the six string and bass tracks affected in the full PDMX export, and onset multiplicity through the shared cadence. |

The release checks above treat the nine physical tracks separately. Overlapping simultaneous pitches on different tracks do not excuse a missing note or pair an otherwise orphaned release.

## BWV 1050 · Brandenburg Concerto No. 5 in D major

Rust prints six separate orchestral lines (traverso, principal violin, ripieno violin, ripieno viola, cello and violone) and a two-staff concertato harpsichord. The D-major first Allegro is on pp. 127–148, the B-minor trio Affettuoso on pp. 149–151, and the D-major 2/4 finale on pp. 152–164. The trio has written flute, principal violin and both keyboard staves. The complete edition is IMSLP #2043, SHA-256 `d65ac88d7aa2c8c78401af87596ed6abb3d42d9bbf1228b7b4d87657cca0360e`. [Wilhelm Rust, BGA Vol. 19 (1871)](https://s9.imslp.org/files/imglnks/usimg/e/ed/IMSLP02043-BWV1050.pdf)

| Movement | Decision | Native reference and independent print check |
| --- | --- | --- |
| I. Allegro | Tier 3 pending | #5859127 has all 227 measures and the extended cadenza, including independent left and right source lines and 109 right-hand attacks printed on the lower staff in its cadenza. Rust p. 141 identifies the keyboard solo and pp. 145–147 show the changing staff positions and triplet groups. At m. 1, however, Rust p. 127 shows the single opening upper-staff chord, then blank accompaniment space. The digital source plays additional F♯4 and A4 on the second eighth of quarter beat 2 on the right-hand track. Its inserted accompaniment shares its native MIDI and cannot be resolved by a movement cut. |
| II. Affettuoso | Tier 3 pending | Rust p. 149 says *Affettuoso* and prints full rests on the cembalo upper staff in mm. 1–4, followed by the written entrance at m. 5. #5859127 adds F♯4–B4 and an inner D4 on m. 1's first beat, played on the native right-hand track. It also gives two simultaneous MusicXML tempos at m. 1, the word *Adagio* with tempo 71 and a quarter-note metronome direction with tempo 60. The native clock starts this movement at 437,760 ticks with 1,000,000 µs/quarter (60 BPM). The preceding full-bar separation begins at tick 435,840 with 750,000 µs/quarter (80 BPM). |
| III. Allegro | Tier 3 pending | Rust p. 152 shows full rests on the cembalo upper staff in mm. 1–10 and its fugal entry at m. 11. PDMX #5859127 inserts a D5–F♯5 upper-staff chord on the second beat of m. 9. Mutopia #548 correctly has ten opening rests there, preserves the A–B–A sections and ends in an ensemble fermata as on Rust p. 164. Its reference is complete, but in m. 36 it gives the traverso D5 where Rust p. 153 prints B4 in unison with the principal violin. The LilyPond-to-MusicXML path also fails the measure structure check. |

### Same-edition evidence

PDMX v9 identifies verits99's #5859127 as CC0 1.0 with `license_conflict=False`. There is no conflicting `rights` node. The original 586-bar, seven-part score contains no MusicXML transposition declarations. Its native reference has eight note tracks at 480 PPQ. Zero-based tracks 0–5 follow the printed orchestral parts. Track 6 follows the cembalo's source voices 1–2 (including 109 lower-staff notes in voice 1). Track 7 follows voices 5–6. Grouping by staff position swaps those 109 attacks, despite a valid aggregate comparison. The candidate's D violone is independently tracked and gives the 16-foot sounding register relative to the cello in the finale's bass unisons. [PDMX v9](https://zenodo.org/records/15571083) · [CC0 declaration](https://creativecommons.org/publicdomain/zero/1.0/) · [MuseScore #5859127](https://musescore.com/user/13172/scores/5859127)

| PDMX movement (local bars) | Native MIDI window, 480 PPQ | Principal attacks per track in original order | Remaining native differences |
| --- | --- | --- | --- |
| I. Allegro (227) | `[0,435840)` | 1,101 / 1,624 / 1,087 / 869 / 751 / 492 / 3,827 / 2,033 | One B4 grace attack in m. 65, native tick 122,880, track 6. |
| II. Affettuoso (49) | `[437760,531840)` | 341 / 295 / 0 / 0 / 0 / 0 / 639 / 436 | One traverso D5 grace attack at m. 6, local tick 10,560, track 0. The duplicate score tempo was isolated for diagnosis using the 60 BPM value confirmed by the native file. |
| III. Allegro (310) | `[532800,830400)` | 1,032 / 1,033 / 603 / 468 / 417 / 311 / 2,040 / 1,476 | No attack or multiplicity gap against the same-source score. |

All eight note tracks start and finish each indicated window without a release crossing the cut. The table counts note occurrences, including multiplicity at coincident attacks. These observations establish the digital edition's internal consistency. The audible additions still prevent its use as a reference pair for the advertised BGA score.

| Original v9 archive member | SHA-256 |
| --- | --- |
| `mxl/11/49/QmTVCXiYukF3UASskwpr5CxUt5RPWTYhQDe2ERSC36e1Zs.mxl` | `c44e1c8e107ac3550f751bfae894bbf45d99ce5370eb6522d479b442c40fbfe4` |
| `mid/11/49/QmTVCXiYukF3UASskwpr5CxUt5RPWTYhQDe2ERSC36e1Zs.mid` | `6d57b6e19d478987229cd0adfc6a6f8cae240928dcef1a1509f830c1a3739f06` |

### Mutopia #548 conversion

Joshua Koo's finale, updated by Joram Berger, states Public Domain in the source header and credits Bach-Gesellschaft. The pinned `score.mid` has a conductor track at index 0 and eight note tracks at indices 1–8 (two independent cembalo tracks). In order they have 974 / 977 / 601 / 468 / 419 / 310 / 1,309 / 948 attacks, totaling 6,006 at 384 PPQ, with paired releases throughout. The main section returns through the source's unfolded alternative construction. The cembalo source explicitly switches staff for individual notes and carries figured-bass/extender instructions. The MIDI track names identify the upper and lower staff contexts, and four right-hand written segments move down and 111 left-hand written segments move up in the score event trace. [Mutopia #548](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=548) · [Native LilyPond archive](https://www.mutopiaproject.org/ftp/BachJS/BWV1050/brand5-3/brand5-3-lys.zip) · [Native MIDI archive](https://www.mutopiaproject.org/ftp/BachJS/BWV1050/brand5-3/brand5-3-mids.zip)

The original score re-rendered in LilyPond 2.26.0 with a single layout-command migration (`compressFullBarRests` to `compressMMRests`) matches the note-on and note-off multisets of all eight pinned native tracks at 384 PPQ. This check confirms the LilyPond score's interpretation and identifies the m. 36 difference upstream of any MusicXML export. Rust p. 153, second system, fourth measure, prints B4 and then E5 in both traverso and principal violin. The same two pitches appear in both staves in the dedication manuscript, Am.B. 78, scan p. 27 (SHA-256 `71e24693025e6f3b29a5053f4a78ca2c32b7aa3bf67592f1beaf455926f6931b`). Mutopia's `flute.ly` line 66 instead encodes D5 and E5, confirmed as MIDI 74 at tick 26,880 on zero-based track 1. Its principal violin keeps the printed B4 on track 2. PDMX agrees with Rust at that pitch but still contains the editorial realization described above. [Bach’s dedication manuscript, scan p. 27](https://s9.imslp.org/files/imglnks/usimg/1/17/IMSLP247190-PMLP82083-D_B_Am._B._78_(BWV_1050).pdf#page=27)

The eight-staff python-ly 0.9.10 conversion probe generated 532 measure slots, including a first-part measure with no timed content at slot 191. Compound triplet inheritance and the unfolded alternatives both need correction before the all-part 310-bar comparison is meaningful. Rust p. 154 also resolves the comment at the cembalo's unaccented last right-hand chord in m. 61. It is E4–G4–B4 as printed and as written in the Mutopia file. An alternative converter must preserve the engraved notes, written durations, hand/notation staff correspondence, and figured bass while producing a bar-aligned score independently of the reference MIDI.

| Unchanged Mutopia item | SHA-256 |
| --- | --- |
| `brand5-3-lys.zip` | `7112a5479b892f8f24a7b9ff3e66228a9633770cf58b5a9fb2c535140789ffc0` |
| `brand5-3-mids.zip` | `c58511d380295eccb820465cc3d64278f93e214920b1cde03ce074a55946fceb` |
| `score.mid` (native member) | `7dc1acc6d8502b99af6ea2269dd5d20d23e812a6c40d3d11a0a2abb23ae5baf1` |

## BWV 1051 · Brandenburg Concerto No. 6 in B-flat major

The edition is verits99's MuseScore #4566751. PDMX v9 records `license=cc-zero` and `license_conflict=False`; its archived score metadata resolves the license URL to CC0 1.0 and the MusicXML identification has no rights declaration. The six musical staves and six physical MIDI tracks remain in source order. The prepared excerpts give the duplicate `Viola` and `Gamba` names distinct labels. The native 480 PPQ MIDI is unchanged. [MuseScore #4566751](https://musescore.com/user/13172/scores/4566751) · [PDMX v9](https://zenodo.org/records/15571083) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

The independent reference is Wilhelm Rust's BGA Vol. 19, pp. 167–192, plate B.W. XIX. Rust calls the sixth staff `Violone e Cembalo`, with violone and keyboard continuo reading one written line. The candidate retains that line in the lower 16-foot register and supplies no separate realized keyboard accompaniment. In I m. 1 Rust gives D4 and F3 in the two gambas and B♭2 in both cello and the shared bass staff. The same native pitches are 62, 53, 46 and 34, so the violone doubles the cello an octave lower. The candidate's F clef with octave indication and the already-sounding MusicXML pitches require no additional `<transpose>`. The gambas' MIDI patches are Cello, with physically separate tracks and note ranges. [Rust print](https://s9.imslp.org/files/imglnks/usimg/f/fd/IMSLP02044-BWV1051.pdf)

| Physical staff / track (zero-based) | I principal / native | III principal / native | I sounding MIDI range | III sounding MIDI range |
| --- | ---: | ---: | --- | --- |
| P1 / 0 · Viola da braccio I | 1,606 / 1,639 | 1,308 / 1,314 | 48–79 | 48–79 |
| P2 / 1 · Viola da braccio II | 1,449 / 1,489 | 1,334 / 1,340 | 48–77 | 48–77 |
| P3 / 2 · Viola da gamba I | 980 / 980 | 426 / 426 | 45–69 | 50–72 |
| P4 / 3 · Viola da gamba II | 909 / 909 | 424 / 424 | 46–68 | 50–70 |
| P5 / 4 · Violoncello | 1,004 / 1,004 | 1,080 / 1,080 | 36–65 | 36–65 |
| P6 / 5 · Violone e Cembalo | 716 / 716 | 389 / 389 | 24–50 | 26–50 |

| Movement | Decision and independent checks |
| --- | --- |
| I. Allegro | **Tier 1.** Rust pp. 167–177 give 130 alla breve bars, opening B♭4 viola canon one eighth apart, and quarter-note fermatas followed by rests at the closing chord. All 6,664 principal note attacks and their multiplicities agree across six tracks. The native reference contains 73 exact, source-written trill attacks in the two upper violas. The compact score preserves the corresponding trill markings. |
| II. Adagio ma non tanto | **Tier 3 pending.** Rust pp. 178–181 gives 3/2 and two tacet gambas. Each of the four sounding parts closes with a dotted whole note under a fermata, filling the bar. The digital source writes the same six-quarter span in 6/4, with a whole note under a fermata followed by a half rest in each sounding part. Rust p. 181 and the digital score agree on m. 47, Viola da braccio II, a written B♭4 grace before a quarter-note A4. The unchanged native MIDI performs the grace at tick 382,080 and begins A4 at 382,320. In the written comparison that leaves one displaced principal attack and two MIDI-only attacks at that point. The physical tracks have 619 extra native attacks in all, including ornaments at shared tick/pitch locations with another part at mm. 6, 15, 25 and 49. This movement needs a reconciled meter and cadence along with independently reviewed per-track treatment of the grace shift and all ornament realizations. |
| III. Allegro | **Tier 1.** Rust p. 182 gives a single written eighth-note F4 pickup for both violas in 12/8. The preparation removes the original digital source's 2,640 silent ticks after checking the MusicXML rests and all six native MIDI tracks. Rust pp. 184 and 190 mark E4 trills in both violas. On p. 192 the six fermatas fall on quarter notes in a closing bar spanning 11 eighths. The digital edition retains the closing pitches and six fermatas as dotted quarter notes in a full 12/8 bar and omits the two cadential trill symbols. Across six tracks there are 4,961 principal attacks and 12 explicitly anchored native trill attacks. |

**Finale edition decision.** The playable Tier 1 excerpt keeps the licensed digital edition's closing chord and its same-edition MIDI release on all six tracks. In the locked 480 PPQ MIDI, the six terminal attacks are at absolute tick 747,120 and the releases are at 747,839, one tick before the written dotted-quarter endpoint. Playback sustains the written chord one eighth note longer than Rust. This difference is confined to the terminal release. The final attack, pitches and multiplicities agree, and no later musical event is displaced. Tier 1 verifies the admitted MusicXML and native MIDI pair with this explicit print difference.

The I candidate includes editorial trill marks beyond those printed by Rust. Rust p. 169 prints trills on both parts in m. 24. The other digitally ornamented principal notes occur at I mm. 39 (p. 170), 52 (p. 171), 65 (p. 172), 72 and 79 (p. 173), 91 (p. 174), and 110 and 114 (p. 176). The print anchors the principal notes at those positions, and the editor's extra trill signs remain in this edition. Their native attacks are enumerated by absolute movement-local tick and sounding pitch. None changes or replaces a coincident principal attack. In III the printed double trill bars correspond to original XML mm. 215 and 280, or printed mm. 22 and 87 after the pickup. On each viola track the two E4 anchors are local MIDI ticks 62,640 and 249,840, with F4, E4, F4 at +60, +120, +180 respectively. The independent check locks both staff routes and the native neighbor/timing sequence. [Locked per-track anchors](../corpus/bwv1051/sources.json)

The [pure Node preparation recipe](../corpus/bwv1051/prepare-movements.mjs) verifies the raw source hashes. It extracts I source mm. 1–130 and III source mm. 193–303, restores inherited divisions and clefs in III, and makes the pickup implicit. Each scored excerpt is reverified against the unmodified native archive member in its half-open tick window, I `[0,249600)` and III `[430800,747840)`. The sole adjustment to note timing is the movement-relative removal of the synchronized silence leading into the finale pickup. No sounded onsets or releases cross either admitted window. No MIDI attack was added, moved or deleted. Each track passes exact principal and ornament multiplicity checks, including notes coinciding with other staves.

| Evidence file | SHA-256 |
| --- | --- |
| PDMX v9 `mxl/3/20/QmdFWyD7aBf7eW32rMbiRrksikSkrJhZxsZWp244bwL7hZ.mxl` | `2419911bbc0f9259f02e2a7ccf1a9f3b62ce75123e3a92040a246f1f297d7227` |
| PDMX v9 `mid/3/20/QmdFWyD7aBf7eW32rMbiRrksikSkrJhZxsZWp244bwL7hZ.mid` | `652e869a0581b9a4cfdfa3a18a3fb5331119a46c7453f0c143ddb111c93a34d7` |
| Rust BGA Vol. 19 score PDF | `27800c5e7e25d58fc4105a09b6a629988604ea0d428900037fa901d22109e9fe` |

The public-domain PDMX #360786 is a single continuo part for III. CC0 #130054 is a three-part arranger-programmed revision at A=415. The catalogued recorder and two-soloist MIDI arrangements are noncommercial editions. For II, a separate eligible six-staff source with four active parts matching Rust's 3/2 and closing bar would be a useful replacement. [PDMX candidate index](https://zenodo.org/records/15571083) · [IMSLP score and arrangement index](https://imslp.org/wiki/Brandenburg_Concerto_No.6_in_B-flat_major,_BWV_1051_(Bach,_Johann_Sebastian))
