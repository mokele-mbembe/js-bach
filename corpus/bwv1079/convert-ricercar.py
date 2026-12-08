"""Build the six independent staves of Mutopia #702 from a locked LilyPond event list."""

import argparse
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZIP_STORED, ZipFile, ZipInfo


ROOT = Path(__file__).parent
MOVEMENT = "ricercar-a-6"
SOURCE = "ricercare6.ly"
SNAPSHOT = "ricercar-a-6.lilypond-events.txt"
BARS = 206
PPQ = 384
STAVES = (
    ("voiceSix", "Bass", "F", 4),
    ("voiceFive", "Tenor II", "C", 4),
    ("voiceFour", "Tenor I", "C", 4),
    ("voiceThree", "Alto", "C", 3),
    ("voiceTwo", "Soprano II", "C", 1),
    ("voiceOne", "Soprano I", "G", 2),
)

# LilyPond has already resolved relative octaves, explicit alterations and
# inherited durations when these nodes are read. Ignore only the closing
# engraving barline. All other unrecognized nodes stop the conversion.
EXTRACTOR = r'''
#(define (write-events music)
   (let* ((kind (ly:music-property music 'name))
          (moment (ly:music-length music))
          (duration (/ (ly:moment-main-numerator moment) (ly:moment-main-denominator moment)))
          (pitch (ly:music-property music 'pitch)))
     (case kind
       ((RelativeOctaveMusic)
        (write-events (ly:music-property music 'element)))
       ((SequentialMusic)
        (for-each write-events (ly:music-property music 'elements)))
       ((NoteEvent RestEvent MultiMeasureRestMusic)
        (let* ((marks (ly:music-property music 'articulations))
               (tied (any (lambda (a) (eq? (ly:music-property a 'name) 'TieEvent)) marks))
               (slurs (filter-map (lambda (a)
                         (and (eq? (ly:music-property a 'name) 'SlurEvent)
                              (ly:music-property a 'span-direction))) marks)))
          (format #t "~a ~a ~a ~a ~a ~a ~a~%"
                  kind duration
                  (if (eq? kind 'NoteEvent) (ly:pitch-notename pitch) "-")
                  (if (eq? kind 'NoteEvent) (ly:pitch-alteration pitch) "-")
                  (if (eq? kind 'NoteEvent) (ly:pitch-octave pitch) "-")
                  (if tied "tie" "-")
                  (if (null? slurs) "-" (car slurs)))))
       ((BarEvent) #t)
       (else (ly:error "Unexpected music event ~a" kind)))))
'''


@dataclass(frozen=True)
class SourceEvent:
    duration: Fraction
    pitch: tuple
    tie: bool
    slur: str


def compile_events(lilypond):
    version = subprocess.check_output([lilypond, "--version"], text=True).splitlines()[0]
    if not version.startswith("GNU LilyPond 2.26.0 "):
        raise ValueError(f"Expected LilyPond 2.26.0, got {version}")
    updated = subprocess.run([lilypond.with_name("convert-ly"), ROOT / SOURCE],
                             check=True, capture_output=True, text=True)
    definitions = re.split(r"(?m)^\\score", updated.stdout, maxsplit=1)[0]
    calls = [f'#(begin (format #t "PART {variable}~%") (write-events {variable}))' for variable, *_ in STAVES]
    with TemporaryDirectory() as directory:
        temporary = Path(directory)
        program = temporary / "extract.ly"
        program.write_text(definitions + EXTRACTOR + "\n".join(calls) + "\n", encoding="utf-8")
        return subprocess.run([lilypond, "-dno-print-pages", "-o", temporary, program],
                              check=True, capture_output=True).stdout


def read_events(snapshot):
    parts = {}
    for line in snapshot.decode("utf-8").splitlines():
        fields = line.split()
        if len(fields) == 2 and fields[0] == "PART":
            name = fields[1]
            if name in parts:
                raise ValueError(f"Duplicate staff {name}")
            parts[name] = []
            continue
        kind, duration, step, alteration, octave, tie, slur = fields
        if kind == "NoteEvent":
            chromatic = Fraction(alteration) * 2
            if chromatic.denominator != 1:
                raise ValueError(f"Fractional alteration {alteration}")
            pitch = ("CDEFGAB"[int(step)], int(chromatic), int(octave) + 4)
        elif kind in {"RestEvent", "MultiMeasureRestMusic"}:
            pitch = ()
        else:
            raise ValueError(f"Unexpected source kind {kind}")
        parts[name].append(SourceEvent(Fraction(duration), pitch, tie == "tie", slur))
    if list(parts) != [name for name, *_ in STAVES]:
        raise ValueError(f"Unexpected staff order {list(parts)}")
    return parts


