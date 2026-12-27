# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Broken Bridge of Three Worlds. Rope, dust, ceramic, brass and slate."""
from bench import Cue, Take, bar, board, gusts, plate

ROPE = [(310, .05, 1), (465, .04, .7), (820, .025, .35)]


def air():
    s = Take('W04', 'air', 30, True)
    for side in (-.85, .85):
        swell = gusts(s, (1, 4, 6), .3, side*.1)
        s.add(0, s.noise(s.seconds, 95, 420)*swell, side, .024)
        # Dust slides off the deck in thin sheets.
        s.add(0, s.noise(s.seconds, 2400, 6200)*gusts(s, (2, 5, 9), .75), side, .0016)
    for at, seconds, pan in ((2.2, 1.5, -.6), (8.1, 1.1, .55), (17.3, 1.7, -.35), (26.2, 1.2, .6)):
        s.slip(at, seconds, (24, 41, 30, 18), ROPE, pan, .036, .35)
    # The winch is a field away. Its ratchet takes up two short pulls.
    for start, count in ((12.4, 6), (21.7, 5)):
        for i in range(count):
            s.strike(start+.27*i+.02*s.random.standard_normal(), bar(740, .07, .4), .72, .03, 3)
    return s.finish(.7, .3, 2100)


def splice():
    s = Take('W04', 'splice', 1.44)
    # The two glass ends touch. Ceramic halves close and are pressed home.
    s.strike(.03, bar(4300, .24, .4), -.1, .17, 14)
    s.strike(.115, bar(4820, .3, .4), .1, .20, 14)
    s.rub(.2, .22, 1800, 5200, .0, .03, 1.1, 70)
    s.strike(.43, [(1320, .07, 1), (2190, .05, .8), (3480, .035, .5), (610, .05, .5)], -.12, .5, 10)
    s.strike(.60, [(1210, .08, 1), (2040, .05, .8), (3260, .035, .5), (560, .06, .6)], .12, .62, 10)
    s.strike(.606, board(225, .09), 0, .35, 3)
    return s.finish(.5, .2, 5600)


def trunk():
    s = Take('W04', 'trunk', 1.68)
    # A brass comb slides along its sluice. The missing tooth falls in place.
    s.slip(.0, .52, (46, 74, 60), plate(520, .09, .8), (-.6, .15), .13, .1)
    s.rub(.0, .52, 700, 3200, (-.6, .15), .035, .9, 60)
    s.strike(.62, plate(318, .85, .7), .2, .55, 5)
    s.strike(.627, board(112, .16), .2, .8, 2)
    s.strike(.84, plate(330, .4, .6), .22, .13, 5)
    return s.finish(.55, .22, 4200)


def lease():
    s = Take('W04', 'lease', 1.56)
    # Discover, offer, request, acknowledge. The fourth bead is the answer.
    for i, at in enumerate((.02, .20, .38, .62)):
        s.strike(at, [(1650+95*i, .055, 1), (2780+130*i, .035, .6), (890, .05, .5)], -.45+.25*i, .36+.05*i, 9)
    s.rub(.66, .16, 900, 4200, .3, .035, 1., 80)
    s.strike(.86, [(196, .2, 1), (412, .12, .7), (985, .07, .4)], .3, 1.1, 2.6)
    s.strike(.866, [(2240, .05, 1), (3110, .04, .6)], .3, .1, 9)
    return s.finish(.5, .18, 4600)


CUES = {
    'air': Cue('Over the broken arch', 'Bridge ropes strain in the wind. A winch ratchets in the distance.', None, air),
    'splice': Cue('Splice', 'Two glass ends touch and the ceramic cradle clicks shut.', {'key': 'fiber', 'to': 'true'}, splice),
    'trunk': Cue('Trunk', 'A brass comb slides along the sluice and its tooth drops home.', {'key': 'trunk', 'to': 'true'}, trunk),
    'lease': Cue('Lease', 'Four beads click along a string and a stamp lands on slate.', {'key': 'lease', 'to': 'true'}, lease),
}
