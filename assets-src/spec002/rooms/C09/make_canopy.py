# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Build the editable Iron City room. The saved art is CC BY 4.0.

Model in sixtieths of a metre. X increases east, Y north, Z up. The station
plates and optical jacks register against the same 1200 × 540 drawing as
the smaller engraved view. Floor planes at different depths remain parallel.
"""
import json
import math
import random
from pathlib import Path
from math import sin, cos, pi, tau
import bpy
from mathutils import Vector, Quaternion

V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
tilt = math.radians(29)
S, C = sin(tilt), cos(tilt)
VIEW = -C * Y + S * Z
UP = S * Y + C * Z
rng = random.Random(209)
root = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = 'C09 · The Spanning Tree Canopy'
scene.render.resolution_x, scene.render.resolution_y = 1200, 540
scene.render.resolution_percentage = 100
scene.world = bpy.data.worlds.new('Mist from the Root Court')
scene.world.color = (.032, .121, .132)
scene['credit'] = 'John Capobianco, 2026 · Network Quest · CC BY 4.0'
scene['assetId'] = 'spec002:C09'
scene['cameraPlate'] = [1200, 540]
scene['hero'] = 'spec002:spanning-tree'
scene['scope'] = 'Apprentice and Photon occupy the marked walks at runtime.'
scene.view_settings.view_transform = 'Standard'


def metres(p):
    return (V(p) - 600 * X) / 60


def ground(x, row, z=0):
    """A point on a horizontal plane, projected at x, row."""
    return V((x, (430 - row - z * C) / S, z))


def face(x, row, depth):
    """A point on a vertical wall, projected at x, row."""
    return V((x, depth, (430 - row - depth * S) / C))


def linear(rgb):
    def f(x):
        v = int(x, 16) / 255
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    return tuple(f(rgb[i:i+2]) for i in (0, 2, 4))


def finish(name, rgb, metal=.35, rough=.45, emission=0):
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*linear(rgb), 1)
    material.metallic = metal
    material.roughness = rough
    material['glow'] = emission
    if not material.use_nodes:
        material.use_nodes = True
    surface = material.node_tree.nodes.get('Principled BSDF')
    surface.inputs['Base Color'].default_value = material.diffuse_color
    surface.inputs['Metallic'].default_value = metal
    surface.inputs['Roughness'].default_value = rough
    if emission:
        surface.inputs['Emission Color'].default_value = material.diffuse_color
        surface.inputs['Emission Strength'].default_value = emission
    return material


ink = finish('Blackened rivet iron', '17252d', .75, .36)
iron = finish('Blue-grey cast iron', '38525a', .62)
zinc = finish('Hammered zinc', '72807b', .75)
brass = finish('Spun brass', 'ce8546', .74, .29)
bright = finish('Hand-burnished edges', 'efb66e', .56, .27)
rust = finish('Browned copper', '884229', .72, .34)
verdigris = finish('Copper patina', '367870', .6)
teal = finish('Teal enamel', '13575c', .47, .22)
black = finish('Lampblack and pitch', '0b171e', .1)
ivory = finish('Ivory indices', 'fff0cb', .12, .34, .25)
globe = finish('Milk glass', 'ffe3a2', .18, .18, 1.3)
flame = finish('Amber flame', 'ff8a2b', .18, .15, 1.25)
glass = finish('Signal glass', 'ffc454', .32, .1, 1.05)
water = finish('Turquoise vitreous enamel', '358f88', .3, .21)
leaf = finish('Polished holly', '215550', .32, .18)
elm = finish('Aged heartwood', '793821', .18, .54)
bark = finish('Root scales', 'a95827', .21, .51)
planks = [finish('Oiled oak ' + str(i), col, .09, .68)
          for i, col in enumerate(('875e45', '92684b', '7b5543', '83513b'))]
scarf = finish('Marigold silk', 'e44315', .11, .59, .28)
cloth = finish('Russet hem', 'b1210f', .08, .68, .25)
sky = [finish('Haze ' + str(i), col, 0, 1, 1)
       for i, col in enumerate(('40737f', '285963', '1a3b48', '113443', '0b202e'))]
window = finish('Distant windows', 'ffc570', .01, .67, .68)
haze = finish('Backlit mist', '528994', 0, 1, 1)


def section(name, parent=None):
    global collection
    collection = bpy.data.collections.new(name)
    (parent or scene.collection).children.link(collection)
    return collection


def obj(name, data, p):
    item = bpy.data.objects.new(name, data)
    collection.objects.link(item)
    item.location = metres(p)
    return item


def marker(name, p, kind='PLAIN_AXES', display_size=.17):
    target = obj('C09_' + name, None, p)
    target.empty_display_type = kind
    target.empty_display_size = display_size
    target.show_name = True
    return target


def light(name, p, color, power, size=.55, kind='POINT'):
    data = bpy.data.lights.new(name, type=kind)
    data.color = linear(color)
    data.energy = power
    data.shadow_soft_size = size
    return obj(name, data, p)


def mesh(name, p, vertices, faces, mat, bevel=0, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata([V(v) / 60 for v in vertices], [], faces)
    data.materials.append(mat)
    if smooth:
        data.shade_smooth()
    item = obj(name, data, p)
    if bevel:
        edge = item.modifiers.new('Rolled edge', 'BEVEL')
        edge.width = bevel / 60
        edge.segments = 1
        edge.harden_normals = True
    return item


def block(name, p, size, mat=iron, bevel=0, angle=0):
    w, d, h = V(size) / 2
    pts = [(x, y, z) for z in (-h, h) for x, y in ((-w, -d), (w, -d), (w, d), (-w, d))]
    item = mesh(name, p, pts, [(3, 2, 1, 0), (4, 5, 6, 7),
                *((i, (i+1) % 4, (i+1) % 4 + 4, i+4) for i in range(4))], mat, bevel)
    item.rotation_euler.z = angle
    return item


def beam(name, a, b, w, d, mat=iron, bevel=0):
    v = b-a
    item = block(name, (a+b)/2, (w, d, v.length), mat, bevel)
    item.rotation_euler = v.to_track_quat('Z', 'Y').to_euler()
    return item


def lathe(name, p, profile, mat=brass, n=12, axis=Z, smooth=True):
    """Profile lists radius and axial offset of each successive ring."""
    q = Z.rotation_difference(axis.normalized())
    pts = [q @ V((r*cos(tau*i/n), r*sin(tau*i/n), z)) for r, z in profile for i in range(n)]
    end = len(pts) - n
    sides = [(k+i, k+(i+1) % n, k+(i+1) % n+n, k+i+n)
             for k in range(0, end, n) for i in range(n)]
    sides += [tuple(reversed(range(n))), tuple(range(end, end+n))]
    result = mesh(name, p, pts, sides, mat, smooth=smooth)
    for poly in result.data.polygons[-2:]:
        poly.use_smooth = False
    return result


def pipe(name, a, b, r, mat=iron, n=10, taper=None):
    return lathe(name, a, [(r, 0), (r if taper is None else taper, (b-a).length)], mat, n, b-a)


def barrel(name, p, radius, height, mat=iron, axis=Z, n=12, bevel=0):
    z = height/2
    profile = [(radius, -z), (radius, z)] if not bevel else [
        (radius-bevel, -z), (radius, -z+bevel), (radius, z-bevel), (radius-bevel, z)]
    return lathe(name, p, profile, mat, n, axis)


def stud(p, r=2, axis=-Y, mat=bright):
    return lathe('Peened rivet', p, [(r, 0), (.84*r, .64*r), (.44*r, r)], mat, 6, axis)


def sweep(name, points, r, mat, n=8):
    """Sweep a tapered section along a branch, retaining editable joint rings."""
    rings = []
    normal = None
    for i, point in enumerate(points):
        tangent = (points[min(i+1, len(points)-1)]-points[max(i-1, 0)]).normalized()
        normal = tangent.orthogonal().normalized() if normal is None else (
            normal - tangent.dot(normal)*tangent).normalized()
        bitangent = tangent.cross(normal)
        rad = r[i] if isinstance(r, list) else r
        rings += [point - points[0] + rad*(cos(tau*k/n)*normal + sin(tau*k/n)*bitangent) for k in range(n)]
    faces = [(k+i, k+(i+1) % n, k+(i+1) % n+n, k+i+n)
             for k in range(0, len(rings)-n, n) for i in range(n)]
    return mesh(name, points[0], rings, faces, mat, smooth=True)


def arch(p, r, mat, thickness=2, start=0, end=pi, n=16):
    sweep('Crown moulding', [p+r*(X*cos(a)+Z*sin(a))
           for a in (start+(end-start)*i/n for i in range(n+1))], thickness, mat, 6)


def dial(p, radius, mat=brass, depth=4, n=20):
    return barrel('Machined disc', p, radius, depth, mat, -Y, n, min(1.5, depth*.24))


def cage(p, r=11, glow=True):
    """An ovoid street lamp, protected by safety bars and a spun cap."""
    lathe('Fluted luminaire', p, [(r*.52, -1.3*r), (.89*r, -.9*r), (r, .1*r),
          (.83*r, .86*r), (.6*r, r)], globe, 10)
    lathe('Lamp hood', p, [(r*1.22, r*.79), (r*1.26, r*.99), (.6*r, 1.53*r),
          (.31*r, 1.55*r), (.24*r, 1.93*r)], rust, 12)
    for dz, rad, finish in [(-1.23, .83, rust), (.92, 1.29, bright), (-.42, 1.03, brass)]:
        barrel('Guard band', p+Z*dz*r, rad*r, r*.16, finish)
    for i in range(4):
        delta = r*(cos(tau*i/4+.63)*X+sin(tau*i/4+.63)*Y)
        pipe('Safety bar', p+delta*.8-1.25*r*Z, p+delta+Z*r, r*.1, brass, 5)
    if glow:
        light('Lantern', p, 'ff9b44', 23*(r/10)**2)
        marker('glow_' + str(len(bpy.data.lights)), p, 'SPHERE', r/60)


section('00 · Camera and survey')
camera = obj('C09_camera', bpy.data.cameras.new('Canopy · game camera'), face(600, 270, 0)+3900*VIEW)
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 20
camera.data.clip_end = 150
camera.rotation_euler.x = pi/2 - tilt
scene.camera = camera
light('Amber key', V((100, -420, 680)), 'ffd596', 2600, 2.2, 'AREA')
light('Sky rim', V((840, 550, 700)), 'aaffff', 3300, 2.8, 'AREA')
walks = {'entry': (757, 451), 'A': (348, 277), 'B': (82, 385), 'C': (1118, 385)}
for place, (x, row) in walks.items():
    marker('walk_' + place, ground(x, row), 'CIRCLE', .34)
ports = {'A1': (495, 134, 447), 'A2': (705, 134, 447),
         'B1': (245, 230, 172), 'B2': (313, 349, 47),
         'C1': (955, 230, 172), 'C2': (887, 349, 47)}
ends = {k: face(*values) for k, values in ports.items()}
for letter, pos in ends.items():
    marker('leaf_'+letter, pos, 'SPHERE', .21)
marker('tree', ground(600, 380), 'CIRCLE', 1.1)
marker('skyline', face(600, 270, 1500))


section('10 · The Lower Tramways')
# A distant, replaceable layer. The through views between spans and through
# the pierced trusses matter here, especially in the unbundled exercise.
block('Mist well', face(600, 270, 1850), (1300, 1, 960), haze)
for level, mat in enumerate(sky):
    d = 1620-187*level
    x = -32
    while x < 1250:
        width = rng.randint(26, 86)
        row = rng.randint(35, 160) + level*76
        p = face(x, row, d+rng.uniform(-10, 10))
        block('Tenement', p-430*Z, (width, 27, 860), mat)
        style = rng.randrange(4)
        if style == 0:
            lathe('Cupola', p, [(.44*width, 0), (.34*width, width*.31), (2, width*.67)], mat, 8)
            pipe('Aerial', p, p+Z*width, 2.2, mat, 5, .3)
        elif style == 1:
            for k in (-1, 1):
                a = p + k*.2*width*X
                pipe('Stack', a, a+Z*rng.uniform(20, 80), .12*width, mat, 5, .09*width)
        else:
            block('Chimney room', p+Z*5, (width*.65, 20, 10), mat)
        for k in range(rng.randint(2, 5)):
            block('Loft lamp', p+X*rng.uniform(-width*.35, width*.35)
                  - 14*Y - Z*rng.uniform(10, 114), (rng.choice([1.2, 2, 3]), 1, rng.randint(3, 10)),
                  window if rng.random() < .36 else (sky[level-1] if level else haze))
        x += width*.88
for x, row, width, d, m in [(10, 111, 480, 1360, sky[1]), (730, 58, 470, 1250, sky[1]),
                            (0, 300, 1200, 915, sky[3])]:
    for k in range(5):
        a = face(x+k*width/5, row, d)
        beam('Elevated tram', a, a+X*(width/5+1), 3.5, 7, m)
        if k % 2 == 0:
            block('Suspension pier', a-Z*180, (12, 12, 535), m)
            for direction in (-1, 1):
                sweep('Catenary', [a + X*i*direction*width/60+Z*(82*(1-i/12)**2+6)
                                    for i in range(13)], 1.45, m, 5)
        for i in range(6):
            u = a+X*i*width/30
            beam('Trestle', u, u+width/30*X-17*Z, 2.6, 2.6, m)
            beam('Trestle', u-17*Z, u+width/30*X, 2.6, 2.6, m)
        beam('Lower chord', a-17*Z, a-17*Z+X*width/5, 3, 3, m)


def board(p, length, pitch, angle):
    # The extra cuts along the top are lamp and contact samples for the bake.
    count = math.ceil(length/29)
    profile = [(-pitch/2, -4.2), (-pitch/2, -.85), (-pitch/2+.75, 0),
               (pitch/2-.75, 0), (pitch/2, -.85), (pitch/2, -4.2)]
    pts = [(length*(i/count-.5), y, z) for i in range(count+1) for y, z in profile]
    faces = [(6*i+k, 6*i+k+1, 6*i+k+7, 6*i+k+6) for i in range(count) for k in range(5)]
    faces += [tuple(range(6)), tuple(reversed(range(count*6, count*6+6)))]
    item = mesh('Cross oak', p, pts, [tuple(reversed(f)) for f in faces[:-2]] + faces[-2:], rng.choice(planks))
    item.rotation_euler.z = angle


def catwalk(name, a, b, width, wood=True, rail=True):
    run = b-a
    f = run.normalized()
    side = Z.cross(f)
    length = run.length
    yaw = math.atan2(f.y, f.x)
    middle = (a+b)/2
    block(name, middle-Z*10, (length, width, 12), ink, 2, yaw)
    steps = max(2, round(length/31))
    stride = length/steps
    for i in range(steps):
        centre = a+f*(i+.5)*stride
        if not wood or width < 200:
            block('Decking', centre-Z*2.8, (stride-.75, width-12, 5.6),
                  rng.choice(planks) if wood else iron, 1.15, yaw)
        for k in (-1, 1):
            stud(centre+side*k*(width/2-12), 1.38, Z, brass)
    if wood and width >= 200:
        # Long staves, with shuffled joints, worn grain lines and brass pins.
        pitch = (width-18)/14
        for j in range(14):
            start = 0
            while start < length:
                end = min(length, start + (rng.randint(130, 314) if start else rng.randint(78, 238)))
                if length-end < 65:
                    end = length
                w = end-start-.62
                plank = a+f*(start+end)/2+side*pitch*(j-6.5)
                board(plank, w, pitch-.54, yaw)
                for k in (-1, 1):
                    stud(plank+f*(w/2-5)*k, 1.6, Z, brass)
                for line in range(3):
                    offset = side*rng.uniform(-pitch*.38, pitch*.38)
                    point = plank+offset+f*rng.uniform(-w*.26, w*.26)
                    block('Sawn grain', point+Z*.18, (w*rng.uniform(.06, .39), .83, .18),
                          rng.choice([elm, brass, planks[1]]), 0, yaw)
                start = end
    for k in (-1, 1):
        ledge = side*k*(width/2-3)
        for h, thickness, depth, shade in [(-2.4, 11, 6, teal), (-13, 10, 15, ink),
                                           (-18, 12, 3, brass), (-43, 9, 4, iron)]:
            block('Stringer', middle+ledge+Z*h, (length, thickness, depth), shade, 1, yaw)
        block('Brass seam', middle+ledge-side*k*7+Z*.15, (length, 2, 1), bright, .35, yaw)
        for i in range(steps+1):
            p = a+ledge+f*stride*i
            stud(p, 1.9, Z, brass)
            if i < steps:
                h1, h2 = (19, 43) if i % 2 == 0 else (43, 19)
                beam('Lattice', p-h1*Z, p+f*stride-h2*Z, 4.5, 4.5, rust)
            if i % 4 == 0:
                block('Fishplate', p-13*Z, (14, 15, 19), iron, 1.6, yaw)
                stud(p-Z*12+side*k*7.4, 3.1, k*side)
        if rail and k > 0:
            delta = length / max(1, round(length/98))
            for i in range(round(length/delta)+1):
                p = a+ledge+f*i*delta
                lathe('Stanchion', p, [(7, 0), (7, 7), (4, 9), (3, 38), (5, 40), (4, 44)], iron, 8)
                barrel('Lock ring', p+8*Z, 5.5, 4, brass, n=8)
            pipe('Handrail', a+ledge+40*Z, b+ledge+40*Z, 3.7, brass)
            pipe('Safety wire', a+ledge+22*Z, b+ledge+22*Z, 1.65, iron)


def support(p, width):
    for k in (-1, 1):
        a = p+width*.43*X*k
        beam('Knee', a-21*Z, p-100*Z, 18, 23, iron, 2)
        beam('Knee piping', a-21*Z-13*Y, p-100*Z-13*Y, 5, 4, brass)
    lathe('Pile', p, [(19, -850), (27, -90), (31, -83), (31, -65),
                       (42, -55), (45, -28), (48, -16)], iron, 10, smooth=False)
    for z, r in [(-185, 28), (-145, 29), (-82, 33), (-65, 33), (-37, 45)]:
        barrel('Collar', p+Z*z, r, 7, rust, bevel=1.2)


section('20 · The public walks')
catwalk('Apprentice walk', ground(84, 462), ground(1116, 405), 278, rail=False)
# Raise the spurs to meet the landings. They never carry rehearsal traffic.
for sign in (-1, 1):
    x = 600 + sign*432
    catwalk('Steps to Alder', ground(x, 348)-Z*1.5, ground(600, 182)-Z*1.5, 80, False)
    catwalk('Signal box landing', ground(x-169, 344)-4*Z, ground(x+169, 344)-4*Z, 172, False)
    support(ground(x, 475-24*sign), 280)
    support(ground(600+sign*184, 495-10*sign), 240)
    outer = ground(600+sign*534, 487)
    catwalk('Service exit', outer+V((0, -170, 2)), outer+V((0, 222, 2)), 126, rail=True)
support(ground(600, 490), 300)
catwalk('Clock tower landing', ground(447, 162), ground(753, 162), 116, False, rail=False)
support(ground(600, 177), 290)
# Go up on the unlit outer side of the Tree.
bpy.data.objects['C09_walk_A'].location = metres(ground(348, 279)-1.5*Z)
bpy.data.objects['C09_walk_B'].location = metres(ground(82, 385)+2*Z)
bpy.data.objects['C09_walk_C'].location = metres(ground(1118, 385)+2*Z)

section('21 · City seal and launch marks')
p = ground(757, 451)
lathe('Armoured seal bed', p, [(78, -1), (77, .3), (75, .55), (69, .65)], brass, 40)
for r, h, m in [(70, .25, ink), (68, .5, brass), (65.5, .75, teal), (53, 1, bright), (51, 1.25, leaf)]:
    barrel('Foundry inlay', p+Z*h, r, .45, m, n=48)
for i in range(36):
    a = tau*i/36
    block('Graduation', p+Z+V((cos(a), sin(a), 0))*59,
          (8 if i % 3 == 0 else 4, 2.2, .35), bright, 0, a)
tri = [p+Z*1.5+V((cos(a), sin(a), 0))*36 for a in (pi/2, pi*7/6, pi*11/6)]
for i, j in enumerate(tri):
    beam('Pier', j, tri[(i+1) % 3], 4, 3, brass)
    barrel('Quay jewel', j, 10, .6, bright, n=16)
    barrel('Glass floor', j+Z*.45, 6, .6, water)
bpy.data.objects['C09_walk_entry'].location = metres(p+Z*2)
for label, offset in {
    'entry': (.97, -.25, -.13), 'A': (-.78, -1.84, -.12),
    'B': (.85, -.49, -.27), 'C': (-.85, -.49, -.27)
}.items():
    anchor = bpy.data.objects['C09_walk_'+label].location+V(offset)
    marker('photon_'+label, anchor*60+X*600, 'CIRCLE', .21)
for k in (-1, 1):
    for row in (389, 485):
        x = 231 if row == 389 else 136
        place = ground(600+k*(600-x), row)
        lathe('Lighthouse shoe', place, [(20, 0), (20, 6), (15, 9), (13, 17),
              (7, 21), (6, 43), (11, 45)], ink)
        for h, r in ((5, 21), (16, 15), (40, 8)):
            barrel('Foot ferrule', place+Z*h, r, 3, brass, bevel=1)
        cage(place+58*Z, 9 if row == 389 else 12)


def sash(p, w, h):
    # Half-round, iron-clad transom. The amber, pale and clear glass float
    # inside the reveal. Alder's pane assembly has its own light circuit.
    block('Window recess', p, (w+10, 8, h+5), ink, 2)
    dial(p+Z*h/2, w/2+5, ink, 8)
    arch(p+Z*h/2-Y*5, w/2+3, brass, 2.4)
    for i in (-1, 1):
        block('Jamb', p+i*X*(w/2+2)-Y*5, (4, 4, h), brass, 1)
    block('Sill', p-Z*h/2-Y*4, (w+14, 14, 6), zinc, 1.6)
    block('Mullion', p+Z*w/4-Y*9, (3, 3, h+w/2), rust, .6)
    block('Transom', p+Z*(h/2-2)-Y*8, (w, 3, 3), rust)
    block('Rail', p-Z*h*.14-Y*8, (w, 3, 3), rust)
    return p-5.6*Y, w, h


def light_window(p, w, h):
    block('Amber glass', p, (w, 2, h), flame)
    barrel('Fanlight', p+Z*h/2, w/2, 2, glass, -Y)
    block('Lamplight', p+Z*h*.18-Y*1.5, (w-3, 1, h*.53), glass)
    block('Reflected filament', p+Z*h*.19-X*w*.19-Y*2.2, (2.4, 1, h*.33), globe)


def works(x, width, d, h):
    base = V((x, d, 0))
    block('Station walls', base+Y*44+Z*h/2, (width, 88, h), iron, 4)
    block('Enamel facing', base+Z*h/2-Y, (width-22, 6, h-12), teal, 2)
    for z, w, m in [(5, 14, ink), (18, 8, brass), (h-10, 9, rust), (h, 14, ink), (h+8, 3, brass)]:
        block('Rim course', base+Y*40+z*Z, (width+14, 110, w), m, 1.2)
    block('Slate fascia', base+Y*40+Z*(h+10), (width+12, 109, 3.5), teal, 1.4)
    for i in range(-5, 6):
        block('Standing seam', base+Y*40+Z*(h+12)+X*i*width/11, (3, 109, 3), verdigris, 1)
    for i in (-1, 1):
        post = base+i*X*(width/2-4)-Y*5
        block('Door post', post+Z*h/2, (17, 22, h+7), ink, 2.4)
        block('Reed', post+Z*h/2-Y*12, (5, 4, h-21), brass, 1)
        for z in (15, h-9):
            block('Shoe', post+z*Z, (23, 27, 19), rust, 3)
            stud(post+z*Z-Y*14, 4.6)
        for u in range(7):
            stud(base+i*X*(u+1)*width/17+Z*(h-1)-Y*15, 2)
    return base


def sign(station, x, row, d):
    a = face(x, row, d)
    marker('station_'+station, a)
    for i in (-1, 1):
        block('Sign hanger', a+X*i*39+Z*20+Y*7, (6, 5, 51), brass, 1.5)
        block('Bracket', a+X*i*39+Z*44+Y*46, (7, 89, 8), iron, 1.6)
        stud(a+X*i*39+Z*44+Y, 3)
        dial(a+X*i*51, 6, bright, 7, 10)
    block('Hanging frame', a+Y*4, (107, 10, 49), ink, 4)
    block('Name rail', a-Y, (103, 4, 45), brass, 1.6)
    block('Letter bed', a-Y*3, (99, 3, 41), teal, 1.2)


def cog(p, r):
    dial(p, r*1.17, ink, 5)
    arch(p-5*Y, r*.82, brass, .16*r, 0, tau, 24)
    for i in range(12):
        a = i*tau/12
        v = X*cos(a)+Z*sin(a)
        beam('Tooth', p-5*Y+v*r*.88, p-5*Y+v*r*1.1, r*.21, 6, brass, 1)
        if i % 2 == 0:
            beam('Spoke', p-6*Y, p-6*Y+v*r*.78, r*.17, 5, brass, 1.3)
    dial(p-9*Y, .36*r, rust, 6, 10)
    dial(p-13*Y, .21*r, bright, 5, 8)


section('30 · Alder clock exchange')
a = works(600, 223, 527, 112)
for i in (-1, 1):
    for j in (90, 104):
        chimney = a+X*i*j+Y*38+Z*113
        height = (42 if j == 90 else 25)
        lathe('Spire', chimney, [(9, 0), (5, height), (7, height+4), (3, height+12), (1, height+33)], brass, 8)
for i in range(-2, 3):
    pole = a+X*i*38+Z*124+Y*54
    lathe('Clock belfry', pole, [(16, 0), (15, 22), (18, 25), (10, 30), (4, 42), (1, 47)],
          teal, 10, smooth=False)
    barrel('Belfry rim', pole+Z*24, 17.5, 3, brass)
p = face(600, 53, 505)
for r, offset, mat in [(42, 0, ink), (38, 6, rust), (35, 10, bright), (32, 13, ink),
                       (30, 15, teal), (27, 17, brass), (25, 19, ink)]:
    dial(p-Y*offset, r, mat, 5, 36)
for i in range(12):
    theta = i*tau/12
    v = X*cos(theta)+Z*sin(theta)
    beam('Hour', p-23*Y+v*(17 if i % 3 == 0 else 20), p-23*Y+v*24, 2.5, 2.5, ivory)
for v in (X*17+Z*6, -X*14+Z*14):
    beam('Clock hand', p-25*Y, p-25*Y+v, 2.4, 2.4, bright)
stud(p-26*Y, 3)
panes = [sash(a+X*offset+Z*58-Y*6, 25, 53) for offset in (-79, -44, 44, 79)]
sign('A', 600, 108, 469)
section('Alder_lights')
for pane in panes:
    light_window(*pane)

section('31 · Birch boiler house')
b = works(166, 224, 180, 131)
p = b+Z*140
for k in range(3):
    a = p+X*(k-1)*72
    block('Factory clerestory', a+Y*39+Z*5, (72, 92, 14), rust, 1.6)
    roof = block('Sawtooth roof', a+Y*37+Z*18, (76, 106, 8), rust, 1.6)
    roof.rotation_euler.y = -.24
    for j in range(-2, 3):
        block('Splice rib', a+Y*37+X*j*14+Z*(22+j*3.5), (2.6, 106, 3), brass, .9)
    block('Factory sash', a+Z*4-Y*8, (43, 4, 6), glass)
for i, h in enumerate((67, 98, 58)):
    a = b-X*(93-i*39)+Y*68+Z*140
    lathe('Smokestack', a, [(19, 0), (15, 20), (11, h-11), (14, h-8), (14, h)], rust, 12)
    for z in (.38*h, .64*h, h-4):
        barrel('Iron hoops', a+z*Z, 15, 6, ink)
    barrel('Damper', a+h*Z, 9, 2, black)
for delta in (-80, 5, 43, 81):
    light_window(*sash(b+X*delta+Z*66-Y*7, 21, 53))
cog(b-X*39+Z*81-Y*17, 29)
brick = b-X*36-Y*11
for z in (17, 29, 41):
    block('Boiler grate', brick+Z*z, (42, 9, 5), ink, 1.6)
sign('B', 180, 302.4, 119)

section('32 · Cedar signal observatory')
c = works(1034, 224, 180, 117)
dome = c+Y*48+Z*118
lathe('Lantern tower', dome, [(82, 0), (80, 13), (70, 17), (70, 33), (73, 34)], ink, 24)
profile = [(78, 34), (75, 43), (69, 55), (58, 66), (43, 75), (27, 82), (12, 87)]
lathe('Enamel dome', dome, profile, verdigris, 32)
for i in range(16):
    v = X*cos(i*tau/16)+Y*sin(i*tau/16)
    sweep('Copper rib', [dome+v*r+Z*z for r, z in profile], 2.2, brass, 6)
    a = dome+v*69+Z*24
    block('Gallery lamp', a, (13, 8, 11), glass, .7, pi/2+i*tau/16)
for r, z in ((81, 6), (80, 34), (16, 87)):
    barrel('Dome cornice', dome+z*Z, r, 5, bright, n=32)
cage(dome+102*Z, 11)
pipe('Weather vane', dome+121*Z, dome+161*Z, 2, brass)
for delta in (-78, -40, 0, 40, 78):
    light_window(*sash(c+X*delta+Z*55-Y*8, 24, 55))
sign('C', 1020, 302.4, 119)

section('33 · Piers and the haulage drum')
for k in (-1, 1):
    x = 600+434*k
    p = V((x, 198, -38))
    block('Station bed', p, (232, 109, 64), ink, 4)
    for h, m in ((-19, iron), (8, rust), (18, brass)):
        block('Iron lip', p+Z*h, (238, 126, 7), m, 2)
    for side in (-1, 1):
        a = p+side*97*X-59*Y
        block('Pier', a-Z*46, (21, 22, 168), iron, 2)
        beam('Support bracket', a+21*Z, a-X*side*66-Z*32, 7, 10, brass, 1)
        stud(a-Y*12, 4.2)

# A rack and pinion winch. Its welded base, pinned hinges and rope reel
# distinguish the maintenance deck from the optical spans above.
p = ground(332, 475)
for h, dims, mat in [(5, (135, 56, 10), ink), (12, (127, 49, 6), brass), (17, (129, 53, 6), teal)]:
    block('Winch bed', p+Z*h, dims, mat, 2.6, .11)
centre = p+47*Z
barrel('Axle', centre, 9, 140, zinc, X, bevel=1)
for k in (-1, 1):
    shoe = p+k*X*48
    for j in (-1, 1):
        beam('A frame', shoe+j*Y*15+Z*18, shoe+Z*46, 9, 11, iron, 1)
    barrel('Journal', centre+X*k*48, 14, 14, brass, X, bevel=1.4)
    barrel('Drum head', centre+X*k*35, 23, 6, rust, X, n=20, bevel=1.6)
    barrel('Pin', centre+X*k*69, 7, 6, bright, X, n=8)
    for j in (-1, 1):
        stud(shoe+j*Y*15+Z*20, 2.7, Z)
for i in range(13):
    barrel('Cord', centre+X*(i-6)*5, 15, 5, brass if i % 3 else bark, X, bevel=.8)
cog(centre+X*50-Y*19, 21)
sweep('Return hawser', [centre-19*Y, p-29*Y+4*Z, p-69*Y+Z*1.5,
      p-79*Y-Z*5, p-83*Y-Z*15, p-83*Y-Z*170], 2.3, rust)

# The gated C3 receipt is a single envelope and an embossed check. The
# unoccupied tray remains visible while no reply has been verified.
section('34 · Cedar return')
tray = ground(953, 447)
block('Receiving shoe', tray+Z*3, (74, 46, 6), ink, 2)
block('Brass sole', tray+Z*7, (72, 44, 3), brass, 1.2)
block('Cable return', tray+Z*17, (62, 40, 19), teal, 3)
for i in (-1, 1):
    block('Angle', tray+Z*21+X*i*27, (7, 44, 28), rust, 1.5)
    stud(tray+Z*18+X*i*27-Y*22, 2.7)
block('Receipt slot', tray+Z*27, (48, 12, 3), black, 1)
block('Return catch', tray+Z*18-Y*21, (32, 5, 5), brass, 1.3)
section('C09_receipt')
collection.hide_render = collection.hide_viewport = True
p = tray+Z*42
block('Receipt', p, (45, 4, 33), ivory, 1.5)
for k in (-1, 1):
    beam('Fold', p-Y*3, p+X*k*22+Z*16-Y*3, 2, 2, rust)
dial(p-6*Y, 11, teal, 3)
beam('Verified', p-9*Y-X*7, p-9*Y-X*2-Z*5, 3, 3, ivory)
beam('Verified', p-9*Y-X*2-Z*5, p-9*Y+X*7+Z*6, 3, 3, ivory)

section('33 · Perimeter stays')
for k in (-1, 1):
    post = V((600+572*k, -32, -250))
    lathe('Rising main', post, [(31, 0), (30, 216), (21, 243), (21, 303), (14, 341),
          (14, 665), (19, 688), (19, 1050)], iron, 12)
    lathe('Bolted column socket', post+250*Z,
          [(35, -8), (34, 4), (28, 8), (25, 21), (21, 24)], ink, 12)
    barrel('Socket rim', post+Z*255, 34, 5, brass, bevel=1.25)
    for z in (189, 238, 291, 352, 523, 615, 644, 710):
        r = 35 if z < 250 else 26 if z <= 300 else 21
        a = post+Z*z
        barrel('Rising band', a, r, 17, rust, bevel=2)
        for v in (-.8, 0, .8):
            stud(a+r*(sin(v)*X-cos(v)*Y), 4, sin(v)*X-cos(v)*Y, bright)
    for j in range(2):
        sweep('Tension line', [post+Z*(579+j*52-201*t+350*t*t)-k*X*t*355+680*Y*t
               for t in (i/24 for i in range(25))], 3.2-j, ink)
    a = post+Z*636
    b = a-X*k*31
    beam('Bracket', a, b, 7, 9, brass, 1.5)
    beam('Strut', a-Z*57, b, 6, 6, iron, 1.4)
    pipe('Hanging chain', b, b-Z*30, 1.7, brass, 6)
    cage(b-Z*52, 15)


def frond(start, tip, width, mat, rib=True):
    """Lozenge leaves with a central fold, distinct faces and turned lips."""
    along = tip-start
    side = VIEW.cross(along).normalized()*width
    mid = along*.46+VIEW*width*.29
    pts = [V(), mid+side, along, mid-side, mid+VIEW*width*.61, mid-VIEW*width*.5]
    mesh('Hammered leaf', start, pts,
         [(0, 4, 1), (1, 4, 2), (2, 4, 3), (3, 4, 0),
          (0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 0, 5)], mat)
    if rib:
        sweep('Midrib', [start, start+pts[4], tip], [.95, 1.12, .36], bright, 4)
        sweep('Gilt rim', [start, start+pts[1], tip], [.86, .72, .34], brass, 4)


tree = section('40 · Spanning Tree')
section('Root plate', tree)
base = ground(600, 380)
lathe('Fluted pier', base, [(58, -340), (62, -193), (95, -27), (104, 0)], iron, 16, smooth=False)
for r, h, z, m in [(110, 6, 2, ink), (108, 7, 6, brass), (103, 7, 11, teal),
                   (98, 5, 16, bright), (94, 5, 18, ink)]:
    barrel('Tree well', base+z*Z, r, h, m, n=40, bevel=1.3)
for i in range(20):
    v = cos(i*tau/20)*X+sin(i*tau/20)*Y
    stud(base+92*v+20*Z, 3, Z)
section('Heartwood', tree)
lathe('Heartwood', base, [(83, 20), (61, 32), (46, 47), (40, 75),
      (45, 113), (57, 142), (43, 161), (34, 182), (22, 188)], elm, 18, smooth=False)
for i in range(12):
    theta = i*tau/12
    rings = [(84, 22, 0), (61, 29, -.12), (43, 44, -.21), (38, 67, -.15),
             (40, 90, .05), (44, 125, .28), (51, 148, .29), (39, 169, .18)]
    path = [base+r*(cos(theta+t)*X+sin(theta+t)*Y)+z*Z for r, z, t in rings]
    sweep('Sinuous root', path, [6, 11, 13, 9, 7, 8, 8, 5], bark if i % 2 else rust, 8)
    radial = cos(theta)*X+sin(theta)*Y
    sweep('Sap line', [p+radial*off for p, off in zip(path, (5, 10, 12, 9, 6, 8, 8, 5))],
          1.68, brass, 5)
for k in (-1, 1):
    for i, arc in enumerate([
        [(19, 0, 86), (43, -6, 128), (47, 1, 154), (57, 16, 179),
         (76, 22, 194), (84, 28, 207)],
        [(23, 1, 75), (49, 3, 111), (91, 5, 129), (129, 14, 138),
         (151, 11, 167), (153, 19, 191), (171, 19, 211)],
        [(32, -1, 91), (57, 0, 111), (102, -12, 102), (143, -24, 107),
         (182, -23, 134), (195, -20, 149)],
    ]):
        section(('West' if k < 0 else 'East') + ' · bough ' + str(i+1), tree)
        path = [base+V((x*k, depth, z)) for x, depth, z in arc]
        diameters = [21, 18, 14, 11, 6, 3] if len(arc) == 6 else [24, 20, 18, 13, 9, 6, 3]
        sweep('Lignified cable', path, diameters, bark if i == 1 else elm, 12)
        for delta, mat in ((.3, bright), (-.3, rust)):
            sweep('Conducting braid', [p+r*(Z*delta-Y*.94) for p, r in zip(path, diameters)],
                  [r*.16 for r in diameters], mat, 6)
        for j in (2, 4):
            v = (path[j+1]-path[j-1]).normalized()
            barrel('Limb socket', path[j], diameters[j]+2, 10, brass, v, bevel=1.7)
            barrel('Growth band', path[j], diameters[j]+3, 4, teal, v)
            stud(path[j]-(diameters[j]+3)*Y, 3.5)
        for j in range(2, len(path)):
            p = path[j]
            tip = path[min(j+1, len(path)-1)]
            theta = math.atan2(tip.z-p.z, (tip.x-p.x)*k)
            for l in (-1, 1):
                ang = theta + l*rng.uniform(.55, 1.35)
                v = X*k*cos(ang)+UP*sin(ang)
                length = rng.uniform(31, 49)
                u = p-Y*6
                frond(u, u+v*length+Y*rng.uniform(-13, 24), length*.25,
                      rng.choice([verdigris, leaf, water, leaf, teal]))
            if j == len(path)-1:
                frond(p, p+UP*35+X*k*21, 11, bright)
        if i == 2:
            p = path[4]+X*k*19
            sweep('Swan neck', [path[4], p+8*Z, p+12*X*k, p+X*k*12-Z*7], 2.6, brass)
            pipe('Bell chain', p+X*k*12-Z*7, p+X*k*12-Z*18, 1.35, bright)
            cage(p+X*k*12-Z*31, 8)

section('Observer · brow and face', tree)
p = base-Y*44+Z*116
for k in (-1, 1):
    for i in range(4):
        frond(p+X*k*(5+i*9)-Y*(13-i)+Z*(i*6-20), p+X*k*(16+i*13)-Y*12-Z*(63-i*13),
              10, (brass, bark, brass, teal)[i])
    centre = p+X*k*23
    for r, d, m in [(25, 0, ink), (22, 5, brass), (19, 7, teal), (16, 10, bright),
                    (13, 12, ink), (11.5, 14, glass)]:
        dial(centre-Y*d, r, m, 6)
    dial(centre-Y*16-X*k*2-Z*1.5, 6.8, black, 5)
    dial(centre-Y*19-X*(2*k+2)-Z*1.5+Z*4, 2.6, globe, 3, 10)
    v = centre-Y*16
    sweep('Expressive brow', [v-X*k*21+Z*16, v-X*k*9+Z*23, v+X*k*8+Z*25,
          v+X*k*18+Z*22, v+X*k*37+Z*37], [5, 7, 8, 7, 1], brass)
    for j in range(3):
        a = centre+X*k*8+Z*(13+j*6)
        frond(a, a+X*k*(46-j*11)+Z*(21+j*12), 11, (water, teal, brass)[j])
    for j in range(2):
        a = p-Y*21-Z*(15+4*j)
        frond(a, a+X*k*(44+j*3)-Z*(22-26*j), 8, bright if j else brass)
frond(p-Y*20+Z*12, p-Y*24-Z*21, 10, brass)
sweep('Carved smile', [p-Y*18-Z*25+X*-15, p-Y*19-Z*30+X*-7,
      p-Y*20-Z*31, p-Y*19-Z*29+X*8, p-Y*18-Z*24+X*15], 2.65, black)
for i in range(-2, 3):
    q = p+Z*27-Y*8
    frond(q, q+X*i*21+Z*(65-abs(i)*10)+Y*18, 13, water if i % 2 else leaf)
dial(p+Z*32-Y*13, 12, brass, 5, 8)
dial(p+Z*32-Y*18, 8, glass, 6, 8)

for code, p in ends.items():
    section('C09_branch_' + code, tree)
    # Independent leaf sockets and paired hoods for the six report buttons.
    for k in (-1, 1):
        q = p+X*k*43
        barrel('Leaf hinge', q+Y*8, 19, 14, ink, -Y, n=14, bevel=2)
        barrel('Pin', q-Y*1, 13, 5, brass, -Y, n=10, bevel=1.6)
        frond(q-Y*5-Z*5, q+X*k*21+UP*23, 9, verdigris)
        frond(q-Y*3-Z*4, q+X*k*10-UP*24, 7.5, bright)
    for h, w, d, m in [(55, 108, 9, ink), (50, 104, 6, brass), (48, 99, 3, teal)]:
        block('Report case', p+Y*d, (w, 9, h), m, 4)
    stem = p+Y*11
    foot = V((p.x, stem.y, 0))
    pipe('Root pipe', foot, stem, 8, rust)
    barrel('Fixed foot', foot+Z*6, 15, 12, teal, bevel=2.5)
    barrel('Deck fitting', foot+Z*11, 15, 3, bright)
    barrel('Lock', stem-Z*29, 11, 6, brass, bevel=1.2)

lines = section('50 · Overhead lines')
# The occupied state is supplied by the observed endpoint pair. Four physical
# routes supply the normal three-link arrangement or the unbundled two.
routes = {'AB': ('B1', 'A1'), 'AC': ('A2', 'C1'), 'BC': ('B2', 'C2'), 'A1C2': ('A1', 'C2')}
for name, (u, v) in routes.items():
    a, b = ends[u], ends[v]
    def conductor(t):
        if name == 'A1C2':
            # The transfer lead is slung forward of the crown. At the two
            # ends it returns to the exact same sockets as the normal set.
            row = 134 + 91*(1-(1-t)**4) + 124*t**4
            depth = a.y*(1-t)**10+b.y*t**7-79*(1-(1-t)**5)*(1-t**5)
            return face(a.x*(1-t)+b.x*t, row, depth)
        if name == 'BC':
            # Shoulder over both landings to keep the deck and cast clear.
            depth = 47-280*t*(1-t)
            return face(a.x*(1-t)+b.x*t, 349+14*sin(pi*t)-34*sin(tau*t)**2, depth)
        return (1-t)*a+t*b + 190*t*(1-t)*Z

    path = [conductor(t/36) for t in range(37)]
    section('C09_span_'+name, lines)
    # Raise the rail along the visible, outer surface of the pipe even
    # where the crossed lead turns from the clock tower toward the camera.
    outward = []
    for i, p in enumerate(path):
        v = (path[min(i+1, 36)]-path[max(0, i-1)]).normalized()
        outward.append((VIEW-v*VIEW.dot(v)).normalized())
    for radius, lift, mat in [(11.8, 0, ink), (9, 5, brass), (7, 8, ink)]:
        sweep('Conduit', [p+v*lift for p, v in zip(path, outward)], radius, mat)
    for i in range(3, 35, 5):
        q = path[i]
        tangent = path[i+1]-path[i-1]
        barrel('Clasp', q, 15, 9, rust, tangent, bevel=1.2)
        barrel('Brace', q, 15.5, 3, bright, tangent)
    section('C09_lit_'+name, lines)
    sweep('Signal core', [p+v*16 for p, v in zip(path, outward)], 4, glass, 6)
    section('C09_down_'+name, lines)
    collection.hide_render = collection.hide_viewport = True
    for i in range(0, 36, 2):
        pipe('No carrier', path[i]+16*outward[i], path[i+1]+16*outward[i+1], 3.6, zinc, 6)
    section('C09_transit_'+name, lines)
    for i in range(1, 36, 2):
        p = path[i]+outward[i]*20
        barrel('Transit bead', p, 2.65, 3.6, ink, VIEW, n=6)
    if name in ('BC', 'A1C2'):
        collection.hide_render = collection.hide_viewport = True
    if name == 'A1C2':
        for prefix in ('span', 'lit'):
            inactive = bpy.data.collections['C09_'+prefix+'_'+name]
            inactive.hide_render = inactive.hide_viewport = True

# The existing apprentice and Photon are removable scale references. Their
# untouched shared GLBs play in the browser, so the room export contains
# only the new folded scarf, lenses and worn satchel fittings.
section('C09_tailoring')
standing = bpy.data.objects['C09_walk_entry'].location*60+X*600
heading = Quaternion(Z, -.36)
def local(x, y, z):
    return standing+heading @ V((x, y, z))


p = local(0, 0, 79.8)
for z, r, h, m in [(-2, 12, 6, cloth), (1, 12.5, 5, scarf), (3, 11.5, 2.2, bright)]:
    barrel('Knitted collar', p+z*Z, r, h, m, n=16, bevel=.74)
# A folded swallowtail running clear of the left forearm.
ribbon = [(-7, 2, 82), (-18, 2, 79), (-29, 5, 79.5), (-39, 3, 84), (-50, 1, 83)]
for i, m in enumerate((scarf, cloth, scarf)):
    pts = []
    for j, (x, y, z) in enumerate(ribbon):
        scallop = (8 if i == 1 else -4) if j == 4 else 0
        pts.extend([local(x+scallop, y+i*2-.8, z-i*5)-p,
                    local(x+scallop, y+i*2+1.2, z-i*5-6)-p])
    silk = mesh('Folded tail', p, pts, [(2*j, 2*j+1, 2*j+3, 2*j+2) for j in range(4)], m)
    silk.modifiers.new('Woven thickness', 'SOLIDIFY').thickness = .019
    if i == 0:
        sweep('Stitched hem', [p+u for u in pts[::2]], .68, bright, 5)
for k in (-1, 1):
    lens = local(k*4.4, -8.75, 100.4)
    barrel('Brass bezel', lens, 4.25, 2.1, bright, heading @ -Y, n=12)
    barrel('Goggle lens', lens-heading @ Y*1.15, 3.1, 1.6, water, heading @ -Y, n=12)
    stud(lens-heading @ Y*2+Z*1.1-X*.9, .94, heading @ -Y, ivory)
block('Folding case', local(16, -4, 55), (17, 13, 14), elm, 2, -.36)
block('Satchel flap', local(16, -7, 60), (18, 10, 7), bark, 1, -.36)
for k in (-1, 1):
    block('Leather keeper', local(16+4*k, -12, 56), (2.6, 1.6, 11), rust, .5, -.36)
    block('Fastener', local(16+4*k, -13, 56), (3, 1.6, 4), bright, .5, -.36)

preview = section('99 · Cast for scale · excluded from bake')
for actor in ('CH01', 'CH03'):
    file = root.parents[3]/'public/assets/models'/(actor+'.glb')
    # Blender may evaluate the first imported walk clip immediately.
    # Reinstate the shared GLB's neutral pose after removing its animation.
    glb = file.read_bytes()
    length = int.from_bytes(glb[12:16], 'little')
    nodes = {n['name']: n for n in json.loads(glb[20:20+length])['nodes']}
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.import_scene.gltf(filepath=str(file), import_select_created_objects=True)
    for imported in bpy.context.selected_objects:
        imported.animation_data_clear()
        node = nodes[imported.name]
        x, y, z = node.get('translation', (0, 0, 0))
        imported.location = (x, -z, y)
        x, y, z, w = node.get('rotation', (0, 0, 0, 1))
        imported.rotation_mode = 'QUATERNION'
        imported.rotation_quaternion = (w, x, -z, y)
        x, y, z = node.get('scale', (1, 1, 1))
        imported.scale = (x, z, y)
        for group in list(imported.users_collection):
            group.objects.unlink(imported)
        preview.objects.link(imported)
        if not imported.parent:
            imported.location = metres(standing)
            imported.rotation_mode = 'XYZ'
            imported.rotation_euler.z = -.36 if actor == 'CH01' else -.37
            if actor == 'CH03':
                imported.location = bpy.data.objects['C09_photon_entry'].location
bpy.ops.object.select_all(action='DESELECT')

# Open to the registered shot. No scripts, addons or external dependencies
# are embedded in the editable source.
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.region_3d.view_perspective = 'CAMERA'
            space.overlay.show_overlays = False
            space.shading.color_type = 'MATERIAL'
            space.shading.light = 'STUDIO'
            space.shading.show_cavity = True
            space.shading.cavity_type = 'BOTH'
            space.shading.show_shadows = True
bpy.context.preferences.filepaths.save_version = 0
print('Saving', len(bpy.data.objects), 'objects', flush=True)
bpy.ops.wm.save_as_mainfile(filepath=str(root/'canopy.blend'), compress=True)
