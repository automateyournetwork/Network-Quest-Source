# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
# Original Network Quest models. Artwork CC BY 4.0.
"""Twelve carved instruments from the sandstone courts below the canopy."""
from pathlib import Path
import sys
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from workshop import *
assert room=='W12'

sand=col('Sunlit sandstone','eab06a')
sand2=col('Worn sandstone','cf8d50')
sand3=col('Shadow sandstone','a9623d')
umber=col('Temple umber','70352b')
dune=col('Pale dune','ffdfa0',0,.08)
lapis=col('Raw lapis','1d4486',.2)
deep=col('Deep lapis','14284f',.15)
faience=col('Faience','1593a4',.18,.05)
nile=col('Canal glaze','48c9c4',.12,.2)
bronze=col('Temple bronze','b56d33',.55)
carnel=col('Carnelian','c9402c',.05,.06)
glassy=col('Dark glass','231a33',.35)
ceramic=col('White ceramic','f4e6cc')
obsidian=col('Obsidian','171528',.45)
root=col('Canopy root','5b4030')
moss3=col('Root moss','6c8f43')
veil=col('Rubbing sheet','d9ecdf',0,.16)
sun=col('Noon light','ffd968',.05,.85)

shapes={'T':(((-1,1),(1,1)),((0,1),(0,-1))),
        'L':(((-1,1),(-1,-1)),((-1,-1),(1,-1))),
        'V':(((-1,1),(0,-1)),((0,-1),(1,1)))}


def carved(key,p,k,m,t=.018,u=X,v=Z,d=-Y):
    for (a,b),(c,e) in shapes[key]:
        q=V(p)
        line('Carved letter '+key,q+u*a*k*.7+v*b*k,q+u*c*k*.7+v*e*k,t,m,6)


def coursed(x,y,z,w,d,h,rows,ms=(sand,sand2)):
    for j in range(rows):
        n=max(1,round(w/.4)+j%2)
        for i in range(n):
            block('Temple block',(x-w/2+(i+.5)*w/n,y,z+(j+.5)*h/rows),(w/n-.012,d,h/rows-.012),ms[(i+j)%2],.012)


def glyph(p,k,r=.07):
    """Small original reliefs. Sun, reed, wave and gate."""
    p=V(p)
    if k%4==0:
        disk('Sun relief',p,r*.62,gold,.03,10)
        for i in range(4):
            v=X*cos(i*pi/2+pi/4)+Z*sin(i*pi/2+pi/4)
            line('Sun relief ray',p+v*r*.75,p+v*r*1.15,.01,gold,4)
    if k%4==1:
        line('Reed relief',p-Z*r,p+Z*r,.014,nile,5)
        for s in sides: line('Reed relief',p,p+X*s*r*.6+Z*r*.8,.012,nile,5)
    if k%4==2:
        sweep('Wave relief',[p+X*(i-2)*r*.5+Z*r*.4*(1 if i%2 else -1) for i in range(5)],.014,dune,5)
    if k%4==3:
        arc('Gate relief',p-Z*r*.2,r*.65,.013,carnel,0,pi,X,Z,8,r)
        line('Gate relief',p-X*r*.8-Z*r*.35,p+X*r*.8-Z*r*.35,.012,carnel,5)


prop('sunken-temple-stair','A high landing on the right and a low landing on the left stay in one shaft. The blue channel marks the crossing.')
block('Shaft floor',(0,0,.05),(2.4,1.74,.1),umber,.02)
coursed(0,.72,.1,2.3,.24,1.05,4,(sand2,sand3))
for s in sides: coursed(s*1.08,.1,.1,.22,1.1,.62 if s<0 else 1.1,3)
block('Lower landing',(-.62,-.15,.19),(.76,1.2,.18),sand,.018)
block('Upper landing',(.68,-.1,.62),(.62,1.1,1.04),sand2,.018)
block('Upper landing top',(.68,-.12,1.16),(.68,1.16,.07),dune,.012)
for i in range(4):
    h=.2+.19*(i+1)
    x=-.17+i*.155
    block('Shaft step',(x,-.08,.1+h/2),(.155,1.04,h),(sand,sand3)[i%2],.01)
    block('Step nosing',(x,-.61,.08+h),(.155,.05,.055),lapis,.004)
