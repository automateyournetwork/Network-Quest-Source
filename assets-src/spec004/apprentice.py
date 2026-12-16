# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""CH01's traveling kit. Coordinates are local to the original rigid joints."""
from math import cos, sin, pi, tau
import bpy
from mathutils import Vector

from detail import box, cable, cyl, material, mesh, ring, rod, sphere


def _loft(parent, name, sections, finish, sides=12):
    """Closed elliptical sections along a path. The local X and Y axes of
    each ellipse cross in the direction of travel, even on the curved locks.
    """
    vertices, faces = [], []
    for center, u, v in sections:
        center, u, v = Vector(center), Vector(u), Vector(v)
        vertices.extend(center + u * cos(tau * k / sides) + v * sin(tau * k / sides)
                        for k in range(sides))
    for row in range(0, len(vertices) - sides, sides):
        for k in range(sides):
            a, b = row + k, row + (k + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    end = len(vertices) - sides
    faces.extend([tuple(reversed(range(sides))), tuple(range(end, end + sides))])
    return mesh(parent, name, vertices, faces, finish, smooth=True)


def _profile(parent, name, rings, finish, sides=12):
    return _loft(parent, name, [((x, y, z), (rx, 0, 0), (0, ry, 0))
                               for x, y, z, rx, ry in rings], finish, sides)


def _hair(head):
    # Two swept waves meet in a cowlick. The rims of the goggles sit in
    # front of the existing fringe, so the lenses read even when looking up.
    def lock(path):
        sections = []
        centers = [Vector(p[:3]) for p in path]
        for i, (x, y, z, depth, width) in enumerate(path):
            tangent = (centers[min(len(path) - 1, i + 1)] - centers[max(0, i - 1)]).normalized()
            v = tangent.cross(Vector((0, 1, 0))).normalized()
            u = v.cross(tangent)
            sections.append(((x, y, z), u * depth, v * width))
        _loft(head, 'Windswept lock', sections, 'locks', 10)

    lock([(.115, .02, .294, .03, .024), (.064, .01, .341, .081, .049),
          (-.012, -.004, .37, .089, .049), (-.098, -.014, .362, .068, .037),
          (-.162, -.019, .334, .047, .031), (-.194, -.018, .33, .026, .02),
          (-.217, -.003, .352, .004, .003)])
    lock([(.074, -.04, .305, .041, .021), (.035, -.061, .347, .07, .038),
          (-.047, -.076, .357, .066, .039), (-.113, -.068, .328, .047, .03),
          (-.156, -.083, .26, .008, .003)])
    lock([(.012, .014, .33, .034, .018), (.099, .019, .352, .076, .048),
          (.153, .032, .323, .058, .039), (.202, .045, .274, .044, .026),
          (.22, .052, .272, .021, .015), (.241, .064, .29, .005, .003)])
    lock([(-.076, .063, .332, .042, .018), (-.019, .044, .39, .047, .036),
          (.026, .033, .425, .031, .021), (.023, .025, .448, .02, .014),
          (-.002, .016, .464, .011, .008), (-.032, .002, .463, .003, .002)])
    for s in (-1, 1):
        lock([(s * .127, .003, .274, .051, .031), (s * .155, .044, .243, .064, .046),
              (s * .166, .063, .191, .057, .033), (s * .201, .084, .151, .003, .002)])
        lock([(s * .085, .066, .31, .052, .017), (s * .097, .098, .239, .083, .057),
              (s * .113, .104, .171, .054, .045), (s * .141, .134, .102, .003, .002)])
    lock([(.004, .076, .34, .056, .047), (.008, .14, .295, .049, .083),
          (-.006, .159, .236, .039, .088), (-.031, .151, .17, .026, .045),
          (-.076, .16, .123, .003, .002)])
    lock([(.074, .015, .345, .059, .038), (.125, -.047, .34, .05, .046),
          (.158, -.061, .305, .038, .031), (.188, -.07, .254, .005, .003)])
    lock([(-.103, .028, .302, .058, .037), (-.168, .007, .279, .055, .045),
          (-.203, .003, .242, .033, .025), (-.226, .042, .235, .005, .004)])


def _goggles(head):
    # Keep the eyes and the original expression clear beneath the brow.
    forward = (pi / 2, 0, 0)
    rod(head, 'Goggle bridge', (-.026, -.168, .292), (.026, -.168, .292), .012, 'gold')
    for s in (-1, 1):
        x = .072 * s
        cable(head, 'Goggle leather band', [(x, -.131, .292), (s * .153, -.094, .277),
              (s * .185, -.032, .25), (s * .183, .073, .226), (s * .108, .144, .225)],
              .019, 'leather', steps=3)
        cyl(head, 'Eyepiece barrel', (x, -.142, .294), .067, .048, 'umber', forward, sides=20)
        ring(head, 'Rolled brass bezel', (x, -.168, .294), .058, .012, 'gold', forward, sides=20)
        sphere(head, 'Sky lens', (x, -.164, .294), (.048, .019, .048), 'azure')
        sphere(head, 'Lens glint', (x - .013, -.182, .31), (.022, .004, .007),
               'gleam', (0, -.57, 0), sides=8, rings=5)
        sphere(head, 'Eye glint', (s * .064 - .005, -.16, .168), (.006, .003, .006),
               'gleam', sides=8, rings=5)
        cyl(head, 'Temple pivot', (s * .155, -.117, .277), .021, .018, 'gold', forward, sides=8)


def _hood(torso):
    # Rolled, off-center folds drop towards the left collarbone. Their
    # broader backs close over the top of the cape behind the head.
    def fold(name, height, radius, depth, thickness, slope, finish):
        verts, faces = [], []
        n, m = 28, 8
        for i in range(n):
            a = tau * i / n
            for j in range(m):
                b = tau * j / m
                r = radius + depth * cos(b)
                z = height + thickness * sin(b) + slope * cos(a) + .03 * sin(a)
                verts.append((cos(a) * r, sin(a) * (r + .045), z))
                u, v, k = i * m, (i + 1) % n * m, (j + 1) % m
                faces.append((u + j, v + j, v + k, u + k))
        mesh(torso, name, verts, faces, finish, smooth=True)

    fold('Hood lining', .403, .176, .046, .067, .017, 'poppy')
    fold('Scarf loop', .443, .18, .052, .047, -.03, 'flame')
    fold('Turned collar', .48, .153, .047, .04, .022, 'scarf')
    _profile(torso, 'Tucked scarf', [
        (.135, -.181, .135, .024, .009), (.121, -.182, .175, .058, .044),
        (.112, -.186, .254, .063, .042), (.089, -.194, .319, .08, .047),
        (.094, -.183, .385, .09, .058), (.107, -.181, .462, .068, .047),
        (.126, -.167, .47, .041, .031),
    ], 'scarf')
    cable(torso, 'Scarf selvedge', [(.17, -.199, .183), (.152, -.218, .242),
          (.152, -.224, .32), (.175, -.188, .404)], .009, 'flame', steps=3)
    cyl(torso, 'Cloak brooch', (.16, -.221, .389), .045, .026,
        'gold', (pi / 2, 0, .52), sides=8, bevel=.006)
    cyl(torso, 'Cloak enamel', (.17, -.236, .389), .025, .012,
        'cloth', (pi / 2, 0, .52), sides=8)


def _cape(torso):
    # Across the back, then downwind to the wearer's left. Two cubic
    # rails shape the hem and the shoulder. The fluted cloth is solid,
    # including its turned edge, so the lining can be seen at the tip.
    lower = [(.168, .092, .32), (.13, .248, .014), (.013, .305, -.195),
             (-.17, .284, -.277), (-.39, .177, -.303), (-.54, .125, -.387),
             (-.648, .087, -.328), (-.754, .02, -.363)]
    upper = [(.156, .094, .433), (.038, .207, .507), (-.145, .204, .444),
             (-.29, .18, .30), (-.472, .167, .106), (-.661, .115, .093),
             (-.815, .048, .158), (-.946, -.008, .141)]
    width = (0, .085, .129, .165, .225, .35, .44, .59, .69, .75, .86, .95, 1)
    n, m = 29, len(width)

    def at(points, t):
        i = min(int(t), len(points) - 2)
        a, b, c, d = (Vector(points[max(0, min(len(points) - 1, i + j))]) for j in (-1, 0, 1, 2))
        f = t - i
        return b + .5 * f * (c - a + f * (2*a - 5*b + 4*c - d + f * (3*(b - c) + d - a)))

    verts, faces, colors = [], [], []

    def face(indices, color):
        faces.append(indices)
        colors.append(color)

    for layer in range(2):
        for i in range(n):
            t = i / (n - 1)
            a, b = at(lower, 7*t), at(upper, 7*t)
            for w in width:
                point = a.lerp(b, w)
                wave = sin(tau * (2.25*w + .43*t))
                point.y += (.01 + .026*t) * wave + .015 * layer
                point.x += .08 * sin(pi*w) * t**5
                point.z += .012 * wave * sin(pi*t)
                verts.append(point)

    offset = n * m
    for i in range(n):
        for j in range(m):
            k = i*m + j
            if i < n - 1 and j < m - 1:
                face((k, k+1, k+m+1, k+m), 'gold' if j in (1, 10) else 'flame' if j >= 9 else 'scarf')
                face((offset+k, offset+k+m, offset+k+m+1, offset+k+1), 'gold' if j == 1 else 'poppy')
            if i < n - 1 and j in (0, m-1):
                edge = (k, k+m, offset+k+m, offset+k)
                face(edge if j == 0 else edge[::-1], 'poppy')
            if j < m - 1 and i in (0, n-1):
                edge = (k, offset+k, offset+k+1, k+1)
                face(edge if i == 0 else edge[::-1], 'poppy')
    cape = mesh(torso, 'Windblown cloak', verts, faces, 'scarf', smooth=True)
    finishes = ('scarf', 'poppy', 'flame', 'gold')
    for name in finishes[1:]:
        cape.data.materials.append(bpy.data.materials['NQ4_' + name])
    for polygon, name in zip(cape.data.polygons, colors):
        polygon.material_index = finishes.index(name)


def _kit(torso):
    # The glove already crosses the old bag. Extend its gusset outwards
    # and keep the map and buckle on the outside of the wrist's travel.
    box(torso, 'Field satchel', (.353, .045, -.006), (.277, .225, .265), 'umber', .042)
    box(torso, 'Bound gusset', (.356, -.058, -.013), (.264, .072, .209), 'leather', .021)
    box(torso, 'Flap piping', (.335, -.093, .088), (.311, .058, .154), 'umber', .029)
    box(torso, 'Satchel flap', (.335, -.11, .098), (.307, .057, .141), 'leather', .028)
    for x in (.22, .447):
        cyl(torso, 'Satchel rivet', (x, -.14, .078), .012, .01, 'gold', (pi / 2, 0, 0), sides=8)
    box(torso, 'Clasp tongue', (.378, -.14, .022), (.054, .022, .166), 'umber', .009)
    box(torso, 'Clasp frame', (.378, -.153, .04), (.072, .021, .065), 'gold', .009)
    box(torso, 'Clasp recess', (.378, -.166, .04), (.043, .012, .037), 'umber', .003)
    box(torso, 'Clasp catch', (.378, -.174, .043), (.011, .01, .028), 'gold')
    for x in (.239, .267, .295, .323, .433, .461):
        box(torso, 'Flax thread', (x, -.137, .045), (.018, .006, .007), 'cream')
    cable(torso, 'Gusset binding', [(.474, -.062, .08), (.481, -.051, -.101), (.47, .09, -.114),
          (.47, .134, .086)], .01, 'leather', steps=4)

    # A rolled chart and binding peep out next to the original notebook.
    a, b = Vector((.385, .044, .093)), Vector((.465, .056, .298))
    direction = (b - a).normalized()
    rod(torso, 'Rolled chart', a, b, .047, 'cream', sides=14)
    for pos in (.32, .71):
        c = a.lerp(b, pos)
        rod(torso, 'Map band', c, c + direction * .019, .051, 'leather', sides=14)
    rod(torso, 'Rolled edge', b, b + direction * .004, .032, 'umber', sides=14)
    rod(torso, 'Chart core', b, b + direction * .007, .024, 'cream', sides=14)
    rod(torso, 'Hollow core', b, b + direction * .008, .014, 'umber', sides=10)
    box(torso, 'Leather folio', (.35, .029, .188), (.036, .131, .17), 'leather', .005)
    box(torso, 'Folio tie', (.356, .031, .209), (.04, .139, .027), 'umber', .005)

    # The baldric follows the existing strap but rolls over the scarf.
    path = [(-.181, -.145, .418), (-.139, -.217, .333), (-.039, -.266, .267),
            (.068, -.257, .185), (.145, -.208, .141), (.241, -.11, .101)]
    _loft(torso, 'Baldric', [(p, (.027, 0, .037), (0, -.02, 0)) for p in path], 'leather', 10)
    for s in (-1, 1):
        cable(torso, 'Baldric seam', [(x + s*.019, y - .015, z + s*.027)
              for x, y, z in path], .004, 'umber', steps=2)
    for size, y, finish in [((.067, .032, .097), -.282, 'gold'), ((.042, .018, .067), -.299, 'umber')]:
        box(torso, 'Baldric slider', (-.031, y, .26), size, finish, .006, (0, .96, 0))
    _profile(torso, 'Coat skirts', [(0, 0, -.112, .258, .213), (0, 0, -.092, .26, .216),
             (0, 0, -.023, .24, .214), (0, 0, .034, .227, .208)], 'cloth', 20)
    _profile(torso, 'Turned hem', [(0, 0, -.105, .261, .215), (0, 0, -.088, .262, .218)],
             'gold', 20)
    box(torso, 'Belt escutcheon', (0, -.268, .07), (.125, .033, .088), 'gold', .011)
    box(torso, 'Belt inset', (0, -.288, .07), (.087, .017, .052), 'umber', .007)
    box(torso, 'Belt tang', (.023, -.302, .07), (.057, .014, .015), 'gold', .004)


def _gauntlet(arm, s):
    # Leather yoke on the upper sleeve, linen rolled above the wrists.
    x = s * .018
    _profile(arm, 'Shoulder cap', [(0, 0, -.035, .101, .104), (0, 0, -.007, .111, .118),
             (0, 0, .056, .092, .099), (-x, 0, .092, .065, .068),
             (-x, 0, .101, .032, .032)], 'leather', 16)
    _profile(arm, 'Cap binding', [(0, 0, -.042, .103, .108), (0, 0, -.024, .108, .113),
             (0, 0, -.016, .108, .113)], 'gold', 16)
    for a in (-.72, .18):
        sphere(arm, 'Shoulder stud', (s*.101*cos(a), .11*sin(a), .017),
               (.016, .016, .016), 'gold', sides=8, rings=5)
    _profile(arm, 'Rolled sleeve', [(x, 0, -.216, .08, .08), (x, 0, -.19, .094, .094),
             (x, 0, -.169, .096, .096), (x, 0, -.158, .087, .088),
             (x, 0, -.141, .094, .094), (x, 0, -.12, .079, .081)], 'cream')

    _profile(arm, 'Gauntlet', [(x, 0, -.437, .061, .062), (x, -.007, -.383, .074, .074),
             (x, 0, -.33, .069, .073), (x, 0, -.294, .098, .094),
             (x, 0, -.239, .083, .084)], 'umber')
    _profile(arm, 'Cuff strap', [(x, 0, -.293, .099, .098), (x, 0, -.282, .102, .103),
             (x, 0, -.246, .094, .092), (x, 0, -.237, .088, .084)], 'leather')
    cyl(arm, 'Cuff rivet', (x, -.097, -.269), .019, .012, 'gold', (pi / 2, 0, 0), sides=8)
    for i in range(4):
        y = -.057 + i*.034
        sphere(arm, 'Glove finger', (x + s*.021, y, -.422 + .008*abs(i-1)),
               (.054, .023, .052 - .003*i), 'leather', sides=8, rings=5)
    sphere(arm, 'Glove thumb', (-s*.038, -.055, -.377), (.035, .036, .06),
           'leather', (0, .37*s, 0), sides=8, rings=5)


def _boot(knee, s):
    # The welt and toe stay above the original sole's lowest point.
    _profile(knee, 'Folded breeches', [(0, 0, -.118, .081, .081),
             (0, 0, -.096, .098, .101), (0, 0, -.069, .099, .099),
             (0, 0, -.054, .086, .09)], 'cream')
    _profile(knee, 'Boot shaft', [(0, -.023, -.369, .094, .096), (0, -.01, -.282, .09, .092),
             (0, 0, -.228, .082, .084), (0, 0, -.168, .093, .09),
             (0, 0, -.135, .092, .092)], 'umber')
    _profile(knee, 'Boot binding', [(0, 0, -.201, .089, .089), (0, 0, -.178, .101, .098),
             (0, 0, -.142, .102, .103), (0, 0, -.131, .095, .095)], 'leather')
    box(knee, 'Boot pull', (0, .089, -.14), (.037, .025, .082), 'leather', .009)
    box(knee, 'Boot catch', (s*.091, -.035, -.162), (.018, .058, .043),
        'gold', .005, (0, 0, -.43*s))

    _profile(knee, 'Outsole', [(0, -.065, -.458, .104, .148), (0, -.068, -.448, .108, .157),
             (0, -.071, -.427, .108, .169)], 'umber', 16)
    _profile(knee, 'Boot welt', [(0, -.071, -.435, .107, .165), (0, -.071, -.427, .109, .17),
             (0, -.071, -.419, .109, .177), (0, -.071, -.41, .106, .174)], 'leather', 16)
    _profile(knee, 'Leather upper', [(0, -.064, -.424, .105, .171),
             (0, -.066, -.389, .109, .175), (0, -.065, -.355, .105, .167),
             (0, -.063, -.311, .094, .135), (0, -.041, -.263, .085, .11),
             (0, -.031, -.229, .071, .075)], 'umber', 16)
    _profile(knee, 'Reinforced toe', [(0, -.141, -.426, .095, .099),
             (0, -.145, -.409, .102, .108), (0, -.146, -.372, .101, .101),
             (0, -.141, -.337, .08, .089), (0, -.138, -.316, .045, .063)], 'umber', 16)
    for i in range(7):
        a = (i - 3) * .317
        box(knee, 'Toe stitch', (.095*sin(a), -.135 - .109*cos(a), -.364),
            (.021, .009, .007), 'cream', rot=(0, 0, a))
    # A raised tongue and crossed laces follow the slope of the instep.
    _loft(knee, 'Boot tongue', [
        ((0, -.196, -.321), (.058, 0, 0), (0, .016, -.028)),
        ((0, -.16, -.281), (.064, 0, 0), (0, .027, -.034)),
        ((0, -.105, -.238), (.061, 0, 0), (0, .033, -.022)),
        ((0, -.081, -.214), (.058, 0, 0), (0, .017, -.013)),
    ], 'leather', sides=10)
    for i in range(2):
        for d in (-1, 1):
            y = -.209 + .048*i
            z = -.287 + .036*i
            cable(knee, 'Crossed lace', [(d*.045, y, z), (0, y+.018, z+.032),
                  (-d*.045, y+.042, z+.034)], .007, 'cream', steps=2)
            sphere(knee, 'Lace eyelet', (d*.045, y, z), (.011, .011, .011),
                   'gold', sides=6, rings=4)


def build(mount):
    material('poppy', '852522', rough=.76)
    material('flame', 'f95223', rough=.72, emission=.09)
    material('locks', '442622', rough=.58)
    material('azure', '2485a2', rough=.2, emission=.32)
    material('gleam', 'e5ffef', rough=.32, emission=.72)
    head = mount('CH01_head')
    _hair(head)
    _goggles(head)
    torso = mount('CH01_torso')
    _hood(torso)
    _cape(torso)
    _kit(torso)
    for side, sign in [('L', -1), ('R', 1)]:
        _gauntlet(mount('CH01_arm_' + side), sign)
        _boot(mount('CH01_knee_' + side), sign)
