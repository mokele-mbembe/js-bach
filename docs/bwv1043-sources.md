# BWV 1043 source and conversion audit

The source is David Chan's public-domain engraving of the 1874 Bach-Gesellschaft edition, **Mutopia-2015/09/02-3**. Mutopia publishes the complete original six-part score as LilyPond 2.16.2 and supplies MIDI from the same engraving. The source archive retains the original LilyPond ZIP, the converted Vivace MusicXML, the conversion recipe, and the unchanged Vivace reference MIDI. [Mutopia edition](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=3)

| Movement | Status | Evidence |
| --- | --- | --- |
| I. Vivace | Playable, Tier 1 | 88 aligned measures in all six parts, with identical pitch, onset and release ticks in each of the six original MIDI tracks. |
| II. Largo ma non tanto | Unavailable | A preliminary Python converter run produced unequal measure lengths in m. 30 (44 vs. 48 ticks in the first two parts). The conversion of this passage needs a source-level audit. |
| III. Allegro | Unavailable | A preliminary Python converter run emitted a chord member without a preceding pitched note in part 2, m. 135. The converter's chord structure needs review against the LilyPond and MIDI. |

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
