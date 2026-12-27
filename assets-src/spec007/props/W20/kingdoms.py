# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
"""Twelve cut-glass instruments for the Five Kingdoms of Addressing."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path[:0]=[str(Path(__file__).resolve().parents[1]),str(Path(__file__).resolve().parents[1]/'W19')]
from crystal import *
assert room=='W20'


def petal(root,tip,w,tones,lift=.06):
    """Folded leaf with a raised rib."""
    a,b=V(root),V(tip)
    d=(b-a).normalized()
    q=d.cross(Z).normalized()*w
    n=q.cross(d).normalized()
    if n.z<0: n=-n
    m=a.lerp(b,.55)
    r=m-n*lift
    facets('Glass petal',[(tones[0],[[a,r,m+q],[m+q,r,b]]),(tones[1],[[a,m-q,r],[m-q,b,r]])])


prop('effies-island-ferry','A lily hull in cut glass with an empty deck. A small gold bow stands on its own turntable. The whole boat moves once the room shows it free.')
with joint('ferry_hull',cue='free',effect='across',by=.49):
    x0=-.245
    n=14
    vs=[(x0+r*cos((i+.5)*tau/n),k*r*sin((i+.5)*tau/n),z) for r,k,z in ((.72,.5,0),(1.22,.5,.36)) for i in range(n)]
    cut('Lily keel',vs,[tuple(range(n)),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],lilyglass)
    for k,(r0,r1,z0,z1,w,t) in enumerate(((.98,1.5,.3,.66,.2,lilyglass),(.86,1.3,.34,.82,.17,quartz))):
        for i in range(n):
            a=(i+.5*k)*tau/n
            if k and sin(a)<-.2: continue
            petal((x0+r0*cos(a),.5*r0*sin(a),z0),(x0+r1*cos(a),.5*r1*sin(a),z1),w,t)
    deck=[(x0+1.12*cos(i*tau/24),.53*sin(i*tau/24)) for i in range(24)]
    board('Ferry deck',deck,.4,.07,bronze,0,'Z')
    sweep('Deck lip',[(x,y,.44) for x,y in deck],.026,gold,5,True)
    for y in (-.3,-.1,.1,.3):
        w=1.12*(1-(y/.53)**2)**.5-.08
        block('Deck plank',(x0,y,.44),(2*w,.16,.02),quay)
    # The bow turns on its own ring, clear of the place where the room rests its parcel.
    oval('Bow ring',x0+.92,-.08,.49,.25,.17,.07,verdigris,16)
    oval('Bow lip',x0+.92,-.08,.53,.22,.15,.02,gold,16)
    sweep('Departure bow',[(x0+.84,-.08,.52),(x0+1.0,-.1,.74),(x0+1.17,-.12,.92),(x0+1.3,-.12,1.02)],[.09,.085,.06,.012],firefly,8)
    line('Lantern mast',(x0-1.02,.06,.4),(x0-1.02,.06,1.0),.03,gold,7)
    shard('Stern lantern',(x0-1.02,.06,.94),(x0-1.02,.06,1.33),.11,amberglass,6,.6,.3)
    for i in range(9):
        a=pi+(i+.5)*pi/9
        bead((x0+1.17*cos(a),.585*sin(a),.36),.042)

prop('shoreline-tether','A crystal pier post stands beside the hard gold ring of the router. One knotted cord joins them and goes no further.')
rough('Pier post',-.16,.2,.17,1.38,sapphire)
for z in (.12,1.0): barrel('Post cuff',(-.16,.2,z),.19,.07,gold,n=10)
oval('Pier foot',-.16,.2,.04,.2,.24,.08,bronze,12)
for i in range(3): arc('Cord turn',(-.16,.2,.76+.07*i),.182,.034,cord,n=12,h=.19)
oval('Router foot',.14,-.28,.07,.22,.22,.14,verdigris,12)
barrel('Router stem',(.14,-.28,.22),.09,.2,quay,n=10)
ring('Router ring',(.14,-.3,.5),.17,.045,gold,18)
sweep('Local cord',[(-.04,.04,.8),(.06,-.14,.92),(.16,-.28,.8),(.15,-.33,.66)],.034,cord,7)
ball('Cord knot',(.055,-.13,.92),(.075,.07,.07),cord,8)
sweep('Ring hitch',[(.15,-.24,.69),(.15,-.37,.71),(.15,-.38,.6),(.15,-.28,.58)],.034,cord,7)

prop('address-coral','Six glass branches grow from one metal socket marked eth0. Their tags show how each assigned address begins. None is picked out.')
dais(.62,.46,.16,sapphire)
turned('Coral socket',0,.04,[(.16,.4),(.26,.44),(.44,.3),(.52,.33),(.56,.27)],quay,14,.8)
tag('eth0',0,-.46,.3,.21)
for i,k in enumerate(('fe80','2001','2001','2001','fd4b','fd4b')):
    x=(i-2.5)*.452
    high=i%2
    h=1.86 if high else 1.4
    y=.12 if high else -.12
    t=quartz if high else orchid
    sweep('Coral branch',[(x*.12,.04,.5),(x*.45,.04+y*.3,.78),(x*.9,y,1.0),(x,y,h-.24)],[.085,.075,.066,.05],t[1],7)
    for s in sides:
        sweep('Coral twig',[(x*.97,y,1.02+.12*high),(x+s*.1,y-.02,1.1+.14*high),(x+s*.12,y-.02,1.2+.16*high)],[.036,.03,.014],t[0],5)
    shard('Coral bud',(x,y,h-.06),(x,y,h+.2),.085,tide,6,.6,.3)
    tag(k,x,y-.09,h-.18,.155,pad=.075,t=.08)

prop('site-ice-cavern','An amethyst geode arches over lit steps that lead inside. A low closed lip crosses the opening. No route is marked outside it.')
vs=[]
for r,z in ((1.0,0),(1.52,.16),(1.4,.26)): vs+=[(r*cos((i+.5)*tau/14),.52*r*sin((i+.5)*tau/14),z) for i in range(14)]
cut('Cavern bank',vs,[tuple(range(14)),tuple(range(28,42))]+[(i+m,(i+1)%14+m,(i+1)%14+14+m,i+14+m) for m in (0,14) for i in range(14)],deep,.1)
board('Cavern hollow',[(-.82,.22),(.82,.22),(.82,.9),(.6,1.3),(.24,1.52),(-.24,1.52),(-.6,1.3),(-.82,.9)],.5,.08,midnight)
for row,(r,n,y,l) in enumerate(((1.12,11,.3,.62),(.98,10,.02,.44))):
    for i in range(n):
        a=pi*(i+.0)/(n-1)
        d=V((cos(a),0,sin(a)*1.02))
        q=V((d.x*r*.84,y,.3+d.z*r*.9))
        e=q+d*(l+.1*(i%3-1))
        e.x=max(-1.59,min(1.59,e.x))
        e.z=min(2.17,max(.12,e.z))
        shard('Geode tooth',q-d*.1,e,.21-.03*row,(amethyst,orchid,amethyst,sapphire)[(i+row)%4],6,.6,.2)
for i in range(5):
    block('Lit stair',(0,.34-.15*(4-i)*.9,.3+.17*i-.0),(1.12-.16*i,.2,.06),tide[1],.01)
    block('Stair face',(0,.24-.15*(4-i)*.9,.24+.17*i),(1.12-.16*i,.03,.1),tideglow if i%2==0 else tide[0])
shard('Trail lamp',(0,.4,1.02),(0,.4,1.4),.09,amberglass,6,.6,.3)
pts=[(1.13*cos(pi+pi*i/12),-.05+.66*sin(pi+pi*i/12)*.98) for i in range(13)]
sweep('Closed lip',[(x,y,.36) for x,y in pts],.065,moon[1],8)
sweep('Lip binding',[(x,y-.02,.44) for x,y in pts],.02,gold,5)
for x,y in pts[1:-1:2]: bead((x,y-.05,.37),.05,gold)

prop('all-nodes-wind-chime','Seven equal pearl tongues hang in one ring, above one straight link. A small glass jelly carries the ring. No tongue is picked out.')
c=V((0,.05,1.33))
ring('Chime rim',c,1.0,.07,gold,30)
ring('Chime inlay',c-Y*.055,1.0,.024,tideglow,30)
for i in range(14):
    a=(i+.5)*tau/14
    brilliant('Rim stone',c.x+1.0*cos(a),c.y-.06,c.z+1.0*sin(a),.055,moon,6,.03)
for i in range(7):
    x=(i-3)*.235
    a=c.z+(.96**2-x*x)**.5
    b=c.z+.36-.11*abs(i-3)
    line('Tongue cord',(x,.03,a),(x,.0,b+.36),.012,gleam,5)
    shard('Pearl tongue',(x,-.02,b-.42),(x,-.02,b+.4),.092,moon if i%2 else tide,6,.9,.2)
    ball('Tongue bead',(x,-.02,b-.47),.045,firefly,7)
line('Single link',(-.62,-.06,.42),(.62,-.06,.42),.05,verdigris,8)
for s in sides:
    ball('Link end',(s*.66,-.06,.42),(.09,.08,.09),gold,9)
sweep('Link drop',[(0,-.04,.42),(0,-.02,.3),(0,0,.14)],.02,gold,6)
shard('Ring drop',(0,0,0),(0,0,.24),.08,quartz,6,.66,.3)
n=12
vs=[]
for r,z in ((.4,2.4),(.36,2.52),(.2,2.66),(.05,2.715)): vs+=[(r*cos(i*tau/n),.05+.8*r*sin(i*tau/n),z) for i in range(n)]
cut('Jelly bell',vs,[tuple(range(n)),tuple(range(3*n,4*n))]+[(i+m,(i+1)%n+m,(i+1)%n+n+m,i+n+m) for m in (0,n,2*n) for i in range(n)],orchid)
for i in range(6):
    x=(i-2.5)*.13
    sweep('Jelly arm',[(x,-.12,2.42),(x+.04,-.15,2.28),(x-.03,-.15,2.14),(x+.02,-.13,2.02+.03*abs(i-2.5))],[.026,.022,.018,.008],orchid[0],5)
for s in sides: ball('Jelly eye',(s*.11,-.28,2.5),(.034,.02,.045),ink,7)

prop('anycast-mirror-shoals','Three equal mirrors stand at different heights. The upper basin feeds both lower ones by channels of different shape. No basin, cost or arrival is marked.')
basins=((0,.42,.98,.6),(-1.26,-.22,.5,.6),(1.26,-.22,.5,.6))
for k,(x,y,z,r) in enumerate(basins):
    point('Basin stem',(x,y,0),(x,y,z+.04),.26,sapphire,7,.86,1.1)
    n=14
    vs=[(x+q*cos((i+.5)*tau/n),y+.62*q*sin((i+.5)*tau/n),h) for q,h in ((r*.62,z-.2),(r,z)) for i in range(n)]
    cut('Mirror basin',vs,[tuple(range(n)),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],amethyst,.08)
    sweep('Basin lip',[(x+r*.97*cos((i+.5)*tau/n),y+.6*r*sin((i+.5)*tau/n),z+.01) for i in range(n)],.034,gold,6,True)
    oval('Mirror water',x,y,z+.012,r*.88,r*.54,.024,tide[0],22)
    for q in (.24,.4): arc('Mirror ring',(x,y,z+.028),q*r/.6,.011,tide[2],n=18,h=q*.6*r/.6)
    star_=[(x+(.15 if i%2==0 else .05)*cos(i*pi/4),y+.62*(.15 if i%2==0 else .05)*sin(i*pi/4),z+.03) for i in range(8)]
    mesh('Mirror star',star_+[(x,y,z+.07)],[(i,(i+1)%8,8) for i in range(8)],gleam)
# Two courses with the same number of cups. One curves behind, one bends in front.
west=[(-.5,.3,.98),(-.72,.36,.86),(-.98,.3,.74),(-1.1,.12,.62)]
east=[(.42,.12,.98),(.5,-.1,.84),(.78,-.16,.74),(.94,-.2,.6)]
for path in (west,east):
    sweep('Channel bed',path,.075,verdigris,8)
    sweep('Channel light',[V(p)+Z*.06-Y*.02 for p in path],.034,tideglow,6)
    for p in path[1:3]: bead(V(p)-Y*.07,.05,gold)
for s in sides:
    for x,h in ((.42,.34),(.62,.24)): rough('Shoal tooth',s*x,-.5+.1*(x>.5),.1,h,tide)

prop('nils-unfilled-flask','A ring of glass leaves surrounds an empty centre. The narrow spout below points outward, and nothing flows into the ring.')
c=V((0,.12,1.36))
ring('Iris rim',c,.88,.06,gold,28)
for i in range(12):
    a=i*tau/12
    p=lambda r,q,o=0: c+V((r*cos(a+q),o,r*sin(a+q)))
    facets('Iris leaf',[((tide,sapphire)[i%2][0],[[p(.84,-.24,-.03),p(.66,.02,-.14),p(.56,.3,-.03)]]),
                        ((tide,sapphire)[i%2][1],[[p(.84,-.24,-.03),p(.84,.28,-.03),p(.66,.02,-.14)],[p(.84,.28,-.03),p(.56,.3,-.03),p(.66,.02,-.14)]])])
ring('Iris lip',c-Y*.04,.555,.026,gleam,24)
for a in (.25,.75): bead(c+V((.9*cos(a*pi),-.05,.9*sin(a*pi))),.065)
turned('Flask neck',0,.1,[(.0,.34),(.08,.36),(.14,.2),(.3,.13),(.44,.17),(.5,.24)],quay,14)
barrel('Neck band',(0,.1,.3),.16,.05,gold,n=12)
sweep('Outbound spout',[(.08,.02,.3),(.3,-.14,.32),(.52,-.32,.26),(.72,-.46,.17)],[.1,.075,.055,.045],tide[1],9)
barrel('Spout lip',(.735,-.475,.165),.062,.03,gold,(.2,-.15,-.09),10)
barrel('Spout hollow',(.75,-.487,.158),.042,.02,midnight,(.2,-.15,-.09),10)
shard('Flask stopper',(0,.12,2.16),(0,.12,2.405),.1,amberglass,6,.6,.3)

prop('loopback-nautilus','The shell winds from its gold mouth to its heart. Two lit threads run side by side, in to the heart and back to the same mouth.')
c=V((-.04,.02,.94))
pts,rad=[],[]
for i in range(47):
    a=-.5-i*.33
    r=.8*(.944**i)
    rad.append(.262*(.944**i)+.006)
    pts.append(c+V((r*cos(a),-.0-.16*(i/46),r*sin(a)*.97)))
seam=[quartz[0],moon[0]]
for i in range(0,46,2):
    sweep('Shell chamber',pts[i:i+3],rad[i:i+3],(quartz[1],moon[0],quartz[0],moon[1])[i//2%4],10)
for i in range(2,40,4): sweep('Chamber rib',[pts[i]-(pts[i+1]-pts[i])*.12,pts[i]+(pts[i+1]-pts[i])*.12],rad[i]*1.06,gold,10)
d=(pts[0]-pts[1]).normalized()
m=(d+V((.2,-.9,.1))).normalized()
barrel('Mouth rim',pts[0]+m*.12,.29,.05,gold,m,18)
barrel('Mouth hollow',pts[0]+m*.14,.25,.03,midnight,m,18)
for q in sides:
    thread=[pts[i]+V((0,-rad[i]*.94-.012,0))+(pts[i]-c).normalized()*rad[i]*.34*q for i in range(0,41)]
    thread=[pts[0]+m*.17+V((q*.1,0,q*.06))]+thread
    sweep('Passage thread',thread,.0155,tideglow,5)
    bead(thread[0],.05,firefly)
dais(.9,.5,.1,lilyglass)

prop('zone-compass-buoy','Two needles point in opposite directions to tags that read eth0 and eth1. The pier names and addresses stay in the station text.')
dais(.94,.56,.2,sapphire,n=14)
for i in range(7):
    a=pi+(i+.5)*pi/7
    bead((.86*cos(a),.5*sin(a)-.03,.12),.05,gold)
rough('Buoy keel',0,.32,.18,.6,sapphire)
c=V((0,.0,1.04))
disk('Compass case',c+Y*.04,.83,quay,.16,28)
disk('Compass card',c-Y*.05,.75,midnight,.03,28)
ring('Compass rim',c-Y*.06,.79,.034,gold,28)
for i in range(16):
    a=i*tau/16
    line('Compass cut',c+V((.7*cos(a),-.07,.7*sin(a))),c+V(((.6 if i%4 else .54)*cos(a),-.07,(.6 if i%4 else .54)*sin(a))),.012,tide[0],4)
d=V((0,0,1))
for s,t in ((-1,tide),(1,quartz)):
    shard('Zone needle',c+d*s*.05-Y*.13,c+d*s*.36-Y*.13,.1,t,4,.4,.14)
brilliant('Compass heart',c.x,c.y-.16,c.z,.12,amberglass)
tag('eth0',0,-.12,c.z+.5,.21)
tag('eth1',0,-.12,c.z-.5,.21)

prop('source-travel-wardrobe','Three pairs of equal glass shells hinge on a turning column. One blank parcel tag hangs from the handle. No shell is chosen.')
dais(.55,.42,.12,sapphire)
point('Wardrobe column',(0,.12,.1),(0,.12,2.05),.17,amethyst,8,.93,1)
for j in range(3):
    z=.5+.5*j
    barrel('Turning collar',(0,.12,z-.04),.22,.08,gold,n=12)
    for s in sides:
        c=V((s*.2,.02,z))
        t=(tide,moon,quartz)[j]
        groups=[[],[],[]]
        for k in range(5):
            b,e=(k*.36-.62),(k*.36-.26)
            q=lambda w,r,o=0: c+V((s*r*cos(w),o,r*sin(w)*.78+.02))
            groups[0]+=[[c,q((b+e)/2,.4,-.1),q(e,.62)],[q(e,.62),q((b+e)/2,.4,-.1),q((b+e)/2,.67,-.03)]]
            groups[1 if k%2 else 2]+=[[c,q(b,.62),q((b+e)/2,.4,-.1)],[q(b,.62),q((b+e)/2,.67,-.03),q((b+e)/2,.4,-.1)]]
        facets('Travel shell',zip(t,groups))
        ball('Shell hinge',c+V((0,-.06,0)),(.07,.06,.09),gold,8)
sweep('Parcel handle',[(-.13,-.14,.42),(-.12,-.3,.36),(.12,-.3,.36),(.13,-.14,.42)],.03,gold,7)
block('Parcel tag',(0,-.33,.21),(.34,.04,.2),milk,.012)
block('Tag seal',(0,-.355,.21),(.07,.02,.07),coralsilk,.006)

prop('global-cliff-lift','An empty glass basket hangs from a pulley. Its cable climbs back toward the far island. No trip is shown.')
vs=[]
n=10
for r,z in ((.26,.0),(.52,.3),(.56,.46)): vs+=[(r*cos((i+.5)*tau/n),-.06+.62*r*sin((i+.5)*tau/n),z) for i in range(n)]
cut('Lift basket',vs,[tuple(range(n)),tuple(range(2*n,3*n))]+[(i+m,(i+1)%n+m,(i+1)%n+n+m,i+n+m) for m in (0,n) for i in range(n)],orchid)
sweep('Basket lip',[(.56*cos((i+.5)*tau/n),-.05+.34*sin((i+.5)*tau/n),.47) for i in range(n)],.034,gold,6,True)
oval('Basket floor',0,-.06,.475,.49,.29,.02,velvet,14)
for s in sides:
    sweep('Basket stay',[(s*.52,-.06,.48),(s*.44,-.04,1.0),(s*.08,.0,1.42)],.03,gold,7)
disk('Lift pulley',(0,.0,1.56),.17,quay,.08,16)
ring('Pulley rim',(0,-.03,1.56),.17,.03,gold,16)
brilliant('Pulley heart',0,-.06,1.56,.08,tide,6,.04)
sweep('Lift cable',[(-.62,-.1,1.66),(-.2,.0,1.735),(.2,.1,1.85),(.62,.38,2.08)],.026,cord,6)
for p in ((-.6,-.1,1.665),(.6,.37,2.07)): ball('Cable knot',p,.05,gold,8)
shard('Basket lamp',(0,-.06,.52),(0,-.06,.92),.09,amberglass,6,.6,.3)

prop('assignment-tide-chart','A ridged disc carries five equal blank owner slots under one blank address window. No owner, cost or destination is shown.')
dais(.6,.4,.12,lilyglass)
for s in sides: beam('Chart cheek',(s*.3,.16,.1),(s*.24,.16,.6),.1,.12,verdigris,.01)
c=V((0,.06,.88))
vs=[]
for r,y in ((.76,.03),(.63,-.08)): vs+=[c+V((r*cos(i*tau/20),y,r*sin(i*tau/20))) for i in range(20)]
facets('Ridged tide',[(t,[[vs[i],vs[(i+1)%20],vs[20+(i+1)%20],vs[20+i]] for i in range(20) if k==(i%2 if i<11 else 1+i%2)]) for k,t in enumerate(tide)])
disk('Chart back',c+Y*.05,.74,enamel,.06,20)
disk('Chart bed',c-Y*.07,.63,midnight,.04,20)
ring('Chart rim',c-Y*.085,.63,.026,gold,20)
pane('Address window',0,-.05,c.z+.2,.78,.26,sapphire,.09,.03)
for i in range(5):
    a=pi+(i+.5)*pi/5
    x,z=c.x+.44*cos(a),c.z+.02+.44*sin(a)
    line('Owner track',(c.x+.2*cos(a),-.05,c.z+.02+.2*sin(a)),(x,-.05,z),.014,gold,5)
    disk('Owner slot',(x,-.05,z),.095,gold,.04,14)
    disk('Blank slot',(x,-.075,z),.07,moon[1],.02,14)
save()
