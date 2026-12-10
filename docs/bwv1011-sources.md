# Cello Suite No. 5 in C minor · BWV 1011

The catalogue lists six logical movements, with Gavotte I & II counting as one. Prelude, Sarabande and Gigue meet Tier 1. Allemande, Courante and the paired Gavottes remain Tier 3 pending. Prelude is the earliest playable movement. [Source and verification records](../corpus/bwv1011/sources.json)

## Scordatura and independent witnesses

Alfred Dörffel's Bach-Gesellschaft edition, Vol. 27.1 (1879), prints the fingered parts and labels the altered tuning on p. 81. The highest string is lowered a whole tone, giving C–G–D–G. Mutopia publishes Werner Icking editions for both fingered (#2219) and sounding (#2215) pitches. The #2215 cello wrapper uses bass clef and applies no additional transposition. Its sibling viola wrapper uses a different clef and octave. The BGA PDF SHA-256 is `1a27c0c995b146494716fd4ef0066a9f2b83ee36c2bd362922dff1c9640a4ef7`. [BGA, pp. 81–86](https://s9.imslp.org/files/imglnks/usimg/0/0d/IMSLP01302-BWV1011.pdf) · [Mutopia #2215](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2215) · [Mutopia #2219](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2219) · [Netherlands Bach Society](https://www.bachvereniging.nl/en/bwv/bwv-1011)

At the Prelude's opening both Mutopia editions sound C2 and C3. On BGA p. 81, the m. 2 upper fingered B♭3 sounds A♭3 against C2–B♮2–F3. The 3/8 section begins at m. 27 on G2–D3–G3. At m. 223 on BGA p. 83, a fingered D4 lies above C2–G2–E3. Its adopted sounding pitch is C4. The first 26 bars in 4/4 and 197 bars in 3/8 give 223 written measures. The simultaneous branches in mm. 3–4 keep their original offsets and extents. After merging written ties, all 1,369 attack-and-release intervals agree with native MIDI track 1 at 384 PPQ. [BGA, Prelude pp. 81–83](https://s9.imslp.org/files/imglnks/usimg/0/0d/IMSLP01302-BWV1011.pdf#page=1)

The editions differ in several local readings. BGA supports #2215's final note of m. 10, the lower eighths of m. 79, B♮2 at m. 114, the dotted eighth at m. 142 and G2 at m. 191. In m. 19 at offsets 1¾ and 3 quarter notes, the BGA key signature implies A♭2, as given by #2219. The sounding comparison of the four manuscript sources gives A♮2 at both positions in all four readings. The adopted #2215 retains the manuscript reading there. [BGA, pp. 81–83](https://s9.imslp.org/files/imglnks/usimg/0/0d/IMSLP01302-BWV1011.pdf#page=1) · [Four-manuscript sounding comparison, p. 54](https://s9.imslp.org/files/imglnks/usimg/1/10/IMSLP705985-PMLP4291-Bach_Cello_Suites_Manuscript_Comparison.pdf#page=54)

The first two notes of Sarabande m. 2 are written D4 and B♭3 in the BGA print and #2219, while #2215 supplies sounding C4 and A♭3. The next E3 and all five attacks in m. 1 retain pitch. The Gigue's G3 pickup and two reprise boundaries agree with the print. The Mutopia edition preserves the two long ornament marks at musical mm. 55–56, represented as MusicXML records 57–58 with the two pickups. The BGA print also shows a final fermata. The original MIDI archives for both editions share the written attack ticks in Sarabande and Gigue. Of the Sarabande's 108 attacks, 71 pitches are unchanged, 32 are two semitones lower and five differ by one semitone. The Gigue counts are 137, 58 and 23 out of 218. An all-staff transposition or upper-note threshold would lose these distinctions. [BGA, Sarabande and Gigue pp. 85–86](https://s9.imslp.org/files/imglnks/usimg/0/0d/IMSLP01302-BWV1011.pdf#page=5) · [#2215 original MIDI archive](https://www.mutopiaproject.org/ftp/BachJS/BWV1011/bwv1011_transposed/bwv1011_transposed-mids.zip) · [#2219 original MIDI archive](https://www.mutopiaproject.org/ftp/BachJS/BWV1011/bwv1011/bwv1011-mids.zip)

