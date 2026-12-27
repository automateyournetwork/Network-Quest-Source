# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
"""Twelve chamber instruments for the Parliament of a Thousand Paths."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path[:0]=[str(Path(__file__).resolve().parents[1]),str(Path(__file__).resolve().parents[1]/'W13')]
from atelier import *
assert room=='W14'

oil=col('Scented oil','d58a3c',.05,.12)
dusk=col('Evening oil','8b4a78',.05,.08)
sea=col('Charter sea','1d6673',.08)
coast=col('Charter coast','ffdf9b',0,.18)
mirror=col('Mirror face','7fc4e0',.2,.18)
gleam=col('Mirror gleam','f2fdff',0,.6)
iris=col('Outer parasol','5b2f7a')
inkquill=col('Quill shaft','fff1d2',0,.14)

prop('parliament-lectern','Three lacquer tiers rise in a half circle with one horn on each. The middle front is plain, where the room keeps the ballot window and seal.')
for j in range(3):
    rx,ry=1.47-.13*j,.83-.075*j
    z0,z1=.42*j,.42*j+.36
    n=11
    for i in range(n):
        a,b=-pi+pi*i/n,-pi+pi*(i+1)/n
        sector('Lacquer step',.2,rx,ry/rx,a+.012,b-.012,z0,z1,cherry if (i+j)%2 else lacquer,3,.012)
    sector('Tier back',.2,rx,ry/rx,0,pi,z0,z1,lacquer,14)
    sector('Tier rail',rx-.12,rx+.03,ry/rx,-pi,0,z1,z1+.055,gold,22)
for j,x,m in ((0,-1.1,plum),(1,1.02,peacock),(2,-.86,plum)):
    y=-.83*(1-(x/1.47)**2)**.5+.08*j
    z=.2+.42*j
    horn('Tier horn',(x*.86,y+.16,z),(x*1.05,max(y-.1,-.75),z+.1),.15,brass)
block('Clerk desk',(0,-.03,1.36),(2.5,1.0,.1),walnut,.024)
block('Desk cloth',(0,-.03,1.425),(2.34,.92,.03),madder,.008)
for s in sides:
    for k in range(3): tack(s*(.75+.2*k),-.54,1.36,.03)

prop('weight-purse','One robe hangs open. Eight dull lead coins are sewn to its lining. The robe is closed at the hem and has no road leading out.')
plinth(.36,.3,lacquer,h=.08)
line('Robe pole',(0,.1,.08),(0,.1,1.02),.03,brass,8)
sweep('Robe hanger',[(-.3,.06,.9),(-.16,.08,1.0),(0,.1,1.03),(.16,.08,1.0),(.3,.06,.9)],.03,gold,7)
silk('Robe lining',lambda u,v:V(((u-.5)*(.72-.16*v),.1-.03*cos(u*tau*2),.13+.83*v)),14,6,saffron)
for s in sides:
    f=lambda t:V((s*(.37-.09*t),-.03,.12+.82*t))
    def lapel(u,v):
        u=u if s>0 else 1-u
        return V((s*(.2+.19*u-(.1*u)*v+.02*v),-.13+.17*u-.035*sin(u*pi*3),.12+.84*v))
    silk('Robe front',lapel,6,6,plum)
    hem('Robe border',lambda t:lapel(0 if s>0 else 1,t)-Y*.012,gold,.02,8)
    sweep('Robe sleeve',[(s*.27,.05,.92),(s*.35,-.01,.76),(s*.355,-.04,.58)],[.055,.05,.045],plum,8)
for r in range(4):
    for s in sides:
        p=(s*.095,.02,.27+.17*r)
        disk('Lead coin',p,.07,lead,.035,12)
        ring('Coin rim',V(p)-Y*.02,.058,.009,silver,10)
        for q in sides: ball('Coin stitch',V(p)+X*q*.066+Y*-.018,.012,ruby,5)
arc('Robe collar',(0,.06,.98),.1,.03,gold,pi,tau,n=10)
ball('Robe hook',(0,.1,1.075),.035,gold,8)

prop('treaty-sash','Plum silk turns over to its lilac side in the middle. It lies between two hooks and comes off when the room shows P. The room keeps the loose ribbon ends.')
for s in sides:
    turned('Hook base',s*1.22,0,[(0,.13),(.05,.13),(.09,.07),(.14,.045)],brass,12)
    line('Policy post',(s*1.22,0,.12),(s*1.22,0,.68),.035,gold,8)
    sweep('Policy hook',[(s*1.22,0,.66),(s*1.24,0,.76),(s*1.3,-.05,.785),(s*1.32,-.11,.72),(s*1.28,-.12,.67)],.024,glint,7)
with joint('sash_silk',cue='vote',value='P',effect='retire'):
    def swag(t,z):
        """The strip rolls once at the centre and shows its other face."""
        turn=pi/(1+2.718**(-22*(t-.5)))
        x=-1.2+2.4*t
        drop=.31+.33*(2*t-1)**2
        w=.165*(abs(cos(turn))*.9+.1)
        return V((x,-.17+.09*(2*t-1)**2-.05*sin(turn),drop+z*w))
    silk('Plum face',lambda u,v:swag(u*.47,2*v-1),14,4,plum)
    silk('Lilac face',lambda u,v:swag(.53+u*.47,2*v-1),14,4,orchid)
    ball('Sash turn',(0,-.215,.31),(.09,.05,.06),gold,10)
    for q in sides: hem('Sash braid',lambda t:swag(t,q)-Y*.012,gold,.018,26)
    for t in (.1,.2,.3,.7,.8,.9):
        p=swag(t,0)
        star('Treaty stitch',p.x,p.y-.02,p.z,.085,glint if t<.5 else plum)

prop('journey-abacus','Seven matching flags hang on one level wire. Equal gaps leave the count open.')
block('Rostrum foot',(0,0,.04),(1.7,.5,.08),lacquer,.014)
block('Narrow rostrum',(0,.02,.22),(1.5,.3,.3),cherry,.02)
block('Rostrum rail',(0,.02,.39),(1.62,.38,.05),gold,.01)
for i in range(6): gem('Rostrum inlay',-.6+.24*i,-.135,.22,.07,.1,glint)
for s in sides:
    line('Abacus post',(s*.8,.02,.4),(s*.8,.02,1.06),.036,brass,8)
    turned('Post knob',s*.8,.02,[(1.05,.05),(1.1,.075),(1.15,.05),(1.18,.01)],gold,10)
line('Counting wire',(-.8,.02,1.0),(.8,.02,1.0),.018,glint,7)
for i in range(7):
    x=(i-3)*.21
    barrel('Flag ring',(x,.02,1.0),.045,.05,gold,X,10)
    board('Flag bead',[(x-.08,.94),(x+.08,.94),(x+.08,.56),(x,.63),(x-.08,.56)],.0,.05,madder,.006)
    gem('Flag device',x,-.034,.79,.045,.07,pearl)

prop('origin-weather-glass','The letters e, ? and i float level with one another in the same column of oil. Their order is not a ranking.')
plinth(.51,.41,lacquer,h=.1)
turned('Glass collar',0,0,[(.12,.36),(.2,.45),(.3,.47)],brass,22,.8)
turned('Lower oil',0,0,[(.3,.43),(.95,.43)],dusk,24,.78)
turned('Upper oil',0,0,[(.95,.43),(1.68,.43)],oil,24,.78)
for a in [pi+.2+i*(pi-.4)/4 for i in range(5)]:
    if abs(cos(a))>.9: line('Glass gleam',(.45*cos(a),.36*sin(a),.34),(.45*cos(a),.36*sin(a),1.66),.013,gleam,5)
arc('Oil line',(0,0,.95),.44,.014,gold,n=24,h=.345)
for i,(c,m) in enumerate((('e',plum),('?',madder),('i',peacock))):
    x=(i-1)*.29
    y=-.27 if i!=1 else -.335
    disk('Float rim',(x,y,1.36),.145,pearl,.05,18)
    disk('Float glass',(x,y-.028,1.36),.12,m,.03,18)
    word(c,x,y-.055,1.36,.2,gleam,.085)
    line('Float stem',(x,y,1.1),(x,y,1.22),.012,pearl,5)
    ball('Float weight',(x,y,1.08),.035,lead,7)
turned('Glass cap',0,0,[(1.66,.46),(1.76,.47),(1.8,.36),(1.88,.14),(1.955,.02)],gold,22,.8)

prop('neighbour-customs-arch','Two gates match in every part. One level measuring arm turns on the post they share.')
block('Customs sill',(0,.04,.05),(2.66,.9,.1),lacquer,.02)
for x in (-1.24,0,1.24):
    beam('Customs post',(x,.1,.1),(x,.1,1.5),.15,.18,cherry,.018)
    for z in (.2,1.42): block('Post collar',(x,.1,z),(.2,.24,.07),gold,.01)
for s in sides:
    c=s*.62
    pts=[(c-.6,1.46),(c-.54,1.74),(c-.32,1.98),(c,2.16),(c+.32,1.98),(c+.54,1.74),(c+.6,1.46)]
    low=[(c+.46,1.46),(c+.38,1.68),(c+.2,1.84),(c,1.95),(c-.2,1.84),(c-.38,1.68),(c-.46,1.46)]
    board('Pointed arch',pts+low,.1,.22,peacock,.012)
    hem('Arch braid',lambda t:V((pts[round(t*6)][0],-.02,pts[round(t*6)][1])),gold,.025,6)
    for k in range(5):
        x=c+(k-2)*.2
        line('Gate bar',(x,.04,.12),(x,.04,1.02),.028,brass,7)
        gem('Gate point',x,.04,1.09,.045,.09,gold)
    for z in (.32,.82): block('Gate rail',(c,.04,z),(1.0,.06,.07),walnut,.01)
    star('Arch star',c,-.03,2.03,.075,glint)
ball('Measure pivot',(0,-.1,1.24),.085,gold,10)
beam('Measuring arm',(-1.1,-.16,1.24),(1.1,-.16,1.24),.075,.05,pearl,.008)
for i in range(11):
    if i!=5: block('Measure mark',(-1.0+.2*i,-.19,1.255),(.018,.014,.045 if i%2 else .065),ink)
for s in sides: ball('Arm weight',(s*1.12,-.16,1.24),.07,red,9)

prop('prestons-quill-roller','A red cylinder carries three identical quill cuts between two hinged cheeks. An ink tray waits below.')
block('Roller bed',(0,0,.05),(1.72,1.02,.1),lacquer,.02)
block('Ink tray',(0,-.02,.15),(1.3,.82,.1),brass,.014)
block('Ink bath',(0,-.02,.2),(1.18,.7,.02),ink)
for s in sides:
    board('Hinged cheek',[(s*.78-.05,.1),(s*.78+.05,.1),(s*.78+.05,1.22),(s*.78-.05,1.22)],.0,.56,walnut,.016)
    barrel('Cheek hinge',(s*.78,-.3,.16),.05,.16,gold,X,8)
    barrel('Axle cap',(s*.835,0,.74),.12,.06,gold,X,14)
barrel('Quill cylinder',(0,0,.74),.43,1.42,madder,X,26)
for x in (-.69,-.235,.235,.69): barrel('Cylinder band',(x,0,.74),.445,.045,gold,X,26)
for i in range(3):
    x=(i-1)*.46
    def cut(t,w=0): # curve that hugs the cylinder on the side facing the viewer
        a=-.5+1.25*t
        return V((x+w-.07+.14*t,-.445*cos(a),.74+.445*sin(a)))
    sweep('Quill cut',[cut(j/8) for j in range(9)],.016,inkquill,5)
    for k in range(5):
        for q in sides: line('Quill barb',cut(.35+.12*k),cut(.47+.12*k,q*(.12-.012*k)),.02,inkquill,5,.008)
beam('Press arm',(-.78,.12,1.2),(.78,.12,1.2),.1,.1,cedar,.012)
for s in sides: line('Lift handle',(s*.5,.12,1.24),(s*.5,.02,1.44),.034,brass,7)
line('Lift grip',(-.56,.02,1.46),(.56,.02,1.46),.042,peacock,9)

prop('community-patch-book','Four folded leaves carry eight large stitched patches. No two shapes match and one corner of each is loose.')
plinth(.6,.3,walnut,h=.07)
xs=[-.6,-.3,0,.3,.6]
ys=[.12,-.13,.12,-.13,.12]
def leaf(i,u,w,d=.02):
    a,b=V((xs[i],ys[i],0)),V((xs[i+1],ys[i+1],0))
    n=(b-a).cross(Z).normalized()
    return a.lerp(b,u)+Z*w+n*d
for i in range(4):
    silk('Album leaf',lambda u,v:leaf(i,.02+.96*u,.1+1.12*v,0),1,1,pearl if i%2 else bone,False)
    q=[leaf(i,u,z,0) for u,z in ((.02,.1),(.98,.1),(.98,1.22),(.02,1.22))]
    sweep('Leaf binding',q,.016,gold,5,True)
shapes={'round':[(cos(a),sin(a)) for a in [k*tau/14 for k in range(14)]],
 'square':[(-.85,-.85),(.85,-.85),(.85,.85),(-.85,.85)],
 'diamond':[(0,-1.1),(.95,0),(0,1.1),(-.95,0)],
 'tri':[(-1,-.75),(1,-.75),(0,1)],
 'star':[(cos(pi/2+k*pi/5)*(1.12 if k%2==0 else .56),sin(pi/2+k*pi/5)*(1.12 if k%2==0 else .56)) for k in range(10)],
 'cross':[(-.38,-1),(.38,-1),(.38,-.38),(1,-.38),(1,.38),(.38,.38),(.38,1),(-.38,1),(-.38,.38),(-1,.38),(-1,-.38),(-.38,-.38)],
 'shield':[(-.85,.9),(.85,.9),(.85,-.1),(0,-1.05),(-.85,-.1)],
 'hex':[(cos(k*pi/3),sin(k*pi/3)) for k in range(6)]}
tone=(madder,peacock,saffron,plum,violet,coral,fern,cherry)
for k,(label,poly) in enumerate(shapes.items()):
    i,row=k%4,k//4
    wide=((xs[1]-xs[0])**2+.25**2)**.5
    def on(px,pz,d): return leaf(i,.5+px*.125/wide,.41+.51*row+pz*.17,d)
    m=tone[k]
    rim=[on(a*1.18,b*1.18,.016) for a,b in poly]
    face=[on(a,b,.034+.03*(a>.4 and b>.4)) for a,b in poly]
    mesh('Patch edge '+label,[on(0,0,.018)]+rim,[(0,j+1,(j+1)%len(rim)+1) for j in range(len(rim))],glint)
    mesh('Patch '+label,[on(0,0,.04)]+face,[(0,j+1,(j+1)%len(face)+1) for j in range(len(face))],m)
    ball('Patch knot',on(0,0,.045),.022,pearl,6)
for s in sides: barrel('Album end',(s*.6,.12,.66),.035,1.18,cherry,Z,8)
line('Album hanger',(-.62,.12,1.27),(.62,.12,1.27),.028,gold,7)

prop('reflection-screen','A curved silver screen stands beside one arm of three small mirrors. The mirrors carry no peer names.')
plinth(1.12,.56,lacquer,h=.12)
R=1.5
def pane(u,v,d=0):
    a=-.52+1.04*u
    top=.72+1.9*(1-(2*u-1)**4*.42)
    x=.36+(R-d)*sin(a)
    return V((x,.42-(R-d)*(1-cos(a))*1.6-d,.4+(top-.4)*v))
silk('Silver screen',lambda u,v:pane(u,v,.02),16,6,mirror)
hem('Screen frame',lambda t:pane(0,t*4) if t<.25 else pane((t-.25)*2,1) if t<.75 else pane(1,1-(t-.75)*4),gold,.055,36)
hem('Screen sill',lambda t:pane(t,0),gold,.055,12)
hem('Inner braid',lambda t:pane(.05,t*4*.97,.03) if t<.25 else pane(.05+.9*(t-.25)*2,.965,.03) if t<.75 else pane(.95,(1-(t-.75)*4)*.97,.03),plum,.02,36)
for a,b,t in ((.3,.62,.03),(.42,.74,.055),(.5,.8,.02)): sweep('Screen gleam',[pane(a+(b-a)*k/5,.22+.6*k/5,.05) for k in range(6)],t,gleam,5)
for s in sides: line('Screen foot',(.36+s*.45,.2,.1),pane(.5+s*.3,0),.05,brass,8)
root=V((-.44,-.02,.62))
turned('Fan knuckle',-.44,-.02,[(.13,.1),(.3,.05),(.6,.05),(.7,.09),(.76,.03)],brass,10)
for j,(x,z) in enumerate(((-.98,.98),(-1.03,1.62),(-.72,2.2))):
    p=V((x,-.12,z))
    line('Fan arm',root+Z*.06,p+Y*.05,.026,gold,7)
    barrel('Client frame',p,.265,.06,gold,F,18)
    barrel('Client mirror',p+F*.035,.215,.02,celadon,F,18)
    line('Client gleam',p+F*.05-X*.09-U*.08,p+F*.05+X*.05+U*.11,.016,gleam,5)

prop('origin-charter-stencil','A sliding brass stop crosses an uncharted coast. One small island lies outside the only brass outline. The crest below names no AS.')
block('Charter sill',(0,.04,.05),(2.2,.74,.1),lacquer,.02)
for s in sides: beam('Charter easel',(s*.84,.24,.1),(s*.8,.1,.6),.1,.1,walnut,.012)
block('Charter board',(0,.02,.98),(2.24,.1,1.26),gold,.016)
block('Charter sea',(0,-.04,1.0),(2.08,.03,1.08),sea,.008)
land=[(-.98,1.44),(-.52,1.47),(-.2,1.4),(.05,1.46),(.26,1.3),(.12,1.18),(.3,1.02),(.06,.9),(-.02,.72),(-.34,.62),(-.6,.68),(-.98,.6)]
board('Charter coast',land,-.065,.03,coast)
for a,b in (((-.86,1.2),(-.5,1.12)),((-.5,1.12),(-.3,.86)),((-.5,1.12),(-.18,1.24))): line('Charter river',(a[0],-.085,a[1]),(b[0],-.085,b[1]),.014,sea,5)
outline=[(-1.0,1.5),(.4,1.5),(.4,.56),(-1.0,.56)]
sweep('Stencil outline',[(x,-.1,z) for x,z in outline],.026,brass,6,True)
for x,z in ((-.72,.84),(-.16,1.06)): star('Harbour mark',x,-.09,z,.06,madder)
board('Uncharted island',[(.62,.98),(.7,.86),(.86,.88),(.93,1.02),(.84,1.14),(.7,1.12)],-.065,.03,coast)
line('Length rail',(-1.0,-.13,1.57),(1.0,-.13,1.57),.024,glint,7)
for i in range(9): block('Length notch',(-.96+.24*i,-.13,1.605),(.02,.03,.04 if i%2 else .06),gold)
block('Length stop',(.08,-.14,1.07),(.05,.04,1.0),red,.008)
block('Stop slider',(.08,-.14,1.57),(.16,.09,.1),brass,.012)
ball('Stop grip',(.08,-.17,.52),.05,gold,8)
board('Origin crest',[(-.24,.5),(.24,.5),(.24,.26),(0,.12),(-.24,.26)],-.22,.05,plum,.01)
gem('Crest quarter',0,-.25,.34,.1,.12,glint)

prop('crab-delegation-parasol','One broad crest marks the outside. Four small shields with different devices hang from the ribs inside. No AS number is shown.')
plinth(.42,.32,lacquer,h=.08)
line('Parasol mast',(0,.24,.08),(0,.24,2.3),.045,brass,9)
turned('Mast grip',0,.24,[(.08,.12),(.16,.08),(.24,.05)],gold,10)
N=20
def canopy(t,r):
    fold=1+(.05 if round(t*N/tau)%2 else -.035)*r
    return V((1.3*r*cos(t)*fold*.96,.6*r*sin(t)*fold+.03*(1-r),2.31-.5*r**1.7-.05*(round(t*N/tau)%2)*r))
for i in range(N):
    a,b=i*tau/N,(i+1)*tau/N
    pts=[canopy(a,r) if q==0 else canopy(b,r) for r in (1,.72,.4,.06) for q in (0,1)]
    mesh('Pleated canopy',pts,[(2*j,2*j+1,2*j+3,2*j+2) for j in range(3)],iris if i%4<2 else cherry)
sweep('Canopy border',[canopy(i*tau/N,1) for i in range(N)],.026,gold,5,True)
for i in range(0,N,2): ball('Canopy bell',canopy(i*tau/N,1)-Z*.045,.034,glint,7)
turned('Parasol crown',0,.24,[(2.27,.1),(2.33,.08),(2.4,.015)],gold,10)
p=canopy(3*tau/4,.62)+V((0,-.06,.05))
barrel('Shared crest rim',p,.21,.04,gold,F,18)
barrel('Shared crest',p+F*.025,.17,.02,pearl,F,18)
for s in sides: arc('Shared claw',p+F*.05+X*s*.06-U*.01,.07,.02,cherry,pi/2-s*.6,pi/2+s*3.2,X,U,8)
for i,x in enumerate((-.84,-.36,.36,.84)):
    z=1.34-.0*abs(x)
    y=-.02
    line('Inner rib',(0,.24,2.02),(x,y,z+.26),.018,brass,5)
    line('Shield cord',(x,y,z+.27),(x,y,z+.16),.012,gold,5)
    board('Member shield',[(x-.13,z+.16),(x+.13,z+.16),(x+.13,z-.03),(x,z-.17),(x-.13,z-.03)],y-.02,.04,(madder,peacock,saffron,violet)[i],.006)
    if i==0: gem('Shield gem',x,y-.05,z+.02,.06,.08,pearl)
    if i==1: ring('Shield ring',(x,y-.05,z+.02),.055,.018,pearl,12)
    if i==2: star('Shield star',x,y-.05,z+.02,.08,ink,5)
    if i==3:
        for q in (-.03,.05): block('Shield bar',(x,y-.05,z+q),(.15,.02,.035),pearl)

prop('tie-break-staircase','Thirteen split steps climb a narrow spiral. Both halves of every step are the same size. The ballot lamp hangs above the last one.')
plinth(.98,.76,lacquer,h=.08,n=26)
turned('Newel post',0,0,[(.09,.2),(.2,.12),(2.7,.1),(2.78,.17),(2.84,.05)],peacock,14)
for j in range(13):
    a=-.62*pi+j*tau/13
    z=.17*(j+1)+.06
    for q,m in ((0,walnut),(1,cedar)):
        b=a+q*.24
        sector('Split step',.1,.97,.78,b+.012,b+.222,z-.07,z,m,3,.008)
    sector('Step nosing',.93,1.0,.78,a+.012,a+.462,z-.075,z+.012,gold,4)
    e=V((.95*cos(a+.23),.741*sin(a+.23),z))
    line('Stair baluster',e,e+Z*.36,.016,brass,5)
rail=[]
for j in range(13):
    a=-.62*pi+j*tau/13+.23
    rail.append(V((.95*cos(a),.741*sin(a),.17*(j+1)+.42)))
sweep('Stair rail',rail,.034,glint,7)
for p in (rail[0],rail[-1]): ball('Rail pearl',p,.06,gold,8)
turned('Ballot lamp',0,0,[(2.82,.05),(2.86,.15),(2.98,.19),(3.08,.13),(3.12,.07)],amber,12)
turned('Lamp cap',0,0,[(3.1,.15),(3.14,.1),(3.2,.015)],gold,10)
for i in range(4): line('Lamp rib',(.17*cos(i*tau/4+.4),.17*sin(i*tau/4+.4),2.86),(.13*cos(i*tau/4+.4),.13*sin(i*tau/4+.4),3.1),.012,brass,4)
save()
