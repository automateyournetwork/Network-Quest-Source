# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
"""Twelve cut-glass instruments for the Gates of Hexadecimal."""
from pathlib import Path
import json
import sys
sys.dont_write_bytecode=True
sys.path[:0]=[str(Path(__file__).resolve().parents[1]),str(Path(__file__).resolve().parent)]
from crystal import *
assert room=='W19'

prop('horned-rune-gate','Sixteen crystal spines stand in two fans of eight. The plain digits 0 to 7 cross the left fan and 8 to F the right, in reading order. The digits match the rune key.')
block('Gate sill',(0,0,.07),(2.7,1.1,.14),enamel,.02)
block('Sill lip',(0,-.5,.15),(2.74,.12,.05),gold,.01)
for s in sides:
    for i in range(8):
        a=V((s*(.86+.23*i),.12+.03*(i%2),.34+.035*i))
        b=V((s*(1.07+.352*i),.02,3.3-.0165*i*i))
        shard('Gate spine',a,b,.155,(amethyst,sapphire,tide)[i%3],6,.72,.2)
        c=b+Z*.13
        medal(c.x,-.06,c.z,.185)
        plain(7-i if s<0 else 8+i,c.x,-.12,c.z,.215,firefly,.075)
    sweep('Fan heel',[(s*.72,-.18,.3),(s*1.6,-.24,.36),(s*2.4,-.2,.52),(s*2.9,-.08,.8)],[.09,.1,.085,.04],quay,8)
    for i in range(4): bead((s*(1.1+.5*i),-.3+.03*i,.36+.1*i*i*.45),.07)
    # Two leaning crystals close the gate above the narrow doorway.
    shard('Gate gable',(s*.98,-.06,2.7),(s*.03,-.06,3.52),.17,moon,6,.62,.3)
    point('Gate jamb',(s*.62,-.02,.14),(s*.62,-.02,3.02),.17,sapphire,6,.9,.95)
    for z in (.5,1.6,2.55): barrel('Jamb cuff',(s*.62,-.02,z),.2,.07,gold,n=10)
arch=[(-.46,.14),(.46,.14),(.46,2.45),(.3,2.78),(0,2.98),(-.3,2.78),(-.46,2.45)]
board('Doorway night',arch,.12,.05,midnight)
sweep('Doorway rim',[(x,.07,z) for x,z in arch[1:]+arch[:1]],.032,gold,6)
for x,z,r in ((-.24,2.5,.05),(.2,2.62,.06),(.27,2.2,.045),(-.12,2.76,.04),(-.3,2.1,.05)): star('Doorway star',x,.08,z,r,gleam)
disk('Keystone setting',(0,-.2,3.4),.23,gold,.07,10)
brilliant('Keystone',0,-.23,3.4,.19,quartz)

prop('hextet-stepping-stones','Eight equal glass stones hang from one gold cord and are numbered 1 to 8 from left to right. A small cup waits on each for the room lamp. No group value is shown.')
for s in sides:
    rough('Cord post',s*1.945,.1,.085,1.0,sapphire)
    oval('Post foot',s*1.92,.1,.03,.115,.115,.06,gold,10)
line('Reading cord',(-1.93,.08,.885),(1.93,.08,.885),.032,gold,8)
board('Cord arrow',[(1.8,.82),(1.96,.885),(1.8,.95)],-.02,.05,firefly)
for i in range(8):
    x=(i-3.5)*.472
    y,w,h,z,c=-.02,.42,.72,.45,.09
    o=[(x-w/2+c,z-h/2),(x+w/2-c,z-h/2),(x+w/2,z-h/2+c),(x+w/2,z+h/2-c),(x+w/2-c,z+h/2),(x-w/2+c,z+h/2),(x-w/2,z+h/2-c),(x-w/2,z-h/2+c)]
    q=[(x+(u-x)*.78,z+(v-z)*.87) for u,v in o]
    vs=[(u,.1,v) for u,v in o]+[(u,-.09,v) for u,v in o]+[(u,-.16,v) for u,v in q]
    fs=[tuple(range(8)),tuple(range(16,24))]+[(k+m,(k+1)%8+m,(k+1)%8+m+8,k+m+8) for m in (0,8) for k in range(8)]
    cut('Stone',vs,fs,amethyst,.08)
    board('Stone bed',[(u,v) for u,v in ((x+(u-x)*.7,z+(v-z)*.8) for u,v in o)],-.168,.02,midnight)
    word(str(i+1),x,-.185,.61,.26,firefly,.085)
    arc('Lamp cup',(x,-.19,.31),.105,.02,gold,pi,tau,X,Z,8)
    ring('Cord eye',(x,.0,.875),.05,.018,gold,8)

