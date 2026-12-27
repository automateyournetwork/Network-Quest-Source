# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Border Gateway Bazaar. Canvas, silk, tent poles, thimbles and feathers."""
from bench import Cue, Take, board, gusts, hump


def air():
    s = Take('W13', 'air', 33, True)
    for side in (-.9, .9):
        s.add(0, s.noise(s.seconds, 95, 420)*gusts(s, (1, 3, 4), .25, side*.1), side, .020)
        s.add(0, s.noise(s.seconds, 520, 1500)*gusts(s, (2, 5, 9), .35, side*.1), side, .0042)
    # Five people cross the market. Each has a gait, a weight and a pair of shoes.
    for start, count, step, path, hz, g in ((.6, 13, .56, (-.95, .3), 170, 1.), (6.9, 10, .47, (.9, -.2), 235, .7),
                                            (11.6, 15, .61, (.2, .95), 150, .9), (19.4, 12, .43, (-.3, -.95), 260, .6),
                                            (24.3, 13, .58, (.8, -.7), 185, .9)):
        for i in range(count):
            u = i/(count-1)
            at = start+step*i+.03*s.random.standard_normal()+(.03 if i % 2 else 0)
            pan, near = path[0]+(path[1]-path[0])*u, g*(.45+.55*(1-abs(2*u-1)))
            s.strike(at, [(hz, .05, 1), (hz*2.3, .03, .4)], pan, .075*near, 1.8)
            s.rub(at+.02, .13, 500, 2300, pan, .017*near, .9, 40)
    # Awnings fill, then slap once against their poles.
    for at, pan in ((4.2, .55), (10.1, -.6), (17.3, .2), (23.1, -.4), (30.2, .7)):
        s.rub(at, 1.1, 130, 760, pan, .024, 1.5, 9)
        s.rub(at+.95, .09, 190, 1500, pan, .055, .6)
        s.strike(at+.96, board(310, .06), pan, .040, 2)
    return s.finish(.3, .1, 2700)


def clapper():
    s = Take('W13', 'clapper', 1.32)
    # The spring winds back, then two wooden jaws crack and rebound.
    s.slip(.0, .17, (55, 120), [(2050, .02, 1), (1210, .025, .6)], -.1, .10, .05)
    for at, g in ((.21, 1.), (.365, .9), (.455, .32), (.51, .15)):
        s.strike(at, board(930, .05, .8), -.05, g, 10)
        s.strike(at+.0015, board(1385, .035, .7), .08, .7*g, 10)
    # A scroll drops open below and its rod swings against the cord.
    s.rub(.60, .26, 700, 3100, (.05, .15), .09, .6, 33)
    s.strike(.86, board(540, .04), .15, .30, 5)
    s.strike(.99, board(560, .03), .1, .11, 5)
    return s.finish(.28, .12, 4400)


def greet():
    s = Take('W13', 'greet', 2.4)
    # Rings run along both ridge poles at once. The roofs meet at a wooden joint.
    for side in (-1, 1):
        for i in range(9):
            at = .02+.082*i+.012*s.random.random()+(.03 if side > 0 else 0)
            s.strike(at, board(1450+90*side+35*i, .02, .5), side*(.9-.09*i), .19, 5)
        s.rub(.0, .84, 420, 2100, (.9*side, .12*side), .10, 1.1, 15)
    s.strike(.90, board(236, .14, .7), .0, .60, 2.4)
    s.strike(.96, board(415, .06), .05, .35, 4)
    # Two thimbles touch, one from each side.
    for at, hz, pan, g in ((1.27, 1865, -.35, .42), (1.31, 2230, .35, .36), (1.62, 1868, -.35, .2), (1.625, 2234, .35, .2)):
        s.strike(at, [(hz, .55, 1), (hz*2.41, .22, .35), (hz*1.007, .5, .5)], pan, g, 9)
    return s.finish(.4, .16, 4600)


def wing():
    s = Take('W13', 'wing', 2.16)
    # Three slow beats of a broad wing. Each pushes air before the feathers part.
    for at, g, pan in ((.0, .8, -.75), (.46, 1., -.25), (.92, .75, .2)):
        s.add(at, s.sweep(.34, (170, 420, 210), 130)*hump(.34, 1.5), pan, .34*g)
        s.rub(at+.13, .25, 650, 2900, (pan, pan+.2), .062*g, 1., 46)
    # Claws take the gangplank. It dips and both of its feet knock.
    for at, hz, g in ((1.40, 1210, .30), (1.425, 1330, .26), (1.46, 1160, .2)):
        s.strike(at, board(hz, .025), .4, g, 8)
    s.slip(1.44, .3, (24, 41, 20), board(330, .08), .45, .13, .2)
    s.strike(1.70, board(188, .1, .6), .2, .62, 2.5)
    s.strike(1.78, board(205, .09, .6), .7, .42, 2.5)
    return s.finish(.35, .14, 3600)


CUES = {
    'air': Cue('Under the awnings', 'Canvas fills and slaps at its poles. Footsteps cross the market in every direction.', None, air),
    'clapper': Cue('Clapper', 'A spring winds back. Wooden jaws crack twice and a scroll drops open.',
                   {'key': 'reset', 'to': 'true'}, clapper),
    'greet': Cue('Greet', 'Two awnings run together on their rings and lock. A pair of thimbles chimes.',
                 {'key': 'phase', 'from': 'repair', 'to': 'inherit'}, greet),
    'wing': Cue('Wing', 'Broad wings beat three times. Claws land and a gangplank settles on both feet.',
                {'key': 'phase', 'from': 'resolve', 'to': 'loop'}, wing),
}
