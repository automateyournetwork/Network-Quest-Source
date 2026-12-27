# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Hector the Helpful Heron. One stilt, one folded knee, an S of ivory neck
and a single level spear of a bill. His relay satchel hangs at the water side."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='hector-the-helpful-heron'
start(slug,3.44,(-.02,0,1.45))
root=subject(slug,'Bow over the lease',{'W04':['lease','true']},
             'When the service check shows a fresh lease, bow and let its card rise from the relay satchel. '
             'He carried the request and the reply. The server chose the pool.')
rust=col('Rust wing','b8492a')
ember=col('Ember covert','dd6f35')
umber=col('Umber quill','5f2620')
ivory=col('Ivory','fbeecf',glow=.05)
cream=col('Cream plume','fff8e4',glow=.14)
sand=col('Sand stroke','c69a68')
bill=col('Spear bill','f0a431')
keel=col('Bill keel','a95a22')
leg=col('Reed leg','d98a3a')
scale=col('Leg ring','8f4a26')
navy=col('Midnight crest','1c2f49')
teal=col('Satchel','177a78')
deep=col('Satchel shade','0f4f55')
gold=col('Gilt','ffca57',.55,.12)
brass=col('Brass','c97b2e',.5)
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Lake iris','1d7f9c',.2,.16)
ink=col('Lacquer','14161f',.1)
spark=col('Glint','fffbe9',glow=1.2)
paper=col('Lease card','fff1cb',glow=.32)
wax=col('Lease seal','cf3a35',glow=.08)
reed=col('Reed','5f9a3f')
water=col('Damp ring','4fb9c6',glow=.12)

# Stand in a small wet ring, so the trench reads as water.
arc('Outer ripple',(.27,-.02,.012),.41,.012,water,n=32,h=.27)
arc('Inner ripple',(.27,-.02,.012),.27,.01,water,n=26,h=.17)
# One long stilt carries him.
line('Shank',(.27,0,.05),(.31,.03,.6),.037,leg,10,.034)
line('Thigh',(.31,.03,.6),(.27,.05,1.14),.036,leg,10,.06)
ball('Ankle',(.31,.02,.6),(.066,.06,.07),scale,12)
for k in range(5):
    p=V((.27,0,.05)).lerp(V((.31,.03,.6)),.16+.16*k)
    barrel('Leg ring',p,.043,.018,scale,(.04,.03,.55),10)
for x,y in [(.02,-.2),(.27,-.29),(.5,-.18),(.4,.16)]:
    a,b=V((.27,0,.06)),V((x,y,.028))
    cord('Long toe',[a,(a+b)/2+Z*.05,b],(.034,.03,.016),leg,8,7)
    cord('Toe nail',[b,b+(b-a).normalized()*.06-Z*.012],(.015,.003),umber,4,6)
# The other knee is folded high in front, toes hanging.
a,b,c=V((.1,-.03,1.16)),V((-.3,-.2,.78)),V((.13,-.22,.62))
line('Folded thigh',a,b,.062,leg,10,.036)
line('Folded shank',b,c,.035,leg,10,.032)
ball('Folded knee',b,(.068,.062,.068),scale,12)
for k in range(3): barrel('Leg ring',b.lerp(c,.28+.2*k),.041,.018,scale,c-b,10)
for j in (-1,0,1):
    cord('Hanging toe',[c,c+V((.06+.045*j,-.03,-.09)),c+V((.02+.08*j,-.04,-.2))],(.03,.026,.005),leg,8,7)

# A slender boat of a body, tail to the right.
loft('Feather skirt',[(1.02,.22,.03,.09,.09),(1.1,.22,.03,.24,.19),(1.22,.24,.04,.32,.24)],ivory,16)
ball('Slim body',(.3,.05,1.4),(.52,.29,.3),ivory,24,(0,.36,0))
for i in range(5):
    p=V((.6,.14,1.28+.02*i))
    q=V((1.13-.035*i,.2-.02*i,.86+.075*i))
    plume('Tail quill',[p,(p+q)/2+Z*.05,q],[.05,.085,.006],.34,[umber,rust,umber,rust,ember][i],9,7)