def sub(parent, tag, value=None, **attrib):
    item = ET.SubElement(parent, tag, attrib)
    if value is not None:
        item.text = str(value)
    return item


def emit_note(measure, event, length, tie_in, tie_out, begins, ends):
    note = sub(measure, "note")
    if event.pitch:
        step, alteration, octave = event.pitch
        pitch = sub(note, "pitch")
        sub(pitch, "step", step)
        if alteration:
            sub(pitch, "alter", alteration)
        sub(pitch, "octave", octave)
    else:
        sub(note, "rest")

    ticks = length * 4 * PPQ
    if ticks.denominator != 1 or ticks <= 0:
        raise ValueError(f"Off-grid duration {length}")
    sub(note, "duration", int(ticks))
    ties = [kind for kind, active in [("stop", tie_in), ("start", tie_out)] if active]
    for kind in ties:
        sub(note, "tie", type=kind)
    sub(note, "voice", 1)
    if event.pitch:
        slur = "start" if event.slur == "-1" and begins else "stop" if event.slur == "1" and ends else None
        if ties or slur:
            notations = sub(note, "notations")
            for kind in ties:
                sub(notations, "tied", type=kind)
            if slur:
                sub(notations, "slur", type=slur, number="1")


def build_score(parts):
    score = ET.Element("score-partwise", version="4.0")
    sub(score, "movement-title", "Ricercar a 6")
    identification = sub(score, "identification")
    sub(identification, "creator", "Johann Sebastian Bach", type="composer")
    sub(identification, "rights", "Public Domain")
    definitions = sub(score, "part-list")

    for index, (variable, name, sign, line) in enumerate(STAVES, 1):
        part_id = f"P{index}"
        sub(sub(definitions, "score-part", id=part_id), "part-name", name)
        part = sub(score, "part", id=part_id)
        bars = [sub(part, "measure", number=str(number)) for number in range(1, BARS + 1)]
        attributes = sub(bars[0], "attributes")
        sub(attributes, "divisions", PPQ)
        key = sub(attributes, "key")
        sub(key, "fifths", -3)
        sub(key, "mode", "minor")
        time = sub(attributes, "time")
        sub(time, "beats", 2)
        sub(time, "beat-type", 2)
        clef = sub(attributes, "clef")
        sub(clef, "sign", sign)
        sub(clef, "line", line)
        if index == 1:
            sub(sub(bars[0], "direction"), "sound", tempo="120")

        cursor = Fraction(0)
        continuation = None
        for event in parts[variable]:
            start = cursor
            end = cursor + event.duration
            if continuation is not None and event.pitch != continuation:
                raise ValueError(f"Unexpected tied pitch in {name}, m. {int(cursor) + 1}")
            while cursor < end:
                next_tick = min(int(cursor) + 1, end)
                tie_out = bool(event.pitch) and (next_tick < end or event.tie)
                emit_note(bars[int(cursor)], event, next_tick - cursor, continuation is not None,
                          tie_out, cursor == start, next_tick == end)
                continuation = event.pitch if tie_out else None
                cursor = next_tick
        if cursor != BARS or continuation is not None:
            raise ValueError(f"Unexpected final timing in {name}: {cursor}")
        sub(sub(bars[-1], "barline", location="right"), "bar-style", "light-heavy")
    return score


def write_mxl(output, score):
    container = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<container><rootfiles><rootfile full-path="score.xml" '
        'media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>\n'
    )
    contents = [("META-INF/container.xml", container), ("score.xml", ET.tostring(score, encoding="utf-8", xml_declaration=True))]
    with ZipFile(output, "w", compression=ZIP_STORED) as archive:
        for name, data in contents:
            info = ZipInfo(name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("movement", choices=[MOVEMENT])
    parser.add_argument("output", type=Path)
    parser.add_argument("--lilypond", type=Path, help="Also verify source events using LilyPond 2.26.0")
    args = parser.parse_args()
    snapshot = (ROOT / SNAPSHOT).read_bytes()
    if args.lilypond and compile_events(args.lilypond) != snapshot:
        raise ValueError("LilyPond output differs from the archived event list")
    write_mxl(args.output, build_score(read_events(snapshot)))


if __name__ == "__main__":
    main()
