# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
"""Thirteen instruments for Dijkstra's treetop observatory."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from workshop import *
assert room=='W09'

cedar=col('Canopy cedar','a5502e')
bark=col('Wet bark','4b2d35')
sap=col('Peeled sapwood','e09a54')
silver=col('Moon silver','bfd9e6',.42,.05)
silk=col('Spun silk','d4fbff',.2,.6)
resin=col('Green resin','4ff0cf',.15,.5)
honeyed=col('Honey resin','ffb52e',.1,.62)
night=col('Lens night','14264a',.1)
dusk=col('Dusk linen','5d5a9c')
linen=col('Moon linen','cfc7ee')
frond=col('Tree fern','4b8a4f')
sprout=col('New frond','a8c95a')
plume=col('Slate plume','5f7fa0')


def leafy(p,v,r,m=frond):
    """One folded leaf with a raised keel, facing the stage camera."""
    p,v=V(p),V(v)
    span=F.cross(v).normalized()*r
    q=p+v*.45
    mesh('Folded leaf',[p,q+span,p+v,q-span,q+F*r*.6],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],m)


def turned(name,z,r,h,m,k=1,n=20,end=None,x=0,y=0):
    barrel(name,(x,y,z),r,h,m,n=n,end=end).scale.y=k


def bird(x,y,z,k,coat,crest=None,look=1):
    ball('Bird body',(x,y,z+.15*k),(.15*k,.13*k,.16*k),coat,10)
    ball('Bird breast',(x+look*.03*k,y-.07*k,z+.13*k),(.1*k,.08*k,.11*k),ivory,8)
    ball('Bird head',(x+look*.03*k,y-.03*k,z+.36*k),(.12*k,.11*k,.11*k),coat,10)
    line('Bird bill',(x+look*.12*k,y-.07*k,z+.36*k),(x+look*.25*k,y-.1*k,z+.34*k),.035*k,honeyed,6,.006)
    ball('Bird eye',(x+look*.06*k,y-.125*k,z+.385*k),.025*k,ink,6)
    line('Bird tail',(x-look*.1*k,y+.03*k,z+.1*k),(x-look*.28*k,y+.06*k,z+.02*k),.05*k,coat,6,.03*k)
    for s in sides: line('Bird foot',(x+s*.05*k,y,z+.03*k),(x+s*.05*k,y-.05*k,z-.01),.016,honeyed,5)
    if crest:
        for i in range(3): line('Bird crest',(x,y,z+.44*k),(x+(i-1)*.08*k,y,z+.62*k),.022*k,crest,5,.012*k)


prop('canopy-orrery','A carved wooden crown carries five resin stars on silk. Seven pegs below hold 10, 5, 3, 1, 9, 4 and 2 cost beads.')
turned('Orrery foot',.06,1.0,.12,bark,.6,24)
turned('Orrery step',.15,.86,.07,cedar,.6,24)
line('Orrery trunk',(0,.36,.12),(0,.42,2.1),.1,cedar,9,.07)
for a in (.5,1.3,1.75):
    arc('Trunk vine',(0,.39,a),.12,.022,frond,n=10)
    leafy((.1,.3,a),(.18,0,.14),.07,sprout)
# The crown is an ellipse on its own bearing, with slots for turning.
barrel('Crown bearing',(0,.1,2.2),.13,.16,gold,n=12)
arc('Rotating crown',(0,.08,2.2),1.32,.085,sap,n=32,h=.56)
arc('Crown inlay',(0,.08,2.29),1.32,.03,gold,n=32,h=.56)
for i in range(6):
    a=i*pi/6
    line('Crown spoke',(-1.28*cos(a),.08-.53*sin(a),2.2),(1.28*cos(a),.08+.53*sin(a),2.2),.032,cedar,6)
for i in range(14):
    a=i*tau/14
    line('Crown point',(1.32*cos(a),.08+.56*sin(a),2.25),(1.34*cos(a),.08+.57*sin(a),2.5),.055,sap,6,.012)
beam('Bearing arm',(0,.42,2.06),(0,.08,2.12),.1,.1,bark,.01)
for i,(x,y,z,k) in enumerate(((-1.02,-.2,1.32,5),(-.3,-.36,1.72,6),(-.42,-.4,.98,4),(.88,-.3,1.62,7),(.6,-.4,1.0,8))):
    line('Silk suspension',(x,y,z+.2),(x*.98,y*.9,2.2),.016,silk,5)
    star('Resin star',x,y,z,.25,honeyed,k,.52)
    star('Resin core',x,y-.03,z,.14,fire,k,.52)
    ball('Star eyelet',(x,y,z+.24),.034,gold,6)
beam('Cost rail',(-1.12,-.5,.24),(1.12,-.5,.24),.09,.1,sap,.012)
for i,n in enumerate((10,5,3,1,9,4,2)):
    x=(i-3)*.33
    line('Cost peg',(x,-.5,.27),(x,-.5,.66),.012,silver,5)
    for k in range(n):
        ball('Cost bead',(x+(k%2-.5)*.095,-.53,.325+.072*(k//2)),(.045,.04,.036),resin if i%2 else ruby,6)

prop('silver-thread-harp','A leaning neck, a carved web and seven silver strings on bridge pegs. The marked C–B string parts only after the branch falls.')
block('Harp foot',(0,0,.05),(1.26,.9,.1),bark,.022)
block('Harp sound box',(0,.02,.19),(1.16,.56,.2),cedar,.04)
block('Harp bridge',(0,-.16,.31),(1.04,.12,.07),sap,.012)
sweep('Harp pillar',[(-.55,.05,.2),(-.585,.05,.8),(-.56,.05,1.4),(-.46,.05,1.72)],[.075,.06,.055,.06],gold,9)
sweep('Harp neck',[(-.46,.05,1.72),(-.2,.05,1.66),(.05,.05,1.46),(.34,.05,1.36),(.56,.05,1.42)],[.06,.075,.07,.06,.045],gold,9)
sweep('Harp shoulder',[(.56,.05,1.42),(.58,.05,.9),(.54,.05,.24)],[.045,.05,.075],gold,9)
scroll('Harp scroll',(-.42,.02,1.76),.095,.028,copper,1.8,pi/2)
def neck_z(x):
    pts=((-.46,1.72),(-.2,1.66),(.05,1.46),(.34,1.36),(.56,1.42))
    for (a,u),(b,v) in zip(pts,pts[1:]):
        if a<=x<=b: return u+(v-u)*(x-a)/(b-a)
for i in range(7):
    x=-.39+i*.13
    top=neck_z(x)
    disk('Bridge peg',(x,-.21,.35),.036,ruby if i==2 else honeyed,.09,8)
    line('Tuning pin',(x,-.09,top),(x,.0,top),.026,silver,6)
    if i!=2: line('Silver string',(x,-.17,.35),(x,-.08,top),.014,silk,5)
x=-.39+.26
with joint('whole_string',cue='cut',effect='retire'):
    line('C B string',(x,-.17,.35),(x,-.08,neck_z(x)),.018,silk,5)
with joint('parted_string',cue='cut',effect='reveal'):
    sweep('Upper loose silk',[(x,-.08,neck_z(x)),(x+.02,-.12,1.38),(x+.07,-.16,1.24),(x+.04,-.17,1.15)],.018,silk,5)
    sweep('Lower loose silk',[(x,-.17,.35),(x-.02,-.19,.55),(x-.08,-.22,.62),(x-.11,-.22,.52)],.018,silk,5)
    for p in ((x+.04,-.17,1.15),(x-.11,-.22,.52)): ball('Silk end',p,.035,red,7)
# An orb web spans the empty angle between the string plane and the pillar.
hub=V((-.02,.2,.82))
ends=[hub+V((.5*cos(a),0,.5*sin(a))) for a in [i*tau/9 for i in range(9)]]
for p in ends: line('Web radius',hub,p,.008,plume,4)
for r in (.35,.65,.95): sweep('Web ring',[hub.lerp(p,r) for p in ends],.008,plume,4,True)
star('Harp seal',.0,-.29,.19,.075,glint)

prop('hello-pendulum-nest','Two vine clocks share one woven nest. The small inner face keeps the Hello. The broad outer ring keeps the dead interval.')
turned('Nest foot',.05,.72,.1,bark,.66,16)
for i in range(3): turned('Woven nest',.15+.09*i,.56+.07*i,.1,(cedar,sap,oak)[i],.66,18)
for i in range(16):
    a=i*tau/16
    v=V((cos(a),.66*sin(a),0))
    line('Nest twig',v*.63+Z*.14,V((cos(a+.5),.66*sin(a+.5),0))*.74+Z*.4,.02,(sap,bark,oak)[i%3],5)
for s in sides:
    sweep('Clock vine',[(s*.2,.2,.35),(s*.62,.24,.8),(s*.5,.2,1.2),(s*.42,.14,1.5),(s*.1,.18,2.0)],[.06,.055,.05,.045,.02],bark,7)
    leafy((s*.62,.18,.8),(s*.24,0,.16),.08)
    leafy((s*.5,.16,1.08),(s*.3,0,-.1),.08,sprout)
    leafy((s*.12,.12,1.96),(s*.26,0,.1),.08,sprout)
    c=V((s*.44,-.04,1.5))
    barrel('Outer clock',c,.41,.1,cedar,F,24)
    barrel('Dead interval field',c+F*.05,.37,.03,night,F,24)
    arc('Vine rim',c+F*.07,.4,.032,frond,u=X,v=U,n=20)
    for k in range(12):
        a=k*tau/12
        v=X*cos(a)+U*sin(a)
        line('Dead interval cut',c+F*.075+v*.28,c+F*.075+v*.35,.015,silver,4)
    barrel('Hello clock',c+F*.085,.23,.05,ivory,F,18)
    arc('Hello rim',c+F*.11,.23,.022,gold,u=X,v=U,n=16)
    for k in range(4):
        a=k*pi/2
        v=X*cos(a)+U*sin(a)
        line('Hello cut',c+F*.115+v*.13,c+F*.115+v*.18,.018,ink,4)
    line('Hello hand',c+F*.13,c+F*.13+U*.16,.018,red,5,.008)
    line('Dead hand',c+F*.12,c+F*.12+U*.31,.012,honeyed,5,.006)
    ball('Clock pin',c+F*.14,.035,gold,8)
    line('Pendulum',(s*.44,-.12,1.1),(s*.3,-.22,.6),.017,silver,6)
    disk('Pendulum bob',(s*.3,-.24,.57),.1,honeyed,.06,14)
    ring('Bob rim',(s*.3,-.27,.57),.09,.016,gold,12)

prop('neighbour-iris','Eight petals wind inward. Each has one more cut than the last, eight steps around a dark lens.')
block('Iris sole',(0,.02,.05),(1.12,.7,.1),bark,.02)
for s in sides: beam('Iris yoke',(s*.42,.08,.08),(s*.56,.08,.62),.12,.14,cedar,.014)
c=V((0,.02,.75))
barrel('Iris housing',c,.62,.16,brass,-Y,32)
ring('Iris rim',c-Y*.09,.6,.042,gold,28)
disk('Iris field',c-Y*.085,.56,night,.02,28)
tones=(plume,teal,jade,frond,sprout,honey,copper,ruby)
for i in range(8):
    a=pi/2-i*tau/8
    v,w=X*cos(a)+Z*sin(a),X*sin(a)-Z*cos(a)
    n=i+1
    # A stepped outer edge, i+1 treads long.
    pts=[v*.17-w*.05,v*.24+w*.17]
    for k in range(n):
        t0,t1=k/n,(k+1)/n
        r0=.31+.22*t1
        pts+=[v*r0+w*(.2-.35*t0),v*r0+w*(.2-.35*t1)]
    pts+=[v*.3-w*.13]
    board('Stepped petal',[(c.x+p.x,c.z+p.z) for p in pts],-.105-.006*(i%2),.04,tones[i])
ring('Iris throat',c-Y*.13,.19,.03,gold,16)
ball('Resin pupil',c-Y*.11,(.15,.05,.15),resin,12)
beam('Iris lever',(.56,-.06,.78),(.6,-.14,1.06),.05,.05,silver,.006)
ball('Lever pearl',(.585,-.15,1.09),.05,red,8)

prop('two-way-perch','Two small birds nod to each other across the split bough. A crested pair sits higher on the third branch.')
turned('Perch foot',.06,.62,.12,bark,.6,16)
turned('Perch collar',.14,.4,.06,gold,.6,16)
sweep('Split trunk',[(0,.08,.1),(.02,.08,.34),(0,.06,.56)],[.14,.11,.12],cedar,9)
for s in sides:
    sweep('Low perch',[(0,.04,.42),(s*.38,-.04,.42),(s*.72,-.08,.52),(s*1.0,-.08,.54)],[.1,.075,.065,.045],sap,8)
    leafy((s*.98,-.08,.54),(s*.07,0,.2),.06,sprout)
    for k in range(2): arc('Bark ring',(s*(.36+.2*k),-.05,.43+.04*k),.08,.014,bark,u=Y,v=Z,n=8)
    bird(s*.7,-.08,.6,1.08,plume if s<0 else jade,None,-s)
# Matching notes point both ways between the lower pair.
for s in sides:
    line('Two-way note',(-.2*s,-.24,.7+.06*s),(.2*s,-.24,.7+.06*s),.018,silk,5)
    line('Two-way tip',(.2*s,-.24,.7+.06*s),(.28*s,-.24,.7+.06*s),.045,silk,5,.004)
sweep('Raised bough',[(0,.08,.5),(.08,.12,.74),(-.02,.1,.94)],[.1,.075,.07],cedar,8)
line('Raised perch',(-.42,.1,.95),(.42,.1,.95),.052,gold,8)
for s in sides: bird(s*.19,.08,1.0,.62,ruby if s<0 else copper,honeyed,-s)

prop('description-mail-slot','A brass jaw closes above a broad letter flange. Matching gauge cuts sit on the letter and the gate.')
block('Slot foot',(0,0,.05),(1.5,.92,.1),bark,.02)
block('Slot cabinet',(0,.14,.48),(1.36,.58,.78),teal,.05)
block('Slot cornice',(0,.14,.9),(1.46,.68,.09),gold,.02)
board('Slot pediment',[(-.44,.94),(.44,.94),(.24,1.05),(-.24,1.05)],.14,.3,cedar,.01)
block('Slot mouth',(-.08,-.165,.5),(.98,.03,.34),ink,.008)
for x in (-.61,.45): block('Jaw track',(x,-.18,.5),(.07,.07,.6),silver,.008)
block('Receiving jaw',(-.08,-.21,.66),(1.1,.09,.13),brass,.018)
for i in range(7): block('Jaw cut',(-.5+i*.14,-.262,.635),(.022,.02,.07),glint)
line('Jaw screw',(-.08,-.2,.72),(-.08,-.2,.88),.035,steel,8)
barrel('Jaw wheel',(-.08,-.22,.86),.11,.035,red,n=14)
block('Letter',(-.08,-.27,.42),(.84,.34,.17),paper,.012,(.22,0,0))
block('Letter flange',(-.08,-.42,.36),(.98,.05,.24),ivory,.012)
for i in range(7): block('Flange mark',(-.5+i*.14,-.449,.44),(.024,.014,.06),ruby)
for s in sides: line('Letter fold',(-.08+s*.42,-.45,.39),(-.08,-.45,.31),.011,copper,4)
disk('Letter seal',(-.08,-.452,.32),.055,red,.03,10)
block('MTU gauge',(.6,-.2,.5),(.14,.05,.62),paper,.01)
for i in range(6): block('Gauge line',(.57 if i%2 else .59,-.23,.26+i*.095),(.05 if i%2 else .1,.014,.016),ink)
board('Gauge pointer',[(.49,.66),(.62,.71),(.49,.76)],-.24,.025,red)
star('Slot star',0,-.03,.99,.045,glint)

prop('database-star-plate','Two hinged glass leaves carry the same six-point constellation. Nothing marks a difference before the comparison.')
block('Plate foot',(0,.04,.05),(1.62,.74,.1),bark,.02)
for s in sides: beam('Plate easel',(s*.62,.26,.08),(s*.36,.2,.66),.07,.07,cedar)
block('Plate shelf',(0,-.1,.15),(1.7,.2,.07),sap,.012)
stars=((-.24,.2),(.03,.29),(.27,.1),(.1,-.09),(-.22,-.13),(.18,-.3))
for s in sides:
    c=V((s*.487,-.02,.7))
    disk('Star leaf',c,.445,teal,.045,32)
    disk('Star glass',c-Y*.03,.4,night,.02,32)
    ring('Star leaf rim',c-Y*.035,.435,.034,silver,28)
    for i in range(16):
        a=i*tau/16
        ball('Rim cut',c+V((.435*cos(a),-.07,.435*sin(a))),.014,gold,5)
    for a,b in ((0,1),(1,2),(2,3),(3,4),(4,0),(3,5)):
        line('Constellation',c+V((stars[a][0],-.05,stars[a][1])),c+V((stars[b][0],-.05,stars[b][1])),.012,resin,4)
    for i,(x,z) in enumerate(stars): star('Leaf star',c.x+x,-.09,c.z+z,.075 if i else .1,fire if i else honeyed,4,.42)
for z in (.42,.7,.98):
    barrel('Plate hinge',(0,-.04,z),.055,.17,gold,n=10)
    ball('Hinge bead',(0,-.04,z+.1),.035,ruby,7)
ball('Hinge crown',(0,-.04,1.14),.06,gold,10)

prop('root-telescope','One low, wide eye. Its short brass barrel is pinned to a gnarled root marked A.')
for i in range(7):
    a=i*tau/7+.2
    sweep('Anchor root',[(0,.04,.5),(.24*cos(a),.04+.16*sin(a),.26),(.62*cos(a),.02+.34*sin(a),.07),(.8*cos(a),.02+.4*sin(a),.02)],[.13,.1,.06,.02],bark if i%2 else cedar,7)
turned('Root bed',.02,.5,.04,bark,.6,14)
sweep('Pivot root',[(0,.04,.2),(.06,.06,.45),(-.03,.05,.7),(0,.04,.84)],[.19,.15,.14,.17],cedar,10)
arc('Pivot band',(0,.04,.62),.16,.03,gold,n=14)
disk('Root badge',(0,-.13,.42),.16,night,.06,18)
ring('Root badge rim',(0,-.16,.42),.155,.024,gold,16)
for a,b in (((-.07,-.08),(0,.09)),((0,.09),(.07,-.08)),((-.042,-.02),(.042,-.02))):
    line('Root letter A',(a[0],-.185,.42+a[1]),(b[0],-.185,.42+b[1]),.016,silk,5)
axis=V((.62,-.56,.36)).normalized()
o=V((-.03,.07,1.02))
for u,r,l,m in ((-.42,.13,.2,ink),(-.26,.24,.16,brass),(-.06,.34,.3,teal),(.16,.42,.18,copper)):
    barrel('Wide barrel',o+axis*u,r,l,m,axis,22)
barrel('Lens hood',o+axis*.28,.45,.07,gold,axis,26,.47)
barrel('Wide lens',o+axis*.325,.4,.02,night,axis,26)
barrel('Lens glow',o+axis*.34,.28,.016,water,axis,22)
barrel('Lens centre',o+axis*.35,.12,.016,silk,axis,16)
for s in sides: line('Pivot fork',(s*.2,.04,.76),(s*.3,.06,1.02),.055,gold,8)
line('Focus rod',o-axis*.2+V((-.1,0,.26)),o+axis*.1+V((-.1,0,.32)),.028,silver,7)

prop('bandwidth-prism','Two scale lanes share one glass prism. A single brass pointer slides between their reference marks above a common floor.')
block('Ramp sole',(0,.0,.04),(2.1,1.06,.08),bark,.016)
for j,(y,m) in enumerate(((-.27,sap),(.27,cedar))):
    board('Divided ramp',[(-1.0,.08),(1.0,.08),(1.0,.16),(-1.0,.44)],y,.46,m,.012)
block('Lane divider',(0,0,.31),(2.02,.05,.4),gold,.008)
slope=lambda x:.3-.14*x
for j,y in enumerate((-.27,.27)):
    for i in range(8):
        x=-.88+i*.25
        block('Reference cut',(x,y,slope(x)+.012),(.03,.38 if i%4==0 else .22,.02),ink if j==0 else ivory,0,(0,.14,0))
block('Cost floor',(0,-.515,.12),(2.04,.03,.05),resin,.006)
for i in range(8): block('Lane tooth',(-.88+i*.25,-.505,.21),(.03,.03,.1),ruby)
# Triangular glass, long axis toward the viewer, on four little brass feet.
glass=[(-.5,.56),(.5,.56),(0,1.6)]
board('Crystal body',glass,.12,.6,night,.01)
for y in (-.2,.44):
    for (x,z),(u,v) in zip(glass,glass[1:]+glass[:1]): line('Crystal edge',(x,y,z),(u,y,v),.03,silk,6)
for x,z in glass: line('Crystal keel',(x,-.2,z),(x,.44,z),.03,silver,6)
for s in sides:
    for y in sides: line('Crystal foot',(s*.44,.12+y*.24,.22),(s*.44,.12+y*.24,.56),.035,gold,7)
line('Arriving light',(-1.05,-.24,1.16),(-.24,-.24,1.02),.022,paper,6)
for i,m in enumerate((water,sprout,honeyed,red)):
    line('Split light',(.2,-.24,1.08-.07*i),(1.05,-.24,1.18-.17*i),.02,m,6)
line('Inner light',(-.24,-.235,1.02),(.2,-.235,.98),.014,silk,5)
block('Reference slide',(-.62,0,.55),(.12,.98,.08),brass,.012)
for y in sides: block('Slide cheek',(-.62,y*.5,.42),(.1,.04,.3),brass,.008)
board('Reference pointer',[(-.72,.56),(-.52,.56),(-.62,.4)],-.525,.02,red)

prop('router-name-roost','Three carved name stages, read from the top: a chosen name, a looped burrow and an open twig. Each keeps its own small nest.')
turned('Roost foot',.05,.6,.1,bark,.8,14)
for z,h,r,m in ((.38,.56,.3,cedar),(.95,.56,.27,sap),(1.5,.52,.24,cedar)):
    barrel('Totem stage',(0,.08,z),r,h,m,n=10,end=r-.02)
    barrel('Stage collar',(0,.08,z+h/2),r+.04,.05,gold,n=12)
barrel('Totem cap',(0,.08,1.9),.3,.24,teal,n=10,end=.02)
ball('Totem finial',(0,.08,2.03),.05,gold,8)
for i,(z,s) in enumerate(((1.5,1),(.95,-1),(.38,1))):
    # A carved owl face looks out from every stage.
    for q in sides:
        disk('Totem eye',(q*.09,-.17-.03*i,z+.08),.07,ivory,.05,12)
        disk('Totem pupil',(q*.09,-.2-.03*i,z+.08),.035,ink,.03,8)
    line('Totem beak',(0,-.19-.03*i,z+.03),(0,-.27-.03*i,z-.04),.04,honeyed,6,.006)
    beam('Nest arm',(s*.18,.02,z-.12),(s*.5,-.04,z-.08),.07,.09,oak,.008)
    q=V((s*.52,-.04,z-.04))
    barrel('Little nest',q,.13,.1,bark,n=10,end=.18)
    arc('Nest weave',q+Z*.05,.175,.028,sap,n=12)
    if i==0:
        block('Chosen name',q+V((0,-.02,.17)),(.26,.04,.17),paper,.008)
        for k in range(3): line('Name cut',q+V((-.07+.07*k,-.05,.12)),q+V((-.07+.07*k,-.05,.22)),.014,ruby,5)
    if i==1:
        arc('Loopback burrow',q+V((0,-.02,.17)),.105,.034,resin,.0,tau,X,Z,14)
        ball('Loopback egg',q+V((0,-.02,.1)),(.05,.05,.06),silk,8)
    if i==2:
        line('Interface twig',q+V((0,0,.02)),q+V((s*.04,-.02,.28)),.024,oak,6)
        for t in sides: line('Interface fork',q+V((s*.03,-.02,.17)),q+V((s*.03+t*.09,-.02,.27)),.018,oak,5)
for i,z in enumerate((1.5,.95,.38)): digit(str(i+1),-.42 if i!=1 else .42,-.06,z,.24,glint)

prop('local-sky-border','A broad embroidery hoop frames the dusk sky. One square patch is tacked over its upper edge with ruby thread.')
block('Hoop sole',(0,.02,.05),(1.5,.5,.1),bark,.02)
for s in sides: beam('Hoop stand',(s*.56,.08,.08),(s*.88,.08,.8),.1,.12,cedar,.012)
c=V((0,.0,1.42))
disk('Dusk cloth',c,1.2,dusk,.04,40)
board('Paler sky',[(c.x+1.18*cos(a),c.z+1.18*sin(a)) for a in [.42+k*(pi-.62)/20 for k in range(21)]],-.03,.02,linen)
ring('Embroidery hoop',c,1.25,.075,sap,36)
ring('Hoop inner band',c-Y*.05,1.17,.025,gold,36)
for i in range(36):
    a=i*tau/36
    v=X*cos(a)+Z*sin(a)
    line('Border stitch',c+v*1.02-Y*.045,c+v*1.1-Y*.045,.016,resin if i%2 else honeyed,4)
block('Hoop screw',(0,-.02,2.7),(.22,.12,.09),brass,.01)
for i in range(12):
    t=i/11
    x=-1.0+2.0*t
    line('Area seam',(x,-.05,1.86+.1*sin(t*9)-.18*t),(x+.1,-.05,1.86+.1*sin(t*9+.45)-.18*t),.016,ruby,4)
moon=[(.32*cos(a),.32*sin(a)) for a in [pi*.35+k*pi*1.3/12 for k in range(13)]]
moon+=[(.1+.24*cos(a),.0+.27*sin(a)) for a in [pi*1.6-k*pi*1.2/12 for k in range(13)]]
board('Embroidered moon',[(-.64+x*.8,2.12+z*.8) for x,z in moon],-.06,.02,fire)
for x,z,r in ((-.2,2.36,.09),(.06,2.02,.06),(-.94,1.6,.06),(.95,1.5,.07)): star('Sky stitch',x,-.06,z,r,ruby,4,.32)
block('Stub patch',(.56,-.075,2.14),(.52,.03,.46),jade,.01,(0,.12,0))
for k in range(5):
    for s in sides:
        t=(k-2)*.1
        line('Patch tack',(.56+t-.03,-.1,2.14+s*.23-.12*t),(.56+t+.02,-.1,2.14+s*.23-.12*t),.013,ruby,4)
        line('Patch tack',(.56+s*.26,-.1,2.14+t-.02-.12*s*.26),(.56+s*.26,-.1,2.14+t+.03-.12*s*.26),.013,ruby,4)
line('Stub road',(.38,-.1,2.12),(.62,-.1,2.12),.024,paper,5)
line('Stub stop',(.64,-.1,2.02),(.64,-.1,2.22),.026,paper,5)

prop('accord-ink-tree','One trunk divides into two equal resin channels. Both reach the same page, still closed by a single seal.')
block('Ink tree foot',(0,.04,.05),(1.5,.8,.1),bark,.02)
sweep('Ink trunk',[(0,.24,.08),(.02,.24,.5),(0,.24,.8)],[.2,.15,.17],cedar,10)
for s,m in ((-1,resin),(1,honeyed)):
    sweep('Ink bough',[(0,.24,.72),(s*.28,.2,.98),(s*.54,.14,1.2),(s*.64,.12,1.42)],[.13,.1,.085,.05],cedar,8)
    leafy((s*.62,.1,1.34),(s*.18,0,.12),.07,sprout)
    leafy((s*.5,.12,1.2),(-s*.12,0,.28),.07)
    ball('Ink bud',(s*.5,.02,1.16),(.1,.09,.12),m,10)
    sweep('Resin channel',[(s*.5,-.03,1.1),(s*.6,-.12,.86),(s*.54,-.22,.62),(s*.34,-.28,.5)],.062,brass,8)
    sweep('Resin ink',[(s*.5,-.07,1.1),(s*.6,-.17,.87),(s*.54,-.265,.64),(s*.34,-.32,.52)],.04,m,8)
beam('Page lectern',(0,.02,.1),(0,-.1,.4),.42,.16,oak,.014)
block('Page frame',(0,-.2,.42),(1.06,.5,.07),gold,.012,(.62,0,0))
block('Accord page',(0,-.22,.46),(.96,.44,.05),paper,.008,(.62,0,0))
for s in sides:
    for k in range(3): line('Page rule',(s*.42,-.36+.12*k,.42+.086*k),(s*.2,-.36+.12*k,.42+.086*k),.01,copper,4)
disk('Accord seal',(0,-.3,.5),.11,red,.05,16)
star('Seal star',0,-.33,.5,.075,glint)

prop('observatory-trail-coffer','Twelve trail leaves stand in an open case. A hinged brass divider falls after the eighth.')
block('Coffer floor',(0,0,.06),(1.56,.8,.12),bark,.02)
for s in sides:
    block('Coffer end',(s*.75,.02,.36),(.08,.74,.5),cedar,.014)
    block('End strap',(s*.75,-.35,.36),(.1,.05,.54),gold,.008)
    ball('Coffer foot',(s*.66,-.3,.05),(.08,.08,.05),gold,8)
block('Coffer back',(0,.35,.4),(1.5,.06,.56),cedar,.012)
for z in (.17,.3): line('Open side rail',(-.72,-.37,z),(.72,-.37,z),.022,gold,6)
barrel('Rolled lid',(0,.29,.72),.1,1.5,sap,X,12)
for s in sides: barrel('Lid cap',(s*.77,.29,.72),.11,.05,gold,X,12)
place=[-.62+.098*i for i in range(8)]+[.31+.098*i for i in range(4)]
for i,x in enumerate(place):
    block('Trail leaf',(x,-.02,.37),(.055,.52,.46+.03*(i%2)),paper if i<8 else linen,.006)
    block('Leaf tab',(x,-.2,.62+.03*(i%2)),(.06,.12,.05),(jade,ruby,honeyed)[i%3] if i<8 else plume,.006)
block('Eighth leaf divider',(.19,-.04,.42),(.045,.62,.62),brass,.008)
for z in (.2,.6): barrel('Divider hinge',(.19,-.36,z),.034,.1,gold,n=8)
ball('Divider grip',(.19,-.3,.76),.045,red,8)
star('Coffer star',-.27,-.4,.235,.07,glint)
save()
