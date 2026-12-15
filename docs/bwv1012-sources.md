# BWV 1012 — source audit

The sixth suite is in D major and uses a five-string cello with an added high E string above the A string. The catalogue lists the six logical movements and counts Gavotte I and II as one paired movement. Prelude and Courante are Tier 1. The other four movements remain unavailable. The default is Prelude. [Source manifest](../corpus/bwv1012/sources.json) · [Nederlandse Bachvereniging](https://www.bachvereniging.nl/en/bwv/bwv-1012)

## Written clefs and sounding pitch

Alfred Dörffel's 1879 Bach-Gesellschaft print, vol. 27.1, pp. 87–94, states the five-string tuning and uses bass and C clefs. Prelude m. 9 changes from bass to alto C clef after the ninth eighth note. The next three pitches are E4–F♯4–G♯4 (MIDI 64, 66, 68). Both the OpenScore and danwe MusicXML candidates have these pitches at the same offsets and carry no octave transposition. OpenScore uses alto C clef on line 3 at that point, matching the printed position. Danwe uses tenor C clef on line 4 with the same absolute pitches. The BGA print also uses a first-line (soprano) C clef at the start of Prelude m. 71. OpenScore records that clef, and the two digital scores contain G5 in m. 73. The prepared Prelude preserves the printed clefs and all three occurrences of G5 in m. 73. [BGA print](https://s9.imslp.org/files/imglnks/usimg/b/b9/IMSLP01303-BWV1012.pdf)

## Admitted Studio excerpts

OpenScore Transcriptions #5073039 and its MusicXML export from Studio 4.7.7 build `b750c43` state CC0 1.0. The recipe pins the project and its direct MusicXML and MIDI exports independently of the earlier PDMX version. The source’s engraved subtitle says C minor. The two sharps, opening D-major arpeggio and Dörffel pp. 87–94 establish D major, which the prepared score records. Both excerpts have matched native 480-PPQ references. [OpenScore Transcriptions #5073039](https://musescore.com/openscore-transcriptions/scores/5073039) · [Preparation recipe](../corpus/bwv1012/prepare-movements.mjs) · [Clef, repeat, note and release tests](../test/studio-bwv1012.test.ts)

**Prelude, pp. 87–89.** The 104 bars of 12/8 contain 1,349 exact intervals. Nine pairs of editorial parentheses surround dynamics. The importer retains the dynamics and treats the literal parentheses as display marks. The reference slows from 150 to 75 BPM for the closing D4 fermata at tick 298,800 and restores the tempo at 299,519. Playback uses the written 150 BPM. The cut at 299,520 excludes the next 120 ticks of silence at 5 BPM and the following Allemande repeat.

**Courante, pp. 91–92.** The excerpt inherits bass clef and opens with a D4 eighth pickup at ticks 376,440 and 416,760. The first reprise ends at m. 28 with an A2 half note and an eighth rest. The next A4 pickup follows the barline at ticks 457,080 and 520,440. This agrees with Dörffel p. 92, one quarter later than Mutopia #1504. A D2 half note and an eighth rest close the second reprise. In each 3/4 reprise, the eighth-note pickup and the shortened final bar together fill one full bar. All 639 written attacks occur twice with their expected releases, giving 1,278 intervals.

## Earlier candidate decisions

| Source | License evidence and outcome |
| --- | --- |
| [PDMX v9 #4601476, danwe](https://musescore.com/user/13057/scores/4601476) | Archived CC0, with no license-conflict flag. Single cello staff, 28 bass and 26 tenor C-clef declarations. The native MIDI has an unmatched D3 release at tick 240. Seven clef `after-barline` fields are still unreviewed. |
| [PDMX v9 #5073039, OpenScore](https://musescore.com/openscore-transcriptions/scores/5073039) | The archive's metadata and MusicXML rights field both state CC0, and the PDMX row carries a license-conflict flag. Single cello staff, 28 bass, 29 alto C and one soprano C-clef declarations. The native MIDI has an unmatched A3 release at tick 313200. The initial audit also flagged 18 `other-dynamics` fields. The importer now recognizes the two literal parenthesis characters. |
| [PDMX v9 #1107501, verits99](https://musescore.com/user/13172/scores/1107501) | Archived CC0, with no license-conflict flag. The D-major cello score represents the whole suite with a single bass-clef declaration and its MIDI has an unmatched A3 release at tick 1202400. |
| [Mutopia #1494](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1494) and #1503–1508 | Hajo Dezelski's D-major BGA-based LilyPond and MIDI use CC BY-SA 3.0. Used for comparison. [Mutopia #2224](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2224) is also CC BY-SA 3.0 and is separately transposed. |
| Other PDMX results | #133469 uses harp, #5939790 is a flute Courante, #5963198 is a guitar arrangement of the Gavottes, and the matched Prelude #5974190 is for piano. |

The comparison used the [PDMX v9 archives](https://zenodo.org/records/15571083) and the original [movement-local Mutopia MIDI files](https://www.mutopiaproject.org/ftp/BachJS/BWV1012/). Use the BGA scan SHA-256 `5319aba5387b4998e37ba909f7abd2dfe2a2d9dd4972f207bc12b43069a400b7` to identify the print used for this check.

| Movement | Current decision |
| --- | --- |
| Prelude | **Tier 1.** Studio project #5073039, MusicXML slots `[0, 104)`, ticks `[0, 299520)`. |
| Allemande | An unmatched A3 release in m. 8 persists in the Studio export. The earlier PDMX editions also place the first backward repeat within a span that starts in the Prelude. |
| Courante | **Tier 1.** Studio project #5073039, MusicXML slots `[126, 200)`, ticks `[376440, 583800)`. |
| Sarabande | The two PDMX scores match one another at the four written onsets that disagree with Mutopia #1505. In m. 11 the first difference is C4 versus C♯4 and the second is A4 versus B4. The other locations are m. 24 (C♯3 versus E3) and m. 29 (C4 versus C♯4). |
| Gavotte I & II | The print returns to Gavotte I. The new MIDI returns to II. The PDMX editions use a Coda target at the Gigue pickup. |
| Gigue | The Studio export retains an A3 release problem in m. 54. Both earlier PDMX editions target the Gigue pickup from the preceding dances. |
