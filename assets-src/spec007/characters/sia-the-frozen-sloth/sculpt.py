# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""SIA the Frozen Sloth. An ice-blue triangle curled under a broken bough,
chin on tucked knees and icicle claws pointing down. No coat, no waistcoat
and no open arms, so nobody takes SIA for Slaac of the Lantern District."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='sia-the-frozen-sloth'
start(slug,2.7,(0,0,1.08))
root=subject(slug,'Thaw for one reply',{'W11':['answered','true']},
             'When a route reply arrives at the Query desk, open both eyes, lift the chin and hold a blank slip up to '
             'the empty hook. Silence and bare acknowledgements leave SIA curled. The slip carries no distance or sender.')
ice=col('Ice coat','8fd3e6')
pale=col('Pale coat','bfeaf0')
deep=col('Blue shade','4a9fc4')
snow=col('Snow','f4fcff',glow=.12)
# The arm lifts away from this knee, so its baked shade must not linger.
knee=col('Knee coat','6fb2bf',glow=.36)
face=col('Face fur','eefaf8',glow=.06)
mask=col('Mask','2c5c8c')
night=col('Night fold','1d3a5f')
claw=col('Icicle','d8f6ff',.15,.2)
nose=col('Nose','223a55')
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Glacier iris','2f8fb8',.2,.16)
ink=col('Lacquer','14202f',.1)
spark=col('Glint','fffbe9',glow=1.2)
bark=col('Frozen bark','6b4a3c')
grain=col('Bark edge','94694b')
wood=col('Broken heartwood','e0b27a')
brass=col('Brass','d08a35',.5)
gold=col('Gilt','ffca57',.55,.12)
paper=col('Reply slip','fff1cb',glow=.34)
crease=col('Slip fold','d9a860')

# One old bough arches over from its root and snaps off at the open side.
arch=[(-.94,.3,.006),(-.94,.3,.6),(-1.14,.27,2.02),(-.3,.2,2.36),(.35,.1,1.98),(.86,.02,1.96)]
cord('Broken bough',arch,(.17,.12,.12,.12,.1,.085),bark,26,11)
for x,y in [(-1.0,.12),(-.75,.16),(-.72,.42)]: cord('Root',[(-.93,.3,.24),(x*.5-.465,y*.5+.15,.1),(x,y,.042)],(.09,.07,.03),bark,8,8)
spine=list(curve(arch,26))
for a,b,c in [(spine[7],spine[7]+V((.12,-.12,.08)),spine[7]+V((.28,-.18,.06))),(spine[11],spine[11]+V((-.12,-.08,.1)),spine[11]+V((-.2,-.12,.24)))]:
    cord('Twig',[a,b,c],(.045,.03,.008),bark,8,7)
    for j in (-1,1): plume('Frozen leaf',[c,V(c)+V((.05*j,-.03,-.03)),V(c)+V((.09*j,-.03,-.13))],[.01,.045,.004],.3,deep,7,6)
for i,(dx,dz) in enumerate([(.13,.04),(.09,-.05),(.16,-.01),(.07,.07)]):
    line('Splinter',(.84,.02,1.96),(.84+dx,.01-.03*(i%2),1.96+dz),.036,wood,6,.004)
for i in range(4,24,3): cord('Bark ridge',[spine[i]+V((0,-.1,.02)),spine[i+1]+V((0,-.115,.0)),spine[i+2]+V((0,-.1,-.02))],(.006,.016,.006),grain,7,5)
for i,r in [(11,.13),(13,.19),(15,.21),(18,.21),(21,.2),(23,.13)]:
    ball('Snow cap',spine[i]+Z*.065,(r,.13,.065),snow,12)
for i,h in [(12,.2),(14,.32),(16,.17),(19,.24),(20,.14),(22,.22)]:
    line('Bough icicle',spine[i]-Z*.07-Y*.03,spine[i]-Z*(.07+h)-Y*.04,.034,claw,8,.003)