def feather(root_,mid,end,w,mat,vein):
    plume('Wing feather',[root_,mid,end],[w*.4,w,w*.06],.36,mat,10,8)
    cord('Feather vein',[V(root_)-Y*w*.38,V(mid)-Y*w*.42,V(end)-Y*w*.1],(.008,.009,.002),vein,8,5)
ball('Rust shoulder',(.16,-.17,1.52),(.3,.17,.22),rust,18,(0,.4,0))
ball('Rust flank',(.42,-.15,1.38),(.42,.17,.2),rust,18,(0,.44,0))
for i in range(6):
    x=.32+.02*i
    feather((x,-.23,1.33-.018*i),(.62+.03*i,-.25+.02*i,1.2+.025*i),(.98+.018*i,-.1+.045*i,.93+.075*i),.085,
            umber if i%2==0 else rust,sand)
for row in range(3):
    for i in range(5-row):
        x=.13+.125*i+.05*row
        z=1.5-.055*i+.075*row-.05
        plume('Covert',[(x-.05,-.3+.02*row,z+.07),(x+.02,-.345+.03*row,z),(x+.13,-.3+.03*row,z-.09)],[.025,.075,.004],.42,
              [ember,rust,sand][(i+row)%3],8,7)
# Fine cream breast plumes fall over the folded leg.
for i in range(7):
    x=-.12+.045*i
    plume('Breast plume',[(x,-.17,1.55-.015*i),(x-.05,-.29,1.36),(x+.01,-.23,1.12+.02*(i%2))],[.03,.045,.003],.5,cream if i%2 else ivory,10,7)

# Satchel and strap. The mouth is open but its card stays out of sight.
p=V((-.17,-.4,1.12))
cord('Satchel strap',[p+V((-.2,.08,.2)),(-.27,-.18,1.62),(.15,-.05,1.85),(.42,.05,1.6)],(.026,.026,.026,.026),deep,16,6)
cord('Front strap',[p+V((.2,.08,.2)),(.16,-.3,1.5),(.26,-.12,1.75)],(.026,.026,.026),deep,12,6)
block('Satchel',p,(.48,.2,.4),teal,.045)
block('Satchel lip',p+V((0,-.012,.2)),(.51,.23,.05),gold,.014)
block('Dark mouth',p+V((0,-.012,.228)),(.42,.13,.012),ink,.004)
block('Pocket',p+V((0,-.115,-.055)),(.36,.05,.2),deep,.02)
for s in sides:
    barrel('Rivet',p+V((s*.2,-.108,.12)),.022,.02,gold,Y,10)
    line('Stitch',p+V((s*.21,-.104,-.15)),p+V((s*.21,-.104,.08)),.007,gold,5)
for j in range(3):
    x=(j-1)*.09
    cord('Two-way wave',[p+V((x-.045,-.145,-.05)),p+V((x-.02,-.147,-.005)),p+V((x+.02,-.147,-.1)),p+V((x+.045,-.145,-.05))],.009,cream,9,5)

card=joint('lease_card',tuple(p+V((0,-.01,.03))))
action(card,(6,zero,(0,0,.0)),(14,(0,-5,0),(0,-.005,.285)),(19,(0,-4,0),(0,-.005,.262)))
c0=p+V((0,-.01,.03))
block('Lease card',c0,(.35,.022,.3),paper,.008)
block('Card border',c0+V((0,-.0125,.115)),(.3,.006,.022),teal)
barrel('Wax seal',c0+V((-.1,-.018,.03)),.046,.018,wax,Y,14)
for k in range(3): block('Card rule',c0+V((.05,-.0125,.06-.045*k)),(.15,.006,.013),deep)

