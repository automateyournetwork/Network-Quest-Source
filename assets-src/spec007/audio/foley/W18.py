# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Legendary Label Express. Steam, wheels, leather tags, iron and platform boards."""
import numpy as np

from bench import Cue, Take, bar, board, gusts, hump, plate

STATION = (.027, .049, .073, .109)


def air():
    s = Take('W18', 'air', 36, True)
    for side in (-.9, .9):
        s.add(0, s.noise(s.seconds, 72, 300)*gusts(s, (1, 2, 3), .22, side*.1), side, .022)
        # A resting boiler leaks a little steam all the time.
        s.add(0, s.noise(s.seconds, 1300, 3300)*gusts(s, (2, 3, 7), .5, side*.1), side, .0030)
    for at, seconds, pan in ((1.6, 1.5, -.5), (10.4, 1.2, .55), (17.8, 1.8, -.35), (31.2, 1.4, .4)):
        s.rub(at, seconds, 850, 3000, pan, .013, .8)
    # Two trains draw in, one from each side. Both slow as they come together.
    for start, side, hz in ((4.2, -1, 118), (20.4, 1, 134)):
        at, gap = 0., .29
        while at < 8.2:
            u = at/8.2
            level = .066*np.sin(np.pi*min(1, .12+.8*u))
            for late in (0, .095):
                s.strike(start+at+late, [(hz, .07, 1), (hz*2.1, .04, .5), (hz*5.2, .02, .2)], side*(.95-.7*u), level, 2)
            at += 2.6*gap
            gap *= 1.045
        s.slip(start+7.3, 1.5, (88, 70, 36), [(905, .03, 1), (1430, .02, .4)], side*.25, .0085, .1, .15)
    return s.finish(1.1, .38, 2300, STATION)


def punch():
    s = Take('W18', 'punch', 1.2)
    # Long handles close. The jaw bites leather once and the spring throws it open.
    s.slip(.0, .13, (75, 150), [(1120, .02, 1), (1890, .012, .4)], -.35, .13, .1)
    s.strike(.15, [(262, .08, 1), (455, .06, .8), (910, .04, .5)], -.35, .62, 3)
    s.crackle(.148, .05, 12, 1300, 3600, -.35, .34, .010)
    s.strike(.31, bar(1510, .10, .6), -.35, .34, 8)
    # The tag is hung over the handle and slaps the trunk.
    s.rub(.50, .15, 500, 2400, (-.3, -.2), .07, .9, 40)
    s.strike(.67, [(208, .10, 1), (352, .07, .7), (611, .04, .4)], -.2, .50, 2)
    s.strike(.76, [(190, .05, 1), (380, .03, .5)], -.2, .18, 2)
    return s.finish(.45, .14, 4000, STATION[:2])


def change_tag():
    s = Take('W18', 'change-tag', 1.56)
    # The treadle wheel runs through its pawl and slows. One tag out, one tag in.
    at, gap = .02, .030
    while at < .86:
        s.strike(at, board(1010, .028, .5), .5*np.sin(5*at), .27+.1*s.random.random(), 5)
        at += gap
        gap *= 1.075
    s.rub(.0, .88, 160, 640, 0, .085, 1., 23)
    s.strike(.92, bar(700, .11, .6), .0, .44, 6)
    s.rub(.95, .13, 700, 2900, (.0, .7), .13, .9)
    s.strike(1.13, [(365, .05, 1), (720, .03, .5)], .0, .60, 4)
    s.strike(1.20, bar(1905, .07, .5), .0, .22, 9)
    return s.finish(.5, .16, 4000, STATION[:2])


def claw():
    s = Take('W18', 'claw', 1.8)
    # Chain pays out overhead. Iron fingers close, wrench the tag off and rise.
    for i in range(13):
        s.strike(.02+.043*i+.01*s.random.random(), plate(1010+190*s.random.random(), .05, .6), .3, .15+.012*i, 7)
    s.strike(.64, plate(236, .22, .75), .2, .85, 4)
    s.strike(.655, plate(329, .14, .7), .25, .45, 4)
    s.slip(.75, .24, (48, 105, 190), [(560, .045, 1), (930, .03, .6), (1610, .015, .3)], .2, .24, .1, .3)
    s.strike(1.0, [(1180, .05, 1), (1990, .035, .7), (3120, .02, .4)], .2, .55, 9)
    for i in range(8):
        s.strike(1.11+.036*i, plate(1230+45*i, .04, .6), .3, .15*.86**i, 7)
    return s.finish(.9, .24, 3400, STATION)


def platform():
    s = Take('W18', 'platform', 3.0)
    # One trunk comes down on each platform, a stride apart.
    for at, hz, pan in ((.02, 83, -.7), (.60, 97, .7)):
        s.strike(at, [(hz*1.3, .16, 1), (hz*2.2, .12, .9), (hz*3.6, .08, .7), (hz*5.9, .05, .4)], pan, .62, 1.7)
        s.strike(at+.045, board(410, .05), pan, .28, 5)
        s.strike(at+.07, bar(1330, .08, .5), pan, .14, 8)
    # The engine answers with one short chord of steam.
    seconds = .74
    for hz, g in ((622, 1.), (740, .85), (932, .7)):
        s.add(1.22, s.sweep(seconds, (hz*.93, hz, hz, hz*.985), 7)*np.minimum(1, 3*hump(seconds, .8)), .1, .125*g)
        s.add(1.22, s.sweep(seconds, (hz*1.86, hz*2, hz*2, hz*1.97), 16)*hump(seconds, .7), .1, .032*g)
    s.rub(1.18, .95, 900, 3500, .1, .060, .6)
    return s.finish(1.3, .34, 3100, STATION)


CUES = {
    'air': Cue('Two trains converge', 'Steam leaks from a resting boiler. Two trains roll in from either side and slow.', None, air),
    'punch': Cue('Punch', 'A ticket punch bites through leather. The new tag slaps against the trunk.',
                 {'key': 'phase', 'from': 'ready', 'to': 'compare'}, punch),
    'change-tag': Cue('Change tag', 'A wheel ticks round and slows. One tag whisks away and another snaps on.',
                      {'key': 'phase', 'from': 'ready', 'to': 'compare'}, change_tag),
    'claw': Cue('Claw', 'A chain rattles down. Iron fingers clamp the outer tag and wrench it off.',
                {'key': 'phase', 'from': 'ready', 'to': 'compare'}, claw),
    'platform': Cue('Platform', 'A trunk thumps down on each platform. The engine gives one short whistle.',
                    {'key': 'phase', 'from': 'ready', 'to': 'compare'}, platform),
}
