# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
"""Eleven harbor instruments for the Edge of the World and three header models
for the harbor's inspection bench. The bench page of Volume III reuses the last
three, so each of their fields is a named part with its own pivot. fields.json
lists them. The colours follow the T173 harbor.
"""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path[:0]=[str(Path(__file__).resolve().parents[1]),str(Path(__file__).resolve().parents[1]/'W19')]
from crystal import *
assert room=='W24'

# Salt-worn cedar, cliff slate, rope and sunset glass, as in the T173 stage.
navy=col('Harbor night','1b2c47',.12)
black=col('Harbor ink','141a30')
cedar=col('Harbor cedar','a5573b')
cedarlit=col('Harbor cedar face','cf8151')
cedardark=col('Harbor cedar shade','6d3f3f')
walnut=col('Harbor walnut','43262f')
hemp=col('Harbor hemp','d9a871')
wethemp=col('Harbor wet hemp','96684f')
gilt=col('Harbor polished brass','f7bd5c',.45,.12)
ship=col('Harbor ship brass','c9853f',.52)
spark=col('Harbor sun on brass','ffe49a',.3,.42)
mooring=col('Harbor mooring iron','2a3146',.4)
pewter=col('Harbor pewter','9db7c4',.5)
sheath=col('Harbor copper','b8623c',.45)
letterpaper=col('Harbor letter paper','fff6dd',0,.26)
ivorywhite=col('Harbor ivory','ffe6bd',0,.13)
signal=col('Harbor signal red','d8412f',0,.08)
oxblood=col('Harbor oxblood','8f2c3e',.1)
wax=col('Harbor sealing wax','c1272d',.05,.12)
decktal=col('Harbor deck teal','176a70',.2)
seaglass=col('Harbor sea glass','7be0cf',.1,.34)
tidal=col('Harbor tide','3aa3ac',.15,.1)
lampglass=col('Harbor amber glass','ffc766',.15,.45)
apricot=col('Harbor peach','f4a57a',0,.1)
unlit=col('Harbor unlit lens','4f7f8c',.3)
inkblue=col('Harbor rule','4c6277')
slates=[col(f'Harbor breakwater {i}',s) for i,s in enumerate(('7488a3','879bb3','667a97','94a9bd'))]
cliff=[col(f'Harbor cliff {i}',s) for i,s in enumerate(('3a3154','4a3c60','5b486c'))]
glassy=[col(f'Harbor prow glass {k}',s,.12,g) for k,s,g in (('light','b9fff2',.3),('middle','55c7c6',.2),('dark','1f7f93',.12))]

alphabet.update({'N':['00 04 20 24'],'Q':['0.60 1.40 20.8 23.2 1.44 0.64 03.2 00.8 0.60','11.2 2.2-.3'],
                 '*':['13.4 10.6','0.12.7 1.91.3','0.11.3 1.92.7']})


def say(text,p,h,m=letterpaper,t=.075,gap=.76):
    """Raised strokes in the plane that faces the harbor camera."""
    assert set(text)<=set(alphabet),text
    for i,c in enumerate(text):
        mid=front(p,(i-(len(text)-1)/2)*h*gap)
        for path in alphabet[c]:
            pts=[]
            for code in path.split():
                x,z=(2.2,-.3) if code=='2.2-.3' else pair(code)
                pts.append(front(mid,(x-1)*h*.26,(z-2)*h*.25))
            sweep('Letter '+c,pts,t*h*1.25,m,5)


def plate(name,p,w,h,m,d=.05,b=.01):
    """Tablet in the same camera-facing plane."""
    return block(name,p,(w,d,h),m,b,tilt)


def flat(name,p,w,h,m):
    """One face without a back, for rules and pips."""
    p=V(p)
    return mesh(name,[p-X*w/2-U*h/2,p+X*w/2-U*h/2,p+X*w/2+U*h/2,p-X*w/2+U*h/2],[(0,1,2,3)],m)


def coin(name,p,r,m,h=.04,n=14):
    return barrel(name,p,r,h,m,F,n)


def compass(p,r,m=spark):
    """The harbor's eight-point star, raised from a camera-facing disc."""
    p=V(p)
    pts=[p+(X*cos(pi*i/8)+U*sin(pi*i/8))*r*(.36 if i%2 else 1 if i%4==0 else .7) for i in range(16)]
    mesh('Compass star',[p+F*r*.18]+pts,[(0,i+1,(i+1)%16+1) for i in range(16)],m)


def stud(p,r=.028,m=None):
    ball('Stud',p,r,m or gilt,6)


# ------------------------------------------------------------------ docket
def hook(i):
    """Eight, eight and seven, in the reading order of the T173 stage."""
    row,column=divmod(i,8)
    return front((0,.3,1.45),(column-3.5+(.5 if row==2 else 0))*.31,.27-row*.27,.09)


prop('harbor-hearing-desk','Twenty-three hooks hang in reading order, eight, eight and seven. A tag shows only when the docket holds that proof. The charter slot is separate and stays empty until the Accord is signed.')
for t in sides:
    # Two cliff stones and a knee brace carry the seaward end of the desk.
    for x,y,z,r,m in ((1.02,.18,.13,.3,0),(1.2,-.12,.09,.2,1),(.78,-.08,.08,.18,2)):
        o=ball('Cliff footing',(t*x,y,z),(r,r*.8,z),cliff[m],7)
        o.data.polygons.foreach_set('use_smooth',[False]*len(o.data.polygons))
    sweep('Knee brace',[(t*1.18,-.3,.12),(t*1.2,-.32,.45),(t*1.06,-.36,.72),(t*.72,-.38,.86)],[.075,.07,.06,.05],cedardark,7)
    block('Desk cabinet',(t*.98,.14,.54),(.56,.78,.66),cedar,.035)
    for z in (.42,.68):
        block('Drawer',(t*.98,-.265,z),(.44,.04,.2),cedarlit,.012)
        line('Drawer pull',(t*.98-.08,-.3,z),(t*.98+.08,-.3,z),.018,gilt,6)
