# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Render Fibber's Dispatch still from the real Hall file.

Written by Claude for Network Quest. It reopens assets-src/spec007/characters/W05.blend
without scripts, hides everything but the registered Fibber collection and the
Hall's own lights, poses the file's Dispatch clip on its Stride marker (frame 73,
the frame the motion adapter already uses for reduced motion), looks at him with
the Hall camera's angle and renders a transparent PNG in Cycles.

    Blender --background --factory-startup --disable-autoexec --offline-mode -noaudio \
      --python assets-src/spec007/sprites/fibber.py -- OUT.png [WIDTH]
"""
import sys
from pathlib import Path

import bpy
from mathutils import Vector

here = Path(__file__).resolve().parent
out = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
width = int(sys.argv[sys.argv.index('--') + 2]) if len(sys.argv) > sys.argv.index('--') + 2 else 960
FRAME = 73

bpy.ops.wm.open_mainfile(filepath=str(here.parent / 'characters/W05.blend'), load_ui=False, use_scripts=False)
assert not bpy.data.libraries
scene = bpy.context.scene
assert [m.frame for m in scene.timeline_markers if m.name == 'Stride'] == [FRAME]
fib = bpy.data.collections['spec007:MODEL-fibber']
mine = set(fib.all_objects)
for ob in bpy.data.objects:
    if ob.type in ('LIGHT', 'CAMERA'):
        continue
    ob.hide_render = ob not in mine
scene.frame_set(FRAME)

meshes = [o for o in fib.all_objects if o.type == 'MESH']
lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
for o in meshes:
    for corner in o.bound_box:
        w = o.matrix_world @ Vector(corner)
        for i in range(3):
            lo[i], hi[i] = min(lo[i], w[i]), max(hi[i], w[i])
mid = (lo + hi) / 2

cam = scene.camera
cam.data.type = 'ORTHO'
back = cam.matrix_world.to_quaternion() @ Vector((0, 0, 1))
cam.location = mid + back * 40
# Fit the silhouette: project the box corners on the camera axes.
rot = cam.matrix_world.to_quaternion().to_matrix().transposed()
xs, ys = [], []
for o in meshes:
    for corner in o.bound_box:
        p = rot @ ((o.matrix_world @ Vector(corner)) - mid)
        xs.append(p.x); ys.append(p.y)
w, h = max(xs) - min(xs), max(ys) - min(ys)
aspect = w / h
height = int(round(width / aspect * 1.0))
scene.render.resolution_x, scene.render.resolution_y = width, height
scene.render.resolution_percentage = 100
cam.data.ortho_scale = max(w, h * width / height) * 1.06
cam.data.shift_x = ((max(xs) + min(xs)) / 2) / cam.data.ortho_scale
cam.data.shift_y = ((max(ys) + min(ys)) / 2) / cam.data.ortho_scale

scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 96
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.color_depth = '8'
scene.render.filepath = str(out)
bpy.ops.render.render(write_still=True)
print('Rendered', out, width, height, 'frame', FRAME, 'meshes', len(meshes), 'aspect', round(aspect, 3))
