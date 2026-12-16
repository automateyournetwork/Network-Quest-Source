# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Arrival landing. All fittings ride the R01 frame in its local Blender axes.

The original floor remains intact under the boards. The copper border on that
floor still shows through the edge plates. Inlays and tool marks are editable
facets, so the GLB needs no normal maps, image textures or custom shader.
"""
from math import cos, pi, sin, tau
from random import Random

from detail import box, cyl, material, mesh, rod


class Inlay:
    """Group small, coplanar cuts by finish within one piece of metal or wood."""

    def __init__(self):
        self.layers = {}

    def cut(self, finish, z, points):
        verts, faces = self.layers.setdefault(finish, ([], []))
        start = len(verts)
        verts.extend((x, y, z) for x, y in points)
        face = tuple(range(start, len(verts)))
        # Mirror either wing without reversing its front face.
        area = sum(x * v - y * u for (x, y), (u, v) in zip(points, points[1:] + points[:1]))
        faces.append(face if area > 0 else face[::-1])

    def stripe(self, finish, z, x1, x2, y, width):
        w = width * .5
        self.cut(finish, z, [(x1, y - w), (x2, y - w), (x2, y + w), (x1, y + w)])

    def disc(self, finish, z, x, y, r, n=8):
        self.cut(finish, z, [(x + r*cos(i*tau/n), y + r*sin(i*tau/n)) for i in range(n)])

    def band(self, finish, z, x, y, inner, outer, n=96, start=0, span=tau):
        def point(a, r):
            return x + r*cos(a), y + r*sin(a)
        for i in range(n):
            a, b = start + span*i/n, start + span*(i+1)/n
            self.cut(finish, z, [point(a, inner), point(a, outer), point(b, outer), point(b, inner)])

    def fit(self, p, name):
        for finish, (verts, faces) in self.layers.items():
            mesh(p, name + '_' + finish, verts, faces, finish)


def planks(p, rng):
    # A tarred seal closes gaps over the grey substrate. The long seams run
    # perpendicular to the undercarriage crossmembers, staggered over the ribs.
    box(p, 'deck_tar', (5, -3, -.014), (10.05, 6.05, .037), 'caulk')
    pitch = 5.54/16
    for row in range(16):
        y = -5.77 + pitch*(row+.5)
        joints = [.23] + [1.44 + .8*((row + 1) % 3) + i*2.4 for i in range(3)] + [9.77]
        marks = Inlay()
        for lo, hi in zip(joints, joints[1:]):
            x1, x2 = lo + .012, hi - .012
            finish = rng.choice(('teak', 'walnut', 'teak', 'mahogany', 'oak'))
            box(p, 'deck_stave', ((x1+x2)/2, y, -.013), (x2-x1, pitch-.016, .042),
                finish, .009)
            marks.stripe('heartwood', .0098, x1+.02, x2-.02, y-.140, .016)
            marks.stripe('sapwood', .0098, x1+.02, x2-.02, y+.146, .010)
            # The grain splays around knots. Taper the ends like broken fibres.
            knot = rng.uniform(x1+.32, x2-.32)
            wavy = rng.random() < .42
            if wavy:
                for r, tint, z in ((.103, 'heartwood', .0115), (.056, 'sapwood', .0133)):
                    marks.cut(tint, z, [(knot + r*cos(i*pi/6), y + .33*r*sin(i*pi/6))
                                        for i in range(12)])
            for i in range(7):
                a = rng.uniform(x1+.04, x2-.24)
                b = rng.uniform(a+.12, x2-.03)
                width = rng.uniform(.003, .013)
                off = (i-3)*.034
                line = []
                for j in range(6):
                    x = a + (b-a)*j/5
                    bend = .034 / (1 + 80*(x-knot)**2) if wavy and abs(i-3) < 3 else 0
                    line.append((x, y+off + (bend if i > 3 else -bend) + rng.uniform(-.01, .01)))
                tint = rng.choice(('sapwood', 'heartwood', 'heartwood', 'wear'))
                marks.cut(tint, .0098, line + [(x, v + width) for x, v in reversed(line[1:-1])])
            for x in (x1+.071, x2-.071):
                for dy in (-.091, .091):
                    marks.disc('caulk', .0115, x, y+dy, .025, 6)
                    marks.disc('stud', .0133, x, y+dy+.003, .014, 6)
        marks.fit(p, 'deck_fibres')


def rose(p):
    # The apprentice's starting point is the spindle of the dial. The two
    # swept wings are strips of contrasting brass set flush in the planks.
    x, y = 5, -3
    art = Inlay()
    def wing(tint, z, points):
        # Trim the inner ends to the circular edge, including the tapered
        # ends of the feathers. Use the same polygon as the outer collar.
        for i in range(96):
            a = (i+.5)*tau/96
            dx, dy = cos(a), sin(a)
            def distance(point):
                u, v = point
                return (u-x)*dx + (v-y)*dy - 1.775*cos(pi/96)
            if all(distance(pt) >= 0 for pt in points):
                art.cut(tint, z, points)
                return
            if all(distance(pt) <= 0 for pt in points):
                continue
            keep, rim = [], []
            for u, v in zip(points, points[1:] + points[:1]):
                a0, b0 = distance(u), distance(v)
                (rim if a0 > 0 else keep).append(u)
                if (a0 > 0) != (b0 > 0):
                    t = a0/(a0-b0)
                    crossing = (u[0]+t*(v[0]-u[0]), u[1]+t*(v[1]-u[1]))
                    keep.append(crossing)
                    rim.append(crossing)
            art.cut(tint, z, rim)
            points = keep

    for side in (-1, 1):
        for row in range(4):
            reach = 3.39 - row*.34
            h = .365 - row*.307

            def feather(inset):
                return [(x + side*dx, y + h + dy) for dx, dy in (
                    (1.48, -.16 + inset), (reach-.54, -.16 + inset),
                    (reach-.25, -.06 + inset), (reach-1.8*inset, .22-inset),
                    (reach-.49, .09-inset), (1.48, .09-inset))]
            wing('caulk', .015, feather(0))
            wing('gilding', .0168, feather(.034))
            wing('bronze', .0186, feather(.079))
        for i in (-1, 1):
            wing('stud', .015, [(x+side*dx, y+i*dy) for dx, dy in (
                (1.09, .82), (1.54, .82), (2.39, 1.29), (1.41, 1.07))])
    # Neighboring bands share edges. Above shallow relief, a stack of
    # near-coplanar disks can flicker even at the fixed game camera.
    art.disc('night', .015, x, y, .825, 96)
    inner = .825
    for outer, tint in ((.868, 'verdigris'), (.922, 'night'), (.944, 'bronze'),
                        (1.338, 'night'), (1.366, 'bronze'), (1.410, 'night'),
                        (1.458, 'gilding'), (1.639, 'verdigris'), (1.664, 'stud'),
                        (1.702, 'bronze'), (1.734, 'gilding'), (1.775, 'caulk')):
        art.band(tint, .015, x, y, inner, outer)
        inner = outer

    def points(angle, offsets):
        return [(x + r*cos(angle) - t*sin(angle), y + r*sin(angle) + t*cos(angle))
                for r, t in offsets]

    for i in range(64):
        a = tau*i/64
        if i % 8 == 0:
            art.cut('gilding', .0168, points(a, [(1.40, 0), (1.55, -.093),
                                                  (1.72, 0), (1.55, .093)]))
            art.cut('night', .0186, points(a, [(1.47, 0), (1.55, -.04), (1.63, 0), (1.55, .04)]))
        else:
            length, w = (.126, .029) if i % 2 == 0 else (.066, .017)
            art.cut('gilding' if i % 2 == 0 else 'stud', .0168,
                    points(a, [(1.61-length, -w), (1.61,-w), (1.61,w), (1.61-length,w)]))
    for i in range(16):
        a = tau*i/16
        r = 1.39 if i % 4 == 0 else 1.17 if i % 2 == 0 else .85
        w = .189 if i % 2 == 0 else .096
        z = .0185 if i % 2 == 0 else .0168
        for sign, tint in ((1, 'gilding'), (-1, 'bronze')):
            art.cut(tint, z, points(a, [(.238, 0), (.405, sign*w), (r, 0)]))
        if i % 2 == 0:
            art.cut('night', .0203, points(a, [(.45, -.029), (.69, -.053), (r-.14, -.019)]))
    art.disc('bronze', .0203, x, y, .113, 32)
    art.band('verdigris', .0203, x, y, .113, .22, 32)
    art.band('gilding', .0203, x, y, .22, .302, 32)
    art.band('caulk', .0203, x, y, .302, .365, 32)
    art.fit(p, 'inlay_lift_rose')


def border(p, rng):
    marks = Inlay()
    # Break long metal surfaces with joined plates, dog-ear corner pieces,
    # exposed fasteners and a few worn stretches along the rubbing strip.
    for back in (False, True):
        s = 1 if back else -1
        y = -3 + s*2.94
        for i in range(10):
            x = i + .5
            box(p, 'deck_binding', (x, y, -.049), (.98, .348, .128),
                'verdigris' if i in (0, 3, 8) else 'night', .019)
            for u in (x-.375, x+.375):
                marks.disc('caulk', .0168, u, y+s*.044, .064)
                marks.disc('stud', .0185, u, y+s*.044, .045, 6)
                marks.stripe('bronze', .0203, u-.027, u+.027, y+s*.044, .013)
            for k in range(3):
                c = x + rng.uniform(-.23, .23)
                marks.stripe('stud', .017, c-.052, c+.05, y+s*(.11-.023*k), .009)
        marks.stripe('bronze', .0168, .21, 9.79, y-s*.164, .032)
        marks.stripe('stud', .015, .38, 9.62, y-s*.332, .022)
        x = 5 + s*4.94
        for i in range(6):
            v = -i - .5
            inset = -.121 if i == 0 else .121 if i == 5 else 0
            box(p, 'deck_side_binding', (x, v+inset, -.049), (.348, .98-2*abs(inset), .128),
                'verdigris' if i in (2, 5) else 'night', .018)
            for dy in (-.19, .19):
                marks.disc('caulk', .0168, x+s*.03, v+dy, .06)
                marks.disc('stud', .0185, x+s*.03, v+dy, .041, 6)
        box(p, 'deck_fillet', (x-s*.33, -3, -.008), (.024, 5.16, .046), 'stud')
        for edge in (-1, 1):
            # Quarter circles mirror the lines of the central rose.
            cx = 5 + s*4.59
            cy = -3 + edge*2.59
            angle = (pi if s == 1 else 0) - (pi/2 if edge*s == -1 else 0)
            for r in (.52, .60):
                marks.band('bronze', .015, cx, cy, r-.026, r+.026, 14, angle, pi/2)
                marks.band('stud', .0168, cx, cy, r-.014, r+.014, 14, angle, pi/2)
            marks.disc('caulk', .015, cx-s*.168, cy-edge*.168, .106)
            marks.disc('bronze', .0168, cx-s*.168, cy-edge*.168, .081)
            marks.disc('stud', .0185, cx-s*.168, cy-edge*.168, .055, 6)
    # Ribbed treads at both entrances. Their high points still sit below
    # the original copper border and clear of both arch lamps and jambs.
    for x, y, n in ((.975, -1.153, 11), (9.227, -3.023, 8)):
        half = n*.060
        marks.stripe('caulk', .015, x-half-.026, x+half+.026, y, .38)
        marks.stripe('night', .0168, x-half, x+half, y, .322)
        for i in range(n):
            c = x-half + (i+.5)*.12
            marks.stripe('bronze', .0185, c-.035, c+.035, y, .267)
            marks.stripe('stud', .0203, c-.032, c+.004, y+.006, .256)
        for edge in (-1, 1):
            marks.stripe('stud', .0185, x-half, x+half, y+edge*.154, .022)
    marks.fit(p, 'deck_hardware')


def piston(p, x, y):
    # Nested guide shoes slide about a shaft that continues down the gorge.
    cyl(p, 'piston_guide', (x, y, -8.3), .225, 15.35, 'night', sides=16)
    for dx in (-.155, .155):
        cyl(p, 'piston_run', (x+dx, y-.161, -8.3), .052, 15.35, 'bronze', sides=8)
    for top, bottom, radius, end, tint in (
            (-.24, -.90, .58, .58, 'night'), (-.84, -1.04, .50, .60, 'bronze'),
            (-1.04, -1.48, .34, .49, 'verdigris'), (-1.48, -1.79, .33, .33, 'night'),
            (-1.79, -2.03, .265, .33, 'bronze'), (-2.03, -2.37, .265, .265, 'night')):
        cyl(p, 'piston_shoe', (x, y, (top+bottom)*.5), radius, top-bottom, tint, sides=16, top=end)
    for z, r in ((-.88, .61), (-1.11, .49), (-1.52, .36), (-1.77, .36),
                 (-2.03, .31), (-2.31, .31), (-3.37, .28), (-3.48, .28)):
        cyl(p, 'piston_collar', (x, y, z), r, .065, 'stud' if z > -1.3 else 'bronze', sides=16)
    for i in range(7):
        a = -pi + i*pi/6
        rod(p, 'piston_flute', (x+.48*cos(a), y+.48*sin(a), -1.13),
            (x+.345*cos(a), y+.345*sin(a), -1.53), .044, 'bronze', 6)


def undercarriage(p):
    # Extend the edge saddle under the turnstile and both PR007 feet. Join
    # the front and side beams with flanged iron knees at each lift column.
    for x, width in ((-.207, .69), (10.14, .386)):
        box(p, 'frame_sill', (x, -3, -.195), (width, 6.41, .39), 'night', .045)
        box(p, 'frame_trim', (x, -3, -.100), (width+.04, 6.46, .089), 'bronze', .021)
        box(p, 'frame_hinge', (x, -3, -.368), (width+.06, 6.49, .078), 'verdigris', .013)
    for y in (-2.15, -3.85):
        cyl(p, 'frame_socket', (-.35, y, -.02), .198, .075, 'bronze', sides=12)
        cyl(p, 'frame_collaret', (-.35, y, .131), .102, .09, 'stud', sides=12)
    for y in (-5.85, -5.1, -4.3, -3.43, -2.96, -2.50, -1.63, -.32):
        cyl(p, 'frame_anchor', (-.35, y, -.009), .058, .05, 'stud', sides=6)
    for y in (.19, -6.19):
        box(p, 'frame_sill', (4.89, y, -.214), (10.88, .34, .421), 'night', .039)
        box(p, 'frame_bead', (4.89, y, -.074), (10.89, .393, .079), 'bronze', .025)
    for x in (.18, 3.38, 6.58, 9.78):
        piston(p, x, -5.95)
        box(p, 'frame_joist', (x, -3.05, -.592), (.36, 6.68, .316), 'night', .038)
        box(p, 'frame_knee', (x, -6.30, -.394), (.58, .31, .744), 'verdigris', .062)
        box(p, 'frame_strap', (x, -6.41, -.40), (.423, .149, .687), 'bronze', .052)
        cyl(p, 'frame_spindle', (x, -6.50, -.41), .157, .123, 'night', (pi/2, 0, 0), 16)
        cyl(p, 'frame_nut', (x, -6.59, -.41), .112, .080, 'stud', (pi/2, 0, 0), 8, .013)
        cyl(p, 'frame_pin', (x, -6.64, -.41), .063, .039, 'bronze', (pi/2, 0, 0), 6)
    for x in (1.78, 4.98, 8.18):
        # An open Warren truss under each beam, with a copper supply line
        # passing behind it. Keep a slice of the cavern visible through it.
        for z, r, tint in ((-.44, .06, 'bronze'), (-.779, .076, 'bronze'), (-.96, .081, 'night')):
            rod(p, 'frame_conduit', (x-1.42, -6.17, z), (x+1.42, -6.17, z), r, tint)
        box(p, 'frame_lower_chord', (x, -6.295, -1.159), (2.88, .158, .13), 'night', .022)
        for j in range(4):
            h = x - 1.20 + j*.80
            box(p, 'frame_gusset', (h, -6.308, -.802), (.121, .14, 1.031), 'verdigris',
                .016, (0, .88 if j%2 else -.88, 0))
            cyl(p, 'frame_peg', (h, -6.371, -.246), .052, .077, 'stud', (pi/2, 0, 0), 6)
        for j in (-1, 0, 1):
            h = x+j*.80
            box(p, 'frame_splice', (h, -6.348, -.241), (.19, .102, .421), 'bronze', .017)
            cyl(p, 'frame_peg', (h, -6.419, -.25), .053, .060, 'stud', (pi/2, 0, 0), 6)
        for j in (-.8, .8):
            cyl(p, 'frame_knuckle', (x+j, -6.35, -1.142), .114, .139, 'bronze', (pi/2, 0, 0))
            cyl(p, 'frame_pin', (x+j, -6.43, -1.142), .055, .063, 'stud', (pi/2, 0, 0), 6)


def anchorage(p):
    # The left hydraulic line follows the front rail mounting. A brace runs
    # below it into the same cradle and the guide shoes meet below the deck.
    transverse = (0, pi/2, 0)
    y = -3.85
    cyl(p, 'feed_line', (-1.598, y, -.291), .166, 2.42, 'bronze', transverse, 16)
    cyl(p, 'feed_return', (-1.598, y+.206, -.59), .089, 2.42, 'night', transverse, 10)
    # The end plate sits against the lit facet of the painted left cliff.
    cyl(p, 'feed_socket', (-2.866, y, -.316), .493, .21, 'night', transverse, 12, .032)
    cyl(p, 'feed_flange', (-2.718, y, -.316), .424, .123, 'bronze', transverse, 16, .021)
    cyl(p, 'feed_gasket', (-2.625, y, -.316), .285, .083, 'verdigris', transverse, 16)
    for j in range(8):
        a = j*pi/4
        cyl(p, 'feed_bolt', (-2.625, y+.352*cos(a), -.316+.352*sin(a)),
            .049, .094, 'stud', transverse, 6)
    for x in (-.72, -1.03, -2.46):
        cyl(p, 'feed_flange', (x, y, -.291), .234, .124, 'night', transverse, 16, .017)
        cyl(p, 'feed_rim', (x+.060, y, -.291), .211, .042, 'stud', transverse, 16)
        cyl(p, 'feed_clamp', (x, y+.206, -.59), .113, .09, 'bronze', transverse, 10)
        box(p, 'feed_bail', (x, y+.097, -.438), (.076, .117, .39), 'verdigris',
            .012, (.597, 0, 0))
    cyl(p, 'feed_sleeve', (-1.74, y, -.291), .178, .85, 'verdigris', transverse, 16)
    for x in (-1.32, -2.16):
        cyl(p, 'feed_banding', (x, y, -.291), .207, .066, 'bronze', transverse, 16)
    for x in (1.78, 4.98, 8.18):
        box(p, 'frame_tie', (x, -5.942, -3.423), (3.06, .21, .146), 'night', .018)
        for side in (-1, 1):
            a, b = (x, -5.98, -1.145), (x + side*1.415, -5.98, -3.387)
            rod(p, 'frame_raking_strut', a, b, .097, 'verdigris', 8)
            rod(p, 'frame_stringer', (x, -6.058, -1.145), (x + side*1.415, -6.058, -3.387),
                .031, 'bronze', 6)
        cyl(p, 'frame_yoke', (x, -6.079, -1.287), .148, .28, 'bronze', (pi/2, 0, 0))


def portal(p):
    # The arch fits the existing 1.4 m jamb spacing around the exit. Keep
    # the original lanterns open to view and the threshold completely clear.
    towards = (pi/2, 0, 0)
    for x in (8.6, 10):
        for z, r, depth, tint in (
                (.084, .211, .125, 'night'), (.168, .196, .056, 'stud'),
                (.229, .18, .074, 'verdigris'), (2.434, .205, .092, 'bronze')):
            cyl(p, 'arch_boot', (x, -2.5, z), r, depth, tint, sides=8, bevel=.014)
        for z in (.645, 1.345):
            box(p, 'arch_face', (x, -2.648, z), (.164, .036, .584), 'night', .015)
            box(p, 'arch_flute', (x, -2.671, z), (.073, .023, .469), 'verdigris', .009)
            for dx in (-.083, .083):
                cyl(p, 'arch_rail', (x+dx, -2.651, z), .025, .59, 'stud', sides=8)
        for z in (.30, 1, 1.70):
            box(p, 'arch_wrap', (x, -2.5, z), (.336, .389, .056), 'bronze', .014)
            cyl(p, 'arch_pin', (x, -2.719, z), .052, .067, 'gilding', towards, 6)
        for z in (1.996, 2.383):
            box(p, 'arch_sconce', (x, -2.649, z), (.21, .189, .068), 'verdigris', .015)
        for dx in (-.095, .095):
            cyl(p, 'arch_guard', (x+dx, -2.706, 2.193), .018, .372, 'stud', sides=8)
    # The outer rib, inset and gold edge are curved sections built as
    # concentric box beams. Their flat front faces keep the crest readable.
    def arc(name, r1, r2, front, back, tint):
        verts, faces = [], []
        n = 36
        for i in range(n+1):
            a = i*pi/n
            k = len(verts)
            verts.extend((9.3 + r*cos(a), y, 2.4 + r*sin(a))
                         for r, y in ((r1, front), (r2, front), (r2, back), (r1, back)))
            if i:
                for j in range(4):
                    m, v = k+j, k+(j+1)%4
                    faces.append((m-4, v-4, v, m))
        faces.extend(((3, 2, 1, 0), tuple(range(n*4, n*4+4))))
        mesh(p, 'arch_' + name, verts, faces, tint)
    arc('extrados', .83, .904, -2.699, -2.32, 'bronze')
    arc('vault', .559, .852, -2.704, -2.588, 'night')
    arc('inset', .646, .784, -2.721, -2.68, 'verdigris')
    for r in (.564, .788):
        arc('piping', r, r+.038, -2.739, -2.68, 'stud')
    for i in range(1, 12):
        a = i*pi/12
        box(p, 'arch_rib', (9.3+.882*cos(a), -2.494, 2.4+.882*sin(a)),
            (.112, .461, .096), 'night', .014, (0, -a, 0))
        if i != 6:
            cyl(p, 'arch_star', (9.3+.714*cos(a), -2.737, 2.4+.714*sin(a)), .047,
                .046, 'gilding', towards, 6)
    for y, side, tint in ((-2.746, .331, 'bronze'), (-2.797, .264, 'gilding'),
                          (-2.833, .192, 'night'), (-2.866, .107, 'stud')):
        box(p, 'arch_keystone', (9.3, y, 3.134), (side, .072, side), tint, .018,
            (0, pi/4, 0))


def build(mount):
    p = mount('R01_Arrival_Lift')
    for finish in (
        ('teak', '7e4a2e', .02, .83), ('walnut', '72422c', .03, .81),
        ('oak', '8b5739', .01, .84), ('mahogany', '7d4a33', .02, .83),
        ('sapwood', 'b98055', .03, .77), ('heartwood', '58311e', .01, .84),
        ('wear', 'bc865a', .03, .72), ('caulk', '2a1d1a', .03, .85),
        ('night', '16323b', .18, .75), ('verdigris', '265854', .16, .66),
        ('bronze', '97542b', .24, .55), ('stud', 'b87c42', .33, .54),
        ('gilding', 'cf9b56', .28, .55),
    ):
        material(*finish)
    rng = Random(401)
    planks(p, rng)
    border(p, rng)
    rose(p)
    undercarriage(p)
    anchorage(p)
    portal(p)