block('Desk apron',(0,.3,.62),(1.5,.4,.5),walnut,.02)
sweep('Apron rope',[(-.68+.17*i,.085,.79-.16*sin(i*pi/8)) for i in range(9)],.026,hemp,6)
for i in range(3): block('Cedar plank',(0,-.36+.38*i,.92),(2.8,.36,.1),(cedarlit,cedar,cedarlit)[i],.018)
block('Desk edge',(0,-.565,.92),(2.84,.045,.12),gilt,.01)
P=V((0,.3,1.45))
plate('Evidence frame',P,2.74,1.0,ship,.1,.03)
plate('Evidence bed',P+F*.05,2.62,.89,navy,.06,.018)
for z in (.135,-.135): plate('Evidence rail',front(P,0,z,.085),2.5,.016,gilt,.014,0)
for t in sides:
    for z in sides: stud(front(P,t*1.33,z*.455,.06),.034)
for i in range(23):
    q=hook(i)
    coin('Inset well',q-F*.008,.088,black,.02,12)
    arc('Well lip',q,.09,.011,ship,u=X,v=U,n=12)
    sweep('Evidence hook',[front(q,0,.05,.01),front(q,0,.055,.06),front(q,0,.02,.085),front(q,0,-.012,.07)],.011,gilt,5)
block('Charter tray',(.98,-.14,.985),(.62,.38,.04),cedardark,.01)
block('Charter slot',(.98,-.12,1.008),(.5,.09,.012),black)
for y in (-.18,-.06): block('Charter mouth',(.98,y,1.012),(.56,.026,.03),gilt,.006)
block('Ledger cover',(-.3,-.17,.985),(1.02,.52,.035),oxblood,.008)
for t in sides:
    block('Ledger page',(-.3+t*.238,-.17,1.012),(.455,.45,.026),letterpaper,.006)
    for i in range(4): block('Ledger rule',(-.3+t*.238,-.03-i*.09,1.028),(.33-.06*(i%2),.016,.004),inkblue)
line('Ledger spine',(-.3,-.41,1.02),(-.3,.07,1.02),.016,wax,6)
barrel('Inkwell',(.36,.04,1.02),.07,.11,navy,n=10,end=.05)
line('Quill',(.44,-.3,.985),(.62,-.02,.99),.011,ivorywhite,5,.006)
mesh('Quill vane',[(.5,-.21,.995),(.62,-.14,1.0),(.66,.02,1.0),(.55,-.08,.995)],[(0,1,2,3)],letterpaper)
for i in range(23):
    with joint('desk_tag_%02d'%(i+1),hook(i),'o%02d'%(i+1),'reveal'):
        c=F*.075-U*.02
        if i<8:
            plate('Luggage tag',c,.2,.17,letterpaper,.024,.008)
            plate('Tag stripe',front(c,0,-.045,.016),.13,.02,oxblood,.008,0)
        elif i<16:
            coin('Glass token',c,.1,seaglass,.03,12)
            coin('Token heart',c+F*.02,.045,decktal,.014,8)
        else:
            pts=[front(c,x,z,.012) for x,z in ((-.095,.09),(-.095,-.04),(0,-.115),(.095,-.04),(.095,.09))]
            mesh('Pennant tag',pts,[(0,1,2,3,4)],apricot)
            plate('Pennant bar',front(c,0,.05,.018),.15,.03,cedardark,.008,0)
        stud(front(c,0,.058,.026),.02,black)
with joint('desk_accord',(.98,-.12,1.045),'accord','reveal'):
    # Low in its slot, clear of hook 23 above it.
    plate('Accord slip',(0,0,0),.52,.2,letterpaper,.03,.008)
    for i in range(3): plate('Accord line',front((0,0,0),-.08,.055-i*.045,.02),.28-.05*i,.016,inkblue,.01,0)
    coin('Accord seal',front((0,0,0),.17,.0,.025),.07,decktal,.03,12)
    compass(front((0,0,0),.17,.0,.042),.047)


prop('closure-seal-chest','A cedar chest with a broad paper bed. It stays shut until a report is filed. Then the embossed lid rises on two rods and the sealed report stands in the bed. The report shows ruled lines and no words.')
block('Chest skid',(0,.02,.05),(1.44,.92,.1),walnut,.02)
for i in range(3): block('Cedar stave',(0,.02,.185+.165*i),(1.36,.84,.16),(cedar,cedarlit,cedar)[i],.018)
block('Paper bed',(0,.02,.595),(1.2,.68,.02),black)
block('Paper blotter',(0,.0,.607),(1.08,.56,.014),ivorywhite)
for t in sides:
    block('Chest strap',(t*.46,.02,.34),(.12,.88,.5),ship,.012)
    for z in (.16,.34,.52): stud((t*.46,-.43,z),.03,spark)
    arc('Rope handle',(t*.69,.02,.36),.1,.022,hemp,pi if t<0 else 0,tau if t<0 else pi,Y,Z*-1 if t>0 else Z,9)
block('Lock plate',(0,-.42,.36),(.36,.05,.3),gilt,.012)
disk('Lock boss',(0,-.455,.36),.11,oxblood,.03,14)
star('Lock star',0,-.478,.36,.085,spark,4,.42)
with joint('chest_lid',(0,.02,.6),'filed','raise',.47):
    for t in sides: line('Lift rod',(t*.6,.32,-.46),(t*.6,.32,.05),.022,pewter,7)
    block('Lid rim',(0,0,.045),(1.44,.9,.09),cedarlit,.02)
    vs=[(x*.7,-.42*cos(a),.09+.09*sin(a)) for x in sides for a in [i*pi/8 for i in range(9)]]
    mesh('Lid crown',vs,[(i,9+i,10+i,1+i) for i in range(8)]+[tuple(range(9)),tuple(range(17,8,-1))],cedar)
    for t in sides:
        sweep('Lid strap',[(t*.46,-.43*cos(a),.095+.095*sin(a)) for a in [i*pi/8 for i in range(9)]],.035,ship,5)
    disk('Lid medallion',(0,-.465,.1),.1,gilt,.04,16)
    star('Lid star',0,-.492,.1,.08,oxblood,8,.5)
with joint('chest_report',(0,-.12,.79),'filed','reveal'):
    plate('Filed report',(0,0,0),1.0,.36,letterpaper,.035,.008)
    for i in range(3): plate('Report line',front((0,0,0),-.12,.1-.08*i,.022),.62-.13*i,.022,inkblue,.01,0)
    coin('Report seal',front((0,0,0),.34,-.04,.03),.12,wax,.04,14)
    compass(front((0,0,0),.34,-.04,.052),.085)


