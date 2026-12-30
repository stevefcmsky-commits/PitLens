"""Rebuild the short looping mono layers from decoded recordings in CREDITS.md.

Usage: python tools/drive-samples.py <folder with 24000 Hz mono source WAVs>
Requires NumPy and SciPy. No network access at runtime or while building.
"""
import sys
from pathlib import Path
import numpy as np
from scipy import signal
from scipy.io import wavfile

sources = Path(sys.argv[1])
rate = 24000


def layer(number, start, length, cross, low, high, order=None):
    sr, data = wavfile.read(sources / f"{number}.wav")
    assert sr == rate and data.ndim == 1
    data = data.astype(float) / 32768
    # Remove the pass-by pitch sweep before adding the live engine speed.
    # Each anchor is a measured peak in Hz at the indicated source time.
    clock = np.arange(len(data)) / sr
    if order:
        reference, anchors = order
        ts, hz = zip(*anchors)
        flat = np.cumsum(np.interp(clock, ts, hz) / reference) / sr
        start = np.interp(start, clock, flat)
        clock = flat
    x = np.interp(start + np.arange(round((length + cross) * sr)) / sr, clock, data)
    x = signal.sosfiltfilt(signal.butter(3, [low, high], btype="bandpass", fs=sr, output="sos"), x)
    # Compensate distance-to-mic changes without flattening combustion pulses.
    power = np.convolve(x*x, np.ones(2400)/2400, 'same')
    x /= np.sqrt(power + np.mean(power)*.28)
    n = round(cross * sr)
    blend = .5 - .5*np.cos(np.pi*np.arange(n)/n)
    x[:n] = blend*x[:n] + (1-blend)*x[-n:]
    x = x[:-n]
    assert len(x) == round(length * sr)
    return np.tanh(x * .30)


layers = [
    layer(755999, 1.32, .84, .12, 68, 5600, (200, [(1.34,244),(1.45,237),(1.7,216),(2.1,184),(2.6,145)])),
    layer(400130, 4.26, 1.135, .15, 134, 8100, (274, [(4.3,286),(4.6,283),(4.95,276),(5.2,270),(5.6,264)])),
    layer(400130, 6.63, 1.49, .22, 136, 7000, (232, [(6.63,227),(7.1,230),(7.72,233),(8.3,236)])),
    layer(481668, 2.91, .81, .16, 225, 4350),
    layer(481668, .43, .55, .12, 310, 5600),
]
wavfile.write("assets/drive.wav", rate, (np.concatenate(layers)*30000).astype("<i2"))
