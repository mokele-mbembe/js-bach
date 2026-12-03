# Goldberg Variations · Wave 1 Batch 5 source audit

The catalogue records the opening Aria, Variations 1–30 and the closing Aria da capo in performance order. Each admitted movement has a same-entry MusicXML and MIDI comparison and a separate review against Carl Ferdinand Becker’s 1853 Bach-Gesellschaft edition (BGA), vol. III, pp. 263–308. The print anchors the written pitches, ornaments and reprise boundaries. The scan used here has SHA-256 `f1600d575f7ee5fec1cf199cbdfe2884ba13669cb0eda0785c3835f33395b994`. [Catalogue and source records](../corpus/bwv988/sources.json) · [1853 BGA print](https://s9.imslp.org/files/imglnks/usimg/f/f8/IMSLP00823-BWV0988.pdf)

## Candidate editions and licences

| Source | Licence and audit result |
| --- | --- |
| [PDMX v9 #1671046, verits99](https://musescore.com/user/13172/scores/1671046) | The archived uploader record and PDMX index identify CC0 1.0 with no licence-conflict flag. This one-part, two-staff harpsichord edition writes out both reprise passes in the score. Its original MusicXML and reference MIDI are the pair used for admitted movements. |
| [PDMX v9 #48072, OpenGoldberg](https://musescore.com/opengoldberg/goldberg-variations) and [#1214786, Werner Schweer](https://musescore.com/user/3/scores/1214786) | The PDMX rows and archived score records state CC0 1.0 with no licence conflict. The MusicXML files differ and the downloaded MIDI members are byte-identical. Both MusicXML imports contain a blank instrument name. A temporary diagnostic name allowed examination of the written measures. The whole score still fails strict ending validation in Variation 16, and the Aria MIDI does not cover both reprise passes as encoded in the score. |
| [PDMX v9 #15911, OpenGoldberg Aria](https://musescore.com/opengoldberg/scores/15911) | The standalone review edition is CC0 1.0 with no licence conflict. After temporarily naming its blank instrument in the diagnostic copy, both reprises expand to 64 bars. The native reference leaves 70 score-only and 258 MIDI-only attacks, including the anchored grace/principal timing examples below. |
| [Mutopia keyboard collection](https://github.com/MutopiaProject/MutopiaProject/tree/master/ftp/BachJS/BWV988) | The 31 original LilyPond headers, one for the Aria and one per variation, declare CC BY-SA 3.0. The [Aria #979](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=979) and its native MIDI are outside this batch’s licence scope. [Mutopia #2203](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2203) is CC BY-SA 4.0 and changes the scoring and octave placement for two to four guitars. |
| [Noctave Aria](https://noctavepiano.com/en/sheet-music/bach-goldberg-aria/) | The derivative MusicXML is CC BY-SA 4.0 and credits JD Erickson / Mutopia. No matching MIDI was found under an allowed licence. The [native Mutopia Aria MIDI](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=979) is CC BY-SA 3.0. |
| [Nuno R. Rodrigues’s 2024 OpenGoldberg update, IMSLP #936505](https://imslp.org/wiki/Goldberg-Variationen%2C_BWV_988_(Bach%2C_Johann_Sebastian)) | CC BY-SA 4.0. IMSLP provides the PDF and paired rendered MP3 (#936506). The [linked MuseScore entry #14014618](https://musescore.com/user/27683639/scores/14014618) is absent from PDMX v9, and no matching MusicXML and MIDI pair was available through the sources reviewed. |

The [PDMX v9 dataset](https://zenodo.org/records/15571083) supplies the original members below. [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

| PDMX metadata | MXL SHA-256 | MIDI SHA-256 |
| --- | --- | --- |
| `metadata/6/1671046.json` | `e435c546e85ba8a7a0d1f46cd181abed8ed688721a78662ba3fe0c61e5c9e177` | `95f7992bcdc5d85a0d6921caf9de2f1a0fae48196a3f6fc991514bded41bbfbf` |
| `metadata/8/48072.json` | `0672c4cb01c9c8d98ec2547d5064b17200548b9f2a08e3e0c9fd25b75696868e` | `ddcc8fb0776c4c7948459242f4d4dc171065f2ccec130d38da13f0c35fab3e25` |
| `metadata/5/1214786.json` | `39f0d8f4d27da43e13319aae2ef1f1c63ef2d4ea09e9215bf71342442b7e337f` | `ddcc8fb0776c4c7948459242f4d4dc171065f2ccec130d38da13f0c35fab3e25` |
| `metadata/2/15911.json` | `d4b578d7cc4bcc4d66e720ddddcb64ff3fd4ebc8f9490de8e68ba613bf1d4813` | `94cdb2bcd7a15dc65ea132d4bee0aea4316e41801162f2c174c7399955977bab` |

The manifest stores the #1671046 archive members, original file hashes and attribution to verits99 / MuseScore. Score ranges are zero-based, half-open indexes into the original `<measure>` array. MIDI ranges are half-open intervals on the original 480-PPQ timeline. The checks slice the score and select the corresponding MIDI events without rewriting either original file. Bar counts in the selected edition can include both written-out passes. An equal count of unique pitches and onsets is insufficient on its own. Admission also checks multiplicity at every shared onset and compares specific passages, repeat seams and disputed pitches against the BGA print.

The source-feature review classifies `clef/@after-barline` as engraving placement. The importer still keeps the clef, staff and tick where it takes effect. The single reviewed attribute occurs 11 times in the #1671046 source. [MusicXML clef specification](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/clef/)

## Aria and Aria da capo

BGA p. 263 has 32 written bars in G major and 3/4, divided into two 16-bar reprises. The opening upper line is G5–G5–A5–B5, with a mordent on the dotted A5. The next bar prints the grace notes G5 and E5 before F♯5 and D5 respectively. The Quodlibet ends with “Aria da Capo e Fine” on p. 308. The instruction refers back to p. 263, with no separately engraved Aria or separate repeat instructions at the end. [BGA Aria, p. 263](https://s9.imslp.org/files/imglnks/usimg/f/f8/IMSLP00823-BWV0988.pdf#page=1) · [BGA Quodlibet, p. 308](https://s9.imslp.org/files/imglnks/usimg/f/f8/IMSLP00823-BWV0988.pdf#page=46)

In #1671046 the opening score range is `[0, 64)` and the return is `[1878, 1942)`. The two slices’ note and rest events agree measure by measure. Their native MIDI ranges `[0, 92160)` and `[2764320, 2856480)` yield identical relative discrepancies. Each has 968 unique score keys, 1,003 MIDI keys, 62 score-only keys and 97 MIDI-only keys, with zero shared-count gaps. Examples below use ticks relative to the movement start on the 480-PPQ reference grid. Printed measure numbers are for the first pass.

| Candidate · printed bar | Score and reference evidence |
| --- | --- |
| #15911 · m. 2 | The score places the G5 grace and its F♯5 principal at tick 1680, and the E5 grace and its D5 principal at tick 1920. The MIDI starts the two grace notes on those ticks and moves the principals to 1800 and 2400. BGA confirms the written pitches and grace attachments. |
| #1671046 · m. 4 | BGA prints E4 as a grace to the half-note D4 at the end of the bar. The candidate MIDI starts E4 at the nominal principal tick 4800 and delays D4 to 5280. |
| #1671046 · m. 6 | BGA prints a turn sign on the final F♯5. The candidate realizes it with four literal attacks. Its E5–D5–E5 are at 8460, 8520 and 8580, versus 8469, 8511 and 8550 in the MIDI. The BGA sign explains the context for the differences and supplies no exact timing for choosing between the two realizations. |
| #1671046 · m. 9 | BGA prints a mordent on dotted C♯5. The candidate expands it into measured notes including a B4 at 12540. Its native MIDI has B4 at 12559. |

Both Aria entries remain unavailable with Tier 3 pending evidence. The identified grace realizations explain individual differences. The full attack multisets still require independently reviewed anchors before either movement can reuse a playable asset.

## Movement review

The table gives the raw #1671046 differences before applying any documented anchors. Its two keyboard staves contain the source voice numbers, including passages where a line crosses staves. The print's manual indications are recorded where relevant below. They describe keyboard technique and are outside the playback and mixing model. No proposed source exceptions are applied to unavailable movements.

The six Tier 1 movements use the same locked CC0 audio comparison pair. Variations 7 and 23 explicitly account for the native grace attacks. The Quodlibet pins the 28 offsets of ±19 MIDI ticks to the printed trills and preserves the native pickup padding. Its performance contains two written-out passes of each reprise. The strict audit checks exactly one MIDI attack per shift. The source preserves the Quodlibet's music separately from the repeat of the Aria.

| Movement | BGA pp. | Native score-only / MIDI-only / shared count gaps | Result | Print and source evidence |
| --- | --- | ---: | --- | --- |
| Aria | 263 | 62 / 97 / 0 | Tier 3 pending | G major, 3/4, two reprises. Grace notes in mm. 2 and 4 and the turn and mordent in mm. 6 and 9 account for only part of the differences. |
| Variation 1 | 264–265 | 0 / 0 / 0 | Tier 3 pending | In 3/4, crossed right hand has D3 in m. 4. Both native exports have F♯3. |
| Variation 2 | 265–266 | 0 / 0 / 0 | Tier 3 pending | Both reprises have alternate endings. BGA m. 20 has E4 where the native pair has D4. Diagnostic #48072 preserves E4 and reconciles eight ornament notes, but its complete source fails navigation validation elsewhere. |
| Variation 3 — Canon at the Unison | 266–267 | 0 / 0 / 0 | Tier 3 pending | Canon at the unison in 12/8. The native pair misses C♯5 in m. 6 and D♯5 in mm. 10–11. |
| Variation 4 | 268 | 0 / 0 / 0 | Tier 3 pending | Imitative 3/8 with two pairs of alternate endings. At the final first ending the native pair reattacks the tied C4. Diagnostic #48072 retains it and reconciles four ornament notes, with the same whole-file blocker as Variation 2. |
| Variation 5 | 268–269 | 0 / 0 / 0 | Tier 3 pending | Crossed hands, a 1 ovvero 2 Clav. Native G4 at m. 14 beat 2 conflicts with the printed B4. |
| Variation 6 — Canon at the Second | 270 | 0 / 0 / 0 | Tier 3 pending | Canon at the second in 3/8. BGA m. 11 last beat explicitly has B♭4; native B♮4. |
| Variation 7 | 271 | 6 / 12 / 0 | Tier 1 | 6/8, a 1 ovvero 2 Clav. The BGA ornaments in mm. 8, 15 and 16 match six principal shifts and six grace attacks across the written-out repetitions. |
| Variation 8 | 272–273 | 1 / 2 / 0 | Tier 3 pending | 3/4, a 2 Clav. BGA has D4 in the second sixteenth of m. 3; native E4. |
| Variation 9 — Canon at the Third | 273 | 4 / 8 / 0 | Tier 3 pending | Canon at the third. BGA closes with a D2 attack in m. 16; native E2. OpenGoldberg has an unmatched tie in m. 13. |
| Variation 10 — Fughetta | 274 | 0 / 0 / 0 | Tier 3 pending | Cut-time Fughetta, a 1 Clav. The m. 8 measured ornament delays the separate A3 past the printed beat. |
| Variation 11 | 274–275 | 0 / 0 / 0 | Tier 3 pending | 12/16, a 2 Clav. The m. 15 measured trill shortens the separate E5 attack. Reprise count differences around mm. 7 and 15 still need review. |
| Variation 12 — Canon at the Fourth | 276–277 | 4 / 8 / 0 | Tier 3 pending | Canon at the fourth, with two written reprises. The native second reprise has an unmatched tie at archive m. 754, voice 2. |
| Variation 13 | 278–279 | 15 / 15 / 0 | Tier 3 pending | 3/4, a 2 Clav. An unmatched tie at archive m. 813 prevents strict compilation. The native G5 in archive m. 783 also differs by 30 ticks. |
| Variation 14 | 280–281 | 0 / 0 / 0 | Tier 1 | 3/4, a 2 Clav. The native pair preserves the lower E4s in m. 3 and G♯4 in m. 25. Both reprises and the measured realizations of the printed ornaments were checked. |
| Variation 15 — Canon at the Fifth | 282–283 | 0 / 0 / 0 | Tier 3 pending | Canon at the fifth in contrary motion, G minor, 2/4. The native score begins the lower treble figure 120 ticks too early in m. 8, and uses an inherited one-sharp signature. |
| Variation 16 — Ouverture | 284–285 | 10 / 20 / 0 | Tier 3 pending | Ouverture, a 1 Clav., dotted 2/2. The second ending starts 3/8 and the final ending returns to cut time. The native pair uses 2/2 throughout. |
| Variation 17 | 286–287 | 2 / 4 / 0 | Tier 3 pending | 3/4, a 2 Clav. The last part of the treble-bass crossing in m. 20 and B3 vs G3 in m. 29 block admission. The E5–D5 grace in m. 28 is explained. |
| Variation 18 — Canon at the Sixth | 288 | 0 / 0 / 0 | Tier 1 | Canon at the sixth in cut time. B4 held under the G5 entry and two 16-bar reprises. Native pair and OpenGoldberg’s written performance agree on the principal attacks. |
| Variation 19 | 289 | 0 / 0 / 0 | Tier 3 pending | 3/8, a 1 Clav. BGA ties C4 across mm. 31–32. Both native files reattack it in both passes. |
| Variation 20 | 290–291 | 0 / 0 / 0 | Tier 3 pending | 3/4, crossed hands a 2 Clav. BGA m. 13 has G4; native F♯4. In m. 14 the repeated C♯4 becomes C♮4. |
| Variation 21 — Canon at the Seventh | 292 | 0 / 0 / 0 | Tier 3 pending | G-minor canon at the seventh. BGA carries the earlier sharp onto the last F4 in m. 4; native F♮4. |
| Variation 22 | 293 | 0 / 0 / 0 | Tier 3 pending | Cut time, a 1 Clav. The four-voice print has D4 in m. 18 and bass half notes F♯3 and G3 in m. 28. Native C4 and two absent bass notes. |
| Variation 23 | 294–295 | 0 / 14 / 0 | Tier 1 | 3/4, a 2 Clav. BGA ornaments in mm. 17–20 correspond to 14 on-beat grace attacks across both B passes. The native m. 23 realization includes the printed E5 ornament. |
| Variation 24 — Canon at the Octave | 296–297 | 10 / 14 / 0 | Tier 3 pending | Canon at the octave in 9/8. The repeated m. 10 C♯4 becomes C♮4 on the second A pass. Unaccounted m. 25 ornament timing differs as well. |
| Variation 25 | 298–299 | 14 / 34 / 2 | Tier 3 pending | G minor, two flats, chromatism and alternate endings. BGA m. 8 explicitly has F♯3; native F♮3. Two G3 count gaps and ornament differences also remain. |
| Variation 26 | 300–301 | 0 / 38 / 0 | Tier 3 pending | Two manuals. Upper 18/16 against lower 3/4 with roles exchanged at m. 9. The native source writes global 3/4 with tuplets and assigns all 38 MIDI extras to explicit grace attacks. |
| Variation 27 — Canon at the Ninth | 302–303 | 0 / 0 / 0 | Tier 1 | Two-voice canon at the ninth in 6/8. BGA trills and turns in mm. 7–10, 14–15 and 32 correspond to measured native ornaments. Both reprises checked. |
| Variation 28 | 303–305 | 0 / 0 / 0 | Tier 3 pending | 3/4, a 2 Clav. BGA m. 3 beat 3 alternates C♯5–D5 below A5. The native edition instead repeats its beat-2 D5–E5 figure. |
| Variation 29 | 306–307 | 2 / 4 / 0 | Tier 3 pending | 3/4, a 1 ovvero 2 Clav. The two m. 32 C5–B4 graces reconcile. The m. 5 chord, m. 9 C4 placement and m. 13 F♯3 disagree with BGA. |
| Variation 30 — Quodlibet | 308 | 28 / 28 / 0 | Tier 1 | Four-part Quodlibet, a 1 Clav. Both reprises and 28 ornament offsets in mm. 2, 4, 6, 10 and 14 reconcile. The native pair pads the eighth-note pickup with 1,680 leading MIDI ticks. |
| Aria da capo | 308 → 263 | 62 / 97 / 0 | Tier 3 pending | The print directs a return to the opening Aria. The repeated native score has precisely the same unresolved attack differences. No duplicate payload. |

## Reproduction

Run `npm run check:corpus -- 988` for the movement summaries and `npm test` for the pinned MIDI grid, note counts and anchors. The upstream downloader audits playable movements with a paired score and MIDI. The report gives raw differences before applying the manifest anchors.

```sh
node --input-type=module -e '
  import { readFileSync, writeFileSync } from "node:fs";
  const work = JSON.parse(readFileSync("corpus/bwv988/sources.json"));
  work.movements = work.movements.filter(({ score }) => score);
  writeFileSync(process.argv[1], JSON.stringify(work));
' /tmp/js-bach-bwv988-audit.json
npm run audit:sources -- /tmp/js-bach-bwv988-audit.json
```

The offline CLI opens Variation 7 from `?work=bwv988`. It also accepts explicit IDs, such as `?work=bwv988&movement=variation-30`. The metadata-only work export lists all 32 entries. The leaf exports and `./works/bwv988/all` contain only the six playable movements. The Aria and Aria da capo links display their pending evidence in the catalogue.