PDMX v9 Public Domain Mark #4549006 encodes the fingered B♭3 in Prelude m. 2 in both files. Its Sarabande has 216 matching performed attacks in isolation and follows the same fingered pitch convention. PDMX CC0 #1109671 opens on B2 instead of C3 and has an unmatched MIDI note-off at tick 366480, pitch 54. [PDMX v9](https://zenodo.org/records/15571083) · [#4549006](https://musescore.com/user/13057/scores/4549006) · [#1109671](https://musescore.com/user/13172/scores/1109671)

## Movement decisions

MIDI intervals below use half-open start and release ticks at 384 PPQ. Numbers refer to the original printed bars, with each reprise's anacrusis preceding its first full bar.

| Movement | Result | Evidence |
| --- | --- | --- |
| Prelude | Tier 1 | BGA pp. 81–83. 223 measures, 1,369 sounding attacks and releases. Source holds agree exactly, including the m. 27 meter boundary and the m. 223 chord. |
| Allemande | Tier 3 pending | BGA p. 84 and #2219 give a fingered D4 eighth pickup. The #2215 C4 pickup is a sixteenth. The unornamented F2 closing sixteenth of m. 10 gives `[15360,15434)` in #2215 instead of written `[15360,15456)`. See the m. 11 grace check below. |
| Courante | Tier 3 pending | BGA pp. 84–85. On p. 84 at m. 12, the first reprise's last downbeat has fingered A♭3 and G3. The #2215 engraving writes two sounding G3 lines and the original MIDI retains only the tied `[25536,26016)` note, omitting the independent `[25536,25920)` quarter. |
| Sarabande | Tier 1 | BGA p. 85. 20 written measures, 108 written attacks with exact multiplicity, 40 performed visits and 216 performed attacks. The reprise boundary falls between mm. 8 and 9. |
| Gavotte I & II | Tier 3 pending | BGA pp. 85–86. Both #2215 native MIDI members reconcile exactly to their own engravings. Gavotte I's opening bass is C3 in the BGA and all four independently transcribed sounding witnesses, while #2215 gives C2. |
| Gigue | Tier 1 | BGA p. 86. 74 written measure records including two pickups, 218 written attacks with exact multiplicity, 148 performed visits and 436 performed attacks. Each reprise has its own eighth-note pickup and shortened closing bar. |

**Allemande.** On BGA p. 84, system 3, the m. 10 final F2 is an ordinary sixteenth under the closing slur. Track 1 shortens it by 22 ticks. The E♭4 appoggiatura in m. 11 occupies `[16202,16223)` and the D4 principal starts at 16224. Between the F2 and the appoggiatura, m. 11 begins with a chord and its upper line continues to an F3 at tick 16128. A diagnostic LilyPond 2.26.0 render of the same #2215 notation preserves the F2 through 15456 and keeps the same grace onset and release. This localizes the shortened release to the old native MIDI, separately from the written pickup difference. The diagnostic MIDI supplies no reference data for the corpus. [BGA, Allemande p. 84](https://s9.imslp.org/files/imglnks/usimg/0/0d/IMSLP01302-BWV1011.pdf#page=4)

**Courante.** The positive C4 grace intervals at mm. 4 and 11 are `[7828,7871)` and `[23956,23999)`. Each starts where its preceding F3 or D4 releases, 44 ticks before the written principal onset, and ends one tick before the next onset. At m. 12, #2219 retains two independent note lengths on its distinct fingered noteheads. The #2215 sounding score resolves the pitch spelling to two G3 voices but the unchanged original MIDI loses the shorter voice. These are separate grace and multiplicity findings. [BGA, Courante pp. 84–85](https://s9.imslp.org/files/imglnks/usimg/0/0d/IMSLP01302-BWV1011.pdf#page=4)

