# Brandenburg Concertos, BWV 1046–1051

Wave 2 Batch 2A registers the first three of the six concertos from the 1721 dedication. The [second audit](bwv1049-1051-sources.md) covers BWV 1049–1051. The independent printed witness is Wilhelm Rust's 1871 Bach-Gesellschaft Ausgabe, Vol. 19, plate B.W. XIX. References to individual bars use movement-local numbering unless an original MusicXML bar or an absolute native MIDI tick is specified. Where a reading is in dispute, the second witness is Bach's 1721 dedication manuscript Am.B. 78 held by the Staatsbibliothek zu Berlin. [Rust edition](https://imslp.org/wiki/Special:ImagefromIndex/773258) · [Dedication manuscript](https://imslp.org/wiki/Special:ImagefromIndex/758684)

Each release candidate needs a redistributable score and a same-edition reference, a matching printed part layout and reading, and agreement on attacks and multiplicities within each physical MIDI track. The reference manifest locks file bytes and the part-to-track assignment. Checked exports with concert-pitch notation and editions with explicit MusicXML transposition are evaluated in sounding pitch. Native track instruments, channels, octave treatment and authored repeats are recorded where they affect the evidence. [PDMX v9 archive](https://zenodo.org/records/15571083)

## Six-concerto source survey

| BWV | Candidate | Batch decision |
| --- | --- | --- |
| 1046 | PDMX #5856348, CC0, 12 written parts and 12 native tracks | Admit I, II and IV. III needs an intact piccolo track. |
| 1047 | PDMX #4572781, CC0, nine parts in I and III and four sounding lines in II. Mutopia #1680, Public Domain. | Retain three pending entries. Both source families differ from Rust at specific pitches. Mutopia also plays the trumpet an octave low. |
| 1048 | OpenScore #5090058 for I and III, PDMX #4927174 for II. Both editions are CC0. | All three movements are playable at Tier 1. The two outer movements keep both realizations of the shared bass line. |
| 1049 | OpenScore Orchestra / Hauptstimme, nine physical tracks per movement. | [II and III admitted](bwv1049-1051-sources.md). I retains a disputed recorder pitch in m. 162. |
| 1050 | PDMX #5859127, CC0, seven parts and eight tracks. Public-domain Mutopia #548 covers III. | Audit Mutopia's finale first. Resolve the full-score tempo conflict and preserve the two keyboard tracks for I and II. |
| 1051 | PDMX #4566751, CC0, six parts and six tracks | Begin with the finale. The other movements need per-track ornamental and pitch evidence. |

## Movement decisions

## BWV 1046 — Brandenburg Concerto No. 1 in F major

The three playable movements use verits99's MuseScore #5856348 from PDMX v9. The PDMX row and cached score metadata register CC0 1.0 without a license conflict. The MXL carries no conflicting rights statement. The original MXL and MIDI are retained byte for byte, including movement III under review. The score and native MIDI came from archive members with the shared basename `QmbBwXeQbDgTbHZg3aB6n2bXUhpVs9ZSMDX3awLdtEk9UU`. Their SHA-256 locks are recorded in the manifest and the preparation recipe. [PDMX v9](https://zenodo.org/records/15571083) · [MuseScore #5856348](https://musescore.com/user/13172/scores/5856348)

The independent reference is Wilhelm Rust's BGA Vol. 19, printed pp. 3–30. The printed twelve staves are two horns in F, three oboes, bassoon, violino piccolo, two violins, viola, cello, and a common continuo/violone line. The digital edition supplies the last line as contrabass at 16-foot pitch. The opening F3 written on Rust's shared low line is sounding F2 in the digital part and native reference. The second movement likewise places the digital violone's A1 an octave below cello A2. The source supplies no independent chordal keyboard realization. [Rust's BGA score](https://s9.imslp.org/files/imglnks/usimg/4/42/IMSLP02039-BWV1046.pdf)

| Movement | BGA comparison and native MIDI result | Decision |
| --- | --- | --- |
| I. Allegro | Rust pp. 3–12 give an unnamed first movement in alla breve, with an eighth rest before the first Violino piccolo entrance, and end with a fermata across the ensemble. The digital edition calls it Allegretto and omits those closing fermatas. The 84 aligned bars have 4,704 distinct pooled attack keys and 7,549 native track occurrences, with zero score-only, MIDI-only or shared-count gaps. | Playable, Tier 1 |
| II. Adagio | Rust pp. 13–16 show 3/4, silent horns, A-major opening harmony, and the closing Phrygian half cadence on A. The bass falls B♭–A in mm. 38–39. The digital edition has a P12 fermata and P1 caesura at the close. Rust prints fermatas throughout the ensemble. The 39 aligned bars have 1,233 distinct pooled attack keys and 1,624 native track occurrences, with zero differences. | Playable, Tier 1 |
| III. Allegro | Rust pp. 16–27 show the 6/8 opening, the late Adagio/Fermata and return to Allegro, and the final fermata. All 8,045 principal occurrences in the 124 candidate bars align. Ten additional MIDI attacks in P12 match written ornaments. Native P7 releases F4 (65) without a matching active note at m. 17, movement tick 23,280 / whole-file tick 243,600. | Pending, Tier 3 |
| IV. Menuetto – Trio I – Polacca – Trio II | Rust pp. 27–30 give a Menuetto with first/second endings and a Fine, Trio I for two oboes and bassoon, Polacca for the strings without piccolo, and Trio II for two horns and three unison oboes. The Menuetto returns after each dance. The 197 measure slots expand to 305 visits with three written returns. All 6,855 principal attacks and 2,329 additional attacks from 213 trills match the twelve physical tracks. | Playable, Tier 1 |

The following sounding pitches agree with Rust once the written transposition is applied. Times are local reference MIDI ticks at 480 PPQ. Rust p. 3 shows Corno II's first C4 and Corno I's following G4. The piccolo's opening D4–F♯4–A4 arpeggio reads F4–A4–C5 sounding and matches the untransposed Violin I. The digital edition spells the start of the Adagio piccolo part A♯4. Its C♯5 sounding pitch coincides with Violin I and Oboe III on Rust p. 13.

| Movement and part | Written | Sounding MIDI | Tick |
| --- | --- | --- | ---: |
| I, P1 Corno I in F | G4 (67) | C4 (60) | 2,160 |
| I, P2 Corno II in F | C4 (60) | F3 (53) | 240 |
| I, P7 Violino piccolo | D4 (62) | F4 (65) | 240 |
| II, P7 Violino piccolo | A♯4 (70) | C♯5 (73) | 0 |

The two F horns retain `chromatic=-7` and the piccolo `chromatic=+3`. The compiler projects each part once and compares its notes to the same physical MIDI track. In I, P7 and P8 start in sounding unison with each part counted separately. In II, P5, P7 and P8 share the first C♯5 with all three occurrences retained. The native track map and exact principal counts are below. Both movement references have zero ornament or grace attack exceptions.

| Part | Physical MIDI track (zero-based) | Allegro | Adagio |
| --- | ---: | ---: | ---: |
| P1 Corno I | 0 | 461 | 0 |
| P2 Corno II | 1 | 426 | 0 |
| P3 Oboe I | 2 | 807 | 273 |
| P4 Oboe II | 3 | 653 | 96 |
| P5 Oboe III | 4 | 540 | 95 |
| P6 Bassoon | 5 | 676 | 197 |
| P7 Violino piccolo | 6 | 772 | 258 |
| P8 Violin I | 7 | 755 | 116 |
| P9 Violin II | 8 | 621 | 98 |
| P10 Viola | 9 | 497 | 97 |
| P11 Violoncello | 10 | 682 | 197 |
| P12 Violone/continuo | 11 | 659 | 197 |

The Node preparation recipe retains the first 123 measure slots of each original part. It keeps 128 printed mezzo-forte glyphs as words, represents 41 dash start/stop pairs as dashed brackets, and records the Adagio's one caesura and three detached-legato indications as anchored `other-notation` labels. Notes, ties, sounding directives, transpositions, and MIDI note event timing are unchanged. The source's final-fermata differences are recorded above and playback uses the native written durations. The MIDI slices retain each physical track's native events separately in windows `[0,161280)` and `[162720,218880)`. Both inter-movement gaps contain no note attacks or releases.

Public-domain PDMX #3379416 supplies a separate harpsichord realization and conflicting tempo declarations at the first Menuetto return. CC0 #134203 transposes the work into E major for six harps and uses twelve MIDI tracks. Neither is an independent original-instrumentation replacement for movement III. Mutopia #1136 and #1577 state CC BY 3.0 and were excluded from admission. A standalone CC0 or public-domain III with intact native releases would support a separate admission. [MuseScore #3379416](https://musescore.com/user/87421/scores/3379416) · [MuseScore #134203](https://musescore.com/user/13172/scores/134203) · [Mutopia #1136](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1136) · [Mutopia #1577](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1577)

### IV. Menuetto and the three returns

The [Dover reprint of Rust, PDF pp. 25–28](https://s9.imslp.org/files/imglnks/usimg/4/46/IMSLP16310-Bach_-_Brandenburg_No.1_Dover.pdf#page=25) reproduces the BGA dance set on pp. 27–30. The checked copy has SHA-256 `9d61179bf8938bd8088c6c795f19b335ad685eaef713e3d87947bb8288e4f1fb`. The first full Menuetto bar precedes the repeat. The opening statement has two pairs of alternate endings. Each return plays 24 bars through the Fine without repeats.

| Section | MusicXML slots, zero-based | Native ticks, 480 PPQ | Quarter notes per minute |
| --- | --- | --- | ---: |
| Menuetto | [247,274) | [400320,469440) | 100 |
| Trio I | [274,304) | [470880,551520) | 100 |
| Menuetto | [304,328) | [552960,587520) | 100 |
| Polacca | [328,363) | [587760,633840) | 52.5 |
| Menuetto | [363,387) | [635280,669840) | 120 |
| Trio II | [387,420) | [670800,732240) | 120 |
| Menuetto | [420,444) | [733680,768240) | 100 |

Trio I uses Oboes I and II and bassoon. In its m. 12, Oboe I has a Schleifer on D5 before G5. The reference plays one D5 on each pass. The 3/8 Polacca has an eighth pickup, a two-eighth close and no piccolo part. In Trio II, P3 carries the unison oboe line against both horns. Its mm. 32 and 33 give the same final bar for the two endings.

The [recipe](../corpus/bwv1046/prepare-menuetto.mjs) checks each gap for a single tempo message and verifies that no note crosses it. Removing the six gaps shortens the reference by 6,960 ticks. The original MIDI ports and all 9,184 attack and release pairs survive. The score has 4,727 distinct onset and pitch keys. In P1–P12 order, the principal counts are 602, 570, 797, 467, 315, 613, 385, 747, 537, 514, 654 and 654. The corresponding native totals are 602, 570, 1,220, 868, 370, 688, 780, 1,142, 792, 694, 729 and 729. The score keeps 360 detached-legato, five tenuto and 84 staccatissimo markings as named annotations. The [interval tests](../test/bwv1046-menuetto.test.ts) check the native release timing at 67%, 100% and 33% respectively.

## BWV 1047 · Concerto No. 2 in F major

Independent score witness: [Wilhelm Rust, 1871 Bach-Gesellschaft Vol. 19, pp. 31–56](https://s9.imslp.org/files/imglnks/usimg/5/5d/IMSLP02040-BWV1047.pdf), IMSLP #2040, SHA-256 `ae3d2ca305f8cbc78f60ae98c3a586324f348f4cc55d8711278035352b0f1156`. Movement and bar numbers below are local to the printed movement. The first movement has a one-eighth pickup, then cut time. The Andante has 65 bars in 3/4, and the finale has 139 bars in 2/4. Both outer movements have nine printed staves and no repeat or da capo. In the Andante the recorder, oboe, solo violin and combined cello/harpsichord line are the four physical parts.

| Movement | Status | Independent pitch and edition check |
| --- | --- | --- |
| I. Allegro | Pending | Rust pp. 33–45. The pickup on the F trumpet is written C4 and sounds F4, MIDI 65. The next written E4 and G4 sound A4 and C5. PDMX #4572781 maps this correctly but omits the final written F2 eighth in the violone at m. 10 (p. 34), and plays C5 in Ripieno Violin II at m. 20, fourth quarter beat, where Rust prints E5 (p. 35). Both errors are shared by its MusicXML and MIDI. Mutopia's trumpet sounds an octave low, and the p. 43, m. 95 trumpet pitches E5 and G5 are also miscopied. |
| II. Andante | Pending | Rust pp. 46–47. The four-part D-minor opening and closing D–F♯–D Picardy cadence are clear. Mutopia #1680 matches its own MIDI but has D5–C5 for the opening oboe at m. 7 and G3 as the final continuo eighth. Rust p. 46 and Bach’s 1721 autograph f. 22r both give E5–D5 and F3. PDMX #4572781 agrees with the print at those positions but has C3 for the second continuo eighth at m. 16, where both Rust and Mutopia give D3. Its slow-movement MIDI also has five unexplained principal onset differences against its own score. |
| III. Allegro assai | Pending | Rust pp. 48–56. The F trumpet enters on written C5 then G5, sounding F5 and C6, MIDI 77 and 84. PDMX #4572781 matches this opening but its trumpet's final eighth in m. 79 is written D5/sounding G5, instead of Rust's C5/F5 (p. 53), in both MXL and native MIDI. Mutopia has the m. 79 reading in score but sounds an octave low and its last trumpet sixteenth in m. 5 is written D5 rather than Rust's E5 (p. 48). |

[PDMX v9](https://zenodo.org/records/15571083) records verits99 [MuseScore #4572781](https://musescore.com/user/13172/scores/4572781) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) with no license conflict. It has nine parts in BGA order: F trumpet, recorder, oboe, solo violin, ripieno violins I and II, viola, violone, and the cello/harpsichord unison. Track indices are 0–8 in part order. The violone uses the 16-foot register in this source. The publisher-encoded all-rest separator after m. 118 is outside the printed movement. PDMX MusicXML inherits only the trumpet's `diatonic=3`, `chromatic=5` in the finale. Its locked original archive members are `mxl/14/21/QmWgkgUBCMhjn2qdF86AYq982xUsgE65961iWc5f3jFj3h.mxl` (SHA-256 `9cf1c6355aab21238f28759e7827448b82137abe9369b505199c34063e503e3b`) and `mid/14/21/QmWgkgUBCMhjn2qdF86AYq982xUsgE65961iWc5f3jFj3h.mid` (SHA-256 `0fa7fab6c7b4cef4fde1406ad59e20b9afd91c4ac12beb6e913ea08fb8988285`). The full native reference uses 480 PPQ. Within `[0,226800)` (I) and `[323760,457200)` (III), every principal onset appears on its own physical MIDI track and the additional 193 and 37 attacks respectively can be located to written same-track trill signs. Seven of those ornament attacks coincide with another track's principal onset. The isolated principal pitches at the printed discrepancies above are genuine transcription differences, independent of trills, track aggregation and transposition.

The unmodified MusicXML exporter also lists one `ff`, 15 `pp` and 16 parentheses as unreviewed dynamics child nodes. The parenthesized signs transcribe such printed indications as `(piano)` and `(forte)` on Rust p. 43. There is no opening `ff` in Rust on p. 33. These marks are attributable to the PDMX transcription and do not provide evidence for changing the original notes or reference MIDI.

Andy Vaught's [Mutopia #1680](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1680) credits Rust 1871 and explicitly declares Public Domain in both the listing and `notes.ly`. The original [LilyPond archive](https://www.mutopiaproject.org/ftp/BachJS/BWV1047/brandenburg_2/brandenburg_2-lys.zip) SHA-256 is `196183c49ab01839c36792e27556566e4df472b6ee4d3f368fa535ee5d0bc662`. The [MIDI archive](https://www.mutopiaproject.org/ftp/BachJS/BWV1047/brandenburg_2/brandenburg_2-mids.zip) SHA-256 is `87ea756dde28d81c1362d0d972e69c666e497a70f35750fe64c8781440868012`. The Andante `score-1.mid` SHA-256 is `68e9042f81c2443da0d491f2c3d5b878a6620ba49df649d0a9d8483d7108e1b8`. The four physical parts on MIDI tracks 1–4 have 203, 203, 206 and 365 principal attacks, with no unexplained onset or count mismatch against their own transcription. The five native grace-note attacks at 384 PPQ are tick/pitch `(16106,71)`, `(29930,84)`, `(48362,78)`, `(71402,77)`, and `(72170,79)`, each exactly 22 ticks before its written anchor. The printed errors above still prevent Tier 1. [Bach’s Am.B. 78, f. 22r](https://s9.imslp.org/files/imglnks/usimg/7/7c/IMSLP247187-PMLP82078-D_B_Am._B._78_%28BWV_1047%29.pdf#page=16) has the same Andante m. 7 pitches as Rust. The autograph PDF is IMSLP #247187, SHA-256 `3bb52db82be1ac284104938de7daab6f7dff4dac65a33c9ca0d7103cc6fdfc66`.

Alternate candidates: PDMX CC0 #1634641 covers only the first movement and starts the trumpet at MIDI 53 with `chromatic=-7`. It also fails note pairing at native MIDI tick 59,760, pitch 69. PDMX #134471 is a five-harp arrangement at A=415. PDMX #5540130 has a license conflict and only a partial single-part reduction. The next audit needs a full open-license score and matching MIDI for the original forces, or a separately reviewed edition and verification plan that resolves these conflicting readings.

## BWV 1048 · Brandenburg Concerto No. 3 in G major

The ten written staves are Violino I–III, Viola I–III, Violoncello I–III and one shared Violone e Cembalo bass. Rust p. 59 and Bach's opening page for the concerto both identify the single bass staff. Rust p. 74 and the 1721 autograph (Am.B. 78, manuscript p. 34, PDF p. 16) show the Adagio as one common-time bar with exactly two half-note chords. In both witnesses each of the ten staves carries a fermata on the second chord. The following Allegro starts in 12/8 on the same manuscript page. [Rust, BGA Vol. 19, pp. 59–82](https://s9.imslp.org/files/imglnks/usimg/c/c1/IMSLP02041-BWV1048.pdf) · [Bach's autograph, Am.B. 78](https://s9.imslp.org/files/imglnks/usimg/3/39/IMSLP247188-PMLP82079-D_B_Am._B._78_(BWV_1048).pdf)

| Movement | Reference comparison and independent print check | Decision |
| --- | --- | --- |
| I. [Allegro] | Rust pp. 59–74. The eighth-note pickup precedes the first full bar. In m. 11, all three cellos begin on D4. In m. 136, Cello I ends on a dotted-quarter G2 with fermata. | Playable, Tier 1 |
| II. Adagio | #4927174 source m. 137, ordinal 138, matches the p. 74 and autograph cadence on all ten staves. The 20 attacks occupy 12 distinct tick/pitch positions. | Playable, Tier 1 |
| III. Allegro | Rust pp. 75–82. Both sections repeat, mm. 1–12 and 13–48. Violin I plays C5 on the second compound beat of m. 15. | Playable, Tier 1 |

### Outer movements · OpenScore #5090058

The [OpenScore project](https://musescore.com/openscore/scores/5090058) credits Roberto Frigato (frirobi48) and identifies Rust, IMSLP #2041, as its model. The listing recorded CC0 1.0 on December 15, 2026. The project and MusicXML credit OpenScore (CC0). The [source manifest](../corpus/bwv1048/sources.json) locks the original project once, the original MIDI, the two revised exports and each movement file. The checked scan hashes are `3d79bc704bd726c01a368a1a7b3243fd3d7613449ec36bad96ff1433979173ba` for Rust and `71d50608537c416b79e483b66e66ab0e7037f4dea0f424108a7a6d636ebd52f2` for the autograph linked above.

| Passage | Independent readings | Action in the native project |
| --- | --- | --- |
| I m. 11, first quarter | Rust p. 60 and Am.B. 78 PDF p. 2 place the three cellos together above the bass staff. | In Cello III change D3 to D4 at tick 19,440. This is XML bar 12 after counting the pickup. |
| I m. 136, last note | Rust p. 74 and Am.B. 78 PDF p. 16 give a dotted quarter with fermata in Cello I. | Keep G2. The final 7/8 bar complements the pickup. All eleven exported parts carry the fermata. |
| III m. 15, second compound beat | Rust p. 77 and Am.B. 78 PDF p. 18 give C natural in Violin I. The preceding sharp applies to D. | Change the seventh sixteenth from C♯5 to C5. This affects visits 27 and 63 at original ticks 343,440 and 447,120. |

**Replication.** From the source directory run `node prepare-outer.mjs --project rust-5090058.mscz`. The [recipe](../corpus/bwv1048/prepare-outer.mjs) removes the cover, thumbnail, logo and dedication and changes the two pitches above. Export both MusicXML and MIDI in MuseScore Studio 4.7.8 (f40e076) with a fresh profile and default repeats. An additional export of the original project reproduced the intake MIDI byte for byte. The revised MIDI changes only the six pitch bytes for the three note-on/off pairs. The earlier PDMX #4927174 and Hauptstimme copies share the two disputed pitches. The #3508116 alternative has a half note in Cello I at the end of I and omits the second reprise in III.

Run `node prepare-outer.mjs <output-directory>` with the locked exports to recreate both standalone pairs. The recipe selects MusicXML slots [0,137) and [138,186) before expanding repeats, retaining the inherited clefs at the start of III. It drops only layout brackets around dynamics, the hidden staff layout, page credits and the hidden inter-movement pause. It clarifies the keyboard label. MIDI windows [0,261120) and [267840,544320) use absolute 480-PPQ ticks. Track setup carries into the finale, with its own 12/8 meter and tempo. Neither window includes the Adagio or a gap between movements.

**Playback and verification.** Parts P1–P9 carry the three violin, viola and cello lines. The edition realizes the single printed bass on two tracks. P10 (Violone) already sounds an octave lower than P11 (Harpsichord). All 1,015 bass intervals in I and 1,204 in III match an octave apart. The [regression tests](../test/bwv1048-outer.test.ts) check every track, including MIDI port, channel, pitch, attack, release and multiplicity. I has 12,429 principals at quarter = 100. Studio shortens 18 staccatissimo notes to 78 ticks and adds 28 attacks across the violin trills in mm. 72 and 77. The six [trill marks](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/trill-mark/) specify a main-note start and four or six attacks. III has 14,912 notes across 96 visits at quarter = 130. Optional ornament playback reproduces the pitch sequence of each track. The player uses written durations and its own ornament timing. Studio slows the final fermata of I in the reference MIDI.

### Adagio source and physical-track checks

[PDMX v9 metadata `metadata/0/4927174.json`](https://zenodo.org/records/15571083) records the [OpenScore Transcriptions upload](https://musescore.com/openscore-transcriptions/scores/4927174) under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), and PDMX marks the row `license_conflict=False`. The source MusicXML has no `rights` element and its identification links to the originating frirobi48 engraving. The corresponding-source archive preserves the unchanged MusicXML and native MIDI. [OpenScore license policy](https://fourscoreandmore.org/openscore/) · [Original transcription link in MusicXML](https://musescore.com/frirobi48/scores/4840481)

| Original PDMX v9 member | SHA-256 |
| --- | --- |
| `mxl/17/54/QmZyx15HCPNxW3kjiB6CaEoruVyFr2FpBG3KA29xn66w3p.mxl` | `eea87b4c88be75c9dd6f46d41150981822effc9b4d8388a427b421b6d0a95bc0` |
| `mid/17/54/QmZyx15HCPNxW3kjiB6CaEoruVyFr2FpBG3KA29xn66w3p.mid` | `2e553513931d9e22fffbb7149cacd591babe11b32aa177805812a8f18e369ce8` |

The Node preparation recipe checks the original files by SHA-256, isolates m. 137 with its inherited key, divisions, clefs and continuo octave projection, and preserves its notes and ten fermatas. It reads the native reference at ticks `[261120, 263040)` at 480 PPQ, repositions those events to tick zero, and checks the two note-on/note-off pairs on each physical track. The OpenScore file has a separate Clavicembalo playback track (P11, native track 10) that doubles the same C3–B2 line at written pitch. The recipe checks both of those doubling events and retains the ten musical channels of the print, with no added cadenza or keyboard realization. The explicit source octave transpose changes the Violone C3 and B2 to C2 and B1 exactly once. [Preparation recipe](../corpus/bwv1048/prepare-adagio.mjs) · [Source manifest](../corpus/bwv1048/sources.json)

| Score part | Native MIDI track (zero based) | Written pitches | Native sounding MIDI |
| --- | ---: | --- | --- |
| P1 · Violino I | 0 | A4, B4 | 69, 71 |
| P2 · Violino II | 1 | E4, F♯4 | 64, 66 |
| P3 · Violino III | 2 | E4, D♯4 | 64, 63 |
| P4 · Viola I | 3 | A4, D♯4 | 69, 63 |
| P5 · Viola II | 4 | C4, F♯3 | 60, 54 |
| P6 · Viola III | 5 | C3, G3 | 48, 55 |
| P7 · Violoncello I | 6 | C3, B2 | 48, 47 |
| P8 · Violoncello II | 7 | C3, B2 | 48, 47 |
| P9 · Violoncello III | 8 | C3, B2 | 48, 47 |
| P10 · Violone e Cembalo staff | 9 | C3, B2 | 36, 35 |

The #130041 alternative substitutes a separately written Andante and uses an arranged harp-family ensemble. #4511671 supplies a cello part alone.

## Batch 2B prospects · BWV 1049–1051

PDMX v9 marks the three full ensemble exports below `cc-zero` with `license_conflict=False`. None has a MusicXML `<rights>` statement or a `<transpose>` declaration. The MIDI counts below come from the physical raw tracks, pairing note releases on their original port, channel and pitch. The absence of a transpose declaration only describes the candidate and leaves the sounding octave of the low strings to be checked against Rust's score. All three sets remain scouting candidates. [PDMX v9](https://zenodo.org/records/15571083) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

| BWV | Candidate and physical ensemble | Native MIDI and score risks | Batch 2B priority |
| --- | --- | --- | --- |
| 1049 | #5855137 has nine parts and nine native tracks. The solo violin and two concert-pitch *flauti dolci* sit over two ripieno violins, viola, cello, D violone and harpsichord continuo. The score has 428 + 72 + 244 bars. | The nine tracks have 22 / 0 / 0 / 30 / 4 / 14 / 2 / 6 / 0 unmatched releases, in score order. The first bad release in the combined MIDI is A5 at tick 326,880 on both the solo violin and first ripieno violin. The full MusicXML imports and has four unreviewed `<dynamics><pp/></dynamics>` marks, beginning in the first ripieno violin at m. 235 of the Allegro. | The combined export remains comparison material only. Separate Studio exports of OpenScore movements II and III have been verified. See the [current decisions](bwv1049-1051-sources.md). |
| 1050 | #5859127 has seven parts and eight native note tracks. Flute (*traverso*), principal violin, ripieno violin, viola, cello and D violone each have a track. The two harpsichord hands each have a track. The 586-bar source restarts the movement sections at zero-based measure indices 227 and 276. | All eight tracks close their notes cleanly. Full-source import encounters conflicting tempos at P1 m. 1, tick 21,792 in the importer's score timebase. The source labels the second movement “Adagio”, which should be checked against Rust's *Affettuoso*. Preserve the two keyboard-hand tracks and verify both independently. | Prioritize Mutopia #548 for III, *Allegro*. Isolate the PDMX movement windows, investigate the tempo conflict, and compare the opening movement's written-out harpsichord cadenza and the *Affettuoso* against Rust before using their MIDI. |
| 1051 | #4566751 has six parts and six native note tracks. It names two violas, two violas da gamba, cello and continuo. The two gamba tracks use the cello MIDI patch while remaining physically independent. The score has 130 + 62 + 111 bars. | The full score imports and every track closes cleanly. There are 11,674 distinct score onset positions, including one score-only A4 and 694 distinct MIDI-only positions (73 / 615 / 6 by movement). II local m. 47, displayed m. 177, writes A4 in the second viola at native tick 382,080. MIDI instead attacks B♭4 there and A4 at 382,320. Four shared-onset counting differences in II also need review. Ornamental proximity labels 613 of II's 615 MIDI-only positions, but does not establish per-track equivalence. | Audit III first, followed by I, each against Rust with all ornament differences anchored per physical track. II needs further engraving and ornament review. |

- **BWV 1049 alternative.** The Hauptstimme repository contains all three OpenScore `.mxl` engravings at commit `9309b15c44b8e1e8c5ebce5b88173a16f72dd243`. Its license statement assigns CC0 1.0 to the scores. The three directories have no MIDI, and the score license does not establish the terms of the separate analysis assets. The OpenScore Transcriptions movement pages (#5382627, #5382630 and #5382631) are worth revisiting for an authorized native MIDI download. Their PDMX rows report a license conflict, so establish the license and same-edition provenance of any new downloads independently before using them. [Hauptstimme score license](https://github.com/MarkGotham/Hauptstimme/blob/9309b15c44b8e1e8c5ebce5b88173a16f72dd243/README.md#license) · [Pinned BWV 1049 scores](https://github.com/MarkGotham/Hauptstimme/tree/9309b15c44b8e1e8c5ebce5b88173a16f72dd243/data/Bach%2C_Johann_Sebastian/Brandenburg_Concerto_No.4%2C_BWV.1049)
- **BWV 1050 alternative.** Joshua Koo's Mutopia #548 is a public-domain LilyPond 2.18.2 engraving based on Bach-Gesellschaft for movement III. The upstream archives include the full source, a full `score.mid` and seven separate instrumental MIDI files. The full reference has a conductor track plus eight note tracks at 384 PPQ. Across those note tracks all 6,006 attacks have paired releases, including the independently tracked left and right harpsichord hands. This makes III a strong candidate for a deterministic conversion and movement-local audit. [Mutopia #548](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=548) · [Native LilyPond archive](https://www.mutopiaproject.org/ftp/BachJS/BWV1050/brand5-3/brand5-3-lys.zip) · [Native MIDI archive](https://www.mutopiaproject.org/ftp/BachJS/BWV1050/brand5-3/brand5-3-mids.zip)
- **Arrangement screen.** Release-clean PDMX #135076, #130043 and #130054 are harp-programmed arrangements with 5, 4 and 3 written parts respectively, and they do not supply physical rehearsal channels for the original ensembles. [BWV 1049 #135076](https://musescore.com/score/135076) · [BWV 1050 #130043](https://musescore.com/score/130043) · [BWV 1051 #130054](https://musescore.com/score/130054)
