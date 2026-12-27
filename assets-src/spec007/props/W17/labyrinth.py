# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
"""Twelve tunnel tools for the Labyrinth Beneath the Mountains."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
props=Path(__file__).resolve().parents[1]
sys.path[:0]=[str(props),str(props/'W13'),str(props/'W17')]
from depot import *
assert room=='W17'

prop('boring-carriage','A brass screw fills an open glass tube on four wheels. Two rails narrow and fall to the right. The room keeps the NQ letter above it.')
bed(2.6,1.0,.07,walnut)
slope=lambda x:.15-.045*x
for s in sides:
    y=s*.36
    a,b=V((-1.24,y,slope(-1.24))),V((1.24,y,slope(1.24)))
    line('Tapering rail',a,b,.062,pewter,8,.03)
    line('Rail head',a+Z*.052,b+Z*.03,.024,edge,6,.013)
    for x in (-1.16,-.6,-.05,.5,1.05): block('Rail chair',(x,y,(slope(x)+.04)/2+.02),(.1,.13,slope(x)-.04),cedar,.008)
    for x in (-.66,.52):
        wheel((x,y-.03 if s<0 else y,slope(x)+.24),.19,gold,6,crimson)
for x in (-.66,.52): line('Carriage axle',(x,-.36,slope(x)+.24),(x,.36,slope(x)+.24),.035,iron,7)
beam('Carriage sill',(-1.0,-.17,.44),(.86,-.17,.35),.08,.1,crimson,.012)
beam('Carriage sill',(-1.0,.2,.44),(.86,.2,.35),.08,.1,crimson,.012)
a,b=V((-1.02,.02,.67)),V((.84,.02,.575))
d=(b-a).normalized()
tube('Glass tube',a,b,.215,hoops=5)
coil('Brass screw',a.lerp(b,.5),d,.128,1.72,7.5,.036,gold,12)
line('Screw shaft',a,b,.045,brass,8)
line('Cutter',b+d*.02,b+d*.4,.2,brass,10,.02)
for i in range(5):
    t=i*tau/5
    line('Cutter flute',b+d*.05+.19*(Y*cos(t)+Z*sin(t)),b+d*.36+.04*(Y*cos(t+.9)+Z*sin(t+.9)),.026,glint,5)
barrel('Crank plate',a-d*.05,.15,.06,crimson,d,14)
line('Crank arm',a-d*.09,a-d*.09-Y*.1+Z*.11,.024,silver,6)
ball('Crank grip',a-d*.12-Y*.14+Z*.12,.045,red,8)

prop('tunnel-clearance-gauge','Two fixed shims are marked 20 and 4. The freight stop is parked at the end of an unnumbered rail. The letter and its outer packet belong to the room.')
bed(2.84,1.36,.12)
c=V((0,.02,1.255))
arc('Iron horseshoe',c,1.17,.155,rail,-.62,pi+.62,X,Z,30)
arc('Horseshoe face',c-Y*.13,1.17,.075,steel,-.62,pi+.62,X,Z,30)
arc('Horseshoe rim',c-Y*.16,1.29,.028,gold,-.55,pi+.55,X,Z,30)
for i in range(9):
    t=-.35+(pi+.7)*i/8
    disk('Shoe nail',c-Y*.215+1.17*(X*cos(t)+Z*sin(t)),.045,glint,.03,8)
for s in sides:
    x=s*.97
    block('Horseshoe heel',(x,.02,.36),(.36,.5,.5),iron,.03)
    block('Heel cap',(x,.02,.6),(.42,.56,.07),gold,.012)
for x,w,m,text in ((-.29,.84,peacock,'20'),(.475,.5,crimson,'4')):
    block('Header shim',(x,-.22,1.94),(w,.3,.5),m,.02)
    y=plaque(x,-.4,1.94,w-.1,.4,m)
    word(text,x,y,1.94,.34,pearl,.085,.8)
    for s in sides: line('Shim bolt',(x+s*w*.3,-.12,2.16),(x+s*w*.3,-.05,2.32 if text=='20' or s<0 else 2.24),.03,brass,7)
block('Freight rail',(0,-.5,.3),(2.62,.2,.09),brass,.012)
line('Rail groove',(-1.26,-.608,.31),(1.26,-.608,.31),.014,ink,5)
ticks((0,-.612,.345),2.2,22,.09)
block('Freight stop',(1.16,-.5,.45),(.2,.3,.2),red,.018)
block('Freight buffer',(1.03,-.5,.5),(.06,.36,.36),pewter,.012)
line('Stop screw',(1.16,-.5,.55),(1.16,-.5,.72),.026,silver,7)
ball('Stop knob',(1.16,-.5,.75),.055,gold,8)

prop('glass-listening-pipe','An open glass tube arches over three matching porters on one bench. Their faces do not react. The room adds the notes.')
bed(2.76,1.05,.1)
def bend(t,r=0,y=.12):
    # Rounded shoulders above two upright mouths.
    q=pi*t
    x=-1.12*(abs(cos(q))**.55)*(1 if cos(q)>0 else -1)
    return V((x,y,.36+.92*abs(sin(q))**.6))
count=22
line_=[bend(i/count) for i in range(count+1)]
arc_=[]
for i,p in enumerate(line_):
    q=(line_[min(count,i+1)]-line_[max(0,i-1)]).normalized()
    arc_.append((p,V((-q.z,0,q.x))))
sweep('Pipe rear',[p+Y*.09 for p in line_],.135,depth,9)
for off,y in ((.15,0),(-.15,0),(.07,-.11),(-.07,-.11)):
    sweep('Pipe glass',[p+n*off+Y*y for p,n in arc_],.022 if y==0 else .013,glass,5)
for i in range(2,count-1,3):
    p,n=arc_[i]
    sweep('Pipe hoop',[p+.15*(n*cos(t)+Y*sin(t)) for t in [tau*j/14 for j in range(14)]],.018,glass,5,True)
for s in sides:
    p=V((s*1.12,.12,.36))
    line('Listening bell',p,p-Y*.36-Z*.1,.13,gold,14,.215)
    barrel('Bell throat',p-Y*.365-Z*.102,.17,.02,ink,V((0,-.36,-.1)),14)
    line('Bell post',(s*1.12,.18,.1),(s*1.12,.18,.36),.05,brass,8)
block('Bench seat',(0,.0,.33),(1.7,.46,.07),crimson,.02)
block('Bench back',(0,.25,.56),(1.7,.06,.36),crimson,.02)
line('Bench rail',(-.86,.25,.77),(.86,.25,.77),.03,gold,7)
for x in (-.74,0,.74):
    line('Bench leg',(x,-.14,.1),(x,-.14,.31),.028,iron,6)
for i,(coat,hat,skin) in enumerate(((peacock,crimson,cedar),(violet,crimson,cedar),(walnut,crimson,cedar))):
    x=(i-1)*.52
    ball('Porter coat',(x,.03,.54),(.19,.17,.2),coat,11)
    for s in sides:
        line('Porter arm',(x+s*.15,-.02,.6),(x+s*.09,-.17,.44),.05,coat,7,.04)
        ball('Porter boot',(x+s*.08,-.22,.31),(.06,.1,.05),ink,7)
        ball('Porter ear',(x+s*.175,.0,.86),(.04,.03,.055),skin,6)
    ball('Porter face',(x,-.01,.86),(.175,.16,.17),skin,12)
    for s in sides: ball('Porter eye',(x+s*.065,-.158,.865),(.027,.018,.034),ink,7)
    line('Porter mouth',(x-.035,-.162,.785),(x+.035,-.162,.785),.011,lacquer,5)
    barrel('Porter cap',(x,.0,1.0),.165,.1,hat,n=14,end=.19)
    barrel('Cap band',(x,.0,.965),.178,.03,gold,n=14)
    block('Cap peak',(x,-.17,.955),(.2,.1,.02),ink,.006)

prop('protocol-type-punch','One rectangular die holds two cells marked 08 and 00. It shows no outer protocol number.')
bed(1.54,1.05,.12,crimson)
block('Punch anvil',(0,.02,.2),(1.3,.8,.16),iron,.02)
block('Wax pad',(0,-.24,.3),(1.12,.34,.05),amberglow,.01)
for s in sides:
    line('Punch column',(s*.62,.24,.12),(s*.62,.24,1.02),.065,brass,10)
    ball('Column cap',(s*.62,.24,1.04),.085,gold,10)
block('Punch bridge',(0,.24,.98),(1.36,.24,.14),peacock,.018)
barrel('Punch ram',(0,.24,.88),.15,.3,silver,n=14)
block('Die block',(0,-.08,.65),(1.42,.4,.5),brass,.022)
for s in sides:
    y=plaque(s*.345,-.3,.65,.6,.38,stamped)
    word('08' if s<0 else '00',s*.345,y,.65,.31,ink,.095,.8)
line('Punch lever',(0,.2,1.1),(.52,-.18,1.14),.032,silver,7)
ball('Lever grip',(.54,-.2,1.145),.068,red,9)
barrel('Lever boss',(0,.22,1.08),.1,.12,gold,n=12)

prop('oversize-piston','A wide plunger with a rigid catch marked DF stands beside a much narrower bore. A small letter sits in the bore. The gauge has no numbers.')
bed(2.42,1.36,.12)
# The narrow bore faces the player on the left.
block('Bore block',(-.72,.0,.55),(.9,1.0,.84),iron,.04)
block('Bore cornice',(-.72,.0,1.0),(.98,1.08,.08),gold,.014)
disk('Bore face',(-.72,-.51,.56),.34,rail,.06,22)
ring('Bore ring',(-.72,-.555,.56),.27,.045,gold,22)
disk('Narrow bore',(-.72,-.55,.56),.235,ink,.02,20)
block('Small letter',(-.72,-.575,.55),(.24,.03,.16),stamped,.006)
sweep('Letter fold',[(-.83,-.595,.62),(-.72,-.595,.54),(-.61,-.595,.62)],.01,crimson,4)
rivets([(-.72+.36*cos(i*tau/8),-.55,.56+.36*sin(i*tau/8)) for i in range(8)],.024)
# The large plunger stays above its own closed seat.
block('Plunger seat',(.5,.0,.29),(1.16,1.04,.34),iron,.04)
barrel('Seat ring',(.5,.0,.48),.5,.06,gold,n=26)
barrel('Seat bore',(.5,.0,.515),.2,.02,ink,n=16)
barrel('Wide plunger',(.5,.0,.95),.5,.52,crimson,n=26)
for z in (.74,1.16): barrel('Plunger band',(.5,.0,z),.52,.07,gold,n=26)
line('Plunger rod',(.5,.0,1.2),(.5,.0,1.6),.085,silver,12)
for s in sides: line('Guide post',(.5+s*.62,.34,.12),(.5+s*.62,.34,1.62),.05,brass,8)
block('Cylinder bridge',(.5,.2,1.6),(1.36,.42,.1),peacock,.016)
barrel('Steam cylinder',(.5,.05,1.78),.25,.34,copper,n=18)
barrel('Cylinder lid',(.5,.05,1.965),.28,.05,gold,n=18)
sweep('Steam pipe',[(.28,.05,1.8),(-.2,.05,1.8),(-.5,.05,1.7),(-.6,.05,1.4),(-.6,.05,1.03)],.05,copper,8)
ball('Pipe union',(-.6,.05,1.07),.085,gold,9)
y=plaque(.5,-.55,.96,.62,.4,stamped)
word('DF',.5,y,.96,.31,ink,.095,.86)
for s in sides: beam('Rigid catch',(.5+s*.36,-.54,.96),(.5+s*.53,-.36,.62),.07,.07,pewter,.01)
beam('Catch foot',(-.0,-.36,.62),(1.0,-.36,.62),.05,.06,pewter,.008)

prop('error-telegram-drum','The upper half of the window reads UNUSED. The lower half reads MTU above a blank strip. No byte count is shown.')
bed(1.96,1.18,.1)
c=V((0,.12,.68))
barrel('Copper drum',c,.44,1.5,copper,X,26)
for x in (-.72,-.36,.36,.72): barrel('Drum band',c+X*x,.455,.05,brass,X,26)
for s in sides:
    beam('Drum frame',(s*.85,-.2,.1),(s*.85,.12,.72),.1,.12,iron,.014)
    beam('Drum frame',(s*.85,.44,.1),(s*.85,.12,.72),.1,.12,iron,.014)
    barrel('Drum bearing',(s*.87,.12,.68),.16,.1,gold,X,16)
line('Drum crank',(.93,.12,.68),(.95,-.12,.98),.028,silver,6)
ball('Crank knob',(.94,-.14,1.0),.062,red,9)
block('Window case',(0,-.38,.66),(1.4,.16,.86),lacquer,.02)
block('Window trim',(0,-.44,.66),(1.34,.08,.8),gold,.012)
block('Upper field',(0,-.485,.85),(1.22,.03,.33),navy,.006)
word('UNUSED',0,-.505,.85,.21,silver,.085,.86)
block('Lower field',(0,-.485,.47),(1.22,.03,.34),stamped,.006)
word('MTU',.32,-.505,.49,.24,ink,.09,.86)
for q in range(3): block('Blank field rule',(-.3,-.502,.55-.065*q),(.5,.012,.018),lead)
block('Window bar',(0,-.5,.665),(1.3,.05,.045),gold,.008)
silk('Telegram strip',lambda u,v:V((-.5+1.0*u,-.5-.09*sin(v*pi*.7),.31-.2*v)),2,6,stamped)
for q in range(2): block('Blank rule',(0,-.583,.235-.06*q),(.72,.012,.018),lead)

prop('scale-armour-fitting','Seven overlapping steel bands hinge around a hollow core. Two bands stand open. No service is marked.')
bed(1.64,1.2,.1)
for s in sides: beam('Fitting cradle',(s*.6,.1,.1),(s*.3,.1,.42),.14,.5,iron,.016)
c=V((0,.0,.76))
barrel('Demonstration core',c+Y*.1,.4,.72,copper,Y,24)
disk('Hollow core',c-Y*.27,.3,ink,.02,22)
ring('Core lip',c-Y*.28,.33,.042,gold,24)
ring('Core depth',c-Y*.262,.2,.014,rail,20)
def band(a,r0,r1,y,m,w=.56):
    pts=[]
    for i in range(6):
        t=a-w/2+w*i/5
        pts.append((c.x+r0*cos(t),c.z+r0*sin(t)))
    outer=[(c.x+(r1+(.045 if 0<i<5 else 0)+(.03 if i in (2,3) else 0))*cos(a+w/2-w*i/5),
            c.z+(r1+(.045 if 0<i<5 else 0)+(.03 if i in (2,3) else 0))*sin(a+w/2-w*i/5)) for i in range(6)]
    board('Armour band',pts+outer,y,.05,m,.008)
    t=[(V((x,y-.035,z))) for x,z in outer]
    sweep('Band edge',t,.013,edge,4)
    ball('Band hinge',c+V(((r0+.05)*cos(a),0,(r0+.05)*sin(a)))+Y*(y-.04),.036,gold,7)
for i in range(11):
    a=-pi/2-.36+(i+.5)*(tau/11)
    band(a,.4,.55,-.24+.03*(i%2),(pewter,rail)[i%2],.66)
for i,a in enumerate((pi*.98,pi*.76,pi*.02,pi*.24)):
    # Hinged outer plates stand forward and clear of the inner ring.
    m=(steel,pewter,steel,pewter)[i]
    p=c+V((.56*cos(a),-.26,.56*sin(a)))
    n=V((-sin(a),0,cos(a)))
    q=V((cos(a),-.55,sin(a))).normalized()*.21
    mesh('Open band',[p-n*.16,p+n*.16,p+n*.13+q,p+q*1.18,p-n*.13+q],[(0,1,2,3,4),(4,3,2,1,0)],m)
    line('Open hinge',p-n*.16,p+n*.16,.026,gold,6)

prop('padding-concertina','A pleated sleeve slides over a fixed brass block above an unnumbered rule. Both pointers stay at rest.')
bed(1.9,.95,.1)
block('Slide rail',(0,.05,.14),(1.78,.5,.08),rail,.012)
block('Fixed block',(-.42,.06,.52),(.9,.42,.44),brass,.02)
block('Block face',(-.62,-.16,.52),(.38,.03,.3),amberglow,.008)
for z in (.42,.52,.62): line('Block groove',(-.76,-.182,z),(-.48,-.182,z),.012,walnut,4)
def frame_(x,w,h):
    return [V((x,.06-w/2,.56-h/2)),V((x,.06+w/2,.56-h/2)),V((x,.06+w/2,.56+h/2)),V((x,.06-w/2,.56+h/2))]
pleats=15
pts=[]
for i in range(pleats):
    big=i%2==0
    pts+=frame_(-.2+i*.066,.74 if big else .56,.78 if big else .6)
for i in range(pleats-1):
    j=i*4
    mesh('Sleeve pleat',[pts[j+k] for k in range(8)],[(k,(k+1)%4,(k+1)%4+4,k+4) for k in range(4)],(crimson,peacock)[i%2])
for i in range(0,pleats,2): sweep('Pleat edge',pts[i*4:i*4+4],.014,gold,4,True)
for x,m in ((-.23,iron),(.78,iron)):
    p=frame_(x,.8,.84)
    for k in range(4): beam('Sleeve collar',p[k],p[(k+1)%4],.07,.07,m,.01)
line('Sleeve handle',(.86,-.2,.56),(.86,.32,.56),.035,gold,8)
for s in sides: line('Handle arm',(.78,.06+s*.26,.56),(.86,.06+s*.26,.56),.026,gold,6)
block('Anchor plate',(-.9,.06,.42),(.07,.62,.62),iron,.012)
block('Padding rule',(0,-.415,.2),(1.74,.05,.14),stamped,.008)
ticks((0,-.446,.15),1.6,20,.09,ink)
for x in (-.23,.78): mesh('Rule pointer',[(x-.045,-.44,.36),(x+.045,-.44,.36),(x,-.45,.27)],[(0,2,1),(0,1,2)],red)

prop('negotiation-signal-box','Three equal levers stand over AH, ESP and IKE. AH and ESP have round protocol slots. IKE has a long port slot.')
bed(1.86,1.22,.1)
block('Signal cabinet',(0,.03,.62),(1.76,1.0,1.04),peacock,.03)
block('Cabinet cornice',(0,.0,1.16),(1.86,1.12,.07),gold,.014)
for i,text in enumerate(('AH','ESP','IKE')):
    x=(i-1)*.585
    y=plaque(x,-.49,.92,.49,.3,stamped,d=.05)
    word(text,x,y,.92,.2,ink,.095,.76)
    if i<2:
        disk('Protocol slot',(x,-.49,.6),.12,gold,.05,18)
        disk('Slot dark',(x,-.52,.6),.085,ink,.02,16)
    else:
        block('Port slot',(x,-.49,.6),(.4,.05,.16),gold,.01)
        block('Slot dark',(x,-.518,.6),(.32,.02,.08),ink)
    block('Lever gate',(x,-.1,1.2),(.12,.6,.03),ink)
    line('Signal lever',(x,.02,1.18),(x,.02,1.68),.036,pewter,8)
    line('Lever catch',(x,-.06,1.32),(x,-.06,1.62),.014,gold,5)
    ball('Lever knob',(x,.02,1.75),.095,amberglow,11)

prop('hub-registration-wheel','Eight equal copper spokes seat in one round directory marked NHRP. Their outer ends hinge into four matching pairs. No spoke has an address.')
bed(2.6,1.1,.12)
c=V((0,.02,1.5))
for s in sides:
    beam('Wheel stand',(s*.92,.3,.12),(s*.12,.3,1.5),.13,.13,iron,.016)
    block('Stand shoe',(s*.94,.3,.16),(.36,.5,.1),brass,.014)
barrel('Wheel axle',c+Y*.24,.13,.4,iron,Y,14)
for i in range(8):
    a=pi/8+i*pi/4
    v=X*cos(a)+Z*sin(a)
    n=X*-sin(a)+Z*cos(a)
    line('Copper spoke',c+v*.36,c+v*.98,.062,copper,9)
    line('Spoke light',c+v*.5-Y*.055,c+v*.94-Y*.055,.016,rust,5)
    barrel('Directory socket',c+v*.55,.1,.12,gold,v,10)
    disk('Spoke hinge',c+v*1.0,.1,brass,.14,12)
    disk('Hinge pin',c+v*1.0-Y*.08,.045,glint,.04,8)
    # Neighbouring ends turn toward each other. All four pairs are alike.
    k=1 if i%2==0 else -1
    tip=c+(X*cos(a+k*pi/8)+Z*sin(a+k*pi/8))*1.17-k*(X*-sin(a+k*pi/8)+Z*cos(a+k*pi/8))*.06
    line('Pairing arm',c+v*1.0,tip,.05,copper,8,.04)
    ball('Pairing jack',tip,.075,gold,8)
barrel('Rotary directory',c,.5,.3,navy,Y,28)
for r,t,m in ((.5,.035,gold),(.445,.012,glint)): ring('Directory rim',c-Y*.155,r,t,m,28)
for i in range(16):
    a=i*tau/16
    line('Directory card',c-Y*.165+.415*(X*cos(a)+Z*sin(a)),c-Y*.165+.47*(X*cos(a)+Z*sin(a)),.018,stamped,4)
word('NHRP',0,c.y-.17,c.z,.245,pearl,.095,.76)

prop('locator-sign-gecko','Lizzie grips a blank stone arrow that turns on one iron pin. The arrow carries no address and no letter.')
bed(1.5,1.05,.12)
line('Sign post',(0,.1,.12),(0,.1,1.02),.085,iron,12)
for z in (.2,.62): barrel('Post collar',(0,.1,z),.13,.07,gold,n=14)
ball('Sign pivot',(0,.1,.78),.14,brass,12)
for s in sides: beam('Post stay',(s*.48,.1,.12),(0,.1,.56),.05,.05,rail,.008)
arrow=[(-1.26,.88),(-1.06,1.14),(-1.26,1.4),(.56,1.4),(.56,1.62),(1.27,1.14),(.56,.68),(.56,.88)]
board('Stone arrow',arrow,.06,.3,granite,.03)
sweep('Arrow chisel line',[V((x*.93+.0,-.105,1.14+(z-1.14)*.78)) for x,z in arrow],.017,granite2,5,True)
for x in (-.62,-.14,.34): chevron('Carved chevron',x,-.108,1.14,.12,granite2,1,.028)
for p in ((-1.0,1.3),(.42,.96),(.86,1.3)): line('Stone nick',(p[0]-.05,-.1,p[1]),(p[0]+.06,-.1,p[1]-.05),.012,granite2,4)
gecko=col('Lizzie violet','8d4fc4',.08,.05)
belly=col('Lizzie lilac','d9a2f2',0,.16)
spot=col('Lizzie spots','ff9fc0',0,.18)
sweep('Gecko tail',[(-.42,.0,1.76),(-.82,.0,1.72),(-1.12,.0,1.86),(-1.2,.0,2.14),(-1.02,.0,2.34),(-.8,.0,2.26),(-.8,.0,2.1),(-.9,.0,2.08)],
      [.19,.16,.13,.105,.085,.066,.048,.03],gecko,10)
sweep('Gecko body',[(-.5,.02,1.76),(-.2,.02,1.82),(.12,.0,1.86),(.4,-.02,1.95)],[.18,.255,.26,.2],gecko,14)
ball('Gecko belly',(-.02,-.13,1.75),(.42,.16,.15),belly,12)
ball('Gecko head',(.62,-.06,2.12),(.4,.3,.27),gecko,15)
ball('Gecko muzzle',(.76,-.16,2.02),(.32,.24,.16),belly,13)
for s in sides: eye((.6+s*.2,-.3,2.24),.135,jade,.15,plum)
hem('Gecko smile',lambda t:V((.55+.42*t,-.405+.1*abs(t-.5),2.0-.05*sin(pi*t))),plum,.016,8)
for q in ((-.42,1.98),(-.16,2.06),(.12,2.08)): ball('Gecko spot',(q[0],-.13,q[1]-.02),(.06,.05,.045),spot,7)
for x,z,k in ((-.55,1.72,-1),(-.3,1.7,1),(.28,1.74,-1),(.5,1.86,1)):
    foot=V((x+k*.1,-.13,1.31))
    sweep('Gecko leg',[(x,-.12,z),(x+k*.15,-.2,1.6),foot+Z*.12-Y*.02],[.085,.072,.055],gecko,8)
    for j in (-1,0,1):
        tip=foot+X*j*.095-Z*(.07 if j else .11)
        line('Gecko toe',foot+Z*.1,tip,.032,gecko,6)
        ball('Toe pad',tip-Y*.01,(.047,.035,.047),belly,8)

prop('northern-bore-shutter','Twelve closed iron leaves turn around one lock. Blue light shows only at the thin joint above and below it. The room owns the open road and the 41 disc.')
c=V((0,0,1.36))
P=lambda r,a,d=0:c+(X*cos(a)+U*sin(a))*r+F*d
with joint('shutter_leaves',cue='open',effect='retire'):
    barrel('Shutter well',c-F*.05,1.33,.08,ink,F,40)
    block('Blue slit',c,(.13,.03,2.5),ice,0,(-asin(stage.S),0,0))
    for i in range(12):
        # Leave the vertical joint open at a quarter and three quarters.
        a=-pi/2+i*tau/12+.055
        b=a+tau/12-.055*(2 if i%6==5 else 1)+(.05 if i%6!=5 else 0)
        lift=.05+.018*(i%2)
        pts=[P(.26,a+.1,lift),P(1.32,a,lift),P(1.335,(a+b)/2,lift),P(1.32,b,lift),P(.26,b-.02,lift),P(.8,(a+b)/2,lift+.05)]
        mesh('Radial leaf',pts,[(0,1,5),(1,2,5),(2,3,5),(3,4,5),(4,0,5)],(rail,iron)[i%2])
        line('Leaf edge',pts[0],pts[1],.018,pewter,5)
        ball('Leaf rivet',P(1.22,(a+b)/2,lift+.03),.04,gold,7)
    arc('Shutter rim',c+F*.08,1.29,.035,brass,u=X,v=U,n=40)
    barrel('Lock drum',c+F*.13,.36,.12,soot,F,26)
    arc('Lock ring',c+F*.19,.33,.04,gold,u=X,v=U,n=26)
    block('Lock bar',c+F*.2,(1.5,.07,.12),pewter,.012,(-asin(stage.S),0,0))
    for s in sides: ball('Bar end',c+F*.22+X*s*.75,.075,gold,9)
    block('Lock case',c+F*.25-U*.02,(.36,.08,.3),brass,.02,(-asin(stage.S),0,0))
    ball('Key hole',c+F*.3+U*.01,.05,ink,8)
    line('Key slot',c+F*.3+U*.0,c+F*.3-U*.1,.02,ink,5)
    line('Shutter weight cord',c-U*1.3+F*.04,(0,-.5,.06),.03,brass,6)
    block('Shutter weight',(0,-.5,.06),(.2,.16,.12),iron,.014)
save()
