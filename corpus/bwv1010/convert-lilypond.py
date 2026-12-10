"""Rebuild the BWV 1010 cello movements transcribed by Andreas Scherer."""

import argparse
from bisect import bisect_right
from dataclasses import dataclass, field, replace
from fractions import Fraction
from hashlib import sha256
from itertools import groupby
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZipFile, ZipInfo


ROOT = Path(__file__).parent
LILY_ARCHIVE = "mutopia-lys.zip"
LILY_SHA256 = "a3352695090aa55e84037544c39a7dbef050771e16dbccbb2d40d136881a82cf"
MIDI_ARCHIVE = "mutopia-mids.zip"
MIDI_SHA256 = "fcdbf44cac6f4addb1afc795c7392a07503ebfe02f11895bd6d1686d34011c9c"
SNAPSHOT = "lilypond-events.txt"
PPQ = 384
WHOLE = 4 * PPQ

# Source definition, source variable, native MIDI, time signature, pickup
# in reference ticks, and wrapper tempo in quarter notes per minute.
SECTIONS = {
    "courante": ("courante", "courante", "bwv1010-2.mid", 3, 4, 192, 96),
    "bourree-1": ("bourree_i", "bourreeI", "bwv1010-4.mid", 2, 2, 384, 120),
    # Dörffel p. 79 uses cut time. The source's 4/4 has the same bar clock.
    "bourree-2": ("bourree_ii", "bourreeII", "bwv1010-5.mid", 2, 2, 384, 130),
}
MOVEMENTS = {
    "courante": ("Courante", ("courante",)),
    "bourree": ("Bourrée I & II", ("bourree-1", "bourree-2")),
}
ROW = re.compile(r"EVENT (\d+) (\S+) (\S+) \(([^)]*)\) \(([^)]*)\) (.*)")
CONTAINERS = {
    "RelativeOctaveMusic", "TransposedMusic", "SequentialMusic",
    "ContextSpeccedMusic",
}
PRINT_EVENTS = {
    "BeamEvent", "KeyChangeEvent", "OverrideProperty", "PartialSet",
    "PropertySet", "ReferenceTimeSignatureMusic", "RevertProperty",
    "SlurEvent", "TieEvent",
}
EXTRACTOR = r"""
#(define (inspect m lvl)
  (let* ((kind (ly:music-property m 'name))
         (moment (ly:music-length m))
         (duration (/ (ly:moment-main-numerator moment) (ly:moment-main-denominator moment)))
         (pitch (ly:music-property m 'pitch))
         (origin (ly:music-property m 'origin)))
    (format #t "EVENT ~a ~a ~a ~a ~a ~a~%" lvl kind duration
      (if (ly:pitch? pitch) (list (ly:pitch-notename pitch) (ly:pitch-alteration pitch) (ly:pitch-octave pitch)) '())
      (if (ly:input-location? origin) (list-tail (ly:input-file-line-char-column origin) 1) '())
      (map (lambda (a)
         (list (ly:music-property a 'name) (ly:music-property a 'articulation-type)
               (ly:music-property a 'span-direction)
               (ly:music-property a 'direction)))
           (ly:music-property m 'articulations)))
    (let ((element (ly:music-property m 'element)))
      (if (ly:music? element) (inspect element (+ lvl 1))))
    (for-each (lambda (e) (inspect e (+ lvl 1))) (ly:music-property m 'elements))))
"""


@dataclass
class SourceEvent:
    kind: str
    duration: Fraction
    pitch: tuple = ()
    marks: str = ""
    children: list = field(default_factory=list)


@dataclass(frozen=True)
class WrittenEvent:
    start: int
    end: int
    voice: int
    pitch: tuple
    marks: str
    grace: bool
    triplet: bool = False
    tie_in: bool = False
    tie_out: bool = False


def read_locked(file, digest):
    data = file.read_bytes()
    if sha256(data).hexdigest() != digest:
        raise ValueError(f"Unexpected SHA-256 for {file.name}")
    return data


