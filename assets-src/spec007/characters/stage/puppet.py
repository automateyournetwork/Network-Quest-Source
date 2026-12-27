# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Original wilderness cast sculpture and object-joint animation workshop.
The recipe works in one local subject space, in metres, looking down -Y.
Select a joint BEFORE its meshes. Only save() moves those meshes into
parent space. No assembly can change the position of its stage mount.
"""
from pathlib import Path
import sys
import json
from math import radians, asin, pi, sin, cos, tau
import bpy
from mathutils import Vector as V

here = Path(__file__).resolve().parent
assets = here.parents[1]
sys.path.insert(0, str(assets/'rooms/stage'))
import model as m
from model import X, Y, Z, U, F, sides, col, mesh, ball, block, arc, line, sweep, barrel

register = json.loads((assets/'inventory.json').read_text())
models = {r['id'].split('MODEL-')[1]:r for r in register['assets']
          if r['class']=='character-model' and r['status']=='planned'}
zero = (0,0,0)

def start(slug, span, focus, frames=19):
    """Begin a native file. For a paired rig use its first slug."""
    global scene, path, origins
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=m.scene=bpy.context.scene
    path=m.root/models[slug]['source']
    scene.name=models[slug]['title']
    scene['author']=models[slug]['author']
    scene['license']='CC-BY-4.0'
    scene['slug']=slug
    scene.frame_start=1
    scene.frame_end=frames
    scene.render.fps=24
    scene.render.resolution_x=scene.render.resolution_y=560
    scene.render.resolution_percentage=100
    scene.render.film_transparent=True
    scene.render.image_settings.file_format='PNG'
    scene.render.engine='CYCLES'
    scene.render.threads_mode='FIXED'
    scene.render.threads=2
    scene.cycles.device='CPU'
    scene.cycles.samples=10
    scene.cycles.max_bounces=4
    scene.cycles.use_denoising=True
    scene.world=bpy.data.worlds.new('Studio')
    scene.world.color=(.39,.44,.54)
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    m.section('00 · 23.58° inspection camera and studio')
    cam=bpy.data.cameras.new('Cast_camera')
    cam.type='ORTHO'
    cam.ortho_scale=span
    camera=m.attach(cam.name,cam)
    camera.location=F*30+V(focus)
    camera.rotation_euler=(pi/2-asin(.4),0,0)
    scene.camera=camera
    for name,vec,color,power,size in [
            ('Amber key',(-3,-5,6),(1,.78,.56),740,4),
            ('Turquoise rim',(3,4,5),(.42,.95,1),1100,3),
            ('Reflector',(4,-4,1),(1,.65,.46),285,4),
            ('Sky',(-4,1,3),(.56,.72,1),550,3)]:
        light=bpy.data.lights.new(name,'AREA')
        light.shape='DISK'
        light.energy, light.color, light.size=power,color,size
        lamp=m.attach(light.name,light)
        lamp.location=V(focus)+V(vec)
        lamp.rotation_euler=(-V(vec)).to_track_quat('-Z','Y').to_euler()
    origins={}
    return scene


def subject(slug, clip, rooms, note):
    """Put this subject at the origin. Other subjects sharing a master
    must have their own root, e.g. Henry and Harriet. Isolate by collection.
    """
    global root
    row=models[slug]
    assert m.root/row['source']==path
    m.section(row['id'])
    m.pivot=root=m.joint(row['node'])
    root['assetId']=row['id']
    root['performance']=json.dumps(dict(clip=clip, rooms=rooms))
    root['direction']=note
    origins[root]=V(zero)
    scene.timeline_markers.new('Hold · '+slug,frame=1)
    scene.timeline_markers.new(clip,frame=scene.frame_end)
    return root


def joint(key, p, parent=None):
    """Start a part at a true rest-world hinge, with identity rotation."""
    par=parent or root
    assert par in origins
    o=m.joint(root.name+'_'+key,V(p)-origins[par],par)
    assert o.name==root.name+'_'+key, o.name
    origins[o]=V(p)
    m.pivot=o
    return o


def select(o):
    assert o in origins
    m.pivot=o


def action(o, *keys):
    """(frame, xyz degrees, optional xyz displacement), initial pose implicit."""
    assert o!=root and keys[-1][0]==scene.frame_end
    base=origins[o]-origins[o.parent]
    for frame,rot,*translation in [(1,zero),*keys]:
        o.location=base+V(translation[0] if translation else zero)
        o.rotation_euler=tuple(map(radians,rot))
        for data in ('rotation_euler','location'):
            o.keyframe_insert(data_path=data,frame=frame)
    take=o.animation_data.action
    take.name=json.loads(root['performance'])['clip']+' · '+o.name[len(root.name)+1:]
    o.location=base
    o.rotation_euler=zero


def save():
    # Mesh construction used rest-world coordinates for every part.
    for o in scene.objects:
        if o.type=='MESH':
            o.location-=origins[o.parent]
    for mat in bpy.data.materials:
        rgba=mat.diffuse_color[:]
        mat.use_nodes=True
        bsdf=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        for k,v in [('Base Color',rgba),('Metallic',mat.metallic),('Roughness',mat.roughness),
                    ('Emission Color',rgba),('Emission Strength',mat['glow'])]:
            bsdf.inputs[k].default_value=v
    scene.frame_set(1)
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
    path.parent.mkdir(parents=True,exist_ok=True)
    print(scene.name,len(scene.objects),'objects',len(bpy.data.actions),'takes',flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True)


def loft(name, rows, material, n=14, power=1):
    """Contoured oval profiles (height, x, y, x radius, y radius).
    power below 1 gives soft rectangular sections."""
    def soft(t): return (abs(t)**power)*(1 if t>0 else -1)
    vertices=[(x+a*soft(cos(i*tau/n)),y+b*soft(sin(i*tau/n)),z)
              for z,x,y,a,b in rows for i in range(n)]
    ends=[tuple(reversed(range(n))), tuple(range(len(vertices)-n,len(vertices)))]
    return mesh(name,vertices,m.panels(n,len(rows))+ends,material,smooth=True)


def plaque(name, points, y, depth, material, bevel=0):
    """Extruded outline in XZ. The front can be relieved with a bevel."""
    points=list(points)
    n=len(points)
    area=sum(x*points[(i+1)%n][1]-z*points[(i+1)%n][0] for i,(x,z) in enumerate(points))
    if area<0:
        points.reverse()
    vertices=[(x,y+s*depth/2,z) for s in sides for x,z in points]
    faces=[tuple(range(n)), tuple(reversed(range(n,n*2)))]
    faces+= [(i,n+i,n+(i+1)%n,(i+1)%n) for i in range(n)]
    return mesh(name,vertices,faces,material,bevel=bevel)


def curve(points,n=9):
    """A Bezier of any degree, endpoints included."""
    for i in range(n):
        verts=list(map(V,points))
        while len(verts)>1:
            verts=[a.lerp(b,i/(n-1)) for a,b in zip(verts,verts[1:])]
        yield verts[0]


def cord(name,points,r,material,n=10,sides=6):
    """Tapered round cord. Radius tuple gives Bezier widths."""
    if isinstance(r,tuple):
        r=[p.x for p in curve([(v,0,0) for v in r],n)]
    return sweep(name,list(curve(points,n)),r,material,sides)


def plume(name,points,widths,thickness,material,n=11,sides=8):
    """Swept changing oval cross-section. Its broad axis follows the span
    normal in XZ and the thickness continues across the full quill."""
    path=list(curve(points,n))
    wide=[p.x for p in curve([(w,0,0) for w in widths],n)]
    vertices=[]
    for i,p in enumerate(path):
        axis=(path[min(i+1,n-1)]-path[max(i-1,0)]).normalized()
        across=Y.cross(axis).normalized()
        normal=axis.cross(across)
        vertices.extend(p+across*(wide[i]*cos(k*tau/sides))+normal*(wide[i]*thickness*sin(k*tau/sides))
                        for k in range(sides))
    ends=[tuple(reversed(range(sides))),tuple(range(len(vertices)-sides,len(vertices)))]
    return mesh(name,vertices,m.panels(sides,n)+ends,material,smooth=True)


def eye(p,r,white,iris,ink,spark,drift=0,sides=14):
    """Layered glass, pupil and two catchlights pitched toward the camera."""
    p=V(p)
    rot=(-asin(.4),0,0)
    ball('Porcelain',p,(r,.67*r,1.09*r),white,sides,rot)
    q=p+F*(.42*r)+X*(r*drift)
    ball('Iris',q,(.82*r,.331*r,.91*r),iris,sides,rot)
    q+=F*(r*.196)
    ball('Velvet pupil',q,(.654*r,.26*r,.753*r),ink,sides,rot)
    ball('Window',q+r*(F*.226-X*.267+U*.306),(.215*r,.089*r,.219*r),spark,9,rot)
    ball('Lantern',q+r*(F*.226+X*.261-U*.176),.088*r,spark,7)
