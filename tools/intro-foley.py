"""Render assembly Foley from the actual 30 Hz transport tracks.

Usage: python tools/intro-foley.py <48kHz PCM WAV directory> <output.wav> [cue.json]
Recorded CC0 machines and hand tools; historical CC BY 4.0 engine recording
only after assembly. Source names/links in CREDITS.md. No musical layers.
"""
import array
import json
import math
import sys
import wave
from pathlib import Path

src, out = map(Path,sys.argv[1:3])
SR=48000
N=5*SR
L=[0.]*N
R=[0.]*N
sources={}
cues=[]
tracks=json.loads((Path(__file__).resolve().parent.parent/"assets/intro/assembly.json").read_text(encoding="utf-8"))


def sound(name):
    if name not in sources:
        with wave.open(str(src/(name+".wav")),"rb") as f:
            assert f.getframerate()==SR and f.getsampwidth()==2
            ch=f.getnchannels()
            assert ch in (1,2)
            a=array.array("h",f.readframes(f.getnframes()))
            sources[name]=[sum(a[i:i+ch])/(32768*ch) for i in range(0,len(a),ch)]
    return sources[name]


def smooth(a,b,x):
    q=max(0.,min(1.,(x-a)/(b-a)))
    return q*q*(3-2*q)


def filtered(frames,hp,lp,body):
    dc=lo=lo2=thick=0.
    h=1-math.exp(-2*math.pi*hp/SR)
    l=1-math.exp(-2*math.pi*lp/SR)
    p=1-math.exp(-2*math.pi*230/SR)
    for v in frames:
        dc+=h*(v-dc)
        hi=v-dc
        lo+=l*(hi-lo)
        lo2+=l*(lo-lo2)
        thick+=p*(lo2-thick)
        yield lo2+body*thick


def cut(name,start,dur,rate=1.):
    a=sound(name)
    j=start*SR
    samples=[]
    for i in range(round(dur*SR)):
        k=int(j)
        if k+1>=len(a):
            break
        u=j-k
        samples.append(a[k]*(1-u)+a[k+1]*u)
        j+=rate
    return samples


def mix(label,kind,keys,name,t,start,dur,rms,pan=0,lp=1850,body=.25,fi=.014,fo=.06,rate=1.,env=None,hp=45):
    a=list(filtered(cut(name,start,dur,rate),hp,lp,body))
    if not a:
        raise ValueError(name)
    gain=rms/max(.0001,math.sqrt(sum(x*x for x in a)/len(a)))
    l,r=math.sqrt((1-pan)/2),math.sqrt((1+pan)/2)
    for i,x in enumerate(a):
        k=round(t*SR)+i
        if k>=N:
            break
        s=i/SR
        y=math.tanh(x*gain)*smooth(0,fi,s)*(1-smooth(dur-fo,dur,s))
        if env:
            y*=env(s)
        L[k]+=l*y
        R[k]+=r*y
    cues.append({"label":label,"kind":kind,"tracks":keys,"source":name,
                 "start":round(t,4),"duration":round(min(5-t,dur),4),
                 "pan":pan,"sourceStart":start})


def sample(rows,t):
    for l,r in zip(rows,rows[1:]):
        if t<=r[0]:
            w=max(0,min(1,(t-l[0])/(r[0]-l[0])))
            return [l[j]+w*(r[j]-l[j]) for j in range(1,4)]
    return rows[-1][1:4]


# Sample original pose tracks, then identify first travel and near-seat.
# 2.5cm tolerance avoids mistaking the later shared stage descent for
# individual assembly arrival. The sound does not imply extra moving parts.
positions={k:[sample(v,t) for t in range(150)] for k,v in tracks.items() if k not in ("camera","key","strip")}
spans=[]


def span(keys,phase_start=0,phase_end=115):
    s=positions[keys[0]]
    a,b=s[phase_start],s[phase_end]
    start=next((i for i in range(phase_start,phase_end+1)
                if math.dist(s[i],a)>.025),phase_start)
    end=next((i for i in range(start,phase_end+1)
              if math.dist(s[i],b)<=.025),phase_end)
    return start,end,s


