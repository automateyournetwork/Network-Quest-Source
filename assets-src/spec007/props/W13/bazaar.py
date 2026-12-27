# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
"""Twelve market instruments for the Border Gateway Bazaar."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path[:0]=[str(Path(__file__).resolve().parents[1]),str(Path(__file__).resolve().parent)]
from atelier import *
assert room=='W13'

sand=col('Treaty sand','f0c27a',0,.1)
ash=col('Hearth ash','594a63')
wing=col('Porter cream','fff2dd',0,.12)

prop('barons-double-awning','West is red with pointed flags and a diamond medal A. East is violet with round flags and a ring medal B. Brass dovetails face the gap where the room draws its two clasps together.')
for s in sides:
    west=s<0
    def roof(u,v):
        """u runs outward, v runs from the front edge to the ridge."""
        return V((s*(.66+2.33*u),-1.12+1.3*v,.29+.26*v+.1*u**3-.06*sin(pi*v)))
    for k in range(6):
        a,b=k/6,(k+1)/6
        if west: a,b=b,a
        silk('Awning stripe',lambda u,v:roof(a+(b-a)*u,v),3,6,(coral if west else violet) if k%2==0 else bone)
        hem('Awning seam',lambda t:roof(a,t)+Z*.008,gold,.014,6)
        # Hanging flags. The outline tells the two owners apart without colour.
        l,r=sorted((roof(a,0).x,roof(b,0).x))
        top=roof((a+b)/2,0).z+.015
        if west: pts=[(l,top),(l,.17),((l+r)/2,0),(r,.17),(r,top)]
        else: pts=[(l,top)]+[((l+r)/2-(r-l)/2*cos(q*pi/8),.16-.16*sin(q*pi/8)) for q in range(9)]+[(r,top)]
        board('Awning flag',pts,-1.13,.022,(bone if west else violet) if k%2==0 else (madder if west else saffron))
    hem('Front braid',lambda t:roof(t,0)-Y*.015,gold,.024,12)
    hem('Ridge braid',lambda t:roof(t,1),gold,.03,12)
    hem('Outer braid',lambda t:roof(1,t),glint,.026,8)
    hem('Inner braid',lambda t:roof(0,t),glint,.026,8)
    for u,v in ((1,0),(0,0)): ball('Awning finial',roof(u,v)+V((0,.0,.045)),.06,gold,8)
    # Tail of the central joint, cut in brass and lined in the owner's colour.
    board('Dovetail tail',[(s*.8,-.32),(s*.8,.3),(s*.4,.5),(s*.4,-.52)],.47,.07,gold,.008,'Z')
    board('Dovetail lining',[(s*.76,-.25),(s*.76,.23),(s*.47,.38),(s*.47,-.4)],.512,.02,madder if west else violet,0,'Z')
    x=s*1.83
    if west:
        gem('Medal A rim',x,-1.148,.225,.2,.2,gold)
        gem('Medal A',x,-1.164,.225,.168,.168,cherry)
    else:
        disk('Medal B rim',(x,-1.148,.225),.19,gold,.024,20)
        disk('Medal B',(x,-1.164,.225),.16,night,.02,20)
    word('A' if west else 'B',x,-1.174,.225,.2,pearl)
line('Slide rail',(-.7,.5,.5),(.7,.5,.5),.026,brass,8)

prop('greeting-stair','Three red cloth steps under a cream wing border. One, two and three pearls count the steps of a greeting. The stair makes no claim about the BGP session.')
for k in range(3):
    y0,h=-1.16+.61*k,.88*(k+1)/3
    block('Stair body',(0,(y0+1.2)/2,h/2-.02),(2.36,1.2-y0,h-.04),cherry if k%2==0 else lacquer,.02)
    block('Cloth tread',(0,(y0+1.2)/2,h-.035),(2.44,1.2-y0,.04),madder,.012)
    barrel('Rolled nosing',(0,y0+.01,h-.045),.042,2.46,gold,X,8)
    # Runner with a folded wing on each riser.
    block('Runner tread',(0,(y0+1.2)/2,h-.0125),(1.16,1.2-y0,.025),saffron)
    block('Runner riser',(0,y0-.012,h-.155),(1.16,.03,.2),saffron,.006)
    for s in sides:
        block('Runner edge',(s*.6,y0-.014,h-.155),(.05,.034,.2),wing)
        for j in range(4):
            line('Porter feather',(s*(.2+.02*j),y0-.036,h-.2+.012*j),(s*(.5-.04*j),y0-.036,h-.215+.045*j),.022,wing,5,.008)
    for j in range(k+1): ball('Greeting pearl',(.13*(j-k/2),y0-.035,h-.155),(.045,.022,.045),pearl,8)
for s in sides:
    for k in range(3):
        y0,h=-1.16+.61*k,.88*(k+1)/3
        block('Stair cheek',(s*1.265,(y0+1.2)/2,h/2),(.13,1.2-y0,h),walnut,.02)
        ball('Cheek pearl',(s*1.265,y0+.04,h-.075),(.05,.055,.05),gold,8)

prop('session-astrolabe','A pierced brass wheel carries six round stations and a branch across the middle. The hand rests at the first station and moves to the far one when the room shows both sides joined. The red catch drops with the room reset.')
plinth(.62,.36,lacquer)
turned('Astrolabe stem',0,.05,[(.1,.24),(.17,.12),(.3,.09),(.42,.14)],brass,12)
c=V((0,-.02,1.07))
R=.6
disk('Night field',c+Y*.07,.5,night,.02,28)
ring('Pierced outer rim',c,.76,.055,gold,32)
ring('Pierced inner rim',c+Y*.02,.5,.026,brass,28)
for i in range(24):
    a=i*tau/24
    v=X*cos(a)+Z*sin(a)
    line('Pierced spoke',c+v*.5,c+v*.74,.013 if i%2 else .02,brass,4)
place=[c+R*(X*cos(a)+Z*sin(a)) for a in [pi/2-i*tau/6 for i in range(6)]]
place=[p-Y*.05 for p in place]
for a,b in ((0,1),(1,3),(1,2),(2,3),(3,4),(4,5),(5,0)):
    line('Session track',place[a],place[b],.024,silver,6)
for i,p in enumerate(place):
    disk('Station seat',p-Y*.03,.1,gold,.05,14)
    disk('Station pearl',p-Y*.06,.066,pearl if i!=5 else celadon,.03,12)
for cue,i in (('retire',0),('reveal',5)):
    with joint('astrolabe_'+cue,cue='joined',effect=cue):
        d=(place[i]-place[0]+Z*R) if i==0 else place[i]-(c-Y*.05)
        d=(place[i]-(c-Y*.05))*.72
        line('Session hand',c-Y*.13,c-Y*.13+d,.034,coral,7,.016)
disk('Hand boss',c-Y*.13,.085,gold,.06,14)
star('Boss star',0,c.y-.17,c.z,.06,madder)
line('Catch bracket',(.4,-.05,.24),(.56,-.05,.5),.03,brass,7)
for state,a,b in (('retire',(.56,-.12,.5),(.8,-.12,.72)),('reveal',(.56,-.12,.5),(.86,-.12,.4))):
    with joint('catch_'+state,cue='reset',effect=state):
        line('Reset catch',a,b,.034,red,7,.024)
        ball('Catch grip',b,.055,red,8)
ball('Catch pin',(.56,-.12,.5),.05,gold,8)

prop('embassy-nameplates','Raised panel A is square cut and raised panel B has a round crown. Two sliding eyes run between the empty number slots. No AS number is shown.')
block('Nameplate rail',(0,.04,.05),(2.66,.62,.1),lacquer,.02)
block('Nameplate step',(0,.04,.12),(2.5,.44,.05),gold,.01)
for s in sides:
    x=s*.735
    for q in sides: turned('Panel foot',x+q*.36,.06,[(.13,.07),(.18,.04),(.27,.05)],brass,8)
    outline=[(x-.53,.24),(x+.53,.24),(x+.53,.93),(x-.53,.93)] if s<0 else \
        [(x-.53,.24),(x+.53,.24),(x+.53,.76)]+[(x+.53*cos(a),.76+.22*sin(a)) for a in [pi*j/10 for j in range(1,10)]]+[(x-.53,.76)]
    def inset(k): return [(x+(u-x)*k,.6+(z-.6)*k) for u,z in outline]
    board('Panel frame',outline,.0,.09,gold,.012)
    board('Panel enamel',inset(.89),-.055,.03,cherry if s<0 else plum)
    word('A' if s<0 else 'B',x,-.078,.7,.36,pearl,.075)
    block('Number slot rim',(x,-.075,.36),(.62,.03,.17),gold,.006)
    block('Empty number slot',(x,-.094,.36),(.55,.014,.11),ink)
for j in range(2):
    z=.335+.05*j
    line('Eyeline',(-.46,-.13,z),(.46,-.13,z),.012,silver,6)
for x in (-.11,.11):
    ball('Sliding eye',(x,-.15,.36),(.095,.05,.075),pearl,10)
    disk('Eye iris',(x,-.2,.36),.038,peacock,.016,10)
    ball('Eye pupil',(x,-.212,.36),.018,ink,6)

prop('rejection-clapper','Two shells hang from a spring below a pair of inset windows. Both windows stay blank until the room shows the 2/2 rejection. The scroll carries plain rules only.')
block('Clapper sill',(0,0,.05),(2.34,1.2,.1),lacquer,.02)
for s in sides:
    beam('Clapper post',(s*1.03,.05,.08),(s*1.03,.05,2.12),.17,.2,cherry,.018)
    for z in (.2,.75,1.35,1.95): block('Post band',(s*1.03,.05,z),(.21,.24,.06),gold,.01)
block('Window case',(0,.02,2.34),(2.34,.5,.46),lacquer,.03)
block('Case rail',(0,.02,2.13),(2.38,.56,.05),gold,.01)
board('Clapper roof',[(-1.19,2.56),(1.19,2.56),(.94,2.72),(-.94,2.72)],.02,.7,peacock,.012)
line('Roof ridge',(-.94,-.32,2.7),(.94,-.32,2.7),.025,gold,7)
for s in sides:
    x=s*.36
    block('Window rim',(x,-.245,2.35),(.5,.05,.36),gold,.012)
    block('Blank window',(x,-.273,2.35),(.42,.014,.28),pearl)
    with joint('error_window' if s<0 else 'subcode_window',cue='reset',effect='reveal'):
        word('2',x,-.288,2.35,.24,ruby,.08)
    ring('Case rosette',(s*.84,-.24,2.35),.1,.026,gold,14)
    disk('Rosette heart',(s*.84,-.245,2.35),.075,coral,.03,12)
# The spring holds two carved shells apart. The room swings its own striker in front.
sweep('Clapper spring',[(-.2+.085*cos(a*.8),.05+.085*sin(a*.8),2.1-.0095*a) for a in range(0,48)],.02,silver,5)
barrel('Clapper yoke',(-.2,.05,1.62),.09,.12,brass,X,10)
for s in sides:
    pts=[(-.2+s*(.06+.42*sin(pi*q/12)*(1 if q<9 else .96)),1.66-.62*q/12) for q in range(13)]
    board('Clapper shell',[(-.2+s*.045,1.66)]+pts[1:-1]+[(-.2+s*.045,1.04)],.05,.24,cedar if s<0 else walnut,.02)
    for k in range(3): ball('Shell stud',(-.2+s*.2,-.085,1.24+.13*k),.03,gold,6)
line('Scroll cord',(.66,-.02,2.1),(.66,-.02,1.9),.014,gold,5)
barrel('Scroll rod',(.66,-.04,1.88),.04,.5,gold,X,8)
silk('Hanging scroll',lambda u,v:V((.46+.4*u,-.05-.03*sin(v*pi),1.12+.75*v)),2,6,bone)
for k in range(5): block('Scroll rule',(.66,-.095,1.72-.11*k),(.26 if k%2 else .3,.012,.018),plum)
barrel('Scroll roll',(.66,-.05,1.11),.05,.46,madder,X,10)

prop('keepalive-thimble','An empty cup rests upside down. Nineteen dents face forward: sixteen in a square, a pair, then one alone.')
turned('Inverted cup',0,0,[(0,.33),(.05,.345),(.1,.31),(.62,.245),(.74,.18),(.8,.09),(.815,.02)],gold,22)
arc('Cup lip',(0,0,.045),.325,.02,brass,n=20)
def dent(a,z):
    r=.31-(z-.1)*.125
    return V((r*sin(a),-r*cos(a),z))
marks_=[(-.51+.34*i,.2+.085*j) for j in range(4) for i in range(4)]+[(-.17,.565),(.17,.565),(0,.65)]
assert len(marks_)==19
for a,z in marks_: ball('Chased dent',dent(a,z),(.028,.028,.026),peacock,6)
for a in (1.15,1.7,-1.15,-1.7): line('Chased stem',dent(a,.14),dent(a,.6),.012,brass,5)

prop('treaty-sand-bowls','Two bowls of the same size hold the same sand above one brass lip. A tag reads 2 s. On the scale below, nothing is marked between 0 and 3.')
plinth(1.18,.62,lacquer,h=.1)
for s in sides:
    x=s*.62
    turned('Bowl stand',x,.08,[(.1,.3),(.18,.15),(.42,.1),(.56,.2)],brass,12)
    turned('Treaty bowl',x,.08,[(.55,.18),(.68,.36),(.86,.49),(1.05,.54),(1.09,.55)],madder if s<0 else violet,20)
    arc('Bowl rim',(x,.08,1.09),.545,.034,gold,n=22)
    turned('Bowl sand',x,.08,[(1.06,.5),(1.2,.36),(1.36,.17),(1.45,.03)],sand,16)
    if s<0: gem('Bowl crest',x,-.445,.84,.1,.13,glint)
    else: ring('Bowl crest',(x,-.445,.84),.09,.024,glint,14)
# One lip joins the bowls. Its slider sits in the middle and favours neither.
block('Overflow lip',(0,-.02,1.0),(.36,.5,.05),brass,.012)
for q in sides: block('Lip wall',(q*.17,-.02,1.05),(.03,.5,.09),gold,.006)
block('Lip slider',(0,-.23,1.08),(.12,.1,.18),red,.012)
line('Sample cord',(0,-.27,1.0),(0,-.46,.86),.012,gold,5)
y=plaque(0,-.48,.72,.62,.36,plum)
word('2',-.13,y,.72,.28,pearl,.075)
word('s',.15,y,.72,.28,pearl,.075)
block('Hold scale',(0,-.52,.32),(1.96,.06,.22),pearl,.01)
block('Scale border',(0,-.5,.32),(2.02,.05,.28),gold,.01)
for v in (0,3,4,5,6): block('Scale mark',(-.8+v*.24,-.555,.27 if v in (0,3) else .255),(.022,.014,.1 if v in (0,3) else .07),ink)
word('0',-.8,-.556,.375,.1,ink,.075)
word('3',-.08,-.556,.375,.1,ink,.075)
for q in sides: line('Scale post',(q*.86,-.48,.1),(q*.86,-.48,.22),.03,brass,6)

prop('path-turban','One long cloth winds around an open stand in four layers. Tags 1 to 4 count the layers from the top. No AS number is shown.')
plinth(.6,.46,walnut)
for a in range(6):
    t=a*tau/6
    line('Hollow stand',(.34*cos(t),.26*sin(t),.1),(.2*cos(t),.16*sin(t),.58),.024,brass,6)
arc('Stand ring',(0,0,.36),.27,.02,gold,n=16,h=.21)
layers=((.6,.52,.36,.125,plum),(.8,.47,.33,.12,coral),(.99,.39,.28,.11,saffron),(1.16,.28,.21,.1,plum))
for j,(z,rx,ry,t,m) in enumerate(layers):
    tilt=.05*(-1)**j
    sweep('Wound layer',[(rx*cos(a),ry*sin(a),z+tilt*cos(a)) for a in [i*tau/22 for i in range(22)]],t,m,8,True)
    for q in (-1.9,-1.35,-.85):
        a=q-.2*j
        sweep('Cloth fold',[(rx*cos(a+d)*1.02,ry*sin(a+d)-t*.93,z+tilt*cos(a)+t*(.75-1.5*k)) for k,d in ((0,0),(.5,.1),(1,.16))],.012,glint if j%2 else gold,4)
turned('Turban heart',0,0,[(1.12,.26),(1.24,.24),(1.33,.13),(1.37,.03)],coral,14,.8)
for j,(z,rx,ry,t,m) in enumerate(layers):
    x=.1*(-1)**j
    f=-ry-t-.015
    block('Layer tag',(x,f,z),(.17,.025,.16),pearl,.008)
    word(str(4-j),x,f-.018,z,.12,ink,.085)
silk('Loose end',lambda u,v:V((.4+.24*u-.02*v,-.3-.14*sin(v*2.4)*(1-v*.4),.12+.5*v)),3,6,plum)
hem('Loose fringe',lambda t:V((.4+.24*t,-.31,.125)),gold,.018,4)

prop('inherited-compass-stand','The needle turns freely on an open dial. The striped border cap has been lifted back on its hinge and hides nothing.')
plinth(.56,.44,lacquer)
turned('Compass column',0,.06,[(.1,.2),(.2,.1),(.42,.08),(.52,.2)],brass,12)
c=V((0,-.02,.97))
barrel('Compass bowl',c-F*.05,.6,.12,brass,F,26)
barrel('Compass card',c+F*.02,.52,.02,pearl,F,26)
arc('Compass rim',c+F*.03,.57,.04,gold,u=X,v=U,n=28)
for i in range(16):
    v=X*cos(i*tau/16)+U*sin(i*tau/16)
    line('Compass cut',c+v*(.4 if i%4==0 else .45)+F*.034,c+v*.5+F*.034,.014,plum if i%4==0 else brass,4)
d=(X*.55+U*.835)
w=(X*.835-U*.55)
for s,m in ((1,red),(-1,steel)):
    q=c+F*.07
    mesh('Free needle',[q-w*.075,q+d*s*.4,q+w*.075,q+F*.03],[(0,1,3) if s<0 else (1,0,3),(1,2,3) if s<0 else (2,1,3)],m)
ball('Needle pivot',c+F*.1,.045,gold,8)
# The cap stands up behind the dial on a single hinge.
top=c+U*.61+Y*.1
for s in sides: line('Cap hinge',top+X*s*.14-Z*.06,top+X*s*.14+Z*.09,.03,gold,7)
oval('Border cap',0,.21,1.63,.6,.29,.05,cherry,26)
oval('Cap crown',0,.21,1.665,.42,.19,.04,plum,22)
for i in range(18):
    a=i*tau/18
    ball('Border cap stripe',(.6*cos(a),.21+.27*sin(a),1.64),(.062,.045,.04),(madder,bone)[i%2],7)
ball('Cap knob',(0,.21,1.705),.04,gold,8)

prop('next-hop-gangplank','Three bridge sections slide inside one another. Each end stands on its own foot and rail.')
for s in sides:
    block('Bank foot',(s*1.12,0,.07),(.3,1.4,.14),peacock,.02)
    block('Foot collar',(s*1.12,0,.16),(.28,1.3,.05),gold,.01)
    for q in sides:
        beam('Bank post',(s*1.12,q*.62,.16),(s*1.12,q*.62,1.12),.13,.13,cherry,.016)
        turned('Post crown',s*1.12,q*.62,[(1.12,.11),(1.17,.12),(1.23,.07),(1.285,.01)],gold,10)
for x,w,d,z,m in ((-.72,.78,1.16,.66,walnut),(.72,.78,1.16,.66,walnut),(0,.96,1.0,.75,cedar)):
    block('Bridge section',(x,0,z),(w,d,.09),m,.012)
    n=4
    for k in range(n): block('Section plank',(x-w/2+w*(k+.5)/n,0,z+.052),(w/n-.03,d*.94,.02),honey if m is cedar else cedar,.004)
    for q in sides: block('Telescope runner',(x,q*(d/2+.02),z),(w,.05,.13),gold,.008)
for s in sides:
    line('Section strut',(s*1.05,0,.18),(s*.62,0,.63),.05,brass,8)
    for q in sides:
        hem('Rail rope',lambda t:V((s*(1.12-1.12*t),q*.62,1.13-.07*sin(pi*t*.5))),glint,.026,8)
        line('Rail post',(s*.38,q*.52,.77),(s*.38,q*.62,1.06),.026,brass,6)
ball('Slide lock',(0,-.55,.77),.06,red,8)

prop('multihop-kite','A smiling diamond of four silks. Its tether has three equal knots on a brass reel, with none selected.')
plinth(.62,.42,lacquer)
for s in sides: beam('Reel cheek',(s*.24,0,.1),(s*.24,0,.42),.05,.2,brass,.01)
barrel('Tether reel',(0,0,.32),.15,.42,madder,X,14)
for q in (-.12,0,.12): barrel('Wound tether',(q,0,.32),.17,.06,glint,X,12)
line('Reel crank',(.27,0,.32),(.42,-.06,.45),.026,gold,6)
ball('Crank pearl',(.44,-.07,.47),.05,red,8)
path=[(0,-.1,.46),(-.14,-.12,.68),(.1,-.12,.92),(-.05,-.08,1.12),(0,.0,1.24)]
sweep('Tether',path,.024,gold,6)
for p in path[1:4]:
    ball('Tether knot',p,(.075,.06,.05),pearl,8)
    for s in sides: line('Knot ear',p,V(p)+X*s*.13+Z*.05,.028,pearl,5,.012)
c=V((0,.02,2.13))
tips=[c-X*1.02,c-U*.93,c+X*1.02,c+U*.97]
heart=c+F*.14
tone=(coral,plum,violet,saffron)
for i in range(4):
    a,b=tips[i],tips[(i+1)%4]
    m1=heart.lerp(a,.5)+F*.03
    m2=heart.lerp(b,.5)+F*.03
    mesh('Kite silk',[heart,a,b,m1,m2],[(0,3,4),(3,1,2),(3,2,4)],tone[i])
    line('Kite frame',a,b,.034,gold,7)
    line('Kite spar',heart+F*.03,a+F*.02,.022,glint,6)
    ball('Kite corner',a,.055,gold,8)
for s in sides:
    q=c+X*s*.27+U*.16+F*.2
    ball('Kite eye',q,(.12,.06,.14),pearl,12)
    ball('Kite pupil',q+F*.055-X*s*.02,(.06,.035,.075),ink,10)
    ball('Kite glint',q+F*.09+U*.03-X*.02,.018,pearl,6)
hem('Kite smile',lambda t:c+X*(.44*t-.22)-U*(.14+.09*sin(pi*t))+F*.2,pearl,.024,8)
for s in sides:
    base=c+X*s*.98
    sweep('Side ribbon',[base,base-U*.2-X*s*.06,base-U*.4+X*s*.02,base-U*.6-X*s*.08],[.03,.05,.04,.008],coral if s<0 else saffron,6)

prop('phoenix-reset-brazier','An enamel hearth with three matching slits. Three feathers lie folded on the ash and open behind the room fire after a reset.')
plinth(.68,.48,lacquer)
turned('Hearth bowl',0,0,[(.12,.3),(.2,.36),(.34,.5),(.5,.62),(.6,.66)],peacock,22,.7)
arc('Hearth rim',(0,0,.6),.66,.045,gold,n=26,h=.462)
oval('Hearth ash',0,0,.6,.6,.41,.03,ash,20)
for i in range(3):
    a=(i-1)*.55
    p=V((.52*sin(a),-.375*cos(a),.38))
    d=V((sin(a)*.7,-cos(a),0)).normalized()
    beam('Slit rim',p-Z*.12+d*.015,p+Z*.12+d*.06,.14,.05,gold,.01)
    beam('Hearth slit',p-Z*.085+d*.045,p+Z*.095+d*.085,.075,.04,fire,.008)
for s in sides:
    ring('Hearth handle',(s*.645,0,.42),.07,.02,gold,10)
def plumefan(spread,rise,lift):
    for i,m in enumerate((violet,coral,violet)):
        a=(i-1)*spread
        root=V((0,.16,lift))
        tip=root+V((sin(a)*.62*rise,.04,cos(a)*.62*rise))
        sweep('Crest feather',[root,root.lerp(tip,.4),root.lerp(tip,.78),tip],[.035,.085,.075,.012],m,7)
        sweep('Crest quill',[root-Y*.05,root.lerp(tip,.5)-Y*.09,tip-Y*.02],[.014,.018,.006],glint,5)
with joint('crest_folded',cue='reset',effect='retire'):
    for i,m in enumerate((violet,coral,violet)):
        y=-.06+.1*i
        sweep('Folded feather',[(-.38+.05*i,y,.65),(-.05,y,.72+.03*i),(.24,y,.7),(.42-.04*i,y,.66)],[.02,.06,.055,.012],m,7)
    barrel('Crest band',(.02,.04,.71),.1,.07,gold,X,12)
with joint('crest_open',cue='reset',effect='reveal'): plumefan(.72,.94,.62)
save()
