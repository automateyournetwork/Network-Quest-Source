# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Gates of Hexadecimal. Ice spines, opal steps, a chisel and one glass clasp."""
from bench import Cue, Take, gusts

MOUTH = (.017, .029, .043)


def ice(hz, fall, bright=.55):
    """A thin free spine. Its upper modes stand far apart and die first."""
    return [(hz*r, fall/(1+.8*i), bright**i) for i, r in enumerate((1, 2.41, 4.18, 6.05)) if hz*r < 18000]


def air():
    s = Take('W19', 'air', 33.6, True)
    for side in (-.8, .8):
        s.add(0, s.noise(s.seconds, 260, 620)*gusts(s, (1, 2, 4), .34, side*.1), side, .0085)
        s.add(0, s.noise(s.seconds, 2300, 5600)*gusts(s, (2, 3, 5), .55, side*.1), side, .0040)
    # Eight spines in each fan. A tick starts beside the portal and spreads outward.
    for start, side, first in ((2.1, -1, 0), (7.4, 1, 2), (12.0, -1, 3), (16.9, 1, 0), (22.3, 1, 4), (25.8, -1, 1), (30.2, 1, 3)):
        at = start
        for spine in range(first, 8):
            if s.random.random() < .8:
                hz = 1480+245*spine+40*s.random.standard_normal()
                s.strike(at, ice(hz, .10+.02*spine, .45), side*(.12+.11*spine), .032*(.55+.45*s.random.random()), 9)
            at += .10+.24*s.random.random()
    # Ice takes up the strain somewhere inside the mountain.
    for at, hz, pan in ((5.2, 178, .3), (19.9, 151, -.35)):
        s.slip(at, .8, (13, 22, 9), ice(hz*2, .16, .6), pan, .017, .35)
    return s.finish(1.4, .42, 3300, MOUTH)


def cut_rune():
    s = Take('W19', 'cut-rune', 1.8)
    # Three strokes of a chisel. Each one bites deeper and stops dead.
    for at, seconds, path, g in ((.02, .15, (3100, 2300), .13), (.33, .15, (2800, 2050), .15), (.66, .26, (2600, 3000, 1700), .18)):
        s.add(at, s.sweep(seconds, path, 620)*s.noise(seconds, 40, 130).clip(-.4, 2), -.1, g)
        s.slip(at, seconds, (150, 230, 120), ice(1220, .022, .6), -.1, .10, .1)
        s.strike(at+seconds, ice(1650, .03, .5), -.05, .30, 11)
    # The chip skips off across the opal.
    at, gap = 1.0, .13
    for i in range(7):
        s.strike(at, ice(3350+110*i, .045, .4), .1+.11*i, .30*.74**i, 13)
        at += gap
        gap *= .76
    return s.finish(.5, .17, 5600, MOUTH[:2])


def align():
    s = Take('W19', 'align', 3.0)
    # Eight stones swing on one cord. They knock out of step, then in step.
    pitches = (392, 440, 494, 523, 587, 659, 740, 784)
    for beat, spread in ((.02, .085), (.92, .026)):
        order = s.random.permutation(8) if spread > .05 else range(8)
        for i, n in enumerate(order):
            s.strike(beat+spread*i+(.02*s.random.random() if spread > .05 else 0),
                     [(pitches[n]*2, .34, 1), (pitches[n]*4.7, .12, .35), (pitches[n]*.62, .06, .5)], -.8+.228*n, .26, 6)
    # All eight come to rest at once.
    for n, hz in enumerate(pitches):
        s.strike(1.42, [(hz*2, 1.05, 1), (hz*4.7, .2, .25)], -.8+.228*n, .19, 5)
    s.strike(1.42, [(196, .10, 1), (330, .07, .7)], 0, .5, 2.5)
    return s.finish(.9, .24, 4600, MOUTH)


def collapse():
    s = Take('W19', 'collapse', 1.92)
    # Thin panes shut like a folding rule, faster and higher as the gap closes.
    at, gap, n = .02, .150, 0
    while gap > .017:
        s.rub(at, gap*.9, 2600, 6800, .7-.075*n, .030, 1.)
        s.strike(at+gap*.9, [(930*1.052**n, .05, 1), (2310*1.052**n, .03, .6), (4020*1.052**n, .018, .3)], .7-.075*n, .22+.016*n, 9)
        at += gap
        gap *= .84
        n += 1
    # A clasp snaps down over what is left.
    s.strike(at+.10, [(1390, .03, 1), (3700, .02, .7)], -.35, .5, 12)
    s.strike(at+.145, ice(1108, .55, .5), -.35, .62, 8)
    s.strike(at+.147, [(262, .07, 1), (447, .05, .6)], -.35, .5, 3)
    return s.finish(.6, .2, 5200, MOUTH[:2])


CUES = {
    'air': Cue('Between the two fans', 'Cold air moves in the pass. Ice ticks outward along the crystal spines.', None, air),
    'cut-rune': Cue('Cut rune', 'A chisel scores three strokes in ice. One chip skips away.',
                    {'key': 'seals', 'from': '2', 'to': '3'}, cut_rune),
    'align': Cue('Align', 'Eight hanging stones knock out of step, then chime as one.',
                 {'key': 'seals', 'from': '4', 'to': '5'}, align),
    'collapse': Cue('Collapse', 'Thin glass panes fold shut faster and faster. A clasp snaps over them.',
                    {'key': 'seals', 'from': '0', 'to': '1'}, collapse),
}