def compile_events(lilypond):
    lilypond = lilypond.resolve()
    version = subprocess.check_output([lilypond, "--version"], text=True).splitlines()[0]
    if not version.startswith("GNU LilyPond 2.26.0 "):
        raise ValueError(f"Expected LilyPond 2.26.0, got {version}")
    read_locked(ROOT / LILY_ARCHIVE, LILY_SHA256)
    with TemporaryDirectory() as directory, ZipFile(ROOT / LILY_ARCHIVE) as archive:
        temporary = Path(directory)
        (temporary / "bwv1010-lys").mkdir()
        lines = ['\\version "2.26.0"']
        for definition, *_ in SECTIONS.values():
            member = f"bwv1010-lys/bwv1010_{definition}.ly"
            (temporary / member).write_bytes(archive.read(member))
            lines.append(f'\\include "{member}"')
        lines.append(EXTRACTOR.strip())
        # Use the transposition of the archived cello wrapper for each section.
        for _, variable, *_ in SECTIONS.values():
            lines.append(f"native{variable.title()} = \\transpose c c, \\{variable}")
        for name, (_, variable, *_) in SECTIONS.items():
            lines.append(f'#(begin (format #t "PART {name}~%") (inspect native{variable.title()} 0))')
        program = temporary / "dump.ly"
        program.write_text("\n".join(lines) + "\n", encoding="utf-8")
        result = subprocess.run(
            [lilypond, "-dno-print-pages", "-o", temporary, program],
            check=True, capture_output=True, cwd=temporary,
        )
    return result.stdout


def parse_events(snapshot):
    sections = {}
    stack = []
    for line in snapshot.decode("utf-8").splitlines():
        if line.startswith("PART "):
            section = line.split()[1]
            if section in sections:
                raise ValueError(f"Duplicate section {section}")
            stack.clear()
            continue
        match = ROW.fullmatch(line)
        if match is None:
            raise ValueError(f"Unexpected LilyPond event: {line}")
        depth, kind, duration, raw_pitch, _, marks = match.groups()
        depth = int(depth)
        pitch = ()
        if raw_pitch:
            step, alteration, octave = map(Fraction, raw_pitch.split())
            alteration *= 2
            if alteration.denominator != 1:
                raise ValueError(f"Unsupported alteration {alteration}")
            pitch = ("CDEFGAB"[int(step)], int(alteration), int(octave) + 4)
        event = SourceEvent(kind, Fraction(duration), pitch, marks)
        if depth:
            stack[depth - 1].children.append(event)
        else:
            sections[section] = event
        stack[depth:] = [event]
    if list(sections) != list(SECTIONS):
        raise ValueError(f"Unexpected LilyPond sections {list(sections)}")
    return sections


def ticks(time):
    length = time * WHOLE
    if length.denominator != 1:
        raise ValueError(f"Duration outside the {PPQ}-PPQ grid: {time}")
    return int(length)


def timeline(event, start=Fraction(0), voice=1, grace=False, inherited_marks="", triplet=False):
    kind = event.kind
    marks = event.marks + inherited_marks
    if kind in {"NoteEvent", "RestEvent", "SkipEvent", "BarCheckEvent", "BarEvent"}:
        yield kind, WrittenEvent(ticks(start), ticks(start + event.duration), voice, event.pitch, marks, grace, triplet)
    elif kind in CONTAINERS:
        for child in event.children:
            yield from timeline(child, start, voice, grace, inherited_marks, triplet)
            start += child.duration
    elif kind == "TimeScaledMusic":
        (group,) = event.children
        if (triplet or len(group.children) != 3 or
                any(note.kind != "NoteEvent" or note.duration != Fraction(1, 12) for note in group.children)):
            raise ValueError("Expected three eighth notes in a quarter-note triplet group")
        yield from timeline(group, start, voice, grace, inherited_marks, triplet=True)
    elif kind == "VoltaRepeatedMusic":
        (body,) = event.children
        yield "repeat-start", ticks(start)
        yield from timeline(body, start, voice, grace, inherited_marks)
        yield "repeat-end", ticks(start + event.duration)
    elif kind == "SimultaneousMusic":
        branches = [child for child in event.children if child.kind != "VoiceSeparator"]
        for branch, child in enumerate(branches):
            yield from timeline(child, start, voice + branch, grace, inherited_marks)
    elif kind == "EventChord":
        chord_marks = marks + " ".join(child.kind for child in event.children if not child.duration)
        for child in event.children:
            yield from timeline(child, start, voice, grace, chord_marks)
    elif kind == "GraceMusic":
        (body,) = event.children
        yield from timeline(body, start, voice, True, inherited_marks)
    # The initial context of the acciaccatura installs a LilyPond engraver
    # workaround. Its child does not sound or advance the written cursor.
    elif not (kind == "InitialContextMusic" and grace) and (kind not in PRINT_EVENTS or event.duration):
        raise ValueError(f"Unexpected LilyPond node {kind}")


