# Copyright 2026 John Capobianco and Network Quest contributors. SPDX-License-Identifier: Apache-2.0
"""The Switchmaster's Field Guide · a bound detail from the Canopy.

Run with -- --compose once to make an editable derivative. The normal run
opens the saved derivative and renders it without rebuilding the artwork.
"""
from pathlib import Path
import hashlib
import json
import math
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

directory = Path(__file__).resolve().parent
master = directory.parent / 'rooms/C09/canopy.blend'
source = directory / 'cover.blend'
plate = directory.parents[2] / 'public/guides/iron-city/cover.webp'
digest = lambda file: hashlib.sha256(file.read_bytes()).hexdigest()
original = '5b2d6e765c185614d346f3dbfa7d83cad0569901b59dd2f3551540e890a952c0'
asset_id = 'spec002:ASSET-GUIDE-illustrated-cover'


def open_file(path):
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
    return bpy.context.scene


def compose():
    assert digest(master) == original
    scene = open_file(master)
    assert scene.camera.name == 'C09_camera'
    scene.name = 'An invitation to tea · Volume II'
    scene['assetId'] = asset_id
    scene['derivedFrom'] = 'spec002:ASSET-ARCH-C09'
    scene['sourceSHA256'] = original
    scene['scope'] = 'Frontispiece. No port readings, observed traffic or confirmed reply.'
    scene['credit'] = 'Network Quest · John Capobianco and contributors, 2026 · CC BY 4.0'
    setting = bpy.data.collections.new('60 · Invitation · cover fittings and light')
    scene.collection.children.link(setting)

    # Leave the registered stage camera and actor transforms intact. Reframe
    # the bell tower and the apprentice along the same line of sight.
    camera = scene.camera.copy()
    camera.name = 'C09_frontispiece'
    camera.data = scene.camera.data.copy()
    camera.data.name = 'Canopy · clock and court seal'
    camera.data.ortho_scale = 9.9
    camera.location += camera.matrix_world.to_quaternion() @ Vector((.63, .49, 0))
    setting.objects.link(camera)
    scene.camera = camera
    scene.render.resolution_x = scene.render.resolution_y = 1280
    scene['cameraPlate'] = [1280, 1280]
    for layer in bpy.data.collections:
        if layer.name.startswith('C09_transit_'):
            layer.hide_render = layer.hide_viewport = True

    def add(name, data, position):
        item = bpy.data.objects.new(name, data)
        setting.objects.link(item)
        item.location = position
        return item

    # Cast brass wire and three milk-glass drops in the blank enamel sign.
    # The wire echoes the three studs on the floor below the apprentice.
    panel = scene.objects['C09_station_A'].location

    def wire(name, origin, path, radius, material):
        stroke = bpy.data.curves.new(name, 'CURVE')
        stroke.dimensions = '3D'
        stroke.bevel_depth = radius / 60
        stroke.bevel_resolution = 3
        stroke.materials.append(bpy.data.materials[material])
        line = stroke.splines.new('POLY')
        line.points.add(len(path) - 1)
        for point, (x, z) in zip(line.points, path):
            point.co = (x / 60, 0, z / 60, 1)
        add(name, stroke, origin)

    def ring(x, z, r):
        return [(x + r * math.cos(i * math.tau / 30), z + r * math.sin(i * math.tau / 30))
                for i in range(31)]

    mount = panel + Vector((0, -.147, 0))
    stations = [(0, 11), (-14, -8), (14, -8)]
    wire('Spandrel', mount, stations + stations[:1], 1.6, 'Hand-burnished edges')
    for x, z in stations:
        wire('Brass collar', mount, ring(x, z, 4.4), 1.45, 'Spun brass')
        wire('Glass drop', mount, ring(x, z, 1.6), 1.68, 'Milk glass')
    for k in (-1, 1):
        wire('Wing', mount, [(k * 20, -1), (k * 27, 5), (k * 43, 5), (k * 34, -1),
                             (k * 20, -1)], 1.6, 'Hand-burnished edges')
        wire('Feather', mount, [(k * 25, -6), (k * 35, -6)], 1.3, 'Signal glass')

    # Add a broad, warm lamp from the open book and cooler bounced light
    # off the facing tower. Both light the bevels as well as the cast.
    for name, position, target, color, power, size in [
        ('Reading lamp', (2, -6, 4.5), (1, 1, 1), (1, .66, .37), 530, 5),
        ('Blue enamel', (-5, -3, 4), (0, 6, 2), (.36, .81, 1), 560, 4),
        ('Watch lamp', (0, 5.2, 4.5), (0, 8, 2), (1, .76, .47), 145, 2),
    ]:
        light = bpy.data.lights.new(name, type='AREA')
        light.color = color
        light.energy = power
        light.size = size
        lamp = add(name, light, position)
        lamp.rotation_euler = (Vector(target) - lamp.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.quality = 95
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.filepath = '//../../../public/guides/iron-city/cover.webp'
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(source), compress=True)


if '--compose' in sys.argv:
    compose()
scene = open_file(source)
camera = scene.camera
assert scene['assetId'] == asset_id and scene['sourceSHA256'] == original == digest(master)
assert camera.name == 'C09_frontispiece' and scene.objects['C09_camera'].data.ortho_scale == 20
assert not bpy.data.libraries and not any(image.filepath for image in bpy.data.images)
assert all(layer.hide_render for layer in bpy.data.collections
           if layer.name.startswith(('C09_down_', 'C09_transit_', 'C09_receipt')))
assert scene.render.resolution_x == scene.render.resolution_y == 1280
anchors = {}
for key in ['C09_station_A', 'C09_tree', 'C09_walk_entry', 'C09_photon_entry', 'CH01_head', 'CH03_head']:
    x, y, z = world_to_camera_view(scene, camera, scene.objects[key].matrix_world.translation)
    assert z > 0 and 0 < x < 1 and 0 < y < 1
    anchors[key] = [round(x * 1280, 2), round((1 - y) * 1280, 2)]
for side in 'LR':
    boot = scene.objects['CH01_boot_' + side]
    sole = min((boot.matrix_world @ vertex.co).z for vertex in boot.data.vertices)
    assert abs(sole - scene.objects['C09_walk_entry'].location.z) < .001
assert Path(bpy.path.abspath(scene.render.filepath)).resolve() == plate
plate.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.render.render(write_still=True)
print(json.dumps(dict(blender=bpy.app.version_string, original=original, source=digest(source),
                      export=digest(plate), bytes=plate.stat().st_size, camera=camera.name,
                      width=camera.data.ortho_scale, anchors=anchors, meshes=sum(
                          o.type == 'MESH' for o in scene.objects),
                      bevels=sum(m.type == 'BEVEL' for o in scene.objects for m in o.modifiers))))
