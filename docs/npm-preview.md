# js-bach 0.9.2 npm preview

The `@mokele-mbembe/js-bach` 0.9.2 npm preview catalogues **130 works** in **16 collections**, with playback for **120 works**. Of **378 listed movements**, **300 are playable** and all 300 meet **Tier 1** verification. The remaining **78 movements** are pending verification. Version 0.9.2 (**Christmas with Bach**) adds all ten Christmas *Orgelbüchlein* chorale preludes (BWV 603–612) at Tier 1 on unified three-staff organ scores with two manuals and pedal, alongside BWV 639. Compact scores use the frozen Schema v1. [Schema v1 specification](https://github.com/mokele-mbembe/js-bach/blob/main/docs/compact-score-ir.md)

The offline player requires Node.js 22 or later and a browser with Web Audio. Install the npm preview and run the player from the same directory.

```sh
npm install @mokele-mbembe/js-bach@preview
npm exec --offline -- js-bach
```

Open the loopback address printed in the terminal. Choose a work and a movement, then click **Play**. **Pause** holds your place while you adjust instruments, ornaments or the loop. **Resume** plays from the current position. **Stop** rewinds. Changing the movement or solo stops playback. The default address is `http://127.0.0.1:4173/`. Set `PORT` to use another port.

Append one of these queries to the player address to jump to a playable movement.

| Collection | Works | Playable / listed movements | Offline entry | Source audits |
| --- | ---: | ---: | --- | --- |
| The Well-Tempered Clavier, Book I · BWV 846–869 | 24 | 48 / 48 | `?work=bwv846&movement=prelude` | — |
| The Well-Tempered Clavier, Book II · BWV 870–893 | 24 | 48 / 48 | `?work=bwv870&movement=prelude` | — |
| Two-Part Inventions · BWV 772–786 | 15 | 14 / 15 | `?work=bwv772&movement=invention` | [772–786](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv772-786-sources.md) |
| Three-Part Sinfonias · BWV 787–801 | 15 | 10 / 15 | `?work=bwv787&movement=sinfonia` | [787–801](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv787-801-sources.md) |
| Keyboard Partitas · BWV 825–830 | 6 | 40 / 40 | `?work=bwv825` opens Praeludium | [825](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv825-sources.md) · [826](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv826-sources.md) · [827](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv827-sources.md) · [828](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv828-sources.md) · [829](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv829-sources.md) · [830](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv830-sources.md) |
| Six Little Preludes · BWV 933–938 | 6 | 6 / 6 | `?work=bwv937&movement=prelude` | [933–938](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv933-938-sources.md) |
| Goldberg Variations · BWV 988 | 1 | 27 / 32 | `?work=bwv988` opens Aria | [988](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv988-sources.md) |
| Sonatas and Partitas for Solo Violin · BWV 1001–1006 | 6 | 21 / 31 | `?work=bwv1001&movement=adagio` | [1001–1003](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1001-1003-sources.md) · [1004–1006](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1004-1006-sources.md) |
| Cello Suites · BWV 1007–1012 | 6 | 30 / 36 | `?work=bwv1012` opens Prelude | [1007](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1007-sources.md) · [1008–1010](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1008-1010-sources.md) · [1011](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1011-sources.md) · [1012](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1012-sources.md) |
| Violin Concertos · BWV 1041–1043 | 3 | 7 / 9 | `?work=bwv1041&movement=allegro` | [1041–1042](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1041-1042-sources.md) · [1043](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1043-sources.md) |
| Brandenburg Concertos · BWV 1046–1051 | 6 | 10 / 19 | `?work=bwv1046&movement=menuetto` | [1046–1048](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1046-1048-sources.md) · [1049–1051](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1049-1051-sources.md) |
| Orchestral Suites · BWV 1066–1069 | 4 | 3 / 24 | `?work=bwv1066&movement=ouverture` | [1066–1067](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1066-1067-sources.md) · [1068–1069](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1068-1069-sources.md) |
| Masses · BWV 232 excerpts | 1 | 6 / 6 (Tier 1) | `?work=bwv232&movement=credo-in-unum-deum` | [232](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv232-sources.md) · [Full sequence](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv232-sequence.md) |
| Orgelbüchlein · BWV 603–612, 639 | 11 | 11 / 11 | `?work=bwv608&movement=chorale` | [603–612](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv603-612-sources.md) · [639](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv639-sources.md) |
| The Musical Offering · BWV 1079 | 1 | 2 / 16 | `?work=bwv1079&movement=ricercar-a-6` | [1079](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1079-sources.md) |
| The Art of Fugue · BWV 1080 | 1 | 17 / 22 | `?work=bwv1080&movement=contrapunctus-1` | [1080](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1080-sources.md) |
| **Total (16 collections)** | **130** | **300 / 378** | | |

**BWV 825, Partita No. 1 in B-flat major**, opens on Praeludium. Use `?work=bwv825&movement=menuet` to hear Menuet I and II as a single movement. Both dances play their repeats, then Menuet I returns once with the second endings. [BWV 825 source audit](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv825-sources.md)

**BWV 826, Partita No. 2 in C minor**, opens on Sinfonia. Its 91 measures play once. In **Allemande** each repeat returns to its own pickup. The 112 bars of **Rondeau** include the written returns of the refrain. [BWV 826 source audit](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv826-sources.md)

**BWV 827, Partita No. 3 in A minor**, opens on Fantaisie. Choose `?work=bwv827&movement=burlesca` for the two alternate endings of the first section. **Scherzo** follows as a separate movement. [BWV 827 source audit](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv827-sources.md)

**BWV 828, Partita No. 4 in D major**, opens on Ouverture. The first ending returns to the opening, and the second leads into 9/8 at m. 19. Choose `?work=bwv828&movement=gigue` to hear both halves of the Gigue, including mm. 49–96 restored from the 1731 print. [BWV 828 source audit](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv828-sources.md)

**BWV 829, Partita No. 5 in G major**, opens on Preambule. Use `?work=bwv829&movement=tempo-di-minuetto` to hear both voices enter on D4. Solo **Upper** or **Lower** to follow each line as it crosses between staves. [BWV 829 source audit](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv829-sources.md)

**BWV 830, Partita No. 6 in E minor**, opens on Toccata in cut time. Listen for the septuplets in m. 3. Choose `?work=bwv830&movement=gigue` to hear the two repeated sections in 2/1. [BWV 830 source audit](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv830-sources.md)

**BWV 1048, Brandenburg Concerto No. 3**, opens on the first Allegro. Use `?work=bwv1048&movement=adagio` for the two-chord Adagio or `?work=bwv1048&movement=allegro-finale` for the finale. Each outer movement has eleven mixer channels. Solo **Violone** and **Harpsichord** to hear the bass line an octave apart. The Adagio retains its ten channels. [Source audit](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1046-1048-sources.md#bwv-1048--brandenburg-concerto-no-3-in-g-major)

**BWV 1049, Brandenburg Concerto No. 4**, opens on Andante. Use `?work=bwv1049&movement=presto` for the finale. Both movements have nine independent mixer channels. The opening Allegro awaits verification. [Source audit](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1049-1051-sources.md)

Cello Suite coverage in BWV order is 6/6, 5/6, 6/6, 5/6, 6/6, and 2/6. Work-only links open Allemande for BWV 1010 and Prelude for BWV 1011 and 1012. The sixth suite also includes Courante. Work-only links open Grave for BWV 1003 and Largo for BWV 1005. [Suite 6 source audit](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1012-sources.md)

**BWV 1011, Cello Suite No. 5 in C minor**, plays at sounding pitch with the top string tuned down from A to G. Open `?work=bwv1011&movement=gavotte` to hear both Gavottes with repeats, then Gavotte I once more without repeats. [Suite 5 source audit](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1011-sources.md)

The `@mokele-mbembe/js-bach/works/bwv988/all` export contains the opening Aria, 25 verified variations and the Aria da capo in catalogue order. Open `?work=bwv988&movement=aria-da-capo` for the return with its own tempo map and Fine. A work-only link for BWV 1004 opens Corrente. Use `?work=bwv1046&movement=menuetto` for all seven sections of the dance movement.

The player searches titles, BWV numbers, aliases and keys. The four dropdowns offer 16 collections, 12 genres, 45 instrumentation choices and five playback and verification status options. The Tier 2 option has no matches in this release. Timeline seeking, A–B loops, historical temperaments, concert pitch, speed and transposition are available for each playable movement. For custom concert pitch, choose **Custom…** and enter an A4 frequency from 380 to 500 Hz. Large mixers group channels and provide a **Reset mixer** button.

BWV 1007 includes all six movements of the cello suite. Append `?work=bwv1007&movement=gigue` to the local player URL to open Gigue directly. [BWV 1007 source audit](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1007-sources.md)

BWV 1043 includes Vivace, Largo ma non tanto and Allegro. Import `@mokele-mbembe/js-bach/works/bwv1043/vivace` to use Vivace in a browser app. Each part has its own mute, solo and pan controls. `getVoices()`, `getPerformance()` and `onNote` include `partId`. [BWV 1043 source audit](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv1043-sources.md)

**BWV 232, Mass in B minor**, includes six Tier 1 choruses. All six use the CC0 score layer. Open `?work=bwv232` for *Kyrie eleison II*. The 13-part score preserves 603 lyric nodes and 284 figured-bass nodes. Enable ornaments to hear oboe d’amore 2 and violin 2 trill together in m. 12. Import a chorus by its movement ID, for example `@mokele-mbembe/js-bach/works/bwv232/credo-in-unum-deum` or `@mokele-mbembe/js-bach/works/bwv232/kyrie-eleison-ii`.

| Section | Player link | Listening cue |
| --- | --- | --- |
| 03 · Kyrie eleison II | `?work=bwv232&movement=kyrie-eleison-ii` | The bassoon and vocal bass fall silent in mm. 15–24. |
| 06 · Gratias agimus tibi | `?work=bwv232&movement=gratias-agimus-tibi` | Bassoon, bass and continuo enter together. Trumpet I joins in m. 15. |
| 10 · Credo in unum Deum | `?work=bwv232&movement=credo-in-unum-deum` | The tenor leads, followed by the bass, alto and two sopranos. |
| 13 · Et incarnatus est | `?work=bwv232&movement=et-incarnatus-est` | The two violins play F♯5 together at the start of m. 31. |
| 14 · Crucifixus | `?work=bwv232&movement=crucifixus` | Listen for C5 in the first traverso in m. 21. |
| 17 · Confiteor – Et expecto | `?work=bwv232&movement=confiteor-et-expecto` | The Adagio in m. 121 leads into Vivace e Allegro in m. 147 without a track change. |

[Source audit](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv232-sources.md) · [Listening order for all four parts](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv232-sequence.md)

**BWV 603–612 and BWV 639 (*Orgelbüchlein*)** are eleven Tier 1 organ chorale preludes on three staves (two manuals and pedal). Open `?work=bwv608&movement=chorale` (*In dulci jubilo*), `?work=bwv603&movement=chorale` (*Puer natus in Bethlehem*), `?work=bwv610&movement=chorale` (*Jesu, meine Freude*) or `?work=bwv639&movement=chorale` (*Ich ruf zu dir, Herr Jesu Christ*) offline, or import `@mokele-mbembe/js-bach/works/bwv608/chorale`. `getVoices()` identifies the manual and pedal channels by `partId`, `staff`, `scoreVoice` and `role`. `getPerformance()` and `onNote` retain the staff number alongside the part and voice IDs. [BWV 603–612 source audit](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv603-612-sources.md) · [BWV 639 source audit](https://github.com/mokele-mbembe/js-bach/blob/main/docs/bwv639-sources.md)

## Use the browser API

In an ESM app, import the player from the root and the desired movement from its own path. Both include TypeScript declarations.

```js
import { play, stop, signature } from "@mokele-mbembe/js-bach";
import prelude from "@mokele-mbembe/js-bach/works/bwv846/prelude";

document.querySelector("#bach-play").onclick = () => play(prelude);
document.querySelector("#bach-stop").onclick = stop;
document.querySelector("#bach-motif").onclick = () => signature();
```

Call `play` and `signature` from a user gesture so Web Audio can start. `signature()` plays B♭4–A4–C5–B♮4 with the triangle oscillator. `play` resolves to a handle with `position()` in seconds and `stop()` for that playback. The shared `stop()` also cancels a pending start. Canceled and superseded starts reject with `AbortError`.

### Upgrading from 0.3.0

The root `play`, `getVoices`, and `getPerformance` now accept a compact asset. To keep existing string calls, change the imports to `@mokele-mbembe/js-bach/library`. The root and library share playback, including when one starts a movement and the other calls `signature()` or `stop()`.

```js
import { play, stop } from "@mokele-mbembe/js-bach/library";

document.querySelector("#bach-play").onclick = () => play("bwv846", { movement: "fugue", voice: "Alto" });
document.querySelector("#bach-stop").onclick = stop;
```

The examples below use the string API. Use explicit movement imports when your app only needs a few scores. [Compact package guide](https://github.com/mokele-mbembe/js-bach/blob/main/docs/compact-package.md)

### Programmable voices

Both read-only queries work without Web Audio and load only the requested movement. `getVoices` returns the IDs and names of mixer channels, including audited fugue voices in BWV 846–849 and BWV 855, multipart channels and organ staff roles. A solo can use either the ID or the display name, such as `"alto"` or `"Alto"`. `getPerformance` returns `durationSeconds` and note events with `startSeconds`, `endSeconds`, `midiPitch`, `voiceId`, and `scoreVoice`. Times are seconds from the beginning of the full movement, including written repeats and tied durations. `scoreVoice` is the source label at the attack and can appear under different `voiceId` values in different measures. Movements without named or automatic channels return an empty voice list and `null` for each note’s `voiceId`.

```js
import { getVoices, getPerformance, play } from "@mokele-mbembe/js-bach/library";

const fugue = { movement: "fugue" };
const voices = await getVoices("bwv846", fugue);
const { notes, durationSeconds } = await getPerformance("bwv846", fugue);
const alto = voices.find(({ id }) => id === "alto");
let scheduled = [];

let playback;
document.querySelector("#bach-play").addEventListener("click", async () => {
  scheduled = [];
  playback = await play("bwv846", {
    ...fugue,
    muted: ["Alto"],
    onNote(note) {
      scheduled.push(note);
      // On the same audio clock, a synth can use note.audioStartTime and note.audioEndTime.
    },
  });
});
document.querySelector("#mute-alto").addEventListener("change", (event) => {
  if (alto) playback?.setVoiceMuted(alto.id, event.currentTarget.checked);
});
```

Draw a piano roll from `notes` and `durationSeconds`. To highlight scheduled notes when they sound, compare `playback.position()` with their `startSeconds` and `endSeconds`. Whole-movement playback uses the `getPerformance()` timeline. Solo playback rebases the selected voice to its first entrance.

`onNote` receives a `ScheduledNote` when Web Audio schedules the oscillator, up to 150 ms ahead. `audioStartTime` and `audioEndTime` are seconds on the player's `AudioContext` clock. Use those times directly with the same audio clock, or translate them before passing them to a synth on a different clock. The callback starts after `play()` returns its handle. Calling `stop()` in the callback stops further callbacks immediately.

Scheduling continues while a callback promise is pending. A synchronous throw or a rejected callback promise stops the playback that invoked the callback and surfaces as an uncaught browser error. A rejection from an earlier playback leaves its replacement playing.

`muted` starts the listed voice buses at zero gain. Muted voices still schedule oscillators and emit `onNote`, so restoring a sustained voice keeps its original timing. `voice`, `muted`, and `setVoiceMuted` accept either the voice ID or its display name. During a solo, the initial and live mute settings apply to the selected voice. Other labels raise `RangeError`.

### Seek and stereo pan

The `0.1.4` preview introduced `startSeconds`, `pan`, and `setVoicePan`. From a click handler, start anywhere on the movement timeline and set initial pan by voice ID or display name.

```js
const playback = await play("bwv846", {
  movement: "fugue",
  startSeconds: 20,
  pan: { Alto: -0.6, bass: 0.6 },
  muted: ["Tenor"],
});
playback.setVoicePan("Alto", 0);
```

Pan ranges from `-1` (left) to `1` (right) with `0` at center. Unspecified voices start centered. During a solo, both controls accept the selected voice only. Unknown voices and out-of-range or non-finite pan values raise `RangeError`. In browsers without stereo panners, the voice buses keep their centered routing and mute controls.

`startSeconds` ranges from zero to `getPerformance().durationSeconds`, inclusive. At the endpoint playback completes without scheduling notes. Passing a start time uses full movement coordinates even for a solo. Omitting it starts a solo at its first entrance with the existing rebased timeline. When seeking into a sustained note, the player starts a new oscillator at the seek point for the remaining duration. `position()` and the callback's `startSeconds` and `endSeconds` use the movement timeline. The callback keeps the note's original musical times, while `audioStartTime` reflects the new oscillator onset.

### Tempo and transposition

Since `0.1.4`, `tempoRate` accepts values from `0.5` through `2`, and `transpose` accepts integer values from `-12` through `12` semitones. The defaults are `1` and `0`. Invalid values raise `RangeError`.

```js
const playback = await play("bwv848", {
  movement: "fugue",
  startSeconds: 127.55,
  tempoRate: 1.5,
  transpose: 2,
});
```

`startSeconds`, `position()`, and the callback's `startSeconds` and `endSeconds` are measured at the original tempo. At `tempoRate: 2`, two seconds of that timeline pass in one audio second. The 150 ms scheduling window and `audioStartTime` and `audioEndTime` use the Web Audio clock. `onNote.midiPitch` gives the sounding pitch after transposition, while `getPerformance()` still returns the original pitches and timings.

In the demo, changing speed or pitch during play resumes from the current position with the same mute and pan settings. The piano roll shows the sounding pitches on the original time scale.

### Practice with the piano roll

In any playable movement, move the timeline playhead to the start of a passage and choose **Set A**, then move it to a later position and choose **Set B**. Turn on **Loop A–B**. Both markers use the full movement's seconds at the original tempo. In annotated fugues, you can also choose a listed subject or answer to jump to its exact entrance.

Each pass ends at B and restarts at A with the current tempo, transpose, mute and pan. Notes already sounding at A resume for their remaining time. Each restart uses the player's short audio scheduling lead. Seeking outside the range turns looping off and keeps the markers. Changing movements clears both markers.

### Historical temperaments

The available `temperament` settings are `"12-tet"`, `"werckmeister-iii"`, `"kirnberger-iii"`, and `"vallotti"`. The `a4` option accepts any finite reference frequency from 380 through 500 Hz. The defaults are `"12-tet"` and `440`. A4 is MIDI note 69 in every preset. Invalid settings raise `RangeError`.

```js
await play("bwv848", {
  movement: "fugue",
  temperament: "vallotti",
  a4: 415,
  transpose: 2,
});
```

The player applies MusicXML instrument transposition first. The user’s `transpose` option then selects the destination MIDI key, and the temperament and A4 reference determine the oscillator frequency. The roll and `onNote.midiPitch` use the final key number. The demo offers 415 Hz and 440 Hz shortcuts and resumes playback from the current position when you change tuning.

Multipart assets expose one mixer channel per part via `getVoices()`. Use the returned part ID to solo, mute, or pan a channel. Performance events and `onNote` also report `partId`, alongside the original `scoreVoice`. Dense playback reserves a fixed gain margin computed from the full movement with the loudest legal pan factored in. Where available, Web Audio’s compressor adds a second guard and its fixed output delay. The scheduler keeps the same gain margin when you seek, mute, or change pan.

- **Werckmeister III** narrows the fifths C–G, G–D, D–A, and B–F♯ by one quarter of the Pythagorean comma. The remaining fifths are pure. [Werckmeister's 1691 table, reproduced in *Rosetta Revisited*](https://www.physinfo.org/annexes/rosetta.pdf#page=4)
- **Kirnberger III** uses the modern equal division of the syntonic comma across C–G, G–D, D–A, and A–E, giving a pure C–E. The F♯–C♯ fifth absorbs the schisma and the remaining fifths are pure. [Kirnberger's letter to Forkel](https://harpsichords.pbworks.com/f/K_III.html) · [Full transcription](https://harpsichords.pbworks.com/f/Kirn_1871.html)
- **Vallotti** follows the modern recipe for the six-fifth chain described in Book II, chapter IV of Vallotti's treatise. It narrows each fifth along F–C–G–D–A–E–B by one sixth of the Pythagorean comma and leaves the other six fifths pure. [Vallotti's treatise](https://it.scribd.com/document/693453148/Trattato-Della-Moderna-Musica) · [Scala's Vallotti recipe](https://www.huygens-fokker.org/scala/help.htm#:~:text=For%20example%20to%20get%20a%20Vallotti%20temperament)

### Ornament playback

Select **Ornaments → Play ornaments** to hear a score-based interpretation. Switch back to **Main notes only** for the default verification timeline. Changing modes keeps the playback position, loop points and mixer settings. The displayed count is the increase in scheduled notes for the active movement or solo.

```js
import { getPerformance, play } from "@mokele-mbembe/js-bach";
import aria from "@mokele-mbembe/js-bach/works/bwv988/aria";

const options = { ornaments: true };
const timeline = await getPerformance(aria, options);
document.querySelector("#bach-play").onclick = () =>
  play(aria, { ...options, instrument: "harpsichord" });
```

Use the same `ornaments` boolean for `getPerformance` and `play` to match `onNote` callbacks. With the string API, pass `{ movement: "aria", ornaments: true }` as the second argument to both methods. The player expands the notes locally when preparing the timeline. No MIDI download or schema change is needed.

The interpretation uses the following rules.

- Ordinary graces borrow time from a principal at the same position in the same part, staff and voice. Explicit grace groups keep their chord tones simultaneous and may point across a barline. The renderer uses the indicated borrow direction and percentage when present, limits the share to keep the principal audible and shortens slashed graces. Unattached graces stay silent.
- Trills, mordents, inverted mordents, turns and recognized prall signs use written neighbours, including key signatures, local accidentals and instrument transposition. A written grace sequence already supplies the notes of a slide. Unrecognized marks leave the principal unchanged.
- Timing is an interpretation. Schema v1 preserves the notation but omits custom MuseScore playback programs. Ornament attacks share the principal's channel and fit inside its duration. The final principal retains its tied release. Musical tempo changes, repeats and total movement length are shared by both modes. Verification and reference comparisons continue to use the default.

### Instruments

Version 0.9.0 adds `piano`, `organ`, `violin`, `cello` and `flute` to `triangle` and `harpsichord`. Piano decays after the attack, organ sustains, and the bowed strings brighten as the note begins. Flute emphasizes the fundamental. All are offline synthesized approximations. The global instrument applies to every channel set to **Use global**. In the channel mixer, choose a separate sound for any voice. The choice follows that voice into solo playback. **Reset mixer** clears instrument overrides, mute and pan settings.

For example, to hear the bass against a harpsichord in the BWV 846 fugue, use the library entry point.

```js
import { play } from "@mokele-mbembe/js-bach/library";

await play("bwv846", {
  movement: "fugue",
  instrument: "harpsichord",
  voiceInstruments: { Bass: "cello" },
});
```

Keys in `voiceInstruments` are channel IDs or unique display names from `getVoices`. A solo accepts only its own channel. Pass the mapping when starting playback.

The `0.1.5` preview introduced `instrument: "triangle" | "harpsichord"`. The triangle wave is the default. The harpsichord uses a synthesized harmonic waveform, a short attack, and a two-stage decay that damps at note release. Each note uses one Web Audio oscillator. [Web Audio PeriodicWave](https://www.w3.org/TR/webaudio/#PeriodicWave)

A Web Audio low-pass filter keeps the pluck bright at the attack and softens its overtones as it rings. Low notes ring longer than high notes. [Web Audio BiquadFilterNode](https://www.w3.org/TR/webaudio/#BiquadFilterNode)

```js
await play("bwv848", {
  movement: "fugue",
  instrument: "harpsichord",
  temperament: "vallotti",
  a4: 415,
});
```

The instrument uses the selected tuning and transposition with the same note timings and voice mixer. In the demo, switching instruments resumes from the current position. Seeking into a held note starts a new pluck for its remaining duration.

## Rebuild and licenses

The installed package's `CORRESPONDING-SOURCE.md` points to the archive on the immutable `v0.9.2` GitHub Release. The archive contains the TypeScript source, locked dependencies and build instructions, the MusicXML build inputs, reference MIDI, and upstream notation and conversion recipes for locally converted scores. Extract it and follow `REBUILD.md` to reproduce the npm package byte for byte. [js-bach-0.9.2-source.tar.gz](https://github.com/mokele-mbembe/js-bach/releases/download/v0.9.2/js-bach-0.9.2-source.tar.gz)

The player code is licensed under [GPL-3.0-only](LICENSE). The [score licenses and credits](SCORE-LICENSES.md) apply to the bundled score data and the original MusicXML and MIDI files.
