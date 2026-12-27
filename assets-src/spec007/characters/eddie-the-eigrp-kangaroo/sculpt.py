# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Eddie the EIGRP kangaroo. Amber, propped back on a thick tail. Narrow flag ears,
a pouch with two shut compass cases and the brass shelter bell in one paw."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *
from mathutils import Matrix

slug='eddie-the-eigrp-kangaroo'
start(slug,3.5,(0,0,1.5))
root=subject(slug,'Ring for a detour',{'W11':['slide','true']},
             'When the room shows that X has fallen, rear back on the tail, prick both ears and ring the shelter bell. '
             'He calls the party in. He points at no trail, and both compass cases stay shut.')
amber=col('Amber coat','ef8f33')
honey=col('Lit coat','ffb456')
rust=col('Rust shade','a9501f')
cream=col('Cream bib','ffe3b0')
peach=col('Ear silk','ffc199')
brown=col('Paw','6a3320')
pouch=col('Pouch hide','c96a2a')
hem=col('Pouch hem','ffd98f')
pearl=col('Porcelain','fff8ea',glow=.2)
iris=col('River iris','1b7a86',.2,.18)
ink=col('Lacquer','1a1218',.1)
spark=col('Glint','fffbe9',glow=1.2)
nose=col('Nose','3a2026')
navy=col('Compass case','1c4a78')
gold=col('Gilt','ffca57',.55,.12)
brass=col('Brass bell','f0b03a',.45,.16)
dark=col('Bell mouth','6b3a1a',.3)
jade=col('Pass scarf','178272')
mint=col('Scarf edge','5fcfae')
claw=col('Claw','2c2228')

# Tail, feet and haunches are a tripod. They never leave the ledge.
path=[(.05,.35,.72),(.6,.55,.5),(1.05,.42,.1),(1.36,.2,.1)]
cord('Prop tail',path,(.33,.27,.17,.07),amber,20,14)
sp=list(curve(path,20))
for i in range(6,19,2): plume('Tail bar',[sp[i]+V((-.04,-.13+.005*i,.1)),sp[i]+V((.02,-.2+.008*i,.04)),sp[i]+V((.05,-.18+.006*i,-.06))],[.012,.03,.006],.5,rust,7,6)
ball('Tail tuft',(1.36,.19,.11),(.09,.08,.08),brown,12)
for s in sides:
    ball('Haunch',(s*.44,.05,.62),(.3,.4,.44),amber,20)
    cord('Haunch line',[(s*.34,-.33,.36),(s*.57,-.36,.62),(s*.45,-.26,.94)],(.006,.02,.006),rust,11,6)
    loft('Shank',[(.1,s*.47,.12,.12,.13),(.3,s*.47,.08,.13,.15),(.45,s*.47,.03,.2,.22)],amber,12)
    cord('Long foot',[(s*.47,.2,.125),(s*.48,-.3,.21),(s*.53,-.74,.105)],(.115,.14,.1),honey,12,12)
    for j in (-1,0,1): cord('Toe claw',[(s*.53+j*.07,-.79,.075),(s*.54+j*.08,-.86,.08),(s*.54+j*.085,-.9,.03)],(.035,.028,.004),claw,6,7)
    for k in range(3): ball('Foot dash',(s*.49,-.36-.12*k,.215-.028*k),(.05,.02,.014),rust,7)

body=joint('body',(0,.1,.68))
action(body,(5,(4,0,0),(0,0,-.03)),(13,(-9,3,0),(0,0,.06)),(19,(-7,2.5,0),(0,0,.045)))
loft('Upright body',[(.42,0,.05,.34,.3),(.62,0,.03,.5,.42),(.9,0,.02,.5,.42),(1.2,0,.04,.41,.35),(1.5,0,.05,.32,.28),(1.76,0,.03,.21,.2)],amber,26)
ball('Cream bib',(0,-.18,1.3),(.25,.18,.36),cream,18)
# One deep pocket. Two shut cases, joined by a hinge, stand in it like a book.
ball('Deep pouch',(0,-.25,.76),(.43,.27,.3),pouch,22)
for s in sides:
    p=V((s*.185+.02,-.47,1.03+.035*s))
    r=(-asin(.4)*.6,s*.2,0)
    block('Compass case',p,(.31,.1,.36),gold,.03,r)
    block('Case lid',p+F*.045,(.25,.05,.3),navy,.025,r)
    ball('Case clasp',p+F*.08+U*.09,(.035,.025,.035),gold,9)
line('Case hinge',(.02,-.5,.9),(.02,-.47,1.14),.03,brass,9)
ball('Pocket front',(0,-.33,.72),(.41,.25,.24),pouch,22)
cord('Pocket hem',[(-.42,-.3,.86),(-.2,-.68,.86),(.2,-.68,.86),(.42,-.3,.86)],(.035,.045,.045,.035),hem,16,9)
for k in range(5): cord('Pocket stitch',[(-.24+.12*k,-.58+.02*abs(k-2),.74-.02*abs(k-2)),(-.2+.12*k,-.585+.02*abs(k-2),.735-.02*abs(k-2))],(.009,.009),hem,4,5)
arc('Pass scarf',(0,-.0,1.66),.27,.095,jade,n=24,h=.25)
arc('Scarf edge',(0,-.02,1.74),.262,.03,mint,n=24,h=.245)
ball('Scarf knot',(.16,-.27,1.63),(.09,.075,.085),jade,11)
for a,b in ((.24,1.32),(.36,1.42)): plume('Scarf tail',[(.17,-.3,1.62),(a+.04,-.4,1.5),(a+.02,-.36,b)],[.035,.075,.05],.3,jade if a<.3 else mint,9,7)
# This paw rests on the pouch.
for s in sides: ball('Shoulder',(s*.29,-.03,1.5),(.17,.16,.18),amber,14)
cord('Resting arm',[(.29,-.02,1.52),(.64,-.14,1.3),(.47,-.49,1.08)],(.14,.115,.085),amber,13,12)
ball('Resting paw',(.46,-.52,1.06),(.105,.09,.085),brown,12)
for j in range(3): cord('Finger',[(.42+.04*j,-.59,1.07),(.4+.04*j,-.63,1.03),(.4+.04*j,-.62,.99)],(.026,.022,.006),claw,5,6)

