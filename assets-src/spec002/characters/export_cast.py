# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Reopen and export a saved resident. See cast.md for the glTF contract.

Each rigid moving group gets one coloured mesh, regardless of its detail in
Blender. Precompute the light at the main camera following the C09 / T107
palette and contact bake. The original bevels and handles stay editable.
"""
import hashlib
import json
import math
import struct
import sys
from pathlib import Path
import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

here = Path(__file__).resolve().parent
root = here.parents[2]
register = json.loads((here.parent/'asset-manifest.json').read_text())
axis = Matrix.Rotation(-math.pi/2, 4, 'X')
swap = np.asarray(axis.to_3x3())


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def normalized(values):
    return values / np.maximum(1e-9, np.linalg.norm(values, axis=-1, keepdims=True))


def gltf_transform(matrix):
    p, r, s = matrix.decompose()
    assert (s-Vector((1, 1, 1))).length < 1e-5
    return {'translation':list(p), 'rotation':[r.x, r.y, r.z, r.w]}


def capture(scene, anchor, actor, tag):
    """Survey the registered view, reference boots, contacts and rotation channels."""
    code = scene['roomId'].split(':')[1]
    camera = scene.camera
    assert camera.name == code+'_camera' and camera.data.type == 'ORTHO' and camera.data.ortho_scale == 20
    assert abs(math.degrees(camera.rotation_euler.x)-61)<.001
    assert not bpy.data.libraries and not any(img.filepath for img in bpy.data.images)
    assert scene.render.fps == 24 and scene.render.fps_base == 1
    scene.frame_set(1)
    def plate(v):
        x, y, _ = world_to_camera_view(scene, camera, v)
        return [round(x*1200, 3), round((1-y)*540, 3)]
    pins = {o.name:plate(o.location) for o in scene.objects if o.type == 'EMPTY' and o.name.startswith(code+'_')}
    for side in ('L','R'):
        boot = scene.objects['CH01_boot_'+side]
        low = min((boot.matrix_world @ v.co).z for v in boot.data.vertices)
        assert abs(low-scene.objects[code+'_walk_entry'].location.z)<.001, low
    assert actor['body'].location == anchor.location
    assert scene['assetId'] == 'spec002:ASSET-'+tag
    contacts = {'CH01': ['Boot sole'], 'CH02': ['Dock mat', 'Rear paddle'],
                'CH04':['Mirror foot', 'Black return', 'Talon sole'], 'CH05':['Register', 'Moth sole']}
    contacts.update({'CH06':['Step foot', 'Heron sole'], 'CH07':['Mouse sole'], 'CH08':['Step foot', 'Brass sole'],
                     'CH09':['Step foot', 'Dress sole'], 'CH10':['Step foot', 'Clog sole'], 'CH11':['Bell sole'],
                     'CH12':['Step foot', 'Otter heel'],
                     'CH13':['Lamp sole'], 'CH14':['Foundry shoe'], 'CH15':['Perch foot', 'Finch toe'],
                     'CH16':['Deck boot'], 'CH17':['Weaver sole'], 'CH18':['Court heel'], 'CH19':['Courier sole']})
    contacts.update({'CH20':['Bracket foot', 'Swift toe'], 'CH21':['Owl toe'],
                     'CH22':['Shell foot'], 'CH23':['Lead sole'], 'CH24':['Inspector heel'],
                     'CH25':['Postal sole']})
    guide = bpy.data.collections['97 · Contact survey']
    results = {}
    for prefix in contacts[tag]:
        for mesh in scene.objects:
            if mesh.get('performer') != tag or not mesh.name.startswith(prefix):
                continue
            bottom = min((mesh.matrix_world @ v.co).z for v in mesh.data.vertices)
            seat = mesh.matrix_world.translation
            gap = []
            supports = []
            for surface in list(guide.objects)+list(scene.objects):
                if surface.type != 'MESH' or surface == mesh or surface.get('contact'):
                    continue
                if (surface not in list(guide.objects) and
                        (surface.get('performer') != tag or surface.parent != actor['body'])):
                    continue
                inv = surface.matrix_world.inverted()
                start = Vector((seat.x,seat.y,bottom+.015))
                hit, at, *_ = surface.ray_cast(inv @ start, inv.to_3x3() @ Vector((0,0,-1)))
                if hit:
                    z = (surface.matrix_world @ at).z
                    gap.append(abs(bottom-z))
                    supports.append(surface.name)
            assert gap and min(gap)<.001,(prefix, mesh.name, min(gap,default='no support'))
            i = gap.index(min(gap))
            results[mesh.name] = {'on':supports[i], 'gapMm':round(gap[i]*1000,4), 'plate':plate(seat)}
    assert all(any(name.startswith(prefix) for name in results) for prefix in contacts[tag])
    poses = {}
    for i, clip in enumerate(scene['actions']):
        start = 1+i*20
        assert scene.timeline_markers[clip].frame == start
        pose = {name:[] for name in actor if name != 'body'}
        for frame in range(start, start+19):
            scene.frame_set(frame)
            for name in pose:
                rotation = gltf_transform(axis @ actor[name].matrix_local @ axis.inverted())['rotation']
                if pose[name] and np.dot(pose[name][-1], rotation)<0:
                    rotation = [-q for q in rotation]
                pose[name].append(rotation)
        assert any(abs(v) > .01 for track in pose.values() for sample in track for v in sample[:3])
        poses[clip] = pose
    scene.frame_set(1)
    return pins, results, poses


def read_meshes(scene, actor, tag, code):
    deps = bpy.context.evaluated_depsgraph_get()
    groups = {}
    for key, hinge in actor.items():
        groups[key] = (hinge.matrix_world, [obj for obj in hinge.children if obj.type=='MESH' and not obj.get('contact')])
    groups['shade'] = (actor['body'].matrix_world, [o for o in scene.objects if o.get('contact')])
    if tag == 'CH04':
        # C11 has an engraved background until its set is furnished. Stage
        # the original city tailoring at the same offset as in C07.
        base = Matrix.Translation(scene.objects['C11_walk_entry'].location) @ Matrix.Rotation(-.36,4,'Z')
        groups['tailoring'] = (base, list(bpy.data.collections['C11_tailoring'].objects))
    mats = list(bpy.data.materials)
    output = {}
    for name, (origin, parts) in groups.items():
        arrays, faces, count = [], [], 0
        for part in sorted(parts, key=lambda o:o.name):
            item = part.evaluated_get(deps)
            data = item.data
            pos = np.empty((len(data.vertices),3),dtype=np.float32)
            data.vertices.foreach_get('co',pos.ravel())
            idx = np.empty(len(data.loops),dtype=np.int32)
            data.loops.foreach_get('vertex_index',idx)
            normal = np.empty((len(idx),3),dtype=np.float32)
            data.corner_normals.foreach_get('vector',normal.ravel())
            matrix = np.asarray(item.matrix_world)
            xyz = pos[idx] @ matrix[:3,:3].T + matrix[:3,3]
            normals = normalized(normal @ np.linalg.inv(matrix[:3,:3]))
            material = np.full(len(idx),mats.index(part.data.materials[0]))
            alpha = np.ones(len(idx))
            if name == 'shade':
                attr = data.color_attributes['Falloff'].data
                alpha = np.asarray([v.color[3] for v in attr])[idx]
            arrays.append(np.column_stack([xyz,normals,material,alpha]))
            tris = np.empty((len(data.loop_triangles),3),dtype=np.int32)
            data.loop_triangles.foreach_get('loops',tris.ravel())
            faces.append(tris+count)
            count += len(idx)
        corners = np.concatenate(arrays)
        indices = np.concatenate(faces)
        key = corners.round(6)
        _, first, inverse = np.unique(key,axis=0,return_index=True,return_inverse=True)
        vertices = corners[first]
        tris = inverse.flatten()[indices]
        tri = vertices[tris,:3]
        areas = np.linalg.norm(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]),axis=1)
        assert np.all(np.isfinite(vertices))
        assert len(tris)<65536
        # A clamped bevel can leave a zero-area face on the lip of a plate.
        # Exclude only the collapsed triangles, and compact the vertex table.
        kept = tris[areas>1e-11]
        used, local = np.unique(kept,return_inverse=True)
        output[name] = (vertices[used], local.reshape(-1,3), np.asarray(origin.inverted()), len(tris)-len(kept))
    return output, mats


def bake(groups, materials, camera):
    chunks, faces, start = [], [], 0
    for name, (vertices, indices, _, _) in groups.items():
        chunks.append(vertices)
        if name not in ('shade','tailoring'):
            faces.append(indices+start)
        start += len(vertices)
    data = np.concatenate(chunks)
    p = data[:,:3]
    tree = BVHTree.FromPolygons(p, np.concatenate(faces), all_triangles=True)
    n = data[:,3:6]
    ids = data[:,6].astype(np.int32)
    rgb = np.asarray([m.diffuse_color[:3] for m in materials])[ids]
    metal = np.asarray([m.metallic for m in materials])[ids]
    rough = np.asarray([m.roughness for m in materials])[ids]
    glow = np.asarray([m.get('glow',0) for m in materials])[ids]
    view = normalized(np.asarray(camera.matrix_world)[:3,2])
    key = normalized([-.55,-.52,.8])
    edge = normalized([.6,.47,.94])
    near = np.ones(len(data))
    direct = np.ones(len(data))
    rays = normalized(np.asarray([[1,0,.37],[-1,0,.26],[0,-1,.15],[0,.75,.71]]))
    for i in np.flatnonzero(glow<.4):
        src = p[i]+n[i]*.004
        for direction in rays+1.18*n[i]:
            d = tree.ray_cast(src,direction,.28)[3]
            if d is not None:
                near[i] -= .155*(1-d/.28)
        if tree.ray_cast(src,key,4)[3] is not None:
            direct[i] = .28

    def lamp(direction, amount, tint):
        intensity = np.maximum(0, n @ direction)
        shine = np.maximum(0, n @ normalized(direction+view))**(10+100*(1-rough)**2)
        spec = (.16+metal*.64)*shine
        return (rgb*intensity[:,None]+spec[:,None]*(rgb*.44+.56))*np.asarray(tint)*np.asarray(amount).reshape(-1,1)

    light = rgb*(.22+.09*n[:,2])[:,None]*[.77,1.19,1.44]
    light += lamp(key,direct*1.03,[1,.82,.68])
    light += lamp(edge,.74,[.53,.97,1.13])
    light += lamp(normalized([.36,-.81,-.26]),.34,[1,.66,.4])
    light *= near[:,None]
    light = light/(1+.72*np.maximum(0, light-.73))
    light += rgb*glow[:,None]
    return np.column_stack([light.clip(0,1),data[:,7]])


def encode(groups, colors, joints, poses, scene, tag, code):
    doc = {'asset':{'version':'2.0','generator':'Network Quest · articulated residents',
            'copyright':'John Capobianco / Network Quest, 2026. CC BY 4.0'},
           'scene':0,'scenes':[{'name':code+'_players_'+tag,'nodes':[]}],
           'nodes':[], 'meshes':[], 'animations':[], 'accessors':[], 'bufferViews':[],
           'extensionsUsed':['KHR_materials_unlit'],
           'materials':[{'name':title,'doubleSided':True,'extensions':{'KHR_materials_unlit':{}},
                         'alphaMode':mode} for title,mode in [('City light','OPAQUE'),('Ground shade','BLEND')]]}
    binary = bytearray()
    def accessor(data, kind, component=5126, **extra):
        while len(binary)%4:
            binary.append(0)
        doc['bufferViews'].append({'buffer':0, 'byteOffset':len(binary), 'byteLength':data.nbytes})
        binary.extend(data.tobytes())
        doc['accessors'].append({'bufferView':len(doc['bufferViews'])-1,'componentType':component,
                                 'type':kind,'count':len(data), **extra})
        return len(doc['accessors'])-1
    def add_node(item, parent=None):
        at = len(doc['nodes'])
        (doc['scenes'][0] if parent is None else doc['nodes'][parent]).setdefault(
            'nodes' if parent is None else 'children',[]).append(at)
        doc['nodes'].append(item)
        return at

    ids = {}
    ordered = ['body']+sorted(set(groups)-{'body'})
    painted, offset = {}, 0
    for label, (points, *_) in groups.items():
        painted[label] = colors[offset:offset+len(points)]
        offset += len(points)
    for name in ordered:
        raw, faces, transform, _ = groups[name]
        pos = ((raw[:,:3] @ transform[:3,:3].T + transform[:3,3]) @ swap.T).astype('<f4')
        tint = np.rint(painted[name]*65535).astype('<u2')
        assert len(pos)<65536
        node = {'name':tag+'_'+name, 'mesh':len(doc['meshes'])}
        primitive = {'material':int(name=='shade'), 'attributes':{
                     'POSITION':accessor(pos,'VEC3',min=pos.min(axis=0).tolist(),max=pos.max(axis=0).tolist()),
                     'COLOR_0':accessor(tint,'VEC4',5123,normalized=True)},
                     'indices':accessor(faces.flatten().astype('<u2'),'SCALAR',5123)}
        parent = None
        if name == 'body':
            node['extras'] = {'assetId':scene['assetId'], 'subject':scene['subject'], 'anchor':code+'_'+tag}
        elif name == 'tailoring':
            node['name'] = 'C11_tailoring'
        else:
            parent = ids['body']
            if name != 'shade':
                node.update(gltf_transform(axis @ joints[name].matrix_local @ axis.inverted()))
        doc['meshes'].append({'name':node['name'], 'primitives':[primitive]})
        ids[name] = add_node(node, parent)
    if tag == 'CH04':
        camera = scene.camera
        doc['cameras'] = [{'name':camera.name,'type':'orthographic','orthographic':{
            'xmag':10,'ymag':4.5,'znear':.1,'zfar':150}}]
        add_node({'name':camera.name,'camera':0,**gltf_transform(axis @ camera.matrix_world)})
        for obj in sorted(scene.objects,key=lambda o:o.name):
            if obj.type=='EMPTY' and obj.name.startswith('C11_'):
                add_node({'name':obj.name,'translation':list(axis @ obj.location),
                          'extras':{'heading':obj.get('heading',0)}})
    time = accessor((np.arange(19)/24).astype('<f4'),'SCALAR',min=[0],max=[.75])
    for name, pose in poses.items():
        clip = {'name':name,'samplers':[],'channels':[]}
        for label, track in sorted(pose.items()):
            clip['channels'].append({'sampler':len(clip['samplers']),'target':{'node':ids[label],'path':'rotation'}})
            clip['samplers'].append({'input':time,'output':accessor(np.asarray(track,dtype='<f4'),'VEC4')})
        doc['animations'].append(clip)
    while len(binary)%4:
        binary.append(0)
    doc['buffers']=[{'byteLength':len(binary)}]
    metadata=json.dumps(doc,separators=(',',':')).encode()
    metadata += b' '*(-len(metadata)%4)
    header=struct.pack('<4sIIII',b'glTF',2,28+len(binary)+len(metadata),len(metadata),0x4E4F534A)
    return header+metadata+struct.pack('<II',len(binary),0x004E4942)+binary


def export(tag):
    assert tag in ('CH01','CH02','CH04','CH05','CH06','CH07','CH08','CH09','CH10','CH11','CH12',
                   'CH13','CH14','CH15','CH16','CH17','CH18','CH19','CH20','CH21','CH22','CH23','CH24','CH25')
    asset = next(a for a in register['assets'] if a['assetId']=='spec002:ASSET-'+tag)
    code = asset['roomId'].split(':')[-1]
    native = root/asset['source']
    dest = root/asset['export']
    bpy.ops.wm.open_mainfile(filepath=str(native),load_ui=False,use_scripts=False)
    scene = bpy.context.scene
    anchor = scene.objects[code+'_'+tag]
    joints = {item['joint']:item for item in scene.objects if 'joint' in item}
    survey, contacts, poses = capture(scene,anchor,joints,tag)
    groups, mats = read_meshes(scene,joints,tag,code)
    colors = bake(groups,mats,scene.camera)
    blob = encode(groups,colors,joints,poses,scene,tag,code)
    assert len(blob)<4*1024*1024
    dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_bytes(blob)
    objects = [obj for obj in scene.objects if obj.get('performer') == tag]
    summary = {k:asset[k] for k in ('assetId','title','author','roomId','semanticIdentity','source','export','use','limitation')}
    counts = {key:len(value[1]) for key,value in sorted(groups.items())}
    summary.update({'license':'CC-BY-4.0', 'sourceSha256':digest(native),'exportSha256':digest(dest),
        'exportBytes':len(blob),'blender':bpy.app.version_string,'camera':scene.camera.name,'anchors':survey,
        'origin':list(anchor.location),'contacts':contacts,'meshes':len(objects),
        'bevels':sum(m.type=='BEVEL' for o in objects for m in o.modifiers),
        'materials':len({o.data.materials[0].name for o in objects}),
        'joints':sorted(joints.keys()),'clips':list(poses),'triangles':counts,
        'collapsedFacesExcluded':sum(g[3] for g in groups.values())})
    # Load the actual runtime binary in an empty Blender process state. Verify
    # that each moving group, colour set and strip survived reimport.
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(dest))
    meshes = [obj for obj in bpy.context.scene.objects if obj.type=='MESH']
    assert len(meshes)==len(groups) and all(obj.data.color_attributes for obj in meshes)
    assert all(any(action.name.startswith(label) for action in bpy.data.actions) for label in poses)
    after = sum(len(obj.data.loop_triangles) for obj in meshes)
    assert after==sum(counts.values()),(after, counts)
    summary['importedTriangles'] = after
    summary['importedColourMeshes'] = len(meshes)
    native.with_name('survey.json').write_text(json.dumps(summary,indent=2,ensure_ascii=False)+'\n')
    print('VERIFIED',tag,after,'triangles',len(blob),'bytes',summary['exportSha256'])


for requested in sys.argv[sys.argv.index('--')+1:]:
    export(requested)
