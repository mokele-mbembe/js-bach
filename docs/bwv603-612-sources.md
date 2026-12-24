# Christmas with Bach: Orgelbüchlein, BWV 603–612 🎄

Release target: all ten Christmas chorale preludes, without lowering the Tier 1 verification standard. Normal SemVer; **Christmas with Bach** is a release title, not a version suffix. This is a work-in-progress source audit, not a released ten-piece collection.

## Source candidates

The [1878 Bach-Gesellschaft edition, vol. 25](https://imslp.org/wiki/Das_Orgel-B%C3%BCchlein_%28Bach%2C_Johann_Sebastian%29) is the historical score reference. The [Mutopia catalogue](https://www.mutopiaproject.org/cgibin/make-table.cgi?collection=bachorgel&preview=1) lists all ten, but the separate digital edition rights and exact score identity must be established for each. This change only archives the digital transcriptions expressly designated Public Domain.

| BWV | Chorale | Candidate / status |
| --- | --- | --- |
| 603 | Puer natus in Bethlehem | Historical BGA score; Mutopia listing is CC BY-SA 2.5, so digital source not imported. |
| 604 | Gelobet seist du, Jesu Christ | [Mutopia #772](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=772), autograph. Written voice extraction complete; reference registration and prallprall realization need detailed audit. |
| 605 | Der Tag, der ist so freudenreich | [Mutopia #773](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=773), Peters / autograph. Written extraction complete after removing four obsolete auto-beam directives; MIDI attack discrepancies need reconciliation. |
| 606 | Vom Himmel hoch, da komm ich her | [Mutopia #704](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=704), Wolfram/Peters. Candidate reference has one written reattack inside another sounding unison; requires anchored audit. |
| 607 | Vom Himmel kam der Engel Schaar | Historical BGA score; linked digital edition marked CC BY-SA 2.5; not imported. |
| 608 | In dulci jubilo | Historical BGA score; [Mutopia #729](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=729) marked CC BY-SA 2.5; not imported. |
| 609 | Lobt Gott, ihr Christen allzugleich | [Mutopia #705](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=705), Wolfram/Peters. Six unmatched written intervals have same-pitch overlapping holds; requires anchored audit. |
| 610 | Jesu, meine Freude | [Mutopia #706](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=706), Wolfram/Peters. 13 written measures; 19 performed visits; 671 exact voice-specific MIDI intervals. |
| 611 | Christum wir sollen loben schon | Historical BGA score; linked Mutopia digital edition CC BY-SA 3.0; not imported. |
| 612 | Wir Christenleut | Historical BGA score; linked Mutopia digital edition CC BY-SA 3.0; not imported. |

## BWV 610

The original layout has two manuals and pedal. The intermediate MusicXML presents four independent contrapuntal voices, preserving literal pitches, written note values, ties, fermatas, Largo and the six-bar repeat; it does not reproduce the exact original staff layout or registration. The native reference uses 384 ticks/qn and six note tracks (plus tempo). First independently prove that tracks 1 and 2 are interval-identical, and tracks 5 and 6 are interval-identical. Keep tracks 1, 3, 4 and 5; the written pedal line corresponds to track 5 raised exactly one octave. The normalized reference has no altered time positions.

| Voice | Written attacks | Performed intervals verified |
| --- | ---: | ---: |
| Soprano | 39 | 57 |
| Alto | 146 | 215 |
| Tenor | 149 | 213 |
| Pedal | 122 | 186 |
| Total | 456 | 671 |

The 671 note intervals match on start, pitch and end independently by voice, including 13 same-onset/pitch multiplicities across voices (658 unique attack keys). No unmatched MIDI releases. The MusicXML importer reported zero unreviewed source features.

The original LilyPond and MIDI, captured LilyPond 2.26.0 event list and deterministic score and reference conversion recipes are locked in the [manifest](../corpus/bwv610/sources.json). Regenerate and verify:
```sh
python3 corpus/bwv610/convert-chorale.py /tmp/bwv610.mxl --lilypond /path/to/lilypond-2.26.0/bin/lilypond
node corpus/bwv610/normalize-midi.mjs /tmp/bwv610.mid
cmp /tmp/bwv610.mxl corpus/bwv610/chorale.mxl
cmp /tmp/bwv610.mid corpus/bwv610/chorale.reference.mid
npm test
```

## Locked, non-playable candidates

The four candidate sources are staged in `corpus/bwv603-612-candidates` (no source manifest, no playback or page release). They came from the Public Domain catalogue entries above. The .events files record the actual LilyPond extractor outputs only, not a verified MusicXML. In the reference comparison used here, tracks 1/3/5 were provisionally chosen for 604 and 605, 1/2/3 for 606 and 609, with the 606 pedal raised one octave. These are preliminary diagnostics, not a verification waiver.

- BWV 604 — SHA-256 (LilyPond / original MIDI): `c3a598b8b13fd9af98fd9cbda22e65f894a5a0c36547100233cc8a0db900234b / 4244bc0fdf955aa967e7a359036ac9a97daf655170b45006f45e98d7a187b72f`.
- BWV 605 — SHA-256 (LilyPond / original MIDI): `9c9ea499bf332c598a346594a0be964ba28c62fda8e00ea65c9553a2f607114a / c5e0b2b064932411014da08ece160e037c3b8d494ddcdfa05e3203530baa5c3e`.
- BWV 606 — SHA-256 (LilyPond / original MIDI): `4b321e4bc552a59d0383b56078d93086e631a6c6771befa6cc5a414714475d37 / 31a52783a68c096b03476ec56a8b9fefe99a34283600f8e1c9f2b41ac720ae34`.
- BWV 609 — SHA-256 (LilyPond / original MIDI): `4bc8e7752edbe785302f04af5b0a65a4013f9d81eb6cad47c70274b1c2681007 / b940a739b36566521356c338cccc26466efb0d4bf09f440e4f3f3e7af6fd9937`.


Release gate: all ten source identities, written score and independent reference audits pass; any source differences are anchored and documented, not ignored. Run full corpus/compact/browser checks; update catalogue counts and normal package version only once the release corpus is known. Do not publish a partial or unverified Christmas claim.