# ------------------------------------------------------------------ router
prop('origin-inspection-lantern','The seal in the lens and the ruler of its length slot are separate parts. The ruler has equal steps and no number, so neither the record nor a filter is judged here.')
oval('Lantern foot',0,0,.04,.42,.36,.08,mooring,18)
oval('Lantern step',0,0,.1,.33,.29,.05,ship,18)
barrel('Lantern neck',(0,0,.17),.13,.12,sheath,n=12,end=.1)
n=8
vs=[(r*cos((i+.5)*tau/n),r*sin((i+.5)*tau/n)*.92,z) for z,r in ((.22,.27),(.3,.35),(.98,.35),(1.05,.27)) for i in range(n)]
mesh('Lantern body',vs,stage.panels(n,4)+[tuple(range(n-1,-1,-1)),tuple(range(3*n,4*n))],navy)
for z in (.3,.98): arc('Body band',(0,0,z),.35,.022,gilt,u=X,v=Y*.92,n=16)
turned('Lantern vent',0,0,((1.04,.2),(1.1,.21),(1.12,.14),(1.2,.13),(1.22,.18),(1.28,.05)),sheath,12)
arc('Lantern bail',(0,0,1.06),.31,.02,gilt,0,pi,X,Z,14)
L=V((0,-.325,.7))
disk('Lens rim',L,.25,gilt,.06,20)
disk('Lens glass',L-Y*.035,.21,lampglass,.02,20)
star('Projected seal',0,L.y-.055,L.z,.17,wax,8,.62)
disk('Seal heart',(0,L.y-.07,L.z),.05,spark,.012,10)
for z in (.115,-.115): block('Aperture jaw',(0,L.y-.075,L.z+z),(.44,.02,.085),mooring,.008)
for t in sides:
    block('Aperture slide',(t*.225,L.y-.075,L.z),(.04,.026,.34),ship,.006)
    # Hinged shutters stand open by the same amount on both sides.
    beam('Hinge pin',(t*.35,-.2,.44),(t*.35,-.2,.96),.03,.03,gilt,0)
    a=V((t*.36,-.2,.7)); b=V((t*.45,-.4,.7))
    mesh('Shutter leaf',[a-Z*.24,b-Z*.24,b+Z*.24,a+Z*.24],[(0,1,2,3)],sheath)
    for z in (-.14,0,.14): line('Shutter louvre',a+Z*z,b+Z*z,.014,ship,5)
block('Length ruler',(0,-.375,.4),(.5,.03,.09),letterpaper,.006)
for i in range(9): block('Ruler step',(-.22+.055*i,-.393,.41 if i%2 else .4),(.012,.006,.045 if i%2 else .07),black)


prop('summary-salvage-crane','A single unmarked chart sail hangs from the hook above an open chute. It shows no prefix and no choice of route.')
block('Crane foot',(.5,.1,.06),(.46,.56,.12),mooring,.025)
for t in sides: line('Crane leg',(.5+t*.2,.1,.12),(.5,.1,.62),.035,ship,7)
line('Crane mast',(.5,.1,.1),(.5,.1,1.78),.055,ship,9)
for z in (.62,1.1,1.6): barrel('Mast band',(.5,.1,z),.075,.05,gilt,n=9)
sweep('Crane jib',[(.68,.1,1.56),(.5,.1,1.74),(.25,.06,1.88),(.02,.02,1.92)],[.03,.05,.045,.035],ship,8)
line('Jib stay',(.5,.1,1.14),(.16,.05,1.86),.018,hemp,5)
for x,z in ((.02,1.9),(.5,1.86)): barrel('Crane sheave',(x,.02,z),.07,.05,gilt,Y,12)
barrel('Crane winch',(.5,-.06,.86),.1,.2,cedar,Y,12)
arc('Winch crank',(.5,-.18,.86),.075,.016,gilt,0,pi*1.4,X,Z,9)
sweep('Hoist rope',[(.5,-.04,.96),(.48,.02,1.8),(.2,.02,1.95),(.02,-.02,1.93),(.02,-.02,1.72)],.015,hemp,5)
arc('Lifting hook',(.04,-.02,1.65),.06,.02,pewter,-pi*.75,pi*.65,X,Z,10)
line('Sail yard',(-.2,-.05,1.5),(.34,-.05,1.5),.025,cedar,7)
for x in (-.18,.32): line('Sail sling',(x,-.05,1.5),(.05,-.03,1.62),.012,hemp,4)
sailcloth=lambda u,v:V((-.19+.52*u+.02*sin(v*pi),-.07-.07*sin(u*pi)*(1-v*.5),1.5-.72*(1-v)))
silk('Chart sail',sailcloth,6,5,letterpaper)
for k in range(1,4):
    sweep('Sail grid',[sailcloth(k/4,j/5)-Y*.008 for j in range(6)],.008,tidal,4)
    sweep('Sail grid',[sailcloth(j/6,k/4)-Y*.008 for j in range(7)],.008,tidal,4)
hem('Sail hem',lambda k:sailcloth(k,0),hemp,.016,8)
O=[(-.72,-.4),(.2,-.4),(.2,.3),(-.72,.3)]
I=[(-.58,-.24),(.06,-.24),(.06,.14),(-.58,.14)]
vs=[(x,y,.5) for x,y in O]+[(x,y,.08) for x,y in I]+[(x*.86-.04,y*.9,0) for x,y in O]
mesh('Chute mouth',vs,[(i,(i+1)%4,4+(i+1)%4,4+i) for i in range(4)]+[(4,5,6,7)],black)
mesh('Chute wall',vs,[(8+i,8+(i+1)%4,(i+1)%4,i) for i in range(4)],navy)
sweep('Chute lip',[(x,y,.5) for x,y in O],.03,gilt,6,True)
for i in range(4): gem('Chute stud',-.59+.22*i,-.385,.26,.045,.07,seaglass if i%2 else lampglass)


