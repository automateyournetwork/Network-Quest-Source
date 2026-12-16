# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Author the witness take from the Hall master and its approved CH04 rig.
Rebuilding replaces hearing.blend. Normally run export_hearing.py instead.
"""
from hashlib import sha256
from math import radians
from pathlib import Path

import bpy
from mathutils import Vector

here = Path(__file__).resolve().parent
hall = here.parents[1] / "rooms/C11/room.blend"
rig = here / "rig.blend"
bpy.ops.wm.open_mainfile(filepath=str(hall), load_ui=False, use_scripts=False)
scene = bpy.context.scene
scene.name = "The Recursive at the docket"
scene["assetId"] = "spec002:ASSET-SPRITE-C11-witness"
scene["credit"] = "John Capobianco / Network Quest, 2026. CC BY 4.0"
scene["performance"] = "A mirror trick with two sealed letters. No reading or verdict."
scene["hallSha256"] = sha256(hall.read_bytes()).hexdigest()
scene["rigSha256"] = sha256(rig.read_bytes()).hexdigest()

# Preserve the Hall projection, planks, cast and gallery for registration.
# These references are editable but only the witness casts pixels in the take.
for group in list(bpy.data.collections):
    if group.name.startswith(("00 ", "20 ", "33 ", "97 ", "99 ", "C11_tailoring")):
        group.hide_render = not group.name.startswith("00 ")
    else:
        bpy.data.collections.remove(group)
bpy.ops.outliner.orphans_purge(do_recursive=True)
with bpy.data.libraries.load(str(rig), link=False) as (source, loaded):
    loaded.collections = [key for key in source.collections if key[:2] in ("01", "02", "03", "04", "05")]
for collection in loaded.collections:
    scene.collection.children.link(collection)

# A separate knuckle lets the hidden second envelope roll out of the glass
# without hinging its bearer's whole elbow through the body.
objects = scene.objects
body = objects["CH04_body"]
assert (body.location - objects["C11_CH04"].location).length < .0001
scene.frame_set(1)
for name in ("offer", "copy", "count"):
    objects["CH04_"+name].animation_data_clear()
wrist = bpy.data.objects.new("CH04_wrist", None)
bpy.data.collections["01 · Hinges and pose handles"].objects.link(wrist)
wrist.empty_display_size = .14
wrist.parent = objects["CH04_copy"]
wrist.location = objects["Copy edge.001"].location
for part in list(wrist.parent.children):
    if part.name.startswith(("Copy ", "Envelope fold")):
        part.parent = wrist
        part.location -= wrist.location

# 20 exposures at 12 fps. The apprentice can also hold any of the four
# marked poses. The unscored magic trick is separate from the C5 counter.
scene.timeline_markers.clear()
for frame, label in [(1, "One letter"), (7, "One light"), (14, "Another copy"), (20, "Two lights")]:
    scene.timeline_markers.new(label, frame=frame)
scene.frame_start, scene.frame_end, scene.render.fps = 1, 20, 12
# Gaze follows the seal, checks the opposite bearing, then faces the player.
for frame, gaze, left, right, roll in (
    (1, (6,-11,-15), (4,-15,-9), (21,35,-28), 90),
    (4, (9,-18,-22), (-7,18,-3), (19,29,-26), 90),
    (7, (3,-9,-14), (-11,33,-5), (12,20,-25), 90),
    (9, (-5,0,4), (-7,22,-3), (6,4,-20), 90),
    (11, (2,14,19), (0,7,3), (2,-12,-12), 59),
    (14, (7,12,16), (2,5,3), (-8,-32,6), 0),
    (17, (-4,3,5), (-8,22,-8), (-4,-16,6), -3),
    (20, (-1,-5,-4), (-6,18,-4), (-3,-13,5), 0),
):
    for key, angles in (("count",gaze), ("offer",left), ("copy",right), ("wrist",(roll,0,0))):
        handle = objects["CH04_"+key]
        handle.rotation_euler = tuple(map(radians, angles))
        handle.keyframe_insert(data_path="rotation_euler", frame=frame)
for part in wrist.children:
    for frame, hidden in ((1, True), (10, False)):
        part.hide_render = part.hide_viewport = hidden
        for prop in ("hide_render", "hide_viewport"):
            part.keyframe_insert(data_path=prop, frame=frame)

# Light the actual inset lenses, independently of the lamps and instruments
# behind this small stage. Never change the underlying rig materials.
for suffix, at in (("", 6), (".001", 17)):
    for name, strength in (("Lens", 2.2), ("Lens highlight", 4.5)):
        part = objects[name+suffix]
        material = part.active_material.copy()
        material.name = "Witness lamp " + part.name
        part.active_material = material
        shader = material.node_tree.nodes["Principled BSDF"]
        for frame, lit in ((1,False), (at-1,False), (at+1,True)):
            for prop, value in (("Emission Strength", strength if lit else .02),
                                ("Base Color", material.diffuse_color[:] if lit else (.011,.066,.073,1))):
                port = shader.inputs[prop]
                port.default_value = value
                port.keyframe_insert(data_path="default_value",frame=frame)

# Match the Hall's amber key and cold skylight with a bounce card on the
# messenger side. Preserve the falloff meshes at the plinth and both feet.
data = bpy.data.lights.new("Register bounce", "AREA")
lamp = bpy.data.objects.new(data.name, data)
scene.collection.objects.link(lamp)
lamp.location = (3.25,-3,5)
lamp.rotation_euler = (body.location+Vector((0,0,1.6))-lamp.location).to_track_quat("-Z","Y").to_euler()
data.energy, data.size, data.color = 460, 5.5, (1,.83,.6)

render = scene.render
render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 24
scene.cycles.use_adaptive_sampling = False
scene.cycles.use_denoising = True
scene.cycles.denoiser = "OPENIMAGEDENOISE"
scene.cycles.max_bounces = 2
scene.cycles.seed = 121
scene.cycles.use_animated_seed = False
render.film_transparent = True
render.image_settings.file_format = "PNG"
render.image_settings.color_mode = "RGBA"
render.image_settings.color_depth = "8"
render.resolution_percentage = 100
render.resolution_x, render.resolution_y = 2400, 1080
# A 240 × 256 window in C11's 1200 × 540 plate. Render at 2x. A fraction
# keeps the integer edge stable when the border is stored as a float.
render.use_border = render.use_crop_to_border = True
render.border_min_x,render.border_max_x = 870.1/1200,1110.1/1200
render.border_min_y,render.border_max_y = 164.1/540,420.1/540
render.filepath = "//hearing-"
bpy.context.preferences.filepaths.save_version = 0
scene.frame_set(20)
bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.ops.wm.save_as_mainfile(filepath=str(here / "hearing.blend"), compress=True)
