"""Optional offline preparation of Mutopia #29's Adagio with python-ly 0.9.10."""

import argparse
from hashlib import sha256
from importlib.metadata import version
from io import BytesIO
from pathlib import Path
import re
from xml.etree import ElementTree as ET
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile, ZipInfo

import ly.musicxml


SOURCE_SHA256 = "5b66684bd52eb545b98e0a0714886ac6a82cc68b6c2483d21d89c3944de361ec"
MEASURE_DURATION = 96  # Three quarters at the converter's divisions=32.
PARTS = (
    ("SoloViolin", "solo_violin", "Solo Violin", "treble", "Violin"),
    ("ViolinI", "violin1", "Violin I", "treble", "Violin"),
    ("ViolinII", "violin2", "Violin II", "treble", "Violin"),
    ("Viola", "viola", "Viola", "alto", "Viola"),
    ("Continuo", "continuo", "Continuo", "bass", "Continuo"),
)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def source_text(archive, name):
    return archive.read(f"concerto-in-e-major-lys/{name}.ly").decode("utf-8")


def prepare_lilypond(archive):
    middle = source_text(archive, "score").split("% 2nd movement")[1].split("% 3rd movement")[0]
    require(re.findall(r"\\tempo 4 = (\d+)", middle) == ["60"], "Unexpected Adagio tempo")
    common = source_text(archive, "common-defs")
    require(re.search(r"timeC = \{\s*\\time 3/4", common), "Unexpected Adagio meter")
    original = re.findall(r"\\context Voice = (\w+) \{([^{}]+)\}", middle)
    require([name for name, _ in original] == [part[0] for part in PARTS], "Unexpected Adagio part order")
    definitions, staves = [], []
    for (voice, filename, name, clef, _), (_, wrapper) in zip(PARTS, original):
        definition = source_text(archive, filename + "_2")
        require(r"\key cis \minor" in wrapper and r"\timeC" in wrapper, f"Unexpected key or meter in {voice}")
        source_clef = re.findall(r'\\clef "([^"]+)"', wrapper)
        require(source_clef == ([] if clef == "treble" else [clef]), f"Unexpected clef in {voice}")
        melodies = [name for name in re.findall(r"^\s*\\(\w+)\s*$", wrapper, re.M) if name != "timeC"]
        require(len(melodies) == 1 and re.search(rf"^\s*{melodies[0]}\s*=", definition, re.M),
                f"Unexpected music declaration in {voice}")
        closing = r'\bar "||"' if voice == "SoloViolin" else r'\bar "|."'
        require(definition.count(closing) == 1, f"Unexpected closing barline for {voice}")
        definition = definition.replace(closing, "")
        if voice == "SoloViolin":
            # Convert both written lines without creating phantom physical staves.
            require(definition.count(r"\context Staff  \relative") == 2, "Unexpected solo voice wrappers")
            definition = definition.replace(r"\context Staff  \relative", r"\relative")
            polyphonic = r"<< \soloViolinCbLower \soloViolinCbUpper >>"
            require(definition.count(polyphonic) == 1, "Unexpected four-bar solo polyphony")
            definition = definition.replace(polyphonic, r"\soloViolinCbLower")
            definition, rests = re.subn(r"^    R2\. \* 6(?: \|)? *$", "    " + "r2. | " * 6, definition, flags=re.M)
            require(rests == 2, "Unexpected solo multi-measure rests")
        else:
            # python-ly drops quoted directions. A temporary dynamic retains the anchor.
            require(definition.count('-"sempre piano"') == 1 and not re.search(r"\\pp\b", definition),
                    f"Unexpected direction in {voice}")
            definition = definition.replace('-"sempre piano"', r"\pp")
        definitions.append(definition)
        staves.append(f'\\new Staff \\with {{ instrumentName = "{name}" }} '
                      f'{{ \\key cis \\minor \\time 3/4 \\clef "{clef}" \\{melodies[0]} }}')
    staves.insert(1, r'\new Staff \with { instrumentName = "Solo upper" } '
                  r'{ \key cis \minor \time 3/4 \clef "treble" \soloViolinCbUpper }')
    return "\n".join([*definitions, r"\score { <<", *staves, ">> }", ""])


def measures_in(part, backup_count):
    measures = part.findall("measure")
    require([measure.get("number") for measure in measures] == [str(n) for n in range(1, 58)],
            f"Unexpected converted measure sequence in {part.get('id')}")
    first = measures[0]
    backups = [item for measure in measures for item in measure.findall("backup")]
    require(len(backups) == backup_count and list(first)[-backup_count:] == backups and
            all(list(backup) == [backup.find("duration")] and
                backup.findtext("duration") == str(MEASURE_DURATION) for backup in backups),
            f"Unexpected converter cursor resets in {part.get('id')}")
    for backup in backups:
        first.remove(backup)
    require(first.findtext("attributes/divisions") == "32", "Unexpected divisions")
    return measures


