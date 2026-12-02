# Two-Part Inventions source audit

The 14 playable MusicXML and MIDI pairs are original PDMX v9 exports from the same MuseScore records, credited to verits99 (account 13172). The PDMX index and the archived score metadata agree on CC0 1.0 and each index row has `license_conflict=False`. Each playable work's source manifest names both archive members and locks both files by SHA-256. The files do not identify a printed edition. The engraved staff layout is for keyboard, and the digital exports label their playback instrument as Harp (GM 47). The catalogue describes the original works as keyboard music. [PDMX v9](https://zenodo.org/records/15571083) · [verits99 collection](https://musescore.com/user/13172/sets/131468) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

Tier 1 records verify same-edition MIDI attacks and multiplicities. The measure counts are those written in the archived MusicXML. Attack counts count unique onsets by tick and pitch, excluding the written zero-duration grace notes on the score side. The corpus tests also compare all attack multiplicities after the documented grace realizations. All 14 admitted scores round-trip through Schema v1 and the source-feature inventory has zero unreviewed fields.

| BWV | MuseScore entry | Written bars | Score attacks | MIDI attacks | Differences |
| --- | --- | ---: | ---: | ---: | --- |
| [772](../corpus/bwv772/sources.json) | [130001](https://musescore.com/user/13172/scores/130001) | 22 | 478 | 478 | Exact |
| [773](../corpus/bwv773/sources.json) | [130003](https://musescore.com/user/13172/scores/130003) | 27 | 707 | 707 | Exact |
| [774](../corpus/bwv774/sources.json) | [130004](https://musescore.com/user/13172/scores/130004) | 60 | 546 | 548 | Two written graces, one shifted principal |
| [775](../corpus/bwv775/sources.json) | [130006](https://musescore.com/user/13172/scores/130006) | 52 | 554 | 554 | Exact |
| [776](../corpus/bwv776/sources.json) | [130007](https://musescore.com/user/13172/scores/130007) | 32 | 817 | 818 | Audited candidate. Playback pending an admissible edition. |
| [777](../corpus/bwv777/sources.json) | [130008](https://musescore.com/user/13172/scores/130008) | 124 | 1,094 | 1,094 | Exact with both repeats written out |
| [778](../corpus/bwv778/sources.json) | [130010](https://musescore.com/user/13172/scores/130010) | 23 | 676 | 676 | Exact |
| [779](../corpus/bwv779/sources.json) | [130012](https://musescore.com/user/13172/scores/130012) | 34 | 596 | 596 | Exact |
| [780](../corpus/bwv780/sources.json) | [130014](https://musescore.com/user/13172/scores/130014) | 34 | 599 | 599 | Exact |
| [781](../corpus/bwv781/sources.json) | [130015](https://musescore.com/user/13172/scores/130015) | 32 | 746 | 746 | Exact |
| [782](../corpus/bwv782/sources.json) | [130016](https://musescore.com/user/13172/scores/130016) | 23 | 630 | 630 | Exact |
| [783](../corpus/bwv783/sources.json) | [130017](https://musescore.com/user/13172/scores/130017) | 21 | 859 | 859 | Exact |
| [784](../corpus/bwv784/sources.json) | [130019](https://musescore.com/user/13172/scores/130019) | 25 | 564 | 564 | Exact |
| [785](../corpus/bwv785/sources.json) | [130020](https://musescore.com/user/13172/scores/130020) | 20 | 592 | 592 | Exact |
| [786](../corpus/bwv786/sources.json) | [130021](https://musescore.com/user/13172/scores/130021) | 22 | 552 | 552 | Exact |

## Grace-note realizations

Both audited pairs use 8 score ticks and 480 MIDI ticks per quarter note. The BWV 776 pair shown here is the deferred PDMX candidate.

| Work and bar | On-beat written grace in MIDI | Principal onset on the MIDI grid |
| --- | --- | --- |
| BWV 774 m. 4 | B4 at 2,640 | A4 stays on the written beat |
| BWV 774 m. 46 | B4 at 32,880 | A4 shifts from 32,880 to 33,000 (score tick 548) |
| BWV 776 m. 32 | A♭5 at 59,520 | G5 shifts from 59,520 to 59,640 (score tick 992) |

The BGA-based Mutopia engraving for BWV 774 includes the m. 4 grace. Henle's critical commentary records the additional m. 46 B grace in the Gerber and Kayser copies. For BWV 776, Henle identifies the m. 32 A♭ grace in Bach's 1723 fair copy, and the BGA-based Mutopia engraving also writes it. [Henle HN 589 critical commentary, p. 88](https://www.henle.de/media/d6/87/4e/1697725593/0589-1697725592-sync.pdf) · [Mutopia BWV 774](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=70) · [Mutopia BWV 776](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=55)

## BWV 776 pending source verification

The CC0 pair #130007 matches after reconciling the grace and principal shift. Both files use E♭3 in the lower voice on beat 4 of m. 14. The Kayser copy, the *Clavierbüchlein für Wilhelm Friedemann Bach*, and the BGA print support E♮3 there. The published source metadata gives no witness for the E♭ reading. [Kayser copy, p. 1](https://s9.imslp.org/files/imglnks/usimg/4/4a/IMSLP865290-PMLP807107-Bach-manuscript-P-219-BWV-776.pdf#page=1) · [Clavierbüchlein, p. 2](https://s9.imslp.org/files/imglnks/usimg/2/2a/IMSLP866549-PMLP807107-Bach-BWV-776-Klavierbuchlein.pdf#page=2) · [BGA print, p. 6](https://s9.imslp.org/files/imglnks/usimg/2/28/IMSLP00751-BWV0776.pdf#page=1)

The public-domain Noctave and Mutopia #55 pair has E♮3 in m. 14. Its fourth bass sixteenth in m. 17 is B♭3. Bach's fair copy and the BGA print give D♭4. PDMX #5959406 has E♮3 and D♭4 in these bars. Batch 2b imports the original score with its static playback dynamics and 156 fingering indications classified as deferred. The full MIDI multiset has 791 onsets from 732 written attacks, 58 realized ornament attacks and one A♭5 grace. The principal G5 moves from tick 59,520 to 59,565. [Noctave edition](https://noctavepiano.com/en/free-library/bach-invention-5-bwv-776/) · [Bach's fair copy, p. 2](https://s9.imslp.org/files/imglnks/usimg/c/c4/IMSLP865100-PMLP807107-Bach-manuscript-P-610-BWV-776.pdf#page=2) · [PDMX alternate score](https://musescore.com/score/5959406)

The archived upload credits transcription and fingering to Leon Kopecny (`leonkopecny11`). Both archived files have CC0 1.0 evidence, and the PDMX index records no license conflict. The external Glenn Gould recording linked in the listing is a separate item. The MusicXML SHA-256 is `e9b6f4e3afdf80eb98482aae1ac151874b2ed0a8c5751a0b6b0f9899b902d013` and the MIDI SHA-256 is `3f2d83bfcd158e3ac9399a1d81b28d061417d12aad99ce81d1815e6aa13b4a53`. In m. 32 the candidate writes two short notes, F5 and E♭5, between the dotted G5 and the F5 on beat 2. BGA and Bach's fair copy place a third short F5 there. This cadence discrepancy keeps BWV 776 unavailable. [PDMX v9](https://zenodo.org/records/15571083) · [BGA print, p. 7](https://s9.imslp.org/files/imglnks/usimg/2/28/IMSLP00751-BWV0776.pdf#page=2)

## BWV 777 written-out repeats

The BGA print repeats mm. 1–20 and 21–62. The PDMX MusicXML has 124 linear bars because each section is copied in full, and its MIDI already follows that order. The reference uses `repeatMode: "performed"`. Comparing the PDMX score with the expanded BGA-based Mutopia engraving gives 1,094 identical pitches, onsets and releases in quarter-note units. The E5 and E3 dotted eighths in BGA mm. 46 and 50 use tied eighth and sixteenth notes in PDMX mm. 66/108 and 70/112. The selected digital version has a different editorial tempo and omits the BGA print's closing fermatas. BGA and Mutopia are comparison sources. [1853 BGA print, pp. 7–8](https://s9.imslp.org/files/imglnks/usimg/3/32/IMSLP00752-BWV0777.pdf) · [Mutopia BWV 777](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=159)
