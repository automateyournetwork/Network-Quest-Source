# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The remaining fittings around the lift, at their original local sockets."""
from math import sin, cos, pi, tau

from detail import box, cyl, ring, rod, sphere

FRONT = (pi / 2, 0, 0)


def satchel(p):
    box(p, 'Fold piping', (0, -.211, .452), (.67, .021, .147), 'leather', .01)
    box(p, 'Front pocket', (0, -.176, .215), (.325, .107, .235), 'umber', .03)
    box(p, 'Pocket tongue', (0, -.238, .27), (.327, .044, .088), 'leather', .018)
    box(p, 'Latch', (0, -.266, .242), (.082, .022, .095), 'gold', .006)
    cyl(p, 'Lock', (0, -.285, .242), .021, .021, 'iron', FRONT, 8)
    for i in range(9):
        box(p, 'Saddle stitch', ((i - 4) * .034, -.231, .154), (.020, .008, .009), 'cream')
    for s in (-1, 1):
        box(p, 'Book board', (.074, .036 + s * .101, .585), (.31, .018, .237), 'enamel', .006)
        box(p, 'Swivel', (s * .326, .008, .393), (.035, .103, .171), 'copper', .013)
        cyl(p, 'Pin', (s * .35, .008, .394), .034, .03, 'gold', (0, pi / 2, 0), 8)
        box(p, 'Reinforced bottom', (s * .246, -.083, .095), (.15, .137, .1), 'copper', .018)
        box(p, 'Buckle pin', (s * .22, -.253, .316), (.013, .016, .086), 'gold')
        rod(p, 'Handle collar', (s * .198, 0, .527), (s * .194, 0, .578), .038, 'brass', 8)
    cyl(p, 'Notebook spine', (-.081, .036, .585), .025, .237, 'brass', sides=8)


def rail(p):
    rod(p, 'Return rail', (0, -.85, .52), (0, .85, .52), .041, 'iron')
    rod(p, 'Braided grip', (0, -.55, 1.1), (0, .55, 1.1), .089, 'enamel')
    for y in (-.85, .85):
        for h, r, finish in ((.16, .107, 'iron'), (.23, .088, 'brass'), (.52, .092, 'copper'), (.99, .085, 'brass')):
            cyl(p, 'Rail clamp', (0, y, h), r, .07, finish)
        cyl(p, 'Insulator', (0, y, 1.1), .114, .16, 'enamel', FRONT, 12, .014)
        cyl(p, 'Plug', (0, y * 1.17, 1.1), .096, .045, 'gold', FRONT, 12, .007)
    for y in (-.46, -.32, -.18, .18, .32, .46):
        cyl(p, 'Grip rib', (0, y, 1.1), .094, .025, 'patina', FRONT)


def gate(p):
    for z, r, h, mat in ((.077, .273, .126, 'iron'), (.16, .238, .05, 'brass'),
                         (.29, .181, .104, 'copper'), (.75, .181, .07, 'brass'),
                         (.85, .238, .146, 'iron'), (.948, .259, .057, 'gold'),
                         (1.117, .154, .075, 'enamel'), (1.17, .126, .037, 'brass')):
        cyl(p, 'Turnstile flange', (0, 0, z), r, h, mat, sides=16, bevel=.008)
    cyl(p, 'Lock nut', (0, 0, 1.21), .084, .057, 'copper', sides=6)
    for a in range(8):
        t = a * tau / 8
        cyl(p, 'Spindle flute', (.14 * cos(t), .14 * sin(t), .486), .017, .516, 'iron', sides=6)
        cyl(p, 'Collar stud', (.239 * cos(t), .239 * sin(t), .844), .025, .049, 'copper', sides=6)
    for a in range(3):
        def handle(r):
            return r * cos(tau * a / 3), r * sin(tau * a / 3), 1
        for start, end, r, mat in ((.148, .221, .054, 'brass'), (.25, .48, .049, 'umber'), (.48, .53, .055, 'gold')):
            rod(p, 'Handle', handle(start), handle(end), r, mat, 8)


