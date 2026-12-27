# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Forest of a Thousand Echoes. Bellows, hinged shells, slats and wooden tongues."""
from bench import Cue, Take, board, gusts, hump

GALLERY = (.037, .059, .083, .117)


def air():
    s = Take('W16', 'air', 36, True)
    for side in (-.95, .95):
        swell = gusts(s, (1, 3, 5), .45, side*.1)
        s.add(0, s.noise(s.seconds, 210, 700)*swell, side, .0125)
        s.add(0, s.noise(s.seconds, 1100, 2600)*swell**1.6, side, .0022)
        s.add(0, s.noise(s.seconds, 70, 210)*gusts(s, (2, 3), .2, side*.1), side, .013)
    # Bellows draw in through leather and let go through wood. No two breaths match.
    at = 1.0
    while at < s.seconds-4.6:
        long, pan = 1.7+.7*s.random.random(), s.random.uniform(-.35, .35)
        s.rub(at, long, 260, 980, pan, .022, 1.4, 6)
        s.slip(at+.1*long, .5*long, (9, 14, 10), board(395, .05), pan, .024, .3)
        s.strike(at+long+.10, board(238, .06), pan, .034, 1.8)
        s.rub(at+long+.18, 1.35*long, 120, 520, pan, .026, 1.1)
        at += 2.5*long+.9+.8*s.random.random()
    # Wind strums the slats of the far galleries.
    for start, side in ((7.7, -.8), (19.1, .8), (30.4, -.7)):
        for i in range(6):
            s.strike(start+.11*i+.03*s.random.random(), board(610+45*i, .035, .5), side*(1-.06*i), .028, 4)
    return s.finish(.8, .3, 2300, GALLERY)


def join():
    s = Take('W16', 'join', 1.92)
    # A scalloped seat tips down on its hinge. Then someone breathes across a shell.
    s.slip(.0, .22, (70, 44), [(980, .03, 1), (1530, .02, .5)], -.4, .13, .08)
    s.strike(.25, [(345, .06, 1), (690, .045, .7), (1240, .03, .5), (2010, .02, .3)], -.4, .75, 5)
    s.strike(.33, [(352, .05, 1), (704, .035, .6)], -.4, .24, 4)
    s.add(.55, s.sweep(.95, (388, 415, 410), 9)*hump(.95, .8), (-.4, -.1), .15)
    s.add(.55, s.sweep(.95, (1165, 1246, 1230), 45)*hump(.95, .9), (-.4, -.1), .045)
    s.rub(.52, 1.0, 500, 2100, (-.4, -.1), .050, .9)
    return s.finish(.9, .3, 3300, GALLERY)


def branch():
    s = Take('W16', 'branch', 1.92)
    # Broad slats fold back one on another, slower and heavier towards the wall.
    at = .02
    for i in range(9):
        pan = .85-.17*i
        s.strike(at, board(1080*.86**i, .055, .5), pan, .40+.03*i, 6)
        s.strike(at+.012, board(1530*.86**i, .03, .4), pan, .16, 7)
        at += .062+.014*i
    # Cloth sags behind them. A wooden bar drops into its bracket.
    s.rub(at-.05, .42, 180, 900, -.6, .055, .8, 10)
    s.strike(at+.36, board(162, .12, .7), -.6, .62, 2.2)
    s.strike(at+.44, board(318, .05), -.6, .25, 4)
    return s.finish(.9, .28, 2800, GALLERY)


def receipt():
    s = Take('W16', 'receipt', 2.64)
    # Three wooden tongues sound on the stage. The same three arrive at the seat.
    tongue = lambda hz, fall: [(hz, fall, 1), (hz*2.76, fall*.35, .3), (hz*5.4, fall*.15, .12)]
    for start, pan, g, bright in ((.02, .85, .28, 2.), (1.02, -.3, .62, 5.)):
        for i, hz in enumerate((523, 659, 587)):
            at = start+.21*i
            s.strike(at, tongue(hz, .5), pan, g, bright)
            s.strike(at, board(205, .04), pan, .3*g, 2)
    # A paper stub is torn along its dotted line.
    for i in range(10):
        s.strike(1.93+.021*i, [(2050+60*i, .011, 1), (3300, .008, .6)], -.35, .23, 10)
    s.rub(1.92, .23, 1300, 4300, -.35, .055, .7, 47)
    return s.finish(.9, .3, 3900, GALLERY)


CUES = {
    'air': Cue('In the fan galleries', 'Leather bellows breathe in and out. Wind rattles the wooden galleries.', None, air),
    'join': Cue('Join', 'A shell seat tips down on its hinge. A soft breath sounds across it.',
                {'key': 'report', 'to': 'true'}, join),
    'branch': Cue('Branch', 'Wooden slats fold back one by one. A bar drops into its bracket.',
                  {'key': 'filed', 'to': 'true'}, branch),
    'receipt': Cue('Receipt', 'Three wooden notes sound far off, then close by. A ticket stub tears.',
                   {'key': 'receipt', 'to': 'true'}, receipt),
}
