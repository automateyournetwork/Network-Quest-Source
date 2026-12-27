# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Reopen editable rig offline. Fixed camera vertex light and occlusion adapted
from rooms/stage/export.py. One indexed primitive per rigid joint, one named
take per root. All transforms come from the native dependency graph.
"""
import bpy
import gzip
import hashlib
import json
import math
from mathutils import Matrix
from mathutils.bvhtree import BVHTree
import numpy as np
from pathlib import Path
import struct
import sys

here=Path(__file__).resolve().parent
root=here.parents[3]
args=sys.argv[sys.argv.index('--')+1:]
slug=args[0]
register=json.loads((here.parents[1]/'inventory.json').read_text())
rows=[r for r in register['assets'] if r['class']=='character-model'
      and r['source']=='assets-src/spec007/characters/'+slug+'/rig.blend']
source=root/rows[0]['source']
target=root/rows[0]['target']
assert all(r['target']==rows[0]['target'] for r in rows)
bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=False,use_scripts=False)
scene=bpy.context.scene
assert scene['license']=='CC-BY-4.0' and not bpy.data.libraries
assert not any(im.filepath for im in bpy.data.images) and not bpy.data.texts
assert scene.frame_start==1 and scene.frame_end>1 and scene.render.fps==24
cam=scene.camera
assert cam.data.type=='ORTHO' and abs(cam.matrix_world[2][2]-.4)<.001
scene.frame_set(1)
deps=bpy.context.evaluated_depsgraph_get()
joints=sorted([o for o in scene.objects if o.type=='EMPTY'],key=lambda o:o.name)
rigs=[scene.objects[r['node']] for r in rows]
assert set(rigs)=={o for o in joints if not o.parent}
assert {o.get('assetId') for o in rigs}=={r['id'] for r in rows}
for rig in rigs:
    assert rig.users_collection[0].name==rig['assetId']
    assert rig.location.length<1e-6 and not rig.animation_data
    assert rig['performance'] and rig['direction']
assert all(o.parent in joints for o in scene.objects if o.type=='MESH')
axis=np.array([[1,0,0],[0,0,1],[0,-1,0]],float)
doc={
    'asset':{'version':'2.0','generator':'Network Quest · Cast · Blender object actions',
             'copyright':'2026 John Capobianco · CC BY 4.0'},
    'scene':0,'scenes':[{'name':scene.name,'nodes':[joints.index(r) for r in rigs]}],
    'nodes':[],'meshes':[],'accessors':[],'bufferViews':[],'animations':[],
    'extensionsUsed':['KHR_materials_unlit'],
    'materials':[{'doubleSided':True,'extensions':{'KHR_materials_unlit':{}}}]}
data=bytearray()
def accessor(array,component,kind,**extra):
    while len(data)%4:
        data.append(0)
    doc['bufferViews'].append({'buffer':0,'byteOffset':len(data),'byteLength':array.nbytes})
    data.extend(array.tobytes())
    doc['accessors'].append({'bufferView':len(doc['bufferViews'])-1,'componentType':component,
                             'type':kind,'count':len(array),**extra})
    return len(doc['accessors'])-1


def unit(x):
    return np.asarray(x)/np.linalg.norm(x,axis=-1,keepdims=True).clip(.0001)


def bake(meshes):
    points,normals,finishes,groups,faces=[],[],[],[],[]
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
        assert len(obj.data.materials)==1
        finishes.extend([mats.index(obj.data.materials[0])]*len(index))
        groups.extend([joints.index(obj.parent)]*len(index))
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
    unique=np.column_stack([points.round(6),normals.round(4),finishes,groups])
    _,first,inverse=np.unique(unique,axis=0,return_index=True,return_inverse=True)
    inverse=inverse.flatten()
    geometry=points[first]
    n=unit(normals[first])
    ids=finishes[first]
    tree=BVHTree.FromPolygons(geometry,inverse[faces],all_triangles=True)
    view=unit(np.asarray(cam.matrix_world)[:3,2])
    key=unit([-.46,-.71,.96])
    rgb=np.asarray([m.diffuse_color[:3] for m in mats])[ids]
    metal=np.asarray([m.metallic for m in mats])[ids]
    glow=np.asarray([m.get('glow',0) for m in mats])[ids]
    occlusion=np.ones(len(first))
    shade=np.ones(len(first))
    directions=np.asarray([unit(v) for v in ([1,0,.18],[-1,0,.2],[0,1,.27],[0,-1,.31],[.15,-.14,.97])])
    for i in np.flatnonzero(glow<.35):
        start=geometry[i]+n[i]*.004
        blocked=0
        for direction in directions+n[i]*1.1:
            d=tree.ray_cast(start,direction,.24)[3]
            if d is not None:
                blocked+=1-d/.24
        occlusion[i]=1-.142*blocked
        if tree.ray_cast(start,key,3)[3] is not None:
            shade[i]=.38

    def illuminate(direction,amount,tint):
        diffuse=np.maximum(0,np.sum(n*direction,axis=1))
        half=unit(direction+view)
        high=np.maximum(0,np.sum(n*half,axis=1))**(29+62*metal)
        spec=(.085+.71*metal)*high
        return (rgb*diffuse[:,None]+spec[:,None]*(rgb*.55+.45))*np.asarray(tint)*np.asarray(amount).reshape(-1,1)
    ambient=(.24+.065*n[:,2])[:,None]*[.83,1.07,1.52]
    color=ambient*rgb+illuminate(key,shade*1.13,[1,.895,.76])
    color+=illuminate(unit([.66,.61,.72]),.79,[.45,.94,1.19])
    color+=illuminate(unit([.559,-.94,-.15]),.32,[1,.57,.31])
    color*=occlusion[:,None]
    color+=glow[:,None]*rgb
    color=(color/(1+.78*np.maximum(0,color-.706))).clip(0,1)
    assert np.isfinite(color).all()
    return geometry, color, inverse[faces], groups[first]


def xyz(v):
    return [round(float(x),6) for x in v]


for joint in joints:
    assert joint.matrix_world.to_quaternion().angle<1e-5
    node=dict(name=joint.name,translation=xyz(axis @ np.asarray(joint.location)))
    children=[joints.index(o) for o in joint.children if o.type=='EMPTY']
    if children:
        node['children']=sorted(children)
    if 'assetId' in joint:
        node['extras']={'assetId':joint['assetId'],'performance':json.loads(joint['performance'])}
    doc['nodes'].append(node)


def export(rig):
    scene.frame_set(1)
    meshes=[o for o in rig.children_recursive if o.type=='MESH']
    assert len(meshes)>15
    subjects=[rig]+[o for o in rig.children_recursive if o.type=='EMPTY']
    assert all(o.users_collection[0].name==rig['assetId'] for o in subjects+meshes)
    cue=json.loads(rig['performance'])
    take={'name':cue['clip'],'samplers':[],'channels':[]}
    doc['animations'].append(take)
    geometry, color, faces, groups=bake(meshes)
    counts={}
    local={}
    for o in subjects:
        idx=joints.index(o)
        selected=faces[groups[faces[:,0]]==idx]
        if not len(selected): continue
        chosen,indices=np.unique(selected,return_inverse=True)
        xyz0=geometry[chosen]-np.asarray(o.matrix_world.translation)
        local[o]=xyz0
        positions=(xyz0 @ axis.T).astype('<f4')
        rgba=np.rint(65535*np.column_stack([color[chosen],np.ones(len(chosen))])).astype('<u2')
        assert len(chosen)<65536
        indices=indices.flatten().astype('<u2')
        primitive={'material':0,'attributes':{
            'POSITION':accessor(positions,5126,'VEC3',min=positions.min(axis=0).tolist(),max=positions.max(axis=0).tolist()),
            'COLOR_0':accessor(rgba,5123,'VEC4',normalized=True)},
            'indices':accessor(indices,5123,'SCALAR')}
        doc['nodes'][idx]['mesh']=len(doc['meshes'])
        doc['meshes'].append({'name':o.name,'primitives':[primitive]})
        counts[o.name]=len(selected)
    keys={o:[] for o in subjects if o.animation_data and o.animation_data.action}
    assert keys
    frames=[]
    for frame in range(1,scene.frame_end+1):
        scene.frame_set(frame)
        for o in keys:
            mt=np.asarray(o.matrix_local)
            q=Matrix(axis @ mt[:3,:3] @ axis.T).to_quaternion()
            keys[o].append([*(axis @ mt[:3,3]),q.x,q.y,q.z,q.w])
        locations=[]
        samples={}
        for o,p in local.items():
            mt=np.asarray(o.matrix_world)
            loc=p @ mt[:3,:3].T+mt[:3,3]
            locations.append(loc)
            samples[o.name]=[xyz(axis@loc[k]) for k in (0,len(p)//2,-1)]
        points=np.concatenate(locations)
        frames.append(dict(frame=frame,min=xyz(points.min(axis=0)),max=xyz(points.max(axis=0)),
                           **(dict(webChecks=samples) if frame in (1,scene.frame_end//2,scene.frame_end) else {})))
    times=np.arange(scene.frame_end,dtype='<f4')/scene.render.fps
    clock=accessor(times,5126,'SCALAR',min=[0],max=[float(times[-1])])
    actions={}
    for o,track in keys.items():
        actions[o.name]=o.animation_data.action.name
        values=np.asarray(track,dtype='<f4')
        for path,col,kind in [('translation',values[:,:3],'VEC3'),('rotation',values[:,3:],'VEC4')]:
            if np.max(np.abs(col-col[0]))<1e-6:continue
            take['channels'].append({'sampler':len(take['samplers']),'target':{'node':joints.index(o),'path':path}})
            take['samplers'].append(dict(input=clock,output=accessor(col,5126,kind),interpolation='LINEAR'))
    assert take['channels']
    low=np.min([f['min'] for f in frames],axis=0)
    high=np.max([f['max'] for f in frames],axis=0)
    print(rig.name,len(meshes),'native meshes',len(faces),'triangles',len(keys),'actions')
    print('Native extent',low,high,'span',high-low)
    assert abs(frames[0]['min'][2])<.01
    return dict(id=rig['assetId'],node=rig.name,sourceMeshes=len(meshes),
                vertices=len(geometry),triangles=len(faces),triangleCounts=counts,
                materials=sorted({o.data.materials[0].name for o in meshes}),
                performance=cue,direction=rig['direction'],actions=actions,
                motionBounds=dict(min=xyz(low),max=xyz(high)),samples=frames)


parts=[export(rig) for rig in rigs]
while len(data)%4:
    data.append(0)
doc['buffers']=[{'byteLength':len(data)}]
meta=json.dumps(doc,separators=(',',':')).encode()
meta+=b' '*(-len(meta)%4)
target.parent.mkdir(parents=True,exist_ok=True)
target.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(data)+len(meta),len(meta),0x4e4f534a)+meta+struct.pack('<II',len(data),0x004e4942)+data)


def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


survey={
    'author':scene['author'],'license':scene['license'],'blender':bpy.app.version_string,
    'method':'Original Blender meshes and keyed object joints. Baked vertex light and contact occlusion. 24 fps in metres.',
    'source':str(source.relative_to(root)),'sourceSha256':digest(source),
    'export':str(target.relative_to(root)),'exportSha256':digest(target),
    'bytes':target.stat().st_size,'gzip9':len(gzip.compress(target.read_bytes(),compresslevel=9)),
    'parts':parts,'fps':scene.render.fps,
    'bounds':'Native X, Y upstage, Z up. Web checks in GLB coordinates X, Z, -Y at first, middle and final indexed vertex of each mesh.',
    'camera':dict(name=cam.name,ortho=cam.data.ortho_scale,position=xyz(cam.location),
                  tilt=round(math.degrees(math.asin(cam.matrix_world[2][2])),5)),
    'lights':[dict(name=o.name,watts=o.data.energy,position=xyz(o.location),color=xyz(o.data.color)) for o in scene.objects if o.type=='LIGHT']}
(source.parent/'survey.json').write_text(json.dumps(survey,ensure_ascii=False,indent=2)+'\n')
print('Export',survey['bytes'],'gzip-9',survey['gzip9'],survey['exportSha256'])
if len(args)>1:
    for frame in (1,scene.frame_end):
        scene.frame_set(frame)
        scene.render.filepath=str(Path(args[1]).resolve()/(slug+'-'+str(frame)+'.png'))
        bpy.ops.render.render(write_still=True)
