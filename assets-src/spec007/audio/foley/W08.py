# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Masquerade of RIP the Second. Stiff card, thin paper and a sprung floor."""
import numpy as np

from bench import Cue, Take, bar, board, gusts

CEILING = (.029, .047, .071, .113)


def air():
    s = Take('W08', 'air', 34.8, True)
    for side in (-.9, .9):
        s.add(0, s.noise(s.seconds, 80, 330)*gusts(s, (1, 2, 5), .2, side*.1), side, .024)
        s.add(0, s.noise(s.seconds, 420, 1400)*gusts(s, (2, 3), .25, side*.1), side, .0036)
    # Gowns turn one at a time. Each has its own weight of paper.
    at = 1.3
    while at < s.seconds-2.4:
        long, pan = .8+1.1*s.random.random(), s.random.uniform(-.75, .75)
        low = 520+500*s.random.random()
        s.rub(at, long, low, low*3.1, (pan, np.clip(pan+s.random.uniform(-.5, .5), -.9, .9)), .017, 1.4, 19)
        s.rub(at+.5*long, .35*long, low*1.3, low*3.4, pan, .009, 1.2, 38)
        at += long+.8+2.1*s.random.random()
    # A dancer shifts weight at the far end of the floor.
    for at, pan in ((6.7, -.5), (15.9, .6), (24.6, -.2), (25.1, -.15)):
        s.strike(at, board(148, .1), pan, .075, 1.4)
    return s.finish(2.5, .75, 2300, CEILING)


def mask():
    s = Take('W08', 'mask', 1.44)
    # The handle comes down, the die bites through card and springs back.
    s.slip(.0, .27, (64, 118, 96), [(1480, .03, 1), (2240, .02, .5)], -.15, .09, .08)
    s.strike(.33, board(172, .11, .7), .0, .75, 3)
    s.strike(.333, bar(1240, .1, .55), .05, .40, 8)
    s.rub(.328, .055, 800, 4600, .0, .34, .5)
    s.strike(.60, bar(735, .2, .55), -.1, .30, 5)
    # The cut window flutters to the table.
    for at, hz, g in ((.80, 1950, .13), (.885, 2300, .10), (.94, 2150, .07), (.975, 2400, .05)):
        s.strike(at, [(hz, .013, 1), (hz*.46, .016, .7)], .35, g, 8)
    return s.finish(.5, .2, 4600, CEILING[:2])


def fold():
    s = Take('W08', 'fold', 1.68)
    # Twelve ribs of a fan open in a run. A thumbnail then flattens one crease.
    for i in range(12):
        at, pan = .02+.052*i+.0011*i*i, -.7+.1*i
        s.rub(at, .06, 800, 3000, pan, .11+.003*i, 1.1)
        s.strike(at+.004, board(820-24*i, .035), pan, .24, 4)
    s.rub(.94, .40, 800, 3200, (.05, .65), .07, .6, 60)
    s.slip(.94, .40, (150, 210, 170), [(1850, .008, 1), (2900, .006, .5)], (.05, .65), .05, .25)
    s.strike(1.37, board(262, .06), .6, .26, 2)
    return s.finish(.5, .16, 4800, CEILING[:2])


def dance():
    s = Take('W08', 'dance', 2.88)
    # Two bars of three. The first goes over the floor and the second comes home.
    s.slip(.0, 1.95, (8, 13, 12, 7), board(208, .09), (-.4, .4, -.4), .075, .18)
    for i, pan in enumerate((-.55, -.1, .45, .5, .05, -.5)):
        at, g = .02+.325*i, 1. if i % 3 == 0 else .55
        s.strike(at, board(690+(40 if i % 2 else 0), .05, .6), pan, .58*g, 7)
        s.strike(at+.002, board(172, .1, .65), pan, .32*g, 2.4)
        s.strike(at+.052, board(930, .03, .5), pan, .24*g, 7)
    return s.finish(1.2, .36, 3000, CEILING)


CUES = {
    'air': Cue('Under the paper moon', 'Paper gowns rustle and turn beneath a high ballroom ceiling.', None, air),
    'mask': Cue('Mask', 'A hinged die punches a window through stiff card.',
                {'key': 'phase', 'from': 'classful', 'to': 'auto'}, mask),
    'fold': Cue('Fold', 'A paper fan opens rib by rib. A thumbnail presses the crease flat.',
                {'key': 'phase', 'from': 'auto', 'to': 'stage'}, fold),
    'dance': Cue('Dance', 'Light shoes tap three steps across the turning parquet and three steps back.',
                 {'key': 'home', 'to': 'true'}, dance),
}
