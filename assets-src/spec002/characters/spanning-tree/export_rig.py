# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Reopen the native actor, bake the C09 lighting and sample its armature.

The camera bake and self-contained GLB layout adapt the equivalent room
export in ../../rooms/C09/export_canopy.py. Bindings, clips and the reply
inserts belong to this rig. No rig animation is synthesized in the browser.
"""
from hashlib import sha256
import json
import math
from pathlib import Path
import struct

import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

base = Path(__file__).resolve().parent
source = base / 'rig.blend'
target = base.parents[3] / 'public/assets/spec002/characters/spanning-tree/rig.glb'
target.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
scene = bpy.context.scene
rig = scene.objects['C09_arboreal']
camera = scene.camera
assert scene['assetId'] == 'spec002:spanning-tree' and not bpy.data.libraries
assert camera.name == 'C09_camera' and camera.data.type == 'ORTHO' and camera.data.ortho_scale == 20
assert not any(img.filepath for img in bpy.data.images) and not rig.parent
assert rig.matrix_world == Matrix.Identity(4)
assert scene.render.fps == 24 and scene.render.fps_base == 1
assert rig.animation_data.action
survey = {}
for name, col, row in [('A1', 495, 134), ('A2', 705, 134), ('B1', 245, 230),
                       ('B2', 313, 349), ('C1', 955, 230), ('C2', 887, 349)]:
    item = scene.objects['C09_leaf_'+name]
    assert not item.parent and not item.animation_data
    x, y, _ = world_to_camera_view(scene, camera, item.location)
    assert abs(1200*x-col) < .01 and abs(540*(1-y)-row) < .01
    survey[name] = [round(1200*x, 3), round(540*(1-y), 3)]
print('Survey', survey, flush=True)
for side in ('L', 'R'):
    boot = scene.objects['CH01_boot_'+side]
    bottom = min((boot.matrix_world @ pt.co).z for pt in boot.data.vertices)
    assert abs(bottom-scene.objects['C09_walk_entry'].location.z) < .001

# Record each pose bone's actual (evaluated) relative motion. The root alone
# changes basis to Y up. Its inverse bind matrix puts the model in rest space.
axis = Matrix.Rotation(-math.pi / 2, 4, 'X')
joints = list(rig.data.bones)
names = [bone.name for bone in joints]
samples = []
for frame in range(1, 122):
    scene.frame_set(frame)
    row = []
    for bone in joints:
        p = rig.pose.bones[bone.name]
        transform = p.parent.matrix.inverted() @ p.matrix if p.parent else axis @ p.matrix
        position, rotation, scale = transform.decompose()
        q = np.array([rotation.x, rotation.y, rotation.z, rotation.w])
        if samples and np.dot(q, samples[-1][len(row)][1]) < 0:
            q = -q
        row.append((list(position), q, list(scale)))
    samples.append(row)
assert len(samples) == 121
rig.data.pose_position = 'REST'
for obj in bpy.data.collections['03 · From Birch'].objects:
    obj.hide_set(False)
bpy.context.view_layer.update()
deps = bpy.context.evaluated_depsgraph_get()
for label in ('entry', 'A', 'B', 'C'):
    mark = scene.objects['C09_walk_'+label]
    hit, at, *_ = scene.ray_cast(deps, mark.location+Vector((0, 0, .04)), (0, 0, -1))
    assert hit and abs(at.z-mark.location.z) < .02

# Preserve the evaluated bevels, contact, split corner normals and up to four
# influences per vertex. Rigid fittings use one influence. The elbow rings use two.
actors = sorted((o for o in scene.objects if o.get('actor') == scene['assetId']), key=lambda o:o.name)
materials = list(bpy.data.materials)
pieces, polygons, labels = [], [], []
count = 0
for obj in actors:
    assert obj.type == 'MESH' and len(obj.data.materials) == 1
    assert obj.modifiers[-1].type == 'ARMATURE' and obj.modifiers[-1].object == rig
    model = obj.evaluated_get(deps)
    mesh = model.data
    pos = np.empty((len(mesh.vertices), 3), dtype=np.float32)
    mesh.vertices.foreach_get('co', pos.ravel())
    m = np.array(model.matrix_world)
    pos = pos @ m[:3, :3].T + m[:3, 3]
    corners = np.empty(len(mesh.loops), dtype=np.int32)
    mesh.loops.foreach_get('vertex_index', corners)
    n = np.empty((len(corners), 3), dtype=np.float32)
    mesh.corner_normals.foreach_get('vector', n.ravel())
    n = n @ np.linalg.inv(m[:3, :3])
    n /= np.maximum(.000001, np.linalg.norm(n, axis=1)[:, None])
    refs = np.zeros((len(mesh.vertices), 4), dtype=np.uint8)
    weights = np.zeros((len(mesh.vertices), 4))
    for point in mesh.vertices:
        assert 1 <= len(point.groups) <= 4
        for i, g in enumerate(point.groups):
            refs[point.index, i] = names.index(obj.vertex_groups[g.group].name)
            weights[point.index, i] = g.weight
        assert abs(weights[point.index].sum()-1) < .0001
    group = {'01 · Reply frond': 'C09_frond', '02 · Via Alder': 'C09_ink_ABC',
             '03 · From Birch': 'C09_ink_BC'}.get(obj.users_collection[0].name, 'C09_clock')
    pieces.append(np.column_stack((pos[corners], n, refs[corners], weights[corners],
                                   np.full(len(corners), materials.index(obj.data.materials[0])))))
    faces = np.empty((len(mesh.loop_triangles), 3), dtype=np.int32)
    mesh.loop_triangles.foreach_get('loops', faces.ravel())
    polygons.append(faces+count)
    labels.extend([group]*len(faces))
    count += len(corners)

records = np.concatenate(pieces)
_, first, weld = np.unique(records.round(6), axis=0, return_index=True, return_inverse=True)
faces = weld.flatten()[np.concatenate(polygons)]
labels = np.asarray(labels)
vertices = records[first]
geometry, n = vertices[:, :3], vertices[:, 3:6]
influences, weights = vertices[:, 6:10].astype('u1'), vertices[:, 10:14].astype('<f4')
ids = vertices[:, 14].astype(int)
assert set(influences.ravel()) == set(range(len(joints)))
assert np.isfinite(vertices).all()

# The reply leaf unfolds over the crown only on receipt. Exclude it and the
# two alternative inserts from the permanent shadow and occlusion pass.
bvh = BVHTree.FromPolygons(geometry, faces[labels == 'C09_clock'], all_triangles=True)


def unit(x):
    return np.asarray(x) / np.linalg.norm(x, axis=-1, keepdims=True).clip(.0001)


def positive(x):
    return np.maximum(0, x)


view = unit(np.asarray(camera.matrix_world)[:3, 2])
key = unit([-.64, -.48, .88])
rim = unit([.49, .51, .87])
rgb = np.asarray([m.diffuse_color[:3] for m in materials])[ids]
metal = np.asarray([m.metallic for m in materials])[ids]
rough = np.asarray([m.roughness for m in materials])[ids]
glow = np.asarray([m.get('glow', 0) for m in materials])[ids]
shade, occlusion = np.ones(len(vertices)), np.ones(len(vertices))
coarse = np.array([unit(v) for v in ([1, 0, .33], [-1, 0, .3], [0, -1, .06], [0, .8, .5])])
for i in np.flatnonzero(glow < .4):
    start = geometry[i]+n[i]*.009
    for direction in coarse+n[i]*1.25:
        t = bvh.ray_cast(start, direction, .58)[3]
        if t is not None:
            occlusion[i] -= .168*(1-t/.58)
    if bvh.ray_cast(start, key, 8)[3] is not None:
        shade[i] = .22


def light(direction, amount, tint):
    diffuse = positive(np.sum(n*direction, axis=1))
    highlight = positive(np.sum(n*unit(direction+view), axis=1))**(8+90*(1-rough)**2)
    specular = (.17+metal*.62)*highlight
    radiance = rgb*diffuse[:, None]+specular[:, None]*(rgb*.48+.52)
    return radiance*np.asarray(tint)*np.asarray(amount).reshape(-1, 1)


baked = (.19+.08*n[:, 2])[:, None]*[.62, 1.26, 1.63]*rgb
baked += light(key, .99*shade, [1, .81, .62])
baked += light(rim, .69, [.53, .97, 1.1])
baked += light(unit([.41, -.86, -.21]), .27, [1, .56, .29])
for lamp in scene.objects:
    if lamp.type == 'LIGHT' and lamp.data.type == 'POINT':
        direction = np.asarray(lamp.location)-geometry
        falloff = lamp.data.energy*.047/(.08+np.sum(direction**2, axis=1))
        baked += light(unit(direction), falloff, lamp.data.color[:])
baked *= occlusion[:, None]*np.where(glow > .5, .20, 1)[:, None]
baked += glow[:, None]*rgb
baked = (baked/(1+.73*positive(baked-.71))).clip(0, 1)
# Ivory punches and the check have a matte inlay. Their printed faces
# remain bright at both scales, including when the plate is foreshortened.
inlay = (ids == materials.index(bpy.data.materials['Ivory indices'])) & (n@view > .6)
baked[inlay] = rgb[inlay]

# One indexed skin, four mesh draws at most. Both inserts share the same
# pins. The player sees at most one of them in a confirmed observation.
doc = {
    'asset': {'version': '2.0', 'generator': 'Network Quest · C09 Spanning Tree',
              'copyright': 'John Capobianco, 2026. CC BY 4.0'},
    'scene': 0, 'scenes': [{'name': 'C09_arboreal', 'nodes': [0]}],
    'nodes': [], 'accessors': [], 'bufferViews': [], 'meshes': [], 'animations': [],
    'materials': [{'name': 'C09 · enamel and copper', 'extensions': {'KHR_materials_unlit': {}},
                   'doubleSided': True}],
    'extensionsUsed': ['KHR_materials_unlit'],
}
data = bytearray()


def accessor(array, component, kind, **extra):
    data.extend(b'\0' * (-len(data) % 4))
    doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(data), 'byteLength': array.nbytes})
    data.extend(array.tobytes())
    doc['accessors'].append({'bufferView': len(doc['bufferViews'])-1, 'componentType': component,
                             'type': kind, 'count': len(array), **extra})
    return len(doc['accessors'])-1


bind = []
for i, joint in enumerate(joints):
    assert (i == 0) == (joint.parent is None)
    t, q, s = samples[0][i]
    node = {'name': joint.name, 'translation': t, 'rotation': q.tolist(), 'scale': s}
    if joint.children:
        node['children'] = [names.index(b.name) for b in joint.children]
    doc['nodes'].append(node)
    bind.append(np.asarray((axis @ joint.matrix_local).inverted()).T)
doc['skins'] = [{'name': 'C09 · warm brass', 'skeleton': 0,
                 'inverseBindMatrices': accessor(np.asarray(bind, dtype='<f4'), 5126, 'MAT4'),
                 'joints': list(range(len(joints)))}]
# The only blends are the two half-weight influences across an elbow.
# Keep their sum exactly one even when quantized to normalized bytes.
quantized = np.rint(weights*255).astype('u1')
quantized[:, 0] = 255-quantized[:, 1:].sum(axis=1)
assert np.max(np.abs(weights-quantized/255.)) < .002
for label in sorted(set(labels)):
    v, local = np.unique(faces[labels == label], return_inverse=True)
    assert len(v) < 65535
    pos = (geometry[v] @ np.asarray(axis)[:3, :3].T).astype('<f4')
    color = np.rint(65535*np.column_stack((baked[v], np.ones(len(v))))).astype('<u2')
    primitive = {'material': 0, 'attributes': {
        'POSITION': accessor(pos, 5126, 'VEC3', min=pos.min(axis=0).tolist(), max=pos.max(axis=0).tolist()),
        'COLOR_0': accessor(color, 5123, 'VEC4', normalized=True),
        'JOINTS_0': accessor(influences[v], 5121, 'VEC4'),
        'WEIGHTS_0': accessor(quantized[v], 5121, 'VEC4', normalized=True)},
        'indices': accessor(local.flatten().astype('<u2'), 5123, 'SCALAR')}
    doc['scenes'][0]['nodes'].append(len(doc['nodes']))
    doc['nodes'].append({'name': label, 'mesh': len(doc['meshes']), 'skin': 0})
    doc['meshes'].append({'name': label, 'primitives': [primitive]})
    print(label, len(v), 'vertices and', local.size // 3, 'triangles')

# Derive named clips from the timeline markers. Include animated channels
# even when held for one clip, so direct seeks always reach the same pose.
markers = sorted(scene.timeline_markers, key=lambda x:x.frame)
assert [m.frame for m in markers] == [1, 25, 49, 73, 97, 121]
clock = accessor(np.arange(25, dtype='<f4') / 24, 5126, 'SCALAR', min=[0], max=[1])
for marker in markers[:-1]:
    channels, samplers = [], []
    for i, bone in enumerate(joints):
        for column, name in enumerate(('translation', 'rotation', 'scale')):
            values = np.array([row[i][column] for row in samples], dtype='<f4')
            if np.max(np.abs(values-values[0])) < .00001:
                continue
            track = values[marker.frame-1:marker.frame+24]
            channels.append({'sampler': len(samplers), 'target': {'node': i, 'path': name}})
            samplers.append({'input': clock, 'interpolation': 'LINEAR',
                             'output': accessor(track, 5126, 'VEC'+str(track.shape[1]))})
    doc['animations'].append({'name': marker.name, 'channels': channels, 'samplers': samplers})
    print(marker.name, len(channels), 'tracks')

data.extend(b'\0' * (-len(data) % 4))
doc['buffers'] = [{'byteLength': len(data)}]
metadata = json.dumps(doc, separators=(',', ':'), allow_nan=False).encode()
metadata += b' '*(-len(metadata) % 4)
header = struct.pack('<4sIIII', b'glTF', 2, 28+len(data)+len(metadata), len(metadata), 0x4E4F534A)
blob = header+metadata+struct.pack('<II', len(data), 0x004E4942)+data
assert len(blob) < 4_194_304
target.write_bytes(blob)
print('Reopened', len(joints), 'bones', len(actors), 'bound pieces', sha256(source.read_bytes()).hexdigest())
print('GLB', len(blob), 'bytes', sha256(blob).hexdigest())