def measure_bounds(section, endpoint, bar_checks, repeat_start, repeat_end):
    _, _, _, beats, beat_type, pickup, _ = SECTIONS[section]
    length = WHOLE * beats // beat_type
    ranges = list(zip(repeat_start, repeat_end)) if repeat_start else [(0, endpoint)]
    if len(repeat_start) != len(repeat_end):
        raise ValueError(f"Unbalanced reprises in {section}")
    bounds = [0]
    for start, end in ranges:
        if start != bounds[-1] or (end - start) % length:
            raise ValueError(f"Invalid reprise boundaries in {section}: {start}, {end}")
        if pickup:
            bounds.append(start + pickup)
        while bounds[-1] < end:
            bounds.append(min(end, bounds[-1] + length))
    if bounds[-1] != endpoint or not bar_checks.issubset(bounds):
        raise ValueError(f"Source bar check failed in {section}")
    return bounds


def tie_indexes(notes):
    onsets = {}
    for index, note in enumerate(notes):
        onsets.setdefault((note.start, note.pitch), []).append(index)
    outgoing, incoming = set(), set()
    for index, note in enumerate(notes):
        if "TieEvent" not in note.marks:
            continue
        options = [candidate for candidate in onsets.get((note.end, note.pitch), ()) if candidate not in incoming]
        matching_voice = [candidate for candidate in options if notes[candidate].voice == note.voice]
        target, = matching_voice or options
        outgoing.add(index)
        incoming.add(target)
    return outgoing, incoming


def pitch_number(pitch):
    step, alteration, octave = pitch
    semitone = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}[step]
    return 12 * (octave + 1) + semitone + alteration


def written_measures(section, source):
    notes, grace, rests = [], [], []
    repeats_start, repeats_end = [], []
    bar_checks = set()
    for kind, event in timeline(source):
        if kind == "NoteEvent":
            (grace if event.grace else notes).append(event)
        elif kind == "RestEvent":
            rests.append(event)
        elif kind in {"BarCheckEvent", "BarEvent"}:
            bar_checks.add(event.start)
        elif kind == "repeat-start":
            repeats_start.append(event)
        elif kind == "repeat-end":
            repeats_end.append(event)

    notes.sort(key=lambda event: (event.start, event.voice, pitch_number(event.pitch)))
    outgoing, incoming = tie_indexes(notes)
    bounds = measure_bounds(section, ticks(source.duration), bar_checks, repeats_start, repeats_end)
    measures = [[] for _ in bounds[:-1]]
    for index, event in enumerate(notes + rests):
        start = event.start
        while start < event.end:
            measure = bisect_right(bounds, start) - 1
            end = min(event.end, bounds[measure + 1])
            measures[measure].append(replace(
                event, start=start, end=end,
                tie_in=bool(event.pitch) and (index in incoming or start > event.start),
                tie_out=bool(event.pitch) and (index in outgoing or end < event.end),
            ))
            start = end
    for event in grace:
        measures[bisect_right(bounds, event.start) - 1].append(event)
    return bounds, measures, repeats_start, repeats_end


def sub(parent, tag, value=None, **attributes):
    item = ET.SubElement(parent, tag, attributes)
    if value is not None:
        item.text = str(value)
    return item


def emit_note(measure, event, chord):
    note = sub(measure, "note")
    if event.grace:
        sub(note, "grace", slash="yes")
    if chord:
        sub(note, "chord")
    if event.pitch:
        step, alteration, octave = event.pitch
        pitch = sub(note, "pitch")
        sub(pitch, "step", step)
        if alteration:
            sub(pitch, "alter", alteration)
        sub(pitch, "octave", octave)
    else:
        sub(note, "rest")
    if not event.grace:
        sub(note, "duration", event.end - event.start)
    ties = [kind for kind, active in [("stop", event.tie_in), ("start", event.tie_out)] if active]
    for kind in ties:
        sub(note, "tie", type=kind)
    sub(note, "voice", event.voice)
    if event.grace or event.triplet:
        sub(note, "type", "eighth")
    if event.triplet:
        modification = sub(note, "time-modification")
        sub(modification, "actual-notes", 3)
        sub(modification, "normal-notes", 2)
    trill = "ArticulationEvent trill" in event.marks
    fermata = "ArticulationEvent fermata" in event.marks
    if ties or trill or fermata:
        notation = sub(note, "notations")
        for kind in ties:
            sub(notation, "tied", type=kind)
        if trill:
            sub(sub(notation, "ornaments"), "trill-mark")
        if fermata:
            sub(notation, "fermata")


def write_measure(measure, components, start, end):
    cursor = start

    def group_key(event):
        return event.voice, event.start, not event.grace, event.end

    for (_, attack, _, release), members in groupby(sorted(components, key=group_key), key=group_key):
        delta = attack - cursor
        if delta:
            sub(sub(measure, "forward" if delta > 0 else "backup"), "duration", abs(delta))
        cursor = attack
        for index, event in enumerate(members):
            emit_note(measure, event, chord=bool(index))
            if not event.grace:
                cursor = release
    if cursor < end:
        sub(sub(measure, "forward"), "duration", end - cursor)


