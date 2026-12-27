# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Local materials, brasswork, paper and creatures for the Kingdom."""
import json
import sys
from math import sin, cos, pi, tau, sqrt, asin
from random import Random
from model import (begin, col, barrel, ball, arc, line, sweep, save, marks, block, light,
                   mesh, frame, V, X, Y, Z, F, U, S, sides, Path)

here = Path(__file__).resolve().parent
name = sys.argv[sys.argv.index('--')+1]
mounts = json.loads((here/'mounts.json').read_text())[name]
recorded = set()
scene = begin(name)
tilt = (-asin(S),0,0)
rng = Random(2140+int(name[1:]))
pick, rand = rng.choice, rng.uniform
ink = col('Ink in the folds','101b2a')
night = col('Midnight velvet','271829')
walnut = col('Walnut','492d24')
wood = col('Planed walnut','9b5b2b')
rosewood = col('Rosewood','893232')
brass = col('Chased brass','d8b559',.53,.08)
vellum = col('Vellum','f4e7bd',0,.21)
gold = col('Water gilding','ffbe46',.52,.18)
glint = col('Polished rim','ffdf80',.36,.31)
bronze = col('Aged bronze','a9642a',.6)
wax = col('Sealing wax','c61b30',.2)
cherry = col('Wine','94223d')
damask = col('Brocade','691735')
peach = col('Sunset','f8834c')
copper = col('Copper','ce6635',.28)
navy = col('Deep peacock','143444')
blue = col('Enamel blue','166380',.19)
teal = col('Mallard','126766')
jade = col('Verdigris','29aa94')
aqua = col('River flash','83f1cf',.1,.38)
sage = col('Leaf','74ad4c')
lime = col('Apple','c6d946')
pine = col('Forest','173f39')
pearl = col('Pearl','fff8d4',0,.41)
white = col('Catchlight','fffaf3',0,1.2)
fire = col('Gaslight','ffcc5e',0,1.64)
slate = col('Slate','526074',.12)
stone = col('Buff stone','d6915c')
bone = col('Edge of stone','f3c689')
steel = col('Plate','578396',.54)
silver = col('Silver','badad5',.45)
cedar = [col('Quarter sawn '+str(i),c) for i,c in enumerate(
    ('a24b36','753733','8c3e29','b56740','9f562c','813825'))]
tiles = [col('Pavement '+str(i),c) for i,c in enumerate(
    ('9e6656','a16951','92635a','af7553','c38b59','a97148'))]


def pnt(p,x=0,z=0,d=0):
    """Compose details in the plane of the orthographic camera."""
    return V(p)+x*X+z*U+d*F


def fitted(slug, actor=False, **props):
    """Use the mount as pivot. The independent library will replace the built-in study."""
    code = ('spec007:MODEL-' if actor else 'spec007:PROP-')+slug
    assert code not in recorded
    recorded.add(code)
    x,y,z,w,d,h,_ = mounts[code]
    frame('study_'+slug.replace('-','_'),(x,y,z),replaceWith=code,**props)
    return w,d,h


def pad(slug, actor=False,finish=teal):
    """Fixed sills and the cast's contact shadow stay in the room."""
    code = ('spec007:MODEL-' if actor else 'spec007:PROP-')+slug
    x,y,z,w,d,h,_ = mounts[code]
    if z > .08:
        for top,scale,m in [(z-.045,1.0,walnut),(z-.018,.989,brass),(z,.948,finish)]:
            barrel('Stepped landing',(x,y,top-(top+.12)/2),.53*w*scale,top+.12,m,n=24).scale.y=d/w
    barrel('Inset shadow',(x,y,z+.004),.43*w,.007,night,n=18).scale.y=.84*d/w


