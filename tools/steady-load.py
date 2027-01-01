"""Regenerate the constant-load layer with Python and NumPy."""
import wave
import numpy as np

rate = 24000
with wave.open('assets/drive.wav','rb') as f:
    assert f.getframerate() == rate and f.getnchannels() == 1
    f.setpos(round(.84*rate))
    source = np.frombuffer(f.readframes(round(1.135*rate)), '<i2') / 32768.

# Average the recorded spectrum without the repeating pass-by sweep.
n = 2048
frames = np.lib.stride_tricks.sliding_window_view(source,n)[::384]
power = np.mean(abs(np.fft.rfft(frames*np.hanning(n)))**2, axis=0)
envelope = np.sqrt(np.convolve(power, np.hanning(15)/7, 'same'))
length = rate*3
freq = np.fft.rfftfreq(length, 1/rate)
env = np.interp(freq, np.fft.rfftfreq(n,1/rate), envelope)
env *= np.clip((freq-110)/130,0,1)*np.clip((8500-freq)/1000,0,1)
rng = np.random.default_rng(44)
phase = 2*np.pi*np.arange(length)/rate
tones = np.zeros(length)
# Clear the sidebands close to the dominant orders to avoid slow beats.
for h,level in [(137,.16),(274,.77),(548,.61),(822,.23),(1096,.12),(1370,.055)]:
    env *= np.clip((abs(freq-h)-13)/22,0,1)
    tones += level*np.sin(phase*h+rng.random()*2*np.pi)
noise = np.fft.irfft(env*np.exp(2j*np.pi*rng.random(len(freq))))
x = np.tanh(tones/np.std(tones)*.17+noise/np.std(noise)*.145)
window = np.hanning(2400)
p = np.pad(x*x,(1200,1199),mode='wrap')
x *= .21/np.sqrt(np.convolve(p,window/window.sum(),'valid'))
with wave.open('assets/steady.wav','wb') as f:
    f.setparams((1,2,rate,0,'NONE','not compressed'))
    f.writeframes((np.clip(x,-1,1)*30000).astype('<i2').tobytes())
