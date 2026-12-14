"""Convert archived LilyPond 2.26.0 event dumps to deterministic open scores."""

import argparse
from bisect import bisect_right
from dataclasses import dataclass, field, replace
from fractions import Fraction
from itertools import groupby
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZIP_STORED, ZipFile, ZipInfo

ROOT = Path(__file__).parent
MOVEMENTS = {
    "contrapunctus-13-inversus": ("XVI", "Inversus", "Contrapunctus 13 inversus"),
    "canon-alla-duodecima": ("XIII", None, "Canon alla Duodecima"),
    "fuga-a-2-clav-inversus": ("XVII", "Inversus", "Fuga a 2 Clav. inversus"),
}

SATB = [
    ("SOPRANO", "Soprano", "C", 1), ("ALTO", "Alto", "C", 3),
    ("TENOR", "Tenor", "C", 4), ("BASS", "Bass", "F", 4),
]
# Native open-score movements share the same physical staff order as their MIDI.
OPEN_SCORES = {
    "contrapunctus-5": ("V", "Contrapunctus 5", 91, 120, (4, 4), SATB),
    "contrapunctus-6": ("VI", "Contrapunctus 6 in Stylo Francese", 79, 90, (4, 4), SATB),
    "contrapunctus-7": ("VII", "Contrapunctus 7 per Augmentationem et Diminutionem", 61, 65, (4, 4), SATB),
    "contrapunctus-11": ("XI", "Contrapunctus 11 a 4", 184, 90, (2, 2), SATB),
    "canon-per-augmentationem-in-contrario-motu": (
        "XV", "Canon per Augmentationem in Contrario Motu", 109, 100, (2, 2),
        [("RIGHT", "Upper voice", "G", 2), ("LEFT", "Lower voice", "F", 4)],
    ),
}
PPQ = 384
EVENT = re.compile(r"EVENT (\d+) (\S+) (\S+) \(([^)]*)\) (.*)")
TIMED = {"NoteEvent", "RestEvent", "MultiMeasureRestMusic"}
CONTAINERS = {"RelativeOctaveMusic", "SequentialMusic", "TimeScaledMusic", "ContextSpeccedMusic"}
SNAPSHOT_SCHEME = r'''
#(define (inspect m lvl)
   (let* ((name (ly:music-property m 'name))
          (mom (ly:music-length m))
          (length (/ (ly:moment-main-numerator mom) (ly:moment-main-denominator mom)))
          (pitch (ly:music-property m 'pitch))
          (art (ly:music-property m 'articulations))
          (marks (if (eq? name 'ArticulationEvent) (list m) art)))
     (format #t "EVENT ~a ~a ~a ~a ~a ~a~%" lvl name length
       (if (ly:pitch? pitch)
         (list (ly:pitch-notename pitch) (ly:pitch-alteration pitch) (ly:pitch-octave pitch)) '())
       (map (lambda (a) (list (ly:music-property a 'name) (ly:music-property a 'articulation-type) (ly:music-property a 'direction) (ly:music-property a 'span-direction))) marks)
       (if (eq? name 'VoltaRepeatedMusic) (ly:music-property m 'repeat-count) '()))
     (if (ly:music? (ly:music-property m 'element))
         (inspect (ly:music-property m 'element) (+ lvl 1)))
     (for-each (lambda (e) (inspect e (+ lvl 1))) (ly:music-property m 'elements))))
'''


@dataclass
class Event:
    kind: str
    length: Fraction
    pitch: tuple
    marks: str
    children: list = field(default_factory=list)


@dataclass(frozen=True)
class WrittenEvent:
    start: Fraction
    end: Fraction
    voice: tuple
    note: Event
    chord: bool = False
    grace: bool = False
    tie_stop: bool = False
    tie_start: bool = False


def sub(parent, tag, value=None, **attributes):
    item = ET.SubElement(parent, tag, attributes)
    if value is not None:
        item.text = str(value)
    return item


def read_events(snapshot):
    parts = {}
    stack = []
    for line in snapshot.decode("utf-8").splitlines():
        if line.startswith("PART "):
            name = line.split()[1]
            stack.clear()
            continue
        parsed = EVENT.fullmatch(line)
        if parsed is None:
            raise ValueError(f"Unexpected event dump row {line!r}")
        depth_text, kind, length, pitch, marks = parsed.groups()
        depth = int(depth_text)
        node = Event(kind, Fraction(length), tuple(Fraction(value) for value in pitch.split()), marks)
        if depth:
            stack[depth - 1].children.append(node)
        else:
            parts[name] = node
        stack[depth:] = [node]
    return parts


