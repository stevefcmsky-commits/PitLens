"""Render 2026 PU-group *illustrative* ignition designs over the exact assembly bed.

The hybrid-era racing sample is CC BY 4.0 (monkeyman535, Freesound 400130).
The five timbre profiles are artistic resonance envelopes, NOT measured
Ferrari/Mercedes/Honda/Audi/Red Bull Ford acoustic signatures. A licensed
2026 recording may replace any group without changing the picture or mapping.
Usage: python tools/intro-power-unit.py assembly-only.wav output-directory
"""
import array, json, math, sys, wave
from pathlib import Path

ROOT=Path(__file__).resolve().parent.parent
RATE=48000
START=4.34
BED_END=5.7
END=6.1
PROFILES={
    # Distinguishable illustrative mix choices: rise duration, peak RPM,
    # exhaust body, upper-mid opening, turbo resonance and ambient width.
    "ferrari":(.59,10900,.32,5300,1750,.18),
    "mercedes":(.68,10500,.25,4600,1450,.12),
    "red-bull-ford":(.52,11200,.38,4900,1600,.20),
    "honda":(.62,11000,.21,5600,2000,.14),
    "audi":(.73,10300,.40,4200,1250,.22),
}
def read(path):
    with wave.open(str(path),"rb") as f:
        a=array.array("h",f.readframes(f.getnframes()))
        return f.getframerate(),f.getnchannels(),a
sr,ch,drive=read(ROOT/"assets/drive.wav")
assert sr==24000 and ch==1
# Precisely the two F1 recording-based layers, not the generic car or tyre samples.
load=drive[round(.84*sr):round((.84+1.135)*sr)]
lift=drive[round((.84+1.135)*sr):round((.84+1.135+1.49)*sr)]
sr,ch,bed=read(Path(sys.argv[1]))
assert sr==RATE and ch==2 and len(bed)==round(BED_END*RATE)*2
# The picture and all fixture/assembly cues remain unchanged. Only the
# engine tail continues for another 400 ms after the old bed has faded.
bed.extend([0]*(round(END*RATE)*2-len(bed)))
out=Path(sys.argv[2])
out.mkdir(parents=True,exist_ok=True)
def smooth(t):
    x=max(0.,min(1.,t))
    return x*x*(3-2*x)
def loop(data,x):
    p=int(x)%len(data)
    a=x-int(x)
    return (data[p]*(1-a)+data[(p+1)%len(data)]*a)/32768
def db(x):
    return round(20*math.log10(max(1e-9,x)),2)
def build_voice(profile,flare):
    rise,peak,body,edge,turbo,width=profile
    count=round(((END if flare else BED_END)-START)*RATE)
    lp=thick=mid=bite_band=phase=p=q=0.
    sample=[]
    reference=[]
    for i in range(count):
        t=i/RATE
        # Starter catches at idle before throttle opens; a torque blip then
        # settles. 3 combustion events per crankshaft revolution on a V6.
        catch=smooth(t/.085)
        gas=smooth((t-.065)/rise)*(1-.82*smooth((t-.88)/(.64 if flare else .4)))
        bite=smooth((gas-.46)/.54)
        rpm=3600+(peak-3600)*gas+(1120*bite if flare else 0.)
        p+=.5*rpm/10960
        q+=.5*rpm/9280
        raw=loop(load,p)*(.38+.62*gas)+loop(lift,q)*(.35*(1-gas)+.10)
        phase+=rpm/20/RATE
        # A restrained phase-locked exhaust pressure pulse reinforces the
        # recorded combustion texture; not a separate musical oscillator.
        pulse=(math.sin(2*math.pi*phase)+.27*math.sin(4*math.pi*phase)+.13*math.sin(6*math.pi*phase))*.068
        thick+=(1-math.exp(-2*math.pi*320/RATE))*(raw-thick)
        lp+=(1-math.exp(-2*math.pi*edge/RATE))*(raw-lp)
        mid+=(1-math.exp(-2*math.pi*turbo/RATE))*(lp-mid)
        # Only the upper revs open the exhaust presence band. The two-pole
        # lowpass still rolls off the piercing top and the onset stays unchanged.
        base=(lp+body*thick+.10*(lp-mid)+pulse)*catch
        bite_band+=(1-math.exp(-2*math.pi*4600/RATE))*(lp-mid-bite_band)
        # Lift the combustion harmonics and broad exhaust presence together,
        # with no extra piercing whistle or hard limiter oscillation.
        flare_pulse=.038*(math.sin(8*math.pi*phase)+.50*math.sin(10*math.pi*phase)) if flare else 0.
        v=base+bite*((1.50 if flare else .90)*bite_band+(.58 if flare else .22)*pulse+flare_pulse)*catch
        envelope=(.48+.52*gas)*(1-smooth((t-(1.27 if flare else 1.04))/(.49 if flare else .32)))
        reference.append(base*envelope)
        sample.append(v*envelope*(1+(.43 if flare else .07)*bite))
    return sample,reference

def render(profile):
    rise,peak,body,edge,turbo,width=profile
    sample,_=build_voice(profile,True)
    _,reference=build_voice(profile,False)
    count=len(sample)
    energy=math.sqrt(sum(v*v for v in reference)/len(reference))
    g=.35/max(.001,energy)
    result=array.array("h",bed)
    delay=round((.008+width*.02)*RATE)
    maximum=0.
    for i,raw in enumerate(sample):
        main=math.tanh(g*raw)
        side=math.tanh(g*sample[max(0,i-delay)])*width if i>delay else 0
        k=round(START*RATE)+i
        l=(main+side*.33)*.86
        r=(main-side*.33)*.86
        for channel,v in enumerate((l,r)):
            n=2*k+channel
            existing=result[n]/32768
            # Engine-only safety ceiling; do not alter the existing assembly bus.
            # Smoothly confine only the added engine to the remaining headroom.
            mixed=existing+v
            if abs(mixed)>.80:
                mixed=math.copysign(.80+.08*math.tanh((abs(mixed)-.80)/.08),mixed)
            result[n]=round(mixed*32767)
            maximum=max(maximum,abs(mixed))
    return result,{"rmsDbfs":db(math.sqrt(sum((x/32768)**2 for x in result[round(START*RATE)*2:])/(2*count))),"samplePeakDbfs":db(maximum)}
report={}
for key,profile in PROFILES.items():
    data,stats=render(profile)
    with wave.open(str(out/(key+".wav")),"wb") as f:
        f.setnchannels(2);f.setsampwidth(2);f.setframerate(RATE);f.writeframes(data.tobytes())
    assert data[:round(START*RATE)*2]==bed[:round(START*RATE)*2]
    report[key]={"authority":"illustrative sound design, not 2026 recording", "start":START,"duration":round(END-START,2),"parameters":profile,**stats}
(out/"profiles.json").write_text(json.dumps(report,indent=2)+"\n",encoding="utf-8")
print(json.dumps(report,indent=2))