block('Crossing channel',(.08,-.63,.14),(.09,.05,.12),nile,.006)
for x,z,m in ((-.62,.285,faience),(.68,1.2,carnel)):
    barrel('Landing seal',(x,-.18,z),.24,.025,gold,n=18)
    barrel('Landing seal inlay',(x,-.18,z+.018),.18,.02,m,n=18)
board('Lower doorway',[(-.86,.3),(-.42,.3),(-.42,.86),(-.64,1.0),(-.86,.86)],.58,.05,ink)
board('Doorway frame',[(-.94,.98),(-.34,.98),(-.4,1.12),(-.88,1.12)],.56,.1,gold,.01)
for i in range(4): glyph((.44+i*.16,-.67,.66),i,.05)
block('Upper inscription',(.68,-.655,.66),(.62,.015,.18),deep)
sweep('Canopy root',[(1.12,.62,1.1),(1.02,.68,1.66),(.5,.7,1.72),(-.2,.7,1.42),(-.8,.68,1.36),(-1.06,.64,1.02),(-1.12,.52,.6)],[.11,.16,.15,.13,.12,.09,.04],root,9)
for x,z,l in ((.72,1.6,.5),(.1,1.46,.34),(-.42,1.28,.4)): line('Root hair',(x,.52,z),(x-.05,.5,z-l),.04,root,6,.01)
for x,z in ((.86,1.82),(.3,1.74),(-.5,1.46),(1.0,1.7)): ball('Root moss',(x,.62,z),(.15,.1,.07),moss3,7)

prop('ibis-inscription-rail','Four tile groups sit in a lapis rail: one 49 tile, two area tiles, six system tiles and one 00 tile.')
block('Lintel bed',(0,.04,.05),(2.86,.82,.1),umber,.018)
board('Broken lintel',[(-1.42,.1),(1.36,.1),(1.42,.24),(1.3,.32),(1.34,.4),(-1.42,.4)],.06,.66,sand2,.016)
board('Lintel crack',[(.98,.4),(1.03,.4),(1.0,.26),(1.06,.12),(1.0,.12),(.95,.26)],-.28,.03,umber)
for i in range(9): glyph((-1.24+i*.265,-.29,.25),i,.055)
block('Rail back',(0,.1,.68),(2.8,.16,.5),deep,.014)
for z in (.44,.92): block('Slotted rail',(0,-.02,z),(2.86,.26,.09),lapis,.012)
for z in (.44,.92): line('Rail gilding',(-1.42,-.16,z),(1.42,-.16,z),.014,gold,5)
w=.245
x=-1.33
groups=((1,gold,'49'),(2,faience,''),(6,dune,''),(1,carnel,'00'))
for g,(n,m,text) in enumerate(groups):
    start=x
    for i in range(n):
        q=x+w/2
        block('Address tile',(q,-.04,.68),(w-.02,.1,.36),m,.012)
        if text: digit(text,q,-.105,.68,.15,ink if g==0 else dune)
        elif g==1:
            hexa=[(q+.07*cos(k*pi/3),.68+.07*sin(k*pi/3)) for k in range(6)]
            sweep('Area tile cut',[(a,-.1,b) for a,b in hexa],.014,dune,5,True)
        else:
            disk('System tile eye',(q,-.1,.72),.045,lapis,.03,10)
            line('System tile cut',(q-.06,-.1,.59),(q+.06,-.1,.59),.014,lapis,5)
        x+=w
    if g<3:
        block('Rail divider',(x+.035,-.06,.68),(.035,.18,.48),gold,.006)
        x+=.07

