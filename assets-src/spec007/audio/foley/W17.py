# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Labyrinth Beneath the Mountains. Draughts, lantern wire, brass sleeves and rail."""
from bench import Cue, Take, bar, gusts, hump, plate

BORE = (.013, .021, .034, .055, .089)


def air():
    s = Take('W17', 'air', 34.8, True)
    for side in (-.7, .7):
        swell = gusts(s, (1, 2, 4), .42, side*.1)
        s.add(0, s.noise(s.seconds, 50, 175)*swell, side, .034)
        s.add(0, s.noise(s.seconds, 240, 560)*swell**1.5, side, .0058)
    # The draught is squeezed. Its pitch climbs as the tunnel narrows ahead.
    for at, seconds, hz, pan in ((2.4, 4.4, 330, (-.7, .1)), (13.2, 5.0, 295, (.7, 0)), (24.1, 4.6, 360, (-.5, .3))):
        s.add(at, s.sweep(seconds, (hz*.62, hz, hz*1.34, hz*1.05), 26)*hump(seconds, 1.6), pan, .016)
        s.rub(at+.5, seconds-.8, 900, 2400, pan, .0040, 1.8)
    # Lanterns swing on wire handles. Each squeaks out and back.
    for start, hz, pan in ((7.6, 1480, -.45), (10.2, 1190, .5), (19.6, 1570, .15), (21.2, 1350, -.6), (30.3, 1240, .45)):
        for i in range(3):
            s.slip(start+.74*i, .24, (52, 71, 50), [(hz, .03, 1), (hz*1.62, .02, .4)], pan, .0145-.0035*i, .06, .1)
            s.strike(start+.74*i+.33, bar(hz*.8, .08, .4), pan, .012-.003*i, 5)
    return s.finish(1.3, .45, 1700, BORE)


def wrap():
    s = Take('W17', 'wrap', 1.8)
    # A brass sleeve slides over the case. Its collar turns and two clasps bite.
    s.rub(.0, .50, 900, 3400, (-.7, .05), .105, .8, 38)
    s.slip(.0, .50, (190, 260, 170), [(840, .06, 1), (1395, .04, .6), (2260, .025, .3)], (-.7, .05), .075, .12)
    s.strike(.52, bar(415, .28, .65), .05, .62, 5)
    for i in range(5):
        s.strike(.72+.062*i, bar(1105+22*i, .035, .5), .1, .19, 8)
    for at, pan in ((1.16, -.25), (1.37, .35)):
        s.strike(at, bar(1290, .09, .7), pan, .55, 9)
        s.strike(at+.002, [(305, .06, 1), (520, .035, .5)], pan, .42, 3)
    return s.finish(.7, .2, 3900, BORE[:3])


def gauge():
    s = Take('W17', 'gauge', 1.92)
    # An iron stop climbs its rack one notch at a time and meets the horseshoe.
    for i in range(6):
        at = .02+.105*i
        s.strike(at, plate(820+62*i, .06, .7), -.5+.09*i, .34+.03*i, 6)
        s.strike(at+.018, bar(1540+90*i, .03, .5), -.5+.09*i, .13, 9)
    s.strike(.70, [(287, 1.05, 1), (463, .85, .8), (811, .5, .55), (1327, .28, .35)], .1, .66, 4)
    # Two shims are pushed in against it. The iron still hums.
    for at, hz in ((1.12, 2130), (1.27, 2390)):
        s.strike(at, plate(hz, .10, .6), .35, .30, 8)
    return s.finish(.9, .24, 3500, BORE)


def small():
    s = Take('W17', 'small', 3.0)
    # A tin case rolls off down the track. The rail sings under it and the joints close up.
    s.add(.0, s.sweep(1.75, (1240, 1330, 1190, 1060), 34)*hump(1.75, .6), (-.75, .8), .085)
    s.add(.0, s.sweep(1.75, (2480, 2660, 2380, 2120), 60)*hump(1.75, .8), (-.75, .8), .030)
    beat = [0.]
    while beat[-1] < 1.5:
        beat.append(beat[-1]+max(.09, .27-.11*beat[-1]))
    for at in beat:
        u = at/1.6
        for late in (0, .036):
            s.strike(.03+at+late, bar(1610, .07, .7), -.75+1.5*u, .30*(1-.75*u), 7-3*u)
    # It leaves the far mouth. Somebody whistles back two rising notes.
    for at, a, b in ((1.84, 1175, 1210), (2.06, 1470, 1580)):
        s.add(at, s.sweep(.20, (a, b), 9)*hump(.20, .6), .8, .115)
    return s.finish(1.0, .32, 3400, BORE)


CUES = {
    'air': Cue('Along the lantern rail', 'A cool draught rises in pitch where the tunnel narrows. Lantern handles squeak.', None, air),
    'wrap': Cue('Wrap', 'A brass sleeve slides over the case. Its collar turns and two clasps bite.',
                {'key': 'sample', 'to': 'true'}, wrap),
    'gauge': Cue('Gauge', 'An iron stop clicks up its rack and rings on the gauge. Two shims clink in.',
                 {'key': 'limit', 'to': 'true'}, gauge),
    'small': Cue('Small', 'A tin case rolls away along singing rails. Two whistled notes come back.',
                 {'key': 'song', 'to': 'true'}, small),
}
