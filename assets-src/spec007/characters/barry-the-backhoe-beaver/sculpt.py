# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Barry the Backhoe Beaver. Mud-red, bent under a knuckle boom that grows
out of his harness. A steel-lipped shovel tail and two chipped teeth."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='barry-the-backhoe-beaver'
start(slug,3.62,(.02,0,1.4))
root=subject(slug,'Lift the bucket clear',{'W04':['carrier','true']},
             'When the first layer check reads light and carrier, lift the bucket clear of the trench and tip the helmet. '
             'The glass is whole. This says nothing about VLAN 40 or the relay.')
mud=col('Mud red','a8432b')
fur=col('Fired clay','c95f36')
dark=col('Wet fur','6d2a22')
tan=col('Muzzle','edb27a')
cream=col('Belly','f3c994')
pearl=col('Porcelain','fff8ea',glow=.18)
iris=col('Hazel','9a5a1c',.2,.2)
ink=col('Lacquer','1a1418',.1)
spark=col('Glint','fffbe9',glow=1.2)
nose=col('Nose','35202a')
tooth=col('Chipped ivory','fff3cf',glow=.22)
hat=col('Hard hat','ffb52b',.05,.1)
brim=col('Hat brim','e58a1c')
steel=col('Bucket steel','7d8f9c',.4)
lip=col('Worn lip','d7e2e4',.35,.1)
paint=col('Machine paint','f29a22',.1,.06)
shade=col('Machine shade','a8551b')
navy=col('Harness','17394a')
teal=col('Vest','1a817b')
flash=col('Reflector','fff6bf',glow=.6)
brass=col('Brass','c97b2e',.5)
gold=col('Gilt','ffca57',.55,.12)
hose=col('Hydraulic hose','20222e')
clay=col('Loose clay','7a4a2f')
tail=col('Tail hide','4d2a2c')
glove=col('Work glove','2c8f86')

# Flat shovel tail, upright behind him, with a riveted steel lip.
path=[(-.35,.45,.32),(-.85,.5,.3),(-1.18,.42,.72),(-1.17,.36,1.34)]
plume('Shovel tail',path,[.13,.2,.42,.2],.2,tail,18,14)
pts=list(curve(path,18))
for i in range(6,16):
    w=.3-.028*abs(i-11)
    a=(pts[i+1]-pts[i-1]).normalized()
    u=Y.cross(a).normalized()
    for k in (-1,1):
        line('Tail score',pts[i]-Y*.075-u*w*.9*k,pts[i]-Y*.085+a*.09,.011,mud,5,.006)
edge=[pts[17]+V((x,-.02,z)) for x,z in [(-.235,-.16),(-.18,.0),(-.06,.075),(.06,.075),(.18,.0),(.235,-.16)]]
sweep('Shovel lip',edge,.045,steel,8)
for p in edge[1:5]: ball('Lip rivet',p-Y*.045,.022,gold,7)

# Broad rubber boots planted on either side of the trench.
for s in sides:
    x=s*.43-.1
    loft('Boot',[(0,x,-.2,.27,.37),(.07,x,-.21,.29,.4),(.17,x,-.17,.27,.34),(.27,x,-.04,.21,.22),(.42,x,.0,.2,.2)],navy,18,.85)
    block('Boot sole',(x,-.2,.028),(.53,.74,.056),hose,.025)
    ball('Boot cap',(x,-.47,.14),(.2,.12,.1),paint,12)
    arc('Boot cuff',(x,0,.42),.205,.032,brim,n=18)
    for k in (-1,0,1): block('Tread',(x+k*.17,-.59,.045),(.09,.03,.05),shade,.008)

# Heavy, stooped body.
loft('Barrel body',[(.32,-.1,.08,.38,.32),(.45,-.1,.06,.58,.45),(.75,-.1,.03,.68,.52),(1.05,-.1,.02,.65,.5),
     (1.32,-.1,.02,.55,.43),(1.52,-.1,.04,.4,.34)],mud,26)
ball('Pale belly',(-.1,-.25,.83),(.44,.31,.42),cream,20)
for s in sides:
    plume('Hi-vis vest',[(s*.22-.1,-.4,1.5),(s*.52-.1,-.5,1.18),(s*.6-.1,-.46,.75),(s*.4-.1,-.4,.44)],[.08,.17,.16,.07],.42,teal,14,10)
    for z,x in ((1.16,.44),(.72,.47)):
        p=V((s*x-.1,-.49+.015*(z<1),z))
        block('Reflector',p,(.27,.06,.085),flash,.014,(-.05,0,s*.42))
    cord('Harness strap',[(s*.3-.1,-.3,1.6),(s*.32-.1,-.56,1.25),(s*.16-.1,-.6,.95)],(.045,.05,.04),navy,12,7)
block('Chest plate',(-.1,-.585,.95),(.36,.08,.25),navy,.035)
barrel('Buckle',(-.1,-.635,.95),.09,.03,gold,Y,16)
barrel('Buckle heart',(-.1,-.655,.95),.055,.02,brim,Y,6)
for k in range(5):
    p=V((-.32+.1*k,-.52+.02*abs(k-2),.6-.015*abs(k-2)))
    cord('Belly tuft',[p+X*-.04,p-Y*.035-Z*.04,p+X*.04],(.004,.012,.004),fur,7,5)

