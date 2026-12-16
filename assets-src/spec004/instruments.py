# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Machined fittings for five existing Arrival Lift props, in socket coordinates.

The source indicators are visible through open bezels. These fittings contain no
light source, display, status change or separate interaction.
"""
from math import cos, pi, sin, tau
from detail import box, cable, cyl, mesh, ring, rod, sphere


FRONT = (pi / 2, 0, 0)
SIDE = (0, pi / 2, 0)


def turned(p, name, loc, profile, finish, rot=FRONT, sides=20, arc=None):
    """Sweep a closed (radius, axial distance) section, leaving a real bore."""
    start, end = arc or (0, tau)
    steps = sides + 1 if arc else sides
    points = []
    faces = []
    n = len(profile)
    for i in range(steps):
        a = start + (end - start) * i / sides
        points.extend((r * cos(a), r * sin(a), z) for r, z in profile)
    for i in range(sides):
        for j in range(n):
            k = (j + 1) % n
            near, far = i * n, (i + 1) % steps * n
            faces.append((near + j, far + j, far + k, near + k))
    if arc:
        faces.extend((tuple(range(n)), tuple(reversed(range(n * sides, n * steps)))))
    return mesh(p, name, points, faces, finish, loc, rot)


def column(p, link):
    """Socket castings wrap the square power post and round signal post."""
    z, foot, finish = (.22, .4, 'steel') if link else (.2, .36, 'enamel')
    # The power casting seats over the existing rounded corner of the cage base.
    rim = .439 if link else .433
    cyl(p, 'Foundation flange', (0, 0, .05), rim, .085, 'iron', sides=20, bevel=.015)
    cyl(p, 'Foot trim', (0, 0, .108), rim - .006, .032, 'brass', sides=20)
    cyl(p, 'Foot shoulder', (0, 0, .15), rim - .008, .067, 'iron', sides=20, top=foot + .005)
    cyl(p, 'Cast foot', (0, 0, z), foot + .013, .06, finish, sides=20, bevel=.013)
    cyl(p, 'Socket bell', (0, 0, z + .104), .25, .17, 'iron', top=.147, sides=16)
    for i in range(8):
        # The cage's right shoe shares the back of the power footing.
        if not link and i in (0, 1):
            continue
        a = (i + .5) * tau / 8
        x, y = (foot - .06) * cos(a), (foot - .06) * sin(a)
        cyl(p, 'Hold down', (x, y, z + .044), .033, .034, 'brass', sides=6)
        if i % 2:
            box(p, 'Socket gusset', (.188 * cos(a), .188 * sin(a), z + .118),
                (.146, .048, .061), finish, .01, (0, .82, a))
    for h, r, depth, mat in (
        (z + .192, .178, .062, 'brass'), (.49, .15, .05, finish),
        (.8, .16, .105, finish), (.86, .184, .048, 'brass'),
    ):
        cyl(p, 'Column band', (0, 0, h), r, depth, mat, sides=16, bevel=.008)
    cyl(p, 'Flared neck', (0, 0, .943), .147, .15, 'iron', top=.27, sides=16)
    for side in (-1, 1):
        rod(p, 'Head stay', (side * .108, 0, .78), (side * .32, 0, 1.05), .035, 'brass', 8)


def power(p):
    column(p, False)
    # A domed cap with a rolled brim and a small ventilation crown.
    box(p, 'Panel apron', (0, -.021, .979), (.765, .388, .087), 'iron', .027)
    box(p, 'Drip shade', (0, -.034, 1.65), (.865, .445, .093), 'enamel', .033)
    box(p, 'Shade welt', (0, -.032, 1.677), (.88, .454, .037), 'brass', .014)
    sphere(p, 'Pressed cap', (0, -.019, 1.665), (.386, .199, .175), 'enamel', sides=20)
    for h, r, d, mat in ((1.818, .12, .05, 'brass'), (1.851, .083, .044, 'iron'),
                         (1.881, .105, .03, 'brass')):
        cyl(p, 'Breather', (0, -.019, h), r, d, mat, sides=12, bevel=.007)
    for side in (-1, 1):
        rib = [(side * .19, -.019 - .174 * cos(a), 1.665 + .152 * sin(a))
               for a in (.15, .8, pi / 2, pi - .8, pi - .15)]
        cable(p, 'Cap rib', rib, .012, 'brass', steps=3)
        x = side * .355
        box(p, 'Panel stile', (x, -.136, 1.316), (.072, .118, .635), 'brass', .017)
        for h in (1.062, 1.56):
            box(p, 'Hinge strap', (x, -.071, h), (.1, .297, .088), 'iron', .015)
            cyl(p, 'Hinge pin', (x, -.224, h), .03, .028, 'brass', FRONT, 6)
        for i in range(4):
            box(p, 'Side louvre', (side * .382, .015, 1.196 + i * .074),
                (.052, .188, .041), 'iron', .009)
    turned(p, 'Power lens seat', (0, -.2, 1.42),
           [(.163, 0), (.202, 0), (.214, .024), (.214, .066), (.201, .077), (.173, .077)], 'enamel')
    turned(p, 'Power retaining ring', (0, -.256, 1.42),
           [(.158, 0), (.21, 0), (.207, .023), (.192, .04), (.16, .04), (.15, .022)], 'brass')
    for i in range(8):
        a = (i + .5) * tau / 8
        box(p, 'Bezel tab', (.19 * cos(a), -.289, 1.42 + .19 * sin(a)),
            (.048, .043, .042), 'iron', .006, (0, -a, 0))
    ring(p, 'Call button collar', (0, -.237, 1.15), .082, .016, 'brass', FRONT, 16, 5)
    cyl(p, 'Supply conduit gland', (.45, .3, .043), .092, .085, 'iron', sides=8, bevel=.012)
    cyl(p, 'Supply locknut', (.45, .3, .088), .067, .03, 'brass', sides=6)
    # Flexible external loom terminates at a socket on the post.
    cable(p, 'Panel loom', [(-.278, -.111, .971), (-.29, -.116, .76), (-.253, -.092, .552),
                            (-.121, -.039, .49)], .035, 'iron')
    for h in (.878, .92):
        cyl(p, 'Cable gland', (-.28, -.113, h), .052, .034, 'brass', sides=10)
    cyl(p, 'Cable shoe', (-.144, -.039, .49), .061, .079, 'brass', SIDE, 8)


def link(p):
    column(p, True)
    # A deep hood and cast shoulder cheeks, open below for the existing slot.
    box(p, 'Signal saddle', (0, 0, 1.036), (.764, .504, .078), 'iron', .024)
    box(p, 'Signal shade base', (0, -.009, 1.663), (.78, .475, .093), 'iron', .027)
    box(p, 'Finned cover', (0, -.009, 1.717), (.682, .429, .053), 'steel', .02)
    for i in (-2, -1, 0, 1, 2):
        box(p, 'Cooling fin', (i * .091, -.009, 1.754), (.043, .373, .063), 'iron', .012)
    for x in (-.284, .284):
        for y in (-.157, .137):
            cyl(p, 'Cover bolt', (x, y, 1.749), .026, .025, 'brass', sides=6)
    turned(p, 'Rolled signal hood', (0, .185, 1.4),
           [(.268, 0), (.3, 0), (.335, .504), (.32, .522), (.292, .522), (.284, .486)],
           'steel', sides=16, arc=(-.16, pi + .16))
    turned(p, 'Hood edge', (0, -.303, 1.4),
           [(.292, 0), (.342, 0), (.342, .047), (.333, .059), (.297, .059)],
           'iron', sides=16, arc=(-.165, pi + .165))
    turned(p, 'Link lens gasket', (0, -.249, 1.4),
           [(.203, 0), (.261, 0), (.261, .044), (.246, .066), (.21, .066)],
           'iron', sides=24)
    for i in (-2, -1, 0, 1, 2):
        a = i * pi / 6
        rod(p, 'Column spline', (.131 * sin(a), -.131 * cos(a), .51),
            (.131 * sin(a), -.131 * cos(a), .76), .017, 'iron', 8)
    # Three cold, non-emissive slats, matching the spacing of the original grille.
    for x in (-.09, 0, .09):
        box(p, 'Link guard', (x, -.32, 1.4), (.029, .025, .3 if x else .34), 'steel', .006)
    for side in (-1, 1):
        x = side * .352
        box(p, 'Cast cheek', (x, 0, 1.36), (.086, .443, .604), 'steel', .032)
        for h in (1.15, 1.58):
            box(p, 'Cheek clip', (x, .006, h), (.114, .484, .066), 'brass', .013)
        for r, pos, d, mat, sides in ((.15, .399, .058, 'iron', 16), (.102, .433, .05, 'steel', 12),
                                     (.066, .464, .038, 'brass', 6)):
            cyl(p, 'Trunnion', (pos * side, 0, 1.37), r, d, mat, SIDE, sides, .009)
    for h in (1.067, 1.168):
        box(p, 'Slot rim', (0, -.242, h), (.329, .036, .018), 'steel', .005)
    cable(p, 'Armoured flex', [(.267, -.005, 1.04), (.31, -.036, .784), (.383, -.11, .49),
                               (.292, -.108, .33), (.135, -.054, .325)], .041, 'iron')
    for h in (.946, .991):
        cyl(p, 'Strain relief', (.271, -.012, h), .067, .036, 'brass', sides=10)
    cyl(p, 'Return gland', (.223, -.089, .325), .073, .105, 'steel', SIDE, 8)


def tube(p):
    # Stepped casing bands leave the original enamel core, hoops and socket exposed.
    for side in (-1, 1):
        x = .9 * side
        box(p, 'Pipe foot band', (x, 0, .091), (.519, .716, .046), 'brass', .012)
        box(p, 'Stanchion pad', (x, 0, .242), (.533, .719, .054), 'iron', .016)
        for u in (-1, 1):
            for v in (-1, 1):
                cyl(p, 'Saddle bolt', (x + u * .194, v * .286, .283), .037, .039, 'brass', sides=6)
            rod(p, 'Saddle brace', (x, u * .213, .254), (x, u * .15, .515), .044, 'iron', 8)
        # Two shrink rings and forged lugs between the original sets of clamps.
        cyl(p, 'Sleeve', (side * .986, 0, .7), .267, .334, 'enamel', SIDE, 20)
        for dist in (.89, 1.079):
            cyl(p, 'Sleeve band', (side * dist, 0, .7), .288, .057, 'brass', SIDE, 20, .01)
        box(p, 'Clamp plate', (side * .986, -.26, .7), (.299, .073, .19), 'iron', .026)
        for dist in (.903, 1.067):
            cyl(p, 'Clamp nut', (side * dist, -.308, .7), .043, .046, 'brass', FRONT, 6)
        for dist, r, d, finish in ((1.192, .243, .059, 'iron'), (1.214, .17, .052, 'brass'),
                                    (1.237, .137, .053, 'enamel'), (1.267, .067, .034, 'iron')):
            cyl(p, 'Inspection cap', (side * dist, 0, .7), r, d, finish, SIDE, 12, .009)
        cyl(p, 'Branch collar', (side * .261, 0, .7), .278, .076, 'iron', SIDE, 20, .013)
        cyl(p, 'Branch trim', (side * .312, 0, .7), .263, .03, 'brass', SIDE, 20)
        for angle in (.18, 1.03, 2.26):
            y, z = -.25 * sin(angle), .7 + .25 * cos(angle)
            rod(p, 'Reinforcing bead', (side * .298, y, z), (side * .78, y, z), .016, 'enamel', 8)
    cyl(p, 'Socket body', (0, 0, .7), .268, .464, 'enamel', SIDE, 20)
    turned(p, 'Socket flange', (0, -.18, .7),
           [(.163, 0), (.213, 0), (.224, .062), (.21, .13), (.193, .169), (.164, .169)], 'iron')
    for x in (-.107, .107):
        box(p, 'Socket catch', (x, -.264, .899), (.08, .146, .055), 'brass', .015)
    # Seat the existing flexible tail at the floor without adding a second route.
    rod(p, 'Tail ferrule', (-.53, -.643, .089), (-.446, -.613, .089), .056, 'brass', 10)
    cyl(p, 'Floor gland', (-.398, -.6, .039), .098, .07, 'iron', sides=10, bevel=.01)
    cyl(p, 'Elbow', (-.398, -.6, .096), .072, .098, 'enamel', sides=8, bevel=.013)


def plaque(p):
    # Enamel-framed field plate. The four existing reliefs remain unobstructed.
    box(p, 'Pedestal step', (0, 0, .19), (.687, .534, .074), 'enamel', .018)
    box(p, 'Pedestal rim', (0, 0, .144), (.665, .513, .036), 'brass', .009)
    cyl(p, 'Tapered shoe', (0, 0, .303), .21, .168, 'iron', sides=8, top=.104)
    for x in (-.251, .251):
        for y in (-.17, .17):
            cyl(p, 'Pedestal bolt', (x, y, .24), .034, .034, 'brass', sides=6)
    for z in (.393, .978):
        cyl(p, 'Bracket seat', (0, 0, z), .133, .095, 'enamel', sides=10, bevel=.011)
        cyl(p, 'Post ferrule', (0, 0, z + .053), .123, .035, 'brass', sides=10)
    box(p, 'Post channel', (0, -.062, .686), (.066, .016, .488), 'iron', .006)
    for side in (-1, 1):
        rod(p, 'Corner brace', (side * .034, 0, .893), (side * .356, 0, 1.151), .037, 'enamel', 8)
        x = side * .48
        box(p, 'Enamel upright', (x, 0, 1.45), (.09, .254, .672), 'enamel', .022)
        for h in (1.226, 1.677):
            box(p, 'Plaque lug', (x, -.006, h), (.121, .269, .077), 'brass', .014)
            cyl(p, 'Plaque pin', (x, -.143, h), .027, .03, 'iron', FRONT, 6)
        for h in (1.261, 1.642):
            cyl(p, 'Face rivet', (side * .383, -.13, h), .019, .017, 'brass', FRONT, 8)
    for h in (1.153, 1.749):
        box(p, 'Enamel rail', (0, -.029, h), (.984, .201, .067), 'enamel', .012)
    box(p, 'Plaque cap', (0, -.009, 1.79), (1.066, .257, .048), 'brass', .012)
    box(p, 'Cap inset', (0, -.009, 1.812), (.997, .194, .024), 'enamel', .009)
    # Fluted crest borrowed from the cage fanlight.
    turned(p, 'Crest', (0, .081, 1.795),
           [(.005, 0), (.19, 0), (.19, .167), (.175, .192), (.005, .192)],
           'enamel', sides=16, arc=(0, pi))
    for i in range(1, 8):
        a = i * pi / 8
        rod(p, 'Crest ray', (0, -.117, 1.795),
            (.157 * cos(a), -.117, 1.795 + .157 * sin(a)), .011, 'brass', 6)
    cyl(p, 'Crest boss', (0, -.133, 1.795), .055, .048, 'brass', FRONT, 12, .008)


def cage(p):
    # The original cage is scaled to .8 on local Z. Reinforce the rear grille
    # and leave both the front opening and the copper crown intact.
    for x in (-.15, 1.55):
        box(p, 'Guide channel', (x, -.111, 1.506), (.094, .064, 2.34), 'iron', .013)
        for h in (.4, 1.1, 1.8, 2.5):
            cyl(p, 'Slide bolt', (x, -.191, h), .043, .038, 'iron', FRONT, 6)
        box(p, 'Header shoe', (x, -.052, 2.745), (.236, .43, .292), 'enamel', .031)
        for h in (2.648, 2.843):
            box(p, 'Header strap', (x, -.062, h), (.25, .453, .054), 'brass', .012)
        cyl(p, 'Bearing boss', (x, -.295, 2.745), .098, .077, 'iron', FRONT, 12, .012)
        cyl(p, 'Bearing nut', (x, -.349, 2.745), .059, .051, 'brass', FRONT, 6)
    for h in (2.596, 2.829):
        box(p, 'Header welt', (.7, -.248, h), (1.53, .056, .038), 'brass', .009)
    for x in (.1, .4, .7, 1, 1.3):
        for h in (.38, 1.233):
            cyl(p, 'Rear bar cuff', (x, .35, h), .065, .139, 'brass', sides=8)
    for h in (.38, 1.233, 2.628):
        box(p, 'Rear brace', (.7, .353, h), (1.65, .109, .104), 'iron', .018)
    for x in (-.094, 1.494):
        for h in (.38, 1.233, 2.628):
            box(p, 'Rear return', (x, .219, h), (.096, .416, .1), 'iron', .015)
        rod(p, 'Cross brace', (x, .272, .38), (1.4 - x, .272, 1.233), .047, 'enamel', 8)
    cyl(p, 'Crossing reinforcement', (.7, .223, .807), .144, .046, 'iron', FRONT, 12, .009)
    cyl(p, 'Cross pin', (.7, .192, .807), .065, .045, 'brass', FRONT, 6)
    for x, angle in ((.1, .935), (1.3, -.935)):
        for r, d, mat in ((.156, .156, 'iron'), (.164, .058, 'brass')):
            cyl(p, 'Crown clamp', (x, 0, 3.2), r, d, mat, (0, angle, 0), 16, .011)
        cyl(p, 'Crown rivet', (x, -.161, 3.2), .037, .045, 'iron', FRONT, 6)
    for i in range(7):
        a = (i + 1) * pi / 8
        rod(p, 'Fanlight spoke', (.7, -.044, 2.782),
            (.7 + .796 * cos(a), -.044, 2.786 + .514 * sin(a)), .026, 'brass', 8)
    cyl(p, 'Fanlight hub', (.7, -.195, 2.836), .199, .224, 'enamel', FRONT, 20, .014)
    ring(p, 'Hub trim', (.7, -.315, 2.836), .156, .023, 'brass', FRONT, 20, 5)
    cyl(p, 'Hub face', (.7, -.322, 2.836), .094, .053, 'iron', FRONT, 10)
    cyl(p, 'Hub pin', (.7, -.354, 2.836), .061, .053, 'brass', FRONT, 6)


def build(mount):
    power(mount('PR002_Lift_call_panel'))
    link(mount('PR006_Broken_link_lamp'))
    tube(mount('PR003_Signal_arrival_tube'))
    plaque(mount('PR004_Orientation_plaque'))
    cage(mount('PR001_Lift_cage'))