**Gavotte I & II.** In the BGA p. 85 opening pickup, the fingered chord is C3–E♭3–A♭3, as in #2219. The four-manuscript comparison presents the corresponding sounding chord as C3–E♭3–G3 in all four sources. The #2215 C2 falls an octave below the BGA bass on the unretuned strings. The second Gavotte opens with six triplet eighths across its half-bar pickup. BGA prints two independent reprises for each dance, each with a half-bar pickup and a half-bar close. Each reprise uses a single ending on both passes. The BGA places a fermata at the end of Gavotte I and a da capo instruction after the two closing quarters of Gavotte II at m. 22. The diagnostic conversion takes both reprises in each dance, then plays Gavotte I once straight through. It places the printed close before the extra silent half-bar skip in Mutopia's LilyPond. The candidate verifies 38 written records and 306 exact intervals in I, and 24 records and 240 exact intervals in II, including 78 triplet groups. That traversal produces 162 visits and 1,398 attacks. The localized octave discrepancy keeps the combined movement pending. [BGA, Gavottes pp. 85–86](https://s9.imslp.org/files/imglnks/usimg/0/0d/IMSLP01302-BWV1011.pdf#page=5) · [Four-manuscript sounding comparison, p. 64](https://s9.imslp.org/files/imglnks/usimg/1/10/IMSLP705985-PMLP4291-Bach_Cello_Suites_Manuscript_Comparison.pdf#page=64)

| Mutopia candidate archive member | SHA-256 |
| --- | --- |
| `bwv1011_transposed-4.mid` (Gavotte I) | `41d9e7b7a34f25abf3726355fc4fc8819c8cfa55233e0a8d909ad0f3c82ba01d` |
| `bwv1011_transposed-5.mid` (Gavotte II) | `e047b4a24c4b49b4ae771b1819f6db573b43026d4e909951adcd0bc513f57545` |

## Reproduce the versioned score

Mutopia identifies the adopted Werner Icking edition, entered and maintained by Sébastien Manen, as Public Domain. The reference ZIP SHA-256 is `442da91a01996a68089af91d437317840992a5d79165ab496e33a7526bf1232f`. The archived LilyPond cello wrapper `bwv1011_transposed-lys/bwv1011_transposed.ly` has SHA-256 `280a378cef6476abc652ed3123c8aefa794d1cc9c6c17b4913a24092a3cc03da`. Each reference MIDI is an unmodified member of the original archive. [Original LilyPond archive](https://www.mutopiaproject.org/ftp/BachJS/BWV1011/bwv1011_transposed/bwv1011_transposed-lys.zip) · [License terms](https://www.mutopiaproject.org/legal.html)

For Prelude, LilyPond 2.26.0 resolves relative octaves, inherited durations and simultaneous branches. The Python recipe rebuilds from the archived event snapshot and verifies that snapshot against the original notation when called with `--lilypond`. It preserves distinct written branches, durations, ties, slurs, trill marks, and the source tempos and barlines.

```sh
python3 corpus/bwv1011/convert-lilypond.py prelude /tmp/bwv1011-prelude.mxl \
  --lilypond /path/to/lilypond-2.26.0/bin/lilypond \
  --reference-midi /tmp/bwv1011-prelude.mid
cmp corpus/bwv1011/prelude.mxl /tmp/bwv1011-prelude.mxl
cmp corpus/bwv1011/prelude.reference.mid /tmp/bwv1011-prelude.mid
```

The existing Sarabande and Gigue recipe converts both reprises in one relative-pitch context and restores the two checked repeat marks. For Gigue, temporary rests and skips align pickups and closing bars. The recipe removes that padding and restores two `prallprall` marks at checked positions. Playback expands both written repeats.

```sh
python3 -m pip install python-ly==0.9.10
python3 corpus/bwv1011/convert-sounding.py sarabande /tmp/bwv1011-sarabande.mxl
python3 corpus/bwv1011/convert-sounding.py gigue /tmp/bwv1011-gigue.mxl
cmp corpus/bwv1011/sarabande.mxl /tmp/bwv1011-sarabande.mxl
cmp corpus/bwv1011/gigue.mxl /tmp/bwv1011-gigue.mxl
```
