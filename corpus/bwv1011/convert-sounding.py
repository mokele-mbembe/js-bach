"""Prepare BWV 1011 Sarabande and Gigue from Mutopia's sounding-pitch edition."""

import argparse
from hashlib import sha256
from importlib.metadata import version
from pathlib import Path
import re
from xml.etree import ElementTree as ET
from zipfile import ZIP_STORED, ZipFile, ZipInfo

import ly.musicxml


SOURCE_SHA256 = "b1774e700cb093875694c968fcd97a0ea4c33fac97d0607cf89c1a52a4c35fbf"
ROOT = "bwv1011_transposed-lys"
MOVEMENTS = {
    "sarabande": {"member": "bwv-1011-4_transposed.ly", "bars": 20, "split": 8,
                  "unit": "4", "bpm": 50, "quarter_bpm": 50},
    "gigue": {"member": "bwv-1011-6_transposed.ly", "bars": 74, "split": 25,
              "unit": "4.", "bpm": 80, "quarter_bpm": 120},
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def replace_exact(text, old, new, expected=1):
    require(text.count(old) == expected, f"Unexpected source sequence {old!r}")
    return text.replace(old, new)


def lilypond_text(name, archive, config):
    text = archive.read(f"{ROOT}/{config['member']}").decode("utf-8")
    wrapper = archive.read(f"{ROOT}/bwv1011_transposed.ly").decode("utf-8")
    selector = r'\score { { \clef "bass" \transpose c c { ' + "\\" + name + " } }"
    require(wrapper.count(selector) == 1, "Expected the untransposed, bass-clef cello wrapper")
    block = wrapper.split(selector)[1].split(r"\score")[0]
    pace = rf"\midi {{\tempo {config['unit']} = {config['bpm']}"
    require(pace in block.replace("{ ", "{"), "Unexpected source MIDI tempo")
    # Convert the sequential material in a single relative-pitch context.
    text, count = re.subn(r"(?m)^\s*\\repeat volta 2\s*{[ \t]*\n", "", text)
    require(count == 2, "Expected two reprise openings")
    text, count = re.subn(r"(?m)^[ \t]+}[ \t]*\n", "", text)
    require(count == 2, "Expected two reprise closings")
    if name == "gigue":
        text = replace_exact(text, r"\partial 8 g8 |", "r4 g8 |")
        text = replace_exact(text, "es,4  % 24", "es,4 s8 | % 24")
        text = replace_exact(text, "es'8 | % 0", "r4 es'8 | % 0")
        text = replace_exact(text, "c,4  % 72", "c,4 s8 | % 72")
        text = replace_exact(text, r"-\prallprall", "", 2)
    return text + "\n" + r'\score { \new Staff \with { instrumentName = "Violoncello" } { \clef "bass" ' + "\\" + name + " } }"


def remove_cursor_padding(measure, tag, durations):
    additions = measure.findall(tag)
    require([node.findtext("duration") for node in additions] == durations
            and all(len(node) == 1 for node in additions), f"Unexpected {tag} in bar {measure.get('number')}")
    for node in additions:
        measure.remove(node)


def repeat(measure, location, direction):
    barline = ET.Element("barline", {"location": location})
    ET.SubElement(barline, "repeat", {"direction": direction})
    if location == "left":
        measure.insert(0, barline)
    else:
        measure.append(barline)


def restore_gigue(measures):
    for index in (0, 25):
        measure = measures[index]
        notes = measure.findall("note")
        require(len(notes) == 2 and notes[0].find("rest") is not None
                and notes[1].find("pitch") is not None
                and [n.findtext("duration") for n in notes] == ["8", "4"], f"Unexpected pickup in bar {index + 1}")
        measure.remove(notes[0])
        measure.set("implicit", "yes")
    for index in (24, 73):
        measure = measures[index]
        require([n.findtext("duration") for n in measure.findall("note")] == ["8"],
                f"Unexpected shortened end of reprise in bar {index + 1}")
        remove_cursor_padding(measure, "forward", ["4"])
        measure.set("implicit", "yes")
    # python-ly lacks prallprall. Keep the source ornament without substituting a short mordent.
    for index, alter in [(56, "-1"), (57, None)]:
        notes = measures[index].findall("note")
        require(len(notes) == 1 and notes[0].findtext("pitch/step") == "E"
                and notes[0].findtext("pitch/alter") == alter and notes[0].findtext("duration") == "12",
                f"Unexpected source ornament anchor in bar {index + 1}")
        note = notes[0]
        notation = note.find("notations")
        if notation is None:
            notation = ET.SubElement(note, "notations")
        ET.SubElement(ET.SubElement(notation, "ornaments"), "other-ornament").text = "prallprall"


def convert(name, archive):
    config = MOVEMENTS[name]
    writer = ly.musicxml.writer()
    writer.parse_text(lilypond_text(name, archive, config))
    score = writer.musicxml(prettyprint=False).root
    require(score.tag == "score-partwise" and score.get("version") == "3.0", "Unexpected output format")
    score.set("version", "3.1")
    parts = score.findall("part")
    require(len(parts) == 1 and parts[0].get("id") == "P1", "Expected one cello part")
    measures = parts[0].findall("measure")
    require([m.get("number") for m in measures] == [str(n) for n in range(1, config["bars"] + 1)]
            and not score.findall(".//barline"), "Unexpected converted bar sequence")
    remove_cursor_padding(measures[0], "backup", ["6" if name == "sarabande" else "12"])
    if name == "gigue":
        restore_gigue(measures)
    require(not any(score.findall(f".//{kind}") for kind in ("backup", "forward", "rest", "grace", "chord", "sound")),
            "Unexpected remaining cursor, rest, grace, chord or sound data")
    for start, end in [(0, config["split"] - 1), (config["split"], len(measures) - 1)]:
        repeat(measures[start], "left", "forward")
        repeat(measures[end], "right", "backward")

    measures[0].insert(2, ET.Element("sound", {"tempo": str(config["quarter_bpm"])}))
    work = ET.Element("work")
    ET.SubElement(work, "work-number").text = "BWV 1011"
    ET.SubElement(work, "work-title").text = "Cello Suite No. 5 in C minor"
    score.insert(0, work)
    movement = ET.Element("movement-title")
    movement.text = name.title()
    score.insert(1, movement)
    identification = score.find("identification")
    creator = ET.Element("creator", {"type": "composer"})
    creator.text = "Johann Sebastian Bach"
    identification.insert(0, creator)
    rights = ET.Element("rights")
    rights.text = "Public Domain"
    identification.insert(1, rights)
    ET.SubElement(identification, "source").text = "Werner Icking; Sébastien Manen / Mutopia-2018/03/31-2215, sounding-pitch edition"
    encoding = identification.find("encoding")
    encoding.remove(encoding.find("encoding-date"))
    instrument = score.find("part-list/score-part/midi-instrument")
    require(instrument.findtext("midi-name") == "cello" and instrument.findtext("midi-channel") == "1",
            "Unexpected generated MIDI instrument")
    instrument.remove(instrument.find("midi-name"))
    ET.SubElement(instrument, "midi-program").text = "43"
    return ET.tostring(score, encoding="utf-8", xml_declaration=True) + b"\n"


def write_package(name, output, score):
    container = (f'<?xml version="1.0" encoding="UTF-8"?>\n'
                 f'<container><rootfiles><rootfile full-path="{name}.musicxml" '
                 'media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>\n').encode()
    with ZipFile(output, "w") as archive:
        for filename, data in [("mimetype", b"application/vnd.recordare.musicxml"),
                               ("META-INF/container.xml", container), (f"{name}.musicxml", score)]:
            entry = ZipInfo(filename, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data, compress_type=ZIP_STORED)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("movement", choices=MOVEMENTS)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    source = Path(__file__).with_name("mutopia-sounding-lys.zip")
    require(version("python-ly") == "0.9.10", "Use python-ly 0.9.10")
    require(sha256(source.read_bytes()).hexdigest() == SOURCE_SHA256, "Mutopia LilyPond archive SHA-256 mismatch")
    with ZipFile(source) as archive:
        write_package(args.movement, args.output, convert(args.movement, archive))
