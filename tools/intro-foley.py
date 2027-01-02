"""Create a continuous five-second assembly Foley from CC0 field recordings.

Usage: python tools/intro-foley.py <48 kHz PCM WAV directory> <output WAV>
The sources and attribution are in CREDITS.md. Filter and time-warp recordings
only; no tone generator, music, or sampled F1 recording.
"""
import array
import math
import sys
import wave
from pathlib import Path

src, out = map(Path, sys.argv[1:3])
SR = 48000
N = 5 * SR
left, right = [0.] * N, [0.] * N
sources = {}


def sound(name):
    if name not in sources:
        with wave.open(str(src / (name + ".wav")), "rb") as f:
            assert f.getframerate() == SR and f.getsampwidth() == 2
            ch = f.getnchannels()
            assert ch in (1, 2)
            samples = array.array("h", f.readframes(f.getnframes()))
            sources[name] = [sum(samples[i:i+ch])/(32768*ch)
                             for i in range(0, len(samples), ch)]
    return sources[name]


def smooth(a, b, k):
    q = max(0., min(1., (k-a)/(b-a)))
    return q*q*(3-2*q)


def contour(points, t):
    for i in range(1, len(points)):
        a,b = points[i-1],points[i]
        if t <= b[0]:
            return a[1] + (b[1]-a[1])*smooth(a[0], b[0], t)
    return points[-1][1]


def filter_clip(frames, hipass, lowpass, body):
    # Damped mechanical spectrum, not the ring of struck steel.
    # Two cascaded low-pass stages suppress the resonant metallic brightness.
    dc = lo = lo2 = thick = 0.
    h = 1-math.exp(-2*math.pi*hipass/SR)
    l = 1-math.exp(-2*math.pi*lowpass/SR)
    p = 1-math.exp(-2*math.pi*240/SR)
    for v in frames:
        dc += h*(v-dc)
        hi = v-dc
        lo += l*(hi-lo)
        lo2 += l*(lo-lo2)
        thick += p*(lo2-thick)
        yield lo2+body*thick


def mix(clip, t, rms, pan, envelope):
    gain = rms/max(.0001, math.sqrt(sum(v*v for v in clip)/len(clip)))
    l,r = math.sqrt((1-pan)/2), math.sqrt((1+pan)/2)
    for i,v in enumerate(clip):
        k = round(t*SR)+i
        if k >= N:
            break
        x = math.tanh(gain*v)*envelope(i/SR)
        left[k] += x*l
        right[k] += x*r


# Load changes span the keyframe schedule continuously: cell/table (0-.61),
# V6 & gearbox (.40-1.93), cockpit/skin (1.67-2.93), wings (2.67-3.50),
# wheels (2.93-3.85), tool release and table descent (3.85-4.30).
# Sustained hydraulic recording forms the physical acoustic space even
# through cuts; the real electric actuator provides a separate load response.
load = [(0,.52),(.45,.72),(.65,.59),(1.05,.9),(1.42,.53),(1.76,.82),
        (1.98,.62),(2.32,.75),(2.66,.83),(2.96,.68),(3.35,.96),
        (3.66,1.),(3.89,.78),(4.2,.53),(4.55,.25),(4.72,.10),(5.,0.)]
speed = [(0,.76),(.35,.89),(.61,.98),(.82,.81),(1.18,1.02),
         (1.44,.75),(1.9,.97),(2.4,.91),(2.92,1.03),(3.5,1.13),
         (3.88,.78),(4.3,.66),(5.,.53)]


def bed(name, start, rate, rms, pan, lowpass, body, amount):
    signal = sound(name)
    j = start*SR
    warped = []
    for i in range(N):
        k = int(j)
        u = j-k
        assert k+1 < len(signal), (name,j/SR)
        warped.append(signal[k]*(1-u)+signal[k+1]*u)
        j += rate * contour(speed,i/SR)
    clip = list(filter_clip(warped,45,lowpass,body))
    def env(t):
        # No gated rests. All shifts carry one machine texture to the next.
        return amount*(.12+.88*contour(load,t))*smooth(0,.10,t)*(1-smooth(4.53,5,t))
    mix(clip,0,rms,pan,env)


# Working lift at source 29-34 s; load shaped by camera-visible transport.
bed("hydraulic",29.0,1.,.21,-.10,1250,.25,1.)
# A real table actuator's steady mid-range mechanical chatter broadens
# the movement, not an artificial drone or a repeated hard impact.
bed("lift",1.2,1.1,.115,.15,1150,.50,.90)
bed("motor",21.75,.68,.10,0,1700,.12,.70)


def detail(name, t, start, duration, rms, pan, lowpass=1200,
           fadein=.025, fadeout=.07, body=.25):
    frames=sound(name)[round(start*SR):round((start+duration)*SR)]
    clip=list(filter_clip(frames,65,lowpass,body))
    return mix(clip,t,rms,pan,lambda s:smooth(0,fadein,s)*(1-smooth(duration-fadeout,duration,s)))

# Avoid the earlier exposed cast-iron clangs and ratchets entirely. These
# three short damped mechanical contacts are integrated below the motor bed.
# The smooth current texture continues between each action.
detail("piston",.48,.10,.40,.049,-.14,550,.05,.14,.4)
detail("heavy",1.32,.08,.30,.079,.08,620,.015,.14,.5)
detail("piston",1.8,.30,.36,.055,.08,620,.04,.14,.4)
detail("pneumatic",2.10,.12,.32,.043,-.18,1350,.045,.13,.15)
detail("pneumatic",2.84,1.7,.38,.056,.12,1500,.025,.12,.15)
# Real wheel-gun engagement; low-pass eliminates the striking metal ring.
detail("heavy",3.64,.07,.29,.095,-.25,1200,.025,.08,.35)
detail("air",3.73,1.97,.28,.085,.28,1500,.024,.10,.30)
# Pressure-release and deceleration continue into the final locked hero.
detail("pneumatic",3.90,2.10,.31,.061,0,1350,.025,.12,.20)
detail("piston",4.10,.89,.43,.045,0,700,.06,.17,.35)

# Peak-aware gain, plus a final ramp down. AAC encoding may add overshoot:
# leave enough headroom for the final -2.7 dB export trim.
peak=max(max(map(abs,left)),max(map(abs,right)))
scale=min(1.15,.80/max(peak,.001))
pcm=array.array("h")
for i,(l,r) in enumerate(zip(left,right)):
    pcm.extend((round(32767*l*scale),round(32767*r*scale)))
with wave.open(str(out),"wb") as f:
    f.setnchannels(2)
    f.setsampwidth(2)
    f.setframerate(SR)
    f.writeframes(pcm.tobytes())
rms=math.sqrt(sum(x*x for x in pcm)/len(pcm))/32767
print(f"5s stereo, RMS {20*math.log10(rms):.1f} dBFS, peak {20*math.log10(max(map(abs,pcm))/32767):.1f} dBFS")