# The reply hook waits, empty and frosted.
line('Hook cord',(.7,-.1,1.98),(.7,-.14,1.9),.014,brass,6)
arc('Bough ring',(.7,.02,2.0),.115,.017,brass,u=Y,v=Z,n=16)
cord('Reply hook',[(.7,-.14,1.92),(.7,-.15,1.74),(.7,-.3,1.7),(.7,-.27,1.84)],(.022,.024,.022,.008),gold,14,8)
ball('Hook frost',(.7,-.14,1.92),(.05,.045,.03),snow,9)

# Compact triangle: a wide seat, narrow shoulders, everything folded in.
loft('Curled body',[(0,0,.0,.78,.5),(.1,0,.0,.88,.52),(.32,0,.02,.86,.5),(.62,0,.05,.62,.45),(.95,0,.09,.4,.35),
     (1.22,0,.11,.33,.29),(1.4,0,.12,.17,.16)],ice,26)
for row in range(4):
    n=9-row
    for i in range(n):
        t=(i+.5*(row%2))/(n-1+.5*(row%2))
        a=pi*(1.0+t)
        r=(.86-.12*row,.55-.05*row)
        z=.62+.2*row-.02*(i%2)
        p=V((r[0]*.86*cos(a),.05+r[1]*.86*sin(a),z))
        q=V((r[0]*1.06*cos(a),.03+r[1]*1.08*sin(a),z-.2))
        w=V((r[0]*1.07*cos(a),.03+r[1]*1.1*sin(a),z-.44))
        if abs(p.x)>.3 or row>2: plume('Coat lock',[p,q,w],[.05,.1,.004],.42,[pale,ice,deep][(i+row)%3],8,7)
for s in sides:
    # Knees tucked high beneath the chin.
    ball('Tucked knee',(s*.33,-.36,.46),(.27,.25,.34),knee,18,(.25,0,s*.12))
    ball('Heel',(s*.34,-.48,.13),(.2,.2,.13),ice,14)
    for j in (-1,0,1):
        x=s*.34+j*.11
        cord('Toe icicle',[(x,-.6,.13),(x,-.69,.12),(x+j*.012,-.7,.02)],(.036,.032,.004),claw,7,7)

# The far arm stays wrapped over its knee all through the gesture.
def arm(s):
    ball('Elbow',(s*.76,-.22,.62),(.19,.2,.21),ice,14)
    cord('Forearm',[(s*.78,-.22,.63),(s*.62,-.58,.7),(s*.3,-.68,.66)],(.17,.16,.115),ice,11,12)
    for i in range(4):
        t=.12+.23*i
        p=V((s*(.8-.42*t),-.36-.36*t,.62))
        plume('Arm fringe',[p,p+V((s*.03,-.05,-.13)),p+V((s*.05,-.02,-.29+.03*i))],[.04,.075,.004],.45,deep if i%2 else pale,7,7)
    ball('Hand',(s*.28,-.69,.65),(.13,.1,.11),pale,13)
    for j in (-1,0,1):
        x=s*.26+j*.092
        cord('Icicle claw',[(x,-.72,.66),(x,-.8,.6),(x+j*.01,-.77,.24)],(.042,.047,.004),claw,10,8)
cord('Upper arm',[(-.3,-.02,1.14),(-.5,-.1,.92),(-.77,-.2,.64)],(.15,.18,.17),ice,11,12)
cord('Upper arm',[(.3,-.02,1.14),(.5,-.1,.92),(.77,-.2,.64)],(.15,.18,.17),ice,11,12)
arm(-1)
reach=joint('arm',(.76,-.2,.63))
action(reach,(4,(0,-4,0),(0,0,-.01)),(13,(0,98,0),(-.02,-.02,.17)),(16,(0,87,0),(-.02,-.02,.15)),(19,(0,90,0),(-.02,-.02,.155)))
arm(1)
# Folded inside the curl until the arm turns. Built lying on its side.
c=V((.06,-.2,.585))
block('Blank reply slip',c,(.52,.02,.36),paper,.006)
for s in sides: block('Slip fold',c+V((s*.085,-.0125,0)),(.012,.006,.34),crease)

