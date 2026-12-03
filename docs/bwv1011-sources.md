# Cello Suite No. 5 in C minor · BWV 1011

The catalogue lists all six logical movements. Sarabande and Gigue meet Tier 1 in Mutopia's sounding-pitch cello edition. Four movements have pending conversion or navigation checks. The paired gavottes count as one movement. [Source and verification records](../corpus/bwv1011/sources.json)

## Scordatura and editions

The BGA print identifies the altered tuning and uses fingered notation. The highest string is lowered a whole tone from A to G, yielding C–G–D–G. The other strings retain their normal pitch. Mutopia publishes separate cello versions. #2219 gives the fingered notes, and #2215 gives the sounding pitches used here. Its LilyPond cello wrapper uses bass clef with no added pitch displacement. The sibling viola wrapper raises the octave and has a different clef. [BGA edition, pp. 81–86](https://s9.imslp.org/files/imglnks/usimg/0/0d/IMSLP01302-BWV1011.pdf) · [Mutopia #2215](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2215) · [Mutopia #2219](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=2219) · [Netherlands Bach Society](https://www.bachvereniging.nl/en/bwv/bwv-1011)

Independent spot checks use the BGA score for the written line and repeat boundaries. In the Prelude at m. 2 the fingered upper B-flat3 corresponds to sounding A-flat3. In the Sarabande, the first two notes of m. 2 are written D4 and B-flat3 in the BGA print and #2219, while #2215 gives sounding C4 and A-flat3. The next E3 and the five attacks in m. 1 retain their pitch. In the Gigue, the G3 pickup and the two reprise boundaries agree with the print. The source's two long ornament marks, at musical mm. 55–56, remain in the exported notation. The two extra eighth-note pickup records make those MusicXML mm. 57–58. The BGA print also has a final fermata beyond the marks present in the selected Mutopia source.

In the original MIDI archives, the two Mutopia versions share all written attack ticks for both admitted movements. For Sarabande, 71/108 attack pitches are unchanged, 32 are two semitones lower and five differ by one semitone. For Gigue, the counts are 137/218, 58 and 23. These comparisons show the limits of deriving a reliable sounding score by globally lowering pitches or comparing only high notes. The checked-in conversion uses the published sounding-pitch note spelling directly. [Sounding-pitch MIDI archive](https://www.mutopiaproject.org/ftp/BachJS/BWV1011/bwv1011_transposed/bwv1011_transposed-mids.zip) · [Fingered MIDI archive](https://www.mutopiaproject.org/ftp/BachJS/BWV1011/bwv1011/bwv1011-mids.zip)

The PDMX v9 Public Domain Mark pair #4549006 encodes the fingered B-flat3 in the Prelude, m. 2, in its written material and MIDI. Its Sarabande has 216 matching performed attacks in isolation, but its pitch projection follows the same fingered convention. PDMX CC0 #1109671 opens on B2 instead of C3 and its reference has an unmatched note-off at tick 366480, pitch 54. [PDMX v9](https://zenodo.org/records/15571083) · [#4549006](https://musescore.com/user/13057/scores/4549006) · [#1109671](https://musescore.com/user/13172/scores/1109671)

## Movement audit

| Movement | Result | Evidence |
| --- | --- | --- |
| Prelude | Pending | A direct python-ly conversion of #2215 yields 1,157 score-only and 1,157 MIDI-only attacks. The first discrepancy by reference position is D3 at MIDI tick 5184 (m. 4, 384 ticks per quarter). Polyphonic bar placement needs reconciliation. |
| Allemande | Pending | Direct conversion places the forward repeat on the right of its first measure and mixes the pickup with opening polyphonic notes. |
| Courante | Pending | Direct conversion places the forward repeat on the right of its first measure and mixes the pickup with the opening chord in 3/2. |
| Sarabande | Tier 1 | 20 written measures, 108 written attacks with exact multiplicity, 40 performed visits and 216 performed attacks. The reprise boundary falls between mm. 8 and 9. |
| Gavotte I & II | Pending | Mutopia has separate written MIDI references. A combined edition still needs a checked tuplet conversion and verification of the written return to Gavotte I at the end of Gavotte II, m. 22. |
| Gigue | Tier 1 | 74 written measure records including two pickups, 218 written attacks with exact multiplicity, 148 performed visits and 436 performed attacks. Each reprise has its own eighth-note pickup and shortened closing bar. |

## Reproduce the conversion

Mutopia identifies the Werner Icking edition entered and maintained by Sébastien Manen as Public Domain. Each unchanged reference MIDI is extracted from the official sounding-pitch archive. The archive SHA-256 is `442da91a01996a68089af91d437317840992a5d79165ab496e33a7526bf1232f`. The checked-in LilyPond ZIP, selected members, exact recipe and packaged MusicXML are locked in the source record. The archived cello wrapper `bwv1011_transposed-lys/bwv1011_transposed.ly` has SHA-256 `280a378cef6476abc652ed3123c8aefa794d1cc9c6c17b4913a24092a3cc03da`. [Official LilyPond archive](https://www.mutopiaproject.org/ftp/BachJS/BWV1011/bwv1011_transposed/bwv1011_transposed-lys.zip) · [License terms](https://www.mutopiaproject.org/legal.html)

The recipe converts both reprises in a single relative-pitch context and restores the two checked repeat marks. For Gigue, temporary rests and skips align pickup and closing bars before the converter runs. The recipe removes that padding and recovers two named `prallprall` marks at checked note positions. It preserves the score's note pitches and source tempo. The Mutopia MIDI plays each reprise once. Playback expands the written repeats. CI uses the checked-in MXL and the existing Node.js validation path.

```sh
python3 -m pip install python-ly==0.9.10
python3 corpus/bwv1011/convert-sounding.py sarabande /tmp/bwv1011-sarabande.mxl
python3 corpus/bwv1011/convert-sounding.py gigue /tmp/bwv1011-gigue.mxl
cmp corpus/bwv1011/sarabande.mxl /tmp/bwv1011-sarabande.mxl
cmp corpus/bwv1011/gigue.mxl /tmp/bwv1011-gigue.mxl
```