prop('area-seal-mosaic','Two separate hexagonal rings nest around an open centre. Each has six stones and one blue key stone.')
block('Mosaic foot',(0,0,.05),(1.3,.62,.1),umber,.016)
for s in sides: beam('Mosaic easel',(s*.48,.16,.08),(s*.36,.12,.66),.1,.12,sand3,.012)
c=V((0,0,.71))
back=[(c.x+.6*cos(k*pi/3+pi/6),c.z+.6*sin(k*pi/3+pi/6)) for k in range(6)]
board('Mosaic mortar',back,.06,.08,umber)
for q,(r0,r1,ms,key) in enumerate(((.43,.6,(sand,dune),nile),(.2,.37,(carnel,sand2),nile))):
    for k in range(6):
        a,b=k*pi/3+pi/6+.035,(k+1)*pi/3+pi/6-.035
        pts=[(c.x+r*cos(t),c.z+r*sin(t)) for r,t in ((r0,a),(r1,a),(r1,b),(r0,b))]
        board('Hexagonal stone',pts,-.03-.035*q,.12,key if k==1 else ms[k%2],.012)
        m=(a+b)/2
        rr=(r0+r1)*.435
        glyph((c.x+rr*cos(m),-.11-.035*q,c.z+rr*sin(m)),k if k!=1 else 0,.05 if q==0 else .04)
for r,y in ((.395,-.03),(.175,-.05)):
    sweep('Hexagon inlay',[(c.x+r*cos(k*pi/3+pi/6),y,c.z+r*sin(k*pi/3+pi/6)) for k in range(6)],.016,gold,5,True)

prop('twin-crown-gate','The low blue arch turns on the left pins. The high gold lintel turns on the right pins. Their teeth meet without locking either hinge.')
for s in sides:
    block('Gate plinth',(s*1.84,0,.1),(.88,1.4,.2),umber,.024)
    coursed(s*1.84,.02,.2,.72,1.16,2.0,6)
    block('Gate capital',(s*1.84,.0,2.25),(.86,1.3,.13),lapis,.02)
    for z in (.62,1.28,1.92): block('Gate band',(s*1.84,-.575,z),(.74,.04,.07),gold,.006)
    for i in range(3): glyph((s*1.84,-.6,.42+.67*i) if i else (s*1.84,-.6,.41),i+(s>0),.09)
n=11
for i in range(n):
    a=pi*(i+.5)/n
    p=V((1.16*cos(a),-.1,.52+.86*sin(a)))
    block('Low crown stone',p,(.26,.56,.33),(faience,lapis)[i%2],.018,(0,pi/2-a,0))
for r,m in ((1.0,gold),(1.32,nile)):
    arc('Low crown rim',(0,-.4,.52),r,.035,m,0,pi,X,Z,22,r*.86/1.16)
for s in sides: block('Low crown foot',(s*1.16,-.1,.33),(.34,.62,.4),deep,.018)
for i in range(5):
    x=(i-2)*.44
    z=.52+1.02*(max(0,1-(x/1.32)**2))**.5
    board('Low crown tooth',[(x-.1,z-.05),(x+.1,z-.05),(x,z+.33)],-.12,.2,gold,.01)
    ball('Low crown bead',(x,-.12,z+.33),.045,nile,8)
for i in range(4):
    x=(i-1.5)*.44
    board('High crown tooth',[(x-.1,2.42),(x+.1,2.42),(x,1.98)],-.1,.2,carnel,.01)
block('High lintel',(0,-.02,2.5),(4.2,1.1,.2),gold,.024)
block('High lintel course',(0,-.02,2.65),(4.36,1.2,.1),carnel,.016)
block('High lintel crown',(0,-.02,2.76),(4.5,1.3,.12),sand,.02)
for i in range(15): block('High lintel cut',((i-7)*.28,-.585,2.5),(.12,.03,.12),deep if i%2 else faience,.004)
for z in (.4,.95):
    barrel('Low hinge',(-1.42,-.42,z),.08,.26,nile,n=10)
    ball('Low hinge cap',(-1.42,-.42,z+.16),.06,gold,8)
barrel('High hinge',(1.56,-.6,2.33),.09,.3,carnel,n=10)
barrel('High hinge',(2.06,-.6,2.33),.09,.3,carnel,n=10)

