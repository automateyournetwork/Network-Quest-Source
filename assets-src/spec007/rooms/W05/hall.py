# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The Hall of Living Maps. Original modeling recipe for Network Quest.
Editable output and model designs © 2026 John Capobianco, CC BY 4.0.
Coordinates in metres. x right, y upstage, z up. Local origins define pivots.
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
room = next(r for r in roster['rooms'] if r['id'] == 'spec007:W05')
props = {x['id'].split('-', 1)[1]: x for x in room['props']}
actors = {x['id'].split('-', 1)[1]: x for s in roster['modelSlots'] for x in s['models']
          if x['production'] == 'G3' and x['roomId'] == room['id']}
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = 'W05 · The Hall of Living Maps'
scene['author'] = 'John Capobianco / Network Quest · 2026'
scene['license'] = 'CC-BY-4.0'
scene['roomId'] = room['id']
scene['assetId'] = 'spec007:ASSET-ARCH-W05'
scene.render.resolution_x, scene.render.resolution_y = 1200, 552
rng = Random(705)
X, Y, Z = (V(v) for v in ((1,0,0),(0,1,0),(0,0,1)))
ZERO = V((0,0,0))
S = .40
C = sqrt(1 - S*S)
F = V((0,-C,S))
U = V((0,S,C))
sides = (-1,1)