prop('leak-fishing-net','The wide chart is one block of eight equal columns. The pocket net covers its lower half, the first four, because 198.51.100.0/25 is the lower half of 198.51.100.0/24.')
# The chart stands between the router's board and the buoy, clear of both.
block('Seawall sill',(.02,.12,.05),(1.2,.34,.1),slates[2],.02)
P=V((.02,.12,.46))
plate('Chart frame',P,1.18,.74,cedardark,.05,.018)
plate('Chart sheet',P+F*.032,1.08,.63,tidal,.03,.006)
at=lambda x,z,d=0:front(P,x,z,.052+d)
for i in range(9): line('Chart column',at(-.52+.13*i,-.3),at(-.52+.13*i,.3),.009,letterpaper,4)
for z in (-.3,-.1,.1,.3): line('Chart row',at(-.52,z),at(.52,z),.009,letterpaper,4)
bulge=lambda u,v:.045+.07*sin(u*pi)*sin(v*pi)
N=lambda u,v:at(-.52+.52*u,-.27+.54*v,bulge(u,v))
for i in range(8): sweep('Pocket net',[N(i/7,j/6) for j in range(7)],.009,signal,4)
for j in range(7): sweep('Pocket net',[N(i/8,j/6) for i in range(9)],.009,signal,4)
sweep('Net hem',[N(u,v)+F*.01 for u,v in [(i/6,1) for i in range(7)]+[(1,1-i/4) for i in range(1,5)]+[(1-i/6,0) for i in range(1,7)]+[(0,i/4) for i in range(1,4)]],.024,hemp,6,True)
for i in range(4): ball('Cork float',N(i/3,1)+U*.02+F*.02,(.05,.045,.045),sheath,8)
for i in range(4): stud(N((i+.5)/4,0)-U*.015+F*.02,.028,pewter)


# ------------------------------------------------------------------- count
prop('trace-sounding-line','Two sounding ropes hang beside each other. Each has three knotted loops and one open gap marked with a star, at a different depth. A star means no response was recorded and gives no reason.')
line('Sounding yard',(-.46,0,1.24),(.46,0,1.24),.035,cedar,8)
for t in sides:
    ball('Yard cap',(t*.46,0,1.24),(.035,.05,.05),gilt,8)
    x=t*.235
    barrel('Rope eye',(x,0,1.24),.055,.07,ship,X,10)
    gap_at=1 if t<0 else 2
    for i in range(4):
        z=1.09-.21*i
        if i==gap_at:
            say('*',(x,-.04,z),.17,seaglass,.09)
            continue
        arc('Knotted loop',(x,-.01,z),.075,.022,hemp,u=X,v=U,n=14)
        ball('Loop knot',(x,-.03,z+.085),(.036,.036,.03),wethemp,7)
    for i in range(5):
        a=1.22 if i==0 else 1.09-.21*(i-1)-.085
        b=(1.09-.21*i+.085) if i<4 else .26
        if i<4 and i==gap_at: b=1.09-.21*i+.1
        if i-1==gap_at: a=1.09-.21*(i-1)-.1
        line('Sounding rope',(x,0,a),(x,0,b),.014,hemp,5)
    turned('Brass plummet',x,0,((0,.012),(.05,.055),(.17,.075),(.21,.045),(.25,.03),(.27,.012)),gilt if t<0 else sheath,10)


# ----------------------------------------------------------------- quarter
prop('outward-buoy','A tall buoy carries the NQ letter low on its cone. The letter rises and the furled pennant gives way to the open one only when H received NQ.')
# The float rides on a slim leg, because the quay hides everything lower.
barrel('Mooring leg',(0,0,.2),.05,.4,mooring,n=8)
oval('Buoy float',0,0,.45,.46,.34,.18,mooring,20)
arc('Rope fender',(0,0,.52),.46,.045,hemp,u=X,v=Y*.74,n=22)
for i in range(8): ball('Fender knot',(.46*cos((i+.5)*tau/8),.34*sin((i+.5)*tau/8),.52),.055,wethemp,6)
R=lambda z:.38-.17*(z-.54)
for i in range(5):
    z0,z1=.54+.272*i,.54+.272*(i+1)
    barrel('Buoy cone',(0,0,(z0+z1)/2),R(z0),.272,signal if i%2==0 else ivorywhite,n=18,end=R(z1))
for z in (.82,1.36,1.9): barrel('Buoy hoop',(0,0,z),R(z)+.02,.045,gilt,n=18)
line('Buoy mast',(0,0,1.88),(0,0,2.72),.034,ship,8)
for a in range(4): line('Lamp cage',(.13*cos(a*pi/2+pi/4),.13*sin(a*pi/2+pi/4),2.66),(.05*cos(a*pi/2+pi/4),.05*sin(a*pi/2+pi/4),2.93),.012,mooring,4)
barrel('Lamp dish',(0,0,2.66),.15,.04,ship,n=12)
ball('Dark buoy lamp',(0,0,2.8),(.085,.085,.11),unlit,9)
with joint('buoy_furled',(.05,-.02,2.3),'out','retire'):
    sweep('Furled pennant',[(.0,0,.0),(.03,0,.1),(.025,0,.24),(0,0,.32)],[.02,.06,.055,.02],lampglass,7)
    for z in (.08,.22): arc('Pennant tie',(.03,0,z),.062,.012,hemp,u=X,v=Y,n=9)
with joint('buoy_nq',(.04,-.4,1.24),'out','raise',.62):
    o=V((0,0,0))
    plate('Letter frame',o,.96,.62,ship,.05,.012)
    plate('Letter face',o+F*.03,.9,.56,letterpaper,.03,.008)
    for t in sides: line('Letter fold',front(o,t*.43,.26,.05),front(o,t*.26,.13,.05),.011,sheath,4)
    plate('NQ strip',o+F*.05,.54,.34,black,.03,.008)
    say('NQ',o+F*.075,.26,letterpaper,.085,.86)
    coin('Letter wax',front(o,.365,-.2,.05),.07,wax,.03,12)


prop('reply-lighthouse','The slotted light stays dark and the hinged vane hangs down. The vane rises toward the sender only when the reply was seen at M.')
for i in range(11):
    a=tau*i/11
    q=ball('Light rock',(.6*cos(a),.48*sin(a),.12+.03*(i%3)),(.23,.2,.12+.03*(i%3)),slates[i%4],6,(0,0,a))
    q.data.polygons.foreach_set('use_smooth',[False]*len(q.data.polygons))