neck=joint('neck',(-.02,-.02,1.56))
action(neck,(5,(0,4,0),(0,0,.012)),(13,(3,-8,0),(.0,0,-.05)),(19,(2,-6,0),(0,0,-.04)))
path=[(-.0,-.0,1.45),(-.5,-.08,1.62),(-.35,-.12,2.0),(.62,-.1,1.98),(.42,-.12,2.5),(.13,-.13,2.52)]
cord('S neck',path,(.2,.16,.125,.105,.1,.12),ivory,26,14)
spine=list(curve(path,26))
for i in range(3,21,2):
    a,b=spine[i]-Y*.105,spine[i+1]-Y*.1
    line('Neck stroke',a,b,.017,rust if i%4==1 else umber,6,.006)
for i in range(6):
    p=spine[2+i//2]
    s=-1 if i%2 else 1
    plume('Neck fringe',[p+V((s*.07,-.1,0)),p+V((s*.1,-.17,-.13)),p+V((s*.05,-.15,-.27))],[.02,.034,.002],.6,cream,9,6)
p9=spine[8]
a9=(spine[9]-spine[7]).normalized()
u9=Y.cross(a9).normalized()
for k,c in ((-.045,deep),(.0,teal),(.045,teal)): arc('Harbor scarf',p9+a9*k,.142,.036,c,u=u9,v=a9.cross(u9),n=20)
ball('Scarf knot',p9+V((-.06,-.165,-.03)),(.055,.045,.05),teal,10)
for j in (0,1):
    plume('Scarf tail',[p9+V((-.06,-.16,-.04)),p9+V((-.13-.05*j,-.19,-.15)),p9+V((-.1-.1*j,-.17,-.29+.03*j))],[.025,.055,.03],.35,teal if j else deep,8,7)

head=joint('head',(.13,-.13,2.5),neck)
action(head,(5,(0,5,0)),(13,(4,-19,0)),(19,(3,-15,0)))
q=V((.08,-.15,2.53))
ball('Narrow head',q,(.27,.2,.2),ivory,22,(0,.08,0))
ball('Pale cheek',q+V((-.06,-.07,-.05)),(.19,.14,.125),cream,16)
# One level spear. Upper and lower halves meet in a dark seam.
line('Upper bill',q+V((-.14,-.09,-.01)),q+V((-1.04,-.13,-.055)),.088,bill,14,.007)
line('Lower bill',q+V((-.12,-.085,-.06)),q+V((-.93,-.125,-.075)),.068,keel,12,.006)
cord('Bill seam',[q+V((-.1,-.2,-.05)),q+V((-.35,-.185,-.06)),q+V((-.98,-.14,-.062))],(.012,.011,.003),ink,12,6)
cord('Bill light',[q+V((-.18,-.165,.05)),q+V((-.5,-.16,.02)),q+V((-.85,-.14,-.03))],(.01,.012,.003),cream,10,6)
ball('Nostril',q+V((-.3,-.175,.02)),(.032,.012,.012),ink,7)
for s,d in ((-1,-.005),(1,.0)):
    p=q+V((s*.105+.0,-.15,.052+d))
    ball('Eye mask',p+Y*.035,(.115,.07,.112),navy,14)
    eye(p,.092,pearl,iris,ink,spark,-.16,18)
    cord('Kind lid',[p+V((-.095,-.03,.095)),p+V((0,-.085,.165)),p+V((.095,-.03,.09))],(.008,.026,.008),sand,9,7)
cord('Mask stripe',[q+V((.16,-.14,.08)),q+V((.27,-.05,.1)),q+V((.4,.03,.03))],(.035,.05,.005),navy,10,8)
for i in range(4):
    e=q+V((.6+.06*i,.1-.02*i,.08-.11*i))
    plume('Long crest',[q+V((.08,.0,.15)),q+V((.3,.03,.2-.05*i)),e],[.035,.055,.004],.45,[navy,rust,navy,umber][i],12,7)
plume('Crest curl',[q+V((-.02,-.02,.17)),q+V((.08,-.03,.24)),q+V((.27,-.02,.24))],[.03,.05,.003],.5,rust,10,7)
P=V((.14,-.1,2.46))
for o in head.children:
    for v in o.data.vertices: v.co*=1.16
    o.location=P+(o.location-P)*1.16
save()