def crest(p,r,m=teal,points=8):
    """Inlaid wind rose. Two facets per blade catch the key and reverse light."""
    p=V(p)
    barrel('Compass bezel',p,r,.064,bronze,F,22)
    barrel('Compass glass',p+.043*F,.925*r,.038,m,F,22)
    p+=F*.073
    for i in range(points):
        t=tau*i/points
        a=X*cos(t)+U*sin(t)
        b=X*sin(t)-U*cos(t)
        q=p+a*r*(.85 if i%2==0 else .58)
        for s in sides:
            mesh('Compass needle',[p,p+.28*r*a+s*.116*r*b,q,p+.07*F+.28*r*a],
                 [(0,1,3),(1,2,3)],glint if s==1 else brass)
    barrel('Centre pivot',p+F*.046,.116*r,.065,fire,F,8)


def card(p,w,h,m,edge=gold):
    for depth,border,color in [(0,.106,walnut),(.062,.043,edge),(.105,0,m)]:
        block('Bound board',V(p)+F*depth,(w+border,.083,h+border),color,.027,tilt)


def packet(p,s=1):
    """Cutaway packet window. Header strips and the familiar NQ payload in relief."""
    p=V(p)
    card(p,1.78*s,.74*s,ink)
    q=p+.165*F
    for i,m in enumerate([jade,glint,peach]):
        block('Header field',pnt(q,(-.74+.133*i)*s),(.093*s,.048,.525*s),m,.01,tilt)
    line('Window mullion',pnt(q,-.342*s,-.33*s),pnt(q,-.342*s,.33*s),.017,brass)
    q+=X*.234*s
    for (x,y),(u,v) in [((-.419,-.207),(-.419,.207)),((-.419,.207),(-.097,-.207)),
                        ((-.097,-.207),(-.097,.207)),((.31,-.082),(.504,-.243))]:
        line('Letter punch',pnt(q,x*s,y*s),pnt(q,u*s,v*s),.042*s,pearl,6)
    arc('Q bowl',q+.261*s*X,.174*s,.041*s,pearl,u=X,v=U,n=18,h=.201*s)


def lantern(p,k=1):
    p=V(p)
    for z,r,h,m,end in [(-.3,.06,.16,bronze,.132),(-.197,.167,.083,gold,.19),
                        (.03,.151,.398,fire,.179),(.24,.217,.067,bronze,.215),
                        (.318,.208,.106,brass,.051)]:
        barrel('Lamp',p+k*z*Z,k*r,k*h,m,n=8,end=k*end)
    for i in range(4):
        t=i*pi/2+pi/4
        barrel('Lamp rib',p+.177*k*(cos(t)*X+sin(t)*Y),.022*k,.415*k,walnut,n=5)
    ball('Lamp bead',p+.425*k*Z,.072*k,gold,7)
    light('Honey lantern',p,k*.61)


def eyes(p,sep,r,iris=wood):
    p=V(p)
    for sign in sides:
        q=p+X*sep*sign
        ball('Ivory',q,(r,.73*r,1.068*r),pearl,13,tilt)
        q+=r*(.653*F-.052*X*sign-.036*U)
        ball('Iris',q,(.773*r,.299*r,.822*r),iris,11,tilt)
        q+=.219*r*F
        ball('Pupil',q,(.596*r,.237*r,.653*r),night,10,tilt)
        ball('Star',q+r*(-.21*X+.265*U+.182*F),.187*r,white,7)
        ball('Moon',q+r*(.28*X-.159*U+.193*F),.078*r,white,6)


def smile(p,w,h):
    p=V(p)
    arc('Smile',p,w,.031,night,pi,tau,X,U,14,h)
    for s in sides:
        ball('Dimple',p+s*X*w,.043,night,6)


def rose(p,k,petals=5,finish=pearl):
    p=V(p)
    for j in range(petals):
        v=U*sin(j*tau/petals)+X*cos(j*tau/petals)
        line('Petal',p+v*k*.17,p+v*k,k*.282,finish,5,.094*k)
    ball('Seed',p+F*k*.22,.281*k,glint,7)


