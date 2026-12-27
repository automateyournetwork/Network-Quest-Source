# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The travelling players. Bespoke 48 kHz numerical patches alongside the Hall's."""
from math import tau
import numpy as np
from numpy import sin, exp
from workshop import RATE, clock, place, space, tone

# Attack and release lengths in seconds. The short mechanical voices decay
# independently of the key, so a held MIDI key cannot sustain a drum.
ENVELOPES = {
    'pipe': (.035, .28), 'chalumeau': (.057, .26), 'bassoon': (.029, .17),
    'bow': (.13, .37), 'call': (.023, .22), 'concert': (.05, .31),
    'vellum': (.004, .22), 'wire': (.006, .82), 'gut': (.011, .49),
    'stamp': (.002, .21), 'rock': (.002, .19), 'rivet': (.0015, .29),
    'tabor': (.002, .2), 'drum': (.006, .32),
}


def instrument(name, pitch, duration, velocity):
    if name not in ENVELOPES:
        return tone(name, pitch, duration, velocity)
    attack, release = ENVELOPES[name]
    t = clock(duration + release)
    envelope = sin(np.minimum(1, t/attack) * tau/4)**2
    envelope *= exp(-5.2*np.maximum(t-duration, 0)/release)
    envelope *= np.minimum(1, (duration+release-t)/.013)
    f = 440*2**((pitch-69)/12)
    x = tau*f*t
    v = velocity / 90
    if name in ('pipe', 'chalumeau', 'bassoon', 'call', 'concert'):
        # Short, low-pressure entrance, delayed finger vibrato. The bore
        # and changing reed buzz distinguish the two sentries at the arch.
        rate, depth, onset, odd, even, colour = {
            'pipe':      (5.22, .155, .48, .18, .21, .043),
            'chalumeau': (4.45, .145, .21, .42, .04, .145),
            'bassoon':   (4.87, .132, .28, .31, .43, .31),
            'call':      (5.66, .24, 1.17, .26, .37, .16),
            'concert':   (5.04, .19, .56, .074, .165, .028),
        }[name]
        wave = sin(tau*rate*t+.32*sin(8*t))*np.minimum(1, t/.29)**2
        p = x - onset*(1-exp(-31*t)) + depth*wave
        reed = v*(.67+.55*exp(-9*t)+.16*sin(np.minimum(1,t/duration)*tau/2))
        y = sin(p + colour*reed*sin(2*p)) + reed*(even*sin(2*p)+odd*sin(3*p))
        y += colour*reed*(.58*sin(5*p)+.24*sin(7*p)+.22*sin(4*p))
        y *= 1 + .036*wave
        if name in ('pipe', 'concert'):
            # Edge noise is band-limited and tied to the tongue attack.
            rng = np.random.default_rng(208*pitch+velocity)
            breath = np.convolve(rng.normal(size=len(t)), [1,2,1,0,-1,-2,-1], mode='same')
            y += (.019*exp(-14*t)+.003)*breath
    elif name == 'bow':
        # Two close strings with independent bow speed and a slow swell.
        p = x + .18*sin(tau*5.08*t)*np.minimum(1, t/.39)
        q = x*.9986 - .14*sin(tau*4.65*t)
        brightness = .6+.35*sin(np.minimum(1,t/duration)*tau/2)
        y = .52*sin(1.0014*p)+.48*sin(q)
        y += brightness*(.23*sin(2*p)+.19*sin(2*q)+.2*sin(3*p)+.12*sin(3*q))
        y += .13*brightness**2*sin(4*p+.11*sin(3*q))
        y *= .78+.23*brightness
    elif name in ('wire','gut','vellum'):
        bite, ratio, detune, damping = {
            'wire': (.56, 3.007, 1.0021, 1.78),
            'gut': (.31, 1.998, .9974, 2.82),
            'vellum': (.91, 4.127, 1.0065, 6.49),
        }[name]
        p = x+.57*(1-exp(-22*t))
        y = .73*sin(p+bite*v*exp(-22*t)*sin(x*ratio))+.27*sin(p*detune)
        y += .31*sin(2.002*p)*exp(-2*t)+bite*.37*sin(3.01*p)*exp(-3*t)
        y += .09*sin(5.06*p)*exp(-11*t)
        y *= exp(-damping*t)
    else:
        # Heads, shell and fast rim. Tuned exponents let a rivet ring
        # further than a wax seal. No sampled transients.
        bend, ratio, decay, rim = {
            'stamp': (2.1, 2.66, 17.4, .42), 'rock': (.29, 2.18, 19.5, .32),
            'rivet': (.1, 2.79, 9.9, .16), 'tabor': (1.9, 1.62, 13.9, .36),
            'drum': (2.53, 1.54, 8.7, .23),
        }[name]
        p = x+bend*(1-exp(-85*t))
        y = (sin(p)+.41*sin(ratio*p)*exp(-6*t)+rim*sin(3.67*p)*exp(-26*t))*exp(-decay*t)
        y += rim*exp(-124*t)*sin(6.29*x+.8*sin(1.59*x))
    return envelope*y*v


def stems(score, *, hall=True, wet=1., loop=True):
    """Fold the final releases and opposite-wall reflections into bar one."""
    seconds = 60/(score['quarterBpm'] * score['ticksPerQuarter'])
    frames = round(score['totalTicks']*seconds*RATE)
    assert frames % 1152 == 0 and 0 <= wet <= 1
    for name in dict.fromkeys(p['stem'] for p in score['tracks']):
        direct = np.zeros((frames, 2))
        for part in score['tracks']:
            if part['stem'] != name:
                continue
            for start, note, length, velocity in part['notes']:
                y = instrument(part['instrument'], note, length*seconds, velocity)
                if not loop:
                    # Final cadences are allowed to ring without wrapping.
                    assert round(start*seconds*RATE)+len(y) <= frames
                place(direct, start*seconds, y, part['pan'], part['gain'])
        reflected = space(direct, 'W05' if hall else 'W21', loop)
        yield name, (1-wet)*direct + wet*reflected
