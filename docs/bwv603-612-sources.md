# Christmas with Bach: Orgelbüchlein, BWV 603–612 🎄

Release target: ten Christmas chorale preludes, without lowering the Tier 1 verification standard. Normal SemVer; **Christmas with Bach** is a release title, not a version suffix. This is a draft source audit, not a released ten-piece collection.

The [1878 Bach-Gesellschaft edition, vol. 25](https://imslp.org/wiki/Das_Orgel-B%C3%BCchlein_%28Bach%2C_Johann_Sebastian%29) is a historical reference. The [Mutopia catalogue](https://www.mutopiaproject.org/cgibin/make-table.cgi?collection=bachorgel&preview=1) lists all ten. This branch only archives digital transcriptions expressly designated Public Domain and representing historical scores. The separate digital edition rights and exact source identity remain important.

| BWV | Chorale | Source and audit status |
| --- | --- | --- |
| 603 | Puer natus in Bethlehem | Historical BGA score; Mutopia listing CC BY-SA 2.5; digital candidate not imported. |
| 604 | Gelobet seist du, Jesu Christ | [Mutopia #772](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=772), autograph. Tier 1. |
| 605 | Der Tag, der ist so freudenreich | [Mutopia #773](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=773), Peters / autograph. Tier 1. |
| 606 | Vom Himmel hoch, da komm ich her | [Mutopia #704](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=704), Wolfram/Peters. Tier 1. |
| 607 | Vom Himmel kam der Engel Schaar | Historical BGA score; linked Mutopia digital edition CC BY-SA 2.5; not imported. |
| 608 | In dulci jubilo | Historical BGA score; [Mutopia #729](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=729) CC BY-SA 2.5; not imported. |
| 609 | Lobt Gott, ihr Christen allzugleich | [Mutopia #705](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=705), Wolfram/Peters. Tier 1. |
| 610 | Jesu, meine Freude | [Mutopia #706](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=706), Wolfram/Peters. Tier 1. |
| 611 | Christum wir sollen loben schon | Historical BGA score; linked Mutopia digital edition CC BY-SA 3.0; not imported. |
| 612 | Wir Christenleut | Historical BGA score; linked Mutopia digital edition CC BY-SA 3.0; not imported. |

## Native interval evidence

All five imported scores preserve original pitches, exact durations and written ties. The earlier LilyPond parser could not read their multi-voice structures; LilyPond 2.26.0 resolves relative pitch and duration, and a deterministic recipe emits MusicXML from the locked original written event stream. BWV 604, 605, 606 and 609 preserve the two manuals and pedal, the explicit alto staff changes, the time signature and pickup where present. BWV 610 has four independent voices instead of the printed physical staff layout; all ties, mark of Largo, fermatas and repeat remain. There are no unreviewed source features.

| BWV | Written bars | Performed visits | Written performed note intervals | Exact native intervals | Written intervals merged into native holds |
| --- | ---: | ---: | ---: | ---: | ---: |
| 604 | 12 | 12 | 272 | 271 | 1 |
| 605 | 19 | 24 | 672 | 665 | 7 (one longer native hold is the union of two written holds) |
| 606 | 10 | 10 | 324 | 323 | 1 |
| 609 | 11 | 11 | 367 | 361 | 6 |
| 610 | 13 | 19 | 671 | 671 | 0 |
| Total | 65 | 76 | 2,306 | 2,291 | 15 |

Here "Exact native" counts interval multiplicities, not unique attack keys. Every native note-on/off is paired. The original MIDI resolution is 384 ticks/qn.

BWV 604/605: the original LilyPond midi definition contains multiple registrations using the same staff names. Preserve native time positions; verify both pedal octave tracks are exact transposed duplicates, retain tracks 0/1/3/5, then remove exactly 27 and 121 same-stream identical-interval octave copies respectively. BWV 605 has two further locked registration copies (track 1 [34368,72,34560], track 3 [23952,67,24000]); both are covered by known lower native held intervals, and their matching lower-pitch written voice intervals are explicitly checked. BWV 604 retains the written prallprall using other-ornament; the reference does not realize it. BWV 605's obsolete beaming directives are removed only for LilyPond compilation, not a change to the actual notes.

BWV 606: original native pedal track is one octave below the written pitches, so only those note numbers are transposed +12. The alto F-sharp interval [7296,66,7392] is suppressed under the original longer native F-sharp [6912,66,7680].

BWV 609: the native MIDI is unchanged. Two same-onset unisons (G at 0, B at 7680) and four reattacks inside a held pitch are explicitly recorded in its manifest. Full intervals and their covering holds are tested.

BWV 610: native tracks 1/2 and 5/6 are identical registration intervals. Keep tracks 1,3,4,5 and transpose only written pedal comparison +12; 57/215/213/186 intervals per voice match onset, key and release exactly.

Every manifest pins original LilyPond, original MIDI, event snapshot and reproducible recipes. The [interval regressions](../test/christmas-organ.test.ts) verify all remaining mismatches and the [BWV 610 test](../test/bwv610.test.ts) checks per-voice intervals and repeats. No attack/release is generated to fill a reference gap.

## Release gate

All ten source identities and verification records must pass before calling the set complete. Five remaining entries need a clearly usable, exact score source and an independently usable reference. No arrangement substitutions. Run full corpus/compact/browser checks, update catalogue counts and normal package version only once the release corpus is known. Do not publish an incomplete ten-piece release claim.
