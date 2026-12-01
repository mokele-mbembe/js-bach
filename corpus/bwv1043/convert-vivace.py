"""Optional offline source preparation using python-ly 0.9.10."""

import argparse
from collections import Counter
from hashlib import sha256
from importlib.metadata import version
from io import BytesIO
from pathlib import Path
import re
from xml.etree import ElementTree as ET
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo

import ly.musicxml


SOURCE_SHA256 = "479aa1995fe3bc70f285cdb90987eb3c7246391ed6b846f7bae789e803af2d72"
PARTS = (
    ("SoloViolinI", "solo_violin1", "Solo Violin I", "Violin", 1),
    ("SoloViolinII", "solo_violin2", "Solo Violin II", "Violin", 2),
    ("ViolinI", "violin1", "Violin I", "Violin", 2),
    ("ViolinII", "violin2", "Violin II", "Violin", 2),
    ("Viola", "viola", "Viola", "Viola", 2),
    ("Continuo", "continuo", "Continuo", "Continuo", 2),
)
# This converter drops quoted note directions. Unused dynamics act as
# placeholders with the same anchor, then become MusicXML words again.
WORDS = {
    '-"solo"': "ff",
    '^"solo"': "fff",
    '-"tutti"': "pp",
    '^"tutti"': "ppp",
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def source_text(archive, name):
    return archive.read(f"concerto-in-d-minor-lys/{name}.ly").decode("utf-8")


def prepare_lilypond(archive):
    first_movement = source_text(archive, "score").split("% 1st movement\n")[1].split("% 2nd movement\n")[0]
    tempo = re.findall(r"\\tempo 4 = (\d+)", first_movement)
    require(tempo == ["100"], "Unexpected Vivace tempo")
    voices = re.findall(r"\\context Voice = (\w+) \{([^{}]+)\}", first_movement)
    require([name for name, _ in voices] == [part[0] for part in PARTS], "Unexpected Vivace part order")
    definitions, staves = [], []
    directions = {}
    for (voice, file, name, _, _), (_, original) in zip(PARTS, voices):
        definition = source_text(archive, f"{file}_1")
        require(definition.count(r'\bar "|."') == 1, f"Missing source closing barline in {voice}")
        require(not re.search(r"\\(?:ff|fff|pp|ppp)\b", definition), f"Placeholder collision in {voice}")
        directions[voice] = Counter({marker: definition.count(text) for text, marker in WORDS.items() if text in definition})
        for text, marker in WORDS.items():
            definition = definition.replace(text, "\\" + marker)
        definitions.append(definition)
        key = re.search(r"\\key d \\minor", original).group()
        meter = re.search(r"\\time 4/4", original).group()
        clef = re.search(r'\\clef "[^"]+"', original)
        clef_command = clef.group() if clef else r'\clef "treble"'
        melody = re.findall(r"^\s*(\\\w+)\s*$", original, re.M)
        require(len(melody) == 1 and f"{melody[0][1:]} =" in definition, f"Unexpected music assignment in {voice}")
        staves.append(f'\\new Staff \\with {{ instrumentName = "{name}" }} '
                      f'{{ {key} {meter} {clef_command} {melody[0]} }}')
    require(sum(sum(counts.values()) for counts in directions.values()) == 12, "Unexpected number of source solo/tutti marks")
    lilypond = '\n'.join([r'\version "2.16.2"', r'\header { title = "Vivace" }', *definitions,
                          r'\score { <<', *staves, '>> }', ''])
    return lilypond, tempo[0], directions


def restore_directions(part, expected):
    restored = Counter()
    text_by_marker = {marker: text for text, marker in WORDS.items()}
    for direction in part.findall("measure/direction"):
        kind = direction.find("direction-type")
        dynamics = kind.find("dynamics")
        require(dynamics is not None and len(dynamics) == 1, "Unexpected converted direction")
        marker = dynamics[0].tag
        if marker not in text_by_marker:
            require(marker in ("p", "f"), f"Unexpected dynamic {marker}")
            continue
        original = text_by_marker[marker]
        kind.remove(dynamics)
        ET.SubElement(kind, "words").text = original[2:-1]
        if original.startswith("^"):
            direction.set("placement", "above")
        restored[marker] += 1
    require(restored == expected, f"Lost or unexpected solo/tutti direction in {part.get('id')}")


def normalize_structure(part, backup_count):
    measures = part.findall("measure")
    require([m.get("number") for m in measures] == [str(n) for n in range(1, 90)], "Unexpected Vivace measure sequence")
    first, last, artificial = measures[0], measures[-2], measures[-1]
    backups = [element for measure in measures for element in measure.findall("backup")]
    require(len(backups) == backup_count and list(first)[-backup_count:] == backups,
            f"Unexpected cursor resets in {part.get('id')}")
    require(all(list(backup) == [backup.find("duration")] and backup.findtext("duration") == "16" for backup in backups),
            "Unexpected initial backup duration")
    for backup in backups:
        first.remove(backup)
    barlines = artificial.findall("barline")
    require(len(artificial) == len(barlines) <= 1 and last.find("barline") is None, "Unexpected trailing measure content")
    if barlines:
        require(barlines[0].get("location") == "right" and barlines[0].findtext("bar-style") == "light-heavy",
                "Unexpected closing barline")
        last.append(barlines[0])
    else:
        ET.SubElement(ET.SubElement(last, "barline", {"location": "right"}), "bar-style").text = "light-heavy"
    part.remove(artificial)


def convert(archive_bytes):
    require(version("python-ly") == "0.9.10", "Use python-ly 0.9.10")
    require(sha256(archive_bytes).hexdigest() == SOURCE_SHA256, "Mutopia LilyPond archive SHA-256 mismatch")
    with ZipFile(BytesIO(archive_bytes)) as archive:
        lilypond, tempo, directions = prepare_lilypond(archive)
    writer = ly.musicxml.writer()
    writer.parse_text(lilypond)
    root = writer.musicxml(prettyprint=False).root
    require(root.tag == "score-partwise" and root.get("version") == "3.0", "Unexpected converter format")
    root.set("version", "3.1")
    work = ET.Element("work")
    ET.SubElement(work, "work-number").text = "BWV 1043"
    ET.SubElement(work, "work-title").text = "Concerto in D minor"
    root.insert(0, work)
    identification = root.find("identification")
    creator = ET.Element("creator", {"type": "composer"})
    creator.text = "Johann Sebastian Bach"
    identification.insert(0, creator)
    rights = ET.Element("rights")
    rights.text = "Public Domain"
    identification.insert(1, rights)
    ET.SubElement(identification, "source").text = "Bach Gesellschaft zu Leipzig, 1874; David Chan, Mutopia-2015/09/02-3"
    encoding = identification.find("encoding")
    encoding.remove(encoding.find("encoding-date"))

    parts = root.findall("part")
    declarations = root.findall("part-list/score-part")
    part_ids = [f"P{n}" for n in range(1, 7)]
    require([part.get("id") for part in parts] == [item.get("id") for item in declarations] == part_ids,
            "Unexpected converted part declarations or order")
    for declaration, part, (voice, _, name, instrument, backup_count) in zip(declarations, parts, PARTS):
        require(declaration.findtext("part-name") == name, "Unexpected converted part name")
        inst = ET.SubElement(declaration, "score-instrument", {"id": f"{part.get('id')}-I1"})
        ET.SubElement(inst, "instrument-name").text = instrument
        restore_directions(part, directions[voice])
        normalize_structure(part, backup_count)
    first = parts[0].find("measure")
    require(first[0].tag == "attributes" and not root.findall(".//sound"), "Unexpected converted tempo placement")
    first.insert(1, ET.Element("sound", {"tempo": tempo}))
    return ET.tostring(root, encoding="utf-8", xml_declaration=True) + b"\n"


def write_mxl(output, score):
    container = (b'<?xml version="1.0" encoding="UTF-8"?>\n'
                 b'<container><rootfiles><rootfile full-path="vivace.musicxml" '
                 b'media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>\n')
    entries = [
        ("mimetype", b"application/vnd.recordare.musicxml", ZIP_STORED),
        ("META-INF/container.xml", container, ZIP_DEFLATED),
        ("vivace.musicxml", score, ZIP_DEFLATED),
    ]
    with ZipFile(output, "w") as archive:
        for path, data, method in entries:
            entry = ZipInfo(path, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data, compress_type=method, compresslevel=9)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Destination .mxl path")
    output = parser.parse_args().output
    source = Path(__file__).with_name("mutopia-lys.zip")
    write_mxl(output, convert(source.read_bytes()))
