"""Transcribe four voices of the locked public-domain Mutopia score.
No note, tie, pitch, or duration is inferred from MIDI. Voice layout is normalized.
"""
import argparse, re, subprocess
from fractions import Fraction as F
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from zipfile import ZipFile, ZipInfo

configs={604:("Gelobet seist du, Jesu Christ",0,"major",54,11,F(1,2)),
605:("Der Tag, der ist so freudenreich",1,"major",54,19,F(0)),
606:("Vom Himmel hoch, da komm' ich her",2,"major",52,10,F(0)),
609:("Lobt Gott, ihr Christen allzugleich",1,"major",60,10,F(1,4))}
p=argparse.ArgumentParser(description=__doc__)
p.add_argument("bwv",type=int,choices=configs)
p.add_argument("output",type=Path)
p.add_argument("--root",type=Path,default=Path(__file__).parent)
p.add_argument("--lilypond",type=Path)
a=p.parse_args()
title,fifths,mode,tempo,total,pickup=configs[a.bwv]
root=a.root
prefix=f"bwv{a.bwv}"
snapshot=root/(prefix+".events")
if a.lilypond:
    lp=a.lilypond.resolve()
    assert subprocess.check_output([lp,"--version"],text=True).splitlines()[0].startswith("GNU LilyPond 2.26.0 ")
    with TemporaryDirectory() as tmp:
        tmp=Path(tmp)
        converted=subprocess.run([lp.with_name("convert-ly"),root/(prefix+".ly")],check=True,capture_output=True,text=True).stdout
        defs=re.split(r"(?m)^\\score\s*\{",converted,maxsplit=1)[0]
        if a.bwv==605:
            defs,n=re.subn(r"(?m)^\s*#\(revert-auto-beam-setting[^\n]*\)\s*$","",defs)
            assert n==4
        # Emit already resolved LilyPond music events, not MIDI-derived notes.
        extract=r'''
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
        f=tmp/"extract.ly"; f.write_text(defs+extract+"\n"+calls+"\n")
        out=subprocess.run([lp,"-dno-print-pages","-o",tmp/"extract",f],check=True,capture_output=True,text=True).stdout
        assert "\n".join(l for l in out.splitlines() if l.startswith(("EVENT ","PART ")))+"\n"==snapshot.read_text()

rows={}
pattern=re.compile(r"EVENT (\d+) (\w+) ([^ ]+) (\([^)]*\)) (#[tf]|\([^)]*\)) (.*)")
for line in snapshot.read_text().splitlines():
    if line.startswith("PART "):
        v=line.split()[1]; assert v not in rows
        rows[v]=[]
    else:
        m=pattern.fullmatch(line); assert m
        d,k,t,p,w,marks=m.groups();rows[v].append((int(d),k,F(t),p,w,marks))
assert list(rows)==["sopran","alt","tenor","pedal"]

def walk(ls,i):
    d,k,t,p,w,marks=ls[i]; j=i+1
    while j<len(ls) and ls[j][0]>d:j+=1
    if k in {"NoteEvent","RestEvent","SkipEvent"}:
        assert t>0 and j==i+1
        return [(k,t,p,w,marks)],j
    if k in {"RelativeOctaveMusic","ContextSpeccedMusic","SequentialMusic","VoltaRepeatedMusic"}:
        out=[]; c=i+1
        while c<j:
            events,c=walk(ls,c);out+=events
        if k=="VoltaRepeatedMusic":
            assert a.bwv==605 and t==5
            out=[("repeat-start",F(0),"","","")]+out+[("repeat-end",F(0),"","","")]
        return out,j
    if k=="ContextChange":
        assert not t
        return [("staff-change",F(0),"","","")],j
    # Non-musical layout directives. No unrecognized timed node allowed.
    assert k in {"PropertySet","OverrideProperty","RevertProperty","ContextChange","KeyChangeEvent","ReferenceTimeSignatureMusic","BarEvent","ApplyContext","LineBreakEvent","PartialSet"} and not t,(k,t)
    return [],j

def sub(p,n,v=None,**attrs):
    x=ET.SubElement(p,n,attrs)
    if v is not None:x.text=str(v)
    return x
def ticks(t):
    x=t*4*384;assert x.denominator==1;return int(x)

score=ET.Element("score-partwise",version="4.0")
sub(score,"movement-title",title)
ident=sub(score,"identification");sub(ident,"creator","Johann Sebastian Bach",type="composer");sub(ident,"rights","Public Domain")
sub(sub(sub(score,"part-list"),"score-part",id="P1"),"part-name","Organ")
part=sub(score,"part",id="P1")
bounds=[F(0)]+([pickup] if pickup else [])
while bounds[-1]<total:bounds.append(min(bounds[-1]+1,F(total)))
bars=[sub(part,"measure",number=str(i+1),**({"implicit":"yes"} if bounds[i+1]-bounds[i]!=1 else {})) for i in range(len(bounds)-1)]
attrs=sub(bars[0],"attributes");sub(attrs,"divisions",384)
key=sub(attrs,"key");sub(key,"fifths",fifths);sub(key,"mode",mode)
meter=sub(attrs,"time");sub(meter,"beats",4);sub(meter,"beat-type",4);sub(attrs,"staves",3)
for i in range(1,4):
    clef=sub(attrs,"clef",number=str(i));sub(clef,"sign","G" if i==1 else "F");sub(clef,"line",2 if i==1 else 4)
sub(sub(bars[0],"direction"),"sound",tempo=str(tempo))
for v,(name,ls) in enumerate(rows.items(),1):
    staff=1 if v<=2 else v-1
    flat,j=walk(ls,0);assert j==len(ls)
    cursor=F(0); bar=0; tie=None; count=0
    for kind,dur,pitch,w,marks in flat:
        if kind=="staff-change":
            assert name=="alt"
            staff=2 if staff==1 else 1;continue
        if kind=="repeat-start":
            assert cursor==0
            if v==1:
                barline=ET.Element("barline",location="left");sub(barline,"repeat",direction="forward");bars[0].insert(0,barline)
            continue
        if kind=="repeat-end":
            assert cursor==5
            # Insert after all voices are serialized below, not between backups.
            continue
        while cursor==bounds[bar+1]:bar+=1
        assert cursor+dur<=bounds[bar+1],(name,cursor,dur,bounds[bar+1])
        if v>1 and cursor==bounds[bar]:sub(sub(bars[bar],"backup"),"duration",ticks(bounds[bar+1]-bounds[bar]))
        if kind=="SkipEvent":
            assert tie is None
            f=sub(bars[bar],"forward");sub(f,"duration",ticks(dur));sub(f,"voice",v);sub(f,"staff",staff)
            cursor+=dur;continue
        n=sub(bars[bar],"note")
        p=None
        if kind=="NoteEvent":
            step,alt,octave=pitch.strip("()").split(); level=F(alt)*2;assert level.denominator==1
            p=("CDEFGAB"[int(step)],int(level),int(octave)+4)
            x=sub(n,"pitch");sub(x,"step",p[0])
            if p[1]:sub(x,"alter",p[1])
            sub(x,"octave",p[2])
            if tie is None:count+=1
        else:sub(n,"rest")
        assert tie is None or tie==p
        sub(n,"duration",ticks(dur));tied=[]
        if tie is not None:tied.append("stop")
        tie_out="TieEvent" in marks
        if tie_out:tied.append("start")
        for kind2 in tied:sub(n,"tie",type=kind2)
        sub(n,"voice",v)
        log,dots=map(int,w.strip("()").split());assert F(1,2**log)*sum(F(1,2**d) for d in range(dots+1))==dur
        sub(n,"type",{0:"whole",1:"half",2:"quarter",3:"eighth",4:"16th",5:"32nd",6:"64th"}[log])
        for _ in range(dots):sub(n,"dot")
        sub(n,"staff",staff)
        if tied or "fermata" in marks or "prallprall" in marks:
            notations=sub(n,"notations")
            for kind2 in tied:sub(notations,"tied",type=kind2)
            if "fermata" in marks:sub(notations,"fermata")
            if "prallprall" in marks:sub(sub(notations,"ornaments"),"other-ornament","prallprall")
        assert not set(re.findall(r"\(([A-Z][A-Za-z]+) ",marks))-{"TieEvent","ArticulationEvent","BeamEvent"},marks
        if "ArticulationEvent" in marks:assert "ArticulationEvent fermata" in marks or "ArticulationEvent prallprall" in marks
        tie=p if tie_out else None;cursor+=dur
    assert cursor==total and tie is None,(name,cursor);print(name,count)
if a.bwv==605:sub(sub(bars[4],"barline",location="right"),"repeat",direction="backward",times="2")
sub(sub(bars[-1],"barline",location="right"),"bar-style","light-heavy")
c=b'<?xml version="1.0" encoding="UTF-8"?><container><rootfiles><rootfile full-path="score.xml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>'
with ZipFile(a.output,"w") as z:
    for name,data in [("META-INF/container.xml",c),("score.xml",ET.tostring(score,encoding="utf-8",xml_declaration=True))]:
        info=ZipInfo(name);info.create_system=3;info.external_attr=0o100644<<16;z.writestr(info,data)