prop('attachment-sun-disk','A bronze ring frames the room sun without covering its centre. The narrow light through the outer gate goes out after the second loss.')
block('Disk sole',(0,.02,.05),(2.0,.66,.1),umber,.02)
c=V((0,.1,1.047))
disk('Bronze disk',c,1.0,bronze,.08,40)
disk('Bronze shade',c-Y*.045,.64,umber,.02,32)
ring('Disk rim',c-Y*.05,.98,.055,gold,36)
ring('Disk inner rim',c-Y*.055,.66,.03,gold,30)
for i in range(24):
    a=i*tau/24
    v=X*cos(a)+Z*sin(a)
    if i%2: line('Hammered ray',c+v*.71-Y*.05,c+v*.9-Y*.05,.032,dune,5,.012)
    else: disk('Hammered stud',c+v*.82-Y*.05,.045,carnel,.03,8)
for s in sides:
    coursed(s*.72,-.12,.1,.44,.3,.4,2)
    block('Outer gate cap',(s*.72,-.12,.53),(.52,.38,.07),lapis,.012)
    board('Outer gate tower',[(s*.72-.13,.56),(s*.72+.13,.56),(s*.72+.08,.72),(s*.72-.08,.72)],-.12,.24,sand,.01)
block('Outer gate floor',(0,-.14,.13),(1.0,.34,.06),dune,.008)
with joint('sun_shaft',cue='losses',effect='retire',value='2'):
    board('Narrow sun shaft',[(-.05,.62),(.05,.62),(.14,.165),(-.14,.165)],-.13,.03,sun)
    board('Sun on the floor',[(-.14,-.28),(.14,-.28),(.1,-.03),(-.1,-.03)],.17,.014,fire,0,'Z')

prop('nearest-well-chain','One hanging chain divides toward three wells. Its branches carry one, two and three weights.')
block('Well court',(0,0,.04),(1.08,.8,.08),umber,.014)
line('Well mast',(.0,.3,.08),(.0,.3,1.86),.055,sand3,9)
beam('Well arm',(.0,.34,1.84),(.0,-.12,1.84),.08,.09,lapis,.012)
ball('Well finial',(0,.3,1.89),.05,gold,8)
for i in range(6):
    arc('Hanging link',(0,-.08,1.75-i*.105),.045,.016,gold,u=(X if i%2 else Y),v=Z,n=9,h=.07)
disk('Branch ring',(0,-.08,1.1),.1,lapis,.08,14)
ring('Branch ring rim',(0,-.13,1.1),.095,.02,gold,14)
for i,(x,y,n,m) in enumerate(((-.36,-.12,1,nile),(.0,-.2,2,sun),(.36,-.12,3,carnel))):
    line('Well branch',(x*.2,-.1,1.04),(x,y,.8),.022,bronze,6)
    line('Well cord',(x,y,.8),(x,y,.3),.013,gold,5)
    for k in range(n): barrel('Branch weight',(x,y,.72-.1*k),.075,.07,m,n=8,end=.055)
    barrel('Well wall',(x,y,.18),.155,.2,sand if i%2 else sand2,n=12)
    barrel('Well rim',(x,y,.285),.165,.035,dune,n=12)
    barrel('Well water',(x,y,.304),.115,.01,water,n=12)

prop('tlv-rubbing-press','Three beds have three heights and widths. T, L and V show through the one pale sheet above them.')
block('Press sole',(0,0,.05),(2.52,1.06,.1),umber,.018)
beds=((-.92,.42,.2,carnel,'T'),(-.42,.42,.32,faience,'L'),(.48,1.2,.44,sand,'V'))
for x,w,h,m,k in beds:
    block('Relief bed',(x,-.2,.1+h/2),(w,.56,h),m,.016)
    carved(k,(x,-.495,.1+h*.5),min(.12,h*.36),dune if k!='V' else ink,.02)
