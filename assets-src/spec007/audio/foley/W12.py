# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Lost Temples of IS-IS. Sandstone, loose grit, fired clay and old bronze."""
from bench import Cue, Take, bar, gusts, hump, plate

STAIR = (.031, .053, .079, .127)


def air():
    s = Take('W12', 'air', 30.6, True)
    for side in (-.8, .8):
        swell = gusts(s, (1, 2, 5), .38, side*.1)
        s.add(0, s.noise(s.seconds, 58, 240)*swell, side, .030)
        s.add(0, s.noise(s.seconds, 300, 900)*swell**1.8, side, .0052)
    # The shaft has one low note. It only speaks when the wind is right.
    for at, seconds, hz, pan in ((5.1, 4.6, 146, -.2), (18.8, 5.2, 139, .25)):
        s.add(at, s.sweep(seconds, (hz*.97, hz*1.03, hz*.98), 7)*hump(seconds, 1.6), pan, .014)
    # Grit slips down a few steps, sometimes with one larger crumb.
    for at, seconds, pan in ((1.8, 1.5, -.6), (8.9, 2.1, .5), (13.7, 1.2, -.1), (17.4, 1.8, .7), (24.2, 2.3, -.5), (28.1, 1.1, .3)):
        s.crackle(at, seconds, round(20*seconds), 1100, 3300, pan, .034, .005)
        s.rub(at, seconds, 900, 2500, pan, .0038, .8, 12)
        s.strike(at+.6*seconds, plate(520, .05, .6), pan, .032, 5)
        s.strike(at+.6*seconds+.21, plate(560, .05, .6), pan*.8, .017, 5)
    return s.finish(1.7, .55, 2100, STAIR)


def stone():
    s = Take('W12', 'stone', 1.92)
    # A clay layer grinds up out of its bed, then lands on the glass below.
    s.slip(.0, .70, (58, 96, 70), plate(470, .05, .8), (-.3, .15), .24, .3, .45)
    s.rub(.0, .72, 320, 2100, (-.3, .15), .15, .8, 33)
    s.crackle(.45, .4, 14, 1300, 3600, .1, .10, .005)
    s.strike(.94, [(845, .1, 1), (1405, .075, .7), (2310, .05, .45), (418, .06, .5)], .2, .62, 7)
    s.strike(.943, bar(2480, .34, .4), .2, .24, 10)
    s.strike(1.05, [(870, .08, 1), (1440, .06, .7)], .15, .20, 7)
    return s.finish(.7, .24, 3600, STAIR[:3])


def crown():
    s = Take('W12', 'crown', 2.64)
    # The low arch closes first. The tall one answers a fifth above it.
    for at, low, stone_hz, bronze, pan, g in ((.0, 19, 88, 233, -.45, 1.), (.88, 31, 132, 349.5, .45, .85)):
        s.slip(at, .54, (low, low*1.7, low*1.2), plate(bronze*1.9, .08, .7), pan, .17*g, .12)
        s.strike(at+.60, [(stone_hz, .2, 1), (stone_hz*1.6, .14, .7), (stone_hz*3.3, .07, .35)], pan, .6*g, 2)
        s.strike(at+.604, plate(bronze, 1.0, .65), pan, .46*g, 5)
    return s.finish(1.1, .32, 2900, STAIR)


def exit_():
    s = Take('W12', 'exit', 2.88)
    # A bronze disc sings along its groove and shuts over the light. Grit falls.
    s.slip(.0, .52, (74, 128, 92), plate(405, .2, .8), (.85, .1), .30, .05, .1)
    s.rub(.0, .54, 700, 2900, (.85, .1), .075, .9, 24)
    s.strike(.60, plate(211, 1.25, .72), .0, .80, 4)
    s.strike(.603, [(94, .16, 1), (152, .1, .7)], .0, .45, 1.6)
    # It rocks twice before it lies still.
    for at, g in ((.80, .2), (.91, .1)):
        s.strike(at, plate(214, .4, .6), .05, g, 4)
    s.crackle(1.02, 1.0, 34, 1000, 3300, -.3, .22, .006)
    s.rub(1.02, 1.0, 800, 2700, -.3, .03, .7, 14)
    return s.finish(1.0, .3, 2900, STAIR)


CUES = {
    'air': Cue('Down the sunken stair', 'Wind sinks through the temple stair. Grit trickles from step to step.', None, air),
    'stone': Cue('Stone', 'A clay layer grinds out of its bed and clinks down on glass.', {'key': 'tablet', 'to': 'true'}, stone),
    'crown': Cue('Crown', 'A low stone arch swings shut with a bronze note. A taller arch answers higher.',
                 {'key': 'levels', 'to': 'true'}, crown),
    'exit': Cue('Exit', 'A bronze disc slides over the light shaft and rings shut. Grit falls behind it.',
                {'key': 'losses', 'to': '2'}, exit_),
}