def timeline(event, tick=Fraction(0)):
    if event.kind in TIMED:
        yield tick, event
    elif event.kind == "VoltaRepeatedMusic":
        if len(event.children) != 1 or not event.marks.endswith(" 2"):
            raise ValueError("Expected one volta repeated exactly twice")
        yield tick, Event("RepeatStart", Fraction(0), (), "")
        yield from timeline(event.children[0], tick)
        yield tick + event.length, Event("RepeatEnd", Fraction(0), (), "")
    elif event.kind in CONTAINERS:
        for child in event.children:
            yield from timeline(child, tick)
            tick += child.length
    elif event.length:
        raise ValueError(f"Unexpected timed LilyPond event {event.kind}")


def emit_note(measure, event, ticks, tie_stop, tie_start, *, voice=1, chord=False, grace=False, preserve_pralls=False):
    note = sub(measure, "note")
    if grace:
        sub(note, "grace")
    if chord:
        sub(note, "chord")
    if event.pitch:
        step, alteration, octave = event.pitch
        pitch = sub(note, "pitch")
        sub(pitch, "step", "CDEFGAB"[int(step)])
        if alteration:
            sub(pitch, "alter", int(alteration * 2))
        sub(pitch, "octave", int(octave) + 4)
    else:
        sub(note, "rest")
    if not grace:
        sub(note, "duration", ticks)
    if tie_stop:
        sub(note, "tie", type="stop")
    if tie_start:
        sub(note, "tie", type="start")
    sub(note, "voice", voice)
    if grace:
        sub(note, "type", "eighth")
    prall = re.search(r"\(ArticulationEvent (prallprall|prall) ", event.marks) if preserve_pralls else None
    if tie_stop or tie_start or "fermata" in event.marks or "trill" in event.marks or prall:
        notation = sub(note, "notations")
        if tie_stop:
            sub(notation, "tied", type="stop")
        if tie_start:
            sub(notation, "tied", type="start")
        if "fermata" in event.marks:
            sub(notation, "fermata")
        if "trill" in event.marks:
            sub(sub(notation, "ornaments"), "trill-mark")
        if prall:
            sub(sub(notation, "ornaments"), "other-ornament", prall[1])


def staff_layout(roman, form):
    if roman == "XVII":
        return [(f"{clavier}{hand}{form}", f"Clavier {number} {hand.lower()} hand", sign, line) for
                clavier, number in [("One", "I"), ("Two", "II")] for hand, sign, line in [("Right", "G", 2), ("Left", "F", 4)]]
    if form:
        return [(stem + form, name, sign, line) for stem, name, sign, line in [
            ("treble", "Upper voice", "G", 2), ("soprano", "Middle voice", "C", 1), ("bass", "Lower voice", "F", 4)
        ]]
    return [("RIGHT", "Upper voice", "G", 2), ("LEFT", "Lower voice", "F", 4)]


def score_header(title):
    score = ET.Element("score-partwise", version="4.0")
    sub(score, "movement-title", title)
    identification = sub(score, "identification")
    sub(identification, "creator", "Johann Sebastian Bach", type="composer")
    sub(identification, "rights", "Public Domain")
    return score, sub(score, "part-list")


