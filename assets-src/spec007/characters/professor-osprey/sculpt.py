# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Professor Osprey. Banked over a brass star lens on two long bowed wings, one
talon on its rim and a forked chalk in the other. Black mask, cream breast."""
import sys
from math import sqrt
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *
from mathutils import Matrix

slug='professor-osprey'
start(slug,4.0,(0,0,1.22))
root=subject(slug,'Level the wings and lift the chalk',{'W09':['full','true'],'W22':['full','true']},
             'When the room shows the watched pair at Full, come out of the bank and lift the chalk. '
             'A Hello alone leaves him banking. The lens carries no router, area, timer or path.')
cream=col('Cream breast','fbf0d8',glow=.06)
white=col('White crown','fffaf0',glow=.14)
black=col('Raven back','23222d')
umber=col('Umber quill','4a3530')
sheen=col('Quill edge','8b7566')
barc=col('Underwing bar','a98c6c')
speck=col('Breast fleck','8a5f3c')
grey=col('Horn bill','3d4252',.15)
cere=col('Blue cere','86a7b8')
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Citrine iris','f2b21c',.2,.3)
ink=col('Lacquer','14141b',.1)
spark=col('Glint','fffbe9',glow=1.2)
leg=col('Slate scale','a9c0c4')
claw=col('Claw','20202a')
gold=col('Gilt','ffca57',.55,.12)
brass=col('Brass','c97b2e',.5)
glass=col('Star glass','1f6f86',.2,.1)
gleam=col('Lens gleam','a5ecf0',glow=.3)
chalk=col('Chalk','fffdf5',glow=.35)
wood=col('Lens foot','6a3323')
scarf=col('Observatory stole','2f8f7f')

# The star lens sits low in front, tipped up to the balcony rail.
barrel('Lens foot',(0,-.1,.05),.4,.1,wood,Z,24,.35)
arc('Foot band',(0,-.1,.09),.37,.022,gold,n=28)
L=V((0,-.2,.5))
n=(F+Z*.15).normalized()
up=X.cross(n)*-1
if up.z<0: up=-up
for s in sides: cord('Lens yoke',[(s*.12,-.08,.1),(s*.5,-.1,.12),(s*.5,-.17,.42)],(.04,.035,.03),brass,10,7)
barrel('Star glass',L,.4,.06,glass,n,32)
arc('Lens rim',L,.42,.05,gold,u=X,v=up,n=36)
arc('Inner rim',L+n*.035,.34,.012,brass,u=X,v=up,n=32)
star=[]
for i in range(16):
    a=tau*i/16
    rad=(.28,.075,.15,.075)[i%4]
    star.append(L+n*.036+X*(rad*cos(a))+up*(rad*sin(a)))
mesh('Glass star',[L+n*.06]+star,[(0,i+1,(i+1)%16+1) for i in range(16)],gleam)

grip=V((-.2,-.2,.9))
body=joint('body',tuple(grip))
action(body,(5,(0,-3,0)),(13,(0,15,0),(0,0,.06)),(19,(0,12,0),(0,0,.045)))
c=V((0,.02,1.5))
tilt=Matrix.Translation(grip+X*.05)@Matrix.Rotation(radians(-13),4,'Y')@Matrix.Translation(-grip)
at=lambda p: tuple(tilt@V(p))
def bank(part):
    """Lay finished meshes over into the turn, leaving the joints unrotated."""
    for o in [o for o in part.children if o.type=='MESH']:
        o.data.transform(tilt@Matrix.LocRotScale(o.location,o.rotation_euler,None))
        o.location=(0,0,0)
        o.rotation_euler=(0,0,0)

ball('Cream breast',c,(.35,.3,.52),cream,24)
ball('Raven back',c+V((0,.12,.06)),(.36,.27,.5),black,22)
for i in range(7):
    k=i-3
    a=V((.05*k,.2,1.14))
    b=V((.155*k,.3,.68+.022*abs(k)))
    plume('Tail quill',[a,(a+b)/2,b],[.05,.09,.05],.22,umber if i%2 else black,9,6)
    for z in (.45,.75):
        p=a.lerp(b,z)-Y*.03
        plume('Tail bar',[p-X*.06,p-Z*.012,p+X*.06],[.012,.022,.012],.4,barc,5,5)
for row in range(3):
    for k in range(4-row%2):
        x=(k-(3-row%2)/2)*.13
        z=1.66-.13*row
        y=c.y-.3*sqrt(max(0,1-(x/.35)**2-((z-c.z)/.52)**2))
        plume('Breast fleck',[(x,y,z+.05),(x,y-.018,z),(x,y+.004,z-.07)],[.012,.03,.003],.5,speck,6,6)
# One planted leg. Feather trousers stop short of the scaled shank.
def talon(p,down,mat=leg):
    p=V(p)
    for a in (-.75,0,.75):
        e=p+V((.12*sin(a),-.13*cos(a),-.03))
        cord('Scaled toe',[p,(p+e)/2+Z*.035,e],(.04,.036,.028),mat,7,8)
        cord('Hooked claw',[e,e+V((0,-.045,-.01)),e+V((0,-.045,-.085))],(.024,.018,.003),claw,7,7)
    cord('Back claw',[p,p+V((0,.09,.0)),p+V((0,.11,-.08))],(.034,.024,.003),claw,7,7)
cord('Planted trouser',[(-.15,-.02,1.22),(-.18,-.1,1.12),(-.2,-.16,1.02)],(.16,.13,.07),cream,9,12)
line('Planted shank',(-.2,-.15,1.06),(-.2,-.2,.92),.045,leg,9)
talon((-.2,-.2,.93),True)
# A short observatory stole, pinned with a star.
arc('Stole',(0,-.02,1.86),.25,.075,scarf,u=X,v=Y,n=24,h=.22)
for s in (-1,1): plume('Stole end',[(s*.05,-.25,1.84),(s*.09,-.33,1.68),(s*.12,-.31,1.5)],[.05,.075,.06],.22,scarf,8,7)
barrel('Stole pin',(0,-.29,1.83),.06,.03,gold,F,12)

# Forked chalk. Two prongs draw one pair of marks.
reach=joint('chalk_leg',at((.17,-.06,1.2)),body)
action(reach,(5,(0,7,0)),(13,(-6,-20,0),(.16,-.06,.2)),(19,(-5,-16,0),(.15,-.06,.18)))
cord('Reaching trouser',[(.15,-.03,1.24),(.24,-.12,1.12),(.36,-.2,1.05)],(.16,.13,.07),cream,9,12)
line('Reaching shank',(.33,-.18,1.06),(.5,-.28,.98),.045,leg,9)
p=V((.52,-.3,.97))
for z in (-1,0,1):
    e=p+V((.06,-.11,.05*z))
    cord('Scaled toe',[p,p+V((.02,-.09,.07*z)),e],(.04,.036,.026),leg,7,8)
    cord('Hooked claw',[e,e+V((.05,-.01,0)),e+V((.075,.05,-.01))],(.022,.017,.003),claw,6,7)
line('Chalk stem',p+V((.05,-.06,-.2)),p+V((.05,-.06,.13)),.034,chalk,9)
for s in sides: cord('Chalk prong',[p+V((.05,-.06,.11)),p+V((.05+s*.12,-.06,.15)),p+V((.05+s*.1,-.06,.36))],(.034,.032,.022),chalk,9,8)
arc('Chalk band',p+V((.05,-.06,.1)),.042,.014,brass,n=12)
bank(reach)

def wing(s):
    """Long arm up to the wrist, then the dark hand bows down again."""
    a,w,t=V((s*.24,.08,1.8)),V((s*.84,.05,2.1)),V((s*1.38,.0,1.64))
    cord('Wing arm',[a,(a+w)/2+Z*.07,w],(.15,.12,.09),cream,12,12)
    cord('Leading edge',[a+Z*.07,(a+w)/2+Z*.15,w+Z*.05],(.06,.05,.045),black,12,8)
    cord('Wing hand',[w,w+V((s*.4,0,.09)),t+V((-s*.25,0,.18))],(.09,.06,.02),black,12,9)
    for i in range(7):
        k=i/6
        o=a.lerp(w,.12+.85*k)+V((0,.03,.02))
        e=o+V((s*(.03+.13*k),.03,-.62+.1*abs(k-.45)))
        plume('Secondary',[o,(o+e)/2+V((s*.02,-.02,0)),e],[.07,.095,.05],.2,cream if i%2 else white,9,6)
        for z in (.5,.72):
            p=o.lerp(e,z)-Y*.035
            plume('Underwing bar',[p-X*.075,p-Z*.012,p+X*.075],[.01,.021,.01],.4,barc,5,5)
        plume('Dark trailing tip',[o.lerp(e,.8)-Y*.006,o.lerp(e,.93)-Y*.008,e-Z*.03],[.06,.062,.012],.24,umber,5,6)
    for i in range(6):
        k=i/5
        o=w+V((s*.33*k,.01-.012*i,.055*sin(k*pi)-.02))
        ang=-1.33+1.03*k
        n=.49+.17*sin(k*pi*.75)
        e=o+V((s*cos(ang),0,sin(ang)))*n
        plume('Finger quill',[o,(o+e)/2+V((s*.05,-.01,.05)),e],[.055,.085,.012],.24,black if i%2 else umber,10,7)
        cord('Quill edge',[o-Y*.022,(o+e)/2+V((s*.05,-.035,.05)),e-Y*.006],(.008,.008,.002),sheen,8,5)
        p=o.lerp(e,.42)+V((s*.02,-.035,.02))
        q=V((-(e-o).z,0,(e-o).x)).normalized()*.06
        plume('Pale quill bar',[p-q,p,p+q],[.008,.02,.008],.4,cream,5,5)
    for i in range(6):
        o=a.lerp(w,.08+.17*i)+V((0,-.05,-.02))
        plume('Lining covert',[o+Z*.06,o+V((s*.03,-.035,-.06)),o+V((s*.05,-.0,-.2))],[.04,.075,.005],.35,white if i%2 else cream,7,6)
    ball('Wrist patch',w+V((-s*.0,-.085,-.06)),(.13,.05,.1),black,12)
for s,key in ((-1,'wing_west'),(1,'wing_east')):
    part=joint(key,at((s*.24,.08,1.8)),body)
    action(part,(5,(0,5*s,0)),(13,(0,-11*s,0)),(19,(0,-7*s,0)))
    wing(s)
    bank(part)

# The head stays level with the horizon while the body turns under it.
base=at((0,-.1,1.93))
head=joint('head',base,body)
action(head,(5,(3,-2,0)),(13,(5,-17,0)),(19,(4,-13,0)))
q=V(base)+V((0,-.08,.17))
ball('White crown',q,(.29,.27,.26),white,24)
ball('Cream cheek',q+V((0,-.06,-.1)),(.25,.22,.16),cream,18)
for s in sides:
    p=q+V((s*.122,-.2,.045))
    ball('Black mask',p+Y*.045,(.135,.075,.115),black,16)
    cord('Mask stripe',[p+V((s*.05,.03,.0)),p+V((s*.2,.14,-.03)),p+V((s*.2,.27,-.2))],(.09,.08,.03),black,11,9)
    eye(p,.1,pearl,iris,ink,spark,-s*.05,18)
    plume('Stern brow',[p+V((-s*.095,-.09,.118)),p+V((0,-.11,.16)),p+V((s*.15,-.03,.105))],[.012,.03,.004],.7,black,9,7)
cord('Short hooked bill',[q+V((0,-.23,-.02)),q+V((0,-.4,.0)),q+V((0,-.42,-.09)),q+V((0,-.36,-.2))],(.085,.085,.055,.006),grey,13,11)
ball('Blue cere',q+V((0,-.265,.0)),(.078,.05,.05),cere,12)
cord('Lower bill',[q+V((0,-.22,-.09)),q+V((0,-.3,-.115)),q+V((0,-.325,-.125))],(.055,.045,.012),grey,8,8)
cord('Dry smile',[q+V((-.13,-.2,-.075)),q+V((0,-.31,-.13)),q+V((.13,-.2,-.075))],(.004,.01,.004),ink,10,5)
for s in sides: ball('Nostril',q+V((s*.04,-.305,.02)),(.012,.009,.01),ink,7)
for i in range(5):
    a=(i-2)*.36
    e=q+V((.2*sin(a),.18,.21+.08*cos(a)))
    plume('Loose crest',[q+V((.09*sin(a),.08,.2)),q+V((.15*sin(a),.12,.27)),e],[.04,.045,.004],.5,white if i%2 else black,8,7)
for o in head.children:
    if o.type=='MESH':
        for v in o.data.vertices: v.co*=1.24
        o.location=V(base)+(o.location-V(base))*1.24
bank(body)
save()