def capsule(p):
    for z, r, h, mat in ((.308, .175, .072, 'iron'), (.362, .217, .064, 'enamel'),
                         (.66, .205, .066, 'copper'), (.716, .188, .035, 'enamel'),
                         (.762, .134, .05, 'brass')):
        cyl(p, 'Dispatch collar', (0, 0, z), r, h, mat, sides=16, bevel=.005)
    for a in range(3):
        t = a * tau / 3
        x, y = cos(t), sin(t)
        cyl(p, 'Cradle shoe', (.29 * x, .29 * y, .051), .067, .08, 'iron', sides=8, top=.049)
        cyl(p, 'Cradle stud', (.29 * x, .29 * y, .099), .04, .022, 'brass', sides=8)
        rod(p, 'Cradle brace', (.18 * x, .18 * y, .158), (.17 * x, .17 * y, .358), .022, 'enamel', 8)
    for a in (0, pi, pi / 4, 5 * pi / 4, -pi / 4, 3 * pi / 4):
        cyl(p, 'Capsule strake', (.211 * cos(a), .211 * sin(a), .525), .018, .247, 'brass', sides=6)
    cyl(p, 'Seal rim', (0, -.246, .54), .088, .028, 'brass', FRONT, 12)
    cyl(p, 'Sealing wax', (0, -.264, .54), .065, .034, 'scarf', FRONT, 10)
    box(p, 'Letter fold', (0, -.284, .54), (.056, .013, .056), 'cream', rot=(0, pi / 4, 0))


def reader(p):
    for z, r, h, mat in ((.106, .462, .072, 'iron'), (.164, .437, .037, 'brass'),
                         (.24, .352, .07, 'enamel'), (.62, .34, .066, 'enamel'),
                         (.7, .407, .063, 'copper'), (.758, .426, .061, 'iron')):
        cyl(p, 'Lectern molding', (0, 0, z), r, h, mat, sides=20, bevel=.009)
    for i in range(12):
        x, y = cos(i * tau / 12), sin(i * tau / 12)
        rod(p, 'Column flute', (.33 * x, .33 * y, .218), (.293 * x, .293 * y, .65), .022, 'brass', 6)
        cyl(p, 'Stud', (.4 * x, .4 * y, .779), .022, .041, 'brass', sides=6)
    box(p, 'Visor', (0, -.142, 1.026), (.576, .066, .256), 'enamel', .025)
    box(p, 'Bonnet', (0, 0, 1.188), (.608, .39, .078), 'iron', .028)
    box(p, 'Brim', (0, -.022, 1.169), (.64, .42, .033), 'gold', .011)
    sphere(p, 'Dome', (0, .007, 1.21), (.225, .141, .106), 'enamel')
    cyl(p, 'Winding shaft', (0, .007, 1.357), .026, .122, 'brass', sides=8)
    for sign in (-1, 1):
        ring(p, 'Winding key', (sign * .066, .007, 1.412), .065, .019, 'gold', FRONT, 12, 4)
        ring(p, 'Reader rim', (sign * .15, -.193, 1.03), .084, .019, 'brass', FRONT, 16, 5)
        cyl(p, 'Side hinge', (sign * .301, .009, 1.018), .087, .075, 'copper', (0, pi / 2, 0))
        cyl(p, 'Pivot', (sign * .348, .009, 1.018), .051, .027, 'gold', (0, pi / 2, 0), 6)


def build(mount):
    satchel(mount('PR005_Apprentice_satchel'))
    rail(mount('PR007_Insulated_handrail'))
    gate(mount('PR008_Entry_turnstile'))
    capsule(mount('PR009_Message_capsule'))
    reader(mount('PR010_Welcome_automaton_pedestal'))
