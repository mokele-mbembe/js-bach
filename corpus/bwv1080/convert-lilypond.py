"""Convert archived LilyPond 2.26.0 event dumps to deterministic open scores."""

import argparse
from bisect import bisect_right
from dataclasses import dataclass, field
from fractions import Fraction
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
          (art (ly:music-property m 'articulations)))
     (format #t "EVENT ~a ~a ~a ~a ~a ~a~%" lvl name length
       (if (ly:pitch? pitch)
         (list (ly:pitch-notename pitch) (ly:pitch-alteration pitch) (ly:pitch-octave pitch)) '())
       (map (lambda (a) (list (ly:music-property a 'name) (ly:music-property a 'articulation-type) (ly:music-property a 'direction) (ly:music-property a 'span-direction))) art)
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


def emit_note(measure, event, ticks, tie_stop, tie_start):
    note = sub(measure, "note")
    if event.pitch:
        step, alteration, octave = event.pitch
        pitch = sub(note, "pitch")
        sub(pitch, "step", "CDEFGAB"[int(step)])
        if alteration:
            sub(pitch, "alter", int(alteration * 2))
        sub(pitch, "octave", int(octave) + 4)
    else:
        sub(note, "rest")
    sub(note, "duration", ticks)
    if tie_stop:
        sub(note, "tie", type="stop")
    if tie_start:
        sub(note, "tie", type="start")
    sub(note, "voice", 1)
    if tie_stop or tie_start or "fermata" in event.marks or "trill" in event.marks:
        notation = sub(note, "notations")
        if tie_stop:
            sub(notation, "tied", type="stop")
        if tie_start:
            sub(notation, "tied", type="start")
        if "fermata" in event.marks:
            sub(notation, "fermata")
        if "trill" in event.marks:
            sub(sub(notation, "ornaments"), "trill-mark")


def staff_layout(roman, form):
    if roman == "XVII":
        return [(f"{clavier}{hand}{form}", f"Clavier {number} {hand.lower()} hand", sign, line) for
                clavier, number in [("One", "I"), ("Two", "II")] for hand, sign, line in [("Right", "G", 2), ("Left", "F", 4)]]
    if form:
        return [(stem + form, name, sign, line) for stem, name, sign, line in [
            ("treble", "Upper voice", "G", 2), ("soprano", "Middle voice", "C", 1), ("bass", "Lower voice", "F", 4)
        ]]
    return [("RIGHT", "Upper voice", "G", 2), ("LEFT", "Lower voice", "F", 4)]


def build_score(snapshot, roman, form, title):
    score = ET.Element("score-partwise", version="4.0")
    sub(score, "movement-title", title)
    identification = sub(score, "identification")
    sub(identification, "creator", "Johann Sebastian Bach", type="composer")
    sub(identification, "rights", "Public Domain")
    definitions = sub(score, "part-list")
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


def compile_events(lilypond, roman, form):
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
        outputs = [(name, name) for name, _, _, _ in staff_layout(roman, form)] if form else [("RIGHT", "right"), ("LEFT", "left")]
        inspections = [f'#(begin (format #t "PART {label}~%") (inspect {variable} 0))' for label, variable in outputs]
        score_file = temporary / "dump.ly"
        score_file.write_text(source_text + SNAPSHOT_SCHEME + "\n".join(inspections) + "\n", encoding="utf-8")
        generated = subprocess.run([lilypond, "-dno-print-pages", "-o", temporary, score_file],
                                   check=True, capture_output=True)
        return generated.stdout


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("movement", choices=MOVEMENTS)
    parser.add_argument("output", type=Path)
    parser.add_argument("--lilypond", type=Path, help="Also verify source events with LilyPond 2.26.0")
    parser.add_argument("--reference-midi", type=Path, help="Also extract the matching mirror MIDI from its source ZIP")
    args = parser.parse_args()
    roman, form, title = MOVEMENTS[args.movement]
    snapshot = (ROOT / f"{args.movement}.lilypond-events.txt").read_bytes()
    if args.lilypond and compile_events(args.lilypond, roman, form) != snapshot:
        raise ValueError("LilyPond output differs from the archived event dump")
    score = build_score(snapshot, roman, form, title)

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
        if not form:
            parser.error("--reference-midi is only needed for the mirror MIDI archive")
        with ZipFile(ROOT / f"contrapunctus{roman}-mids.zip") as archive:
            args.reference_midi.write_bytes(archive.read(form.lower() + ".mid"))


if __name__ == "__main__":
    main()
