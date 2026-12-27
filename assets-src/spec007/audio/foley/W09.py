# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Observatory of the Open Shortest Path. Leaves, silk, small wood and ink."""
import numpy as np

from bench import RATE, Cue, Take, board, gusts, hump, plate


def silk(hz, fall):
    """A light string under tension. High partials die first."""
    return [(hz*k*(1+.00035*k*k), fall/k**.75, .74**(k-1)*(1 if k % 3 else .5)) for k in range(1, 9)]


def air():
    s = Take('W09', 'air', 36, True)
    for side in (-.9, .9):
        swell = gusts(s, (1, 3, 4, 7), .55, side*.1)
        s.add(0, s.noise(s.seconds, 480, 1500)*swell, side, .0125)
        s.add(0, s.noise(s.seconds, 1700, 3300)*swell**1.7, side, .0026)
        s.add(0, s.noise(s.seconds, 110, 340)*gusts(s, (2, 3), .3, side*.1), side, .011)
    # A few strands take the wind and hum. Two are close, so they beat slowly.
    for at, seconds, hz, pan in ((3.2, 5.2, 294, -.6), (4.1, 4.6, 296.5, -.4), (15.4, 4.4, 352, .6),
                                 (26.0, 5.0, 262, .2), (26.9, 4.4, 264, .4)):
        s.add(at, s.sweep(seconds, (hz*.996, hz*1.004, hz*.998), 2.2)*hump(seconds, 1.8), pan, .0075)
    # The bough underneath gives a little.
    for at, seconds, low, pan in ((10.8, 1.3, 12, -.3), (22.3, 1.6, 10, .35), (32.4, 1.1, 14, 0)):
        s.slip(at, seconds, (low, low*1.8, low), board(172, .11), pan, .027, .3)
    return s.finish(.3, .1, 3000)


def meet():
    s = Take('W09', 'meet', 2.16)
    # Two pendulums start apart and arrive together. Eight leaves then open.
    for times, hz, pan in (((.02, .34, .66, .98, 1.30), 1120, -.55), ((.17, .45, .72, .985, 1.302), 905, .55)):
        for i, at in enumerate(times):
            s.strike(at, board(hz*(1 if i % 2 else .94), .055, .6), pan*(1-.16*i), .30+.04*i, 5)
            s.strike(at+.001, board(265, .08), pan*(1-.16*i), .22+.03*i, 2)
    for i in range(8):
        s.strike(1.46+.036*i, plate(1950+120*i, .09, .6), .6*(-1+2*i/7), .22, 9)
    s.strike(1.80, board(385, .1), 0, .42, 3)
    return s.finish(.4, .16, 4800)


def snap():
    s = Take('W09', 'snap', 1.44)
    # The strand parts. Its pitch collapses and the loose end lashes the leaves.
    s.strike(.02, [(2650, .025, 1), (1590, .035, .9), (3900, .014, .35), (760, .04, .6)], -.1, .9, 9)
    s.add(.022, s.sweep(.17, (1250, 620, 240), 14)*hump(.17, .5), -.1, .20)
    s.add(.05, s.sweep(.34, (4600, 2600, 900), 520)*hump(.34, 1.3), (-.2, .8), .13)
    s.crackle(.26, .55, 26, 1100, 3400, .55, .26, .011)
    s.rub(.28, .5, 800, 2900, .55, .035, 1.1, 30)
    s.strike(.42, silk(196, .28), -.5, .16, 5)
    return s.finish(.3, .12, 4600)


def threads():
    s = Take('W09', 'threads', 2.88)
    # One note on the left, the same note on the right, then both at once.
    for at, hz, pan, g in ((.02, 392, -.75, 1.), (.56, 392.5, .75, 1.), (1.10, 392, -.75, .72), (1.106, 392.5, .75, .72)):
        s.strike(at, silk(hz, 1.35), pan, .5*g, 6)
        s.rub(at, .018, 1500, 5000, pan, .05*g, .6)
        s.strike(at+.001, board(230, .06), pan*.5, .16*g, 2.5)
    return s.finish(.7, .24, 4200)


def sign():
    s = Take('W09', 'sign', 1.92)
    # A split nib catches the grain of the sheet. One drop falls as it lifts.
    for at, seconds, a, b, g in ((.02, .13, 210, 300, .9), (.19, .09, 300, 230, .7), (.33, .20, 180, 290, 1.),
                                 (.57, .08, 280, 240, .7), (.70, .42, 240, 330, 1.)):
        s.slip(at, seconds, (a, b, a*1.1), [(2650, .007, 1), (3900, .005, .6), (1240, .009, .5)],
               (-.35+.5*at, -.3+.5*(at+seconds)), .30*g, .3, .5)
        s.rub(at, seconds, 1500, 5200, -.3+.5*at, .06*g, .7, 85)
        s.strike(at, board(305, .035), -.3+.5*at, .09*g, 3)
    # Such short scratches push the paper one way. Keep only what can be heard.
    hz = np.fft.rfftfreq(len(s.buf), 1/RATE)[:, None]
    s.buf = np.fft.irfft(np.fft.rfft(s.buf, axis=0)*(1-np.exp(-(hz/420)**4)), len(s.buf), axis=0)
    s.bubble(1.34, 1080, .07, .25, .42, .45)
    s.bubble(1.365, 1620, .04, .25, .14, .3)
    return s.finish(.4, .16, 5000)


CUES = {
    'air': Cue('High in the canopy', 'Leaves stir at height. A few silk strands hum in the wind.', None, air),
    'meet': Cue('Meet', 'Two wooden pendulums fall into step. Eight thin leaves click open.', {'key': 'full', 'to': 'true'}, meet),
    'snap': Cue('Snap', 'A silk strand cracks apart and its loose end whips through the leaves.', {'key': 'cut', 'to': 'true'}, snap),
    'threads': Cue('Threads', 'Two strings are plucked on either side. They ring the same note.',
                   {'key': 'web', 'from': 'broken', 'to': 'split'}, threads),
    'sign': Cue('Sign', 'A nib scratches a name on heavy parchment. One drop of ink falls.',
                {'key': 'accord', 'changed': True}, sign),
}