def build_score(snapshot, roman, form, title):
    score, definitions = score_header(title)
    parts = read_events(snapshot)
    staffs = staff_layout(roman, form)
    if list(parts) != [name for name, _, _, _ in staffs]:
        raise ValueError(f"Unexpected parts for {title}: {list(parts)}")

    for index, (source_name, part_name, sign, line) in enumerate(staffs, 1):
        part_id = f"P{index}"
        sub(sub(definitions, "score-part", id=part_id), "part-name", part_name)
        part = sub(score, "part", id=part_id)
        event = parts[source_name]
        boundaries = [Fraction(0)]
        if form:
            boundaries.append(Fraction(1, 4))
        while boundaries[-1] < event.length:
            boundaries.append(min(boundaries[-1] + 1, event.length))
        first = 0 if form else 1
        expected = 72 if form else 78
        if len(boundaries) != expected + 1:
            raise ValueError(f"Unexpected written bars for {title} and {part_name}")
        measures = [sub(part, "measure", number=str(n + first)) for n in range(expected)]
        if form:
            for measure in (measures[0], measures[-1]):
                measure.set("implicit", "yes")
        attributes = sub(measures[0], "attributes")
        sub(attributes, "divisions", PPQ)
        key = sub(attributes, "key")
        sub(key, "fifths", -1)
        sub(key, "mode", "minor")
        meter = sub(attributes, "time")
        sub(meter, "beats", 2)
        sub(meter, "beat-type", 2)
        clef = sub(attributes, "clef")
        sub(clef, "sign", sign)
        sub(clef, "line", line)
        if index == 1:
            sub(sub(measures[0], "direction"), "sound", tempo=str(110 if form else 150))
            if not form:
                sub(sub(sub(measures[75], "direction"), "direction-type"), "words", "Finale")

        next_attack_tie = None
        for start, note in timeline(event):
            measure_index = bisect_right(boundaries, start) - 1
            if note.kind == "RepeatStart":
                if boundaries[measure_index] != start:
                    raise ValueError("Repeat must start at a barline")
                barline = ET.Element("barline", location="left")
                sub(barline, "bar-style", "heavy-light")
                sub(barline, "repeat", direction="forward")
                measures[measure_index].insert(0, barline)
                continue
            if note.kind == "RepeatEnd":
                if boundaries[measure_index] != start:
                    raise ValueError("Repeat must end at a barline")
                barline = sub(measures[measure_index - 1], "barline", location="right")
                sub(barline, "bar-style", "light-heavy")
                sub(barline, "repeat", direction="backward")
                continue

            end = start + note.length
            while start < end:
                measure_index = bisect_right(boundaries, start) - 1
                until = min(end, boundaries[measure_index + 1])
                ticks = (until - start) * 4 * PPQ
                if ticks.denominator != 1:
                    raise ValueError(f"Duration is off the native 384 PPQ grid in {part_name}")
                tie_stop = bool(note.pitch) and next_attack_tie == (start, note.pitch)
                tie_start = bool(note.pitch) and (until < end or "TieEvent" in note.marks)
                emit_note(measures[measure_index], note, int(ticks), tie_stop, tie_start)
                next_attack_tie = (until, note.pitch) if tie_start else None
                start = until
        sub(sub(measures[-1], "barline", location="right"), "bar-style", "light-heavy")
    return score


def polyphonic_timeline(event, start=Fraction(0), voice=(), grace=False):
    kind = event.kind
    if kind in TIMED:
        # A LilyPond pitched rest uses pitch for engraving height only.
        note = event if kind == "NoteEvent" else replace(event, pitch=())
        yield WrittenEvent(start, start if grace else start + event.length, voice, note, grace=grace)
    elif kind in CONTAINERS:
        for child in event.children:
            yield from polyphonic_timeline(child, start, voice, grace)
            if not grace:
                start += child.length
    elif kind == "SimultaneousMusic":
        branches = [child for child in event.children if child.kind != "VoiceSeparator"]
        for index, branch in enumerate(branches):
            yield from polyphonic_timeline(branch, start, voice + (index,) if index else voice, grace)
    elif kind == "EventChord" and event.length:
        notes = [child for child in event.children if child.kind == "NoteEvent"]
        if not notes or any(note.length != event.length for note in notes):
            raise ValueError("Expected equal note lengths in a LilyPond chord")
        marks = event.marks + " ".join(
            child.marks for child in event.children if child.kind == "ArticulationEvent"
        )
        for index, note in enumerate(notes):
            yield WrittenEvent(start, start + event.length, voice, replace(note, marks=note.marks + (marks if index == 0 else "")), chord=index > 0)
    elif kind == "GraceMusic":
        (body,) = event.children
        notes = list(polyphonic_timeline(body, start, voice, grace=True))
        if len(notes) != 1 or not notes[0].note.pitch or notes[0].note.length != Fraction(1, 8):
            raise ValueError("Expected one written grace eighth note")
        yield from notes
    elif kind == "VoltaRepeatedMusic":
        if len(event.children) != 1 or not event.marks.endswith(" 2"):
            raise ValueError("Expected one volta repeated exactly twice")
        yield WrittenEvent(start, start, voice, Event("RepeatStart", Fraction(0), (), ""))
        yield from polyphonic_timeline(event.children[0], start, voice, grace)
        end = start + event.length
        yield WrittenEvent(end, end, voice, Event("RepeatEnd", Fraction(0), (), ""))
    elif kind != "SkipEvent" and event.length:
        raise ValueError(f"Unexpected timed LilyPond event {kind}")


