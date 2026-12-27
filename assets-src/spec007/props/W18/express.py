# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
"""Fourteen platform machines for the Legendary Label Express."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
props=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(props),str(props/'W13'),str(props/'W17')]
from depot import *
assert room=='W18'

prop('stacking-luggage-lift','Two equal trunks carry the same 10 on their outer ends, clear of both travellers at Montgomery. Spring clips stand open above and one catch waits below. The room owns the ticks and the refusal bar.')
bed(2.34,1.22,.08)
for y in (-.42,.42):
    for s in sides:
        line('Scissor arm',(-s*.96,y,.11),(s*.96,y,.52),.042,pewter,7)
        ball('Scissor foot',(-s*.96,y,.12),.06,brass,7)
        ball('Scissor head',(s*.96,y,.51),.05,gold,7)
    disk('Scissor pin',(0,y-.04,.315),.07,gold,.06,10)
block('Lift platform',(0,0,.58),(2.34,1.2,.07),brass,.014)
for s in sides:
    m=crimson if s<0 else cobalt
    x=s*.585
    block('Trunk',(x,.02,.9),(1.13,.94,.57),m,.035)
    block('Trunk lid',(x,.02,1.22),(1.15,.96,.08),m,.024)
    for z in (.65,.86): line('Trunk seam',(x-.55,-.47,z),(x+.55,-.47,z),.016,gold,6)
    # Both number tags stay above the travellers and below the room's ticks.
    y=plaque(s*.95,-.475,1.09,.38,.27,pearl,d=.05)
    for text,dx in (('1',-.1),('0',.065)): word(text,s*.95+dx,y,1.09,.24,ink,.105)
    line('Leather strap',(s*.5,-.475,.63),(s*.5,-.475,1.24),.03,walnut,6)
    block('Trunk lock',(s*.24,-.47,1.1),(.18,.05,.15),gold,.01)
    ball('Lock pin',(s*.24,-.5,1.085),.026,ink,6)
    for q in sides:
        # Open spring clip over each end of the trunk.
        k=x+q*.44
        coil('Clip spring',(k,.3,1.29),Z,.05,.1,3,.013,pewter,8)
        sweep('Spring clip',[(k,.34,1.27),(k,.26,1.36),(k,.08,1.36),(k,-.06,1.3)],.026,gold,6)
block('Bottom catch',(0,-.605,.42),(.18,.05,.3),red,.012)
line('Catch hook',(-.12,-.6,.26),(.12,-.6,.26),.03,pewter,6)

prop('conductors-swap-flywheel','Six equal blank tags ride one treadle wheel. A clip arm holds the outermost of three blank tags. Both arrows are equal and no label number is shown.')
bed(1.9,1.15,.12)
c=V((.0,.06,1.42))
for s in sides:
    beam('Flywheel stand',(s*.6,.34,.12),(s*.08,.34,1.42),.12,.12,iron,.014)
barrel('Flywheel axle',c+Y*.18,.1,.42,brass,Y,14)
ring('Flywheel rim',c,.72,.07,crimson,34)
ring('Rim light',c-Y*.06,.72,.022,gold,34)
for i in range(6):
    a=pi/2+i*tau/6
    v=X*cos(a)+Z*sin(a)
    line('Wheel spoke',c,c+v*.7,.042,brass,8,.032)
    p=c+v*.76-Y*.09
    block('Carousel tag',p,(.3,.035,.22),stamped,.012)
    line('Tag stripe',p-Y*.022-X*.1,p-Y*.022+X*.1,.014,amberglow,5)
    ball('Tag peg',p-Y*.03+Z*.07,.026,ink,6)
disk('Swap dial',c-Y*.06,.3,navy,.1,24)
ring('Swap dial rim',c-Y*.11,.29,.026,gold,24)
for s in sides:
    z=c.z+s*.085
    line('Swap arrow',(-s*.17,c.y-.13,z),(s*.09,c.y-.13,z),.024,pearl,6)
    line('Swap arrowhead',(s*.07,c.y-.13,z),(s*.19,c.y-.13,z),.062,pearl,6,.004)
for j in range(3): block('Stacked tag',(0,.05-.06*j,2.22),(.36,.03,.26),(cobalt,crimson,stamped)[j],.012)
sweep('Outer tag clip',[(.6,.1,1.96),(.62,-.05,2.2),(.4,-.13,2.34),(.18,-.13,2.3)],.028,pewter,7)
ball('Clip jaw',(.16,-.13,2.28),.05,gold,8)
beam('Treadle',(-.62,-.36,.2),(.3,-.36,.26),.3,.06,cedar,.012)
line('Pitman rod',(.28,-.3,.27),(.42,-.02,.98),.026,pewter,7)
ball('Pitman joint',(.42,-.02,1.0),.05,gold,8)

prop('penultimate-claw','Two iron arms close under three stencil frames. The first two hold the same plain plate and the third is empty. No label is printed.')
barrel('Claw crown',(0,.12,2.22),.2,.36,iron,n=18)
barrel('Crown rim',(0,.12,2.05),.27,.08,gold,n=18)
barrel('Crown rim',(0,.12,2.4),.23,.06,gold,n=18)
block('Claw yoke',(0,.05,1.93),(1.2,.4,.2),crimson,.03)
rivets([(x,-.17,1.93) for x in (-.48,-.24,0,.24,.48)],.032)
for s in sides:
    p=[(s*.56,.02,1.86),(s*.79,.0,1.45),(s*.76,-.02,.95),(s*.56,-.05,.48),(s*.27,-.08,.12)]
    sweep('Pincer arm',p,[.1,.115,.11,.09,.055],pewter,10)
    sweep('Pincer spine',[V(q)-Y*.1 for q in p[:4]],.026,iron,5)
    disk('Pincer hinge',(s*.57,-.12,1.86),.13,brass,.12,14)
    disk('Hinge bolt',(s*.57,-.19,1.86),.06,gold,.04,8)
    line('Pincer jaw',(s*.29,-.08,.15),(s*.17,-.09,.035),.06,copper,8,.03)
line('Stencil hanger',(0,-.02,1.84),(0,-.02,1.52),.03,brass,7)
block('Stencil shade',(0,.02,1.25),(1.2,.03,.4),night,.008)
block('Stencil rail',(0,-.04,1.5),(1.2,.07,.06),brass,.008)
for i in range(3):
    x=(i-1)*.4
    for s in sides:
        block('Stencil frame',(x+s*.165,-.06,1.25),(.045,.06,.4),gold,.006)
        block('Stencil frame',(x,-.06,1.25+s*.18),(.36,.06,.045),gold,.006)
    if i<2:
        block('Stencil plate',(x,-.05,1.25),(.3,.03,.33),stamped)
        for q in sides: line('Plain mark',(x-.08,-.072,1.25+.055*q),(x+.08,-.072,1.25+.055*q),.017,walnut,5)
    line('Stencil eye',(x,-.04,1.43),(x,-.04,1.5),.022,gold,6)
# The arms meet the bracket plane at the lowest registered point.
for s in sides: block('Jaw tip',(s*.15,-.09,.025),(.08,.07,.05),copper,.008)

prop('stack-bottom-shoe','A steel base plate turns on two end pins. One raised tooth stands at its left end. The room keeps the open case and the tags.')
bed(2.26,1.26,.06)
for s in sides:
    block('Pin bearing',(s*1.05,-.25,.24),(.14,.5,.4),iron,.02)
    barrel('Turning pin',(s*1.09,-.25,.3),.13,.12,gold,X,16)
    disk('Pin cap',(s*1.03,-.53,.3),.09,gold,.06,14)
block('Reversible plate',(0,.0,.2),(1.92,1.14,.2),pewter,.03)
block('Upper face',(0,.0,.315),(1.78,1.04,.03),steel,.01)
block('Shoe front',(0,-.59,.2),(1.86,.05,.17),rail,.012)
for i in range(9): line('Grip rib',(-.56+.17*i,-.618,.145),(-.5+.17*i,-.618,.255),.017,pewter,5)
board('Retaining tooth',[(-.95,.3),(-.7,.3),(-.7,.43),(-.8,.57),(-.95,.57)],-.42,.3,gold,.016)
line('Tooth edge',(-.94,-.575,.555),(-.81,-.575,.555),.016,red,5)
sweep('Turn arrow',[(.78+.09*cos(t),-.6-.018,.2+.055*sin(t)) for t in [pi*.1+i*pi*1.5/9 for i in range(10)]],.014,gold,5)

prop('distinguisher-ticket-punch','Eight equal blank cells form the brass prefix die. A long blank ticket waits behind it.')
bed(.72,.86,.08)
block('Punch bed',(0,-.06,.14),(.64,.7,.12),iron,.014)
block('Prefix die',(0,-.33,.31),(.66,.14,.33),brass,.014)
for i in range(8):
    block('Die byte',((i%4-1.5)*.15,-.41,.31+(.5-i//4)*.145),(.118,.03,.112),stamped,.006)
for s in sides: line('Press column',(s*.26,.22,.08),(s*.26,.22,1.0),.04,brass,8)
block('Press head',(0,.16,1.0),(.66,.3,.12),peacock,.014)
barrel('Press ram',(0,.1,.84),.09,.24,pewter,n=12)
block('Ticket shoe',(0,.05,.7),(.44,.36,.07),gold,.01)
silk('Long ticket',lambda u,v:V((-.19+.38*u,.05-.36*v,.6-.06*v*v)),2,5,pearl)
for q in range(3): line('Ticket rule',(-.12,-.05-.09*q,.612-.012*q),(.12,-.05-.09*q,.612-.012*q),.01,lead,4)
sweep('Press lever',[(0,.16,1.06),(0,.02,1.16),(0,-.26,1.2)],.028,pewter,7)
ball('Lever grip',(0,-.3,1.2),.075,red,9)

prop('import-turntable','RED has a diamond and BLUE has a ring. Both stalls are open. The two switches have the same key and the same upright lever. The bridge points at neither stall.')
oval('Turntable pit',0,-.02,.05,1.42,.82,.1,iron,34)
for s in sides:
    m=crimson if s<0 else cobalt
    x=s*.68
    block('Roundhouse stall',(x,.42,.52),(1.28,.7,.84),m,.03)
    block('Stall roof',(x,.38,1.0),(1.38,.8,.12),navy,.03)
    line('Roof light',(x-.66,-.03,.96),(x+.66,-.03,.96),.022,gold,6)
    barrel('Stall vent',(x,.5,1.18),.1,.26,copper,n=12)
    barrel('Vent cap',(x,.5,1.33),.15,.06,gold,n=12)
    y=plaque(s*.79,.05,.7,.98,.29,stamped)
    word('RED' if s<0 else 'BLUE',s*(.94 if s<0 else .93),y,.7,.24,crimson if s<0 else cobalt,.095,.74)
    if s<0: gem('RED mark',-.46,y-.01,.7,.075,.1,crimson)
    else: ring('BLUE mark',(.43,y-.01,.7),.052,.02,cobalt,14)
    block('Stall mouth',(x,.055,.32),(.78,.03,.42),ink)
    for q in sides:
        block('Stall jamb',(x+q*.42,.04,.32),(.07,.08,.44),gold,.01)
        line('Stall rail',(x+q*.16,.0,.13),(x*.62+q*.13,-.34,.13),.024,pewter,5)
oval('Turning deck',0,-.4,.13,.62,.36,.06,brass,30)
oval('Deck planks',0,-.4,.165,.56,.32,.02,cedar,30)
for q in sides: line('Bridge rail',(-.5,-.4+q*.1,.2),(.5,-.4+q*.1,.2),.026,pewter,6)
for i in range(5): block('Bridge tie',(-.4+.2*i,-.4,.18),(.06,.32,.02),walnut)
for s in sides:
    p=V((s*.98,-.44,.1))
    block('Switch stand',p+Z*.09,(.3,.24,.18),peacock,.014)
    line('Switch lever',p+Z*.16,p+Z*.5,.03,pewter,7)
    ball('Lever grip',p+Z*.53,.07,amberglow,9)
    disk('Key plate',p-Y*.13+Z*.1,.07,gold,.03,14)
    disk('Key hole',p-Y*.15+Z*.11,.026,ink,.02,8)
    ring('Switch key',p+V((0,-.18,.03)),.036,.012,pearl,10)

prop('sids-block-ladder','Steps 0, 1, 2 and 3 rise on hinge pins above one wheeled base. The base is blank. Sid lies along every step.')
bed(2.1,.98,.12)
for s in sides:
    for x in (-.62,.62): disk('Base wheel',(x,s*.3-.1,.24),.12,brass,.08,14)
block('Movable base',(0,.02,.38),(1.86,.7,.22),crimson,.022)
block('Blank base plate',(0,-.345,.38),(1.1,.03,.15),stamped,.008)
line('Base handle',(.92,-.2,.38),(1.03,-.2,.5),.026,gold,6)
for i in range(4):
    x=-.69+.46*i
    z=.72+.2*i
    block('Numbered step',(x,.02,(z+.49)/2),(.44,.6,z-.49),(peacock,navy)[i%2],.014)
    block('Step tread',(x,.0,z+.02),(.47,.68,.045),gold,.01)
    y=plaque(x,-.3,z-.14,.3,.22,stamped,d=.05)
    word(str(i),x,y,z-.14,.19,ink,.1)
    if i: barrel('Step hinge',(x-.23,-.33,z-.03),.04,.12,pewter,Y,10)
sid=col('Sid green','39b27a',.06,.06)
sid2=col('Sid mint','9be88f',0,.18)
back=[(-.84,.93),(-.6,1.0),(-.38,1.08),(-.15,1.2),(.08,1.3),(.3,1.42),(.5,1.56)]
for i,(x,z) in enumerate(back):
    ball('Sid segment',(x,.02,z+.02),(.18,.2,.18),(sid,jade)[i%2],12)
    ball('Sid stripe',(x,-.1,z+.1),(.07,.1,.075),sid2,7)
    for s in sides: ball('Sid foot',(x+s*.05,-.17,z-.13),(.04,.05,.05),gold,6)
h=V((.66,-.02,1.83))
ball('Sid head',h,(.32,.28,.29),sid,15)
ball('Sid cheek',h+V((0,-.16,-.12)),(.21,.14,.1),sid2,10)
for s in sides:
    eye(h+V((s*.125,-.25,.06)),.105,cobalt,-.12)
    sweep('Sid feeler',[h+V((s*.12,0,.24)),h+V((s*.2,0,.38)),h+V((s*.27,-.02,.42))],.018,ink,5)
    ball('Feeler tip',h+V((s*.28,-.02,.43)),.05,amberglow,8)
hem('Sid smile',lambda t:h+V((-.1+.2*t,-.3,-.12-.035*sin(pi*t))),ink,.012,6)

prop('nested-baggage-cradle','Vex holds one blank Ethernet frame in an open steel jaw. The frame lifts out by its handle. No VNI is shown.')
bed(2.4,1.2,.1)
fox=col('Vex steel','c06a3c',.45)
fox2=col('Vex cream','f8e3c4',.1,.12)
for s in sides: beam('Jaw stand',(s*.8,.1,.1),(s*.66,.1,.36),.2,.6,iron,.016)
board('Lower jaw',[(x,y) for x,y in ((-1.02,.45),(-1.08,-.05),(-.78,-.52),(.78,-.52),(1.08,-.05),(1.02,.45))],.41,.16,fox,.024,'Z')
line('Jaw lip',(-.78,-.53,.47),(.78,-.53,.47),.026,gold,7)
for i in range(8):
    x=-.7+.2*i
    line('Lower tooth',(x,-.47,.48),(x,-.47,.6),.04,pewter,6,.006)
# Removable frame inside the jaw.
block('Ethernet frame',(0,-.12,.72),(1.3,.5,.4),cobalt,.022)
block('Frame face',(0,-.38,.72),(1.18,.03,.29),stamped,.008)
for x,w in ((-.45,.18),(-.22,.18),(0,.16),(.22,.18),(.45,.18)): block('Blank frame field',(x,-.4,.72),(w,.02,.18),peacock if x<0 else walnut if x>0 else gold,.004)
line('Frame handle',(-.16,-.12,.99),(.16,-.12,.99),.026,gold,7)
for s in sides: line('Handle ear',(s*.16,-.12,.92),(s*.16,-.12,.99),.02,gold,6)
for s in sides:
    disk('Jaw hinge',(s*1.04,-.02,.62),.13,gold,.2,14)
    beam('Jaw arm',(s*1.04,.1,.62),(s*.7,.2,1.18),.13,.16,fox,.02)
ball('Fox brow',(0,.16,1.3),(.72,.36,.27),fox,16)
ball('Fox muzzle',(0,-.2,1.14),(.31,.36,.13),fox2,13)
ball('Fox nose',(0,-.54,1.17),(.085,.06,.065),ink,9)
for s in sides:
    ball('Fox cheek',(s*.48,-.04,1.17),(.25,.22,.13),fox2,10)
    eye((s*.3,-.16,1.4),.13,amberglow,-.12)
    mesh('Fox ear',[(s*.3,.2,1.45),(s*.72,.2,1.36),(s*.68,.16,1.69),(s*.5,.06,1.43)],[(0,1,2),(1,0,3),(2,1,3),(0,2,3)],fox)
    mesh('Ear lining',[(s*.41,.05,1.46),(s*.63,.05,1.43),(s*.645,.09,1.6)],[(0,1,2),(2,1,0)],fox2)
    for q in range(3): line('Upper tooth',(s*(.14+.13*q),-.38+.09*q,1.06),(s*(.14+.13*q),-.38+.09*q,.98),.032,pewter,6,.005)

prop('arrivals-trumpet','A blue enamel elephant horn unrolls one ribbon with two parts, MAC and IP. A perforated seam keeps the IP part optional. No address or VNI is shown.')
bed(2.46,1.58,.12)
enamel=col('Evan enamel','5d86b8',.14,.05)
enamel2=col('Evan pale enamel','a9c8e4',.05,.12)
turned('Trumpet stand',-.3,.24,[(.12,.5),(.2,.5),(.3,.24),(.72,.2),(.9,.4)],crimson,20)
h=V((-.3,.12,1.5))
ball('Elephant head',h,(.56,.44,.5),enamel,17)
for s in sides:
    ball('Elephant ear',h+V((s*.62,.16,.02)),(.34,.12,.46),enamel,14)
    ball('Ear lining',h+V((s*.64,.06,.0)),(.24,.08,.34),enamel2,12)
    eye(h+V((s*.23,-.37,.12)),.13,gold,.1)
    sweep('Tusk',[h+V((s*.24,-.36,-.2)),h+V((s*.3,-.52,-.34)),h+V((s*.36,-.6,-.28))],[.06,.045,.012],pearl,7)
barrel('Station cap',h+Z*.55,.28,.16,navy,n=18,end=.34)
barrel('Cap band',h+Z*.49,.3,.05,gold,n=18)
ball('Cap badge',h+V((0,-.3,.55)),.055,red,8)
trunk=[h+V((0,-.4,-.05)),h+V((0,-.56,-.35)),h+V((.08,-.6,-.62)),h+V((.36,-.6,-.72)),h+V((.68,-.56,-.52)),h+V((.92,-.5,-.12))]
sweep('Horn trunk',trunk,[.17,.145,.12,.11,.12,.16],enamel,13)
for i in (1,2,3,4): ball('Trunk band',trunk[i],[.0,.158,.132,.122,.132][i],gold if i%2 else enamel2,12)
d=(trunk[5]-trunk[4]).normalized()
line('Horn bell',trunk[5],trunk[5]+d*.32,.16,gold,18,.36)
barrel('Horn mouth',trunk[5]+d*.325,.32,.02,ink,d,18)
# Two joined cards leave the bell and lie across the front of the bed.
m=trunk[5]+d*.33
silk('Report ribbon',lambda u,v:m.lerp(V((1.1,-.68,.62)),v)+V((-.16+.3*u,-.05,.17*sin(pi*v))),3,8,stamped)
block('MAC report',(.0,-.72,.36),(1.0,.03,.4),stamped,.008)
word('MAC',.0,-.742,.36,.28,ink,.09,.84)
block('IP report',(.87,-.72,.36),(.6,.03,.4),amberglow,.008)
word('IP',.87,-.742,.36,.28,ink,.09,.84)
for q in range(5): ball('Report perforation',(.535,-.735,.2+.08*q),.02,ink,6)

prop('false-bottom-jumper','A carved woodpecker joins two matching jacks. The hinged front is folded down over three equal route posts. No device is named.')
bed(2.24,1.04,.08)
block('False floor',(0,.12,.36),(2.1,.72,.56),walnut,.022)
block('Floor lid',(0,.06,.67),(2.18,.92,.07),cedar,.014)
block('Hidden core',(0,-.25,.37),(1.9,.03,.44),night)
for s in sides: block('Cutaway side',(s*1.0,-.3,.36),(.1,.14,.58),brass,.012)
mesh('Folded hatch',[(-.94,-.33,.14),(.94,-.33,.14),(.94,-.5,.1),(-.94,-.5,.1)],[(0,1,2,3),(3,2,1,0)],cedar)
line('Hatch hinge',(-.94,-.33,.15),(.94,-.33,.15),.024,gold,6)
p=[V((-.9,-.29,.46)),V((-.5,-.3,.34)),V((0,-.3,.46)),V((.5,-.3,.34)),V((.9,-.29,.46))]
sweep('Core route',p,.024,aqua,6)
for q in p[1:4]:
    disk('Route post',q-Y*.02,.095,gold,.05,14)
    disk('Route post face',q-Y*.05,.06,jade,.03,12)
for x in (-.16,.86):
    barrel('Jack',(x,-.12,.78),.12,.16,brass,n=14)
    barrel('Jack lip',(x,-.12,.86),.14,.04,gold,n=14)
    barrel('Jack mouth',(x,-.12,.885),.08,.02,ink,n=12)
turned('Bird perch',-.68,.08,[(.7,.32),(.76,.32),(.8,.18)],iron,14)
feathers=col('Perry blue','2c4f86',.1)
ball('Woodpecker body',(-.72,.08,1.07),(.27,.25,.33),feathers,14)
ball('Woodpecker breast',(-.6,-.07,1.05),(.2,.16,.26),pearl,12)
for i in range(3): line('Carved feather',(-.94+.04*i,-.1,1.24-.11*i),(-.84+.04*i,-.17,1.05-.1*i),.035,(night,cobalt)[i%2],6,.012)
sweep('Tail feathers',[(-.86,.12,.94),(-1.02,.12,.78),(-1.1,.12,.71)],[.08,.06,.02],night,7)
h=V((-.5,.02,1.4))
ball('Woodpecker head',h,(.27,.23,.23),pearl,14)
for i in range(4): line('Red crest',h+V((-.02-.06*i,.0,.17)),h+V((-.24-.075*i,.02,.25-.06*i)),.075,red,7,.01)
eye(h+V((.09,-.2,.04)),.095,cobalt,.15)
line('Beak upper',h+V((.18,-.02,-.02)),(.86,-.12,1.06),.1,gold,9,.045)
line('Beak seam',h+V((.2,-.1,-.05)),(.82,-.17,1.07),.012,walnut,5)
line('Beak plug',(.86,-.12,1.08),(.86,-.12,.88),.05,pewter,9)
sweep('Lower beak lead',[h+V((.16,-.08,-.12)),(-.1,-.14,1.17),(-.16,-.12,1.03),(-.16,-.12,.88)],[.06,.05,.045,.045],copper,8)

prop('sturgeon-bascule','Bridget the sturgeon forms the raised leaf of an iron bridge. A small gap remains before the routed platform. No VNI or VRF is marked.')
bed(2.4,1.28,.12)
block('Near pier',(-.86,.06,.3),(.56,.96,.36),granite,.024)
block('Pier cap',(-.86,.06,.5),(.62,1.02,.06),gold,.01)
block('Routed platform',(.98,.1,.46),(.42,.92,.68),peacock,.022)
block('Platform deck',(.98,.1,.83),(.46,1.0,.07),gold,.01)
for q in range(3): block('Platform stripe',(.98,-.37,.32+.17*q),(.34,.03,.07),stamped,.004)
piv=V((-.82,.0,.62))
a=.36
d=V((cos(a),0,sin(a)))
n=V((-sin(a),0,cos(a)))
R=Z.rotation_difference(d)
W=lambda t,up=0,y=0:piv+d*t+n*up+Y*y
scale=col('Bridget grey','6f98a8',.3)
under=col('Bridget pale','d9ead9',.05,.1)
for y in (-.4,.4): beam('Bridge girder',W(-.1,-.08,y),W(1.5,-.08,y),.09,.09,iron,.012)
for i in range(9): beam('Deck plank',W(.0+.18*i,-.02,-.42),W(.0+.18*i,-.02,.42),.13,.04,cedar,.006)
sweep('Sturgeon body',[W(-.24,.12),W(.0,.2),(W(.45,.25)),W(.95,.24),W(1.3,.18)],[.08,.19,.25,.22,.15],scale,14)
sweep('Sturgeon belly',[W(.1,.1,-.13),W(.5,.13,-.15),W(1.1,.12,-.13)],[.1,.14,.1],under,10)
line('Sturgeon snout',W(1.24,.2),W(1.66,.13),.15,scale,11,.035)
for i in range(6):
    t=.02+.2*i
    q=W(t,.38+.06*sin(pi*(i+.6)/6.2))
    mesh('Bridge fin',[q-d*.09-Y*.03,q+d*.09-Y*.03,q+d*.09+Y*.03,q-d*.09+Y*.03,q+n*.15-d*.05],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],gold if i%2==0 else brass)
for i in range(4): ball('Side scute',W(.16+.24*i,.24,-.24),(.055,.03,.05),pewter,7)
for s in sides: mesh('Tail fluke',[W(-.22,.14),W(-.3,.14+s*.22),W(-.26,.12+s*.04),W(-.18,.14-s*.02,-.03)],[(0,1,2),(2,1,0),(0,3,1),(1,3,0)],scale)
eye(W(1.2,.27,-.16),.09,amberglow,.12)
hem('Sturgeon smile',lambda t:W(1.24+.26*t,.1-.025*sin(pi*t),-.14+.05*t),ink,.012,6)
for q in range(2): line('Barbel',W(1.42+.08*q,.08,-.05),W(1.46+.08*q,-.05,-.08),.014,under,5,.006)
barrel('Bridge pivot',piv+n*-.05,.13,1.06,brass,Y,16)
disk('Pivot cap',piv+n*-.05-Y*.54,.08,gold,.04,12)

prop('platform-loading-gauge','Two concentric rail arches share one sleeve that slides on its own collar. The scale has no numbers.')
for s in sides: block('Arch bed',(s*.92,.05,.06),(.6,.8,.12),soot,.018)
c=V((0,.05,1.2))
for r,t,m in ((.78,.06,peacock),(1.06,.075,crimson)):
    arc('Rail arch',c,r,t,m,0,pi,X,Z,32)
    arc('Arch light',c-Y*(t+.005),r,.018,gold,0,pi,X,Z,32)
    for s in sides:
        line('Arch post',c+X*s*r,(s*r,.05,.12),t,m,9)
        barrel('Post shoe',(s*r,.05,.17),t*1.6,.1,gold,n=12)
for i in range(17):
    t=pi*(i+1)/18
    v=X*cos(t)+Z*sin(t)
    line('Gauge tick',c+v*(.88 if i%4==0 else .92)-Y*.05,c+v*.965-Y*.05,.013,glint,4)
for t0 in (pi*.62,):
    v=X*cos(t0)+Z*sin(t0)
    q=Z.rotation_difference(v)
    block('Header sleeve',c+v*.92-Y*.02,(.42,.34,.5),amberglow,.022,q)
    for s in sides: block('Sleeve collar',c+v*(.92+s*.235)-Y*.02,(.48,.4,.06),brass,.01,q)
    disk('Sleeve boss',c+v*.92-Y*.2,.085,brass,.05,16)
    ball('Sleeve boss pin',c+v*.92-Y*.23,.034,ink,7)
    ball('Sleeve screw',c+v*1.2-Y*.02,.06,red,9)

prop('validity-semaphore','A hinged arm shaped like a capital I stands over 24 equal closed windows. The room and the desk give the tenant number.')
bed(1.6,.78,.1)
x0=-.26
block('Signal cabinet',(x0,.04,.6),(1.06,.56,1.0),peacock,.022)
block('Cabinet roof',(x0,.02,1.12),(1.12,.66,.06),gold,.01)
for i in range(24):
    p=V((x0+(i%6-2.5)*.16,-.255,.3+(i//6)*.195))
    block('Shuttered window',p,(.125,.03,.15),amberglow,.006)
    line('Window slat',p-Y*.02-X*.05,p-Y*.02+X*.05,.009,walnut,4)
line('Signal mast',(x0-.42,.1,1.14),(x0-.42,.1,1.5),.05,iron,9)
barrel('Arm hinge',(x0-.26,.0,1.2),.07,.3,brass,Y,12)
I=[(-.24,0),(.24,0),(.24,.14),(.085,.14),(.085,.6),(.24,.6),(.24,.74),(-.24,.74),(-.24,.6),(-.085,.6),(-.085,.14),(-.24,.14)]
board('I arm',[(x0+x,1.19+z) for x,z in I],-.08,.1,red,.014)
board('I arm face',[(x0+x*.76,1.19+.37+(z-.37)*.86) for x,z in I],-.14,.02,pearl)
line('Arm link',(x0-.42,.0,1.42),(x0-.09,-.03,1.42),.026,gold,6)

prop('reservation-whistle-rack','Two equal steam whistles stand over a spool of blank tape and one short reserved rail in a slot. No protocol is named.')
bed(1.09,.85,.1)
block('Whistle bench',(0,.03,.38),(1.0,.7,.56),peacock,.02)
block('Bench shelf',(0,.0,.68),(1.07,.8,.06),gold,.01)
for s in sides:
    x=s*.25
    barrel('Whistle stem',(x,.24,.78),.05,.16,copper,n=10)
    barrel('Whistle bell',(x,.24,1.14),.125,.5,brass,n=16)
    barrel('Whistle collar',(x,.24,.9),.15,.06,gold,n=16)
    block('Whistle mouth',(x,.12,1.2),(.13,.05,.1),ink)
    barrel('Whistle cap',(x,.24,1.42),.14,.07,gold,n=16,end=.06)
    ball('Whistle knob',(x,.24,1.5),.045,red,8)
barrel('Tape spool',(-.27,-.18,.9),.17,.18,stamped,-Y,20)
disk('Spool side',(-.27,-.08,.9),.19,crimson,.03,20)
disk('Spool hub',(-.27,-.28,.9),.07,crimson,.03,14)
silk('Label tape',lambda u,v:V((-.4+.22*u,-.33-.075*sin(v*pi/2),.73-.24*v)),2,4,stamped)
block('Reserved slot',(.24,-.18,.77),(.46,.36,.13),iron,.014)
block('Slot channel',(.24,-.2,.84),(.38,.28,.02),ink)
for q in sides: line('Reserved rail',(.24+q*.1,-.33,.865),(.24+q*.1,-.07,.865),.026,pewter,6)
for q in sides: block('Bar post',(.24+q*.2,-.3,.89),(.05,.05,.13),gold,.006)
line('Reserve bar',(.03,-.3,.95),(.45,-.3,.95),.026,red,7)
save()