# Different real source textures correspond to large hydraulic movement,
# smaller electric carriers, suspension/parts travel and close fitment.
travel_source={
    "heavy":("hydraulic",29.4,.081,1300,.42),
    "lift":("lift",2.0,.059,1650,.25),
    "light":("motor",21.9,.046,1800,.17),
    "piston":("hydraulic",31.,.048,1600,.30),
    "tool":("airlow",.1,.065,2000,.22),
    "release":("pneumatic",1.68,.054,1750,.22),
}
contact_source={
    "weight":("hydraulic",[5.025,5.28,4.76],.18,.126,1000,.70),
    "socket":("socket",[1.46,2.22,3.72,4.41,5.07,5.71,6.42,7.06,7.71,8.41,9.06,9.76,10.36,11.12],.14,.079,2700,.18),
    "tab":("latch",[.35,8.22,25.70,31.55,33.88,47.45,59.26,60.97],.105,.072,2350,.20),
    "fastener":("ratchet",[.015,.655,1.925,2.58,3.215,3.86,4.523],.14,.087,2600,.18),
    "brake":("ratchet2",[.13,1.23,2.23,3.26,4.40,4.93],.13,.091,2250,.25),
    "gun":("airlow",[.965,1.375,1.745],.16,.176,2600,.22),
    "quick":("heavy",[.075,.15,.355],.115,.15,2050,.33),
    "release":("pneumatic",[.15,1.7,2.16],.14,.068,1600,.22),
}


def event(label,keys,travel="light",contact="tab",pan=0,weight=1.,phase_start=0,phase_end=115,contact_slip=0,variation=0):
    start,seat,poses=span(keys,phase_start,phase_end)
    assert seat>=start
    t=max(0,(start-1)/30)
    duration=max(.08,(seat-start+2.5)/30)
    typ,ss,rms,lp,body=travel_source[travel]
    # Frame-speed envelope reacts to real movement. A short overlap before
    # the first threshold and into the next seat keeps the flow legible.
    speeds=[math.dist(poses[i],poses[max(0,i-1)]) for i in range(150)]
    peak=max(speeds[start:seat+1]+[.001])
    def velocity(s):
        frame=min(149,max(0,int((t+s)*30)))
        a=max(0,frame-1)
        b=min(150,frame+2)
        v=sum(speeds[a:b])/(b-a)
        return .22+.78*math.sqrt(min(1,v/peak))
    mix(label+" travel","travel",keys,typ,t,ss+.073*(variation%7),duration,rms*weight,pan,lp,body,.022,.06,
        .94+.027*(variation%5),velocity)
    typ,choices,cd,level,lp,body=contact_source[contact]
    sec=seat/30+contact_slip
    # Contact at the seated frame, slight source pre-roll to align onset.
    mix(label+" seat / latch","contact",keys,typ,max(0,sec-.02),choices[variation%len(choices)],
        cd,level*weight,pan,lp,body,.004,.035,.95+.035*(variation%4))
    spans.append({"group":label,"tracks":keys,"firstTravelFrame":start,"seatFrame":seat,
                  "seatSeconds":round(seat/30,4),"contactOffsetSeconds":contact_slip})


# One actual workshop recording maintains audible space underneath every
# operation, but is well behind the close-up tool sounds.
mix("Workshop continuous field ambience","ambient",[],"workshop",0,4.6,5,.054,0,2100,.22,.035,.16)

# Physical groups: where objects share one motion (e.g. wing and endplates),
# use one coordinated acoustic cue rather than counting invisible fasteners.
groups=[
 ("survival cell",["cell-core"],"heavy","weight",-.15,.93),
 ("support table raises",["table"],"lift","tab",0,.72,0,100),
 ("battery",["battery"],"heavy","socket",.24,.84),
 ("lower cell structure",["cell-lower"],"lift","fastener",-.26,.86),
 ("power unit / electric module",["v6","electric-P"],"heavy","weight",.11,1.17),
 ("turbo / induction module",["turbo"],"light","socket",.11,.82),
 ("gearbox",["gearbox"],"heavy","weight",.08,.94),
 ("floor",["floor"],"lift","weight",.23,.86),
 ("front suspension - near",["front-suspension-N"],"piston","fastener",-.34,.80),
 ("front suspension - far",["front-suspension-P"],"piston","brake",.30,.75,0,115,.012),
 ("cockpit",["cockpit"],"light","socket",0,.81),
 ("rear suspension - near",["rear-suspension-N"],"piston","fastener",-.29,.80),
 ("rear suspension - far",["rear-suspension-P"],"piston","brake",.31,.73,0,115,.012),
 ("rear cell structure",["cell-rear"],"lift","weight",.10,.80),
 ("Halo",["halo"],"light","socket",0,.78),
 ("front brake - near",["brakes-N-F"],"light","brake",-.35,.72,0,115,-.008),
 ("front brake - far",["brakes-P-F"],"light","socket",.34,.72,0,115,.014),
 ("rear brake - near",["brakes-N-R"],"light","fastener",-.26,.70,0,115,-.020),
 ("rear brake - far",["brakes-P-R"],"light","tab",.24,.72,0,115,.023),
 ("sidepod / boards - near",["sidepods-N","boards-N"],"lift","tab",-.34,.79),
 ("sidepod / boards - far",["sidepods-P","boards-P"],"lift","socket",.32,.78,0,115,.014),
 ("engine cover / exhaust",["engine-cover","exhaust"],"heavy","weight",.05,.88),
 ("camera assembly",["cameras"],"light","tab",.05,.55),
 ("mirror - near",["mirrors-N"],"light","tab",-.36,.51),
 ("mirror - far",["mirrors-P"],"light","socket",.36,.51,0,115,.014),
 ("rear wing / endplates",["rear-wing","rear-plates-P","rear-plates-N"],"lift","fastener",.12,.84),
 ("nose / front wing / endplates",["nose","front-wing","front-plates-P","front-plates-N"],"lift","socket",-.12,.86),
 ("rain light",["rain-light"],"light","tab",.1,.55),
 # Recorded low-pitched wheel-tool double-lock pairs. Four real wheel tracks.
 ("rear wheel/hub - near",["rear-wheels-N"],"tool","gun",-.37,.97,0,115,.01),
 ("rear wheel/hub - far",["rear-wheels-P"],"tool","quick",.34,.88,0,115,.025),
 ("front wheel/hub - near",["front-wheels-N"],"tool","quick",-.31,.93,0,115,.01),
 ("front wheel/hub - far",["front-wheels-P"],"tool","gun",.34,.97,0,115,.025),
]
for i,(label,keys,travel,contact,pan,weight,*phase) in enumerate(groups):
    kwargs={}
    if phase:
        kwargs["phase_start"],kwargs["phase_end"]=phase[:2]
        if len(phase)>2:
            kwargs["contact_slip"]=phase[2]
    event(label,keys,travel,contact,pan,weight,variation=i,**kwargs)

