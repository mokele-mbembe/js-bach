# Cello Suites Nos. 2–4 · Wave 1 Batch 3 source review

This report records the Batch 3 audit. Batch 4b adds verified Mutopia conversions for BWV 1009 and BWV 1010. [Later source audit](bwv1009-1010-mutopia.md)

The catalogue lists six logical movements for each suite. The paired menuets or bourrées count as one movement. Batch 3 admitted three movements, and Wave 1 Batch 6A adds five movements of BWV 1008. The Sarabande retains Tier 3 pending evidence. Independent checks used Alfred Dörffel’s 1879 Bach-Gesellschaft print, pp. 64–67, 68–73 and 74–80 respectively. [BWV 1008 BGA print](https://s9.imslp.org/files/imglnks/usimg/e/ef/IMSLP01299-BWV1008.pdf) · [BWV 1009 BGA print](https://s9.imslp.org/files/imglnks/usimg/5/5a/IMSLP01300-BWV1009.pdf) · [BWV 1010 BGA print](https://s9.imslp.org/files/imglnks/usimg/d/db/IMSLP01301-BWV1010.pdf)

| Work | Movement | Result | Candidate and evidence |
| --- | --- | --- | --- |
| BWV 1008 · D minor | Prelude | Pending | PDMX #879851 is in C-sharp minor at the opening and has a backup underflow at XML m. 115. The D-minor #4430776 has a reprise spanning the Prelude and Allemande and a malformed reference MIDI. |
| BWV 1008 | Allemande | Pending | In #4430776 the opening reprise starts in the Prelude and closes in the Allemande. Measure array index 76 is the end of that span, exclusive. |
| BWV 1008 | Courante | Pending | PDMX #5380936 has 718 matching attacks across 66 performed measures. The third sixteenth of beat 3 in printed m. 7 (XML m. 8) is F3 in the candidate and G3 in both BGA p. 66 and Mutopia #1487. The candidate also gives the last low D2 a quarter note where the BGA print gives a dotted eighth. |
| BWV 1008 | Sarabande | Pending | #4430776 sends an unmatched D3 release at native MIDI tick 275160. On the current performed-score grid this falls in Sarabande m. 2. The full MIDI is required to validate a slice. |
| BWV 1008 | Menuet I & II | Pending | The #4430776 To Coda at labelled m. 24 of the combined dance range points to the Gigue opening. The repeat and return need to be re-audited as a movement-local sequence. |
| BWV 1008 | Gigue | Pending | The pickup in #4430776 is the Coda target of the preceding dance pair. The source MIDI also fails at tick 275160, D3. |
| BWV 1009 · C major | Prelude | Pending | #5855070 and #4470891 use a reprise that starts in the Prelude and closes in the Allemande. The direct Mutopia #890 conversion also leaves emitted m. 78 empty. |
| BWV 1009 | Allemande | Pending | The first repeat runs across the Prelude boundary in both native pairs. The direct Mutopia conversion places the forward repeat at the right of emitted m. 1. |
| BWV 1009 | Courante | Tier 1 | Original CC0 #5855070. 86 written measures including two pickups, 172 visits, 990 attacks with exact multiplicity. The pickup, reprise seam and final C-major chord agree with BGA p. 71. All 495 written attacks also match the separate Mutopia #890 Courante MIDI. |
| BWV 1009 | Sarabande | Tier 1 | Original CC0 #5855070. 24 written measures, 48 visits, 434 matching attacks. The paired MIDI adds seven notes to the D3 trill in m. 12 on each pass. The BGA print marks the trill at that position (p. 72). All 217 written attacks match the separate Mutopia #890 Sarabande MIDI. |
| BWV 1009 | Bourrée I & II | Pending | #5855070 has To Coda at Bourrée I m. 28 targeting the Gigue pickup. PDMX #89239 only covers Bourrée I and has a separately realized ornament layer. #98130 declares the same instrument ID twice at the opening of Bourrée II. |
| BWV 1009 | Gigue | Pending | The Gigue pickup in #5855070 is the Coda target of the Bourrées. The direct Mutopia conversion misplaces the forward repeat at emitted m. 1. |
| BWV 1010 · E-flat major | Prelude | Pending | PDMX #5928060 has 825 exact attacks but is a viola part, beginning on E-flat3. The BGA cello part starts on E-flat2. The native cello MIDI errors at tick 115560 and the direct Mutopia #518 conversion adds an untimed part at emitted m. 1. |
| BWV 1010 | Allemande | Pending | PDMX cello MIDI exports #5855072 and #4508871 both send an unmatched A3 release at tick 115560, around Prelude m. 61 on the score grid. The direct Mutopia conversion also misplaces the opening repeat. |
| BWV 1010 | Courante | Pending | The same native MIDI error prevents slice validation. The Mutopia direct conversion misplaces the first repeat and the printed acciaccatura at m. 2 still needs a timing check. |
| BWV 1010 | Sarabande | Pending | The same native MIDI error prevents slice validation. The opening repeat is on the wrong side of emitted m. 1 in the direct Mutopia conversion. |
| BWV 1010 | Bourrée I & II | Pending | Mutopia #518 distributes two separate MIDI files. The two direct conversions misplace both opening repeats. A joint version needs the reprise and da capo timing checked against the printed dance pair (BGA pp. 78–79). |
| BWV 1010 | Gigue | Tier 1 | Public-domain Mutopia #518 cello edition. All 483 written attacks match the original MIDI with exact multiplicity. BGA p. 80 confirms the E-flat3 pickup, the second reprise on B-flat3 and the B-flat2 and E-flat2 closing notes. The written 44 measure records include two pickups and two shortened closings. Both reprises play twice, giving 966 attacks. |

## Source locks and verification

[PDMX v9](https://zenodo.org/records/15571083) lists #5855070 as CC0 1.0 with no license conflict. The archived uploader record credits verits99. The MusicXML and reference MIDI are unchanged archive members. The ranges are zero-based and half-open. MIDI ticks are at 480 PPQ. [PDMX v9 source record](../corpus/bwv1009/sources.json) · [MuseScore edition #5855070](https://musescore.com/user/13172/scores/5855070) · [Mutopia #890 BGA edition](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=890)

| BWV 1009 movement | MXL measure indexes | MIDI tick range | MIDI-only attacks relative to the range |
| --- | --- | --- | --- |
| Courante | `[114, 200)` | `[219240, 461160)` | 0 |
| Sarabande | `[200, 224)` | `[461160, 530280)` | `E3 D3 E3 D3 E3 D3 E3` at 30-tick intervals beginning at ticks 28350 and 51390 |

The independent written-order comparison used `cellosuite3-2.mid` (SHA-256 `f372fc9f52797f5caa07fa68b2c96f066a33223dfe34d575a951112dccb9ee71`) and `cellosuite3-3.mid` (`af5849c98fbf1b0d675c1b516edc22ee4c72fdea6a7166c4350b3329c9ac1f7f`). [Mutopia #890 MIDI archive](https://www.mutopiaproject.org/ftp/BachJS/BWV1009/cellosuite3/cellosuite3-mids.zip)

The combined MusicXML includes a printed dotted metronome mark. The inventory defers that exact element along with the already deferred printed beat-unit and metronome text. The numeric `<sound tempo>` retains its existing playback meaning.

For BWV 1008 the public-domain print is a comparison source. The separate Mutopia #1487 engraving by Hajo Dezelski is CC BY-SA 3.0 and serves only as corroboration. The PDMX #5380936 pair is CC0. Its MusicXML SHA-256 is `830e0038a1463cd25c235113308f9260a36bc13cd7b558ad4e267e26bc05fc10` and its MIDI SHA-256 is `12328d4344009be1d8a7829f5cb223fb9ebb19369d082cdbff9f1f468d6b129e`. [Mutopia #1487](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1487) · [PDMX candidate edition #5380936](https://musescore.com/user/29751119/scores/5380936) · [BWV 1008 source record](../corpus/bwv1008/sources.json)

## Wave 1 Batch 6A · BWV 1008 direct OpenScore download

The uploader credits the score as CC0 1.0. The direct MusicXML export records `<rights>OpenScore (CC0)</rights>` and the score’s MuseScore URL. The direct MSCZ contains the same `OpenScore (CC0)` copyright field and the same score ID. PDMX v9 flags #5073021 because its copyright field is populated. The PDMX check treats any nonempty copyright field as a conflict without interpreting its contents. The direct source field explicitly confirms the uploader’s license. [OpenScore Transcriptions #5073021](https://musescore.com/openscore-transcriptions/scores/5073021) · [PDMX conflict check](https://github.com/pnlong/PDMX/blob/main/wrangling/pdmx.py#L160-L164) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

| Direct export | SHA-256 |
| --- | --- |
| MusicXML (`openscore-suite.mxl`) | `92dac2b00b166fd051c2d9b7e59c0637342fcbe48e5419134cde6151590437d8` |
| MIDI (`openscore-suite.mid`) | `7e5efb71e40ea4c8f79dda3265dff47f2a6aa6b7f9a0cf3f9de30d88fe3f915a` |
| MSCZ checked for provenance | `d4778e6cc5e9366f060484fef21cbe0a7995e4754aa0a0b0e2f51a4ed042e014` |

The full original MXL and MIDI are retained under their hashes in the corresponding source archive. The MSCZ was opened to cross-check provenance. The direct bytes differ from the earlier #4430776 pair, but reproduce the unmatched D3 release at native tick 275,160. Three further orphan releases occur at ticks 275,639, 292,440 and 292,919. All four fall inside the Sarabande range. Every accepted excerpt retains every note message in its half-open input window and passes the existing strict MIDI parser independently. The score and MIDI seams use zero-based indexes and original 480-PPQ ticks respectively.

The browser downloads used MuseScore’s `s3w.musescore.com/musescore.scoredata/g/3fe772f079fe7456a4c406abb87c94da681ff7cd/` directory for `score.mxl` and `score.mid`. The manifest keeps these origin paths with the expiring signed query omitted. Obtain new downloads from the uploader’s score page.

| Movement | Result | Direct and independent evidence |
| --- | --- | --- |
| Prelude | Tier 1 | MXL `[0, 63)`, MIDI `[0, 90840)`. 63 measures played once, 649/649 attacks and exact multiplicity. BGA pp. 64–65 confirms the 3/4 opening D3–F3–A3, the m. 48 fermata and final D-minor chord. The standalone excerpt separates the Prelude from the Allemande’s later implicit start repeat. |
| Allemande | Tier 1 | MXL `[63, 89)`, MIDI `[90840, 183000)`. 26 written records including both pickups, 52 performed visits and 744 matching principal attacks. The native MIDI adds 36 precisely anchored trill attacks in mm. 8, 13, 17 and 19. BGA p. 65 starts the first reprise at the Allemande pickup, closes it at m. 12 and supports the direct export’s upper C4 at the start of m. 3. The standalone crop marks that implicit opening repeat explicitly. |
| Courante | Tier 1 | MXL `[89, 123)`, MIDI `[183000, 275160)`. 34 records including two pickups, 68 performed visits and 742/742 attacks with exact multiplicity. In BGA p. 66, m. 7 beat 3’s third sixteenth is G3 and m. 32 ends on a dotted-eighth D2. Both native passes agree. The written duration is 360 reference ticks and the native gate is 359 ticks on each pass. |
| Sarabande | Pending | BGA p. 66 shows a new movement and two reprises. The native reference has D3 releases without matching attacks in the opening of both first-reprise passes. The Sarabande’s own MIDI window also fails strict validation. |
| Menuet I & II | Tier 1 | MXL `[151, 199)`, MIDI `[355800, 528600)`. BGA pp. 66–67 has both reprises of each dance and a da capo at the end of Menuet II. The rebased MIDI confirms 120 performed visits and 656 matching principal attacks. It adds 173 trill onsets across mm. 17, 18, 23, 25, 32 and 45 in the continuous export numbering. A local Fine replaces To Coda at the end of Menuet I to complete one da capo return and stop before the Gigue. |
| Gigue | Tier 1 | MXL `[199, 277)`, MIDI `[528600, 638040)`. BGA p. 67 has an eighth-note A3 pickup, two reprises and a trill on F3 in m. 8. There are 78 written records, 156 performed visits, 814 matching principal attacks and seven added G3/F3 trill attacks on each first-reprise pass. Shared attack multiplicities agree. The score crop isolates the Gigue and drops its preceding dance pair’s unused destination marker. |

An independent written-order check used Hajo Dezelski’s BGA-based Mutopia #1487 MIDI. The complete attack multisets matched for the Prelude (`bwv1008.mid`, 649 attacks, SHA-256 `be8068512485f98bf7883042089d9b4df4d15f3376653698127511c4267bca9d`), Courante (`bwv1008-2.mid`, 371 attacks, `636307b614d7e42ada7de5258069a6aa67412d9cfa91b3814803a3011b46a7b6`), Menuet I (`bwv1008-4.mid`, 140 attacks, `fd0fedade220ec88375beda41a1417416d0ee563b13837c36b7dedb611e24464`), Menuet II (`bwv1008-5.mid`, 118 attacks, `49b1d6f77e88e9ad2188d51bd34531c3bade84db62b3b70fae276caa50f6a9cf`) and Gigue (`bwv1008-6.mid`, 407 attacks, `8894243d06f066e1516fa57ea15eb3285fd471d24150750d9f30dc1763ab3b26`). In the Allemande, 371 of 372 attacks match. At the one different onset, m. 3’s opening note occupies the first ledger line above the bass staff, C4, in the BGA print and the direct export. The separate Mutopia export has D4 at this position. The Mutopia files were used for comparison. [Mutopia BGA-based engraving](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1487) · [BGA print](https://s9.imslp.org/files/imglnks/usimg/e/ef/IMSLP01299-BWV1008.pdf)

Run `node corpus/bwv1008/prepare-movements.mjs /path/to/output` after `npm ci` to reproduce the five MIDI excerpts and four standalone MXL files. The recipe pins both upstream files, preserves note data, restores the inherited F clef at the standalone entrances when necessary, and rebases the MIDI windows. The Courante imports an unmodified slice of the original MXL. All five movements have zero unreviewed source features. [Source manifest](../corpus/bwv1008/sources.json)

## Reproduce the BWV 1010 Gigue score conversion

Mutopia identifies Andreas Scherer’s #518 edition as public domain. Its header documents the 1916 Schirmer viola adaptation and Mutopia’s separate cello setting. The recipe uses the **cello** wrapper. The standalone reference `bwv1010-6.mid` is the unmodified member of Mutopia’s MIDI archive. Its dotted-quarter tempo 120 corresponds to quarter-note tempo 180. The MIDI plays each reprise once. The compact score keeps the repeat marks and the player executes both reprises twice. [Mutopia #518 source and license](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=518) · [Mutopia license terms](https://www.mutopiaproject.org/legal.html) · [BWV 1010 source record](../corpus/bwv1010/sources.json)

The locked LilyPond ZIP holds the exact movement file and its cello wrapper. The wrapper member `bwv1010-lys/bwv1010.ly` has SHA-256 `400e955104437dd3d6f7e1b01af945bacb829c4cbb1ccd8e069bc953d420736a`. The recipe temporarily pads the pickup and closing bars for python-ly, then removes the known padding and restores both written repeats. It applies the source’s octave displacement uniformly and writes the source tempo, normalized metadata and a deterministic MusicXML container. The reference MIDI remains untouched. The source record locks the ZIP, movement member, recipe, MXL and MIDI. The optional transformation from the upstream LilyPond can be rerun separately. Standard CI and source-archive rebuilds consume the checked-in MXL using the Node.js toolchain.

```sh
python3 -m pip install python-ly==0.9.10
python3 corpus/bwv1010/convert-gigue.py /tmp/bwv1010-gigue.mxl
cmp corpus/bwv1010/gigue.mxl /tmp/bwv1010-gigue.mxl
```
