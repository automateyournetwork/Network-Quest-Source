# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Prop bench. Native zero pivots under removable layout guides.
Uses the room's original camera and the materials of the Borderlands.
See README.md. Run from an offline Blender script."""
import bpy
import sys
import json
from math import sin, cos, pi, tau, asin, atan2
from pathlib import Path
from contextlib import contextmanager
from mathutils import Vector as V

here = Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'rooms/stage'))
import model as stage
from model import X,Y,Z,sides,col,mesh,block,barrel,ball,line,sweep,arc

room = sys.argv[sys.argv.index('--')+1]
folder = here/room
layout = json.loads((here.parent/f'rooms/{room}/survey.json').read_text())
designs = {r['id']:r for r in json.loads((here.parent/'inventory.json').read_text())['assets']
           if r['roomId']=='spec007:'+room and r['class']=='prop-model' and r['status']=='planned'}
setup = layout['cameraSetup']
scene = stage.begin(room,layout['entryCameraPlate'][1],setup['level'],sin(setup['tilt']*pi/180))
bpy.data.collections.remove(stage.group)
del scene['assetId']
scene.name = room+' · Prop bench'
scene['author'] = 'Network Quest — John Capobianco and contributors'
scene['bench'] = room
F,U = stage.F,stage.U
tilt = (-asin(stage.S),0,0)
built = set()


def prop(slug,marks):
    """All meshes use metre offsets from one selectable mount-local root."""
    key = 'spec007:PROP-'+slug
    row = designs[key]
    assert key not in built and row['node'].startswith(room+'_')
    built.add(key)
    stage.section(key)
    guide = stage.joint('Guide_'+row['node'],layout['placements'][key]['native'])
    guide['layoutOnly'] = key
    root = stage.joint(row['node'],parent=guide)
    root['assetId'] = key
    root['title'] = row['title']
    root['function'] = row['use']
    root['marks'] = marks
    root.empty_display_type='CIRCLE'
    root.empty_display_size=.14
    stage.pivot = root
    return root


@contextmanager
def joint(name,p=(0,0,0),cue=None,effect=None,by=None,value='true'):
    """Local editing axis. Optionally bind to a disclosed scene observation."""
    current = stage.pivot
    part = stage.joint(room+'_'+name,p,current)
    if cue:
        assert cue.islower() and effect in {'raise','across','turn','retire','reveal'}
        part['cue'],part['effect'],part['value']=cue,effect,value
        if effect not in {'retire','reveal'}:
            assert by
            part['by']=by
    stage.pivot=part
    try:
        yield part
    finally:
        stage.pivot=current


def front(p,x=0,z=0,d=0):
    return V(p)+X*x+U*z+F*d


def board(name,points,y,d,m,b=0,axis='Y'):
    """Cut a profile in the X/Z plane and extrude toward the viewer.
    axis Z makes a horizontal profile in the X/Y plane instead.
    """
    if sum(x*v-z*u for (x,z),(u,v) in zip(points,points[1:]+points[:1]))<0:
        points=points[::-1]
    n=len(points)
    if axis=='Y':
        vs=[(x,y-s*d/2,z) for s in sides for x,z in points]
    else:
        vs=[(x,z,y+s*d/2) for s in sides for x,z in points]
    faces=stage.panels(n,2)+[tuple(reversed(range(n))),tuple(range(n,n*2))]
    return mesh(name,vs,faces,m,bevel=b)


def beam(name,a,b,w,d,m,bevel=.008):
    a,b=V(a),V(b)
    return block(name,(a+b)/2,(w,d,(a-b).length),m,bevel,Z.rotation_difference(b-a))


def disk(name,p,r,m,h=.045,n=16):
    return barrel(name,p,r,h,m,-Y,n)


def ring(name,p,r,t,m,n=20):
    return arc(name,p,r,t,m,u=X,v=Z,n=n)


def rivet(p,r=.036,m=None):
    disk('Dapped brass tack',p,r,m or gold,.025,8)


def star(name,x,y,z,r,m,k=4,inner=.39):
    points=[]
    for i in range(k*2):
        a=i*pi/k
        s=r*(1 if i%2==0 else inner)
        points.append((x+cos(a)*s,z+sin(a)*s))
    return board(name,points,y,.022,m)


def scroll(name,p,r,t,m,span=1.65,angle=0,flip=1):
    pts=[]
    for i in range(24):
        a=angle+pi*span*i/23
        rad=r*(1-.8*i/23)
        pts.append(V(p)+flip*rad*cos(a)*X+rad*sin(a)*Z)
    sweep(name,pts,t,m)


def wheel(p,r,m,spokes=8,tire=None):
    p=V(p)
    ring('Wheel rim',p,.89*r,.105*r,tire or iron)
    ring('Pinned rim',p-.065*r*Y,.88*r,.045*r,gold)
    for i in range(spokes):
        a=i*tau/spokes
        line('Tapered spoke',p,p+.86*r*(X*cos(a)+Z*sin(a)),.068*r,m,6,.045*r)
    disk('Axle cap',p,.24*r,brass,.37*r)
    disk('Hub bolt',p-Y*.20*r,.13*r,gold,.11*r,6)


def digit(text,x,y,z,h,m):
    """Small original stroke numerals on vertical faces. Geometry, no fonts."""
    bars=[((-1,2),(1,2)),((1,2),(1,0)),((1,0),(1,-2)),((1,-2),(-1,-2)),
          ((-1,-2),(-1,0)),((-1,0),(-1,2)),((-1,0),(1,0)),((-1,-2),(1,2))]
    lookup={'0':'012345','1':'12','2':'01643','3':'01623','4':'5612','5':'05623',
            '6':'054326','7':'012','8':'0123456','9':'650123','/':'7'}
    for i,char in enumerate(text):
        cx=x+(i-(len(text)-1)/2)*.78*h
        for j in lookup[char]:
            a,b=bars[int(j)]
            line('Graduation '+char,(cx+a[0]*h/4,y,z+a[1]*h/4),(cx+b[0]*h/4,y,z+b[1]*h/4),.064*h,m,5)


def save():
    assert set(designs)==built, set(designs)-built
    scene.render.engine='CYCLES'
    scene.cycles.device='CPU'
    scene.cycles.samples=8
    scene.cycles.max_bounces=3
    scene.cycles.use_denoising=True
    scene.render.threads_mode='FIXED'
    scene.render.threads=2
    scene.render.image_settings.file_format='PNG'
    scene.world=bpy.data.worlds.new('Studio dusk')
    scene.world.color=(.056,.082,.107)
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    for m in bpy.data.materials:
        if 'glow' not in m: continue
        rgba=m.diffuse_color[:]
        m.use_nodes=True
        bsdf=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        for key,value in [('Base Color',rgba),('Metallic',m.metallic),('Roughness',m.roughness),
                          ('Emission Color',rgba),('Emission Strength',m['glow'])]:
            bsdf.inputs[key].default_value=value
    stage.section('90 · Studio')
    for fixture in layout['lighting']['fixtures']:
        if fixture['kind']!='AREA': continue
        source=bpy.data.lights.new(fixture['name'],'AREA')
        source.shape='DISK'
        source.energy,source.color,source.size=fixture['watts'],fixture['color'],fixture['radius']
        lamp=stage.attach(source.name,source)
        lamp.location=fixture['position']
        lamp.rotation_euler=fixture['rotation']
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
    folder.mkdir(parents=True,exist_ok=True)
    print('Bench',room,len(built),'registered designs',len(scene.objects),'editable parts',flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(folder/'props.blend'),compress=True)


# Shared Borderlands finishes. Keep named and editable in the native file.
ink=col('Midnight enamel','142335')
iron=col('Oiled iron','274350',.48)
steel=col('Sheffield bevel','8cb9c0',.58)
edge=col('Steel highlight','c1e3de',.43,.1)
ebony=col('Fumed oak','482334')
oak=col('Heartwood','864132')
honey=col('Fresh oak','ca7240')
clay=col('Burnt clay','ba432e')
rust=col('Oxide underglaze','e4693a')
copper=col('Polished copper','dd7138',.55)
brass=col('Old brass','b57332',.58)
gold=col('Water gilding','ffc462',.48,.12)
glint=col('Engraving','ffe499',.24,.37)
ivory=col('Bone','f3d598')
paper=col('Laid vellum','fff0bf',0,.21)
teal=col('Peacock glaze','105263')
jade=col('Malachite','178d84',.18)
water=col('River glass','38b8c5',.11,.14)
aqua=col('Edge of water','92f5d7',.24,.44)
ruby=col('Velvet','972046')
red=col('Sealing wax','e33a38',.19)
coal=col('Lamp black','331c2e')
amber=col('Lamp heart','ffb833',.04,.94)
fire=col('Living flame','ffed89',0,1.45)
moss=col('Box hedge','3b7043')
leaf=col('Apple leaf','9fbf4a')
stone=col('Cut limestone','d69762')
grout=col('Clay mortar','6b4941')
slate=col('Slate','5a697e')
