# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Parliament of a Thousand Paths. Heavy cloth, silk, wax and lacquer."""
from bench import Cue, Take, bar, board, gusts, hump

CHAMBER = (.023, .041, .067, .101, .149)


def air():
    s = Take('W14', 'air', 35.4, True)
    for side in (-.9, .9):
        s.add(0, s.noise(s.seconds, 62, 260)*gusts(s, (1, 2, 3), .28, side*.1), side, .026)
        s.add(0, s.noise(s.seconds, 330, 820)*gusts(s, (2, 5), .4, side*.1), side, .0034)
    # Banners hang in rows. One row sways and the next follows it across the hall.
    for start, pan, way in ((.8, -.8, 1), (8.4, .7, -1), (15.9, -.3, 1), (22.6, .85, -1), (29.3, -.6, 1)):
        for i in range(3):
            at, p = start+1.15*i+.2*s.random.random(), pan+.33*i*way
            s.rub(at, 1.9, 150-12*i, 700+90*i, (p, p+.15*way), .024-.004*i, 1.7, 5)
            s.rub(at+.9, .7, 900, 2300, p, .0042, 1.4, 21)
    # A cord taps its lacquered pole, high up.
    for at, pan, hz in ((6.6, .4, 1220), (6.95, .4, 1200), (13.8, -.65, 1090), (20.9, .1, 1310), (21.4, .1, 1290), (28.2, -.2, 1150)):
        s.strike(at, board(hz, .035, .5), pan, .040, 5)
    return s.finish(2.2, .7, 1900, CHAMBER)


def sash():
    s = Take('W14', 'sash', 1.92)
    # Two small hooks let go. A long band of silk slides away and lands softly.
    for at, hz, pan in ((.02, 2480, -.35), (.25, 2790, .3)):
        s.slip(at, .05, (90, 140), [(hz*.7, .02, 1)], pan, .10, .05)
        s.strike(at+.055, bar(hz, .10, .45), pan, .34, 10)
    s.add(.36, s.sweep(.86, (3600, 2500, 1500, 780), 620)*hump(.86, .8), (-.3, .1, .6), .125)
    s.rub(.38, .84, 1200, 4700, (-.3, .6), .042, .9, 27)
    s.rub(1.17, .24, 150, 900, .6, .16, .7)
    s.rub(1.36, .22, 240, 1100, .65, .05, .9)
    return s.finish(.9, .22, 4200, CHAMBER[:3])


def seal():
    s = Take('W14', 'seal', 1.44)
    # A heavy signet leans into warm wax, turns a little and pulls free.
    s.strike(.02, [(152, .10, 1), (248, .07, .8), (402, .04, .5)], -.1, .42, 1.2)
    s.rub(.02, .24, 220, 1100, -.1, .17, .6)
    s.slip(.27, .30, (17, 31, 23), [(505, .03, 1), (770, .02, .5)], (-.1, .05), .30, .3, .3)
    s.slip(.66, .15, (60, 230), [(690, .018, 1), (1130, .012, .6)], .05, .34, .1, .2)
    s.bubble(.80, 520, .05, .05, .50, 1.3)
    # The metal ring is set down on the bench.
    for at, g in ((1.04, .34), (1.10, .14), (1.135, .07)):
        s.strike(at, bar(1640, .13, .5), .4, g, 8)
    return s.finish(.7, .18, 3400, CHAMBER[:3])


def lectern():
    s = Take('W14', 'lectern', 2.64)
    # The lectern rolls forward over lacquered boards and drops onto its stop.
    s.rub(.0, .98, 75, 480, (-.7, 0), .22, .8, 12)
    for i in range(7):
        s.strike(.06+.137*i, board(128+5*i, .07, .5), -.65+.1*i, .34, 1.6)
    s.strike(1.04, board(98, .15, .7), .0, .85, 1.8)
    # Two raps for order. The chamber answers.
    for at, g in ((1.42, 1.), (1.69, .92)):
        s.strike(at, board(585, .075, .7), .12, .78*g, 6)
        s.strike(at+.001, [(262, .09, 1)], .12, .42*g, 3)
    return s.finish(1.5, .40, 2900, CHAMBER)


CUES = {
    'air': Cue('Beneath the banners', 'Rows of heavy banners sway in a tall chamber. A cord taps its pole.', None, air),
    'sash': Cue('Sash', 'Two hooks click open. A silk sash slides away and drops in a heap.',
                {'key': 'phase', 'from': 'remove', 'to': 'origins'}, sash),
    'seal': Cue('Seal', 'A signet presses into soft wax, twists and pulls free with a small pop.',
                {'key': 'phase', 'from': 'ready', 'to': 'choose'}, seal),
    'lectern': Cue('Lectern', 'A lectern rumbles forward and stops. Two wooden raps call for order.',
                   {'key': 'phase', 'from': 'choose', 'to': 'remove'}, lectern),
}
