"""Rebuild BWV 1042 I and III from the locked Mutopia LilyPond archive."""

import argparse
from copy import deepcopy
from hashlib import sha256
from importlib.metadata import version
from pathlib import Path
import re
from xml.etree import ElementTree as ET
from zipfile import ZipFile, ZipInfo, ZIP_STORED

import ly.musicxml


SOURCE_SHA256 = "5b66684bd52eb545b98e0a0714886ac6a82cc68b6c2483d21d89c3944de361ec"
PARTS = (
    ("solo_violin", "soloViolin", "Solo Violin", "Violin", "treble"),
    ("violin1", "violinB", "Violin I", "Violin", "treble"),
    ("violin2", "violinC", "Violin II", "Violin", "treble"),
    ("viola", "viola", "Viola", "Viola", "alto"),
    ("continuo", "continuo", "Continuo", "Continuo", "bass"),
)
WORDS = {
    '-"Solo"': "ff",
    '^"Solo"': "fff",
    '-"(Solo)"': "ffff",
    '-"Tutti"': "ppp",
    '^"Tutti"': "pppp",
    '^"Fine"': "fp",
    '^"D.C. al fine"': "sf",
    '^"Adagio"': "sfz",
}
DYNAMICS = {value: key for key, value in WORDS.items()}
DIVISIONS = 32


def require(condition, message):
    if not condition:
        raise ValueError(message)


def source_text(archive, name):
    return archive.read(f"concerto-in-e-major-lys/{name}.ly").decode("utf-8")


def direction_words(direction):
    direction_type = direction.find("direction-type")
    dynamics = direction_type.find("dynamics")
    require(dynamics is not None and len(dynamics) == 1, "Unexpected converted direction")
    token = dynamics[0].tag
    if token in DYNAMICS:
        original = DYNAMICS[token]
        direction_type.remove(dynamics)
        ET.SubElement(direction_type, "words").text = original[2:-1]
        if original.startswith("^"):
            direction.set("placement", "above")
    else:
        require(token in ("p", "pp", "f"), f"Unexpected dynamic {token}")


