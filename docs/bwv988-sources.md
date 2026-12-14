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

Batch 5 left both Aria entries pending because the grace realizations explain only part of the #1671046 discrepancies. The [current decisions](#all-32-movement-decisions) use a different edition for both entries.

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

At the end of Batch 5, the offline CLI opened Variation 7 from `?work=bwv988` and accepted explicit IDs, such as `?work=bwv988&movement=variation-30`. The metadata-only work export listed all 32 entries. The leaf exports and `./works/bwv988/all` held the six playable movements, and both Aria catalogue entries showed their pending evidence.

## Batch 6B · Nuno R. Rodrigues’s OpenGoldberg revision

### Licence and provenance

The maintainer downloaded the MusicXML, MIDI and native project from MuseScore #14014618. The uploader’s collection dates the upload to January 19, 2024. The maintainer recorded the July 10, 2026 update and the score page’s CC0 1.0 label. The independently accessible score page response showed the title and score ID, with no readable licence field. [MuseScore score #14014618](https://musescore.com/user/27683639/scores/14014618) · [Uploader’s collection](https://musescore.com/user/27683639/sets/6485446)

The downloaded MusicXML `<identification>` names Johann Sebastian Bach as composer and Nuno R. Rodrigues as arranger, credits OpenGoldberg and links #14014618. It has no `<rights>` entry. The native project identifies the same score in its `source` field and leaves `copyright` empty. The remaining notation, front matter and archive contents show no NonCommercial or all-rights-reserved terms. The MusicXML identifies MuseScore 3.6.2 and records May 19, 2025 as its encoding date. This date belongs to the export metadata.

Rodrigues’s IMSLP #936505 listing links the exact MuseScore score as this edition’s change log. The published PDF was generated by MuseScore 3.6.2 on July 8, 2025, and page 2 states **Nuno R. Rodrigues, 2024–2025, CC BY-SA 4.0**. It separately credits the original 2012 CC0 engraving by Werner Schweer and the OpenGoldberg team. This batch uses the independently confirmed **CC BY-SA 4.0 grant** for Rodrigues’s revision, including the prepared MusicXML and MIDI excerpts and compact score data. The source records name both contributors, link the licence and record the conversion changes. [Rodrigues’s IMSLP listing](https://imslp.org/wiki/Goldberg_variations#:~:text=%23936505) · [Printed licence](https://s9.imslp.org/files/imglnks/usimg/8/80/IMSLP936505-PMLP2982-Goldberg_Variations_NRR.pdf#page=2) · [OpenGoldberg project](https://opengoldbergvariations.org/) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)

