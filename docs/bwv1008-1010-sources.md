# Cello Suites Nos. 2–4 · Wave 1 Batch 3 source review

The Batch 3 findings below record the original candidate decisions. Batch 4b adds verified Mutopia conversions for BWV 1009 and BWV 1010. Wave 3 Batch 1A reassesses four BWV 1010 movements. The December 14 Studio export adds the BWV 1010 Sarabande, bringing that suite to five playable movements. [Batch 4b source audit](bwv1009-1010-mutopia.md) · [Wave 3 Batch 1A](#wave-3-batch-1a--bwv-1010-native-cello-audit)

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

The full original MXL and MIDI are retained under their hashes in the corresponding source archive. The MSCZ was opened to cross-check provenance. The direct bytes differ from the earlier #4430776 pair and reproduce the unmatched D3 releases inside the Sarabande. Two occur at native tick 275,160 and two at tick 292,440. Every accepted excerpt retains every note message in its half-open input window and passes the existing strict MIDI parser independently. The score and MIDI seams use zero-based indexes and original 480-PPQ ticks respectively.

The browser downloads used MuseScore’s `s3w.musescore.com/musescore.scoredata/g/3fe772f079fe7456a4c406abb87c94da681ff7cd/` directory for `score.mxl` and `score.mid`. The manifest keeps these origin paths with the expiring signed query omitted. Obtain new downloads from the uploader’s score page.

| Movement | Result | Direct and independent evidence |
| --- | --- | --- |
| Prelude | Tier 1 | MXL `[0, 63)`, MIDI `[0, 90840)`. 63 measures played once, 649/649 attacks and exact multiplicity. BGA pp. 64–65 confirms the 3/4 opening D3–F3–A3, the m. 48 fermata and final D-minor chord. The standalone excerpt separates the Prelude from the Allemande’s later implicit start repeat. |
| Allemande | Tier 1 | MXL `[63, 89)`, MIDI `[90840, 183000)`. 26 written records including both pickups, 52 performed visits and 744 matching principal attacks. The native MIDI adds 36 precisely anchored trill attacks in mm. 8, 13, 17 and 19. BGA p. 65 starts the first reprise at the Allemande pickup, closes it at m. 12 and supports the direct export’s upper C4 at the start of m. 3. The standalone crop marks that implicit opening repeat explicitly. |
| Courante | Tier 1 | MXL `[89, 123)`, MIDI `[183000, 275160)`. 34 records including two pickups, 68 performed visits and 742/742 attacks with exact multiplicity. In BGA p. 66, m. 7 beat 3’s third sixteenth is G3 and m. 32 ends on a dotted-eighth D2. Both native passes agree. The written duration is 360 reference ticks and the native gate is 359 ticks on each pass. |
| Sarabande | Pending | MXL `[123, 151)`, MIDI `[275160, 355800)`. BGA p. 66 shows a new movement and two reprises. Each visit to m. 1 has two unmatched D3 releases on auxiliary channels and one zero-length D3 on the playing channel. |
| Menuet I & II | Tier 1 | MXL `[151, 199)`, MIDI `[355800, 528600)`. BGA pp. 66–67 has both reprises of each dance and a da capo at the end of Menuet II. The rebased MIDI confirms 120 performed visits and 656 matching principal attacks. It adds 173 trill onsets across mm. 17, 18, 23, 25, 32 and 45 in the continuous export numbering. A local Fine replaces To Coda at the end of Menuet I to complete one da capo return and stop before the Gigue. |
| Gigue | Tier 1 | MXL `[199, 277)`, MIDI `[528600, 638040)`. BGA p. 67 has an eighth-note A3 pickup, two reprises and a trill on F3 in m. 8. There are 78 written records, 156 performed visits, 814 matching principal attacks and seven added G3/F3 trill attacks on each first-reprise pass. Shared attack multiplicities agree. The score crop isolates the Gigue and drops its preceding dance pair’s unused destination marker. |

An independent written-order check used Hajo Dezelski’s BGA-based Mutopia #1487 MIDI. The complete attack multisets matched for the Prelude (`bwv1008.mid`, 649 attacks, SHA-256 `be8068512485f98bf7883042089d9b4df4d15f3376653698127511c4267bca9d`), Courante (`bwv1008-2.mid`, 371 attacks, `636307b614d7e42ada7de5258069a6aa67412d9cfa91b3814803a3011b46a7b6`), Menuet I (`bwv1008-4.mid`, 140 attacks, `fd0fedade220ec88375beda41a1417416d0ee563b13837c36b7dedb611e24464`), Menuet II (`bwv1008-5.mid`, 118 attacks, `49b1d6f77e88e9ad2188d51bd34531c3bade84db62b3b70fae276caa50f6a9cf`) and Gigue (`bwv1008-6.mid`, 407 attacks, `8894243d06f066e1516fa57ea15eb3285fd471d24150750d9f30dc1763ab3b26`). In the Allemande, 371 of 372 attacks match. At the one different onset, m. 3’s opening note occupies the first ledger line above the bass staff, C4, in the BGA print and the direct export. The separate Mutopia export has D4 at this position. The Mutopia files were used for comparison. [Mutopia BGA-based engraving](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1487) · [BGA print](https://s9.imslp.org/files/imglnks/usimg/e/ef/IMSLP01299-BWV1008.pdf)

Run `node corpus/bwv1008/prepare-movements.mjs /path/to/output` after `npm ci` to reproduce the five MIDI excerpts and four standalone MXL files. The recipe pins both upstream files, preserves note data, restores the inherited F clef at the standalone entrances when necessary, and rebases the MIDI windows. The Courante imports an unmodified slice of the original MXL. All five movements have zero unreviewed source features. [Source manifest](../corpus/bwv1008/sources.json)

### BWV 1008 Sarabande · complete movement comparison

The [read-only regression test](../test/bwv1008-pending.test.ts) first confirms that the strict comparator rejects the original MIDI. It then pairs events across the full track and checks the 56 performed bars of the Sarabande, with mm. 1–12 and 13–28 each played twice. All 408 written attacks agree in pitch, timing and multiplicity. The other 152 attacks follow the first voice’s trills in mm. 1, 4, 5, 8, 13, 14, 16 and 23 and inverted mordent in m. 3. The comparison checks each ornament’s alternating pitches and actual gate lengths.

Only two of the 560 note intervals disagree with this projection. At ticks 275,160 and 292,440 the score gives a dotted eighth and a quarter on D3 in voices 1 and 2. With the usual one-tick early release these would last 359 and 479 ticks. Channel 0 instead plays a zero-length D3 and a 479-tick D3 each time. Ticks 275,639 and 292,919 are the paired releases of the longer notes. Channels 1 and 2 each emit an unmatched release on both downbeats and have no attacks in the file. A new reference must preserve both durations as well as pair every release. See the [native event ledger](unmatched-midi-release-audit.md#movement-decisions).

## Reproduce the BWV 1010 Gigue score conversion

Mutopia identifies Andreas Scherer’s #518 edition as public domain. Its header documents the 1916 Schirmer viola adaptation and Mutopia’s separate cello setting. The recipe uses the **cello** wrapper. The standalone reference `bwv1010-6.mid` is the unmodified member of Mutopia’s MIDI archive. Its dotted-quarter tempo 120 corresponds to quarter-note tempo 180. The MIDI plays each reprise once. The compact score keeps the repeat marks and the player executes both reprises twice. [Mutopia #518 source and license](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=518) · [Mutopia license terms](https://www.mutopiaproject.org/legal.html) · [BWV 1010 source record](../corpus/bwv1010/sources.json)

The locked LilyPond ZIP holds the exact movement file and its cello wrapper. The wrapper member `bwv1010-lys/bwv1010.ly` has SHA-256 `400e955104437dd3d6f7e1b01af945bacb829c4cbb1ccd8e069bc953d420736a`. The recipe temporarily pads the pickup and closing bars for python-ly, then removes the known padding and restores both written repeats. It applies the source’s octave displacement uniformly and writes the source tempo, normalized metadata and a deterministic MusicXML container. The reference MIDI remains untouched. The source record locks the ZIP, movement member, recipe, MXL and MIDI. The optional transformation from the upstream LilyPond can be rerun separately. Standard CI and source-archive rebuilds consume the checked-in MXL using the Node.js toolchain.

```sh
python3 -m pip install python-ly==0.9.10
python3 corpus/bwv1010/convert-gigue.py /tmp/bwv1010-gigue.mxl
cmp corpus/bwv1010/gigue.mxl /tmp/bwv1010-gigue.mxl
```

## Wave 3 Batch 1A · BWV 1010 native cello audit

Dörffel’s 1879 Bach-Gesellschaft score provides the independent comparison. The seven-page PDF covering printed pp. 74–80 has SHA-256 `72aed5f51c7ae97492703d763b10c176635fa63a2b66edb34f9591e156d7cf28`. The candidate is Andreas Scherer’s public-domain Mutopia #518 cello setting of the Schirmer-based edition. The cello wrapper lowers the source definitions by an octave. Mutopia’s standalone MIDI exports carry one note-bearing physical track at 384 ticks per quarter and run each written reprise once. [Dörffel/BGA score](https://s9.imslp.org/files/imglnks/usimg/d/db/IMSLP01301-BWV1010.pdf) · [Mutopia #518 score and license](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=518) · [Native MIDI archive](https://www.mutopiaproject.org/ftp/BachJS/BWV1010/bwv1010/bwv1010-mids.zip)

| Movement | Decision | Independent evidence and native comparison |
| --- | --- | --- |
| Prelude | Tier 3 pending | BGA pp. 74–75 corroborate the low E♭2 opening and the final E♭-major quarter-note chord. At m. 49 BGA prints a C♯2 quarter with fermata, then a quarter rest and eighth rest. Schirmer uses a dotted quarter with fermata and two eighth rests. Four historical witness transcriptions show the quarter-note fermata and a single visible eighth rest in this irregular bar. BGA and Schirmer both place the next sounded note 2½ quarters after the initial attack. At m. 59 beat 1 the lower chord tone is A♮2 in BGA and Kellner, and C3 in the other three manuscript transcriptions. Mutopia uses A♭2, MIDI 44, held from tick 89088 to 89280. The native conversion matched all 826 attacks and holds in its own edition. The conflicting lower pitch prevents admission. |
| Courante | Tier 1 | BGA p. 77 confirms the E♭3 eighth-note pickup, two reprises, timed lower chord tones below the upper triplets at mm. 18–21 and 56–59, and the final E♭-major half-note chord plus eighth rest. There are 66 written records including both pickups and both shortened closures. The two repeated sections produce 132 visits and 930 played principal notes. The native written-order comparison matches all 465 principal attacks and their multiplicities. Three early graces account for all extra attacks and preceding release differences. |
| Sarabande | Tier 1 | OpenScore #5073025 reproduces both the tie and bass duration. On BGA p. 78, the upper A♭3 quarter at the end of m. 5 ties into the dotted eighth at the beginning of m. 6. The same printed m. 6 has a dotted-eighth E♭2 in the bass. Mutopia plays A♭3 again at tick 5760 and ends the E♭2 eighth at tick 5952, 96 ticks before the printed duration. The separate native MIDI is well-formed and confirms the reattack and shorter bass hold in that edition. |
| Bourrée I & II | Tier 1 | BGA pp. 78–79 confirm the E♭3–F3–G3–A♭3 pickup of I and G2/E♭3 pickup of II, each dance’s two reprises and the da capo. The final held chord of I is E♭2/B♭2/G3/E♭4 and II ends on E♭2/B♭2/E♭3, all dotted halves. The cut-time marking on Bourrée II replaces Schirmer’s same-length 4/4. The print’s fermata over Bourrée I’s last repeat barline is retained as a barline mark. The score returns once through I without repeating the reprises. There are 50 + 14 written records, 178 performed visits, and 1,350 performed attacks. The two originals each match every attack, multiplicity and held interval in their own written section, with 408 and 63 attacks respectively. |

The independent modern comparison identifies the four manuscript witnesses on its first page and shows mm. 49 and 59 on page 3. For the Prelude, BGA’s engraved common time and the candidate’s cut time have the same four-quarter bar. The decision depends on the m. 59 pitch disagreement. For the Sarabande, the m. 5 A♭3 begins at tick 5376. The BGA tie would make one continuous hold to 6048. Mutopia’s corresponding pair is `[5376, 5760)` and `[5760, 6048)`. [Four manuscript transcriptions, Prelude p. 3](https://cellofun.eu/wp-content/uploads/2021/06/vcsuiteIV1preludeCOMP.pdf#page=3) · [BGA pp. 74–75](https://s9.imslp.org/files/imglnks/usimg/d/db/IMSLP01301-BWV1010.pdf#page=1) · [BGA p. 78](https://s9.imslp.org/files/imglnks/usimg/d/db/IMSLP01301-BWV1010.pdf#page=5)

OpenScore Transcriptions #5073025 states CC0 1.0 in the project and the MusicXML export from Studio 4.7.7 build `b750c43`. The recipe uses MusicXML slots `[199, 231)` and the original 480-PPQ MIDI window `[512880, 605040)`, which covers two passes each of mm. 1–12 and 13–32. The A♭3 stays tied across mm. 5–6 on both passes. The printed B♭2 trill in m. 12 is disabled in the project. Its MIDI retains the full principal. The parenthesized m. 19 trill gives 24 alternating D4 and E♭4 attacks over 720 ticks, starting at local ticks 43,680 and 72,480. The tests check all 400 principal attacks, 46 additional attacks and 446 releases. The full MIDI still has two unmatched A3 release messages at tick 115,560 in Prelude m. 61. [OpenScore Transcriptions #5073025](https://musescore.com/openscore-transcriptions/scores/5073025) · [Preparation recipe](../corpus/bwv1010/prepare-sarabande.mjs) · [Interval tests](../test/studio-bwv1010.test.ts)

The Courante follows the Schirmer source for ornaments. Its m. 4 A♭3 trill is also marked in BGA. BGA additionally marks trills above D3 at m. 28, E♭3 at m. 30 and D3 at m. 56. The source’s three unmeasured acciaccaturas are absent from BGA. The native rendition starts each grace 44 ticks before the principal and ends one tick before it, shortening the preceding note to the grace onset. The principal attack and all other holds stay exact. The score retains each grace as printed notation. [BGA Courante p. 77](https://s9.imslp.org/files/imglnks/usimg/d/db/IMSLP01301-BWV1010.pdf#page=4)

| Courante measure | Grace → principal | Preceding note onset | MIDI grace interval | Principal onset |
| --- | --- | ---: | ---: | ---: |
| 2 | D3 → E♭3 | 1152 | `[1300, 1343)` | 1344 |
| 4 | A3 → B♭3 | 3456 | `[3604, 3647)` | 3648 |
| 10 | B♭3 → A3 | 10368 | `[10516, 10559)` | 10560 |

The Mutopia recipe runs LilyPond 2.26.0 to resolve relative pitches, the cello octave, exact tuplet fractions and polyphonic cursors, and compares its event stream byte for byte with the locked snapshot. It restores the reprise seams and preserves scoped note ties and triplet ratios in a deterministic stored MusicXML container. Each reference is extracted byte for byte from Mutopia’s MIDI ZIP. The two Bourrée native streams are checked at the 50-record split with their own tempo and origin. [Source manifest and hashes](../corpus/bwv1010/sources.json) · [Conversion recipe](../corpus/bwv1010/convert-lilypond.py)

```sh
python3 corpus/bwv1010/convert-lilypond.py courante /tmp/bwv1010-courante.mxl \
  --lilypond /path/to/lilypond-2.26.0/bin/lilypond \
  --reference-midi /tmp/bwv1010-courante.mid
python3 corpus/bwv1010/convert-lilypond.py bourree /tmp/bwv1010-bourree.mxl \
  --lilypond /path/to/lilypond-2.26.0/bin/lilypond \
  --reference-midi /tmp/bwv1010-bourree-i.mid \
  --second-reference-midi /tmp/bwv1010-bourree-ii.mid
```
