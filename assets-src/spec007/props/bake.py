# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Reopen a native prop bench, survey local parts, and bake each selectable
assembly for the fixed room camera. Lighting adapted from rooms/stage/export.py,
W05 and the Iron City workshop. The saved bench is never edited here.
"""
from pathlib import Path
import bpy
import hashlib
import json
import math
import sys
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector as V

here=Path(__file__).resolve().parent
root=here.parents[2]
sys.dont_write_bytecode=True
sys.path.insert(0,str(here))
from subset import pack

args=sys.argv[sys.argv.index('--')+1:]
room=args[0]
lib=here/room
source=lib/'props.blend'
target=root/'public/assets/spec007/props'/room/'props.glb'
layout_path=here.parent/f'rooms/{room}/survey.json'
layout=json.loads(layout_path.read_text())
designs={r['id']:r for r in json.loads((here.parent/'inventory.json').read_text())['assets']
         if r['roomId']=='spec007:'+room and r['class']=='prop-model' and r['status']=='planned'}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def rounded(v):
    return [round(float(x),6) for x in v]


def web(loc):
    return [float(loc[0]),float(loc[2]),-float(loc[1]) if loc[1] else 0]


def unit(v):
    return np.asarray(v)/np.linalg.norm(v,axis=-1,keepdims=True).clip(.0001)


def positive(v):
    return np.maximum(v,0)


bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=False,use_scripts=False)
scene=bpy.context.scene
cam=scene.camera
assert scene['bench']==room and cam.name==layout['camera'] and cam.data.type=='ORTHO'
assert cam.data.ortho_scale==layout['cameraSetup']['ortho']
assert (cam.location-V(layout['cameraSetup']['position'])).length<.0001
assert not bpy.data.libraries and not [im for im in bpy.data.images if im.filepath]
assert not [t for t in bpy.data.texts if t.use_module]
bpy.context.view_layer.update()
deps=bpy.context.evaluated_depsgraph_get()
axes=np.array([(1,0,0),(0,0,1),(0,-1,0)])
view=unit(np.array(cam.matrix_world)[:3,2])
materials=list(bpy.data.materials)
parts={ob['assetId']:ob for ob in scene.objects if 'assetId' in ob}
assert set(parts)==set(designs)
doc={'asset':{'version':'2.0','generator':'Network Quest · '+room+' · prop bench',
              'copyright':'2026 John Capobianco · CC BY 4.0'},
     'extensionsUsed':['KHR_materials_unlit'],
     'materials':[{'name':'Baked enamel and glazing','doubleSided':True,'extensions':{'KHR_materials_unlit':{}}}],
     'scene':0,'scenes':[{'name':room+' props','nodes':[]}],'nodes':[],'meshes':[],
     'accessors':[],'bufferViews':[]}
binary=bytearray()


def stream(values,kind,component,**attrs):
    binary.extend(bytes(-len(binary)%4))
    doc['bufferViews'].append(dict(buffer=0,byteOffset=len(binary),byteLength=values.nbytes))
    binary.extend(values.tobytes())
    doc['accessors'].append(dict(bufferView=len(doc['bufferViews'])-1,componentType=component,
                                 type=kind,count=len(values),**attrs))
    return len(doc['accessors'])-1


def lighting(vertices,triangles,normals,ids):
    """Self-shade within each portable model. Exclude neighbours and guides."""
    n=unit(normals)
    tree=BVHTree.FromPolygons(vertices,triangles,all_triangles=True)
    rgb=np.array([m.diffuse_color[:3] for m in materials])[ids]
    metal=np.array([m.metallic for m in materials])[ids]
    glow=np.array([m['glow'] for m in materials])[ids]
    key=unit([-.46,-.71,.96])
    rim=unit([.66,.61,.72])
    ao=np.ones(len(vertices))
    shade=np.ones(len(vertices))
    rays=np.array([unit(v) for v in ([1,0,.18],[-1,0,.2],[0,1,.27],[0,-1,.31],[.15,-.14,.97])])
    for i in np.flatnonzero(glow<.4):
        start=vertices[i]+n[i]*.004
        for direction in rays+n[i]*1.16:
            d=tree.ray_cast(start,direction,.42)[3]
            if d is not None:
                ao[i]-=.131*(1-d/.42)
        if tree.ray_cast(start,key,4)[3] is not None:
            shade[i]=.29
    def light(direction,amount,tint):
        diffuse=positive(n @ direction)
        spec=(.129+.78*metal)*positive(n @ unit(direction+view))**(18+55*metal)
        return (rgb*diffuse[:,None]+spec[:,None]*(rgb*.52+.48))*np.asarray(tint)*np.asarray(amount).reshape(-1,1)
    color=(.235+.063*n[:,2])[:,None]*[.81,1.16,1.59]*rgb
    color+=light(key,shade*1.08,[1,.871,.708])
    color+=light(rim,.78,[.49,.97,1.09])
    color+=light(unit([.559,-.94,-.15]),.29,[1,.52,.28])
    color=color*ao[:,None]+glow[:,None]*rgb
    color=(color/(1+.77*positive(color-.706))).clip(0,1)
    assert np.isfinite(color).all()
    return color


def encode(key,entry):
    guide=entry.parent
    mount=layout['placements'][key]
    assert guide['layoutOnly']==key and not guide.parent
    assert entry.type=='EMPTY' and entry.name==designs[key]['node']
    assert (guide.location-V(mount['native'])).length<.0001 and entry.location.length<.00001
    children=list(entry.children_recursive)
    groups=[entry]+sorted([o for o in children if o.type=='EMPTY'],key=lambda o:o.name)
    meshes=sorted([o for o in children if o.type=='MESH'],key=lambda o:o.name)
    assert len(meshes)>=3 and len(groups)+len(meshes)==len(children)+1
    assert all(o.users_collection[0].name==key for o in [entry,*children])
    assert all(not o.rotation_euler.to_matrix().to_quaternion().angle and
               (o.scale-V((1,1,1))).length<.0001 for o in [guide]+groups)
    positions,normals,finishes,parents,faces=[],[],[],[],[]
    offset=0
    for o in meshes:
        ob=o.evaluated_get(deps)
        me=ob.to_mesh()
        me.calc_loop_triangles()
        assert len(me.materials)==1 and o.parent in groups
        ix=np.empty(len(me.loops),dtype=np.int32)
        me.loops.foreach_get('vertex_index',ix)
        pos=np.empty((len(me.vertices),3),dtype=np.float32)
        me.vertices.foreach_get('co',pos.ravel())
        nor=np.empty((len(ix),3),dtype=np.float32)
        me.corner_normals.foreach_get('vector',nor.ravel())
        mat=np.array(ob.matrix_world)
        positions.append(pos[ix] @ mat[:3,:3].T+mat[:3,3]-np.array(guide.location))
        normals.append(nor @ np.linalg.inv(mat[:3,:3]))
        finishes.extend([materials.index(o.data.materials[0])]*len(ix))
        parents.extend([groups.index(o.parent)]*len(ix))
        tris=np.empty((len(me.loop_triangles),3),dtype=np.int32)
        me.loop_triangles.foreach_get('loops',tris.ravel())
        faces.append(tris+offset)
        offset+=len(ix)
        ob.to_mesh_clear()
    pts=np.concatenate(positions)
    nor=np.concatenate(normals)
    faces=np.concatenate(faces)
    parents=np.array(parents)
    finishes=np.array(finishes)
    low=pts.min(axis=0)
    high=pts.max(axis=0)
    w,d,h=mount['bounds']
    assert np.isfinite(pts).all() and np.isfinite(nor).all()
    violations=np.maximum(-low-[w/2,d/2,0],high-[w/2,d/2,h])
    if max(violations)>.00005 or abs(low[2])>.0005:
        problems.append((key,rounded(low),rounded(high),mount['bounds']))
    _,first,inv=np.unique(np.column_stack([pts.round(6),nor.round(4),finishes,parents]),
                          axis=0,return_index=True,return_inverse=True)
    inv=inv.flatten()
    pts=pts[first]
    colors=lighting(pts,inv[faces],nor[first],finishes[first])
    offset=len(doc['nodes'])
    doc['scenes'][0]['nodes'].append(offset)
    cues={}
    for i,ob in enumerate(groups):
        obj={'name':ob.name,'translation':web(ob.location)}
        if ob==entry: obj['extras']={'assetId':key}
        if 'cue' in ob:
            cues[ob.name]={k:ob[k] for k in ('cue','value','effect','by') if k in ob}
            obj.setdefault('extras',{}).update(cues[ob.name])
        children=sorted(offset+groups.index(o) for o in ob.children if o in groups)
        if children: obj['children']=children
        selected=faces[parents[faces[:,0]]==i]
        if len(selected):
            choice,index=np.unique(inv[selected],return_inverse=True)
            base=np.array(ob.matrix_world.translation-guide.location)
            p=((pts[choice]-base) @ axes.T).astype('<f4')
            rgba=np.rint(65535*np.column_stack([colors[choice],np.ones(len(p))])).astype('<u2')
            index=index.flatten().astype('<u2' if len(p)<65536 else '<u4')
            primitive={'material':0,'attributes':{
                'POSITION':stream(p,'VEC3',5126,min=p.min(axis=0).tolist(),max=p.max(axis=0).tolist()),
                'COLOR_0':stream(rgba,'VEC4',5123,normalized=True)},
                'indices':stream(index,'SCALAR',5123 if len(p)<65536 else 5125)}
            obj['mesh']=len(doc['meshes'])
            doc['meshes'].append({'name':ob.name,'primitives':[primitive]})
        doc['nodes'].append(obj)
    return dict(node=entry.name,origin=[0,0,0],mount=mount,marks=entry['marks'],
                nativeMin=rounded(low),nativeMax=rounded(high),meshes=len(meshes),
                triangles=len(faces),vertices=len(first),materials=sorted(materials[i].name for i in set(finishes)),
                children=[o.name for o in groups[1:]],cues=cues)


problems=[]
entries={key:encode(key,parts[key]) for key in designs}
for key,low,high,size in problems:
    print('Footprint',key,low,high,'available',size)
assert not problems
assert sum(s['meshes'] for s in entries.values())==len([o for o in scene.objects if o.type=='MESH'])
triangles=sum(s['triangles'] for s in entries.values())
result=pack(doc,binary)
if '--check' in args:
    assert target.read_bytes()==result, f'Export differs for {room}'
else:
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_bytes(result)
survey=dict(roomId=scene['roomId'],author=scene['author'],license=scene['license'],blender=bpy.app.version_string,
            source=str(source.relative_to(root)),sourceSha256=sha(source),
            export=str(target.relative_to(root)),exportSha256=sha(target),bytes=len(result),triangles=triangles,
            layout=str(layout_path.relative_to(root)),layoutSha256=sha(layout_path),camera=cam.name,
            cameraSetup=layout['cameraSetup'],axes='Local X, Y upstage, Z up. Web x, z, -y. Guide transforms stripped.',
            entries=entries)
if '--check' in args:
    assert json.loads((lib/'survey.json').read_text())==survey, f'Survey differs for {room}'
else:
    (lib/'survey.json').write_text(json.dumps(survey,ensure_ascii=False,indent=2)+'\n')
print('Reopened',room,bpy.app.version_string,len(entries),'props',triangles,'triangles',len(result),'bytes',sha(target))

if '--sheet' in args:
    # Arrange local models on a temporary studio wall. No native edits saved.
    # Use constant camera pitch with small individual showcases for close inspection.
    count=len(entries)
    cols=4
    rows=math.ceil(count/cols)
    cam.data.ortho_scale=cols*3.6
    view=V(view)
    up=V((0,view.z,-view.y))
    cam.location=view*30
    scene.render.resolution_x=cols*440
    scene.render.resolution_y=rows*386
    for i,(key,r) in enumerate(entries.items()):
        ob=parts[key]
        for node in ob.children_recursive:
            if node.get('effect')=='reveal':
                for child in node.children_recursive: child.hide_render=True
        lo,hi=V(r['nativeMin']),V(r['nativeMax'])
        ext=hi-lo
        scale=min(3.14/ext.x,2.68/(up.y*ext.y+up.z*ext.z))
        ob.parent.scale=(scale,)*3
        ob.parent.location=(V((3.6*(i%cols-(cols-1)/2),0,0))+
                            up*((rows-1)/2-i//cols)*3.6*386/440-(lo+hi)*.5*scale)
    for i,lamp in enumerate(o for o in scene.objects if o.type=='LIGHT'):
        lamp.location=V([(-6,-8,10),(9,-4,7),(-2,4,8),(-7,-2,1)][i%4])
        lamp.rotation_euler=(-lamp.location).to_track_quat('-Z','Y').to_euler()
        lamp.data.energy*=1.25
    scene.render.filepath=str(Path(args[args.index('--sheet')+1]).resolve())
    bpy.ops.render.render(write_still=True)