def merge_solo_lines(main, upper):
    require(all(len(measure) == 0 for measure in upper[4:]), "Upper violin has content after the four-bar phrase")
    # Guard against silently losing a note or shifting any upper-line segment.
    expected_shapes = (
        [("forward", 96)],
        [("note", 32), ("note", 8), ("forward", 8), ("forward", 16), ("forward", 32)],
        [("forward", 96)],
        [("note", 16), ("note", 16), ("forward", 64)],
    )
    for measure, phrase, shape in zip(main[16:20], upper, expected_shapes):
        timed = [item for item in phrase if item.tag != "attributes"]
        require([(item.tag, int(item.findtext("duration"))) for item in timed] == shape,
                f"Unexpected upper violin cursor pattern in m. {measure.get('number')}")
        if not any(item.tag == "note" for item in timed):
            continue
        require(sum(int(item.findtext("duration")) for item in measure if item.tag in ("note", "forward")) == MEASURE_DURATION,
                "Lower violin line must fill the 3/4 measure")
        ET.SubElement(ET.SubElement(measure, "backup"), "duration").text = str(MEASURE_DURATION)
        for item in timed:
            if item.tag == "note":
                voice = item.find("voice")
                require(voice.text == "1", "Unexpected converter voice for the temporary staff")
                voice.text = "2"
            measure.append(item)


def normalize_part(part, declaration, index, instrument):
    part_id = f"P{index}"
    part.set("id", part_id)
    declaration.set("id", part_id)
    definition = ET.SubElement(declaration, "score-instrument", {"id": f"{part_id}-I1"})
    ET.SubElement(definition, "instrument-name").text = instrument
    if index > 1:
        directions = part.findall("measure/direction/direction-type/dynamics")
        require(len(directions) == 1 and directions[0] in part[0].findall("direction/direction-type/dynamics") and
                [item.tag for item in directions[0]] == ["pp"], f"Unexpected direction placement in {part_id}")
        kind = part[0].find("direction/direction-type")
        kind.remove(directions[0])
        ET.SubElement(kind, "words").text = "sempre piano"
    # The solo's original double bar and the accompaniment's final bar follow m. 57.
    barline = ET.SubElement(part[-1], "barline", {"location": "right"})
    ET.SubElement(barline, "bar-style").text = "light-light" if index == 1 else "light-heavy"


def convert(archive_bytes):
    require(version("python-ly") == "0.9.10", "Use python-ly 0.9.10")
    require(sha256(archive_bytes).hexdigest() == SOURCE_SHA256, "Mutopia LilyPond archive SHA-256 mismatch")
    with ZipFile(BytesIO(archive_bytes)) as archive:
        lilypond = prepare_lilypond(archive)
    writer = ly.musicxml.writer()
    writer.parse_text(lilypond)
    root = writer.musicxml(prettyprint=False).root
    require(root.tag == "score-partwise" and root.get("version") == "3.0", "Unexpected converter format")
    root.set("version", "3.1")
    work = ET.Element("work")
    ET.SubElement(work, "work-number").text = "BWV 1042"
    ET.SubElement(work, "work-title").text = "Concerto in E major"
    root.insert(0, work)
    movement_title = ET.Element("movement-title")
    movement_title.text = "Adagio"
    root.insert(1, movement_title)

    identification = root.find("identification")
    creator = ET.Element("creator", {"type": "composer"})
    creator.text = "Johann Sebastian Bach"
    identification.insert(0, creator)
    rights = ET.Element("rights")
    rights.text = "Public Domain"
    identification.insert(1, rights)
    ET.SubElement(identification, "source").text = "Bach Gesellschaft zu Leipzig, 1874; David Chan, Mutopia-2013/01/06-29"
    encoding = identification.find("encoding")
    encoding.remove(encoding.find("encoding-date"))

    parts = root.findall("part")
    part_list = root.find("part-list")
    declarations = part_list.findall("score-part")
    expected_names = [PARTS[0][2], "Solo upper", *(part[2] for part in PARTS[1:])]
    ids = [f"P{index}" for index in range(1, 7)]
    require([part.get("id") for part in parts] == [item.get("id") for item in declarations] == ids and
            [item.findtext("part-name") for item in declarations] == expected_names, "Unexpected six-part intermediate")
    measures = [measures_in(part, 1 if index == 0 else 2) for index, part in enumerate(parts)]
    merge_solo_lines(measures[0], measures[1])
    root.remove(parts.pop(1))
    part_list.remove(declarations.pop(1))
    for index, (part, declaration, (_, _, _, _, instrument)) in enumerate(zip(parts, declarations, PARTS), 1):
        normalize_part(part, declaration, index, instrument)
    first = parts[0].find("measure")
    require(first[0].tag == "attributes" and not root.findall(".//sound"), "Unexpected tempo placement")
    first.insert(1, ET.Element("sound", {"tempo": "60"}))
    return ET.tostring(root, encoding="utf-8", xml_declaration=True) + b"\n"


def write_mxl(output, score):
    container = (b'<?xml version="1.0" encoding="UTF-8"?>\n'
                 b'<container><rootfiles><rootfile full-path="adagio.musicxml" '
                 b'media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>\n')
    with ZipFile(output, "w") as archive:
        for path, data, method in (
            ("mimetype", b"application/vnd.recordare.musicxml", ZIP_STORED),
            ("META-INF/container.xml", container, ZIP_DEFLATED),
            ("adagio.musicxml", score, ZIP_DEFLATED),
        ):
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
