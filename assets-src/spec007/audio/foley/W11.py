# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Valley of DUALity. Slate, packed snow, leather and a hollow branch."""
import numpy as np

from bench import Cue, Take, bar, board, gusts, hump, plate


def air():
    s = Take('W11', 'air', 34.2, True)
    for side in (-.95, .95):
        swell = gusts(s, (2, 3, 5, 7), .5, side*.1)
        s.add(0, s.noise(s.seconds, 330, 1050)*swell, side, .0135)
        # Loose snow runs along the crust behind each gust.
        s.add(0, s.noise(s.seconds, 1900, 3900)*swell**2.2, side, .0029)
        s.add(0, s.noise(s.seconds, 90, 260)*gusts(s, (1, 2), .3, side*.1), side, .010)
    # The ridge sings thinly above the shelter.
    for at, seconds, hz, pan in ((4.8, 4.2, 905, -.7), (14.9, 3.6, 1010, .6), (25.6, 4.4, 840, -.2)):
        s.add(at, s.sweep(seconds, (hz*.9, hz*1.07, hz*.93), 22)*hump(seconds, 1.8), pan, .0042)
    # Cold timbers tick, then take the load.
    for at, pan in ((2.1, .35), (11.6, -.4), (20.9, .3), (31.0, -.35)):
        s.strike(at, board(415, .05), pan, .062, 4)
        s.slip(at+.35, 1.1, (15, 24, 13), board(158, .13), pan, .026, .3)
    return s.finish(.28, .1, 2800)


def slide():
    s = Take('W11', 'slide', 3.12)
    # A slate shelf lets go. Its rubble bounces past and the snow settles after it.
    s.strike(.02, plate(610, .09, .85), -.3, .9, 10)
    s.strike(.09, plate(455, .1, .85), -.2, .7, 8)
    s.rub(.08, 1.55, 60, 420, (-.4, .5), .30, .8, 15)
    s.rub(.10, 1.5, 420, 2300, (-.4, .5), .10, .9, 26)
    for i in range(46):
        u = s.random.random()**.8
        size = s.random.random()
        s.strike(.18+1.45*u, plate(170*5**size, .05+.05*(1-size), .7), np.clip(-.4+.9*u+.3*s.random.standard_normal(), -1, 1),
                 (.55-.38*size)*(1-.55*u)*(.5+s.random.random()), 4+4*size)
    s.strike(.62, [(52, .4, 1), (79, .3, .8), (127, .2, .4)], .1, .9, 1.)
    s.rub(1.45, 1.15, 700, 3000, .4, .028, .9, 20)
    return s.finish(.8, .26, 2700, (.071, .127, .211))


def strap():
    s = Take('W11', 'strap', 1.44)
    # Leather runs through the frame. The tongue drops and the pack is tugged.
    s.slip(.0, .46, (90, 165, 120), [(560, .028, 1), (905, .02, .6), (1480, .012, .3)], (-.3, .1), .26, .22, .4)
    s.rub(.0, .47, 500, 2600, (-.3, .1), .07, .8, 48)
    s.strike(.50, bar(1980, .15, .55), .1, .22, 8)
    s.strike(.63, bar(1540, .07, .5), .12, .42, 9)
    s.strike(.634, board(415, .035), .12, .3, 4)
    s.slip(.80, .2, (48, 95), [(345, .05, 1), (590, .035, .6)], .05, .3, .2, .3)
    s.strike(1.02, [(118, .09, 1), (187, .06, .7), (330, .03, .3)], 0, 1., 1.4)
    return s.finish(.25, .1, 4400)


def paws(s, start, count, step, pans, gains):
    """Small quick feet on crust. Each breaks through a little differently."""
    for i in range(count):
        u = i/(count-1)
        at = start+step*i+.008*s.random.standard_normal()+(.022 if i % 2 else 0)
        g, pan = gains[0]*(gains[1]/gains[0])**u, pans[0]+(pans[1]-pans[0])*u
        s.rub(at, .055, 420, 2500, pan, g, .6)
        s.strike(at, [(205, .03, 1), (390, .02, .5)], pan, 1.6*g, 2)


def query():
    s = Take('W11', 'query', 2.16)
    # Rap the hollow branch twice. The question then leaves on foot.
    for at, g in ((.02, .8), (.21, 1.)):
        s.strike(at, [(402, .1, 1), (648, .075, .65), (1115, .04, .4), (1790, .025, .2)], -.4, .8*g, 6)
        s.strike(at+.001, [(148, .09, 1)], -.4, .5*g, 2)
    paws(s, .52, 13, .088, (-.3, .95), (.21, .022))
    return s.finish(.5, .16, 3400, (.083, .149))


def answer():
    s = Take('W11', 'answer', 2.16)
    # The feet return. A horn ring drops over the last empty peg and spins flat.
    paws(s, .02, 10, .088, (.95, .1), (.025, .19))
    s.strike(1.06, board(560, .05), .0, .5, 6)
    for i, at in enumerate((1.063, 1.165, 1.245, 1.305, 1.348, 1.377, 1.396)):
        s.strike(at, [(1310+12*i, .24, 1), (2075+15*i, .16, .55), (3420, .08, .3)], .06*(-1)**i, .42*.74**i, 9)
    return s.finish(.4, .14, 4400)


CUES = {
    'air': Cue('Above the snow line', 'Thin wind crosses the ridge. Loose snow hisses and shelter timbers tick.', None, air),
    'slide': Cue('Slide', 'A slate shelf cracks. Rock tumbles past and loose snow settles after it.',
                 {'key': 'slide', 'to': 'true'}, slide),
    'strap': Cue('Strap', 'A leather strap runs through its buckle, clicks home and gets a firm tug.',
                 {'key': 'traily', 'to': 'true'}, strap),
    'query': Cue('Query', 'Two raps on a hollow branch. Quick paws patter away across the snow.',
                 {'key': 'queries', 'grows': True}, query),
    'answer': Cue('Answer', 'Paws patter back. A horn ring drops over the last peg and spins flat.',
                  {'key': 'replies', 'grows': True}, answer),
}
