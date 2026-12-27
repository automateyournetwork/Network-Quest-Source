# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Original CC BY 4.0 room masters for the Hidden Highways. Run with -- W17
or W18 under Blender. Camera, registered marks and rig are from stage/model.py.
Eye construction and Veronica's touring costume follow region-4/sovereign.py.
"""
from pathlib import Path
from math import asin, cos, sin, pi, tau
from random import Random
import sys
import json

here = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(here.parent/'stage'))
from model import (begin, col, marks, frame, save, block, barrel, ball, line,
                   arc, sweep, panels, mesh, light, V, X, Y, Z, F, U, S, sides)

name = sys.argv[sys.argv.index('--') + 1]
assert name in ('W17','W18')
mounts = json.loads((here/'mounts.json').read_text())[name]
begin(name)
used = set()
rng = Random(int(name[1:]) + 7150)
pick, ran = rng.choice, rng.uniform
face = (-asin(S),0,0)
o = V((0,0,0))
# Regional swatches of the Hidden Highways.
iron = col('Oiled cast iron','192c3c',.45)
slate = col('Blue slate','466375')
copper = col('Copper pipe','b76636',.55)
amber = col('Amber glass','f4c76d',.2,.3)
black = col('Jet','11162a')
soot = col('Engine soot','2a263c')
coal = col('Blue coal','202d4d')
shadow = col('Cut shadow','111824')
steel = col('Pewter','799db3',.54)
brass = col('Burnished brass','d99041',.54)
gold = col('Bright gold','ffd36a',.46,.15)
glint = col('Polished brass','ffe589',.28,.49)
bone = col('Ivory','ffe4b6',0,.135)
white = col('White fire','fff9dc',0,1.2)
cream = col('Cream','fff8e8',0,.29)
fire = col('Hot wick','ffb732',0,2.32)
ember = col('Melted glass','ff6a1e',.11,.75)
red = col('Vermilion','df3c36',0,.07)
cherry = col('Oxblood leather','952e3b',.18)
ruby = col('Signal ruby','eb3323',.12,.77)
blue = col('Cobalt','3d53c8',.2,.136)
violet = col('Purple taffeta','8d4ab9',.14)
lilac = col('Lilac','d688ff',.06,.23)
plum = col('Plum','4e2b59')
navy = col('Railway blue','193758',.21)
teal = col('Blue enamel','0e4955',.34)
jade = col('Verdigris','177778',.26)
green = col('Emerald','2aa77d',.19,.28)
mint = col('Sea glass','8fedcd',.1,.36)
ice = col('Cloud glow','65ddff',.14,1.49)
aqua = col('Opal dawn','b7faff',.12,2.35)
reed = col('Brandy ochre','dd9445')
rose = col('Peach','f0aa8d')
silk = col('Rose','da5e77')
bronze = col('Bronze','a9552c',.32)
wood = col('Mahogany','692d29')
walnut = col('Walnut','472929')
cedar = col('Cedar','a65434')
nut = col('Chestnut','874334')
rivets = [col('Cut rock '+str(i),s) for i,s in enumerate([
    '172137','222940','2e3d5b','394868','445574','586680','74728a'])]
paving = [col('Riven slate '+str(i),s) for i,s in enumerate([
    '394a60','435264','4b6175','395166','3c4b61','435771'])]


def fit(slug, **attrs):
    key = 'spec007:'+slug
    assert key not in used
    used.add(key)
    frame(slug.replace('-','_').lower(),mounts[key][:3],replaceWith=key,**attrs)
    return mounts[key][3:6]


def detail(slug,p,w,h):
    frame('near_'+slug.replace('-','_'),p,nearby='spec007:PROP-'+slug,size=[w,h])


def at(p,x=0,z=0,d=0):
    return V(p)+X*x+U*z+F*d


def nail(p,r=.04,m=gold):
    ball('Hammered rivet',p,r,m,6)


def oval(n,p,rx,ry,h,m,count=16):
    ob=barrel(n,p,rx,h,m,n=count)
    ob.scale.y=ry/rx
    return ob


def braid(n,pts,r,m):
    return sweep(n,pts,r,m,5)


def revolve(n,p,profile,m,count=12):
    ring=[V(p)+V((r*cos(i*tau/count),r*sin(i*tau/count),z))
          for z,r in profile for i in range(count)]
    return mesh(n,ring,panels(count,len(profile)),m,smooth=True)


def ring(p,r,t,m=brass,n=24):
    return arc('Raised rim',p,r,t,m,u=X,v=U,n=n)


def disc(p,r,m,h=.08,n=20):
    return barrel('Die',p,r,h,m,F,n)


def dial(p,r,m=navy,edge=gold,n=20):
    p=V(p)
    disc(p,r,edge,.13,n)
    disc(p+F*.068,r*.878,m,.035,n)


def plate(p,w,h,m,d=.086,b=.016):
    return block('Enamel face',p,(w,d,h),m,b,face)


def kite(p,w,h,m=glint,u=X,v=U):
    p=V(p)
    mesh('Kite',[p-u*w,p-v*h,p+u*w,p+v*h],[(0,1,2,3)],m)


def floret(p,r,m=cherry):
    p=V(p)
    dial(p,r,m,n=12)
    kite(p+F*.092,.58*r,.66*r)
    nail(p+F*.103,r*.235,red)


def eye(p,r,iris=teal,dx=0):
    p=V(p)
    ball('Eyeliner',p,(r*1.13,r*.94,r*1.23),black,11)
    ball('Eye',at(p,0,.013,.091*r),(r*1.02,r,r*1.146),cream,12)
    q=at(p,dx*r,0,r*.997)
    disc(q,r*.803,iris,r*.18,14)
    disc(q+F*.123*r,r*.575,black,r*.11,14)
    nail(at(q,-.29*r,.32*r,.212*r),r*.253,white)
    nail(at(q,.285*r,-.255*r,.194*r),r*.108,white)


# All stamps are carved geometry, including the payload mark.
strokes={
    '0':'00 04 24 20 00','1':'03 14 10/00 20','2':'04 24 22 02 00 20',
    '3':'04 24 20 00/02 22','4':'04 02 22/24 20','6':'24 04 00 20 22 02',
    '7':'04 24 10','8':'00 04 24 20 00/02 22','N':'00 04 20 24',
    'Q':'00 04 24 20 00/11 30','I':'04 24/14 10/00 20','W':'04 00 12 20 24',
    'X':'04 20/00 24','E':'20 00 04 24/02 22','D':'00 04 14 23 21 10 00',
    'R':'00 04 24 22 02/12 20','B':'00 04 14 23 12 21 10 00/02 12',
    'L':'04 00 20','U':'04 00 20 24','V':'04 10 24','T':'04 24/14 10',
}


def stamp(p,word,h,m=cream):
    for k,c in enumerate(word):
        mid=V(p)+X*((k-(len(word)-1)/2)*.79*h)
        for path in strokes[c].split('/'):
            pts=[at(mid,(int(a)-1)*h*.235,(int(b)-2)*h*.25) for a,b in path.split()]
            for a,b in zip(pts,pts[1:]): line('Etched '+c,a,b,h*.076,m,5)


def lamp(p,k=1,lit=True):
    p=V(p)
    profile=[(-.38,.086),(-.303,.222),(-.26,.246),(-.25,.174),(.189,.181),
             (.21,.266),(.246,.283),(.335,.114),(.467,.05)]
    revolve('Lantern crown',p,[(z*k,r*k) for z,r in profile],copper,8)
    barrel('Amber globe',p-Z*.016*k,.194*k,.441*k,fire,n=8)
    for i in sides:
        line('Lamp cage',p+V((i*.147,-.105,-.23))*k,p+V((i*.161,-.116,.209))*k,.014*k,iron,4)
        barrel('Lamp collar',p+Z*(i*.251-.026)*k,.235*k,.049*k,gold,n=9)
    nail(p+V((-.064,-.193,.064))*k,.078*k,white)
    if lit:
        light('Lantern pool',p-Y*.32*k,k*k*1.43)


def baseplates():
    # Each machine rests on its own cast shoe or bracket.
    frame('load_bearings')
    for key,(x,y,z,w,d,h,station) in mounts.items():
        if key.endswith(('echo-the-bat','penultimate-claw','northern-bore-shutter')): continue
        if z>.7:
            for t in sides:
                q=V((x+t*w*.342,y+d*.21,0))
                barrel('Bearer',q+Z*z*.5,.077,z,iron,n=8)
                line('Cross brace',q+Z*(z-.12),q-X*(t*w*.684)+Z*.228,.044,copper,5)
                barrel('Bolt plate',q+Z*.062,.146,.124,brass,n=7)
        r=min(.26,z)
        if z>.26 and z<.7:
            oval('Stone bed',(x,y,(z-r)*.5),w*.472,d*.453,z-r,iron)
        block('Mounting shoe',(x,y,z-r*.53),(w*.948,d*.989,r*.936),teal,.039)
        block('Cast lip',(x,y,z-r*.086),(w*1.012,d*1.034,r*.172),brass)
        for s in sides: nail((x+s*w*.402,y-d*.5,z-r*.51),r*.147)
        oval('Contact',(x,y,z+.001),w*.378,d*.396,.002,shadow)


def floor():
    frame('promenade')
    block('Mortar',(0,-4.7,-.17),(45,27,.27),iron)
    for j in range(-8,8):
        for i in range(-9,10):
            x=i*1.75+(j%2-.5)*.875
            y=j*.81
            block('Cut paving',(x,y,-.075),(1.733,.798,.148),pick(paving))
            if abs(x)<12 and -.02>=y>=-5.52:
                for k in range(2):
                    block('Slate seam',(x+ran(-.638,.638),y+ran(-.21,.21),.001),
                          (ran(.054,.192),.022,.004),pick(paving),0,(0,0,.102))
    for j in [-.047,-2.773]:
        block('Walk boundary',(0,j,.004),(33,.128,.008),iron)
        block('Brass strip',(0,j,.01),(33,.044,.008),gold)
    for i in range(-22,23):
        kite((i*.634,-.271,.014),.105,.115,amber if i%2==0 else copper,X,Y)


def rail(x,y,w,a,b,style):
    """Lay a tapered pair. End of the slope at (x+a,y+b), half width .12."""
    frame('track_'+style)
    n=int(b*1.26)
    def station(k,s=0,z=0):
        return V((x+a*k+s*(w*(1-k)+.12*k),y+b*k,z))
    for j in range(n):
        k=j/n
        if style=='back' or k<.5:
            block('Sleeper',station(k,0,.007),(2.44*(w*(1-k)+.12*k),.215,.013),wood if j%2 else walnut)
        for t in sides:
            v=station(k,t,.022)
            block('Rail bolt',v,(.243,.119,.042),copper,0)
    for t in sides:
        for i in range(3):
            line('Rail',station(0,t,.004)+X*(i-1)*.057,station(1,t,.004)+X*(i-1)*.057,
                 .036,[iron,glint,copper][i],5)


def flanges():
    frame('casing')
    for t in sides:
        for i in range(4):
            x=t*(10.26+i*1.87)
            barrel('Intake',(x,-.56,3.76),.344,7.52,iron,n=10)
            for z in (.17,1.21,2.96,4.77,6.45,7.36):
                barrel('Flange',(x,-.56,z),.389,.188,copper,n=10)
                barrel('Edge',(x,-.56,z+.035),.41,.045,gold,n=10)
            line('Return pipe',(x,-.938,.022),(x,-.938,7.74),.092,copper)
            p=V((x+t*.826,-.38,0))
            barrel('Pilaster',p+Z*3.79,.265,7.58,navy,n=8)
            for z in (1.4,4.46,6.36):
                v=p+Z*z
                line('Arm',v,v-X*(t*.73),.07,brass,5)
                lamp(v-X*(t*.497)-Z*.425,1.09,False)
        for j in range(3):
            x=t*(9.732+.679*j)
            p=V((x,-3.89,0))
            barrel('Buffer',p+Z*.55,.206,1.1,iron,n=8)
            barrel('Brass ring',p+Z*1.03,.245,.128,brass,n=8)
            lamp(p+Z*1.52,.956,j==0)


def stone_arc(p,r,t,m,lo=0,hi=pi,n=29):
    arc('Cast rib',p,r,t,m,lo,hi,X,U,n)


def cavern():
    frame('basalt')
    block('Mountain',(0,18.74,2.5),(43,.45,25),shadow)
    frame('distant_mines')
    for j in range(7):
        z=-.87+j*.389
        block('Mine haze',(0,18.35,z),(22,.19,.409),[rivets[4],rivets[3],rivets[2],rivets[2],rivets[1],rivets[1],rivets[0]][j])
    for x in (-9.6,-8.42,-7.34,-6.35,7.26,8.32,9.53):
        h=ran(-1,.32)
        block('Watchtower',(x,17.88,h-1.32),(.603,.68,2.648),iron)
        barrel('Spire',(x,17.88,h+.39),.537,.82,teal,n=6,end=.018)
        for i in range(3):
            block('Window',(x-.175+.175*i,17.527,h-.16),(.097,.023,.192),amber)
    for j in range(9):
        # Far ledges remain behind the front rail and sell the drop below it.
        z=-5.774+j*.504
        block('Cuttings',(0,18.15,z),(16,.155,.515),rivets[1+(j//2)])
        for t in sides:
            x=t*(.242+.47*ran(0,1.026))
            block('Lantern gallery',(x,17.924,z),(.138,.148,.172),amber if j%2 else copper)
    frame('strata')
    for colno in range(-13,14):
        x=colno*1.33
        for j in range(5):
            z=j*1.32
            if -4.8<x<4.41 or (j>=2 and 6.1<abs(x)<9.71): continue
            p=(x+ran(-.22,.22),ran(7.69,8.29),z+ran(-.37,.37))
            ball('Headwall',p,(ran(1.17,1.8),ran(.67,1.25),1.35),pick(rivets[1:5]),6,
                 (ran(-.5,.5),ran(-.49,.5),ran(0,.61))).data.polygons.foreach_set('use_smooth',[False]*18)
    # Copper waterlines curve back into flanged unions beside both shafts.
    for t in sides:
        for j in range(4):
            x=t*(4.92+j*.37)
            z=4.17+j*.213
            p=V((x,6.263,z))
            braid('Steam return',[p-Z*4,p-Z*.42,p-Z*.173+X*t*.073,p+X*t*.3,
                    p+X*t*4.45,p+X*t*4.72-Z*.14,p+X*t*4.86-Z*.38,p+X*t*4.86-Z*3],
                  .091 if j%2 else .132,copper if j<2 else slate)
            for i in range(4):
                barrel('Collar',p+X*t*(i+.64),.155,.073,brass,X,9)
        for x in (4.61,7.2,9.57):
            p=V((t*x,6.3,0))
            line('Stay',p,p+Z*6.5,.122,iron)
            for z in (.44,1.75,3.04,4.75): barrel('Coupler',p+Z*z,.163,.102,brass,n=10)
        for j in range(4):
            p=V((t*(7.27+1.74*j),5.74,4.91+(.43 if j%2 else 0)))
            line('Lamp chain',p,p+Z*3.76,.032,brass)
            lamp(p,1.11,j<2)
    # Calcite grows out of the margins beside the platform.
    for t in sides:
        for x,y,r in [(9.26,1.85,.87),(7.58,2.24,.51),(3.32,3.53,.53),(8.33,6.05,.71)]:
            for i in range(7):
                p=V((t*x+ran(-.37,.37),y+ran(-.24,.36),.01))
                q=p+V((ran(-.46,.39),ran(-.28,.27),ran(.49,1.69)))*r
                line('Calcite',p,q,.186*r,pick([slate,steel,jade]),5,.136*r)
                line('Facet',q,q+(q-p).normalized()*.29*r,.136*r,mint if i%3==0 else steel,5,.0)


def west_bore():
    # Successively farther ribs actually diminish, with a bend in the rail.
    frame('west_bore')
    far=V((-.31,10.17,1.31))
    near=V((-1.57,6.63,1.44))

    rings=[]
    for j,k in enumerate((1,.745,.541,.372,.246,.153,.089)):
        p=far.lerp(near,k)
        r=3.083*k
        rings.append((p,r))
        stone_arc(p,r,.267*k,iron)
        stone_arc(p+F*.206*k,r,.086*k,brass if j<4 else amber)
        stone_arc(p+F*.215*k,r*.945,.032*k,glint)
        stone_arc(p+F*.143*k,r*1.067,.044*k,copper)
        for t in sides:
            v=p+X*t*r
            line('Pier',v-U*2.11*k,v,.266*k,iron,9)
            line('Pier stripe',v-U*2.11*k+F*.225*k,v+F*.225*k,.062*k,brass)
            hook=v-X*t*.47*k+U*.705*k
            lamp(hook,.842*k,j<3)
            line('Lamp hook',v+U*.79*k,hook+U*.265*k,.031*k,brass)
        if j<4:
            for i in range(20):
                a=i*pi/19
                nail(p+(X*cos(a)+U*sin(a))*r+F*.31*k,.049*k,gold)
    for j,((p,r),(q,s)) in enumerate(zip(rings,rings[1:])):
        strips=17 if j<2 else 11
        for i in range(strips):
            vs=[x+(X*cos(idx*pi/strips)+U*sin(idx*pi/strips))*y for x,y,idx in
                ((p,r,i),(p,r,i+1),(q,s,i+1),(q,s,i))]
            mesh('Sooty lining',vs,[(0,1,2,3)],(walnut if i%2 else soot) if j<3 else (bronze if i%2 else wood))
    # The two narrow rails fall together at the same depth as the sleepers.
    # Keep the centre open for the painted mine in the distance.
    def track(k,side):
        return far.lerp(near,k)+X*side*1.367*k-U*k*1.362
    for j in range(1,11):
        k=(j/10)**1.35
        line('Tie',track(k,-1.24),track(k,1.24),.052*k,copper if j%3==0 else wood,5)
    for t in sides:
        line('Mine rail',track(.036,t),track(1,t),.021,gold,5,.069)
        line('Track edge',track(.036,t),track(1,t)-U*.063,.024,bronze,5,.062)
        for j in range(10):
            k=(j/10)**1.22
            nail(track(k,t)+F*.044,.047*k,amber)
    line('Guard rail',track(.49,1.29)+Z*.178,track(1.09,1.29)+Z*.293,.017,copper,5,.044)
    for j in range(3):
        k=1-j*.089
        line('Bracket',track(k,1.29)+Z*.223,track(k,1.29)-Z*.081,.027,brass)

    disc(far+F*.025,.341,fire)
    disc(far+F*.108,.186,white)
    light('Far end',far-Y*.6,2.72)
    # Squared voussoirs follow the outside of the mouth.
    for i in range(21):
        a=(i+.5)*pi/21
        v=X*cos(a)+U*sin(a)
        p=near+v*3.619-F*.026
        line('Hewn arch',p-v*.318,p+v*.31,.365,pick(rivets[3:]),6,.408)


def north_bore():
    p=V((2.98,6.86,2.7))
    frame('northern_stair')
    for j in range(7):
        q=V((2.982,3.825+.382*j,.191*j))
        block('Tread',q+Z*.094,(2.516,.384,.188),rivets[3+(j%2)],.033)
        block('Nosing',q+Z*.144-Y*.195,(2.583,.047,.055),brass)
        for t in sides:
            nail(q+X*t*.916-Y*.222+Z*.144,.027)
    for t in sides:
        line('Banister',(2.982+1.223*t,3.625,.519),(2.982+1.223*t,6.376,1.978),.067,gold)
    frame('northern_casing',p)
    disc(o-F*.47,1.737,iron)
    ring(o-F*.111,1.636,.117,copper,31)
    ring(o+F*.025,1.457,.102,gold,29)
    for i in range(22):
        a=tau*i/22
        nail((X*cos(a)+U*sin(a))*1.64,.053,glint)
    for t in sides:
        block('Counterweight', (1.573*t,0,-1.036),(.268,.384,2.656),navy,.048)
        line('Brass chain',(1.572*t,-.203,-2.126),(1.572*t,-.203,.543),.052,copper)
    fit('PROP-northern-bore-shutter',cue='open',value='true',effect='retire')
    z=Z*1.36
    disc(z,1.371,black,.11,32)
    for j in range(12):
        a=j*pi/6
        vs=[z+F*.076+(X*cos(a+ang)+U*sin(a+ang))*rad for rad,ang in
            [(.324,.65),(.324,1.143),(1.325,.502),(1.325,.253),(1.325,0)]]
        mesh('Radial shutter',vs,[(4,3,2,1,0)],slate if j%2 else rivets[2])
        line('Lap',vs[0],vs[4],.029,steel)
        nail(vs[3]+F*.016,.043)
    dial(z+F*.105,.533,iron,gold)
    plate(z+F*.234,.52,.36,brass)
    stone_arc(z+U*.18+F*.22,.172,.054,gold,n=12)
    disc(z+F*.27,.066,black,.062,8)
    frame('north_light',p,cue='open',value='true',effect='reveal')
    # A tall sliver of glass makes a separate passage into the opal realm.
    disc(o,1.136,navy,.095,30)
    for t in sides:
        for j in range(5):
            x=t*(.811-.154*j)
            h=(1.39**2-x*x)**.5
            plate(at(o,x,0,.13),.176,h*1.811,(slate,jade,mint,ice,aqua)[j],.082)
        for j in range(4):
            x=t*(.213+.156*j)
            h=.693-.135*j
            q=at(o,x,-.73,.21)
            plate(q,.137,h,navy,.062)
            kite(q+U*h/2+F*.056,.089,.289,ice)
    plate(o+F*.145,.45,2.63,aqua)
    for t in sides:
        line('Road',at(o,t*.588,-1.16,.224),at(o,0,-.186,.224),.059,white)
    frame('protocol_disc',p+U*.473+F*.39,cue='sample',value='true',effect='reveal')
    dial(o,.399,navy)
    stamp(F*.102,'41',.314)


def gregory():
    fit('MODEL-gregory-the-gre-mole')
    fur=col('Miner fur','443944')
    paw=col('Suede mitts','be715b')
    for t in sides:
        ball('Digging boot',(t*.497,-.153,.186),(.346,.531,.203),walnut,10)
        ball('Ear',(t*.867,.024,2.175),(.307,.218,.306),fur,10)
        ball('Ear lining',(t*.893,-.116,2.192),(.176,.189,.183),rose,8)
    ball('Coat',(0,0,1.132),(.951,.712,1.153),fur,15)
    ball('Waistcoat',(0,-.357,1.002),(.637,.496,.767),cherry,12)
    ball('Belt',(0,-.314,.773),(.782,.528,.174),walnut,12)
    plate((0,-.863,.853),.378,.286,gold)
    plate((0,-.927,.876),.249,.173,walnut,.046)
    ball('Ruff',(0,-.328,1.547),(.936,.539,.345),red,12)
    for t in sides:
        line('Sleeve',(t*.67,0,1.5),(t*1.103,-.321,1.17),.334,teal,9,.256)
        ball('Gauntlet',(t*.989,-.457,1.198),(.396,.318,.325),paw,10)
        for j in range(4):
            p=V((t*(.764+.158*j),-.654,1.175-.037*(j-2)**2))
            line('Mole claw',p,p+V((.057*t,-.152,-.276)),.082,cream,8,.021)
    # An oversized gold shovel with a D-shaped grip.
    a=V((1.228,-.598,.499))
    q=V((1.572,-.397,2.319))
    line('Haft',a,q,.094,brass)
    line('Inlay',a-Y*.088,q-Y*.088,.024,glint)
    line('Brass shaft',a+Z*.516,a,.093,brass)
    line('Ferrule',q,q-Z*.222,.084,gold)
    ring(a,.166,.045,gold,15)
    plate(a-U*.157,.314,.085,brass)
    q=q-X*.062
    toe=at(q,.142,.928,.158)
    points=[at(q,-.276,.048),at(q,.343,-.041),at(q,.412,.631),toe,at(q,-.234,.733)]
    mesh('Golden shovel',points+[at(q,.084,.441,.152)],[(i,(i+1)%5,5) for i in range(5)],gold)
    sweep('Folded lip',points,.038,glint,5,True)
    line('Spine',q+F*.061,toe+F*.053,.055,brass,5,.013)
    ball('Head',(-.084,-.026,2.125),(1.071,.805,.901),fur,18)
    for t in sides:
        v=V((t*.462-.087,-.689,2.327))
        ball('Muzzle',(t*.243-.073,-.706,1.964),(.469,.342,.345),paw,12)
        eye(v,.249,brass,.149)
        ring(v+F*.167,.348,.039,gold,23)
        for j in range(3):
            braid('Whisker',[(t*.493-.076,-.989,2.069+j*.055),
                  (t*.796-.074,-.944,2.065+j*.087),(t*1.113-.074,-.723,2.037+j*.111)],.012,amber)
    v=V((-.081,-1.068,2.095))
    for i in range(11):
        a=tau*i/11
        d=X*cos(a)+U*sin(a)
        line('Nasal ray',v+F*.045+d*.132,v+d*.358,.065,silk,6,.027)
    ball('Star nose',v,(.226,.144,.166),silk,12)
    for t in sides: nail(v+F*.139+t*X*.089,.035,cherry)
    braid('Smile',[(-.287,-1.024,1.863),(-.047,-1.033,1.798),(.178,-1.006,1.862)],.029,black)
    for t in sides:
        block('Tooth',(-.08+t*.075,-1.011,1.763),(.132,.095,.119),cream,.019)
    # Raised seam and front lamp on an old miner's cap.
    ball('Leather dome',(-.089,.037,2.758),(.889,.756,.562),cedar,16)
    oval('Band',(-.089,.011,2.834),.94,.798,.171,walnut)
    oval('Visor',(-.089,-.123,2.807),1.089,.893,.093,brass,21)
    for t in sides:
        braid('Cap rib',[(-.088+t*.46,-.632,2.934),(-.088+t*.361,-.435,3.131),
              (-.088+t*.231,-.176,3.286),(-.088+t*.178,.175,3.309)],.031,reed)
    p=V((-.077,-.815,3.087))
    dial(p,.303,black,gold)
    disc(p+F*.109,.212,fire)
    disc(p+F*.145,.153,white)
    light('Gregory lamp',p+F*.403,.486)


def ipsum():
    fit('MODEL-ipsum-the-ipsec-pangolin')
    # An incomplete spiral of riveted scales shows the inner case.
    fish=col('Blue steel','4074a4',.47)
    edge=col('Titanium','a8d9e2',.49,.129)
    p=V((.24,.06,1.164))
    ball('Curled back',p,(1.189,.826,1.199),navy,15)
    dial(p-Y*.738,.653,copper)
    plate(p-Y*.849+Z*.058,.898,.521,wood)
    plate(p-Y*.914+Z*.087,.817,.378,amber,.05)
    kite(p-Y*.945+Z*.105,.298,.163,teal)
    for i in range(16):
        a=pi*(.899-i*.109)
        v=X*cos(a)+U*sin(a)
        u=-X*sin(a)+U*cos(a)
        r=1.063 if i<11 else 1.063-.114*(i-11)
        scale=1 if i<11 else 1-.113*(i-11)
        q=p+v*r+F*(.423+.035*i)
        for j in range(2):
            c=q+v*.157*j-F*.141*j
            pts=[c+v*.322*scale,c-u*.463*scale,c-v*.237*scale,c+u*.193*scale,
                 c+F*.221*scale]
            mesh('Locking scale',pts,[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],steel if (i+j)%2 else fish)
            braid('Lip',pts[:3],.027*scale,edge)
        nail(q+F*.225*scale,.043*scale,glint)
    for t in sides:
        ball('Foot',(t*.56,-.206,.126),(.233,.284,.123),bronze,8)
        for j in range(3):
            line('Claw',(t*.56+.114*(j-1),-.409,.124),(t*.56+.114*(j-1),-.617,.047),.049,bone,6,.012)
    ball('Cheek',(-.852,-.079,1.254),(.644,.59,.673),steel,14)
    line('Muzzle',(-.872,-.264,1.229),(-1.591,-.509,.907),.432,rose,11,.123)
    ball('Nose',(-1.577,-.543,.904),(.137,.148,.11),black,9)
    eye((-.941,-.57,1.364),.19,teal,-.137)
    ball('Ear',(-.49,-.248,1.707),(.206,.192,.215),steel,8)
    nail((-.498,-.412,1.753),.123,rose)
    for i in range(3):
        z=1.745+i*.144
        line('Fringe',(-1.21+i*.224,-.047,z),(-.671+i*.232,-.28,z+.133),.174,fish,8,.091)
    braid('Grin',[(-1.419,-.656,.902),(-1.221,-.646,.934),(-1.061,-.651,1.048)],.018,walnut)


def echo():
    fit('MODEL-echo-the-bat')
    # The returning ICMP scout keeps the Hall's sand coat, folded ears and fork.
    p=V((0,0,.661))
    for t in sides:
        pts=[at(p,t*x,z) for x,z in [(.213,.084),(.684,.553),(1.359,.375),
                   (1.032,.06),(.938,-.289),(.629,-.161),(.477,-.393),(.235,-.123)]]
        mesh('Scallop',pts,[(0,1,3),(1,2,3),(0,3,5),(3,4,5),(0,5,6),(0,6,7)],walnut)
        braid('Leading edge',pts[:3],.034,gold)
        for j in (0,4,6): line('Bat finger',pts[1],pts[j],.027,amber)
        line('Swept ear',p+X*t*.236+U*.26,p+X*t*.488+U*.472,.112,bone,8,.036)
        line('Fork',at(p,t*.095,-.293),at(p,t*.095,-.519),.028,steel)
    line('Yoke',at(p,-.095,-.519),at(p,.095,-.519),.031,steel)
    line('Handle',at(p,0,-.519),at(p,0,-.669),.048,steel)
    ball('Sand coat',p,(.417,.318,.347),bone,12)
    for t in sides: eye(at(p,t*.167,.046,.279),.113,bronze)
    nail(at(p,0,-.097,.348),.076,wood)


def lizzie():
    fit('PROP-locator-sign-gecko')
    # Cool brass fasteners contrast with the one violet toe gripping the sign.
    q=V((0,-.03,.858))
    pts=[at(q,x,y) for x,y in [(-1.211,.398),(.604,.398),(.604,.741),
                               (1.31,0),(.604,-.751),(.604,-.392),(-1.211,-.392)]]
    mesh('Pointing slab',pts+[q],[(i,(i+1)%7,7) for i in range(7)],amber)
    sweep('Cast edging',pts,.061,bronze,6,True)
    for j in range(3):
        x=-.689+j*.553
        braid('Chevrons',[at(q,x-.133,.228,.034),at(q,x+.111,0,.034),at(q,x-.133,-.227,.034)],.052,wood)
    for t in sides:
        line('Hanger',(t*.812,0,.787),(t*.812,0,2.728),.039,copper)
    line('Bar',(-1.185,0,2.734),(1.216,0,2.734),.057,gold)
    pts=[(-.177,-.108,2.038),(-.824,-.133,2.192),(-1.067,-.156,1.884),
         (-.967,-.175,1.581),(-.677,-.187,1.558),(-.627,-.204,1.756),(-.767,-.23,1.82)]
    sweep('Curl',pts,[.159,.135,.113,.101,.081,.064,.027],violet,8)
    ball('Amethyst',(-.062,-.136,2.077),(.7,.318,.307),violet,11)
    for x in (-.367,.103):
        braid('Grip',[(x,-.138,2.171),(x-.166,-.071,2.449),(x,-.109,2.719)],.081,lilac)
        for t in (-1,0,1): nail((x+t*.106,-.125,2.689),.076,lilac)
    sweep('One purple toe',[(-.162,-.431,2.144),(-.341,-.43,1.873),(-.293,-.347,1.261)],.082,lilac)
    nail((-.293,-.331,1.23),.135,violet)
    ball('Head',(.575,-.163,1.791),(.518,.38,.388),violet,13)
    ball('Smile',(.694,-.267,1.681),(.391,.29,.188),lilac,12)
    for t in sides: eye((.712+.212*t,-.451,1.936),.162,green,.13)
    braid('Smile',[(.513,-.588,1.757),(.755,-.615,1.668),(.978,-.496,1.824)],.022,black)


def tunnel_tools():
    fit('PROP-hub-registration-wheel')
    p=V((0,0,1.429))
    ring(p,1.166,.139,copper,28)
    ring(p+F*.123,1.164,.048,glint,26)
    for j in range(16):
        a=tau*j/16
        v=X*cos(a)+U*sin(a)
        line('Tooth',p+v*1.233,p+v*1.377,.092,brass,6)
        if j%2==0:
            line('Spoke',p+v*.243,p+v*1.078,.071,copper)
            nail(p+v*1.157+F*.164,.057,cream)
    for i in sides:
        line('Receiver',p,p+X*i*.853,.083,amber)
        dial(p+X*i*.816+F*.106,.223,cherry if i<0 else green)
        disc(p+X*i*.816+F*.215,.102,white)
    dial(p+F*.093,.454,navy)
    stamp(p+F*.198,'N',.392)

    fit('PROP-glass-listening-pipe')
    tube=[(-1.248,0,.067),(-1.25,0,.958),(-.971,0,1.308),(.97,0,1.309),
          (1.194,0,1.124),(1.267,0,.408)]
    sweep('Listening horn',tube,.142,jade,9)
    sweep('Reflection',[V(pt)-Y*.145 for pt in tube],.034,mint,5)
    line('Bell',tube[-1],(1.26,-.295,.27),.113,brass,10,.26)
    block('Bench',(0,.064,.114),(2.172,.509,.197),wood,.036)
    for i in (-1,0,1):
        q=V((.636*i,-.057,.768))
        ball('Porter',q-Z*.309,(.267,.269,.313),[teal,cherry,navy][i+1],8)
        ball('Face',q,(.28,.244,.267),[cedar,rose,reed][i+1],9)
        for t in sides:
            nail(q-Y*.22+X*t*.104+Z*.034,.054,black)
        nail(q-Y*.218-Z*.071,.057,walnut)
        barrel('Porter cap',q+Z*.235,.264,.155,navy,n=8)
        barrel('Porter band',q+Z*.195,.277,.052,gold,n=8)
    frame('overheard',(-5.35,4.068,2.922),cue='song',value='true',effect='reveal')
    for x,z in ((-.778,.064),(-.169,.352),(.637,.167)):
        q=at(o,x,z,.09)
        disc(q,.124,glint)
        line('Note',q+X*.082,q+X*.082+U*.431,.034,glint)
        line('Flag',q+X*.082+U*.431,q+X*.264+U*.344,.052,amber)

    fit('PROP-oversize-piston')
    for i in sides:
        barrel('Plunger slide',(i*.748,0,.981),.116,1.769,steel,n=10)
    block('Stop',(0,0,1.865),(2.318,.905,.232),copper,.061)
    barrel('Steam ram',(0,0,1.632),.351,.377,brass,n=12)
    block('Foot',(0,0,1.37),(1.412,.917,.185),gold,.044)
    block('Footing',(0,0,.282),(2.37,1.193,.528),iron,.088)
    p=V((0,-.512,.715))
    dial(p,.623,cream,brass)
    for j in range(11):
        a=j*pi/10
        v=X*cos(a)+U*sin(a)
        line('Scale',p+F*.103+v*.37,p+F*.103+v*.509,.026,ruby if j<3 else navy,5)
    line('Needle',p+F*.142,p+F*.142+X*.378+U*.256,.052,red,5,.016)
    disc(p+F*.153,.102,navy)
    for t in sides: floret((t*.863,-.608,.359),.179,red)

    fit('PROP-error-telegram-drum')
    for i in sides:
        block('Leg',(i*.794,0,.406),(.216,.812,.805),iron,.043)
        barrel('Wheel',(i*.786,0,.764),.593,.165,brass,X,12)
    barrel('Telegram barrel',(0,0,.746),.487,1.516,copper,X,16)
    plate((0,-.478,.705),1.08,.82,bone)
    for i in range(4):
        plate((-.091,-.542+.075*i,.513+.135*i),.643+.1*(i%2),.046,wood,.043,0)
    plate((0,-.605,.422),1.31,.137,teal)
    detail('error-telegram-drum',(-8.1,.733,.981),1.928,1.638)

    fit('PROP-protocol-type-punch')
    block('Bed',(0,0,.181),(1.568,1.041,.332),cherry,.065)
    for i in sides: barrel('Post',(i*.653,0,.674),.084,1.022,gold,n=9)
    barrel('Grip',(0,0,1.101),.114,1.434,teal,X,9)
    block('Die',(0,-.12,.789),(1.078,.646,.52),copper,.037)
    p=V((0,-.452,.805))
    plate(p,1.136,.484,amber)
    stamp(p+F*.051,'0800',.303,wood)
    detail('protocol-type-punch',(-3.18,.579,1.012),1.485,1.274)

    fit('PROP-scale-armour-fitting')
    p=V((0,0,.686))
    barrel('Lining',p,.621,1.147,copper,-Y,12)
    for j in range(3):
        barrel('Scales',p+Y*(j-1)*.393,.714,.417,slate if j==1 else steel,Y,10,.598)
    q=p-Y*.575
    barrel('Bore',q,.472,.312,shadow,Y,12)
    barrel('Precious cargo',q-Y*.123,.292,.112,gold,Y,9)
    for j in range(10):
        ang=j*tau/10
        nail(q-Y*.044+.556*(X*cos(ang)+Z*sin(ang)),.043)
    fit('PROP-padding-concertina')
    for j in range(10):
        barrel('Fold',(-.726+.163*j,0,.548),.432,.172,teal if j%2==0 else copper,X,7,.315)
    for i in sides:
        block('Handle',(i*.87,0,.532),(.173,.92,1.022),cherry,.043)
        for z in (.242,.822): nail((i*.87,-.467,z),.055)
    fit('PROP-negotiation-signal-box')
    block('Block signal',(0,0,.578),(1.81,1.07,1.146),teal,.089)
    block('Shelf',(0,0,1.113),(1.811,1.146,.117),brass,.031)
    for i in (-1,0,1):
        p=V((i*.56,0,1.689))
        line('Lever',p-Z*.523,p,.046,steel)
        nail(p,.134,(ruby,gold,green)[i+1])
        dial((i*.547,-.542,.726),.218,(cherry,black,jade)[i+1])
        plate((i*.547,-.555,.325),.338,.092,amber)


def singing_post():
    fit('PROP-boring-carriage')
    block('Chassis',(0,0,.318),(2.456,.889,.25),wood,.041)
    for i in sides:
        for t in sides:
            dial((i*.774,t*.429,.264),.261,iron)
    barrel('Glass tube',(0,0,.742),.285,1.933,jade,X,12)
    for j in range(8): barrel('Screw',(-.933+.23*j,0,.738),.314,.071,amber,X,9)
    line('Boring nose',(.926,0,.738),(1.296,0,.739),.311,brass,10,.027)
    fit('PROP-tunnel-clearance-gauge')
    p=V((0,0,1.14))
    arc('Horseshoe',p,1.254,.166,iron,0,pi,X,Z,23)
    arc('Relief',p-Y*.129,1.254,.068,copper,0,pi,X,Z,23)
    for j in range(19):
        d=X*cos(j*pi/18)+Z*sin(j*pi/18)
        line('Ticks',p-Y*.193+d*1.147,p-Y*.193+d*1.341,.029,glint if j%3==0 else steel,5)
    for i in sides:
        block('Foot',(i*1.257,0,.581),(.308,.467,1.156),iron,.039)
        block('Shim',(i*1.191,-.256,.698),(.4,.28,.952),brass,.046)
    block('Rail',(0,-.41,.347),(2.783,.406,.228),gold,.032)
    for x,w,m,text in [(-.436,.893,teal,'20'),(.407,.581,cherry,'4')]:
        q=V((x,-.264,1.774))
        plate(q,w,.62,m,.203,.034)
        stamp(q+F*.128,text,.381)
    # Letter sits in the cross-section directly under the two fixed shims.
    # The sleeve is shown only after carriage. No sleeve on a DF drop.
    p=V((-.762,.463,1.609))
    frame('singing_letter',p,cue='song',value='true',effect='across',by=2.303)
    plate(o,1.446,.946,wood,.098,.039)
    plate(F*.059,1.378,.869,cream,.055,.018)
    for t in sides:
        braid('Envelope seam',[at(o,t*.667,.389,.094),at(o,t*.412,.168,.094),
                at(o,t*.659,-.379,.094)],.031,bronze)
    stamp(F*.105,'NQ',.45,navy)
    p=p+X*2.303
    frame('outer_packet',p,cue='song',value='true',effect='reveal')
    plate(-F*.189,2.035,1.233,jade,.143,.054)
    for i in sides:
        plate(at(o,i*.893,0,-.084),.157,.957,gold)
    frame('oversize',(-.762,.463,1.609),cue='dropped',value='true',effect='reveal')
    for t in sides: line('Stop',at(o,t*.58,.417,.181),at(o,-t*.58,-.417,.181),.077,ruby,6)


def tunnel():
    marks((-.164,-1.557),{
        'gregory':(-2.264,-1.61,478,511,-.439,2.19,1.817,6.201,4.128),
        'portal':(2.191,-1.397,711,511,2.98,6.76,2.96,2.846,1.846),
        'piston':(-5.253,-1.378,281,511,-5.38,1.721,1.319,2.371,2.071),
        'ipsum':(4.441,-1.507,934,511,5.084,2.689,1.938,3.606,3.961),
        'wheel':(-8.247,-1.249,83,511,-8.23,4.416,2.551,2.712,2.76),
        'lizzie':(7.911,-1.452,1113,511,8.334,3.564,2.491,2.539,2.688),
    },mounts)
    floor()
    rail(-3.722,-7,3.826,3.291,14,'west')
    cavern()
    west_bore()
    north_bore()
    baseplates()
    flanges()
    gregory()
    ipsum()
    echo()
    lizzie()
    tunnel_tools()
    singing_post()


def finish():
    assert used==set(mounts),used ^ set(mounts)
    save(samples=12,world=(.23,.31,.47))


if name=='W17':
    tunnel()
    finish()


def skyline():
    # Rose and amber evening sky, glazed towers and the far viaduct behind
    # the iron stretchers. Leave clear depth for the distance painting.
    frame('last_light')
    block('Backdrop',(0,20.471,-1),(45,.161,27),plum)
    tones=['f59d64','ffce8d','ffc083','ec8d73','c85e6a','91647f','645381','383e62']
    for i,hexcode in enumerate(tones):
        block('Sunset',(0,20.26,-6.09+i*1.134),(45,.11,1.152),col('Evening '+str(i),hexcode,0,.59))
    disc((1.824,19.791,-2.624),1.178,glint,.061,35)
    for j in range(16):
        p=V((ran(-11,11),19.286,ran(-2.811,1.32)))
        ball('Passing cloud',p,(ran(.54,2.21),.191,ran(.062,.164)),rose,7)
    frame('town')
    twilight=[col('Distant roof '+str(i),m,0,.25) for i,m in enumerate(['683c63','543656','855676','53506d'])]
    for j in range(-13,14):
        x=j*.817
        h=ran(-2.47,-1.36)
        m=pick(twilight)
        p=V((x,16.934+ran(-.54,.64),h))
        block('Maison',p-Z*1.77,(.786,.719,3.546),m)
        barrel('Turret',p+Z*.352,.593,.744,plum,n=4,end=.077)
        if j%3==0:
            line('Weather vane',p+Z*.66,p+Z*1.493,.026,bronze)
            nail(p+Z*1.467,.069,gold)
        for i in range(2):
            for t in sides:
                block('Light',p+V((t*.158,-.379,-.187-.289*i)),(.136,.025,.192),amber if j%2 else rose)
    for j in range(-7,8):
        p=V((j*1.94,13.85,0))
        block('Viaduct',p,(2.01,.69,.198),iron)
        stone_arc(p-Z*.771,.959,.115,navy,n=14)
        block('Arch foot',p-Z*1.704-X*.949,(.249,.661,1.895),iron)
        for x in (-.776,-.297,.297,.776):
            line('Rail',p+X*x,p+X*x+Z*.353,.021,navy,5)
    for z in (.312,.407):
        line('Parapet',(-17,13.85,z),(17,13.85,z),.038,navy)


def canopy():
    frame('train_shed')
    for i in [-2,-1,0,1,2]:
        p=V((i*7.342,7.602,2.022))
        stone_arc(p,3.661,.171,teal,n=28)
        stone_arc(p-F*.139,3.432,.065,iron,n=28)
        stone_arc(p+F*.148,3.688,.042,brass,n=28)
        for j in range(13):
            a=pi*j/12
            v=X*cos(a)+U*sin(a)
            line('Gothic spoke',p+v*3.42,p+v*3.695,.056,copper,6)
            nail(p+v*3.67+F*.156,.055)
        for j in range(7):
            x=(j-3)*.921
            line('Roof stave',p+X*x+U*.617,p+X*x+U*3.424,.034,teal)
            block('Gusset',p+X*x+U*.684,(.233,.14,.134),brass)
        for t in sides:
            q=p+X*t*3.671
            line('Column',q-Z*2.021,q+Z*4.31,.12,iron,9)
            for z in (-1.6,.14,.543,1.775):
                barrel('Collar',q+Z*z,.194,.126,brass,n=9)
            line('Iron web',q-Z*.161,q+U*1.851-X*t*1.831,.048,iron)
        q=p+U*.685
        line('Iron strut',q-X*3.691,q+X*3.691,.081,teal)
        line('Brass fillet',q-X*3.694+F*.081,q+X*3.694+F*.081,.024,brass)
    for i in (-9.71,-7.392,-1.558,2.362,6.438,9.668):
        p=V((i,6.417,3.362+.328*sin(i*1.61)))
        line('Gas pipe',p,p+Z*4.48,.046,copper,5)
        lamp(p,1.11)
    frame('departure_platform')
    for j in range(-9,10):
        x=j*1.413
        block('Stone pier',(x,7.309,.531),(1.133,1.011,1.076),iron,.053)
        block('Coping',(x,7.273,1.068),(1.392,1.181,.181),slate)
        block('Rim',(x,6.685,1.1),(1.391,.041,.056),brass)
        for t in sides: nail((x+t*.456,6.768,.832),.043,brass)
        if j>=1:
            p=V((x,7.146,1.705))
            line('Railing',p-Z*.561,p+Z*.103,.047,teal)
            nail(p+Z*.116,.084,gold)
            for z in (0,-.246): line('Bar',p+Z*z,p+X*1.413+Z*z,.034,brass)
    for t in sides:
        line('Bunting',(-13.76,7.736,4.409+t*.112),(13.76,7.736,4.409+t*.112),.049,brass,5)
    for j in range(-16,17):
        p=V((.841*j,7.615,4.219))
        mesh('Pennant',[p-X*.362,p+X*.362,p-Z*.681],[(0,2,1)],cherry if j%2 else teal)
        kite(p-Y*.011-Z*.211,.106,.146,amber)

    frame('station_clock',(4.291,6.029,3.532))
    line('Pendant',U*1.2-F*.319,U*3.513-F*.319,.114,iron)
    for j in range(2):
        line('Hinge',at(o,.441,.911+j*.204,-.29),at(o,1.771,1.94+j*.204,-.29),.065,brass)
    dial(o,1.343,iron,brass,n=32)
    ring(F*.104,1.176,.041,gold,34)
    disc(F*.132,1.077,cream,.078,32)
    for j in range(48):
        a=tau*j/48
        d=X*cos(a)+U*sin(a)
        line('Engraving',d*(.823 if j%4==0 else .932)+F*.186,d*1.028+F*.186,
             .038 if j%4==0 else .013,navy,4)
    for i in range(12):
        v=X*cos(tau*i/12)+U*sin(tau*i/12)
        nail(v*1.271+F*.084,.049,glint)
    for x,y in ((.643,.554),(-.461,.351)):
        line('Hand',F*.224,at(o,x,y,.224),.071,teal,6,.027)
    disc(F*.286,.124,ruby)


def locomotive():
    # A short, broad nose comes out of the left throat. The tender and
    # windows diminish to the right. Each rail ladder has its own profile.
    frame('crimson_locomotive')
    p=V((-4.621,5.867,2.477))
    end=V((-2.581,9.166,2.281))
    for j in range(4):
        q=end+V((j*.826,.573*j,-.266*j))
        block('Tender',q,(1.251,1.212,1.971),cherry,.137)
        block('Roof',q+Z*.927,(1.392,1.264,.226),teal,.092)
        block('Lit carriage',q-Y*.611+Z*.392,(.828,.061,.631),amber)
        for i in sides:
            block('Mullion',q+X*i*.149-Y*.671+Z*.39,(.045,.031,.649),brass)
    v=end-p
    line('Boiler',p,end,1.273,cherry,23,.958)
    for j in range(4):
        q=p+v*(j*.236)
        barrel('Cladding',q,1.331-.075*j,.095,brass,v,22)
    block('Footplate',p-Z*1.331,(2.941,2.349,.317),iron,.056)
    block('Buffer beam',p-Z*1.231-Y*1.173,(3.024,.271,.346),red,.046)
    for t in sides:
        q=p-Z*1.234-Y*1.363+X*t*1.118
        dial(q,.238,black,brass)
        line('Rail upright',p+X*t*1.374-Y*.88-Z*1.12,p+X*t*1.374-Y*.88-Z*.661,.052,copper)
        lamp(p+X*t*1.374-Y*.88-Z*.452,.51,False)
    for i in range(6):
        q=p+X*(i-2.5)*.297-Z*1.326-Y*1.401
        line('Cowcatcher',q,q-Y*.358-Z*.492,.041,brass,6)
    q=p+.13*v
    revolve('Smokestack',q,[(.963,.25),(1.468,.197),(1.657,.362),(1.798,.516),
            (1.94,.43),(1.942,.318),(1.799,.347),(1.525,.115)],iron,14)
    for z,r in ((1.364,.244),(1.674,.399),(1.941,.512)):
        barrel('Chimney collar',q+Z*z,r,.082,brass,n=13)
    for i in range(7):
        ball('Steam',q+V((-i*.249,.064*i,2.163+.133*i)),(.243+.077*i,.358,.213+.066*i),bone,8)
    q=p+v*.528
    barrel('Steam dome',q+Z*1.086,.338,.63,copper,n=13)
    ball('Bonnet',q+Z*1.349,(.335,.335,.24),gold,11)
    # Keep the green enamel under the smokebox door.
    p=p+F*.812-X*.136
    dial(p,1.179,teal,gold,n=31)
    ring(p+F*.118,.993,.054,copper,26)
    disc(p+F*.189,.836,iron,.13,28)
    for j in range(16):
        d=X*cos(tau*j/16)+U*sin(tau*j/16)
        nail(p+d*.952+F*.171,.071,amber)
    dial(p+F*.302,.503,fire,brass,n=22)
    disc(p+F*.432,.333,white,.114,20)
    light('Express headlamp',p+F*.816,1.67)
    q=at(p,0,.774,.181)
    plate(q,.786,.39,cherry)
    stamp(q+F*.071,'18',.252)
    for j in range(3):
        q=V((-3.45+.835*j,6.321+.351*j,.716))
        dial(q,.577,soot,copper)
        for i in range(6):
            line('Spokes',q+F*.116,q+F*.116+.428*(X*cos(i*pi/3)+U*sin(i*pi/3)),.041,gold)
        nail(q+F*.15,.137,red)


def gate():
    # The arm beside Evan is *only* a gate. Vex's VNI flag is over the cradle.
    p=V((8.984,5.659,2.842))
    frame('signal_post',p)
    barrel('Post',(0,0,-1.328),.103,2.984,iron,n=9)
    for j in range(4):
        barrel('Band',(0,0,-.521*j),.127,.146,brass,n=8)
    oval('Foot',(0,0,-2.561),.309,.269,.496,iron)
    dial(o,.493,teal)
    plate(at(o,-.621,-.481,.143),1.624,.573,teal)
    stamp(at(o,-.621,-.472,.209),'W24',.337)
    frame('gate_arm',p+F*.255,cue='road',value='true',effect='turn',by=-.693)
    plate(-X*.767,1.815,.283,red,.106)
    for x in (-1.389,-1.117): plate(at(o,x,0,.061),.136,.278,bone,.039,0)
    dial(o,.321,black)
    frame('road_closed',p+F*.492,cue='road',value='true',effect='retire')
    disc(o,.204,ruby)
    frame('road_open',p+F*.492,cue='road',value='true',effect='reveal')
    disc(o,.204,green)
    kite(F*.066,.121,.161,white)


def veronica():
    fit('MODEL-veronica-the-vrf-rabbit')
    # A travelling bureau coat, a tiny cap, and two separately curved lop ears.
    for i in sides:
        ball('Shoe',(i*.328,-.112,.144),(.274,.396,.143),cherry,9)
        ball('Tailcoat',(i*.547,.102,.641),(.233,.539,.593),teal,10,(0,-i*.339,0))
    ball('Coat',(0,0,.926),(.735,.521,.804),jade,14)
    ball('Tucker',(0,-.286,1.064),(.446,.417,.569),cream,12)
    for z in [.809,1.01,1.201]:
        nail((0,-.687,z),.057,gold)
    for i in sides:
        ball('Arm',(i*.671,-.15,1.119),(.211,.239,.512),jade,10,(0,-i*.62,0))
        ball('Cuff',(i*.832,-.27,.844),(.195,.21,.125),reed,8)
        ball('Paw',(i*.861,-.332,.736),(.185,.206,.181),bone,9)
        ball('Bow',(i*.154,-.635,1.421),(.198,.096,.137),red,9,(0,-i*.265,0))
    nail((0,-.676,1.414),.107,gold)
    ball('Fur',(0,-.016,2.063),(.785,.647,.668),cream,17)
    for i in sides:
        pts=[(.41*i,.123,2.437),(.756*i,.113,2.623),(1.095*i,.056,2.536),
             (1.242*i,-.04,2.184),(1.213*i,-.068,1.727),(1.059*i,-.126,1.437)]
        sweep('Lop ear',pts,[.136,.201,.228,.237,.209,.071],bone,9)
        sweep('Inner ear',[V(p)-Y*.161 for p in pts[1:]],[.088,.13,.155,.13,.039],rose,7)
        eye((i*.305,-.544,2.191),.177,bronze)
        arc('Spectacle',(i*.296,-.71,2.26),.224,.029,brass,u=X,v=U,n=19)
        ball('Muzzle',(i*.145,-.59,1.919),(.257,.191,.185),bone,11)
        for j in [-1,0,1]:
            braid('Whisker',[(i*.24,-.752,1.935+j*.031),(i*.503,-.72,1.93+j*.069),
                  (i*.814,-.605,1.919+j*.123)],.012,brass)
    ball('Nose',(0,-.776,2.054),(.123,.091,.089),silk,9)
    line('Bridge',(-.083,-.72,2.268),(.083,-.72,2.268),.029,gold)
    for i in sides: block('Tooth',(i*.055,-.693,1.776),(.091,.121,.119),cream,.011)
    oval('Hat brim',(0,.037,2.733),.582,.458,.098,gold)
    oval('Cap',(0,.046,2.846),.433,.376,.189,cherry,14)
    floret((0,-.375,2.782),.133,plum)


def montgomery():
    fit('MODEL-montgomery-the-mpls-platypus')
    chocolate=col('Chocolate coat','733d34')
    silkblue=col('Conductor twill','275377',.12)
    # Broad fan of punched luggage tickets.
    for j in range(5):
        v=V((1.56-.117*j,.175,.726+.258*j))
        line('Tail fan',(.341,.132,.74),v,.259,wood,7,.177)
        line('Ticket edging',v-X*.281-Y*.133,v-Y*.141,.125,amber if j%2 else copper,6,.116)
        nail(v-Y*.25-X*.073,.051,walnut)
    for t in sides:
        ball('Webbed shoe',(t*.413,-.182,.21),(.391,.526,.19),cedar,10)
        for i in range(3):
            ball('Toe',(t*.419+.181*(i-1),-.542,.146),(.121,.227,.093),reed,7)
    ball('Tails',(-.091,.027,1.001),(.977,.664,.993),silkblue,15)
    ball('Shirt',(-.163,-.479,1.071),(.54,.359,.797),bone,12)
    for t in sides:
        p=V((-.131+t*.582,-.697,1.244))
        line('Lapel',p+X*t*.161+Z*.442,p-X*t*.441-Z*.614,.198,navy,7,.063)
        for j in range(3):
            nail(p+X*(.068*j*t)-Z*(.514-.222*j),.064,gold)
        ball('Bow tie',(-.151+t*.191,-.862,1.489),(.263,.119,.19),cherry,9,(.13,-t*.172,0))
        line('Sleeve',(-.141+t*.744,-.096,1.393),(-.141+t*1.113,-.365,1.594+.243*t),
             .302,silkblue,10,.238)
        ball('Cuff',(-.14+t*1.128,-.359,1.575+.222*t),(.273,.267,.159),gold,9)
        ball('Glove',(-.14+t*1.159,-.414,1.728+.216*t),(.282,.246,.23),cream,10)
    # Blank stencil sits on the bill side. No label 3 transmitted.
    v=V((-1.336,-.633,1.877))
    plate(v,.629,.728,gold,.086,.026)
    stamp(v+F*.059,'3',.462,walnut)
    line('Punch',(.944,-.446,1.887),(1.368,-.321,2.521),.054,black)
    ring((1.423,-.323,2.582),.149,.04,gold,14)
    ball('Head',(-.175,-.052,2.134),(.954,.834,.869),chocolate,17)
    for t in sides:
        eye((t*.436-.221,-.698,2.404),.23,teal,-.08)
        braid('Eyebrow',[(t*.261-.236,-.731,2.671),(t*.447-.236,-.687,2.762),
              (t*.624-.236,-.531,2.663)],.059,walnut)
    ball('Lower bill',(-.32,-.81,1.929),(.762,.561,.199),cedar,14)
    ball('Smile',(-.343,-.897,2.002),(.786,.536,.174),walnut,14)
    ball('Bill',(-.338,-.898,2.117),(.841,.547,.197),reed,16)
    for t in sides: nail((-.423+.257*t,-1.241,2.228),.045,bronze)
    # Gold banded conductor's cap and clipped visor.
    oval('Band',(-.147,-.011,2.927),.976,.785,.19,iron,21)
    oval('Peak',(-.204,-.313,2.876),1.025,.851,.074,navy,21)
    oval('Piping',(-.147,-.011,2.984),1.012,.826,.086,amber,21)
    revolve('Cap',(-.147,-.035,2.981),[(0,.882),(.221,1.13),(.361,.966),(.409,.278),(.409,0)],silkblue,18)
    floret((-.143,-1.017,3.251),.216,red)


def sid():
    fit('PROP-sids-block-ladder')
    for i in sides:
        barrel('Ladder rail',(.683*i,0,1.139),.084,2.267,brass,n=8)
    for j in range(6):
        line('Rung',(-.8,0,.156+j*.391),(.8,0,.156+j*.391),.059,amber)
    # Sid's lacquered green segments spiral round the rung.
    for j in range(6):
        v=V((-.811+j*.262,-.251,.618+.158*sin(1.258*j)+j*j*.028))
        ball('Segment',v,(.311,.308,.309),jade if j%2 else green,10)
        nail(v-Y*.257+Z*.134,.053,mint)
        nail(v-Y*.193-Z*.233,.092,brass)
    v=V((.467,-.297,1.389))
    ball('Sid',v,(.491,.397,.452),green,12)
    for t in sides:
        eye(v+X*t*.192+F*.318+U*.073,.135,teal)
        q=v+X*t*.282+Z*.692
        line('Feelers',v,q,.027,navy)
        nail(q,.071,gold)
    braid('Smile',[at(v,-.144,-.111,.401),at(v,0,-.211,.419),at(v,.162,-.112,.401)],.026,black)
    fit('PROP-reservation-whistle-rack')
    block('Bench',(0,0,.235),(1.051,.692,.458),teal,.077)
    for t in sides:
        h=.734+t*.187
        barrel('Whistle',(.221*t,0,.43+h/2),.141,h,brass,n=9)
        barrel('Lip',(.221*t,0,.433+h),.168,.127,amber,n=8)
        block('Windway',(.221*t,-.145,.21+h),(.129,.046,.15),iron)


def vex():
    fit('PROP-platform-loading-gauge')
    for i,r in enumerate((.916,1.148)):
        p=V((0,0,1.173))
        arc('Loading arch',p,r,.087,[teal,brass][i],0,pi,X,Z,21)
        for t in sides:
            line('Post',p+X*t*r,p+X*t*r-Z*1.163,.082,[teal,brass][i])
    for j in range(12):
        a=j*pi/11
        v=X*cos(a)+Z*sin(a)
        line('Scale',p+v*.876-Y*.076,p+v*1.189-Y*.076,.029,glint)
    fit('PROP-nested-baggage-cradle')
    block('Cradle',(0,.066,.469),(2.318,1.081,.878),steel,.099)
    block('Inner frame',(0,-.494,.498),(2.133,.092,.684),navy,.043)
    plate((0,-.574,.496),1.573,.393,bone)
    for j in range(5):
        plate((-.593+j*.297,-.623,.527),.199,.218,(red,blue,copper,teal,green)[j],.041,0)
    for t in sides:
        line('Ear',(t*.533,.036,1.363),(t*.811,.099,1.941),.25,copper,7,.023)
        line('Ear inset',(t*.529,-.128,1.362),(t*.764,-.049,1.839),.139,walnut,6,.017)
        dial((t*.94,-.533,.343),.123,iron)
    ball('Fox head',(0,-.078,1.234),(.862,.519,.489),cedar,13)
    for t in sides:
        line('Cheek',(t*.553,-.371,1.21),(t*.161,-.594,.836),.243,cream,7,.115)
        eye((t*.343,-.494,1.364),.16,bronze)
    line('Bridge of nose',(0,-.552,1.283),(0,-.676,.814),.239,copper,7,.132)
    nail((0,-.693,.818),.136,black)
    fit('PROP-validity-semaphore')
    block('Hatch',(0,0,.409),(1.519,.683,.809),teal,.067)
    for i in range(3):
        for j in range(8):
            block('Shutter',((j-3.5)*.167,-.361,.224+i*.182),(.121,.048,.126),gold if j%2 else brass)
    line('Mast',(0,0,.724),(0,0,1.633),.087,iron)
    p=V((0,-.124,1.366))
    plate(p,.657,.968,cherry)
    stamp(p+F*.075,'I',.672)
    nail((0,-.21,.854),.083,gold)


def perry():
    fit('PROP-false-bottom-jumper')
    block('Floor hatch',(0,0,.283),(2.178,.941,.544),wood,.071)
    plate((0,-.503,.314),1.861,.389,iron)
    for t in sides:
        disc((.716*t,-.575,.326),.126,amber,.072,9)
        barrel('Contact',(.697*t,0,.633),.161,.309,brass,n=9)
    for j in range(3):
        kite((-.316+j*.312,-.596,.342),.082,.113,amber)
    ball('Polished back',(-.462,0,1.103),(.426,.369,.554),teal,12)
    ball('Bird',(-.451,-.054,1.399),(.47,.388,.407),cream,12)
    line('Crest',(-.477,.021,1.64),(-1.069,.032,1.903),.201,red,8,.032)
    line('Crest',(-.589,-.079,1.569),(-1.113,.019,1.716),.144,ruby,7,.014)
    eye((-.329,-.386,1.526),.156,blue)
    line('Long beak',(-.101,-.145,1.396),(.791,-.148,.823),.189,brass,7,.036)
    line('Wing',(-.621,-.231,1.121),(-.99,-.236,.623),.177,navy,8,.036)


def bridget():
    fit('PROP-sturgeon-bascule')
    p=V((.189,0,.684))
    ball('Bridge fish',p,(.92,.552,.421),jade,14)
    for t in sides:
        line('Tail fin',(-.601,0,.649),(-1.159,0,.643+t*.339),.206,teal,8,.094)
    eye((.676,-.397,.872),.148,teal)
    braid('Wide grin',[(.538,-.498,.668),(.817,-.431,.581),(.987,-.293,.68)],.031,bone)
    for j in range(5):
        arc('Sturgeon scale',(-.427+.151*j,-.498,.738),.133,.018,steel,1.12,4.981,X,U,7)
    block('Bascule',(-.184,.005,1.285),(1.267,.813,.136),copper,.027,(0,.633,0))
    for i in range(5):
        block('Deck',(-.571+.177*i,-.053,1.655-i*.129),(.083,.901,.056),gold,0,(0,.633,0))


def evan():
    fit('PROP-arrivals-trumpet')
    p=V((0,.022,1.433))
    for t in sides:
        ball('Ear',p+X*t*.776,(.472,.439,.62),slate,10)
        ball('Ear inset',p+X*t*.896-Y*.264,(.281,.234,.437),steel,9)
    ball('Enamel elephant',p,(.844,.679,.684),steel,14)
    for t in sides:
        eye(p+F*.577+X*t*.344,.172,bronze)
        line('Tusk',p+X*t*.397-Y*.491-Z*.281,p+X*t*.553-Y*.66-Z*.63,.111,bone,7,.019)
    oval('Hat brim',(0,0,2.051),.602,.447,.061,gold)
    barrel('Cap',(0,0,2.173),.472,.197,navy,n=10)
    floret((0,-.483,2.218),.135)
    sweep('Trunk',[(0,-.52,1.509),(0,-.62,1.132),(.05,-.677,.691),
          (.29,-.637,.539),(.601,-.602,.672),(.688,-.603,.858)],
          [.232,.205,.174,.148,.133,.118],slate,10)
    line('Bell',(.653,-.592,.771),(.966,-.637,1.056),.093,gold,9,.236)
    block('Printer',(0,0,.29),(1.716,.938,.569),teal,.063)
    plate((-.316,-.572,.428),.824,.546,cream)
    for t in sides: plate((-.318,-.638+.04*t,.46+.102*t),.636,.071,navy,.037,0)


def trunk(p,k,m):
    p=V(p)
    block('Trunk',p,(1.094*k,.737*k,.739*k),m,.073*k)
    block('Lid',p+Z*.339*k,(1.128*k,.766*k,.24*k),m,.074*k)
    block('Seam',p+Z*.234*k,(1.14*k,.759*k,.068*k),brass)
    for t in sides:
        block('Leather strap',p+X*t*.369*k,(.103*k,.819*k,.861*k),walnut,.029*k)
        nail(p+V((.368*t,-.404,.175))*k,.052*k)
    for i in (-1,0,1):
        v=p+V((.198*i,0,.549))*k
        if i: line('Handle',v,v-Z*.143*k,.036*k,brass)
        else: line('Hold',v-X*.198*k,v+X*.198*k,.04*k,walnut)
    q=p+V((0,-.432,.018))*k
    plate(q,.592*k,.44*k,bone)
    stamp(q+F*.064,'10',.262*k,navy)


def luggage():
    fit('PROP-stacking-luggage-lift')
    for t in sides:
        line('Scissor',(t*.905,-.412,.071),(-t*.905,-.418,.426),.062,copper,6)
        nail((t*.884,-.476,.411),.071)
    block('Lift',(0,0,.423),(2.372,1.226,.10),brass,.027)
    for i in sides: trunk((i*.596,0,.851),.951,cherry if i<0 else blue)
    fit('PROP-distinguisher-ticket-punch')
    for z in (.151,.899):
        block('Anvil',(0,0,z),(.698,.872,.195),teal,.024)
    barrel('Press',(0,.262,.513),.127,.612,brass,n=8)
    block('Die',(0,-.121,.691),(.491,.429,.211),gold)
    line('Lever',(0,.262,.901),(0,-.293,1.219),.052,brass)
    nail((0,-.299,1.219),.086,cherry)
    # Raise the two checks and the refusal arm above head height on the lift.
    p=V((-2.64,.424,1.895))
    frame('receipts',p,cue='arrived',value='true',effect='reveal')
    for i in sides:
        q=X*.601*i
        plate(q,.823,.694,amber)
        plate(q+F*.054,.737,.601,cream)
        braid('Received',[at(q,-.244,.021,.114),at(q,-.054,-.166,.114),at(q,.229,.208,.114)],.058,teal)
    frame('refusal',p,cue='refused',value='true',effect='reveal')
    plate(o,2.181,.538,red)
    for i in sides: line('Refusal',at(o,i*.205,.194,.068),at(o,-i*.205,-.194,.068),.054,white)
    frame('certified',(-4.196,.457,1.153),cue='filed',value='true',effect='reveal')
    floret(o,.326,cherry)
    fit('PROP-conductors-swap-flywheel')
    p=V((0,0,1.292))
    for j in range(8):
        d=X*cos(j*tau/8)+U*sin(j*tau/8)
        line('Spoke',p,p+d*.858,.081,brass,6)
        plate(p+d*.914,.298,.342,amber if j%2 else red)
        nail(p+d*.914+F*.083,.061,white)
    ring(p,.791,.086,copper,24)
    dial(p+F*.081,.418,navy)
    for i in sides:
        line('Crank',at(p,-i*.255,.096*i,.189),at(p,i*.262,.096*i,.189),.033,cream,5)
        line('Arrow',at(p,i*.289,.096*i,.189),at(p,.156*i,.096*i,.189),.017,cream,6,.099)
    block('Treadle',(0,0,.146),(1.092,1.042,.209),cherry,.061)
    fit('PROP-stack-bottom-shoe')
    block('Tooth',(0,.467,.303),(.53,.29,.544),iron,.04)
    block('Baggage shoe',(0,0,.21),(2.257,1.192,.389),navy,.048)
    plate((0,-.608,.209),1.443,.245,amber)
    for i in sides: nail((i*.949,-.608,.221),.073)
    frame('crane_gantry')
    line('Chain',(0,3.582,3.79),(0,3.582,6.241),.087,brass)
    for j in range(5):
        ring((.081,3.507,4.26+.23*j),.134,.036,amber,12)
    fit('PROP-penultimate-claw')
    p=V((0,0,1.826))
    dial(p,.487,iron)
    disc(p+F*.127,.241,brass)
    for t in sides:
        pts=[(.229*t,0,1.877),(.742*t,0,1.074),(.648*t,-.084,.484),(.226*t,-.17,.151)]
        sweep('Pincer',pts,[.111,.188,.136,.029],steel,7)
        dial(pts[1],.176,black)
        line('Jaw',pts[2],pts[3],.113,copper,7,.043)
    # One Ridge close-up. Hide both numeric results until delivery. The
    # passenger tag remains when the single 240 transport tag comes off.
    v=V((.058,1.177,1.469))
    frame('cutaway',v)
    block('Open case',(0,0,-.04),(2.069,1.014,1.677),cedar,.128)
    plate(-Y*.504,1.897,1.439,brass,.224,.061)
    plate(-Y*.611+Z*.046,1.701,1.279,navy,.131)
    plate(-Y*.661+Z*.078,1.507,1.101,teal,.111)
    for t in sides:
        block('Strap',(.941*t,0,.088),(.123,.982,1.567),walnut,.037)
        for j in sides: nail((t*.866,-.689,.303+j*.567),.077,amber)
    q=v-Y*.929+Z*.374
    frame('transport_tag',q,cue='arrived',value='true',effect='raise',by=1.091)
    plate(o,1.415,.976,gold,.142,.058)
    plate(F*.066,1.308,.863,navy)
    for i in sides:
        nail(at(o,i*.557,.333,.141),.036,glint)
        nail(at(o,i*.557,-.333,.141),.036,glint)
        line('Envelope seam',at(o,i*.464,.292,.129),at(o,0,-.067,.129),.037,glint)
        line('Envelope seam',at(o,i*.464,-.274,.129),at(o,.214*i,.042,.129),.035,glint)
    frame('transport_number',q+Z*1.091+F*.19,cue='arrived',value='true',effect='reveal')
    plate(o,1.104,.709,navy)
    stamp(F*.063,'240',.427)
    frame('customer_tag',q+Y*.149-Z*.051,cue='arrived',value='true',effect='reveal')
    plate(o,1.396,.948,cream)
    for village,number,m in [('RED','401',cherry),('BLUE','402',blue)]:
        frame('customer_'+village,q+Y*.149-Z*.051+F*.052,cue='first',value=village,effect='reveal')
        plate(o,1.271,.816,m)
        stamp(F*.066,number,.46)
        # The arrival order chooses one of the two printed customer keys.
        shoe=at(o,0,-1.083,.183)
        plate(shoe,1.427,.348,m)
        stamp(shoe+F*.071,village,.259)
    fit('PROP-import-turntable')
    oval('Turntable',(0,0,.244),1.39,.776,.461,iron)
    oval('Trim',(0,0,.487),1.376,.768,.076,gold)
    for t in sides:
        m=cherry if t<0 else blue
        p=V((t*.649,0,.892))
        block('Roundhouse',p,(1.126,.827,.791),m,.053)
        barrel('Roof',p+Z*.468,.81,.394,navy,n=4,end=.147)
        plate(p-Y*.462,.968,.577,navy)
        if t<0: kite(p-Y*.519+Z*.039,.244,.222,amber)
        else: disc(p-Y*.52+Z*.041,.182,cream)
        for i in sides:
            line('Rail',p+X*i*.211-Y*.424-Z*.353,p+X*i*.21-Y*.801-Z*.342,.039,gold,5)
    frame('tenant_receipt',(5.381,.278,2.014),cue='ticket',value='true',effect='reveal')
    plate(o,1.372,.862,gold)
    plate(F*.055,1.229,.738,teal)
    stamp(F*.126,'X4',.486)


def railway():
    marks((-1.675,-1.436),{
        'montgomery':(-3.146,-1.527,416,511,-2.839,2.701,2.091,3.116,4.93),
        'signal':(8.484,-1.573,1092,37,8.211,5.71,3.026,2.762,2.166),
        'claw':(-1.562,-1.425,604,511,.865,2.693,2.094,4.132,4.935),
        'sid':(-8.917,-1.656,94,38,-8.365,4.903,3.083,2.367,2.174),
        'vex':(-5.952,-1.506,236,511,-5.994,2.913,2.482,2.491,6.181),
        'evan':(7.829,-1.298,1112,511,8.369,1.686,1.632,2.311,2.398),
        'perry':(-8.336,-1.384,84,511,-8.523,1.298,1.238,2.193,1.981),
        'bridget':(2.073,-1.293,753,511,2.58,1.473,1.371,2.319,1.964),
        'veronica':(4.693,-1.513,925,511,5.311,2.791,1.921,2.806,4.541),
    },mounts)
    floor()
    rail(-5.27,-7.51,3.026,4.75,18.6,'west')
    rail(6.04,-7.691,2.928,-5.588,19.8,'east')
    skyline()
    canopy()
    locomotive()
    flanges()
    gate()
    baseplates()
    veronica()
    montgomery()
    sid()
    vex()
    perry()
    bridget()
    evan()
    luggage()


if name=='W18':
    railway()
    finish()
