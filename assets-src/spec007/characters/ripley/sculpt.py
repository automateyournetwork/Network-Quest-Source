# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Ripley. A squat reed-green marsh frog caught in a sideways spring, one long
leg pushing off, on enormous flat toes. A cap of reeds fans out behind him.
His amber eyes, coral toe pads and barred brow run in the family."""
import sys
from math import sqrt
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *
from mathutils import Matrix

slug='ripley'
start(slug,3.75,(0,0,1.3))
root=subject(slug,'Let the paper skiff founder',{'W07':['sunk','true']},
             'When the room shows the sixteenth pad under water, flinch and let the paper skiff tip out of his palm. '
             'He passed on the distance he was told. The pose names no update and no remedy.')
reed=col('Reed green','74a83a')
moss=col('Moss back','4d7f34')
bar=col('Marsh bar','2f5230')
pale=col('Straw belly','f1e3a0',glow=.06)
coral=col('Coral pad','ef7446',glow=.06)
web=col('Toe web','c9a43c')
blush=col('Cheek','e98a55')
lip=col('Mouth','3a2a22')
hood=col('Eye hood','8cbf49')
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Amber iris','c9781a',.2,.16)
ink=col('Lacquer','15151b',.1)
spark=col('Glint','fffbe9',glow=1.2)
leaf=col('Cap reed','b9cf5c')
blade=col('Dark cap reed','3f7a4a')
cane=col('Cane','d9b25d')
tail=col('Cattail','7b3d20')
rope=col('Tow rope','dcbc82')
cork=col('Cork float','c57f45')
red=col('Float band','c23c34')
paper=col('Skiff paper','fff3d6',glow=.2)
crease=col('Paper crease','c9ad7c')

def front(c,r,x,z,out=0):
    """The point on an upright ellipsoid nearest the audience at x, z."""
    k=max(0,1-((x-c[0])/r[0])**2-((z-c[2])/r[2])**2)
    return V((x,c[1]-r[1]*sqrt(k)-out,z))

def bands(points,widths,where,material,t=.03):
    """Bars that wrap a limb. Follow the same curve and taper as its cord."""
    path=list(curve(points,41))
    wide=[p.x for p in curve([(w,0,0) for w in widths],41)]
    for k in where:
        i=round(k*40)
        d=(path[i+1]-path[i-1]).normalized()
        u=d.cross(Y).normalized()
        arc('Limb bar',path[i],wide[i]-.004,t,material,u=u,v=d.cross(u),n=18)

def foot(a,toes):
    """Enormous flat foot. Web between the toes, a coral pad at each end."""
    a=V(a)
    tips=[V((x,y,.05)) for x,y in toes]
    flat=V((a.x,a.y,.055))
    rim=[]
    for i,t in enumerate(tips):
        rim.append(flat.lerp(t,.9))
        if i+1<len(tips): rim.append(flat.lerp((t+tips[i+1])/2,.62))
    n=len(rim)
    high=[p+Z*.012 for p in rim]
    mesh('Toe web',[flat+Z*.05]+high+[flat-Z*.03]+[p-Z*.02 for p in rim],
         [(0,i+1,i+2) for i in range(n-1)]+[(n+1,n+3+i,n+2+i) for i in range(n-1)]+
         [(i+1,n+2+i,n+3+i,i+2) for i in range(n-1)],web)
    ball('Heel',a,(.17,.18,.13),reed,14)
    for t in tips:
        cord('Long toe',[a,flat.lerp(t,.5)+Z*.075,t+Z*.02],(.085,.062,.05),reed,9,8)
        ball('Coral pad',t+Z*.005,(.155,.165,.05),coral,14)

# He pushes off with the long leg. The other is still gathered under him.
def leg(hip,knee,ankle,thigh,toes):
    hip,knee,ankle=map(V,(hip,knee,ankle))
    way,wide=[hip,(hip+knee)/2+Z*.12,knee],(thigh,thigh*1.08,thigh*.62)
    cord('Thigh',way,wide,reed,12,14)
    bands(way,wide,(.5,.72,.9),bar,.03)
    ball('Knee',knee,thigh*.68,reed,14)
    cord('Shin',[knee,(knee+ankle)/2,ankle],(thigh*.66,thigh*.5,.11),reed,10,12)
    foot(ankle,toes)
leg((-.5,.08,.84),(-1.08,.0,.7),(-1.24,-.16,.17),.3,[(-1.5,-.42),(-1.36,-.72),(-1.02,-.82),(-.7,-.66)])
leg((.66,.08,.84),(1.24,.0,1.08),(.98,-.2,.17),.35,[(.52,-.72),(.86,-.9),(1.22,-.8),(1.5,-.5)])

hinge=V((.05,.05,.7))
spring=Matrix.Translation(hinge+V((.07,0,.05)))@Matrix.Rotation(radians(-9),4,'Y')@Matrix.Translation(-hinge)
def lean(part):
    """Lay finished meshes into the spring, leaving the joints unrotated."""
    for o in [o for o in part.children if o.type=='MESH']:
        o.data.transform(spring@Matrix.LocRotScale(o.location,o.rotation_euler,None))
        o.location=o.rotation_euler=(0,0,0)
at=lambda *p: tuple(spring@V(p))
body=joint('body',tuple(hinge))
action(body,(4,(-3,-2,0),(0,0,.035)),(10,(6,7,0),(0,0,-.17)),(15,(3,4,0),(0,0,-.11)),(19,(4,5,0),(0,0,-.125)))
c,r=(.07,.02,1.03),(.84,.6,.6)
ball('Squat body',c,r,reed,26,(0,-.13,0))
b,q=(.06,-.13,.98),(.68,.5,.52)
ball('Straw belly',b,q,pale,24,(0,-.13,0))
for i in range(3):
    z=.76+.17*i
    cord('Belly fold',[front(b,q,x,z-.05*(1-abs(x/.4)),.004) for x in (-.36,-.12,.2,.46)],(.004,.013,.013,.004),crease,11,5)
# Tow rope over one shoulder, hung with floats.
pts=[front(c,r,-.62,1.36,.03),front(b,q,-.25,1.2,.12),front(b,q,.25,.9,.12),front(c,r,.62,.72,.05)]
cord('Tow rope',pts,(.04,.04,.04,.04),rope,16,7)
way=list(curve(pts,9))
for i in (2,4,6):
    d=(way[i+1]-way[i-1]).normalized()
    barrel('Cork float',way[i]-Y*.05,.1,.17,cork,d,12)
    barrel('Float band',way[i]-Y*.05,.104,.045,red,d,12)

# The far hand steadies a knee. Its sleeve is only wet skin and one bar.
def hand(p,d,pads=True):
    p=V(p)
    ball('Palm',p,(.13,.11,.1),reed,12)
    for j in (-1,0,1):
        t=p+V(d)*.24+V((.12*j,-.02*abs(j),.02*abs(j)))
        cord('Finger',[p,(p+t)/2+Z*.03,t],(.055,.045,.036),reed,7,7)
        ball('Coral fingertip',t,.066,coral,10)
way,wide=[(.72,-.22,1.3),(1.12,-.38,1.2),(1.16,-.5,.98),(.98,-.62,.98)],(.17,.14,.12,.1)
cord('Near arm',way,wide,reed,12,12)
bands(way,wide,(.45,.65),bar,.024)
hand((.95,-.62,.95),(-.35,-.55,-.35))

# A broad flat head with the mouth running nearly from side to side.
h,s=(.1,-.12,1.66),(1.0,.66,.47)
ball('Broad head',h,s,reed,30,(0,-.07,0))
j,t=(.1,-.19,1.5),(.93,.62,.36)
ball('Straw jaw',j,t,pale,28,(0,-.07,0))
seam=[(-.72,1.63),(-.5,1.515),(-.15,1.45),(.25,1.46),(.62,1.55),(.88,1.71)]
path=[]
for q in range(21):
    x=-.72+1.6*q/20
    k=max(i for i in range(5) if x>=seam[i][0]-1e-9)
    (x0,z0),(x1,z1)=seam[k],seam[k+1]
    f=(x-x0)/(x1-x0)
    m0,m1=[(seam[min(i+1,5)][1]-seam[max(i-1,0)][1])/(seam[min(i+1,5)][0]-seam[max(i-1,0)][0]) for i in (k,k+1)]
    z=(1+2*f)*(1-f)**2*z0+f*(1-f)**2*(x1-x0)*m0+f*f*(3-2*f)*z1+f*f*(f-1)*(x1-x0)*m1
    path.append(V((x,min(front(h,s,x,z).y,front(j,t,x,z).y)-.012,z)))
sweep('Wide mouth',path,[.012+.017*sin(pi*i/20) for i in range(21)],lip,7)
for x,z in ((-.74,1.655),(.9,1.735)):
    ball('Mouth corner',front(h,s,x,z,.0),(.075,.04,.06),blush,10)
for k in (-1,1): ball('Nostril',front(h,s,.1+.1*k,1.83,.0),(.026,.014,.018),lip,8)
for x,z,w in ((-.62,1.83,.1),(-.76,1.76,.07),(.82,1.86,.1),(.95,1.78,.06),(-.12,1.99,.08),(.3,2.0,.09),(.09,1.95,.06)):
    p=front(h,s,x,z,-.012)
    ball('Brow bar',p,(w,.034,w*.62),bar,10,(0,.3 if x<0 else -.3,0))
for k in sides:
    p=V((.1+.5*k,-.25,2.07+.035*k))
    ball('Eye hood',p+V((0,.09,.0)),(.335,.29,.325),hood,20)
    eye(p-Y*.05,.268,pearl,iris,ink,spark,.1,20)
    cord('Wet lid',[p+V((-.29,-.06,.14)),p+V((0,-.13,.52)),p+V((.29,-.06,.14))],(.016,.034,.016),moss,11,8)

# Reeds and cattails stand up behind the eyes, plaited into a cane band.
cap=joint('cap',at(.1,.2,1.98),body)
action(cap,(4,(4,-3,0)),(10,(-15,6,0)),(15,(-7,-2,0)),(19,(-10,3,0)))
arc('Cane band',(.1,.03,2.05),.36,.05,cane,u=X,v=(Y+Z*.25).normalized(),n=26,h=.27)
arc('Cane plait',(.1,.03,2.11),.34,.036,blade,u=X,v=(Y+Z*.25).normalized(),n=26,h=.25)
for i in range(11):
    a=(i-5)*.235
    n=.62+.1*(i%2)-.035*abs(i-5)*.5
    o=V((.1+.19*sin(a),.16+.02*(i%3),2.06))
    e=o+V((sin(a)*n*1.18,.08,cos(a)*n))
    plume('Fan reed',[o,(o+e)/2+V((-.05*cos(a),0,.05*sin(a))),e],[.05,.1,.004],.22,leaf if i%2 else blade,10,6)
for i,a in enumerate((-.72,-.1,.62)):
    o=V((.1+.1*sin(a),.1,2.1))
    e=o+V((sin(a)*.72,.0,cos(a)*(.53+.05*(i==1))))
    line('Cattail cane',o,e,.018,cane,6)
    d=(e-o).normalized()
    cord('Cattail',[e-d*.13,e,e+d*.1],(.052,.064,.045),tail,7,9)
    line('Cattail tip',e+d*.09,e+d*.15,.012,cane,5,.004)

# The near palm offers a folded paper skiff for one more crossing.
lean(cap)
arm=joint('skiff_arm',at(-.62,-.2,1.32),body)
action(arm,(4,(0,5,0)),(10,(0,-17,0),(0,-.03,0)),(15,(0,-10,0),(0,-.02,0)),(19,(0,-12,0),(0,-.02,0)))
way,wide=[(-.6,-.2,1.32),(-.98,-.36,1.14),(-1.17,-.5,1.14),(-1.18,-.58,1.4)],(.17,.14,.12,.09)
cord('Skiff arm',way,wide,reed,12,12)
bands(way,wide,(.4,.62),bar,.024)
ball('Palm',(-1.19,-.58,1.43),(.16,.14,.08),reed,12)
for k in range(4):
    a=pi+.35+k*.8
    p=V((-1.19,-.58,1.44))
    e=p+V((.24*cos(a),.2*sin(a),.045))
    cord('Finger',[p,(p+e)/2,e],(.055,.045,.036),reed,6,7)
    ball('Coral fingertip',e,.06,coral,10)
lean(arm)
boat=joint('skiff',at(-1.19,-.6,1.52),arm)
action(boat,(4,(0,-6,0)),(10,(16,-46,0),(-.03,-.06,-.02)),(15,(12,-72,0),(-.02,-.08,-.05)),(19,(12,-66,0),(-.02,-.08,-.045)))
o=V((-1.19,-.6,1.51))
w,d,e=.35,.14,.22
low=[o+V((-.2,0,0)),o+V((0,-.06,0)),o+V((.2,0,0)),o+V((0,.06,0))]
top=[o+V((-w,0,e+.04)),o+V((0,-d,e*.72)),o+V((w,0,e+.04)),o+V((0,d,e*.72))]
mesh('Folded hull',low+top,[(3,2,1,0)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)],paper)
mesh('Folded sail',[o+V((-.19,0,.1)),o+V((.19,0,.1)),o+V((0,0,.5)),o+V((0,-.045,.16)),o+V((0,.045,.16))],
     [(0,3,2),(3,1,2),(1,4,2),(4,0,2),(0,1,3),(1,0,4)],paper)
for a,b in ((top[0],top[1]),(top[1],top[2]),(low[1],top[1]),(o+V((0,-.046,.16)),o+V((0,0,.5)))):
    line('Paper crease',a,b,.011,crease,5)
lean(boat)
lean(body)
save()
