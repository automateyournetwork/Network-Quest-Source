# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Build W21 from the approved T028 cast and materials. Artwork CC BY 4.0.
The draught is 1200 x 500, 60 points per metre as at the earlier quay.
The middle of the shaft is the origin. All groups use translation-only
parenting so the exporter can retain every hinge in the inspection pose.
"""
import bpy
from math import sin, cos, pi, tau, radians, sqrt
from mathutils import Vector as V
import random
import json
from pathlib import Path

here = Path(__file__).resolve().parent
root = here.parents[3]
d = json.loads((root/'content/spec007/production.json').read_text())
room = d['rooms'][20]
assert room['id'] == 'spec007:W21'
pool = {a['id']:a for a in [*room['props'], *d['rooms'][0]['props']]}
pool.update({m['id']:m for s in d['modelSlots'] for m in s['models'] if m['roomId']==room['id']})
rng = random.Random(0x21f)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = 'W21 · The Neighbourhood of Glowing Lanterns'
scene.render.resolution_x,scene.render.resolution_y = 1200,500
scene.render.resolution_percentage = 100
scene.unit_settings.system = 'METRIC'
scene.world = bpy.data.worlds.new('Beneath the green tide')
scene.world.color = (.014,.022,.088)
scene['credit'] = 'Network Quest · John Capobianco · 2026 · CC BY 4.0'
scene['roomId'] = room['id']
scene['art'] = 'The Hexadecimal Dominion · Glass tide at the brass steps'
scene.view_settings.view_transform = 'Standard'
tilt=radians(21)
X,Y,Z=V((1,0,0)),V((0,1,0)),V((0,0,1))
U,F=Y*sin(tilt)+Z*cos(tilt),-Y*cos(tilt)+Z*sin(tilt)

def P(x,row,f=0):
    return (x-600)*X+(250-row)*U+f*F

def floor(x,row,h=-72):
    return (x-600)*X+Y*((250-row-cos(tilt)*h)/sin(tilt))+Z*h

def lin(c):
    return [(int(c[i:i+2],16)/255)**2.2 for i in (0,2,4)]

def dye(name,h,metal=0,g=0,alpha=1):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*lin(h),alpha)
    m.metallic=metal
    m.roughness=.24 if metal else .46
    m['radiance']=g
    m.use_nodes=True
    shader=m.node_tree.nodes.get('Principled BSDF')
    for key,value in [('Base Color',m.diffuse_color),('Metallic',metal),('Roughness',m.roughness),
                      ('Emission Color',m.diffuse_color),('Emission Strength',g),('Alpha',alpha)]:
        shader.inputs[key].default_value=value
    return m

ink=dye('Abyssal ink','101332')
sea=dye('Dominion · depths','172350')
violet=dye('Dominion · amethyst','50429e',.14,.16)
cyan=dye('Dominion · opal','39bdc7',.2,.25)
jade=dye('Dominion · pearl','b3f6db',.2,.3)
lagoon=dye('Sapphire spine','294d83',.31)
iron=dye('Quay wrought iron','27344c',.48)
iron2=dye('Verdigris','136168',.54)
wood=dye('Black walnut','623244')
cedar=dye('Lacquered sandalwood','a45241')
brass=dye('City spun brass','da8846',.62)
gold=dye('Edge gold','ffc064',.54,.13)
rim=dye('Pearl wire','f8dbad',.3,.23)
lamp=dye('Lamp heart','ffdd86',.04,1.15)
salt=dye('Star white','e4fffa',.05,1.1)
glow=dye('Tidal glow','62ffeb',0,1)
orchid=dye('Orchid comb','ca89ff',0,.74)
blush=dye('Coral glow','ff7776',0,.66)
red=dye('Striped canvas','c83938',0,.06)
rose=dye('Flamingo silk','fc645a',0,.12)
plum=dye('Rose cut shadow','9b3961',.12)
milk=dye('Ivory velvet','fff2d7',0,.16)
snow=dye('Beluga','e0efff',0,.24)
aqua=dye('Rime','84edf6',.12,.4)
blue=dye('Moonstone','62b6ea',.22,.14)
indigo=dye('Electric ultramarine','3d63b8',.1,.07)
deep=dye('Aubergine','2f2044',.1,.07)
black=dye('Gloss pupil','081025',.1)
amber=dye('Orange silk','fd8931',0,.18)
glass=dye('Thin ice','53dcff',.17,.31,.55)
veil=dye('Mantle of a jelly','b394ff',.04,.63,.57)
aether=dye('Light fields','ffffff',0,1,.999)
paper=dye('Horizon','ffffff',0,1)

stacks={}
joints={}
pivot=None
def group(name,p,parent=None,asset=None):
    global pivot
    c=bpy.data.collections.new(name)
    (stacks[parent] if parent else scene.collection).children.link(c)
    a=bpy.data.objects.new(name,None)
    c.objects.link(a)
    a.empty_display_size=.104
    a.empty_display_type='PLAIN_AXES'
    a.location=p/60
    if parent:
        a.parent=joints[parent][0]
        a.location-=joints[parent][1]/60
    if asset:
        assert asset in pool
        a['assetId']=asset
        if 'form' in pool[asset]:
            a['intent']=pool[asset]['use']
    stacks[name]=c
    joints[name]=(a,p.copy())
    pivot=name
    return name

def part(name,p):
    return group('W21_'+name.replace('-','_'),p,asset='spec007:PROP-'+name)
def actor(name,p):
    return group('W21_'+name.split('-')[0],p,asset='spec007:MODEL-'+name)
def use(name):
    global pivot
    pivot=name

def mesh(name,points,faces,m,smooth=False,colors=None):
    center=sum(points,V())/len(points)
    geo=bpy.data.meshes.new(name)
    geo.from_pydata([(p-center)/60 for p in points],[],faces)
    geo.materials.append(m)
    if smooth:
        geo.polygons.foreach_set('use_smooth',[True]*len(geo.polygons))
    if colors:
        layer=geo.color_attributes.new('Illumination','FLOAT_COLOR','POINT')
        for entry,color in zip(layer.data,colors):
            entry.color=color
    geo.update()
    o=bpy.data.objects.new(name,geo)
    stacks[pivot].objects.link(o)
    o.parent=joints[pivot][0]
    o.location=(center-joints[pivot][1])/60
    return o

def loft(name,rings,m,smooth=True,closed=True):
    n=len(rings[0])
    faces=[]
    for j in range(len(rings)-1):
        for i in range(n):
            a=j*n+i
            b=j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    if closed:
        faces.append(tuple(reversed(range(n))))
        faces.append(tuple(range((len(rings)-1)*n,len(rings)*n)))
    return mesh(name,[p for row in rings for p in row],faces,m,smooth)

def ball(name,p,r,m,n=12,k=7,axes=(X,U,F)):
    a,b,c=axes
    w,h,t=r if isinstance(r,tuple) else (r,r,r)
    # Longitude rings across c. Close the poles with fans to avoid pinching.
    pts=[p-c*t]
    for j in range(1,k):
        v=pi*j/k
        for i in range(n):
            q=tau*i/n
            pts.append(p+sin(v)*(a*(w*cos(q))+b*(h*sin(q)))-c*(t*cos(v)))
    pts.append(p+c*t)
    faces=[]
    for i in range(n):
        a,b=i+1,(i+1)%n+1
        faces.append((0,b,a))
        for _ in range(k-2):
            faces.append((a,b,b+n,a+n))
            a+=n
            b+=n
        faces.append((a,b,len(pts)-1))
    return mesh(name,pts,faces,m,True)

def sweep(name,path,r,m,n=8,axis=None,smooth=True):
    rings=[]
    for i,p in enumerate(path):
        along=(path[min(i+1,len(path)-1)]-path[max(0,i-1)]).normalized()
        if axis is None:
            axis=along.orthogonal().normalized()
        other=along.cross(axis).normalized()
        axis=other.cross(along)
        w=r if isinstance(r,(int,float)) else r[i]
        a,b=w if isinstance(w,tuple) else (w,w)
        rings.append([p+axis*(a*cos(tau*j/n))+other*(b*sin(tau*j/n)) for j in range(n)])
    return loft(name,rings,m,smooth)
def link(name,a,b,r,m,n=9):
    return sweep(name,[a,b],r,m,n)
def bend(name,path,r,m,n=7):
    return sweep(name,path,r,m,n)
def arc(p,x,y,start=0,span=tau,n=32):
    return [p+cos(start+i*span/n)*x+sin(start+i*span/n)*y for i in range(n+1)]
def ring(name,p,r,s,m,a=X,b=U,n=28,k=6):
    return sweep(name,arc(p,a*r,b*r,n=n),s,m,k)
def box(name,p,r,m,axes=(X,Y,Z),bevel=0):
    a,b,c=[ax*l/2 for ax,l in zip(axes,r)]
    o=loft(name,[[p-a-b+j*c,p+a-b+j*c,p+a+b+j*c,p-a+b+j*c] for j in (-1,1)],m,False)
    if bevel:
        mod=o.modifiers.new('Softened edge','BEVEL')
        mod.width=bevel/60
        mod.segments=2
    return o
def gem(name,p,w,h,m,n=5,axis=U):
    return sweep(name,[p-axis*h*.52,p-axis*h*.19,p+axis*h*.2,p+axis*h*.53],[.08,w,w*.72,.1],m,n,F,False)
def curve(p,q,r,n=12):
    return [p*(1-a)**2+2*q*a*(1-a)+r*a*a for a in (i/n for i in range(n+1))]
def knob(p,r=2,m=gold):
    return ball('Stud',p,r,m,8,5)
def field(p,w,m,h=None,strength=.55):
    # A conic falloff in linear light. The outer ring is exactly transparent.
    pts=[];colors=[];faces=[]
    for j,(rad,power) in enumerate(((.004,1),(.16,.71),(.36,.32),(.67,.065),(1,0))):
        for i in range(16):
            a=tau*i/16
            pts.append(p+cos(a)*w*rad*X+sin(a)*(h or w)*rad*U)
            colors.append([*m.diffuse_color[:3],strength*power])
            if j:
                x=(j-1)*16+i
                y=(j-1)*16+(i+1)%16
                faces.append((x,x+16,y+16,y))
    mesh('Soft radiance',pts,faces,aether,colors=colors)
def beacon(p,m=glow,r=3):
    ball('Lantern core',p,r,m,10,6)
    field(p+F*r,r*6,m,strength=.46)
def lampAt(p,color,power):
    data=bpy.data.lights.new('Reflected glow','POINT')
    data.color=color.diffuse_color[:3];data.energy=power
    o=bpy.data.objects.new('Pool of light',data)
    stacks[pivot].objects.link(o)
    o.location=p/60

def eye(p,r,d=1,tone=cyan):
    # Convex iris stack with inset rings, two catchlights and an eyelid.
    ball('Lid',p,(1.13*r,1.22*r,.6*r),ink,20,12)
    ball('White',p+F*r*.22,(1.05*r,1.13*r,.6*r),milk,20,12)
    t=p+F*r*.5+X*r*d*.15
    ball('Iris',t,(.85*r,.97*r,.55*r),tone,18,11)
    ball('Pupil',t+F*r*.24,(.7*r,.84*r,.5*r),black,18,10)
    ball('Starlight',t+r*(.68*F-.28*X+.37*U),.29*r,salt)
    knob(t+r*(.73*F+.3*X-.1*U),.115*r,salt)

def mark(p,name):
    obj=bpy.data.objects.new('W21_'+name,None)
    scene.collection.objects.link(obj)
    obj.empty_display_type='CIRCLE'
    obj.empty_display_size=.13
    obj.location=p/60
    obj['anchor']=name
    return obj

cam=bpy.data.cameras.new('Tide window')
cam.type='ORTHO'
cam.ortho_scale=20
cam.clip_end=140
camera=bpy.data.objects.new('W21_camera',cam)
scene.collection.objects.link(camera)
camera.location=33*F
camera.rotation_euler=F.to_track_quat('Z','Y').to_euler()
scene.camera=camera

# A layered cove. The sky is independent of the towers so a later painted
# distance sheet can take its place while all silhouettes remain tangible.
group('W21_night',P(600,250,-925))
bands=[(-182,'0c143c'),(-26,'202758'),(56,'1b4b73'),(146,'213e76'),(290,'111338'),
       (376,'080929'),(507,'152054'),(700,'121130')]
pts=[];cs=[]
for row,h in bands:
    for x in (-200,600,1400):
        pts.append(P(x,row,-925))
        cs.append([*(v*(.67 if x==600 else 1) for v in lin(h)),1])
mesh('Shaft',pts,[(i,i+3,i+4,i+1) for i in range(len(pts)-3) if i%3!=2],paper,colors=cs)
group('W21_aurora',P(600,40,-818))
for j,(agent,y0) in enumerate([(glow,-5),(orchid,56),(cyan,10)]):
    pts=[];cs=[];faces=[]
    for i in range(87):
        a=i*.119+j*2.6
        y=y0+52*sin(a*1.5)+27*cos(a*2.7)+11*sin(a*3.5)
        alpha=(.29+.24*sin(3*a)**4)*rng.uniform(.74,1.15)
        for t,fading in [(-185,0),(-85,.27),(-19,.75),(0,1),(26,0)]:
            pts.append(P(i*17-122+t*.3,y+t,-875+j*17))
            cs.append([*agent.diffuse_color[:3],alpha*fading])
        if i:
            for l in range(i*5-5,i*5-1):
                faces.append((l,l+1,l+6,l+5))
    mesh('Curtain of fire',pts,faces,aether,colors=cs)
for _ in range(138):
    p=P(rng.uniform(-60,1260),rng.uniform(-90,460),-783)
    color=rng.choice((cyan,aqua,milk,violet))
    w=rng.uniform(.55,2.15)
    mesh('Prism dust',[p+w*X,p+1.6*w*U,p-w*X,p-1.6*w*U],[(0,1,2,3)],color)

def house(x,y,s,deep,roof,light):
    p=P(x,y,deep)
    # Tapered crystal foot, opaque hypostyle, luminous arcade, cap and weather vane.
    n=6
    sweep('Basalt keel',[p+t*s*Z for t in (-69,-21,-11,0)],[a*s for a in (1,25,37,37)],lagoon,n,X,False)
    for i in range(n):
        a=tau*i/n
        z=X*cos(a)+Y*sin(a)
        gem('Inverted crystal',p+s*(22*z-33*Z),11*s,(51+34*(i%2))*s,roof,5,-Z)
    sweep('Terrace',[p+Z*t*s for t in (-7,-3,0)],[q*s for q in (35,39,39)],iron2,12,X,False)
    ring('Walk rail',p,37*s,1.5*s,gold,X,Y,18)
    sweep('Opal lower house',[p,p+Z*37*s],26*s,sea,n,X,False)
    for i in range(n):
        a=(i+.5)*tau/n
        out=X*cos(a)+Y*sin(a)
        side=Z.cross(out)
        g=p+s*(24*out+21*Z)
        box('Lintel',g,(14*s,5*s,30*s),iron2,(side,-out,Z))
        box('Window',g+out*3*s,(10*s,3*s,20*s),light,(side,-out,Z))
        box('Mullion',g+out*5*s,(1.5*s,1.8*s,22*s),iron,(side,-out,Z))
        box('Crossbar',g+s*(5*out-3*Z),(11*s,1.7*s,2*s),iron,(side,-out,Z))
    cap=p+Z*42*s
    sweep('Gem cupola',[cap+a*s*Z for a in (-5,-1,16,56)],[a*s for a in (34,35,20,1)],roof,n,X,False)
    ring('Gilt drip',cap-Z*3*s,34*s,1.4*s,light,X,Y,n,5)
    for i in range(n):
        a=i*tau/n
        bend('Cupola flute',[cap+s*(r*(X*cos(a)+Y*sin(a))+Z*q) for r,q in [(35,0),(21,16),(1,56)]],s*1.1,cyan,5)
    knob(cap+56*s*Z,3*s,light)
    field(p+F*37*s+Z*18*s,43*s,light,strength=.25)

group('W21_distance',P(600,200,-700))
for side in [-1,1]:
    for i in range(11):
        x=600+side*(510-(i%5)*79+41*sin(i*19))
        y= -18+(i%5)*47+153*(i//5)
        house(x,y,rng.uniform(.45,.93),-710+i*13,indigo,cyan)
    for i in range(6):
        x=600+side*(188+i*64)
        p=P(x,rng.uniform(388,510),-530)
        for k in range(3):
            gem('Ravine spindle',p+48*k*X-96*k*U,rng.uniform(25,50),rng.uniform(192,380),
                rng.choice((lagoon,violet,indigo)),6,Z+X*side*.17)

group('W21_balconies',P(600,250,-376))
for side in [-1,1]:
    for x,y,k in [(170,117,.95),(342,45,.81),(247,183,.9),(76,40,1.4),(96,248,1.14),(362,316,.74)]:
        house(600+side*(600-x),y,k,-442+y*.62,cyan if k<1 else violet,lamp if k<.95 else jade)
    for i in range(11):
        p=P(600+side*rng.uniform(505,656),rng.uniform(130,510),-244)
        gem('Amethyst needle',p,rng.uniform(16,51),rng.uniform(147,385),rng.choice([violet,lagoon,iron2]),6,
            Z+X*rng.uniform(-.25,.25))
    for i in range(2):
        start=P(600+side*652,-114+115*i,-234)
        end=P(600+side*181,-78+117*i,-389)
        string=curve(start,(start+end)*.5-U*(150+i*52),end,28)
        bend('Festoon cable',string,1.8,iron)
        for p in string[1:-1:2]:
            link('Pendant',p,p-U*9,1,brass,5)
            gem('Pendant lamp',p-U*13,4,11,lamp)
            field(p-U*13,21,lamp,strength=.36)
for x in (18,1182):
    # Copper towers bookend the region and borrow the City's handrails.
    for m,w,h in [(iron,16,0),(brass,21,3)]:
        if h==0: link('Tower',P(x,-152,-50),P(x,513,-50),w,m,10)
        else:
            for row in range(-120,531,107):
                p=P(x,row,-50)
                link('Ferrule',p-U*6,p+U*6,w,m,10)
                knob(p+F*w,3,lamp)
                ring('Ferrule wire',p+U*5,21,1.6,gold,X,-F,12)
    link('Brass line',P(x-7,-150,-34),P(x-7,475,-34),1.7,gold)
    for row in [-30,111,266]:
        p=P(x,row,-30)
        gem('Gate signal',p,13,58,glow)
        field(p+F*10,48,cyan,72,.8)

# The native alphabet has sixteen different cuts and an engraved plain
# counterpart next to each one. Orientation follows the tower from top down.
glyphs=['06354','1437','036852','025463','603582','260548','2065830','0275',
        '1473058','652074','60725','0124786','276081','136458','286745','036274']
# Seven-segment drafting strokes. Hex values and the rune are both geometry.
bits=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg',
      'abcefg','cdefg','adef','bcdeg','adefg','aefg']
seg=dict(zip('abcdefg',['02','25','58','68','36','03','35']))
def letter(p,c,w,m=lamp):
    def node(i):
        return p+(int(i)%3-1)*w*.5*X+(1-int(i)//3)*w*U
    for pair in seg.values() if c=='8' else [seg[k] for k in bits[int(str(c),16)]]:
        link('Index',node(pair[0]),node(pair[1]),w*.108,m,5)
def rune(p,i,w):
    a=glyphs[i]
    for j,k in zip(a,a[1:]):
        def node(c):
            return p+(int(c)%3-1)*w*.6*X+(1-int(c)//3)*w*U
        link('Rune',node(j),node(k),w*.118,glow,6)
group('W21_script',P(600,250,-5))
for i in range(16):
    x=(53 if i<8 else 1147)
    p=P(x,35+34*(i%8),-25)
    box('Cipher tile',p,(37,29,4),ink,(X,U,F),1.8)
    box('Gilt footing',p-13*U+F*3,(34,1,2),gold,(X,U,F))
    letter(p-8*X+F*3,'%x'%i,6.3)
    rune(p+8*X+F*3,i,8)
scene['alphabet']=json.dumps(dict(zip('0123456789abcdef',glyphs)))


# Nadia · continuous tapered neck and back starting at the fluke and
# finishing at the upper lip. Pearl belly lines follow the same stations.
p=P(564,172,-10)
N=actor('nadia-the-narwhal',p)
body=[(143,-74,6),(125,-88,12),(101,-90,18),(75,-82,26),(50,-63,38),(32,-39,48),
      (27,-18,53),(20,1,48),(5,14,37),(-8,23,19),(-25,24,5)]
pts=[p+x*X+y*U for x,y,_ in body]
sweep('Swimming arc',pts,[(r*.83,r) for _,_,r in body],blue,26,F)
# The brow and chin meet on a soft arc. Pearl cheek spots trail to her tail.
ball('Mantle',p,(76,68,59),blue,42,26)
ball('Moon face',p-11*X+5*F-18*U,(69,51,56),snow,32,19)

for i in range(7):
    q=p+(46-i*3)*F+(19+i*15)*X-(39+41*sin(i*.267))*U
    knob(q,max(1.8,4-i*.48),jade)
for i in range(9):
    a=(i-4)*.25
    q=p+X*(57*sin(a)-6)+U*(41+10*cos(a*2.4))+F*(38+9*cos(a))
    knob(q,1.6+(i%2)*2.1,salt)
    if i%2: knob(q-U*9+F*4,1.3,glow)
for i in (-1,1):
    q=p+X*(i*32-16)+F*(62+3*i)+U*7
    eye(q,14.1,-1,iron2)
    bend('Brow',curve(q-10*X+19*U,q+28*U,q+11*X+20*U),1.85,lagoon)
    for j in range(3):
        knob(q+X*(i*(11+5*j))-U*(18+2*(j%2)),2.15,blush)
bend('Quiet smile',curve(p-38*X-13*U+67*F,p-12*X-36*U+69*F,p+6*X-11*U+67*F),2.1,lagoon)
for i in range(4):
    bend('Chin pleat',curve(p-42*X+56*F-(34+4*i)*U,p-20*X+57*F-(46+5*i)*U,p+14*X+56*F-(30+6*i)*U),.77,aqua)
def sail(o,end,bulge,depth,tone,trim,folds=5):
    # Pleated fins made from a common spar, a curled edge, and radial ribs.
    axis=(end-o).normalized()
    side=axis.cross(F)
    fan=[]
    for i in range(2*folds+1):
        u=i/(folds*2)
        tip=end+(u-.5)*depth*side+(cos(2*u*pi)+.22*cos(tau*u*folds))*depth*.24*axis
        path=curve(o,(o+tip)/2+bulge*side+F*(.08*depth*sin(u*pi)+i%2*1.4),tip,9)
        fan.append(path)
        if i%2==0: bend('Sail rib',path,1.06,trim,6)
    strips=[]
    for i in range(len(fan)-1):
        for j in range(8):
            k=i*10+j
            strips.append((k+1,k+11,k+12,k+2))
        strips.append((i*10,i*10+11,i*10+1))
    mesh('Fluted membrane',[v for row in fan for v in row],strips,tone,False)
    bend('Lace', [path[-1] for path in fan],1.4,trim)
for i in (-1,1):
    q=p+X*(i*44-6)-U*36+F*42
    group('Nadia_fan_'+('left' if i<0 else 'right'),q,N)
    sail(q,q+X*(i*66)-U*(21+13*i),-41*i,42,indigo,aqua)
    use(N)
q=pts[0]
group('Nadia_flukes',q,N)
sail(q,q+64*X+28*U,-17,32,blue,jade)
sail(q,q-5*X+58*U,16,32,indigo,aqua)
use(N)
# Spiral narwhal tusk and brass mounting.
q=p-45*X+43*U+21*F
h=(-.83*X+.56*U).normalized()
rad=h.cross(F)
group('Nadia_tusk',q,N)
link('Horn',q,q+h*138,[12,.58],rim,16)
for j in range(2):
    pts=[]
    for i in range(119):
        t=i/118
        a=t*tau*6.15+j*pi
        pts.append(q+h*t*138+(11.8*(1-t)+.28)*(rad*cos(a)+F*sin(a)))
    bend('Tusk helix',pts,[1.87-i*.013 for i in range(len(pts))],gold if j==0 else salt,6)
for i in [0,4,8]:
    ring('Root band',q+i*h,12-i*.07,1.8,gold,rad,F)
beacon(q+h*138,glow,3.3)
use(N)
for i in range(11):
    q=p+X*(107+i*10)+U*(i*6-61+14*sin(i*1.06))
    r=[5,3,8,2,5,6,4,2,7,4,2][i]
    ball('Trailing pearl',q,r,glass,10,6)
    ring('Pearl light',q,r,.66,jade,n=12,k=5)
    knob(q-.37*r*X+.41*r*U+r*F,r*.2,salt)

# Raymond · deep angler with a seamed lantern, hooked teeth and folded fins.
p=P(1041,240,33)
R=actor('raymond-the-ra-anglerfish',p)
sail(p+39*X,p+68*X-6*U,-4,32,violet,blush,4)
ball('Velvet coat',p,(57,52,51),sea,28,18)
ball('Copper belly',p-U*19,(55,38,46),plum,24,15)
for i in range(7):
    q=p+X*(i*9+1)+U*(46-i*i*.831)
    gem('Dorsal thorn',q+U*4,8,27+5*sin(i),rose,5,U+X*.41)
for i in (-1,1):
    q=p+(i*25-12)*X+U*17+F*39
    eye(q,11,-1,amber)
    bend('Monocle chain',curve(q-U*10,q-25*U+X*11*i,q-18*U+X*20*i),.68,gold)
    ring('Burnished monocle',q+F*9,14,1,gold,n=20)
ball('Cavern smile',p-12*X-U*15+F*47,(32,14,5),ink,20,9)
bend('Rouged lip',arc(p-12*X-U*15+F*51,32*X,14*U),2.8,rose)
for i in range(7):
    q=p+X*((i-3)*8-12)+F*53-U*15
    ht=10.5-abs(i-3)*1.35
    link('Tooth',q+U*ht,q+U*(ht-8+i%2*3),[3,.3],milk,7)
    link('Tooth',q-U*ht,q-U*(ht-6+i%2*3),[2.4,.3],milk,7)
sail(p+36*X+24*F,p+61*X+37*F-U*26,4,24,indigo,cyan,3)
for i in range(5):
    knob(p+X*(i*4+25)-U*(11+i*4)+44*F,1.8,lamp)
tip=p-106*X+49*U
bend('Fishing rod',curve(p+U*42,p-45*X+121*U,tip,22),3.6,ink)
bend('Gold seam',curve(p+U*42,p-45*X+121*U,tip,22),1,gold)
group('Raymond_lantern',tip,R)
q=tip-U*11
ring('Hinge',tip,5,1.6,gold)
ball('Lure',q,(10,14,10),lamp)
for i in range(6):
    a=tau*i/6
    arm=X*cos(a)+F*sin(a)
    bend('Fin',curve(tip,q+arm*21,q-U*12,9),1.4,gold)
field(q,40,lamp)
lampAt(q+18*F,lamp,8)
# Slaac wears a single finished sleeve with a wide half-finished skirt.
p=P(825,330,52)
T=actor('slaac-the-self-dressing-sloth',p)
ball('Tailor',p-U*18,(25,28,19),milk,16,12)
for i in (-1,1):
    # Feet stretch past the hem. Each one clasps a rail with three ivory claws.
    knots=[p-U*33+X*i*8,p-U*40+X*i*36,p-U*34+X*i*63,p-U*28+X*i*76]
    sweep('Stretching leg',knots,[10,9,6,5],cedar,11)
    for j in (-1,0,1):
        q=knots[-1]+U*(j*4)
        bend('Claw',curve(q,q+X*i*12,q+X*i*11-U*5,5),1.2,rim)
    q=p+X*16*i-U*8
    arm=curve(q,p+X*38*i-U*25,p+X*61*i+U*(14*i+10),11)
    sweep('Reach',arm,[10-i*.32 for i in range(12)],rose if i==1 else cedar,10)
    ball('Hand',arm[-1],8,cedar)
    for j in (-1,0,1):
        r=arm[-1]+X*(j*4)
        bend('Claw',curve(r,r+U*13,r+U*10+X*6,6),1.35,milk)
    sweep('Coat tails',[p+(i*X*r)-U*z+F*12 for r,z in [(15,9),(13,20),(21,34),(29,43)]],
          [(8,5),(9,6),(14,6),(20,4)],rose if i==1 else plum,9,X)
    bend('Measuring tape',curve(q+19*F,p+X*i*41-U*60+F*20,p+i*X*58-U*48+F*12),2.1,lamp)
ball('Pink collar',p+F*5,(32,16,23),rose)
ball('Silky hood',p+U*21+F*9,(35,33,30),cedar,22,15)
q=p+U*21+F*24
ball('Heart-shaped mask',q,(32,28,25),milk,24,17)
for i in (-1,1):
    sweep('Velvet eye mask',[q+i*13*X+U*7+24*F,q+i*17*X+22*F,q+i*25*X-U*8+17*F],[9,10,6],wood,11,F)
    eye(q+X*i*13+5*U+F*31,6.7,1,amber)
knob(q-U*1+30*F,5,ink)
bend('Smile',curve(q-U*9-9*X+F*27,q-U*18+F*29,q-U*7+10*X+F*27),1.4,wood)
for i in range(3):
    knob(p-U*(15+i*8)+F*25,2.3,gold)


# Aerial jellyfish and the seven stations. The listening mobile, hinged
# shell, lever and canvas have local origins at their actual moving joints.
def jelly(p,r,tint,lit):
    path=[p+U*(r*a) for a in (0,.22,.47,.68,.86,.96)]
    sweep('Floating bell',path,[r*a for a in (1,.96,.84,.63,.35,.07)],tint,21,U.cross(F))
    ring('Iridescent hem',p,r,1.72,lit,X,-F)
    for i in range(9):
        a=tau*i/9
        offset=X*cos(a)+F*sin(a)
        bend('Comb',arc(p,r*offset,r*U,0,pi/2,10),1,tint)
        drop=p+r*offset
        path=[drop+.14*r*sin(a+j*4.2)*X-j*(1.68+.28*sin(i*18))*r*U for j in (k/12 for k in range(13))]
        bend('Listener thread',path,1.15,lit,6)
        knob(path[-1],2.8,lit)
    ball('Lantern heart',p+U*.28*r,.26*r,lit,14,7)
    field(p,r*1.5,lit,strength=.36)
p=P(339,137,-99)
part('jellyfish-membership-canopy',p)
jelly(p,37,veil,orchid)
group('W21_wild_jellies',P(801,87,-311))
jelly(P(793,98,-197),31,glass,aqua)
jelly(P(722,42,-411),13,veil,orchid)
jelly(P(850,62,-326),14,glass,jade)
jelly(P(405,82,-384),12,glass,aqua)

p=P(185,90,30)
S=part('listening-shoal',p)
bend('Hanger',curve(p-90*X-11*U,p+U*54,p+94*X-4*U),2.8,gold)
ring('Pearl knot',p+19*U,9,2,rim)
link('Tether',p+28*U,p+200*U,1.2,brass)
for i in range(5):
    q=p+X*(i-2)*38+U*(8-16*(i%2))
    hang=q-(17+6*sin(i*1.7))*U
    ring('Pearl loop',q,5,1.6,lamp)
    link('Filament',q,hang,1,rim)
    group('Shoal_fish_'+str(i),hang,S)
    q=hang-U*8
    warm=i in (1,3)
    g=lamp if warm else aqua
    ball('Swimmer',q,(16,9,9),glass if not warm else veil,16,10)
    sweep('Caudal fan',[q-X*13,q-X*23],[2.25,(9,3)],g,6,U)
    bend('Gills',arc(q+10*F,13*X,8*U,0,tau,18),1.44,g)
    knob(q+X*7+F*9+U,3.45,ink)
    knob(q+X*8+F*11+U*2,1.2,salt)
    knob(q+F*8-X*4,2.3,g)
    field(q,22,g,strength=.34)
    use(S)
p=P(269,252,36)
part('tusk-projector',p)
ring('Fork',p,29,3,brass)
ring('Dial',p,24,1.4,aqua)
for i in range(24):
    offset=cos(i*tau/24)*X+sin(i*tau/24)*U
    link('Bit notch',p+20*offset,p+24*offset,1.1,gold if i%4 else salt,5)
link('Rest',p-U*27,p-U*54,4,gold)
link('Projector',p-17*X-8*U+5*F,p+61*X+32*U+F*6,[10,.5],jade,11)
for i in (-1,1):
    link('Fork arm',p-42*U,p+i*26*X,2.7,brass)
    knob(p+i*26*X,5,lamp)
p=P(360,278,31)
part('ethernet-reef-press',p)
for i in [-1,1]:
    q=p+i*U*15
    box('Clamp',q,(68,6,9),gold,(X,U,F),2)
    for j in range(6):
        gem('Pair of nibbles',q-U*i*5+(j-2.5)*X*10+6*F,5.9,16,lamp if j<2 else cyan,4)
link('Piston',p-30*X-33*U,p-30*X+27*U,3.65,brass)
knob(p-30*X+26*U,5,rose)
p=P(132,282,84)
S=part('answer-shell',p)
ball('Lip',p-U*9,(52,17,30),plum,20)
ball('Pearl velvet',p,(45,12,35),rose,20)
for i in range(13):
    knob(p+X*cos(i*pi/12)*48-U*13*sin(i*pi/12)+F*27,2.8,rim)
q=p+F*28
group('Shell_hinge',q,S)
for i in range(11):
    a=(i-5)*.21
    end=q+60*(X*sin(a)+U*cos(a))
    mid=q.lerp(end,.74)
    sweep('Scallop', [q,mid,end],[3,9,3],rose if i%2==0 else blush,10,F)
    bend('Filigree', [q+8*F,mid+8*F,end+4*F],1.1,rim,5)
link('Axle',p-X*33,p+X*33,4,brass)
use(S)
# A dark pearl when no reply is present. The tongue is raised by a later clip.
group('Shell_tongue',p+12*F,S)
ball('Black pearl',p+13*F+U*19,13,lagoon,17,12)
q=p+U*18+F*25
bend('Reply motif',[q+X*6+U*6,q+X*6-U*3,q-X*6-U*3],1.4,rim)
bend('Arrow',[q-X*3+U,q-X*7-U*3,q-X*3-U*7],1.4,rim)
p=P(1015,68,33)
part('router-question-buoy',p)
q=p+34*U+X*13
sweep('Slant beacon',[p-X*11-26*U,p-14*U,p+U*17+X*9,q],[3,18,17,3],cyan,6,F,False)
ring('Gimbal',p,27,3,brass)
gem('Reply prism',p+F*19,8,29,lamp,5,U+.32*X)
bend('Ripcord',curve(q,p+110*X+U*44,p+80*X-U*50),1.6,brass)
ring('Pull',p+80*X-54*U,8,2.4,gold)
ring('Lower hemisphere',p-U*26,31,2.6,cyan,X,Y)
field(p,51,glow,strength=.34)
p=P(936,219,64)
part('anglers-announcement-canopy',p)
for i in range(5):
    q=p+X*(i-2)*16+U*(5-(i-2)**2*3)
    sweep('Numbered fin',[p+U*26,q+U*8,q-U*9],[1,(9,7),(8,6)],violet if i%2==0 else iron2,6,X,False)
    letter(q+F*13,i+1,5,lamp)
    knob(q-U*10,2.3,rim)
link('Pin',p+27*U,p-U*29,2,brass)
bend('Handle',arc(p-U*26-X*5,5*X,5*U,pi,pi),2,gold)
p=P(866,192,14)
part('lifetime-water-drop',p)
link('Chain',p,p+U*131,1.12,brass)
ball('Orb',p,25,glass,20,14)
ring('Time ring',p,32,2,gold)
for i in range(24):
    a=tau*i/24
    q=p+(cos(a)*X+sin(a)*U)*29
    knob(q,1.5 if i%6 else 3.2,lamp)
ring('Waterline',p,23,1.4,glow,X,Y)
for i,r in enumerate([6,4,2]):
    gem('Drop',p-(38+15*i)*U,r,2.5*r,glow)
p=P(719,302,65)
part('trusted-jetty-grille',p)
for i in range(2):
    q=p+X*29*i
    box('Pier',q,(24,34,37),iron2 if i else sea,(X,U,F),1.5)
    for j in range(5):
        link('Grid',q+X*(j-2)*5+19*F-13*U,q+X*(j-2)*5+19*F+12*U,1.35,gold)
    box('Enamel slip',q+20*F,(24,18,3),sea,(X,U,F),1)
    letter(q+23*F,i+1,6.1,lamp)
# Two pier necks link the inlet to the row of trusted and untrusted gates.
for i in (0,1):
    q=p+29*i*X
    link('Pier post',q-U*13,q-U*102+41*F,6,iron2)
    for j in (22,29,72):
        r=q-U*j+41*(j-13)/81*F
        link('Cable stop',r,r-U*3,8,brass)
    link('Signal wire',q+15*U,q+21*U,1,rim)
    knob(q+21*U,2,lamp if i==1 else glow)
p=P(173,377,179)
part('neighbour-tide-pendulum',p)
q=p+U*46
bend('Scale',arc(q,54*X,54*U,-pi*.756,pi*.51),3,gold)
for i in range(9):
    a=-pi*.756+i*.2
    r=X*cos(a)+U*sin(a)
    link('Tide index',q+r*50,q+r*(54+3*(i%2)),1.7,lamp)
link('Pendulum',q,p+X*14,2,rim)
knob(q,4,gold)
link('Pendulum post',q-F*15,q-F*15-U*60,4,iron2)
ring('Lens',p+X*14,10,2,gold)
ball('Glass',p+X*14,9,glass)
link('Latch',q-X*24,q+X*6,3,rose)
p=P(273,367,190)
part('duplicate-fitting-mirror',p)
for i in [-1,1]:
    q=p+i*22*X
    a=(X+i*.29*F).normalized()
    b=a.cross(U)
    box('Bifold',q,(46,79,9),gold,(a,U,b),3)
    box('Silver',q+5*b,(38,72,4),glass,(a,U,b),1.5)
    box('Kickstand',q-U*40,(5,7,29),brass)
    for j in (-1,1):
        knob(q+U*j*41,3.5,lamp)
    if i==-1:
        ring('Mask',q+F*11,13,2,rim)
        for j in (-1,1):
            knob(q+6*j*X+12*F,3.5,ink)
    else:
        for j in (-1,1):
            bend('Highlight',[q-X*12+U*8*j+12*F,q+X*9+U*(j*8+22)+F*12],1.6,salt)
link('Bifold hinge',p-44*U,p+44*U,3,brass)

p=P(931,342,93)
part('autonomous-sewing-frame',p)
for i in [0,1]:
    bend('Crescent',arc(p,47*X,55*U,-pi*.79,pi*1.53,29),5 if not i else 1.2,brass if not i else salt)
    q=p+X*(i*18-9)
    start=q+44*U
    box('Clip',start,(11,16,11),gold,(X,U,F),2)
    path=curve(start,q+U*5+(-1 if i else 1)*X*15,q-U*41)
    if i==0: sweep('Pattern',path,[(7,2)]*len(path),milk,6,X)
    else: bend('Thread',path,1.78,rose)
for i in range(4):
    q=p+(i*12-22)*U-X*5+F*4
    link('Stitch',q,q-X*7,2,cyan)
q=p+U*33+X*16
ball('Bobbin',q,(10,16,11),red)
for i in [-1,1]:
    link('Spool cap',q+i*U*13,q+i*U*16,12,gold)
link('Stand',p-44*U,p-72*U,5,brass)


# Copper-ended causeway over the shaft. A sheltered run behind the
# traveller, and a lower, unbroken lane for every Walk command.
p=floor(600,433)
D=part('friendship-dock',p)
planks=[dye('Teak '+str(i),c) for i,c in enumerate(('77474c','885353','915c53','804346'))]
for j in range(16):
    q=p+(5-j)*Y*18
    shift=110*(j%2)
    for i in range(7):
        u=q+(i*240-725+shift)*X
        box('Board',u-Z*4,(239.2,17.5,8),rng.choice(planks),bevel=.6)
        for a in range(3):
            v=u+rng.uniform(-94,94)*X+Y*rng.uniform(-6,6)
            link('Grain',v,v+X*rng.uniform(7,38),.46,wood,4)
for y in [5,-2,-7]:
    q=p+18*y*Y
    box('Gunwale',q,(1430,14,7),iron2,bevel=1)
    for i in (-1,1):
        box('Ribbon',q+7*i*Y+Z*2,(1428,2,2),gold)
    for i in range(-31,32):
        knob(q+20*i*X+Z*4,1.55,rim)
q=p-192*Y
for m,z,h in [(ink,-63,126),(iron2,-33,14),(brass,-5,8),(gold,-15,3)]:
    box('Hardwood apron',q+Z*z,(1428,24,h),m,bevel=2)
for i in range(-16,17):
    t=q+40*i*X-44*Z-14*Y
    gem('Running lantern',t,9,26,cyan)
    knob(t+X*20,3,gold)
for x in [11,420,1174]:
    q=floor(x,384)
    link('Jetty pin',q-Z*68,q+Z*77,13,iron2,10)
    for z in (7,66,73):
        link('Braid',q+Z*z,q+Z*(z+5),15,gold,10)
    gem('Long lantern',q+Z*94,13,46,lamp)
    field(q+Z*94,41,amber)
    lampAt(q+Z*92,lamp,13)
# Inlay the lower edge like the rail at the Quay. Pearl studs pick
# out each bridge span even in the shadow of the upper platform.
for i in range(-7,8):
    o=p+X*i*85-164*Y
    for j in (-1,1):
        tip=o+X*40*j
        link('Cable knot',o+16*Y,tip,1.43,gold)
        link('Copper return',o-16*Y,tip,1.26,brass)
    ring('Knot',o,9,1.85,rim,X,Y,12)
    ball('Stud',o,(6,6,3),cyan,8,5,(X,Y,Z))
# A warm tier for the visiting Seal.
q=floor(514,403)
for i,(m,r,h) in enumerate([(brass,78,8),(iron2,76,18),(gold,73,23),(ink,69,25)]):
    link('Upper dock',q+Z*(h-(12 if i==1 else 4)),q+Z*h,r,m,32)
ring('Flipper rest',q+Z*25,61,2,rim,X,Y,44)
for i in range(28):
    a=tau*i/28
    knob(q+Z*26+(X*cos(a)+Y*sin(a))*65,1.65,glow)
mark(q+Z*25,'seal')
for i in (-1,1):
    o=floor(589+i*14,392)
    bend('Horn rest',curve(o,o+Z*47,o+i*X*15+Z*49),3,brass)
    knob(o+i*X*15+Z*49,5,rim)
p=floor(371,406)
chair=part('seals-beach-chair',p+Z*23)
for i in (-1,1):
    q=p+X*i*25
    for j in (-1,1):
        r=q+Y*j*17
        link('Folding leg',r+Z*3,q-Y*j*20+Z*40,3,brass)
        box('Reef foot',r+Z*2,(13,15,4),iron,bevel=1)
    knob(q+Z*21+X*i*2,3,rim)
    box('Flipper pad',q+Z*38,(9,51,6),gold,bevel=2)
q=p+Y*14+Z*25
group('Chair_fold',q,chair)
for i in (-1,1):
    r=q+X*i*25
    link('Chair spar',r,r+Z*60+Y*16,3,brass)
    knob(r+Z*60+Y*16,4,lamp)
for i in range(7):
    o=q+X*(i-3)*6.7
    k=(Z+.267*Y).normalized()
    box('Striped back',o+k*30,(6.7,3,61),red if i%2==0 else milk,(X,k.cross(X),k))
use(chair)
for i in range(7):
    box('Seat',q+X*(i-3)*6.7-Y*18,(6.7,36,4),red if i%2==0 else milk)
# The front causeway remains clear. The projected controls are tied to
# surveyed nameplates, not the feet of the person approaching them.
group('W21_landing_lights',p)
for station,x,y,lx,ly in [('shoal',257,432,164,185),('shell',203,432,107,329),
                           ('mirror',317,432,267,468),('dock',646,432,601,468),
                           ('sewing',802,432,908,468),('canopy',948,432,1086,330),
                           ('buoy',892,432,1006,127)]:
    a=floor(x,y)
    mark(a,'walk_'+station)
    mark(a+X*(48 if station in ('shoal','shell','mirror','dock','sewing') else -45)+Z*19,'photon_'+station)
    mark(P(lx,ly,50),'pin_'+station)
    ring('Step plate',a+Z*.45,19,1.42,gold,X,Y,24)
    knob(a-Y*18+Z*2,2,glow)
mark(floor(646,432),'walk_entry')
mark(floor(646,432)+X*48+Z*19,'photon_entry')
scene['assetId']='spec007:ASSET-ARCH-W21'
scene['license']='CC-BY-4.0'
scene['author']='John Capobianco'
scene['seats']='The apprentice, Photon and the ARP Seal remain original separate GLBs.'

# Register native image planes with their authored per-point transmission.
for m in (aether,paper):
    nodes=m.node_tree.nodes
    links=m.node_tree.links
    nodes.clear()
    attr=nodes.new('ShaderNodeVertexColor')
    attr.layer_name='Illumination'
    emit=nodes.new('ShaderNodeEmission')
    links.new(attr.outputs['Color'],emit.inputs['Color'])
    result=nodes.new('ShaderNodeOutputMaterial')
    mix=nodes.new('ShaderNodeMixShader')
    links.new(attr.outputs['Alpha'],mix.inputs[0])
    links.new(nodes.new('ShaderNodeBsdfTransparent').outputs[0],mix.inputs[1])
    links.new(emit.outputs[0],mix.inputs[2])
    links.new(mix.outputs[0],result.inputs[0])
    for obj in scene.objects:
        if obj.type=='MESH' and obj.data.materials[0]==m:
            obj.visible_shadow=False
            obj.visible_diffuse=False
            obj.visible_glossy=False
            if m==aether: obj.display_type='WIRE'
for i,(pos,watts,hue) in enumerate([((-7,-7,9),1450,(.73,.94,1)),((7,-5,2),820,(1,.65,.4)),
                                   ((4,7,6),1700,(.44,.87,1)),((-4,6,1),875,(.32,.19,1))]):
    d=bpy.data.lights.new('Softbox','AREA')
    d.energy=watts; d.color=hue; d.shape='DISK'; d.size=6
    o=bpy.data.objects.new(d.name,d)
    scene.collection.objects.link(o)
    o.location=pos
    o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
scene.render.engine='CYCLES'
scene.cycles.samples=12
scene.cycles.max_bounces=3
scene.cycles.transparent_max_bounces=18
scene.cycles.use_denoising=True
# Neutral inspection imports follow the Spec002 workshop approach. The
# earlier GLBs remain the sole source of returning characters at runtime.
ref=bpy.data.collections.new('99 · Scale guides · excluded from export')
scene.collection.children.link(ref)
for asset,anchor,yaw in [('models/CH01','walk_entry',-.29),('models/CH03','photon_entry',-.34),
                         ('spec002/characters/arp-seal/rig','seal',0)]:
    path=root/('public/assets/'+asset+'.glb')
    buf=path.read_bytes()
    meta=json.loads(buf[20:20+int.from_bytes(buf[12:16],'little')])
    nodes={i['name']:i for i in meta['nodes']}
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.import_scene.gltf(filepath=str(path),import_select_created_objects=True)
    for o in bpy.context.selected_objects:
        o.animation_data_clear()
        nd=nodes[o.name]
        x,y,z=nd.get('translation',(0,0,0))
        o.location=(x,-z,y)
        x,y,z,w=nd.get('rotation',(0,0,0,1))
        o.rotation_mode='QUATERNION'
        o.rotation_quaternion=(w,x,-z,y)
        x,y,z=nd.get('scale',(1,1,1))
        o.scale=(x,z,y)
        for c in list(o.users_collection):
            c.objects.unlink(o)
        ref.objects.link(o)
        if o.parent is None:
            o.location=scene.objects['W21_'+anchor].location
            o.rotation_mode='XYZ'
            o.rotation_euler.z=yaw
bpy.ops.object.select_all(action='DESELECT')
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            sp=area.spaces.active
            sp.region_3d.view_perspective='CAMERA'
            sp.overlay.show_overlays=False
            sp.shading.color_type='MATERIAL'
            sp.shading.show_cavity=True
            sp.shading.cavity_type='BOTH'
            sp.shading.show_shadows=True
bpy.context.preferences.filepaths.save_version=0
print('W21',len(scene.objects),'objects',flush=True)
bpy.ops.wm.save_as_mainfile(filepath=str(here/'room.blend'),compress=True)

