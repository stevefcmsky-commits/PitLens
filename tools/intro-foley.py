"""Rebuild the five-second opening Foley from the listed CC0 field recordings.

Usage: python tools/intro-foley.py <directory of 48 kHz PCM WAV files> <output.wav>
Decode the CC0 previews to 48 kHz signed 16-bit WAV beforehand. No synthetic
music, engine recording, or soundtrack has been added.
"""
import math
import wave
import array
import sys
from pathlib import Path

src, out = map(Path, sys.argv[1:3])
SR = 48000
SECONDS = 5
N = SR * SECONDS
left, right = [0.] * N, [0.] * N
sources = {}

def sound(name):
    if name not in sources:
        with wave.open(str(src / (name + ".wav")), "rb") as f:
            assert f.getframerate() == SR and f.getsampwidth() == 2
            ch = f.getnchannels()
            assert ch in (1, 2)
            samples = array.array("h", f.readframes(f.getnframes()))
            sources[name] = [sum(samples[i:i + ch]) / (32768 * ch) for i in range(0, len(samples), ch)]
    return sources[name]

def add(name, t, start, duration, rms, pan=0, fadein=.008, fadeout=.045, body=0):
    # Real sample, de-rumbled (45 Hz), with optional low-mid body enhancement.
    # Small pan changes indicate the location of the visible moving parts.
    old = lo = 0.
    low_alpha = 1 - math.exp(-2 * math.pi * 45 / SR)
    body_alpha = 1 - math.exp(-2 * math.pi * 200 / SR)
    frames = sound(name)[round(start*SR):round((start+duration)*SR)]
    clip = []
    for v in frames:
        old += low_alpha * (v - old)
        hi = v - old
        lo += body_alpha * (hi - lo)
        clip.append(hi + body * lo)
    norm = rms / max(.0001, math.sqrt(sum(v*v for v in clip) / len(clip)))
    l, r = math.sqrt((1-pan)/2), math.sqrt((1+pan)/2)
    for i, v in enumerate(clip):
        k = round(t*SR)+i
        if k >= N:
            break
        env = min(1., i/max(1,fadein*SR), (len(clip)-1-i)/max(1,fadeout*SR))
        x = math.tanh(norm*v)*env
        left[k] += x*l
        right[k] += x*r

# The current actual animation has a 150-frame keyframe track at 30 fps.
# 0–18: cell and support; 12–42: power unit; 33–58: gearbox/floor;
# 50–68: cockpit; 66–88: skin; 80–105: nose/wings; 88–115: hubs;
# 115–129: ram release/table drop. Finish without a music sting.
for t,start,dur,pan,rms in [
    (.00,.42,.62,-.16,.060),(.42,4.61,.94,.22,.055),
    (1.08,6.18,.84,.12,.062),(1.70,2.09,.56,-.09,.044),
    (2.16,5.16,.76,.16,.052),(2.76,1.47,.76,-.15,.053),
    (3.0,3.40,.77,.19,.048),(3.80,4.61,.47,0,.045)]:
    add("servo",t,start,dur,rms,pan,.03,.07,.55)
# Actual iron impacts: preserve attack and short recorded hall tail. No
# booming riser or exaggerated explosion. A restrained body EQ adds mass.
for t,start,dur,rms,pan in [
    (.577,2.60,.26,.170,-.12), (1.365,17.08,.35,.205,.12),
    (1.865,11.43,.28,.175,.05), (2.245,14.24,.19,.115,-.18),
    (2.91,5.81,.22,.140,.17), (3.418,19.48,.23,.150,-.2),
    (4.225,2.60,.34,.205,0)]:
    add("clang",t,start,dur,rms,pan,.004,.065,.85)
# Contacts/locks: socket wrench and the actual metal latch have much
# smaller mass than the power-unit seating above.
for t,start,pan in [(.61,.29,-.15),(1.43,8.19,.12),(1.93,25.67,.02),
                    (2.27,31.51,-.18),(2.95,33.88,.14),(3.48,47.42,-.2)]:
    add("latch",t,start,.13,.091,pan,.002,.025,.15)
# Rear and front hub tools seat at frames 112 and 115. The second shot is
# staggered 100 ms; actual pneumatic wrench and wrench against a workbench.
add("heavy",3.68,.07,.32,.175,-.35,.006,.035,.55)
add("air",3.75,1.965,.26,.135,.34,.008,.045,.42)
add("ratchet",3.86,4.53,.20,.085,.16,.006,.03,.18)
# Short pressure release as supports withdraw.
add("pneumatic",.64,.51,.20,.042,-.12,.004,.06)
add("pneumatic",1.43,1.83,.17,.052,.15,.004,.05)
add("pneumatic",3.92,2.21,.22,.055,.04,.004,.08)
add("pneumatic",4.25,1.83,.19,.043,0,.005,.065)

# Keep attacks unclipped and leave headroom for the existing showroom sound.
peak = max(max(map(abs,left)), max(map(abs,right)))
scale = min(1.3, .84/max(peak,.001))
pcm = array.array("h")
for i,(l,r) in enumerate(zip(left,right)):
    env = min(1., i/(.009*SR), (N-1-i)/(.09*SR))
    pcm.extend([round(32767*l*scale*env), round(32767*r*scale*env)])
with wave.open(str(out),"wb") as f:
    f.setnchannels(2)
    f.setsampwidth(2)
    f.setframerate(SR)
    f.writeframes(pcm.tobytes())
rms=math.sqrt(sum(x*x for x in pcm)/len(pcm))/32767
print(f"{SECONDS}s stereo, RMS {20*math.log10(rms):.1f} dBFS, peak {20*math.log10(max(map(abs,pcm))/32767):.1f} dBFS")