# Mass in B minor · BWV 232

The [listening order](bwv232-sequence.md) covers four parts, 24 distinct scores and 25 positions. The [catalogue](../corpus/bwv232/sources.json) includes the six verified choruses below. `?work=bwv232` continues to open Kyrie II. Counts include every sounding part in a unison and count a tied note once.

| Section | Link | Status | Parts | Measures | Principal attacks | Lyric nodes |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| I · 03 | `?work=bwv232&movement=kyrie-eleison-ii` | Tier 1 | 13 | 59 | 3,051 | 603 |
| I · 06 | `?work=bwv232&movement=gratias-agimus-tibi` | Tier 1 | 16 | 46 | 2,776 | 485 |
| II · 10 | `?work=bwv232&movement=credo-in-unum-deum` | Tier 1 | 8 | 45 | 1,186 | 485 |
| II · 13 | `?work=bwv232&movement=et-incarnatus-est` | Tier 1 | 8 | 49 | 1,059 | 374 |
| II · 14 | `?work=bwv232&movement=crucifixus` | Tier 1 | 10 | 53 | 1,226 | 307 |
| II · 17 | `?work=bwv232&movement=confiteor-et-expecto` | Tier 1 | 17 | 251 | 7,096 | 1,937 |

## Separating the editions

The [pinned upstream notice](https://github.com/MarkGotham/Hauptstimme/blob/9309b15c44b8e1e8c5ebce5b88173a16f72dd243/README.md#licence) identifies the OpenScore Orchestra scores as [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) and the theme annotations as CC BY-SA without a version. The [Hauptstimme contributors](https://zenodo.org/records/15425749) include Mark Gotham, Matthew Blessing, Sophie Thomason, Andreas Feilen, James L. S. Hui and Peter Jonas. The analysis tables, mixed-rights files and annotated images stay outside the repository, package and corresponding source archive.

The [audit record](../corpus/bwv232/audit.json) locks each external project and its Studio 4.7.7 exports by SHA-256. It also records the digest of the matching upstream `_annotations.csv` and a digest of its positions. For each [source directory](https://github.com/MarkGotham/Hauptstimme/tree/9309b15c44b8e1e8c5ebce5b88173a16f72dd243/data/Bach%2C_Johann_Sebastian/B_Minor_Mass%2C_BWV.232), use the literal file suffix including `19,21`. Sort the rows by zero-based part, one-based measure, nearest integer to `qstamp × 480` and label. Hash the compact JSON array of these four-element arrays as UTF-8. This permits a check against the index without shipping its contents.

The [extraction script](../corpus/bwv232/strip-annotations.mjs) matches the project’s staff, measure and ordered text to the corresponding MusicXML directions. It verifies the full positions against the external index digests. It rejects a label that shares a direction with other content. This retains tempo, instrument changes, mutes, attacca instructions and the figure source credit in 23. The empty staff text in 01 was also removed. All projects drop the thumbnail and its container entry. The score-only notices replace the mixed credit in the project metadata, MusicXML rights and page footers.

All **1,745 labels** were removed in each score format. The review compared each resulting XML tree with its source after those specific changes, including note timing, transpositions, syllables and figured bass. The MIDI text events were track names and sung lyrics. Per-track comparisons matched the syllables, including multi-note words. All 24 MIDI files remain byte-identical through extraction, before the editorial changes described below. The 12 zero-length events in 04 still require musical review. Only the six admitted sections supply playback assets.

| Source | Labels removed | Lyrics kept | Figured-bass nodes kept |
| --- | ---: | ---: | ---: |
| 01 | 123 | 1,291 | 629 |
| 02 | 56 | 359 | 420 |
| 03 | 48 | 603 | 284 |
| 04 | 121 | 1,447 | 371 |
| 05 | 53 | 159 | 259 |
| 06 | 48 | 485 | 174 |
| 07a | 90 | 456 | 343 |
| 07b | 45 | 391 | 87 |
| 08 | 91 | 95 | 253 |
| 09a | 97 | 211 | 366 |
| 09b | 93 | 1,160 | 291 |
| 10 | 21 | 484 | 0 |
| 11 | 46 | 753 | 0 |
| 12 | 103 | 478 | 0 |
| 13 | 27 | 374 | 0 |
| 14 | 44 | 307 | 0 |
| 15 | 60 | 993 | 0 |
| 16 | 116 | 262 | 0 |
| 17 | 137 | 1,937 | 0 |
| 18 | 105 | 1,422 | 0 |
| 19,21 | 70 | 1,208 | 0 |
| 20 | 46 | 143 | 0 |
| 22 | 58 | 137 | 0 |
| 23 | 47 | 408 | 174 |
| Total | 1,745 | 15,563 | 3,651 |

## Reproduction

With the external four-part intake tree and its `studio-4.7.7` subdirectories, run the following commands from the repository root. Use an empty output directory outside the intake tree.

```sh
out=$(mktemp -d)
node corpus/bwv232/strip-annotations.mjs "$HOME/bach-inbox/bwv232-openscore-hauptstimme" "$out"
node corpus/bwv232/prepare-credo.mjs "$out"
node corpus/bwv232/prepare-kyrie.mjs "$out"
node corpus/bwv232/prepare-choruses.mjs "$out"
```

The extraction script reproduces 72 files with locked hashes. It also accepts individual source codes after the output directory. The section 10 outputs are archived as `credo-studio.*`. The Credo script uses the archived control and [applies three readings](../corpus/bwv232/prepare-credo.mjs) to produce `credo.mscz`. Export that project to MusicXML and MIDI in Studio 4.7.8 (f40e076). Re-exporting the clean controls for 03 and 10 reproduced their original MIDI bytes and compact score digests.

The [Kyrie script](../corpus/bwv232/prepare-kyrie.mjs) uses the archived clean project `kyrie-ii.mscz` to reconstruct `kyrie-revised.mscz`. Export that project in the same Studio version as `kyrie-revised.mxl` and `kyrie-ii.mid`. The script also reads the archived native MusicXML export to reproduce `kyrie-ii.mxl` with measured trills. Compare the resulting files with the hashes in the catalogue. The unedited MIDI control is `kyrie-studio.mid`.

The [four-chorus script](../corpus/bwv232/prepare-choruses.mjs) uses the archived projects for 06 (`gratias`), 13 (`incarnatus`), 14 (`crucifixus`) and 17 (`confiteor`). Each control has the suffix `-studio` in all three formats. Re-exporting these controls in Studio 4.7.8 reproduced the 4.7.7 MIDI bytes and imported scores. The script writes the revised MSCZ projects without the suffix. Export each one to compressed MusicXML and MIDI with the same basename. Check the exports against the catalogue and run `npm run build && node --test dist/test/bwv232-choruses.test.js`.

## Credo in unum Deum · print audit

The comparison covers all 45 bars for two violins, five choral voices and continuo. The primary witness is Julius Rietz’s [Bach-Gesellschaft Ausgabe VI, plate B.W. VI](https://s9.imslp.org/files/imglnks/usimg/9/99/IMSLP01259-Bach_Bmin3.pdf#page=1) (Leipzig, Breitkopf und Härtel, 1856), printed pp. 155–159. Number the first bar of the Credo as 1. The next chorus begins on p. 160. The score has two sharps and a cut-time sign. Each bar contains eight quarters, so the source’s numeric 4/2 fits all 360 part-bars. The bracketed half note = 92 belongs to the playback edition.

The review followed both systems on each printed page, reading the old soprano, alto and tenor clefs at sounding pitch. A staff-position check on the 1,269 supplied pitched noteheads aided the visual review. Ledger-line candidates and accidentals were checked against the scans. The table counts attacks by their starting bar across all eight parts, keeping coincident pitches on different staves separate. Lyric counts reflect the corrected reading.

| BGA page | Bars by system | Attacks | Lyric nodes | Reading |
| --- | --- | ---: | ---: | --- |
| 155 | 1–4, 5–9 | 126 | 48 | Tenor E4 opens alone. Continuo enters on A3 after a quarter rest. Bass A3, alto A4 and soprano I E5 enter in mm. 4, 6 and 9. |
| 156 | 10–14, 15–19 | 264 | 122 | Soprano II enters on A4 in m. 12. Violin I A5 in m. 14 and violin II E5 in m. 17 complete the entries. Follow the violin I tie across mm. 17–18 into the eighth-note figure. |
| 157 | 20–23, 24–27 | 246 | 95 | Restore the alto’s m. 20 sustained A4. Read C♮6 in violin I at m. 24, C♮5 in violin II in the same bar and the low violin II A3 in m. 25. Soprano I re-enters on F♯5 in m. 26. |
| 158 | 28–31, 32–35 | 252 | 105 | Violin II holds B5 through m. 29. Read E♯5 and F♯5 in soprano I m. 31. The bass holds A3 from the second half of m. 33 across m. 34 into the first half of m. 35. |
| 159 | 36–40, 41–45 | 298 | 115 | In violin II keep the F♮5 tie across mm. 39–40. Move the tenor’s second *do* in m. 43 to D4. The bass sustains A2 throughout m. 45 while continuo drops from A3 to A2 halfway through. All eight parts close under fermatas. |
| Total | 45 bars | 1,186 | 485 | 1,270 pitched noteheads and 84 tie continuations. |

### Decisions at three disputed bars

Two further witnesses support these readings, the [Berlin manuscript D-B Mus.ms. Bach P 23](https://s9.imslp.org/files/imglnks/usimg/9/96/IMSLP873845-PMLP04197-Partitur_D-B_Mus._ms._Bach_P_23.pdf#page=8) by an unidentified copyist, and [Eulenburg no. 959, plate E.E. 3999](https://s9.imslp.org/files/imglnks/usimg/d/d4/IMSLP33304-PMLP04197-Bach-BWV0232FSeul-3.pdf#page=2). Eulenburg follows the BGA. Its modern clefs make the pitch spellings easier to check. The Berlin copy gives a separate reading. PDF page numbers below refer to the scans in the table.

- **Alto P5, m. 20** (BGA p. 157 upper system, P 23 PDF p. 8 lower, Eulenburg PDF p. 2 left upper). Replace the initial whole rest with A4 on *u-* tied to the existing A4 quarter. The note lasts five quarters. G4 on *-num* follows at quarter offset 5, then F♯4 and D4 on *De-*. The tie preserves one attack. The restored syllable completes *in unum* across mm. 19–20.
- **Soprano I P3, m. 31** (BGA p. 158 upper, P 23 PDF p. 9 upper, Eulenburg PDF p. 2 right lower). The opening F♯5 continues the preceding tie. Spell the second quarter on *-um* as E♯5, sounding MIDI 77. The last quarter on *in* is F♯5, sounding MIDI 78. Writing F♮5 earlier in the bar had also lowered the final F.
- **Tenor P6, m. 43** (BGA p. 159 lower, P 23 PDF p. 10 upper, Eulenburg PDF p. 3 right lower). Keep the first *-do* on B3. Sing the following *cre-* over the slurred F♯4 and E4 quarters. The second *-do* belongs to the D4 half note at quarter offset 6. This shifts the lyric attachment by one quarter without changing the sound.

The score-only transcription preserves the supplied 484 lyric elements before editorial repair. The alto restoration adds one and the tenor correction repositions one. The choral counts in soprano I, soprano II, alto, tenor and bass order become 95, 84, 96, 120 and 90. The corresponding eight attack counts in staff order are 116, 108, 118, 97, 135, 144, 115 and 353. These counts describe written performance. They make no claim about realization of the continuo, vocal pronunciation or the length of the final fermatas.

| Witness | SHA-256 |
| --- | --- |
| Rietz, BGA VI, IMSLP #01259 | `4fe7243221a9c34d4b959213aab869502c728eb80ff6aca7a5d7cc3625e4b349` |
| D-B Mus.ms. Bach P 23, IMSLP #873845 | `e33b8f929995a3055fe0b566211e1ec93098aa0f648c5385de84cacb70b00824` |
| Eulenburg, IMSLP #33304 | `5e0ae2d5202edcdf3c8d66be4f028f24fe14c1c953691581c1d12240760c931f` |

### Reference and playback

The [interval tests](../test/bwv232-intervals.test.ts) compare every MIDI event before and after the three corrections. The original and revised versions both have 1,186 positive intervals. The corrected edition has 1,118 distinct pitch and onset pairs, with 64 double and two triple unisons. Eight independent tracks and mixer voices retain all those entries. Studio releases on the final occupied tick. The player uses the following exclusive boundary.

The opening tenor E4 leads the continuo by a quarter note. At 184 quarter notes per minute the player takes about 117.39 seconds. It retains the eight fermata markings. The reference briefly slows to 92 in m. 45 at ticks [168960, 169439) and [170880, 172799). The player keeps written time. It synthesizes the voices without pronouncing the Latin lyrics.

## Kyrie eleison II · print audit

The comparison covers all 59 bars in the twelve systems of [Rietz, BGA VI, printed pp. 41–46](https://s9.imslp.org/files/imglnks/usimg/4/46/IMSLP01257-Bach_Bmin1.pdf#page=39). Staff-position checks supported visual reading of pitches, accidentals, ties, rests and text. The 13 parts have 3,219 visible pitched heads. Joining 168 tied continuations leaves 1,792 instrumental attacks in P1–P8 and 1,259 in SATB and continuo. Both oboes d’amore sound a minor third below the written line. The comparisons account for this transposition and preserve each doubling separately.

| BGA page | Bars by system | Reading |
| --- | --- | --- |
| 41 | 1–4, 5–9 | Keep the bass entry, tenor answer and continuo on separate tracks. |
| 42 | 10–14, 15–19 | The trill belongs to the shared second oboe d’amore and second violin line in m. 12. The alto holds the principal. In m. 14 the bassoon and bass finish on C♯3 and fall silent. |
| 43 | 20–24, 25–29 | Both resting parts re-enter on C♯3 in m. 25. Violin II sustains the G♯4 breve across both barlines of m. 26. |
| 44 | 30–34, 35–39 | Keep the dotted E♯4 in violin II in m. 30 and the D3 ties in bass and continuo across mm. 30–31. |
| 45 | 40–44, 45–49 | At m. 47 the bassoon and bass repeat C♯3 over a held continuo note. In m. 48 the bassoon follows the continuo passing notes while the singer sustains. |
| 46 | 50–54, 55–59 | Keep the bassoon and continuo E2 against the vocal C♯3–D3 in m. 50. In m. 56 both instruments on the second treble line double the alto on F♯4. The continuo descends an octave in m. 59 while the bass repeats C♯3. |

The [Eulenburg score, no. 959](https://s9.imslp.org/files/imglnks/usimg/6/65/IMSLP33302-PMLP04197-Bach-BWV0232FSeul-1.pdf#page=21) and [D-B Mus.ms. Bach P 572](https://s9.imslp.org/files/imglnks/usimg/3/35/IMSLP873843-PMLP04197-Partitur_D-B_Mus._ms._Bach_P_572.pdf#page=23) supplied additional readings for selected passages.

| Witness | SHA-256 |
| --- | --- |
| Rietz, BGA VI, IMSLP #01257 | `7ccae26a3d3d8388dad2a5a0520e02c539278b5eabf6d32197973596d6deb21a` |
| Eulenburg, IMSLP #33302 | `c90a339e8100eb4062c5b2cccba868f533d836106bdc2ddee7a0c9b4c5c75bef` |
| D-B Mus.ms. Bach P 572, IMSLP #873843 | `0775ac2d260db72a38104fba0e0e3b198609605c9833c05adb4add8de9ee1d0a` |

### Corrections and reference

- **M. 12, third minim.** Eulenburg PDF p. 21 confirms the trill sign. P4 (written D♯4) and P7 (B♯3) each sound twelve pairs of MIDI 60 and 61 over the dotted half, starting at tick 44,160 at 480 ticks per quarter. The separate C♯4 quarter follows at 45,600. Studio supplies the subdivision. The [playback score](../corpus/bwv232/kyrie-ii.mxl) records `start-note="main" beats="24"` on each sign. With ornaments on, 23 extra attacks per instrument bring the total to 3,097.
- **Mm. 15 and 20, third minim.** P5 and P12 each have a hidden second-voice C♯4 quarter with playback disabled in the project. MusicXML exposed them as notes. BGA pp. 42–43, Eulenburg PDF pp. 21–22 and P 572 PDF p. 24 support ten full bars of silence. Removing the four placeholders preserves the rests in mm. 15–24 and brings the principal count from 3,055 to 3,051.
- **M. 56, third minim.** BGA p. 46 and Eulenburg PDF p. 24 show F♯4 in place of E4 for P4 and P7. P4 reads A4 in the transposing part. P 572 PDF p. 26 gives the alto F♯4 and indicates doubling.
- **Sung text.** Read `le` for `lr` in soprano m. 44 and tenor m. 20, and `ri` for `r` in tenor m. 22. Mark `son,` as final in alto m. 15 and four syllables as medial in soprano m. 16, tenor mm. 41 and 46 and bass m. 51. All 603 syllables retain their note positions. All 284 bass figures retain their timing and anchors. The printed figures were spot-checked. The player synthesizes the pitched lines without sung diction or added continuo harmonies.

The [interval tests](../test/bwv232-kyrie-intervals.test.ts) account for all events in the original and revised MIDI exports. Only two note-on and two note-off pitches and three lyric texts changed. Studio already respected the muted notes. The tests compare the 13 tracks individually across both MIDI ports. Studio uses inclusive releases, truncates trill subdivisions to thousandths of the span and shortens 190 attacks per traverso to 95% of their value. The 22 slur starts per traverso retain full length. Studio halves the tempo under the 13 final fermatas. The player uses the full written durations at 172 quarters per minute for 164.65 seconds.

### Schema v1 continuity


The former [annotated MXL](https://github.com/MarkGotham/Hauptstimme/blob/9309b15c44b8e1e8c5ebce5b88173a16f72dd243/data/Bach%2C_Johann_Sebastian/B_Minor_Mass%2C_BWV.232/03/Bach_BWV.232_03.mxl) had SHA-256 `6d2e774cc2e76cf486e846a8e0343ade088c01c4a7be1bc9dfb2e45b49dd5297`. Earlier packages credited its compact adaptation under CC BY-SA 4.0. The [preview control](../corpus/bwv232/Bach_BWV.232_03.mxl) is the separate score-only Studio export from the project above. The original Schema v1 payload digest remains `f22d038d33cd29ba4a8593acedbd5b11c7c5ed74a18b46cdad7e21a79090f9f6`.

The [golden test](../test/schema-v1-golden.test.ts) still compiles the preview control. The [current score tests](../test/bwv232.test.ts) separately lock the revised payload and check the written lyrics and serial figures, including changes on held bass notes.

## Compact asset measurements

Each row re-encodes the revised Kyrie II score with only the indicated fields present. Sizes cover the binary IR before Base64 and ESM wrapping. The measurements use gzip level 9 and Brotli quality 11 in generic mode.

| Written fields | Raw bytes | gzip-9 bytes | Brotli-11 bytes |
| --- | ---: | ---: | ---: |
| Full score | 58,644 | 12,483 | 9,836 |
| Lyrics only | 54,384 | 11,014 | 8,631 |
| Figured bass only | 51,322 | 11,537 | 9,060 |
| Neither | 46,763 | 10,135 | 7,800 |

Both fields together account for 11,881 B of the raw binary and 2,036 B of the Brotli result by subtraction. Standalone contributions are not additive after compression, since both fields share the score dictionary and compression window. The 103 movement modules from the PR #45 baseline retain their exact bytes.

## Four choruses · print and release audit

The [interval tests](../test/bwv232-choruses.test.ts) check 12,157 attacks across 51 tracks. At 480 ticks per quarter, Studio places each release on the final occupied tick. Adding one tick gives the exclusive end used for comparison. After joining ties, 1,353 intervals end early. All follow one of the two articulation rules below. The revised MIDI exports change three note pitches and eleven lyric events. All attack and release times match the controls.

| Section | Pitched heads | Tied continuations | Shortened intervals | Studio playback |
| --- | ---: | ---: | ---: | --- |
| 06 | 2,950 | 174 | 204 | P5 plays every note at 95% of its value. |
| 13 | 1,085 | 26 | 114 | Each violin has 56 staccatos. The continuo adds B3 in m. 46 and G3 in m. 47. All 114 sound for half their value. |
| 14 | 1,253 | 27 | 216 | Both traversos play 108 unslurred half notes each at 95%. |
| 17 | 7,356 | 260 | 819 | The traversos shorten 411 of 417 and 408 of 414 notes to 95%. Each keeps the first three notes of the four-note slurs in mm. 248 and 250 at full value. |

The player keeps written note lengths throughout. It uses the score tempos through the final fermatas where Studio halves the tempo in 06, 13 and 14. It synthesizes the vocal pitches without pronouncing the text or adding continuo harmonies. Staff-position checks aided visual reading of all 399 bars. The comparison focused on performance and text underlay. It did not attempt a diplomatic transcription of every figure, slur or punctuation mark.

### 06 · Gratias agimus tibi

The [Gloria print, BGA VI pp. 84–93](https://s9.imslp.org/files/imglnks/usimg/b/b5/IMSLP01258-Bach_Bmin2.pdf#page=38) specifies both traversos with violin I. OpenScore gives them a shared part, P5. Its 217 noteheads match oboe I and violin I in pitch, timing and ties. Oboe II and violin II diverge in mm. 8–9 and 23–24. The three trumpets and timpani sound a whole tone above their written pitches, as in section 17.

In m. 11, bass P15 ends *agimus* on G3 and begins *tibi* on F♯3. The [Eulenburg score, PDF p. 24](https://s9.imslp.org/files/imglnks/usimg/8/8a/IMSLP33303-PMLP04197-Bach-BWV0232FSeul-2.pdf#page=24) confirms the word break. Keep the supplied punctuation, all 485 syllables and 174 figure rows. The continuo retains the D3–A3 chord in the second half of m. 28 and closes on D2 below the vocal bass D3 in m. 46.

| Witness | SHA-256 |
| --- | --- |
| Rietz, BGA VI, IMSLP #01258 | `8ca5ff1795c3c66af3cb97d46dd481ccc171647ba35ce24451338eab4c5555b7` |
| Eulenburg, IMSLP #33303 | `0789deaab39817d42c81db0276bc07c7b7c2e03c85f52d4f6efb2e4aeb3c8148` |

### 13 · Et incarnatus est

The next three reviews use the [Credo witnesses](#decisions-at-three-disputed-bars). In [BGA pp. 183–185](https://s9.imslp.org/files/imglnks/usimg/9/99/IMSLP01259-Bach_Bmin3.pdf#page=29), the two violins play in unison through m. 44 and separate in m. 45. The five singers enter successively in mm. 4–8.

- **Tenor, m. 25.** Read *est,* for *es,* on the first G♯3.
- **Both violins, m. 31.** Read F♯5 in place of G5 after the eighth rest, preserving the staccato. The first sounding notes descend G5–F♯5–E5 across mm. 30–32. Both lines use the top staff line in [Eulenburg, PDF p. 16](https://s9.imslp.org/files/imglnks/usimg/d/d4/IMSLP33304-PMLP04197-Bach-BWV0232FSeul-3.pdf#page=16). [P 23, PDF p. 22](https://s9.imslp.org/files/imglnks/usimg/9/96/IMSLP873845-PMLP04197-Partitur_D-B_Mus._ms._Bach_P_23.pdf#page=22) gives the same reading on a shared staff.
- **Continuo, m. 46.** Restore the slur over F♯3–G3 between the detached B3 and the D♯3–E3 pair. All three witnesses agree. The small point above E4 in m. 45 in the BGA is absent from the other two witnesses. Keep the supplied articulation there.

### 14 · Crucifixus

In [BGA pp. 186–189](https://s9.imslp.org/files/imglnks/usimg/9/99/IMSLP01259-Bach_Bmin3.pdf#page=32), soprano II enters in m. 5 after the instrumental introduction. The five upper instruments finish on the first minim of m. 49. The voices and continuo carry the cadence to G major.

- **Traverso I, m. 21.** The third minim reads C5 in the third space in BGA p. 187 and [Eulenburg, PDF p. 18](https://s9.imslp.org/files/imglnks/usimg/d/d4/IMSLP33304-PMLP04197-Bach-BWV0232FSeul-3.pdf#page=18). P 23 PDF p. 23 is less clear. Follow the prints and replace E5 with C5.
- **Soprano, mm. 40–41.** Mark *pro* as a complete word on A4 and *no* on B4 as the beginning of *nobis*. P 23 PDF p. 24 confirms the spacing. All 307 syllables stay on their notes.

### 17 · Confiteor – Et expecto

[BGA pp. 222–242](https://s9.imslp.org/files/imglnks/usimg/9/99/IMSLP01259-Bach_Bmin3.pdf#page=68) covers 251 bars across 33 systems. The five singers and continuo account for 3,968 pitched heads. The eleven orchestral parts add 3,388. The three playback tempos belong to the transcription.

| Bars | Quarters per minute | Reading |
| --- | ---: | --- |
| 1–120 | 196 | The continuo opens alone. Keep the double sharps in the bass and continuo in mm. 66 and 68. |
| 121–146 | 78 | The Adagio opens with soprano I tied on B♭4 over repeated C♯3 quarters. The singers reach *Et expecto* in m. 123. The signature changes to two sharps in m. 144. The continuo descends A2–G2–F♯2–E2 in m. 146. |
| 147–251 | 230 | [P 23, PDF p. 49](https://s9.imslp.org/files/imglnks/usimg/9/96/IMSLP873845-PMLP04197-Partitur_D-B_Mus._ms._Bach_P_23.pdf#page=49) marks Vivace e Allegro at the first D2. The trumpets enter successively in mm. 147–149. Keep trumpet I’s sustained A5 across mm. 159–163, the independent woodwinds in mm. 217–220 and the rests after the final quarter in m. 251. |

The [Eulenburg score, PDF pp. 38–43](https://s9.imslp.org/files/imglnks/usimg/d/d4/IMSLP33304-PMLP04197-Bach-BWV0232FSeul-3.pdf#page=38) clarifies the early syllables and the Adagio. All 1,937 lyric anchors survive. Soprano I reads *num, rum, mis, rum, ven* in mm. 36, 44, 64, 155 and 213 respectively. Soprano II reads *tu* and *ven* in mm. 132 and 231. The tenor reads *vi* in m. 228. Eight further edits restore word boundaries in P13 (mm. 197 and 218), P14 (mm. 72, 216 and 222), P15 (mm. 146 and 232) and P16 (m. 244).
