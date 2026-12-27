# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Sir Static, a badger quarried rather than born. Square feet apart, a squared
shield on one side and a chipped stone road sign level under the other arm."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *
from random import Random

slug='sir-static'
start(slug,3.92,(0,0,1.62))
root=subject(slug,'Raise the visor',{'W06':['recovered','true']},
             'Stand unmoved while the far span is down, as an untracked static route does. When the primary probe has '
             'recovered and its route is installed again, raise the visor and lift the sign. A repaired bridge alone does not move him.')
stone=col('Granite','8b919b')
light=col('Dressed granite','b6bcc2')
deep=col('Shadow granite','555c69')
seam=col('Mortar','343a47')
fleck=col('Mica','dfe5e6',.1,.08)
black=col('Badger black','20222c')
white=col('Badger white','fff6e4',glow=.1)
grey=col('Badger grey','6f7682')
pearl=col('Porcelain','fff9ee',glow=.2)
iris=col('Slate blue','2f6fae',.2,.18)
ink=col('Lacquer','13141b',.1)
spark=col('Glint','fffbe9',glow=1.2)
nose=col('Nose','2b2129')
wine=col('Surcoat red','a82f3c')
blue=col('Surcoat blue','1f4d78')
gold=col('Gilt','ffca57',.55,.12)
brass=col('Brass','c97b2e',.5)
sand=col('Sign stone','e6c48c')
pale=col('Sign face','fbe3b1',glow=.1)
cut=col('Carved groove','6b4a35')
moss=col('Moss','76a53a')
plume_=col('Plume','d63a38')
rosy=col('Plume light','f2705a')
dice=Random(175)

def slab(name,p,d,mat=stone,r=None,b=.045): return block(name,p,d,mat,b,r)

# Two square plinth feet, well apart.
for s in sides:
    x=s*.56
    slab('Sabaton',(x,-.13,.14),(.6,.86,.28))
    slab('Toe cap',(x,-.5,.13),(.5,.2,.2),light)
    for k in (-1,0,1): line('Sabaton joint',(x+k*.13,-.606,.06),(x+k*.13,-.55,.245),.012,seam,5)
    slab('Greave',(x*.98,.04,.55),(.48,.46,.58),stone)
    slab('Shin plate',(x*.98,-.2,.55),(.34,.09,.46),light,b=.03)
    line('Shin ridge',(x*.98,-.25,.36),(x*.98,-.25,.74),.02,deep,6)
    slab('Knee block',(x*.95,-.17,.86),(.44,.24,.24),light)
    barrel('Knee stud',(x*.95,-.3,.87),.075,.04,gold,Y,8)
    slab('Cuisse',(x*.82,.05,1.02),(.5,.5,.34),deep)
for x,y in [(-.79,-.52),(.83,-.5),(.33,-.54)]:
    for k in range(3): ball('Moss',(x+.05*k-.05,y,.06+.02*(k%2)),(.055,.045,.035),moss,8)

# Split surcoat over a wall of a chest.
for s in sides:
    slab('Surcoat',(s*.27,-.35,1.03),(.53,.09,.66),wine if s<0 else blue,(-.06,0,0),.025)
    line('Surcoat hem',(s*.02,-.415,.725),(s*.53,-.415,.725),.026,gold,6)
    slab('Fauld',(s*.3,-.04,1.29),(.58,.72,.17),deep)
slab('Cuirass',(0,.03,1.67),(1.26,.78,.7),stone,b=.08)
slab('Breast course',(-.29,-.365,1.79),(.55,.11,.32),light,b=.03)
slab('Breast course',(.29,-.365,1.79),(.55,.11,.32),stone,b=.03)
slab('Lower course',(0,-.36,1.5),(.72,.1,.22),light,b=.03)
for s in sides: slab('Side course',(s*.49,-.35,1.5),(.24,.1,.22),deep,b=.025)
for k in range(16):
    x,z=dice.uniform(-.52,.52),dice.uniform(1.42,1.93)
    ball('Mica fleck',(x,-.425,z),(.016,.008,.013),fleck,6)
line('Hairline crack',(.44,-.43,1.94),(.36,-.43,1.83),.009,seam,5)
line('Hairline crack',(.36,-.43,1.83),(.42,-.43,1.72),.008,seam,5,.003)
slab('Belt',(0,-.02,1.385),(1.2,.8,.09),brass,b=.02)
slab('Belt buckle',(0,-.43,1.385),(.2,.07,.16),gold,b=.02)
slab('Gorget',(0,.0,2.05),(.9,.68,.16),deep)
slab('Gorget lip',(0,-.02,2.13),(.8,.62,.06),gold,b=.02)

