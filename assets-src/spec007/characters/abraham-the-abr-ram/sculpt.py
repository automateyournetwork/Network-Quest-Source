# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Abraham the ABR ram. Basalt face, storm-grey fleece and two full spiral horns.
He stoops under a small stone bridge that he wears as a yoke."""
import sys
from math import sqrt
from pathlib import Path
from random import Random
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *
from mathutils import Matrix

slug='abraham-the-abr-ram'
start(slug,3.2,(0,0,1.34))
root=subject(slug,'Shoulder one summary',{'W10':['range','true']},
             'When the room shows that a range has been sent, straighten up, level the bridge and lift one blank roll over it. '
             'The roll carries no prefix or cost. It says a summary was tried, never that it was right.')
wool=col('Storm fleece','aeb7c4')
light=col('Fleece crest','dfe5ea',glow=.05)
shade=col('Fleece shadow','6f7b8d')
basalt=col('Basalt face','333a49')
stone=col('Basalt light','56617a')
hoof=col('Hoof','1f222d')
horn=col('Honey horn','e0a24a')
ridge=col('Horn groove','8b4f26')
pearl=col('Porcelain','fff8ea',glow=.2)
iris=col('Amber iris','d8801c',.2,.2)
ink=col('Lacquer','12131c',.1)
spark=col('Glint','fffbe9',glow=1.2)
nose=col('Nose','c98b86')
block_=col('Bridge stone','94806c')
joint_=col('Bridge joint','5f4e40')
key_=col('Keystone','c7a878')
plank=col('Bridge deck','8a4b2c')
strap=col('Yoke strap','7a2b35')
pad=col('Yoke pad','4d5a70')
gold=col('Gilt','ffca57',.55,.12)
brass=col('Brass','c97b2e',.5)
paper=col('Blank roll','fff3cf',glow=.3)
ribbon=col('Roll ribbon','d23b3b',glow=.08)
rng=Random(27)

for x in sides:
    for y,b in ((-.44,0),(.24,1)):
        p=V((x*(.42+.05*b),y,0))
        loft('Shank',[(.1,p.x,p.y,.105,.105),(.3,p.x,p.y,.095,.095),(.6,p.x,p.y+.03,.16,.16)],basalt,12)
        for j in sides: ball('Split hoof',p+V((j*.055,-.05,.075)),(.07,.13,.075),hoof,10)
        for j in range(5):
            a=tau*j/5
            ball('Leg wool',p+V((.13*cos(a),.03+.12*sin(a),.52)),(.09,.09,.085),wool if j%2 else shade,8)
c=V((0,.02,1.02))
rad=V((.84,.5,.56))
ball('Fleece core',c,rad,shade,22)
# Curls thrown over the whole body in spiral order.
n=92
for i in range(n):
    z=1-2*(i+.5)/n
    a=i*2.39996
    r=sqrt(1-z*z)
    d=V((r*cos(a),r*sin(a),z))
    p=c+V((d.x*rad.x,d.y*rad.y,d.z*rad.z))
    if d.y>.62: continue
    k=.15+.035*rng.random()
    ball('Wool curl',p,(k,k*.8,k),light if d.z>.45 else wool if (i%3) else shade,9)
    if d.y<-.35 and d.z>-.6 and abs(d.x)<.75:
        arc('Curl line',p+V((d.x*k*.7,-k*.72,d.z*k*.5)),k*.52,.014,shade if d.z>.45 else light,a=a,end=a+4.4,u=X,v=U,n=9)
cord('Tail wool',[(-.6,.38,1.15),(-.78,.44,1.05),(-.84,.44,.86)],(.12,.12,.05),wool,8,9)

def lean(part,angle,pivot,drop=0):
    """Lay finished meshes into the stoop without turning the joint."""
    t=Matrix.Translation(V(pivot)+Z*drop)@Matrix.Rotation(radians(angle),4,'Y')@Matrix.Translation(-V(pivot))
    for o in [o for o in part.children if o.type=='MESH']:
        o.data.transform(t@Matrix.LocRotScale(o.location,o.rotation_euler,None))
        o.location=(0,0,0)
        o.rotation_euler=(0,0,0)

# Bridge yoke. One wide arch rides over his neck between two stub piers.
B=(0,.12,1.62)
yoke=joint('yoke',B)
action(yoke,(5,(0,2,0),(0,0,-.03)),(13,(0,-10.5,0),(0,0,.24)),(19,(0,-9,0),(0,0,.2)))
def rise(x): return 1.98-.3*(x/1.2)**2
xs=[-1.2+.1*i for i in range(25)]
for y in (-.13,.37):
    outer=[(x,rise(x)) for x in xs]
    under=[(1.2,1.52),(.98,1.52)]+[(.86*cos(a),1.5+.3*sin(a)) for a in [pi*k/14 for k in range(1,14)]]+[(-.98,1.52),(-1.2,1.52)]
    plaque('Bridge wall',outer+under,y,.09,block_,.012)
front=-.13-.055
for i in range(13):
    a=pi*(i+.5)/13
    u=V((cos(a),0,sin(a)))
    p=V((.86*cos(a),front,1.5+.3*sin(a)))+u*.055
    block('Arch stone',p,(.09,.03,.135),key_ if i==6 else block_ if i%2 else joint_,.012,(0,pi/2-a,0))
for s in sides:
    for j,(x,z) in enumerate(((1.09,1.6),(1.05,1.7),(.92,1.75))): block('Wall joint',(s*x,front+.004,z),(.13,.012,.012),joint_)
    block('Pier foot',(s*1.09,.12,1.5),(.27,.62,.09),joint_,.02)
    ball('Yoke pad',(s*.62,.12,1.56),(.16,.26,.07),pad,14)
    cord('Yoke strap',[(s*1.0,-.17,1.55),(s*.98,-.42,1.2),(s*.7,-.52,.95)],(.03,.03,.03),strap,10,7)
for i in range(18):
    x=-1.13+.133*i
    slope=.6*x/1.44
    block('Deck plank',(x,.12,rise(x)-.045),(.12,.5,.04),plank,.008,(0,slope,0))
for y in (-.17,.41):
    sweep('Parapet',[(x,y,rise(x)+.035) for x in xs],.045,key_,8)
for s in sides:
    for y in (-.17,.41): ball('Pier finial',(s*1.2,y,rise(1.2)+.06),.07,gold,10)
lean(yoke,9,B)
# The roll waits below the parapet and shows only once the bridge is level.
roll=joint('summary_roll',(0,.1,1.785),yoke)
action(roll,(6,zero,(0,0,.0)),(14,zero,(0,0,.52)),(19,zero,(0,0,.485)))
R=V((0,.1,1.785))
barrel('Blank roll',R,.12,1.02,paper,X,18)
for s in sides:
    barrel('Roll end',R+X*(s*.515),.095,.03,brass,X,14)
    ball('Roll knob',R+X*(s*.55),.045,gold,10)
    line('Cradle post',R+V((s*.3,0,-.02)),R+V((s*.3,0,-.3)),.025,brass,7)
    arc('Cradle hook',R+X*(s*.3),.13,.022,brass,pi,tau,Y,Z,9)
barrel('Roll ribbon',R,.127,.15,ribbon,X,18)
ball('Ribbon knot',R+V((0,-.12,.02)),(.05,.03,.045),ribbon,9)
for s in sides: plume('Ribbon end',[R+V((0,-.13,.0)),R+V((s*.05,-.14,-.03)),R+V((s*.07,-.13,-.055))],[.015,.032,.02],.3,ribbon,6,6)
lean(roll,9,R)

# Heavy head hangs low between the horns.
head=joint('head',(0,-.3,1.32))
action(head,(5,(5,0,0),(0,0,-.03)),(13,(-15,0,0),(0,-.01,.17)),(19,(-12,0,0),(0,-.01,.14)))
q=V((0,-.62,1.27))
loft('Neck ruff',[(1.0,0,-.32,.3,.18),(1.2,0,-.34,.4,.24),(1.42,0,-.3,.33,.22)],shade,16)
for k in range(9):
    a=pi+pi*k/8
    ball('Ruff curl',(.4*cos(a),-.47,1.2+.3*sin(a)),(.13,.1,.13),light if k%2 else wool,9)
ball('Basalt brow',q+V((0,0,.12)),(.33,.27,.27),basalt,22)
loft('Long face',[(q.z-.4,0,q.y-.2,.13,.1),(q.z-.33,0,q.y-.19,.2,.16),(q.z-.18,0,q.y-.14,.22,.2),(q.z,0,q.y-.05,.28,.25),(q.z+.2,0,q.y,.31,.26)],basalt,20)
ball('Broad muzzle',q+V((0,-.23,-.28)),(.2,.13,.13),stone,18)
ball('Nose pad',q+V((0,-.335,-.21)),(.115,.05,.06),nose,14)
for s in sides: ball('Nostril',q+V((s*.055,-.375,-.2)),(.028,.014,.02),ink,8)
cord('Patient mouth',[q+V((-.13,-.3,-.32)),q+V((0,-.4,-.35)),q+V((.13,-.3,-.32))],(.005,.012,.005),ink,10,6)
for s in sides:
    p=q+V((s*.155,-.215,.1))
    ball('Eye rim',p+Y*.045,(.14,.075,.135),stone,14)
    eye(p,.12,pearl,iris,ink,spark,-s*.06,20)
    cord('Tired lid',[p+V((-.115,-.05,.06)),p+V((0,-.115,.125)),p+V((.115,-.05,.06))],(.014,.04,.014),stone,10,8)
    cord('Wool brow',[p+V((-s*.12,-.06,.16)),p+V((s*.02,-.11,.2)),p+V((s*.15,-.03,.13))],(.03,.045,.02),light,9,8)
    ear=q+V((s*.3,.02,.02))
    plume('Low ear',[ear,ear+V((s*.17,-.04,-.05)),ear+V((s*.26,-.05,-.2))],[.05,.085,.006],.5,basalt,9,8)
    plume('Ear silk',[ear-Y*.03,ear+V((s*.17,-.085,-.06)),ear+V((s*.24,-.08,-.17))],[.02,.05,.004],.3,nose,8,6)
for k in range(9):
    x=(k-4)*.075
    ball('Forelock',q+V((x,-.08-.03*(k%2),.33+.05*(k%2)-.6*x*x)),(.095,.1,.095),light if k%2 else wool,9)
# Full spirals, one and three quarter turns, thick at the brow.
for s in sides:
    hub=q+V((s*.6,-.06,.12))
    pts=[]
    m_=34
    for j in range(m_):
        t=j/(m_-1)
        a=pi*.86-t*tau*1.62
        r=.4*(1-.76*t)
        pts.append(hub+V((s*r*cos(a),-.0-.27*t,r*sin(a)*1.02)))
    rs=[.128*(1-.84*(j/(m_-1))**1.15) for j in range(m_)]
    sweep('Spiral horn',pts,rs,horn,12)
    for j in range(2,m_-3,2):
        d=(pts[j+1]-pts[j-1]).normalized()
        barrel('Horn groove',pts[j],rs[j]*1.035,.02,ridge,d,12)
save()
