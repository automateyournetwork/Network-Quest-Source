# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Ministry of Magical Transportation. Drawers, slips, stiff pages and books."""
from bench import Cue, Take, bar, board, gusts, hump


def air():
    s = Take('W15', 'air', 31.8, True)
    for side in (-.85, .85):
        s.add(0, s.noise(s.seconds, 88, 360)*gusts(s, (1, 2), .15, side*.1), side, .019)
        s.add(0, s.noise(s.seconds, 450, 1250)*gusts(s, (3, 4), .2, side*.1), side, .0034)
    # Two queues shuffle up, one on each side and never quite together.
    for start, side in ((1.2, -1), (5.4, 1), (10.7, -1), (14.1, 1), (19.6, -1), (23.0, 1), (28.3, -1)):
        for i in range(4):
            at, pan = start+.52*i+.12*s.random.random(), side*(.85-.12*i)
            s.rub(at, .30+.1*s.random.random(), 330, 1700, pan, .021, 1.1, 24)
            s.strike(at+.31, [(142, .05, 1), (298, .03, .4)], pan, .050, 1.6)
    # At the counter a page turns, or a book closes on the wood.
    for at in (3.9, 12.9, 17.9, 26.2):
        s.rub(at, .42, 750, 3100, (.15, -.15), .014, 1.3, 14)
    for at in (8.6, 22.0, 31.0):
        s.strike(at, board(205, .07, .5), .05, .060, 1.6)
        s.rub(at, .10, 260, 1300, .05, .020, .7)
    return s.finish(.75, .26, 2300, (.017, .029, .043, .061))


def drawer():
    s = Take('W15', 'drawer', 1.68)
    # A deep drawer runs out on waxed wood and stops against its peg.
    s.rub(.0, .62, 120, 780, (-.35, .05), .26, .7, 30)
    s.slip(.02, .58, (26, 47, 33), board(172, .11, .6), (-.35, .05), .30, .25)
    s.strike(.64, board(152, .13, .75), .05, .80, 3)
    # Its ring handle falls back and knocks twice.
    for at, g in ((.70, .26), (.79, .17), (.85, .08)):
        s.strike(at, bar(905, .12, .5), .0, g, 7)
    # Fingers walk over a row of cards.
    for i in range(11):
        s.strike(.98+.036*i, [(1330+55*i, .013, 1), (2560+80*i, .009, .5)], .15+.03*i, .20+.012*i, 8)
        s.rub(.98+.036*i, .03, 1400, 4200, .15+.03*i, .035, .8)
    return s.finish(.45, .16, 3800)


def binding():
    s = Take('W15', 'binding', 1.56)
    # A slip is dipped in the basin, drips on the far side and is clipped to its twin.
    s.rub(.0, .22, 350, 1500, -.55, .12, .9, 18)
    for at, hz, pan, g in ((.10, 470, -.55, .55), (.19, 640, -.4, .32), (.47, 910, .3, .42), (.62, 1080, .4, .30), (.73, 1240, .45, .18)):
        s.bubble(at, hz, .075, pan, g, .38)
    s.slip(.88, .10, (120, 60), [(1720, .014, 1), (2650, .01, .5)], .1, .15, .05)
    s.strike(.995, bar(2090, .07, .7), .1, .62, 11)
    s.strike(.998, board(690, .035), .1, .38, 6)
    s.strike(1.05, bar(2140, .05, .6), .1, .18, 10)
    return s.finish(.4, .15, 4400)


def policy_leaf():
    s = Take('W15', 'policy-leaf', 1.44)
    # One stiff leaf lifts, arcs across the binding and slaps flat.
    s.add(.0, s.sweep(.52, (900, 1900, 1300), 420)*hump(.52, 1.1), (.75, -.5), .13)
    s.rub(.02, .50, 800, 4200, (.75, -.5), .085, 1., 17)
    s.rub(.52, .06, 260, 2100, -.5, .38, .5)
    s.strike(.525, board(225, .05), -.5, .40, 2)
    # A finger finds the first line, taps it and runs no further.
    s.rub(.80, .14, 1100, 3000, (-.65, -.5), .050, .8, 60)
    s.strike(.98, [(415, .035, 1), (760, .02, .5), (1650, .01, .25)], -.48, .62, 4)
    return s.finish(.4, .13, 4300)


def return_book():
    s = Take('W15', 'return-book', 2.64)
    # Two books slide down the split chute, one to each side of the counter.
    for start, side, hz in ((.0, -1, 148), (.62, 1, 166)):
        s.rub(start, .48, 240, 1500, (.0, .6*side), .13, 1.2, 20)
        s.strike(start+.50, [(hz, .09, 1), (hz*1.7, .06, .6), (hz*3.1, .03, .3)], .6*side, .85, 1.6)
        s.rub(start+.50, .07, 300, 1900, .6*side, .17, .5)
    # The counter bell is struck once.
    s.strike(1.40, [(1568, .95, 1), (3190, .5, .4), (4710, .25, .2), (1571, .9, .6)], .05, .40, 9)
    s.strike(1.40, board(480, .03), .05, .22, 6)
    return s.finish(.6, .2, 4400)


CUES = {
    'air': Cue('Two queues, one counter', 'Two queues shuffle forward by turns. Pages turn and a book shuts on the counter.', None, air),
    'drawer': Cue('Drawer', 'A deep wooden drawer slides to its stop. Fingers walk across the cards.',
                  {'key': 'tables', 'to': 'true'}, drawer),
    'binding': Cue('Binding', 'Water drips on one side of a basin, then the other. A clip snaps shut.',
                   {'key': 'bound', 'to': 'true'}, binding),
    'policy-leaf': Cue('Policy leaf', 'A stiff page sweeps over and lies flat. One finger taps the first line.',
                       {'key': 'phase', 'from': 'ready', 'to': 'plan'}, policy_leaf),
    'return-book': Cue('Return book', 'Two books slide down a chute and land on either side. A counter bell rings.',
                       {'key': 'books', 'to': 'true'}, return_book),
}
