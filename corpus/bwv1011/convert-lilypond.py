"""Rebuild the sounding-pitch Prelude from Mutopia #2215."""

import argparse
from bisect import bisect_right
from collections import defaultdict
from dataclasses import dataclass, field
from fractions import Fraction
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZIP_STORED, ZipFile, ZipInfo


ROOT = Path(__file__).parent
SOURCE = "mutopia-sounding-lys.zip"
MIDI_SOURCE = "mutopia-sounding-mids.zip"
SNAPSHOT = "prelude.lilypond-events.txt"
PPQ = 384
EVENT = re.compile(r"EVENT (\d+) (\S+) (\S+) (\S+) \(([^)]*)\) (.*)")
TRANSPARENT = {"RelativeOctaveMusic", "SequentialMusic", "ContextSpeccedMusic"}
UNTIMED = {"KeyChangeEvent", "PropertySet"}
NOTE_TYPES = ("whole", "half", "quarter", "eighth", "16th", "32nd", "64th")

EXTRACTOR = r'''
#(define (inspect-cello-event music depth)
   (let* ((kind (ly:music-property music 'name))
          (moment (ly:music-length music))
          (duration (/ (ly:moment-main-numerator moment) (ly:moment-main-denominator moment)))
          (pitch (ly:music-property music 'pitch))
          (written (ly:music-property music 'duration))
          (origin (ly:music-property music 'origin))
          (marks (ly:music-property music 'articulations)))
     (format #t "EVENT ~a ~a ~a ~a ~a ~a ~s~%"
             depth kind duration
             (if (ly:input-location? origin) (cadr (ly:input-file-line-char-column origin)) "-")
             (if (ly:pitch? pitch) (list (ly:pitch-notename pitch) (ly:pitch-alteration pitch) (ly:pitch-octave pitch)) '())
             (filter-map
               (lambda (property)
                 (let ((value (ly:music-property music property)))
                   (and (not (null? value)) (list property value))))
               '(numerator denominator fraction repeat-count bar-type articulation-type span-direction repeat-numbers))
             (cons
               (if (ly:duration? written) (list (ly:duration-log written) (ly:duration-dot-count written)) #f)
               (map (lambda (mark) (list
                   (ly:music-property mark 'name)
                   (ly:music-property mark 'articulation-type)
                   (ly:music-property mark 'span-direction))) marks)))
     (let ((child (ly:music-property music 'element)))
       (if (ly:music? child) (inspect-cello-event child (+ depth 1))))
     (for-each (lambda (child) (inspect-cello-event child (+ depth 1))) (ly:music-property music 'elements))))
'''


@dataclass
class Event:
    kind: str
    duration: Fraction
    line: str
    pitch: tuple
    marks: str
    children: list = field(default_factory=list)


@dataclass
class TimedEvent:
    onset: Fraction
    voice: tuple
    node: Event


def compile_events(lilypond):
    version = subprocess.check_output([lilypond, "--version"], text=True).splitlines()[0]
    if not version.startswith("GNU LilyPond 2.26.0 "):
        raise ValueError(f"Expected LilyPond 2.26.0, got {version}")
    with ZipFile(ROOT / SOURCE) as upstream:
        source = upstream.read("bwv1011_transposed-lys/bwv-1011-1_transposed.ly")

    with TemporaryDirectory() as directory:
        temporary = Path(directory)
        raw = temporary / "prelude.ly"
        raw.write_bytes(source)
        updated = subprocess.run([lilypond.with_name("convert-ly"), raw],
                                 check=True, capture_output=True, text=True)
        program = temporary / "extract.ly"
        program.write_text(updated.stdout + EXTRACTOR + "\n#(inspect-cello-event prelude 0)\n", encoding="utf-8")
        return subprocess.run([lilypond, "-dno-print-pages", "-o", temporary, program],
                              check=True, capture_output=True).stdout


