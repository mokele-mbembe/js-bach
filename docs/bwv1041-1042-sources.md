# BWV 1041–1042 violin concerto source audit

Wave 2 Batch 3C registers the two solo violin concertos alongside the Concerto for Two Violins in the `Violin Concertos` collection. The catalogue contains all nine movement positions. Admission requires a redistributable score with native same-edition MIDI, a separate check against Wilhelm Rust's 1874 Bach-Gesellschaft Vol. 21.1, and exact attack, multiplicity and release pairing by physical track.

| Concerto | Listed | Tier 1 | Pending |
| --- | ---: | ---: | ---: |
| BWV 1041, A minor | 3 | 1 | 2 |
| BWV 1042, E major | 3 | 3 | 0 |
| BWV 1043, D minor | 3 | 3 | 0 |
| Total | 9 | 7 | 2 |

## BWV 1041 · Violin Concerto in A minor

The source audit pairs verits99's archived MuseScore [#1650616](https://musescore.com/user/13172/scores/1650616) (revision `2498006`) with [Rust's 1874 Bach-Gesellschaft Vol. 21.1, pp. 3–18](https://s9.imslp.org/files/imglnks/usimg/b/b3/IMSLP02298-Bach_-_BGA_-_BWV_1041.pdf). The PDMX v9 index and archived metadata show CC0 1.0 and no license conflict. The original MusicXML identification contains an encoding record and no `<rights>` declaration. The raw pair and the recipe are included in the corresponding source archive. [PDMX v9](https://zenodo.org/records/15571083) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

| Witness or PDMX archive member | SHA-256 |
| --- | --- |
| `mxl/7/22/QmPGKZT3zj3XkHxgt3EkKVToMaD7MBgGhbcEKMLYBZENA5.mxl` | `ca9c1a816ccfc0a0a79d3f9e230f2f31536e7e38f44703bc7fac499f8d2159da` |
| `mid/7/22/QmPGKZT3zj3XkHxgt3EkKVToMaD7MBgGhbcEKMLYBZENA5.mid` | `22784abdbf5f27ed45488a06289fbcede9cd702044e485eecd104ed259a02530` |
| `metadata/2/1650616.json` (audit only) | `805fbdce61ff5e1d8cf891e35d50cda904fcba5908d4726cfd18255368789563` |
| Rust BGA scan, IMSLP #02298 (audit only) | `63a9349979539034461aab45461d826b2bd673fb8768c592d326d74491a3f376` |

Rust prints five staves for solo violin, violin I, violin II, viola and continuo. MuseScore realizes the printed continuo with two independent tracks, cello and double bass. In the first movement, all 603 bass attacks align with the cello attacks in timing, with 576 pitches an octave lower and 27 at unison. The recipe preserves both bass tracks. Playback follows the source's native 120 BPM and distinguishes the three violin roles in the mixer.

| Movement | Rust BGA | Decision |
| --- | --- | --- |
| I · [Allegro] | pp. 3–8 | **Tier 1.** Compare the 2/4 eighth-note pickup, the opening E5/E5/C5/A4, the cello's initial A2, written trills in the first and later tutti, and the final A-minor chord and closed double bar. The six-track window runs from tick 0 to 164,400. |
| II · Andante | pp. 9–12 | **Tier 3 pending.** The C-major common-time movement starts with four measures of solo rests and the bass ostinato. The raw window [164,400, 252,720) has no unpaired releases or unexplained same-edition attack counts. Rust p. 12, second system, m. 45 prints F5 on the twelfth note in the sixteenth-note triplet run. Mutopia #2051 agrees. Both PDMX files use D5 at movement tick 85,360 (absolute tick 249,760, 480 PPQ). The edition therefore reproduces a different pitch in both otherwise aligned files. |
| III · Allegro assai | pp. 12–18 | **Tier 3 pending.** Rust shows a 9/8 eighth-note pickup and closes on an A-minor dotted-quarter fermata and rest. At m. 53, the score's C♯5 grace sounds at absolute tick 367,200 and delays B4 to 367,680. The principal is a shifted attack. The same candidate still has zero-duration viola events and unmatched releases at m. 72 (E4, absolute tick 408,960) and m. 115 (F4, absolute tick 502,320). The MIDI begins its first sounding pickup at tick 254,640, with 1,920 preceding ticks in the assembled movement window. A clean original-ensemble export is needed. |

### Independent solo pitch checks

The [Mutopia solo part #2051](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2051) by Federico Bruni and Javier Ruiz-Alma (CC BY-SA 4.0) was used as a second comparator. It is a solo part and supplies no orchestra MIDI evidence. In I, comparison of its note onsets on a common 480-PPQ grid locates seven pitch disagreements in four written measures. Rust independently agrees with the adopted #1650616 reading at each of these positions.

| Rust / source location | Native tick | Rust and adopted reading | Mutopia comparison |
| --- | ---: | --- | --- |
| p. 5, system 1, m. 60 | 57,240 | G♯5 | F♯5 |
| p. 6, system 1, m. 91 | 86,640 | C6 | C♯6 |
| p. 6, system 1, m. 93 | 88,560 | F5 | E5 |
| p. 6, system 3, m. 103, second group | 98,640–99,000 | G5–F5–E5–G5 | F5–E5–D5–F5 |

The PDMX candidates #5942546 and #5956243 each contain 172 measures of the first movement only. Their one-part MusicXML files are a keyboard reduction and solo violin respectively. #33721 writes three harp parts against six harp tracks. #5827164 uses B-flat clarinet and trumpet. #5897597 and #5848731 fail strict measure alignment at measure 239 and both have silent solo MIDI tracks. #5292727 is labeled an electric-guitar arrangement. An original-ensemble MXL/MIDI pair is the useful next lead for movements II and III. For II, check F5 at m. 45 alongside the written arpeggiation and ornament variants. For III, check each viola channel's release pairing and the first pickup.

### First-movement track and ornament audit

| Part | Track (zero-based) | Written attacks | Native attacks and releases | Additional MIDI attacks |
| --- | ---: | ---: | ---: | --- |
| P1 · Solo Violin | 0 | 1,071 | 1,095 | 24 in mm. 17–18, 23, 72–73 and 83 |
| P2 · Violin I | 1 | 546 | 573 | 27 in mm. 17–18, 23 and 72–73 |
| P3 · Violin II | 2 | 561 | 591 | 30 in mm. 17–18 and 72–73 |
| P4 · Viola | 3 | 441 | 441 | Exact |
| P5 · Cello | 4 | 603 | 603 | Exact |
| P6 · Double Bass | 5 | 603 | 603 | Exact |
| Total | | 3,825 | 3,906 | 81 additional attacks across nine written trill anchors |

The manifest identifies each extra native attack by its pitch and native tick, tied to exactly one written trill in its physical track. The same-movement anchors are F♯5 and D♯5 at ticks 16,080 and 68,880 (including their tied spans), and G4 at ticks 21,840 and 79,440. The first movement has no written grace notes. The six windows have no missing principal attacks, shared-position multiplicity discrepancies, unpaired releases or sounding notes over the crop boundary. The compact score inventory has zero unreviewed source features. The Andante's separate native audit identified 93 extra attacks in solo violin and five in viola, all with written trill anchors. Its print pitch disagreement keeps it out of Tier 1.

### BWV 1042 · Allegro and Allegro assai

David Chan's 2013 revision identifies the 1874 Bach-Gesellschaft engraving as its source and releases the LilyPond and matching MIDI under the public-domain declaration. The source archive preserves the original LilyPond ZIP and the two byte-for-byte native MIDI members. The current Mutopia entry and `header.ly` in the locked ZIP establish provenance. The older PDF copy on IMSLP #56606 is a different publication. [Mutopia #29](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=29) · [IMSLP Rust edition, #02299](https://ks15.imslp.org/files/imglnks/usimg/c/c1/IMSLP02299-Bach_-_BGA_-_BWV_1042.pdf)

| Upstream artifact | SHA-256 |
| --- | --- |
| [Original LilyPond ZIP](https://www.mutopiaproject.org/ftp/BachJS/BWV1042/concerto-in-e-major/concerto-in-e-major-lys.zip) | `5b66684bd52eb545b98e0a0714886ac6a82cc68b6c2483d21d89c3944de361ec` |
| [Original MIDI ZIP (audit only)](https://www.mutopiaproject.org/ftp/BachJS/BWV1042/concerto-in-e-major/concerto-in-e-major-mids.zip) | `6c1d03d265be9470e2b778f776e104ee2a7e2a27fa1b19c04cc8fed40a64d072` |
| `score.mid`, Allegro | `dfeee5263c46ef3cf11cd3b80708f578f940e64e4d759f3cbeb669a0b58207eb` |
| `score-2.mid`, Allegro assai | `0d616e14d0d40a97d186816d21617e1cf5b2c64257c1714473d3ac2740386e66` |
| Rust BGA score scan, 1874, Band 21.1, printed pp. 19–38 | `bbb9667c735e1e35a158e3442062a8d816048e3633e7292cac422e1211406d3f` |

#### Print, MIDI and form

- **I. Allegro, BGA pp. 21–31.** Rust's five lines open in cut time with E4, E4, B3, G♯3, E3. The opening solo theme starts E4–G♯4–B4 with quarter notes. Both first violins' G♯5 trills are visible in m. 9. In the first A ending on p. 24, the continuo plays its low E as an eighth and proceeds into the middle section with G♯3–F♯3–E3–D♯3. The return ends on p. 31 with a low E quarter and quarter rest. The BGA writes the return out. Mutopia has separate print and MIDI declarations. Violin parts and viola repeat their A definitions in the MIDI declarations, while the continuo specifies `continuoBaLastbarB` first and `continuoBaLastbarC` on the return. The recipe reads the aligned branches and represents the two m. 52 forms as `52` and `52b` plus a da capo at m. 122 and a Fine on the second version of m. 52. Score IR stores 123 bars and traverses 174. This preserves both the first-pass lead-in and the return cadence. The two written Adagio bars at the end of the middle section appear on BGA p. 28. The native MIDI uses quarter note = 110 for the whole movement, so the converted score preserves the Adagio as a written direction. The low staff's small-print pitches in those two bars remain audible as in the native MIDI.
- **III. Allegro assai, BGA pp. 34–38.** The 3/8 opening begins with solo E4–F♯4–G♯4–B4–E5. Rust prints all five statements. Source mm. 1, 33, 65, 97 and 145 start the refrain in the same octave, including the theme's E5–D♯5–F♯5 pickup in its second bar. The lower G♯4 and upper B4 enter together in the solo part at m. 82 (p. 36, third system); the written upper sixteenths remain simultaneous with lower eighths. The last system ends on a dotted-quarter E-major chord (E5, E5, B4, G♯4, E3). The native 160-bar score preserves this layout without introducing played repeats.

Both admitted movements use their original five physical lines. The Mutopia edition omits the printed continuo figures. Its quoted music directions and written trill signs remain in MusicXML. Neither native MIDI contains added trill attacks.

| Physical part / native track (zero-based) | I attacks and final releases | III attacks and final releases |
| --- | ---: | ---: |
| P1 Solo Violin / 1 | 2,455 | 906 |
| P2 Violin I / 2 | 1,269 | 502 |
| P3 Violin II / 3 | 929 | 334 |
| P4 Viola / 4 | 970 | 320 |
| P5 Continuo / 5 | 1,260 | 352 |
| Total | 6,883 | 2,414 |

The locked native exports use 384 ticks per quarter. The strict per-track comparison finds zero missing or extra attacks, count disagreements, unmatched note-offs, or dangling note-ons. The paired pitch/onset/release triplets also agree exactly for all five tracks in both movements. There are 5,719 and 1,937 distinct pooled attack locations, respectively. The imported feature inventory has zero unreviewed fields. At 110 quarter notes per minute the movements take 379.636 s and 130.909 s.

#### Regenerate the outer movements

The optional source-preparation recipe checks the archive SHA-256 and pins `python-ly` to `0.9.10`. It reads the five original lines, checks the print and MIDI branch assignments in I, and rebuilds simultaneous lines inside the original physical staff. In III it inlines the shared LilyPond refrain body under its original relative-pitch scope. Without inlining, the converter interprets many of its pitches in the wrong octave. It carries the quoted source directions through conversion as unused dynamics tokens, rejoins the checked monophonic cells at fixed bar boundaries, removes the spurious cursor reset in the initial cell, and preserves every pitched interval. The exporter writes a MusicXML 3.1 ZIP with stored entries, a fixed member order, timestamps and permissions.

The wheel SHA-256 for `python_ly-0.9.10-py3-none-any.whl` is `2164e705e42ebf5af511c4fd45fcc1158737bd702fd5f238420a48acd22c00f5`. Install it in a temporary environment. Both outputs reproduce byte for byte. [Conversion recipe](../corpus/bwv1042/convert-outer.py) · [python-ly 0.9.10](https://pypi.org/project/python-ly/0.9.10/#files)

```sh
output=$(mktemp -d)
python3 corpus/bwv1042/convert-outer.py "$output"
cmp corpus/bwv1042/allegro.mxl "$output/allegro.mxl"
cmp corpus/bwv1042/allegro-assai.mxl "$output/allegro-assai.mxl"
```

### BWV 1042 II. Adagio

The five score declarations in David Chan's [Mutopia #29](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=29), `Mutopia-2013/01/06-29`, and the archived `header.ly` identify the 1874 Bach-Gesellschaft edition and explicitly declare Public Domain. The same LilyPond declarations produce the printed Adagio and its native MIDI. `score-1.mid` is the unchanged middle-movement file in the [MIDI ZIP](https://www.mutopiaproject.org/ftp/BachJS/BWV1042/concerto-in-e-major/concerto-in-e-major-mids.zip).

| Source or derivative | SHA-256 |
| --- | --- |
| Original [LilyPond ZIP](https://www.mutopiaproject.org/ftp/BachJS/BWV1042/concerto-in-e-major/concerto-in-e-major-lys.zip) | `5b66684bd52eb545b98e0a0714886ac6a82cc68b6c2483d21d89c3944de361ec` |
| Original MIDI ZIP (audit only) | `6c1d03d265be9470e2b778f776e104ee2a7e2a27fa1b19c04cc8fed40a64d072` |
| ZIP member `score-1.mid` / `adagio.mid` | `e5b1ae974cb9c3fdb798982881b010a991d89f60bb4f09bd7556932d957d25ff` |
| Converted `adagio.mxl` | `5dde6be995ce9c93b76e14547449055527a37a0c88a84b8200ac59106d958f7b` |
| [Deterministic recipe](../corpus/bwv1042/convert-adagio.py) | `39347895205c9155ab5205053e40feb1ad63e11fc521a98b8fbee26fec040bbf` |

[Rust, BGA Vol. 21.1 (1874), pp. 31–34](https://s9.imslp.org/files/imglnks/usimg/c/c1/IMSLP02299-Bach_-_BGA_-_BWV_1042.pdf#page=13) prints a 57-bar C-sharp minor Adagio in 3/4. The opening is G-sharp4, E4, and C-sharp4 in the two ripieno violins and viola, above the continuo's C-sharp4–B-sharp3–C-sharp4 figure. The solo enters on tied G-sharp5 in m. 7 after six resting bars. On p. 32 the solo has a B4/E-sharp5 double stop tied through the next sixteenth in m. 18, and B-sharp4 under A5 then G-sharp5 in m. 20. All five staves have a fermata over the written half note in m. 22. The viola's small C-sharp4 immediately before B3 in m. 27 is printed on the same page. On p. 34 the four accompanying parts end on C-sharp4/C-sharp4/C-sharp4/C-sharp3 and the solo rests. There are no repeats or pickups in this movement. Chan's score retains the audible continuo pitches and omits the print's figured-bass numerals. The native tempo is 60 quarter notes per minute.

The recipe verifies the original ZIP and python-ly 0.9.10, takes the source staves and meter, and expands the solo's two six-bar rest declarations. A direct conversion splits the solo's four-bar simultaneous passage into phantom staves. The recipe converts the two solo lines separately, checks the transient upper line's four exact cursor patterns, and joins the two sounding bars back into the same physical solo part as distinct voices. It checks all first-bar cursor resets and restores the four `sempre piano` directions and original closing bar styles. Replays under CPython 3.9.6 and 3.12 produced identical MXL bytes. Ordinary builds use the two locked score files and require no Python.

| Part | Native track (zero-based) | Written attacks | Native onsets and paired releases |
| --- | ---: | ---: | ---: |
| P1 · Solo Violin | 1 | 478 | 478 |
| P2 · Violin I | 2 | 247 | 247 |
| P3 · Violin II | 3 | 256 | 256 |
| P4 · Viola | 4 | 232 | 233 |
| P5 · Continuo | 5 | 379 | 379 |
| Total | | 1,592 | 1,593 |

The 384-PPQ control track contains no notes. The only articulation difference in the native attack and release comparison is the viola at the m. 26–27 boundary. The written C-sharp4 preceding the grace starts at tick 29,856 and is notated to tick 29,952. The native track shortens that note to 29,908, plays the written C-sharp4 grace at 29,908–29,951, and retains the B3 principal at 29,952–30,336. All 1,591 other written note spans and all 1,592 principal attacks match their native track. The per-track exception anchors only that anticipated grace, with its positive release before the same-stream B3 principal. This exception requires a written grace without an explicit MusicXML timing rule. The compact score retains the grace as written. No source feature is unreviewed.

## Source recipe replay

The Node recipe for BWV 1041 runs in the regular suite and regenerates the admitted MusicXML and MIDI excerpts byte for byte. The BWV 1042 recipes require only the locked Mutopia source and python-ly 0.9.10 for independent source preparation. The wheel's SHA-256 is `2164e705e42ebf5af511c4fd45fcc1158737bd702fd5f238420a48acd22c00f5`. Enable the optional byte-for-byte replay test with the Python executable from that environment. The standard Node build and source archive rebuild use the prepared MusicXML files.

```sh
npm run build
JS_BACH_SOURCE_PYTHON=/path/to/python-with-python-ly node --test dist/test/violin-concertos.test.js
```
