# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Outer Postern. An open road, a post house and three pieces of desk work."""
from bench import Cue, Take, bar, board, decay, gusts, hump, plate


def air():
    s = Take('W01', 'air', 31.2, True)
    for side in (-.85, .85):
        swell = gusts(s, (1, 2, 5), .42, side*.1)
        s.add(0, s.noise(s.seconds, 70, 330)*swell, side, .030)
        s.add(0, s.noise(s.seconds, 380, 1500)*swell**2.2, side, .0062)
    # Rafters take the load of a gust, then ease.
    for at, seconds, low, pan in ((4.3, .9, 21, -.45), (15.8, 1.25, 16, .35), (25.4, .7, 25, -.2)):
        s.slip(at, seconds, (low, low*1.7, low*.8), board(212, .13), pan, .085, .3)
    # A saddle strap flexes. Its buckle touches the peg once or twice.
    for at, pan in ((9.2, .55), (20.6, .62), (29.6, .5)):
        s.slip(at, .34, (62, 108, 70), [(690, .03, 1), (1130, .02, .6)], pan, .05, .25)
        s.strike(at+.41, bar(2350, .28, .4), pan, .034, 7)
        s.strike(at+.53, bar(2510, .2, .4), pan+.05, .02, 7)
    return s.finish(.45, .22, 2600)


def seal_lift():
    s = Take('W01', 'seal-lift', 1.248)
    # Brittle wax gives in three places. The paper follows and folds back.
    for at, hz, g in ((.03, 2300, .5), (.062, 2900, .7), (.118, 1850, .6)):
        s.strike(at, [(hz, .012, 1), (hz*1.61, .009, .5), (hz*.42, .02, .6)], -.12, g, 9)
    s.crackle(.05, .2, 14, 1900, 5200, -.08, .22)
    s.rub(.17, .46, 1100, 4600, .08, .062, .8, 60)
    s.rub(.52, .24, 600, 3300, .2, .05, 1.2, 40)
    s.strike(.70, board(330, .05), .2, .24, 2.5)
    return s.finish(.3, .2, 5200)


def wick():
    s = Take('W01', 'wick', 1.2)
    # One notch on the thumbwheel. The hood drops and the flame goes thin.
    s.strike(.02, bar(1720, .05, .4), -.25, .34, 5)
    s.strike(.105, bar(1610, .06, .4), -.22, .42, 5)
    s.strike(.24, plate(930, .34, .62), .1, .46, 6)
    s.strike(.285, plate(955, .2, .5), .1, .16, 6)
    s.add(.27, s.noise(.62, 2600, 7200)*decay(.62, 7), .12, .055)
    return s.finish(.3, .18, 5200)


def jaw():
    s = Take('W01', 'jaw', 1.248)
    # The courier runs in on its wire. Two brass plates close, one per address.
    s.add(.0, s.sweep(.34, (1500, 2600, 3900), 260)*hump(.34, .8), (-.7, .05), .085)
    for at, hz, pan in ((.36, 640, -.12), (.56, 760, .16)):
        s.strike(at, plate(hz, .42, .8), pan, .42, 8)
        s.strike(at+.018, board(190, .07), pan, .5, 3)
    s.slip(.44, .1, (150, 240), bar(1180, .04), .02, .06)
    s.strike(.76, bar(2050, .12, .5), .05, .2, 10)
    return s.finish(.32, .2, 5200)


CUES = {
    'air': Cue('Beside the post road', 'Wind crosses the road. A rafter creaks and a saddle buckle taps.', None, air),
    'seal-lift': Cue('Seal lift', 'A wax seal cracks and the paper flap peels back.',
                     dict(key='opened', to='true'), seal_lift),
    'wick': Cue('Wick', 'A thumbwheel clicks one notch and a tin hood hisses over the flame.',
                dict(key='sent', to='true'), wick),
    'jaw': Cue('Jaw', 'A brass courier slides in on its wire. Two plates clamp shut.',
               dict(key='sent', to='true'), jaw),
}
