# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Stone Road of Sir Static. A bare gorge, old timber, wire and cork."""
from bench import Cue, Take, bar, board, decay, gusts, hump, plate


def air():
    s = Take('W06', 'air', 36, True)
    for side in (-.95, .95):
        swell = gusts(s, (2, 3, 5, 8), .62, side*.1)
        s.add(0, s.noise(s.seconds, 85, 480)*swell, side, .026)
        s.add(0, s.noise(s.seconds, 520, 1300)*swell**2, side, .0055)
    # A gap in the parapet whistles only at the top of a gust.
    for at, seconds, hz, pan in ((6.4, 3.2, 610, -.7), (19.8, 2.6, 540, .7), (30.2, 3.4, 660, -.4)):
        whistle = s.sweep(seconds, (hz*.86, hz*1.12, hz*.9), 26)
        s.add(at, whistle*hump(seconds, 1.6), pan, .0085)
    # Long, low complaints from the drawbridge timbers.
    for at, seconds, low, pan in ((3.1, 1.8, 11, .4), (14.6, 2.3, 9, -.3), (25.3, 1.6, 13, .5)):
        s.slip(at, seconds, (low, low*1.9, low*1.2), board(104, .2, .7), pan, .055, .3)
    return s.finish(.8, .3, 2200)


def span():
    s = Take('W06', 'span', 2.88)
    # The beam splits, the chain runs and the deck meets the gorge below.
    s.strike(.02, board(290, .11, .85), .1, 1.0, 9)
    s.crackle(.03, .32, 34, 500, 3400, .12, .62, .014)
    s.strike(.17, board(205, .13, .8), .2, .8, 7)
    for i in range(11):
        s.strike(.34+.062*i, plate(1050+90*(i % 3), .08, .7), .3, .13, 9)
    s.add(.45, s.sweep(.72, (520, 210), 120)*hump(.72, 1.6), .35, .06)
    s.strike(1.24, [(49, .55, 1), (73, .4, .8), (121, .25, .5)], .35, 1.7, 1.)
    s.rub(1.25, .9, 110, 1100, .35, .10, .5, 22)
    s.strike(1.47, board(152, .12), .5, .32, 3)
    s.strike(1.66, board(187, .1), .25, .2, 3)
    return s.finish(1.0, .34, 2700, (.037, .083, .141))


def probe():
    s = Take('W06', 'probe', 1.68)
    # Pluck the tether. A small click comes back along the same wire.
    for at, g, pan in ((.02, .8, -.35), (.74, .28, .3)):
        s.strike(at, [(147, .8, .8), (294.6, .7, 1), (443, .55, .7), (593, .42, .5), (745, .3, .35), (1360, .2, .2)],
                 pan, .36*g, 7)
        s.add(at, s.sweep(.24, (5200, 1900), 340)*decay(.24, 27), pan, .075*g)
    for i in range(4):
        s.strike(.98+.07*i, bar(1880, .03, .5), -.3, .11, 10)
    return s.finish(.6, .22, 4200, (.037, .083))


def float_():
    s = Take('W06', 'float', 2.16)
    # Water runs off the cork deck as it rises and bumps into its slot.
    s.rub(.0, 1.05, 240, 1500, -.1, .07, .9, 16)
    for i in range(38):
        u = i/38
        s.bubble(.03+.95*u+.02*s.random.random(), 210*(1+1.9*u)*(.85+.4*s.random.random()), .09-.03*u,
                 s.random.uniform(-.5, .4), .20*(1-.45*u))
    for at, hz, g in ((1.02, 214, 1.), (1.19, 232, .42), (1.31, 226, .18)):
        s.strike(at, [(hz, .075, 1), (hz*1.52, .05, .5), (hz*2.4, .03, .2)], .12, .95*g, 1.9)
    return s.finish(.5, .2, 2800, (.037, .083))


CUES = {
    'air': Cue('On the stone road', 'Gusts cross the stone road. Bridge timbers groan under strain.', None, air),
    'span': Cue('Span', 'A beam splits, chain rattles loose and the far deck booms below.', {'key': 'cut', 'to': 'true'}, span),
    'probe': Cue('Probe', 'A taut wire twangs. A fainter pluck returns and the reel clicks.',
                 {'key': 'phase', 'from': 'pin', 'to': 'cut'}, probe),
    'float': Cue('Float', 'Water drains from a rising cork road. It bumps into place.',
                 {'key': 'phase', 'from': 'attach', 'to': 'repair'}, float_),
}
