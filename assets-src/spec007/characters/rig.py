# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Author articulated clips on separate copies of the G3 camera rooms.
Artwork CC BY 4.0. See reference.json for the returning cast and licences.
"""
import json
import sys
from math import radians
from pathlib import Path

import bpy
from mathutils import Vector

here = Path(__file__).resolve().parent
room = sys.argv[-1]
assert room in ('W05', 'W21')
source = here.parent / 'rooms' / room / 'room.blend'
bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
scene = bpy.context.scene
assert scene.camera.name == room + '_camera'
assert not bpy.data.actions and not bpy.data.libraries
scene.render.fps = 24
scene.render.fps_base = 1
scene.frame_start = 1
scene.name = room + ' · Moving parts'
scene['changes'] = 'Original Network Quest animation · John Capobianco, 2026 · CC BY 4.0'
scene['edit'] = 'Select an animated joint and scrub between named markers. Units are metres.'
shots = {}
rest = {}
selection = []
bpy.ops.object.select_all(action='DESELECT')


def clip(title, start, length, poses):
    global cue, first
    first, cue = start, title
    shots[cue] = dict(first=first, last=start + length, targets=[])
    scene.timeline_markers.new(title, frame=first)
    for at, name in poses:
        scene.timeline_markers.new(name, frame=first + at)
    scene.frame_end = start + length


def key(target, *poses):
    """Local angles in degrees plus travel relative to the authored parent."""
    joint = scene.objects[target]
    if target not in rest:
        joint.rotation_mode = 'XYZ'
        rest[target] = (joint.location.copy(), joint.rotation_euler.copy())
        selection.append(joint)
    loc, rot = rest[target]
    if target not in shots[cue]['targets']:
        shots[cue]['targets'].append(target)
    move = any(len(p) > 4 for p in poses)
    for at, x, y, z, *delta in poses:
        for i, v in enumerate((x, y, z)):
            joint.rotation_euler[i] = rot[i] + radians(v)
        joint.keyframe_insert(data_path='rotation_euler', frame=first + at)
        if move:
            joint.location = loc + Vector(delta or [0, 0, 0])
            joint.keyframe_insert(data_path='location', frame=first + at)
    action = joint.animation_data.action
    action.name = room + ' · ' + target.removeprefix(room + '_')
    joint['animation'] = ' / '.join(k for k, v in shots.items() if target in v['targets'])


if room == 'W05':
    clip('Maps', 1, 56, [(8, 'Paper catches'), (23, 'Returning draught')])
    for i in range(7):
        # All the rollers stay attached. An asymmetric travelling wave runs
        # from the open window to the last narrow sheet above the rack.
        f, s = 6 + 2 * i, (-1) ** i
        a = 1 - .095 * abs(i - 3)
        key('W05_leaf_' + str(i),
            (0, 0, 0, 0), (f, -23 * a, 6 * s, 4), (f + 9, 15 * a, -8 * s, -6),
            (f + 19, -10 * a, 4 * s, 3), (f + 28, 4, -2 * s, -1),
            (f + 38, 0, 0, 0))

    clip('Dispatch', 61, 34, [(5, 'Load springs'), (12, 'Stride'), (18, 'Plant'), (23, 'Rebound')])
    key('W05_fibber',
        (0, 0, 0, 0), (5, 3, -4, -5, -.07, -.02, -.09),
        (8, 6, 4, 2, .02, -.10, .21), (12, 8, 8, 4, .27, -.34, .52),
        (15, 6, 5, 3, .37, -.39, .42), (18, 5, 0, 0, .23, -.24, .03),
        (20, 5, -3, -4, .14, -.14, -.09), (23, 1, -2, 0, .03, -.04, .07),
        (27, 0, 0, 0), (34, 0, 0, 0))
    key('W05_runner_head',
        (0, 0, 0, 0), (4, 6, -3, 9), (8, -8, -4, 12),
        (13, -7, 3, 8), (18, 7, 2, -7), (21, 9, 3, -9),
        (25, -4, -3, 4), (29, 2, 1, -2), (34, 0, 0, 0))
    key('W05_heel_L',
        (0, 0, 0, 0), (5, -3, 4, 0, 0, .02, .13),
        (9, -8, 12, -11, -.14, .16, .16),
        (13, -9, 16, -15, -.26, .16, .27),
        (16, -6, 9, -8, -.13, .12, .18),
        (20, -4, 3, 0, 0, .01, .11), (24, 0, 0, 0), (34, 0, 0, 0))
    key('W05_heel_R',
        (0, 0, 0, 0), (5, -3, 4, 0, 0, .02, .04),
        (9, 4, -12, 6, .19, -.10, .22),
        (13, 7, -18, 10, .33, -.11, .36),
        (17, 0, -4, 3, .08, -.06, .05),
        (20, -4, 3, 0, 0, .01, .04), (24, 0, 0, 0), (34, 0, 0, 0))
else:
    # The GLB inspection rig is the original Iron City Seal. These are new
    # gestures on its exact pivots. CH02_shade travels with the planted base.
    clip('Fold', 1, 44, [(12, 'Take the spar'), (23, 'Fold flat'), (34, 'Back to the book')])
    key('Chair_fold', (0, 0, 0, 0), (12, 0, 0, 0), (15, 8, 0, 0),
        (22, 80, 0, 0), (25, 89, 0, 0), (28, 85, 0, 0), (32, 88, 0, 0), (44, 88, 0, 0))
    key('CH02_body',
        (0, 0, 0, 0), (4, 0, 0, -9, .03, .01, 0),
        (12, 0, 0, -34, -.74, .19, 0), (16, 0, 0, -34, -.74, .18, 0),
        (23, 0, 0, -13, -.77, -.10, 0), (27, 0, 0, -14, -.72, -.10, 0),
        (37, 0, 0, 5, .03, 0, 0), (44, 0, 0, 0))
    key('CH02_call', (0, 0, 0, 0), (6, -21, 26, -27), (12, -14, 36, -45),
        (16, -11, 38, -35), (21, 3, 28, -6), (24, 6, 12, -3),
        (29, -12, 40, -17), (39, 5, -3, 0), (44, 0, 0, 0))
    key('CH02_listen', (0, 0, 0, 0), (4, 5, -5, -19), (12, 7, -4, -5),
        (24, 17, -12, -16), (30, 8, -5, -8), (37, -4, 6, 6), (44, 0, 0, 0))
    key('CH02_stamp', (0, 0, 0, 0), (13, 6, -19, 9),
        (25, -6, -8, 4), (37, 4, 7, 0), (44, 0, 0, 0))

    clip('Broadcast', 55, 25, [(11, 'IPv4 request')])
    key('CH02_call', (0, 0, 0, 0), (5, 7, -7, -9), (11, -44, 46, -21),
        (16, -31, 31, -15), (25, -35, 35, -18))
    key('CH02_listen', (0, 0, 0, 0), (4, 6, 4, -8), (12, -14, -5, -22),
        (18, -7, -3, -18), (25, -9, -4, -17))

    clip('Listen', 91, 25, [(14, 'IPv4 reply')])
    key('CH02_call', (0, -35, 35, -18), (12, 6, -5, 4), (21, 0, 0, 0), (25, 0, 0, 0))
    key('CH02_listen', (0, -9, -4, -17), (9, 6, 15, 12), (15, 4, 10, 9),
        (20, 4, 12, 10), (25, 4, 12, 10))
    key('CH02_stamp', (0, 0, 0, 0), (12, -18, -36, 16), (17, -9, -26, 8),
        (25, -12, -30, 10), (26, 0, 0, 0))
    # Return between clips. The exported reply holds that listening pose.
    for name in ('CH02_listen', 'CH02_call'):
        key(name, (26, 0, 0, 0))

    clip('Shoal', 128, 22, [(9, 'Listeners rise')])
    key('W21_listening_shoal', (0, 0, 0, 0), (10, 0, 0, 0, 0, .14, .37),
        (17, 0, 0, 0, 0, .09, .23), (22, 0, 0, 0, 0, .11, .28))
    for i in range(5):
        f, s = 2 * i, (-1) ** i
        key('Shoal_fish_' + str(i),
            (f, 0, 0, 0), (f + 5, -5, -34 * s, 7), (f + 10, 2, 14 * s, -4),
            (f + 14, -3, -13, 3))

    clip('Solicit', 160, 29, [(6, 'Gather water'), (16, 'One upward call')])
    key('W21_nadia', (0, 0, 0, 0), (6, 2, -3, 3, .07, -.05, -.13),
        (16, -3, 5, -2, -.09, .10, .24), (24, -1, 2, -1, -.06, .05, .12),
        (29, -2, 3, -1, -.05, .06, .15))
    key('Nadia_tusk', (0, 0, 0, 0), (6, 0, -2, 0), (15, -2, 3, 1),
        (24, 0, 1, 1), (29, 0, 2, 1))
    for s, side in [(-1, 'left'), (1, 'right')]:
        key('Nadia_fan_' + side, (0, 0, 0, 0), (6, -6, -27*s, 6*s),
            (14, 13, 36*s, -7*s), (23, -5, -8*s, -4*s), (29, 0, 6*s, -3*s))
    key('Nadia_flukes', (0, 0, 0, 0), (8, -5, 24, 9), (17, 7, -21, -6),
        (24, 1, 7, 4), (29, 0, -6, 1))

    clip('Reply', 199, 26, [(10, 'Hinge clears'), (19, 'Solicited answer')])
    key('Shell_hinge', (0, 0, 0, 0), (4, -5, 0, 0), (12, 88, 0, 0),
        (17, 77, 0, 0), (23, 82, 0, 0), (26, 82, 0, 0))
    key('Shell_tongue', (0, 0, 0, 0), (9, 0, 0, 0), (18, 0, 0, 0, 0, -.01, .48),
        (23, 0, 0, 0, 0, -.01, .39), (26, 0, 0, 0, 0, -.01, .41))

scene['clips'] = json.dumps(shots)
scene.frame_set(1)
for ob in selection:
    ob.select_set(True)
bpy.context.view_layer.objects.active = selection[0]
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(here / (room + '.blend')), compress=True)
print(room, 'editable actions:', len(bpy.data.actions), list(shots))