# Battlement shoulders.
for s in sides:
    x=s*.86
    slab('Pauldron',(x,.02,1.9),(.5,.68,.38),stone,(0,s*.12,0),.07)
    slab('Pauldron band',(x*1.01,.0,1.73),(.52,.72,.08),gold,(0,s*.12,0),.02)
    for k in (-1,0,1): slab('Merlon',(x-s*.01,-.02+k*.23,2.14-.01),(.3,.15,.15),light,(0,s*.12,0),.02)

# Shield side.
cord('Shield arm',[(-.9,.0,1.76),(-1.08,-.12,1.5),(-1.08,-.38,1.36)],(.17,.16,.14),deep,10,8)
p=V((-1.13,-.62,1.33))
slab('Squared shield',p,(.8,.1,1.02),deep,(-.1,0,0),.05)
slab('Shield face',p-Y*.045,(.68,.07,.9),blue,(-.1,0,0),.03)
f=lambda x,z: p+V((x,-.09+z*.1,z))
for a,b in [((-.38,-.49),(.38,-.49)),((.38,-.49),(.38,.49)),((.38,.49),(-.38,.49)),((-.38,.49),(-.38,-.49))]:
    line('Shield frame',f(*a),f(*b),.035,gold,8)
for x in (-.38,.38):
    for z in (-.49,.49): ball('Frame stud',f(x,z)-Y*.02,.052,brass,9)
# Three set stones and a plumb line. His creed is that things stay put.
for x,z,w,mat in [(-.13,-.24,.23,light),(.13,-.24,.23,stone),(0,-.03,.27,light)]:
    slab('Heraldic stone',f(x,z),(w,.05,.17),mat,(-.1,0,0),.02)
line('Plumb line',f(0,.36),f(0,.12),.012,fleck,6)
ball('Plumb bob',f(0,.12)-Y*.01,(.05,.04,.055),gold,10)

# The sign keeps pointing down the primary road, bridge or no bridge.
sign=joint('sign_arm',(.92,.02,1.74))
action(sign,(4,(0,1.5,0),(0,0,-.012)),(11,(0,0,0),(-.02,-.015,.29)),(15,(0,0,0),(-.01,-.01,.225)),(19,(0,0,0),(-.01,-.01,.24)))
cord('Sign arm',[(.92,.0,1.76),(1.08,-.05,1.45),(.95,-.4,1.2),(.72,-.6,1.24)],(.17,.17,.15,.13),stone,12,8)
slab('Vambrace',(.95,-.38,1.215),(.32,.3,.27),light,(0,0,-.6),.04)
c=V((.86,-.55,1.44))
outline=[(-.5,-.16),(-.44,-.05),(-.5,.04),(-.46,.17),(.24,.17),(.24,.3),(.5,.12),(.53,.06),(.66,.0),(.24,-.31),(.24,-.17),(-.12,-.17),(-.17,-.13),(-.23,-.17)]
plaque('Stone sign',[(c.x+x,c.z+z) for x,z in outline],c.y,.17,sand,.022)
plaque('Sign face',[(c.x+x*.86+.012,c.z+z*.76) for x,z in outline],c.y-.09,.03,pale)
for k in range(3): line('Carved groove',c+V((-.27+.14*k,-.11,-.075)),c+V((-.21+.14*k,-.11,.075)),.019,cut,6)
line('Carved arrow',c+V((.13,-.11,0)),c+V((.44,-.11,0)),.017,cut,6)
for s in sides: line('Carved barb',c+V((.44,-.11,0)),c+V((.32,-.11,s*.1)),.017,cut,6)
for x,z in [(-.44,.13),(-.4,.19),(-.33,.18)]: ball('Sign moss',c+V((x,-.05,z)),(.055,.05,.035),moss,8)
for k in range(4): slab('Stone finger',c+V((-.36+.115*k,-.1,-.19)),(.1,.13,.12),light,(0,0,0),.025)
slab('Stone thumb',c+V((-.38,-.1,.17)),(.12,.13,.13),light,(0,-.3,0),.03)

