# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
"""Twelve mill-pond instruments for Ripley's Crooked Creek."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from workshop import *
assert room=='W07'

pad=col('Lily pad','4f9d4a')
vein=col('Lily vein','b7dd6a',0,.12)
bloom=col('Water lily','ffb3a0',0,.12)
reed=col('Split reed','c9a24f')
wicker=col('Willow wicker','a9653a')
foam=col('Mill foam','c9fff0',.05,.3)
ink2=col('Poison ink','5b2a86',.14,.12)
swan=col('Raft pine','b98154')


def ringed(name,p,r,t,m,n=20,h=None):
    return arc(name,p,r,t,m,n=n,h=h)


def lobe(p,r,h,m,finish):
    """A small roofed cottage with one lit window."""
    p=V(p)
    block('Cottage',p+Z*h*.5,(r,r*.8,h),m,.016)
    board('Cottage gable',[(p.x-r*.62,p.z+h),(p.x+r*.62,p.z+h),(p.x,p.z+h+r*.62)],p.y,r*.92,finish,.012)
    block('Cottage light',p+V((0,-r*.41,h*.52)),(r*.26,.03,h*.36),fire,.004)


prop('sixteenth-lily-pad','A notched pad hinges over a coil. Fifteen ivory studs and one red stud count the rim. The room mount carries the whole platform down.')
barrel('Spring seat',(0,0,.05),.46,.1,iron,n=16)
sweep('Submerged spring',[(.32*cos(i*.62),.32*sin(i*.62),.1+.0062*i) for i in range(34)],.026,steel,6)
notch=[(1.08*cos(a),.87*sin(a)) for a in [2.02+k*(tau-.42)/22 for k in range(23)]]+[(.0,.12)]
board('Lily platform',notch,.36,.1,pad,.018,'Z')
board('Lily upper leaf',[(x*.9,y*.9) for x,y in notch],.42,.03,leaf,0,'Z')
for k in range(9):
    a=2.2+k*(tau-.8)/8
    line('Lily vein',(0,.05,.44),(.86*cos(a),.69*sin(a),.44),.018,vein,5,.008)
for k in range(16):
    a=-pi/2+(k-15)*(tau-.75)/16*1.0
    p=V((1.02*cos(a),.82*sin(a),.44))
    barrel('Count stud',p,.085 if k==15 else .058,.09,red if k==15 else ivory,n=10)
block('Rim plaque',(0,-.858,.31),(.44,.06,.24),teal,.014)
digit('16',0,-.905,.31,.17,paper)
barrel('Pad hinge',(0,.82,.33),.07,.62,brass,X,12)
for s in sides: block('Hinge knuckle',(s*.36,.83,.17),(.12,.16,.34),iron,.012)
for k in range(8):
    a=k*tau/8
    c=V((.62,.42,.5))
    line('Lily petal',c,c+V((.22*cos(a),.17*sin(a),.26)),.085,bloom if k%2 else paper,6,.014)
ball('Lily heart',(.62,.42,.62),.09,gold,8)

prop('creek-whisper-pipes','One reed boot forks at a brass diverter. Three curled mouths carry one, two and three collars.')
barrel('Pipe boot',(0,0,.08),.42,.16,iron,n=14)
barrel('Boot collar',(0,0,.2),.27,.1,gold,n=14)
barrel('Stem reed',(0,0,.56),.17,.7,reed,n=12)
for z in (.42,.68): barrel('Stem joint',(0,0,z),.19,.045,oak,n=12)
barrel('Diverter drum',(0,0,1.0),.27,.36,teal,Y,18)
ring('Diverter rim',(0,-.19,1.0),.25,.032,gold,20)
beam('Diverter handle',(-.05,-.23,.94),(.13,-.23,1.16),.06,.05,red,.01)
rivet((0,-.25,1.0),.05,glint)
for i,(x,z) in enumerate(((-.5,1.68),(0,2.09),(.5,1.86))):
    path=[V((x*.36,0,1.12)),V((x*.75,.02,1.34)),V((x,.05,z-.3)),V((x,.02,z-.06)),V((x,-.12,z+.02))]
    sweep('Reed pipe',path,[.1,.105,.11,.115,.13],reed,10)
    for k in range(i+1): barrel('Voice collar',(x,.05,z-.36+k*.085),.135,.04,(copper,jade,ruby)[i],n=12)
    barrel('Whisper mouth',(x,-.23,z+.05),.13,.2,(copper,jade,ruby)[i],F,16,.225)
    barrel('Mouth dark',V((x,-.23,z+.05))+F*.102,.19,.012,ink,F,16)
    arc('Mouth lip',V((x,-.23,z+.05))+F*.105,.21,.022,gold,u=X,v=U,n=18)
for s in sides: line('Pipe stay',(s*.14,.0,1.3),(s*.42,.03,1.56),.022,iron,6)

prop('lost-village-watermill','A plank tributary with lift-out pegs feeds a toy wheel. Three lit cottages wait at the end of the wet road.')
block('Mill bank',(0,.08,.12),(2.62,1.44,.24),grout,.04)
block('Mill turf',(.3,.16,.27),(1.92,1.18,.09),moss,.03)
for x,y,r,h,m,t in ((.24,.3,.5,.72,stone,ruby),(.78,.36,.56,1.12,ivory,teal),(1.08,-.16,.42,.52,honey,rust)):
    lobe((x,y,.3),r,h,m,t)
c=V((-.62,-.3,.98))
for s in sides:
    beam('Wheel trestle',(c.x-.42,c.y+s*.2+.12,.2),(c.x,c.y+s*.2+.12,.98),.09,.09,oak)
    beam('Wheel trestle',(c.x+.42,c.y+s*.2+.12,.2),(c.x,c.y+s*.2+.12,.98),.09,.09,oak)
ring('Mill rim',c-Y*.12,.6,.045,honey,24)
ring('Mill rim',c+Y*.12,.6,.045,honey,24)
for k in range(12):
    a=k*tau/12
    v=X*cos(a)+Z*sin(a)
    if k%2==0: line('Mill spoke',c-Y*.12,c-Y*.12+v*.6,.03,oak,6)
    block('Mill bucket',c+v*.64,(.2,.34,.05),copper if k%2 else honey,.008,(0,-a,0))
disk('Mill hub',c-Y*.1,.13,gold,.32,14)
disk('Mill hub pin',c-Y*.28,.06,red,.05,10)
# The removable flume stands on two pegs above the bank.
for s in sides: beam('Flume wall',(-1.26,.1+s*.13,2.12),(.72,.1+s*.13,1.86),.05,.17,oak,.008)
beam('Flume floor',(-1.26,.1,2.05),(.72,.1,1.79),.24,.04,ebony)
beam('Flume water',(-1.24,.1,2.12),(.7,.1,1.86),.2,.03,aqua)
for x,z in ((-1.02,2.0),(.5,1.78)):
    line('Flume leg',(x,.1,.2),(x,.1,z),.05,oak,8)
    line('Lift-out peg',(x,-.1,z+.03),(x,.3,z+.03),.045,red,8)
    ring('Peg pull',(x,-.14,z+.03),.07,.018,gold,12)
sweep('Tributary fall',[(-1.2,.0,2.07),(-1.23,-.2,1.9),(-1.16,-.28,1.5),(-1.1,-.3,1.1)],[.07,.075,.06,.04],foam,8)
for i in range(4): ball('Fall spray',(-1.12+.08*i,-.46,.3+.05*(i%2)),(.09,.07,.06),foam,8)
star('Village star',.78,.06,1.78,.09,glint)
line('Village mast',(.78,.1,1.7),(.78,.1,2.5),.025,ebony,6)
board('Village pennant',[(.78,2.5),(1.22,2.38),(.78,2.26)],.1,.03,red)

prop('stale-message-skiff','A folded paper hull. Its pleated sail covers half of a round token, so the sending turn cannot be read.')
for s in sides:
    verts=[(-.98,0,.52),(-.52,0,0),(.5,0,0),(.98,0,.6),(.46,s*.42,.36),(-.46,s*.42,.33)]
    mesh('Paper hull',verts,[(0,1,5),(1,2,4,5),(2,3,4)] if s<0 else [(5,1,0),(5,4,2,1),(4,3,2)],paper if s<0 else ivory)
    line('Paper gunwale',(-.98,0,.52),(-.46,s*.42,.33),.022,red,6)
    line('Paper gunwale',(-.46,s*.42,.33),(.46,s*.42,.36),.022,red,6)
    line('Paper gunwale',(.46,s*.42,.36),(.98,0,.6),.022,red,6)
for x in (-.3,0,.3): line('Hull crease',(x,-.415,.33),(x*.9,-.05,.03),.01,rust,5)
block('Skiff deck',(0,0,.31),(.86,.6,.03),honey,.008)
line('Skiff mast',(-.02,.04,.3),(-.02,.04,1.44),.032,oak,8)
disk('Hidden round token',(.17,.03,.86),.3,brass,.05,24)
ring('Token rim',(.17,-.0,.86),.28,.025,gold,24)
for k in range(12):
    a=k*tau/12
    if cos(a)>-.2: line('Token tick',(.17+.2*cos(a),-.005,.86+.2*sin(a)),(.17+.25*cos(a),-.005,.86+.25*sin(a)),.012,ink,5)
for k in range(5):
    x=-.7+k*.17
    top=1.36-.05*abs(k-4)
    base=.42+.03*(4-k)
    mesh('Folded sail',[(x,-.06-.09*(k%2),base),(x+.17,-.06-.09*((k+1)%2),base-.02),(x+.17,-.06-.09*((k+1)%2),top),(x,-.06-.09*(k%2),top-.24+.05*k)],[(0,1,2,3)],(water,teal)[k%2])
line('Sail yard',(-.72,-.1,1.12),(.16,-.1,1.37),.028,oak,7)
line('Sail boom',(-.72,-.1,.52),(.16,-.1,.42),.026,oak,7)
sweep('Mooring line',[(.9,-.02,.52),(.8,-.3,.3),(.62,-.46,.12)],.018,gold,6)

prop('horizon-shutter','A twin frame. Slats on the supplying side lie shut beneath an inbound arrow. The other side stays open to the creek.')
block('Shutter foot',(0,.0,.05),(1.6,.74,.1),iron,.018)
for x in (-.74,0,.74): block('Shutter stile',(x,.05,.57),(.1,.16,.98),brass,.014)
for z in (.13,1.07): block('Shutter rail',(0,.05,z),(1.58,.18,.1),brass,.014)
block('Open water',(-.37,.12,.6),(.64,.02,.84),aqua)
block('Closed dark',(.37,.12,.6),(.64,.02,.84),ink)
for i in range(6):
    block('Closed slat',(.37,-.0,.235+i*.145),(.62,.035,.16),ruby if i%2 else oak,.008,(-.18,0,0))
    block('Open slat',(-.37,-.0,.235+i*.145),(.62,.17,.028),honey,.006,(.12,0,0))
line('Slat rod',(.37,-.06,.2),(.37,-.06,1.0),.018,gold,6)
line('Slat rod',(-.37,-.1,.2),(-.37,-.1,1.0),.018,gold,6)
board('Supplier arrow',[(.68,.54),(.4,.54),(.4,.43),(.12,.62),(.4,.81),(.4,.7),(.68,.7)],-.1,.035,paper,.006)
line('Return bar',(.21,-.14,.42),(.21,-.14,.82),.032,red,7)
for s in sides: rivet((s*.74,-.045,1.07),.035,glint)

prop('poison-inkpot','Three joined glass lobes and one brass nib cut as the unreachable number.')
barrel('Inkpot tray',(0,0,.04),.54,.08,iron,n=22).scale.y=.7
barrel('Tray rim',(0,0,.09),.52,.03,gold,n=22).scale.y=.7
for i,(x,y) in enumerate(((-.27,.02),(.27,.02),(0,-.13))):
    ball('Ink lobe',(x,y,.3),(.24,.22,.23),ink2 if i<2 else ruby,14)
    ball('Lobe shine',(x-.08,y-.19,.39),(.05,.025,.06),glint,8)
barrel('Ink throat',(0,.0,.52),.15,.16,brass,n=14,end=.19)
barrel('Ink surface',(0,.0,.605),.16,.012,ink,n=14)
board('Numeral nib',[(0,.47),(.1,.62),(.3,.78),(.27,1.03),(.15,1.11),(-.15,1.11),(-.27,1.03),(-.3,.78),(-.1,.62)],-.02,.06,gold,.012)
line('Nib slit',(0,-.056,.53),(0,-.056,.7),.011,ink,5)
digit('16',0,-.062,.89,.24,ink)
line('Ink drip',(-.17,-.33,.42),(-.17,-.35,.2),.022,ink2,7,.04)

prop('round-paddle','Eight broad boards on one spindle. A single brass crank steps them. A table clasp grips the landing.')
c=V((0,.02,1.26))
block('Clasp jaw',(0,.12,.05),(1.46,.94,.1),iron,.02)
for s in sides:
    beam('Paddle stand',(s*.66,.36,.1),(s*.08,.3,1.26),.12,.11,oak,.016)
    beam('Paddle stand',(s*.66,-.02,.1),(s*.3,.3,.76),.07,.07,brass)
    line('Clasp screw',(s*.58,-.24,.06),(s*.58,-.24,.46),.045,steel,8)
    block('Clasp thumb',(s*.58,-.24,.48),(.24,.05,.08),gold,.012)
    barrel('Clasp pad',(s*.58,-.24,.12),.1,.05,red,n=12)
barrel('Paddle spindle',c+F*-.05,.17,.56,brass,F,14)
for r,t,m in ((.88,.045,honey),(.5,.035,gold)): arc('Paddle rim',c,r,t,m,u=X,v=U,n=32)
for k in range(8):
    a=k*tau/8+.2
    v=X*cos(a)+U*sin(a)
    w=-X*sin(a)+U*cos(a)
    line('Paddle spoke',c+v*.16,c+v*.8,.04,oak,6)
    q=[c+v*r+w*b+F*f for f in (-.06,.06) for r,b in ((.72,-.11),(1.12,-.18),(1.12,.18),(.72,.11))]
    mesh('Paddle board',q,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],teal if k%2 else copper)
    line('Board batten',c+v*1.02-w*.13+F*.075,c+v*1.02+w*.13+F*.075,.018,paper,5)
barrel('Paddle hub',c+F*.1,.24,.1,teal,F,20)
arc('Hub ring',c+F*.16,.22,.024,gold,u=X,v=U,n=20)
a,b=c+F*.2,c+F*.2-X*.36-U*.3
line('Single crank',a,b,.045,gold,8)
line('Crank handle',b,b+F*.24,.06,red,10)

prop('garbage-basket-buoy','A cork ring carries a willow basket. Its split floor hangs from a notched delay catch, half open above the water.')
for k in range(12):
    a=k*tau/12
    barrel('Cork float',(.58*cos(a),.52*sin(a),.13),.13,.3,red if k%3==0 else ivory,(-sin(a),cos(a),0),10)
line('Float cross',(-.56,0,.2),(.56,0,.2),.03,iron,6)
line('Float cross',(0,-.5,.2),(0,.5,.2),.03,iron,6)
for k in range(4):
    a=k*pi/2+pi/4
    line('Basket stay',(.56*cos(a),.5*sin(a),.2),(.44*cos(a),.4*sin(a),1.78),.03,steel,7)
rad=lambda z:.4+.13*(z-.78)/.6
for j in range(6):
    z=.8+j*.11
    ringed('Woven band',(0,0,z),rad(z),.045,wicker if j%2 else reed,18,rad(z)*.88)
for k in range(18):
    a=k*tau/18
    line('Willow stave',(.41*cos(a),.36*sin(a),.76),(.56*cos(a),.49*sin(a),1.42),.02,oak if k%2 else honey,5)
ringed('Basket lip',(0,0,1.42),.55,.05,gold,22,.485)
for k in range(4): ball('Spent paper',(-.24+.16*k,-.06+.1*(k%2),1.4),(.15,.13,.11),paper if k%2 else ivory,7)
for s in sides:
    board('Drop floor',[(s*.03,.7),(s*.35,.48),(s*.35,.44),(s*.03,.66)],0,.5,copper,.006)
    line('Floor hinge',(s*.36,-.26,.47),(s*.36,.26,.47),.03,gold,7)
arc('Delay quadrant',(0,-.52,1.02),.23,.03,brass,.25,2.9,X,Z,14)
for k in range(5):
    a=.35+k*.6
    line('Delay notch',(.19*cos(a),-.54,1.02+.19*sin(a)),(.28*cos(a),-.54,1.02+.28*sin(a)),.018,ink,5)
line('Delay catch',(0,-.56,1.02),(-.14,-.56,1.2),.028,red,6)
line('Delay cord',(0,-.54,1.0),(0,-.3,.68),.014,ivory,5)
barrel('Buoy roof',(0,0,1.86),.52,.26,teal,n=12,end=.1)
barrel('Buoy eave',(0,0,1.73),.53,.04,gold,n=12)
barrel('Silent bell',(0,0,1.62),.15,.18,brass,n=12,end=.07)
line('Buoy staff',(0,0,1.95),(0,0,2.14),.03,gold,8)
ball('Buoy lamp',(0,0,2.15),.055,amber,8)

prop('speedboat-decoy','A needle hull shows three route flags. The blunt log raft moored beside it shows just one.')
sections=[(-1.42,.3,.16,.52),(-.7,.34,.05,.56),(.3,.29,.04,.6),(1.05,.15,.16,.68),(1.62,.015,.56,.74)]
verts=[]
for x,w,lo,hi in sections:
    verts.extend([(x,.24-w,hi),(x,.24-w*.62,lo),(x,.24+w*.62,lo),(x,.24+w,hi)])
faces=[tuple(range(3,-1,-1)),tuple(range(len(verts)-4,len(verts)))]
for i in range(len(sections)-1):
    a=i*4
    faces.extend((a+k,a+(k+1)%4,a+4+(k+1)%4,a+4+k) for k in range(4))
mesh('Needle hull',verts,faces,red)
for i in range(len(sections)-1):
    (x,w,lo,hi),(u,q,l2,h2)=sections[i:i+2]
    line('Speed stripe',(x,.215-w*.88,hi-.11),(u,.215-q*.88,h2-.11),.028,paper,6)
sweep('Hull rail',[(x,.24-w,hi) for x,w,lo,hi in sections],.022,gold,6)
ball('Cockpit',(-.28,.24,.62),(.42,.2,.17),ink,14)
ball('Wind glass',(.02,.24,.68),(.24,.17,.2),aqua,12)
board('Tail fin',[(-1.42,.55),(-1.02,.55),(-1.3,1.06),(-1.5,1.06)],.24,.06,teal,.008)
for s in sides: barrel('Exhaust',(-1.5,.24+s*.13,.42),.07,.24,copper,X,10)
line('Flag mast',(-.72,.24,.6),(-.72,.24,1.5),.024,brass,7)
for i in range(3): board('Hop flag',[(-.72,1.5-i*.21),(-.3,1.41-i*.21),(-.72,1.32-i*.21)],.24,.026,(gold,ivory,gold)[i])
for i in range(5): barrel('Raft log',(.35,-.66+i*.115,.09),.09,1.15+.1*(i%2),swan if i%2 else honey,X,10)
for x in (0,.7): line('Raft lashing',(x,-.7,.18),(x,-.18,.18),.026,ivory,6)
line('Raft mast',(.78,-.44,.14),(.78,-.44,.98),.026,oak,7)
board('Hop flag',[(.78,.98),(1.16,.89),(.78,.8)],-.44,.026,gold)
block('Raft crate',(.2,-.44,.29),(.26,.24,.2),oak,.012)
sweep('Mooring rope',[(-.1,-.3,.2),(-.3,-.22,.3),(-.45,-.08,.42)],.018,ivory,6)

prop('broadcast-duck-call','A banded reed call blows across a shallow bowl. Ripples run to every notch around the rim.')
block('Call foot',(-.02,.04,.05),(1.0,.76,.1),iron,.018)
line('Call post',(-.3,.1,.08),(-.3,.1,.62),.07,brass,10)
a,b=V((-.82,.14,.66)),V((.04,.06,.98))
line('Call barrel',a,b,.12,oak,14,.17)
d=(b-a).normalized()
for t,m in ((.2,gold),(.48,teal),(.62,gold),(.95,brass)):
    barrel('Call band',a.lerp(b,t),.13+.05*t,.06,m,d,14)
line('Reed mouthpiece',a-d*.02,a+d*.16,.055,ivory,10,.085)
ball('Duck crown',a.lerp(b,.8)+V((0,0,.24)),(.19,.17,.17),jade,12)
line('Duck bill',a.lerp(b,.8)+V((.14,-.06,.22)),a.lerp(b,.8)+V((.36,-.1,.18)),.06,amber,8,.045)
for s in (-1,): ball('Duck eye',a.lerp(b,.8)+V((.07,-.15,.29)),(.035,.03,.045),ink,8)
q=V((.385,-.06,.72))
barrel('Scatter bowl',q,.2,.24,copper,F,22,.45)
barrel('Scatter face',q+F*.125,.42,.02,teal,F,22)
for r in (.12,.23,.34): arc('Scatter ripple',q+F*.145,r,.018,foam,u=X,v=U,n=22)
arc('Scatter rim',q+F*.13,.435,.036,gold,u=X,v=U,n=24)
for k in range(8):
    t=k*tau/8
    barrel('Listener notch',q+F*.15+(X*cos(t)+U*sin(t))*.42,.05,.05,red,F,8)
beam('Bowl neck',(.36,.12,.1),(.4,.06,.62),.09,.09,brass)

prop('maskless-mail-stencil','A tin route form above the packet window. Two cut fields flank a wide blank margin where no mask is carried.')
lean=(-.06,0,0)
E=V((0,sin(.06),cos(.06)))
N=V((0,-cos(.06),sin(.06)))
at=lambda x,u,d=0:V((x,.44,.57))+E*u+N*d
block('Stencil tray',(0,-.02,.05),(1.92,.94,.1),iron,.016)
block('Stencil felt',(0,-.02,.105),(1.78,.8,.02),teal)
block('Tin form',at(0,0),(1.84,.035,.98),ivory,.012,lean)
for u in sides: block('Rolled tin edge',at(0,u*.485),(1.9,.07,.05),edge,.012,lean)
for s in sides: block('Rolled tin edge',at(s*.92,0),(.05,.07,.98),edge,.012,lean)
for x,w in ((-.55,.5),(.68,.3)):
    block('Pierced field',at(x,.29,.022),(w,.012,.3),ink,.004,lean)
    for k in range(3 if x<0 else 1): block('Stencil bridge',at(x+(k-1)*.12 if x<0 else x,.29,.032),(.024,.014,.31),ivory,0,lean)
for k in range(7):
    for u in (.2,.42): block('Blank margin tick',at(-.17+k*.095,u,.026),(.055,.012,.024),red,0,lean)
for s in sides:
    rivet(at(s*.85,.41,.03),.03,gold)
    beam('Stencil stay',(s*.8,.3,.1),(s*.8,.4,.62),.05,.05,brass)
for k in range(5): block('Punched tin slug',(-.6+k*.3,-.42+.05*(k%2),.125),(.13,.06,.03),edge if k%2 else gold,.006,(0,0,.4*(k-2)))
line('Stencil brush',(.5,-.4,.14),(.86,-.34,.17),.028,oak,8)

prop('vegetable-chandelier','A woven basket of turnips. Five wicks descend round its ring in even steps.')
ball('Root tassel',(0,0,.09),(.07,.07,.09),red,8)
line('Basket finial',(0,0,.12),(0,0,.3),.05,gold,8,.12)
for j in range(5):
    t=j/4
    r=.3+.52*sin(t*pi/2)
    ringed('Basket weave',(0,0,.28+.36*t),r,.05,wicker if j%2 else reed,22,r*.62)
for k in range(16):
    a=k*tau/16
    path=[V(((.26+.54*sin(t*pi/2))*cos(a),(.26+.54*sin(t*pi/2))*.62*sin(a),.27+.38*t)) for t in (0,.35,.7,1)]
    sweep('Basket stave',path,.02,oak,5)
ringed('Wick ring',(0,0,.84),.98,.065,brass,28,.58)
ringed('Wick ring trim',(0,0,.9),.98,.026,gold,28,.58)
for k in range(8):
    a=k*tau/8+.2
    line('Ring stay',(.8*cos(a),.5*sin(a),.65),(.97*cos(a),.57*sin(a),.83),.026,gold,6)
for x,y,z,r in ((-.42,-.12,.78,.2),(0,-.22,.8,.23),(.42,-.1,.78,.2),(-.2,.16,.9,.2),(.22,.16,.92,.21),(0,-.02,1.02,.2)):
    ball('Turnip',(x,y,z),(r,r*.9,r*.92),ivory,12)
    ball('Turnip crown',(x,y,z+r*.42),(r*.86,r*.78,r*.56),ruby,12)
    for k in sides: line('Turnip leaf',(x,y,z+r*.8),(x+k*.09,y,z+r*.8+.22),.022,leaf,5,.05)
for k in range(5):
    a=pi+.22+k*(pi-.44)/4
    x,y=.98*cos(a),.58*sin(a)
    h=.62-.11*k
    barrel('Wick cup',(x,y,.94),.1,.07,gold,n=12)
    barrel('Stepped wick',(x,y,.96+h/2),.055,h,paper,n=10)
    ball('Wick flame',(x,y,1.05+h),(.05,.05,.1),fire,8)
save()
