# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Crystal Routing Citadel. A turning glass globe, beads of water and prism rods."""
import numpy as np
from numpy import exp, sin
from math import tau

from bench import RATE, Cue, Take, clock, gusts, hump

SHAFT = (.039, .067, .101, .149)


def glass(hz, fall, bright=.5):
    """A thin round vessel. Its rim modes climb as squares."""
    return [(hz*r, fall/(1+.9*i), bright**i) for i, r in enumerate((1, 2.32, 4.25, 6.63)) if hz*r < 18000]


def bowed(s, seconds, path, shimmer=.004):
    """A wet finger on a rim. The pitch breathes a little and never clicks."""
    t = clock(seconds)
    hz = np.interp(t/seconds, np.linspace(0, 1, len(path)), path)*(1+shimmer*sin(tau*4.3*t+s.random.random()*tau))
    phase = tau*np.cumsum(hz)/RATE
    return sin(phase)+.16*sin(2.32*phase)+.05*sin(4.25*phase)


def air():
    s = Take('W22', 'air', 35.52, True)
    for side in (-.7, .7):
        s.add(0, s.noise(s.seconds, 55, 170)*gusts(s, (1, 2, 3), .30, side*.1), side, .0055)
        s.add(0, s.noise(s.seconds, 900, 2300)*gusts(s, (1, 3, 4), .45, side*.1), side, .0011)
    # The globe goes round once in each third of the loop. Its rim sings as it passes.
    for turn in range(3):
        start = 11.84*turn
        for at, seconds, hz, pan in ((.3, 6.4, 293.7, (-.9, .9)), (5.6, 6.6, 440, (.9, -.9)), (3.2, 5.0, 587.3, (-.4, .8))):
            s.add(start+at, bowed(s, seconds, (hz*.998, hz, hz*1.002))*hump(seconds, 2.2), pan, .0105*(293.7/hz)**.4)
    # A bead tips from one cup to the next and falls down the stair.
    for start in (4.4, 17.9, 29.0):
        for i in range(5):
            s.bubble(start+.62*i-.02*i*i, 1240-135*i, .10, -.3+.15*i, .021*.86**i, .10)
            s.strike(start+.62*i-.02*i*i+.01, glass(1900-160*i, .16, .3), -.3+.15*i, .0085*.86**i, 6)
    return s.finish(2.0, .5, 2700, SHAFT)


def adjacent():
    s = Take('W22', 'adjacent', 2.64)
    # A tone from each end of the walkway. They drift, beat and become one.
    seconds = 1.55
    rise = np.minimum(1, clock(seconds)/.05)*np.minimum(1, (seconds-clock(seconds))/.03)
    s.add(.0, bowed(s, seconds, (466, 487, 519, 523.3, 523.3), .002)*rise, (-.9, -.1), .17)
    s.add(.0, bowed(s, seconds, (596, 566, 528, 523.3, 523.3), .002)*rise, (.9, .1), .17)
    # The interlocking ends meet and hold.
    for at, pan in ((1.50, -.12), (1.555, .12)):
        s.strike(at, [(735, .05, 1), (1610, .035, .7), (2890, .02, .4)], pan, .50, 8)
    s.strike(1.56, glass(523.3, .85, .4), 0, .50, 5)
    s.strike(1.56, [(174, .10, 1), (262, .07, .6)], 0, .45, 2)
    return s.finish(.9, .24, 4200, SHAFT[:2])


def fracture():
    s = Take('W22', 'fracture', 2.04)
    # One hard crack. It runs along the arc, and pieces drop into the shaft.
    s.strike(.02, [(2150, .03, 1), (3420, .022, .9), (5230, .015, .7), (640, .05, .8), (310, .07, .6)], -.2, .42, 14)
    s.crackle(.03, .26, 34, 1500, 6200, -.05, .30, .008)
    for i in range(6):
        s.strike(.05+.038*i, glass(1180+260*s.random.random(), .05, .7), -.3+.12*i, .26*.88**i, 12)
    for i in range(15):
        u = (i/14)**.8
        s.strike(.40+1.12*u+.03*s.random.random(), glass((3300-1650*u)*(1+.12*s.random.standard_normal()), .16, .5),
                 np.clip(.55*s.random.standard_normal(), -.9, .9), .34*(1-.55*u), 11)
    return s.finish(1.0, .30, 4200, SHAFT)


def rebuild():
    s = Take('W22', 'rebuild', 2.76)
    # Rods seat themselves one at a time, low to high. Each keeps ringing in the hum.
    notes = (293.7, 440, 587.3, 740, 880)
    for i, hz in enumerate(notes):
        at = .03+.27*i
        pan = (-.6, .5, -.3, .3, 0)[i]
        s.rub(at, .10, 1400, 4200, pan, .035, 1.)
        s.strike(at+.10, [(880+60*i, .035, 1), (2100+130*i, .025, .6)], pan, .40, 8)
        seconds = 2.35-at
        t = clock(seconds)
        swell = np.minimum(1, t/.22)*np.where(t < 1.62-at, 1, exp(-5.2*(t-(1.62-at))))*np.minimum(1, (seconds-t)/.04)
        s.add(at+.10, bowed(s, seconds, (hz*.985, hz, hz), .0025)*swell, pan, .085*(293.7/hz)**.25)
    s.strike(1.62, glass(880, .6, .4), 0, .28, 5)
    return s.finish(1.0, .26, 3400, SHAFT[:3])


CUES = {
    'air': Cue('The globe above the steps', 'A glass globe hums as it turns. Water beads drop from cup to cup.', None, air),
    'adjacent': Cue('Adjacent', 'Two glass tones slide together into one. The walkway locks between them.',
                    {'key': 'full', 'to': 'true'}, adjacent),
    'fracture': Cue('Fracture', 'A crystal arc cracks through. Splinters tinkle away down the shaft.',
                    {'key': 'tests', 'from': '2', 'to': '3'}, fracture),
    'rebuild': Cue('Rebuild', 'Prism rods click home one by one. Each adds a higher note to the hum.',
                   {'key': 'tests', 'from': '2', 'to': '3'}, rebuild),
}