# Retracting clamps and rams are separate motion phases in the animation.
# Use actual stored frame ranges to derive pull-back starts/end points.
for i,(label,keys,travel,a,b,pan,weight) in enumerate([
    ("cell carrier withdraws",["rail-cell-core"],"release",16,30,-.13,.76),
    ("power unit carrier withdraws",["rail-v6"],"release",42,54,.10,.88),
    ("gearbox carrier withdraws",["rail-gearbox"],"release",57,69,.12,.84),
    ("cockpit carrier withdraws",["rail-cockpit"],"release",68,79,0,.70),
    ("cover carrier withdraws",["rail-engine-cover"],"release",93,105,.08,.75),
    ("rear wheel rams withdraw",["ram-rear-wheels-N","ram-rear-wheels-P"],"piston",112,125,-.17,.84),
    ("front wheel rams withdraw",["ram-front-wheels-N","ram-front-wheels-P"],"piston",115,127,.14,.84),
    ("support table lowering",["table"],"lift",115,130,0,.86),
]):
    event(label,keys,travel,"release",pan,weight,phase_start=a,phase_end=b,variation=32+i)

# Historical F1 recording: the actual engine only catches once the final
# supports and wheel tools have withdrawn. It does not precede assembly.
mix("Finished car engine catch","reveal",[],"f1start",4.32,.607,.68,.268,0,3650,.35,.023,.16,.79)

# Peak-aware master keeps original motor impact hierarchy, and reduces
# momentary multi-contact peaks without flattening the whole 5-second arc.
peak=max(max(map(abs,L)),max(map(abs,R)))
g=min(1.12,.86/max(peak,.001))
pcm=array.array("h")
for i,(l,r) in enumerate(zip(L,R)):
    env=smooth(0,.008,i/SR)*(1-smooth(4.94,5,i/SR))
    pcm.extend((round(32767*g*l*env),round(32767*g*r*env)))
with wave.open(str(out),"wb") as f:
    f.setnchannels(2)
    f.setsampwidth(2)
    f.setframerate(SR)
    f.writeframes(pcm.tobytes())
rms=math.sqrt(sum(x*x for x in pcm)/len(pcm))/32767
coverage={k for s in spans for k in s["tracks"]}
report={"frameRate":30,"seconds":5,"motionGroups":spans,
        "voices":sorted(cues,key=lambda c:c["start"]),"coveredTracks":sorted(coverage),
        "uncoveredMotionTracks":sorted(set(positions)-coverage),
        "scopeNote":"One coordinated acoustic event for parts sharing one motion; cues are educational sound design, not real factory sequence."}
if len(sys.argv)>3:
    Path(sys.argv[3]).write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n",encoding="utf-8")
print(f"{len(spans)} motion groups, {len(coverage)} covered tracks, {len(cues)} voices, {len(report['uncoveredMotionTracks'])} uncovered; 5s stereo RMS {20*math.log10(rms):.1f} dBFS peak {20*math.log10(max(map(abs,pcm))/32767):.1f} dBFS")