def to_ticks(length):
    ticks = length * 4 * PPQ
    if ticks.denominator != 1:
        raise ValueError(f"Duration is off the native {PPQ} PPQ grid: {length}")
    return int(ticks)


def open_score_measures(source, bars, meter, roman, staff):
    events = [[] for _ in range(bars)]
    repeats = {}
    continuations = set()
    voices = set()
    for event in sorted(polyphonic_timeline(source), key=lambda row: row.start):
        start, end = event.start, event.end
        note = event.note
        if note.kind in {"RepeatStart", "RepeatEnd"}:
            if start % meter:
                raise ValueError("Volta mark must fall on a measure boundary")
            repeats.setdefault(int(start / meter), []).append(note.kind)
            continue
        voices.add(event.voice)
        key = (event.voice, start, note.pitch)
        tie_stop = key in continuations and not event.grace
        if tie_stop:
            continuations.remove(key)
        tie_start = bool(note.pitch) and "TieEvent" in note.marks and not event.grace
        if roman == "VI" and staff == "ALTO" and (event.voice, start, end, note.pitch) == (
                (), Fraction(57, 4), Fraction(231, 16), (2, 0, 1)):
            # Rust p. 22 m. 15 ties in to this E5. D5 is the next note, and
            # the original MIDI also releases E5 at this written boundary.
            if not tie_stop or not tie_start:
                raise ValueError("Expected the known excess outgoing tie in the first alto E5 of m. 15")
            tie_start = False
        if tie_start:
            new_key = (event.voice, end, note.pitch)
            if new_key in continuations:
                raise ValueError(f"Ambiguous tie at {new_key}")
            continuations.add(new_key)
        if event.grace:
            events[int(start / meter)].append(event)
        while start < end:
            index = int(start / meter)
            until = min(end, (index + 1) * meter)
            crosses = bool(note.pitch) and until < end
            events[index].append(replace(event, start=start, end=until, tie_stop=tie_stop,
                                         tie_start=crosses or tie_start))
            tie_stop = crosses
            start = until
    if continuations:
        raise ValueError(f"Unresolved LilyPond ties: {sorted(continuations)}")
    voice_number = {voice: index for index, voice in enumerate(sorted(voices), 1)}
    return events, repeats, voice_number


def write_polyphonic_measure(measure, events, start, end, voice_number):
    cursor = start
    for _, stream in groupby(sorted(events, key=lambda row: row.voice), key=lambda row: row.voice):
        for event in stream:
            if not event.chord:
                delta = event.start - cursor
                if delta:
                    sub(sub(measure, "forward" if delta > 0 else "backup"), "duration", to_ticks(abs(delta)))
                cursor = event.end
            emit_note(measure, event.note, to_ticks(event.end - event.start), event.tie_stop, event.tie_start,
                      voice=voice_number[event.voice], chord=event.chord, grace=event.grace, preserve_pralls=True)
    if cursor < end:
        sub(sub(measure, "forward"), "duration", to_ticks(end - cursor))


def build_open_score(snapshot, configuration):
    roman, title, bars, tempo, (beats, beat_type), staffs = configuration
    meter = Fraction(beats, beat_type)
    score, definitions = score_header(title)
    parts = read_events(snapshot)
    if list(parts) != [staff[0] for staff in staffs]:
        raise ValueError(f"Unexpected parts for {title}: {list(parts)}")
    for index, (source_name, part_name, sign, line) in enumerate(staffs, 1):
        part_id = f"P{index}"
        sub(sub(definitions, "score-part", id=part_id), "part-name", part_name)
        part = sub(score, "part", id=part_id)
        if parts[source_name].length != bars * meter:
            raise ValueError(f"Unexpected written length in {title}: {part_name}")
        events, repeats, voices = open_score_measures(parts[source_name], bars, meter, roman, source_name)
        measures = [sub(part, "measure", number=str(index)) for index in range(1, bars + 1)]
        attributes = sub(measures[0], "attributes")
        sub(attributes, "divisions", PPQ)
        key = sub(attributes, "key")
        sub(key, "fifths", -1)
        sub(key, "mode", "minor")
        time = sub(attributes, "time")
        sub(time, "beats", beats)
        sub(time, "beat-type", beat_type)
        clef = sub(attributes, "clef")
        sub(clef, "sign", sign)
        sub(clef, "line", line)
        if index == 1:
            sub(sub(measures[0], "direction"), "sound", tempo=str(tempo))
        for bar, (measure, stream) in enumerate(zip(measures, events)):
            if "RepeatStart" in repeats.get(bar, ()):
                sub(sub(measure, "barline", location="left"), "repeat", direction="forward")
            write_polyphonic_measure(measure, stream, bar * meter, (bar + 1) * meter, voices)
            if "RepeatEnd" in repeats.get(bar + 1, ()):
                sub(sub(measure, "barline", location="right"), "repeat", direction="backward")
            elif bar == bars - 1:
                sub(sub(measure, "barline", location="right"), "bar-style", "light-heavy")
    return score


