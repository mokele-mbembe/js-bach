"""Emit three-staff organ MusicXML for BWV 603 from the locked LilyPond transcription of BGA XXV/2, pp. 6-7.
No note, tie, pitch, or duration is inferred from MIDI.
"""
import argparse, re, subprocess
from fractions import Fraction as F
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZipFile, ZipInfo

VOICES = ["sopran", "alt", "tenor", "tenorTwo", "pedal"]
TOTAL = F(49, 2)
PICKUP = F(1, 2)

p = argparse.ArgumentParser(description=__doc__)
p.add_argument("output", type=Path)
p.add_argument("--root", type=Path, default=Path(__file__).parent)
p.add_argument("--lilypond", type=Path)
p.add_argument("--write-events", action="store_true")
a = p.parse_args()
root = a.root
snapshot = root / "bwv603.events"

if a.lilypond:
    lp = a.lilypond.resolve()
    assert subprocess.check_output([lp, "--version"], text=True).splitlines()[0].startswith("GNU LilyPond 2.26.0 ")
    with TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        source_text = (root / "bwv603.ly").read_text()
        defs = re.split(r"(?m)^\\score\s*\{", source_text, maxsplit=1)[0]
        extract = r'''
#(define (inspect-note music depth)
 (let* ((kind (ly:music-property music 'name)) (moment (ly:music-length music))
 (duration (/ (ly:moment-main-numerator moment) (ly:moment-main-denominator moment)))
 (pitch (ly:music-property music 'pitch)) (written (ly:music-property music 'duration))
 (marks (ly:music-property music 'articulations)))
 (format #t "EVENT ~a ~a ~a ~a ~s ~s~%" depth kind duration (if (ly:pitch? pitch) (list (ly:pitch-notename pitch) (ly:pitch-alteration pitch) (ly:pitch-octave pitch)) '())
 (if (ly:duration? written) (list (ly:duration-log written) (ly:duration-dot-count written)) #f)
 (map (lambda (mark) (list (ly:music-property mark 'name) (ly:music-property mark 'articulation-type) (ly:music-property mark 'span-direction))) marks))
 (let ((child (ly:music-property music 'element))) (if (ly:music? child) (inspect-note child (+ depth 1))))
 (for-each (lambda (child) (inspect-note child (+ depth 1))) (ly:music-property music 'elements))))
'''
        calls = "\n".join('#(begin (format #t "PART ' + v + '~%") (inspect-note ' + v + ' 0))' for v in VOICES)
        f = tmp / "extract.ly"
        f.write_text(defs + extract + "\n" + calls + "\n")
        out = subprocess.run([lp, "-dno-print-pages", "-o", tmp / "extract", f], check=True, capture_output=True, text=True).stdout
        events_text = "\n".join(l for l in out.splitlines() if l.startswith(("EVENT ", "PART "))) + "\n"
        if a.write_events:
            snapshot.write_text(events_text)
        else:
            assert events_text == snapshot.read_text()

rows = {}
pattern = re.compile(r"EVENT (\d+) (\w+) ([^ ]+) (\([^)]*\)) (#[tf]|\([^)]*\)) (.*)")
for line in snapshot.read_text().splitlines():
    if line.startswith("PART "):
        v = line.split()[1]
        assert v not in rows
        rows[v] = []
    else:
        m = pattern.fullmatch(line)
        assert m
        d, k, t, pt, w, marks = m.groups()
        rows[v].append((int(d), k, F(t), pt, w, marks))
assert list(rows) == VOICES

def walk(ls, i):
    d, k, t, pt, w, marks = ls[i]
    j = i + 1
    while j < len(ls) and ls[j][0] > d:
        j += 1
    if k in {"NoteEvent", "RestEvent", "SkipEvent"}:
        assert t > 0 and j == i + 1
        return [(k, t, pt, w, marks)], j
    if k in {"RelativeOctaveMusic", "ContextSpeccedMusic", "SequentialMusic"}:
        out = []
        c = i + 1
        while c < j:
            events, c = walk(ls, c)
            out += events
        return out, j
    if k == "ContextChange":
        assert not t
        return [("staff-change", F(0), "", "", "")], j
    assert k in {"PropertySet", "PropertyUnset", "OverrideProperty", "RevertProperty", "KeyChangeEvent", "ReferenceTimeSignatureMusic", "BarEvent", "BarCheckEvent", "ApplyContext", "PartialSet"} and not t, (k, t)
    return [], j

def sub(parent, name, val=None, **attrs):
    x = ET.SubElement(parent, name, attrs)
    if val is not None:
        x.text = str(val)
    return x

def ticks(t):
    x = t * 4 * 384
    assert x.denominator == 1
    return int(x)

score = ET.Element("score-partwise", version="4.0")
sub(score, "movement-title", "Puer natus in Bethlehem")
ident = sub(score, "identification")
sub(ident, "creator", "Johann Sebastian Bach", type="composer")
sub(ident, "rights", "Public Domain")
sub(sub(sub(score, "part-list"), "score-part", id="P1"), "part-name", "Organ")
part = sub(score, "part", id="P1")

