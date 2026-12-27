# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
"""Twelve oak and cork fittings for the parliament of Area Zero."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from workshop import *
assert room=='W10'

cork=col('Council cork','c48a55')
pale=col('Pale cork','e3b27a')
bark=col('Knotted root','4a2e30')
walnut=col('Bench walnut','7d3a2a')
damask=col('Throne damask','9a2338')
shell=col('Conch cream','fbe6c4')
blush=col('Conch blush','f3a184')
willow=col('Green willow','a8a950')
osier=col('Osier brown','a06a3c')
moss2=col('Council moss','5c8a42')
cap=col('Acorn cap','8a5230')
nut=col('Acorn shell','d08a3e')
salmon=col('Salmon silk','ff7f66',.1,.1)
stream=col('Ladder water','36b3c0',.1,.16)
canvas=col('Bare canvas','f7ead0',0,.12)
grain=col('Sifted flour','fff3d6',0,.15)
rock=col('River stone','7c8790')
rock2=col('Wet stone','5b6878')


def oval(name,x,y,z,rx,ry,h,m,n=22,end=1):
    barrel(name,(x,y,z),rx,h,m,n=n,end=rx*end).scale.y=ry/rx


def frond(p,v,r,m=moss2):
    p,v=V(p),V(v)
    w=F.cross(v).normalized()*r
    q=p+v*.45
    mesh('Oak leaf',[p,q+w,p+v,q-w,q+F*r*.6],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],m)


def tag(p,r,text,m=ink,face=glint,h=None):
    p=V(p)
    disk('Badge',p,r,m,.05,16)
    ring('Badge rim',p-Y*.03,r*.96,r*.13,gold,16)
    if text: digit(text,p.x,p.y-.045,p.z,h or r*1.05,face)


prop('council-amphitheatre','Three cork tiers curve around a double dais. The ruby seat stands one step above the jade seat. The other cushions match.')
oval('Council floor',0,0,.05,.76,.86,.1,bark)
oval('Council inlay',0,0,.11,.72,.82,.03,gold)
for j,(r,h,n) in enumerate(((.42,.34,6),(.55,.62,8),(.68,.9,10))):
    for i in range(n):
        a=-.16*pi+(i+.5)*1.32*pi/n
        x,y=r*cos(a),r*1.12*sin(a)
        w=r*1.32*pi/n*.98
        turn=(0,0,atan2(1.12*cos(a),-sin(a)))
        block('Cork seat',(x,y,.1+h/2),(w,.15,h),cork if (i+j)%2 else pale,.014,turn)
        block('Seat cushion',(x*.97,y*.97,.13+h),(w*.72,.12,.05),moss2,.012,turn)
for j,(z,rx) in enumerate(((.17,.36),(.31,.29))): oval('Dais step',0,-.28,z,rx,.27,.14,walnut if j==0 else honey,18)
oval('Dais rim',0,-.28,.385,.3,.28,.025,gold,18)
block('High dais',(-.13,-.27,.47),(.25,.32,.17),walnut,.014)
for s,m,z in ((-1,damask,.56),(1,teal,.4)):
    x=s*.13
    block('Officer seat',(x,-.3,z+.08),(.22,.24,.16),gold,.014)
    block('Officer cushion',(x,-.33,z+.18),(.18,.18,.06),m,.014)
    board('Officer back',[(x-.115,z+.1),(x+.115,z+.1),(x+.115,z+.5),(x,z+.68),(x-.115,z+.5)],-.17,.06,gold,.01)
    board('Officer velvet',[(x-.08,z+.2),(x+.08,z+.2),(x+.08,z+.48),(x,z+.61),(x-.08,z+.48)],-.21,.03,m)
    ball('Officer finial',(x,-.17,z+.7),.035,glint,8)

prop('election-conch','The shell winds down to one small zero behind two bars. Four pearls stand on rising steps before the open lip.')
block('Conch bed',(.05,0,.05),(2.0,1.1,.1),bark,.02)
for x in (-.62,.42): board('Conch cradle',[(x-.18,.1),(x+.18,.1),(x+.24,.36),(x,.24),(x-.24,.36)],.02,.6,walnut,.014)
c=V((-.24,.02,.92))
pts=[];rad=[]
for i in range(43):
    a=-2.5*pi+i*.3
    r=.11+.0076*i
    pts.append(c+X*r*cos(a)+Z*r*sin(a)-Y*(.16-.0036*i))
    rad.append(.04+.0045*i)
# Two full turns, then the last chamber opens to the right.
pts+=[V((.12,.0,.52)),V((.42,-.03,.75)),V((.66,-.1,1.12))]
rad+=[.255,.31,.35]
sweep('Conch coil',pts,rad,shell,12)
for i in range(21,41,2): sweep('Conch rib',[pts[i],pts[i].lerp(pts[i+1],.28)],rad[i]*1.05,blush,12)
d=(pts[-1]-pts[-2]).normalized()
d=(d-Y*.75).normalized()
lip=pts[-1]+d*.06
barrel('Conch lip',lip,.37,.16,shell,d,20,.44)
barrel('Conch lip rim',lip+d*.085,.44,.035,gold,d,20)
barrel('Conch blush mouth',lip+d*.106,.39,.012,blush,d,20)
barrel('Conch throat',lip+d*.115,.22,.012,damask,d,18)
for i in range(4):
    h=.1+.075*i
    block('Order step',(-.3+i*.25,-.44,.1+h/2),(.22,.18,h),cork if i%2 else pale,.01)
    ball('Order pearl',(-.3+i*.25,-.44,.16+h),.06,glint,9)
tag((c.x,-.17,c.z),.2,'0',ink,glint,.25)
for x in (-.115,.115): line('Zero bar',(c.x+x,-.24,c.z-.17),(c.x+x,-.24,c.z+.17),.024,steel,7)

prop('brunos-late-gate','A willow wicket opens inward only. Bruno looks over it with a 200 plate while two little hats keep the front seats.')
block('Gate sill',(0,0,.05),(2.16,1.14,.1),bark,.02)
for s in sides:
    barrel('Gate post',(s*.95,.1,.78),.09,1.4,walnut,n=10)
    barrel('Post cap',(s*.95,.1,1.51),.13,.1,gold,n=10,end=.04)
    for z in (.3,1.15): barrel('Post binding',(s*.95,.1,z),.105,.06,osier,n=10)
ball('Bruno mane',(0,.3,1.52),(.52,.23,.44),bark,12)
ball('Bruno brow',(0,.16,1.58),(.36,.22,.34),osier,12)
ball('Bruno muzzle',(0,-.0,1.42),(.23,.16,.16),pale,10)
for s in sides:
    sweep('Bruno horn',[(s*.36,.22,1.72),(s*.66,.2,1.76),(s*.79,.18,1.96),(s*.72,.18,2.16)],[.1,.085,.05,.01],shell,8)
    ball('Bruno eye',(s*.15,-.03,1.67),(.075,.05,.085),ivory,10)
    ball('Bruno pupil',(s*.14,-.075,1.665),(.04,.025,.05),ink,8)
    ball('Bruno nostril',(s*.08,-.15,1.45),(.035,.02,.025),bark,6)
for i in range(5): ball('Bruno curl',(-.28+.14*i,.1,1.9+.05*cos((i-2)*.8)),(.12,.13,.11),bark,8)
for i in range(9):
    x=-.8+i*.2
    line('Willow stake',(x,-.02,.12),(x,-.02,1.18+.06*(i%2)),.03,osier,6)
for j in range(6):
    z=.24+j*.17
    sweep('Willow weave',[(-.86+k*.108,-.02+.055*(1 if (k//2+j)%2 else -1),z) for k in range(17)],.044,willow if j%2 else pale,5)
for z in (.32,1.0): barrel('Wicket hinge',(-.86,-.03,z),.05,.15,gold,n=8)
beam('One-way pawl',(.92,-.12,1.12),(.62,-.14,.98),.07,.06,steel,.008)
ball('Pawl pin',(.92,-.14,1.13),.06,red,8)
board('Inward arrow',[(-.13,.98),(.13,.98),(0,.8)],-.115,.03,red,.004)
block('Priority plate',(0,-.14,1.13),(.52,.04,.21),ink,.01)
digit('200',0,-.17,1.13,.16,glint)
for s,m in ((-1,damask),(1,teal)):
    x=s*.5
    block('Occupied seat',(x,-.38,.3),(.5,.3,.34),walnut,.02)
    board('Occupied back',[(x-.27,.2),(x+.27,.2),(x+.27,.58),(x,.68),(x-.27,.58)],-.5,.07,m,.014)
    barrel('Occupant hat',(x,-.36,.76),.16,.16,ink,n=12,end=.12)
    barrel('Hat brim',(x,-.36,.69),.24,.035,ink,n=14)
    barrel('Hat band',(x,-.36,.73),.165,.045,m,n=12)

prop('backups-empty-easel','A spare stand holds an untouched canvas. Five cords already reach five small council seats.')
for s in sides: beam('Easel leg',(s*.68,-.2,.02),(s*.12,.06,2.02),.09,.08,honey,.014)
beam('Easel strut',(0,.44,.02),(0,.1,1.9),.08,.07,oak,.012)
block('Easel head',(0,.04,2.03),(.36,.12,.11),walnut,.014)
block('Canvas edge',(0,-.09,1.33),(1.32,.07,1.18),oak,.012)
block('Bare canvas',(0,-.135,1.33),(1.22,.03,1.08),canvas,.008)
for s in sides:
    for z in (.84,1.82): block('Canvas tack',(s*.57,-.155,z),(.05,.02,.05),brass)
block('Paint shelf',(0,-.2,.7),(1.46,.24,.07),walnut,.014)
line('Clean brush',(-.46,-.3,.76),(-.12,-.28,.76),.02,honey,6)
ball('Clean bristle',(-.07,-.28,.76),(.06,.03,.03),ivory,6)
block('Seat rail',(0,-.4,.05),(1.78,.16,.1),bark,.016)
for i in range(5):
    x=(i-2)*.39
    block('Member seat',(x,-.4,.16),(.22,.14,.13),pale if i%2 else cork,.012)
    block('Member back',(x,-.34,.27),(.22,.05,.18),moss2,.012)
    ball('Seat eyelet',(x,-.4,.25),.04,gold,8)
    sweep('Ready tether',[(x,-.42,.26),(x*.86,-.38,.46),(x*.55,-.33,.66)],.018,red,6)
disk('Reserve mark',(0,-.33,.7),.075,teal,.04,14)
star('Reserve star',0,-.355,.7,.055,glint)

prop('area-zero-torc','A twisted gold torc stays open at the crown. Hinged bridges cross between a side marked 1 and the side marked 0.')
block('Torc sole',(0,0,.06),(1.3,.56,.12),bark,.02)
for s in sides: beam('Torc cradle',(s*.52,0,.1),(s*.3,0,.3),.16,.2,walnut,.014)
c=V((0,0,1.23))
R=1.08
turnaround=[pi/2+.17+k*(tau-.34)/44 for k in range(45)]
sweep('Open torc',[c+X*R*cos(a)+Z*R*sin(a) for a in turnaround],.085,gold,10)
for q in range(2):
    sweep('Torc twist',[c+X*(R+.09*cos(k*.9+q*pi))*cos(a)+Z*(R+.09*cos(k*.9+q*pi))*sin(a)-Y*.09*sin(k*.9+q*pi)
        for k,a in enumerate([pi/2+.2+j*(tau-.4)/88 for j in range(89)])],.026,copper if q else gold,5)
for s in sides:
    a=pi/2+s*.15
    ball('Torc terminal',c+X*R*cos(a)*1.02+Z*R*sin(a),(.12,.12,.13),brass,12)
    ball('Terminal jewel',c+X*R*cos(a)*1.02+Z*R*sin(a)-Y*.11,.05,red if s>0 else aqua,8)
for z in (1.42,1.84):
    half=(R*R-(z-c.z)**2)**.5-.06
    for s in sides:
        beam('Hinged bridge',(s*half,-.02,z),(s*.06,-.02,z+.06),.2,.07,damask if s<0 else teal,.01)
        for k in range(4): block('Bridge plank',(s*(half-.1-k*(half-.2)/3.4),-.03,z+.045+.013*k),(.05,.24,.03),pale,.006)
        line('Bridge rail',(s*half,-.13,z+.17),(s*.06,-.13,z+.22),.018,glint,5)
        ball('Torc hinge',(s*half,-.06,z),.075,brass,8)
    barrel('Bridge knuckle',(0,-.02,z+.07),.085,.24,steel,Y,12)
for s,t,m in ((-1,'1',damask),(1,'0',ink)): tag((s*1.08,-.17,1.0),.17,t,m)

prop('stub-flour-sifter','Three sieves narrow upward over an open grain box. The tags 3, 4 and 5 match the sieves in color, from the bottom up.')
block('Grain box floor',(0,0,.04),(.84,.86,.08),bark,.016)
for s in sides:
    block('Grain box side',(s*.38,0,.22),(.07,.8,.32),walnut,.012)
block('Grain box back',(0,.37,.22),(.74,.06,.32),walnut,.012)
block('Grain box lip',(0,-.37,.17),(.8,.06,.22),honey,.01)
ball('Flour heap',(0,-.02,.2),(.3,.3,.13),grain,12)
for x,y in ((-.12,-.24),(.16,-.2),(.02,-.29)): ball('Fallen grain',(x,y,.13),(.045,.035,.03),nut,6)
for x,y in ((-.37,.3),(.37,.3)): line('Sifter post',(x,y,.36),(x*.72,.2,1.25),.032,oak,7)
for i,(z,r,m) in enumerate(((.53,.41,teal),(.8,.36,honey),(1.07,.31,damask))):
    barrel('Sieve wall',(0,-.01,z),r-.02,.17,m,n=20,end=r)
    barrel('Sieve floor',(0,-.01,z+.086),r*.9,.015,ink,n=20)
    arc('Sieve rim',(0,-.01,z+.09),r-.02,.022,gold,n=20)
    for k in range(-2,3):
        x=k*r*.32
        q=(max(.01,(r*.86)**2-x*x))**.5
        line('Sieve wire',(x,-.01-q,z+.1),(x,-.01+q,z+.1),.009,steel,4)
        line('Sieve wire',(-q,x-.01,z+.1),(q,x-.01,z+.1),.009,steel,4)
    # The room's pot covers the middle sieve. Matching tags stay below it.
    disk('Sieve tag',((i-1)*.265,-.415,.18),.115,m,.035,16)
    disk('Sieve tag field',((i-1)*.265,-.43,.18),.09,ink,.03,16)
    digit(str(3+i),(i-1)*.265,-.45,.18,.13,glint)

prop('squirrels-acorn-vault','Two little acorn doors share one broad opening. A single 0/0 token fills the whole threshold.')
oval('Vault foot',0,.02,.05,.58,.42,.1,bark,18)
for a in range(6): frond((.4*cos(a*pi/5),-.2-.1*sin(a*pi/5),.08),(.2*cos(a*pi/5),-.08,.07),.07)
ball('Acorn body',(0,.05,.62),(.48,.38,.52),nut,18)
board('Broad opening',[(-.31,.3),(.31,.3),(.34,.56),(.24,.82),(-.24,.82),(-.34,.56)],-.27,.12,ink,.01)
sweep('Opening rim',[(-.32,-.34,.3),(-.35,-.34,.56),(-.25,-.34,.83),(.25,-.34,.83),(.35,-.34,.56),(.32,-.34,.3)],.032,gold,7)
block('Vault threshold',(0,-.33,.27),(.72,.16,.07),walnut,.012)
for s in sides:
    board('Split acorn door',[(s*.36,.3),(s*.57,.34),(s*.6,.58),(s*.5,.82),(s*.36,.8)],-.35,.055,honey,.012)
    for z in (.42,.7): ball('Door hinge',(s*.355,-.37,z),.036,brass,8)
    line('Door grain',(s*.47,-.385,.4),(s*.49,-.385,.72),.013,cap,5)
block('Default token',(0,-.35,.54),(.46,.05,.26),paper,.014)
digit('0/0',0,-.385,.54,.18,ruby)
ball('Acorn cap',(0,.05,.93),(.57,.42,.27),cap,18)
for j in range(3):
    for i in range(9-j*2):
        a=pi+(i+.5)*pi/(9-j*2)
        r=(.57,.5,.36)[j]
        ball('Cap scale',(r*cos(a),.05+.75*r*sin(a),.93+.09*j),(.075,.045,.07),(pale,oak,pale)[j],6)
sweep('Acorn stem',[(0,.05,1.16),(.02,.05,1.28),(.12,.05,1.42)],[.06,.05,.035],bark,7)
frond((.05,.04,1.26),(-.32,0,.1),.09)

prop('nssa-sluice','A salmon tagged 7 climbs four pools on the left. One stone tongue slides between the pools and the lower channel.')
block('River bed',(0,0,.05),(2.6,1.28,.1),bark,.02)
for i in range(4):
    x=-1.12+i*.36
    h=.16+.13*i
    block('Ladder pool',(x,0,.1+h/2),(.35,1.12,h),rock if i%2 else rock2,.018)
    block('Pool water',(x,-.03,.11+h),(.27,.88,.04),stream,.008)
    block('Pool fall',(x-.165,-.5,.06+h),(.03,.14,.17),aqua,.006)
    line('Pool foam',(x-.12,-.46,.14+h),(x+.12,-.46,.14+h),.018,grain,5)
for x in (.13,.57):
    block('Sluice pier',(x,-.02,.63),(.1,.96,1.06),rock,.024)
    block('Pier cap',(x,-.02,1.17),(.15,1.0,.07),pale,.012)
block('Sluice shade',(.35,.3,.6),(.36,.06,.96),ink)
block('Sluice beam',(.35,-.3,1.12),(.36,.2,.09),walnut,.01)
board('Stone tongue',[(.2,.95),(.5,.95),(.5,.5),(.46,.4),(.35,.34),(.24,.4),(.2,.5)],-.36,.12,ivory,.018)
for z in (.56,.68,.8): block('Tongue cut',(.35,-.43,z),(.2,.03,.035),damask)
line('Tongue screw',(.35,-.36,.94),(.35,-.36,1.1),.035,steel,8)
barrel('Tongue wheel',(.35,-.42,1.1),.1,.05,red,-Y,14)
block('Gate water',(.35,-.2,.14),(.34,.86,.08),aqua,.008)
block('Lower channel',(.91,0,.17),(.84,1.12,.14),rock2,.018)
block('Channel water',(.93,-.03,.25),(.8,.78,.04),water,.008)
for y in sides: block('Channel bank',(.91,y*.52,.29),(.84,.16,.16),rock,.02)
for i in range(3): arc('Downstream ripple',(.72+i*.23,-.05,.28),.12,.016,aqua,-1.2,1.2,X,Y,8)
fish=[(-1.0,-.42,.84),(-.78,-.42,1.0),(-.5,-.42,1.02),(-.28,-.42,.9)]
sweep('Climbing salmon',fish,[.025,.1,.14,.05],salmon,10)
board('Salmon tail',[(-1.16,.88),(-.98,.86),(-1.05,.68),(-1.2,.7),(-1.12,.78)],-.42,.03,salmon)
board('Salmon fin',[(-.74,1.1),(-.52,1.14),(-.68,1.21)],-.42,.03,damask)
ball('Salmon eye',(-.36,-.52,1.0),.026,ink,6)
tag((-.62,-.55,.99),.115,'7',ink,glint,.13)

prop('translators-paddle-press','The carved paddle has a jade face cut 7 and a gold face cut 5. A small P catch holds its axle above the clean sheet.')
block('Press foot',(0,0,.05),(1.08,1.04,.1),bark,.02)
for s in sides:
    block('Press cheek',(s*.46,.1,.5),(.1,.3,.82),walnut,.018)
    block('Cheek cap',(s*.46,.1,.94),(.15,.36,.07),gold,.01)
block('Press bed',(0,-.18,.18),(.8,.6,.14),rock,.018)
block('Clean sheet',(0,-.24,.265),(.62,.42,.025),paper,.004,(.1,0,0))
line('Paddle axle',(-.48,.02,.72),(.48,.02,.72),.045,steel,10)
half=[(0,.36),(.17,.4),(.27,.56),(.29,.82),(.2,1.02),(0,1.1)]
for s,m,t in ((-1,teal,'7'),(1,gold,'5')):
    board('Cut paddle face',[(s*x,z) for x,z in half],-.06,.12,m,.012)
    digit(t,s*.135,-.14,.74,.22,glint if s<0 else ink)
line('Paddle seam',(0,-.13,.37),(0,-.13,1.09),.014,ink,5)
for j in range(3):
    line('Jade face wave',(-.22,-.13,.48+.05*j),(-.05,-.13,.46+.05*j),.012,aqua,4)
    block('Gold face diamond',(.09+.06*j,-.13,.5),(.035,.02,.035),damask,0,(0,.785,0))
line('Paddle stem',(0,-.04,1.08),(0,-.02,1.3),.055,honey,9)
ball('Paddle knob',(0,-.02,1.33),(.09,.08,.07),red,10)
c=V((.435,-.11,.72))
disk('P catch',c,.115,ink,.06,16)
ring('P catch rim',c-Y*.035,.105,.018,gold,14)
for a,b in (((-.035,-.065),(-.035,.065)),((-.035,.065),(.035,.055)),((.035,.055),(.035,.005)),((.035,.005),(-.035,-.005))):
    line('P bit',(c.x+a[0],c.y-.055,c.z+a[1]),(c.x+b[0],c.y-.055,c.z+b[1]),.013,glint,5)
beam('Catch pawl',(.44,-.12,.82),(.3,-.13,1.0),.05,.05,steel,.006)

prop('external-toll-ramp','The interior stretch lifts out by two handles. The outer milestone is fixed to its own stone.')
block('Ramp sole',(0,0,.04),(2.58,1.3,.08),bark,.016)
heights=(.2,.36,.52,.68)
for i,h in enumerate(heights):
    x=-1.08+i*.42
    interior=i in (1,2)
    lift=.09 if interior else 0
    base=.08+lift
    block('Interior step' if interior else 'Fixed step',(x,0 if i<3 else -.02,base+h/2),(.4,1.1 if i<3 else 1.26,h),pale if interior else teal,.018)
    edge_y=-.55 if i<3 else -.65
    block('Step nosing',(x,edge_y,base+h-.03),(.4,.05,.07),gold if not interior else copper,.006)
    disk('Toll coin',(x,edge_y-.012,base+h*.45+.02),.085,gold,.035,16)
    star('Toll star',x,edge_y-.022,base+h*.45+.02,.05,ruby)
block('Lift shadow',(-.45,0,.105),(.84,1.0,.05),ink)
for x in (-.76,-.14): beam('Section guide',(x-.03,-.6,.1),(x-.03,-.6,.62 if x>-.5 else .44),.035,.04,steel,.004)
for x,z in ((-.66,.52),(-.24,.68)): arc('Lifting handle',(x,-.32,z+.015),.13,.026,red,0,pi,X,Z,10,.14)
block('Outer landing',(.64,-.02,.42),(.44,1.26,.68),teal,.018)
block('Landing rim',(.64,-.65,.74),(.44,.05,.07),gold,.006)
# The seed post never shares a joint with the removable steps.
block('Milestone bed',(1.05,0,.3),(.36,1.0,.44),rock2,.02)
board('Outer milestone',[(.88,.5),(1.22,.5),(1.22,1.12),(1.05,1.32),(.88,1.12)],-.05,.4,rock,.02)
disk('Milestone seal',(1.05,-.265,1.02),.12,ink,.04,16)
ring('Milestone rim',(1.05,-.285,1.02),.115,.018,gold,16)
star('Milestone star',1.05,-.3,1.02,.085,glint)
for z in (.6,.7,.8): line('Milestone course',(.93,-.262,z),(1.17,-.262,z),.016,ivory,5)
for x in (.9,1.2): block('Milestone clamp',(x,-.3,.5),(.07,.1,.1),iron,.008)
line('Toll rail',(-1.22,.5,.66),(.82,.5,1.28),.03,gold,6)
for x,z in ((-1.2,.28),(-.24,.7),(.76,.78)): line('Rail post',(x,.5,z),(x,.5,.66+(x+1.22)*.304),.024,oak,6)

prop('rams-boundary-loom','Five colored silk roads cross a bridge yoke, pass one boundary comb and leave as a single broad braid.')
for s in sides:
    block('Bridge pier',(s*.84,0,.18),(.3,1.02,.36),rock,.024)
    block('Pier cap',(s*.84,0,.39),(.36,1.08,.07),pale,.012)
for y in sides:
    arc('Bridge yoke',(0,y*.4,.28),.76,.06,walnut,.1,pi-.1,X,Z,18,.26)
for i in range(9): block('Yoke plank',(-.72+i*.18,0,.49+.075*cos((i-4)*.38)),(.16,.92,.05),cork if i%2 else honey,.008)
for s in sides:
    block('Loom upright',(s*.9,.06,.86),(.1,.16,.94),walnut,.014)
    ball('Loom acorn',(s*.9,.06,1.335),(.06,.06,.035),gold,8)
block('Loom head',(0,.06,1.25),(1.9,.12,.09),honey,.014)
block('Boundary comb',(.06,-.06,.88),(.1,.3,.6),ink,.014)
for i in range(5): block('Comb tooth',(.06,-.22,.68+i*.1),(.12,.03,.03),glint)
for i,m in enumerate((red,amber,leaf,aqua,salmon)):
    z=.66+.12*i
    disk('Silk peg',(-.86,-.1,z),.045,gold,.12,10)
    sweep('Silk road',[(-.82,-.14,z),(-.42,-.14,z-.01*(i-2)),(-.1,-.15,.88+.045*(i-2)),(.04,-.15,.88+.025*(i-2))],.026,m,6)
for k in range(3):
    sweep('Summary braid',[(.1+j*.058,-.16-.03*sin(j*1.15+k*tau/3),.88+.055*cos(j*1.15+k*tau/3)) for j in range(13)],.042,(jade,gold,teal)[k],6)
barrel('Summary roller',(.86,-.12,.88),.12,.5,pale,Z,14)
for z in (.62,1.14): barrel('Roller cap',(.86,-.12,z),.15,.05,gold,Z,14)
block('Loom shuttle',(-.42,-.3,.52),(.36,.12,.07),damask,.02)

prop('hollow-root-drain','A dark flared root sits between two lit roads. The broad blue backbone passes below its lip.')
oval('Drain earth',0,0,.04,.78,.48,.08,bark,20)
line('Deep backbone',(-.74,-.4,.13),(.74,-.4,.13),.075,water,10)
for i in range(6): line('Backbone band',(-.62+i*.25,-.4,.13),(-.58+i*.25,-.4,.13),.088,gold,10)
barrel('Root throat',(0,.03,.3),.26,.46,bark,n=14,end=.42).scale.y=.72
barrel('Root flare',(0,.03,.57),.4,.12,walnut,n=16,end=.56).scale.y=.7
barrel('Hollow lip',(0,.03,.635),.555,.03,cork,n=18).scale.y=.7
barrel('Hollow',(0,.03,.655),.46,.014,ink,n=18).scale.y=.7
barrel('Deep hollow',(0,.03,.665),.24,.01,coal,n=14).scale.y=.7
for i in range(9):
    a=i*tau/9+.2
    u,v=cos(a),.7*sin(a)
    sweep('Curled root',[(.5*u,.03+.5*v,.64),(.6*u,.03+.56*v,.6),(.56*u,.03+.52*v,.36),(.66*u,.02+.55*v,.09)],[.06,.075,.055,.03],walnut if i%2 else osier,7)
    line('Swallow mark',(.4*u,.03+.4*v,.674),(.3*u,.03+.3*v,.674),.014,osier,5)
for s in sides:
    road=[(s*.75,.36,.12),(s*.74,.1,.46),(s*.73,-.18,.44),(s*.74,-.36,.24)]
    sweep('Live road',road,.045,(leaf if s<0 else amber),7)
    for k in (1,2): ball('Road light',road[k],.06,fire,8)
save()
