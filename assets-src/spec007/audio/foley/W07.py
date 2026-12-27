# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""Ripley's Crooked Creek. Reeds, shallow water, small hulls and lily pads."""
from bench import Cue, Take, board, gusts, hump, plate


def air():
    s = Take('W07', 'air', 32.4, True)
    for side in (-.85, .85):
        s.add(0, s.noise(s.seconds, 130, 620)*gusts(s, (2, 3, 7), .2, side*.1), side, .021)
        # Dry reeds brush together only while the wind leans on them.
        s.add(0, s.noise(s.seconds, 850, 2300)*gusts(s, (1, 4, 5, 9), .8, side*.1), side, .0048)
    # Water slaps under the bank at uneven intervals.
    at = .9
    while at < s.seconds-1.2:
        pan = s.random.uniform(-.7, .7)
        s.rub(at, .35+.4*s.random.random(), 260, 1150, pan, .016+.012*s.random.random(), 1.3, 11)
        for _ in range(s.random.integers(1, 4)):
            s.bubble(at+.12+.4*s.random.random(), 380*2.4**s.random.random(), .05+.04*s.random.random(), pan, .05, .3)
        at += 1.1+1.7*s.random.random()
    # Two rowed skiffs cross. An oar creaks in its lock, then dips.
    for start, low, hz, path in ((3.4, 17, 265, (-.8, -.5, -.2)), (17.2, 23, 340, (.8, .45, .1))):
        for i, pan in enumerate(path):
            s.slip(start+2.9*i, .62, (low, low*1.8, low*1.1), board(hz, .07), pan, .06, .3)
            s.rub(start+2.9*i+.6, .7, 300, 1500, pan, .024, 1.1, 18)
            s.bubble(start+2.9*i+.75, 300+40*i, .1, pan, .09, .4)
    return s.finish(.35, .14, 2700)


def rumour():
    s = Take('W07', 'rumour', 1.92)
    # A reed pipe says two syllables. The same two come back from the other bank.
    for at, g, pan in ((.02, 1., -.55), (.98, .6, .5)):
        for j, (hz, d) in enumerate(((560, .19), (468, .25))):
            t = at+.23*j
            s.add(t, s.sweep(d, (hz*.97, hz*1.02, hz*.95), 15)*hump(d, .7), pan, .17*g)
            s.add(t, s.sweep(d, (hz*3, hz*3.06, hz*2.88), 60)*hump(d, .7), pan, .045*g)
            s.rub(t, d, 1100, 3600, pan, .022*g, .8)
        s.strike(at+.52, board(196, .1), pan*.6, .5*g, 1.6)
        s.bubble(at+.58, 390, .07, pan*.6, .2*g, .3)
    return s.finish(.35, .16, 3600)


def leap():
    s = Take('W07', 'leap', 1.92)
    # Five hops. Each wet pad is a little smaller than the one before.
    for i, at in enumerate((.02, .36, .67, .95, 1.20)):
        pan, up = -.65+.32*i, 1.17**i
        s.rub(at, .05, 450, 2600, pan, .20, .6)
        s.strike(at, [(158*up, .06, 1), (395*up, .035, .6), (720*up, .02, .3)], pan, .8, 3)
        s.bubble(at+.035, 330*up, .12, pan, .42, .75)
        s.bubble(at+.10, 610*up, .06, pan, .12, .4)
    return s.finish(.3, .14, 3600)


def sink():
    s = Take('W07', 'sink', 2.64)
    # The spring gives, the pad tips and the creek closes over it.
    s.slip(.0, .42, (30, 17, 11), plate(415, .12, .6), .0, .16, .1)
    s.rub(.28, 1.25, 110, 820, .0, .11, .8, 13)
    for i in range(30):
        u = i/30
        s.bubble(.34+1.15*u+.03*s.random.random(), 540*(.24**u)*(.85+.3*s.random.random()), .07+.10*u,
                 s.random.uniform(-.4, .4), .13+.13*u, .2)
    s.bubble(1.52, 92, .34, 0, .95, .45)
    s.bubble(1.60, 138, .2, .1, .5, .5)
    for at, hz in ((1.90, 420), (2.03, 560), (2.12, 700)):
        s.bubble(at, hz, .06, .15, .11, .3)
    return s.finish(.4, .17, 2600)


CUES = {
    'air': Cue('Among the reeds', 'Reeds brush over close water. Oars creak as two skiffs pass.', None, air),
    'rumour': Cue('Rumour', 'A reed pipe breathes two notes. The same two return from the far bank.',
                  {'key': 'phase', 'from': 'lost', 'to': 'rumour'}, rumour),
    'leap': Cue('Leap', 'Five wet slaps hop from pad to pad, each a little higher.',
                {'key': 'phase', 'from': 'rumour', 'to': 'count'}, leap),
    'sink': Cue('Sink', 'A spring gives way. The lily pad goes under with a deep gulp.', {'key': 'sunk', 'to': 'true'}, sink),
}
