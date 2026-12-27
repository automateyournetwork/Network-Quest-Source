# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Council of Area Zero. Cork, a carved shell, velvet and a hand loom."""
from bench import Cue, Take, bar, board, gusts, hump

RING = (.053, .089, .131)


def air():
    s = Take('W10', 'air', 33.6, True)
    for side in (-.95, .95):
        swell = gusts(s, (1, 2, 3, 6), .5, side*.1)
        s.add(0, s.noise(s.seconds, 105, 460)*swell, side, .025)
        s.add(0, s.noise(s.seconds, 560, 1500)*swell**1.8, side, .0042)
    # Wind crosses the hollow seats. Each row answers with its own breath.
    for at, seconds, hz, pan in ((2.6, 3.8, 236, -.8), (9.5, 3.1, 288, .1), (16.2, 4.0, 212, .8), (24.7, 3.4, 262, -.3)):
        s.add(at, s.sweep(seconds, (hz*.95, hz*1.05, hz*.97), 17)*hump(seconds, 1.5), pan, .013)
        s.add(at+.2, s.sweep(seconds-.4, (hz*2.9, hz*3.1, hz*2.9), 60)*hump(seconds-.4, 1.7), pan, .0028)
    # A pennant lifts and falls on the rim.
    for at, pan in ((6.3, .65), (13.1, -.6), (21.4, .5), (29.2, -.7)):
        for i in range(4):
            s.rub(at+.23*i+.05*s.random.random(), .15, 240, 1300, pan, .026-.004*i, 1.1)
    return s.finish(.9, .36, 2200, RING)


def ballot():
    s = Take('W10', 'ballot', 1.92)
    shell = lambda r: [(760*r, .05, 1), (1390*r, .035, .6), (2280*r, .022, .35)]
    # A token circles down the narrowing shell. A second one stops at the bar.
    for start, count, last, g in ((.02, 15, .86, .30), (.46, 11, .74, .24)):
        for i in range(count):
            u = i/(count-1)
            pan = .75*(1-.6*u)*(1 if i % 2 else -1)
            s.strike(start+last*(1-(1-u)**1.45), shell(1+.7*u), pan, g*(.75+.5*s.random.random()), 7)
    s.add(.05, s.sweep(1.1, (300, 340, 430), 13)*hump(1.1, 1.2), 0, .022)
    for at, g in ((1.24, .55), (1.33, .2), (1.385, .1)):
        s.strike(at, bar(1180, .16, .5), .05, g, 8)
        s.strike(at+.002, shell(1.7), .05, g*.5, 8)
    return s.finish(.6, .24, 4000, RING)


def seat():
    s = Take('W10', 'seat', 2.16)
    # A stool drags across the step, tips up and drops on the cork dais.
    s.slip(.0, .74, (52, 88, 70), board(248, .08, .7), (-.6, .0), .46, .14, .25)
    s.rub(.0, .76, 260, 1700, (-.6, .0), .15, .8, 42)
    for at, g, pan in ((.95, 1.5, .05), (1.045, .8, .2)):
        s.strike(at, [(98, .16, 1), (151, .12, .8), (263, .08, .6)], pan, g, 1.4)
        s.strike(at+.002, board(395, .05), pan, .24*g, 3.5)
    # The cushion takes the weight and lets out its air.
    s.rub(1.12, .46, 220, 1250, .1, .075, .7)
    return s.finish(.7, .24, 2800, RING)


def summary():
    s = Take('W10', 'summary', 2.16)
    # Heddles lift, the shuttle crosses and the beater packs two roads into one.
    s.strike(.02, board(655, .045), -.2, .36, 6)
    s.strike(.055, board(505, .05), .2, .34, 6)
    s.rub(.13, .36, 900, 3500, (-.9, .9), .075, .7, 55)
    s.strike(.50, board(820, .045), .85, .40, 7)
    for at, g in ((.76, .85), (1.06, 1.1)):
        s.strike(at, board(168, .12, .75), .0, .8*g, 3)
        s.crackle(at, .05, 14, 1900, 4600, .0, .30*g, .012)
    s.slip(1.30, .30, (70, 145, 190), [(455, .045, 1), (745, .03, .6)], .1, .20, .05)
    s.strike(1.63, board(1020, .04), .15, .24, 8)
    return s.finish(.6, .2, 3600, RING)


CUES = {
    'air': Cue('Among the empty seats', 'Wind breathes across the open seats. A pennant flaps on the rim.', None, air),
    'ballot': Cue('Ballot', 'Tokens rattle down a spiral shell. One stops against the bar.', {'key': 'phase', 'to': 'election'}, ballot),
    'seat': Cue('Seat', 'A stool scrapes up to the dais, drops into place and its cushion sighs.',
                {'key': 'designated', 'to': 'Bruno'}, seat),
    'summary': Cue('Summary', 'A shuttle crosses the loom. The beater thumps twice and the cord pulls tight.',
                   {'key': 'range', 'to': 'true'}, summary),
}