def compile_events(lilypond, roman, form, staffs=None):
    version = subprocess.check_output([lilypond, "--version"], text=True).splitlines()[0]
    if not version.startswith("GNU LilyPond 2.26.0 "):
        raise ValueError(f"Expected LilyPond 2.26.0, got {version}")
    source_name = f"contrapunctus{roman}.ly"
    if form:
        with ZipFile(ROOT / f"contrapunctus{roman}-lys.zip") as archive:
            source = archive.read(source_name)
    else:
        source = (ROOT / source_name).read_bytes()

    with TemporaryDirectory() as directory:
        temporary = Path(directory)
        raw = temporary / source_name
        raw.write_bytes(source)
        updated = subprocess.run([lilypond.with_name("convert-ly"), raw], check=True, capture_output=True, text=True)
        source_text = updated.stdout.split("music = {", 1)[0] if form else re.split(r"(?m)^\\score", updated.stdout, maxsplit=1)[0]
        if form:
            source_text = re.sub(r"(?m)^.*#\(override-auto-beam-setting.*\n", "", source_text)
        if form:
            outputs = [(name, name) for name, _, _, _ in staff_layout(roman, form)]
        elif staffs:
            outputs = [(name, name.lower()) for name, *_ in staffs]
        else:
            outputs = [("RIGHT", "right"), ("LEFT", "left")]
        inspections = [f'#(begin (format #t "PART {label}~%") (inspect {variable} 0))' for label, variable in outputs]
        score_file = temporary / "dump.ly"
        score_file.write_text(source_text + SNAPSHOT_SCHEME + "\n".join(inspections) + "\n", encoding="utf-8")
        generated = subprocess.run([lilypond, "-dno-print-pages", "-o", temporary, score_file],
                                   check=True, capture_output=True)
        return generated.stdout


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("movement", choices=[*MOVEMENTS, *OPEN_SCORES])
    parser.add_argument("output", type=Path)
    parser.add_argument("--lilypond", type=Path, help="Also verify source events with LilyPond 2.26.0")
    parser.add_argument("--reference-midi", type=Path, help="Also copy the unchanged physical MIDI reference")
    args = parser.parse_args()
    open_score = OPEN_SCORES.get(args.movement)
    roman, form, title = (open_score[0], None, open_score[1]) if open_score else MOVEMENTS[args.movement]
    staffs = open_score[-1] if open_score else None
    snapshot = (ROOT / f"{args.movement}.lilypond-events.txt").read_bytes()
    if args.lilypond and compile_events(args.lilypond, roman, form, staffs) != snapshot:
        raise ValueError("LilyPond output differs from the archived event dump")
    score = build_open_score(snapshot, open_score) if open_score else build_score(snapshot, roman, form, title)

    # Reuse the exact same fixed ZIP metadata as the python-ly conversion.
    container = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<container><rootfiles><rootfile full-path="score.xml" '
        'media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>\n'
    )
    with ZipFile(args.output, "w", compression=ZIP_STORED) as archive:
        for name, data in [("META-INF/container.xml", container), ("score.xml", ET.tostring(score, encoding="utf-8", xml_declaration=True))]:
            info = ZipInfo(name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data)

    if args.reference_midi:
        if form:
            with ZipFile(ROOT / f"contrapunctus{roman}-mids.zip") as archive:
                args.reference_midi.write_bytes(archive.read(form.lower() + ".mid"))
        else:
            args.reference_midi.write_bytes((ROOT / f"{args.movement}.reference.mid").read_bytes())


if __name__ == "__main__":
    main()
