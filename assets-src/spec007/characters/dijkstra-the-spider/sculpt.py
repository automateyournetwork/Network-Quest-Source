# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Dijkstra the spider. A golden orb weaver spread like a wheel, with a silk
bobbin on every foot and a dark compass rose for an abdomen behind the face."""
import sys
from math import sqrt
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *
import model as m

slug='dijkstra-the-spider'
start(slug,3.4,(0,0,.95))
root=subject(slug,'Stretch the silk between raised feet',{'W09':['web','split']},
             'When the room draws its second installed tree, lift two pairs of feet to show their silk. '
             'Every pair of feet carries the same silk at rest. No strand is labelled, priced or joined to a router.')
amber=col('Golden fur','f0a92b')
honey=col('Honey light','ffcf63',glow=.05)
rust=col('Rust joint','b4562a')
night=col('Compass abdomen','28234a')
dusk=col('Abdomen bloom','4a3f7c')
rose=col('Compass gilt','ffd66b',.4,.2)
rosed=col('Compass shade','c4762f',.3)
ivory=col('Ivory cheek','fff0cf',glow=.08)
blush=col('Cheek','ee8262')
lip=col('Mouth','532a22')
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Violet iris','6f55b8',.2,.2)
ink=col('Lacquer','15141f',.1)
spark=col('Glint','fffbe9',glow=1.2)
wood=col('Bobbin wood','7a3b22')
silk=col('Wound silk','eafaf4',glow=.3)
line_=col('Silk strand','f4fffb',glow=.6)
teal=col('Weaver ribbon','1c8f88')

# The round abdomen stands up behind the face and shows its rose.
A=V((0,.36,1.27))
ball('Compass abdomen',A,(.63,.42,.6),night,30)
for s in sides:
    ball('Abdomen bloom',A+V((s*.52,-.16,-.2)),(.1,.08,.11),dusk,12)
n=(F+Z*.42).normalized()
up=V((0,n.z,-n.y))
def on(u,v,lift):
    """Wrap a flat point of the rose around the abdomen."""
    d=(n+X*u+up*v).normalized()
    return A+d*(lift+1/sqrt((d.x/.63)**2+(d.y/.42)**2+(d.z/.6)**2))
def ring(name,radius,t,material):
    sweep(name,[on(radius*cos(tau*i/40),radius*sin(tau*i/40),.004) for i in range(40)],t,material,5,True)
def rosette(name,tips,length,width,material,lift,turn=0):
    """Facetted compass points raised slightly over the abdomen."""
    for i in range(tips):
        a=tau*i/tips+turn
        d,e=(sin(a),cos(a)),(cos(a),-sin(a))
        spine=[on(d[0]*length*k,d[1]*length*k,lift+.035*(1-k)) for k in (0,.3,.65,1)]
        for s,m_ in ((1,material),(-1,rosed)):
            side=[on(d[0]*length*k+s*e[0]*w*width,d[1]*length*k+s*e[1]*w*width,lift) for k,w in ((.2,1),(.62,.5))]
            faces=[(0,1,4),(1,2,5,4),(2,3,5)]
            mesh(name if s>0 else name+' shade',spine+side,faces if s<0 else [f[::-1] for f in faces],m_)
ring('Rose ring',.62,.017,rose)
ring('Outer rose ring',.98,.011,rosed)
rosette('Half point',4,.66,.15,honey,.008,pi/4)
rosette('Compass point',4,1.0,.19,rose,.02)
ball('Rose hub',on(0,0,.05),.045,ivory,10)
cord('Spinneret',[A+V((0,.2,-.48)),A+V((0,.3,-.62)),A+V((0,.26,-.74))],(.1,.07,.03),rust,8,9)

# Every leg rises to a knee and comes down on its own bobbin. Neighbouring
# feet share one loose thread, all around the wheel.
def bobbin(p):
    p=V(p)
    barrel('Bobbin flange',p+Z*-.075,.1,.03,wood,Z,14)
    barrel('Bobbin flange',p+Z*.075,.1,.03,wood,Z,14)
    barrel('Wound silk',p,.075,.13,silk,Z,14)
    for z in (-.035,0,.035): arc('Silk turn',p+Z*z,.077,.008,line_,n=16)
def leg(hip,knee,shin,end,shins=None):
    hip,knee,shin,end=map(V,(hip,knee,shin,end))
    cord('Upper leg',[hip,(hip+knee)/2+Z*.09,knee],(.075,.075,.062),amber,10,10)
    if shins: select(shins)
    ball('Knee',knee,.088,rust,12)
    cord('Lower leg',[knee,(knee+shin)/2+(knee-hip).normalized()*.05,shin],(.062,.056,.046),amber,9,9)
    for k in (.3,.68):
        p=knee.lerp(shin,k)+(knee-hip).normalized()*.022
        barrel('Leg band',p,.064,.055,rust,shin-knee,10)
    ball('Ankle',shin,.056,rust,10)
    cord('Slim foot',[shin,shin.lerp(end+Z*.1,.6),end+Z*.09],(.044,.036,.03),honey,6,8)
    bobbin(end)
def pair(s,rows,shins=None):
    ends=[]
    thigh=m.pivot
    for row in rows:
        row=[V((s*x,y,z)) for x,y,z in row]
        select(thigh)
        leg(*row,shins)
        ends.append(row[-1])
    a,b=ends
    cord('Shared strand',[a-Y*.08,(a+b)/2+V((0,-.09,-.05)),b-Y*.08],(.013,.013,.013),line_,10,6)
for s in sides:
    pair(s,[((.3,.16,.74),(.86,.4,1.3),(1.3,.44,.72),(1.41,.4,.31)),
            ((.3,.06,.68),(.98,.12,1.12),(1.4,.1,.52),(1.45,.04,.1))])
for s,key in ((-1,'silk_west'),(1,'silk_east')):
    j=joint(key,(s*.3,-.12,.68))
    action(j,(5,(0,-3*s,0),(-.045*s,0,.01)),(13,(-2,-43*s,0),(-.045*s,0,.01)),(19,(-2,-39*s,0),(-.03*s,0,.01)))
    knee=joint(key+'_shins',(s*.73,-.31,.93),j)
    action(knee,(5,(0,-4*s,0)),(13,(-4,-71*s,0)),(19,(-4,-65*s,0)))
    select(j)
    pair(s,[((.3,-.08,.68),(.79,-.24,.95),(1.06,-.32,.54),(1.08,-.38,.095)),
            ((.24,-.18,.62),(.67,-.39,.91),(.83,-.55,.47),(.72,-.62,.095))],knee)

# Friendly fuzzy face, low in front of the rose.
head=joint('head',(0,-.05,.72),root)
action(head,(5,(3,0,0),(0,0,-.015)),(13,(-7,5,0),(0,0,.045)),(19,(-5,4,0),(0,0,.035)))
q=V((0,-.2,.76))
ball('Golden face',q,(.46,.37,.37),amber,26)
for i in range(18):
    a=pi*(-.08+1.16*i/17)
    p=q+V((.43*cos(a),-.02,.345*sin(a)))
    e=q+V((.55*cos(a),-.03,.45*sin(a)))
    plume('Fur tuft',[p,(p+e)/2+Z*.01,e],[.05,.045,.003],.7,honey if i%2 else amber,6,6)
ball('Ivory cheeks',q+V((0,-.11,-.13)),(.36,.285,.21),ivory,20)
for s in sides:
    p=q+V((s*.18,-.32,.06))
    ball('Soft eye ring',p+Y*.07,(.185,.09,.185),honey,16)
    eye(p,.15,pearl,iris,ink,spark,-s*.05,20)
    eye(q+V((s*.33,-.24,.225)),.06,pearl,iris,ink,spark,0,12)
    eye(q+V((s*.115,-.3,.28)),.05,pearl,iris,ink,spark,0,12)
    ball('Cheek',q+V((s*.26,-.33,-.12)),(.06,.03,.04),blush,10)
    ball('Round palp',q+V((s*.12,-.37,-.27)),(.075,.075,.09),amber,12)
    ball('Palp tip',q+V((s*.115,-.41,-.32)),(.052,.05,.05),honey,10)
cord('Kind smile',[q+V((-.13,-.375,-.105)),q+V((0,-.44,-.2)),q+V((.13,-.375,-.105))],(.008,.017,.008),lip,11,6)
for s in sides:
    plume('Ribbon bow',[q+V((.0,-.24,-.33)),q+V((s*.15,-.29,-.26)),q+V((s*.24,-.24,-.36))],[.02,.085,.06],.4,teal,8,7)
ball('Bow knot',q+V((0,-.28,-.335)),.05,teal,10)
save()