head=joint('head',(0,-.02,1.02))
action(head,(5,(4,0,0),(0,0,-.015)),(13,(-9,-6,0),(-.02,-.01,.15)),(19,(-7,-5,0),(-.02,-.01,.13)))
q=V((0,-.3,1.16))
ball('Round head',q,(.46,.35,.38),ice,24)
loft('Swept frost cap',[(1.36,0,-.24,.4,.31),(1.46,.01,-.21,.31,.26),(1.54,.05,-.18,.2,.18),(1.6,.12,-.15,.1,.1),(1.61,.2,-.14,.02,.02)],snow,18)
for i in range(9):
    a=pi*(1.02+.96*i/8)
    p=V((.4*cos(a),-.24+.31*sin(a),1.4))
    plume('Frost fringe',[p,p+V((.04*cos(a),.05*sin(a),-.05)),p+V((.03*cos(a),.05*sin(a),-.15-.05*(i%2)))],[.05,.06,.004],.5,snow,7,7)
ball('Face',q+V((0,-.13,-.03)),(.365,.245,.29),face,22)
for s in sides:
    p=q+V((s*.165,-.315,.03))
    # The mask slants down and out, a sloth's own tired frown.
    plume('Mask stripe',[p+V((-s*.07,.03,.06)),p+V((s*.05,.0,.02)),p+V((s*.2,.09,-.13))],[.06,.125,.02],.42,mask,11,10)
    eye(p+V((0,-.02,.005)),.1,pearl,iris,ink,spark,-s*.08,16)
    ball('Cold cheek',q+V((s*.24,-.27,-.13)),(.06,.04,.04),deep,10)
    ball('Tiny ear',q+V((s*.42,.02,.05)),(.07,.06,.09),deep,10)
ball('Broad nose',q+V((0,-.39,-.05)),(.085,.05,.055),nose,12)
ball('Nose light',q+V((-.022,-.43,-.03)),(.02,.01,.013),spark,6)
cord('Patient smile',[q+V((-.12,-.35,-.13)),q+V((-.05,-.4,-.185)),q+V((.05,-.4,-.185)),q+V((.12,-.35,-.13))],(.007,.013,.013,.007),ink,11,6)
for j in (-1,0,1): line('Chin icicle',q+V((j*.075,-.29,-.25)),q+V((j*.08,-.3,-.35-.04*(j==0))),.026,claw,7,.003)

def lid(e,r):
    """A hollow frosted cap about the eye, closed in the rest pose."""
    n,rows=14,[]
    for i in range(8):
        a=radians(-52)+(pi*.98)*i/7
        for k in range(n+1):
            b=pi*(k/n-.5)
            v=V((sin(b)*1.2,-cos(b)*cos(a)*1.1,cos(b)*sin(a)*1.26))*r
            rows.append(e+X*v.x-F*v.y+U*v.z)
    faces=[tuple(reversed(f)) for f in m.panels(n+1,8,False)]
    a,b,c=(rows[i] for i in faces[len(faces)//2][:3])
    if (b-a).cross(c-a).dot(a-e)<0: faces=[tuple(reversed(f)) for f in faces]
    mesh('Frosted lid',rows,faces,mask,smooth=True)
    sweep('Lash line',rows[:n+1],.014,snow,6)
for s,key in ((-1,'lid_l'),(1,'lid_r')):
    e=q+V((s*.165,-.335,.035))
    j=joint(key,e,head)
    action(j,(6,(5,0,0)),(12,(-92,0,0)),(15,(-72,0,0)),(19,(-80,0,0)))
    lid(e,.1)
save()
