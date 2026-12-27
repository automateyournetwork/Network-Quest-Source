# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
"""Twelve cut-glass instruments for the Crystal Routing Citadel."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path[:0]=[str(Path(__file__).resolve().parents[1]),str(Path(__file__).resolve().parents[1]/'W19')]
from crystal import *
assert room=='W22'

prop('citadel-relief-globe','The earlier web stands on the front of a hollow globe. Five equal sockets carry the letters A to E and seven equal rods join them. The northern ribs are raised. No path is picked out.')
dais(1.0,.8,.2,amethyst)
turned('Globe gimbal',0,0,[(.2,.62),(.27,.5),(.36,.2),(.44,.3)],quay,16)
c=V((0,0,1.86))
R=1.36
def ball_at(a,b,r=R): return c+V((r*cos(b)*sin(a),r*cos(b)*cos(a),r*sin(b)))
# The far half of the glass is dark inside, so the web in front stays clear.
groups=[[],[],[]]
for i in range(12):
    for j in range(8):
        a,b=[-pi/2-.12+(pi+.24)*(i+k)/12 for k in (0,1)]
        u,v=[-pi/2+pi*(j+k)/8 for k in (0,1)]
        f=[ball_at(a,u),ball_at(b,u),ball_at(b,v),ball_at(a,v)]
        groups[0 if j>=5 and (i+j)%2 else 1 if (i+j)%2 else 2].append(f)
facets('Hollow glass',zip(deep,groups))
for a in (-pi/2,-1.05,-.52,0,.52,1.05):
    sweep('Meridian rib',[ball_at(a,q*pi/20-pi/2,R*.985) for q in range(1,20)],.016,sapphire[1],5)
ring('Globe rim',c,1.42,.06,gold,36)
ring('Globe inlay',c-Y*.05,1.42,.022,tideglow,36)
for i in range(5):
    a=(i-2)*.42
    sweep('Northern rib',[c+V((1.23*sin(a)*cos(q),1.23*cos(q)*cos(a),1.23*sin(q))) for q in [.78+.11*k for k in range(7)]],.036,(tide[0],sapphire[0])[i%2],6)
arc('Northern ring',c+Z*1.29,.36,.03,gold,0,tau,X,Y,18)
web(lambda k:front(c,sockets[k][0]*.98,sockets[k][1]*.98,(1.36**2-sockets[k][0]**2-sockets[k][1]**2)**.5*.62),.055,tide,.19,midnight,.24)
for s in sides: shard('Globe pin',c+Z*s*1.3,c+Z*s*1.545,.09,moon,6,.6,.3)

prop('static-exit-cleat','Two cleats hold two braids. Their plates read Gi0/1 and Gi0/2, and both short strands end at the same tag, fe80::2. The station text names the neighbours. No route is chosen.')
block('Cleat bed',(0,.12,.06),(2.6,.9,.12),enamel,.02)
block('Bed lip',(0,-.33,.12),(2.64,.07,.05),gold,.008)
for s,t,k in ((-1,tide,'1'),(1,quartz,'2')):
    x=s*.68
    point('Cleat post',(x,.12,.1),(x,.12,1.58),.17,sapphire,8,.9,1.1)
    for q in sides: shard('Cleat horn',(x,.12,1.0),(x+q*.6,.12,1.1),.1,moon,6,.55,.2)
    for i in range(4): arc('Braid turn',(x,.12,.64+.075*i),.235,.045,t[i%2],n=12,h=.22)
    for q in (0,1):
        sweep('Interface braid',[(x-s*.1,-.1,.66+.05*q),(x-s*.3,-.2,.56+.05*q),(x-s*.52,-.12,.6+.05*q),(x-s*.6,.1,.68+.05*q)],.034,t[q],6)
    sweep('Next-hop strand',[(x+s*.1,-.1,.66),(x+s*.17,-.24,.56),(x+s*.08,-.32,.47)],.036,t[1],6)
    tag('Gi0/'+k,x,-.12,1.31,.2)
    q=plaque(x,-.37,.31,1.06,.27,midnight,gold,.05)
    word('fe80::2',x,q,.31,.185,milk,.075,.7)

prop('router-identity-cube','Four rows of eight equal crystal switches, thirty-two in all. Every switch rests in the same position and no identifier is shown.')
dais(1.16,.66,.16,sapphire)
block('Cube core',(0,.04,.86),(2.14,1.0,1.36),enamel,.05)
cut('Cube crown',[(x,.04+y,z) for z,a,b in ((1.52,1.07,.5),(1.68,.86,.36)) for x,y in ((-a,-b),(a,-b),(a,b),(-a,b))],
    [(0,1,2,3),(4,5,6,7)]+[(k,(k+1)%4,(k+1)%4+4,k+4) for k in range(4)],amethyst,.1)
for x in (-1.07,1.07): block('Cube edge',(x,-.46,.86),(.07,.07,1.38),gold,.012)
for z in (.17,1.53): block('Cube edge',(0,-.46,z),(2.2,.07,.07),gold,.012)
for j in range(4):
    z=1.335-.315*j
    block('Switch row',(0,-.47,z),(2.02,.03,.27),midnight,.004)
    for i in range(8):
        x=(i-3.5)*.247
        brilliant('Identity switch',x,-.49,z,.105,tide,6,.09,.55)

prop('neighbour-skywalk','Two landings hang from crystal pylons over a gap. Their facing ends are notched to receive the joints that belong to the room. The gap itself is left empty.')
for s in sides:
    vs=[(s*x,y,z) for z in (.3,.52) for x,y in ((1.0,-.5),(2.02,-.5),(2.02,.5),(1.0,.5))]
    cut('Landing glass',vs,[(0,1,2,3),(4,5,6,7)]+[(k,(k+1)%4,(k+1)%4+4,k+4) for k in range(4)],sapphire,.1)
    for y in (-.3,0,.3): block('Landing tread',(s*1.51,y,.535),(.98,.24,.03),tide[0] if y else moon[0],.006)
    for y in (-.51,.51): line('Landing edge',(s*1.0,y,.53),(s*2.02,y,.53),.032,gold,6)
    for q in (-.34,0,.34): block('Interlock notch',(s*.95,q,.41),(.12,.17,.2),quay,.01)
    for y in (-.46,.46):
        point('Skywalk pylon',(s*1.93,y,.0),(s*1.93,y,1.37),.115,amethyst,6,.86,1)
        for z in (.52,1.02): barrel('Pylon cuff',(s*1.93,y,z),.13,.06,gold,n=10)
        cable=lambda t:V((s*(1.93-.98*t),y,1.1-.8*t+.32*t*t))
        hem('Suspension cable',cable,cord,.022,8)
        for t in (.35,.68): line('Cable hanger',cable(t),(cable(t).x,y,.53),.012,gleam,4)
    for i in range(3): shard('Hanging prism',(s*(1.2+.3*i),-.3,.32),(s*(1.2+.3*i),-.3,.05+.03*i),.085,(tide,orchid,tide)[i],6,.45,.1)

prop('backbone-bifurcation','Two equal arcs cross over a pedestal. A raised gold slot stands empty in front, ready for either charter.')
dais(.72,.62,.22,sapphire)
turned('Selector pedestal',0,.06,[(.22,.4),(.34,.3),(.42,.34)],verdigris,12)
for s,t in ((-1,tide),(1,orchid)):
    pts=[]
    for i in range(15):
        a=pi*i/14
        pts.append(V((s*.17+.46*cos(a),.1+s*.24*cos(a),.42+1.05*sin(a))))
    for i in range(14): shard('Backbone link',pts[i],pts[i+1],.078,t,5,.8,.2)
    for p in (pts[0],pts[-1]): barrel('Arc shoe',p+Z*.02,.11,.1,gold,n=10)
block('Charter stand',(0,-.44,.36),(.2,.16,.3),quay,.012)
block('Charter slot rim',(0,-.47,.66),(.56,.1,.46),gold,.016)
block('Empty charter slot',(0,-.53,.66),(.44,.02,.34),midnight)
glint(0,-.545,.66,.44,.34,sapphire[1])

prop('star-path-lattice','The same web in open prism rods, with the letters A to E, over a small etched copy of the older canopy. All seven rods are equal in both.')
dais(1.08,.62,.14,amethyst)
for a,b in links:
    f=lambda k:V((sockets[k][0]*.82,-.04+sockets[k][1]*.44,.185))
    line('Etched link',f(a),f(b),.016,gold,5)
for k in sockets: oval('Etched socket',sockets[k][0]*.82,-.04+sockets[k][1]*.44,.185,.06,.045,.03,firefly,8)
c=V((0,.06,.9))
for s in sides: beam('Lattice arm',(s*.95,.2,.12),(s*.85,.16,.72),.07,.07,verdigris,.01)
web(lambda k:front(c,sockets[k][0]*.86,sockets[k][1]*.86,.06),.045,tide,.165,midnight,.21)

prop('highland-springboard','One faceted arm bends between two landing shelves of different height. Neither shelf carries a neighbour, a cost or a mark.')
dais(.5,.36,.14,sapphire)
rough('Spring block',0,.04,.2,.62,amethyst)
sweep('Tension coil',[(.17*cos(k*.9),.04+.15*sin(k*.9),.2+.021*k) for k in range(20)],.026,gold,5)
arm=[(-.96,.0,.86),(-.5,.0,.7),(0,.0,.66),(.5,.0,.82),(.98,.0,1.08)]
for a,b in zip(arm,arm[1:]): shard('Tension arm',a,b,.085,moon,6,.82,.18)
for p in arm[1:4]: barrel('Arm band',p,.1,.06,gold,X,10)
for s,z,w,n,t in ((-1,.88,.46,5,tide),(1,1.1,.4,8,orchid)):
    x=s*.92
    vs=[(x+q*w*cos((i+.5)*tau/n)*.6,-.02+q*.4*sin((i+.5)*tau/n),h) for q,h in ((.8,z),(1,z+.09)) for i in range(n)]
    cut('Landing shelf',vs,[tuple(range(n)),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],t,.12)
    sweep('Shelf lip',[(x+w*cos((i+.5)*tau/n)*.6,-.02+.39*sin((i+.5)*tau/n),z+.1) for i in range(n)],.022,gold,5,True)
    shard('Shelf drop',(x,.0,z+.02),(x,.0,z-.34),.09,t,6,.4,.1)

prop('ripng-ice-reeds','Nine open crystal pipes of unequal length rise from a frosted landing. No destination, port or metric is shown.')
dais(1.24,.68,.16,sapphire)
oval('Frosted landing',0,0,.2,1.05,.55,.05,moon[1],14)
heights=(1.5,2.3,1.86,2.6,2.05,1.42,2.42,1.74,2.14)
for i,h in enumerate(heights):
    x=(i-4)*.262
    y=.12 if i%2 else -.1
    t=(tide,amethyst,sapphire)[i%3]
    n=6
    vs=[(x+.135*cos((k+.5)*tau/n),y+.135*sin((k+.5)*tau/n),z) for z in (.2,h) for k in range(n)]
    cut('Ice reed',vs,[tuple(range(n)),tuple(range(n,2*n))]+[(k,(k+1)%n,n+(k+1)%n,n+k) for k in range(n)],t)
    barrel('Reed lip',(x,y,h),.155,.08,gold,n=10)
    barrel('Reed mouth',(x,y,h+.045),.115,.012,midnight,n=10)
    board('Reed voice',[(x-.06,h-.42),(x+.06,h-.42),(x,h-.22)],y-.135,.03,midnight)
for z in (.62,1.0):
    line('Reed cord',(-1.18,-.255,z),(1.18,-.255,z),.03,cord,7)
    for i in range(9): bead(((i-4)*.262,-.28,z),.038,gold)
for i,(x,h) in enumerate(((-1.0,.3),(-.62,.24),(.5,.26),(.92,.32))): rough('Frost tooth',x,-.38,.08,h,moon)

prop('ibis-memory-shard','A thin crystal section sits inside a sandstone arch. Its three bands are cut T, L and V. The bands hold no value or prefix.')
sandstone=glass('sandstone','f2c68a','cd8f55','8f5638',.05)
for s in sides:
    vs=[(s*.92+a*.19,b*.3,z) for z in (0,1.42) for a,b in ((-1,-1),(1,-1),(1,1),(-1,1))]
    cut('Sandstone pier',vs,[(0,1,2,3),(4,5,6,7)]+[(k,(k+1)%4,(k+1)%4+4,k+4) for k in range(4)],sandstone,.05)
    for z in (.1,1.38): block('Pier band',(s*.92,0,z),(.46,.66,.12),sandstone[0],.016)
n=9
for i in range(n):
    a,b=pi*i/n,pi*(i+1)/n
    f=lambda r,w,y: (r*cos(w),y,1.44+r*.74*sin(w))
    pts=[f(r,w,y) for y in (-.28,.28) for r,w in ((.73,a),(1.12,a),(1.12,b),(.73,b))]
    cut('Arch stone',pts,[(0,1,2,3),(4,5,6,7)]+[(k,(k+1)%4,(k+1)%4+4,k+4) for k in range(4)],sandstone,.08 if i%2 else -.02)
block('Sandstone sill',(0,0,.07),(1.5,.6,.14),sandstone[1],.02)
o=[(-.5,.16),(.5,.16),(.62,.7),(.54,1.5),(.2,1.92),(-.24,1.86),(-.56,1.44),(-.62,.6)]
vs=[(x,y,z) for y in (.08,-.08) for x,z in o]+[(x*.86,-.14,1.02+(z-1.02)*.9) for x,z in o]
cut('Memory section',vs,[tuple(range(8)),tuple(range(16,24))]+[(k+m,(k+1)%8+m,(k+1)%8+m+8,k+m+8) for m in (0,8) for k in range(8)],orchid,.05)
for i,k in enumerate('TLV'):
    z=1.42-.4*i
    block('Memory band',(0,-.15,z),(.84,.03,.32),midnight,.005)
    word(k,-.24,-.175,z,.24,firefly,.085)
    for q in range(3): block('Unread line',(.16,-.17,z+.08-.08*q),(.4-.08*(q%2),.012,.026),orchid[1])

prop('family-observatory','A many-sided telescope looks out between two equal orbit rings. One bead reads 4 and the other 6. Neither is selected.')
dais(.72,.52,.16,sapphire)
turned('Observatory pier',-.1,.1,[(.16,.3),(.3,.17),(.62,.14),(.74,.24)],verdigris,12)
c=V((-.1,.03,1.42))
d=V((-.42,-.78,.3)).normalized()
_,s0,q0=around(d)
for a,b,r0,r1,t in ((-.62,-.3,.16,.22,sapphire),(-.3,.24,.27,.3,amethyst),(.24,.66,.36,.46,sapphire)):
    n=10
    vs=[c+d*k+r*(s0*cos((i+.5)*tau/n)+q0*sin((i+.5)*tau/n)) for k,r in ((a,r0),(b,r1)) for i in range(n)]
    cut('Telescope panel',vs,[tuple(range(n)),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],t,.1)
    barrel('Telescope band',c+d*b,r1*1.06,.05,gold,d,20)
barrel('Objective rim',c+d*.68,.47,.06,gold,d,20)
barrel('Objective night',c+d*.7,.41,.05,midnight,d,20)
barrel('Objective glass',c+d*.73,.31,.03,tide[1],d,20)
for a,w in ((-.12,.03),(.03,.016)): line('Objective glint',c+d*.755+s0*a-q0*.17,c+d*.755+s0*(a+.02)+q0*.17,w,gleam,5)
for k,u,m,a in (('4',(X*.92+Z*.38),tide[0],.9),('6',(X*.92-Z*.38),quartz[0],2.3)):
    v=(Z*.86-Y*.5).normalized() if k=='4' else (Z*.86+Y*.5).normalized()
    u=u.normalized()
    at=lambda w:c+V((.12,.0,0))+u*1.04*cos(w)+v*.96*sin(w)
    sweep('Orbit ring',[at(i*tau/34) for i in range(34)],.034,m,6,True)
    p=at(a)
    q=medal(p.x,p.y-.03,p.z,.2)
    word(k,p.x,p.y-.03-.06,p.z,.24,firefly,.09)

prop('hop-limit-cascade','Four equal cups step down one mast. Each tips toward the next and holds one bead. No count is shown.')
dais(.4,.32,.12,sapphire,n=10)
point('Cascade mast',(0,.18,.1),(0,.18,2.2),.085,amethyst,6,.94,1.1)
for i in range(4):
    s=-1 if i%2 else 1
    z=1.72-.47*i
    p=V((-s*.2,-.06,z))
    line('Cup arm',(0,.16,z+.02),p+V((0,.04,-.02)),.028,gold,6)
    n=8
    tip=s*.22
    f=lambda r,h,a: p+V((r*cos(a)*cos(tip)+h*sin(tip),r*.8*sin(a),-r*cos(a)*sin(tip)+h*cos(tip)))
    vs=[f(r,h,(k+.5)*tau/n) for r,h in ((.09,-.15),(.2,.08)) for k in range(n)]
    cut('Tipping cup',vs,[tuple(range(n)),tuple(range(n,2*n))]+[(k,(k+1)%n,n+(k+1)%n,n+k) for k in range(n)],tide)
    sweep('Cup lip',[f(.2,.085,(k+.5)*tau/n) for k in range(n)],.02,gold,5,True)
    ball('Transit bead',p+V((s*.04,-.02,.13)),.085,firefly,9)
    sweep('Fall line',[p+V((s*.2,-.02,.02)),p+V((s*.3,-.02,-.08)),p+V((s*.36,-.02,-.24))],[.018,.016,.006],gleam,5) if i<3 else None

prop('packet-too-big-prism','A notched wedge carries a scale and the size 1280 beside its notch. The outline on its right has the same shape as the one on its left but is smaller.')
dais(1.2,.62,.14,sapphire)
wedge=[(-.42,.16),(.42,.16),(.3,.52),(.14,.62),(.27,.74),(.0,1.72),(-.06,1.72)]
board('Wedge back',[(x*1.09,.1+(z-.1)*1.03) for x,z in wedge],.16,.2,gold,.01)
vs=[(x,.02,z) for x,z in wedge]
facets('Wedge glass',[(iris_,[[(x,-.02,z) for x,z in pts]]) for iris_,pts in ((amethyst[1],wedge[:3]+[(-.24,.92)]),(amethyst[0],[(-.24,.92),(.3,.52),(.14,.62),(.27,.74),(.0,1.72),(-.06,1.72)]))])
board('Wedge glass body',wedge,.03,.09,amethyst[2])
for i in range(9):
    z=.34+.14*i
    x=-.42+.36*(z-.16)/1.56
    line('Calibration',(x+.02,-.05,z),(x+(.2 if i%4==0 else .13)*(1-.45*(z-.3)),-.05,z),.014,gleam,4)
ball('Notch pin',(.2,-.06,.62),.045,firefly,8)
def outline(x,z,w,h,m,t):
    pts=[(x-w/2,z-h/2),(x+w/2,z-h/2),(x+w/2,z+h/2),(x-w/2,z+h/2)]
    sweep('Projected outline',[(u,.0,v) for u,v in pts],t,m,6,True)
    line('Outline fold',(x-w/2,.0,z+h/2),(x,.0,z-.02),t*.6,m,5)
    line('Outline fold',(x+w/2,.0,z+h/2),(x,.0,z-.02),t*.6,m,5)
outline(-.82,.98,.7,.94,orchid[1],.034)
outline(.8,1.16,.5,.6,tide[1],.034)
for s,x,z0 in ((-1,-.82,.5),(1,.8,.84)): line('Outline stem',(x,.0,.15),(x,.0,z0),.028,gold,6)
line('Projected ray',(-.46,-.03,.98),(-.24,-.05,.98),.014,gleam,5)
line('Projected ray',(.18,-.05,1.0),(.54,-.02,1.12),.014,gleam,5)
tag('1280',.8,-.3,.46,.24)
save()