for i in range(4): glyph(((0,.17,.78,.94)[i],-.49,.32),i,.055)
for s in sides:
    beam('Press post',(s*1.16,.3,.1),(s*1.16,.3,1.36),.12,.16,sand3,.014)
    disk('Post jewel',(s*1.16,.2,1.2),.055,nile,.04,10)
barrel('Sheet roller',(0,.24,1.36),.08,2.3,lapis,X,14)
for s in sides: barrel('Roller cap',(s*1.18,.24,1.36),.1,.06,gold,X,14)
a,b=V((0,.14,1.3)),V((0,-.34,.72))
slope=(a-b).normalized()
out=slope.cross(X).normalized()
if out.y>0: out=-out
mesh('Rubbing sheet',[b-X*1.08,b+X*1.08,a+X*1.08,a-X*1.08,b-X*1.08-out*.015,b+X*1.08-out*.015,a+X*1.08-out*.015,a-X*1.08-out*.015],
     [(0,1,2,3),(7,6,5,4),(0,4,5,1),(3,2,6,7)],veil)
line('Sheet batten',b-X*1.1,b+X*1.1,.028,gold,7)
mid=(a+b)/2+out*.02
for x,w,h,m,k in beds:
    carved(k,mid+X*x,.14,lapis,.022,X,slope,out)
    ww=w*.44
    for t in sides:
        line('Rubbed edge',mid+X*(x+t*ww)-slope*.27,mid+X*(x+t*ww)+slope*.27,.01,sand3,4)
        line('Rubbed edge',mid+X*(x-ww)+slope*t*.27,mid+X*(x+ww)+slope*t*.27,.01,sand3,4)
for t in range(6):
    line('Value rubbing',mid+X*(.66+t*.06)-slope*.16,mid+X*(.66+t*.06)+slope*(.02+.12*(t%3)),.014,faience,4)

prop('deep-carving-chisel','Three raised lands reach the broad cutting edge. A small one-land tool rests beside its shallow groove.')
block('Carving slab',(0,.02,.11),(1.46,.88,.22),sand2,.022)
block('Slab border',(0,-.42,.16),(1.46,.04,.05),lapis,.006)
for i in range(3): block('Deep groove',(.02+i*.22,-.12,.222),(.17,.5,.012),umber)
block('Shallow groove',(-.52,-.16,.222),(.08,.38,.012),umber)
c=.24
board('Broad blade',[(c-.38,.23),(c+.38,.23),(c+.36,.5),(c+.13,.92),(c-.13,.92),(c-.36,.5)],-.02,.12,steel,.014)
board('Blade edge',[(c-.38,.2),(c+.38,.2),(c+.375,.32),(c-.375,.32)],-.06,.12,edge,.02)
for i in range(3):
    x=c+(i-1)*.23
    beam('Octet land',(x,-.1,.3),(c+(i-1)*.08,-.1,.86),.1,.05,(nile,gold,carnel)[i],.01)
    for k in range(4): block('Land cut',(x+(c+(i-1)*.08-x)*(k*.2+.1),-.135,.36+k*.115),(.06,.02,.022),ink)
barrel('Blade collar',(c,-.02,.96),.16,.1,gold,n=14)
barrel('Fluted handle',(c,-.02,1.32),.14,.62,lapis,n=16,end=.17)
for i in range(8):
    a=i*tau/8
    line('Handle flute',(c+.145*cos(a),-.02+.145*sin(a),1.04),(c+.172*cos(a),-.02+.172*sin(a),1.6),.026,faience if i%2 else gold,5)
barrel('Struck cap',(c,-.02,1.67),.2,.09,bronze,n=14,end=.17)
beam('Narrow blade',(-.55,-.1,.23),(-.46,-.06,.72),.1,.05,steel,.008)
line('Narrow land',(-.55,-.14,.28),(-.47,-.1,.68),.018,carnel,5)
line('Narrow handle',(-.46,-.06,.7),(-.38,-.02,1.08),.055,sand3,8,.07)
ball('Stone dust',(-.32,-.26,.24),(.07,.05,.025),dune,6)
ball('Stone dust',(.62,-.3,.24),(.06,.05,.025),dune,6)

