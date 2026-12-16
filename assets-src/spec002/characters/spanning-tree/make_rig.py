# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Rig the original, editable T062 witness inside a copy of the registered set.

Run in a disposable Blender process. This replaces rig.blend at this script's
location. The source room and the other actors' production files are read-only.
All distances in the shop drawing are sixtieths of a metre.
"""
from pathlib import Path
from math import sin, cos, tau, radians
from hashlib import sha256

import bpy
from mathutils import Vector, Quaternion

base = Path(__file__).resolve().parent
original = base.parents[1] / 'rooms/C09/canopy.blend'
destination = base / 'rig.blend'
bpy.ops.wm.open_mainfile(filepath=str(original), load_ui=False, use_scripts=False)
scene = bpy.context.scene
assert scene.camera.name == 'C09_camera' and scene['assetId'] == 'spec002:C09'
scene.name = 'C09 · The witness at Cedar'
scene['assetId'] = 'spec002:spanning-tree'
scene['parentSourceSHA256'] = sha256(original.read_bytes()).hexdigest()
scene['production_status'] = 'T064 · presentation only · depends on actual observations'
scene['scope'] = 'One Tree. Room, six fixed sockets, apprentice and Photon are registration guides.'
scene.render.fps = 24
scene.render.fps_base = 1.0
scene.frame_start, scene.frame_end = 1, 121
scene.timeline_markers.clear()
for frame, name in ((1, 'Listen'), (25, 'Loss'), (49, 'Settle'), (73, 'Probe'),
                    (97, 'Return'), (121, 'Receipt')):
    scene.timeline_markers.new(name, frame=frame)

v = Vector
X, Y, Z = (v(a) for a in ((1, 0, 0), (0, 1, 0), (0, 0, 1)))
camera = scene.camera
toward = camera.matrix_world.to_3x3().col[2]
up = camera.matrix_world.to_3x3().col[1]
root = bpy.data.objects['Heartwood'].location * 60
p = root - Y * 44 + Z * 116

def section(name, parent):
    coll = bpy.data.collections.new(name)
    parent.children.link(coll)
    return coll


tree = bpy.data.collections['40 · Spanning Tree']
work = section('41 · The witness movement', scene.collection)
stamp = section('01 · Reply frond', work)
ink_a = section('02 · Via Alder', work)
ink_b = section('03 · From Birch', work)
ink_b.hide_render = True
bones = bpy.data.armatures.new('The witness · C09')
rig = bpy.data.objects.new('C09_arboreal', bones)
work.objects.link(rig)
rig.show_in_front = True
bones.display_type = 'STICK'
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
# The original brass tips landed behind A1 and A2 at full reach. Rake
# the high branches below both registered sockets, shortening the upper
# profile while leaving branch shoulders, lamps and their contacts fixed.
def clear_tip(point):
    y = 270 - (point-camera.location).dot(up)*60
    return point - up*(max(0, 259-y)*.325/60)


for coll in tree.children:
    if 'bough' not in coll.name or coll.name.endswith('3'):
        continue
    for obj in coll.objects:
        assert obj.type == 'MESH' and obj.data.users == 1
        home = clear_tip(obj.location)
        for vertex in obj.data.vertices:
            position = obj.matrix_world @ vertex.co
            vertex.co = obj.matrix_world.to_3x3().inverted() @ (clear_tip(position)-home)
        obj.location = home
        obj.data.update()
bpy.context.view_layer.update()
bpy.ops.object.mode_set(mode='EDIT')


def pivot(name, hub, tip, parent='Pedestal'):
    joint = bones.edit_bones.new(name)
    joint.head, joint.tail = hub / 60, tip / 60
    if parent:
        joint.parent = bones.edit_bones[parent]
    return joint


pivot('Pedestal', root, root + 79*Z, None)
pivot('Mask', p, p + Z*38)
pivot('Crown', p + 27*Z - 8*Y, p + Z*86, 'Mask')
# Mask and brows are articulated components of the brass clock face.
for k, side in ((-1, 'W'), (1, 'E')):
    centre = p + X*k*23
    pivot('Pupil_'+side, centre - Y*16, centre - Y*32, 'Mask')
    pivot('Brow_'+side, centre - Y*16 + Z*20, centre - Y*16 + Z*31 + X*k*36, 'Mask')
    pivot('Whisker_'+side, p - Y*21 - Z*16, p - Y*21 - Z*24 + X*k*46, 'Mask')
    for index in range(1, 4):
        coll = tree.children[('West' if k == -1 else 'East') + ' · bough ' + str(index)]
        hull = next(o for o in coll.objects if o.name.startswith('Lignified cable'))
        # A pair of rigid cuffs surround the original sweep's flexing elbow.
        def at(i):
            points = [hull.matrix_world @ a.co for a in hull.data.vertices[i*12:i*12+12]]
            return sum(points, v()) * (60 / len(points))

        if index < 3:
            pivot('Arm_'+side+str(index), at(0), at(2))
            pivot('Wrist_'+side+str(index), at(2), at(len(hull.data.vertices)//12-1),
                  'Arm_'+side+str(index))
        else:
            # Lanterns remain plumb. Only the two clusters above them swivel.
            for i in (4, 5):
                q = at(i) - 6*Y
                pivot('Fan_'+side+str(i), q, q + 20*up + 15*k*X)

# A folded leaf opens at the jewel above the Tree's eyes.
bud = p + 38*Z - 21*Y
pivot('Bud', bud, bud + 68*up, 'Mask')
bpy.ops.object.mode_set(mode='OBJECT')
bpy.context.view_layer.update()


def weight(obj, driver, fade=None, stride=0):
    """Bind rigid fittings or blend the rings through a covered elbow."""
    obj['actor'] = 'spec002:spanning-tree'
    group = obj.vertex_groups.new(name=driver)
    if fade:
        outer = obj.vertex_groups.new(name=fade)
        for vertex in obj.data.vertices:
            ring = vertex.index // stride
            amount = (0, 0, .5)[ring] if ring < 3 else 1
            if amount < 1:
                group.add([vertex.index], 1-amount, 'REPLACE')
            if amount:
                outer.add([vertex.index], amount, 'REPLACE')
    else:
        group.add(range(len(obj.data.vertices)), 1, 'REPLACE')
    mod = obj.modifiers.new('Clockwork · C09', 'ARMATURE')
    mod.object = rig
    mod.use_vertex_groups = True
    mod.use_bone_envelopes = False


for coll in tree.children:
    if coll.name.startswith('C09_branch_'):
        continue  # Socket and pipe are fixed to the deck, not to the actor.
    if 'bough' in coll.name:
        side = coll.name[0]
        digit = coll.name[-1]
        suffix = side + digit
        fans = []
        if digit == '3':
            for i in (4, 5):
                name = 'Fan_'+side+str(i)
                fans.append((name, bones.bones[name].head_local*60))
    for obj in coll.objects:
        if obj.type != 'MESH':
            continue
        name = obj.name.split('.')[0]
        target = 'Pedestal'
        if 'bough' in coll.name:
            if digit != '3':
                target = 'Wrist_'+suffix
                if name in ('Conducting braid', 'Lignified cable'):
                    weight(obj, 'Arm_'+suffix, target, 6 if name == 'Conducting braid' else 12)
                    continue
            elif name in ('Hammered leaf', 'Midrib', 'Gilt rim'):
                for joint, point in fans:
                    if (obj.location*60 - point).length < .03:
                        target = joint
        elif coll.name.startswith('Observer'):
            target = 'Mask'
            side = 'W' if obj.location.x < 0 else 'E'
            finish = obj.data.materials[0].name
            if name == 'Machined disc' and finish in ('Lampblack and pitch', 'Milk glass'):
                target = 'Pupil_'+side
            elif name == 'Expressive brow':
                target = 'Brow_'+side
            elif name in ('Hammered leaf', 'Midrib', 'Gilt rim'):
                if (obj.location*60-(p+27*Z-8*Y)).length < .03:
                    target = 'Crown'
                elif abs(obj.location.x) < .001 and abs(obj.location.y*60-(p.y-21)) < .03:
                    xs = [(obj.matrix_world @ a.co).x for a in obj.data.vertices]
                    target = 'Whisker_'+('W' if sum(xs) < 0 else 'E')
        weight(obj, target)

# The reply frond has a brass edge, an enamel inset and separate raised
# letter punches. Its two inserts are genuine variants for the two receipts.
def shape(collection, title, points, material, thickness, height, bevel, driver='Bud'):
    corners = [bud + X*x + up*y + toward*(height+depth)
               for depth in (-thickness/2, thickness/2) for x, y in points]
    count = len(points)
    sides = [(i, (i+1) % count, (i+1) % count+count, i+count) for i in range(count)]
    top = tuple(range(count, count*2))
    bottom = tuple(reversed(range(count)))
    # Keep the cap normals facing the camera regardless of outline winding.
    area = sum(x*points[(i+1) % count][1] - y*points[(i+1) % count][0]
               for i, (x, y) in enumerate(points))
    mesh = bpy.data.meshes.new(title)
    faces = [bottom, top, *sides]
    mesh.from_pydata([(point-bud)/60 for point in corners], [],
                     faces if area > 0 else [tuple(reversed(f)) for f in faces])
    mesh.materials.append(bpy.data.materials[material])
    obj = bpy.data.objects.new(title, mesh)
    obj.location = bud / 60
    collection.objects.link(obj)
    if bevel:
        mod = obj.modifiers.new('Rolled edge', 'BEVEL')
        mod.width, mod.segments = bevel/60, (2 if bevel > .5 else 1)
    weight(obj, driver)
    return obj


def line(collection, name, a, b, width, surface, distance):
    dx, dy = b[0]-a[0], b[1]-a[1]
    h = .5*width / (dx*dx+dy*dy)**.5
    u = v((dx*h, dy*h))
    w = v((dy*h, -dx*h))
    shape(collection, name, (v(a)-u+w, v(b)+u+w, v(b)+u-w, v(a)-u-w), surface,
          1.65, distance, .35)


def ring(x, y, radius):
    return [(x+radius*cos(i*tau/16), y+radius*sin(i*tau/16)) for i in range(16)]


edge, gold, green, dark, ivory = ('Hand-burnished edges', 'Spun brass', 'Teal enamel',
                                  'Blackened rivet iron', 'Ivory indices')
shape(stamp, 'Twinned stem', [(-5, -7), (6, -7), (3, 19), (12, 47), (-11, 47), (-3, 19)],
      gold, 6, 0, 1.15)
shape(stamp, 'C09 seal collar', ring(0, 9, 7), dark, 4, 5, 1.1)
shape(stamp, 'C09 seal pin', ring(0, 9, 4), edge, 3, 8, .7)
contour = [(-96, -5), (-83, 7), (-82, 11), (-60, 19), (-64, 23), (-30, 26),
           (-14, 31), (8, 32), (45, 28), (41, 25), (76, 21), (73, 17),
           (102, 14), (93, 3), (82, -5), (84, -8), (61, -20), (44, -20),
           (46, -24), (21, -29), (3, -31), (-19, -29), (-25, -26), (-53, -24),
           (-50, -21), (-74, -18)]
for name, scale, y, finish, depth, thickness, lip in (
        ('Reinforced leaf back', 1.03, 51, dark, -1, 7, 1.4),
        ('Turned brass margin', 1., 52, edge, 3, 5, 1.1),
        ('Dipped enamel', .914, 52, green, 5, 3, .8),
        ('Ink ground', .815, 52, 'Lampblack and pitch', 7, 2, .7)):
    shape(stamp, name, [(x*scale, y+z*scale) for x, z in contour], finish, thickness, depth, lip)
for k in (-1, 1):
    for i in range(3):
        line(stamp, 'Gilded vein', (k*(6+12*i), 33+i), (k*(20+12*i), 31+i),
             1.15, gold, 8.7)
    line(stamp, 'Gilded vein', (k*25, 72), (k*7, 74), 1.5, gold, 8.7)
shape(stamp, 'Inspection mark', ring(65, 54, 13), gold, 3, 8.6, .75)
shape(stamp, 'Wax', ring(65, 54, 11), 'Polished holly', 3, 10.5, .8)
for a, b in (((59, 54), (63, 50)), ((63, 50), (71, 59))):
    line(stamp, 'Reply check', a, b, 3.1, ivory, 12.8)

letters = {
    'A': [[(-6, -8), (0, 8), (6, -8)], [(-4, -2), (4, -2)]],
    'B': [[(-5, -8), (-5, 8), (2, 8), (5, 6), (5, 3), (2, 0), (-5, 0)],
          [(2, 0), (5, -3), (5, -6), (2, -8), (-5, -8)]],
    'C': [[(5, -6), (2, -8), (-3, -8), (-6, -5), (-6, 5), (-3, 8), (2, 8), (5, 6)]],
    '>': [[(-7, 0), (6, 0)], [(1, 5), (6, 0), (1, -5)]],
}
for paper, route in ((ink_a, 'A>B>C'), (ink_b, 'B>C')):
    for i, glyph in enumerate(route):
        at = -8 + 22*(i-len(route)//2)
        for stroke in letters[glyph]:
            for (x0, y0), (x1, y1) in zip(stroke, stroke[1:]):
                line(paper, 'Die · '+glyph, (at+x0, 52+y0), (at+x1, 52+y1),
                     2.4 if glyph == '>' else 3, ivory, 10)
for o in ink_b.objects:
    o.hide_set(True)

# Values are camera-relative. A delayed twitch at the wrist and elastic
# return place the leaf tips a beat behind the heavy proximal brass.
#                 gaze, gaze up, roll, spread, rise, brow W, brow E, smile, growth
rests = [
    (0, 0, 0, 0, 0, 0, 0, 0, .005),
    (3, -1, 3, 2, 1, 0, 11, 4, .005),
    (0, 3, -3, -4, -4, -11, -9, -6, .005),
    (-3, 0, -2, 2, 1, 7, 2, 2, .005),
    (-2, 2, 1, 4, 1, 9, 9, 0, .005),
    (2, 2, -1, 6, 5, 12, 12, 8, 1),
]


def set_joint(name, frame, turn=0, shift=None, scale=1, nod=0):
    joint = rig.pose.bones[name]
    basis = joint.bone.matrix_local.to_quaternion()
    q = Quaternion(toward, radians(turn)) @ Quaternion(X, radians(nod))
    joint.rotation_mode = 'QUATERNION'
    joint.rotation_quaternion = basis.inverted() @ q @ basis
    joint.location = basis.inverted() @ ((shift if shift is not None else v())/60)
    joint.scale = (scale, scale, scale)
    for prop in ('rotation_quaternion', 'location', 'scale'):
        joint.keyframe_insert(data_path=prop, frame=frame, group=name)


for part in range(5):
    a, b = rests[part:part+2]
    # The top leaves catch the air, then settle back on their stops.
    for elapsed, blend, recoil, late in ((0, 0, 0, 0), (4, .08, -.5, -.18),
                                         (10, .74, .8, .27), (15, 1.05, .3, 1.1),
                                         (19, .96, -.18, .93), (24, 1, 0, 1)):
        frame = 1 + part*24 + elapsed
        dx, dy, roll, spread, rise, left, right, smile, growth = [
            m+(n-m)*blend for m, n in zip(a, b)]
        set_joint('Mask', frame, roll+1.7*recoil, up*(rise+2.4*recoil), nod=3*recoil)
        set_joint('Crown', frame, 1.6*spread+7*recoil)
        set_joint('Bud', frame, (1-growth)*-20 - roll,
                  scale=growth, nod=(1-growth)*56)
        for k, side in ((-1, 'W'), (1, 'E')):
            set_joint('Pupil_'+side, frame, shift=X*dx+Z*dy)
            set_joint('Whisker_'+side, frame, k*(smile+5*recoil))
            set_joint('Brow_'+side, frame, k*((left if k < 0 else right)+4*recoil))
            for i in (1, 2):
                suffix = side + str(i)
                swing = (1.7 if i == 1 else -1)*k
                pull = (a[3]+(b[3]-a[3])*late)
                set_joint('Arm_'+suffix, frame, swing*(.5*spread+recoil*1.8), nod=1.8*recoil)
                set_joint('Wrist_'+suffix, frame, swing*(.65*pull-3.1*recoil), nod=2.6*recoil)
            for i in (4, 5):
                set_joint('Fan_'+side+str(i), frame, k*(spread*(1 if i == 4 else -1.2)+10*recoil))
rig.animation_data.action.name = 'C09 · Listen, Loss, Settle, Probe, Return'
for name in bones.bones.keys():
    assert any(o.vertex_groups.get(name) for o in scene.objects if o.get('actor')), name
scene.frame_set(121)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(destination), compress=True)
print('Saved', len(bones.bones), 'bones,', sum(bool(o.get('actor')) for o in scene.objects), 'bound pieces')
print('Native', sha256(destination.read_bytes()).hexdigest())
