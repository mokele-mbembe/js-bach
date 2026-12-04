# BWV 1043 source and conversion audit

The Vivace source is David Chan's public-domain engraving of the 1874 Bach-Gesellschaft edition, **Mutopia-2015/09/02-3**. Mutopia publishes the complete original six-part score as LilyPond 2.16.2 and supplies MIDI from the same engraving. The source archive retains the original LilyPond ZIP, the converted Vivace MusicXML, the conversion recipe, and the unchanged Vivace reference MIDI. The Largo and Allegro use verits99's CC0 MuseScore edition, independently checked against the same Bach-Gesellschaft print. [Mutopia edition](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=3) · [MuseScore edition](https://musescore.com/user/13172/scores/3524781)

| Movement | Status | Evidence |
| --- | --- | --- |
| I. Vivace | Playable, Tier 1 | 88 aligned measures in all six parts, with identical pitch, onset and release ticks in each of the six original MIDI tracks. |
| II. Largo ma non tanto | Playable, Tier 1 | 50 aligned measures in six parts and two individually anchored MIDI attacks from the source's explicit editorial mordent. |
| III. Allegro | Playable, Tier 1 | 155 aligned measures, including the pickup, with exact attack multiplicity in all six parts. |

## Original files

| Upstream artifact | Local file | SHA-256 |
| --- | --- | --- |
| [LilyPond ZIP](https://www.mutopiaproject.org/ftp/BachJS/BWV1043/concerto-in-d-minor/concerto-in-d-minor-lys.zip) | [mutopia-lys.zip](../corpus/bwv1043/mutopia-lys.zip) | `479aa1995fe3bc70f285cdb90987eb3c7246391ed6b846f7bae789e803af2d72` |
| [MIDI ZIP](https://www.mutopiaproject.org/ftp/BachJS/BWV1043/concerto-in-d-minor/concerto-in-d-minor-mids.zip) | Original download | `adc015985d5d4ad5ba4fd9e1582a0c423500c533195f0620c39db9d0b3e5ce07` |
| MIDI ZIP member `score.mid` | [vivace.mid](../corpus/bwv1043/vivace.mid) | `c9d73adb64480a600010cd3d57e61024674c68eca70cb9be81839ad0e338094e` |
| Converted MusicXML | [vivace.mxl](../corpus/bwv1043/vivace.mxl) | `ba3ea4415859f8c08bec2de1799c549e351884d531d1e9759237b3a5c5916943` |
| Conversion recipe | [convert-vivace.py](../corpus/bwv1043/convert-vivace.py) | `abb91bbb0b5dee8faa38102861121b1c42af1946ae95823b16302f953797c792` |

The unmodified LilyPond ZIP also locks the original file bytes. The members relevant to Vivace are under `concerto-in-d-minor-lys/`.

| Member | SHA-256 |
| --- | --- |
| `header.ly` | `3ac12de44e8249cf1f16980d83f4292d69c894757c74dcb3360d0fa97a85ce7e` |
| `score.ly` | `3474bd306b99b69437d6c4851f929c19840b18810e2704dcd8ac5245a7a4cf41` |
| `solo_violin1_1.ly` | `a4cd3d9c62e8fbccce127c64a85c323390b983359579b528a120be03a30a4b2f` |
| `solo_violin2_1.ly` | `99dd921d17f7d0c1c16f0ec9883809af99eaa5054403e0b7ee83321c923846c7` |
| `violin1_1.ly` | `33bd533bc13ccb13b38ed1a60797d4a7556f17678c3b1a1ceec412d525a714cc` |
| `violin2_1.ly` | `5826a6a5b94bb90c39fe423ffab57822fe7954179fc5f0b3454080e59b843a31` |
| `viola_1.ly` | `83df2e0dcb6987f9ee93bbdac16c41e3c13576901ad19d71b7d0592b186da867` |
| `continuo_1.ly` | `13069667298fcdd6800dd791f673ff1acba9707e1da5d6555745e85bdb307cb8` |

## Regenerate Vivace MusicXML

This is an optional source preparation step. Ordinary Node builds, CI, and the corresponding-source rebuild use the locked MXL and MIDI. The reference MIDI is the unchanged ZIP member.

The [conversion recipe](../corpus/bwv1043/convert-vivace.py) was run with CPython 3.9.6, zlib 1.2.12 and [python-ly 0.9.10](https://pypi.org/project/python-ly/0.9.10/#files). Verify the `python_ly-0.9.10-py3-none-any.whl` SHA-256 `2164e705e42ebf5af511c4fd45fcc1158737bd702fd5f238420a48acd22c00f5` before installing it in a temporary environment.

```sh
python3 -m venv /tmp/bwv1043-convert
/tmp/bwv1043-convert/bin/python -m pip install --no-deps /path/to/python_ly-0.9.10-py3-none-any.whl
/tmp/bwv1043-convert/bin/python corpus/bwv1043/convert-vivace.py /tmp/bwv1043-vivace.mxl
cmp corpus/bwv1043/vivace.mxl /tmp/bwv1043-vivace.mxl
```

The recipe checks the upstream ZIP hash and pins the converter version. It extracts the six Vivace music declarations from the source without rewriting their notes, durations, rests or ties, and wraps them in six named staves with the source key, meter and clefs. It carries the 12 quoted `solo` and `tutti` directions through conversion as temporary dynamics tokens and restores them as MusicXML words at their original note anchors. The genuine 29 `p`/`f` marks stay in MusicXML.

The converter emits 11 cursor backups at the end of the first measure and creates an artificial measure 89. The recipe checks the exact locations, counts and durations before removing the backups. It accepts only an empty trailing measure or one containing just the converter's displaced closing barline before restoring the source closing barline to the end of m. 88 in each part. It copies the original quarter-note tempo of 100 from the LilyPond MIDI block, which agrees with the MIDI tempo event, and records the source instrumentation separately from the MIDI playback patches. Finally it records the edition and license, normalizes the XML version and removes the wall-clock encoding date, and writes the ZIP with fixed entry order, timestamp and permissions. The generated score passed validation against the [MusicXML 3.1 schema](https://raw.githubusercontent.com/w3c/musicxml/v3.1/schema/musicxml.xsd).

## Verification

The written score uses 4 ticks per quarter note and the original MIDI uses 384. The six parts align at 88 measures of 4/4. The runtime joins ties within their own parts, yielding a full movement of 211.2 seconds at the source tempo. The global comparison has 2,711 distinct onset/pitch pairs and zero differences in either onset presence or multiplicity.

| MusicXML part | Source part | MIDI note attacks |
| --- | --- | ---: |
| P1 | Solo Violin I | 860 |
| P2 | Solo Violin II | 850 |
| P3 | Violin I | 384 |
| P4 | Violin II | 439 |
| P5 | Viola | 401 |
| P6 | Continuo | 557 |

The [source regression](../test/bwv1043-source.test.ts) compares all 3,491 pitch/onset/release triplets by track, so a part swap or an incorrect release fails even if the combined attack multiset still agrees. The converted score retains eight trill marks and six note fermatas. Playable durations come from the written durations and ties. Printed dynamics, articulation details, and direction words have no independent effect on the current synthesizer. Source feature inventory records the deferred fields with reasons.

## Largo and Allegro in Wave 1 Batch 6A

The maintainer downloaded the original MusicXML, MIDI and MuseScore project directly from the same score page on 2026-12-04. The listing credits verits99, shows 293 measures and eight parts, and identifies a Creative Commons copyright waiver (CC0 1.0). The exported MusicXML identifies MuseScore 3.6.2 and contains no `<rights>` override. The project metadata links back to the same score URL and has an empty copyright field. The original MusicXML and MIDI are locked in the source archive. The MuseScore project was used for audit evidence. [MuseScore #3524781](https://musescore.com/user/13172/scores/3524781) · [MuseScore licence guidance](https://musescore.com/score-uploading-guidelines) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

| Original export | SHA-256 |
| --- | --- |
| `musescore-3524781.mxl` | `d6cc531555be31fe7734f879ec2151826bab3129d52d04669aa354a7195d9089` |
| `musescore-3524781.mid` | `fe992026cc5137d1e04f31d36c38b6202a237949dae6215d5dfcd467729d2da2` |
| MuseScore project inspected for provenance | `f14522c61d54baefdb9a4ccb8bbecce38e703d3eeeef507cc74c42e9e6156742` |

The downloads came from MuseScore's `s3w.musescore.com/musescore.scoredata/g/713c53d614c285f3cbaf66abd2f81523b4a49ba5/` directory as `score.mxl` and `score.mid`. The manifest records the origin paths with the expiring signed query omitted. Fresh exports are available through the public score page.

The independent print is Wilhelm Rust's 1874 Bach-Gesellschaft edition, Band 21.1, pp. 39–62 (IMSLP #02300, SHA-256 `bd221be18b5d1fb769af07115d5ef9a96e0a33855dfeea036aa93300efd1c4fe`). Its six staves are two solo violins, two ripieno violins, viola and continuo. The BGA continuo has figures below the staff, which the MuseScore edition omits. The two extra MuseScore parts are Harpsichord and Harp. The upper hand of each copies the viola and the lower hand copies the continuo, with the same pitches, onsets and written durations. [BGA score scan](https://ks15.imslp.org/files/imglnks/usimg/6/6c/IMSLP02300-Bach_-_BGA_-_BWV_1043.pdf)

| Movement | Source boundaries and print anchors |
| --- | --- |
| Largo | MusicXML ordinals 89–138 and native MIDI ticks `[171840, 316320)` at 480 PPQ. In the 12/8 opening on BGA p. 48, Solo Violin II begins on F5 against A4, F4, C4 and F3 in the four lower parts. The closing F-major chord and barline agree with p. 52. The print's Solo Violin II m. 32 has D5–C♯5–D5. The digital edition adds an inverted mordent to C♯5, which yields one additional D5 and C♯5 attack at movement-relative ticks 91,020 and 91,080. All six parts contain 50 complete bars. |
| Allegro | MusicXML ordinals 139–293 and native MIDI ticks `[316320, 537600)` at 480 PPQ. BGA p. 53 opens in 3/4 with the D5–C♯5 pickup in Solo Violin I and Violin I, A4–G4 in Violin II and F4–E4 in the viola. The source includes an eighth-note lead-in before the pickup's two sixteenths. BGA p. 62 closes with D4 in the upper three parts and A3, F3 and D2 below, with fermatas. The original MXL keeps the pickup and the following 154 bars in score order. |

Both print boundaries are closing barlines. Neither of the native movement excerpts contains repeat or jump instructions. The MIDI's first six physical tracks correspond in source order to the six retained MusicXML parts. The four discarded Harpsichord/Harp tracks each cover one hand. The original Harp tracks yield 22 unmatched releases during Largo and six during Allegro. None occurs in a retained track.

| Retained part / native track | Largo written attacks | Largo native MIDI attacks | Allegro attacks in each |
| --- | ---: | ---: | ---: |
| Solo Violin I / 1 | 595 | 595 | 1,424 |
| Solo Violin II / 2 | 639 | 641 | 1,319 |
| Violin I / 3 | 218 | 218 | 694 |
| Violin II / 4 | 217 | 217 | 511 |
| Viola / 5 | 212 | 212 | 475 |
| Continuo / 6 | 387 | 387 | 666 |
| Total | 2,268 | 2,270 | 5,089 |

The Largo has 2,100 distinct metered onset/pitch keys and the Allegro has 4,370. Part-and-track comparison keeps every occurrence at shared keys. The only difference is the two extra notes in the Largo mordent. The retained tracks have no unmatched releases or count differences after accounting for those two notes.

### Reproduce the checked-in excerpts

Run the locked Node recipe with an empty output directory. It checks the two original hashes before cutting the MusicXML and MIDI. For Largo m. 1 it retains the tempo word and quarter-note marking of 60, which agrees with the MIDI, and removes the contradictory hidden tempo of 96 attached to the plain text direction. The recipe retains every selected note and barline, restores the inherited key and clef at the slice start, and restores inherited MIDI port state. Its MIDI output copies all retained note attacks, releases and tempo events and rebases them to the movement start.

```sh
output=$(mktemp -d)
node corpus/bwv1043/prepare-musescore-movements.mjs "$output"
for file in largo-ma-non-tanto.mxl largo-ma-non-tanto.reference.mid allegro.mxl allegro.reference.mid; do
  cmp "corpus/bwv1043/$file" "$output/$file"
done
```

The exact hashes of all four outputs and the recipe are in the [source manifest](../corpus/bwv1043/sources.json). The previous Mutopia conversion remains a separate source. Its Largo conversion yielded unequal part durations in m. 30, and its Allegro conversion emitted an invalid chord continuation in m. 135.
