# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""Numerical foley tools shared by every room recipe. No samples or recordings.

An object is a set of ringing modes. A gesture is what excites them: a tap,
a scrape, a slipping joint or falling water. Rooms add their own reflections.
Loops are built on a circle, so nothing starts or stops at the join.
"""
from collections import namedtuple
from math import tau
from zlib import crc32

import numpy as np
from numpy import exp, sin

RATE = 48000
FRAME = 1152
# `when` names a reading the room already shows. The game's observations.ts
# defines its fields. W05.py places issued sounds without making new ones.
Cue = namedtuple('Cue', 'title caption when make')


def clock(seconds):
    return np.arange(round(seconds*RATE))/RATE


def filtered(y, ir):
    n = 1 << (len(y)+len(ir)-2).bit_length()
    return np.fft.irfft(np.fft.rfft(y, n)*np.fft.rfft(ir, n), n)[:len(y)+len(ir)-1]


def body(modes, seconds):
    """Impulse response of an object: (hertz, seconds to fall 60 dB, gain)."""
    t = clock(seconds)
    return sum(g*sin(tau*hz*t)*exp(-6.91*t/fall) for hz, fall, g in modes)


# Free bars, plates and boards do not ring in whole-number harmonics.
def bar(hz, fall, bright=.6):
    return [(hz*r, fall/(1+.7*i), bright**i) for i, r in enumerate((1, 2.756, 5.404, 8.933)) if hz*r < 19000]


def plate(hz, fall, bright=.75):
    return [(hz*r, fall/(1+.45*i), bright**i)
            for i, r in enumerate((1, 1.52, 2.31, 2.93, 4.17, 5.61, 7.4)) if hz*r < 19000]


def board(hz, fall=.12, bright=.55):
    return [(hz*r, fall/(1+.5*i), bright**i) for i, r in enumerate((1, 1.71, 2.58, 3.9, 5.7)) if hz*r < 19000]


class Take:
    def __init__(self, room, key, seconds, loop=False):
        frames = round(seconds*RATE/FRAME)*FRAME
        self.buf = np.zeros((frames, 2))
        self.loop = loop
        self.seconds = frames/RATE
        self.random = np.random.default_rng(crc32(f'spec007/{room}/{key}'.encode()))

    def add(self, at, y, pan=0., gain=1.):
        index = np.arange(len(y))+round(at*RATE)
        if self.loop:
            index %= len(self.buf)
        else:
            keep = index < len(self.buf)
            index, y = index[keep], y[keep]
        p = np.broadcast_to(np.asarray(pan, float), (len(y),)) if np.ndim(pan) == 0 else (
            np.interp(np.linspace(0, 1, len(y)), np.linspace(0, 1, len(pan)), pan))
        wave = gain*y[:, None]*np.sqrt(np.stack([.5-.5*p, .5+.5*p], axis=1))
        # A long loop event may pass its own beginning. Accumulate both.
        np.add.at(self.buf, index, wave)

    # Excitations -----------------------------------------------------------
    def noise(self, seconds, low, high):
        """Coloured noise with unit level. Periodic over its own length."""
        n = round(seconds*RATE)
        hz = np.fft.rfftfreq(n, 1/RATE)
        z = np.fft.rfft(self.random.standard_normal(n))
        # Open air fades gradually with pitch. A short scrape has a firmer edge.
        z *= (1-exp(-(hz/low)**2))/(1+(hz/high)**2.6) if self.loop else (1-exp(-(hz/low)**4))*exp(-(hz/high)**4)
        y = np.fft.irfft(z, n)
        return y/np.std(y)

    def sweep(self, seconds, path, width):
        """Noise carried along a moving centre pitch, for scrapes and whooshes."""
        t = clock(seconds)
        hz = np.exp(np.interp(t/seconds, np.linspace(0, 1, len(path)), np.log(path)))
        phase = tau*np.cumsum(hz)/RATE
        n = len(t)
        f = np.abs(np.fft.fftfreq(n, 1/RATE))
        z = np.fft.fft(self.random.standard_normal(n)+1j*self.random.standard_normal(n))*exp(-(f/width)**2)
        y = np.real(np.fft.ifft(z)*np.exp(1j*phase))
        return y/np.std(y)

    def tap(self, hardness):
        """A contact lasting a millisecond or so. Higher is harder."""
        n = round(RATE*max(.0004, .006/hardness))
        return np.hanning(n+2)[1:-1]*(1+.35*self.random.standard_normal(n))/n**.5

    # Gestures --------------------------------------------------------------
    def strike(self, at, modes, pan=0., gain=1., hardness=4., seconds=None):
        length = seconds or min(3., 1.15*max(m[1] for m in modes))
        self.add(at, filtered(self.tap(hardness), body(modes, length)), pan, gain)

    def slip(self, at, seconds, rates, modes, pan=0., gain=1., jitter=.18, rough=.3):
        """Stick and slip. A joint lets go many times a second as it moves."""
        t = clock(seconds)
        rate = np.interp(t/seconds, np.linspace(0, 1, len(rates)), rates)
        phase = np.cumsum(rate)/RATE
        train = np.zeros(len(t))
        beat = 0.
        while beat < phase[-1]:
            i = min(len(t)-1, int(np.searchsorted(phase, beat)))
            train[i] += 1+rough*self.random.standard_normal()
            beat += max(.25, 1+jitter*self.random.standard_normal())
        train *= sin(np.pi*t/seconds)**.7
        self.add(at, filtered(filtered(train, self.tap(3)), body(modes, 1.1*max(m[1] for m in modes))), pan, gain)

    def rub(self, at, seconds, low, high, pan=0., gain=1., shape=1.4, grain=0):
        t = clock(seconds)
        y = self.noise(seconds, low, high)*sin(np.pi*t/seconds)**shape
        if grain:
            # Uneven fibres. Never a steady tremolo.
            flutter = self.noise(seconds, max(1, grain*.35), grain)
            y *= np.clip(.65+.5*flutter, 0, 2)
        self.add(at, y, pan, gain)

    def crackle(self, at, seconds, count, low, high, pan=0., gain=1., fall=.006):
        for u in np.sort(self.random.random(count)):
            hz = low*(high/low)**self.random.random()
            self.strike(at+u*seconds, [(hz, fall, 1), (hz*1.83, fall*.6, .5)],
                        np.clip(pan+.2*self.random.standard_normal(), -1, 1),
                        gain*(.3+.7*self.random.random())*(1-.5*u), 14, fall*1.5)

    def bubble(self, at, hz, fall, pan=0., gain=1., rise=.12):
        """Air closing under water. The pitch climbs as it reaches the surface."""
        t = clock(fall*1.1)
        y = sin(tau*hz*(t+rise*t*t/fall))*exp(-6.91*t/fall)*np.minimum(1, t/.0012)
        self.add(at, y, pan, gain)

    # Rooms -----------------------------------------------------------------
    def finish(self, seconds, wet, dark, early=(.011, .019, .031, .047), diffuse=1.):
        """Reflections. A field gives a few short ones, a vault a long wash."""
        t = clock(seconds)
        n = len(self.buf)
        size = n if self.loop else 1 << (n+len(t)).bit_length()
        assert len(t) < n
        out = self.buf.copy()
        for side in range(2):
            ir = self.random.standard_normal(len(t))*exp(-6.91*t/seconds)*np.minimum(1, t/.018)
            f = np.fft.rfftfreq(len(ir), 1/RATE)
            ir = np.fft.irfft(np.fft.rfft(ir)*exp(-(f/dark)**2)*(1-exp(-(f/110)**2)), len(ir))
            ir *= diffuse*.5/np.linalg.norm(ir)
            for i, d in enumerate(early):
                ir[int(RATE*(d+side*.0017*(i+1)))] += .42*.72**i
            source = .7*self.buf[:, 1-side]+.3*self.buf[:, side]
            out[:, side] += wet*np.fft.irfft(np.fft.rfft(source, size)*np.fft.rfft(ir, size), size)[:n]
        if not self.loop:
            fade = round(.12*RATE)
            out[-fade:] *= (np.cos(np.linspace(0, np.pi, fade))*.5+.5)[:, None]
        out = ease(out, self.loop)
        return calm_start(out) if self.loop else out


def calm_start(pcm):
    """Turn a circular loop to its calmest crossing of zero.

    MP3 encoding begins from silence. A loop that starts away from zero comes
    back with a small step at the join, even when its master has none."""
    reach = 192
    level = np.abs(pcm).max(axis=1)
    around = np.lib.stride_tricks.sliding_window_view(np.pad(level, reach, 'wrap'), 2*reach+1).max(axis=1)
    return np.roll(pcm, -int(np.argmin(around)), axis=0)


def ease(pcm, loop):
    """Hold back the first milliseconds of a hit so its body can be heard.

    One slow gain for both channels, with a short look ahead. It never clips
    or reshapes a wave. A loop reads its own beginning as its future."""
    step = 48
    level = np.abs(pcm).max(axis=1).reshape(-1, step).max(axis=1)
    mode = 'wrap' if loop else 'edge'
    near = np.lib.stride_tricks.sliding_window_view(np.pad(level, 4, mode), 9).max(axis=1)
    # An atmosphere is measured from its ordinary level, a gesture from its peak.
    knee = 3.2*np.median(level) if loop else .14*level.max()
    gain = np.maximum(1, near/knee)**(-.8 if loop else -.78)
    window = np.hanning(9)[1:-1]
    gain = np.convolve(np.pad(gain, 3, mode), window/window.sum(), 'valid')
    at = np.arange(len(pcm))
    centres = (np.arange(-1, len(gain)+1)+.5)*step
    ends = np.pad(gain, 1, mode)
    return pcm*np.interp(at, centres, ends)[:, None]


def hump(seconds, power=1.):
    return sin(np.pi*np.linspace(0, 1, round(seconds*RATE)))**power


def decay(seconds, rate):
    """A quick start, an exponential fall and a clean stop."""
    t = clock(seconds)
    return exp(-rate*t)*np.minimum(1, t/.004)*np.minimum(1, (seconds-t)/.04)


def gusts(take, count, depth, seed_phase=0.):
    """A slow wandering level that returns to its start with the same slope."""
    u = np.arange(len(take.buf))/len(take.buf)
    y = sum(sin(tau*(k*u+p))/k**.5 for k, p in zip(count, take.random.random(len(count))+seed_phase))
    return np.exp(depth*y/len(count)**.5)
