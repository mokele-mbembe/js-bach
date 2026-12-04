"""Prepare two solo violin Doubles from Mutopia #180 with python-ly 0.9.10."""

import argparse
from hashlib import sha256
from importlib.metadata import version
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZIP_STORED, ZipFile, ZipInfo

import ly.musicxml


SOURCE_SHA256 = "fe188ad8bce8c6935ad3c2f92c1657b55a9891a1cbda4c0867522683288107cc"
MOVEMENTS = (
    ("allemanda-double", "Allemanda Double", 2, "iiA", "4/4", 16, 12, 24, 380),
    ("corrente-double", "Corrente Double", 4, "ivA", "3/4", 12, 32, 80, 955),
)
CONTAINER = b'<container><rootfiles><rootfile full-path="score.xml"/></rootfiles></container>'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def prepare(archive, title, index, voice, meter, bar_ticks, midpoint, end, attack_count):
    melody = archive.read(f"partita-1-lys/{index}.ly").decode()
    writer = ly.musicxml.writer()
    writer.parse_text(melody + "\n" + r'\score { \new Staff \with { instrumentName = "Violin" } '
                      + r'{ \clef "treble" \key b\minor \time ' + meter
                      + r' \partial 16 ' + "\\" + voice + " } }")
    score = writer.musicxml(prettyprint=False).root
    require(score.tag == "score-partwise" and score.get("version") == "3.0", "Unexpected converter output")
    score.set("version", "3.1")
    heading = ET.Element("movement-title")
    heading.text = title
    score.insert(0, heading)
    parts = score.findall("part")
    require(len(parts) == 1, "Expected a single violin part")
    part = parts[0]
    measures = part.findall("measure")
    require(len(measures) == end and measures[0].findtext("attributes/divisions") == "4", "Unexpected divisions or bar count")
    attributes = measures[0].find("attributes")
    require(part.findall("measure/attributes") == [attributes], "Unexpected changes of score attributes")
    old_backup = measures[0].find("backup")
    require(part.findall("measure/backup") == [old_backup] and measures[0][-1] is old_backup
            and old_backup.findtext("duration") == str(bar_ticks), "Unexpected polyphony in monophonic Double")
    require(all(event.tag in {"note", "attributes", "backup"} for bar in measures for event in bar), "Unexpected timing event")
    notes = iter(part.findall("measure/note"))
    for bar in measures:
        part.remove(bar)

    # python-ly folds the pickups into full bars. The BGA and the locked LilyPond
    # wrappers give a sixteenth pickup, then a complementary final bar in each reprise.
    count = 0
    for pickup, first, last in (("0", 1, midpoint), ("X1", midpoint + 1, end)):
        for number in [pickup, *range(first, last + 1)]:
            length = 1 if number == pickup else bar_ticks - 1 if number == last else bar_ticks
            measure = ET.SubElement(part, "measure", {"number": str(number)})
            if length != bar_ticks:
                measure.set("implicit", "yes")
            if number == "0":
                measure.append(attributes)
            if number == pickup:
                ET.SubElement(ET.SubElement(measure, "barline", {"location": "left"}), "repeat", {"direction": "forward"})
            cursor = 0
            while cursor < length:
                note = next(notes, None)
                require(note is not None and note.find("pitch") is not None and note.findtext("voice") == "1"
                        and note.find("chord") is None and note.find("tie") is None, "Unexpected note in monophonic Double")
                duration = int(note.findtext("duration", "0"))
                require(0 < duration <= length - cursor, f"{title} crosses a rebarred measure {number}")
                cursor += duration
                count += 1
                measure.append(note)
            if number == last:
                ET.SubElement(ET.SubElement(measure, "barline", {"location": "right"}), "repeat", {"direction": "backward"})
    require(next(notes, None) is None and count == attack_count, "Unconsumed source notes")
    return ET.tostring(score, encoding="utf-8", xml_declaration=True)


def main():
    argument_parser = argparse.ArgumentParser(description=__doc__)
    directory = Path(__file__).resolve().parent
    argument_parser.add_argument("output", type=Path, default=directory, nargs="?")
    output = argument_parser.parse_args().output
    require(version("python-ly") == "0.9.10", "Install python-ly==0.9.10")
    source = directory / "mutopia-partita-lys.zip"
    require(sha256(source.read_bytes()).hexdigest() == SOURCE_SHA256, "Unexpected Mutopia archive")
    output.mkdir(parents=True, exist_ok=True)
    with ZipFile(source) as archive:
        for slug, *movement in MOVEMENTS:
            xml = prepare(archive, *movement)
            with ZipFile(output / f"{slug}.mxl", "w") as result:
                for name, data in (("META-INF/container.xml", CONTAINER), ("score.xml", xml)):
                    result.writestr(ZipInfo(name), data, compress_type=ZIP_STORED)


if __name__ == "__main__":
    main()