def read_events(snapshot):
    root = None
    stack = []
    for row in snapshot.decode("utf-8").splitlines():
        parsed = EVENT.fullmatch(row)
        if not parsed:
            raise ValueError(f"Unexpected event row {row!r}")
        depth, kind, duration, line, pitch, marks = parsed.groups()
        depth = int(depth)
        event = Event(kind, Fraction(duration), line, tuple(Fraction(value) for value in pitch.split()), marks)
        if depth:
            stack[depth - 1].children.append(event)
        elif root is None:
            root = event
        else:
            raise ValueError("Unexpected second event root")
        stack[depth:] = [event]
    if root is None:
        raise ValueError("Empty event snapshot")
    return root


def timeline(event, start=Fraction(0), voice=(1,)):
    kind = event.kind
    if kind in {"NoteEvent", "RestEvent"}:
        yield kind, TimedEvent(start, voice, event)
    elif kind in TRANSPARENT:
        offset = start
        for child in event.children:
            yield from timeline(child, offset, voice)
            offset += child.duration
        if offset != start + event.duration:
            raise ValueError(f"Inconsistent duration in {kind} at line {event.line}")
    elif kind == "SimultaneousMusic":
        branches = [child for child in event.children if child.kind != "VoiceSeparator"]
        for index, branch in enumerate(branches, 1):
            yield from timeline(branch, start, voice if index == 1 else (*voice, index))
    elif kind in {"BarCheckEvent", "BarEvent", "ReferenceTimeSignatureMusic"}:
        yield kind, TimedEvent(start, voice, event)
    elif kind != "SkipEvent" and kind not in UNTIMED:
        raise ValueError(f"Unexpected LilyPond event {kind} at line {event.line}")


def ticks(duration):
    result = duration * 4 * PPQ
    if result.denominator != 1:
        raise ValueError(f"Off-grid duration {duration} at {PPQ} PPQ")
    return int(result)


def sub(parent, tag, value=None, **attributes):
    item = ET.SubElement(parent, tag, attributes)
    if value is not None:
        item.text = str(value)
    return item


def move_cursor(measure, cursor, target):
    if target != cursor:
        tag = "forward" if target > cursor else "backup"
        sub(sub(measure, tag), "duration", ticks(abs(target - cursor)))


def note_value(note, marks):
    value = re.search(r"\(\((-?\d+) (\d+)\)", marks)
    if not value:
        raise ValueError(f"No written note duration in {marks}")
    log, dots = map(int, value.groups())
    sub(note, "type", NOTE_TYPES[log])
    for _ in range(dots):
        sub(note, "dot")


def emit_note(measure, event, voice_ids, ties):
    pitch = event.node.pitch
    duration = event.node.duration
    marks = event.node.marks
    note = sub(measure, "note")
    if pitch:
        step, alteration, octave = pitch
        xml_pitch = sub(note, "pitch")
        sub(xml_pitch, "step", "CDEFGAB"[int(step)])
        chromatic = alteration * 2
        if chromatic.denominator != 1:
            raise ValueError(f"Off-grid pitch alteration at line {event.node.line}")
        if chromatic:
            sub(xml_pitch, "alter", int(chromatic))
        sub(xml_pitch, "octave", int(octave) + 4)
    else:
        sub(note, "rest")
    sub(note, "duration", ticks(duration))

    tie_key = (event.onset, event.voice, pitch)
    tie_types = []
    if tie_key in ties:
        ties.remove(tie_key)
        tie_types.append("stop")
    if "TieEvent" in marks:
        ties.add((event.onset + duration, event.voice, pitch))
        tie_types.append("start")
    for tie in tie_types:
        sub(note, "tie", type=tie)
    sub(note, "voice", voice_ids[event.voice])
    note_value(note, marks)

    slurs = re.findall(r"\(SlurEvent \(\) (-?1)\)", marks)
    if tie_types or slurs or "trill" in marks:
        notations = sub(note, "notations")
        for tie in tie_types:
            sub(notations, "tied", type=tie)
        for direction in slurs:
            sub(notations, "slur", type="start" if direction == "-1" else "stop", number=str(voice_ids[event.voice]))
        if "trill" in marks:
            sub(sub(notations, "ornaments"), "trill-mark")