def col(name, code, metal=0, glow=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = [((int(code[i:i+2],16) / 255 + .055) / 1.055)**2.4 for i in (0,2,4)] + [1]
    m.metallic, m.roughness, m['glow'] = metal, .55-metal*.4, glow
    return m

deep = col('Ink sea','101834')
edge = col('Tailcoat','17293a')
iron = col('Blue iron','304159',.4)
teal = col('Petrol','14515e')
jade = col('Lacquer','148b87')
water = col('Glass stream','34ddd1',.3,.54)
sky = col('Celadon','81d4ce')
ebony = col('Bog oak','301e30')
oak = col('Walnut','6e3232')
wood = col('Pearwood','ae5640')
grain = col('Mahogany light','d48453')
red = col('Wax','c03132')
berry = col('School tie','902238')
brass = col('Antique brass','b96d35',.71)
gold = col('Gilt','ffbb51',.65)
sun = col('Gold leaf','ffe98d',.4,.2)
lemon = col('Lamplight','ffdf85',.05,1.8)
white = col('Snow','fff6de',0,.15)
page = col('Vellum','f9d994')
darkpage = col('Bindings','c5894e')
ink = col('Sepia','602734')
olive = col('Olive','7da442')
pea = col('Apple','a5ce58')
lime = col('Throat','f8e5a9')
henna = col('Copper','ee7e3a')
honey = col('Minnow','ffaf58')
ruby = col('Coral','fa6c5a')
satin = col('Rose','fb9a8c')
plum = col('Plum','723358')
blue = col('Kingfisher','177ca5')
azure = col('Carpenter blue','31b9dc')
wing = col('Wing','98f9e9',.08,.15)
violet = col('Hyacinth','644183')
black = col('Pupil','0c0915')
sepia = col('Russet','8b483a')
eye = col('Glint','ffffee',0,.8)
lens = col('Lens','05526f',.4)
grout = col('Mortar','261e31')
stone = [col('Marble '+str(i),x) for i,x in enumerate(['594053','52364b','614354','694452','683a49','553944'])]
tomes = (jade,teal,red,ink,oak,brass,blue,plum)
cast = {}
origins = {}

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

def asset(key,loc,rot=0):
    global pivot
    item = actors.get(key) or props[key]
    section(item['id'])
    pivot = joint('W05_'+key.replace('-','_'),loc,None,rot)
    pivot['assetId'] = item['id']
    if key in actors:
        pivot['subject'] = item['characterId']
        cast[key] = pivot
    else:
        pivot['purpose'] = item['use']
    origins[key] = pivot
    return pivot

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

def seal(name,p,r,m=red):
    barrel(name,p,r,.04,m,F,12)
    arc('Seal rim',V(p)+F*.025,r*.76,r*.09,gold,u=X,v=U,n=12)

def letter(p,w):
    p=V(p)
    r=(asin(S),0,0)
    block('Envelope',p,(w,.045,w*.64),page,.012,r)
    for i in sides:
        line('Fold',p+F*.026+i*X*w*.47+U*w*.25,p+F*.026-U*.07*w,.012,brass)
    seal('Wafer',p+.041*F-.052*w*U,w*.11)

def light(name,p,size=1):
    l=bpy.data.lights.new(name,'POINT')
    l.color=(1,.56,.18)
    l.energy=12*size
    l.shadow_soft_size=.35
    obj=attach(name,l)
    obj.location=p
    obj.parent=pivot
    return obj

def lamp(p,k=1):
    p=V(p)
    for z,r,h,m in [(-.29,.11,.13,brass),(-.2,.18,.07,gold),(0,.136,.36,lemon),(.2,.21,.065,brass),(.26,.13,.07,gold),(.32,.064,.12,brass)]:
        barrel('Lamp',p+Z*(z*k),r*k,h*k,m,n=8)
    for a in (0,pi,pi/2,3*pi/2):
        barrel('Lamp stave',p+.14*k*(X*cos(a)+Y*sin(a)),.015*k,.4*k,oak,n=5)
    light('Amber halo',p, k*.68)

section('00 · Camera and survey')
cam = bpy.data.cameras.new('W05_camera')
cam.type='ORTHO'
cam.ortho_scale=20
cam.clip_end=100
camera = attach('W05_camera',cam)
camera.location = F*30+Z*((7.08-4.6)/C)
camera.rotation_euler=(pi/2-asin(S),0,0)
scene.camera=camera
for name,x,y,lx,ly in [
    ('entry',-.68,-1.41,0,0),('rib',-3.07,.14,-4.21,8.574),('fib',1.99,-1.35,-.26,8.574),
    ('rack',3.736,-.284,3.49,8.574),('desk',-4.03,-1.87,-8.08,8.574),('press',4.24,-1.87,7.78,8.574)]:
    joint('W05_walk_'+name,(x,y,0))
    joint('W05_photon_'+name,(x+(-.884 if name in ('rack','press') else .914),y-1.258,1.143))
    if name!='entry':
        joint('W05_label_'+name,(lx,(7.08-ly)/S,0))


for name,p in [('desk',(-7.85,-2.19,.29)),('rib',(-5.34,2.12,.581)),('fib',(.18,2.615,1.069)),
               ('rack',(5.79,2.501,.421)),('press',(7.93,-2.65,.248))]:
    joint('W05_control_'+name,p)
# The brass inlay of a portolan chart is the walkable floor. Inset octants
# are cut individually so the player crosses the lines on the marble.
section('10 · Rose court')
pivot=joint('W05_court')
block('Foundation',(0,0,-.22),(28,20,.26),grout)
for j in range(-11,11):
    for i in range(-8,9):
        x=(i+.5*(j%2))*1.72
        y=j*.84
        block('Glazed flag',(x,y,-.104),(1.71,.83,.21),rng.choice(stone),.025)
        if j%2==0:
            block('Corner mark',(x+.86,y-.42,.005),(.11,.11,.01),brass,r=(0,0,pi/4))
origin=V((0,.2,0))
for r,d,m in [(8.95,.05,brass),(8.82,.04,gold),(8.44,.14,deep),(8.20,.035,gold),(7.65,.05,brass),(5.31,.06,brass),(5.17,.026,gold),(2.83,.06,gold),(2.62,.04,brass),(1.25,.04,gold),(.45,.1,brass)]:
    arc('Meridian',origin-Z*d*.65,r,d,m,n=112,h=r*.76)
for i in range(120):
    a=tau*i/120
    vx = X*cos(a)+Y*sin(a)
    block('Compass point',origin+8.44*V((cos(a),.76*sin(a),0))+Z*.018,(.16 if i%5 else .29,.046,.018),sun,r=(0,0,a))
    if i%5==0:
        z=.016
        p = origin + Z*z
        right=V((-sin(a),cos(a),0))
        length=5 if i%15==0 else 2.5 if i%10==0 else 1.95
        for s in sides:
            mesh('Two-tone arrow',[p+.51*vx,p+.91*vx+.109*s*right,p+length*vx],[(0,1,2) if s<0 else (0,2,1)],gold if s>0 else brass)
        line('Bearing',p+vx*length,p+vx*6,.012,brass,4)
barrel('Cardinal hub',origin+Z*.02,.58,.037,teal,n=28)
arc('North bezel',origin+Z*.034,.51,.025,gold,n=32)
for j in range(4):
    v=V((cos(pi*j/2),sin(pi*j/2),0))
    sweep('Polestar',[origin+Z*.05,origin+v*.424+Z*.05],[.083,.003],gold)
for y in (-4.49,-2.72,6.8):
    for k,m in enumerate([gold,teal,brass]):
        block('Brass threshold',(0,y+k*.14,.021),(27,.13 if k==1 else .04,.025),m)
for x in (-5.4,.13,5.8):
    p=V((x,4,0))
    for z,r,h,m in [(.12,2.19,.23,teal),(.21,2.23,.08,brass),(.28,2.18,.12,ink),(.34,2.11,.04,gold),(.38,2.03,.06,wood)]:
        barrel('Witness dais',p+z*Z,r,h,m,n=36)
    arc('Dock border',p+Z*.4,1.9,.045,brass,n=40)
    for a in range(13):
        ball('Dock stud',p+V((1.86*cos(a*pi/12),-1.86*sin(a*pi/12),.418)),.031,gold,6)
    for i in range(7):
        block('Riser',p+V(((i-3)*.47,-.64,.415)),(.015,1.18,.008),oak)

# Deep arcades look out into sky. The web stage leaves the openings
# transparent for the distant illustration.
section('11 · High stacks')
pivot=joint('W05_arcades')
for x in (-10,-6,-2,2,6,10):
    y=8.6-.026*x*x
    p=V((x,y,0))
    for r,m in [(2.15,edge),(2,brass),(1.82,teal),(1.68,gold),(1.55,edge)]:
        arc('Vaulted bay',p+Z*2.1,r,.135 if m not in (gold,brass) else .061,m,0,pi,X,Z,n=26,h=r*1.38)
    for j in range(11):
        a=(j+1)*pi/12
        block('Keystone',p+V((1.79*cos(a),-.14,2.1+2.53*sin(a))),(.16,.19,.16),gold,.02,(0,a,0))
    for s in sides:
        block('Upright',p+X*s*1.73+Z,(.34,.4,2.48),teal,.04)
    for z in (.4,1.24,1.37):
        block('Window rail',p+Z*z,(4,.29,.09),brass,.028)
    for i in range(-6,7):
        x1=i*.235
        block('Gallery posts',p+V((x1,0,.82)),(.054,.09,.82),iron)
        block('Pierced rail',p+V((x1,-.056,.89)),(.137,.06,.137),gold,r=(0,pi/4,0))
    for s in sides:
        line('Mullion',p+X*s*.65+Z*1.33,p+X*s*.65+Z*4,.038,teal)
    arc('Transom',p+Z*3.13,.62,.045,gold,u=X,v=Z,n=22)
    arc('Transom',p+Z*3.13,.43,.03,teal,u=X,v=Z,n=20)
    for i in range(4):
        a=i*pi/2
        u=X*cos(a)+Z*sin(a)
        v=Z*cos(a)-X*sin(a)
        m=p+Z*3.13
        mesh('Star of open country',[m-u*.07,m+v*.16,m+u*.63,m-v*.16],[(0,3,2,1)],brass)
    if abs(x) > 7:
        block('Bookshelf',p+V((0,.36,2.68)),(3.16,.38,5.4),ebony)
        for k in range(6):
            for i in range(14):
                h=rng.uniform(.39,.65)
                centre=p+V(((i-6.5)*.206,-.24,.51+k*.76+h/2))
                block('Spine',centre,(.19,.56,h),rng.choice(tomes),.02)
                for sign in sides:
                    block('Headband',centre-Y*.285+Z*h*.27*sign,(.14,.024,.034),gold)
            block('Shelf',p+V((0,-.16,.46+k*.76)),(3.2,.94,.1),oak,.018)
    else:
        for i in range(21):
            ball('Dust of the open road',p+V((rng.uniform(-1.6,1.6),.3,rng.uniform(1.4,3.9))),rng.uniform(.008,.023),sun,6)
for x in (-8,-4,0,4,8):
    p=V((x,7.9-.029*x*x,0))
    barrel('Column',p+Z*3,.35,6,teal,n=12)
    for i in range(10):
        a=tau*i/10
        barrel('Reeding',p+V((.34*cos(a),.34*sin(a),3)),.044,6,iron,n=6)
    for k in (.34,.6,1.9,2.02,3.45,5.1):
        barrel('Column collar',p+Z*k,.42,.1,brass,n=12)
        barrel('Polished bead',p+Z*(k+.065),.436,.042,gold,n=12)
    line('Lantern peg',p+3.6*Z,p+3.6*Z-Y,.06,brass)
    lamp(p+V((0,-.86,3.18)),1.13)
# Lamplit iron pilasters form the wings of the stage.
for s in sides:
    for x,y in [(9.39,-.5),(10.35,-3)]:
        p=V((s*x,y,0))
        barrel('Fountain pen',p+Z*4,.29,8,deep,n=10)
        for k in range(10):
            a=k*tau/10
            barrel('Flute',p+V((.295*cos(a),.295*sin(a),4)),.053,8,teal,n=6)
        for z,r,h,m in [(.09,.53,.18,brass),(.29,.47,.26,teal),(.44,.49,.09,gold),(.71,.35,.42,brass),(.96,.4,.06,gold),(2.9,.43,.2,brass),(3.05,.43,.08,gold),(5.6,.47,.17,brass),(5.78,.48,.06,gold),(6.1,.43,.49,oak),(6.4,.5,.08,brass)]:
            barrel('Nib band',p+Z*z,r,h,m,n=12)
        for z in (1.56,2.25,4.49,5.18):
            block('Inlaid diamond',p-Y*.34+Z*z,(.2,.076,.2),gold,.015,(0,pi/4,0))
            block('Enamel',p-Y*.39+Z*z,(.12,.071,.12),jade,.015,(0,pi/4,0))
        q=p+V((-s*.44,-.54,3.91))
        sweep('Swan neck',[p+2.95*Z,q-Z*.8,q-Z*.3],.067,brass)
        lamp(q,1.34)
    for x in (2.92,7.01):
        p=V((x*s,6.65,.2))
        m=berry if x>3 else teal
        block('Guild standard',p+3.47*Z,(.68,.072,3.9),m)
        for k in sides:
            block('Thread of gold',p+V((k*.29,-.045,3.49)),(.028,.02,3.92),gold)
        for z in (2.5,3.77):
            arc('Embroidery',p+Z*z-Y*.045,.214,.021,gold,u=X,v=Z,n=14)
            block('Pennon',p+Z*z-Y*.05,(.19,.028,.19),gold,r=(0,pi/4,0))

# Disputed scroll leaves at three heights. Each pivot is a hinge on a
# gilded suspension rail. Painted contours and roads are modeled in relief.
crown=asset('tribunal-map-crown',(0,4.75,5.88))
for z,r,t,m in ((0,6.82,.117,brass),(.18,6.85,.069,gold),(-.19,6.76,.047,gold)):
    arc('Crown band',(0,0,z),r,t,m,h=1.47,n=96)
for i in range(42):
    a=tau*i/42
    p=V((6.8*cos(a),1.47*sin(a),0))
    barrel('Collar stanchion',p,.038,.48,brass,n=6)
    ball('Wheel stud',p-Z*.17,.079,sun,7)
for i,(x,start,w,h,angle) in enumerate([(-7.31,5.31,1.58,1.23,-.2),(-5.33,5.12,2.21,1.33,.125),
        (-2.72,4.4,1.98,1.84,-.065),(-.59,5.4,2.06,1.12,.14),
        (2.85,4.16,1.84,1.52,-.155),(5.23,5.14,1.93,1.29,.1),(7.93,5.96,1.87,.96,.21)]):
    pivot=crown
    y=-1.28 if i in (2,4) else -.52
    p=V((x,y,start-5.88))
    for s in sides:
        line('Fine suspension',p+s*X*w*.41,p+s*X*w*.41+Z*2,.017,gold,5)
    pivot=joint('W05_leaf_'+str(i),p,crown,angle)
    pivot.rotation_euler.y=(-1)**i*.081
    def surface(a,b):
        return V((a*w,.087*sin(4*b)+.092*cos(5*a),-b*h))
    v=[surface(i/12-.5,j/9) for j in range(10) for i in range(13)]
    mesh('Map leaf',v,[tuple(reversed(f)) for f in panels(13,10,False)],page,smooth=True)
    for k in (0,1):
        sweep('Roller',[surface(i/12-.5,k) for i in range(13)],.083,darkpage)
        for s in sides:
            ball('Knob',surface(s*.5,k),.12,gold,8)
        sweep('Frame rule',[surface(i/12-.5,k*.82+.09)-Y*.016 for i in range(13)],.014,sepia)
        sweep('Frame rule',[surface(.445*(2*k-1),i/10)-Y*.016 for i in range(11)],.014,sepia)
    for j in range(3):
        coords=[surface(.39*cos(a*tau/20+i*.7)*(.7-j*.15),.48+(.26-.058*j)*sin(a*tau/20+i*.7)+.039*sin(6*a*tau/20+i))-Y*.02 for a in range(20)]
        sweep('Coastline',coords,.012,brass,4,True)
    road=[surface(x*.054-.385,.37+.157*sin(x*.47+i)+x*.02)-Y*.034 for x in range(15)]
    sweep('Rival road',road,.021,(teal,red,jade)[i%3])
    for p in road[::7]:
        ball('Settlement',p,.046,ink,7)
    seal('Authority',surface(.297,.774)-Y*.05,.13,red)


# Cast. All ocular details lie in tangent planes tipped towards the lens.
def eyespot(p,r,iris,look=.18,smile=False):
    p=V(p)
    ball('Eye rim',p,(r*1.03,r*.67,r*1.12),ink,14,(asin(S),0,0))
    ball('Eye white',p+F*.14*r,(r*.968,r*.67,r*1.03),white,16,(asin(S),0,0))
    at=p+F*.75*r+X*look*r
    ball('Iris',at,(r*.72,r*.23,r*.79),iris,16,(asin(S),0,0))
    ball('Pupil',at+r*.16*F,(r*.52,r*.18,r*(.54 if smile else .67)),black,14,(asin(S),0,0))
    for k,off in [(.21,(-.21,.18,.28)),(.105,(.25,.19,-.17))]:
        ball('Eye light',at+r*(X*off[0]+F*(off[1]+.14)+U*off[2]),r*k,eye,8)

def scarf(p,r,cloth):
    p=V(p)
    arc('Cravat',p,r,.107,cloth,h=.86*r,n=21)
    ball('Knot',p-Y*r,(.16,.12,.15),cloth)
    seal('School badge',p-Y*(r+.12),.082,gold)
    for s in sides:
        ball('Bow tie',p-Y*r+s*X*.19,(.19,.087,.142),cloth,12,(0,s*.23,0))

def fingers(p,s,m):
    p=V(p)
    ball('Palm',p,(.171,.13,.114),m)
    for i in range(3):
        q=p+V((s*(i-1)*.1,-.139,-.032+.018*(i-1)**2))
        line('Digit',p,q,.05,m)
        ball('Finger pad',q,.076,m,9)

def book(p,w,d,h,m,angle=0):
    p=V(p)
    r=(0,0,angle)
    rot=Euler(r).to_matrix()
    block('Pages',p,(w*.98,d*.968,h*.86),page,.022,r)
    for s in sides:
        block('Cover',p+Z*h*s*.446,(w,d,h*.16),m,.019,r)
    mid=p+rot@(Y*(-d*.485))
    block('Leather spine',mid,(w,.085,h),m,.029,r)
    for f in (-.42,-.37,.37,.42):
        block('Tooling',mid+rot@(X*w*f-Y*.044),(.034,.02,h*.85),gold,.005,r)
    block('Index tab',mid-rot@(Y*.05),(.362,.02,h*.58),darkpage,.012,r)

rib=asset('professor-ribbit',(-5.32,4.02,.41),.11)
for i in range(4):
    book((0,0,.13+.26*i),1.87-i*.08,1.13,.255,tomes[i],(-1)**i*(.07*i))
ball('Scholarly gown',(0,0,1.69),(.796,.556,.797),teal,22)
block('Square throat',(0,-.367,1.81),(1.04,.52,.781),lime,.224)
for i in range(3):
    sweep('Chin pleat',[(u*.38,-.641,1.71+.102*i+.06*u*u) for u in [-1,-.75,-.5,0,.5,.75,1]],.016,darkpage)
for s in sides:
    ball('Hind knee',(s*.703,-.009,1.39),(.391,.39,.445),olive,16)
    fingers((s*.826,-.33,1.162),s,pea)
    sweep('Velvet sleeve',[(s*.52,-.13,1.94),(s*.87,-.29,1.84),(s*.97,-.58,1.72)],
          [.253,.199,.163],jade,11)
    fingers((s*.956,-.66,1.70),s,pea)
scarf((0,0,1.525),.651,red)
ball('Cranium',(0,0,2.38),(1.023,.731,.689),olive,26)
ball('Jaw',(0,-.275,2.193),(.966,.641,.414),lime,24)
ball('Wide smile',(0,-.365,2.356),(.972,.657,.424),pea,26)
for s in sides:
    ball('Brow',(s*.519,-.175,2.763),(.467,.45,.508),olive,20)
    eyespot((s*.5,-.51,2.837),.332,brass,.09)
    p=V((s*.69,-.769,2.36))
    ball('Cheek',p,(.2,.076,.098),honey,12,(.53,0,-s*.36))
    for k in range(3):
        ball('Freckle',p+V((s*(k-1)*.057,-.062,.033*(k%2))),.028,sepia,7)
    ball('Nostril',(s*.139,-.911,2.603),(.055,.04,.07),ebony,10,(.32,0,s*.47))
sweep('Smile',[(.82*t,-.365-.651*sqrt(1-(t*.85)**2),2.28+.16*t*t) for t in [i/12 for i in range(-12,13)]],.031,ink)
p=V((-.5,-.51,2.837))+F*.397
arc('Hinged lens',p,.386,.046,gold,u=X,v=U,n=32)
arc('Lens glint',p,.349,.021,white,.55,1.57,X,U,n=10)
line('Lens arm',p-.386*X,(-.969,-.21,2.705),.041,brass)
ball('Lens screw',p-.386*X,.084,sun)
sweep('Lens chain',[p-.38*X,(-1,-.81,2.62),(-1.11,-.73,2.1),(-1,-.52,1.88)],.021,gold)
barrel('Velvet cap',(0,.15,2.99),.45,.311,edge,n=14)
block('Mortarboard',(0,.11,3.153),(1.239,1.1,.112),edge,.039,(0,-.089,.54))
line('Cap cord',(0,.1,3.23),(.785,.029,3.279),.018,gold)
line('Tassel',(.785,.03,3.27),(.83,-.015,2.95),.035,gold,end=.091)

# Fibber's pivot sits between the shoes. The press and rear springs
# belong to different objects. Each joint has a meaningful motion origin.
runner=asset('fibber',(.33,4.12,.59),.24)
for s in sides:
    pivot=joint('W05_heel_'+('L' if s<0 else 'R'),(s*.574,-.443 if s>0 else -.218,.212),runner)
    sweep('Brass coil',[(.138*cos(tau*i/9),.138*sin(tau*i/9),.0102*i) for i in range(30)],.048,gold)
    barrel('Sole',(0,0,0),.263,.078,brass,n=14)
    ball('Sprint boot',(.099,-.051,.417),(.431,.313,.208),red,16,(0,-.12,.3))
    ball('Toe cap',(.358,-.119,.426),(.214,.279,.145),white,13)
    for x in (-.06,.04,.14):
        line('Lace',(x,-.296,.496),(x+.126,-.113,.60),.016,gold)
    sweep('Runner shin',[(0,.015,.51),(-s*.161,.07,.97),(-s*.32-.19,.23,1.16)],[.146,.227,.234],henna,12)
pivot=runner
ball('Cotton tail',(-.82,.29,1.18),.295,white,14)
ball('Blazer',(-.132,0,1.46),(.585,.498,.725),berry,20,(.1,.36,0))
ball('Racing bib',(-.021,-.269,1.469),(.448,.305,.599),honey,17,(.1,.36,0))
scarf((.062,-.066,1.781),.54,teal)
sweep('Flying scarf',[(-.278,.12,1.79),(-.88,.126,2.05),(-1.38,.19,1.83),(-1.95,.37,1.976)],[.148,.212,.154,.023],red,10)
for s in sides:
    q=V((s*.91-.179,-.646,1.652+s*.133))
    sweep('Fleet arm',[(s*.359,-.108,1.74),(s*.63-.239,-.376,1.391),q],[.184,.136,.119],henna,12)
    fingers(q,s,white)
letter((.038,-.611,1.39),.74)
pivot=joint('W05_runner_head',(.367,-.184,2.313),runner)
for s in sides:
    p=V((-.199,.223+s*.183,.271))
    points=[p,(-.71,.46+s*.23,.56+s*.112),(-1.388,.556+s*.23,.68+s*.26),(-2.071,.582+s*.19,.684+s*.42),(-2.37,.8+s*.15,.72+s*.454)]
    sweep('Hare ear',points,[.131,.211,.252,.177,.032],henna,12)
    sweep('Pink sail',[V(q)+F*d for q,d in zip(points,[.1,.19,.207,.141,.015])],[.051,.103,.153,.102,.012],satin,9)
ball('Ginger hare',(0,0,0),(.796,.616,.747),henna,26)
sweep('Racing stripe',[(0,.113,.691),(0,-.246,.676),(0,-.511,.396),(0,-.597,.154)],[.125,.123,.111,.095],white,11)
for s in sides:
    eyespot((s*.305,-.496,.18),.245,teal,.15)
    ball('Bunny cheek',(s*.24,-.505,-.18),(.355,.227,.273),lime,18)
    for i in range(3):
        line('Whisker',(s*.364,-.715,-.094-i*.042),(s*(.89+.113*(i%2)),-.808,.008-i*.156),.012,ebony,5,.005)
    block('Incisor',(s*.075,-.589,-.39),(.131,.139,.168),white,.033)
    sweep('Smile',[(s*.027,-.723,-.165),(s*.151,-.741,-.26),(s*.299,-.723,-.21)],.024,ink)
    sweep('Brow',[(s*.15,-.362,.546),(s*.351,-.311,.579),(s*.521,-.211,.462)],[.041,.05,.018],ink)
ball('Button nose',(0,-.727,-.061),(.163,.14,.113),ink,16)
ball('Nose shine',(-.044,-.801,.006),.039,satin,8)
pivot=runner

bee=asset('adjacent-annie',(5.76,4.41,2.65),-.113)
for side in sides:
    p=V((side*.341,.134,-.338))
    for i in range(2):
        ray=V((side*(1.022-i*.196),.135,.731-i*.75))
        v=ray.cross(F).normalized()
        mid=p+ray
        wingShape=[mid+ray*cos(tau*j/24)+v*.32*sin(tau*j/24) for j in range(24)]
        mesh('Jewel wing',wingShape,[tuple(range(24))],wing if not i else sky)
        sweep('Wing margin',wingShape,.032,teal,6,True)
        line('Wing spar',p+.17*ray+F*.03,mid+ray*.86+F*.03,.016,jade)
        for t in (.3,.96):
            line('Wing vein',p+t*ray+F*.026,p+(t+.356)*ray+.274*v+F*.026,.012,jade)
ball('Abdomen',(0,.153,-.886),(.54,.49,.74),edge,18)
for z in (-.69,-1,-1.255):
    arc('Pollen band',(0,.153,z),.507 if z> -1.1 else .432,.063,gold,n=18,h=.454 if z> -1.1 else .4)
ball('Thorax',(0,0,-.497),(.549,.495,.45),blue,18)
scarf((0,0,-.42),.505,red)
ball('Bee',(0,0,.249),(.847,.651,.771),azure,24)
ball('Blue chin',(0,-.34,.082),(.67,.445,.46),wing,18)
for s in sides:
    eyespot((s*.366,-.565,.4),.286,blue,-.102)
    for i in range(3):
        line('Lash',(s*.555,-.659,.568+i*.048),(s*(.72-.037*i),-.697,.65+.084*i),.023,edge,5,.005)
    sweep('Antenna',[(s*.33,.031,.835),(s*.421,.028,1.256),(s*.744,.066,1.345)],.044,edge)
    ball('Antenna bead',(s*.778,.056,1.333),.115,gold)
    for j in range(3):
        t=V((s*(.523+j*.162),-.664+j*.299,-.828-.191*j))
        sweep('Arm',[(s*.312,-.138,-.474-j*.168),(s*(.63+j*.091),-.45+j*.206,-.61-j*.175),t],[.105,.089,.061],edge)
        ball('Pollen mitt',t,.098,honey,10)
    ball('Rosy cheek',(s*.409,-.706,.083),(.103,.048,.06),ruby)
sweep('Smile',[(.217*k,-.784,-.045+.096*k*k) for k in [-1,-.6,0,.6,1]],.024,edge)
line('Binding needle',(-.793,-.709,-.856),(1.018,-.709,-.833),.033,sun,8,.014)
arc('Needle eye',(-.818,-.706,-.856),.096,.024,gold,u=X,v=U,n=12,h=.055)
sweep('Thread',[(-.826,-.717,-.862),(-1.18,-.648,-.657),(-1.319,-.705,-.807),(-1.226,-.821,-1.25)],.019,red)

crane=asset('lady-ada',(-7.92,4.47,.426),.48)
for s in sides:
    line('Wader',(s*.186,-.09,.036),(s*.184,.136,1.238),.049,brass)
    for i in range(-1,2):
        line('Toe',(s*.186,-.09,.056),(s*.186+i*.145,-.35,.029),.033,gold)
ball('Bustle',(0,.21,1.351),(.524,.527,.692),henna,17)
for i in range(5):
    ball('Copper primary',(-.339,.24+i*.129,1.382-.115*i),(.272,.427,.313),wood if i%2 else henna,12,(.31,-.2,.25))
for i in range(15):
    a=pi*(i/14)
    q=.875*V((cos(a),.22,sin(a)*1.09))
    p=V((0,.112,1.918))
    sweep('Pleated collar',[p,p+q*.77,p+q],[.051,.136,.079],honey if i%2 else ruby)
    ball('Fan pearl',p+q,.071,sun,7)
sweep('Crane neck',[(0,-.144,1.416),(-.129,-.083,1.973),(-.303,.057,2.442),(-.247,.139,2.739),(.074,-.121,2.953)],[.248,.164,.133,.138,.218],honey,16)
ball('Crane head',(.061,-.163,3),(.433,.441,.405),henna,18)
for s in sides:
    eyespot((.068+s*.219,-.459,3.117),.157,teal,.199)
ball('Plume',(-.049,.17,3.317),(.099,.331,.113),ruby,12,(.693,0,0))
p=V((.069,-.49,2.946))
q=V((.733,-1.19,2.729))
line('Bill',p,q,.154,gold,10,.026)
line('Bill line',p-Z*.047,q-Z*.011,.039,ink,6,.006)
line('Spoon chain',q,q-.58*Z,.018,gold)
line('Spoon stem',q-.55*Z,q-.86*Z,.033,brass)
ball('Weighing spoon',q-Z*.903,(.139,.07,.176),gold)

echo=asset('echo-the-bat',(7.665,3.68,4.383),-.11)
for s in sides:
    p=V((s*.197,.089,0))
    tips=[(0,0),(.25,.251),(.82,.403),(1.089,.331),(1.42,.171),(1.011,.092),(.854,-.176),(.633,-.099),(.451,-.373),(.186,-.23),(.078,-.366)]
    vs=[p+X*x*s+U*z for x,z in tips]
    mesh('Scalloped wing',vs,[tuple(range(len(vs)))],darkpage)
    sweep('Swept wing',vs,.025,grain,6,True)
    for j in (4,6,8,10):
        line('Wing knuckle',vs[1]+F*.031,vs[j]+F*.031,.026,sun,5,.012)
    line('Swept ear',(s*.175,0,.171),(s*.446,.184,.419),.125,honey,8,.02)
ball('Pale bat',(0,.013,.035),(.384,.39,.331),page,16)
for s in sides:
    eyespot((s*.157,-.299,.165),.112,blue,-.1)
ball('Snout',(0,-.333,.03),(.104,.107,.07),sepia)
for s in sides:
    line('Tine',(s*.107,-.226,-.467),(s*.107,-.279,-.204),.036,azure)
line('Heel',(-.107,-.226,-.467),(.107,-.226,-.467),.036,blue)
line('Blue tuning fork',(0,-.226,-.467),(0,-.23,-.671),.046,azure)


shrew=asset('longshot',(-7.899,-1.538,0),.31)
for s in sides:
    p=V((s*.299,0,.223))
    ball('Tall boot',p,(.179,.201,.254),oak)
    ball('Pointed foot',p+V((.083,-.162,-.109)),(.241,.267,.119),ebony)
    barrel('Boot cuff',p+Z*.18,.211,.124,brass)
    line('Tassel cord',p+Z*.218,p+X*s*.244,.018,sun)
    ball('Tassel',p+X*s*.244,(.071,.077,.147),red)
ball('Doublet',(0,0,.754),(.499,.374,.528),blue,16)
arc('Belt',(0,0,.654),.513,.073,ebony,h=.375)
block('Buckle',(0,-.451,.656),(.208,.057,.131),gold,.02)
scarf((0,0,1.021),.419,red)
ball('Hearth shrew',(0,0,1.376),(.512,.462,.469),sepia,18)
for s in sides:
    ball('Ear',(s*.448,.068,1.62),(.224,.126,.268),wood,13)
    ball('Inner ear',(s*.448,-.009,1.62),(.163,.088,.19),satin,13)
    eyespot((s*.233,-.336,1.479),.188,brass,.188)
    line('Fencer arm',(s*.312,-.026,.84),(s*.394,-.631,1.01),.127,blue,12)
    fingers((s*.381,-.676,1.013),s,honey)
    for j in range(3):
        line('Whisker',(s*.131,-.567,1.359-.032*j),(s*.62,-.594,1.41-.088*j),.012,lime,4,.004)
line('Muzzle',(0,-.266,1.389),(.136,-.867,1.37),.26,honey,12,.069)
ball('Snuff',(.136,-.839,1.395),.107,black)
barrel('Cavalier hat',(0,0,1.836),.666,.065,edge,V((.09,0,1)),n=28)
barrel('Felt',(0,.064,1.99),.393,.339,teal,V((.09,0,1)),18,.328)
barrel('Hat band',(0,.04,1.92),.398,.088,gold,V((.09,0,1)),18)
sweep('Feather',[(-.23,.048,2),(-.358,.112,2.33),(-.63,.134,2.47),(-.96,.136,2.21)],[.025,.103,.143,.014],ruby,10)

# Main table: two hinged folios and a square seat for a selected proposal.
desk=asset('rib-lectern',(-5.34,2.925,.42))
for s in sides:
    for j in sides:
        p=V((s*1.047,j*.36,.494))
        barrel('Turned oak leg',p,.151,1,oak)
        for k in sides:
            barrel('Foot',p+k*Z*.36,.182,.105,brass,n=12)
block('Walnut desk',(0,0,.752),(2.62,.911,.614),oak,.066)
for z in (.501,.978):
    block('Drawer line',(0,-.428,z),(2.608,.131,.068),gold,.016)
block('Ledger rest',(0,0,1.118),(2.952,1.252,.174),wood,.056,r=(.17,0,0))
for s in sides:
    pivot=joint('W05_ledger_wing_'+str(s),(.046*s,-.194,1.212),desk)
    pivot.rotation_euler=(.46,s*.029,-s*.113)
    block('Wing',(.68*s,0,0),(1.297,.961,.105),ink,.039)
    block('Wing sheet',(.68*s,0,.076),(1.234,.886,.058),page,.017)
    barrel('Hinge',(0,0,.04),.037,1,gold,Y)
    for j in range(4):
        block('Entry',(.664*s,.237-.142*j,.113),(.796-j*.061,.045,.012),teal)
        block('Seal',(1.159*s,.237-.142*j,.117),(.09,.085,.014),red)
pivot=desk
block('Recess',(0,-.577,.704),(.571,.198,.567),ebony,.029)
for s in sides:
    block('Square seat',(s*.271,-.676,.704),(.073,.138,.626),gold,.011)
    block('Square seat',(0,-.676,.704+s*.271),(.543,.138,.072),gold,.011)
for j in range(5):
    p=V((-.956+.158*j,.412,1.613))
    line('Petition rod',p-.34*Z,p+.258*Z,.02,brass)
    block('Petition flag',p+V((.054,0,.207)),(.137,.064,.119),tomes[j])
# The starting block includes punched openings along the leading edge.
asset('fib-starting-block',(.167,3.984,.415))
block('Ramp',(.109,0,.202),(2.49,1.469,.315),teal,.041,(.103,.079,0))
for i in range(11):
    p=V((-1.039+i*.224,-.752,.239-.017*i))
    barrel('Ferrule',p,.081,.064,gold,Y,9)
    barrel('Punch',p-.041*Y,.051,.037,ebony,Y,9)
for s in sides:
    block('Heel clamp',(s*.951,0,.483),(.179,1.459,.313),brass,.029)
    line('Side rail',(s*1.073,-.686,.631),(s*1.073,.78,.631),.043,gold)
# Twin channels curve around the runner and branch at the cistern.
asset('eel-race-flume',(.153,3.406,.386))
barrel('Fork bowl',(0,0,0),.397,.481,iron,n=18,end=.567)
barrel('Pool',(0,0,.259),.494,.018,water,n=18)
for s in sides:
    p=[V((s*x,-y,z)) for x,y,z in ((.14,.13,.212),(.26,.72,.118),(.611,.939,.104),(1.116,1.051,.068),(1.56,1.485,.054))]
    sweep('Enamel gutter',p,.176,teal,10)
    sweep('Race line',[v+Z*.061 for v in p],.13,water)
    ball('Basin',p[-1],(.322,.252,.161),gold)
    ball('Basin water',p[-1]+Z*.091,(.244,.19,.104),water)
# Pigeonholes below Annie. Door hinges are independent.
rack=asset('annies-rewrite-rack',(5.78,3.128,.431))
for i in range(2):
    block('Frame',(0,.186,.125+i*.924),(2.728,.549,.186),wood,.052)
    block('Trim',(0,-.128,.125+i*.924),(2.64,.098,.076),gold,.024)
for i in range(-2,3):
    pivot=rack
    p=V((i*.522,-.159,.51+.197*(i%2)))
    barrel('Brass cell',p,.391,.47,brass,Y,6)
    barrel('Dark inset',p-Y*.247,.343,.018,ebony,Y,6)
    pivot=joint('W05_flap_'+str(i),p-Y*.359,rack)
    pivot.rotation_euler.y=-i*.118
    letter((0,0,0),.564)
pivot=rack
for i in range(-2,3):
    pivot=joint('W05_post_'+str(i),(i*.382,.103,1.268-.048*i*i),rack)
    pivot.rotation_euler.y=i*.31
    letter((0,0,0),.592)

asset('adas-source-balance',(-7.972,2.411,.106))
barrel('Scale base',(0,0,.1),.449,.19,brass,n=14,end=.352)
barrel('Stem',(0,0,.91),.061,1.53,gold,n=9)
arc('Distance dial',(0,0,1.434),.385,.047,brass,pi,tau,X,Z,n=16)
line('Beam',(-.73,0,1.52),(.73,0,1.52),.041,gold)
line('Pointer',(0,-.046,1.526),(0,-.043,1.039),.051,red,end=.007)
for s in sides:
    p=X*s*.693+Z*1.52
    ball('Fulcrum',p,.081,gold,7)
    for i in range(3):
        a=i*tau/3
        line('Suspension',p,p+.303*(X*cos(a)+Y*sin(a))-Z*.594,.014,brass,5)
    barrel('Scroll pan',p-Z*.642,.121,.142,brass,n=14,end=.311)
    arc('Rolled lip',p-Z*.578,.308,.025,sun,n=15)
    barrel('Scroll',p-Z*.512,.084,.423,page,X,9)
    barrel('Strap',p-Z*.512,.094,.073,red,X,9)

asset('metricks-seam-rule',(-1.438,2.698,.642))
for i in range(3):
    a=(-1)**i*.489
    p=X*i*.503+Y*.15+Z*(i%2)*.09
    block('Jointed rule',p,(.661,.127,.239),gold,.019,(0,a,0))
    for s in sides:
        r=Euler((0,a,0)).to_matrix()
        block('Groove',p+r@V((0,-.071,s*.067)),(.61,.017,.02),oak,r=(0,a,0))
        for k in range(5):
            block('Tick',p+r@V((k*.091-.187,-.076,.035*s)),(.021,.018,.062),ink,r=(0,a,0))
    ball('Hinge',p+r@V((-.263,-.066,0)),.073,brass,7)
block('Protocol stop',(1.303,.15,-.124),(.147,.312,.411),red,.024)
# Telescope and its extended brass foot, braced against Longshot's boot.
asset('longshots-aperture',(-7.91,-1.546,0),.31)
a=V((-.536,-.658,1.077))
b=V((1.291,-.848,.778))
for i,m in enumerate((ebony,brass,oak,gold)):
    pos=a.lerp(b,i/4)
    line('Telescoping draw',pos,pos+(b-a)*.255,.126+i*.026,m,16)
    line('Draw lip',pos,pos+(b-a)*.046,.149+i*.026,gold,16)
line('Refractor lens',b,b+X*.05,.191,lens,16)
line('Brace',(.21,-.619,.969),(.307,-.17,.311),.05,brass)
line('Sight rail',(.322,-.729,1.112),(.829,-.789,1.033),.024,gold)
for p in [(.322,-.729,1.112),(.829,-.789,1.033)]:
    arc('Sight',p,.09,.021,sun,u=Y,v=Z,n=12)

asset('nested-exit-dolls',(7.89,2.11,.058))
for i in range(3):
    p=V((i*.533-.42,-i*.067,0))
    r=.314-i*.05
    barrel('Hollow shell',p+Z*r*1.34,r*.828,2.6*r,wood,n=15,end=r)
    barrel('Dark interior',p+Z*r*2.656,r*.814,.014,ebony,n=15)
    for z,m in [(.22,brass),(.5,gold),(2.58,gold)]:
        arc('Walnut band',p+Z*r*z,r*(.89+z*.045),.021,m,n=15)
    block('Key bit',p+V((0,-r,r*1.22)),(r*(1.08-i*.15),.059,r),tomes[i],.013,(0,i*pi/12,0))
    ball('Removable top',p+V((0,.252,r*3.2)),(r,r,r*1.22),wood)
    for s in sides:
        ball('Doll eye',p+V((s*.094,.253-r,r*3.64)),.038,black,7)
sweep('Inward hook',[(.571,.1,.59),(.731,.15,1.06),(.468,.112,1.164),(.41,-.069,.96)],.041,gold)

# Blank return pad. An engraved die is a tool, never a reply receipt.
asset('return-witness-press',(7.93,-1.744,0))
for z,r,h,m in [(.12,1.113,.231,ebony),(.282,1.093,.089,brass),(.391,.973,.19,teal)]:
    barrel('Witness stand',(0,0,z),r,h,m,n=16)
block('Unmarked pad',(0,-.283,.498),(1.025,.841,.05),white,.021)
for s in sides:
    p=V((s*.715,.044,1.229))
    barrel('Guide',p,.105,1.62,brass)
    for z in (.58,-.676):
        barrel('Collar',p+Z*z,.153,.148,gold)
block('Crosshead',(0,.033,1.964),(1.87,.516,.231),teal,.048)
barrel('Plunger',(0,0,1.646),.167,1.197,oak)
barrel('Die',(0,0,1.1),.414,.158,brass)
barrel('Wax face',(0,-.109,1.353),.339,.156,red,F,20)
p=V((0,-.109,1.353))+F*.086
for path in [[(-.204,.061),(.11,.061),(.184,.023),(.184,-.116),(.117,-.159),(-.048,-.159)],
             [(-.052,.171),(-.221,.061),(-.054,-.065)]]:
    sweep('Return engraving',[p+X*x+U*z for x,z in path],.033,sun)
line('Handle',(-.486,0,2.219),(.614,0,2.219),.067,gold)
ball('Handle grip',(.64,0,2.219),.115,red)

asset('birch-dispatch-saddle',(-5.752,-.41,0))
for x in sides:
    block('Saddle foot',(x*.458,0,.188),(.106,.626,.42),oak,.026)
block('Carrier base',(0,0,.4),(1.34,.77,.197),wood,.044)
for y in sides:
    block('Birch bark',(0,y*.354,.733),(1.299,.1,.536),page,.013)
    for i in range(22):
        block('Bark grain',(rng.uniform(-.55,.55),y*.416,rng.uniform(.507,.947)),(rng.uniform(.03,.143),.02,.021),wood)
for x in sides:
    block('Keeper',(x*.433,-.435,.69),(.128,.075,.721),ink,.021)
    block('Buckle',(x*.433,-.487,.627),(.175,.046,.138),gold,.017)
    sweep('Loop',[(x*.419,-.439,.972),(x*.419,-.27,1.28),(x*.418,0,1.31),(x*.421,.411,.946)],.067,oak)
sweep('Broken strap',[(.643,-.052,.743),(.86,-.37,.419),(.823,-.568,.306)],.059,ink)
letter((-.047,-.018,1.063),.718)

asset('three-packet-catapult',(5.71,-.411,0))
block('Carriage',(0,0,.25),(1.772,.811,.428),wood,.071)
for s in sides:
    barrel('Wheel',(s*.671,-.467,.278),.277,.124,oak,Y,10)
    barrel('Hub',(s*.671,-.526,.278),.09,.121,gold,Y,8)
block('Destination slot',(0,-.447,.256),(.53,.043,.145),ebony,.013)
for i in [-1,0,1]:
    p=V((i*.576,.11,1.36-.232*i*i))
    line('Throwing arm',(i*.167,0,.49),p,.051,brass)
    barrel('Cradle',p,.248,.124,teal,Y,12)
    letter(p-Y*.126,.516)
barrel('Winding crank',(0,-.221,.537),.113,1.58,brass,X)
barrel('Handgrip',(-.852,-.221,.537),.097,.34,red,Y)

asset('connected-quay-stair',(3.708,3.432,0))
for i in range(4):
    block('Riser',(0,.354*i,.177*i+.097),(1.23-.13*i,.389,.194),teal,.019)
    block('Tread',(0,.354*i,.176*i+.192),(1.26-.13*i,.4,.051),gold,.017)
block('Socket',(0,1.274,.819),(.533,.432,.47),brass,.028)
block('Port',(0,1.043,.836),(.313,.031,.24),deep,.012)
asset('withdrawal-sandglass',(-3.282,3.562,.359))
block('Slide',(0,0,.083),(.93,.72,.176),oak,.041)
block('Trapdoor',(0,-.077,.217),(.771,.773,.097),brass,.018)
for s in sides:
    barrel('Cap',(0,0,1+s*.691),.362,.117,gold)
    barrel('Bulb',(0,0,1+s*.321),.256,.58,teal,Z*(-s),14,.059)
    barrel('Sand',(0,0,1+s*.392),.286,.384,honey,Z*(-s),14,.133)
    barrel('Cage bar',(s*.341,0,1),.03,1.301,brass)
line('Sandfall',(0,-.089,1.24),(0,-.089,.699),.016,lemon)
assert set(origins)==set(actors)|set(props)

# A footlight per station, warm halo and directable filigree lamps.
section('12 · Footlights')
pivot=joint('W05_footlights')
for i,x in enumerate((-8.87,-6.86,-3.91,-2.37,2.17,4.474,7.149,8.85)):
    y=3.38 if i not in [0,7] else 1.52
    p=V((x,y,.072))
    barrel('Sconce foot',p+.23*Z,.158,.389,teal)
    barrel('Candle',p+.71*Z,.062,.917,brass)
    lamp(p+Z*1.414,.814)
for x in (-8.2,-3,3,8.2):
    light('Ceiling wash',(x,1.65,4.965),2.7)


# Matched shader material values for native plates and the web bake.
# Studio arrangement adapted from the 2026-12-20 independent W05 study.
scene.render.engine='CYCLES'
scene.cycles.device='CPU'
scene.cycles.samples=32
scene.cycles.max_bounces=4
scene.cycles.use_denoising=True
scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('The high stacks')
scene.world.color=(.38,.41,.48)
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
for pos,aim,power,size,color in [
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
            o.location=scene.objects['W05_'+anchor+'_entry'].location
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
print('Hall',len(scene.objects),len(actors),len(props),flush=True)
bpy.ops.wm.save_as_mainfile(filepath=str(here/'room.blend'),compress=True)