def convert_line(definitions, name, meter, clef):
    """Convert one monophonic variable, repairing only verified converter cursor artifacts."""
    require(re.search(rf"^{name}\s*=", definitions, re.M), f"Missing definition {name}")
    for token in DYNAMICS:
        require(not re.search(rf"\\{token}\b", definitions), f"Direction collision {token}")
    for original, token in WORDS.items():
        definitions = definitions.replace(original, "\\" + token)
    definitions = definitions.replace(r'\version "2.16.0"', '')
    definitions = definitions.replace(r'\context Staff  \relative', r'\relative')
    definitions = definitions.replace(r'\noBeam', '')
    definitions = definitions.replace(r'\set Staff.fontSize = #-1', '')
    writer = ly.musicxml.writer()
    writer.parse_text(f'\\version "2.16.0"\n{definitions}\n'
                      f'\\score {{ \\new Staff {{ \\key e \\major \\time {meter} \\clef "{clef}" \\{name} }} }}\n')
    parts = writer.musicxml(prettyprint=False).root.findall("part")
    require(len(parts) == 1, f"Unexpected multiple staves for {name}")
    part = parts[0]
    first = part.find("measure")
    attribute = first.find("attributes")
    divisions = int(attribute.findtext("divisions"))
    require(DIVISIONS % divisions == 0, f"Non-integral division grid for {name}")
    numerator, denominator = map(int, meter.split("/"))
    bar = DIVISIONS * 4 * numerator // denominator
    factor = DIVISIONS // divisions
    first.remove(attribute)
    backups = part.findall(".//backup")
    require(len(backups) == 1 and backups[0] is first[-1] and len(backups[0]) == 1 and
            backups[0].findtext("duration") == str(bar // factor), f"Unexpected cursor reset in {name}")
    first.remove(backups[0])
    measures, cursor = [], 0
    last_note_onset = -1
    for old in part.findall("measure"):
        for element in old:
            if element.tag == "barline":
                continue
            if element.tag == "direction":
                require(element.find("offset") is None, f"Unexpected converted direction offset in {name}")
                while len(measures) <= cursor // bar:
                    measures.append([])
                direction_words(element)
                measures[cursor // bar].append(element)
                continue
            require(element.tag in ("forward", "note"), f"Unexpected {element.tag} in {name}")
            duration = element.find("duration")
            require(duration is not None, f"Missing {element.tag} duration in {name}")
            ticks = int(duration.text) * factor
            require(ticks > 0, f"Nonpositive duration in {name}")
            if element.tag == "note" and element.find("rest") is None:
                chord = element.find("chord") is not None
                onset = last_note_onset if chord else cursor
                require(onset >= 0 and onset % bar + ticks <= bar, f"Pitched note crosses barline in {name}")
                while len(measures) <= onset // bar:
                    measures.append([])
                duration.text = str(ticks)
                measures[onset // bar].append(element)
                if not chord:
                    cursor += ticks
                    last_note_onset = onset
            else:
                distributed = ticks
                while distributed:
                    while len(measures) <= cursor // bar:
                        measures.append([])
                    amount = min(distributed, bar - cursor % bar)
                    if amount == ticks and element.tag == "note":
                        duration.text = str(ticks)
                        measures[cursor // bar].append(element)
                    else:
                        forward = ET.Element("forward")
                        ET.SubElement(forward, "duration").text = str(amount)
                        measures[cursor // bar].append(forward)
                    last_note_onset = cursor
                    cursor += amount
                    distributed -= amount
    require(cursor == len(measures) * bar, f"Partial written bar in {name}")
    return measures


def polyphony(definitions, name, meter, clef, count):
    lower = convert_line(definitions, name + "Lower", meter, clef)
    upper = convert_line(definitions, name + "Upper", meter, clef)
    require(len(lower) == len(upper) == count, f"Unaligned written voices in {name}")
    numerator, denominator = map(int, meter.split("/"))
    bar = DIVISIONS * 4 * numerator // denominator
    merged = []
    for lower_bar, upper_bar in zip(lower, upper):
        for voice, events in (("1", lower_bar), ("2", upper_bar)):
            for note in (element for element in events if element.tag == "note"):
                field = note.find("voice")
                if field is None:
                    index = list(note).index(note.find("duration")) + 1
                    field = ET.Element("voice")
                    note.insert(index, field)
                field.text = voice
        backup = ET.Element("backup")
        ET.SubElement(backup, "duration").text = str(bar)
        merged.append(lower_bar + [backup] + upper_bar)
    return merged


def assignments(definitions, name, suffixes):
    body = re.search(rf"^{name}\s*=\s*{{(.*?)^}}", definitions, re.M | re.S)
    require(body is not None, f"Missing {name} score block")
    variables = re.findall(r"\\([A-Za-z]+)", body.group(1))
    require([token for token in variables if token != "bar"] == list(suffixes), f"Unexpected form in {name}")


def movement_one(definitions, name, clef):
    def line(suffix):
        return convert_line(definitions, name + suffix, "2/2", clef)

    if name == "continuoB":
        written = ["aMain", "aLastbarB", "b", "cLower", "cUpper"]
        assignments(definitions, name, [name + token for token in written])
        assignments(definitions, name + "Midi", [name + token for token in [*written, "aMain", "aLastbarC"]])
        a = line("aMain")
        a_first = line("aLastbarB")
        a_return = line("aLastbarC")
        b = line("b") + polyphony(definitions, name + "c", "2/2", clef, 2)
    else:
        written = ["a", "b", "cLower", "cUpper", "d"] if name == "soloViolinB" else ["a", "b"]
        assignments(definitions, name, [name + token for token in written])
        assignments(definitions, name + "Midi", [name + token for token in [*written, "a"]])
        a = line("a")
        a_first = [a.pop()]
        a_return = deepcopy(a_first)
        b = line("b")
        if name == "soloViolinB":
            b += polyphony(definitions, name + "c", "2/2", clef, 7) + line("d")
    require(len(a) == 51 and len(a_first) == len(a_return) == 1 and len(b) == 70, f"Unexpected Allegro structure in {name}")
    return a + a_first + a_return + b


def movement_three(definitions, name, clef):
    # The refrains share a body without an independent pitch reference. The converter treats a
    # referenced body as absolute when it is nested inside \relative.
    # Inline the source tokens while preserving the surrounding relative scope.
    shared = re.search(rf"^{name}ThemeBody\s*=\s*{{(.*?)^}}", definitions, re.M | re.S)
    require(shared is not None, f"Missing written refrain body for {name}")
    definitions, replacements = re.subn(rf"\\{name}ThemeBody\b", lambda _: shared.group(1), definitions)
    require(replacements == (5 if name == "continuoD" else 2), f"Unexpected refrain count in {name}")

    def line(suffix):
        return convert_line(definitions, name + suffix, "3/8", clef)
    if name == "soloViolinD":
        measures = (line("ThemeB") + line("a") + line("ThemeC") + line("b") + line("ThemeC") +
                    polyphony(definitions, name + "c", "3/8", clef, 16) + line("ThemeC") + line("d") + line("ThemeC"))
    else:
        measures = line("")
    require(len(measures) == 160, f"Unexpected Allegro assai structure in {name}: {len(measures)}")
    return measures


def attrs(parent, meter, clef):
    attributes = ET.SubElement(parent, "attributes")
    ET.SubElement(attributes, "divisions").text = str(DIVISIONS)
    key = ET.SubElement(attributes, "key")
    ET.SubElement(key, "fifths").text = "4"
    ET.SubElement(key, "mode").text = "major"
    beats, beat_type = meter.split("/")
    time = ET.SubElement(attributes, "time")
    ET.SubElement(time, "beats").text = beats
    ET.SubElement(time, "beat-type").text = beat_type
    clef_element = ET.SubElement(attributes, "clef")
    sign, line = {"treble": ("G", "2"), "alto": ("C", "3"), "bass": ("F", "4")}[clef]
    ET.SubElement(clef_element, "sign").text = sign
    ET.SubElement(clef_element, "line").text = line


def barline(parent, location, ending=None, style=None):
    element = ET.SubElement(parent, "barline", {"location": location})
    if style:
        ET.SubElement(element, "bar-style").text = style
    if ending:
        number, type_ = ending
        ET.SubElement(element, "ending", {"number": number, "type": type_})


def convert(archive, movement):
    first_movement = movement == 1
    chapter, meter, title, prepare = (("B", "2/2", "Allegro", movement_one) if first_movement else
                                       ("D", "3/8", "Allegro assai", movement_three))
    score_source = source_text(archive, "score")
    require(re.findall(r'copyright\s*=\s*"([^"]+)"', source_text(archive, "header")) == ["Public Domain"],
            "Missing original licence")
    require(re.findall(r"\\tempo 4 = (\d+)", score_source) == ["110", "60", "110"], "Unexpected source tempos")
    require(f"\\time {meter}" in source_text(archive, "common-defs"), f"Missing {meter} in source")
    music = ET.Element("score-partwise", {"version": "3.1"})
    work = ET.SubElement(music, "work")
    ET.SubElement(work, "work-number").text = "BWV 1042"
    ET.SubElement(work, "work-title").text = "Violin Concerto in E major"
    ET.SubElement(music, "movement-title").text = title
    identification = ET.SubElement(music, "identification")
    ET.SubElement(identification, "creator", {"type": "composer"}).text = "Johann Sebastian Bach"
    ET.SubElement(identification, "rights").text = "Public Domain"
    ET.SubElement(identification, "source").text = "Bach Gesellschaft zu Leipzig, 1874; David Chan, Mutopia-2013/01/06-29"
    part_list = ET.SubElement(music, "part-list")
    for index, (stem, var, name, instrument, clef) in enumerate(PARTS, 1):
        definitions = source_text(archive, f"{stem}_{movement}")
        identifier = f"P{index}"
        decl = ET.SubElement(part_list, "score-part", {"id": identifier})
        ET.SubElement(decl, "part-name").text = name
        inst = ET.SubElement(decl, "score-instrument", {"id": f"{identifier}-I1"})
        ET.SubElement(inst, "instrument-name").text = instrument
        part = ET.SubElement(music, "part", {"id": identifier})
        measures = prepare(definitions, var + chapter, clef)
        for ordinal, events in enumerate(measures, 1):
            # Both m. 52 variants retain the BGA measure number.
            number = str(ordinal)
            if first_movement and ordinal > 52:
                number = "52b" if ordinal == 53 else str(ordinal - 1)
            measure = ET.SubElement(part, "measure", {"number": number})
            if ordinal == 1:
                attrs(measure, meter, clef)
                if index == 1:
                    ET.SubElement(measure, "sound", {"tempo": "110"})
            if first_movement and ordinal in (52, 53):
                ending = str(ordinal - 51)
                barline(measure, "left", ending=(ending, "start"))
                measure.extend(events)
                if index == 1 and ordinal == 53:
                    ET.SubElement(measure, "sound", {"fine": "yes"})
                barline(measure, "right", ending=(ending, "stop"), style="light-light")
            else:
                measure.extend(events)
                if ordinal == len(measures):
                    if first_movement and index == 1:
                        ET.SubElement(measure, "sound", {"dacapo": "yes"})
                    barline(measure, "right", style="light-heavy")
    return ET.tostring(music, encoding="utf-8", xml_declaration=True) + b"\n"


def write_mxl(path, score):
    container = (b'<?xml version="1.0" encoding="UTF-8"?>\n'
                 b'<container><rootfiles><rootfile full-path="score.musicxml" '
                 b'media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>\n')
    # Store raw XML for exact cross-zlib reproduction.
    with ZipFile(path, "w") as archive:
        for name, data in (("mimetype", b"application/vnd.recordare.musicxml"),
                           ("META-INF/container.xml", container), ("score.musicxml", score)):
            entry = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data, compress_type=ZIP_STORED)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Destination directory for the two .mxl files")
    args = parser.parse_args()
    require(version("python-ly") == "0.9.10", "Use python-ly 0.9.10")
    original = Path(__file__).with_name("mutopia-lys.zip")
    require(sha256(original.read_bytes()).hexdigest() == SOURCE_SHA256, "Mutopia LilyPond archive SHA-256 mismatch")
    with ZipFile(original) as archive:
        for number, file in ((1, "allegro.mxl"), (3, "allegro-assai.mxl")):
            write_mxl(args.output / file, convert(archive, number))