def lay(part,angle,pivot,axis='Y'):
    t=Matrix.Translation(V(pivot))@Matrix.Rotation(radians(angle),4,axis)@Matrix.Translation(-V(pivot))
    for o in [o for o in part.children if o.type=='MESH']:
        o.data.transform(t@Matrix.LocRotScale(o.location,o.rotation_euler,None))
        o.location=(0,0,0)
        o.rotation_euler=(0,0,0)
# The bell arm is built raised, then lowered beside the hip.
A=V((-.3,-.06,1.52))
LOW=-128
arm=joint('bell_arm',tuple(A),body)
action(arm,(5,(0,-8,0)),(12,(0,-LOW+9,0)),(15,(0,-LOW-12,0)),(19,(0,-LOW,0)))
h=V((-.74,-.24,1.98))
cord('Bell arm',[A+V((.03,0,-.02)),(-.58,-.14,1.58),h-V((-.05,0,.08))],(.145,.115,.085),amber,13,12)
ball('Bell shoulder',A,(.165,.15,.16),amber,14)
ball('Bell paw',h,(.115,.105,.115),brown,13)
for j in range(3): cord('Finger',[h+V((-.07+.06*j,-.08,.05)),h+V((-.06+.06*j,-.12,.0)),h+V((-.05+.06*j,-.1,-.05))],(.03,.028,.01),claw,6,6)
def bell(z): return h+V((-.02*z,-.02,z))
barrel('Bell handle',bell(.12),.04,.2,brown,(-.04,0,1),10)
b=h+V((-.03,-.02,.2))
loft('Bell',[(b.z,b.x,b.y,.05,.05),(b.z+.04,b.x,b.y,.11,.11),(b.z+.17,b.x,b.y,.145,.145),(b.z+.25,b.x,b.y,.215,.215),(b.z+.28,b.x,b.y,.22,.22)],brass,20)
arc('Bell lip',b+Z*.275,.215,.024,gold,n=24)
barrel('Bell mouth',b+Z*.285,.195,.012,dark,Z,20)
ball('Clapper',b+Z*.31,.055,gold,10)
arc('Bell band',b+Z*.14,.142,.014,dark,n=20)
lay(arm,LOW,A)

H=V((0,.0,1.76))
head=joint('head',tuple(H),body)
action(head,(5,(5,0,0)),(13,(4,-8,0),(0,0,.03)),(19,(4,-6,0),(0,0,.02)))
q=V((0,-.12,2.05))
ball('Narrow skull',q,(.33,.31,.32),amber,24)
for s in sides: ball('Cheek',q+V((s*.17,-.17,-.12)),(.17,.16,.15),honey,16)
cord('Long muzzle',[q+V((0,-.14,-.05)),q+V((0,-.42,-.09)),q+V((0,-.52,-.15))],(.21,.17,.125),honey,12,16)
ball('Cream chin',q+V((0,-.4,-.21)),(.13,.14,.075),cream,14)
ball('Nose',q+V((0,-.62,-.08)),(.105,.065,.07),nose,14)
ball('Nose shine',q+V((-.03,-.675,-.05)),(.028,.012,.013),spark,7)
cord('Open grin',[q+V((-.17,-.43,-.17)),q+V((0,-.62,-.22)),q+V((.17,-.43,-.17))],(.006,.014,.006),ink,11,6)
for s in sides:
    p=q+V((s*.17,-.24,.1))
    ball('Eye patch',p+Y*.045,(.155,.08,.16),cream,14)
    eye(p,.13,pearl,iris,ink,spark,.1,20)
    cord('Lash',[p+V((-.12,-.05,.11)),p+V((0,-.115,.165)),p+V((.12,-.05,.11))],(.01,.026,.01),rust,10,8)
    plume('Brow',[p+V((-s*.1,-.06,.18)),p+V((s*.02,-.09,.225)),p+V((s*.13,-.03,.19))],[.012,.03,.004],.7,brown,8,7)
for k in range(3): plume('Tuft',[q+V((-.05+.05*k,-.05,.28)),q+V((-.09+.08*k,-.1,.38)),q+V((-.13+.12*k,-.13,.4))],[.04,.045,.004],.6,rust if k%2 else amber,7,7)
# Long ears like two signal flags, struck at rest.
for s,key in ((-1,'ear_west'),(1,'ear_east')):
    E=q+V((s*.16,.03,.25))
    ear=joint(key,tuple(E),head)
    DROOP=s*76
    action(ear,(5,(0,s*7,0)),(12,(0,-DROOP-s*8,0)),(19,(0,-DROOP,0)))
    pts=[E-Z*.04,E+V((s*.12,.0,.3)),E+V((s*.1,-.02,.62))]
    plume('Flag ear',pts,[.055,.16,.02],.45,amber,13,9)
    plume('Ear lining',[a-Y*.055 for a in map(V,pts)],[.02,.105,.008],.25,peach,12,7)
    plume('Dark tip',[E+V((s*.108,-.015,.46)),E+V((s*.108,-.02,.55)),E+V((s*.1,-.02,.64))],[.082,.062,.008],.5,brown,7,8)
    lay(ear,DROOP,E)
save()
