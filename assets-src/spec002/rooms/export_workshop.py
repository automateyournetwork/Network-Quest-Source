# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Reopen and inspect a city workshop, bake and export its two-camera model.

The Canopy vertex baker supplies the lighting model and self-contained
geometry encoding. The city workshop registration adds real walk contacts,
the second camera and the switches operated by actual player readings.
"""
import sys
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

code = sys.argv[sys.argv.index('--')+1]
register = json.loads((root.parent/'asset-manifest.json').read_text())
if code not in ('C01','C02','C03','C04','C05','C06','C07','C08','C10','C11','C12'):
    raise ValueError('Use the approved Canopy master for C09.')
room = next(a for a in register['assets'] if a['batch'] in ('T107', 'T108', 'T109', 'T110') and a['roomId'] == 'spec002:' + code)
source = root.parents[2]/room['source']
destination = root.parents[2]/room['export']
destination.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
scene = bpy.context.scene
camera = scene.camera

assert scene['assetId'] == room['assetId'] and camera.name == room['camera']
lens = scene.objects[code+'_lens']
assert lens.data.type == 'ORTHO' and lens['aspect'] == 3.25
assert camera.data.type == 'ORTHO' and camera.data.ortho_scale == 20
assert not bpy.data.libraries and not any(image.filepath for image in bpy.data.images)
assert len(scene.objects) > 1000 and any(o.modifiers for o in scene.objects)
for collection in bpy.data.collections:
    collection.hide_viewport = False
bpy.context.view_layer.update()
deps = bpy.context.evaluated_depsgraph_get()
markers = {}
for item in scene.objects:
    if item.type != 'EMPTY' or not item.name.startswith(code+'_'):
        continue
    u, v, z = world_to_camera_view(scene, camera, item.location)
    markers[item.name] = [round(u*1200, 2), round((1-v)*540, 2)]
for name in ('entry','0','1','2'):
    item = scene.objects[code+'_walk_'+name]
    hit, at, *_ = scene.ray_cast(deps, item.location+Vector((0, 0, .04)), (0, 0, -1))
    assert hit and abs(at.z-item.location.z)<.02, (item.name, at.z-item.location.z)
    assert code+'_photon_'+name in markers
columns = {'C03':(360,600,840), 'C04':(225,552,952), 'C05':(418,554,690), 'C06':(344,588,832),
           'C07':(210,600,990), 'C08':(326,600,874),
           'C10':(405,600,795), 'C11':(216,588,990), 'C12':(177,516,1008)}
for i, expected in enumerate(columns.get(code,(240,600,960))):
    assert abs(markers[code+'_tool_'+str(i)][0]-expected)<.1
if code=='C03':
    for i in range(5):
        x,y=markers[code+'_door_'+str(i)]
        assert abs(x-(255+172.5*i))<.1 and abs(y-112)<.1
for asset in register['assets']:
    if asset['roomId']==room['roomId'] and asset['kind'] in ('prop-model','character-model'):
        assert code+'_'+asset['assetId'].split('-')[-1] in markers
for side in ('L', 'R'):
    boot = scene.objects['CH01_boot_' + side]
    contact = min((boot.matrix_world @ v.co).z for v in boot.data.vertices)
    assert abs(contact-scene.objects[code+'_walk_entry'].location.z) < .001
focus = scene.objects[code+'_focus']
u,v,d = world_to_camera_view(scene,lens,focus.location)
assert abs(u-.5)<.001 and abs(v-.5)<.001
print('Survey',markers,flush=True)


def batch(item):
    name = item.users_collection[0].name
    if name.startswith(code+'_'):
        return name
    if name.startswith('10 ·'):
        return code+'_sky'
    if item.name.startswith(('Peened rivet','Grain','Graduation','Safety bar','Fluting','Fishplate',
                             'Copper rib','Chimney band','Sill detail','Rain fin','Rivet')):
        return code+'_ornament'
    return code+'_works'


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

    if not group.startswith(code+'_switch_'):
        visible.append(triangles+offset)
    offset += len(index)

faces = np.concatenate(surfaces)
points = np.concatenate(points)
normals = np.concatenate(normals)
normals /= np.maximum(1e-8, np.linalg.norm(normals, axis=1)[:, None])
finishes = np.asarray(finishes)
groups = np.asarray(groups)
normals[groups == code+'_sky'] = (0, -1, 0)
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
distant = source_groups == code+'_sky'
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

# Local occlusion for the fixed supports. Apprentice and Photon get their
# own moving contact patches on this exact plane at runtime.
x, y, z = geometry[:,0]*60+600, geometry[:,1]*60, geometry[:,2]*60
floor = (z<1.1)&(z>-.5)
deck = np.zeros(len(first))
for part in scene.objects:
    if part.name.startswith(('Counter ankle','Cast pedestal','Guard post','Mooring shoe')):
        px,py,_ = part.location*60
        deck += .55*np.exp(-((x-600-px)/35)**2-((y-py)/26)**2)
if code in ('C04','C05','C06','C07','C08','C10','C11','C12'):
    for seat in scene.objects:
        if 'contactWidth' not in seat:
            continue
        px,py,_ = seat.location*60
        deck += .83*np.exp(-((x-600-px)/seat['contactWidth'])**2-((y-py)/seat['contactDepth'])**2)
else:
    for centre in ([600] if code=='C03' else [240,600,960]):
        deck += .74*np.exp(-((x-centre)/(360 if code=='C03' else 151))**6-((y-123)/99)**4)
baked[floor] *= (1-np.minimum(.86,deck[floor]))[:,None]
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
    'asset': {'version': '2.0', 'generator': 'Network Quest · '+code+' camera bake',
              'copyright': 'John Capobianco, 2026. CC BY 4.0'},
    'scene': 0, 'scenes': [{'name': code, 'nodes': []}], 'nodes': [],

    'cameras': [],
    'meshes': [], 'materials': [{'name': code+' · fixed lighting',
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

    if name.startswith(code+'_glow_'):
        marker['extras'] = {'radius': obj.empty_display_size}
    if name.startswith(code+'_walk_'):
        marker['extras'] = {'heading': obj['heading']}
    if name.startswith(code+'_PR'):
        marker['extras'] = {'subject': obj['subject']}
    append(marker)
for index, shot in enumerate((camera,lens)):
    q = (axis @ shot.matrix_world).to_quaternion()
    half = shot.data.ortho_scale/2
    doc['cameras'].append({'name':shot.name,'type':'orthographic','orthographic':{
        'xmag':half,'ymag':half/shot.get('aspect',1200/540),
        'znear':shot.data.clip_start,'zfar':shot.data.clip_end}})
    append({'name': shot.name, 'camera': index, 'translation':list(axis @ shot.location),
            'rotation':[q.x,q.y,q.z,q.w]})
for group in sorted(set(groups)):
    selected = faces[groups[faces[:, 0]] == group]
    chosen, local = np.unique(inverse[selected], return_inverse=True)
    pos = (geometry[chosen] @ np.array(axis)[:3, :3].T).astype('<f4')
    if group == code+'_tailoring':
        pos -= np.asarray(axis @ scene.objects[code+'_walk_entry'].location)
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
    if group == code+'_tailoring':
        node['translation'] = list(axis @ scene.objects[code+'_walk_entry'].location)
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

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


inspection = {
    **{k:room[k] for k in ('assetId','roomId','camera','title','author','source','export')},
    'credit':scene['credit'], 'license':'CC-BY-4.0', 'method':'Original Blender geometry and vertex lighting',
    'blender':bpy.app.version_string,'sourceSha256':digest(source),'exportSha256':digest(destination),
    'entryCameraPlate':[1200,540], 'axes':'Drawing coordinates from top left, 60 units per metre',
    'shots':doc['cameras'],'anchors':markers,'sourceObjects':len(scene.objects),
    'bevels':sum(m.type=='BEVEL' for o in scene.objects for m in o.modifiers),
    'materials':len(mats),'draws':len(doc['meshes']),'triangles':len(faces),'exportBytes':len(blob),
    'switches':[g for g in sorted(set(groups)) if g.startswith(code+'_switch_')],
    'checks':['Native source opened without scripts or external media','Both soles on the entry seal',
              'Four cast placements per traveller, four walk surfaces','All reserved prop and resident seats',
              'Tool columns','Magnifier centred on its inspection plate'],
}
source.with_name('survey.json').write_text(json.dumps(inspection,indent=2,ensure_ascii=False)+'\n')