prop('nibble-kaleidoscope','The four-by-four key keeps every plain digit beside its registered rune. A tall square prism behind it is split into four shaded blades numbered 8, 4, 2 and 1. The blades stand clear of the key columns.')
c=V((0,-.1,.945))
for i,t in enumerate((amberglass,tide,orchid,moon)):
    x=(i-1.5)*.375
    vs=[(x+a*.168,.42+b*.2,z) for z in (0,2.27) for a,b in ((-1,-1),(1,-1),(1,1),(-1,1))]
    vs+=[(x+a*.11,.42+b*.13,2.345) for a,b in ((-1,-1),(1,-1),(1,1),(-1,1))]
    fs=[(0,1,2,3),(8,9,10,11)]+[(k+m,(k+1)%4+m,(k+1)%4+m+4,k+m+4) for m in (0,4) for k in range(4)]
    cut('Prism blade',vs,fs,t,.1)
    block('Blade label',(x,.205,2.07),(.27,.03,.33),midnight,.006)
    word('8421'[i],x,.182,2.07,.25,firefly,.085)
block('Lectern rail',(0,.12,.04),(2.1,.8,.08),bronze,.014)
block('Key frame',front(c),(2.47,.1,1.97),gold,.03,tilt)
block('Key bed',front(c,0,0,.04),(2.4,.08,1.9),ink,.01,tilt)
glyphs=json.loads((here.parent/'rooms/W21/survey.json').read_text())['runes']
scene['alphabet']=json.dumps(glyphs)
for i,(name_,strokes) in enumerate(glyphs.items()):
    assert int(name_,16)==i
    p=front(c,(i%4-1.5)*.59,(1.5-i//4)*.468,.088)
    block('Key tile',p,(.555,.044,.435),deep[2],.009,tilt)
    for k in (0,1):
        def spot(a):
            return front(p,(k-.5)*.265+(int(a)%3-1)*(.095 if k else .072),(1-int(a)//3)*.151,.041)
        for a,b in (zip(strokes,strokes[1:]) if k else [segments[j] for j in sevens[i]]):
            line(('Rune ' if k else 'Digit ')+name_,spot(a),spot(b),.0165,tideglow if k else firefly,5)

prop('case-polishing-wheel','An opal wheel carries a raised capital A on one side and a sunken small a on the other. Both letters are the same height and neither is marked as right.')
dais(.68,.4,.13,sapphire)
for s in sides:
    beam('Wheel cheek',(s*.3,.12,.1),(s*.2,.12,.86),.1,.14,verdigris,.012)
c=V((0,.0,.965))
barrel('Wheel back',c+Y*.05,.765,.1,quay,Y,24)
vs=[]
for r,y in ((.735,.02),(.6,-.1)): vs+=[c+V((r*cos(i*tau/16),y,r*sin(i*tau/16))) for i in range(16)]
facets('Opal rim',[(t,[[vs[i],vs[(i+1)%16],vs[16+(i+1)%16],vs[16+i]] for i in range(16) if k==(0 if sin((i+.5)*tau/16)-cos((i+.5)*tau/16)*.6>.35 else 1 if i%2 else 2)]) for k,t in enumerate(moon)])
disk('Wheel bed',c-Y*.09,.6,enamel,.05,24)
ring('Wheel band',c-Y*.12,.6,.026,gold,24)
disk('Raised type',c+V((-.28,-.17,0)),.255,moon[0],.15,18)
ring('Raised rim',c+V((-.28,-.235,0)),.25,.022,gold,18)
word('A',-.28,-.262,c.z,.31,ink,.09)
disk('Lowered type',c+V((.28,-.118,0)),.24,midnight,.02,18)
ring('Lowered rim',c+V((.28,-.125,0)),.25,.022,gold,18)
word('a',.28,-.14,c.z-.0,.31,moon[0],.09)
for q in (.25,.75,1.25,1.75): bead(c+V((.5*cos(q*pi)*1.0,-.15,.5*sin(q*pi))),.05)
barrel('Wheel pin',c-Y*.13,.06,.1,gold,Y,8)
line('Polish strop',(.0,-.12,c.z-.52),(.0,-.12,c.z+.52),.012,gold,5)

prop('leading-zero-scraper','A pearl blade stands on its rails before four equal empty cells. Two curls of pearl lie in the tray. No value is shown.')
block('Scraper bed',(0,.08,.07),(2.16,.7,.14),enamel,.02)
block('Bed lip',(0,-.28,.14),(2.18,.1,.05),gold,.01)
pane('Scraper wall',.14,.1,.57,1.86,.78,sapphire,.26,.05,False)
for i in range(4):
    x=.14+(i-1.5)*.44
    block('Cell rim',(x,-.045,.58),(.39,.05,.6),gold,.01)
    block('Empty cell',(x,-.076,.58),(.33,.02,.54),midnight)
    glint(x,-.09,.58,.33,.54,sapphire[1])
for z in (.2,.95): line('Blade rail',(-1.06,-.17,z),(1.06,-.17,z),.024,gold,7)
pane('Pearl lip',-.945,-.2,.575,.15,.84,moon,.16,.035,False)
for z in (.2,.95): block('Lip carriage',(-.945,-.18,z),(.22,.2,.09),quay,.012)
ball('Lip grip',(-.945,-.34,.575),(.075,.07,.11),coralsilk,9)
for x,r in ((-.3,.1),(.36,.075)): scroll('Pearl shaving',(x,-.33,.17+r),r,.018,moon[0],2.4,.6)

prop('longest-night-sash','Eight equal dark panes hang as one glass ribbon. The gold clasp rides over the two middle panes. No pane carries a value.')
def drape(x): return 1.0+.17*(x/1.3)**2
for s in sides:
    rough('Ribbon post',s*1.5,.12,.105,1.84,orchid)
    oval('Ribbon foot',s*1.5,.12,.05,.14,.17,.1,gold,12)
    for z in (.62,1.5): barrel('Post cuff',(s*1.5,.12,z),.125,.06,gold,n=10)
    for k,m in enumerate((coralsilk,quartz[1])):
        x=s*(1.38-.13*k)
        sweep('Sash tail',[(x,.02-.05*k,1.14),(x-s*.03,-.03-.05*k,.8),(x+s*.03,.0-.05*k,.5),(x-s*.02,-.02-.05*k,.22+.12*k)],[.05,.075,.085,.03],m,6)
for i in range(8):
    x=(i-3.5)*.335
    pane('Night pane',x,-.02,drape(x),.315,.5,deep,.08,.04)
for q in sides:
    pts=[(x,-.03,drape(x)+q*.265) for x in [(-1.42+.142*k) for k in range(21)]]
    sweep('Ribbon binding',pts,.026,gold,6)
for q in sides:
    line('Clasp jaw',(q*.345,-.14,.68),(q*.345,-.14,1.33),.035,firefly,8)
    barrel('Clasp roller',(q*.345,-.12,1.36),.06,.09,quay,Y,10)
for z in (.68,1.33): line('Clasp bar',(-.345,-.14,z),(.345,-.14,z),.035,firefly,8)
disk('Clasp medal',(0,-.17,1.44),.13,gold,.06,14)
star('Clasp star',0,-.21,1.44,.1,velvet,6,.5)

prop('colonels-fainting-sofa','A rose quartz chaise keeps a level top for the Colonel and dips toward the foot. Two equal dots hang one above the other from the hook over the dip.')
top=[(-1.52,.70),(-1.2,.775),(.52,.775),(.72,.70),(.9,.5),(1.15,.4),(1.5,.42)]
def surface(q): return [(x,z-q) for x,z in top]
shape=surface(.0)+[(1.56,.3),(1.3,.16),(-1.3,.16),(-1.6,.4)]
board('Chaise quartz',[(x*.985,min(z,.72)) for x,z in shape],.0,1.3,quartz[2],.02)
for i in range(len(top)-1):
    (a,p),(b,q)=top[i],top[i+1]
    facets('Chaise cushion',[(quartz[1 if i%2 else 0],[[(a,-.72,p-.0),(b,-.72,q-.0),(b,.72,q-.0),(a,.72,p-.0)]]),
                             (quartz[1 if i%2 else 2],[[(a,-.72,p-.13),(b,-.72,q-.13),(b,-.72,q),(a,-.72,p)]])])
sweep('Cushion piping',[(x,-.725,z-.13) for x,z in top],.024,gold,6)
for i in range(7):
    x=-1.2+.3*i
    gem('Chaise facet',x,-.665,.42,.12,.13,quartz[0] if i%2 else quartz[1])
    ball('Chaise tack',(x+.15,-.665,.42),.028,gold,6)
for x in (-1.15,1.15):
    for y in (-.45,.45): point('Chaise leg',(x,y,.2),(x,y,0),.09,amberglass,6,.35,.9)
for y in (-.7,.7): scroll('Chaise scroll',(-1.5,y,.55),.15,.034,gold,2.2,0,-1)
sweep('Dot hook',[(1.52,-.2,.42),(1.6,-.24,.6),(1.5,-.28,.735),(1.28,-.3,.745)],.028,gold,7)
line('Dot thread',(1.28,-.3,.745),(1.28,-.3,.5),.01,gleam,5)
for z in (.655,.5): bead((1.28,-.34,z),.07,tideglow)

prop('twin-address-reflecting-pool','One ring with 128 equal cuts runs unbroken around both pools. A crystal bar divides the water. The same star is set in each half.')
oval('Pool foot',0,0,.05,1.86,.66,.1,enamel,32)
vs=[]
for r,z in ((1.84,.08),(1.97,.3)): vs+=[(r*cos(i*tau/24),.365*r*sin(i*tau/24),z) for i in range(24)]
cut('Pool wall',vs,[tuple(range(24)),tuple(range(24,48))]+[(i,(i+1)%24,24+(i+1)%24,24+i) for i in range(24)],sapphire,.1)
def rim(k,r,z): return V((r*cos(k*tau/128+pi/128),.365*r*sin(k*tau/128+pi/128),z))
sector('Cut bed',1.55,1.955,.365,0,tau-.0001,.3,.345,moon[1],64)
for k in range(128): line('Address cut',rim(k,1.6,.35),rim(k,1.92,.35),.0125,velvet,4)
sweep('Inner lip',[rim(k*4,1.55,.355) for k in range(32)],.024,gold,5,True)
sweep('Outer lip',[rim(k*4,1.94,.33) for k in range(32)],.022,gold,5,True)
for s in sides:
    pts=[(1.52*sin(a),.365*1.52*cos(a)) for a in [pi*j/14 for j in range(15)]]
    board('Pool water',[(s*x,y) for x,y in pts],.33,.02,tide[1],0,'Z')
    for r in (.2,.42): arc('Water ring',(s*.78,0,.35),r,.012,tide[0],n=18,h=r*.5)
    mesh('Pool star',[(s*.78+.17*cos(i*pi/4)*(1 if i%2==0 else .36),.34*.5*sin(i*pi/4)*(1 if i%2==0 else .36),.365) for i in range(8)]+[(s*.78,0,.39)],[(i,(i+1)%8,8) for i in range(8)],gleam)
shard('Pool divider',(0,.54,.4),(0,-.54,.4),.075,orchid,6,.8,.2)
for q in sides: bead((0,q*.62,.44),.085)

prop('prefix-meridian','A gold arc spans two banks of sixty-four equal facets. The bright needle stands between them above the plate /64. No address is shortened.')
dais(1.42,.55,.2,sapphire,n=16)
arc('Meridian arc',(0,.08,.2),1.3,.06,gold,0,pi,X,Z,28,1.86)
arc('Meridian inlay',(0,.02,.2),1.3,.022,tideglow,0,pi,X,Z,28,1.86)
for i in range(17):
    a=pi*i/16
    line('Arc tick',(1.24*cos(a),.04,.2+1.79*sin(a)),(1.14*cos(a),.04,.2+1.68*sin(a)),.018,quay,5)
for s in sides:
    board('Bank slab',[(s*.13,.36),(s*1.1,.36),(s*1.1,1.12),(s*.86,1.42),(s*.13,1.42)],.1,.06,midnight)
    for i in range(8):
        for j in range(8):
            brilliant('Prefix facet' if s<0 else 'Interface facet',s*(.19+.122*i),.06,.42+.129*j-(.0 if i<6 else .02*(i-5)*j/7),.056,tide if s<0 else orchid,4,.045,.4)
shard('Meridian needle',(0,-.05,.34),(0,-.05,1.93),.075,amberglass,4,.6,.2)
star('Needle star',0,-.14,1.72,.13,gleam)
tag('/64',0,-.61,.21,.26)

prop('insertion-comb-gate','Six tall teeth stand three and three. The comb has opened a space for two at its centre, where the shorter teeth ff and fe rise. It shows the historical example in the station text.')
for s in sides:
    block('Comb half',(s*.86,.05,.16),(1.12,.5,.32),quay,.03)
    block('Comb inlay',(s*.86,-.215,.17),(.98,.03,.16),enamel,.006)
    for i in range(3):
        x=s*(.51+.345*i)
        point('Comb tooth',(x,.05,.3),(x,.05,1.345),.155,tide if i%2==0 else sapphire,6,.8,.92)
        ball('Comb stud',(x,-.235,.17),.04,gold,7)
block('Insertion bed',(0,.0,.06),(.66,.62,.12),bronze,.012)
for s in sides:
    x=s*.17
    point('Inserted tooth',(x,.05,.1),(x,.05,.98),.145,moon,6,.8,.92)
    block('Inserted plate',(x,-.18,.33),(.315,.05,.32),gold,.008)
    block('Inserted face',(x,-.21,.33),(.27,.02,.27),midnight)
    word('ff' if s<0 else 'fe',x,-.228,.33,.2,firefly,.08,.6)
for s in sides: line('Comb spring',(s*.36,-.24,.08),(s*.62,-.24,.08),.03,gold,7)

prop('bit-inversion-pearl','Eight equal cups stand for eight octets. A two-coloured pearl turns on a gold pin in the first cup. Its turning mark points both ways.')
block('Cup tray',(0,.06,.07),(2.76,.58,.14),enamel,.02)
block('Tray lip',(0,-.24,.13),(2.78,.08,.05),gold,.01)
pane('Cup wall',0,.14,.46,2.72,.66,amethyst,.14,.05,False)
for i in range(8):
    x=(i-3.5)*.328
    disk('Octet cup',(x,.045,.47),.135,midnight,.03,14)
    ring('Octet outline',(x,.02,.47),.14,.024,gold,14)
    for k in range(3): ball('Cup stud',(x+(k-1)*.06,.03,.23),.018,tide[0],5)
x=-3.5*.328
for s in sides: ball('Turning pearl',(x+s*.022,-.05,.47),(.088,.1,.108),moon[0] if s<0 else orchid[2],12)
line('Pearl pin',(x,-.05,.32),(x,-.05,.62),.016,firefly,6)
for a in (0,pi):
    arc('Turning mark',(x,-.1,.47),.175,.013,firefly,a+.5,a+pi-.6,X,Z,8)
    q=V((x+.175*cos(a+pi-.6),-.1,.47+.175*sin(a+pi-.6)))
    line('Turning arrow',q,q+V((-.05*sin(a+pi-.6),0,.05*cos(a+pi-.6)))*1.3,.036,firefly,5,.004)

prop('privacy-chrysalis','Three husks of the same size overlap around one fixed gold stem. Each stands slightly open on the same pale pupa. The husks carry no names.')
dais(.82,.5,.14,sapphire)
sweep('Interface stem',[(0,.2,.12),(.05,.24,1.0),(-.04,.24,2.0),(0,.18,2.6)],[.075,.06,.055,.05],gold,8)
ball('Stem bud',(0,.18,2.68),(.09,.09,.11),firefly,9)
for x,y,z,t,lean in ((-.56,.12,1.42,tide,-.16),(.56,.12,1.42,orchid,.16),(0,-.2,1.3,moon,0)):
    c=V((x,y,z))
    up=(Z+X*lean).normalized()
    side=(X-Z*lean).normalized()
    H,R=1.12,.5
    def shell(a,v):
        w=sin(pi*(.04+.92*v))**.8
        return c+up*(2*v-1)*H+side*R*w*sin(a)-Y*R*.72*w*cos(a)
    groups=[[],[],[]]
    angles=(.24,.75,1.35,2.1,3.0)
    for s in sides:
        for i in range(4):
            for j in range(6):
                f=[shell(s*angles[i],j/6),shell(s*angles[i+1],j/6),shell(s*angles[i+1],(j+1)/6),shell(s*angles[i],(j+1)/6)]
                if s<0: f.reverse()
                groups[(0,1,0,2)[i] if s<0 else (1,2,1,2)[i]].append(f)
        sweep('Husk seam',[shell(s*.24,j/12)-Y*.012 for j in range(13)],.02,gold,5)
    facets('Chrysalis husk',zip(t,groups))
    shard('Quiet pupa',c-up*.72-Y*.18,c+up*.72-Y*.18,.13,deep,6,.66,.3)
    for s in sides: ball('Husk tie',c+up*s*H*.97,(.06,.06,.07),gold,8)
save()
