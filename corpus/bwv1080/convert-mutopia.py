"""Build the BWV 1080 open scores from the pinned public-domain Mutopia engravings."""

import argparse
from importlib.metadata import version
from pathlib import Path
import re
from xml.etree import ElementTree as ET
from zipfile import ZIP_STORED, ZipFile, ZipInfo

import ly.musicxml


ROOT = Path(__file__).parent
VOICES = ("Soprano", "Alto", "Tenor", "Bass")
MOVEMENTS = {
    # Catalogue ID: (Mutopia's Roman numeral, quarter BPM, written bars, archive form)
    "contrapunctus-1": ("I", 120, 78, None),
    "contrapunctus-2": ("II", 115, 84, None),
    "contrapunctus-3": ("III", 115, 72, None),
    "contrapunctus-4": ("IV", 120, 138, None),
    "contrapunctus-9": ("IX", 110, 130, None),
    "contrapunctus-10": ("X", 110, 120, None),
    "contrapunctus-12-rectus": ("XVIII", 140, 56, "rectus"),
    "contrapunctus-12-inversus": ("XVIII", 140, 56, "inversus"),
    "contrapunctus-14": ("XIX", 120, 239, None),
}


def expand_rests(match):
    # python-ly's multimeasure rest conversion moves the last rest to the
    # following numbered bar. Spell these out with the same written duration.
    duration = "1." if match["dotted_whole"] else match["duration"]
    return " ".join(["r" + duration] * int(match["count"] or "1"))


def source_text(roman, form):
    stem = "contrapunctus" + roman
    if roman == "I":
        with ZipFile(ROOT / (stem + "-lys.zip")) as archive:
            def read(member):
                return archive.read(f"{stem}-lys/{member}.ily").decode("utf-8")

            structure = re.sub(r'^  s1\*78\s*\n  \\bar "\|\."\s*$', "", read("structure"), flags=re.M)
            parts = [re.sub(r"^\\addQuote.*$", "", read(voice.lower()), flags=re.M) for voice in VOICES]
        return "\n".join([structure, *parts]), "structure"
    if form:
        with ZipFile(ROOT / (stem + "-lys.zip")) as archive:
            text = archive.read(stem + ".ly").decode("utf-8").split("music = {", 1)[0]
    else:
        text = (ROOT / (stem + ".ly")).read_text(encoding="utf-8").split(r"\score", 1)[0]

    header = text.find(r"\header")
    if header >= 0:
        end = text.index("\n}", header) + len("\n}")
        text = text[:header] + text[end:]
    # A single named Staff already supplies the source voice's context.
    text = re.sub(r"\\new [Vv]oice\s*\{(?=\\relative)", "{", text)
    return text.replace(r"\global", ""), "global"


def staff_score(roman, form):
    source, global_name = source_text(roman, form)
    source = re.sub(r"\bR(?P<duration>[124])(?P<dotted_whole>\*3/2)?(?:\*(?P<count>\d+))?\b", expand_rests, source)
    suffix = form.title() if form else ""
    parts = [
        f'\\new Staff \\with {{ instrumentName = "{voice}" }} '
        f'{{ \\{global_name} \\clef "{voice.lower()}" \\{voice.lower()}{suffix} }}'
        for voice in VOICES
    ]
    lilypond = source + "\n\\score { \\new StaffGroup <<\n" + "\n".join(parts) + "\n>> }"
    writer = ly.musicxml.writer()
    writer.parse_text(lilypond)
    score = writer.musicxml(prettyprint=False).root
    if score.tag != "score-partwise" or score.get("version") != "3.0":
        raise ValueError("Unexpected python-ly output")
    return score


def clean_measure(measure):
    cursor = 0
    elements = list(measure)
    for index, element in enumerate(elements):
        duration = int(element.findtext("duration", "0"))
        if element.tag == "backup":
            if cursor - duration < 0:
                tail = elements[index + 1:]
                if any(entry.tag in ("note", "forward") for entry in tail):
                    raise ValueError(f"Unexpected cursor reset before notes in m. {measure.get('number')}")
                measure.remove(element)
                continue
            cursor -= duration
        elif element.tag == "forward" or element.tag == "note" and element.find("chord") is None:
            cursor += duration


def normalize(score, movement, roman, form, tempo, bars):
    score.set("version", "4.0")
    title = ET.Element("movement-title")
    if roman == "XVIII":
        title.text = "Contrapunctus 12 " + form
    elif roman == "XIX":
        title.text = "Contrapunctus 14 / Fuga a 3 Soggetti"
    else:
        title.text = f"Contrapunctus {movement.removeprefix('contrapunctus-')}"
    for element in list(score):
        if element.tag not in {"part-list", "part"}:
            score.remove(element)
    score.insert(0, title)
    identification = ET.Element("identification")
    ET.SubElement(identification, "creator", type="composer").text = "Johann Sebastian Bach"
    ET.SubElement(identification, "rights").text = "Public Domain"
    score.insert(1, identification)

    parts = score.findall("part")
    if [part.get("id") for part in parts] != ["P1", "P2", "P3", "P4"]:
        raise ValueError("Expected four independently engraved parts")
    for part in parts:
        measures = part.findall("measure")
        if len(measures) == bars + 1 and not any(
            element.tag not in {"barline", "print"} for element in measures[-1]
        ):
            for barline in measures[-1].findall("barline"):
                measures[-2].append(barline)
            part.remove(measures.pop())
        if [measure.get("number") for measure in measures] != [str(number) for number in range(1, bars + 1)]:
            raise ValueError(f"Unexpected written bars in {roman}, {form}, {part.get('id')}")
        for measure in measures:
            clean_measure(measure)
        if roman == "I":
            ET.SubElement(ET.SubElement(measures[-1], "barline", location="right"), "bar-style").text = "light-heavy"

    opening = parts[0].find("measure")
    tempo_direction = ET.Element("direction")
    ET.SubElement(tempo_direction, "sound", tempo=str(tempo))
    opening.insert(1, tempo_direction)


def write_mxl(score, path):
    container = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<container><rootfiles><rootfile full-path="score.xml" '
        'media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>\n'
    )
    xml = ET.tostring(score, encoding="utf-8", xml_declaration=True)
    with ZipFile(path, "w", compression=ZIP_STORED) as archive:
        for name, data in [("META-INF/container.xml", container), ("score.xml", xml)]:
            info = ZipInfo(name)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("movement", choices=MOVEMENTS)
    parser.add_argument("output", type=Path)
    parser.add_argument("--reference-midi", type=Path, help="Also extract the matching mirror MIDI from its source ZIP")
    args = parser.parse_args()
    if version("python-ly") != "0.9.10":
        raise ValueError("This recipe requires python-ly 0.9.10")
    roman, tempo, bars, form = MOVEMENTS[args.movement]
    score = staff_score(roman, form)
    normalize(score, args.movement, roman, form, tempo, bars)
    write_mxl(score, args.output)
    if args.reference_midi is not None:
        if not form:
            parser.error("--reference-midi is only needed for the mirror MIDI archive")
        with ZipFile(ROOT / f"contrapunctus{roman}-mids.zip") as archive:
            args.reference_midi.write_bytes(archive.read(form + ".mid"))


if __name__ == "__main__":
    main()
