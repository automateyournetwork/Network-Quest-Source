# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Drawing and articulation tools for original Iron City figures.

The native origin for each figure is the survey pin in its furnished room.
A drawing unit is 1/60 metre. X runs right, Z up and Y away from the player.
U and N follow the plane of the registered 29° orthographic camera.
"""
from math import cos, sin, tau, pi, radians
from mathutils import Matrix, Vector as V
import bpy

X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
U = Y*sin(radians(29)) + Z*cos(radians(29))
N = Z*sin(radians(29)) - Y*cos(radians(29))
unit = 60
sides = (-1, 1)


def linear(hex_value):
    def channel(x):
        v = int(x, 16) / 255
        return v / 12.92 if v <= .04045 else ((v+.055) / 1.055)**2.4
    return tuple(channel(hex_value[i:i+2]) for i in (0, 2, 4))


def finish(title, rgb, metal=.1, rough=.48, glow=0):
    mat = bpy.data.materials.new(title)
    mat.diffuse_color = (*linear(rgb), 1)
    mat.metallic = metal
    mat.roughness = rough
    mat['glow'] = glow
    surface = mat.node_tree.nodes.get('Principled BSDF')
    surface.inputs['Base Color'].default_value = mat.diffuse_color
    surface.inputs['Metallic'].default_value = metal
    surface.inputs['Roughness'].default_value = rough
    if glow:
        surface.inputs['Emission Color'].default_value = mat.diffuse_color
        surface.inputs['Emission Strength'].default_value = glow
    return mat


def palette():
    global midnight, ink, iron, brass, gold, walnut, teal, peacock, silver, milk
    global amber, wick, wax, silk, mint, ivory, parchment, sky, copper, dark
    midnight = finish('Midnight wool', '0d2931')
    ink = finish('Ink', '100e19', .06, .36)
    iron = finish('Gunmetal', '324958', .71, .28)
    brass = finish('Hammered brass', 'ba6930', .67, .36)
    gold = finish('Burnished edges', 'efb66e', .68, .24, .13)
    walnut = finish('Walnut desk', '642a1f')
    teal = finish('Petrol oilskin', '156068', .17, .33)
    peacock = finish('Heron blue', '288e93', .18, .31)
    silver = finish('Nacre', 'd7caae', .21, .34)
    milk = finish('Porcelain', 'fff7dc', .14, .25, .24)
    amber = finish('Sun in amber', 'ffaf28', .16, .2, .86)
    wick = finish('Work light', 'fff5b8', .13, .21, 1.5)
    wax = finish('Vermilion wax', 'ba2e1c', .18, .29, .08)
    silk = finish('Marigold silk', 'f24f16', .11, .41, .19)
    mint = finish('Signal glass', '6ef7cc', .25, .15, .6)
    ivory = finish('Book edges', 'fff0cb', .05, .56)
    parchment = finish('Parchment', 'f0bf7c', .02, .68)
    sky = finish('Backlit glass', '359d9b', .4, .15, .34)
    copper = finish('Copper seam', 'dd7232', .64, .27)
    dark = finish('Contact shade', '07131d', .01, 1)
    dark.diffuse_color = (*dark.diffuse_color[:3], .53)
    tree = dark.node_tree
    fade = tree.nodes.new('ShaderNodeVertexColor')
    fade.layer_name = 'Falloff'
    tree.links.new(fade.outputs['Alpha'], tree.nodes.get('Principled BSDF').inputs['Alpha'])


def collection(name):
    group = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(group)
    return group


def begin(code, origin):
    global pins, joints, drawing, tag, base, active
    tag, base = code, origin.copy()
    pins = collection('01 · Hinges and pose handles')
    joints = {}
    joint('body', V(), None)
    palette()


def joint(label, centre, parent='body'):
    global active, drawing
    assert label not in joints
    handle = bpy.data.objects.new(tag+'_'+label, None)
    handle.empty_display_type = 'PLAIN_AXES'
    handle.empty_display_size = .16
    pins.objects.link(handle)
    handle['pivot'] = list(centre)
    handle['joint'] = label
    if parent:
        handle.parent = joints[parent]
        handle.location = (centre - V(handle.parent['pivot'])) / unit
    else:
        handle.location = base
    joints[label] = handle
    active = handle
    drawing = collection('%02d · %s' % (len(joints)+1, label.replace('_', ' ').capitalize()))


def part(name, centre, vertices, faces, mat, smooth=False, bevel=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata([V(v)/unit for v in vertices], [], faces)
    data.materials.append(mat)
    if smooth:
        data.shade_smooth()
    item = bpy.data.objects.new(name, data)
    drawing.objects.link(item)
    item.parent = active
    item.location = (centre - V(active['pivot']))/unit
    item['performer'] = tag
    if bevel:
        edge = item.modifiers.new('Rounded return', 'BEVEL')
        edge.width = bevel/unit
        edge.segments = 2
        edge.harden_normals = True
    return item


def box(name, p, dims, mat, bevel=0, tilt=0, lean=0):
    x, y, z = V(dims)*.5
    vertices = [(a, b, c) for c in (-z, z) for a, b in ((-x, -y), (x, -y), (x, y), (-x, y))]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7)] + [(i, (i+1)%4, 4+(i+1)%4, i+4) for i in range(4)]
    obj = part(name, p, vertices, faces, mat, bevel=bevel)
    obj.rotation_euler = (tilt, lean, 0)
    return obj


def rings(points, n, caps=True):
    limit = len(points)-n
    sides = [(i+j, i+(j+1)%n, i+(j+1)%n+n, i+j+n) for i in range(0, limit, n) for j in range(n)]
    return sides + ([tuple(reversed(range(n))), tuple(range(limit, limit+n))] if caps else [])


def turn(name, p, profile, mat, n=18, axis=Z, depth=1):
    spin = Z.rotation_difference(axis.normalized())
    vs = [spin @ V((r*cos(tau*i/n), depth*r*sin(tau*i/n), z))
          for r, z in profile for i in range(n)]
    obj = part(name, p, vs, rings(vs, n), mat, True)
    for cap in obj.data.polygons[-2:]:
        cap.use_smooth = False
    return obj


def button(name, p, r, thickness, mat, axis=N, n=16):
    h = thickness*.5
    edge = min(.26*thickness, .23*r, 1.4)
    return turn(name, p, [(r-edge, -h), (r, edge-h), (r, h-edge), (r-edge, h)], mat, n, axis)


def orb(name, p, radii, mat, n=14, steps=9, tilt=0, lean=0):
    rx, ry, rz = radii
    vs = [V((rx*cos(tau*i/n)*sin(pi*j/steps), ry*sin(tau*i/n)*sin(pi*j/steps), -rz*cos(pi*j/steps)))
          for j in range(1, steps) for i in range(n)]
    hi = len(vs)-n
    fs = rings(vs, n, False)
    vs.extend([-Z*rz, Z*rz])
    for i in range(n):
        fs += [(i, len(vs)-2, (i+1)%n), (hi+i, hi+(i+1)%n, len(vs)-1)]
    obj = part(name, p, vs, fs, mat, True)
    obj.rotation_euler = (tilt, lean, 0)
    return obj


def sweep(name, points, radius, mat, n=7):
    """A capped sweep with parallel-transported rings and optional taper."""
    vs, a = [], None
    for i, point in enumerate(points):
        d = (points[min(i+1, len(points)-1)]-points[max(i-1, 0)]).normalized()
        a = (d.orthogonal() if a is None else a-a.dot(d)*d).normalized()
        b = d.cross(a)
        r = radius[i] if isinstance(radius, (tuple, list)) else radius
        vs += [point-points[0]+r*(a*cos(tau*j/n)+b*sin(tau*j/n)) for j in range(n)]
    return part(name, points[0], vs, rings(vs, n), mat, True)


def arc(name, p, rx, ry, r, mat, start=0, end=tau, a=X, b=U, steps=30):
    """A rolled rim or a segment of braid, with a continuous curved return."""
    full = abs(end-start-tau) < .00001
    angles = [start+(end-start)*i/steps for i in range(steps+int(not full))]
    norm = a.cross(b).normalized()
    points = []
    for t in angles:
        centre = a*rx*cos(t) + b*ry*sin(t)
        outward = (a*ry*cos(t)+b*rx*sin(t)).normalized()
        points.extend(centre+r*(outward*cos(tau*i/7)-norm*sin(tau*i/7)) for i in range(7))
    faces = rings(points, 7, not full)
    if full:
        k = len(points)-7
        faces += [(k+i, k+(i+1)%7, (i+1)%7, i) for i in range(7)]
    return part(name, p, points, faces, mat, True)


def relief(name, p, outline, depth, mat, bevel=.5):
    """Closed front-facing enamel plate in the camera's X/U plane."""
    size = len(outline)
    assert all(len(item) == 2 for item in outline)
    if sum(x*outline[(i+1)%size][1]-y*outline[(i+1)%size][0] for i, (x, y) in enumerate(outline)) < 0:
        outline = list(reversed(outline))
    vs = [x*X+y*U+N*z for z in (-depth/2, depth/2) for x, y in outline]
    return part(name, p, vs, rings(vs, size), mat, bevel=bevel)


