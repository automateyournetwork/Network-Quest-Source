# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""G5 · The Hexadecimal Dominion. Native artwork CC BY 4.0.
Run in an isolated Blender with -- W19 / W20 / W22 / W23. See README.md.
The four folios share a craft vocabulary with the G3 lagoon. Night, opal,
the aurora and the glass tide are geometry, so there are no linked files.
"""
import sys
from pathlib import Path
from math import pi, tau, asin, sin, cos, sqrt
from random import Random
import json

here = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0,str(here.parent/'stage'))
from model import (begin, col, frame, marks, save, mesh, panels, line, barrel, ball,
                   block, light, sweep, arc, X, Y, Z, U, S, F, V, sides)

name = sys.argv[sys.argv.index('--') + 1]
book = {'W19':'gates','W20':'kingdoms','W22':'citadel','W23':'bridge'}[name]
mounts = json.loads((here/'mounts.json').read_text())[name]
scene = begin(name)
rng = Random(70170+int(name[1:]))
choose, rand = rng.choice, rng.uniform
used = set()
face = (-asin(S),0,0)
origin = V((0,0,0))

# W21 swatches. Let the dark water surround each bright shape.
depths = col('Dominion · depths','172350')
amethyst = col('Dominion · amethyst','50429e',.13,.12)
opal = col('Dominion · opal','39bdc7',.19,.24)
pearl = col('Dominion · pearl','b3f6db',.2,.31)
abyss = col('Abyss','091435')
ink = col('Ink','0b0b25')
plum = col('Aubergine','421946')
indigo = col('Indigo velvet','3a328a')
blue = col('Sapphire','284781',.18,.12)
lapis = col('Enamel','15375b',.32)
steel = col('Blued iron','222a41',.49)
teal = col('Verdigris','185869',.37)
iris = col('Iris silk','8059da',.13,.19)
lilac = col('Orchid','cf93ff',.09,.52)
lily = col('Star lily','f6caff',.11,.71)
ice = col('Frost','70e3f5',.15,.43)
tide = col('Tidal light','53ffed',.05,.86)
aqua = col('Icefall','4593ca',.17,.22)
ocean = col('Blue grotto','137fa2',.22,.16)
bronze = col('Bronze','995737',.43)
brass = col('Quay brass','da8846',.51)
gold = col('Gold leaf','ffc964',.49,.21)
sand = col('Vellum','ffe6b4',.11,.35)
lamp = col('Firefly','ffdb75',.03,1.3)
ember = col('Amber','ff9639',.19,.48)
lightning = col('Light','effffe',.03,1.18)
milk = col('Ivory','fff4d9',.1,.23)
snow = col('Porcelain','e1efff',.11,.29)
rose = col('Coral silk','ef5569',.07,.19)
red = col('Crimson lacquer','b62a53',.19)
pink = col('Pink coral','ffa5b5',.05,.45)
pinkgem = col('Rose quartz','d461a1',.23,.33)
wood = col('Quay walnut','713650')
olive = col('New leaves','93d66c',.03,.13)
lagoon = [depths,blue,teal,amethyst]
frost = [opal,ice,aqua,teal]
pride = [amethyst,lilac,iris,blue]


def screen(x,h,d):
    """Art plane in metres, h measured upward from the world contact."""
    return x*X+h*U-d*F


def at(p,x=0,h=0,out=0):
    return V(p)+x*X+h*U+out*F


def base(slug):
    return V(mounts['spec007:'+slug][:3])


def install(slug,**meta):
    key='spec007:'+slug
    assert key not in used
    used.add(key)
    return frame(slug.lower().replace('-','_'),mounts[key][:3],replaceWith=key,**meta)


def event(key,p,cue,effect='reveal',by=None):
    return frame(key,p,cue=cue,value='true',effect=effect,**({'by':by} if by is not None else {}))


def jewel(n,p,r,h,m,axis=Z,t=6):
    # Centre a double point on p. An irregular crown catches the upper light.
    p,d=V(p),V(axis).normalized()
    s=(d.cross(Y) if abs(d.y)<.93 else d.cross(X)).normalized()
    a=d.cross(s)
    v=[p+d*h/2,p-d*h/2]
    for y,w in ((.17,1),(-.15,.91)):
        v.extend(p+h*y*d+r*w*(s*cos(i*tau/t)+a*sin(i*tau/t)) for i in range(t))
    f=[]
    for i in range(t):
        j=(i+1)%t
        f.extend([(0,2+i,2+j),(1,2+j+t,2+i+t),(2+j,2+i,2+i+t,2+j+t)])
    return mesh(n,v,f,m)


def turn(n,p,profile,m,count=12,ratio=1,smooth=False):
    p=V(p)
    return mesh(n,[p+V((r*cos(i*tau/count),ratio*r*sin(i*tau/count),z))
                   for z,r in profile for i in range(count)],panels(count,len(profile)),m,smooth=smooth)


def oval(n,p,w,d,h,m,t=18):
    o=barrel(n,p,w,h,m,n=t)
    o.scale.y=d/w
    return o


def bead(p,r=.038,m=lamp):
    return ball('Glass bead',p,r,m,6)


def ring(p,r,m=gold,w=.033,n=20):
    return arc('Chased ring',V(p),r,w,m,u=X,v=U,n=n)


def wire(n,pts,w,m):
    return sweep(n,pts,w,m,5)


def disk(p,r,m=opal,w=.09,n=16):
    return barrel('Medallion',p,r,w,m,F,n)


def plate(p,w,h,d,m,b=.025):
    return block('Enamel plaque',p,(w,d,h),m,b,face)


def star(p,r,m=lamp,n=4):
    p=V(p)
    v=[p+F*.024]+[p+(X*cos(i*pi/n)+U*sin(i*pi/n))*r*(.28 if i%2 else 1) for i in range(2*n)]
    mesh('Polestar',v,[(0,i+1,(i+1)%(2*n)+1) for i in range(2*n)],m)


def lightwell(p,r,m):
    l=light('Crystal lamp',p,r)
    l.data.color=m.diffuse_color[:3]


def packet(p,r=1,seal=rose):
    """An oversized sealed letter. It never contains a forecast or an answer."""
    p=V(p)
    plate(p,1.33*r,.83*r,.13*r,bronze,.046*r)
    plate(p+F*.076*r,1.26*r,.76*r,.056*r,sand,.028*r)
    for s in sides:
        line('Fold',at(p,.59*r*s,.34*r,.12*r),at(p,0,-.091*r,.12*r),.018*r,wood,5)
        line('Crease',at(p,.59*r*s,-.33*r,.12*r),at(p,.24*r*s,.055*r,.12*r),.013*r,brass,5)
    disk(at(p,0,-.083*r,.16*r),.154*r,seal,.076*r,12)
    star(at(p,0,-.083*r,.21*r),.099*r,lamp)


def eye(p,r,iris_colour=opal):
    # Camera-facing domes keep the pupils and twin reflections distinct.
    p=V(p)
    for z,rad,m in ((0,1.13,ink),(.16,1,milk),(.33,.82,iris_colour),(.49,.675,ink)):
        ball('Eye',p+F*r*z,(r*rad,r*.57*rad,r*rad*1.07),m,11,face)
    for h,x,a in ((.31,-.22,.20),(-.19,.29,.095)):
        ball('Catchlight',at(p,r*x,r*h,r*.89),a*r,lightning,7)


def smile(p,w,m=ink):
    wire('Smile',[at(p,w*x,w*.32*x*x,-w*.14*x*x) for x in (-1,-.71,-.32,0,.32,.71,1)],w*.086,m)


def balcony(p,w,d,h=.18,colour=teal):
    p=V(p)
    for z,r,k,m in [(-h,.81,h,steel),(-.105,.98,.14,colour),(-.053,1,.051,gold),(-.016,.954,.031,colour)]:
        oval('Balcony',p+Z*z,r*w,r*d,k,m,16)
    for i in range(7):
        a=(i-3)*.35
        bead(p+V((w*.96*sin(a),-d*.96*cos(a),-.103)),.026,pearl)


def lantern(p,k=1,m=lamp):
    p=V(p)
    jewel('Pendulum',p,.121*k,.49*k,m)
    for s in sides:
        barrel('Cap',p+s*.193*k*Z,.091*k,.081*k,gold,n=7,end=.042*k if s>0 else .126*k)


def house(p,k,m):
    # Tribunes hang from the aurora on an inverted crystal.
    p=V(p)
    def v(x,y,z):
        return p+k*V((x,y,z))
    for x in [-.27,.28,0]:
        jewel('Undercroft',v(x,0,-.46),k*.265,k*(1.16 if x else 1.99),blue if x else m)
    turn('Tower',p,[(0,k*.52),(.11*k,.53*k),(.13*k,.4*k),(.68*k,.4*k),(.73*k,.43*k)],lapis,8)
    for z,w,n in ((.09,.54,gold),(.18,.41,m),(.71,.46,opal)):
        barrel('Sill',p+k*z*Z,w*k,.048*k,n,n=8)
    for x in [-.23,0,.23]:
        block('Window',v(x,-.409+abs(x)*.44,.418),(.132*k,.036*k,.247*k),lamp if abs(x)<.1 else ice)
        block('Sash',v(x,-.434+abs(x)*.44,.418),(.14*k,.026*k,.018*k),steel)
    turn('Spire',p,[(.73*k,.485*k),(1.01*k,.249*k),(1.36*k,.038*k)],m,8)
    for x in [-1,1]:
        line('Finial rib',v(x*.35,-.35,.73),v(0,0,1.35),.022*k,ice,4)
    bead(v(0,0,1.42),.075*k,gold)


def jelly(p,k,m):
    # Open filigree bells let the skyline show through the ribs. The glowing
    # central organ is separated from their tentacles by a dark hollow.
    p=V(p)
    arc('Bell rim',p,.46*k,k*.021,m,n=16)
    ball('Medusa',p+Z*.16*k,(.257*k,.234*k,.255*k),m,9)
    for i in range(8):
        a=tau*i/8
        q=X*cos(a)+Y*sin(a)
        wire('Glass rib',[p+k*(q*x+Z*y) for x,y in ((.46,0),(.427,.25),(.325,.42),(.13,.53),(0,.55))],.018*k,m)
        if i%2==0:
            end=rand(.71,1.23)
            pts=[p+k*(q*(.32+.073*sin(t*.86+i))-Z*t*end/8+X*t*.027) for t in range(9)]
            wire('Tendril',pts,.018*k,m)
            bead(pts[-1],.033*k,m)
    star(p+F*k*.29+U*.14*k,.10*k,lightning)


def sky():
    frame('winter_night',exposure=.72)
    plate(screen(0,3,24),69,29,.12,abyss,0)
    # A fold in the high aurora, well behind the stars. Graduated glass
    # bands let the web bake preserve the glow without a texture or shader.
    phase=rand(0,pi)
    shades=('0b1539','101e48','142957','173267','143e74','114c80','0f5b8d',
            '0d7095','1488a4','2ba6b1','4bc5c5','67dbd4','4ecdcd','34bbc7',
            '32acbf','379ab8','3a87b6','4674b0','5763ac','604eaa','583fa2',
            '443592','332880','252264','221f53','171840','0e173b')
    def edge(i,j):
        x=-29+i*.534
        a=.61*x+phase
        y=5.65+.76*sin(a)+.32*sin(1.87*a)+.15*cos(a*4)
        height=(j-11)*.091*(1.18+.32*sin(1.41*a)+.19*cos(.74*a))
        return screen(x+.24*height,y+height,22)
    for j,code in enumerate(shades):
        edges=[edge(i,l) for i in range(110) for l in [j,j+1]]
        mesh('Aurora',edges,[(i,i+2,i+3,i+1) for i in range(0,len(edges)-2,2)],
             col('Ribbon '+str(j),code,.05,.48))
    for j in range(45):
        p=edge(rng.randint(19,89),10)
        q=p+U*rand(.08,.73)+X*.06
        mesh('Ray',[p+F*.03,p+F*.03+.028*X,q+F*.03],[(0,1,2)],choose((teal,opal,aqua,ice)))
    for i in range(270):
        p=screen(rand(-22,22),rand(-3,10),rand(18.1,21))
        star(p,rand(.014,.079),choose([aqua,pearl,lilac,gold]))
    for side in sides:
        frame('flying_quarter_'+str(side),exposure=.65)
        for x in range(3,26,2):
            house(screen(side*(x+rand(-.5,.5)),rand(3.04,6.61),rand(13,16)),rand(.43,.86),choose([blue,amethyst,teal]))
        frame('high_road_'+str(side),exposure=.84)
        last=None
        for x,h,k in [(4.4,5.62,.73),(7.05,4.09,1.01),(9.41,5.24,1.2),(11.52,3.41,.86),
                      (13.48,5.82,1.38),(16.61,2.45,1.06),(19.2,5.38,1.44)]:
            p=screen(side*x,h+rand(-.41,.41),11)
            house(p,k,choose([ocean,opal,iris]))
            if last is not None:
                wire('Chain',[last.lerp(p,t*.125)-U*sin(pi*t/8)*.42 for t in range(9)],.027,gold)
            last=p
        for i in range(16):
            x=rand(9.7,26)
            jewel('Crag',screen(side*x,rand(-1,4),8),rand(.5,1.22),rand(6,14),choose(lagoon),Z+side*X*rand(-.21,.21))
        frame('lantern_shoal_'+str(side),exposure=1.23)
        for x,h,k in [(2.98,5.79,.66),(6.23,4.92,1.13),(10.53,3.9,1.27),(14.41,6.07,.94)]:
            jelly(screen(side*x,h+rand(-.2,.22),5.27),k,ice if side<0 else lilac)


def promenade(stations):
    frame('promenade')
    block('Walking floor',(0,-5,-.21),(64,11,.32),steel)
    tones={'W19':[lapis,blue,amethyst],'W20':[teal,lapis,ocean],'W22':[blue,lapis,indigo],
           'W23':[wood,plum,lapis]}[name]
    for j in range(14):
        y=.18-j*.71
        for i in range(-10,11):
            x=2.59*i+1.29*(j%2)
            block('Flagstone',(x,y,-.026),(2.577,.70,.051),choose(tones))
    for j in range(3):
        for i in range(-6,7):
            p=V((2.59*i+1.29*(j%2),.18-j*.71,.008))
            for s in sides:
                a=p+s*X*1.079
                line('Gilt corner',a+Y*.21,a-Y*.21,.014,brass,4)
                for t in sides:
                    line('Gilt chevron',a+t*Y*.184,a+s*X*.138,.013,gold,4)
    for row in [.39,-2.25,-4.98,-5.65]:
        block('Inlay',(0,row,.007),(60,.141,.015),steel)
        for d in sides:
            block('Drip',(0,row+.076*d,.017),(60,.024,.018),gold)
        for i in range(-17,18):
            barrel('Moon pin',(i*.97,row,.022),.042,.018,pearl,n=6)
    for x,y,*_ in stations.values():
        arc('Foot stop',(x,y,.013),.423,.019,gold,n=20)
        for s in sides:
            barrel('Stop bead',(x+.49*s,y,.021),.064,.021,tide,n=4)
    for i in range(-11,12):
        x=i*1.85
        for s in sides:
            line('Opal seam',(x,-5.31,.023),(x+s*.91,-5.04,.023),.018,brass,4)
            line('Opal seam',(x,-5.31,.023),(x+s*.91,-5.59,.023),.018,brass,4)
        barrel('Setting',(x,-5.31,.029),.176,.031,gold,n=6)
        barrel('Rivulet',(x,-5.31,.053),.133,.037,ice,n=6)
    for s in sides:
        frame('quay_post_'+str(s))
        p=X*10.06*s+Y*.69
        turn('Wrought pier',p,[(-1,.55),(.21,.55),(.34,.33),(1.56,.24),(2,.26),(2.18,.18),(10,.17)],steel,10)
        for i in range(7):
            q=p+Z*(i*1.48+.36)
            barrel('Pier cuff',q,.321,.085,brass,n=10)
            jewel('Pale lamp',q+Z*.531-Y*.21,.112,.68,choose([pearl,ice,lilac]))
        for i in range(24):
            p=V((s*rand(9.57,18),rand(-6,-3.28),0))
            jewel('Geode',p+Z*.35,rand(.14,.29),rand(.7,1.92),choose(pride+frost),Z+X*rand(-.64,.66))


def start(entry,stations):
    marks(entry,stations,mounts)
    sky()
    promenade(stations)


# Folios are executed in this one studio to keep each Blender build independent.
folio = here/(book+'.py')
exec(compile(folio.read_text(),str(folio),'exec'))
assert used==mounts.keys(),(used-mounts.keys(),mounts.keys()-used)
save(softboxes=[
    ((-4,-5,9),(-1,3,1),1090,7,(.94,.80,1)),
    ((7,-3,6),(4,2,2),830,6,(.47,.86,1)),
    ((-4,7,7),(-5,3,1),1140,5,(.30,1,.91)),
    ((-9,-3,5),(-7,2,2),390,3,(.65,.49,1))],
    world=(.089,.129,.289),samples=12)
