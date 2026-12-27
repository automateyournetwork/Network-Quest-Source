# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Five Kingdoms of Addressing. Small waves, a hollow lily hull and wet rope."""
import numpy as np

from bench import Cue, Take, gusts, hump, plate

SHORE = (.021, .037)
HULL = [(236, .16, 1), (391, .12, .8), (644, .08, .5), (1130, .05, .25)]


def lap(s, at, pan, gain, size=1.):
    """One small wave. It climbs the stone, breaks into drops and drains."""
    s.rub(at, .55*size, 330, 1250, pan, .030*gain, 1.1, 14)
    s.rub(at+.30*size, .85*size, 900, 3000, pan, .013*gain, .8, 20)
    for u in np.sort(s.random.random(round(7*size))):
        hz = 520+900*s.random.random()
        s.bubble(at+.25+.8*u*size, hz, .035+.04*s.random.random(), np.clip(pan+.25*s.random.standard_normal(), -1, 1),
                 .022*gain*(.4+.6*s.random.random()), .3)


def air():
    s = Take('W20', 'air', 32.4, True)
    for side in (-.85, .85):
        s.add(0, s.noise(s.seconds, 80, 360)*gusts(s, (3, 5, 8), .30, side*.1), side, .015)
    at, n = .4, 0
    while at < 31.6:
        lap(s, at, (-.75, .35, -.2, .8, -.5)[n % 5], .7+.5*s.random.random(), .8+.5*s.random.random())
        at += 1.35+1.1*s.random.random()
        n += 1
    # The moored ferry bobs. Its hollow side touches the pier.
    for at, g in ((6.3, 1.), (6.95, .5), (15.1, .8), (23.7, 1.), (24.3, .6), (24.8, .3)):
        s.strike(at, HULL, .4, .034*g, 1.8)
    # One or two pearl tongues stir on the wind chime.
    for at, hz in ((10.8, 1568), (11.3, 1318), (19.4, 1760), (28.2, 1318), (28.9, 1568)):
        s.strike(at, [(hz, .7, 1), (hz*2.76, .2, .2)], -.6, .0095, 4)
    return s.finish(.6, .22, 3000, SHORE)


def rope():
    s = Take('W20', 'rope', 1.92)
    # A wet line flies out, slaps round the ring and is hauled tight.
    s.add(.0, s.sweep(.30, (420, 900, 1500), 240)*hump(.30, 1.2), (-.7, .3), .13)
    for at, g in ((.31, .8), (.40, .5), (.47, .3)):
        s.strike(at, [(168, .06, 1), (305, .045, .8), (590, .025, .5)], .35, g, 1.8)
        s.rub(at, .10, 700, 3000, .35, .09*g, .7)
    for i in range(3):
        at = .68+.26*i
        s.slip(at, .20, (34+14*i, 78+26*i), [(265+45*i, .035, 1), (430+60*i, .025, .7), (880, .012, .3)], .3, .23+.04*i, .2, .5)
        s.crackle(at+.05, .14, 7, 1500, 3600, .3, .06, .004)
    s.strike(1.44, plate(612, .22, .6), .4, .36, 5)
    for i, at in enumerate((1.50, 1.57, 1.67)):
        s.bubble(at, 760+190*i, .05, .3, .12, .5)
    return s.finish(.35, .14, 4200, SHORE)


def ferry():
    s = Take('W20', 'ferry', 3.0)
    # The hull scrapes free and glides across. Water chuckles under the bow.
    s.strike(.02, HULL, -.7, .34, 1.6)
    s.slip(.05, .30, (60, 34), [(480, .05, 1), (905, .03, .6), (1710, .02, .3)], -.65, .13, .2)
    s.rub(.25, 1.9, 260, 1500, (-.6, .6), .085, .9, 9)
    at = .34
    while at < 2.0:
        u = (at-.34)/1.66
        s.bubble(at, 300+330*s.random.random()+180*u, .07+.05*s.random.random(), -.6+1.2*u, .30*(.6+.4*s.random.random()), .45)
        at += .055+.07*s.random.random()
    # It nudges the far shore twice and the wake arrives behind it.
    s.strike(2.12, [(h*1.12, f, g) for h, f, g in HULL], .7, .38, 1.8)
    s.strike(2.36, [(h*1.12, f*.8, g) for h, f, g in HULL], .7, .16, 1.8)
    s.rub(2.2, .55, 700, 2600, .7, .035, .9, 18)
    return s.finish(.45, .16, 3600, SHORE)


CUES = {
    'air': Cue('Under the floating kingdoms', 'Small waves lap at stone. A moored glass hull bumps its pier.', None, air),
    'rope': Cue('Rope', 'A wet rope slaps around an iron ring. Three pulls draw the knot tight.',
                {'key': 'checks', 'from': '2', 'to': '3'}, rope),
    'ferry': Cue('Ferry', 'A hollow hull slides off its pier. Water chuckles under the bow until it lands.',
                 {'key': 'free', 'to': 'true'}, ferry),
}