def build_score(movement, sections):
    title, names = MOVEMENTS[movement]
    score = ET.Element("score-partwise", version="4.0")
    sub(score, "movement-title", title)
    identification = sub(score, "identification")
    sub(identification, "creator", "Johann Sebastian Bach", type="composer")
    sub(identification, "rights", "Public Domain")
    sub(sub(sub(score, "part-list"), "score-part", id="P1"), "part-name", "Violoncello")
    part = sub(score, "part", id="P1")
    ordinal = 0
    for section in names:
        _, _, _, beats, beat_type, _, tempo = SECTIONS[section]
        bounds, measures, repeats_start, repeats_end = written_measures(section, sections[section])
        for index, (start, end, events) in enumerate(zip(bounds, bounds[1:], measures)):
            ordinal += 1
            measure = sub(part, "measure", number=str(ordinal))
            if end - start != WHOLE * beats // beat_type:
                measure.set("implicit", "yes")
            if index == 0:
                attributes = sub(measure, "attributes")
                if ordinal == 1:
                    sub(attributes, "divisions", PPQ)
                    key = sub(attributes, "key")
                    sub(key, "fifths", -3)
                    sub(key, "mode", "major")
                meter_symbol = {"symbol": "cut"} if movement == "bourree" else {}
                time = sub(attributes, "time", **meter_symbol)
                sub(time, "beats", beats)
                sub(time, "beat-type", beat_type)
                if ordinal == 1:
                    clef = sub(attributes, "clef")
                    sub(clef, "sign", "F")
                    sub(clef, "line", 4)
                direction = sub(measure, "direction")
                if movement == "bourree":
                    sub(sub(direction, "direction-type"), "words", "Bourrée I" if section == "bourree-1" else "Bourrée II")
                sub(direction, "sound", tempo=str(tempo))
            if start in repeats_start:
                sub(sub(measure, "barline", location="left"), "repeat", direction="forward")
            write_measure(measure, events, start, end)
            last = index == len(measures) - 1
            if last and section == "bourree-1":
                sub(measure, "sound", fine="yes")
            if last and section == "bourree-2":
                direction = sub(measure, "direction")
                sub(sub(direction, "direction-type"), "words", "Bourrée I da capo")
                sub(direction, "sound", dacapo="yes", **{"time-only": "2"})
            if end in repeats_end:
                barline = sub(measure, "barline", location="right")
                if last and section == "bourree-1":
                    sub(barline, "fermata")
                sub(barline, "repeat", direction="backward")
            elif last:
                sub(sub(measure, "barline", location="right"), "bar-style", "light-heavy")
    return score


def write_mxl(output, score):
    container = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<container><rootfiles><rootfile full-path="score.xml" '
        'media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>\n'
    )
    files = [
        ("META-INF/container.xml", container),
        ("score.xml", ET.tostring(score, encoding="utf-8", xml_declaration=True)),
    ]
    with ZipFile(output, "w") as archive:
        for name, data in files:
            info = ZipInfo(name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("movement", choices=MOVEMENTS)
    parser.add_argument("output", type=Path)
    parser.add_argument("--lilypond", type=Path, help="Verify the event snapshot with LilyPond 2.26.0")
    parser.add_argument("--reference-midi", type=Path, help="Extract the unmodified first native MIDI")
    parser.add_argument("--second-reference-midi", type=Path, help="Extract the unmodified Bourrée II MIDI")
    args = parser.parse_args()
    if args.second_reference_midi and args.movement != "bourree":
        parser.error("The second reference is available only for Bourrée I & II")

    snapshot = (ROOT / SNAPSHOT).read_bytes()
    if args.lilypond and compile_events(args.lilypond) != snapshot:
        raise ValueError("Native LilyPond events differ from the locked snapshot")
    write_mxl(args.output, build_score(args.movement, parse_events(snapshot)))
    if args.reference_midi or args.second_reference_midi:
        read_locked(ROOT / MIDI_ARCHIVE, MIDI_SHA256)
        with ZipFile(ROOT / MIDI_ARCHIVE) as archive:
            names = MOVEMENTS[args.movement][1]
            for section, output in zip(names, (args.reference_midi, args.second_reference_midi)):
                if output:
                    output.write_bytes(archive.read(SECTIONS[section][2]))


if __name__ == "__main__":
    main()