def toothwheel(p,r,m=brass,n=12):
    p=V(p)
    barrel('Wheel heart',p,r*.875,.17,bronze,F,n*2)
    barrel('Champlevé',p+F*.11,r*.783,.095,navy,F,n*2)
    for i in range(n):
        a=tau*i/n
        v=X*cos(a)+U*sin(a)
        line('Cog',p+v*r*.828,p+v*r,r*.131,m,5,r*.09)
        if not i%2:
            line('Spoke',p+.162*F,p+.162*F+r*v*.819,r*.056,m,5)
    barrel('Hub',p+F*.161,r*.273,.133,m,F,12)
    barrel('Boss',p+F*.248,r*.146,.091,wax,F,8)


def curl(p,w,h,m):
    sweep('Rinceau',[pnt(p,cos(i*.35)*w*(1-i/18),sin(i*.35)*h*(1-i/18))
                      for i in range(18)],[.038-.0014*i for i in range(18)],m,5)


def promenade(mode):
    """Wide uninterrupted playing strip, face marks and brass proscenium."""
    frame('promenade')
    block('Subfloor',(0,-3.04,-.204),(48,6.62,.29),walnut)
    for j in range(7):
        y=.21-.605*(j+.5)
        length=(2.54 if mode=='map' else 3.59 if mode=='dock' else 1.86)
        for i in range(-int(21/length)-1,int(21/length)+2):
            x=length*(i+(j%2)/2)
            m=pick(tiles if mode=='map' else cedar)
            if mode=='silk':
                m=(damask,night,rosewood,walnut)[(i+2*j)%4]
            block('Quartered walk',(x,y,-.06),(length-.018,.594,.12),m,.012)
            if abs(x)>15: continue
            if mode=='dock':
                for sign in sides:
                    barrel('Nail',(x+sign*(length*.5-.13),y,.003),.035,.01,ink,n=6)
                block('Grain',(x+rand(-.44,.44),y+rand(-.2,.2),.003),(rand(.6,1.4),.013,.007),walnut)
            elif mode=='map':
                for q in range(2):
                    block('Fleck',(x+rand(-.8,.8),y+rand(-.2,.2),.004),(rand(.072,.34),.025,.008),bone if q else wood)
            else:
                block('Parquet lozenge',(x,y,.006),(.25,.25,.01),bronze,r=(0,0,pi/4))
    for y,w,m in [(0,.091,brass),(-2.18,.081,brass),(-2.37,.274,teal),(-2.56,.06,gold),
                  (-4.8,.061,gold),(-5.1,.483,navy),(-5.43,.071,glint)]:
        block('Edge trim',(0,y,.013),(44,w,.025),m)
    for i in range(-29,30):
        block('Marquetry',(i*.55,-2.373,.033),(.136,.136,.012),glint if i%2 else copper,r=(0,0,pi/4))
    for k in range(3):
        arc('Meridian',(0,.35,.022),3.56+.14*k,.013,brass,pi+.193,tau-.193,n=28,h=2.19+.12*k)
    for i in range(34):
        t=pi+.232+i*(pi-.464)/33
        p=V((3.69*cos(t),.35+2.3*sin(t),.024))
        line('Graduation',p,p+V((.143*cos(t),.118*sin(t),0)),.019,glint,4)


def flag(p,w,h,finish):
    p=V(p)
    for layer,(q,m) in enumerate([(1,brass),(.895,finish)]):
        v=[p+X*x*w*q+Z*z*h*q-Y*layer*.032 for x,z in [(-.5,.5),(.5,.5),(.5,-.267),(0,-.5),(-.5,-.267)]]
        mesh('Oriflamme',v,[(0,4,3,2,1)],m)
    line('Crossbar',p+Z*h*.5-X*w*.65,p+Z*h*.5+X*w*.65,.041,gold)
    crest(p-Y*.114+Z*h*.082,w*.295,finish)