def bar_grid(rows, length):
    boundaries = {Fraction(0), length}
    markers = defaultdict(set)
    for kind, row in rows:
        if kind in {"BarCheckEvent", "BarEvent", "ReferenceTimeSignatureMusic"}:
            boundaries.add(row.onset)
            markers[row.onset].add(kind)
    ordered = sorted(boundaries)
    expected_lengths = [Fraction(1)] * 26 + [Fraction(3, 8)] * 197
    if [right - left for left, right in zip(ordered, ordered[1:])] != expected_lengths:
        raise ValueError("Unexpected written Prelude bar grid")
    return ordered, markers


def attributes(measure, meter, *, initial=False):
    attrs = sub(measure, "attributes")
    if initial:
        sub(attrs, "divisions", PPQ)
        key = sub(attrs, "key")
        sub(key, "fifths", -3)
        sub(key, "mode", "minor")
    time = sub(attrs, "time")
    sub(time, "beats", meter[0])
    sub(time, "beat-type", meter[1])
    if initial:
        clef = sub(attrs, "clef")
        sub(clef, "sign", "F")
        sub(clef, "line", 4)


def build_score(snapshot):
    score = ET.Element("score-partwise", version="4.0")
    sub(score, "movement-title", "Prelude")
    identification = sub(score, "identification")
    sub(identification, "creator", "Johann Sebastian Bach", type="composer")
    sub(identification, "rights", "Public Domain")
    definitions = sub(score, "part-list")
    sub(sub(definitions, "score-part", id="P1"), "part-name", "Violoncello")
    part = sub(score, "part", id="P1")
    root = read_events(snapshot)
    rows = list(timeline(root))
    boundaries, markers = bar_grid(rows, root.duration)
    events = sorted((row for kind, row in rows if kind in {"NoteEvent", "RestEvent"}), key=lambda row: (row.onset, row.voice))
    voices = {voice: index for index, voice in enumerate(sorted({row.voice for row in events}), 1)}
    by_measure = defaultdict(list)
    for event in events:
        index = bisect_right(boundaries, event.onset) - 1
        if index >= len(boundaries) - 1 or event.onset + event.node.duration > boundaries[index + 1]:
            raise ValueError(f"Event crosses a barline at line {event.node.line}")
        by_measure[index].append(event)
    ties = set()
    for index, (start, end) in enumerate(zip(boundaries, boundaries[1:])):
        measure = sub(part, "measure", number=str(index + 1))
        if index == 0:
            attributes(measure, (4, 4), initial=True)
            sub(sub(measure, "direction"), "sound", tempo="120")
        elif index == 26:
            if "ReferenceTimeSignatureMusic" not in markers[start]:
                raise ValueError("Expected the source's 3/8 meter change")
            attributes(measure, (3, 8))
        cursor = start
        for event in by_measure[index]:
            move_cursor(measure, cursor, event.onset)
            cursor = event.onset + event.node.duration
            emit_note(measure, event, voices, ties)
        move_cursor(measure, cursor, end)
        if "BarEvent" in markers[end]:
            style = "light-heavy" if end == boundaries[-1] else "light-light"
            sub(sub(measure, "barline", location="right"), "bar-style", style)
    if ties:
        raise ValueError("Unclosed tie in Prelude")
    return score


def write_mxl(output, score):
    container = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<container><rootfiles><rootfile full-path="score.xml" '
        'media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>\n'
    )
    files = [("META-INF/container.xml", container), ("score.xml", ET.tostring(score, encoding="utf-8", xml_declaration=True))]
    with ZipFile(output, "w", compression=ZIP_STORED) as archive:
        for name, content in files:
            entry = ZipInfo(name)
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, content)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("movement", choices=["prelude"])
    parser.add_argument("output", type=Path)
    parser.add_argument("--lilypond", type=Path, help="Also verify source events with LilyPond 2.26.0")
    parser.add_argument("--reference-midi", type=Path, help="Extract the original MIDI from the pinned Mutopia archive")
    args = parser.parse_args()
    snapshot = (ROOT / SNAPSHOT).read_bytes()
    if args.lilypond and compile_events(args.lilypond.resolve()) != snapshot:
        raise ValueError("LilyPond events changed in Prelude")
    write_mxl(args.output, build_score(snapshot))
    if args.reference_midi:
        with ZipFile(ROOT / MIDI_SOURCE) as archive:
            args.reference_midi.write_bytes(archive.read("bwv1011_transposed.mid"))


if __name__ == "__main__":
    main()
