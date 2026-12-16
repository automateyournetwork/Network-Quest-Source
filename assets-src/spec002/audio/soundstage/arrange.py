# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Iron City. Scores for moving air, moving paper and the people who move both."""
from math import pi, sin

# Modes of rods, kiln bricks, cases and suspended plates.
MODES = {
    'iron': [1, 1.437, 2.54, 4.17, 6.36, 7.61],
    'oak': [1, 1.86, 3.772, 5.14, 7.52],
    'brass': [1, 2.012, 2.75, 4.16, 5.347, 8.93],
    'bell': [1, 1.206, 1.503, 2.01, 2.993, 4.17, 5.91],
    'glass': [1, 2.713, 5.26, 8.58, 12.77],
    'string': [1, 2.001, 3.016, 4.047, 5.13],
    'felt': [1, 1.53, 2.5, 3.92],
    'pipe': [1, 2.996, 5.023, 7.154],
    'drop': [1, 1.986, 3.11],
}


class Arrangement:
    def __init__(self, ident, length, text, room, loop=False):
        self.score = dict(id=ident, frames=round(length*48000), loop=loop,
                          caption=text, chamber=room, layers={'body': [], 'detail': []})

    def event(self, layer, **event):
        self.score['layers'][layer].append(event)

    def hit(self, start, length, amp, pan, pitch, material='oak', bend=.036, attack=.002,
            tremolo=0, rise=0, layer='body'):
        self.event(layer, method='modes', start=start, duration=length, level=amp, pan=pan,
                   hz=pitch, ratios=MODES[material], bend=bend, attack=attack, tremolo=tremolo, rise=rise)

    def brush(self, start, length, amp, pan, hz, width, beats=0, to=None, layer='detail'):
        self.event(layer, method='brush', start=start, duration=length, level=amp,
                   pan=pan, hz=hz, width=width, beats=beats, endPan=pan if to is None else to)

    def air(self, amp, hz, width, swells, pan):
        self.event('body', method='air', level=amp, hz=hz, width=width, cycles=swells, pan=pan)

    def hum(self, amp, hz, tremolo, pan):
        self.event('body', method='hum', level=amp, hz=hz, cycles=tremolo, pan=pan)

    def small(self, *args, **opts):
        self.hit(*args, layer='detail', **opts)

    def finish(self):
        return self.score


# Lengths in whole MP3 blocks, chosen out of phase with each station's music.
BEDS = {
    'customs-queue': (24.576, 'A gate exhales behind the murmuring queue.', 223, 112, 710, 335, 4),
    'stacks': (27.648, 'Stack draught, then a trip hammer far below.', 156, 78, 455, 173, 5),
    'bell-ropes': (26.112, 'Ropes chafe high in the gallery. A bell stirs.', 350, 142, 985, 322, 3),
    'tide': (30.72, 'Water laps at the steps. A cable creaks.', 287, 187, 1242, 529, 6),
    'steam': (23.04, 'Vats hiss. A wet bolt of cloth slaps the rim.', 488, 319, 2040, 987, 4),
    'truss': (29.184, 'The wind sings in steel. Sleepers rattle in pairs.', 190, 67, 653, 317, 5),
    'court-dome': (24.576, 'Pages turn under the echoing dome.', 205, 55, 1477, 658, 3),
    'weathervanes': (27.648, 'Swifts circle the squeaking weather vanes.', 426, 210, 1767, 695, 5),
    'moorings': (26.112, 'An engine idles against the pull of the moorings.', 153, 88, 690, 217, 7),
    'reflections': (29.184, 'Footsteps fade into the hush of the gallery.', 271, 129, 539, 321, 2),
    'mail-slots': (23.04, 'A draught whistles past the swinging mailbags.', 331, 102, 929, 185, 5),
}


