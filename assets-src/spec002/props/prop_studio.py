# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Reopen portable Blender props, bake camera lighting, export and round-trip.

Run in a fresh Blender process with -- C07-C09. Supply --verify to compare
without writing, or --make only in a scratch copy to replace saved masters.
A list of prop numbers can follow --make during development.
"""
import argparse
from collections import defaultdict
import hashlib
import importlib
import json
from math import pi
from pathlib import Path
import struct
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

folder = Path(__file__).resolve().parent
root = folder.parents[2]
sys.path.insert(0,str(folder))
from metalwork import X, Y, Z, U, F, EL, section, linear

manifest = json.loads((folder.parent/'asset-manifest.json').read_text())
tool = bpy.app.version_string
assets = manifest['assets']

def sha(data):
    return hashlib.sha256(data).hexdigest()

def digest(path):
    return sha(path.read_bytes())

def rounded(vec):
    return [round(float(c),7) for c in vec]

def web(v):
    return Vector((v.x,v.z,-v.y))

def native(x,y,z):
    return Vector((x,-z,y))

def survey(code):
    room = next(row for row in assets if row['roomId']=='spec002:'+code and row['kind']=='room-model')
    data = (root/room['export']).read_bytes()
    model = json.loads(data[20:20+int.from_bytes(data[12:16],'little')])
    nodes = {n['name']:native(*n['translation']) for n in model['nodes'] if 'translation' in n}
    return room, nodes

def create(asset,pivot,draw,caption,socket,origin,camera):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    code = asset['roomId'].split(':')[1]
    tag = asset['assetId'].split('-')[-1]
    scene.name = tag+' · '+asset['title']
    scene.world = bpy.data.worlds.new('Tramway mist')
    scene.world.color = linear('143a3e')
    scene.render.resolution_x,scene.render.resolution_y = 1200,540
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'Standard'
    for key in ('assetId','roomId','title','semanticIdentity','use'):
        scene[key] = asset[key]
    scene['credit'] = 'John Capobianco / Network Quest · 2026 · CC BY 4.0'
    scene['construction'] = caption
    scene['registration'] = 'Local pivot and room socket. 60 drawing units per metre.'
    section('01 · '+asset['title'])
    draw()
    bpy.context.view_layer.update()
    corners = [o.matrix_world@Vector(c) for o in scene.objects if o.type=='MESH' for c in o.bound_box]
    bounds = [(min(v.dot(d) for v in corners),max(v.dot(d) for v in corners)) for d in (X,U,F)]
    focus = sum(((a+b)/2*d for (a,b),d in zip(bounds,(X,U,F))),Vector())
    span = max((b-a)*scale for (a,b),scale in zip(bounds,(1,1200/540,0)))
    helpers = bpy.data.collections.new('00 · Registered cameras and mounting points')
    scene.collection.children.link(helpers)
    def helper(name,data,loc):
        item = bpy.data.objects.new(name,data)
        item.location = loc
        helpers.objects.link(item)
        return item
    seat = helper(socket,None,origin-pivot)
    seat.empty_display_size = .18
    seat['subject'] = asset['assetId']
    hub = helper(tag+'_pivot',None,Vector())
    hub.empty_display_size = .06
    hub['anchor'] = socket
    for label,at,width in ((code+'_camera',camera-pivot,20),(tag+'_bench',focus+F*18,span*1.18)):
        eye = helper(label,bpy.data.cameras.new(label),at)
        eye.data.type,eye.data.ortho_scale,eye.data.clip_end = 'ORTHO',width,150
        eye.rotation_euler.x = pi/2-EL
        scene.camera = eye
    for name,loc,colour in [('Amber lamp',(-4,-4,6),'ffd89e'),('Cool rim',(3,4,3),'b2f6ff')]:
        data = bpy.data.lights.new(name,type='AREA')
        data.energy,data.size,data.color = 770,3.5,linear(colour)
        lamp = helper(name,data,loc)
        lamp.rotation_euler = (-lamp.location).to_track_quat('-Z','Y').to_euler()
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space = area.spaces.active
                space.region_3d.view_perspective = 'CAMERA'
                space.overlay.show_overlays = False
                space.shading.color_type = 'MATERIAL'
                space.shading.show_cavity = space.shading.show_shadows = True
                space.shading.cavity_type = 'BOTH'
    destination = root/asset['source']
    destination.parent.mkdir(parents=True,exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(destination),compress=True)

def geometry(scene):
    """Weld each shutter separately, retaining splits at creases and seams."""
    for collection in bpy.data.collections:
        collection.hide_viewport = False
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    materials = list(bpy.data.materials)
    batches = defaultdict(list)
    tags = []
    for obj in sorted(scene.objects,key=lambda x:x.name):
        if obj.type!='MESH':
            continue
        if 'legend' in obj:
            tags.append(obj['legend'])
        condition = obj.users_collection[0]['shutter']
        if 'falloff' in obj:
            assert not condition
            key = 'contact'
        else:
            key = 'if_'+condition if condition else 'body'
        body = obj.evaluated_get(graph)
        mesh = body.data
        local = np.empty((len(mesh.vertices),3),dtype=np.float32)
        mesh.vertices.foreach_get('co',local.ravel())
        ids = np.empty(len(mesh.loops),dtype=np.int32)
        mesh.loops.foreach_get('vertex_index',ids)
        n = np.empty((len(ids),3),dtype=np.float32)
        mesh.corner_normals.foreach_get('vector',n.ravel())
        world = np.asarray(body.matrix_world)
        pos = local[ids] @ world[:3,:3].T + world[:3,3]
        normal = n @ np.linalg.inv(world[:3,:3])
        triangles = np.empty((len(mesh.loop_triangles),3),dtype=np.int32)
        mesh.loop_triangles.foreach_get('loops',triangles.ravel())
        mid = np.full(len(ids),materials.index(obj.data.materials[0]))
        alpha = np.ones(len(ids))
        if key=='contact':
            at = local[ids,:2]*60/np.asarray(obj['falloff'])
            alpha = np.interp(np.linalg.norm(at,axis=1),[0,.61,1],[.84,.47,0])
        batches[key].append((pos,normal,mid,triangles,alpha))

    result = {}
    for key,parts in sorted(batches.items()):
        xyz,normals,mids,tris,alphas = zip(*parts)
        coords,n,mat,alpha = map(np.concatenate,(xyz,normals,mids,alphas))
        full = np.concatenate([tri+i for tri,i in zip(tris,np.cumsum([0]+[len(p) for p in xyz[:-1]]))])
        corners = np.column_stack((coords.round(6),n.round(4),mat,alpha))
        _,keep,index = np.unique(corners,axis=0,return_index=True,return_inverse=True)
        coords,n,mat,alpha = coords[keep],n[keep],mat[keep],alpha[keep]
        tri = index.reshape(-1)[full]
        assert np.isfinite(coords).all() and np.isfinite(n).all() and len(coords)<65536
        # Reject zero-area bevels before they can vanish on a later import.
        a,b,c = coords[tri].transpose(1,0,2)
        area = np.linalg.norm(np.cross(b-a,c-a),axis=1)
        assert np.all(area>1.e-12),(key,'Check the cut width or a repeated vertex',np.count_nonzero(area<=1.e-12))
        result[key] = coords,n,mat,tri,alpha
    return result,tags,materials

def normalize(v):
    v = np.asarray(v)
    return v/np.linalg.norm(v,axis=-1,keepdims=True).clip(1e-6)

def bake(groups,materials):
    """Directionally lit iron, worn specular edges and self-occlusion.
    Exclude shutters from the occluder so moving hands leave no ghost."""
    xyz,_,_,tris,_ = groups['body']
    bvh = BVHTree.FromPolygons(xyz,tris,all_triangles=True)
    key = normalize([-.64,-.48,.88])
    rim = normalize([.49,.51,.87])
    light = normalize([.41,-.86,-.21])
    gaze = np.asarray(F)
    coarse = np.asarray([normalize(d) for d in ([1,0,.33],[-1,0,.3],[0,-1,.06],[0,.8,.5])])
    for name,(xyz,n,m,tri,alpha) in groups.items():
        n = normalize(n)
        rgb = np.array([mat.diffuse_color[:3] for mat in materials])[m]
        metal = np.array([mat.metallic for mat in materials])[m]
        rough = np.array([mat.roughness for mat in materials])[m]
        glow = np.array([mat['glow'] for mat in materials])[m]
        def illuminate(direction,amount,tint):
            diffuse = np.maximum(0,n@direction)
            spec = np.maximum(0,n@normalize(direction+gaze))**(8+90*(1-rough)**2)
            highlight = (.12+metal*.55)*spec
            return (rgb*diffuse[:,None]+(.48*rgb+.52)*highlight[:,None])*np.array(tint)*np.asarray(amount).reshape(-1,1)
        shade,occlusion = np.ones(len(m)),np.ones(len(m))
        for i in np.flatnonzero(glow<.4):
            start = xyz[i]+n[i]*.006
            for direction in coarse+n[i]*1.25:
                distance = bvh.ray_cast(start,direction,.34)[3]
                if distance is not None:
                    occlusion[i] -= .15*(1-distance/.34)
            if bvh.ray_cast(start,key,8)[3] is not None:
                shade[i] = .23
        lit = (.18+.08*n[:,2])[:,None]*[.62,1.26,1.63]*rgb
        lit += illuminate(key,shade,[1,.81,.62])
        lit += illuminate(rim,.68,[.53,.97,1.1])+illuminate(light,.28,[1,.56,.29])
        lit = lit*occlusion[:,None]*np.where(glow>.5,.2,1)[:,None]+rgb*glow[:,None]
        lit /= 1+.75*np.maximum(0,lit-.71)
        positions = (xyz[:,[0,2,1]]*[1,1,-1]).astype('<f4')
        colors = np.rint(np.column_stack((lit.clip(0,1),alpha))*65535).astype('<u2')
        yield name,positions,colors,tri.astype('<u2')

def glb(tag,extras,groups):
    """Single unlit mesh per mechanical group. No external texture or font."""
    pivot = {'name':tag+'_prop','children':[],'extras':extras}
    mat = {'extensions':{'KHR_materials_unlit':{}},'doubleSided':True}
    doc = {'asset':{'version':'2.0','generator':'Network Quest · portable instruments','copyright':'John Capobianco, 2026. CC BY 4.0'},
           'scene':0,'scenes':[{'nodes':[0]}],'nodes':[pivot],'extensionsUsed':['KHR_materials_unlit'],
           'meshes':[],'accessors':[],'bufferViews':[],'materials':[mat]}
    data = bytearray()
    def store(arr,kind,component,**meta):
        data.extend(bytes(-len(data)%4))
        doc['bufferViews'].append({'buffer':0,'byteLength':arr.nbytes,'byteOffset':len(data)})
        data.extend(arr.tobytes())
        doc['accessors'].append({'bufferView':len(doc['bufferViews'])-1,'count':len(arr),
                                 'componentType':component,'type':kind,**meta})
        return len(doc['accessors'])-1
    for group,pos,color,tris in groups:
        name = tag+'_'+group
        if group=='contact':
            doc['materials'].append({**mat,'alphaMode':'BLEND'})
        attributes = {'POSITION':store(pos,'VEC3',5126,min=pos.min(0).tolist(),max=pos.max(0).tolist()),
                      'COLOR_0':store(color,'VEC4',5123,normalized=True)}
        primitive = {'material':int(group=='contact'),'attributes':attributes,'indices':store(tris.flatten(),'SCALAR',5123)}
        pivot['children'].append(len(doc['nodes']))
        doc['nodes'].append({'name':name,'mesh':len(doc['meshes'])})
        doc['meshes'].append({'name':name,'primitives':[primitive]})
    data.extend(bytes(-len(data)%4))
    doc['buffers'] = [{'byteLength':len(data)}]
    metadata = json.dumps(doc,separators=(',',':')).encode()
    metadata += b' '*(-len(metadata)%4)
    return struct.pack('<4sIIII',b'glTF',2,28+len(metadata)+len(data),len(metadata),0x4E4F534A)+metadata+struct.pack('<II',len(data),0x004E4942)+data

def inspect(asset,nodes,verify):
    source,target = (root/asset[key] for key in ('source','export'))
    code = asset['roomId'].split(':')[1]
    tag = asset['assetId'].split('-')[-1]
    bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=False,use_scripts=False)
    scene = bpy.context.scene
    assert scene['assetId']==asset['assetId'] and scene['semanticIdentity']==asset['semanticIdentity']
    assert not bpy.data.libraries and not any(image.filepath for image in bpy.data.images)
    camera = scene.objects[code+'_camera']
    assert camera.data.type=='ORTHO' and camera.data.ortho_scale==20
    assert scene.camera.name==tag+'_bench'
    hub = scene.objects[tag+'_pivot']
    socket = hub['anchor']
    pivot = nodes[socket]-scene.objects[socket].location
    assert (camera.location+pivot-nodes[camera.name]).length<.00002
    assert (camera.matrix_world.col[2].xyz-F).length<.00001
    extras = {'assetId':asset['assetId'],'subject':asset['semanticIdentity'],
              'anchor':socket,'offset':rounded(web(pivot-nodes[socket]))}
    groups,letters,materials = geometry(scene)
    used = {o.data.materials[0].name for o in scene.objects if o.type=='MESH'}
    bevels = sum(m.type=='BEVEL' for o in scene.objects for m in o.modifiers)
    assert bevels and len(used)>=4 and 'body' in groups
    bytecode = glb(tag,extras,bake(groups,materials))
    if verify:
        assert target.read_bytes()==bytecode,tag+' GLB changed'
    else:
        target.parent.mkdir(exist_ok=True,parents=True)
        target.write_bytes(bytecode)
    meshes = {name:len(g[3]) for name,g in groups.items()}
    row = {k:asset[k] for k in ('assetId','semanticIdentity','roomId','title','use','author','rights','reviewOwner','source','export')}
    coords = np.concatenate([g[0] for g in groups.values()])
    row.update({'sourceSha256':digest(source),'exportSha256':sha(bytecode),'bytes':len(bytecode),
        'camera':camera.name,'anchor':socket,'pivotMetresXYZ':rounded(pivot),'offsetGltf':extras['offset'],
        'plateXY':[round(600+60*pivot.x,2),round(430-60*pivot.dot(U),2)],
        'localBoundsXYZ':[rounded(coords.min(0)),rounded(coords.max(0))],
        'construction':scene['construction'],'lettering':letters,
        'objects':sum(o.type=='MESH' for o in scene.objects),'materials':len(used),'bevels':bevels,
        'groups':meshes,'triangles':sum(meshes.values())})
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(target))
    imported = {o.name:len(o.data.loop_triangles) for o in bpy.context.scene.objects if o.type=='MESH'}
    assert imported=={tag+'_'+key:n for key,n in meshes.items()},(tag,imported,meshes)
    assert all(len(o.data.color_attributes) for o in bpy.context.scene.objects if o.type=='MESH')
    print(tag,row['triangles'],'triangles',row['bytes'],'bytes',row['exportSha256'][:12],flush=True)
    return row

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('group')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--verify',action='store_true')
    mode.add_argument('--make',action='store_true')
    parser.add_argument('--only',nargs='+',type=int)
    options = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    index = folder/(options.group+'.json')
    batch = next(key for key,b in manifest['batches'].items() if b.get('record')==str(index.relative_to(root)))
    module = importlib.import_module(options.group.replace('-','_'))
    rows = [a for a in assets if a['batch']==batch]
    assert options.only or {int(a['assetId'].split('PR')[1]) for a in rows}==set(module.pieces)
    rooms,records,masters = {},[],{}
    for asset in rows:
        number = int(asset['assetId'].split('PR')[1])
        if options.only and number not in options.only:
            continue
        code = asset['roomId'].split(':')[1]
        if code not in rooms:
            room,nodes = survey(code)
            rooms[code] = nodes
            masters[code] = {'room':room['assetId'],'path':room['export'],'sha256':digest(root/room['export'])}
        nodes = rooms[code]
        if options.make:
            point,draw,caption,*alt = module.pieces[number]
            socket = code+'_'+(alt[0] if alt else 'PR%03d'%number)
            create(asset,point/60,draw,caption,socket,nodes[socket],nodes[code+'_camera'])
        records.append(inspect(asset,nodes,options.verify))
    if not records:
        raise ValueError('Choose at least one prop in '+options.group)
    if options.only:
        return
    assert len({r['exportSha256'] for r in records})==len(rows)
    record = {'batch':batch,'blender':tool,'registerSha256':digest(folder.parent/'asset-manifest.json'),
        'credit':'John Capobianco / Network Quest, 2026. Original Codex-assisted scripted Blender art. CC BY 4.0.',
        'rights':'LICENSE-ASSETS','scripts':'Apache-2.0','externalInputs':[],
        'units':'Blender metres XYZ. Drawing 1200 by 540, 60 units/m. glTF offsets XYZ = Blender XZ and negative Y.',
        'verification':'Every saved native source reopened without scripts. Every runtime GLB reimported with matching triangle counts and vertex colour attributes.',
        'review':'Technical round trip. Separate visual review and public retrieval required.',
        'rooms':masters,'assets':records}
    if options.verify:
        assert record==json.loads(index.read_text()),'Source, registration or export drift in '+str(index)
    else:
        index.write_text(json.dumps(record,ensure_ascii=False,indent=2)+'\n')
    print('PASS',batch,len(rows),'portable models',sum(a['bytes'] for a in records),'bytes')

main()