# A real badger looks out of the helmet.
head=joint('head',(0,.0,2.1))
action(head,(4,(1.5,0,0),(0,0,-.01)),(11,(-4,3,6),(0,0,.02)),(19,(4,4,7),(0,-.01,.0)))
q=V((0,-.1,2.52))
loft('Badger head',[(2.12,0,-.1,.3,.27),(2.24,0,-.11,.49,.4),(2.45,0,-.1,.57,.45),(2.68,0,-.07,.54,.43),(2.85,0,-.04,.42,.36)],white,26,.85)
for s in sides:
    plume('Black stripe',[q+V((s*.1,-.52,-.1)),q+V((s*.2,-.5,.02)),q+V((s*.32,-.4,.16)),q+V((s*.38,-.2,.36))],[.05,.125,.17,.1],.5,black,14,10)
    p=q+V((s*.225,-.415,.045))
    eye(p,.143,pearl,iris,ink,spark,s*.05+.05,20)
    cord('Stern lid',[p+V((-s*.14,-.06,.085)),p+V((0,-.125,.19)),p+V((s*.15,-.05,.135))],(.012,.038,.012),grey,10,8)
    cord('Lower lid',[p+V((-.115,-.07,-.07)),p+V((0,-.115,-.145)),p+V((.115,-.07,-.07))],(.006,.016,.006),grey,10,6)
    for k in range(4):
        a=q+V((s*(.5-.03*k),-.2-.03*k,-.03-.1*k))
        plume('Cheek ruff',[a,a+V((s*.13,-.02,-.03)),a+V((s*.19,-.01,-.13))],[.07,.09,.004],.6,[white,grey][k%2],8,7)
    ball('Jowl',q+V((s*.13,-.5,-.215)),(.16,.15,.12),white,16)
    for j in range(2): cord('Whisker',[q+V((s*.23,-.59,-.21-.05*j)),q+V((s*.37,-.61,-.2-.08*j)),q+V((s*.5,-.55,-.24-.1*j))],(.007,.006,.002),black,8,5)
cord('White blaze',[q+V((0,-.4,.25)),q+V((0,-.55,.02)),q+V((0,-.66,-.14))],(.09,.1,.1),white,12,12)
ball('Snout',q+V((0,-.67,-.125)),(.115,.08,.08),nose,14)
ball('Snout shine',q+V((-.03,-.737,-.09)),(.028,.012,.013),spark,7)
cord('Set jaw',[q+V((-.2,-.56,-.27)),q+V((-.08,-.645,-.31)),q+V((.08,-.645,-.31)),q+V((.2,-.56,-.265))],(.007,.013,.013,.007),ink,12,6)
ball('Chin',q+V((0,-.47,-.345)),(.17,.12,.075),white,12)
# Castle helm, open face.
for s in sides:
    slab('Cheek guard',q+V((s*.56,-.1,.0)),(.13,.4,.55),stone,(0,s*.05,0),.04)
    line('Guard edge',q+V((s*.575,-.315,-.25)),q+V((s*.575,-.315,.25)),.026,gold,6)
    ball('Round ear',q+V((s*.55,.1,.36)),(.14,.09,.15),black,13)
    ball('Ear tip',q+V((s*.56,.03,.38)),(.09,.05,.09),white,11)
loft('Helm',[(2.76,0,-.03,.61,.5),(2.86,0,-.03,.62,.51),(2.98,0,-.01,.58,.47),(3.02,0,0,.5,.41)],stone,26,.72)
loft('Helm band',[(2.76,0,-.03,.63,.52),(2.82,0,-.03,.635,.525)],gold,26,.72)
for k in range(8):
    a=tau*(k+.5)/8
    slab('Helm merlon',(.44*cos(a),.0+.34*sin(a),3.07),(.19,.14,.16),light if k%2 else stone,(0,0,a+pi/2),.02)
plume('Stiff plume',[(.05,.12,2.98),(.05,.14,3.14),(-.32,.16,3.16),(-.66,.18,2.93)],[.06,.1,.12,.01],.6,plume_,14,9)
plume('Plume light',[(.05,.05,3.0),(.03,.06,3.11),(-.28,.08,3.11),(-.55,.1,2.98)],[.02,.045,.05,.004],.5,rosy,12,7)
# A larger face reads from the road. The hinge moves with it.
K,P=1.1,V((0,-.1,2.1))
def grow(part):
    for o in part.children:
        if o.type=='MESH':
            for v in o.data.vertices: v.co*=K
            o.location=P+(o.location-P)*K
grow(head)
visor=joint('visor',tuple(P+(V((0,-.05,2.8))-P)*K),head)
action(visor,(4,(2,0,0)),(10,(-26,0,0)),(13,(-21,0,0)),(19,(-24,0,0)))
rim=[]
for i in range(17):
    a=pi*1.04+pi*.92*i/16
    rim.append(((.66*cos(a),-.05+.6*sin(a)),(.68*cos(a),-.05+.65*sin(a))))
top=[V((x,y,2.88)) for (x,y),_ in rim]
low=[V((x,y,2.73-.045*sin(pi*i/16))) for i,(_,(x,y)) in enumerate(rim)]
mesh('Visor',top+low,[(i,i+1,i+18,i+17) for i in range(16)],light,smooth=True)
sweep('Visor brow',top,.028,stone,7)
sweep('Visor lip',low,.03,gold,7)
for k in range(5):
    i=4+2*k
    a,b=top[i].lerp(low[i],.3),top[i].lerp(low[i],.78)
    line('Visor slot',a-Y*.012,b-Y*.012,.02,seam,6)
for s in sides: barrel('Visor hinge',(s*.655,-.05,2.8),.085,.06,brass,X,12)
grow(visor)
save()