turned('Light tower',0,0,((0,.52),(.12,.54),(.6,.46),(1.1,.4),(1.42,.41),(1.5,.5)),ivorywhite,18)
for z,r in ((.42,.5),(1.0,.425)): turned('Signal band',0,0,((z,r),(z+.22,r-.035)),signal,18)
board('Harbor door',[(-.12,.16),(.12,.16),(.12,.46),(.08,.56),(0,.6),(-.08,.56),(-.12,.46)],-.52,.05,walnut)
sweep('Door arch',[(-.13,-.55,.16),(-.13,-.55,.46),(-.085,-.55,.575),(0,-.55,.62),(.085,-.55,.575),(.13,-.55,.46),(.13,-.55,.16)],.022,gilt,5)
stud((.07,-.555,.34),.02)
barrel('Gallery deck',(0,0,1.55),.6,.08,mooring,n=20)
arc('Gallery rail',(0,0,1.76),.57,.02,gilt,u=X,v=Y,n=24)
for i in range(12): line('Gallery post',(.57*cos(tau*i/12),.57*sin(tau*i/12),1.58),(.57*cos(tau*i/12),.57*sin(tau*i/12),1.76),.014,gilt,4)
barrel('Dark lens',(0,0,1.92),.3,.54,unlit,n=14)
# Open slots face the sender and the quay. The room lights the lens behind them.
for i in range(9):
    a=pi+pi*i/8
    line('Lens slot',(.365*cos(a),.365*sin(a),1.6),(.365*cos(a),.365*sin(a),2.22),.022,mooring,5)
for z in (1.62,2.21): arc('Slot ring',(0,0,z),.365,.026,ship,u=X,v=Y,n=18)
turned('Light roof',0,0,((2.22,.5),(2.27,.5),(2.42,.33),(2.6,.12),(2.66,.05)),oxblood,16)
for i in range(8): line('Roof rib',(.49*cos(tau*i/8),.49*sin(tau*i/8),2.28),(.12*cos(tau*i/8),.12*sin(tau*i/8),2.61),.014,gilt,4)
line('Roof finial',(0,0,2.62),(0,0,2.84),.02,gilt,6)
ball('Finial ball',(0,0,2.83),.045,gilt,8)
line('Vane bracket',(-.3,-.42,1.4),(-.4,-.56,1.4),.03,mooring,6)
with joint('light_vane',(-.4,-.58,1.4),'reply','turn',-.95):
    barrel('Vane hinge',(0,0,0),.055,.07,gilt,Y,10)
    d=V((-.82,0,-.57)); s=V((-.57,0,.82))
    line('Vane arm',(0,0,0),d*.3,.022,ship,6)
    pts=[d*.18+s*.02,d*.21+s*.1,d*.42,d*.21-s*.1,d*.18-s*.02]
    mesh('Vane blade',[p+Y*k for k in (-.015,.015) for p in pts],[(4,3,2,1,0),(5,6,7,8,9)]+[(i,(i+1)%5,5+(i+1)%5,5+i) for i in range(5)],lampglass)
    line('Vane tail',(0,0,0),-d*.1,.03,ship,6)


prop('service-hatch','The outer latch and the inner speaking tube are separate parts. Both rest shut. Nothing shows which of them explains the silence.')
block('Hatch sill',(0,.06,.05),(.88,.82,.1),walnut,.02)
for i in range(4): block('Coaming plank',(0,.12,.2+.2*i),(.82,.62,.19),(cedar,cedarlit)[i%2],.018)
block('Coaming cap',(0,.12,.92),(.88,.7,.06),ship,.012)
C=V((.05,-.24,.55))
disk('Hatch ring',C,.35,ship,.09,24)
disk('Hatch door',C-Y*.05,.305,decktal,.05,24)
for i in range(8): stud(C+V((.328*cos((i+.5)*tau/8),-.05,.328*sin((i+.5)*tau/8))),.024,spark)
disk('Port rim',C-Y*.085,.17,gilt,.03,18)
disk('Dark port',C-Y*.1,.135,black,.02,18)
for x in (-.06,0,.06): line('Port grille',C+V((x,-.118,-(.118-abs(x)*.5))),C+V((x,-.118,.118-abs(x)*.5)),.011,pewter,4)
# The latch sits outside the door, on its own keeper.
beam('Latch bar',C+V((-.02,-.13,-.235)),C+V((.34,-.13,-.235)),.045,.03,signal,.006)
barrel('Latch pivot',C+V((-.02,-.13,-.235)),.04,.05,gilt,Y,10)
block('Latch keeper',C+V((.335,-.1,-.235)),(.05,.09,.12),mooring,.01)
# The tube runs inside the coaming and only its bell comes out on top.
sweep('Speaking tube',[(-.3,.1,.9),(-.3,.1,1.02),(-.27,.02,1.1),(-.2,-.1,1.13)],[.05,.05,.055,.065],sheath,10)
horn('Speaking bell',(-.2,-.1,1.13),(-.13,-.28,1.15),.115,sheath,black,gilt)
barrel('Tube collar',(-.3,.1,.97),.075,.05,gilt,n=12)
sweep('Bell stopper chain',[(-.05,-.2,1.05),(.04,-.2,.99),(.13,-.2,1.0)],.012,gilt,4)


# -------------------------------------------------------------------- ship
prop('backbone-breakwater','Six slate blocks stand in two chains. The middle berth is empty and a loose ring waits on each side of it. Only the room can show a path across.')
# Low blocks near the open berth stay clear of the lighthouse and the room's vines.
heights=(.36,.42,.44,.45,.42,.36)
xs=[-1.28,-.89,-.5,.5,.89,1.28]
for i,(x,h) in enumerate(zip(xs,heights)):
    m=slates
    pts=[(x-.185,0),(x+.185,0),(x+.175,h*.72),(x+.12,h),(x-.12,h),(x-.175,h*.72)]
    board('Slate block',pts,.04,.66,m[i%4],.03)
    for k in range(2): line('Slate seam',(x-.165,-.296,h*(.26+.24*k)),(x+.165,-.296,h*(.3+.22*k)),.009,m[2],4)
    ball('Foot stone',(x+.1,-.3,.06),(.09,.09,.06),m[(i+1)%4],6)
    disk('Ring plate',(x,-.3,h*.62),.06,mooring,.03,12)
    stud((x,-.325,h*.62),.03,ship)