prop('llc-excavation-tray','Ceramic and dark glass beds lift from one tray. Three rear picks hold tags 1, 2 and 3. No byte is printed here.')
block('Tray floor',(0,.0,.05),(2.62,1.08,.1),umber,.018)
for s in sides: block('Tray end',(s*1.29,0,.24),(.08,1.06,.4),bronze,.014)
layers=((.17,ceramic,sand2),(.28,glassy,nile),(.39,carnel,dune))
for j,(z,m,trim) in enumerate(layers):
    block('Lifting layer',(0,.02,z),(2.42-.06*j,.94-.05*j,.095),m,.012)
    for i in range(9 if j!=1 else 5):
        n=9 if j!=1 else 5
        x=(i-(n-1)/2)*2.2/n
        if j==1: line('Glass fleck',(x-.1,-.47,z),(x+.1,-.47,z+.015),.012,trim,4)
        else: block('Ceramic joint',(x+.1,-.475+.025*j,z),(.018,.02,.08),trim)
    for s in sides: arc('Layer pull',(s*(1.0-.32*j),-.46,z),.055,.014,gold,pi,tau,X,Z,8)
for i in range(3):
    x=(i-1)*.88
    line('Pick shaft',(x-.06,.34,.42),(x+.02,.34,1.3),.034,sand3,8)
    sweep('Pick head',[(x-.24,.34,1.18),(x-.1,.34,1.28),(x+.1,.34,1.29),(x+.26,.34,1.2)],[.012,.04,.04,.012],steel,7)
    disk('Pick tag',(x+.02,.27,1.4),.125,deep,.05,16)
    ring('Pick tag rim',(x+.02,.24,1.4),.12,.018,gold,16)
    digit(str(i+1),x+.02,.225,1.4,.14,dune)

prop('mirage-pool','One pale pillar has one still reflection. Four plain markers wait around the dark water with no roads between them.')
stretch=.58
def bowl(name,z,r,h,m,end=None,n=28): barrel(name,(0,0,z),r,h,m,n=n,end=end).scale.y=stretch
bowl('Pool foot',.05,.66,.1,umber)
bowl('Pool bowl',.18,.7,.18,obsidian,1.0)
bowl('Pool lip',.3,1.09,.08,bronze,1.1)
bowl('Pool rim',.345,1.08,.02,gold)
bowl('Still water',.36,.98,.012,obsidian)
bowl('Pool sky',.368,.8,.006,deep)
for i in range(22):
    a=i*tau/22
    if abs(cos(a))<.97: line('Obsidian facet',(1.03*cos(a),1.03*stretch*sin(a),.36),(1.09*cos(a),1.09*stretch*sin(a),.345),.014,steel,4)
barrel('Central pillar',(0,.12,.47),.06,.2,dune,n=10,end=.05)
barrel('Pillar cap',(0,.12,.582),.085,.04,sun,n=10)
barrel('Pillar base',(0,.12,.385),.085,.03,sand,n=10)
board('Pillar reflection',[(-.05,.06),(.05,.06),(.045,-.3),(-.045,-.3)],.374,.004,faience,0,'Z')
board('Cap reflection',[(-.085,-.3),(.085,-.3),(.085,-.37),(-.085,-.37)],.374,.004,nile,0,'Z')
for s in sides:
    for y in (-.3,.3):
        x=s*(.72 if y<0 else .66)
        barrel('LAN marker',(x,y,.44),.055,.15,lapis,n=8)
        ball('LAN marker cap',(x,y,.53),.055,gold,8)
for r in (.3,.46): arc('Still ring',(0,-.04,.374),r,.007,faience,n=24,h=r*.5)

