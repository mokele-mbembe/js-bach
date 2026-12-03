# BWV 1012 — source audit

The sixth suite is in D major and uses a five-string cello with an added high E string above the A string. The catalogue lists the six logical movements and counts Gavotte I and II as one paired movement. All six are Tier 3 pending verification. [Source manifest](../corpus/bwv1012/sources.json) · [Nederlandse Bachvereniging](https://www.bachvereniging.nl/en/bwv/bwv-1012)

## Written clefs and sounding pitch

Alfred Dörffel's 1879 Bach-Gesellschaft print, vol. 27.1, pp. 87–94, states the five-string tuning and uses bass and C clefs. Prelude m. 9 changes from bass to alto C clef after the ninth eighth note. The next three pitches are E4–F♯4–G♯4 (MIDI 64, 66, 68). Both the OpenScore and danwe MusicXML candidates have these pitches at the same offsets and carry no octave transposition. OpenScore uses alto C clef on line 3 at that point, matching the printed position. Danwe uses tenor C clef on line 4 with the same absolute pitches. The BGA print also uses a first-line (soprano) C clef at the start of Prelude m. 71. OpenScore records that clef, and the two digital scores contain G5 in m. 73. Keep the clef label and the sounding-pitch audit separate when selecting a future edition. [BGA print](https://s9.imslp.org/files/imglnks/usimg/b/b9/IMSLP01303-BWV1012.pdf)

## Candidate decisions

| Source | License evidence and outcome |
| --- | --- |
| [PDMX v9 #4601476, danwe](https://musescore.com/user/13057/scores/4601476) | Archived CC0, with no license-conflict flag. Single cello staff, 28 bass and 26 tenor C-clef declarations. The native MIDI has an unmatched D3 release at tick 240. Seven clef `after-barline` fields are still unreviewed. |
| [PDMX v9 #5073039, OpenScore](https://musescore.com/openscore-transcriptions/scores/5073039) | The archive's metadata and MusicXML rights field both state CC0, and the PDMX row carries a license-conflict flag. Single cello staff, 28 bass, 29 alto C and one soprano C-clef declarations. The native MIDI has an unmatched A3 release at tick 313200. The importer also reports 18 unreviewed `other-dynamics` fields. |
| [PDMX v9 #1107501, verits99](https://musescore.com/user/13172/scores/1107501) | Archived CC0, with no license-conflict flag. The D-major cello score represents the whole suite with a single bass-clef declaration and its MIDI has an unmatched A3 release at tick 1202400. |
| [Mutopia #1494](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1494) and #1503–1508 | Hajo Dezelski's D-major BGA-based LilyPond and MIDI use CC BY-SA 3.0. Used for comparison. [Mutopia #2224](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2224) is also CC BY-SA 3.0 and is separately transposed. |
| Other PDMX results | #133469 uses harp, #5939790 is a flute Courante, #5963198 is a guitar arrangement of the Gavottes, and the matched Prelude #5974190 is for piano. |

The comparison used the [PDMX v9 archives](https://zenodo.org/records/15571083) and the original [movement-local Mutopia MIDI files](https://www.mutopiaproject.org/ftp/BachJS/BWV1012/). Use the BGA scan SHA-256 `5319aba5387b4998e37ba909f7abd2dfe2a2d9dd4972f207bc12b43069a400b7` to identify the print used for this check.

| Movement | Outstanding verification |
| --- | --- |
| Prelude | The clef changes and high pitches are identifiable, but the two cello sources with clef changes fail strict MIDI validation and have a repeat span crossing the Allemande boundary. The matched piano score is a separate version. |
| Allemande | The PDMX editions place the first backward repeat in the Allemande within a span that starts in the Prelude. |
| Courante | Against Mutopia #1504, the two BGA-based PDMX scores each have 639 written attacks. Their timing first diverges at the A4 pickup before m. 29, which arrives 384 ticks earlier on the native 384-PPQ Mutopia grid. Verify the split pickup and the start of the second reprise. |
| Sarabande | The two PDMX scores match one another at the four written onsets that disagree with Mutopia #1505. In m. 11 the first difference is C4 versus C♯4 and the second is A4 versus B4. The other locations are m. 24 (C♯3 versus E3) and m. 29 (C4 versus C♯4). |
| Gavotte I & II | The print closes the second Gavotte with a return to Gavotte I. The PDMX editions use a Coda target at the Gigue pickup. Verify the written and performed navigation within the dance pair. |
| Gigue | The pickup is the target of the preceding dances' Coda in both PDMX editions, which prevents a strict movement-local slice. |