The native project’s cover is a typographic title page with Bach’s historic monogram and signature. The same artwork appears on the first page of Rodrigues’s separately published copy at the same 1,240 × 1,753 embedded image dimensions, with JPEG compression in place of the project’s PNG. The print and native project name no separate rights holder for the cover. The source archive retains the original project as evidence of MuseScore’s per-note playback flags. Prepared movement files use individual movement titles and omit the decorative cover. The npm tarball contains the compact score data and its attribution notices, with the locked original downloads and recipes in the separate corresponding source archive. [Published cover](https://s9.imslp.org/files/imglnks/usimg/8/80/IMSLP936505-PMLP2982-Goldberg_Variations_NRR.pdf#page=1)

| Evidence | SHA-256 | Origin |
| --- | --- | --- |
| Original MusicXML download | `5b86e7b1c6f00fc8c8887cfdd433c7ce08393477fa3b12d858ba49f6f7c43415` | [Observed MusicXML route](https://s3w.musescore.com/musescore.scoredata/g/c0803da7abaabdfc54505f285979ff0871cc2234/score.mxl) |
| Original MIDI download | `7e7596173c81af7af91ccbabb9cd99d3eb0f2b32e7a8e62256f9779302d324c8` | [Observed MIDI route](https://s3w.musescore.com/musescore.scoredata/g/c0803da7abaabdfc54505f285979ff0871cc2234/score.mid) |
| Original MuseScore project download | `9290688a38b566001383a199713985dedbd06400c5c127977e34f92570913b9e` | [Observed project route](https://s3w.musescore.com/musescore.scoredata/score/8/1/6/14014618/score_57752594_65b1111fa994ac3db5753adf10c3bcfab1f92b7f.mscz) |
| Independently published PDF | `ae322ca142e9580a682b85f68f7d28c3d6f37f0eefedefc4d138651e6e8328cf` | [IMSLP #936505](https://s9.imslp.org/files/imglnks/usimg/8/80/IMSLP936505-PMLP2982-Goldberg_Variations_NRR.pdf) |

The MuseScore CDN paths record the original download locations with the expiring signed queries removed. The canonical score page is the entry point for fresh downloads.

### Written score and native MIDI

The preparation recipe keeps all four native physical MIDI tracks. The score retains both MusicXML manuals except in the two Aria excerpts and Variation 12, where only one contains enabled metered notes. The MIDI names are `Manual 2`, `Manual 2`, `Manual 1`, `Manual 1` in track order, with 480 ticks per quarter note. The two tracks per manual carry that manual’s two staves. The original MusicXML export loses MuseScore’s `Note/play=0` flags, so sounding duplicate notes cannot be inferred from pitch alone. The recipe matches each selected measure and voice between the native project and MusicXML by written onset, duration, pitch and staff. For the variations, the duplicate check removes only noteheads explicitly silenced in the native project. It checks that each has a sounding counterpart at the same onset, pitch and duration. Where all notes of a metered chord are silenced, a rest preserves its timing. The locked movement plan records the exact totals, including 5,365 muted duplicates across the 19 variations. The Aria excerpts keep the visible ornaments and omit their hidden realizations as described below. Variation 22 is a deliberate sounding doubling in both native manuals and retains all its occurrences. [Per-movement evidence and exact anchors](../corpus/bwv988/musescore-14014618-audit.json) · [MuseScore playback flag projection](../corpus/bwv988/musescore-muted-notes.mjs)

The source MIDI plays each written reprise once for the admitted movements. The MusicXML keeps the written repeat marks and the player expands them. The original MIDI windows are half-open at 480 PPQ. The recipe concatenates their written-time spans and checks every native attack and release inside the enclosing movement range. The discarded gaps contain no note-on or note-off messages. Variation 13 also retains two releases beyond the next movement boundary and the tempo reset needed for their timing. Selected messages preserve pitch, channel, velocity and release information. Their positions change only by the movement rebase and the removal of silent separators. No navigation or tempo rule is inferred by matching the final onset count. [Reproducible extraction](../corpus/bwv988/prepare-musescore-movements.mjs)

The recipe checks the raw tempo changes at their signed MusicXML offsets against the exact native MIDI grid, then marks confirmed offsets as sounding. Variation 21 has one explicit exception at absolute tick 966,120. The printed fermata has a 21 BPM score indication, while the MIDI briefly plays 7 BPM before restoring 21 BPM at tick 966,239. The score keeps its written fermata and restores the existing 21 BPM indication at the confirmed offset. The reference excerpt retains both original MIDI tempo messages.

The source inventory classifies `credit-words/@underline` as layout because it styles the attribution link. It defers the performance effect of `notations/articulations/breath-mark` because a printed breath mark gives phrasing guidance without a specified pause duration. Both exact paths have regression coverage. The offline MIDI comparison recognises turns and long mordents in addition to ordinary mordents and trills. The general comparison limits neighbours to two semitones within the marked note’s duration. A long inverted mordent marked with a lower approach may start one or two semitones below its principal. A separately declared measured turn requires four exact intervals on one track, as detailed below. The movement audit pins the exact ornament occurrence, part, voice, printed measure, and displaced principal or extra attacks. The rule stays in offline source verification. [Feature inventory tests](../test/source-features.test.ts) · [Offline ornament comparison](../scripts/source-attacks.ts)

### All 32 movement decisions

Twenty-one movements join the six already verified from the verits99 edition. The 27 Tier 1 assets follow written catalogue order. The opening Aria is the offline default, including `?work=bwv988`. The closing Aria has its own tempo map and ending. The work metadata and `/all` exports retain separate catalogue entries and only the verified movement assets, respectively. BGA page numbers refer to the 1853 Vol. III print. Counts of attacks include same-tick and same-pitch multiplicity. [Catalogue and source records](../corpus/bwv988/sources.json) · [1853 BGA print](https://s9.imslp.org/files/imglnks/usimg/f/f8/IMSLP00823-BWV0988.pdf)

| Movement | BGA pp. | Current status | Evidence or outstanding discrepancy |
| --- | --- | --- | --- |
| Aria | 263 | New Tier 1 | Both 16-bar reprises play twice. The 399 written principals, 42 shifts and 103 additional native attacks account for all 502 intervals. The native project and MIDI confirm the last tempo in m. 32. |
| Variation 1 | 264–265 | New Tier 1 | The corrected lower-staff D3 in m. 4 matches BGA and both source exports. Two 16-bar reprises and all 552 principal attacks match, including the two shared onset and pitch keys. |
| Variation 2 | 265–266 | Tier 3 pending | BGA’s reprise B bar 3 inner E4 is present in the revision. The two distinct first-house paths in mm. 16 and 32 are absent from native MIDI. The XML gives empty first-house ending numbers and `1` on second houses. |
| Variation 3 · Canon at the Unison | 266–267 | New Tier 1 | Two 8-bar reprises in 12/8 and all 599 attacks match. The independent print confirms C♯5 in m. 6, D♯5 in mm. 10–11 and its tied continuation. |
| Variation 4 | 268 | Tier 3 pending | The revision restores the first-house C♯4 at +600 ticks. Native plays only the two second houses. MusicXML omits the F♯4 and C4 tie stops at the last second house, labelled m. 33, which both the print and absence of MIDI reattack support. XML endings use blank/`1` numbering. |
| Variation 5 | 268–269 | New Tier 1 | The BGA’s m. 14 lower-staff B4 replaces the prior candidate’s G4. Six shifted principals and 26 extra MIDI notes reconcile to the printed ornaments in mm. 11, 12, 17, 20–22, among 517 written and 543 native attacks. |
| Variation 6 · Canon at the Second | 270 | Tier 3 pending | The revised m. 11 B♭4 matches BGA. MIDI omits first-house groups mm. 16–17 and 32–33 before the segno-linked second houses. Both manuals also duplicate physical note tracks. |
| Variation 7 | 271 | Existing Tier 1 | The verits99 score, reference, compact asset and performance hash carry forward. |
| Variation 8 | 272–273 | New Tier 1 | Manual 1 carries the lower line in the first reprise. Both manuals sound it for 154 attacks in the second. The m. 24 ornament and grace explain two shifts and four extras among 797 written and 801 native attacks. |
| Variation 9 · Canon at the Third | 273 | New Tier 1 | The last-bar bass D2 matches the print. Five shifts and 11 native ornamental attacks are anchored in mm. 12–13 and 16, among 367 written and 378 native attacks. |
| Variation 10 · Fughetta | 274 | New Tier 1 | Each digital manual has 322 written principals, 16 shifts and 74 ornament attacks. The four physical tracks retain 792 paired attacks and releases, including the five unisons per manual. |
| Variation 11 | 274–275 | New Tier 1 | Six tied figures account for six shifts and 48 extra attacks. All 663 native intervals reconcile against 615 written principals and the native ornament settings. BGA confirms the separate E5 in m. 15. |
| Variation 12 · Canon at the Fourth | 276–277 | New Tier 1 | Manual 1 contains all 635 written principals. Four shifts, eight ornamental attacks and both physical copies of each grace in mm. 19–20 account for all 647 native notes. |
| Variation 13 | 278–279 | New Tier 1 | Ten graces, five ornaments and two delayed chord tones account for all 819 native intervals. The reference preserves the closing D3 and G3 releases without taking any attacks from Variation 14. |
| Variation 14 | 280–281 | Existing Tier 1 | The verits99 score, reference, compact asset and performance hash carry forward. |
| Variation 15 · Canon at the Fifth | 282–283 | New Tier 1 | The revision preserves the G-minor two-flat signature, m. 7 F♯4 ornament, and m. 8 soprano grace and corrected lower line. Two shifts and four extras reconcile among 525 written and 529 native attacks. |
| Variation 16 · Ouverture | 284–285 | Tier 3 pending | The revision preserves the 2/2 opening, 3/8 at the written second ending labelled m. 16 and 2/2 at the last ending labelled m. 49. The native rendition skips X1 and the mm. 47–48 first ending, each with 28 attacks. It covers 53,040 musical ticks against 56,400 written. Even the second-ending projection leaves 56 score-only and 300 MIDI-only occurrences. |
| Variation 17 | 286–287 | New Tier 1 | The two E5 attacks at m. 12 +1080 belong to different manuals. Two mordents, three graces and one editorial turn reconcile 705 written principals with all 715 native intervals. |
| Variation 18 · Canon at the Sixth | 288 | Existing Tier 1 | The verits99 score, reference, compact asset and performance hash carry forward. |
| Variation 19 | 289 | New Tier 1 | The revised C4 ties across mm. 31–32 as printed, with no native reattack. All 341 principal attack occurrences match. |
| Variation 20 | 290–291 | New Tier 1 | The revision matches BGA’s G4 at m. 13 and C♯4 in m. 14. Two turns and five mordents account for both shifted principals and all 16 extra native attacks, among 607 written and 623 native attacks. |
| Variation 21 · Canon at the Seventh | 292 | New Tier 1 | The last F♯4 in m. 4 agrees with the marked BGA accidental. Two shifts and 12 extras trace to the D4 and C♯5 ornaments in m. 6. The final fermata tempo is pinned separately. The written and native multisets contain 460 and 472 attacks. |
| Variation 22 | 293 | New Tier 1 | The revision preserves the m. 11 trill, m. 18 D4 and m. 28 bass F♯3 and G3. Both sounding manual copies are independently matched. Two shifts and 34 trill attacks account for the difference between 552 written and 586 native attacks. |
| Variation 23 | 294–295 | Existing Tier 1 | The verits99 score, reference, compact asset and performance hash carry forward. |
| Variation 24 · Canon at the Octave | 296–297 | New Tier 1 | The m. 10 D4 grace into tied C♯4 and its final C♯4 match BGA. Long trills across the barlines, turns, mordents and doubled graces have eight shifted principals and 52 exact extra occurrences, among 598 written and 650 native attacks. |
| Variation 25 | 298–299 | Tier 3 pending | The revision retains G minor and BGA’s F♯3 at m. 8 +1260. Native MIDI skips the X1 and m. 32 first endings, removing nine and ten written attacks. It covers 46,080 musical ticks against 48,960 written. Even a second-house-only projection leaves 24 score-only and 50 MIDI-only occurrences. |
| Variation 26 | 300–301 | New Tier 1 | Staff-specific 18/16 and 3/4 yield 839 principal attacks. The two manuals play C5 at different times in m. 27. The 38 grace notes and 11 extra ornament attacks account for all 888 intervals. |
| Variation 27 · Canon at the Ninth | 302–303 | Existing Tier 1 | The verits99 score, reference, compact asset and performance hash carry forward. |
| Variation 28 | 303–305 | New Tier 1 | The revision corrects the measured C♯5–D5 alternation below A5 in m. 3, beat 3. All 983 written attacks match the two native reprises. |
| Variation 29 | 306–307 | New Tier 1 | BGA’s m. 5 D5/G4/B4, m. 9 C4 and m. 13 F♯3 are present. The one native extra attack and delayed B4 match the closing m. 32 C5 grace, among 717 written and 718 native attacks. |
| Variation 30 · Quodlibet | 308 | Existing Tier 1 | The verits99 score, reference, compact asset and performance hash carry forward. |
| Aria da capo | 308 → 263 | New Tier 1 | The print directs a return to the Aria. The digital edition supplies both repeats, a separate 50 to 11 BPM tempo map and a final Fine. All 502 intervals reconcile independently. |

### Variations 11 and 17 by manual

Both scores retain two 16-bar reprises and expand to 64 bars. The reference excerpts cover the 32 written bars once. All times below use 480 ticks per quarter. Track 0 carries P1 and track 3 carries P2. The two other tracks contain no note events. Playback follows the written pitches, ties and tempo map. The MIDI ornament realizations serve as verification evidence. [Interval, tempo and repeat tests](../test/bwv988.test.ts) · [Track verification](../scripts/part-source-attacks.ts)

**Variation 11.** [BGA pp. 274–275](https://s9.imslp.org/files/imglnks/usimg/f/f8/IMSLP00823-BWV0988.pdf#page=12) shows the G4 figures in mm. 5–7, D5 in mm. 13–15 and an independent E5 at m. 15 +840. The revised score retains all six ties. The native project’s `Note/Events` records in mm. 6, 7, 14 and 15 specify the lower approaches and the early releases at ticks 7,915, 9,355, 19,432 and 20,876. The event times scale in thousandths of the initial 720-tick dotted quarter. The built-in ornaments in mm. 5 and 13 span their ties. These six figures account for 54 native notes, with the remaining 609 notes releasing one tick before the written end. The two tracks contain 342 and 321 notes respectively.

**Variation 17.** [BGA pp. 286–287](https://s9.imslp.org/files/imglnks/usimg/f/f8/IMSLP00823-BWV0988.pdf#page=24) supports the crossing voices in m. 12. At tick 16,920 the E5 return of P1’s mordent overlaps a separate E5 in P2. The releases differ and each is checked on its own track. BGA also supports C♮5 at m. 17 +840 and B3 at the start of m. 29. These pitches differ from the earlier verits99 score. In m. 20 at +1200, BGA prints a D♯4 eighth note. The turn is editorial in #14014618. Both written-out passes of #1671046 give the same E4–D♯4–C4–D♯4 in four 60-tick notes. The track check accepts the augmented second below this raised principal only with the specified pitches, order, timing and releases. The two tracks contain 358 and 357 notes. All 24 native tempo changes match the score.

### Keyboard routing in Variations 8, 10 and 12

The [track tests](../test/bwv988.test.ts) compare note attacks and releases at 480 PPQ. A physical unison can produce an immediate note-off followed by a sustained note. Every such release must be paired. The tests pin the separate written durations and the exact ending tick of the sounding key. The player uses the separate written voices.

**Variation 8.** [BGA pp. 272–273](https://s9.imslp.org/files/imglnks/usimg/f/f8/IMSLP00823-BWV0988.pdf#page=10) supports the corrected D4 at m. 3 +120, A4 against C♯5 at m. 12 +240 and the A3 and F♯3 on different staves at m. 31 +1320. Manual 2 has 145 disabled lower-staff noteheads in the first reprise. All 154 lower-staff notes in the second reprise sound on both manuals with matching times and velocities. The score retains that doubling. At ticks 27,120, 27,480, 27,840 and 29,040, three attacks share pitch and onset. One releases immediately and the other two last 119 ticks. The printed upper ornament and grace in m. 24 supply the remaining differences.

**Variation 10.** [BGA p. 274](https://s9.imslp.org/files/imglnks/usimg/f/f8/IMSLP00823-BWV0988.pdf#page=12) specifies one manual. The digital edition doubles that part on both manuals, as in Variation 22. Each copy carries the independent A3 at m. 8 +480 and the printed unisons in mm. 11, 15, 23, 30 and 32. Both copies are enabled in the native project. The playback score keeps both. The original project specifies 63 ornament notes per manual in explicit event lists, including three rearticulations of C♯3 in m. 25. The remaining 32 ornament notes per manual use built-in figures. The pooled count of 74 distinct extra attacks represents 148 physical occurrences.

**Variation 12.** [BGA pp. 276–277](https://s9.imslp.org/files/imglnks/usimg/f/f8/IMSLP00823-BWV0988.pdf#page=14) shows one F3 grace in m. 19 and one E5 grace in m. 20. The revised score retains the tied F♯5 in m. 20, the E4 tie into m. 22 and D♯4 at the opening of m. 23. Manual 2 has 661 disabled metered noteheads. Its only enabled notes are copies of those two graces. The recipe checks the written and native copies, including track, velocity, attack and release. Only the complete Manual 1 part (P2) is needed for playback. It receives the 84 BPM direction and the two closing fermata marks from P1. Both original grace copies remain in the reference. The test checks all four simultaneous and three overlapping unisons independently.

### Variation 13 · The closing chord

[BGA pp. 278–279](https://s9.imslp.org/files/imglnks/usimg/f/f8/IMSLP00823-BWV0988.pdf#page=16) supports the revised D3 and tied G3 in m. 5, separate C5 attacks across mm. 7–8, D3 in m. 8, dotted G3 in m. 9, B3 in m. 11 and F♮4 in m. 26. The [comparison with #1671046](../test/bwv988.test.ts) records both passes of both reprises, including differences confined to the older second pass. The revised score has 797 written principal attacks at 795 distinct positions. The unisons on B3 in m. 26 and A3 in m. 27 each have two paired native onsets. The reference also gives ten on-beat graces and twelve additional attacks at the five ornament signs. Interval tests check all 819 pairs, including 25 shortened notes with staccato marks in the native project.

The last chord is simultaneous on the page at m. 32 beat 3, absolute tick 614,880. The project delays D3 and G3 by 166 and 266 thousandths of a quarter, giving attacks at 614,959 and 615,007. The score and playback keep the written chord. In the reference the 19 BPM closing tempo resets to 90 BPM at 615,360. Holding that slower tempo into the separator would lengthen both notes. The recipe keeps the reset and follows each held key on track 3, channel 1 to its next message. These are releases at 616,878 and 616,920, respectively 78 and 120 ticks after Variation 14 begins at 616,800. The G3 release precedes a new G3 attack at the same tick. Only the release belongs to Variation 13.

### Opening Aria and Aria da capo

The revised edition writes out the return indicated on BGA p. 308. The player follows the two repeat signs in each copy, visiting the 32 bars on p. 263 twice. In native 480-PPQ ticks the opening uses `[0,23040)` and `[24480,47520)`, and the return uses `[1420560,1443600)` and `[1445040,1468080)`. Each internal gap contains no notes. The opening has 45 tempo events from 56 to 22 BPM. On beat 3 of m. 32 the native project and MIDI confirm 22 BPM after the overlapping 46 BPM indication. The return has 34 tempo events and its own Fine.

In mm. 8, 12 and 19 the muted visible principal carries the ornament. Two hidden notes fill its duration exactly, respectively 480 + 480, 240 + 480 and 240 + 480 ticks. Each excerpt keeps the visible line and excludes the six playback-only noteheads. Nine native symbols restore upper-prefix mordents in mm. 3, 11 and 17, upper shakes in mm. 10, 19, 21 and 22, and ascending slides in mm. 21 and 23. The player repeats the written principals. The comparison independently checks the grace and ornament realizations in each native reference.

Each copy has 391 distinct principal keys. Eight unisons preserve both attacks, an immediate release and a sustained voice. In m. 11 the arpeggiated G5 begins at tick 14,526. Its release immediately precedes the ornament’s G5 attack at tick 14,927. The check retains this ordering and all final releases. [Aria and variation interval tests](../test/bwv988.test.ts)

### Variation 26 · Two meters on the same pulse

[BGA pp. 300–301](https://s9.imslp.org/files/imglnks/usimg/f/f8/IMSLP00823-BWV0988.pdf#page=38) and the native project assign 18/16 and 3/4 to different staves, exchanging them at mm. 9 and 17. The lower staff changes on the last beat of m. 24, exported separately as X1. Both staves use 18/16 from m. 28. The recipe checks all four staves in measure slots `[812,845)`. Only pitched durations on a staff with native 3:2 stretch need scaling by two thirds. Each sixteenth there lasts 80 ticks at 480 PPQ. Rests, backups and offsets already use elapsed time.

Of 199 muted noteheads, 198 are disabled duplicates. The remaining C5 continues a tie in m. 27. After the D5 grace the two manuals attack C5 at +240 and +480 ticks and release it at +1,279. The 33 written segments yield 66 visits. Over `[1199520,1245600)` the four native tracks give 382, 282, 93 and 131 complete intervals. All 21 shifts, 38 grace occurrences and 11 extra notes from five ornaments are checked against the source. [Native playback flags](../corpus/bwv988/musescore-muted-notes.mjs) · [Score and release checks](../test/bwv988.test.ts)

### Reproduce and verify the 21 movement excerpts

Run the preparation recipe under the repository’s locked Node and npm toolchain. The audit plan, exact input archives and recipe are preserved under `corpus/bwv988/` in the corresponding source archive. The recipe first verifies the original file hashes, then emits the 21 pairs. The corpus check verifies all current BWV 988 Tier 1 assets. [Source manifest and hashes](../corpus/bwv988/sources.json) · [Compact package and corresponding source workflow](npm-preview.md)

```sh
npm ci
output=$(mktemp -d)
node corpus/bwv988/prepare-musescore-movements.mjs "$output"
for file in "$output"/*; do
  cmp "$file" "corpus/bwv988/$(basename "$file")"
done
npm run check:corpus -- 988
```