for a,b in ((0,1),(1,2),(3,4),(4,5)):
    p,q=V((xs[a],-.345,heights[a]*.62)),V((xs[b],-.345,heights[b]*.62))
    for k in range(3):
        c=p.lerp(q,(k+.5)/3)-Z*(.05 if k==1 else .015)
        arc('Iron ring',c,.078,.02,mooring if k!=1 else pewter,u=X,v=Z if k!=1 else (Z+Y).normalized(),n=12)
for t in sides:
    arc('Loose ring',(t*.21,-.4,.11),.085,.022,sheath,u=X,v=Z,n=14)
    line('Loose shackle',(t*.5,-.4,.27),(t*.28,-.41,.16),.02,sheath,6)


prop('future-cargo-sling','Five pockets in reading order, with four bundles and an empty second pocket. The numbers 1, 3, 4 and 3 and the question mark appear only after a verdict is signed. The empty pocket never fills.')
block('Davit foot',(.62,.14,.05),(.2,.3,.1),mooring,.015)
sweep('Davit',[(.62,.14,.08),(.62,.14,1.62),(.55,.12,1.86),(.36,.07,2.0),(.1,.0,2.03),(-.02,0,1.98)],[.05,.05,.05,.045,.04,.03],ship,9)
for z in (.5,1.2): barrel('Davit band',(.62,.14,z),.07,.05,gilt,n=10)
line('Sling rope',(-.02,0,1.98),(-.02,-.02,1.86),.02,hemp,6)
arc('Sling ring',(-.02,-.02,1.82),.05,.018,gilt,u=X,v=Z,n=12)
TOP,LOW=1.4,.93
slots=[(-.44,TOP,cedarlit),(.4,TOP,cedar),(-.24,LOW,cedar),(.2,LOW,cedarlit)]
for x in (-.66,.6): line('Sling leg',(-.02,-.02,1.79),(x,-.1,1.66),.016,hemp,5)
for z in (1.66,1.165,.69): sweep('Sling rope bar',[(-.67+.32*i,-.12-.03*sin(i*pi/4),z-.02*sin(i*pi/4)) for i in range(5)],.022,hemp,6)
for t in range(10):
    x0=-.66+.14*t
    line('Sling mesh',(x0,-.07,1.66),(min(.6,x0+.42),-.07,.69),.009,wethemp,4)
    line('Sling mesh',(x0,-.06,.69),(min(.6,x0+.42),-.06,1.66),.009,wethemp,4)
for i,(x,z,m) in enumerate(slots):
    block('Sealed bundle',(x,-.13,z),(.34,.26,.36),m,.045)
    for k in (-.155,.155): line('Bundle cord',(x+k,-.275,z-.17),(x+k,-.275,z+.17),.012,hemp,4)
    plate('Blank ticket',(x,-.275,z),.26,.27,letterpaper,.02,.006)
sweep('Empty pocket',[(-.02+x,-.2,TOP+z) for x,z in ((-.17,.17),(-.18,-.1),(-.1,-.18),(.1,-.18),(.18,-.1),(.17,.17))],.018,signal,6,True)
with joint('sling_numbers',(0,0,0),'signed','reveal'):
    for (x,z,_),c in zip(slots,'1343'): say(c,front((x,-.275,z),0,0,.02),.23,oxblood,.1)
    say('?',(-.02,-.22,TOP),.25,spark,.1)


# ------------------------------------------------- the header inspection bench
records=[]


def field(name,label,bits,offset,p,pull,**extra):
    """A header field with its own pivot. pull is the way it lifts out."""
    d=V(pull).normalized()
    records.append(dict(node=room+'_'+name,field=label,bits=bits,bitOffset=offset,**extra,
                        pull=[round(c,5)+0. for c in (d.x,d.z,-d.y)]))
    return joint(name,p)


# IPv4, RFC 791 section 3.1. Five words of 32 bits around the barrel, in the
# reading order of src/domain/network/ipv4-header.ts. One pip marks one bit.
words4=[[('version','Version',4),('ihl','IHL',4),('dscp','DSCP',6),('ecn','ECN',2),('total_length','Total Length',16)],
        [('identification','Identification',16),('flags','Flags',3),('fragment_offset','Fragment Offset',13)],
        [('ttl','TTL',8),('protocol','Protocol',8),('checksum','Header Checksum',16)],
        [('source','Source Address',32)],[('destination','Destination Address',32)]]
prop('ipv4-header-drum','Version 4 on the fixed shield. Five rows of 32 bits, 20 bytes without options. One pip for each bit. Ten short blank end staves stand for the words an options field may add.')
AX,BL,X0=V((0,.02,.47)),.7,-.36
block('Drum skid',(0,.02,.04),(.94,.62,.08),walnut,.015)
for t in sides:
    board('Drum cradle',[(t*.45-.03,.07),(t*.45+.03,.07),(t*.45+.03,.5),(t*.45-.03,.5)],.02,.3,cedardark,.01)
    barrel('Axle bearing',AX+X*t*.45,.075,.075,gilt,X,14)