prop('dis-sundial','A tilted sand dial carries eight priority stones. A six-bead pointer rises beside the shadow blade.')
block('Dial sole',(0,.02,.05),(1.9,.88,.1),umber,.018)
for s in sides: beam('Dial buttress',(s*.6,.24,.08),(s*.46,.18,.8),.18,.24,sand3,.016)
c=V((0,.0,.88))
barrel('Sandstone dial',c,.77,.14,sand2,F,32)
barrel('Dial table',c+F*.075,.7,.03,dune,F,32)
arc('Dial inlay',c+F*.095,.44,.02,lapis,u=X,v=U,n=28)
for i in range(8):
    a=pi*(1.08-.166*i)
    v=X*cos(a)+U*sin(a)
    q=c+v*.575+F*(.1+.012*i)
    barrel('Priority stone',q,.06+.004*i,.04+.024*i,(faience,carnel)[i%2],F,8)
    line('Priority cut',c+v*.47+F*.095,c+v*.5+F*.095,.014,ink,4)
for k in range(5):
    a=pi*(1.2+.15*k)
    v=X*cos(a)+U*sin(a)
    line('Hour groove',c+v*.5+F*.095,c+v*.64+F*.095,.016,sand3,4)
foot,tip=c-U*.3+F*.1,c+U*.36+F*.1
mesh('Shadow blade',[foot-X*.03,foot+X*.03,tip+X*.03,tip-X*.03,tip+F*.27-X*.03,tip+F*.27+X*.03],
     [(3,2,1,0),(0,1,5,4),(1,2,5),(0,4,3),(3,4,5,2)],bronze)
v=(X*.8+U*.6).normalized()
line('MAC pointer',c+F*.16,c+v*.47+F*.2,.025,gold,7)
for i in range(6): ball('MAC bead',c+v*(.1+.066*i)+F*(.185+.005*i),.036,lapis if i%2 else nile,8)
line('MAC pointer tip',c+v*.46+F*.2,c+v*.58+F*.25,.05,red,7,.006)
ball('Dial pin',c+F*.18,.055,gold,10)

prop('desert-core-relief','Four folded panels show five joined obelisks. One sunken canal links them all. The panels appear only on the Link-State route.')
block('Relief sole',(0,.02,.05),(2.42,.56,.1),umber,.016)
turns=(.2,-.2,.2,-.2)
for i,t in enumerate(turns):
    x=(i-1.5)*.59
    block('Folding panel',(x,.12,1.12),(.6,.08,2.04),sand2 if i%2 else sand,.014,(0,0,t))
    block('Panel sky',(x,.07,1.74),(.53,.05,.74),lapis if i%2 else deep,.006,(0,0,t))
    block('Panel dunes',(x,.065,1.24),(.53,.05,.3),carnel if i%2 else sand3,.006,(0,0,t))
    block('Panel cap',(x,.1,2.17),(.6,.14,.09),gold,.01,(0,0,t))
for i in range(5):
    x=(i-2)*.59
    if i in (1,2,3):
        for z in (.5,1.0,1.9): barrel('Panel hinge',(x,-.02,z),.035,.16,bronze,n=8)
    ox=(i-2)*.5
    h=(.62,.78,.9,.72,.58)[i]
    board('Carved obelisk',[(ox-.1,1.2),(ox+.1,1.2),(ox+.07,1.2+h),(ox,1.28+h),(ox-.07,1.2+h)],-.09,.1,dune,.01)
    for k in range(3): glyph((ox,-.155,1.36+k*.17),i+k,.045)
    disk('Core well',(ox,-.12,1.2),.085,gold,.06,12)
    disk('Core water',(ox,-.16,1.2),.055,nile,.03,12)
    if i<4:
        sweep('Sunken canal',[(ox+.08,-.13,1.2),(ox+.25,-.13,1.12),(ox+.42,-.13,1.2)],.036,nile,6)
line('Return canal',(-1.0,-.13,1.2),(-.75,-.13,1.03),.03,nile,6)
line('Return canal',(-.75,-.13,1.03),(.75,-.13,1.03),.03,nile,6)
line('Return canal',(.75,-.13,1.03),(1.0,-.13,1.2),.03,nile,6)
ball('Core sun',(0,-.05,2.12),(.1,.05,.1),sun,12)
for i in range(8): glyph(((i-3.5)*.28,-.06,.62),i,.07)
save()
