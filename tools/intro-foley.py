"""Render a five-second machine-to-motorsport Foley arc from field recordings.

Usage: python tools/intro-foley.py <48 kHz PCM WAV directory> <output WAV>
Source names and license links are in CREDITS.md. Real field recordings only,
edited, filtered, time-warped; no music or synthetic pitch progression.
"""
import array
import math
import sys
import wave
from pathlib import Path

src, out = map(Path, sys.argv[1:3])
SR=48000
N=SR*5
B=[0.]*N
L=[0.]*N
R=[0.]*N
sources={}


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


def contour(points,t):
    for (a,v),(b,w) in zip(points,points[1:]):
        if t<=b:
            return v+(w-v)*smooth(a,b,t)
    return points[-1][1]


def filtered(frames,hp,lp,body):
    # Damp narrow metallic peaks, but retain the mechanics in the mids.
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
    out=[]
    for i in range(round(dur*SR)):
        k=int(j)
        if k+1>=len(a):
            break
        u=j-k
        out.append(a[k]*(1-u)+a[k+1]*u)
        j+=rate
    return out


def mix(name,t,start,dur,rms,pan=0,lp=1900,body=.25,fi=.015,fo=.08,rate=1.,env=None,hp=45):
    a=list(filtered(cut(name,start,dur,rate),hp,lp,body))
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


# ACT I — restrained physical approach / fixture lifts, not a constant drone.
# Opening survival cell seats at 18/30 s. A real linear actuator runs in
# the foreground while the heavier motor is deliberately only approaching.
mix("lift",0,1.15,1.5,.08,-.21,1500,.30,.14,.25,1.,
    lambda s:contour([(0,.35),(.44,.72),(.62,.45),(1.12,1.),(1.5,.7)],s))
mix("servo",0,0,.52,.048,-.30,2200,.15,.025,.09)
mix("piston",.49,.08,.32,.077,-.13,700,.72,.025,.10)
mix("latch",.577,.35,.10,.067,-.13,1550,.30,.006,.027)

# ACT II — V6 arrives at the cell. One mechanically plausible weight-bearing
# hydraulic pressure event is larger than the opening detail, at 42/30 s.
# The motor continues moving under it, then eases as travel stops.
mix("hydraulic",.43,29.,1.25,.225,.08,1450,.45,.21,.26,1.1,
    lambda s:contour([(0,.19),(.5,.62),(.86,1.),(1.02,.48),(1.25,.1)],s))
mix("hydraulic",1.345,5.0,.36,.26,.06,900,.90,.011,.14,.92)
mix("heavy",1.375,.066,.155,.095,.10,1050,.60,.009,.07)
mix("latch",1.397,8.224,.105,.082,.12,1750,.20,.006,.034)

# ACT III — gearbox, floor and body sections close in accelerating stages.
# Overlapping recorded drive mechanisms keep continuity while envelope and
# placement change. Specific seated parts get tactile, less-ringing stops.
mix("hydraulic",1.52,31.1,1.02,.13,.12,1250,.3,.10,.24,.86,
    lambda s:contour([(0,.48),(.35,.78),(.47,.55),(.9,.8),(1.02,.82)],s))
mix("heavy",1.875,.072,.16,.124,.07,1080,.52,.007,.058)
mix("latch",1.88,25.71,.10,.075,.06,1750,.30,.006,.035)
mix("pneumatic",2.055,.12,.39,.104,-.20,1810,.18,.035,.087)
mix("latch",2.247,31.56,.11,.085,-.19,1740,.35,.006,.032)
mix("motor",2.12,21.8,1.36,.13,.10,2200,.22,.15,.20,1.14,
    lambda s:contour([(0,.35),(.40,.54),(.75,.76),(1.1,1.),(1.36,.66)],s))
mix("hydraulic",2.44,29.1,1.2,.17,-.10,1250,.28,.12,.18,1.3,
    lambda s:contour([(0,.42),(.48,.73),(.76,.9),(1.0,1.),(1.2,.65)],s))
mix("pneumatic",2.72,1.69,.35,.095,.14,1810,.13,.02,.095)
mix("latch",2.904,33.886,.10,.09,.16,1760,.30,.006,.033)
mix("latch",3.401,47.45,.12,.12,-.19,2050,.24,.005,.035)
mix("ratchet",3.46,1.925,.17,.105,.14,2260,.14,.008,.042)

# ACT IV — unmistakable pit tool double-hit. Rear and front hub locks
# land at 112 and 115 frames. Short, directional air-wrench recordings.
# Mechanical stages build to a peak, then quickly give the reveal room.
mix("heavy",3.678,.054,.19,.235,-.32,2500,.18,.006,.046)
mix("air",3.793,1.953,.215,.225,.29,2600,.17,.008,.055)
mix("ratchet",3.858,4.517,.16,.104,.19,2550,.18,.007,.040)
mix("pneumatic",3.91,2.09,.25,.093,0,1550,.28,.025,.10)
mix("piston",4.09,.89,.33,.082,0,730,.50,.037,.13)
mix("latch",4.235,60.973,.11,.080,0,1520,.35,.006,.05)

# ACT V — the tool bed has dropped back; the completed car gets a short
# actual race-engine catch and flare. This is a historical F1 field
# recording, not an SF-26 recording, cropped and softened for the reveal.
# Audio starts only as the support table has finished lowering at 128/30.
mix("f1start",4.273,.607,.727,.305,0,3650,.36,.026,.19,.79,
    lambda s:contour([(0,.50),(.17,1.),(.46,.9),(.727,.48)],s),hp=55)

# Short, inaudibly smooth boundary fade and true-peak headroom. Output gain
# is fixed when rendering the AAC master, not a compressor across the arc.
p=max(max(map(abs,L)),max(map(abs,R)))
g=min(1.15,.85/max(p,.001))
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
print(f"5s stereo, RMS {20*math.log10(rms):.1f} dBFS, peak {20*math.log10(max(map(abs,pcm))/32767):.1f} dBFS")