# The fixed ring points at the row now being read.
arc('Fixed field ring',AX-X*.395,.33,.02,gilt,u=Y,v=Z,n=24)
line('Ring stay',AX+V((-.395,.0,-.33)),AX+V((-.41,.0,-.4)),.022,ship,6)
q=AX-X*.395-Y*.335*cos(asin(stage.S))+Z*.335*stage.S
mesh('Row pointer',[q+U*.05,q-U*.05,q+X*.06,q+F*.025],[(0,1,3),(1,2,3),(2,0,3)],signal)
medal(.0,-.335,.14,.138,black,gilt,18)
word('4',0,-.381,.14,.19,letterpaper,.085)
def skin(x,a,r): return V((x,-r*cos(a),r*sin(a)))
with joint('ipv4_barrel',AX):
    barrel('Barrel core',(0,0,0),.262,.75,cedardark,X,20)
    for x in (-.366,.35): barrel('Barrel hoop',(x,0,0),.318,.022,mooring,X,24)
    for i in range(5):
        line('Present word stave',(.36,-.2*cos(i*tau/15),.2*sin(i*tau/15)),(.41,-.2*cos(i*tau/15),.2*sin(i*tau/15)),.032,gilt,7)
    with field('ipv4_options','Options',0,160,(.36,0,0),X,maximumBits=320,note='Absent when IHL is 5. Ten blank staves for words 6 to 15.'):
        for i in range(5,15): line('Blank end stave',(0,-.2*cos(i*tau/15),.2*sin(i*tau/15)),(.022,-.2*cos(i*tau/15),.2*sin(i*tau/15)),.03,ivorywhite,7)
    for w,row in enumerate(words4):
        bit=0
        c=asin(stage.S)-w*tau/5
        half=33.5*pi/180
        for k,(key,label,bits) in enumerate(row):
            x0,x1=X0+BL*bit/32,X0+BL*(bit+bits)/32
            mid=(x0+x1)/2
            o=skin(mid,c,.29)
            with field('ipv4_'+key,label,bits,w*32+bit,o,skin(0,c,1),word=w):
                e=.004
                steps=6
                vs=[]
                for r in (.264,.308):
                    for x in (x0+e,x1-e): vs+=[skin(x,c-half+2*half*j/steps,r)-o for j in range(steps+1)]
                m=steps+1
                faces=[]
                for j in range(steps):
                    faces+=[(2*m+j,3*m+j,3*m+j+1,2*m+j+1),(j,j+1,m+j+1,m+j),
                            (j,2*m+j,2*m+j+1,j+1),(m+j,m+j+1,3*m+j+1,3*m+j)]
                faces+=[(0,m,3*m,2*m),(steps,2*m+steps,3*m+steps,m+steps)]
                # Rows baked in shade use the brighter finishes, so their pips still read.
                tone=(letterpaper,lampglass,apricot)[k] if w in (1,2,3) else (cedarlit,ivorywhite,apricot)[(k+w)%3]
                mesh('Field stave',vs,faces,tone)
                pv,pf=[],[]
                for b in range(bits):
                    x=x0+BL/32*(b+.5)
                    n=len(pv)
                    pv+=[skin(x+i*BL/32*.27,c-half*.72+j*.07,.3095)-o for i,j in ((-1,0),(1,0),(1,1),(-1,1))]
                    pf.append((n,n+1,n+2,n+3))
                mesh('Bit pip',pv,pf,black)
                if key in ('ihl','protocol'):
                    p=skin(mid,c+half*.35,.308)-o
                    ball('Thumb tab',p,(.02,.02,.02),gilt,7)
            bit+=bits
        assert bit==32


# IPv6, RFC 8200 section 3. Ten rows of 32 bits, 40 bytes. The links repeat the
# chain sample of W22, Hop-by-Hop 0, Destination Options 60, then UDP 17.
prop('ipv6-extension-chain','Version 6 on the bow. Ten rows of 32 bits, 40 bytes, with one pip for each bit. The tags 0, 60 and 17 are the Next Header values that lead to Hop-by-Hop Options, Destination Options and UDP.')
block('Slipway',(0,.0,.035),(1.12,.5,.07),navy,.012)
for t in sides: line('Slip rail',(-.54,t*.17,.08),(.54,t*.17,.08),.018,gilt,6)
hull=[(-.565,.33),(-.5,.1),(-.16,.09),(-.16,.555),(-.5,.555)]
vs=[(x,y,z) for y in (-.13,.17) for x,z in hull]
n=len(hull)
cut('Crystal prow',vs,[tuple(range(n)),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],glassy)
shard('Bow sprit',(-.5,.02,.5),(-.5,.02,.85),.05,glassy,5)
medal(-.32,-.1,.69,.145,black,gilt,20)
word('6',-.32,-.146,.69,.2,letterpaper,.085)
line('Shield post',(-.32,-.05,.53),(-.32,-.05,.6),.03,gilt,6)
W0,RH,TOPZ=.3,.044,.542
def slab(x0,x1,z0,z1,o,m,y=-.155,d=.05):
    block('Field pane',V(((x0+x1)/2,y,(z0+z1)/2))-o,(x1-x0-.005,d,z1-z0-.005),m)
def pips(bits,x0,step,z,o,y,w=.55,h=.014):
    pv=[]
    for b in range(bits):
        x=x0+step*(b+.5)
        pv+=[V((x+i*step*w/2,y,z+j*h/2))-o for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))]
    mesh('Bit pip',pv,[(4*b,4*b+1,4*b+2,4*b+3) for b in range(bits)],black)
base6=[('version','Version',4,0),('traffic_class','Traffic Class',8,4),('flow_label','Flow Label',20,12),
       ('payload_length','Payload Length',16,32),('next_header','Next Header',8,48),('hop_limit','Hop Limit',8,56),
       ('source','Source Address',128,64),('destination','Destination Address',128,192)]