bounds = [F(0), PICKUP]
while bounds[-1] < TOTAL:
    bounds.append(bounds[-1] + F(3, 2))
assert bounds[-1] == TOTAL and len(bounds) == 18

bars = [
    sub(part, "measure", number=str(i + 1), **({"implicit": "yes"} if i == 0 else {}))
    for i in range(len(bounds) - 1)
]
attrs = sub(bars[0], "attributes")
sub(attrs, "divisions", 384)
key = sub(attrs, "key")
sub(key, "fifths", -1)
sub(key, "mode", "minor")
meter = sub(attrs, "time")
sub(meter, "beats", 3)
sub(meter, "beat-type", 2)
sub(attrs, "staves", 3)
for i in range(1, 4):
    clef = sub(attrs, "clef", number=str(i))
    sub(clef, "sign", "G" if i == 1 else "F")
    sub(clef, "line", 2 if i == 1 else 4)
sub(sub(bars[0], "direction"), "sound", tempo="96")

initial_staff = {"sopran": 1, "alt": 1, "tenor": 2, "tenorTwo": 2, "pedal": 3}
voice_num = {"sopran": 1, "alt": 2, "tenor": 3, "tenorTwo": 4, "pedal": 5}

for name, ls in rows.items():
    v = voice_num[name]
    staff = initial_staff[name]
    flat, j = walk(ls, 0)
    assert j == len(ls)
    cursor = F(0)
    bar = 0
    tie = None
    backed_up = set()
    for kind, dur, pitch, w, marks in flat:
        if kind == "staff-change":
            assert name == "alt"
            staff = 2 if staff == 1 else 1
            continue
        while cursor < TOTAL and cursor == bounds[bar + 1]:
            bar += 1
        if kind == "SkipEvent":
            assert tie is None and name == "tenorTwo"
            rem = dur
            while rem > 0:
                while cursor == bounds[bar + 1]:
                    bar += 1
                step = min(rem, bounds[bar + 1] - cursor)
                if step < bounds[bar + 1] - bounds[bar]:
                    if v > 1 and bar not in backed_up:
                        sub(sub(bars[bar], "backup"), "duration", ticks(bounds[bar + 1] - bounds[bar]))
                        backed_up.add(bar)
                    f = sub(bars[bar], "forward")
                    sub(f, "duration", ticks(step))
                    sub(f, "voice", v)
                    sub(f, "staff", staff)
                cursor += step
                rem -= step
            continue
        assert cursor + dur <= bounds[bar + 1], (name, cursor, dur, bounds[bar + 1])
        if v > 1 and bar not in backed_up:
            sub(sub(bars[bar], "backup"), "duration", ticks(bounds[bar + 1] - bounds[bar]))
            backed_up.add(bar)
        n = sub(bars[bar], "note")
        pt = None
        if kind == "NoteEvent":
            step, alt, octave = pitch.strip("()").split()
            level = F(alt) * 2
            assert level.denominator == 1
            pt = ("CDEFGAB"[int(step)], int(level), int(octave) + 4)
            x = sub(n, "pitch")
            sub(x, "step", pt[0])
            if pt[1]:
                sub(x, "alter", pt[1])
            sub(x, "octave", pt[2])
        else:
            sub(n, "rest")
        assert tie is None or tie == pt, (name, bar + 1, tie, pt)
        sub(n, "duration", ticks(dur))
        tied = []
        if tie is not None:
            tied.append("stop")
        tie_out = "TieEvent" in marks
        if tie_out:
            tied.append("start")
        for tkind in tied:
            sub(n, "tie", type=tkind)
        sub(n, "voice", v)
        log, dots = map(int, w.strip("()").split())
        assert F(1, 2 ** log) * sum(F(1, 2 ** d) for d in range(dots + 1)) == dur
        sub(n, "type", {0: "whole", 1: "half", 2: "quarter", 3: "eighth", 4: "16th"}[log])
        for _ in range(dots):
            sub(n, "dot")
        sub(n, "staff", staff)
        if tied or "fermata" in marks:
            notations = sub(n, "notations")
            for tkind in tied:
                sub(notations, "tied", type=tkind)
            if "fermata" in marks:
                sub(notations, "fermata")
        assert not set(re.findall(r"\(([A-Z][A-Za-z]+) ", marks)) - {"TieEvent", "ArticulationEvent", "BeamEvent"}, marks
        if "ArticulationEvent" in marks:
            assert "ArticulationEvent fermata" in marks
        tie = pt if tie_out else None
        cursor += dur
    assert cursor == TOTAL and tie is None, (name, cursor, tie)

sub(sub(bars[-1], "barline", location="right"), "bar-style", "light-heavy")
c = b'<?xml version="1.0" encoding="UTF-8"?><container><rootfiles><rootfile full-path="score.xml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>'
with ZipFile(a.output, "w") as z:
    for name, data in [("META-INF/container.xml", c), ("score.xml", ET.tostring(score, encoding="utf-8", xml_declaration=True))]:
        info = ZipInfo(name)
        info.create_system = 3
        info.external_attr = 0o100644 << 16
        z.writestr(info, data)
