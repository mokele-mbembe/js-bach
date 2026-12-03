"""Prepare the Mutopia #518 cello Allemande with python-ly 0.9.10."""

import argparse
from hashlib import sha256
from importlib.metadata import version
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZIP_STORED, ZipFile, ZipInfo

import ly.musicxml


SOURCE_SHA256 = "a3352695090aa55e84037544c39a7dbef050771e16dbccbb2d40d136881a82cf"
ROOT = "bwv1010-lys"
BAR = 32  # Divisions 8, four quarter notes in the notated 2/2.
PICKUP = 4


def require(condition, message):
    if not condition:
        raise ValueError(message)


def shift_cursor(parent, duration):
    if duration:
        change = ET.SubElement(parent, "forward" if duration > 0 else "backup")
        ET.SubElement(change, "duration").text = str(abs(duration))


def rebar_polyphony(part, tail):
    # The printed bars after the second polyphonic passage continue 32 ticks
    # apart. python-ly splits off the first 16 ticks of the next measure and
    # places all subsequent barlines half a measure late.
    require(len(tail) == 19, "Unexpected number of converted measures after the polyphonic passage")
    elapsed = 0
    events = []
    for index, measure in enumerate(tail):
        cursor = longest = 0
        for child in measure:
            require(child.tag in ("note", "forward", "backup"), "Unexpected attribute or notation outside a note")
            duration = int(child.findtext("duration"))
            require(duration > 0, "Expected a positive duration below the repeat boundary")
            if child.tag == "note":
                require(child.find("pitch") is not None and child.find("chord") is None, "Unexpected chord or rest projection")
                events.append((elapsed + cursor, duration, child))
            cursor += -duration if child.tag == "backup" else duration
            require(cursor >= 0, "Negative cursor in converted measure")
            longest = max(cursor, longest)
        require(longest == (16 if index == 0 else 12 if index == len(tail) - 1 else BAR),
                f"Unexpected length of converted measure {measure.get('number')}")
        elapsed += longest
        part.remove(measure)
    require(elapsed == 18 * BAR - PICKUP, "Unexpected written length after the polyphonic passage")

    for index, start in enumerate(range(0, elapsed, BAR), 25):
        end = min(start + BAR, elapsed)
        measure = ET.SubElement(part, "measure", {"number": str(index)})
        notes = [(offset, duration, note) for offset, duration, note in events if start <= offset < end]
        require(notes and max(offset + duration for offset, duration, _ in notes) == end,
                f"Unexpected note across the original barline after m. {index}")
        cursor = start
        for offset, duration, note in notes:
            shift_cursor(measure, offset - cursor)
            measure.append(note)
            cursor = offset + duration


def remove_padding(measures):
    for index in (0, 17):
        measure = measures[index]
        notes = measure.findall("note")
        require([note.findtext("duration") for note in notes] == ["16", "8", "4", "4"]
                and all(note.find("rest") is not None for note in notes[:3])
                and notes[-1].find("pitch") is not None, f"Unexpected pickup contents in measure {index + 1}")
        for rest in notes[:3]:
            measure.remove(rest)
        resets = measure.findall("backup")
        require([reset.findtext("duration") for reset in resets] == (["32"] if index == 0 else []),
                f"Unexpected cursor resets in pickup {index + 1}")
        for reset in resets:
            measure.remove(reset)
    for index in (16, 42):
        last = measures[index][-1]
        require(last.tag == "forward" and last.findtext("duration") == "4",
                f"Unexpected repeat padding in converter measure {index + 1}")
        measures[index].remove(last)


