# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Last Router. Open sea, cliff wind, halyards, a buoy, a slotted lamp and cedar.

Every ending seals the same chest with the same sound."""
from bench import Cue, Take, bar, board, clock, gusts, hump

QUAY = (.047, .083, .131)


def air():
    s = Take('W24', 'air', 36, True)
    for side in (-.9, .9):
        swell = gusts(s, (2, 3, 5), .34, side*.1)
        s.add(0, s.noise(s.seconds, 75, 340)*swell, side, .021)
        s.add(0, s.noise(s.seconds, 420, 1300)*swell**2, side, .0040)
    # Four long swells reach the seawall in each loop and draw back over shingle.
    for start, pan in ((1.2, -.5), (10.6, .35), (19.3, -.25), (28.4, .55)):
        s.rub(start, 5.2, 120, 700, (pan, -pan*.4), .030, 1.9)
        s.rub(start+2.5, 3.6, 900, 2900, (-pan*.4, pan), .0075, 1.2, 26)
    # Halyards tap a mast in small unequal groups when the wind lifts.
    for start, count, hz, pan in ((5.4, 5, 905, .65), (15.9, 4, 1010, -.6), (24.6, 6, 905, .6), (33.1, 3, 1010, -.55)):
        at = start
        for i in range(count):
            s.strike(at, bar(hz, .16, .4), pan, .015*(.6+.4*s.random.random()), 5)
            at += .27+.19*s.random.random()
    for at, seconds, pan in ((8.2, 1.3, .4), (22.1, 1.5, -.45)):
        s.slip(at, seconds, (15, 27, 19), board(286, .07), pan, .028, .3)
    return s.finish(1.0, .30, 2400, QUAY)


def outward():
    s = Take('W24', 'outward', 2.4)
    # The buoy heels over a wave. Its bell strikes twice, the second farther out.
    s.rub(.0, .75, 320, 1700, (-.4, .3), .070, 1.1, 11)
    bell = lambda hz, fall: [(hz*.5, fall*.8, .35), (hz, fall, 1), (hz*1.19, fall*.7, .5), (hz*2.0, fall*.45, .45), (hz*2.74, fall*.3, .3)]
    s.strike(.26, bell(622, .95), .2, .56, 5)
    s.strike(.264, [(133, .08, 1), (224, .06, .6)], .2, .35, 2)
    s.strike(1.02, bell(622, .75), .75, .23, 3.5)
    # Wind takes the pennant out straight.
    for i in range(7):
        s.rub(.70+.085*i, .075, 500+40*i, 2200, .3+.08*i, .085*(1-.10*i), .6)
    return s.finish(.8, .2, 3600, QUAY[:2])


def reply():
    s = Take('W24', 'reply', 2.52)
    # Slats tip open from top to bottom. A low horn answers from the harbor side.
    for i in range(6):
        s.strike(.02+.062*i, board(840+90*i, .04, .6), -.65+.05*i, .34, 6)
        s.strike(.035+.062*i, bar(1420, .03, .4), -.65+.05*i, .09, 8)
    seconds = 1.42
    t = clock(seconds)
    swell = (t/.10).clip(0, 1)*((seconds-t)/.30).clip(0, 1)
    for hz, g in ((233.1, 1.), (311.1, .8), (466.2, .55), (622.2, .35), (932.3, .16)):
        s.add(.48, s.sweep(seconds, (hz*.985, hz, hz, hz*.99), 2.5)*swell, -.55, .105*g)
    s.rub(.44, 1.5, 700, 2400, -.55, .013, .8)
    return s.finish(1.0, .28, 2900, QUAY)


def file():
    s = Take('W24', 'file', 2.4)
    # A broad sheet slides down onto its bed. The cedar lid closes over it.
    s.rub(.0, .55, 900, 4200, (.5, .0), .125, .8, 34)
    s.rub(.50, .14, 300, 1800, .0, .070, .8)
    s.slip(.70, .42, (30, 52, 41), board(410, .05, .6), -.1, .17, .2, .4)
    s.strike(1.14, [(97, .16, 1), (161, .13, .9), (263, .09, .7), (442, .06, .45)], .0, .50, 1.6)
    s.strike(1.152, board(690, .05), .2, .25, 5)
    # The embossed plate is leaned on once, then the hasp is turned.
    s.rub(1.40, .26, 240, 1100, .0, .115, 1.2, 28)
    s.strike(1.70, bar(774, .09, .5), .1, .36, 7)
    s.strike(1.83, bar(690, .13, .5), .1, .30, 6)
    return s.finish(.6, .18, 3300, QUAY[:2])


CUES = {
    'air': Cue('Where the road meets the sea', 'Long swells wash the seawall. Wind lifts the halyards against a mast.', None, air),
    'outward': Cue('Outward', 'A buoy leans over a wave. Its bell sounds near, then farther out.',
                   {'key': 'out', 'to': 'true'}, outward),
    'reply': Cue('Reply', 'Lamp slats clack open. One low horn note comes back across the harbor.',
                 {'key': 'reply', 'to': 'true'}, reply),
    'file': Cue('File', 'A broad page slides into a cedar chest. The lid closes and its hasp turns.',
                {'key': 'signed', 'to': 'true'}, file),
}
