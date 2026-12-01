# BWV 1007 source audit

The six movements of Cello Suite No. 1 use the MusicXML and reference MIDI paired in PDMX v9's MuseScore entry 1107316, uploaded by `verits99`. The PDMX row identifies `metadata/5/1107316.json`, `cc-zero` with the CC0 1.0 URL, and `license_conflict=False`. The archived MuseScore metadata confirms the score, uploader, instrument, and license. The score has one Violoncello part and identifies no printed edition. [PDMX v9](https://doi.org/10.5281/zenodo.15571083) · [MuseScore entry](https://musescore.com/user/13172/scores/1107316) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

Both upstream files are kept byte for byte. The source manifest records their archive members and SHA-256 checksums. The metadata member's SHA-256 is `84f8e9980417871ed20fc9b49e1d2dfa4b7eb2746df7b79af6ef5a6e4be290ab`. [Source manifest](../corpus/bwv1007/sources.json)

Reproduce the audit with `npm run audit:sources -- corpus/bwv1007/sources.json`. The table gives zero-based, half-open MusicXML measure ranges and absolute reference MIDI ranges at 480 ticks per quarter. All six rows are playable at Tier 1, with exact matches for all 3,867 onsets and their same-pitch counts.

| Movement | MusicXML range | MIDI tick range | Matched attacks |
| --- | --- | --- | ---: |
| Prelude | [0, 42) | [0, 80640) | 656 |
| Allemande | [42, 107) | [80640, 205440) | 937 |
| Courante | [107, 192) | [205440, 327840) | 816 |
| Sarabande | [192, 225) | [327840, 375360) | 336 |
| Menuet I / II | [225, 345) | [375360, 548160) | 654 |
| Gigue | [345, 414) | [548160, 647520) | 468 |

The source writes out the reprises and the 24-bar return of Menuet I. The 120 bars in the paired Menuets comprise 48 bars of Menuet I, 48 of Menuet II and 24 of Menuet I without repeats. This agrees with the sequence in the historical editions. The Prelude has B♮ on the tenth sixteenth of m. 26, as in the Anna Magdalena Bach copy. The printed Dörffel and Schirmer/Mutopia editions have B♭ at that position. The import preserves the selected edition. [Anna Magdalena Bach copy](https://ks15.imslp.org/files/imglnks/usimg/e/ec/IMSLP483287-PMLP164349-Bach-BWV1007ms.pdf#page=2) · [Dörffel edition](https://ks15.imslp.org/files/imglnks/usimg/f/f3/IMSLP01298-BWV1007.pdf) · [Mutopia edition](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=517)

The source-feature inventory adds one reviewed presentation field, the printed part abbreviation `Vc.`. The packaged score uses the standard synthesized player, whose reference pitch remains selectable.
