"""Transcribe the locked public-domain score events of Mutopia #706 into 3-staff Organ MusicXML.
Preserves all written pitches, note values, ties, fermatas, the Largo indication, the mm. 1-6
repeat, and all seven explicit alto manual switches between staves 1 and 2.
"""
from fractions import Fraction
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile, ZipInfo
import re
import argparse
import subprocess
from tempfile import TemporaryDirectory

ROOT=Path(__file__).parent
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("output",type=Path)
parser.add_argument("--lilypond",type=Path,help="Verify the archived written event snapshot against LilyPond 2.26.0")
args=parser.parse_args()
SOURCE=ROOT/"bwv610.events"
OUTPUT=args.output
if args.lilypond:
    lp=args.lilypond.resolve()
    assert subprocess.check_output([lp,"--version"],text=True).splitlines()[0].startswith("GNU LilyPond 2.26.0 ")
    with TemporaryDirectory() as tmp:
        tmp=Path(tmp)
        updated=subprocess.run([lp.with_name("convert-ly"),ROOT/"bwv610.ly"],check=True,capture_output=True,text=True).stdout
        definitions=re.split(r"(?m)^\\score\s*\{",updated,maxsplit=1)[0]
        extractor=r'''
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
        calls="\n".join('#(begin (format #t "PART '+v+'~%") (inspect-note '+v+' 0))' for v in ["sopran","alt","tenor","pedal"])
        program=tmp/"extract.ly"
        program.write_text(definitions+extractor+"\n"+calls+"\n")
        out=subprocess.run([lp,"-dno-print-pages","-o",tmp/"extract",program],check=True,capture_output=True,text=True).stdout
        snapshot="\n".join(l for l in out.splitlines() if l.startswith(("EVENT ","PART ")))+"\n"
        assert snapshot==SOURCE.read_text(), "LilyPond source events changed"

PPQ=384
ROWS={}
PATTERN=re.compile(r"EVENT (\d+) (\w+) ([^ ]+) (\([^)]*\)) (#[tf]|\([^)]*\)) (.*)")
for line in SOURCE.read_text().splitlines():
    if line.startswith("PART "):
        v=line.split()[1]
        if v in ROWS: raise ValueError(v)
        ROWS[v]=[]
    else:
        m=PATTERN.fullmatch(line)
        if not m: raise ValueError(line)
        depth,kind,duration,pitch,written,marks=m.groups()
        ROWS[v].append((int(depth),kind,Fraction(duration),pitch,written,marks))
assert list(ROWS)==["sopran","alt","tenor","pedal"]

WRAPPERS={"RelativeOctaveMusic","ContextSpeccedMusic","SequentialMusic"}
UNTIMED={"PropertySet","OverrideProperty","RevertProperty","KeyChangeEvent","ReferenceTimeSignatureMusic","BarEvent","ApplyContext"}
def walk(rows,i):
    depth,k,t,p,d,marks=rows[i]; j=i+1
    while j<len(rows) and rows[j][0]>depth: j+=1
    if k in {"NoteEvent","RestEvent"}:
        assert j==i+1 and t>0
        return [(k,t,p,d,marks)],j
    if k in WRAPPERS|{"VoltaRepeatedMusic"}:
        children=[]; c=i+1
        while c<j:
            out,c=walk(rows,c); children.extend(out)
        if k=="VoltaRepeatedMusic":
            assert t==6
            children=[("repeat-start",Fraction(0),"","","")]+children+[("repeat-end",Fraction(0),"","","")]
        return children,j
    if k=="ContextChange":
        assert not t
        return [("staff-change",Fraction(0),"","","")],j
    if k not in UNTIMED or t: raise ValueError((k,t))
    return [],j

def sub(parent,tag,value=None,**attr):
    x=ET.SubElement(parent,tag,attr)
    if value is not None: x.text=str(value)
    return x

def ticks(d):
    t=d*4*PPQ
    assert t.denominator==1
    return int(t)

def write_score():
    root=ET.Element("score-partwise",version="4.0")
    sub(root,"movement-title","Jesu, meine Freude")
    ident=sub(root,"identification")
    sub(ident,"creator","Johann Sebastian Bach",type="composer")
    sub(ident,"rights","Public Domain")
    sub(sub(sub(root,"part-list"),"score-part",id="P1"),"part-name","Organ")
    part=sub(root,"part",id="P1")
    measures=[sub(part,"measure",number=str(i)) for i in range(1,14)]
    attrs=sub(measures[0],"attributes"); sub(attrs,"divisions",PPQ)
    key=sub(attrs,"key"); sub(key,"fifths",-3); sub(key,"mode","minor")
    meter=sub(attrs,"time"); sub(meter,"beats",4); sub(meter,"beat-type",4)
    sub(attrs,"staves",3)
    for i in range(1,4):
        clef=sub(attrs,"clef",number=str(i)); sub(clef,"sign","G" if i==1 else "F"); sub(clef,"line",2 if i==1 else 4)
    d=sub(measures[0],"direction"); sub(sub(d,"direction-type"),"words","Largo")
    sub(d,"sound",tempo="40")

    for voice_no,(var,rows) in enumerate(ROWS.items(),1):
        staff=1 if voice_no<=2 else voice_no-1
        stream,end=walk(rows,0); assert end==len(rows)
        cursor=Fraction(0); tie=None; repeat_count=0; written_attacks=0; switches=0
        for kind,duration,p,written,marks in stream:
            if kind=="staff-change":
                assert var=="alt" and tie is None
                staff=2 if staff==1 else 1
                switches+=1
                continue
            if kind=="repeat-start":
                assert cursor==0
                if voice_no==1:
                    bar=ET.Element("barline",location="left"); sub(bar,"repeat",direction="forward")
                    measures[0].insert(0,bar)
                continue
            if kind=="repeat-end":
                assert cursor==6 and staff==(1 if voice_no<=2 else voice_no-1)
                repeat_count+=1; continue
            bar_idx=int(cursor)
            assert cursor+duration<=bar_idx+1, (var,cursor,duration)
            if voice_no>1 and cursor==bar_idx:
                sub(sub(measures[bar_idx],"backup"),"duration",ticks(Fraction(1)))
            note=sub(measures[bar_idx],"note")
            pitch=None
            if kind=="NoteEvent":
                step,alter,octave=p.strip("()").split(); level=Fraction(alter)*2
                assert level.denominator==1
                pitch=("CDEFGAB"[int(step)],int(level),int(octave)+4)
                x=sub(note,"pitch"); sub(x,"step",pitch[0])
                if pitch[1]: sub(x,"alter",pitch[1])
                sub(x,"octave",pitch[2])
                if tie is None: written_attacks+=1
            else: sub(note,"rest")
            assert tie is None or tie==pitch
            sub(note,"duration",ticks(duration))
            tie_out="TieEvent" in marks
            assert pitch or not tie_out
            tied=[]
            if tie is not None: tied.append("stop")
            if tie_out: tied.append("start")
            for a in tied: sub(note,"tie",type=a)
            sub(note,"voice",voice_no)
            log,dots=map(int,written.strip("()").split())
            types={0:"whole",1:"half",2:"quarter",3:"eighth",4:"16th",5:"32nd",6:"64th"}
            assert log in types and Fraction(1,2**log)*sum(Fraction(1,2**d) for d in range(dots+1))==duration
            sub(note,"type",types[log])
            for _ in range(dots):sub(note,"dot")
            sub(note,"staff",staff)
            if tied or "fermata" in marks:
                notations=sub(note,"notations")
                for a in tied: sub(notations,"tied",type=a)
                if "fermata" in marks: sub(notations,"fermata")
            remaining=re.findall(r"\(([A-Z][A-Za-z]+) ",marks)
            assert not set(remaining)-{"TieEvent","ArticulationEvent","TextScriptEvent"},remaining
            if "ArticulationEvent" in marks: assert "ArticulationEvent fermata" in marks
            tie=pitch if tie_out else None; cursor+=duration
        assert cursor==13 and tie is None and repeat_count==1
        if var=="alt": assert switches==7
        print(var,written_attacks)
    sub(sub(measures[5],"barline",location="right"),"repeat",direction="backward",times="2")
    sub(sub(measures[-1],"barline",location="right"),"bar-style","light-heavy")
    c=b'<?xml version="1.0" encoding="UTF-8"?><container><rootfiles><rootfile full-path="score.xml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>'
    with ZipFile(OUTPUT,"w") as z:
        for name,data in [("META-INF/container.xml",c),("score.xml",ET.tostring(root,encoding="utf-8",xml_declaration=True))]:
            info=ZipInfo(name); info.create_system=3; info.external_attr=0o100644<<16; z.writestr(info,data)

write_score()