with joint('ipv6_base',(-.33,0,.32)):
    B=V((-.33,0,.32))
    for k,(key,label,bits,at0) in enumerate(base6):
        r0=at0//32
        rows=max(1,bits//32)
        x0=-.48+W0*(at0%32)/32
        x1=x0+W0*min(bits,32)/32
        z1=TOPZ-RH*r0
        z0=z1-RH*rows
        o=V(((x0+x1)/2,-.155,(z0+z1)/2))
        with field('ipv6_'+key,label,bits,at0,o-B,-Y):
            tone=(letterpaper,seaglass,lampglass)[k%3] if k<6 else (seaglass,letterpaper)[k-6]
            slab(x0,x1,z0,z1,o,tone)
            for r in range(rows): pips(min(bits,32),x0,W0/32,z1-RH*(r+.5),o,-.182)
            if key=='next_header': ball('Thumb tab',V(((x0+x1)/2,-.187,z1-RH*.5))-o+Z*.0,(.013,.013,.013),gilt,6)
for j,(key,title,code,cx,tones) in enumerate((('hop_by_hop','Hop-by-Hop Options','0',-.045,(lampglass,letterpaper,apricot)),
                                             ('destination_options','Destination Options','60',.2,(seaglass,letterpaper,tidal)))):
    hinge=V((cx-.105,-.02,.3))
    with joint('ipv6_'+key,hinge):
        for z in (-.12,.0,.12): barrel('Hinge knuckle',(0,0,z),.026,.07,gilt,n=8)
        block('Link back',(.105,.03,0),(.19,.07,.3),glassy[2],.012)
        rise=.24+.12*j
        line('Tag post',(.105,.0,.14),(.105,.0,rise),.016,gilt,6)
        w=.185 if len(code)==1 else .235
        plaque(.105,.0,rise,w-.05,.17,(oxblood,decktal)[j],gilt,.04)
        word(code,.105,-.058,rise,.145,letterpaper,.085)
        for f,(fk,fl,bits,at0) in enumerate((('next_header','Next Header',8,0),('length','Hdr Ext Len',8,8),('options','Options',48,16))):
            x0=.015+.18*(at0%32)/32
            cells=[(x0,x0+.18*min(bits,16 if fk=='options' else bits)/32,.0,.125,min(bits,16) if fk=='options' else bits)]
            if fk=='options': cells.append((.015,.195,-.13,-.005,32))
            o=V(((cells[0][0]+cells[0][1])/2,-.03,.0625))
            with field('ipv6_'+key+'_'+fk,fl,bits,at0,o,-Y,header=title,headerCode=int(code)):
                for a,b,z0,z1,count in cells:
                    slab(a,b,z0,z1,o,tones[f],-.03,.05)
                    pips(count,a,(b-a)/count,(z0+z1)/2-.03,o,-.057,.5,.03)
with joint('ipv6_terminal',(.462,-.0,.08)):
    line('Flag pole',(0,0,0),(0,0,.74),.018,gilt,7)
    barrel('Pole step',(0,0,.02),.06,.05,ship,n=10)
    ball('Pole cap',(0,0,.745),.03,gilt,7)
    vs=[(x,-.03,z) for x,z in ((-.105,.735),(-.105,.51),(.0,.535),(.1,.51),(.1,.735))]
    board('Terminal flag',[(x,z) for x,_,z in vs],-.03,.03,signal)
    word('17',-.002,-.054,.63,.125,letterpaper,.085)


# MPLS, RFC 3032 section 2.1. Four bytes for each entry, 20, 3, 1 and 8 bits.
# Two entries, as in src/domain/network/mpls-labels.ts. S is 0, then 1.
prop('mpls-spindle','Two removable collars of 32 bits, four bytes each. One pip for each bit. The S bit is an open socket on the upper entry and a filled one on the lower entry. The fixed arrow marks the bottom of the stack.')
turned('Spindle foot',0,0,((0,.37),(.05,.37),(.08,.33),(.12,.3),(.15,.22)),navy,20)
arc('Foot lip',(0,0,.055),.362,.016,gilt,u=X,v=Y,n=24)
board('Bottom mark',[(-.07,.13),(.07,.13),(0,.03)],-.36,.025,spark)
block('Bottom bar',(0,-.36,.018),(.18,.03,.022),spark)
line('Spindle axle',(0,0,.12),(0,0,.93),.04,ship,10)
turned('Spindle finial',0,0,((.86,.05),(.88,.09),(.92,.085),(.95,.05),(.97,.012)),gilt,12)
def round_(b,r,z): 
    a=(b-23.5)*tau/32
    return V((r*sin(a),-r*cos(a),z))
fields_m=[('label','Label',20,0),('tc','TC',3,20),('s','S',1,23),('ttl','TTL',8,24)]
with joint('mpls_stack',(0,0,.17)):
    for e,(z,tones) in enumerate(((.36,(oxblood,letterpaper,gilt,apricot)),(.02,(decktal,letterpaper,gilt,seaglass)))):
        with joint(f'mpls_entry_{e+1}',(0,0,z)):
            turned('Collar core',0,0,((0,.215),(.02,.225),(.28,.225),(.3,.215)),mooring,24)
            for zz in (.012,.288): arc('Collar rim',(0,0,zz),.225,.014,gilt,u=X,v=Y,n=24)
            for k,(key,label,bits,at0) in enumerate(fields_m):
                o=round_(at0+bits/2,.27,.15)
                value=dict(value=e) if key=='s' else {}
                with field(f'mpls_entry_{e+1}_{key}',label,bits,at0,o,round_(at0+bits/2,1,0),entry=e+1,**value):
                    steps=max(1,bits)
                    r0,r1=.227,.292 if key!='s' else .3
                    gapb=.05
                    vs=[]
                    for r in (r0,r1):
                        for zz in (.03,.27): vs+=[round_(at0+gapb+(bits-2*gapb)*j/steps,r,zz)-o for j in range(steps+1)]
                    m=steps+1
                    faces=[]
                    for j in range(steps):
                        faces+=[(2*m+j,2*m+j+1,3*m+j+1,3*m+j),(j,m+j,m+j+1,j+1),
                                (j,j+1,2*m+j+1,2*m+j),(m+j,3*m+j,3*m+j+1,m+j+1)]
                    faces+=[(0,2*m,3*m,m),(steps,m+steps,3*m+steps,2*m+steps)]
                    mesh('Collar field',vs,faces,tones[k])
                    pv=[]
                    for b in range(bits):
                        for i,j in ((-1,-1),(1,-1),(1,1),(-1,1)): pv.append(round_(at0+b+.5+i*.24,r1*1.004,.065+j*.014)-o)
                    mesh('Bit pip',pv,[(4*b,4*b+1,4*b+2,4*b+3) for b in range(bits)],black if k else letterpaper)
                    if key=='s':
                        c=round_(at0+.5,r1+.004,.18)-o
                        barrel('S socket',c,.024,.012,black,-Y,12)
                        if e: ball('S filled',c-Y*.008,(.019,.016,.019),letterpaper,10)
save()
order=('IPv4 · RFC 791 section 3.1 · src/domain/network/ipv4-header.ts','IPv6 · RFC 8200 sections 3 and 4 · src/domain/network/ipv6-header.ts',
       'MPLS · RFC 3032 section 2.1 · src/domain/network/mpls-labels.ts')
models={}
for (key,turning),source in zip((('ipv4_header_drum','ipv4_barrel'),('ipv6_extension_chain',None),('mpls_spindle','mpls_stack')),order):
    prefix=room+'_'+key.split('_')[0]+'_'
    models[room+'_'+key]=dict(source=source,rotates=room+'_'+turning if turning else None,fields=[r for r in records if r['node'].startswith(prefix)])
(folder/'fields.json').write_text(json.dumps(dict(copyright='2026 John Capobianco · CC BY 4.0',
    axes='pull is a unit direction in the parent node of the field, web axes. bitOffset counts from the start of its own header or label entry.',
    models=models),ensure_ascii=False,indent=1)+'\n')
