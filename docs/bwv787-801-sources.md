# Three-Part Sinfonias source audit

Wave 1 Batch 2 catalogued all fifteen Sinfonias and admitted BWV 787, 792, 795 and 796 at Tier 1. Batch 2b adds BWV 788, 790, 793, 794, 799 and 801. Five entries still have pending records. This audit checks both the relationship between each MusicXML file and its reference MIDI and the musical reading against an independent witness. [Batch 2b follow-up](#batch-2b-merged-keyboard-voices)

## Candidate screen

The first pass used fifteen MusicXML and MIDI pairs from the same entries in PDMX v9. The dataset index and archived score metadata identify the engraver account as `verits99` and mark the records `cc-zero`, with a CC0 1.0 URL and no license conflict. The importer read all fifteen original scores without unreviewed source features. Each pair has the same number of written bars as the independent engraving, with no repeat or jump commands and no need to expand a copied-out repeat. [PDMX v9, Zenodo](https://zenodo.org/records/15571083) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

For all fifteen works, an independent pitch and onset grid from the digitally transcribed 1853 Bach-Gesellschaft edition (BGA), plus the separate Mutopia and Noctave editions, helped identify suspect readings. The printed BGA was consulted where it resolved material discrepancies, including BWV 791 m. 5, BWV 792 m. 36, BWV 796 m. 24 and BWV 797 mm. 24–28. The digital witness and the print can differ. Historical variants and ornament realizations were assessed separately from unexplained pitch or timing changes. [BGA print, pp. 19–42](https://s9.imslp.org/files/imglnks/usimg/5/55/IMSLP396136-PMLP03268-Bach,_Johann_Sebastian-Werke_Breitkopf_Band_3_02_BWV_787-801.pdf) · [Craig Sapp's BGA transcription](https://github.com/humdrum-tools/inventions) · [Henle critical commentary](https://www.henle.de/media/d6/87/4e/1697725593/0589-1697725592-sync.pdf)

The table gives unique `(tick, MIDI pitch)` keys before reconciliation for the first PDMX candidate. The last column records the selected edition or a representative reason for deferral. A shared count gap means the same key is present in both files with different multiplicities. Full multiset equality matters even when the totals of unique keys agree.

| BWV | First PDMX entry | Bars | Score / MIDI keys | Result |
| --- | --- | ---: | ---: | --- |
| [787](../corpus/bwv787/sources.json) | [130023](https://musescore.com/user/13172/scores/130023) | 21 | 583 / 583 | Tier 1, public-domain Mutopia #142 and Noctave. The PDMX readings in m. 18 use B♮ in two registers where BGA and the selected score use B♭. |
| [788](../corpus/bwv788/sources.json) | [130024](https://musescore.com/user/13172/scores/130024) | 32 | 908 / 908 | Pending. M. 12 has D4 in place of G4 in the PDMX pairs, including #1209046. The public-domain pair leaves an unresolved B4 timing difference in m. 27 and two shared count gaps. |
| [789](../corpus/bwv789/sources.json) | [130025](https://musescore.com/user/13172/scores/130025) | 25 | 669 / 669 | Pending. PDMX #130025 and #1209051 use D3 in m. 8 where BGA uses E3. #4863284 hits an unsupported playback direction. The public-domain pair has five shared count gaps. |
| [790](../corpus/bwv790/sources.json) | [130026](https://musescore.com/user/13172/scores/130026) | 23 | 559 / 559 | Pending. PDMX uses E5 in place of G♯5 in m. 2. The public-domain score agrees with the BGA attack grid, and its MIDI leaves two shared count gaps. |
| [791](../corpus/bwv791/sources.json) | [130027](https://musescore.com/user/13172/scores/130027) | 38 | 599 / 660 | Pending. Ornament realizations reconcile. The m. 5 bass pitch and the three public-domain MIDI shared count gaps remain unresolved. |
| [792](../corpus/bwv792/sources.json) | [130028](https://musescore.com/user/13172/scores/130028) | 41 | 517 / 517 | Tier 1, PDMX CC0. The BGA print confirms the C♯5 in m. 36. The written-out ornament in m. 18 keeps the same coincident attacks as the MIDI. |
| [793](../corpus/bwv793/sources.json) | [130030](https://musescore.com/user/13172/scores/130030) | 44 | 725 / 725 | Pending. PDMX uses A3 in place of B3 in m. 31. The public-domain pair has one shared count gap. |
| [794](../corpus/bwv794/sources.json) | [130031](https://musescore.com/user/13172/scores/130031) | 23 | 572 / 572 | Pending. PDMX uses B♭3 in place of A3 in m. 9. The public-domain pair has two shared count gaps. |
| [795](../corpus/bwv795/sources.json) | [130032](https://musescore.com/user/13172/scores/130032) | 35 | 657 / 657 | Tier 1, public-domain Mutopia #199 and Noctave. The alternative agrees with BGA, including F♯4 in m. 13 where PDMX uses G4. PDMX #2216806 has an unreviewed notehead attribute and unresolved MIDI onsets. |
| [796](../corpus/bwv796/sources.json) | [130033](https://musescore.com/user/13172/scores/130033) | 33 | 622 / 622 | Tier 1, public-domain Mutopia #205 and Noctave. PDMX moves bass entries in m. 11 and uses G4 in place of G♯4 in m. 23. The BGA print confirms the selected edition's G♮2 in m. 24. |
| [797](../corpus/bwv797/sources.json) | [130034](https://musescore.com/user/13172/scores/130034) | 72 | 542 / 542 | Pending. PDMX sustains G3 in mm. 24–28 where BGA and Mutopia sustain A3. The public-domain pair has five shared count gaps. |
| [798](../corpus/bwv798/sources.json) | [130036](https://musescore.com/user/13172/scores/130036) | 31 | 756 / 756 | Pending. PDMX uses E3 in place of F♯3 in m. 8. The public-domain pair has three shared count gaps. |
| [799](../corpus/bwv799/sources.json) | [130037](https://musescore.com/user/13172/scores/130037) | 64 | 660 / 660 | Pending. PDMX uses D3 in place of E3 in m. 49. The public-domain pair has one shared count gap. |
| [800](../corpus/bwv800/sources.json) | [130039](https://musescore.com/user/13172/scores/130039) | 24 | 638 / 638 | Pending. PDMX uses E♭3 in place of F3 in m. 9. The public-domain pair has two shared count gaps. |
| [801](../corpus/bwv801/sources.json) | [130040](https://musescore.com/user/13172/scores/130040) | 38 | 670 / 670 | Pending. PDMX rewrites the bass starting on D3 in m. 23 where BGA and Mutopia use G3. CC0 #5509058 has an unmatched MIDI release at tick 3,240 for pitch 59. The public-domain pair has two shared count gaps. |

<details>
<summary>Original PDMX v9 candidate hashes</summary>

These hashes identify the bytes used in the initial screen. The archived dataset metadata credits all fifteen entries to `verits99 / MuseScore` under CC0 1.0. Only the selected editions are distributed.

| BWV | MuseScore entry | MusicXML SHA-256 | MIDI SHA-256 |
| --- | ---: | --- | --- |
| 787 | 130023 | `b7597f029f1c7c2afae4766c2634def0482d6564e3dc82258a4303243ebfc893` | `bac8cf7caf327dbe0124280e8059ae25e39381d3101d874e3122c3fdba65ceab` |
| 788 | 130024 | `7cbfd627555c4526c05207434f0466ffafe76c2f260400954465e078977a4f0d` | `f4ef26678dc1fd45288b6121bd690469912cde9b094c6d86d7496a67b4460b8b` |
| 789 | 130025 | `9b3d079184f7c5f232117c945cb9032b0701a064981c157fa10801761247e032` | `56f1e269a2424dea925940363bdf399518d5e6330293eb5c96c87aa7d13e39e4` |
| 790 | 130026 | `10aa9c6b92f9e22337c04f111b1a6641d75ee746bad413c1b9f3f4b05a0c8f3f` | `c8d055a5475f3c3a2bf4f63c0ab6e34958fe37772851098b133c39933b7bc1aa` |
| 791 | 130027 | `656d2ef71ece1d3006f5db235edff9227cc9cd0192a78f7e08dbd4290a7a7bba` | `94ac63be819dadd2a445e0ecab641b78ffd8cbb6e2347fc35488de999bb79802` |
| 792 | 130028 | `7c595184419806d652d784387cfcf2764b4bb849624748f80505a931c7507151` | `3d52e007340210a2d588098d2a5d076e9dc3ff7bb5fae668ceb9373219375f77` |
| 793 | 130030 | `9bb1a899cf07fb17bb0a14078121451f8c9e359954c171aa834e4027a6d347da` | `9e078bd5d22a1ada98d41ee63c0518864130764a4032d21f92474a3fd6a061bb` |
| 794 | 130031 | `b28a9dc8e5bd7fb12d5eac5f40723b36ff59a240a5e6eafc55ef066cbf98fad5` | `f0e4a711b7c7b9b619ad131a3fcd5a972f54acbc06cbdc4d35659de7d1bbd037` |
| 795 | 130032 | `3fdbbe5fa69b53ca1709d9cf350cae68fb16988b83d1fe23b1d95abbdb201776` | `56e476029c3464a56c5b2c95984f58660a2f593b465bd396fd68cdd5583aa159` |
| 796 | 130033 | `e1cc29b4d822365327ad364f3cc12c0678acf1ff18993d41a4ac5aa4124f4536` | `d1355bc40e986235d84f08f9c5ed31e1e87e864b204f925a61418a434336748e` |
| 797 | 130034 | `4af70b5f84bf1f16bb3eda1b56b59705affa51eb1322af22afe2a11266d56c8e` | `1861551c42032bd8f75b8bebef120689683ce2d85e1abb165ac977c17d3bce74` |
| 798 | 130036 | `99c1b764007607e394e814ea4606fceb3d372dcf60b8bf173540cecd35a53c1c` | `f97d4d650aeeed8ba396ae9ae68394abe059aa4e4144981c277ec57cd983ff27` |
| 799 | 130037 | `000227869870b1fc6397d60bd56ef45f86d073b31aae0a4ed0aaf158d9954ea6` | `49cc4f9e396c13d393e30891bd559ddf958612c557384498939697be5f75f72b` |
| 800 | 130039 | `aca80147e511f4de3f0f5aed6197b8266d16f0b665540ab4ba2b59d782c69b05` | `8b394bfd115585e7a1c241cb6430348701af7acc7fb49136031deef7f83d1751` |
| 801 | 130040 | `addad60caa372cddce7e6636852929738ad790675b8eeb96ec724446cae46684` | `03b4a437d55c5b994dc9835e33dc3fd2605fd35b85b90d5c500a0c0551eb5852` |

</details>

## Locked editions and onset exceptions

Noctave identifies the three MusicXML conversions as public domain and links to the original public-domain Mutopia engravings and reference MIDI by Olivier Vermersch. The Mutopia records do not identify the print edition. BGA is an independent witness. The corpus holds unmodified MusicXML and MIDI bytes with separate attribution, licence, download URLs and SHA-256 in each manifest. For BWV 792, both files are from the same PDMX archive entry and retain the CC0 1.0 credit to `verits99`. [BWV 787 Noctave](https://noctavepiano.com/en/free-library/bach-sinfonia-1-bwv-787/) · [Mutopia #142](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=142) · [BWV 795 Noctave](https://noctavepiano.com/en/free-library/bach-sinfonia-9-bwv-795/) · [Mutopia #199](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=199) · [BWV 796 Noctave](https://noctavepiano.com/en/free-library/bach-sinfonia-10-bwv-796/) · [Mutopia #205](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=205)

| BWV | Selected score / MIDI keys | Reconciliation |
| --- | ---: | --- |
| 787 | 562 / 556 | Six written second-voice onsets fall strictly within already held same-pitch MIDI notes. Each onset is anchored in the manifest. |
| 792 | 517 / 517 | Exact pitches, onsets and multiplicities. |
| 795 | 650 / 650 | Exact pitches, onsets and multiplicities. |
| 796 | 631 / 622 | Nine written second-voice onsets fall strictly within already held same-pitch MIDI notes. Each onset is anchored in the manifest. |

All four accepted pairs have zero MIDI-only keys and zero count differences at shared keys. Tests check that every documented overlap has one written attack, has no independent attack in the MIDI, and falls strictly within a same-pitch note already held in the MIDI. After removing only those individually documented overlaps from the comparison, the complete multisets agree. The compact Score IR still retains the written attacks and ties.

## BWV 791 ornament diagnostics

PDMX #130027 has 599 unique written keys and 660 MIDI keys, with underlying multiplicity totals of 606 and 667. On its 480-tick-per-quarter MIDI grid, 61 written-only keys and 122 MIDI-only keys reconcile as 61 explicitly notated on-beat graces and 61 delayed principals of the same written pitch. The principal delays are seven of 30 ticks, one of 120, forty-eight of 240, one of 480 and four of 960. The full attack multiplicities agree after those realizations. On beat 3 of m. 5 the lower part also has G3 in both PDMX files, where the BGA print gives E♭3. The recorded PDMX edition supplies no witness for that reading. [BGA p. 24](https://s9.imslp.org/files/imglnks/usimg/5/55/IMSLP396136-PMLP03268-Bach,_Johann_Sebastian-Werke_Breitkopf_Band_3_02_BWV_787-801.pdf#page=6) · [Neue Bach-Ausgabe alternate reading](https://imslp.eu/files/imglnks/euimg/4/43/IMSLP863683-PMLP738107-bachNBAV%2C3anhangIIsinfonia5BWV791.pdf#page=2)

The public-domain Noctave and Mutopia #204 files match at all 427 unique onset keys. At MIDI ticks 13,824 (C5), 18,432 (B♭4) and 32,256 (A♭4), the score has two simultaneous attacks against one in MIDI at 384 ticks per quarter. A second `verits99` entry, #743891, retains the suspect pitch reading. The CC0 #6407904 candidate stops at an unsupported playback direction in m. 1. These candidates stay in the audit rather than the shipped corpus. [Mutopia #204](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=204) · [CC0 alternative #6407904](https://musescore.com/score/6407904)

## Batch 2b merged keyboard voices

The Mutopia exports use one note track and channel per staff, plus a control track. Distinct keyboard voices on each staff feed the same MIDI stream. The audit establishes this routing from attacks where exactly one written note matches exactly one MIDI note at the same pitch and tick. Every staff and voice involved in an anchor must have a consistent route to the stream that contains the single merged attack. A genuinely single-stream reference can establish the shared route directly. The original MIDI and score are both retained. [Mutopia BWV 788 LilyPond source](https://www.mutopiaproject.org/ftp/BachJS/BWV788/bwv788/bwv788.ly) · [BGA print, pp. 19–42](https://s9.imslp.org/files/imglnks/usimg/5/55/IMSLP396136-PMLP03268-Bach,_Johann_Sebastian-Werke_Breitkopf_Band_3_02_BWV_787-801.pdf)

`expected.collapsedMidiUnisons` pins each exception to a score tick, MIDI pitch and the complete set of distinct written voices. A shared key must have one reference attack and exactly one written attack per listed voice. A stale or duplicate anchor, an extra gap, and a route to a different MIDI track, port or channel all fail verification. Multipart scores retain their existing strict shared-count checks. This evidence affects offline Tier 1 verification and its summary metadata. The compact scores retain all written voice attacks.

For the six newly playable works, the archived Noctave MusicXML has public-domain rights text and identifies Olivier Vermersch's Mutopia edition. The reference is that edition's unmodified MIDI. Both originals are locked in the source manifests. The table counts unique onsets before accounting for individual held-note overlaps, and lists the simultaneous merges separately.

| BWV | Public-domain source | Written bars | Score / MIDI keys | Held overlaps | Anchored merges | Independent reading |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| [788](../corpus/bwv788/sources.json) | [Mutopia #140](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=140) | 32 | 733 / 731 | 2 | 2 | BGA p. 21 places B♮4 on the last eighth of m. 27. The preceding C5 is an eighth tied to a quarter. The extra half-quarter in the digital transcription comparison came from its reading of the tied C5. |
| [790](../corpus/bwv790/sources.json) | [Mutopia #172](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=172) | 23 | 549 / 547 | 2 | 2 | The entire pitch and onset grid agrees with the BGA transcription. |
| [793](../corpus/bwv793/sources.json) | [Mutopia #175](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=175) | 44 | 724 / 723 | 1 | 1 | BGA p. 28 gives A2 at the end of m. 34 and D3 at the start of m. 35. |
| [794](../corpus/bwv794/sources.json) | [Mutopia #176](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=176) | 23 | 560 / 556 | 4 | 2 | BGA p. 29 gives F3 and E3 in m. 13, F5 and D5 in m. 18, and A3 in the bass of m. 19. |
| [799](../corpus/bwv799/sources.json) | [Mutopia #206](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=206) | 64 | 632 / 629 | 3 | 1 | BGA p. 39 gives B5 at the end of m. 51 and F♯2 followed by F♮2 in the bass of m. 59. |
| [801](../corpus/bwv801/sources.json) | [Mutopia #145](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=145) | 38 | 666 / 666 | 0 | 2 | BGA p. 42 gives F♯5 as the sixth thirty-second note of m. 19. |

The corresponding public-domain pairs for the five remaining Sinfonias also pass the shared-route test. Their independent edition comparisons still have open differences.

| BWV | Confirmed merges | Pending edition evidence |
| --- | ---: | --- |
| [789](../corpus/bwv789/sources.json) | 5 | In m. 17, Noctave and Mutopia have two upper A4 onsets. BGA shows a tie. The MIDI explicitly reattacks at tick 25,344, so the tie reading cannot pass that same reference. CC0 #4863284 now imports but has an unresolved pitch at m. 15 and unreviewed markings. |
| [791](../corpus/bwv791/sources.json) | 3 | BGA p. 24 reads D3–F3 within the bass ascent of m. 8. The public-domain pair has F3–A♭3. PDMX #130027 retains the separate m. 5 discrepancy. |
| [797](../corpus/bwv797/sources.json) | 5 | The public-domain pair uses the early E♭3 in m. 50. BGA and the revised reading in the fair copy give F3, as documented in Henle's critical notes. |
| [798](../corpus/bwv798/sources.json) | 3 | The first bass sixteenth at beat 3 in m. 12 is B♯2 in BGA p. 36 and B♮2 in the public-domain pair. |
| [800](../corpus/bwv800/sources.json) | 2 | BGA p. 40 marks A♭2 at the second bass sixteenth of beat 4 in m. 5. The public-domain pair uses A♮2. |