def wall(x,y,z,w,d,h,n):
    """Dressed masonry. The top contact is at z."""
    block('Mortar',(x,y,z-.5*h),(w-.062,d-.056,h-.027),walnut)
    for j in range(n):
        sizes=[rand(.79,1.21) for _ in range(max(1,round(w/1.14)))]
        left=x-.5*w
        for k in sizes:
            length=k*w/sum(sizes)
            block('Ashlar',(left+.5*length,y,z-h*(j+.5)/n),(length-.018,d,h/n-.016),pick(tiles),.021)
            left+=length
    block('Sill cap',(x,y,z-.062),(w+.109,d+.12,.123),stone,.018)
    block('Drip bead',(x,y,z-.151),(w+.07,d+.065,.056),bone,.014)


def arch(p,r,h,d,thick=0.24,n=15,palette=None):
    """Radial voussoirs around an open portal, with independent keystone."""
    p=V(p)
    for i in range(n):
        k=1.18 if i==n//2 else 1
        verts=[]
        for j in sides:
            for l,t in [(0,i+.016),(1,i+.016),(1,i+.984),(0,i+.984)]:
                u=pi*t/n
                verts.append(p+.5*j*d*k*Y+cos(u)*(r+thick*l*k)*X+sin(u)*(h+thick*l*k)*Z)
        mesh('Arch stone',verts,[(0,1,2,3),(4,7,6,5)]+[(a,(a+1)%4,(a+1)%4+4,a+4) for a in range(4)],
             pick(palette or [stone,bone,stone]),bevel=.013)
    arc('Archivolt',p-Y*.51*d,r,.027,brass,0,pi,X,Z,26,h)


def sun(p,r):
    """Paper disc complete with cut crescents of light."""
    p=V(p)
    for k,m in enumerate([peach,glint,pearl]):
        barrel('Sun disc',p+F*(k*.032),r*(1-.096*k),.046,m,F,44)
    for i in range(17):
        t=.21*i
        v=cos(t)*X+sin(t)*U
        line('Halo ray',p+v*r*1.097,p+v*r*(1.57 if i%2 else 1.24),r*.023,gold,4,r*.004)


def ridge(p,w,h,material,cap):
    p=V(p)
    v=[p+X*x*w+Y*y*w for x,y in [(-.72,.3),(-.28,-.17),(.16,-.39),(.67,.28)]]
    peak=p+Z*h
    for j in range(3):
        mesh('Facet',[v[j],v[j+1],peak],[(0,1,2)],material[j%len(material)])
        mesh('Snows',[peak+.042*F,peak*.725+v[j]*.275+F*.042,peak*.815+v[j+1]*.185+F*.042],
             [(0,1,2)],cap)


def sky(bottom,top,cloud):
    """Construct a stepped sky, with moving-light bands cut from paper."""
    frame('painted_sky',exposure=1.12)
    p=V((0,21,-2))
    for j in range(19):
        t=j/18
        m=col('Sky '+str(j),''.join(f'{round(a+t*(b-a)):02x}' for a,b in zip(bottom,top)),0,.5)
        block('Sky sheet',p+U*(j*.243-2.19),(48,.061,.246),m,r=tilt)
    block('Beyond the sightline',p+U*.7-F*.234,(48,.08,17),m,r=tilt)
    for i in range(35):
        x=rand(-17,17)
        q=p+X*x+U*rand(-1.62,1.79)+F*.3
        ball('Thread of cloud',q,(rand(.37,2.17),.035,rand(.016,.085)),cloud,8,tilt)


def spire(p,k,m,roof):
    p=V(p)
    for z,r,d,c,t in [(.63,.298,1.26,m,.299),(.99,.34,.076,brass,.338),
                      (1.29,.364,.14,wood,.369),(1.762,.476,.967,roof,.037)]:
        barrel('Lantern tower',p+Z*k*z,k*r,k*d,c,n=8,end=t*k)
    for i in [-1,0,1]:
        q=p+Z*k*.735+X*k*.192*i-Y*k*(.29-.066*abs(i))
        block('Lit window',q,(.068*k,.041*k,.278*k),fire)
    line('Weather needle',p+Z*2.24*k,p+Z*2.47*k,.018*k,bronze)
    ball('Weather bead',p+Z*2.44*k,.057*k,glint,6)
