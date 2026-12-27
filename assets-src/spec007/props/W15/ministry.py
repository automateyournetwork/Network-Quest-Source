# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
"""Fourteen office machines for the Ministry of Magical Transportation."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path[:0]=[str(Path(__file__).resolve().parents[1]),str(Path(__file__).resolve().parents[1]/'W13')]
from atelier import *
assert room=='W15'

mahogany=col('Library mahogany','6d2f2c')
maple=col('Maple board','d8925a')
slip=col('Paper slip','fff0cf',0,.2)
glass=col('Basin glass','bdeee6',.1,.22)
brine=col('Inside water','2f9e9a',.12,.12)
tide=col('Outside water','3f74c4',.12,.12)
cobalt=col('Bell blue','3a57b0',.08)
feather=col('Quill vane','fff0dd',0,.16)
blush=col('Quill blush','e58d8a')
veil=col('Veil cloth','7b5aa8')
veil2=col('Veil fold','c9a5e6',0,.1)
dye=col('Raven dye','5d2a86',.1)

prop('twin-village-bureau','RED has a peaked roof and a diamond. BLUE has a round roof and a ring. The two drawers match and carry the same house number 10.')
block('Bureau foot',(0,.02,.05),(2.94,1.16,.1),lacquer,.02)
for s in sides:
    x=s*.74
    m=madder if s<0 else cobalt
    block('Village house',(x,.05,.48),(1.36,.98,.78),mahogany,.02)
    block('House rail',(x,.05,.89),(1.42,1.06,.06),gold,.01)
    block('Village drawer',(x,-.47,.42),(1.22,.1,.5),m,.018)
    y=plaque(x,-.535,.49,1.04,.3,pearl)
    word('RED' if s<0 else 'BLUE',x,y,.49,.24,madder if s<0 else cobalt,.09,.84)
    line('Drawer pull',(x-.13,-.58,.235),(x+.13,-.58,.235),.024,gold,7)
    if s<0:
        roof=[(x-.72,.92),(x+.72,.92),(x,1.52)]
        board('Peaked gable',roof,-.02,.9,m,.016)
        for q in sides: beam('Gable board',(x+q*.71,-.49,.94),(x,-.49,1.505),.06,.06,gold,.008)
    else:
        roof=[(x-.69,.92),(x+.69,.92)]+[(x+.69*cos(a),.92+.56*sin(a)) for a in [pi*j/14 for j in range(1,14)]]+[(x-.69,.92)]
        board('Round gable',roof[:-1],-.02,.9,m,.016)
        hem('Round trim',lambda t:V((x+.68*cos(pi*t),-.48,.93+.555*sin(pi*t))),gold,.03,16)
    y=plaque(x,-.5,1.1,.44,.26,night)
    word('10',x,y,1.1,.2,pearl,.085)
    if s<0: gem('RED mark',x-.42,-.49,.98,.055,.075,pearl)
    else: ring('BLUE mark',(x+.42,-.49,1.0),.05,.018,pearl,12)
    for q in sides: line('House corner',(x+q*.66,-.45,.12),(x+q*.66,-.45,.86),.026,gold,6)

prop('library-pass-window','A round glass hatch turns on an upright pin. Two matching latches sit on opposite sides and both are closed.')
block('Window sill',(0,-.02,.06),(2.5,.94,.12),mahogany,.02)
block('Sill rail',(0,-.02,.14),(2.36,.8,.04),gold,.008)
c=V((0,.02,1.13))
for s in sides:
    beam('Window post',(s*1.16,.02,.12),(s*1.16,.02,1.74),.16,.2,peacock,.018)
    turned('Window finial',s*1.16,.02,[(1.74,.12),(1.8,.13),(1.9,.05),(1.96,.01)],gold,10)
ring('Hatch frame',c,.9,.07,gold,34)
disk('Hatch lead',c+Y*.03,.86,night,.04,34)
def pane(name,r0,r1,a,b,m,d=0):
    pts=[(c.x+r*cos(t),c.z+r*sin(t)) for r,t in ((r0,a),(r1,a),(r1,(a+b)/2),(r1,b),(r0,b))]
    board(name,pts,-.02-d,.03,m)
for i in range(12): pane('Outer glass',.56,.8,i*tau/12+.05,(i+1)*tau/12-.05,(celadon,orchid,saffron)[i%3])
for i in range(8): pane('Inner glass',.3,.52,i*tau/8+.06,(i+1)*tau/8-.06,(rose,glass)[i%2])
# An open book is set at the centre of the hatch.
for s in sides: board('Glass book',[(s*.015,.98),(s*.25,1.04),(s*.25,1.28),(s*.015,1.22)],-.045,.04,pearl)
line('Glass spine',(0,-.08,.95),(0,-.08,1.25),.018,madder,6)
for z in (.2,2.0): barrel('Hatch pin',(0,.02,z),.06,.13,gold,Z,10)
for s in sides:
    block('Latch plate',(s*1.02,-.1,1.13),(.3,.05,.24),brass,.012)
    beam('Latch tongue',(s*1.13,-.15,1.13),(s*.84,-.15,1.13),.06,.05,silver,.008)
    ball('Latch knob',(s*1.1,-.19,1.13),.05,red,8)

prop('newts-conversion-basin','A clear tank is split by one brass wall. Each half has its own inlet above and outlet below. Square port slips flank a round badge marked ECHO.')
block('Basin foot',(0,.04,.05),(2.96,1.16,.1),lacquer,.02)
for s in sides:
    x=s*.7
    m=brine if s<0 else tide
    block('Basin back',(x,.5,.6),(1.34,.04,.92),glass,.008)
    block('Basin water',(x,.04,.52),(1.3,.88,.74),m,.012)
    block('Water skin',(x,.04,.9),(1.28,.86,.02),aqua if s<0 else water)
    for q in range(3): sweep('Water ripple',[(x-.42+.28*k,-.22+.24*q+.03*(-1)**k,.915) for k in range(4)],.01,pearl,4)
    for z in (.12,1.02):
        line('Glass edge',(x-.67,-.43,z),(x+.67,-.43,z),.024,gold,6)
        line('Glass edge',(s*1.37,-.43,z),(s*1.37,.5,z),.024,gold,6)
    line('Glass edge',(s*1.37,-.43,.12),(s*1.37,-.43,1.02),.024,gold,6)
    sweep('Inlet pipe',[(s*1.12,.42,.95),(s*1.12,.38,1.24),(s*.98,.2,1.29),(s*.84,.06,1.22),(s*.84,.04,1.08)],.055,brass,8)
    barrel('Inlet lip',(s*.84,.04,1.07),.075,.04,gold,Z,10)
    line('Inlet stream',(s*.84,.04,1.06),(s*.84,.04,.91),.03,glass,6)
    line('Outlet pipe',(s*1.18,-.4,.27),(s*1.18,-.58,.23),.06,brass,9)
    barrel('Outlet lip',(s*1.18,-.59,.228),.08,.04,gold,-Y,10)
    for k in range(2):
        px=s*(.62+.3*k)
        block('Port slip',(px,-.45,.6),(.23,.03,.23),slip,.006)
        for r in range(2): block('Slip rule',(px,-.47,.64-.07*r),(.14,.01,.018),plum)
block('Basin divider',(0,.03,.62),(.09,1.02,1.0),gold,.012)
ball('Divider knob',(0,-.3,1.14),.055,red,8)
disk('Query badge rim',(0,-.52,.56),.44,gold,.07,26)
disk('Query badge',(0,-.565,.56),.385,plum,.03,26)
word('ECHO',0,-.59,.56,.22,pearl,.075,.82)

prop('return-sorting-chute','Two equal wooden channels leave one hopper. A removable brass guide stands over each. The room keeps the gates, books and landing ramps.')
block('Chute base',(0,.1,.05),(1.7,1.36,.1),lacquer,.02)
for s in sides:
    x=s*.42
    block('Channel dark',(x,.05,.55),(.62,1.0,.86),ink)
    for q in sides: block('Channel wall',(x+q*.35,.02,.58),(.08,1.3,.98),mahogany,.014)
    mesh('Channel slide',[(x-.3,-.7,.2),(x+.3,-.7,.2),(x+.3,.5,.95),(x-.3,.5,.95)],[(0,1,2,3)],maple)
    for k in range(3): line('Slide roller',(x-.3,-.5+.28*k,.35+.175*k),(x+.3,-.5+.28*k,.35+.175*k),.026,brass,6)
    block('Channel lintel',(x,-.62,1.06),(.78,.08,.1),gold,.012)
    # The guide lifts straight out of two open brass clips.
    for q in sides: block('Guide clip',(x+q*.27,-.28,1.1),(.05,.1,.12),brass,.008)
    block('Address guide',(x,-.28,1.2),(.5,.04,.26),pearl,.01)
    ring('Guide globe',(x,-.31,1.2),.085,.012,peacock,14)
    line('Globe line',(x-.085,-.312,1.2),(x+.085,-.312,1.2),.009,peacock,4)
    line('Globe line',(x,-.312,1.115),(x,-.312,1.285),.009,peacock,4)
block('Return hopper',(0,.58,.98),(1.66,.36,.5),mahogany,.02)
block('Hopper mouth',(0,.58,1.24),(1.5,.24,.03),ink)
block('Split wall',(0,.0,.63),(.07,1.36,1.08),gold,.012)

prop('passport-mill','Four numbered stops stand in order along one belt. A closed bar waits beyond the last. No stop says permit or deny.')
block('Mill bed',(0,.02,.06),(2.84,1.1,.12),lacquer,.02)
for s in sides:
    for y in sides: line('Belt leg',(s*1.1,.05+y*.36,.12),(s*1.1,.05+y*.36,.5),.05,brass,8)
    barrel('Belt drum',(s*1.18,.05,.62),.2,.86,madder,Y,18)
    disk('Drum cap',(s*1.18,-.4,.62),.13,gold,.05,14)
block('Stamping belt',(0,.05,.82),(2.36,.82,.05),plum,.008)
block('Belt return',(0,.05,.43),(2.36,.8,.04),plum,.008)
block('Belt frame',(0,-.41,.62),(2.1,.06,.24),mahogany,.012)
for i in range(16): block('Belt cleat',(-1.12+.149*i,.05,.85),(.022,.78,.018),gold)
line('Stop rail',(-1.28,-.47,.92),(1.28,-.47,.92),.026,silver,7)
for i in range(4):
    x=-.78+.52*i
    block('Stop slider',(x,-.47,.92),(.14,.11,.1),brass,.012)
    block('Stop card',(x,-.53,1.06),(.25,.03,.27),pearl,.008)
    word(str(i+1),x,-.552,1.06,.2,ink,.085)
    line('Stop pin',(x,-.44,.96),(x,.32,.96),.018,silver,6)
for z in (.92,1.1): beam('End bar',(1.06,-.3,z),(1.06,.4,z),.05,.05,red,.008)
line('End post',(1.06,-.34,.84),(1.06,-.34,1.2),.035,gold,7)
for s in sides: beam('Press post',(s*.5,.42,.12),(s*.5,.42,1.46),.1,.1,walnut,.012)
block('Press head',(0,.36,1.47),(1.24,.3,.16),cherry,.018)
barrel('Press screw',(0,.24,1.22),.06,.4,silver,Z,9)
block('Stamp shoe',(0,.2,1.0),(.42,.32,.1),gold,.012)
block('Traveller paper',(0,.12,.875),(.44,.4,.02),slip)
line('Press wheel spindle',(0,.24,1.5),(0,.24,1.575),.03,gold,7)

prop('source-stencil-veil','One keyhole in the left panel shows a house for the source. A turned-back fold on the right shows a book and a numbered box for destination and service.')
block('Veil foot',(0,.06,.04),(1.94,.6,.08),lacquer,.014)
for s in sides:
    line('Veil post',(s*.94,.1,.08),(s*.94,.1,1.58),.04,brass,8)
    ball('Veil finial',(s*.94,.1,1.61),.06,gold,8)
line('Veil rail',(-.94,.1,1.52),(.94,.1,1.52),.032,gold,8)
board('Field backing',[(-.88,.2),(.88,.2),(.88,1.44),(-.88,1.44)],.16,.04,pearl)
cloth=lambda x0,x1:(lambda u,v:V((x0+(x1-x0)*u,.05+.035*sin(u*7+x0*5),.14+1.36*v)))
silk('Veil top',lambda u,v:V((-.88+.92*u,.05+.03*sin(u*8),1.14+.36*v)),10,2,veil)
silk('Veil low',lambda u,v:V((-.88+.92*u,.05+.03*sin(u*8),.14+.46*v)),10,2,veil)
for x0,x1 in ((-.88,-.68),(-.18,.04)): silk('Veil side',cloth(x0,x1),3,4,veil)
sweep('Source cutout',[(-.43+.26*cos(a),.0,.87+.28*sin(a)) for a in [i*tau/16 for i in range(16)]],.026,gold,5,True)
def house(x,y,z,k,m):
    board('Source house',[(x-.6*k,z-.7*k),(x+.6*k,z-.7*k),(x+.6*k,z),(x+.85*k,z),(x,z+.8*k),(x-.85*k,z),(x-.6*k,z)],y,.02,m)
house(-.43,.12,.86,.19,madder)
silk('Turned fold',lambda u,v:V((.04+.2*u,.05-.13*sin(u*pi/2),.14+1.36*v)),4,4,veil2)
hem('Fold hem',lambda t:V((.24,-.085,.14+1.36*t)),gold,.02,6)
for q in range(6): tack(.13,-.055,.3+.2*q,.022)
silk('Right selvedge',lambda u,v:V((.8+.08*u,.05,.14+1.36*v)),1,4,veil)
for s in sides: board('Destination book',[(.52+s*.015,1.0),(.52+s*.18,1.05),(.52+s*.18,1.29),(.52+s*.015,1.24)],.12,.03,cobalt)
block('Service box',(.52,.12,.56),(.34,.03,.34),fern,.01)
for q in sides:
    line('Service mark',(.52+q*.05-.02,.095,.45),(.52+q*.05+.02,.095,.67),.014,pearl,5)
    line('Service mark',(.42,.09,.56+q*.045),(.62,.09,.56+q*.045),.014,pearl,5)

prop('sequence-comb-binder','Teeth 1 to 5 slide on one spine at equal height. The nameplate is blank and hangs from two open clips.')
block('Binder foot',(0,.02,.05),(1.2,.6,.1),mahogany,.016)
block('Comb spine',(0,.04,.28),(1.2,.24,.18),silver,.016)
line('Spine channel',(-.58,-.09,.28),(.58,-.09,.28),.02,ink,6)
for i in range(5):
    x=(i-2)*.232
    pts=[(x-.095,.34),(x+.095,.34),(x+.095,1.1),(x,1.26),(x-.095,1.1)]
    board('Sliding tooth',pts,.02,.09,gold if i%2 else brass,.012)
    block('Tooth card',(x,-.038,.88),(.165,.02,.27),pearl,.006)
    word(str(i+1),x,-.054,.88,.19,ink,.09)
    ball('Tooth slider',(x,-.11,.28),.036,red,7)
for s in sides: line('Nameplate clip',(s*.3,-.13,.23),(s*.3,-.2,.12),.018,gold,6)
block('Blank nameplate',(0,-.25,.12),(.86,.04,.16),pearl,.008)
block('Nameplate edge',(0,-.235,.12),(.92,.03,.22),plum,.008)

prop('reverse-footprint-stamp','Quill stands in a wooden heel that turns on a ball joint. The sole points back along a short road and shows no verdict.')
plinth(.88,.55,lacquer,h=.09)
for q in (-.2,.2): line('Source road',(-.82,q-.05,.135),(-.2,q-.02,.135),.018,gold,5)
for i in range(4): block('Road plank',(-.74+.16*i,-.04,.135),(.08,.34,.02),maple,.004)
turned('Heel socket',.16,.0,[(.11,.34),(.2,.34),(.26,.2)],brass,16)
ball('Heel joint',(.16,0,.32),.17,gold,12)
sole=[(-.62,-.06),(-.6,-.19),(-.44,-.25),(-.2,-.2),(.02,-.17),(.3,-.23),(.5,-.2),(.56,0),(.5,.2),(.3,.23),(.02,.17),(-.2,.2),(-.44,.25),(-.6,.17)]
board('Footprint sole',[(.1+x,y) for x,y in sole],.42,.09,mahogany,.014,'Z')
board('Wooden heel',[(.14+x*.94,y*.92) for x,y in sole if x>-.05]+[(.1,.17),(.1,-.17)],.56,.2,walnut,.016,'Z')
board('Toe leather',[(.1+x*.94,y*.92) for x,y in sole if x<.05],.5,.07,blush,.012,'Z')
for k in range(4): ball('Sole tack',(-.42+.15*k,-.235+.02*(k%2),.42),.022,gold,6)
line('Turn lever',(.58,-.06,.44),(.82,-.12,.6),.026,brass,7)
ball('Lever pearl',(.83,-.125,.62),.05,red,8)
shaft=[V((.3,.02,.64)),V((.2,.02,1.0)),V((.02,.02,1.4)),V((-.26,.02,1.78)),V((-.5,.02,1.99))]
sweep('Quill shaft',shaft,[.045,.04,.034,.024,.01],gold,8)
def spine(t):
    k=min(3,int(t*4)); return shaft[k].lerp(shaft[k+1],t*4-k)
for side,m in ((-1,feather),(1,blush)):
    for j in range(13):
        t=.24+.057*j
        a=spine(t)
        d=(spine(min(1,t+.05))-spine(t-.02)).normalized()
        n=V((d.z,0,-d.x))*side
        l=(.29 if side<0 else .24)*sin(min(1,.32+t*.8)*pi)**.6+.04
        tip=a+n*l+d*.11
        tip.z=min(tip.z,2.03)
        sweep('Quill barb',[a,a.lerp(tip,.55)+d*.02,tip],[.05,.045,.01],m,5)
for s in sides:
    q=spine(.4)+V((s*.085-.0,-.09,.02))
    ball('Quill eye',q,(.075,.04,.09),pearl,10)
    ball('Quill pupil',q+V((-.01,-.035,0)),(.036,.02,.045),ink,8)
hem('Quill smile',lambda t:spine(.3)+V((-.07+.14*t,-.075,-.02-.04*sin(pi*t))),plum,.014,6)

prop('ravens-dye-pot','A bent nozzle drops one round tag marked 77 and one square tag marked 88. Two matching scrolls wait below. Neither tag is chosen.')
oval('Dye tray',0,0,.05,.58,.41,.1,lacquer,20)
turned('Dye pot',.14,.1,[(.1,.24),(.18,.34),(.4,.4),(.62,.33),(.72,.22),(.8,.26),(.83,.25)],dye,18,.74)
arc('Pot rim',(.14,.1,.82),.25,.026,gold,n=16,h=.19)
arc('Pot band',(.14,.1,.42),.4,.022,gold,n=18,h=.3)
sweep('Crooked nozzle',[(.12,.1,.8),(.1,.08,1.08),(-.08,.04,1.15),(-.26,-.02,1.07),(-.3,-.08,.98)],[.07,.06,.055,.05,.04],brass,8)
for s in sides: line('Drip thread',(-.3+s*.14,-.18,.68),(-.3,-.09,.97),.01,dye,4)
for s,text in ((-1,'77'),(1,'88')):
    x=-.3+s*.145
    if s<0: disk('Round tag',(x,-.2,.58),.13,pearl,.03,16)
    else: block('Square tag',(x,-.2,.58),(.23,.03,.23),pearl,.008)
    word(text,x,-.22,.58,.125,ink,.09,.8)
    barrel('Departing scroll',(x-.0,-.24,.17),.065,.25,slip,X,10)
    for q in sides: barrel('Scroll end',(x+q*.125,-.24,.17),.075,.03,madder if s<0 else peacock,X,10)
for i in range(3): ball('Dye drop',(.02+.13*i,-.21-.01*i,.38-.04*i),(.028,.02,.045),orchid,7)

prop('feedback-return-pulley','A braided loop runs around two equal wheels. The spring hook holds one blank tag and catches nothing yet.')
block('Pulley foot',(0,.06,.05),(1.96,.62,.1),lacquer,.02)
wheels=(V((-.66,.0,.62)),V((.62,.0,1.62)))
for w in wheels:
    beam('Pulley stand',(w.x,.2,.1),(w.x,.2,w.z+.1),.1,.1,walnut,.012)
    barrel('Pulley wheel',w,.3,.12,cherry,Y,22)
    for q in sides: arc('Wheel flange',w+Y*q*.06,.31,.026,gold,u=X,v=Z,n=20)
    for i in range(5):
        a=i*tau/5
        line('Wheel spoke',w-Y*.075,w-Y*.075+.24*(X*cos(a)+Z*sin(a)),.02,glint,5)
    disk('Wheel hub',w-Y*.09,.075,gold,.06,12)
d=(wheels[1]-wheels[0]).normalized()
n=V((-d.z,0,d.x))
loop=[]
for i in range(9): loop.append(wheels[0]+.33*(n*cos(i*pi/8)-d*sin(i*pi/8)))
loop+=[wheels[0].lerp(wheels[1],k/6)-n*.33 for k in range(1,6)]
for i in range(9): loop.append(wheels[1]+.33*(-n*cos(i*pi/8)+d*sin(i*pi/8)))
loop+=[wheels[1].lerp(wheels[0],k/6)+n*.33 for k in range(1,6)]
sweep('Braided loop',loop,.036,saffron,7,True)
for i in range(0,len(loop)): ball('Loop braid',loop[i]-Y*.03,(.03,.02,.03),madder,5)
mid=wheels[0].lerp(wheels[1],.42)-n*.33
sweep('Hook spring',[mid+V((.045*cos(k*.9),-.06+.03*sin(k*.9),-.05-.0085*k)) for k in range(26)],.013,silver,4)
sweep('Spring hook',[mid+V(p) for p in ((0,-.06,-.27),(.02,-.07,-.36),(.1,-.07,-.4),(.13,-.07,-.32))],.022,silver,6)
block('Blank tag',mid+V((-.02,-.08,-.5)),(.24,.03,.2),pearl,.01)
ring('Tag eye',mid+V((-.02,-.085,-.385)),.035,.012,gold,10)

prop('maples-clause-desk','Two folding wings match. The left bears a magnifier for match and the right an arrow for action. Both clause strips are blank.')
for s in sides:
    beam('Desk trestle',(s*.98,.3,.02),(s*.78,.0,1.0),.09,.09,mahogany,.012)
    beam('Desk trestle',(s*.98,-.3,.02),(s*.78,.05,1.0),.09,.09,mahogany,.012)
    block('Trestle foot',(s*.98,0,.03),(.14,.84,.06),brass,.01)
line('Desk stretcher',(-.88,0,.5),(.88,0,.5),.035,brass,8)
block('Lacquer strip',(0,.06,1.05),(.34,.88,.1),lacquer,.014)
for s in sides:
    m=cherry if s<0 else peacock
    # Each wing leans toward the reader from the central strip.
    def wing(u,v,d=0): return V((s*(.18+1.02*u),-.44+.8*v,1.0+.23*v+d))
    def sheet(name,u0,u1,v0,v1,d,m):
        q=[wing(u0,v0,d),wing(u1,v0,d),wing(u1,v1,d),wing(u0,v1,d)]
        mesh(name,q,[(0,1,2,3) if s>0 else (3,2,1,0)],m)
    q=[wing(u,v,d) for d in (-.05,0) for u,v in ((0,0),(1,0),(1,1),(0,1))]
    faces=[(3,2,1,0),(4,5,6,7)]+[(k,(k+1)%4,(k+1)%4+4,k+4) for k in range(4)]
    mesh('Folding wing',q,faces if s>0 else [f[::-1] for f in faces],m)
    sweep('Wing binding',[wing(u,v,.005) for u,v in ((0,0),(1,0),(1,1),(0,1))],.02,gold,5,True)
    for k in range(3): sheet('Clause strip',.38,.92,.14+.25*k,.31+.25*k,.012,slip)
    for v in (.2,.8): ball('Wing hinge',wing(0,v,.02),.035,gold,7)
    o=wing(.19,.48,.03)
    if s<0:
        sweep('Match lens',[o+.085*(X*cos(a)+Y*sin(a)*.95+Z*sin(a)*.27) for a in [i*tau/14 for i in range(14)]],.018,pearl,5,True)
        line('Match handle',o+V((.06,-.06,-.017)),o+V((.13,-.17,-.05)),.022,pearl,6)
    else:
        line('Action shaft',o-X*.12,o+X*.05,.022,pearl,6)
        line('Action head',o+X*.03,o+X*.14,.065,pearl,6,.004)
block('Pinning rail',(0,.34,1.25),(2.36,.07,.07),gold,.01)

prop('policy-fan-switch','Nine equal ribs open over two matching roads. A small bird lever stands upright between them.')
plinth(1.04,.56,lacquer,h=.09)
for s in sides:
    sweep('Crossing road',[(0,-.46,.14),(s*.12,-.2,.14),(s*.5,.02,.14),(s*.9,.1,.14)],.05,brass,7)
    ball('Road end',(s*.92,.1,.16),.075,pearl,8)
hub=V((0,.1,.34))
tone=(madder,peacock,plum)
for j in range(9):
    a,b=((j+q-4.5)*.3 for q in (0,1))
    m=(a+b)/2
    p=lambda t,r,y:hub+V((r*sin(t),y,r*cos(t)))
    pts=[p(a+.01,.2,.02),p(b-.01,.2,.02),p(b-.01,1.28,.02),p(m,1.38,-.05),p(a+.01,1.28,.02),p(m,.2,-.05)]
    mesh('Fan pleat',pts,[(0,5,3,4),(5,1,2,3)],tone[min(j,8-j)%3])
    line('Fan rib',p(m,.12,-.07),p(m,1.37,-.07),.018,gold,5,.012)
    ball('Fan bead',p(m,1.38,-.06),.036,glint,7)
sweep('Fan ribbon',[p2 for p2 in [hub+V((1.02*sin(t),-.085,1.02*cos(t))) for t in [(-1.33+2.66*i/18) for i in range(19)]]],.022,gold,5)
disk('Fan boss',hub-Y*.1,.17,gold,.08,18)
line('Bird lever',hub-Y*.17,hub+V((0,-.3,.36)),.032,silver,8)
b=hub+V((0,-.33,.47))
ball('Lever bird',b,(.12,.1,.12),sprig,10)
ball('Lever head',b+V((.0,-.02,.14)),(.09,.085,.085),sprig,10)
for s in sides:
    ball('Lever wing',b+V((s*.11,.01,.01)),(.04,.07,.1),fern,8)
    ball('Lever eye',b+V((s*.04,-.095,.155)),.02,ink,6)
line('Lever bill',b+V((0,-.09,.13)),b+V((0,-.16,.1)),.03,saffron,6,.005)

prop('query-badge-lathe','A treadle wheel turns a blank brass disc against a round cutter. The disc has one ring cut and carries no identifier.')
block('Lathe foot',(0,.02,.04),(.8,.72,.08),lacquer,.014)
for s in sides: beam('Lathe leg',(s*.33,.1,.08),(s*.3,.1,.6),.07,.1,mahogany,.01)
block('Lathe bed',(0,.06,.6),(.8,.34,.08),walnut,.012)
c=V((-.12,-.08,.33))
ring('Treadle rim',c,.21,.028,brass,18)
for i in range(6): line('Treadle spoke',c,c+.2*(X*cos(i*pi/3)+Z*sin(i*pi/3)),.013,gold,5)
beam('Treadle board',(-.3,-.27,.1),(.3,-.27,.14),.12,.035,cedar,.008)
line('Treadle crank',c+X*.12,(.16,-.26,.15),.014,silver,5)
c=V((-.1,-.08,.82))
disk('Badge blank',c,.215,gold,.06,24)
ring('Cut ring',c-Y*.035,.15,.018,mahogany,20)
disk('Badge centre',c-Y*.035,.11,brass,.02,16)
line('Lathe spindle',c,c+Y*.3,.045,silver,8)
block('Tool rest',(.25,-.1,.7),(.16,.18,.12),peacock,.012)
line('Round cutter',(.3,-.12,.82),(.1,-.13,.82),.032,steel,8,.02)
ball('Cutter grip',(.33,-.12,.82),(.06,.05,.05),red,8)
for i in range(3): arc('Brass curl',(.05+.07*i,-.22,.66),.03,.008,glint,0,4.8,X,Z,8)

prop('tenant-cloak-stand','A split mannequin wears half of each of two cloaks. The label window at the chest is empty.')
plinth(.42,.34,lacquer,h=.09)
line('Cloak stem',(0,.08,.09),(0,.08,.7),.05,brass,9)
for s in sides:
    m=madder if s<0 else cobalt
    def cloak(u,v,s=s):
        u=u if s>0 else 1-u
        r=.6-.22*v
        a=u*1.45
        return V((s*(.025+r*sin(a)),.08-.3*cos(a)*(1.12-.35*v)+.028*sin(u*14)*(1-v),.32+1.02*v))
    silk('Tenant cloak',cloak,14,6,m)
    hem('Cloak edge',lambda t:cloak(0 if s>0 else 1,t)-Y*.012,gold,.018,8)
    hem('Cloak hem',lambda t:cloak(t,0),gold,.018,14)
    ball('Split shoulder',(s*.2,.06,1.34),(.2,.17,.13),maple,12)
    if s<0: gem('Diamond stitch',-.3,-.235,.62,.055,.08,pearl)
    else: ring('Ring stitch',(.3,-.235,.62),.055,.016,pearl,12)
turned('Mannequin neck',0,.06,[(1.36,.12),(1.46,.09),(1.52,.1)],maple,12)
ball('Mannequin head',(0,.06,1.68),(.15,.14,.18),maple,14)
ball('Mannequin knob',(0,.06,1.875),.035,gold,8)
block('Label frame',(0,-.31,1.02),(.36,.04,.24),gold,.01)
block('Empty label window',(0,-.333,1.02),(.28,.014,.16),ink)
sweep('Label string',[(-.1,-.29,1.14),(-.06,-.2,1.3),(.06,-.2,1.3),(.1,-.29,1.14)],.012,pearl,5)
save()