def patch(name, p, rx, ry, density=.8):
    """Small transparent contact under the soles, carried by the same mount."""
    n = 24
    vs = [V()] + [r*(X*rx*cos(i*tau/n)+Y*ry*sin(i*tau/n))
                  for r in (.35, .68, 1) for i in range(n)]
    fs = [(0, 1+i, 1+(i+1)%n) for i in range(n)]
    fs.extend((1+a, 1+d, 1+c, 1+b) for a, b, c, d in rings(vs[1:], n, False))
    patch = part(name, p, vs, fs, dark)
    patch['contact'] = True
    fade = patch.data.color_attributes.new(name='Falloff', type='FLOAT_COLOR', domain='POINT')
    for i, v in enumerate(fade.data):
        v.color = (1, 1, 1, density*(1 if not i else [.9, .33, 0][(i-1)//n]))


def eye(p, r, direction, rim, colour=None):
    colour = colour or ink
    orb('Waterline', p, (1.12*r, .8*r, r), rim, 16, 10)
    orb('Iris', p+r*(N*.48+X*direction*.09), (.91*r, .73*r, .94*r), colour, 16, 10)
    orb('Jet pupil', p+r*(N*.91+X*direction*.16), (.71*r, .48*r, .7*r), ink, 14)
    orb('Lamplight', p+r*(N*1.31-X*.2+U*.28), (r*.29,)*3, wick, 8, 6)
    orb('Lower glint', p+r*(N*1.29+X*.36-U*.35), (r*.12,)*3, mint, 7, 5)


def program(actions):
    """Key joint angles, in degrees, on independent 19-frame strips."""
    scene = bpy.context.scene
    scene.render.fps = 24
    scene.frame_start = 1
    scene.frame_end = len(actions)*20-1
    scene['actions'] = list(actions)
    for i, (label, poses) in enumerate(actions.items()):
        start = 1+20*i
        scene.timeline_markers.new(label, frame=start)
        for name in poses:
            assert name in joints, name
        for name, hinge in joints.items():
            if name == 'body':
                continue
            middle, end = poses.get(name, [(0, 0, 0)]*2)
            for time, angles in ((0, (0, 0, 0)), (8, middle), (18, end)):
                hinge.rotation_euler = [radians(value) for value in angles]
                hinge.keyframe_insert('rotation_euler', frame=start+time)
    scene.frame_set(1)
