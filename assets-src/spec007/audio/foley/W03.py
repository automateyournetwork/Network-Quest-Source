# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Three-Headed Gatehouse. Hard stone, a water clock and heavy ironwork."""
from bench import Cue, Take, bar, board, gusts, plate


def air():
    s = Take('W03', 'air', 33.6, True)
    for side in (-.9, .9):
        swell = gusts(s, (1, 3, 4), .28, side*.1)
        s.add(0, s.noise(s.seconds, 62, 210)*swell, side, .032)
        s.add(0, s.noise(s.seconds, 260, 760)*swell**1.6, side, .005)
        # A film of water seeps down the wall. It is felt more than heard.
        s.add(0, s.noise(s.seconds, 900, 2600)*gusts(s, (2, 5), .15), side, .0024)
    # Single drops, far apart. Each one shows the size of the vault.
    for at, hz, pan in ((2.7, 940, -.6), (7.9, 1180, .5), (13.4, 860, -.2), (14.1, 1040, -.25),
                        (21.6, 1260, .7), (28.3, 905, -.55)):
        s.bubble(at, hz, .055, pan, .11, .2)
    # Someone sets down a bench on another landing.
    for at, pan in ((10.6, .75), (24.9, -.75)):
        s.strike(at, board(96, .2), pan, .13, 1.2)
        s.strike(at+.29, board(104, .17), pan, .07, 1.2)
    return s.finish(3.1, .85, 1900, (.023, .041, .067, .109))


def watch():
    s = Take('W03', 'watch', 1.92)
    # One full drop leaves the spoon and lands in the stone basin.
    s.strike(.02, bar(1480, .5, .35), -.15, .13, 6)
    s.bubble(.23, 610, .13, .05, .85, .35)
    s.bubble(.262, 1010, .07, .1, .34, .3)
    s.bubble(.36, 790, .06, .0, .14, .3)
    return s.finish(1.35, .5, 3400, (.023, .041, .067))


def landing():
    s = Take('W03', 'landing', 2.16)
    # Small iron wheels cross the flags. Two pawls fall on the other landing.
    s.slip(.0, .85, (15, 27, 21), board(88, .13), (-.7, .35), .85, .3)
    s.rub(.0, .88, 90, 620, (-.7, .35), .085, .7, 28)
    for at, g in ((.97, .75), (1.16, 1.)):
        s.strike(at, plate(236, .5, .72), .42, .5*g, 5)
        s.strike(at+.006, board(74, .24), .4, 1.2*g, 1.6)
    return s.finish(1.2, .36, 2600, (.023, .041, .067))


def shuttle():
    s = Take('W03', 'shuttle', 1.68)
    # A dry pivot complains, then the bar passes three teeth and stops.
    s.slip(.0, .4, (190, 330, 270), [(1240, .05, 1), (1905, .04, .6), (3020, .03, .35)], (-.5, .1), .13, .05, .1)
    for i, at in enumerate((.42, .54, .69)):
        s.strike(at, bar(1090, .1, .7), -.1+.2*i, .36, 9)
        s.strike(at+.005, board(330, .06), -.1+.2*i, .22, 4)
    s.strike(.90, bar(415, .62, .7), .45, .62, 6)
    s.strike(.904, board(130, .13), .45, .6, 2)
    return s.finish(1.1, .32, 3200, (.023, .041, .067))


CUES = {
    'air': Cue('Under the triple arch', 'Water drips in the vault. A distant knock returns from the stone.', None, air),
    'watch': Cue('Watch', 'A brass spoon tips one drop into the stone water clock.', {'key': 'hellos', 'grows': True}, watch),
    'landing': Cue('Landing', 'Iron wheels roll across the stone. Two locking pawls drop on the second landing.',
                   {'key': 'active', 'to': 'Harriet'}, landing),
    'shuttle': Cue('Shuttle', 'A turnstile squeaks, clicks past three teeth and stops at another port.',
                   {'key': 'moves', 'grows': True}, shuttle),
}