def place(ident, room):
    length, caption, low, lo_width, high, hi_width, swells = BEDS[ident]
    a = Arrangement(ident, length, caption, room, True)
    h, b = a.small, a.brush
    for p in [-.73, .73]:
        a.air(.02, low, lo_width, swells, p)
        a.air(.007, high, hi_width, swells+1, -p)
    if ident == 'customs-queue':
        # Filtered room-tone formants only. There is no recorded crowd or speech.
        a.hum(.008, 146.83, 8, .11)
        for i in range(11):
            t = (i*2.797) % length
            for j, f in enumerate([423, 713, 1028]):
                b(t+j*.21, 1.85, .011-j*.002, .5*sin(i), f+18*i, 92, 4+i%3)
        for t in [1.2, 10.04, 17.6]:
            b(t, 2.65, .024, .59, 180, 110, 1.5, -.57)
            b(t+.62, 1.93, .013, .12, 860, 550)
            h(t+2.21, .7, .061, -.48, 111, 'iron', .07, .015)
    elif ident == 'stacks':
        a.hum(.019, 92.5, 26, -.21)
        a.hum(.012, 184.99, 24, -.06)
        for i, t in enumerate([.58, 1.7, 2.81, 6.5, 8, 14, 15.12, 16.23, 20.8, 24.3]):
            h(t, 1.14, .09, -.44, 108+3*i%5, 'iron', .27, .017)
            h(t+.03, 1.64, .033, .42, 451, 'brass', .012, .041)
            b(t-.24, .48, .012, -.61, 392, 271)
        b(9.1, 4.8, .022, .72, 1412, 760, 2, .13)
    elif ident == 'bell-ropes':
        for i, t in enumerate([.9, 3.14, 6, 8.6, 11.3, 14.5, 17.3, 20.46, 22.82]):
            p = (-1)**i*.64
            b(t, 1.5, .021, p, 810, 375, 6, p-.28)
            h(t+.3, .96, .033, p, 227, 'string', -.11, .15, 15)
            if i in (0, 3, 5, 8):
                h(t+.86, 3.4, .034, -p, [440, 660, 330][i%3], 'bell', 0, .107)
    elif ident == 'tide':
        for i, t in enumerate([.08, 4.4, 9.7, 14.8, 20.08, 26]):
            b(t, 4.13, .028, -.78, 594, 330, 1, .62)
            b(t+1.6, 2.6, .013, .49, 2155, 910, 4, -.42)
            for j in range(12):
                h(t+1.36+j*.14, .21, .031, sin(j)*.68, 430+641*abs(sin(j*i+1)),
                  'drop', -.39, .009, rise=.26)
        for t in [2.6, 13, 21.9]:
            h(t, 1.63, .052, .65, 322, 'string', -.24, .38, 19, .14)
    elif ident == 'steam':
        a.air(.011, 3750, 1230, 5, -.18)
        for t in [.15, 6.8, 12.5, 19.74]:
            b(t, 1.39, .03, .63, 868, 456, 1, -.61)
            h(t+.86, .58, .062, -.5, 137, 'felt', .43, .017)
            b(t+.78, .29, .047, -.45, 493, 280)
            b(t+1.2, 2.3, .012, -.49, 2890, 1130, 5)
    elif ident == 'truss':
        a.hum(.013, 220, 4, -.28)
        a.hum(.007, 331, 7, .48)
        for t in [.29, 9.15, 17.06, 24.7]:
            b(t, 4.76, .029, -.89, 337, 89, 1.5, .82)
            for j in range(10):
                h(t+1.51+j*.2, .56, .07-.009*(j%2), -.57+j*.12, 119+18*(j%2), 'oak', .15, .013)
    elif ident == 'court-dome':
        a.hum(.018, 146.84, 3, .02)
        for i, t in enumerate([.7, 2.65, 5.7, 9, 13.11, 15.47, 18.5, 21.16]):
            p = sin(i+1)*.72
            b(t, .93, .021, p, 1730, 792, 4, p-.16)
            b(t+.31, .68, .028, p, 724, 252, 1.5)
            h(t+.74, .42, .041, p, 161, 'oak', .026, .011)
            if i%3 == 1:
                h(t+.79, 3.92, .027, -p, 293.67, 'pipe', 0, .18)
    elif ident == 'weathervanes':
        for i, t in enumerate([.41, 8.03, 13.92, 22.59]):
            b(t, 4.5, .035, -.96, 322, 242, 1.6, .78)
            h(t+1, 1.51, .034, .58, 518, 'iron', .04, .13, 26, -.24)
            for j in range(7):
                b(t+.24*j, .32, .019, -.84+.17*j, 1030, 753, 2)
            for j in range(3):
                h(t+2.3+j*.185, .31, .024, -.38+j*.29, 1875+142*j, 'drop', -.27, .063, rise=.32)
    elif ident == 'moorings':
        for f, level in [(73.42, .028), (110, .021), (146.83, .024), (219.9, .013)]:
            a.hum(level, f, 163, -.25)
        for i, t in enumerate([.06, 4.16, 8.82, 12.5, 17.32, 20.86, 24.5]):
            b(t, 2.7, .022, .66, 420, 220, 2)
            h(t+.32, 2.14, .058, .77, 146+i%3*31, 'oak', -.12, .4, 22, .25)
            h(t+1.16, .88, .023, .77, 584, 'iron', .06, .07)
    elif ident == 'reflections':
        for t in [1.23, 12.82, 23.06]:
            for i in range(8):
                p = -.71+i*.186
                z = t+.539*i+.05*(i%2)
                h(z, .83, .062, p, 136+(i%2)*19, 'felt', .15, .021)
                b(z+.045, .32, .022, p, 526, 211)
                h(z+.2, 1.8, .023, -p, 221, 'pipe', 0, .05)
        b(8.71, 2.48, .014, -.71, 1442, 682, 5)
        b(19.26, 2.93, .019, .61, 770, 365, 7)
    elif ident == 'mail-slots':
        a.hum(.008, 439.6, 5, -.52)
        for i,t in enumerate([.19, 5.52, 12.7, 18.41]):
            b(t, 4.08, .02, -.42, 654, 61, 1.2, .75)
            for j in range(3):
                z = t+.72+.69*j
                b(z, .83, .023-j*.003, .62, 389, 197, 4, -.36)
                h(z+.41, .82, .055-j*.01, -.45, 171, 'felt', .14, .04)
                h(z+.52, .56, .017, -.59, 855, 'iron', .014, .015)
    else:
        raise KeyError(ident)
    return a.finish()


