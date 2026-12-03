# Wave 1 Batch 4b · BWV 1009–1010 Mutopia recovery

Five additional movements meet Tier 1. All six movements of BWV 1009 are now playable. BWV 1010 has two playable movements and four pending checks. The new movement comparisons use written order, and the playback validation measures the expanded score. [BWV 1009 manifest](../corpus/bwv1009/sources.json) · [BWV 1010 manifest](../corpus/bwv1010/sources.json)

## BWV 1009 remaining movements

All four additional movements use the public-domain Mutopia #890 cello setting by Stelios Samelis from the Bach-Gesellschaft print. The unchanged original LilyPond archive and the four unchanged MIDI members are kept with the deterministic conversion. The two existing CC0 movements stay on PDMX #5855070. [Mutopia #890](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=890) · [BGA pp. 68–73](https://s9.imslp.org/files/imglnks/usimg/5/5a/IMSLP01300-BWV1009.pdf)

| Movement | Written / performed measures | Written MIDI attacks | Performed notes | BGA spot check |
| --- | ---: | ---: | ---: | --- |
| Prelude | 88 / 88 | 1007 | 1007 | Opening C4 descending scale, tied low C2 and closing C-major chord followed by rests, pp. 68–69. |
| Allemande | 26 / 52 | 486 | 972 | G3–A3–B3 and D4–E4–F♯4 pickups, two reprises, printed 4/4 m. 7, closing C-major chord, p. 70. |
| Bourrée I & II | 56 / 142 | 349 | 889 | C-major I and G-minor II, low C2–G2 in I m. 4, both sets of repeats and return to I, p. 72. |
| Gigue | 110 / 220 | 523 | 1046 | 3/8, G3 and D4–C4 pickups, repeats and terminal C-major chord, p. 73. The BGA terminal fermata is absent in the selected Mutopia LilyPond. |

All four written-mode comparisons use the original Mutopia 384 PPQ MIDI as-is and match pitch, tick and multiplicity exactly. The reference plays each written section once. For Bourrée, playback repeats both reprises of each dance and then returns through Bourrée I once. The converter preserves the literal editorial flat above A3 in Bourrée II m. 4 as an accidental mark, while the written pitch and MIDI stay A3. The remaining exact anchored transformations are checked in the converter, including temporary pickup padding, removal of only proven empty bars and recovery of the printed 4/4 bar split by the converter.

Reproduce from the local archive using Python 3 with python-ly 0.9.10 only when preparing the MusicXML. Normal CI and source-archive rebuilds use Node.js and the locked output.

    for movement in prelude allemande bourree gigue
    do
      python3 corpus/bwv1009/convert-mutopia.py "$movement" "/tmp/bwv1009-$movement.mxl"
      cmp "corpus/bwv1009/$movement.mxl" "/tmp/bwv1009-$movement.mxl"
    done

## BWV 1010 Allemande

The cello setting of Andreas Scherer's 1916 Schirmer-based Mutopia #518 has a separate, unmodified reference `bwv1010-1.mid`. The conversion checks the public-domain LilyPond archive and uses python-ly 0.9.10. It splits one adjacent pair of note tokens that python-ly reads as a single token, preserves both pickups, and restores the original 2/2 bar boundaries after the second polyphonic passage without moving sounding events on the written timeline. The source wrapper establishes the cello octave and quarter-note tempo 90. [Mutopia #518](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=518)

The 42 measure records include the two one-eighth pickups and their shortened closings. The direct comparison gives 531 written attacks, zero differences in pitch, position or multiplicity, and zero unreviewed source features. Both reprises run twice in playback for 1,062 attacks. Dörffel/BGA p. 76 confirms the B-flat3 opening, the G2–B-flat3–E-flat3–D3 figure ending printed m. 4, the F3 pickup entering the second reprise, and the closing E-flat chord. The Schirmer-based edition uses a cut-time sign and the BGA print uses common time. [BGA print](https://s9.imslp.org/files/imglnks/usimg/d/db/IMSLP01301-BWV1010.pdf)

```sh
python3 corpus/bwv1010/convert-allemande.py /tmp/bwv1010-allemande.mxl
cmp corpus/bwv1010/allemande.mxl /tmp/bwv1010-allemande.mxl
```

| Remaining movement | Conversion finding |
| --- | --- |
| Prelude | Removing the redundant staff wrapper yields 91 timed bars. The converter leaves a tie unclosed in m. 59 and changes the offsets and lengths around mm. 60–61. The resulting projection still has 255 score-only and 255 MIDI-only attacks. |
| Courante | The normalised repeat wrapper gets past the opening. Emitted m. 21 still has a cursor underflow of 24 ticks in a polyphonic passage. The acciaccature and triplets also need exact alignment. |
| Sarabande | Restoring the reprise boundaries leaves a cursor underflow of two ticks at the first three-voice passage in emitted m. 2. |
| Bourrée I & II | Mutopia publishes separate MIDI files. A joined score requires the da capo and both repeat sections to be verified together. The direct conversion places the first forward-repeat mark incorrectly for both dances. |
