# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Metre-scale G5 scenery workshop. Geometry primitives, studio setup and
inspection players adapted from the original W05/hall.py and the Iron City
workshop. Run inside a fresh background Blender. See README.md.
"""
import bpy
import json
from pathlib import Path
from math import pi, cos, sin, asin, sqrt, tau
from mathutils import Vector as V, Euler, Quaternion
from random import Random

here = Path(__file__).resolve().parent
root = here.parents[3]
roster = json.loads((root / 'content/spec007/production.json').read_text())
X, Y, Z = (V(v) for v in ((1,0,0),(0,1,0),(0,0,1)))
ZERO = V((0,0,0))
S = .40
C = sqrt(1 - S*S)
F = V((0,-C,S))
U = V((0,S,C))
sides = (-1,1)


def begin(code, height=552, level=7.08, slope=.4):
    """Match the Hall by default. Pass the matching rig for other cameras."""
    global scene, room, name, pivot, F, U, S, C
    name = code
    S, C = slope, sqrt(1 - slope*slope)
    F, U = V((0, -C, S)), V((0, S, C))
    room = next(r for r in roster['rooms'] if r['id'] == 'spec007:'+name)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = name+' · '+room['name']
    scene['author'] = 'John Capobianco / Network Quest · 2026'
    scene['license'] = 'CC-BY-4.0'
    scene['roomId'] = room['id']
    scene['assetId'] = 'spec007:ASSET-ARCH-'+name
    scene.render.resolution_x, scene.render.resolution_y = 1200, height
    scene.render.resolution_percentage=100
    scene['slope'] = slope
    scene['level'] = level
    section('00 · Camera and survey')
    cam = bpy.data.cameras.new(name+'_camera')
    cam.type='ORTHO'
    cam.ortho_scale=20
    cam.clip_end=100
    camera = attach(name+'_camera',cam)
    camera.location = F*30+Z*((level-height/120)/C)
    camera.rotation_euler=(pi/2-asin(S),0,0)
    scene.camera=camera
    section(scene['assetId'])
    pivot = joint(name+'_architecture')
    pivot['assetId'] = scene['assetId']
    return scene


def frame(key, anchor=(0,0,0), **extras):
    """Begin an architectural part. Its component vertices are local to anchor.
    A replacement hides this built-in detail once the named model is available.
    A cue is based only on a field already shown by the encounter.
    """
    global pivot
    section(name+' · '+key.replace('_',' '))
    pivot = joint(name+'_'+key, anchor, scene.objects[name+'_architecture'])
    for field,val in extras.items():
        pivot[field]=val
    return pivot


def marks(entry, stations, placements):
    """Record the actual controls once. Station fields are walk XY, projected
    label XY, physical hit XYZ, width and height of its screen hit in metres.
    """
    section('01 · Walk and projection')
    def pair(key,x,y):
        joint(name+'_walk_'+key,(x,y,0))
        joint(name+'_photon_'+key,(x+(.87 if x<7.5 else -.87),y-.95,1.14))
    pair('entry',*entry)
    for key,(x,y,lx,ly,hx,hy,hz,w,h) in stations.items():
        pair(key,x,y)
        joint(name+'_label_'+key, (lx/60-10,(scene['level']-ly/60)/S,0))
        hit = joint(name+'_control_'+key,(hx,hy,hz))
        hit['hit'] = key
        hit['size'] = [w,h]
    for i,(code,(x,y,z,w,d,h,station)) in enumerate(placements.items()):
        section(code)
        origin=joint(name+'_mount_'+str(i+1).zfill(2),(x,y,z))
        origin['mountId']=code
        origin['bounds']=[w,d,h]
        origin['station']=station
        assert station in stations
        origin.empty_display_type='CIRCLE'
        origin.empty_display_size=min(w,d)*.4


def col(name, code, metal=0, glow=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = [((int(code[i:i+2],16) / 255 + .055) / 1.055)**2.4 for i in (0,2,4)] + [1]
    m.metallic, m.roughness, m['glow'] = metal, .55-metal*.4, glow
    return m

def attach(name,data):
    obj = bpy.data.objects.new(name,data)
    group.objects.link(obj)
    return obj

def section(name):
    global group, pivot
    group = bpy.data.collections.new(name)
    scene.collection.children.link(group)
    pivot = None

def joint(name,loc=(0,0,0),parent=None,rot=0):
    o = attach(name,None)
    o.empty_display_type='PLAIN_AXES'
    o.empty_display_size=.12
    o.parent = parent
    o.location = loc
    o.rotation_euler.z = rot
    return o

def mesh(name,verts,faces,m,p=(0,0,0),r=None,smooth=False,bevel=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.materials.append(m)
    if smooth:
        data.polygons.foreach_set('use_smooth', [True]*len(faces))
    obj=attach(name,data)
    obj.parent=pivot
    obj.location=p
    if r is not None:
        obj.rotation_euler=r.to_euler() if isinstance(r,Quaternion) else Euler(r)
    if bevel:
        b = obj.modifiers.new('Carved edge','BEVEL')
        b.width=bevel
        b.segments=1
        b.harden_normals=True
    return obj

def block(name,p,d,m,b=0,r=None):
    verts=[(a*d[0]/2,c*d[1]/2,i*d[2]/2) for i in sides for a,c in ((-1,-1),(1,-1),(1,1),(-1,1))]
    return mesh(name,verts,[(3,2,1,0),(4,5,6,7)]+[(k,(k+1)%4,(k+1)%4+4,k+4) for k in range(4)],m,p,r,bevel=b)

def panels(n, rows, close=True):
    return [(a+j,a+(j+1)%n,a+(j+1)%n+n,a+j+n)
            for a in range(0,n*(rows-1),n) for j in range(n if close else n-1)]

def barrel(name,p,r,h,m,axis=Z,n=12,end=None):
    v=[(rad*cos(k*tau/n),rad*sin(k*tau/n),h*sign/2) for sign,rad in ((-1,r),(1,r if end is None else end)) for k in range(n)]
    return mesh(name,v,panels(n,2)+[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))],m,p,Z.rotation_difference(V(axis)))

def line(name,a,b,r,m,n=7,end=None):
    a,b=V(a),V(b)
    return barrel(name,(a+b)/2,r,(b-a).length,m,b-a,n,end)

def ball(name,p,d,m,n=12,r=None):
    if type(d) in (float,int): d=(d,d,d)
    l=max(3,round(n*.55))
    v=[(0,0,-d[2])]
    for i in range(1,l):
        a=pi*(i/l-.5)
        v.extend((d[0]*cos(k*tau/n)*cos(a),d[1]*sin(k*tau/n)*cos(a),d[2]*sin(a)) for k in range(n))
    v.append((0,0,d[2]))
    top=len(v)-1
    f=[(0,(k+1)%n+1,k+1) for k in range(n)]
    f.extend(tuple(1+j for j in row) for row in panels(n,l-1))
    f.extend((top,top-n+k,top-n+(k+1)%n) for k in range(n))
    return mesh(name,v,f,m,p,r,True)

def sweep(name,points,r,m,n=6,closed=False):
    points=list(map(V,points))
    count=len(points)
    axis=None
    verts=[]
    for i,p in enumerate(points):
        previous=points[i-1] if closed or i else p
        after=points[(i+1)%count] if closed or i+1<count else p
        direction=(after-previous).normalized()
        radius=r[i] if isinstance(r,list) else r
        if axis is None:
            axis = direction.cross(Z if abs(direction.z)<.9 else X).normalized()
        span = direction.cross(axis).normalized()
        axis = span.cross(direction)
        verts.extend(p+radius*(axis*cos(k*tau/n)+span*sin(k*tau/n)) for k in range(n))
    f=panels(n,count)
    if closed:
        f.extend(tuple((v+(count-1)*n)%(count*n) for v in face) for face in panels(n,2))
    else:
        f.extend([tuple(reversed(range(n))),tuple(range(len(verts)-n,len(verts)))])
    return mesh(name,verts,f,m,smooth=True)

def arc(name,p,radius,t,m,a=0,end=tau,u=X,v=Y,n=36,h=None):
    points=[V(p)+u*radius*cos(a+i*(end-a)/n)+v*(h or radius)*sin(a+i*(end-a)/n)
            for i in range(n+(end-a!=tau))]
    return sweep(name,points,t,m,5,end-a==tau)

def light(name,p,size=1):
    l=bpy.data.lights.new(name,'POINT')
    l.color=(1,.56,.18)
    l.energy=12*size
    l.shadow_soft_size=.35
    obj=attach(name,l)
    obj.location=p
    obj.parent=pivot
    return obj


def save(softboxes=None, world=(.38,.41,.48), samples=16):
    """Store the same material inputs for Cycles and for vertex lighting."""
    scene.render.engine='CYCLES'
    scene.cycles.device='CPU'
    scene.cycles.samples=samples
    scene.cycles.max_bounces=4
    scene.cycles.use_denoising=True
    scene.render.resolution_percentage=100
    scene.world=bpy.data.worlds.new('Wilderness sky')
    scene.world.color=world
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.render.image_settings.file_format='PNG'
    for m in bpy.data.materials:
        if 'glow' in m:
            rgba=m.diffuse_color[:]
            m.use_nodes=True
            bsdf=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
            for key,value in [('Base Color',rgba),('Metallic',m.metallic),('Roughness',m.roughness),
                              ('Emission Color',rgba),('Emission Strength',m['glow'])]:
                bsdf.inputs[key].default_value=value
    section('90 · Studio')
    for pos,aim,power,size,color in softboxes or [
            ((-4,-6,9),(-1,3,1),1450,7,(1,.82,.60)),
            ((8,-2,7),(4,2,2),935,6,(.60,.84,1)),
            ((-4,6,7),(-5,3,1),980,4,(1,.52,.20)),
            ((-9,-3,4),(-7,2,2),450,3,(.61,.78,1))]:
        l=bpy.data.lights.new('Softbox','AREA')
        l.shape='DISK'
        l.energy,l.color,l.size=power,color,size
        o=attach(l.name,l)
        o.location=pos
        o.rotation_euler=(V(aim)-V(pos)).to_track_quat('-Z','Y').to_euler()

    # Reuse the unmodified player files as inspection stand-ins. The neutral
    # transform reset follows Spec002 rooms/workshops.py (Apache-2.0), adapted
    # for a new path and new entry anchor. No stand-ins in the export.
    section('99 · Cast for scale')
    for actor,anchor in [('CH01','walk'),('CH03','photon')]:
        file=root/'public/assets/models'/(actor+'.glb')
        glb=file.read_bytes()
        length=int.from_bytes(glb[12:16],'little')
        nodes={n['name']:n for n in json.loads(glb[20:20+length])['nodes']}
        bpy.ops.object.select_all(action='DESELECT')
        bpy.ops.import_scene.gltf(filepath=str(file),import_select_created_objects=True)
        for o in bpy.context.selected_objects:
            o.animation_data_clear()
            node=nodes[o.name]
            x,y,z=node.get('translation',(0,0,0))
            o.location=(x,-z,y)
            x,y,z,w=node.get('rotation',(0,0,0,1))
            o.rotation_mode='QUATERNION'
            o.rotation_quaternion=(w,x,-z,y)
            x,y,z=node.get('scale',(1,1,1))
            o.scale=(x,z,y)
            for c in list(o.users_collection):
                c.objects.unlink(o)
            group.objects.link(o)
            if not o.parent:
                o.location=scene.objects[name+'_'+anchor+'_entry'].location
                o.rotation_mode='XYZ'
                o.rotation_euler.z=-.25
    bpy.ops.object.select_all(action='DESELECT')
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.region_3d.view_perspective='CAMERA'
                space.overlay.show_overlays=False
                space.shading.color_type='MATERIAL'
                space.shading.light='STUDIO'
                space.shading.show_cavity=True
                space.shading.cavity_type='BOTH'
                space.shading.show_shadows=True
    bpy.context.preferences.filepaths.save_version=0
    folder=here.parent/name
    folder.mkdir(parents=True,exist_ok=True)
    print(name,len(scene.objects),'objects',flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(folder/'room.blend'),compress=True)
