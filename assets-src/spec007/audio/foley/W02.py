# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Valley of Four Numbers. Moving water, oak rails and turned earth."""
from bench import Cue, Take, bar, board, gusts


def air():
    s = Take('W02', 'air', 26.4, True)
    for side in (-.8, .8):
        flow = gusts(s, (2, 3, 7), .16, side*.1)
        s.add(0, s.noise(s.seconds, 210, 900)*flow, side, .021)
        s.add(0, s.noise(s.seconds, 1000, 3000)*flow**1.5, side, .0045)
    # The race is many small closing bubbles, busier under the wheel.
    for _ in range(620):
        at = s.random.random()*s.seconds
        hz = 420*4.2**s.random.random()
        s.bubble(at, hz, .035+.05*s.random.random(), s.random.uniform(-.7, .4), .05*s.random.random()**1.6)
    # Eleven paddles pass in one loop, never exactly evenly or on the join.
    for i in range(11):
        at = 1.2+i*2.4+.13*s.random.standard_normal()
        s.strike(at, board(118, .16), -.35, .05, 1.6)
        s.rub(at+.05, .5, 260, 1300, -.35, .02, 1.2, 14)
    return s.finish(.4, .16, 3000)


def unfold():
    s = Take('W02', 'unfold', 1.68)
    # Five rails swing out of a concertina, each a little longer than the last.
    s.slip(.0, .62, (34, 58, 88), board(480, .05), -.3, .16, .22)
    for i, at in enumerate((.09, .27, .43, .57, .69)):
        s.strike(at, board(520-52*i, .09), -.6+.27*i, .32+.05*i, 5)
        s.strike(at+.014, board(840-60*i, .05), -.6+.27*i, .16, 7)
    s.strike(.90, board(164, .22), .4, .95, 3)
    s.strike(.915, bar(910, .09, .4), .42, .12, 7)
    return s.finish(.35, .18, 4200)


def stake():
    s = Take('W02', 'stake', 1.44)
    # Wet soil lets go of the peg. Two mallet blows seat it somewhere else.
    s.rub(.0, .3, 160, 1500, -.4, .10, .9, 60)
    s.bubble(.27, 190, .09, -.35, .25, .5)
    for at, hz, g in ((.56, 236, .8), (.88, 268, 1.)):
        s.strike(at, board(hz, .085, .7), .3, g, 4.5)
        s.strike(at+.004, [(72, .16, 1), (103, .1, .6)], .3, 1.1*g, 1.2)
        s.rub(at+.012, .1, 300, 2100, .3, .06, .5, 90)
    return s.finish(.28, .13, 3600)


def mill():
    s = Take('W02', 'mill', 1.92)
    # A full bucket tips. The cogs catch and the wooden counter runs on.
    s.rub(.0, .75, 280, 2100, -.4, .10, 1.1, 24)
    for _ in range(46):
        s.bubble(.06+.75*s.random.random(), 330*3.4**s.random.random(), .05+.05*s.random.random(),
                 -.35, .13*s.random.random())
    s.slip(.18, .7, (13, 19), board(128, .14), -.05, .5, .06, .15)
    for i in range(7):
        s.strike(.84+.092*i+.0045*i*i, board(980-14*i, .035, .5), .3+.04*i, .30-.018*i, 9)
    return s.finish(.4, .16, 3800)


CUES = {
    'air': Cue('Along the millrace', 'Water runs through the millrace. Wheel paddles knock slowly downstream.', None, air),
    'unfold': Cue('Unfold', 'Oak rails swing open one after another and lock at the corner.',
                  {'key': 'phase', 'from': 'fences', 'to': 'quilt'}, unfold),
    'stake': Cue('Stake', 'A peg pulls free of wet soil. Two mallet blows set it again.',
                 {'key': 'pegs', 'changed': True}, stake),
    'mill': Cue('Mill', 'A bucket spills, the cogs catch and a wooden counter clicks through the plots.',
                {'key': 'phase', 'from': 'cottage', 'to': 'bridge'}, mill),
}