# Both paws work two levers in front, well away from his teeth.
block('Lever box',(-.1,-.62,1.17),(.4,.17,.13),paint,.03)
for s in sides:
    x=s*.13-.1
    line('Lever',(x,-.64,1.2),(x+s*.02,-.7,1.4),.018,lip,7)
    ball('Lever knob',(x+s*.02,-.7,1.41),.045,hat if s<0 else teal,10)
    cord('Upper arm',[(s*.52-.1,-.02,1.33),(s*.78-.1,-.2,1.12),(s*.54-.1,-.52,1.13),(x+s*.09,-.65,1.27)],(.2,.19,.14,.1),fur,14,12)
    ball('Glove',(x+s*.055,-.68,1.3),(.115,.1,.1),glove,14)
    barrel('Glove cuff',(x+s*.155,-.62,1.235),.105,.06,brim,(-s*.8,-.3,.45),14)
    for k in range(3): ball('Finger',(x-s*.02,-.76+.012*k,1.33-.045*k),(.06,.04,.027),glove,8)

# Machine frame on his back. The boom pivots over the right shoulder.
block('Pack frame',(.2,.43,1.4),(.94,.22,.62),shade,.05)
block('Pack cover',(.2,.32,1.5),(.8,.08,.4),paint,.03)
barrel('Exhaust',(-.32,.42,1.9),.05,.42,steel,Z,10)
barrel('Exhaust cap',(-.32,.42,2.12),.07,.035,hose,Z,10)
barrel('Swing post',(.7,.22,1.62),.13,.36,steel,Z,16)
for s in sides: block('Pivot cheek',(.7,.22+s*.12,1.82),(.24,.05,.26),shade,.03)
boom=joint('boom',(.7,.22,1.84))
action(boom,(4,(0,3,0)),(12,(0,-48,0)),(15,(0,-43,0)),(19,(0,-45,0)))
def girder(a,b,w,h,mat):
    a,b=V(a),V(b)
    d=b-a
    block('Boom girder',(a+b)/2,(d.length,w,h),mat,.03,(0,-math_atan(d),0))
from math import atan2
def math_atan(d): return atan2(d.z,d.x)
E1=V((1.4,.12,2.15))
girder((.7,.2,1.84),E1,.17,.2,paint)
girder((.76,.105,1.92),E1-X*.07-Z*.06-Y*.02,.02,.08,flash)
barrel('Boom pin',(.7,.1,1.84),.1,.12,steel,Y,14)
ball('Boom bolt',(.7,.03,1.84),.05,gold,9)
line('Ram sleeve',(.82,.09,1.7),(1.1,.07,1.84),.055,hose,10)
line('Ram rod',(1.08,.07,1.83),(1.3,.07,2.0),.032,lip,9)
cord('Boom hose',[(.62,.05,1.95),(.85,.0,2.24),(1.1,.0,2.32),(1.36,.02,2.22)],.022,hose,12,6)
stick=joint('stick',tuple(E1),boom)
action(stick,(4,(0,-3,0)),(12,(0,36,0)),(19,(0,33,0)))
E2=V((1.22,-.2,.87))
line('Stick',E1,E2,.1,paint,4,.075)
line('Stick stripe',E1.lerp(E2,.25)-Y*.075,E1.lerp(E2,.72)-Y*.065,.026,shade,5)
barrel('Elbow pin',E1-Y*.02,.115,.3,steel,Y,16)
ball('Elbow bolt',E1-Y*.17,.055,gold,10)
line('Stick ram',E1+V((-.13,-.08,-.06)),E1.lerp(E2,.55)+V((-.1,-.05,0)),.04,hose,9)
line('Stick rod',E1.lerp(E2,.5)+V((-.1,-.05,0)),E2+V((-.07,-.03,.2)),.024,lip,8)
bucket=joint('bucket',tuple(E2),stick)
action(bucket,(4,(0,6,0)),(12,(0,62,0)),(19,(0,56,0)))
barrel('Bucket pin',E2,.075,.36,steel,Y,14)
# Open scoop, mouth toward the audience and his boots.
rows=[]
n=9
def shell(k,g):
    prof=[(-.02,-.02),(.17,-.05),(.29,-.25),(.27,-.5),(.12,-.7),(-.12,-.76),(-.33,-.68)]
    return [V((E2.x+x*g,E2.y+k,E2.z+z*g)) for x,z in prof]
vs=[v for k in (-.3,-.1,.1,.3) for v in shell(k,1)]
mesh('Scoop',vs,[(a*7+i,a*7+i+1,a*7+i+8,a*7+i+7) for a in range(3) for i in range(6)],steel,smooth=True)
for k in (-.3,.3):
    ring=shell(k,1)
    mesh('Scoop cheek',[v for v in ring]+[v+Y*.03*(1 if k>0 else -1) for v in ring],[tuple(range(7)),tuple(range(13,6,-1))]+[(i,(i+1)%7,(i+1)%7+7,i+7) for i in range(7)],shade)
    sweep('Cheek rim',ring,.024,paint,6,True)
