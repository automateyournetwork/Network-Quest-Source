# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Reopen the C09 source, check the survey, then bake a lightweight GLB.

The room has one camera. Bake a directional and ambient occlusion pass at
mesh vertices for this camera. Export static ironwork in batches and keep
the cast, witness, lamp circuits and branch states independently replaceable.
No texture atlas, vendor extension or external file is needed.
"""
from pathlib import Path
import hashlib
import json
import math
import struct
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import numpy as np

root = Path(__file__).resolve().parent
source = root/'canopy.blend'
destination = root.parents[3]/'public/assets/spec002/rooms/C09/canopy.glb'
destination.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
scene = bpy.context.scene
camera = scene.camera
assert scene['assetId'] == 'spec002:C09' and camera.name == 'C09_camera'
assert camera.data.type == 'ORTHO' and camera.data.ortho_scale == 20
assert not bpy.data.libraries and not any(image.filepath for image in bpy.data.images)
assert len(scene.objects) > 100 and any(o.modifiers for o in scene.objects)

# Unhide the alternative cable paths for export, leaving the saved scene
# in the intact position. The browser selects the currently observed pairs.
for collection in bpy.data.collections:
    collection.hide_viewport = False
bpy.context.view_layer.update()
deps = bpy.context.evaluated_depsgraph_get()
markers = {}
for item in scene.objects:
    if item.type != 'EMPTY' or not item.name.startswith('C09_'):
        continue
    u, v, z = world_to_camera_view(scene, camera, item.location)
    markers[item.name] = [round(u*1200, 2), round((1-v)*540, 2)]
for name, cx, cy in [('A1', 495, 134), ('A2', 705, 134), ('B1', 245, 230),
                     ('B2', 313, 349), ('C1', 955, 230), ('C2', 887, 349)]:
    x, y = markers['C09_leaf_'+name]
    assert abs(x-cx) < .01 and abs(y-cy) < .01
for label in ('entry', 'A', 'B', 'C'):
    item = scene.objects['C09_walk_'+label]
    hit, at, *_ = scene.ray_cast(deps, item.location+Vector((0, 0, .04)), (0, 0, -1))
    assert hit and abs(at.z-item.location.z) < .02, (item.name, at.z-item.location.z)
# Check each boot's actual low point. The named sole is a welt set into
# the lower body of the boot. Projecting its rotated box overstates depth.
for side in ('L', 'R'):
    boot = scene.objects['CH01_boot_' + side]
    contact = min((boot.matrix_world @ v.co).z for v in boot.data.vertices)
    assert abs(contact-scene.objects['C09_walk_entry'].location.z) < .001
print('Survey', markers, flush=True)

def batch(item):
    name = item.users_collection[0].name
    if name == 'Alder_lights':
        return 'C09_Alder_lights'
    if name.startswith('C09_'):
        return name
    if name.startswith('10 ·'):
        return 'C09_sky'
    if item.users_collection[0].name in tree_collections:
        return 'C09_witness'
    if item.name.startswith(('Peened rivet', 'Sawn grain', 'Graduation', 'Safety bar', 'Reed',
                             'Clasp', 'Fishplate', 'Rail', 'Spoke', 'Sill',
                             'Dome cornice', 'Strut', 'Stack', 'Lattice', 'Brace', 'Copper rib',
                             'Rising band', 'Handrail', 'Tension line', 'Spire', 'Chamfer')):
        return 'C09_ornament'
    return 'C09_works'


tree_collections = {c.name for c in bpy.data.collections['40 · Spanning Tree'].children}
mats = list(bpy.data.materials)
points, normals, finishes, surfaces, groups, visible = [], [], [], [], [], []
offset = 0
for obj in sorted(scene.objects, key=lambda x: x.name):
    if obj.type != 'MESH' or obj.users_collection[0].name.startswith('99 ·'):
        continue
    # Read the actual saved bevels and split normals. Smooth joints retain a
    # shared normal, and panel edges remain sharp.
    item = obj.evaluated_get(deps)
    mesh = item.data
    position = np.empty((len(mesh.vertices), 3), dtype=np.float32)
    mesh.vertices.foreach_get('co', position.ravel())
    index = np.empty(len(mesh.loops), dtype=np.int32)
    mesh.loops.foreach_get('vertex_index', index)
    normal = np.empty((len(index), 3), dtype=np.float32)
    mesh.corner_normals.foreach_get('vector', normal.ravel())
    world = np.asarray(item.matrix_world)
    points.append(position[index] @ world[:3, :3].T + world[:3, 3])
    normals.append(normal @ np.linalg.inv(world[:3, :3]))
    finishes.extend([mats.index(obj.data.materials[0])]*len(index))
    triangles = np.empty((len(mesh.loop_triangles), 3), dtype=np.int32)
    mesh.loop_triangles.foreach_get('loops', triangles.ravel())
    group = batch(obj)
    groups.extend([group]*len(index))
    surfaces.append(triangles+offset)
    if not (group == 'C09_receipt' or group.endswith('_A1C2') or group.startswith(('C09_down_', 'C09_transit_'))):
        visible.append(triangles+offset)
    offset += len(index)

faces = np.concatenate(surfaces)
points = np.concatenate(points)
normals = np.concatenate(normals)
normals /= np.maximum(1e-8, np.linalg.norm(normals, axis=1)[:, None])
finishes = np.asarray(finishes)
groups = np.asarray(groups)
normals[groups == 'C09_sky'] = (0, -1, 0)
# Weld coincident face corners before sampling. Quantize normals only for
# the equality check. Triangulation and physical coordinates are preserved.
key = np.column_stack([points.round(6), normals.round(4), finishes])
_, first, inverse = np.unique(key, axis=0, return_index=True, return_inverse=True)
inverse = inverse.flatten()
geometry = points[first]
n = normals[first]
ids = finishes[first]
source_groups = groups[first]
occluders = inverse[np.concatenate(visible)]
tree = BVHTree.FromPolygons(geometry, occluders, all_triangles=True)
print(len(first), 'corners', len(faces), 'triangles', flush=True)


def unit(p):
    return np.asarray(p)/np.linalg.norm(p, axis=-1, keepdims=True).clip(.0001)


def positive(a):
    return np.maximum(0, a)


view = unit(np.asarray(camera.matrix_world)[:3, 2])
keylight = unit([-.64, -.48, .88])
rim = unit([.49, .51, .87])
rgb = np.asarray([m.diffuse_color[:3] for m in mats])[ids]
metal = np.asarray([m.metallic for m in mats])[ids]
rough = np.asarray([m.roughness for m in mats])[ids]
glow = np.asarray([m.get('glow', 0) for m in mats])[ids]
distant = source_groups == 'C09_sky'
coarse = np.array([unit(v) for v in ([1, 0, .33], [-1, 0, .3], [0, -1, .06], [0, .8, .5])])
occlusion = np.ones(len(first))
shade = np.ones(len(first))
for i in np.flatnonzero(~distant & (glow < .4)):
    start = geometry[i]+n[i]*.009
    blocked = 0
    for direction in coarse+n[i]*1.25:
        t = tree.ray_cast(start, direction, .58)[3]
        if t is not None:
            blocked += 1-t/.58
    occlusion[i] = 1-blocked*.168
    if tree.ray_cast(start, keylight, 8)[3] is not None:
        shade[i] = .22

def illuminate(direction, amount, tint):
    lit = positive(np.sum(n*direction, axis=1))
    highlight = positive(np.sum(n*unit(direction+view), axis=1))**(8+90*(1-rough)**2)
    spec = (.17+metal*.62)*highlight
    return (rgb*lit[:, None]+spec[:, None]*(rgb*.48+.52))*np.asarray(tint)*np.asarray(amount).reshape(-1, 1)


# Cyan bounce from the gorge and brass from the overhead maintenance lamps.
ambient = (.19+.08*n[:, 2])[:, None]*[.62, 1.26, 1.63]
baked = ambient*rgb + illuminate(keylight, shade*.99, [1, .81, .62])
baked += illuminate(rim, .69, [.53, .97, 1.1])
baked += illuminate(unit([.41, -.86, -.21]), .27, [1, .56, .29])
for lamp in scene.objects:
    if lamp.type != 'LIGHT' or lamp.data.type != 'POINT':
        continue
    v = np.asarray(lamp.location)-geometry
    falloff = lamp.data.energy*.047/(.08+np.sum(v*v, axis=1))
    baked += illuminate(unit(v), falloff, lamp.data.color[:])
# Worn plank seams and the broad ambient shadows underneath fixed fittings.
# The boot and wing contacts move with the registered cast in play.
x = 600 + geometry[:, 0]*60
y = geometry[:, 1]*60
z = geometry[:, 2]*60
on_deck = (z < .45) & (z > -1.2)
def pool(cx, row, rx, ry):
    return np.exp(-((x-cx)/rx)**2-((y-(430-row)/.48481)/ry)**2)
dark = .82*pool(600, 388, 103, 103)+.81*pool(336, 478, 71, 48)+.76*pool(953, 447, 44, 33)
for u in (313, 887):
    dark += .68*pool(u, 403, 35, 32)
for u in (136, 1064):
    dark += .73*pool(u, 486, 38, 36)
for u in (231, 969):
    dark += .65*pool(u, 389, 35, 36)
baked[on_deck] *= (1-np.minimum(.87, dark[on_deck]))[:, None]
baked *= occlusion[:, None]
baked *= np.where(glow > .5, .20, 1)[:, None]
baked += glow[:, None]*rgb
baked = baked/(1+.73*positive(baked-.71))
# Atmospheric falloff into the lower city. Keep distant profiles readable
# through both the overhead lines and the open framework.
up = np.asarray(camera.matrix_world)[:3, 1]
row = 270 - (geometry-np.asarray(camera.location)) @ up * 60
horizon = np.exp(-((row-114)/210)**2-((geometry[:, 0]-1)/8.8)**2)
baked[distant] = (rgb*(.27+1.12*horizon[:, None]))[distant]
baked[distant] += (np.array([.008, .026, .022])*horizon[:, None])[distant]
baked = baked.clip(0, 1)

# A self-contained GLB with a single unlit vertex colour material. A primitive
# per circuit permits toggling a report without touching unrelated buffers.
axis = Matrix.Rotation(-math.pi/2, 4, 'X')
doc = {
    'asset': {'version': '2.0', 'generator': 'Network Quest · C09 camera bake',
              'copyright': 'John Capobianco, 2026. CC BY 4.0'},
    'scene': 0, 'scenes': [{'name': 'C09', 'nodes': []}], 'nodes': [],
    'cameras': [{'name': camera.name, 'type': 'orthographic', 'orthographic': {
        'xmag': 10, 'ymag': 4.5, 'znear': camera.data.clip_start, 'zfar': camera.data.clip_end}}],
    'meshes': [], 'materials': [{'name': 'C09 · fixed lighting',
        'extensions': {'KHR_materials_unlit': {}}, 'doubleSided': True}],
    'extensionsUsed': ['KHR_materials_unlit'], 'accessors': [], 'bufferViews': [],
}
data = bytearray()

def append(node):
    doc['scenes'][0]['nodes'].append(len(doc['nodes']))
    doc['nodes'].append(node)


def accessor(array, component, kind, **extra):
    while len(data) % 4:
        data.append(0)
    doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(data), 'byteLength': array.nbytes})
    data.extend(array.tobytes())
    doc['accessors'].append({'bufferView': len(doc['bufferViews'])-1, 'componentType': component,
                             'type': kind, 'count': len(array), **extra})
    return len(doc['accessors'])-1


for name in sorted(markers):
    obj = scene.objects[name]
    marker = {'name': name, 'translation': list(axis @ obj.location)}
    if name.startswith('C09_glow_'):
        marker['extras'] = {'radius': obj.empty_display_size}
    append(marker)
quaternion = (axis @ camera.matrix_world).to_quaternion()
append({'name': camera.name, 'camera': 0, 'translation': list(axis @ camera.location),
        'rotation': [quaternion.x, quaternion.y, quaternion.z, quaternion.w]})
for group in sorted(set(groups)):
    selected = faces[groups[faces[:, 0]] == group]
    chosen, local = np.unique(inverse[selected], return_inverse=True)
    pos = (geometry[chosen] @ np.array(axis)[:3, :3].T).astype('<f4')
    if group == 'C09_tailoring':
        pos -= np.asarray(axis @ scene.objects['C09_walk_entry'].location)
        pos = (pos @ np.array(Matrix.Rotation(.36, 3, 'Y')).T).astype('<f4')
    color = np.column_stack((baked[chosen], np.ones(len(pos))))
    color = np.rint(65535*color).astype('<u2')
    small = len(pos) <= 65535
    indices = local.flatten().astype('<u2' if small else '<u4')
    primitive = {'material': 0, 'attributes': {
        'POSITION': accessor(pos, 5126, 'VEC3', min=pos.min(axis=0).tolist(), max=pos.max(axis=0).tolist()),
        'COLOR_0': accessor(color, 5123, 'VEC4', normalized=True)},
        'indices': accessor(indices, 5123 if small else 5125, 'SCALAR')}
    node = {'name': group, 'mesh': len(doc['meshes'])}
    if group == 'C09_tailoring':
        node['translation'] = list(axis @ scene.objects['C09_walk_entry'].location)
        node['rotation'] = [0, math.sin(-.18), 0, math.cos(-.18)]
    append(node)
    doc['meshes'].append({'name': group, 'primitives': [primitive]})
    print(group, len(selected), len(pos))
while len(data) % 4:
    data.append(0)
doc['buffers'] = [{'byteLength': len(data)}]
metadata = json.dumps(doc, separators=(',', ':')).encode('utf-8')
metadata += b' '*(-len(metadata) % 4)
header = struct.pack('<4sIIII', b'glTF', 2, 28+len(data)+len(metadata), len(metadata), 0x4E4F534A)
blob = header+metadata+struct.pack('<II', len(data), 0x004E4942)+data
destination.write_bytes(blob)
print('Source', len(scene.objects), 'objects ·', hashlib.sha256(source.read_bytes()).hexdigest())
print('GLB', len(blob), 'bytes ·', hashlib.sha256(blob).hexdigest())
