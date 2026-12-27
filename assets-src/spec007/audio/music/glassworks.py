# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""Patches for the second book: glass, rail and harbor. Numerical, 48 kHz.

Book one's orchestra.py is pinned by its receipt, so these voices join the
travelling players at import instead of editing that file. Names must be new.
"""
from math import tau
import numpy as np
from numpy import sin, exp
import orchestra
from workshop import clock

# Attack and release in seconds.
ENVELOPES = {
    'harmonic': (.19, .95), 'crystal': (.003, 1.1), 'buoy': (.004, 1.7),
    'organ': (.045, .16), 'cornet': (.021, .13), 'horn': (.061, .36),
    'tuba': (.041, .3), 'section': (.17, .52),
    'brush': (.011, .09), 'punch': (.0012, .13), 'snare': (.0015, .13),
}


def partials(phase, levels):
    return sum(level*sin(n*phase) for n, level in levels)


def patch(name, pitch, duration, velocity):
    attack, release = ENVELOPES[name]
    t = clock(duration+release)
    env = sin(np.minimum(1, t/attack)*tau/4)**2
    env *= exp(-5.1*np.maximum(0, t-duration)/release)
    env *= np.minimum(1, (duration+release-t)/.012)
    f = 440*2**((pitch-69)/12)
    p = tau*f*t
    v = velocity/90
    if name == 'harmonic':
        # A wet finger on a turning rim: nearly pure, two rims beating a
        # fraction of a hertz apart, and a slow swell once a revolution.
        turn = sin(tau*1.13*t+.4*pitch)
        y = .56*sin(p+.05*sin(tau*4.1*t))+.44*sin(p+tau*.62*t)
        y += .085*sin(2*p+.3*turn)+.034*sin(3.01*p)*(1+turn)
        y *= .87+.13*turn
    elif name == 'crystal':
        # Free-ringing glass. Upper modes are stretched and die first.
        y = sin(p)*exp(-1.7*t)+.27*sin(2.756*p)*exp(-4.8*t)
        y += .11*sin(5.404*p)*exp(-12*t)+.19*sin(1.0016*p)*exp(-1.2*t)
        y += .13*sin(2*p)*exp(-3.1*t)
    elif name == 'buoy':
        # Hum, tierce and strike note of a small iron bell in salt air.
        y = .52*sin(p)*exp(-.9*t)+.33*sin(.5*p)*exp(-.6*t)
        y += .26*sin(1.19*p)*exp(-1.6*t)+.2*sin(2.01*p)*exp(-2.6*t)
        y += .12*sin(3.02*p)*exp(-6*t)
    elif name == 'organ':
        # Two ranks of free reeds on leaky bellows.
        wheeze = sin(tau*3.2*t+.7*sin(tau*.9*t))
        rank = [(1, .6), (2, .34), (3, .29), (4, .14), (5, .12), (6, .05), (7, .05)]
        y = .6*partials(p+.05*wheeze, rank)+.4*partials(1.0031*p, rank)
        y *= .9+.075*wheeze
    elif name in ('cornet', 'horn', 'tuba'):
        # Harmonics open with lip pressure. A brass note is brighter in the
        # middle than at either end, and starts slightly under pitch.
        top, tilt, rate, depth, scoop = {
            'cornet': (9, .71, 5.4, .1, .5), 'horn': (6, .5, 4.7, .13, .75),
            'tuba': (5, .53, 3.9, .05, .55)}[name]
        press = np.minimum(1, t/(2.7*attack))*(.72+.28*exp(-2.2*t))
        press = np.clip(press*(.62+.42*v), 0, 1.05)
        q = p-scoop*(1-exp(-27*t))+depth*sin(tau*rate*t)*np.minimum(1, t/.52)**2
        y = sin(q)
        for n in range(2, top+1):
            y += tilt**(n-1)*press**(.55*n)*sin(n*q)
    elif name == 'section':
        # Four desks, each with its own bow speed.
        y = 0
        for cents, rate, level in [(-6, 4.6, .27), (-2, 5.3, .28), (3, 4.9, .25), (7, 5.6, .2)]:
            q = p*2**(cents/1200)+.21*sin(tau*rate*t+cents)*np.minimum(1, t/.6)
            y += level*partials(q, [(1, 1), (2, .41), (3, .25), (4, .13), (5, .07)])
        y *= .84+.16*sin(np.minimum(1, t/duration)*tau/2)
    else:
        rng = np.random.default_rng(217*pitch+velocity)
        noise = rng.normal(size=len(t))
        if name == 'brush':
            # Wire on a wheel rim. Pitch sets the centre of a narrow hiss.
            hz = np.fft.rfftfreq(len(t), 1/48000)
            y = np.fft.irfft(np.fft.rfft(noise)*exp(-(np.log((hz+1)/(8*f))/.42)**2), len(t))
            y *= .55/np.std(y)*exp(-9*t)
        elif name == 'punch':
            # Jaw, ticket, spring.
            y = sin(p)*exp(-38*t)+.6*sin(2.41*p)*exp(-55*t)
            y += .33*np.convolve(noise, [.5, 0, -.5], mode='same')*exp(-150*t)
        else:
            y = .55*sin(p-1.1*(1-exp(-60*t)))*exp(-26*t)
            y += .42*np.convolve(noise, [.25, .5, .25], mode='same')*exp(-21*t)
    return y*env*v


def join():
    """Add these voices to the players that stems() already calls."""
    earlier = orchestra.instrument
    assert not set(ENVELOPES) & set(orchestra.ENVELOPES)

    def instrument(name, *note):
        return (patch if name in ENVELOPES else earlier)(name, *note)
    orchestra.instrument = instrument