def convert(source):
    require(version("python-ly") == "0.9.10", "Use python-ly 0.9.10")
    require(sha256(source.read_bytes()).hexdigest() == SOURCE_SHA256, "Mutopia LilyPond archive SHA-256 mismatch")
    with ZipFile(source) as archive:
        text = archive.read(f"{ROOT}/bwv1010_allemande.ly").decode("utf-8")
        wrapper = archive.read(f"{ROOT}/bwv1010.ly").decode("utf-8").split(r'\header { piece = "Allemande" }')
        require(len(wrapper) == 2 and wrapper[0].rstrip().endswith(
            r'\score { { \clef "bass" \transpose c c, { \allemande } }' + "\n\t" + r'\layout { %{ Use LilyPond defaults %} }')
            and r'\midi {\tempo 4 = 90 }' in wrapper[1], "Unexpected cello octave or tempo")

    # Separate two source tokens that LilyPond reads without whitespace.
    # Padding forces the four shortened measures to survive conversion.
    edits = (
        ("g,bes' ees, d", "g, bes' ees, d", 1),
        (r'\repeat volta 2 {', "", 2),
        ("\\partial 8\n\t    bes8", "r2 r4 r8 bes8", 1),
        ("bes4.\n\t}\n\t", "bes4. s8 |\n\t", 1),
        ("f'8 | bes[", "r2 r4 r8 f'8 | bes[", 1),
        ("{bes,}>>\n\t}", "{bes,}>> s8 |", 1),
    )
    for old, new, count in edits:
        require(text.count(old) == count, f"Unexpected source sequence {old!r}")
        text = text.replace(old, new)
    writer = ly.musicxml.writer()
    wrapper = r'\score { \new Staff \with { instrumentName = "Violoncello" } { \clef "bass" \allemande } }'
    writer.parse_text(text + "\n" + wrapper)
    score = writer.musicxml(prettyprint=False).root
    require(score.tag == "score-partwise" and score.get("version") == "3.0", "Unexpected converter output")
    score.set("version", "3.1")
    parts = score.findall("part")
    require(len(parts) == 1 and parts[0].get("id") == "P1", "Expected one cello part")
    part = parts[0]
    measures = part.findall("measure")
    require([measure.get("number") for measure in measures] == [str(n) for n in range(1, 44)]
            and measures[0].findtext("attributes/divisions") == "8"
            and not score.findall(".//barline"), "Unexpected converted measure sequence")
    remove_padding(measures)
    rebar_polyphony(part, measures[24:])
    measures = part.findall("measure")
    for start, end in ((0, 16), (17, 41)):
        measures[start].set("implicit", "yes")
        measures[end].set("implicit", "yes")
        pickup = ET.Element("barline", location="left")
        ET.SubElement(pickup, "repeat", direction="forward")
        measures[start].insert(0, pickup)
        ET.SubElement(ET.SubElement(measures[end], "barline", location="right"), "repeat", direction="backward")

    for octave in score.findall(".//note/pitch/octave"):
        octave.text = str(int(octave.text) - 1)
    measures[0].insert(2, ET.Element("sound", {"tempo": "90"}))
    work = ET.Element("work")
    ET.SubElement(work, "work-number").text = "BWV 1010"
    ET.SubElement(work, "work-title").text = "Cello Suite No. 4 in E-flat major"
    score.insert(0, work)
    identification = score.find("identification")
    creator = ET.Element("creator", {"type": "composer"})
    creator.text = "Johann Sebastian Bach"
    identification.insert(0, creator)
    rights = ET.Element("rights")
    rights.text = "Public Domain"
    identification.insert(1, rights)
    ET.SubElement(identification, "source").text = "Schirmer, 1916; Andreas Scherer, Mutopia-2018/01/30-518"
    encoding = identification.find("encoding")
    encoding.remove(encoding.find("encoding-date"))
    instrument = score.find("part-list/score-part/midi-instrument")
    require(instrument.findtext("midi-name") == "cello" and instrument.findtext("midi-channel") == "1",
            "Unexpected generated MIDI instrument")
    instrument.remove(instrument.find("midi-name"))
    ET.SubElement(instrument, "midi-program").text = "43"
    return ET.tostring(score, encoding="utf-8", xml_declaration=True) + b"\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Destination .mxl path")
    score = convert(Path(__file__).with_name("mutopia-lys.zip"))
    container = (b'<?xml version="1.0" encoding="UTF-8"?>\n'
                 b'<container><rootfiles><rootfile full-path="allemande.musicxml" '
                 b'media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>\n')
    with ZipFile(parser.parse_args().output, "w") as archive:
        for name, data in [("mimetype", b"application/vnd.recordare.musicxml"),
                           ("META-INF/container.xml", container), ("allemande.musicxml", score)]:
            entry = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data, compress_type=ZIP_STORED)