def gesture(ident, room):
    # Layer 1 carries the object, layer 2 the contact or surface moving under it.
    def setup(length, text):
        nonlocal a
        a = Arrangement(ident, length, text, room)
        return a.hit, a.brush, a.small

    a = None
    if ident == 'seal-thump':
        h, b, s = setup(.82, 'A stamp lands flat. Its handle springs back.')
        b(.013, .149, .048, -.23, 860, 617)
        h(.104, .46, .63, -.09, 118, 'oak', .43)
        s(.102, .19, .21, .04, 628, 'brass')
        h(.31, .24, .17, .18, 241, 'oak', .1)
    elif ident == 'strip-rolls-out':
        h, b, s = setup(1.04, 'Paper rattles through a pair of rollers.')
        b(.015, .722, .098, -.45, 1562, 846, 11, .36)
        b(.19, .57, .052, .2, 3660, 960, 6)
        for j in range(11):
            h(.04+j*.056, .17, .136, -.31+j*.053, 272+(j%2)*63, 'iron', .063)
        h(.69, .21, .279, .27, 146, 'felt', .2)
    elif ident == 'latch-seats':
        h, b, s = setup(.61, 'A lead slides in with a spring click.')
        b(.015, .19, .09, -.39, 807, 370, 2, .07)
        h(.173, .28, .36, .08, 290, 'iron', .23)
        s(.204, .19, .24, .12, 1262, 'brass', -.03)
        h(.233, .12, .18, .11, 542, 'oak')
    elif ident == 'forme-drops':
        h, b, s = setup(1.34, 'The press comes down with a deep iron clang.')
        h(.017, .58, .17, -.4, 149, 'iron', -.13, .09, 13, .28)
        b(.085, .31, .122, -.24, 421, 276, 3, .14)
        h(.285, .74, .72, .03, 94, 'iron', .42)
        s(.289, .84, .219, .38, 465, 'brass', .01)
        h(.403, .43, .32, -.41, 138, 'iron')
    elif ident == 'tailor-snip':
        h, b, s = setup(.73, 'Two quick cuts through the padding.')
        for t,p in [(.04,-.23),(.282,.18)]:
            b(t, .163, .107, p, 4170, 1870, 2)
            h(t+.106, .18, .21, p, 694, 'iron', .12)
            s(t+.115, .14, .151, p, 1690, 'string', .05)
    elif ident == 'basket-clatter':
        h, b, s = setup(1.17, 'An envelope rattles down the wire basket.')
        b(.015, .49, .113, -.28, 1029, 858, 4, .41)
        for i, t in enumerate([.15, .364, .523, .61, .663]):
            h(t,.36,.36*.77**i, .41-.12*i, [341,228,504,287,374][i], 'iron', -.076)
            s(t+.007,.21,.136*.78**i,-.13,1149,'brass')
    elif ident == 'ingress-peal':
        h, b, s = setup(1.69, 'A bright handbell rings at the counter.')
        h(.021,1.39,.35,-.19,587.33,'bell',.001,.004)
        h(.028,1.37,.19,.24,589.11,'bell',0,.005)
        s(.014,.19,.218,-.25,176,'oak')
        s(.224,.96,.073,.39,880,'glass',0)
    elif ident == 'drawer-shift':
        h, b, s = setup(.99, 'A brass drawer rolls across and bumps its stop.')
        b(.025,.53,.102,-.55,358,162,8,.49)
        for j in range(6):
            h(.061+.081*j,.15,.117,-.43+.16*j,214,'oak',-.14)
        h(.528,.29,.43,.41,171,'oak',.119)
        s(.563,.28,.13,.52,762,'brass')
    elif ident == 'clock-detent':
        h, b, s = setup(.81, 'Three brass ticks wind down to a clunk.')
        for i,t in enumerate([.021,.107,.234,.399]):
            h(t,.154,.21+i*.035,(-1)**i*.17,[812,744,688,209][i],'oak')
            s(t+.025,.219,.111,-.16,[1070,431,990,532][i],'iron')
    elif ident == 'buoy-strike':
        h, b, s = setup(1.67, 'A low bell rolls out across the water.')
        h(.03,1.47,.31,.38,293.67,'bell',0,.008,2)
        h(.114,1.18,.13,-.55,440,'pipe',-.035,.088)
        s(.021,.41,.22,.35,154,'oak',.138)
        b(.104,.9,.019,.16,1361,816,1,-.74)
    elif ident == 'wax-impression':
        h, b, s = setup(.83, 'Soft wax takes a stamp. The seal lifts with a pop.')
        b(.016,.218,.078,-.09,489,303,2)
        h(.086,.47,.48,.07,162,'felt',.29,.009)
        h(.377,.22,.22,-.04,432,'drop',-.57,.006,rise=.21)
        s(.391,.183,.076,-.16,934,'glass')
    elif ident == 'glass-runs-dry':
        h, b, s = setup(1.27, 'The last grains patter against the glass.')
        b(.014,.62,.057,.13,2442,1044,7)
        for i in range(13):
            t = .021+.0057*i*i
            h(t,.19,.073+i*.006, .17*sin(i),1220+377*sin(i),'glass',.006)
            s(t+.009,.134,.04,-.11,536,'oak')
    elif ident == 'socket-clack':
        h, b, s = setup(.68, 'The spare socket clacks twice.')
        h(.026,.21,.24,-.42,481,'oak',.11)
        b(.11,.157,.063,-.41,1289,664,3,.42)
        h(.218,.29,.39,.32,264,'brass',.085)
        s(.238,.131,.141,.33,1592,'iron')
    elif ident == 'dye-splash':
        h, b, s = setup(1.04, 'A splash in the vat trails off in little drops.')
        b(.017,.381,.148,.01,594,431,1,-.26)
        b(.093,.493,.061,.09,2333,1432,3,.57)
        for i in range(19):
            h(.074+.002*i*i,.146,.15-.003*i,sin(i)*.6,310+741*abs(sin(i)),'drop',-.51,.006,rise=.4)
    elif ident == 'phone-hook':
        h, b, s = setup(.851, 'A telephone cradle lifts with a short jingle.')
        h(.02,.24,.298,-.18,306,'oak')
        s(.061,.28,.16,.12,702,'iron',-.1)
        h(.167,.54,.134,.16,947,'bell',0)
        s(.204,.39,.102,.06,1302,'bell',0)
    elif ident == 'die-punch':
        h, b, s = setup(.745, 'A die strikes the foil and snaps back.')
        h(.063,.44,.44,-.09,222,'iron',.21)
        s(.071,.39,.17,.2,927,'glass')
        b(.044,.068,.126,.19,2842,1180)
        h(.213,.28,.15,-.15,382,'brass')
    elif ident == 'foil-peel':
        h, b, s = setup(.977, 'Thin foil peels away with a crinkle.')
        b(.022,.678,.071,.38,3362,1491,16,-.26)
        b(.082,.41,.064,.28,1677,890,9,-.14)
        for i in range(19):
            h(.079+i*.031,.11,.067,.31-i*.027,461+i*40,'iron',.23)
    elif ident == 'gate-knock':
        h, b, s = setup(1.02, 'A wooden stop knocks against a closed gate.')
        for t,g in [(.031,.49),(.328,.26)]:
            h(t,.54,g,-.28,106,'oak',.23)
            s(t+.019,.32,g*.38,.28,327,'iron',.21)
            b(t,.127,.048,.04,890,416)
    elif ident == 'scale-tilt':
        h, b, s = setup(1.27, 'The pans swing. One touches the table.')
        h(.019,.849,.192,-.21,272,'string',-.2,.091,8,.24)
        b(.119,.581,.041,-.35,960,300,2,.49)
        h(.608,.44,.282,.35,222,'brass')
        s(.622,.47,.137,.46,778,'glass',.008)
    elif ident == 'scroll-unfurls':
        h, b, s = setup(1.03, 'A rolled report flutters open.')
        b(.02,.48,.078,-.47,1085,731,5,.18)
        b(.123,.52,.061,-.11,2386,1293,4,.5)
        for i in range(4):
            h(.07+.154*i,.285,.16+.026*i,.19*i-.17,212-21*i,'oak',.21)
    elif ident == 'sleeve-turn':
        h, b, s = setup(.955, 'A threaded sleeve turns to a firm click.')
        for j in range(8):
            h(.021+j*.054,.116,.088+j*.01,.23*sin(j),478,'brass',.138)
        b(.017,.414,.068,-.12,1272,716,7,.17)
        h(.485,.322,.351,-.09,213,'iron',.16)
        s(.491,.191,.119,.14,1242,'oak')
    elif ident == 'perch-flap':
        h, b, s = setup(1.03, 'Wings stir the pages of the perch register.')
        for j in range(4):
            p = (-1)**j*.4
            b(.014+j*.179,.24,.134-j*.015,p,490,262,1,-p)
            b(.051+j*.179,.21,.06-j*.008,p,2372,842)
            h(.095+j*.179,.198,.14-j*.014,p,152,'felt',.31,.021)
    elif ident == 'vane-spin':
        h, b, s = setup(1.22, 'A vane whirs, speeding up and slowing down.')
        b(.014,.968,.041,-.64,618,301,9,.55)
        for j in range(11):
            t = .066+j*.072+.051*sin(j*.62)
            h(t,.195,.147,.48*sin(j),413+118*sin(j*.31),'iron',.051)
            s(t+.022,.159,.074,-.19,824,'brass')
    elif ident == 'patch-click':
        h, b, s = setup(.684, 'A patch key rocks into place.')
        b(.028,.174,.047,-.11,1712,589,2)
        h(.083,.247,.29,-.19,510,'oak',.117)
        s(.094,.225,.087,-.09,1379,'glass')
        h(.198,.23,.194,.2,328,'oak',.156)
    elif ident == 'chain-ratchet':
        h, b, s = setup(1.21, 'The gangway ratchet catches a falling chain.')
        for i,t in enumerate([.018,.17,.275,.361,.43,.494,.55]):
            h(t,.36,.184+i*.012,-.45+.09*i,253+103*(i%2),'iron',.066)
            s(t+.016,.234,.088,.13,972,'brass')
        h(.689,.391,.49,.24,104,'oak',.21)
    elif ident == 'capstan-hum':
        h, b, s = setup(1.44, 'A capstan hums under load and winds down.')
        h(.021,1.26,.58,.06,117,'string',-.64,.34,13,.17)
        h(.083,1.06,.24,-.21,234,'pipe',-.49,.39,14,.08)
        b(.021,1.144,.059,-.36,436,241,11,.22)
        s(.976,.31,.14,.16,198,'iron')
    elif ident == 'glass-case-lid':
        h, b, s = setup(1.233, 'A catch releases. Glass rings in the lid.')
        h(.029,.26,.24,-.32,322,'iron')
        b(.126,.469,.037,-.19,864,211,9,.28)
        h(.45,.61,.21,.34,694,'glass',.003)
        s(.486,.53,.099,-.32,1389,'glass',.001)
    elif ident == 'docket-slide':
        h, b, s = setup(1.092, 'A docket slides across polished wood.')
        b(.011,.609,.094,.48,930,587,2,-.47)
        b(.244,.431,.043,.08,2377,1186,4,-.31)
        h(.03,.32,.201,.42,179,'felt')
        h(.552,.363,.29,-.47,124,'oak',.173)
        s(.578,.141,.113,-.42,793,'iron')
    elif ident == 'parcel-twine':
        h, b, s = setup(.951, 'String rubs against paper, then twangs loose.')
        b(.017,.392,.071,-.24,1593,875,5,.27)
        h(.242,.537,.226,.2,367,'string',.41,.008,rise=-.13)
        s(.271,.31,.117,-.11,733,'oak',.06)
        b(.41,.313,.063,.18,495,280,2)
    elif ident == 'retest-hammer':
        h, b, s = setup(1.203, 'A testing hammer taps two contacts.')
        for t,p,f in [(.024,-.43,382),(.377,.43,526)]:
            h(t,.63,.31,p,f,'iron',.013)
            s(t+.014,.33,.203,-p,181,'oak',.193)
    elif ident == 'verdict-file-shuts':
        h, b, s = setup(1.378, 'The ledger shuts. A heavy clasp falls.')
        b(.016,.558,.101,-.34,911,526,4,.16)
        h(.417,.711,.63,.01,106,'oak',.21)
        s(.439,.442,.17,.3,352,'felt',.14)
        h(.794,.346,.309,-.24,321,'brass')
        s(.826,.31,.098,-.14,921,'iron')
    elif ident == 'letter-falls':
        h, b, s = setup(.933, 'A letter flutters down into a wooden slot.')
        b(.017,.487,.064,-.19,2336,1412,5,.23)
        b(.182,.361,.072,.26,886,410,3,-.21)
        h(.413,.32,.32,.21,201,'oak',.109)
        h(.511,.21,.151,.16,166,'felt')
    elif ident == 'quill-scratch':
        h, b, s = setup(1.12, 'A quill makes three strokes and a dot.')
        for i,(t,d) in enumerate([(.017,.18),(.22,.12),(.41,.29),(.817,.05)]):
            p = -.31+i*.167
            b(t,d,.096,p,2811-i*237,1061,6,p+.153)
            h(t,.178,.091,p,619+i*38,'string',.17,.012)
            h(t+d*.41,.12,.092,p,187,'oak')
    elif ident == 'turnboard-creak':
        h, b, s = setup(1.376, 'A hinged sign creaks and settles.')
        h(.019,1.12,.37,-.19,218,'oak',-.37,.241,23,.63)
        b(.057,.871,.063,-.47,636,318,12,.44)
        h(.826,.403,.39,.35,128,'oak',.21)
        s(.89,.31,.139,.39,319,'iron')
    else:
        raise KeyError(ident)
    return a.finish()
