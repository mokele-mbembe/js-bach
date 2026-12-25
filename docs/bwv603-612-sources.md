# Christmas with Bach: Orgelbüchlein, BWV 603–612 🎄

All ten Christmas chorale preludes from Johann Sebastian Bach's *Orgelbüchlein* (`BWV 603–612`) are included in `@mokele-mbembe/js-bach` `0.9.2` (**Christmas with Bach**) at **Tier 1**. Every score uses a unified single-part three-staff Organ layout (`P1` staves 1 and 2 `manual`, staff 3 `pedal`) at 8' written pitch, checked measure by measure against Wilhelm Rust's [1878 Bach-Gesellschaft Ausgabe, Band 25.2](https://imslp.org/wiki/Das_Orgel-B%C3%BCchlein_%28Bach%2C_Johann_Sebastian%29) (pp. 6–17). No CC BY-SA 2.5/3.0 digital editions are used.

| BWV | Chorale | Key | Source and licence | Tier |
| --- | --- | --- | --- | --- |
| 603 | Puer natus in Bethlehem | G minor | Direct public-domain LilyPond 2.26.0 transcription of Rust, BGA XXV/2, pp. 6–7 (`Public Domain` / `CC0 1.0`). | Tier 1 |
| 604 | Gelobet seist du, Jesu Christ | C major | [Mutopia #772](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=772), Urs Metzger after autograph (`Public Domain`), checked against BGA p. 8. | Tier 1 |
| 605 | Der Tag, der ist so freudenreich | G major | [Mutopia #773](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=773), Urs Metzger after Peters / autograph (`Public Domain`), checked against BGA p. 9. | Tier 1 |
| 606 | Vom Himmel hoch, da komm' ich her | D major | [Mutopia #704](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=704), Urs Metzger after Wolfram/Peters (`Public Domain`), checked against BGA p. 10. | Tier 1 |
| 607 | Vom Himmel kam der Engel Schaar | G minor | [MuseScore #19759990](https://musescore.com/user/5391656/scores/19759990), Henninng (`CC0 1.0`), Studio 4.7.8 export checked against BGA pp. 10–11. | Tier 1 |
| 608 | In dulci jubilo | A major | [MuseScore #19760464](https://musescore.com/user/5391656/scores/19760464), Henninng (`CC0 1.0`), Studio 4.7.8 export with BGA p. 13 mm. 36–37 second pedal voice restored. | Tier 1 |
| 609 | Lobt Gott, ihr Christen allzugleich | G major | [Mutopia #705](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=705), Urs Metzger after Wolfram/Peters (`Public Domain`), normalized to BGA p. 13 8' written pedal pitch. | Tier 1 |
| 610 | Jesu, meine Freude | C minor | [Mutopia #706](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=706), Urs Metzger after Wolfram/Peters (`Public Domain`), checked against BGA p. 14. | Tier 1 |
| 611 | Christum wir sollen loben schon | E minor | [MuseScore #19789660](https://musescore.com/user/5391656/scores/19789660), Henninng (`CC0 1.0`), Studio 4.7.8 export checked against BGA p. 15. | Tier 1 |
| 612 | Wir Christenleut' | G minor | [MuseScore #19789987](https://musescore.com/user/5391656/scores/19789987), Henninng (`CC0 1.0`), Studio 4.7.8 export restored to BGA pp. 16–17 16-measure form. | Tier 1 |

## Interval and edition evidence

| BWV | Written slots | Performed visits | Written performed note intervals | Reference MIDI intervals | Difference summary |
| --- | ---: | ---: | ---: | ---: | --- |
| 603 | 17 | 17 | 426 | 426 | 0 differences (exact multi-channel LilyPond 2.26.0 intervals at 384 PPQ). |
| 604 | 12 | 12 | 272 | 271 | 1 written unison merged into native hold (`D4` at tick `9216`). |
| 605 | 19 | 24 | 672 | 666 | 7 written intervals covered by native holds (1 longer native hold joins 2 overlapping `C4` holds). |
| 606 | 10 | 10 | 324 | 323 | 1 alto `F#4` reattack (`[7296, 66, 7392]`) covered by held `[6912, 66, 7680]`. |
| 607 | 19 | 19 | 562 | 562 | 0 differences across 5 voice tracks at 480 PPQ (1-tick Studio release gap). |
| 608 | 37 | 37 | 697 | 697 | 0 differences across 5 voice tracks at 480 PPQ, including restored BGA mm. 36–37 second pedal voice. |
| 609 | 11 | 11 | 367 | 361 | 2 same-onset unisons and 4 reattacks covered by longer native holds; pedal normalized `+12` to 8' written pitch. |
| 610 | 13 | 19 | 671 | 671 | 0 differences across 4 voices (57 / 215 / 213 / 186 intervals) through the mm. 1–6 repeat. |
| 611 | 15 | 15 | 539 | 545 | 6 additional Studio ornament attacks from the 3 upper mordents in mm. 2, 3 and 10 (`start-note="main"`). |
| 612 | 16 | 16 | 549 | 549 | 0 differences across 4 voice tracks at 480 PPQ in the restored 16-measure through-composed BGA form. |
| **Total** | **169** | **180** | **5,079** | **5,071** | **All 5,079 written intervals verified.** |

### Source notes by group

- **BWV 603 (*Puer natus in Bethlehem*, BGA XXV/2, pp. 6–7):** Transcribed directly from Rust's 1878 public-domain BGA engraving (`3/2` with half-note pickup, one-flat Dorian signature on G). Retains the literal unflattened `E3` in the m. 2 tenor arpeggio, the cross-staff alto arpeggios in mm. 12–15 (`\staffdown` / `\staffup`), and the five-voice closing G-major cadence with divided tenor (`B♮3` over tied `G3`).
- **BWV 604, 605, 606, 609 and 610 (Mutopia #772, #773, #704, #705, #706):** LilyPond 2.26.0 resolves relative pitches, inherited durations, ties, fermatas, repeats (`BWV 605` mm. 1–5; `BWV 610` mm. 1–6) and explicit alto switches between the upper and lower manuals (`7` switches in `BWV 610`). In `BWV 606`, `BWV 609` and `BWV 610`, Mutopia's `\clef "bass_8"` 16' pedal encoding and physical pedal MIDI track are shifted `+12` semitones to match BGA's 8' written bass-clef pitch (`G2–D4` in `BWV 609`, `C2–C4` in `BWV 610`). `BWV 604` retains its written `\prallprall` as `other-ornament`.
- **BWV 607, 608, 611 and 612 (MuseScore #19759990, #19760464, #19789660, #19789987):** Deterministic Node recipes ([prepare-christmas-studio.mjs](../scripts/prepare-christmas-studio.mjs)) verify the unchanged CC0 1.0 `.mscz` projects and raw Studio 4.7.8 (`f40e076`) exports, merge the manuals and pedal into one three-staff `Organ` part, drop hidden registration duplicate staves (`show=0` in `BWV 607` and `BWV 611`) and closing playback ritardando tempo steps, and emit per-voice routed projects so unison crossings keep full held durations in `chorale.reference.mid`.
  - In **BWV 608**, mm. 36–37 restore the omitted BGA p. 13 second pedal voice (`r2 r4 F#3 E3 D3 | E3.`) underneath the tied `A3`.
  - In **BWV 611**, the three upper mordents in mm. 2, 3 and 10 carry explicit `start-note="main"`, matching both Studio's 6 extra attacks and `js-bach`'s optional ornament renderer (`+6` notes).
  - In **BWV 612**, the unprinted repeat of mm. 9–15, its invisible m. 9 `C4` reattack voice and duplicate first-ending bar are removed to restore BGA pp. 16–17's 16-measure through-composed form (`len="8/8"` on m. 16).

Every manifest pins its original source files, checksums and deterministic recipes, verified by [christmas-organ-source.test.ts](../test/christmas-organ-source.test.ts), [christmas-organ.test.ts](../test/christmas-organ.test.ts) and [bwv610.test.ts](../test/bwv610.test.ts).
