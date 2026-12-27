# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Offline G5 room exporter. Adapted from the W05 baker and
assets-src/spec002/rooms/export_workshop.py. Never reconstructs a master.
Use -- Wxx to reopen and record both the fixed-light game and Cycles plate.
"""
import sys
import math
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import numpy as np
import struct
import json
import hashlib
from pathlib import Path

here=Path(__file__).resolve().parent
root=here.parents[3]

args=sys.argv[sys.argv.index('--')+1:]
room=args[0]
assert room in [f'W{i:02}' for i in range(1,25)]
here=here.parent/room
source=here/'room.blend'
target=root/'public/assets/spec007/rooms'/room/'room.glb'
plate=here/'plate.png'
target.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=False,use_scripts=False)
scene=bpy.context.scene
cam=scene.camera
height=scene.render.resolution_y
assert scene['roomId']=='spec007:'+room
assert cam.name==room+'_camera' and cam.data.ortho_scale==20 and cam.data.type=='ORTHO'
assert scene.render.resolution_x==1200 and height>0 and scene.render.resolution_percentage==100
assert scene.render.engine=='CYCLES'
assert not bpy.data.libraries and not [im for im in bpy.data.images if im.filepath]
assert not [t for t in bpy.data.texts if t.use_module]
bpy.context.view_layer.update()
deps=bpy.context.evaluated_depsgraph_get()
markers={}
owners={}
meshes=[]
placements={}
contacts={}
stops={}
nearby={}
cues={}
def xyz(vec):
    return [round(float(x),5) for x in vec]

for obj in scene.objects:
    if obj.users_collection[0].name.startswith('99 ·'):
        continue
    if obj.type=='MESH':
        assert obj.parent is not None and obj.parent.type=='EMPTY'
        meshes.append(obj)
    elif obj.type=='EMPTY':
        pos=obj.matrix_world.translation
        u,v,d=world_to_camera_view(scene,cam,pos)
        markers[obj.name]=[round(1200*u,3),round(height*(1-v),3)]
        if 'assetId' in obj:
            assert obj['assetId'] not in owners
            owners[obj['assetId']]=obj.name
            assert obj.users_collection[0].name==obj['assetId']
        if 'mountId' in obj:
            key=obj['mountId']
            assert key not in placements and obj.users_collection[0].name==key
            assert min(obj['bounds'])>0 and 0<u<1 and 0<v<1
            assert room+'_control_'+obj['station'] in scene.objects
            placements[key]=dict(node=obj.name,native=xyz(pos),web=xyz((pos.x,pos.z,-pos.y)),
                                 bounds=xyz(obj['bounds']),station=obj['station'])
        if 'nearby' in obj:
            nearby[obj['nearby']]=dict(node=obj.name,hit=xyz(pos),size=xyz(obj['size']))
        if 'cue' in obj:
            cues[obj.name]={k:obj[k] for k in ['cue','value','effect','by'] if k in obj}
        if 'hit' in obj:
            contacts[obj['hit']]=dict(hit=xyz(pos),size=xyz(obj['size']),
                                      label=markers.get(room+'_label_'+obj['hit']))
        if obj.name.startswith(room+'_walk_'):
            hit,at,_,_,floor,_=scene.ray_cast(deps,pos+Vector((0,0,.057)),(0,0,-1))
            assert hit and abs(at.z)<.055,(obj.name,at,floor)
            dest=obj.name.split('_',2)[2]
            photon=scene.objects[room+'_photon_'+dest].matrix_world.translation
            stops[dest]=dict(walk=xyz(pos),photon=xyz(photon),floor=floor.name)
for station in contacts:
    contacts[station]['label']=markers[room+'_label_'+station]
assert set(stops)==set(contacts)|{'entry'}
for side in ('L','R'):
    boot=scene.objects['CH01_boot_'+side]
    assert abs(min((boot.matrix_world @ v.co).z for v in boot.data.vertices))<.001
assert set(owners)=={scene['assetId']}
assert len(meshes)>100 and any(x.modifiers for x in meshes)
print('Reopened',len(meshes),'modeled meshes ·',len(placements),'mounts',flush=True)
points,normals,finishes,groups,faces=[],[],[],[],[]
names=list(sorted(markers))
offset=0
mats=list(bpy.data.materials)
for obj in meshes:
    ob=obj.evaluated_get(deps)
    me=ob.to_mesh()
    me.calc_loop_triangles()
    index=np.empty(len(me.loops),dtype=np.int32)
    me.loops.foreach_get('vertex_index',index)
    vertices=np.empty((len(me.vertices),3),dtype=np.float32)
    me.vertices.foreach_get('co',vertices.ravel())
    normal=np.empty((len(index),3),dtype=np.float32)
    me.corner_normals.foreach_get('vector',normal.ravel())
    mat=np.asarray(obj.matrix_world)
    points.append(vertices[index] @ mat[:3,:3].T + mat[:3,3])
    normals.append(normal @ np.linalg.inv(mat[:3,:3]))
    finishes.extend([mats.index(obj.data.materials[0])]*len(index))
    groups.extend([names.index(obj.parent.name)]*len(index))
    triangles=np.empty((len(me.loop_triangles),3),dtype=np.int32)
    me.loop_triangles.foreach_get('loops',triangles.ravel())
    faces.append(triangles+offset)
    offset+=len(index)
    ob.to_mesh_clear()
faces=np.concatenate(faces)
points=np.concatenate(points)
normals=np.concatenate(normals)
groups=np.asarray(groups)
finishes=np.asarray(finishes)
key=np.column_stack([points.round(6),normals.round(4),finishes,groups])
_,first,inverse=np.unique(key,axis=0,return_index=True,return_inverse=True)
inverse=inverse.flatten()
geometry=points[first]
n=normals[first]
ids=finishes[first]
tree=BVHTree.FromPolygons(geometry,inverse[faces],all_triangles=True)
print(len(first),'vertices',len(faces),'triangles',flush=True)
assert len(faces)+32920<500000

def unit(x):
    return np.asarray(x)/np.linalg.norm(x,axis=-1,keepdims=True).clip(.0001)

def positive(x):
    return np.maximum(x,0)

n=unit(n)
view=unit(np.asarray(cam.matrix_world)[:3,2])
keylight=unit([-.46,-.71,.96])
rim=unit([.66,.61,.72])
rgb=np.asarray([m.diffuse_color[:3] for m in mats])[ids]
metal=np.asarray([m.metallic for m in mats])[ids]
glow=np.asarray([m.get('glow',0) for m in mats])[ids]
occlusion=np.ones(len(first))
shade=np.ones(len(first))
directions=np.asarray([unit(v) for v in ([1,0,.18],[-1,0,.2],[0,1,.27],[0,-1,.31],[.15,-.14,.97])])
for i in np.flatnonzero(glow<.35):
    start=geometry[i]+n[i]*.007
    blocked=0
    for direction in directions+n[i]*1.16:
        d=tree.ray_cast(start,direction,.58)[3]
        if d is not None:
            blocked+=1-d/.58
    occlusion[i]=1-.149*blocked
    if tree.ray_cast(start,keylight,5)[3] is not None:
        shade[i]=.28

def illuminate(direction,amount,tint):
    diffuse=positive(np.sum(n*direction,axis=1))
    half=unit(direction+view)
    high=positive(np.sum(n*half,axis=1))**(20+64*metal)
    spec=(.123+.77*metal)*high
    return (rgb*diffuse[:,None]+spec[:,None]*(rgb*.52+.48))*np.asarray(tint)*np.asarray(amount).reshape(-1,1)

ambient=(.216+.056*n[:,2])[:,None]*[.81,1.16,1.59]
color=ambient*rgb+illuminate(keylight,shade*1.01,[1,.871,.708])
color+=illuminate(rim,.75,[.49,.97,1.09])
color+=illuminate(unit([.559,-.94,-.15]),.26,[1,.52,.28])
for obj in scene.objects:
    if obj.type!='LIGHT' or obj.data.type!='POINT':
        continue
    delta=np.asarray(obj.matrix_world.translation)-geometry
    inv=obj.data.energy*.024/(.15+np.sum(delta*delta,axis=1))
    color+=illuminate(unit(delta),inv,obj.data.color[:])
color*=occlusion[:,None]
color+=glow[:,None]*rgb
x,y,z=geometry.T

# Cool the shade beneath raised masonry and open a little reflected light
# toward the valley. Each scenery root may adjust its own overall exposure.
color*=(1-np.clip((np.abs(x)-8.25)*.15,0,.49))[:,None]
exposures=np.array([scene.objects[key].get('exposure',1.) for key in names])
color*=exposures[groups[first]][:,None]
color=(color/(1+.77*positive(color-.706))).clip(0,1)
assert np.isfinite(color).all()
axis=Matrix.Rotation(-np.pi/2,4,'X')
doc={
    'asset':{'version':'2.0','generator':'Network Quest · '+room+' · native vertex bake',
             'copyright':'2026 John Capobianco · CC BY 4.0'},
    'scene':0,'scenes':[{'name':room,'nodes':[]}],'nodes':[],'meshes':[],
    'accessors':[],'bufferViews':[],'extensionsUsed':['KHR_materials_unlit'],
    'materials':[{'doubleSided':True,'extensions':{'KHR_materials_unlit':{}}}],
    'cameras':[{'name':cam.name,'type':'orthographic','orthographic':{
        'xmag':10,'ymag':height/120,'znear':cam.data.clip_start,'zfar':cam.data.clip_end}}]}
data=bytearray()
def accessor(array,component,kind,**extra):
    while len(data)%4:
        data.append(0)
    doc['bufferViews'].append({'buffer':0,'byteOffset':len(data),'byteLength':array.nbytes})
    data.extend(array.tobytes())
    doc['accessors'].append({'bufferView':len(doc['bufferViews'])-1,'componentType':component,
                             'type':kind,'count':len(array),**extra})
    return len(doc['accessors'])-1

def loc(obj):
    return axis @ obj.matrix_world.translation

stats={}
for index,name in enumerate(names):
    ob=scene.objects[name]
    base=loc(ob)
    node={'name':name,'translation':list(base-loc(ob.parent) if ob.parent else base)}

    meta={}
    for key in ['assetId','mountId','station','hit','cue','value','effect','by','replaceWith','nearby']:
        if key in ob:
            meta[key]=ob[key]
    for key in ['size','bounds']:
        if key in ob:
            meta[key]=xyz(ob[key])
    if meta:
        node['extras']=meta
    if ob.children:
        children=[names.index(o.name) for o in ob.children if o.type=='EMPTY']
        if children:
            node['children']=sorted(children)
    selected=faces[groups[faces[:,0]]==index]
    if len(selected):
        chosen,local=np.unique(inverse[selected],return_inverse=True)
        pos=(geometry[chosen] @ np.asarray(axis)[:3,:3].T - np.asarray(base)).astype('<f4')
        rgba=np.rint(65535*np.column_stack([color[chosen],np.ones(len(chosen))])).astype('<u2')
        small=len(pos)<65536
        indices=local.flatten().astype('<u2' if small else '<u4')
        primitive={'material':0,'attributes':{
            'POSITION':accessor(pos,5126,'VEC3',min=pos.min(axis=0).tolist(),max=pos.max(axis=0).tolist()),
            'COLOR_0':accessor(rgba,5123,'VEC4',normalized=True)},
            'indices':accessor(indices,5123 if small else 5125,'SCALAR')}
        node['mesh']=len(doc['meshes'])
        doc['meshes'].append({'name':name,'primitives':[primitive]})
        stats[name]=len(selected)
    doc['nodes'].append(node)
    if ob.parent is None:
        doc['scenes'][0]['nodes'].append(index)
q=(axis@cam.matrix_world).to_quaternion()
doc['scenes'][0]['nodes'].append(len(doc['nodes']))
doc['nodes'].append({'name':cam.name,'camera':0,'translation':list(loc(cam)),'rotation':[q.x,q.y,q.z,q.w]})
while len(data)%4:
    data.append(0)
doc['buffers']=[{'byteLength':len(data)}]
meta=json.dumps(doc,separators=(',',':')).encode()
meta+=b' '*(-len(meta)%4)
target.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(data)+len(meta),len(meta),0x4e4f534a)+meta+struct.pack('<II',len(data),0x004e4942)+data)
def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

if '--draft' not in args:
    for key, cue in cues.items():
        if cue['effect']=='reveal':
            for child in scene.objects[key].children_recursive:
                child.hide_render=True
    scene.render.filepath=str(plate)
    scene.render.threads_mode='FIXED'
    scene.render.threads=2
    bpy.ops.render.render(write_still=True)
survey={
    'assetId':scene['assetId'],'roomId':scene['roomId'],'scene':scene.name,'camera':cam.name,
    'author':scene['author'],'license':scene['license'],'blender':bpy.app.version_string,
    'method':'Original Blender modeling, fixed-camera vertex light and occlusion, Three.js playback',
    'source':str(source.relative_to(root)),'sourceSha256':digest(source),
    'export':str(target.relative_to(root)),'exportSha256':digest(target),
    'entryCameraPlate':[1200,height],'axes':'Pixels from top left at 60 per metre. GLB y up, z toward the viewer.',
    'sourceMeshes':len(meshes),'triangles':len(faces),'bytes':target.stat().st_size,
    'parts':owners,'triangleCounts':stats,'projectedOrigins':markers,
    'separateScaleModels':{p.name:digest(p) for p in [root/'public/assets/models/CH01.glb',root/'public/assets/models/CH03.glb']},

    'pivots':'Local translations relative to parent. World axes at rest. Region layout supplies model translations once.',
    'placements':placements,'stops':stops,'contacts':contacts,'nearby':nearby,'cues':cues,
    'nativeBounds':dict(min=xyz(geometry.min(axis=0)),max=xyz(geometry.max(axis=0))),
    'plate':str(plate.relative_to(root)), 'plateSha256':digest(plate) if '--draft' not in args else None,
    'cameraSetup':dict(ortho=cam.data.ortho_scale,position=xyz(cam.location),
                       tilt=round(math.degrees(math.asin(scene['slope'])),5), level=scene['level']),
    'lighting':dict(world=xyz(scene.world.color),samples=scene.cycles.samples,
        transform=scene.view_settings.view_transform,look=scene.view_settings.look,
        fixtures=[dict(name=ob.name,kind=ob.data.type,watts=ob.data.energy,color=xyz(ob.data.color),
                       radius=ob.data.size if ob.data.type=='AREA' else ob.data.shadow_soft_size,
                       position=xyz(ob.matrix_world.translation),rotation=xyz(ob.matrix_world.to_euler()))
                  for ob in scene.objects if ob.type=='LIGHT'])}
(here/'survey.json').write_text(json.dumps(survey,ensure_ascii=False,indent=2)+'\n')
print('Export',survey['bytes'],survey['exportSha256'])

