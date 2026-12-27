# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
"""Twelve woodland instruments for the Forest of a Thousand Echoes."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path[:0]=[str(Path(__file__).resolve().parents[1]),str(Path(__file__).resolve().parents[1]/'W13')]
from atelier import *
assert room=='W16'

bark=col('Concert bark','6a3a36')
heart=col('Sawn heartwood','d98d55')
reed=col('Dry reed','e7b45c')
cane=col('Dark cane','9a5b34')
shell=col('Shell cream','ffe9d2',0,.12)
blush=col('Shell blush','f08f94')
ivorykey=col('Ivory key','fff5de',0,.15)
ebonykey=col('Ebony key','231a33')
rootsilk=col('Root silk','e87aa4',0,.12)


def leaf(p,v,r,m=fern):
    p,v=V(p),V(v)
    w=F.cross(v).normalized()*r
    q=p+v*.45
    mesh('Stage leaf',[p,q+w,p+v,q-w,q+F*r*.6],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],m)


def keys(x,y,z,w,n,h=.26,d=.24):
    """A row of white keys with black keys in the usual groups."""
    for i in range(n):
        a=x+(i+.5-n/2)*w/n
        block('White key',(a,y,z),(w/n*.88,d,.06),ivorykey,.005)
        block('Key front',(a,y-d/2-.008,z-h/2+.03),(w/n*.88,.016,h),ivorykey)
        if i%7 in (0,1,3,4,5) and i<n-1: block('Black key',(a+w/n/2,y+.04,z+.05),(w/n*.5,d*.62,.06),ebonykey,.005)


def scallop(c,r,m1,m2,back=.0,n=7,t=.05):
    """Ribbed shell standing in a plane that leans back from the viewer."""
    c=V(c)
    up=(Z+Y*back).normalized()
    out=(X.cross(up)).normalized()
    if out.y>0: out=-out
    for j in range(n):
        a=(j-(n-1)/2)*(2.3/n)
        b=a-1.15/n
        e=a+1.15/n
        p=lambda q,k:c+(X*sin(q)+up*cos(q))*k
        ridge=out*t
        mesh('Shell flute',[c,p(b,r*.93),p(a,r)+ridge*.5,p(e,r*.93),p(a,r*.55)+ridge],[(0,4,1),(1,4,2),(2,4,3),(3,4,0)],m1 if j%2 else m2)
        ball('Shell scallop',p(a,r*.96),(r*.15,.04,r*.13),m1 if j%2 else m2,7)
    ball('Shell hinge',c+out*.03,(r*.24,.06,r*.14),gold,8)


prop('penguins-branch-baton','One long wand opens into three equal reeds numbered 1, 2 and 3. No reed is raised or marked.')
turned('Baton rest',0,0,[(0,.42),(.09,.42),(.12,.3),(.3,.17),(.4,.21)],peacock,16,.85)
arc('Rest braid',(0,0,.115),.34,.022,gold,n=18,h=.29)
sweep('Long wand',[(-.03,0,.36),(.02,0,.8),(-.02,0,1.2),(0,0,1.5)],[.055,.045,.042,.05],heart,9)
for z in (.55,1.42): barrel('Wand ferrule',(0,0,z),.068,.07,gold,n=10)
for i in range(3):
    x=(i-1)*.44
    sweep('Fork reed',[(0,0,1.46),(x*.45,0,1.66),(x*.9,0,1.8),(x,0,1.96)],[.04,.036,.034,.03],reed,8)
    barrel('Reed mouth',(x,0,2.0),.05,.12,cane,n=9,end=.036)
    disk('Reed number',(x,-.055,2.2),.15,gold,.05,16)
    disk('Reed face',(x,-.085,2.2),.122,night,.02,16)
    line('Number stem',(x,-.02,2.02),(x,-.04,2.12),.022,gold,6)
    word(str(i+1),x,-.1,2.2,.17,pearl,.095)
leaf((.03,-.03,1.0),(.2,0,.12),.05,sprig)
leaf((-.03,-.03,1.12),(-.19,0,.12),.05)

prop('listener-shell-seats','Five equal shell seats have their own brass hinges. All five backs stand open and no port is named.')
oval('Seat bank',0,.05,.05,1.58,.46,.1,bark,28)
oval('Seat rail',0,.05,.11,1.5,.41,.03,gold,28)
for i in range(5):
    x=(i-2)*.61
    y=.0+.05*abs(i-2)
    turned('Seat drum',x,y,[(.12,.17),(.2,.21),(.34,.21),(.4,.24),(.44,.24)],heart,14,.9)
    oval('Seat cushion',x,y-.01,.47,.21,.185,.07,rootsilk,14)
    scallop((x,y+.14,.55),.4,blush,shell,.18,7,.05)
    for s in sides: barrel('Back hinge',(x+s*.1,y+.12,.53),.032,.08,gold,X,8)
    ball('Seat pearl',(x,y-.205,.3),.035,pearl,7)

prop('router-balcony','A tall wooden box carries two matching horns that face the stage. Woven rails close the front.')
block('Balcony floor',(0,0,.06),(2.3,1.12,.12),bark,.02)
block('Horn box',(0,.2,.45),(2.06,.6,.66),cherry,.03)
block('Box cornice',(0,.2,.81),(2.18,.7,.07),gold,.012)
for i in range(4):
    x=(i-1.5)*.48
    block('Box panel',(x,-.115,.47),(.38,.04,.42),lacquer,.01)
    ring('Panel sound hole',(x,-.145,.47),.12,.018,gold,14)
    disk('Panel grille',(x,-.135,.47),.105,ink,.02,14)
line('Balcony rail',(-1.1,-.48,.5),(1.1,-.48,.5),.035,glint,8)
for i in range(12): line('Rail reed',(-1.05+.191*i,-.48,.12),(-1.05+.191*i,-.48,.5),.02,reed if i%2 else cane,6)
for s in sides:
    line('Horn neck',(s*.16,.2,.84),(s*.2,.18,1.0),.06,brass,8)
    horn('Router horn',(s*.2,.18,.98),(s*.72,-.16,1.12),.29,brass)
turned('Balcony finial',0,.2,[(.84,.12),(.98,.07),(1.1,.13),(1.3,.03),(1.42,.01)],peacock,12)

prop('alias-organ','Two ranks of reeds overlap above twenty-three rake teeth and one pedal. Five matching stops stand free at the top.')
block('Organ sill',(0,0,.05),(2.72,1.24,.1),bark,.02)
block('Organ case',(0,.18,.72),(2.56,.72,1.28),plum,.03)
block('Case cornice',(0,.18,1.39),(2.72,.82,.07),gold,.012)
for rank,(n,y,m1,m2) in enumerate(((8,.42,cane,bark),(9,.18,reed,heart))):
    for k in range(n):
        x=(k-(n-1)/2)*.29
        q=abs(x)/1.3
        h=(3.08 if rank==0 else 2.62)-.62*q**1.5
        m=m1 if k%2 else m2
        barrel('Organ reed',(x,y,(1.42+h)/2),.118,h-1.42,m,n=10)
        barrel('Reed ferrule',(x,y,h-.03),.132,.06,gold,n=10)
        barrel('Reed bore',(x,y,h+.004),.09,.01,ink,n=10)
        if rank: board('Reed lip',[(x-.055,1.68),(x+.055,1.68),(x,1.86)],y-.125,.03,ink)
beam('Rank band',(-1.3,.04,1.56),(1.3,.04,1.56),.09,.06,gold,.01)
for i in range(5):
    x=(i-2)*.42
    line('Free stop stem',(x,-.18,1.24),(x,-.34,1.27),.022,silver,6)
    ball('Free stop',(x,-.38,1.28),(.075,.05,.075),aqua,10)
keys(0,-.31,1.03,2.2,16,.2,.26)
block('Rake beam',(0,-.4,.74),(2.44,.07,.07),brass,.01)
for i in range(23): line('Rake tooth',((i-11)*.104,-.42,.72),((i-11)*.104,-.42,.5),.017,gold,5,.01)
for s in sides: line('Pedal rod',(s*.18,-.42,.72),(s*.18,-.5,.2),.026,brass,7)
block('Single pedal',(0,-.5,.17),(.62,.2,.06),red,.014,(.18,0,0))
for s in sides:
    beam('Organ post',(s*1.27,-.24,.1),(s*1.27,-.24,1.36),.12,.12,walnut,.014)
    ball('Post pearl',(s*1.27,-.24,1.44),.07,gold,8)

prop('meeting-tree-dais','A turning stage rides on brass rollers. Knotted silk roots gather beneath its middle.')
oval('Dais base',0,0,.05,1.62,.83,.1,bark,34)
oval('Dais race',0,0,.115,1.52,.77,.03,gold,34)
for i in range(16):
    a=i*tau/16+.1
    ball('Dais roller',(1.42*cos(a),.71*sin(a),.18),(.075,.06,.07),silver,8)
oval('Turning stage',0,0,.32,1.56,.79,.17,plum,34)
oval('Stage border',0,0,.42,1.6,.815,.05,gold,34)
oval('Stage boards',0,0,.49,1.5,.75,.1,heart,34)
oval('Stage felt',0,0,.555,1.4,.69,.03,rootsilk,34)
for i in range(18):
    a=i*tau/18
    gem('Stage diamond',1.56*cos(a),.79*sin(a)-.02,.32,.07,.065,glint) if sin(a)<-.1 else None
for i in range(7):
    a=-pi+(i+.5)*pi/7
    p=[V((r*cos(a+q),.51*r*sin(a+q),z)) for r,q,z in ((1.0,.0,.6),(1.42,.03,.6),(1.6,-.02,.46),(1.585,.04,.24),(1.52,.0,.07))]
    sweep('Silk root',p,[.03,.042,.034,.032,.02],saffron if i%2 else sprig,6)
    ball('Root knot',p[2]*.995,(.06,.03,.055),pearl,8)

prop('soloists-riser','Three leaves slide forward in steps. A vine runs along the back to one closed bud. It lights nothing on its own.')
for k,(rx,ry,y,z,m) in enumerate(((1.0,.58,0,.09,bark),(.84,.46,.08,.3,cherry),(.66,.35,.16,.52,plum))):
    n=20
    pts=[(rx*sin(a),y-ry*cos(a)) for a in [i*tau/n for i in range(n)]]
    board('Stage leaf step',pts,z,.18,m,.014,'Z')
    sweep('Leaf step rim',[(x,v,z+.095) for x,v in pts],.022,gold,5,True)
    line('Leaf step vein',(0,y-ry*.94,z+.1),(0,y+ry*.7,z+.1),.016,glint,5)
    for s in sides:
        for q in (.2,.5): line('Leaf step vein',(0,y-ry*q,z+.1),(s*rx*.55,y-ry*(q-.35),z+.1),.01,glint,4)
vine=[(.0,.1,.6),(.3,.28,.72),(.24,.42,.98),(-.12,.42,1.08),(-.42,.36,.98),(-.52,.3,1.1)]
sweep('Return vine',vine,[.045,.042,.036,.032,.026,.02],fern,7)
for p,v in (((.3,.26,.74),(.24,0,.16)),((.1,.38,1.04),(.1,0,.2)),((-.2,.36,1.07),(-.12,0,.2)),((-.4,.32,.98),(-.24,0,-.06))): leaf(p,v,.075,sprig)
sweep('Music rest',[(-.24,-.06,.62),(-.2,.0,.86),(.2,.0,.86),(.24,-.06,.62)],.022,gold,6)
block('Closed song',(0,-.03,.8),(.38,.03,.26),pearl,.008,(-.2,0,0))
line('Song ribbon',(-.19,-.055,.8),(.19,-.055,.8),.014,madder,5)
ball('Closed bud',(-.53,.29,1.18),(.07,.06,.11),rootsilk,9)

prop('wrong-way-windbreak','Four cloth fins hang from one bough and all lean the same way. Small bark trunks frame the passage.')
oval('Passage base',0,0,.05,.53,.37,.1,bark,20)
oval('Passage moss',0,0,.11,.48,.33,.03,fern,20)
for s in sides:
    sweep('Passage trunk',[(s*.46,.06,.1),(s*.44,.05,.6),(s*.47,.06,1.2),(s*.43,.04,1.88)],[.065,.05,.048,.05],cane,8)
    leaf((s*.45,.0,1.3),(-s*.05,0,.2),.05,sprig)
sweep('Fin bough',[(-.5,.04,1.9),(-.2,.03,1.98),(.2,.03,1.98),(.5,.04,1.9)],.05,bark,8)
for i in range(4):
    x=(i-1.5)*.21
    m=(madder,plum)[i%2]
    fin=lambda u,v:V((x-.1+.17*u+.05*sin((1-v)*2.2),.12-.32*u-.04*sin(v*pi),.34+1.5*v))
    silk('Wind fin',fin,3,7,m)
    hem('Fin hem',lambda t:fin(1,t)-Y*.008,gold,.013,7)
    hem('Fin foot',lambda t:fin(t,0),gold,.013,3)
    for q in (0,1): line('Fin cord',fin(q,1),(fin(q,1).x,.03,1.96),.01,glint,4)

prop('silent-conductors-clock','A metronome has a clear empty socket where the baton belongs. Its membership marks shorten from bottom to top and name no time.')
block('Clock foot',(0,0,.04),(.9,.68,.08),lacquer,.014)
def side(z): return .36-.15*(z-.08)/1.4
pts=[(-side(.08),.08),(side(.08),.08),(side(1.48),1.48),(-side(1.48),1.48)]
board('Metronome body',pts,.05,.46,cherry,.02)
board('Metronome rim',[(x*.9,.14+(z-.08)*.93) for x,z in pts],-.19,.03,gold,.006)
board('Metronome face',[(x*.8,.18+(z-.08)*.88) for x,z in pts],-.21,.03,pearl,.004)
for i in range(8):
    z=.48+.115*i
    w=.215-.02*i
    block('Membership mark',(0,-.23,z),(w*2,.014,.032),(plum,peacock)[i%2])
turned('Clock crown',0,.05,[(1.47,.25),(1.54,.27),(1.6,.12),(1.66,.05)],gold,14,.9)
disk('Socket rim',(0,-.235,.32),.095,gold,.06,16)
disk('Empty baton socket',(0,-.27,.32),.06,ink,.02,14)
line('Winding key',(side(.6)+.0,.05,.6),(side(.6)+.1,.05,.6),.024,brass,6)
ring('Key bow',(side(.6)+.1,.05,.6),.045,.016,gold,10)
for s in sides: ball('Clock foot pearl',(s*.36,-.29,.05),.045,gold,7)

prop('choir-loan-harmonium','A folding case opens five equal label leaves: U, A, O, M and R for uplink, audience, other, monitor and router. None is picked out.')
block('Case foot',(0,0,.05),(2.4,1.1,.1),bark,.02)
for s in sides:
    beam('Folding leg',(s*.98,-.3,.1),(s*.86,-.3,.62),.09,.09,brass,.01)
    beam('Folding leg',(s*.86,.3,.1),(s*.98,.3,.62),.09,.09,brass,.01)
    block('Carry strap',(s*1.17,.06,.84),(.05,.26,.36),madder,.014)
block('Harmonium case',(0,.06,.78),(2.28,.86,.42),walnut,.024)
block('Case rail',(0,.06,1.0),(2.34,.92,.04),gold,.008)
keys(0,-.34,.98,2.0,14,.2,.28)
for i in range(9):
    block('Bellows fold',(0,.2+.02*(i%2),1.05+.04*i),(1.76-.03*(i%2),.52,.036),plum if i%2 else rootsilk,.006)
block('Bellows lid',(0,.21,1.42),(1.86,.6,.05),cherry,.012)
for i,c in enumerate('UAOMR'):
    x=(i-2)*.42
    line('Label hinge',(x-.13,-.1,1.44),(x+.13,-.1,1.44),.022,gold,6)
    block('Port label',(x,-.12,1.6),(.34,.035,.29),pearl,.008)
    block('Label edge',(x,-.108,1.6),(.38,.03,.33),peacock,.008)
    word(c,x,-.145,1.6,.21,ink,.09)
for i in range(5): block('Case inlay',((i-2)*.42,-.38,.67),(.3,.02,.1),gold,.004)

prop('flood-curtain','Ribbons fall over three arches of the same size, longest along the posts. Each arch has its own brass shutter, and all three stand half open.')
block('Curtain sill',(0,.04,.05),(2.28,.7,.1),bark,.02)
for i in range(4): beam('Arch post',((i-1.5)*.72,.14,.1),((i-1.5)*.72,.14,1.5),.1,.14,walnut,.014)
for i in range(3):
    x=(i-1)*.72
    hem('Curtain arch',lambda t:V((x-.31*cos(pi*t),.05,1.3+.3*sin(pi*t))),gold,.03,12)
    block('Arch shade',(x,.24,.72),(.6,.03,1.2),night)
    block('Arch shutter',(x,.1,.8),(.58,.05,.46),brass,.012)
    for k in range(3): block('Shutter slat',(x,.066,.67+.13*k),(.5,.02,.04),gold,.004)
    ball('Shutter ring',(x,.04,.6),.04,red,7)
block('Curtain rail',(0,.06,2.36),(2.28,.26,.1),cherry,.016)
for i in range(16):
    x=(i-7.5)*.143
    near=min(abs(x-q) for q in (-1.08,-.36,.36,1.08))
    low=.3 if near<.09 else 1.12
    fall=lambda u,v:V((x-.06+.12*u,-.04-.05*sin(v*5+i),low+(2.36-low)*v))
    silk('Ribbon fall',fall,1,6,(madder,rootsilk,plum)[i%3])
    gem('Ribbon weight',x,-.05-.05*sin(i),low-.02,.045,.06,gold)
for s in sides: turned('Curtain finial',s*1.05,.06,[(2.4,.07),(2.45,.04),(2.475,.01)],gold,8)

prop('source-duet-shells','Two equal conches meet at one reed and one listening tube. The selector stands exactly in the middle.')
oval('Duet base',0,0,.05,1.12,.5,.1,bark,28)
oval('Duet felt',0,0,.11,1.05,.45,.03,plum,28)
for s in sides:
    c=V((s*.53,.1,.76))
    turned('Conch stand',c.x,.1,[(.12,.22),(.2,.12),(.34,.16)],brass,12)
    pts,rad=[],[]
    for i in range(30):
        a=i*.33
        k=.03+.0106*i
        pts.append(c+V((s*(-k*cos(a))*.95,-.13+.006*i,k*sin(a)*.95)))
        rad.append(.032+.0046*i)
    sweep('Duet conch',pts,rad,shell,10)
    for i in range(8,29,3): sweep('Conch rib',[pts[i],pts[i].lerp(pts[i+1],.35)],rad[i]*1.08,blush,10)
    d=(pts[-1]-pts[-2]).normalized()
    m=(d+V((0,-.8,.35))).normalized()
    barrel('Conch mouth',pts[-1]+m*.05,.19,.12,shell,m,16,.27)
    barrel('Conch rim',pts[-1]+m*.115,.275,.03,gold,m,16)
    barrel('Conch hollow',pts[-1]+m*.13,.235,.015,rootsilk,m,16)
    sweep('Joining tube',[(s*.6,-.12,.4),(s*.36,-.26,.34),(s*.1,-.32,.4)],.042,brass,8)
block('Reed valve',(0,-.32,.42),(.24,.18,.2),gold,.016)
line('Selecting reed',(0,-.36,.5),(0,-.38,.8),.032,reed,8,.024)
ball('Reed pearl',(0,-.38,.83),.055,red,8)
sweep('Listening tube',[(0,-.4,.36),(.0,-.46,.24),(.2,-.45,.17),(.36,-.42,.2)],.032,peacock,8)
barrel('Listening cup',(.4,-.42,.215),.055,.07,gold,(1,0,.3),10,.09)

prop('rendezvous-speaking-wire','A straight silk line joins two hollow treetops of the same shape. No announcement is moving along it.')
oval('Wire bank',0,0,.04,1.28,.42,.08,bark,28)
for s in sides:
    x=s*1.0
    sweep('Speaking trunk',[(x,.04,.06),(x+s*.03,.04,.4),(x,.04,.74)],[.16,.1,.13],cane,9)
    for a in (-.9,0,.9): line('Speaking root',(x+.08*sin(a),-.02,.16),(x+.24*sin(a),-.3*cos(a),.06),.05,cane,6,.02)
    for i in range(9):
        a=i*tau/9
        ball('Treetop crown',(x+.19*cos(a),.08+.1*sin(a*2),1.03+.2*sin(a)),(.13,.13,.12),fern if i%2 else sprig,8)
    disk('Hollow rim',(x,-.08,1.03),.2,gold,.08,18)
    disk('Hollow treetop',(x,-.125,1.03),.165,night,.02,18)
    ring('Hollow echo',(x,-.135,1.03),.09,.014,rootsilk,14)
line('Taut silk',(-1.0,-.17,1.03),(1.0,-.17,1.03),.018,pearl,7)
for s in sides: ball('Silk knot',(s*1.0,-.17,1.03),.045,madder,8)
for i in range(5): line('Silk whipping',((i-2)*.16-.015,-.17,1.03),((i-2)*.16+.015,-.17,1.03),.028,saffron,7)
line('Wire prop',(0,.0,.08),(0,-.15,1.0),.024,brass,7)
save()
