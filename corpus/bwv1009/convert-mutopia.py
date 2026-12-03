"""Prepare selected BWV 1009 movements from Mutopia #890 using python-ly 0.9.10."""

import argparse
from hashlib import sha256
from importlib.metadata import version
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZIP_STORED, ZipFile, ZipInfo

import ly.musicxml


ARCHIVE_SHA256 = "1f00f5807dd93b36a866433d546889565ee93fc4988bb36320f34d81e6cd08c9"
ROOT = "cellosuite3-lys"
MOVEMENTS = {
    "prelude": (1, 120, 90, 24),
    "allemande": (2, 60, 27, 128),
    "gigue": (6, 97.5, 111, 12),
    "bourree": (5, 150, 56, 8),
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def replace_once(text, old, replacement):
    require(text.count(old) == 1, f"Unexpected LilyPond fragment: {old!r}")
    return text.replace(old, replacement)


def prepare_lilypond(kind, text):
    if kind == "prelude":
        return replace_once(text, "c'8" + r'^\markup { \huge "Prelude." }', "c'8")
    opener = r"\repeat volta 2 {"
    require(text.count(opener) == 2, "Expected two written reprises")
    # Retain the grouping of the source's music expressions while deferring the
    # placement of repeat barlines until both pickup bars have been unpadded.
    text = text.replace(opener, "{")
    if kind == "allemande":
        text = replace_once(text, r'\partial 16*3 g16^\markup { \huge "Allemande." } a b',
                            "r2. r16 g16 a b")
        text = replace_once(text, "d'16[ e' fis']", "r2. r16 d'16[ e' fis']")
        closing = "4 r16 \n    }"
        require(text.count(closing) == 2, "Expected a closing sixteenth rest in both reprises")
        return text.replace(closing, "4 r16 s16*3\n    }")
    text = replace_once(text, r'\partial 8 g8^\markup { \huge "Gigue." }', "r4 g8")
    text = replace_once(text, "g8 d b, g,4 \n    }", "g8 d b, g,4 s8\n    }")
    text = replace_once(text, "d'16( c') b16( c') a", "r4 d'16( c') b16( c') a")
    return replace_once(text, r"<<{c'4} \\ {c,} \\ {e} \\ {g,}>>" + "\n    }",
                        r"<<{c'4} \\ {c,} \\ {e} \\ {g,}>>" + " s8\n    }")


def remove_terminal(bar, tag, duration):
    last = bar[-1]
    require(last.tag == tag and last.findtext("duration") == str(duration),
            f"Unexpected {tag} in emitted bar {bar.get('number')}")
    bar.remove(last)


def span(bar):
    cursor = length = 0
    for event in bar:
        duration = int(event.findtext("duration", "0"))
        if event.tag == "backup":
            cursor -= duration
        elif event.tag == "forward" or event.tag == "note" and event.find("chord") is None:
            cursor += duration
        require(cursor >= 0, f"Invalid cursor in emitted bar {bar.get('number')}")
        length = max(length, cursor)
    return length, cursor


def restore_reprise(measures, first, last, padding, complement, duration, opening_backup=None):
    opening, closing = measures[first - 1], measures[last - 1]
    temporary = opening.findall("note")[:len(padding)]
    require([(int(note.findtext("duration")), note.find("rest") is not None) for note in temporary]
            == [(value, True) for value in padding], f"Unexpected pickup padding at emitted bar {first}")
    require(not opening.findall("forward"), f"Unexpected pickup forward at emitted bar {first}")
    if opening_backup is not None:
        remove_terminal(opening, "backup", opening_backup)
    require(not opening.findall("backup"), f"Unexpected remaining pickup backups at emitted bar {first}")
    for rest in temporary:
        opening.remove(rest)
    remove_terminal(closing, "forward", complement)
    require(span(opening) == (duration, duration), f"Unexpected pickup length at emitted bar {first}")
    require(span(closing)[0] == span(closing)[1], f"Unexpected closing cursor at emitted bar {last}")
    opening.set("implicit", "yes")
    closing.set("implicit", "yes")
    start = ET.Element("barline", {"location": "left"})
    ET.SubElement(start, "repeat", {"direction": "forward"})
    opening.insert(0, start)
    ET.SubElement(ET.SubElement(closing, "barline", {"location": "right"}), "repeat", {"direction": "backward"})
    return opening, closing


def restore_measures(kind, part, emitted, meter):
    measures = part.findall("measure")
    require([m.get("number") for m in measures] == [str(n) for n in range(1, emitted + 1)],
            f"Unexpected emitted bar sequence for {kind}")
    require(not part.findall("measure/barline"), "Unexpected generated barlines")
    short = {}
    if kind == "prelude":
        remove_terminal(measures[0], "backup", 24)
        blank_numbers = [78, 90]
        ET.SubElement(ET.SubElement(measures[88], "barline", {"location": "right"}), "bar-style").text = "light-heavy"
    elif kind == "allemande":
        blank_numbers = []
        # The first reprise's second two-voice half-bar and following
        # single-voice half-bar form one bar in the BGA plate, p. 70.
        first, second = measures[7:9]
        require(span(first) == span(second) == (64, 64) and all(e.tag == "note" for e in second),
                "Unexpected Allemande split bar layout")
        first.extend(second)
        part.remove(second)
        for start, end, backup in [(1, 14, 128), (15, 27, None)]:
            opening, closing = restore_reprise(measures, start, end, [96, 8], 8, 24, backup)
            short.update({opening: 24, closing: 104})
    else:
        blank_numbers = [54]
        for start, end, backup in [(1, 49, 12), (50, 111, None)]:
            opening, closing = restore_reprise(measures, start, end, [8], 4, 4, backup)
            short.update({opening: 4, closing: 8})
    for number in blank_numbers:
        blank = measures[number - 1]
        require(not len(blank), f"Expected empty emitted bar {number}")
        part.remove(blank)
    for new_number, measure in enumerate(part.findall("measure"), 1):
        require(span(measure)[0] == short.get(measure, meter), f"Unexpected extent in emitted bar {measure.get('number')}")
        measure.set("number", str(new_number))


def convert_cello(text, kind):
    writer = ly.musicxml.writer()
    writer.parse_text(text + "\n" + r'\score { \new Staff \with { instrumentName = "Violoncello" } { \clef "bass" '
                      + "\\" + kind + " } }")
    score = writer.musicxml(prettyprint=False).root
    require(score.tag == "score-partwise" and score.get("version") == "3.0", "Unexpected output format")
    parts = score.findall("part")
    require(len(parts) == 1 and parts[0].get("id") == "P1", "Expected one cello part")
    return score, parts[0]


def printed_direction(measure, text):
    direction = ET.Element("direction")
    ET.SubElement(ET.SubElement(direction, "direction-type"), "words").text = text
    repeat_barline = measure.find("barline")
    measure.insert(list(measure).index(repeat_barline) + 1, direction)
    return direction


def restore_lower_stop(measure):
    # The original lower voice enters at the start of Bourrée I m. 4
    # as a C2–G2 quarter-note double-stop followed by a quarter spacer.
    require(span(measure) == (8, 8) and not measure.findall("backup")
            and [(note.findtext("pitch/step"), note.findtext("duration")) for note in measure.findall("note")[:4]]
            == [(step, "1") for step in ("F", "E", "D", "E")],
            "Unexpected upper voice at the lower double-stop")
    ET.SubElement(ET.SubElement(measure, "backup"), "duration").text = "8"
    for step, chord in [("C", False), ("G", True)]:
        note = ET.SubElement(measure, "note")
        if chord:
            ET.SubElement(note, "chord")
        pitch = ET.SubElement(note, "pitch")
        ET.SubElement(pitch, "step").text = step
        ET.SubElement(pitch, "octave").text = "2"
        ET.SubElement(note, "duration").text = "2"
        ET.SubElement(note, "voice").text = "2"
        ET.SubElement(note, "type").text = "quarter"
    ET.SubElement(ET.SubElement(measure, "forward"), "duration").text = "6"


def prepare_bourree(text):
    key_change = "    \\pageBreak\n    \\key g \\minor\n"
    require(text.count(key_change) == 1, "Unexpected boundary between the two Bourrées")
    first, second = text.split(key_change)
    first += "}\n"
    second = (r'\version "2.18.2"' + "\n"
              + r'bourree = { \time 2/2 \set Staff.midiInstrument = "cello" \key g \minor ' + "\n" + second)
    first_edits = [
        (r'\partial 4 e8^\markup { \huge "Bourree I." } f', "r2 r4 e8 f"),
        ("b8 c' d'4 b8 g", "r2 r4 b8 c' d'4 b8 g"),
        ("d4 fis g4 d g, \n", "d4 fis g4 d g, s4\n"),
        (r'<<{b4} \\ {g,} \\ {d}>>', "<b g, d>4"),
        (r'<<{c2.} \\ {c,}>>', "<c c,>2. s4"),
        (r'<< { f8( e d e) } \\ { <c, g,>4 s4 } >>', "f8( e d e)"),
    ]
    second_edits = [
        (r"""c'8_\markup { \italic "piano" }^\markup { \huge "Bourree II." } d'""", "r2 r4 c'8 d'"),
        (r'ees2.^\trill', r'ees2.^\trill s4'),
        ("ees8 f g4 g8 f", "r2 r4 ees8 f g4 g8 f"),
        (r"""<<{c2.} \\ {c,_\markup { \center-align { "Bourree I." "da Capo" } }}>>""", "<c c,>2. s4"),
        (r'a^\markup { \flat } bes4', "a bes4"),
    ]
    versions = []
    for half, edits in [(first, first_edits), (second, second_edits)]:
        for old, new in edits:
            half = replace_once(half, old, new)
        start, close = "    \\repeat volta 2 { \n", "    }\n"
        require(half.count(start) == half.count(close) == 2, "Expected two reprise blocks")
        versions.append(half.replace(start, "").replace(close, ""))
    return versions


def convert_bourree(text, emitted, duration):
    first, second = prepare_bourree(text)
    score, part = convert_cello(first, "bourree")
    second_part = convert_cello(second, "bourree")[1]
    sections = part.findall("measure"), second_part.findall("measure")
    short = []
    for bars, length in zip(sections, [30, 26]):
        require([m.get("number") for m in bars] == [str(n) for n in range(1, length + 1)]
                and not any(m.findall("barline") for m in bars), "Unexpected Bourrée bar sequence")
        for start, end, backup in [(1, 9, 8), (10, length, None)]:
            opening, closing = restore_reprise(bars, start, end, [4, 2], 2, 2, backup)
            short.extend([(opening, 2), (closing, 6)])
    left, right = sections
    restore_lower_stop(left[4])
    flat = right[4].findall("note")[-1]
    require(flat.findtext("pitch/step") == "A" and flat.findtext("pitch/octave") == "3"
            and flat.find("pitch/alter") is None and flat.find("notations") is None,
            "Unexpected editorial accidental location in Bourrée II m. 4")
    ET.SubElement(ET.SubElement(flat, "notations"), "accidental-mark", {"placement": "above"}).text = "flat"
    printed_direction(right[0], "piano")

    # The printing calls for Bourrée I da capo after II. Take both reprises
    # on the initial pass and stop after a single return through Bourrée I.
    ET.SubElement(left[-1], "sound", {"fine": "yes"})
    direction = ET.SubElement(right[-1], "direction")
    ET.SubElement(ET.SubElement(direction, "direction-type"), "words").text = "Bourrée I da capo"
    ET.SubElement(direction, "sound", {"dacapo": "yes", "time-only": "2"})
    for measure in right:
        part.append(measure)
    require(len(part.findall("measure")) == emitted, "Unexpected number of combined Bourrée bars")
    short = dict(short)
    for number, measure in enumerate(part.findall("measure"), 1):
        require(span(measure)[0] == short.get(measure, duration), f"Unexpected extent in Bourrée bar {number}")
        measure.set("number", str(number))
    return score, part


def convert(source, kind):
    require(version("python-ly") == "0.9.10", "Use python-ly 0.9.10")
    require(sha256(source.read_bytes()).hexdigest() == ARCHIVE_SHA256, "Mutopia LilyPond archive SHA-256 mismatch")
    index, tempo, emitted, meter = MOVEMENTS[kind]
    with ZipFile(source) as archive:
        text = archive.read(f"{ROOT}/cellosuite3_{index}_{kind}.ly").decode("utf-8")
        wrapper = archive.read(f"{ROOT}/cellosuite3.ly").decode("utf-8")
        require(r'\score { { \clef "bass" \transpose c c { ' + "\\" + kind + " } }" in wrapper,
                "Expected the original cello wrapper without transposition")
    if kind == "bourree":
        score, part = convert_bourree(text, emitted, meter)
    else:
        score, part = convert_cello(prepare_lilypond(kind, text), kind)
        restore_measures(kind, part, emitted, meter)
    score.set("version", "3.1")
    first = part.find("measure")
    attributes = first.find("attributes")
    require(attributes is not None and not any(sound.get("tempo") for sound in score.findall(".//sound")), "Unexpected source tempo or first bar")
    first.insert(list(first).index(attributes) + 1, ET.Element("sound", {"tempo": str(tempo)}))

    work = ET.Element("work")
    ET.SubElement(work, "work-number").text = "BWV 1009"
    ET.SubElement(work, "work-title").text = "Cello Suite No. 3 in C major"
    score.insert(0, work)
    identification = score.find("identification")
    creator = ET.Element("creator", {"type": "composer"})
    creator.text = "Johann Sebastian Bach"
    identification.insert(0, creator)
    rights = ET.Element("rights")
    rights.text = "Public Domain"
    identification.insert(1, rights)
    ET.SubElement(identification, "source").text = "Bach-Gesellschaft, 1879; Stelios Samelis, Mutopia-2018/01/29-890"
    encoding = identification.find("encoding")
    encoding.remove(encoding.find("encoding-date"))
    instrument = score.find("part-list/score-part/midi-instrument")
    require(instrument.findtext("midi-name") == "cello" and instrument.findtext("midi-channel") == "1",
            "Unexpected generated MIDI instrument")
    instrument.remove(instrument.find("midi-name"))
    ET.SubElement(instrument, "midi-program").text = "43"
    return ET.tostring(score, encoding="utf-8", xml_declaration=True) + b"\n"


def write_archive(kind, output, musicxml):
    container = ('<?xml version="1.0" encoding="UTF-8"?>\n'
                 f'<container><rootfiles><rootfile full-path="{kind}.musicxml" '
                 'media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>\n')
    with ZipFile(output, "w") as archive:
        for name, data in [("mimetype", b"application/vnd.recordare.musicxml"),
                           ("META-INF/container.xml", container.encode("utf-8")),
                           (f"{kind}.musicxml", musicxml)]:
            entry = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data, compress_type=ZIP_STORED)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("movement", choices=MOVEMENTS)
    parser.add_argument("output", type=Path, help="Destination .mxl path")
    args = parser.parse_args()
    write_archive(args.movement, args.output, convert(Path(__file__).with_name("mutopia-lys.zip"), args.movement))
