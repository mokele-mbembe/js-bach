"""Prepare the Mutopia #518 cello Gigue with python-ly 0.9.10."""

import argparse
from hashlib import sha256
from importlib.metadata import version
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZIP_STORED, ZipFile, ZipInfo

import ly.musicxml


ARCHIVE_SHA256 = "a3352695090aa55e84037544c39a7dbef050771e16dbccbb2d40d136881a82cf"
ROOT = "bwv1010-lys"
REPRISES = ((0, 10), (11, 43))


def require(condition, message):
    if not condition:
        raise ValueError(message)


def restore_reprise(measures, start, end):
    pickup, closing = measures[start], measures[end]
    rests = pickup.findall("note")[:2]
    require([note.findtext("duration") for note in rests] == ["8", "3"]
            and all(note.find("rest") is not None for note in rests),
            f"Unexpected padding in pickup {start + 1}")
    notes = pickup.findall("note")
    require(len(notes) == 3 and notes[2].find("pitch") is not None
            and notes[2].findtext("duration") == "1", "Expected one eighth-note pickup")
    for rest in rests:
        pickup.remove(rest)
    backups = pickup.findall("backup")
    require([backup.findtext("duration") for backup in backups] == (["12"] if start == 0 else []),
            f"Unexpected pickup cursor resets at {start + 1}")
    for backup in backups:
        pickup.remove(backup)
    terminals = closing.findall("forward")
    require([forward.findtext("duration") for forward in terminals] == ["1"]
            and sum(int(note.findtext("duration")) for note in closing.findall("note")) == 11,
            f"Unexpected closing pickup complement {end + 1}")
    closing.remove(terminals[0])

    for measure, location, direction in [(pickup, "left", "forward"), (closing, "right", "backward")]:
        measure.set("implicit", "yes")
        barline = ET.Element("barline", {"location": location})
        ET.SubElement(barline, "repeat", {"direction": direction})
        if location == "right":
            measure.append(barline)
        else:
            measure.insert(0, barline)


def convert(source):
    require(version("python-ly") == "0.9.10", "Use python-ly 0.9.10")
    require(sha256(source.read_bytes()).hexdigest() == ARCHIVE_SHA256, "Mutopia LilyPond archive SHA-256 mismatch")
    with ZipFile(source) as archive:
        text = archive.read(f"{ROOT}/bwv1010_gigue.ly").decode("utf-8")
        wrapper = archive.read(f"{ROOT}/bwv1010.ly").decode("utf-8").split(r'\header { piece = "Gigue" }')
        require(len(wrapper) == 2 and wrapper[0].rstrip().endswith(
            r'\score { { \clef "bass" \transpose c c, { \gigue } }' + "\n\t" + r'\layout { %{ Use LilyPond defaults %} }')
            and r'\midi {\tempo 4. = 120}' in wrapper[1], "Unexpected original cello octave or tempo")

    # Keep one relative-pitch context for both reprises. Temporary padding gives
    # python-ly full bars to place on either side of each written repeat barline.
    edits = (
        (r'\repeat volta 2 {', '', 2),
        (r'\partial 8 ees8', 'r1 r4. ees8', 1),
        ("bes,4.~bes4\n\t}\n\t", "bes,4.~bes4 s8 |\n\t", 1),
        ("bes'8 |", "r1 r4. bes'8 |", 1),
        ("ees,4.~ees4\n\t}", "ees,4.~ees4 s8 |", 1),
    )
    for old, new, count in edits:
        require(text.count(old) == count, f"Unexpected source sequence {old!r}")
        text = text.replace(old, new)
    writer = ly.musicxml.writer()
    writer.parse_text(text + '\n' + r'\score { \new Staff \with { instrumentName = "Violoncello" } { \clef "bass" \gigue } }')
    score = writer.musicxml(prettyprint=False).root
    require(score.tag == "score-partwise" and score.get("version") == "3.0", "Unexpected output format")
    score.set("version", "3.1")
    parts = score.findall("part")
    require(len(parts) == 1 and parts[0].get("id") == "P1", "Expected one cello part")
    measures = parts[0].findall("measure")
    require([measure.get("number") for measure in measures] == [str(n) for n in range(1, 45)]
            and not score.findall(".//barline"), "Unexpected converted bar sequence")
    for start, end in REPRISES:
        restore_reprise(measures, start, end)
    require(not any(score.findall(f".//{kind}") for kind in ("backup", "forward", "rest", "grace", "chord", "sound")),
            "Unexpected remaining cursor, rest, grace, chord or sound data")
    # Apply the cello wrapper's octave displacement to all written pitches.
    for octave in score.findall(".//note/pitch/octave"):
        octave.text = str(int(octave.text) - 1)
    measures[0].insert(2, ET.Element("sound", {"tempo": "180"}))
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
                 b'<container><rootfiles><rootfile full-path="gigue.musicxml" '
                 b'media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>\n')
    # Stored entries provide identical MXL bytes across zlib versions.
    with ZipFile(parser.parse_args().output, "w") as archive:
        for name, data in [("mimetype", b"application/vnd.recordare.musicxml"),
                           ("META-INF/container.xml", container), ("gigue.musicxml", score)]:
            entry = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data, compress_type=ZIP_STORED)