line('Cutting edge',shell(-.33,1)[6],shell(.33,1)[6],.035,lip,8)
for j in range(4):
    p=shell(-.255+.17*j,1)[6]
    line('Digging tooth',p,p+V((-.11,0,.075)),.04,lip,4,.008)
for i,(x,z,r) in enumerate([(-.02,-.6,.13),(.12,-.55,.12),(-.14,-.63,.1),(.05,-.48,.1)]):
    ball('Clay clod',E2+V((x,-.08+.06*(i%3),z)),(r,r*.9,r*.75),clay,9)
head=joint('head',(-.1,.02,1.55))
action(head,(4,(3,0,0),(0,0,-.015)),(12,(-5,-5,0),(0,0,.025)),(19,(-4,-4,0),(0,0,.018)))
q=V((-.1,-.2,1.88))
ball('Broad head',q,(.62,.49,.47),mud,26)
ball('Crown fur',q+V((0,.04,.12)),(.58,.45,.38),fur,20)
for s in sides:
    ball('Cheek pouch',q+V((s*.38,-.22,-.17)),(.25,.24,.23),fur,16)
    for k in range(3):
        a=q+V((s*(.55-.03*k),-.24,-.08-.12*k))
        plume('Cheek tuft',[a,a+V((s*.1,-.03,-.05)),a+V((s*.15,-.02,-.12))],[.05,.06,.004],.6,dark if k%2 else mud,7,6)
    ball('Ear',q+V((s*.54,.02,.27)),(.15,.09,.15),mud,14)
    ball('Ear silk',q+V((s*.55,-.055,.265)),(.095,.05,.095),tan,12)
    p=q+V((s*.215,-.385,.115))
    ball('Eye mask',p+Y*.07,(.19,.1,.185),dark,14)
    eye(p,.158,pearl,iris,ink,spark,.14,20)
    cord('Sorry brow',[p+V((-s*.15,-.07,.215)),p+V((0,-.13,.205)),p+V((s*.17,-.05,.12))],(.022,.04,.012),dark,10,8)
    cord('Lower lid',[p+V((-.13,-.07,-.09)),p+V((0,-.12,-.155)),p+V((.13,-.07,-.09))],(.006,.018,.006),dark,10,6)
    ball('Muzzle',q+V((s*.135,-.45,-.17)),(.2,.18,.155),tan,18)
    for j in range(3): ball('Whisker dot',q+V((s*(.17+.055*j),-.615+.03*j,-.15-.035*(j%2))),.013,dark,6)
    for j in range(2): cord('Whisker',[q+V((s*.27,-.57,-.17-.05*j)),q+V((s*.43,-.6,-.16-.08*j)),q+V((s*.6,-.55,-.2-.11*j))],(.007,.006,.002),cream,8,5)
ball('Nose',q+V((0,-.62,-.07)),(.125,.08,.08),nose,16)
ball('Nose shine',q+V((-.035,-.685,-.03)),(.03,.012,.014),spark,7)
ball('Lower lip',q+V((0,-.44,-.35)),(.17,.12,.075),dark,12)
# Two front teeth. The left corner is missing from one, the right from the other.
for s in sides:
    x=s*.068
    y=q.y-.565
    z=q.z-.27
    chip=.05 if s<0 else .075
    plaque('Chipped tooth',[(q.x+x-.061,z),(q.x+x+.061,z),(q.x+x+.058,z-(.19 if s<0 else .19-chip)),
        (q.x+x+(.02 if s<0 else .012),z-.195),(q.x+x-(.012 if s<0 else .058),z-(.195 if s<0 else .185)),
        (q.x+x-.058,z-(.19-chip if s<0 else .185))],y,.06,tooth,.01)
cord('Oh dam',[q+V((-.25,-.52,-.27)),q+V((-.12,-.63,-.325)),q+V((.12,-.63,-.325)),q+V((.25,-.52,-.27))],(.007,.014,.014,.007),ink,12,6)
# The helmet sits askew over one ear.
tiltp=V((.03,-.08,.0))
def on(x,y,z):
    """Helmet space, rolled 11 degrees toward the shovel side."""
    r=radians(-11)
    return q+V((-.04+x*cos(r)-z*sin(r)*-1*0+z*sin(r),-.03+y,.33+z*cos(r)-x*sin(r)))
roll=(0,radians(-11),0)
barrel('Hat brim',on(0,-.06,.0),.6,.05,brim,V((sin(radians(-11)),0,cos(radians(-11)))),30)
ball('Hard hat',on(0,0,.03),(.51,.46,.34),hat,24,roll)
for k in (-1,0,1):
    cord('Hat ridge',[on(k*.17,-.47,.06),on(k*.15,-.38,.4-.04*abs(k)),on(k*.12,.1,.46-.04*abs(k)),on(k*.12,.4,.12)],(.026,.036,.036,.02),paint if k else brim,14,7)
barrel('Hat lamp',on(0,-.47,.16),.09,.07,brass,F,14)
barrel('Lamp glass',on(0,-.51,.175),.066,.03,flash,F,14)
save()
