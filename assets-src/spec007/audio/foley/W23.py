# Copyright 2026 John Capobianco. Code Apache-2.0. Original sound design CC-BY-4.0.
"""The Bridge Between Two Universes. A slow deep river, crystal beams and four molds."""
from bench import Cue, Take, bar, gusts, hump, plate

GORGE = (.033, .058, .091)


def air():
    s = Take('W23', 'air', 34.2, True)
    # Thick water. Nearly all of it is low, and it leans from bank to bank.
    for side in (-.9, .9):
        s.add(0, s.noise(s.seconds, 60, 230)*gusts(s, (2, 3, 7), .24, side*.1), side, .034)
        s.add(0, s.noise(s.seconds, 280, 760)*gusts(s, (5, 9, 14), .50, side*.1), side, .0085)
    # Slow boils turn over in mid stream.
    for i in range(17):
        at = 34.2*(i+.6*s.random.random())/17
        pan = 1.4*s.random.random()-.7
        for k in range(3):
            s.bubble(at+.13*k*(1+s.random.random()), 150+95*s.random.random()+30*k, .20, pan, .030*(1-.25*k), .35)
    # The two spans hang close together. The gap between them rings when it moves.
    for at, seconds, hz, pan in ((3.6, 1.6, 207, -.5), (14.8, 1.9, 233, .5), (26.1, 1.5, 196, -.3)):
        s.slip(at, seconds, (11, 17, 8), plate(hz*2, .28, .5), pan, .017, .3)
        s.strike(at+seconds+.2, bar(hz*4, 1.1, .35), -pan*.4, .0085, 3)
    return s.finish(1.2, .36, 2100, GORGE)


def answer_dns():
    s = Take('W23', 'answer-dns', 2.4)
    # Four molds fill in turn. The note climbs in each until the glass is full.
    for i, (low, high) in enumerate(((330, 620), (380, 720), (430, 830), (490, 960))):
        at, pan, seconds = .02+.40*i, -.6+.4*i, .27
        s.add(at, s.sweep(seconds, (low, low*1.15, high), 55)*hump(seconds, .8), pan, .16)
        s.rub(at, seconds, 1300, 3600, pan, .022, 1., 45)
        for k in range(4):
            s.bubble(at+.06*k+.01, low+(high-low)*k/3, .05, pan, .20, .3)
        s.strike(at+.31, [(high*1.5, .09, 1), (high*3.6, .05, .5), (210, .05, .8)], pan, .40, 7)
    # A clear sleeve slides over all four.
    s.rub(1.66, .20, 1800, 5200, (-.6, .6), .050, .9)
    s.strike(1.86, plate(1180, .20, .55), .5, .30, 8)
    return s.finish(.5, .16, 4400, GORGE[:2])


def bridge():
    s = Take('W23', 'bridge', 2.52)
    # The banks take turns. Each lets out one more section, longer and lower.
    for i in range(6):
        at, side = .02+.19*i, (-1, 1)[i % 2]
        pan, hz = side*(.95-.15*i), 1244*.89**i
        s.rub(at, .10, 1500, 4600, pan, .040, .9)
        s.strike(at+.09, [(hz, .42, 1), (hz*2.32, .16, .5), (hz*4.25, .07, .25)], pan, .30, 7)
        s.strike(at+.092, [(hz*.31, .05, 1), (hz*.52, .035, .6)], pan, .22, 3)
    # The two ends touch. A pin falls through both.
    s.strike(1.27, [(118, .14, 1), (203, .10, .8), (377, .06, .5)], 0, .55, 2)
    s.slip(1.35, .15, (120, 210), bar(1260, .04, .6), .05, .08, .1)
    s.strike(1.52, bar(932, .55, .55), .0, .42, 6)
    s.strike(1.523, [(233, .08, 1), (410, .05, .6)], .0, .40, 3)
    return s.finish(.8, .22, 3000, GORGE)


def return_current():
    s = Take('W23', 'return-current', 2.16)
    # The current turns round and comes home, from the far bank to this one.
    seconds = 1.30
    s.add(.0, s.sweep(seconds, (300, 520, 860, 640), 210)*hump(seconds, 1.3), (.95, -.55), .15)
    s.rub(.1, 1.15, 1100, 3300, (.9, -.5), .030, 1.3, 22)
    for i in range(13):
        u = i/12
        s.bubble(.18+.98*u, 420+520*u+60*s.random.standard_normal(), .06, .9-1.4*u, .13+.09*u, .35)
    # A float knocks at the caller's step. Three small rings, all the same note.
    for i, g in enumerate((1., .55, .28)):
        s.strike(1.30+.17*i, [(1046, .30, 1), (2880, .08, .3), (392, .06, .5)], -.55, .46*g, 5)
    return s.finish(.6, .2, 3800, GORGE[:2])


CUES = {
    'air': Cue('Above the amber river', 'A deep river rolls under the gap. Crystal beams strain and ring softly.', None, air),
    'answer-dns': Cue('Answer', 'Four glass molds fill, each a little higher. A clear sleeve slides over the row.',
                      {'key': 'readings', 'from': '0', 'to': '1'}, answer_dns),
    'bridge': Cue('Bridge', 'Crystal sections slide out from each bank by turns. A pin drops where they meet.',
                  {'key': 'joined', 'to': 'true'}, bridge),
    'return-current': Cue('Return current', 'A current curls back across the river. A small float knocks at the near step.',
                          {'key': 'joined', 'to': 'true'}, return_current),
}
