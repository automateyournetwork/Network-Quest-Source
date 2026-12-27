# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Original CC BY 4.0 room master for the Edge of the World. Run with -- W24
under Blender. Camera, registered marks and rig are from stage/model.py.
The small carving tools and eye construction follow region-5/highways.py.
Background shapes use scr() to place an entry-plate pixel at a real depth.
Add --quick for a four-sample composition study.
"""
from pathlib import Path
from math import asin, cos, sin, pi, tau, sqrt
from random import Random
import sys
import json

here = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(here.parent/'stage'))
from model import (begin, col, marks, frame, save, block, barrel, ball, line,
                   arc, sweep, panels, mesh, light, V, X, Y, Z, F, U, S, sides)

args = sys.argv[sys.argv.index('--') + 1:]
name = args[0]
assert name == 'W24'
mounts = json.loads((here/'mounts.json').read_text())[name]
begin(name)
used = set()
rng = Random(2407)
pick, ran = rng.choice, rng.uniform
face = (-asin(S),0,0)
o = V((0,0,0))

# Dusk at the edge of the map. Cool enamel, hot brass, plum timber.
ink = col('Harbor ink','141a30')
night = col('Night enamel','1b2c47',.12)
teal = col('Deck teal','176a70',.2)
coat = col('Deck coat','1f5f70',.08)
coatlit = col('Coat facing','2f8a8e',.1)
navy = col('Navy cloth','213c60',.06)
slate = col('Sea slate','4c6277')
steel = col('Pewter','9db7c4',.5)
iron = col('Mooring iron','2a3146',.4)
brass = col('Ship brass','c9853f',.52)
gold = col('Polished brass','f7bd5c',.45,.12)
glint = col('Sun on brass','ffe49a',.3,.42)
copper = col('Copper sheathing','b8623c',.45)
bone = col('Ivory','ffe6bd',0,.13)
cream = col('Letter paper','fff6dd',0,.26)
white = col('White fire','fffbe6',0,1.05)
fire = col('Lamp oil','ffb640',0,1.95)
amber = col('Amber glass','ffc766',.15,.45)
red = col('Signal red','d8412f',0,.08)
cherry = col('Oxblood','8f2c3e',.1)
wax = col('Sealing wax','c1272d',.05,.12)
rose = col('Rose silk','d9777c')
peach = col('Peach','f3b193')
plum = col('Plum','4a2a50')
aubergine = col('Aubergine','2f1f3d')
grape = col('Claret fur','8a2f4c')
violet = col('Dusk violet','75528f',.1)
cedar = col('Red cedar','a8553a')
cedarlit = col('Planed cedar','cf7c4d')
oak = col('Quay oak','6d3f3f')
walnut = col('Walnut','43262f')
rope = col('Hemp','d9a871')
ropeshade = col('Wet hemp','96684f')
sea = col('Sea glass','7be0cf',.1,.34)
ice = col('Reply light','aaf7f2',.08,1.15)
icedim = col('Unlit lens','4f7f8c',.3)
aqua = col('Tide','3aa3ac',.15,.1)
jade = col('Verdigris','2f8074',.24)
leaf = col('New leaf','7fc36a',0,.2)
leaflit = col('Living road','c8f28a',0,.8)
grey = col('Salt feather','d7dade')
greylit = col('Breast feather','f7f3e8',0,.08)
greydark = col('Wing slate','8b97aa')
bill = col('Albatross bill','f2a98c',0,.06)
billshade = col('Lower bill','c97566')
sand = col('Sand fur','e6cfa8')
russet = col('Russet','9a4a2c')
moon = col('Moonlit hide','62b9d6',.05,.05)
moonlit = col('Moonlit belly','def2f2',0,.1)
sealskin = col('Seal hide','86a3b0')
planks = [col('Quay plank '+str(i),s) for i,s in enumerate([
    '7b4750','6f3f4d','86505a','794650','8d5a58','643a4b'])]
stone = [col('Cliff '+str(i),s) for i,s in enumerate([
    '231f3a','2e2847','3a3154','4a3c60','5b486c'])]
blocks = [col('Breakwater '+str(i),s) for i,s in enumerate([
    '7488a3','879bb3','667a97','94a9bd'])]
# The ship keeps to three hazy tones, a voyage that has not begun.
hull = col('Far hull','4b3557')
rail = col('Far rail','a9717a')
sail = col('Furled sail','d3a29a')
spar = col('Far spar','3d2b4c')


# ---------------------------------------------------------------- tools
def fit(slug, prefix='spec007:', **attrs):
    key = prefix+slug
    assert key not in used
    used.add(key)
    frame(slug.replace('-','_').lower(),mounts[key][:3],replaceWith=key,**attrs)
    return mounts[key][3:6]


def also(slug, part, **attrs):
    """A moving or conditional detail that retires with the same assembly."""
    key = 'spec007:'+slug
    frame(part,mounts[key][:3],replaceWith=key,**attrs)


def spot(slug, x=0, y=0, z=0, prefix='spec007:'):
    return V(mounts[prefix+slug][:3])+V((x,y,z))


def scr(px,py,y):
    return V((px/60-10,y,(424.8-24*y-py)/54.991))


def at(p,x=0,z=0,d=0):
    return V(p)+X*x+U*z+F*d


def nail(p,r=.04,m=gold):
    ball('Rivet',p,r,m,6)


def oval(n,p,rx,ry,h,m,count=16):
    ob = barrel(n,p,rx,h,m,n=count)
    ob.scale.y = ry/rx
    return ob


def braid(n,pts,r,m):
    return sweep(n,pts,r,m,5)


def revolve(n,p,profile,m,count=12):
    ring = [V(p)+V((r*cos(i*tau/count),r*sin(i*tau/count),z))
            for z,r in profile for i in range(count)]
    return mesh(n,ring,panels(count,len(profile)),m,smooth=True)


def ring(p,r,t,m=brass,n=24):
    return arc('Raised rim',p,r,t,m,u=X,v=U,n=n)


def disc(p,r,m,h=.08,n=20):
    return barrel('Die',p,r,h,m,F,n)


def dial(p,r,m=night,edge=gold,n=20):
    p = V(p)
    disc(p,r,edge,.13,n)
    disc(p+F*.068,r*.878,m,.035,n)


def plate(p,w,h,m,d=.086,b=.016):
    return block('Enamel face',p,(w,d,h),m,b,face)


def kite(p,w,h,m=glint,u=X,v=U):
    p = V(p)
    mesh('Kite',[p-u*w,p-v*h,p+u*w,p+v*h],[(0,1,2,3)],m)


def star(p,r,m=glint,n=8):
    p = V(p)
    pts = [p+(X*cos(pi*i/n)+U*sin(pi*i/n))*r*(.36 if i%2 else 1 if i%4==0 else .7) for i in range(2*n)]
    mesh('Compass star',[p+F*r*.16]+pts,[(0,i+1,(i+1)%(2*n)+1) for i in range(2*n)],m)


def eye(p,r,iris=teal,dx=0,lid=None):
    p = V(p)
    ball('Eyeliner',p,(r*1.13,r*.94,r*1.23),ink,11)
    ball('Eye',at(p,0,.013,.091*r),(r*1.02,r,r*1.146),cream,12)
    q = at(p,dx*r,0,r*.997)
    disc(q,r*.803,iris,r*.18,14)
    disc(q+F*.123*r,r*.575,ink,r*.11,14)
    nail(at(q,-.29*r,.32*r,.212*r),r*.253,white)
    nail(at(q,.285*r,-.255*r,.194*r),r*.108,white)
    if lid:
        sweep('Lid',[at(p,x*r,z*r,r*.86) for x,z in [(-1,.44),(-.5,.96),(.1,1.1),(.7,.86),(1.05,.36)]],r*.15,lid,5)


# All stamps are carved geometry, including the payload mark.
strokes = {
    '0':'00 04 24 20 00','1':'03 14 10/00 20','2':'04 24 22 02 00 20',
    '3':'04 24 20 00/02 22','4':'04 02 22/24 20','5':'24 04 02 22 20 00','8':'00 04 24 20 00/02 22',
    'N':'00 04 20 24','Q':'00 04 24 20 00/11 30','R':'00 04 24 22 02/12 20','E':'20 00 04 24/02 22',
    'U':'04 00 20 24','T':'04 24/14 10','F':'00 04 24/02 22','H':'04 00/24 20/02 22','M':'00 04 12 24 20',
    'G':'24 04 00 20 22 12','L':'04 00 20','O':'00 04 24 20 00','K':'04 00/24 02 20','W':'04 00 12 20 24',
    '/':'00 24','?':'03 04 24 22 12 11/10 10','*':'14 10/03 21/01 23',
}


def stamp(p,word,h,m=cream,gap=.79,w=.076):
    for k,c in enumerate(word):
        mid = V(p)+X*((k-(len(word)-1)/2)*gap*h)
        for path in strokes[c].split('/') if c!='/' else ['00 24']:
            pts = [at(mid,(int(a)-1)*h*.235,(int(b)-2)*h*.25) for a,b in path.split()]
            if pts[0]==pts[-1] and len(pts)==2:
                nail(pts[0],h*.09,m)
                continue
            for a,b in zip(pts,pts[1:]): line('Etched '+c,a,b,h*w,m,5)


def letter(p,k=1,word='NQ',m=wax):
    """The Postern letter keeps its wide paper face, fold and NQ strip."""
    p = V(p)
    plate(p,1.34*k,.88*k,brass,.1*k,.02*k)
    plate(p+F*.06*k,1.25*k,.79*k,cream,.05*k,.012*k)
    for t in sides:
        line('Fold',at(p,t*.58*k,.35*k,.1*k),at(p,t*.24*k,.02*k,.1*k),.018*k,copper,5)
    plate(p+F*.1*k,.74*k,.44*k,ink,.05*k,.01*k)
    stamp(p+F*.15*k,word,.34*k,cream)
    disc(at(p,.5*k,-.29*k,.1*k),.1*k,m,.05*k,10)


def lamp(p,k=1,lit=True,glass=fire):
    p = V(p)
    profile = [(-.38,.086),(-.303,.222),(-.26,.246),(-.25,.174),(.189,.181),
               (.21,.266),(.246,.283),(.335,.114),(.467,.05)]
    revolve('Lantern crown',p,[(z*k,r*k) for z,r in profile],copper,8)
    barrel('Globe',p-Z*.016*k,.194*k,.441*k,glass,n=8)
    for i in sides:
        line('Lamp cage',p+V((i*.147,-.105,-.23))*k,p+V((i*.161,-.116,.209))*k,.014*k,iron,4)
        barrel('Lamp collar',p+Z*(i*.251-.026)*k,.235*k,.049*k,gold,n=9)
    if glass is fire: nail(p+V((-.064,-.193,.064))*k,.078*k,white)
    if lit: light('Lantern pool',p-Y*.32*k,k*k*1.43)


def candle(p,k=1,lit=True):
    p = V(p)
    barrel('Candle',p+Z*.15*k,.062*k,.3*k,bone,n=7)
    if lit:
        ball('Flame',p+Z*.4*k,(.066*k,.066*k,.13*k),fire,7)
        nail(p+Z*.36*k-Y*.05*k,.034*k,white)


def rosette(x,y,r,m=night):
    """A flat brass compass set in the walk, clear of every boot."""
    for rad,t in [(r,.021),(r*.72,.015)]:
        arc('Inlaid ring',(x,y,.008),rad,t,gold,u=X,v=Y,n=30)
    for i in range(16):
        d = X*cos(i*tau/16)+Y*sin(i*tau/16)
        line('Inlaid ray',V((x,y,.008))+d*r*.3,V((x,y,.008))+d*r*(.94 if i%2 else .7),.011,brass,4)
    barrel('Inlaid stone',(x,y,.004),r*.24,.018,m,n=14)


# ---------------------------------------------------------------- the edge
def mix(stops,t):
    for (a,p),(b,q) in zip(stops,stops[1:]):
        if t<=b:
            k = (t-a)/(b-a)
            return ''.join('%02x'%round(int(p[i:i+2],16)*(1-k)+int(q[i:i+2],16)*k) for i in (0,2,4))
    return stops[-1][1]


def sky():
    frame('dusk')
    tones = [(0,'16213f'),(.22,'2e3560'),(.46,'6b4a77'),(.68,'b8616f'),(.86,'ec9364'),(1,'ffd08a')]
    n = 30
    lo,hi = -150,196
    for i in range(n):
        a,b = lo+(hi-lo)*i/n, lo+(hi-lo)*(i+1)/n
        m = col('Dusk '+str(i),mix(tones,max(0,(a+b)/2+24)/218),0,.12)
        mesh('Evening',[scr(-460,b,19),scr(1660,b,19),scr(1660,a,19),scr(-460,a,19)],[(0,1,2,3)],m)
    for i in range(46):
        p = scr(ran(-380,1580),ran(-60,66)**1,18.9)
        kite(p,ran(.02,.045),ran(.03,.07),bone)
    sun = scr(750,150,18.4)
    for r,c,g in [(2.35,'e98a66',.1),(1.92,'f4a56b',.18),(1.52,'ffc67a',.3),(1.2,'ffe6a6',.62)]:
        m = col('Sun '+c,c,0,g)
        disc(sun+F*(2.4-r)*.2,r,m,.02,40)
    # Long evening clouds, cut like paper.
    frame('clouds')
    tint = [col('Cloud '+c,c,0,.1) for c in ('f0a37c','d57b7b','9c5f84','6c4d7d')]
    for px,py,w,h,k in [(95,118,150,8,1),(60,150,210,7,0),(250,170,130,6,0),(410,64,150,9,2),(560,104,84,6,1),
                        (700,42,190,9,2),(915,72,150,8,1),(1000,30,200,10,3),(1120,112,170,8,1),(1165,158,150,6,0),
                        (170,58,170,10,3),(-120,100,200,10,2),(1330,90,200,9,2),(560,150,60,4,0)]:
        pts = []
        steps = 14
        for i in range(steps+1):
            u = i/steps*2-1
            pts.append(scr(px+u*w,py-h*sqrt(max(0,1-u*u))*(1+.45*sin(i*1.9+px)),17.9))
        for i in range(steps,-1,-1):
            u = i/steps*2-1
            pts.append(scr(px+u*w,py+h*.42*sqrt(max(0,1-u*u)),17.9))
        c = V((0,0,0))
        for p in pts: c += p/len(pts)
        mesh('Cloud',[c]+pts,[(0,(i+1)%len(pts)+1,i+1) for i in range(len(pts))],tint[k])


def ridge(n,pts,y,m,base=232):
    top = [scr(px,py,y) for px,py in pts]
    low = [scr(px,base,y) for px,_ in pts]
    k = len(pts)
    mesh(n,low+top,[(i,i+1,k+i+1,k+i) for i in range(k-1)],m)


def headlands():
    frame('far_headlands')
    ridge('Mauve cape',[(-460,96),(-260,112),(-120,104),(20,128),(90,122),(170,150),(262,158),(330,176),(420,181),(470,192)],16.8,
          col('Far cape','8a5878',0,.05))
    ridge('Plum cape',[(-460,120),(-200,140),(-60,132),(60,156),(140,152),(220,172),(300,180),(360,192)],16.2,
          col('Near cape','5b3c66'))
    ridge('East cape',[(838,192),(900,180),(960,176),(1030,158),(1100,150),(1180,128),(1290,116),(1480,92),(1660,84)],16.8,
          col('East cape','85536f',0,.05))
    ridge('East shadow',[(930,193),(1010,184),(1100,172),(1180,152),(1300,146),(1460,120),(1660,112)],16.2,
          col('East shadow','563861'))
    # The seven regions left behind, each a lit window on the headland.
    for px,py in [(70,164),(104,170),(152,168),(190,181),(236,183),(1108,180),(1146,170),(1190,166),(-90,150),(-170,154),(1310,160),(1390,150)]:
        q = scr(px,py,16)
        w = .16
        block('Far house',q,(w*1.7,.1,w*1.5),aubergine)
        barrel('Far roof',q+Z*w*1.1,w*1.35,w*.95,plum,n=4,end=.01)
        kite(q-Y*.08,w*.3,w*.42,fire)


def water():
    frame('tide')
    tones = [(0,'1b3a56'),(.24,'255069'),(.5,'4a6683'),(.72,'8a6482'),(.9,'d07f6d'),(1,'f6b377')]
    n = 24
    lo,hi = 4.3,12.62
    for i in range(n):
        a,b = lo+(hi-lo)*i/n, lo+(hi-lo)*(i+1)/n
        m = col('Tide '+str(i),mix(tones,(i+.5)/n),0,.03)
        mesh('Water',[(-19,a,-1.2),(19,a,-1.2),(19,b,-1.2),(-19,b,-1.2)],[(0,1,2,3)],m)
    glow = [col('Glitter '+c,c,0,.35) for c in ('ffd48a','f9a970','ffe9b4')]
    crest = [col('Wave '+c,c,0,.05) for c in ('6f93a4','a37a93','2c5a74')]
    for i in range(150):
        y = 4.9+7.6*(i/150)**.9
        k = (12.7-y)/8
        if i%3:
            kite((2.5+ran(-1.1,1.1)*(.35+1.15*k),y,-1.185),ran(.12,.4)*(.5+k),.028+.03*k,pick(glow),X,Y)
        kite((ran(-13,13),y,-1.19),ran(.18,.62)*(.45+k),.022+.024*k,pick(crest),X,Y)


def cliffs():
    frame('cliffs')
    for t in sides:
        for j in range(8):
            for i in range(4):
                x = t*(10.75+i*1.5+ran(-.2,.2)+(.32 if j%2 else 0)-(.5 if j<2 else 0))
                p = (x,6.1+ran(-.3,.3)+i*.2,-1.1+j*1.05)
                b = ball('Headland rock',p,(ran(.95,1.3),ran(.7,1.0),ran(.66,.9)),stone[min(4,max(0,i//2+j//3+(1 if j%3==0 else 0)))],7,
                     (ran(-.4,.4),ran(-.3,.3),ran(-.5,.5)))
                b.data.polygons.foreach_set('use_smooth',[False]*len(b.data.polygons))
        for j,(x,z) in enumerate([(10.45,1.6),(10.75,3.5),(11.4,5.2)]):
            p = V((t*x,5.05,z))
            block('Cliff ledge',p-Z*.32,(1.25,.8,.14),oak,.03)
            line('Ledge strut',p-Z*.38+X*t*.5,p-Z*1.0+X*t*.75,.055,walnut,5)
            lamp(p+Z*.12,.86,j<2)
            for i in range(4):
                sweep('Sea thrift',[p+V((t*(.3+.09*i),-.2,-.24)),p+V((t*(.34+.12*i),-.3,.02+.05*i)),p+V((t*(.42+.17*i),-.36,.1))],[.04,.034,.01],pick([jade,leaf]),5)
            nail(p+V((t*.52,-.34,.06)),.075,rose)


def quay():
    frame('quay')
    block('Quay core',(0,-1.2,-.26),(40,11.9,.44),walnut)
    for j in range(-13,9):
        y = .29+j*.56
        for i in range(-6,7):
            x = i*3.05+(j%3-1)*1.02
            block('Deck plank',(x,y,-.05),(3.02,.535,.1),pick(planks))
            for t in sides: nail((x+t*1.4,y,.004),.022,copper)
            if ran(0,1)<.42:
                block('Grain',(x+ran(-1,1),y+ran(-.16,.16),.002),(ran(.3,.9),.018,.004),pick([planks[4],planks[1],cedar]))
    block('Quay edge',(0,4.72,.0),(40,.2,.16),brass)
    block('Quay kerb',(0,4.6,.01),(40,.1,.12),walnut)
    for y in (-.42,-3.02):
        block('Inlaid border',(0,y,.004),(40,.16,.01),ink)
        block('Inlaid brass',(0,y-.1,.006),(40,.028,.012),gold)
        block('Inlaid brass',(0,y+.1,.006),(40,.028,.012),gold)
    for i in range(-27,28):
        kite((i*.6,-.42,.013),.12,.055,amber if i%2 else sea,X,Y)
    for x,m in [(-7,cherry),(-2.35,night),(2.5,teal),(7.4,violet)]: rosette(x,-1.42,.88,m)
    # Bollards and a slack rope mark the far edge without closing the view.
    frame('rail')
    posts = [-11.6,-9.75,-6.1,-4.0,-1.9,1.35,3.95,5.7,8.0,10.4,12.4]
    for x in posts:
        p = V((x,4.55,0))
        barrel('Bollard',p+Z*.33,.15,.66,oak,n=9)
        for z in (.17,.52): barrel('Bollard band',p+Z*z,.172,.07,gold,n=9)
        ball('Bollard cap',p+Z*.68,(.19,.19,.12),copper,9)
    for a,b in zip(posts,posts[1:]):
        pts = [V((a+(b-a)*k/6,4.5,.52-.25*(1-(k/3-1)**2))) for k in range(7)]
        braid('Quay rope',pts,.045,rope)
    for x in (-11.2,-10.1,10.1,11.2):
        p = V((x,-.2+abs(x)*.02,0))
        barrel('Mooring post',p+Z*.6,.2,1.2,oak,n=9)
        for z in (.2,.86,1.1): barrel('Post band',p+Z*z,.225,.09,gold,n=9)
        lamp(p+Z*1.62,1.0,abs(x)<10.5)
        for k in range(3): arc('Coiled rope',p+Z*(.36+.1*k),.24,.05,rope,u=X,v=Y,n=14)


def garland():
    # A line of signal lamps swings from cliff to cliff above the hearing.
    frame('signal_line')
    def h(x): return 15+(x/10.6)**2*-34+22
    pts = [scr(600+60*x,h(x),6.4) for x in [i*1.02-13.26 for i in range(27)]]
    braid('Signal line',pts,.036,rope)
    for i,p in enumerate(pts):
        if i%3==1:
            q = p-Z*.05
            line('Hook',q,q-Z*.1,.02,brass,4)
            barrel('Bulb cap',q-Z*.14,.08,.09,brass,n=7)
            ball('Bulb',q-Z*.26,(.1,.1,.13),fire,8)
        else:
            q = p-Z*.03
            mesh('Pennant',[q-X*.2,q+X*.2,q-Z*.42],[(0,2,1)],[cherry,teal,amber,navy][i%4])


def footings():
    frame('footings')
    for key,(x,y,z,w,d,h,station) in mounts.items():
        if y>4 and not key.endswith(('atlas-the-antlered-moose','fishing-net')): continue
        if key.endswith(('header-drum','extension-chain','mpls-spindle')): continue
        big = z>.2
        rx,ry = w*(.42 if big else .5),d*(.56 if big else .52)
        if key.endswith('fishing-net'):
            block('Low stand',(x,y,z*.5),(w*.96,d*.9,z),night,.02)
            block('Low stand lip',(x,y,z-.02),(w,d*.96,.05),brass)
            continue
        oval('Station drum',(x,y,z*.5-.012),rx*1.05,ry*1.05,z-.024,night,26)
        oval('Station lip',(x,y,z-.028),rx*1.1,ry*1.1,.056,brass,26)
        oval('Station deck',(x,y,z-.004),rx,ry,.03,cedar if big else oak,26)
        if big:
            for i in range(11):
                a = pi+pi*(i+.5)/11
                p = V((x+rx*1.06*cos(a),y+ry*1.06*sin(a),z*.44))
                kite(p,.05,.07,sea if i%2 else amber)
    # One long inspection bench for the three header examples.
    x0,x1 = 1.02,4.2
    block('Bench top',((x0+x1)/2,.92,.44),(x1-x0,.96,.12),cedarlit,.03)
    block('Bench trim',((x0+x1)/2,.43,.44),(x1-x0+.04,.05,.13),gold)
    block('Bench skirt',((x0+x1)/2,.56,.2),(x1-x0-.16,.1,.36),night,.02)
    for i in range(9): kite(((x0+.3)+i*(x1-x0-.6)/8,.5,.2),.07,.1,amber if i%2 else sea)
    for x in (x0+.12,x1-.12): barrel('Bench leg',(x,.6,.2),.09,.4,brass,n=8)


# ---------------------------------------------------------------- docket
def atlas():
    fit('MODEL-atlas-the-antlered-moose')
    for t in sides:
        for y in (-.25,.4):
            line('Leg',(t*.45,y,.12),(t*.42,y,1.2),.2,russet,10,.27)
            barrel('Hoof',(t*.45,y,.1),.23,.2,walnut,n=10,end=.19)
    ball('Barrel chest',(0,.05,1.45),(.93,.68,.82),russet,16)
    ball('Neck',(0,-.18,2.15),(.52,.48,.6),russet,13)
    ball('Head',(0,-.36,2.62),(.55,.5,.56),cedar,15)
    ball('Square muzzle',(0,-.72,2.25),(.5,.36,.33),peach,14)
    for t in sides:
        eye((t*.23,-.78,2.78),.17,jade)
        ball('Nostril',(t*.17,-1.05,2.3),(.06,.04,.075),walnut,7)
        line('Ear',(t*.45,-.2,2.94),(t*.82,-.2,3.0),.12,russet,7,.03)
        sweep('Plank antler',[(t*.3,-.1,3.02),(t*.78,-.08,3.2),(t*1.25,-.05,3.34)],[.09,.12,.07],cedarlit,6)
        for i in range(4):
            x = t*(.55+i*.24)
            line('Tine',(x,-.07,3.13+i*.055),(x+t*.1,-.07,3.52+i*.07),.075,cedarlit,6,.02)


def desk():
    fit('PROP-harbor-hearing-desk')
    block('Desk foot',(0,.05,.1),(2.62,1.1,.2),walnut,.04)
    for t in sides:
        block('Desk cabinet',(t*1.03,.1,.52),(.6,.9,.72),cedar,.04)
        plate((t*1.03,-.38,.52),.4,.46,cedarlit,.05)
        nail((t*1.03-.0,-.44,.52),.05)
    block('Desk core',(0,.2,.52),(1.7,.7,.72),walnut)
    block('Desk top',(0,.02,.92),(2.8,1.14,.1),cedarlit,.025)
    block('Desk edge',(0,-.55,.92),(2.84,.05,.12),gold)
    # Twenty-three empty hooks. The tags below answer to the live docket.
    p = V((0,.3,1.45))
    plate(p,2.74,1.0,gold,.1,.03)
    plate(p+F*.05,2.62,.89,night,.06,.02)
    for i in range(23):
        q = hook(i)
        disc(q,.082,ink,.03,10)
        ring(q+F*.02,.078,.012,brass,10)
        line('Hook',q+F*.03,at(q,0,.045,.075),.013,gold,4)
    block('Charter slot',(.98,-.12,.985),(.6,.36,.05),ink)
    block('Charter mouth',(.98,-.3,.99),(.64,.03,.07),gold)
    block('Ledger',(-.3,-.16,1.0),(1.0,.5,.06),cherry,.01)
    for t in sides: block('Page',(-.3+t*.235,-.16,1.04),(.45,.44,.03),cream,.01)
    for i in range(4):
        for t in sides: block('Entry',(-.3+t*.235,-.02-i*.09,1.06),(.33-.05*(i%2),.018,.006),slate)
    line('Quill',(.33,-.2,1.05),(.52,.02,1.42),.026,greylit,5,.008)
    barrel('Inkwell',(.33,-.2,1.02),.075,.13,night,n=9)


def hook(i):
    """Eight, eight and seven, in O01 to O23 reading order."""
    row,column = divmod(i,8)
    return at((0,.3,1.45),(column-3.5+(.5 if row==2 else 0))*.31,.27-row*.27,.09)


def evidence():
    base = spot('PROP-harbor-hearing-desk')
    for i in range(23):
        frame('proof_%02d'%(i+1),base+hook(i),replaceWith='spec007:PROP-harbor-hearing-desk',
              cue='o%02d'%(i+1),value='true',effect='reveal')
        m = [amber,sea,peach][i//8]
        plate(F*.07-U*.012,.2,.19,m,.03,.0)
        nail(at(o,0,.055,.1),.022,ink)
        line('Mark',at(o,-.05,-.035,.095),at(o,.05,-.035,.095),.014,ink,4)
    # The first signature sits upright beside the hooks, before the verdict.
    frame('accord_ribbon',base+V((.98,-.12,1.2)),replaceWith='spec007:PROP-harbor-hearing-desk',
          cue='accord',value='true',effect='reveal')
    plate(o,.5,.36,cream,.04)
    for i in range(2): plate(at(o,-.04,.08-i*.09,.03),.3-.08*i,.025,slate,.02,0)
    disc(at(o,.15,-.11,.03),.075,teal,.04,10)
    # The dark lamp over the docket is lit when nothing is outstanding.
    frame('docket_lamp',base+V((-1.6,.62,0)))
    line('Lamp post',(0,0,0),(0,0,2.1),.045,brass)
    sweep('Lamp arm',[(0,0,2.05),(.03,0,2.24),(.22,0,2.32),(.38,0,2.22)],.034,brass)
    lamp((.38,0,1.92),.6,False,icedim)
    frame('docket_ready',base+V((-1.22,.62,1.92)),cue='ready',value='true',effect='reveal')
    barrel('Lit globe',-Z*.01,.135,.27,fire,n=8)
    nail((-.04,-.13,.04),.05,white)
    for i in range(8):
        a = tau*i/8
        line('Ready ray',at(o,.21*cos(a),.21*sin(a),.1),at(o,.31*cos(a),.31*sin(a),.1),.014,glint,4)


def closure():
    fit('PROP-closure-seal-chest')
    block('Chest foot',(0,0,.06),(1.42,.92,.12),walnut,.02)
    block('Cedar chest',(0,0,.42),(1.36,.86,.64),cedar,.04)
    block('Paper bed',(0,-.02,.75),(1.2,.7,.05),ink)
    for t in sides:
        block('Strap',(t*.45,-.01,.42),(.13,.9,.66),brass,.015)
        for z in (.22,.62): nail((t*.45,-.46,z),.035,glint)
    plate((0,-.46,.45),.42,.34,gold)
    star((0,-.52,.45),.15,cherry)
    also('PROP-closure-seal-chest','chest_lid',cue='filed',value='true',effect='raise',by=.52)
    block('Lid',(0,.02,.84),(1.44,.92,.14),cedarlit,.05)
    barrel('Lid crown',(0,.02,.9),.3,1.36,cedar,X,12).scale.z = .5
    for t in sides: block('Lid strap',(t*.45,.01,.92),(.14,.8,.2),brass,.03)
    disc((0,-.42,.93),.13,gold,.06,12)
    also('PROP-closure-seal-chest','chest_report',cue='filed',value='true',effect='reveal',exposure=1.2)
    p = V((0,-.1,1.0))
    plate(p,1.02,.5,cream,.05,.01)
    for i in range(3): plate(at(p,-.12,.15-.1*i,.035),.62-.12*i,.028,slate,.02,0)
    disc(at(p,.34,-.1,.05),.13,wax,.06,12)
    star(at(p,.34,-.1,.09),.09,glint)


def witness():
    # The Hall’s return press. This copy keeps the die, guides and blank pad.
    fit('PROP-return-witness-press')
    for z,r,h,m in [(.12,1.04,.24,ink),(.28,1.02,.08,brass),(.39,.91,.18,teal)]:
        barrel('Witness stand',(0,0,z),r,h,m,n=18)
    block('Witness pad',(0,-.28,.5),(1.0,.8,.06),cream,.02)
    for t in sides:
        p = V((t*.7,.05,1.2))
        barrel('Guide',p,.1,1.55,brass,n=10)
        for z in (.58,-.62): barrel('Collar',p+Z*z,.15,.14,gold,n=10)
    block('Crosshead',(0,.04,1.93),(1.82,.5,.24),teal,.05)
    barrel('Plunger',(0,0,1.62),.16,1.1,oak,n=10)
    p = V((0,-.12,1.36))
    disc(p,.36,red,.16,20)
    ring(p+F*.09,.34,.035,gold,20)
    sweep('Return arrow',[at(p,x,z,.11) for x,z in [(-.2,.06),(.11,.06),(.18,.02),(.18,-.11),(.11,-.15),(-.05,-.15)]],.034,cream,5)
    sweep('Return tip',[at(p,x,z,.11) for x,z in [(-.06,.17),(-.21,.06),(-.06,-.05)]],.034,cream,5)
    line('Handle',(-.48,0,2.2),(.6,0,2.2),.065,gold)
    ball('Grip',(.64,0,2.2),.11,red,9)
    # An impression appears only when M itself observed the reply.
    also('PROP-return-witness-press','reply_impression',cue='reply',value='true',effect='reveal')
    p = V((0,-.42,.6))
    disc(p,.21,sea,.05,16)
    stamp(p+F*.05,'OK',.2,ink)


# ---------------------------------------------------------------- router
def router():
    frame('last_router',(-2.36,2.25,0))
    oval('Router drum',(0,0,.17),1.17,.82,.34,night,26)
    oval('Router lip',(0,0,.35),1.22,.86,.06,gold,26)
    for i in range(11):
        a = pi+pi*(i+.5)/11
        kite((1.19*cos(a),.84*sin(a),.18),.055,.085,sea if i%2 else amber)
    block('Console foot',(0,.1,.58),(1.7,.8,.44),oak,.05)
    block('Console',(0,.05,.86),(2.1,1.02,.16),cedarlit,.04)
    # The slanted chart has a torn hole for Gary and two roads marked Harbor.
    p = V((0,.32,1.62))
    plate(p,2.16,1.42,brass,.1,.03)
    plate(p+F*.055,2.02,1.28,cream,.05,.012)
    for t in sides:
        barrel('Chart roller',at(p,t*1.08,0,.03),.075,1.5,gold,U,9)
        ball('Roller cap',at(p,t*1.08,.78,.03),.1,copper,8)
    for path,m in [([(-.86,-.3),(-.58,-.06),(-.62,.26),(-.3,.5)],copper),([(.3,.5),(.62,.4),(.66,.02),(.86,-.22)],aqua)]:
        pts = [at(p,x,z,.09) for x,z in path]
        for a,b in zip(pts,pts[1:]):
            for k in range(3):
                u,v = a.lerp(b,(k+.12)/3),a.lerp(b,(k+.72)/3)
                line('Dotted road',u,v,.024,m,4)
        for q in (pts[0],pts[-1]): disc(q,.062,m,.04,9)
    gary(p)
    # The compass router has four cut arrows and a lit prediction needle.
    q = V((0,-.5,1.0))
    dial(q,.42,night)
    for i in range(4):
        a = i*pi/2
        d = X*cos(a)+U*sin(a)
        line('Route arrow',q+F*.1+d*.12,q+F*.1+d*.3,.03,glint,5)
        line('Arrow tip',q+F*.1+d*.24,q+F*.1+d*.37,.075,glint,4,.004)
    disc(q+F*.1,.09,wax,.05,10)
    for t in sides:
        for j in range(3): nail((t*(.52+.17*j),-.5,.89),.045,[red,amber,jade][j])
    # The two prefix lengths of the incident point along their own roads.
    for t,word,m in [(-1,'/24',teal),(1,'/25',cherry)]:
        q = at(p,t*.62,.87,.06)
        line('Sign post',at(q,0,-.24,-.03),at(q,0,.0,-.03),.035,gold,6)
        mesh('Sign arm',[at(q,x*t,h) for x,h in [(-.4,-.15),(.36,-.15),(.54,0),(.36,.15),(-.4,.15)]],
             [(0,1,2,3,4) if t>0 else (4,3,2,1,0)],m)
        stamp(q+F*.05-X*t*.03,word,.21,cream,.74,.09)


def gary(p):
    """Gary has no registered W24 model. His bust belongs to the chart."""
    q = at(p,0,-.04,.08)
    points = [at(q,(.5+.06*sin(i*5))*cos(i*tau/16),(.46+.05*cos(i*3))*sin(i*tau/16),0) for i in range(16)]
    mesh('Torn hole',[q]+points,[(0,i+1,(i+1)%16+1) for i in range(16)],ink)
    for i in range(16):
        if i%2: continue
        a = points[i]
        mesh('Paper curl',[points[i-1],a+(a-q)*.28+F*.09,points[(i+1)%16]],[(0,1,2)],bone)
    olive = col('Tortoise','93b765')
    pale = col('Tortoise cheek','c9d78e')
    line('Neck',at(q,0,-.36,.02),at(q,0,.0,.24),.21,olive,10,.25)
    ball('Gary head',at(q,0,.13,.33),(.4,.34,.35),olive,15)
    ball('Gary muzzle',at(q,0,-.03,.5),(.31,.24,.2),pale,13)
    for t in sides:
        eye(at(q,t*.17,.22,.58),.125,brass)
        nail(at(q,t*.065,.03,.73),.022,walnut)
    sweep('Gary smile',[at(q,x,z,.72) for x,z in [(-.17,-.05),(0,-.1),(.17,-.05)]],.017,walnut)
    oval('Gateway cap',at(q,0,.36,.29),.35,.31,.13,teal,14)
    oval('Cap brim',at(q,0,.3,.33),.41,.37,.045,gold,14)
    disc(at(q,0,.37,.62),.085,red,.05,10)


def salvage():
    frame('salvage_pier',(-.78,5.7,.7))
    block('Pier deck',(0,0,-.07),(1.62,.96,.13),oak,.02)
    block('Pier trim',(0,-.49,-.07),(1.64,.04,.14),gold)
    for t in sides:
        line('Pier pile',(t*.62,-.3,-1.9),(t*.62,-.3,-.1),.09,walnut,8)
        line('Pier brace',(t*.62,-.34,-1.0),(-t*.62,-.34,-.2),.04,oak,5)
    fit('PROP-summary-salvage-crane')
    block('Crane foot',(-.42,.1,.08),(.56,.56,.16),iron,.03)
    line('Crane mast',(-.42,.1,.1),(-.42,.1,1.78),.075,brass,8)
    line('Crane jib',(-.5,.1,1.7),(.52,.05,1.86),.06,gold,7)
    line('Crane stay',(-.42,.1,1.1),(.2,.07,1.8),.035,copper,5)
    line('Crane rope',(.46,0,1.84),(.46,0,1.42),.02,rope,4)
    arc('Crane hook',(.46,-.02,1.34),.075,.024,steel,-pi/2,pi,X,U,n=9)
    q = V((.3,-.05,.95))
    mesh('Chart sail',[at(q,x,z) for x,z in [(-.42,-.32),(.42,-.38),(.4,.3),(-.36,.34)]],[(0,1,2,3)],cream)
    for x in (-.2,.04,.26): line('Sail grid',at(q,x,-.3,.03),at(q,x,.29,.03),.011,aqua,4)
    for z in (-.14,.1): line('Sail grid',at(q,-.37,z,.03),at(q,.38,z,.03),.011,aqua,4)
    for x in (-.32,.36): line('Sail line',at(q,x,.32,0),V((.46,-.02,1.32)),.014,rope,4)
    block('Discard chute',(.3,-.12,.2),(.8,.42,.36),night,.03)
    block('Open mouth',(.3,-.14,.385),(.64,.28,.02),ink)
    ring((.3,-.35,.2),.1,.024,gold,10)


def net():
    fit('PROP-leak-fishing-net')
    p = V((0,.12,.44))
    plate(p,1.84,.76,oak,.06,.02)
    plate(p+F*.035,1.74,.67,aqua,.03)
    for i in range(6): line('Chart grid',at(p,-.75+i*.3,-.32,.06),at(p,-.75+i*.3,.32,.06),.013,cream,4)
    for i in range(3): line('Chart grid',at(p,-.86,-.22+i*.22,.06),at(p,.86,-.22+i*.22,.06),.013,cream,4)
    # A finer mesh covers half of the original block, still attached to it.
    q = at(p,.38,-.02,.1)
    for i in range(7):
        line('Fine net',at(q,-.4+i*.133,-.28),at(q,-.4+i*.133,.27),.012,red,4)
        line('Fine net',at(q,-.42,-.27+i*.09),at(q,.42,-.27+i*.09),.012,red,4)
    sweep('Net hem',[at(q,x,z,.02) for x,z in [(-.43,.29),(.43,.29),(.45,-.3),(-.43,-.3)]],.028,rope,5,True)
    for t in sides: ball('Cork float',at(q,t*.43,.3,.05),.07,copper,8)


def origin():
    fit('PROP-origin-inspection-lantern')
    barrel('Lantern foot',(0,0,.07),.36,.14,iron,n=14)
    barrel('Lantern neck',(0,0,.22),.1,.22,brass,n=9)
    p = V((0,0,.72))
    block('Lantern body',p,(.66,.58,.72),night,.06)
    for t in sides:
        block('Shutter',p+V((t*.38,-.16,0)),(.05,.34,.62),copper,.01,(0,0,t*.5))
        for z in (-.2,.2): nail(p+V((t*.34,-.3,z)),.03)
    barrel('Lantern vent',p+Z*.44,.28,.2,brass,n=10,end=.12)
    arc('Lantern bail',p+Z*.42,.2,.028,gold,0,pi,X,Z,12)
    q = p-Y*.31
    disc(q,.25,gold,.08,18)
    disc(q+F*.05,.2,amber,.04,18)
    # The aperture stops at 24. The brighter seal is a separate check.
    plate(q+F*.09,.36,.1,ink,.02,0)
    star(at(q,0,0,.11),.13,wax)
    plate((0,-.35,.33),.42,.17,cream)
    stamp((0,-.41,.33),'24',.13,ink)


def funnel():
    fit('PROP-discard-funnel')
    for z,r,end,h,m in [(.164,.389,.312,.316,brass),(.57,.312,1.102,.585,slate),(.917,1.128,1.123,.113,bone),(.982,.933,.93,.022,ink)]:
        barrel('Stone funnel',(0,0,z),r,h,m,n=22,end=end).scale.y = .559
    for t in sides:
        sweep('Narrow bypass',[(t*.46,.49,1.047),(t*1.106,.269,1.141),(t*1.125,-.184,.899),(t*.754,-.433,.371)],.07,brass,6)
    for i in range(9):
        a = pi+pi*(i+.5)/9
        kite((.74*cos(a),.415*sin(a)-.02,.6),.05,.08,amber if i%2 else sea)
    dial((0,-.36,.42),.17,ink)
    stamp((0,-.45,.42),'0',.19,cream)


# ---------------------------------------------------------------- count
def count():
    # His perch is a cargo spar run out from the west cliff.
    frame('west_spar',(0,0,0))
    a,b = V((-12.6,6.8,4.1)),V((-3.4,6.8,5.02))
    line('Cargo spar',a,b,.13,oak,9,.07)
    for k in (.52,.68,.82,.93): barrel('Spar band',a.lerp(b,k),.155-.05*k,.11,gold,b-a,9)
    line('Spar stay',V((-11.5,6.8,6.2)),a.lerp(b,.8),.03,rope,5)
    fit('MODEL-count-downula')
    for t in sides:
        line('Hooked foot',(t*.2,0,1.67),(t*.17,0,2.36),.075,copper,6)
        ball('Folded wing',(t*.38,0,1.35),(.52,.45,.88),grape,15,(0,-t*.37,0))
        sweep('Wing spar',[(t*.72,-.13,.8),(t*1.06,-.15,1.62),(t*.66,-.25,2.04),(t*.3,-.4,1.8)],[.05,.1,.06,.035],cherry,7)
        for j in range(2):
            sweep('Wing rib',[(t*(.34+.2*j),-.42,1.82-.1*j),(t*(.4+.24*j),-.46,1.4),(t*(.3+.22*j),-.42,.98)],.022,rose,5)
        line('Hook ear',(t*.38,-.05,.52),(t*.6,-.05,.05),.18,cherry,7,.03)
    p = V((0,-.2,.79))
    ball('Velvet face',p,(.62,.47,.58),plum,16)
    ball('Heart mask',at(p,0,-.06,.24),(.46,.28,.36),peach,13)
    for t in sides: eye(at(p,t*.23,-.06,.46),.17,brass)
    ball('Nose',at(p,0,.15,.5),(.1,.07,.08),cherry,8)
    sweep('Upside smile',[at(p,x,z,.5) for x,z in [(-.17,.23),(0,.29),(.17,.23)]],.018,ink)
    for t in sides: line('Fang',at(p,t*.1,.27,.5),at(p,t*.09,.4,.5),.035,cream,5,.006)
    dial((0,-.45,1.62),.17,cherry)
    # A ring of candles below his ears counts one at a time.
    frame('candle_ring',spot('MODEL-count-downula',0,-.1,-.18))
    for t in sides: line('Ring chain',(t*.92,0,.06),(t*.62,.1,.86),.018,gold,4)
    arc('Candle hoop',(0,0,.04),1.0,.05,brass,u=X,v=Y*.55,n=24)
    for i in range(7):
        a = pi*(i+.5)/7+pi
        candle((1.0*cos(a),.55*sin(a),.05),.82)
    light('Candle hoop glow',(0,-.7,.5),1.1)


def sounding():
    fit('PROP-trace-sounding-line')
    line('Sounding yard',(-.42,0,1.26),(.42,0,1.26),.045,oak,7)
    for t in sides: ball('Yard cap',(t*.44,0,1.26),.07,gold,8)
    # Three knots: bell, bare gap, bell. Nothing explains the quiet knot.
    for i,x in enumerate((-.27,0,.27)):
        z = .5-.16*(i%2)
        line('Trace rope',(x,0,1.25),(x,0,z),.022,rope,5)
        arc('Trace loop',(x,-.01,z-.09),.085,.024,rope,u=X,v=U,n=12)
        if i!=1:
            revolve('Trace bell',(x,-.01,z-.4),[(0,.13),(.04,.12),(.13,.075),(.2,.05),(.22,.012)],gold,10)
            nail((x,-.05,z-.42),.035,copper)
            nail((x,-.03,.92),.05,glint)
        else:
            sweep('Unknown star',[at((x,-.04,.88),.0,k,.04) for k in (-.07,.07)],.015,sea)
            for a in (.5,-.5): line('Unknown star',at((x,-.04,.88),-.07,-a*.08,.04),at((x,-.04,.88),.07,a*.08,.04),.015,sea,4)


def echo():
    fit('MODEL-echo-the-bat')
    p = V((0,0,.72))
    for t in sides:
        pts = [at(p,t*x,z) for x,z in [(.213,.084),(.684,.503),(1.359,.345),(1.032,.06),(.938,-.289),(.629,-.161),(.477,-.393),(.235,-.123)]]
        mesh('Scallop',pts,[(0,1,3),(1,2,3),(0,3,5),(3,4,5),(0,5,6),(0,6,7)],oak)
        braid('Leading edge',pts[:3],.034,gold)
        for j in (0,4,6): line('Bat finger',pts[1],pts[j],.027,amber)
        line('Swept ear',p+X*t*.236+U*.26,p+X*t*.488+U*.472,.112,sand,8,.036)
        line('Fork tine',at(p,t*.095,-.293),at(p,t*.095,-.519),.03,aqua)
    line('Fork yoke',at(p,-.095,-.519),at(p,.095,-.519),.033,aqua)
    line('Fork stem',at(p,0,-.519),at(p,0,-.669),.05,aqua)
    ball('Sand coat',p,(.417,.318,.347),sand,14)
    for t in sides: eye(at(p,t*.167,.046,.279),.118,brass)
    nail(at(p,0,-.097,.348),.07,walnut)
    sweep('Echo smile',[at(p,x,z,.33) for x,z in [(-.1,-.17),(0,-.205),(.1,-.17)]],.015,walnut)


# ---------------------------------------------------------------- quarter
def quartermaster():
    fit('MODEL-the-quartermaster')
    # Webbed feet braced apart on the deck.
    for t in sides:
        for j in (-1,0,1):
            line('Webbed toe',(t*.42,-.12,.08),(t*.42+j*.2+t*.05,-.62,.045),.07,brass,6,.035)
        mesh('Web',[(t*.42,-.12,.09),(t*.42-.2+t*.05,-.6,.055),(t*.42+t*.05,-.63,.055),(t*.42+.2+t*.05,-.6,.055)],[(0,1,2),(0,2,3)],gold)
        line('Shank',(t*.42,-.08,.08),(t*.38,0,.46),.085,brass,7)
    # Broad deck coat, blown open to a cream shirt front.
    revolve('Deck coat',(0,.02,.34),[(0,.98),(.06,1.04),(.32,.96),(.8,.8),(1.2,.64),(1.45,.47),(1.52,.3)],coat,20)
    revolve('Coat hem',(0,.02,.34),[(.0,1.03),(.05,1.075),(.13,1.05),(.17,1.0)],gold,20)
    ball('Shirt front',(0,-.44,1.18),(.47,.34,.72),greylit,14)
    for t in sides:
        pts = [(t*.12,-.72,1.78),(t*.42,-.8,1.42),(t*.5,-.92,.86),(t*.36,-1.06,.42)]
        sweep('Coat lapel',pts,[.09,.13,.11,.08],coatlit,6)
        braid('Lapel cord',[V(p)-Y*.1 for p in pts],.026,glint)
        for j in range(3): nail((t*.24,-.84-.05*j,1.38-.27*j),.055,gold)
        ball('Epaulette',(t*.62,-.05,1.7),(.27,.27,.13),gold,12)
        for j in range(4):
            line('Fringe',(t*(.5+.09*j),-.25,1.66),(t*(.52+.1*j),-.29,1.5),.022,glint,4)
    # Left wing lifts a spyglass, right wing holds the ship’s wheel cane.
    sweep('Left sleeve',[(-.6,-.05,1.62),(-1.05,-.2,1.32),(-1.16,-.5,1.12)],[.26,.23,.17],coat,10)
    sweep('Right sleeve',[(.6,-.05,1.62),(1.03,-.22,1.28),(1.2,-.46,1.22)],[.26,.23,.17],coat,10)
    for t,p in [(-1,V((-1.16,-.5,1.12))),(1,V((1.2,-.46,1.22)))]:
        ball('Cuff',p,(.21,.2,.13),gold,10)
        for j in range(4):
            tip = p+V((t*(-.02+.09*j),-.16,.26-.1*j)) if t<0 else p+V((.06+.05*j,-.2,.16-.12*j))
            line('Flight feather',p,tip,.085,[grey,greydark][j%2],6,.03)
    a,b = V((-1.27,-.72,1.66)),V((-1.17,-.72,1.0))
    line('Spyglass',a,b,.12,cherry,10,.075)
    barrel('Spyglass lip',a,.14,.06,gold,b-a,10)
    barrel('Spyglass band',a.lerp(b,.5),.118,.05,glint,b-a,10)
    p = V((1.24,-.62,1.86))
    line('Cane',(1.24,-.6,.04),p,.05,cedarlit,7)
    ring(p,.27,.05,cedarlit,18)
    ring(p,.17,.022,gold,14)
    for i in range(8):
        d = X*cos(i*tau/8)+U*sin(i*tau/8)
        line('Wheel spoke',p+d*.06,p+d*.4,.026,oak,5)
        nail(p+d*.41,.043,gold)
    disc(p,.08,gold,.09,10)
    # Salt-grey head, heavy brow, long hooked bill.
    ball('Neck ruff',(0,-.1,1.92),(.5,.44,.24),greylit,14)
    ball('Head',(0,-.14,2.3),(.53,.48,.47),grey,17)
    for t in sides:
        ball('Cheek',(t*.24,-.38,2.15),(.26,.2,.21),greylit,11)
        eye((t*.225,-.56,2.38),.165,teal,-.08,greydark)
        ball('Feather brow',at((t*.24,-.56,2.38),0,.235,.03),(.19,.08,.035),greydark,8,(0,-t*.24,0))
    beak = [(-.02,-.5,2.17),(-.26,-.84,2.12),(-.62,-1.02,2.1),(-.92,-1.09,2.04),(-1.04,-1.1,1.9),(-.98,-1.1,1.79)]
    sweep('Upper bill',beak,[.2,.165,.13,.105,.075,.02],bill,11)
    sweep('Lower bill',[(-.03,-.52,2.03),(-.27,-.82,1.99),(-.6,-.98,1.98),(-.86,-1.05,1.96)],[.12,.1,.075,.03],billshade,9)
    sweep('Tube nostril',[(-.2,-.93,2.25),(-.42,-1.05,2.225)],.035,billshade,6)
    sweep('Bill hook',[(-.9,-1.13,2.1),(-1.05,-1.14,1.92),(-.99,-1.13,1.77)],[.075,.075,.02],cherry,8)
    # Navy cap with a broad peak and a brass compass badge.
    revolve('Cap band',(0,-.12,2.66),[(0,.5),(.12,.52),(.16,.54)],night,18)
    revolve('Cap crown',(0,-.1,2.8),[(0,.55),(.1,.66),(.2,.62),(.27,.4),(.29,.02)],navy,18)
    braid('Cap cord',[(.52*cos(pi+pi*i/12),-.12+.52*sin(pi+pi*i/12),2.69) for i in range(13)],.033,glint)
    oval('Cap peak',(0,-.5,2.66),.44,.3,.05,ink,16)
    dial((0,-.72,2.87),.135,cherry,gold,14)
    star((0,-.81,2.87),.1,glint)


def bench():
    fit('PROP-ipv4-header-drum')
    for t in sides: block('Drum cradle',(t*.34,0,.12),(.1,.62,.24),oak,.02)
    barrel('Header drum',(0,0,.42),.33,.72,cedar,X,14)
    for i,x in enumerate((-.33,-.11,.11,.33)): barrel('Field ring',(x,0,.42),.345,.06,gold if i%3 else brass,X,14)
    for t in (0,1): block('End stave',(.42+.05*t,0,.42),(.1,.38-.1*t,.38-.1*t),cedarlit,.02)
    plate((0,-.33,.47),.5,.28,cream)
    stamp((0,-.39,.47),'4',.22,cherry)
    fit('PROP-ipv6-extension-chain')
    mesh('Crystal prow',[(-.55,0,.38),(-.2,-.24,.2),(-.2,-.24,.6),(-.2,.24,.6),(-.2,.24,.2)],[(0,1,2),(0,2,3),(0,3,4),(0,4,1),(1,4,3,2)],sea)
    plate((-.12,-.22,.42),.3,.34,teal)
    stamp((-.12,-.29,.42),'6',.22,cream) if '6' in strokes else None
    for i in range(3):
        x = .13+i*.19
        plate((x,-.1,.4),.13,.3-.04*i,[amber,peach,aqua][i],.2)
        if i<2: ring((x+.095,-.16,.4),.05,.016,steel,8)
    line('Terminal pole',(.53,-.05,.1),(.53,-.05,.82),.024,brass,5)
    mesh('Terminal flag',[(.53,-.07,.82),(.53,-.07,.6),(.3,-.09,.71)],[(0,2,1)],red)
    block('Chain bed',(0,0,.09),(1.08,.5,.14),night,.03)
    fit('PROP-mpls-spindle')
    barrel('Spindle foot',(0,0,.06),.34,.12,night,n=14)
    line('Spindle axle',(0,0,.1),(0,0,.92),.045,brass,8)
    for i,m in enumerate((cherry,amber,teal)): barrel('Label collar',(0,0,.24+i*.2),.27-.025*i,.15,m,n=12)
    ball('Spindle cap',(0,0,.92),.07,gold,8)
    plate((0,-.31,.24),.2,.12,cream)
    star((0,-.36,.24),.05,cherry)


def hatch():
    fit('PROP-service-hatch')
    block('Hatch coaming',(0,.05,.34),(.84,.84,.62),oak,.04)
    p = V((0,-.02,.86))
    disc(p,.42,brass,.14,20)
    disc(p+F*.08,.35,teal,.06,20)
    disc(p+F*.12,.19,ink,.04,14)
    ring(p+F*.14,.2,.026,gold,14)
    for i in range(3): line('Grille',at(p,-.12+i*.12,-.13,.16),at(p,-.12+i*.12,.13,.16),.013,steel,4)
    # The outer latch and the speaking tube are deliberately separate.
    line('Outer latch',at(p,.3,-.22,.17),at(p,.3,.2,.17),.034,red,6)
    nail(at(p,.3,.22,.17),.055)
    sweep('Speaking tube',[(-.3,-.38,.2),(-.4,-.42,.5),(-.4,-.3,1.02),(-.26,-.3,1.16)],[.05,.05,.05,.09],copper,8)


def sending():
    # Outward signal. The folded pennant opens on a sent letter seen at H.
    fit('PROP-outward-buoy')
    oval('Buoy float',(0,0,.12),.66,.48,.24,iron,20)
    oval('Buoy ring',(0,0,.27),.6,.44,.1,rope,20)
    for i in range(5):
        lo,hi = .52-.085*i,.52-.085*(i+1)
        barrel('Buoy cone',(0,0,.48+.33*i),lo,.33,red if i%2==0 else bone,n=16,end=hi)
    for z in (.33,1.98): barrel('Buoy band',(0,0,z),.16 if z>1 else .55,.07,gold,n=16)
    line('Buoy mast',(0,0,1.95),(0,0,2.9),.038,brass,7)
    line('Folded pennant',(.06,-.02,2.3),(.06,-.02,2.8),.065,amber,6,.03)
    also('PROP-outward-buoy','buoy_letter',cue='out',value='true',effect='raise',by=.62)
    letter((-.02,-.52,1.24),.72)
    frame('out_light',spot('PROP-outward-buoy'),cue='out',value='true',effect='reveal')
    ball('Buoy lamp',(0,0,2.86),(.13,.13,.17),fire,10)
    nail((-.03,-.12,2.9),.055,white)
    for i in range(10):
        a = tau*i/10
        line('Outward ray',at((0,0,2.86),.21*cos(a),.21*sin(a)),at((0,0,2.86),(.34+.08*(i%2))*cos(a),(.34+.08*(i%2))*sin(a)),.018,glint,4)
    mesh('Open pennant',[(.04,-.03,2.72),(.04,-.03,2.4),(.86,-.05,2.56)],[(0,1,2)],amber)
    for i in range(3):
        arc('Outward wake',(0,-.2,.02),.85+.27*i,.022,glint,-pi*.86,-pi*.14,X,Y*.5,n=16)


def replying():
    fit('PROP-reply-lighthouse')
    for i in range(9):
        a = tau*i/9
        b = ball('Light rock',(.62*cos(a),.42*sin(a),.02),(.32,.3,.22),blocks[i%4],6)
    revolve('Light tower',(0,0,.1),[(0,.56),(.1,.55),(.6,.47),(1.2,.4),(1.42,.42)],bone,16)
    for z in (.36,.98): revolve('Red band',(0,0,.1),[(z-.12,.545-.13*z),(z+.14,.51-.13*z)],red,16)
    plate((0,-.56,.42),.24,.38,walnut)
    barrel('Light gallery',(0,0,1.56),.6,.1,iron,n=16)
    for i in range(9):
        a = pi+pi*i/8
        line('Gallery post',(.56*cos(a),.56*sin(a),1.6),(.56*cos(a),.56*sin(a),1.8),.018,gold,4)
    arc('Gallery rail',(0,0,1.8),.56,.024,gold,u=X,v=Y,n=22)
    barrel('Dark lens',(0,0,1.92),.3,.56,icedim,n=12)
    for i in range(6):
        a = pi+pi*i/5
        line('Lens slot',(.32*cos(a),.32*sin(a),1.64),(.32*cos(a),.32*sin(a),2.2),.028,iron,5)
    revolve('Light roof',(0,0,2.2),[(0,.5),(.06,.5),(.34,.12),(.4,.05)],cherry,14)
    line('Vane post',(0,0,2.55),(0,0,2.78),.024,gold,5)
    also('PROP-reply-lighthouse','return_vane',cue='reply',value='true',effect='turn',by=.62)
    # The hinge lies on the seaward side. The vane rises toward the sender.
    line('Return vane',(-.05,-.42,1.66),(-.78,-.5,1.28),.045,brass,6)
    mesh('Vane blade',[at((-.78,-.52,1.28),x,z) for x,z in [(-.12,-.02),(.18,-.12),(.3,.16),(.04,.2)]],[(0,1,2,3)],amber)
    frame('reply_light',spot('PROP-reply-lighthouse'),cue='reply',value='true',effect='reveal')
    barrel('Lit lens',(0,0,1.92),.335,.52,ice,n=12)
    ball('Lens heart',(0,-.3,1.94),(.14,.1,.18),white,10)
    c = V((0,.1,1.92))
    for i,(a,w,m) in enumerate([(3.28,.05,ice),(3.12,.08,sea),(2.95,.045,ice),(3.45,.035,sea)]):
        d,s = X*cos(a)+U*sin(a),-X*sin(a)+U*cos(a)
        mesh('Return beam',[c+d*.42-s*.04,c+d*(3.4-.35*i)-s*w*2.2,c+d*(3.4-.35*i)+s*w*2.2,c+d*.42+s*.04],[(3,2,1,0)],m)
    for i in range(9):
        a = -.62+i*.4
        d = X*cos(a)+U*sin(a)
        line('Reply ray',c+d*.5,c+d*(.7+.1*(i%2)),.022,ice,4)
    light('Reply glow',(-.4,-.9,1.9),1.2).data.color = (.45,.95,1)


# ---------------------------------------------------------------- pair
def pair():
    key = 'spec002:ASSET-CH02'
    used.add(key)
    frame('arp_seal',mounts[key][:3],replaceWith=key)
    # A study of the Quay registrar. Play loads the original Iron City rig.
    ball('Seal body',(0,.05,.72),(.78,.6,.74),sealskin,16)
    ball('Seal bib',(0,-.42,.66),(.5,.26,.52),bone,13)
    ball('Seal head',(0,-.14,1.52),(.53,.48,.47),sealskin,16)
    for t in sides:
        sweep('Flipper',[(t*.6,-.1,.9),(t*.98,-.34,.7),(t*1.16,-.5,.44)],[.18,.15,.07],slate,8)
        ball('Tail flipper',(t*.42,-.42,.08),(.36,.26,.08),slate,9)
        ball('Whisker pad',(t*.13,-.6,1.36),(.17,.13,.13),bone,10)
        eye((t*.21,-.52,1.62),.14,brass)
        for j in range(3):
            braid('Whisker',[(t*.24,-.68,1.38-j*.05),(t*.52,-.68,1.4-j*.08),(t*.72,-.6,1.37-j*.12)],.011,cream)
    ball('Seal nose',(0,-.72,1.44),(.09,.06,.065),ink,8)
    oval('Registrar band',(0,-.12,1.9),.47,.42,.14,night,16)
    oval('Registrar cap',(0,-.1,2.05),.56,.5,.2,teal,16)
    dial((0,-.58,1.98),.115,red)
    sweep('Red scarf',[(-.42,-.36,1.2),(0,-.56,1.08),(.42,-.36,1.2)],.085,red,7)
    # Her beach chair is folded by the link and hides no lookup.
    frame('folded_chair',(5.2,2.5,0))
    for t in (0,1):
        line('Folded frame',(.0+.16*t,0,.04),(.2+.12*t,.1,1.5),.035,gold,5)
    for i in range(6):
        plate((.12+.028*i,-.05,.36+i*.16),.36,.15,red if i%2 else cream,.03,0)
    narwhal()
    # The last link: H is one cable away for both neighbors.
    frame('last_link',(7.5,.86,0))
    for x in (-.52,.52):
        barrel('Link post',(x,0,.26),.075,.52,oak,n=8)
        ball('Link insulator',(x,0,.56),.09,gold,8)
    braid('Last link',[(-.52,0,.56),(-.26,-.02,.46),(0,-.02,.42),(.26,-.02,.46),(.52,0,.56)],.034,copper)
    dial((0,-.05,.62),.27,night)
    stamp((0,-.14,.62),'H',.27,cream)


def narwhal():
    fit('MODEL-nadia-the-narwhal')
    oval('Tide basin',(0,0,.16),1.14,.68,.32,teal,24)
    oval('Basin lip',(0,0,.32),1.2,.72,.07,gold,24)
    oval('Basin water',(0,0,.345),1.08,.62,.03,aqua,24)
    for r in (.5,.8): arc('Basin ripple',(0,-.1,.37),r,.016,sea,u=X,v=Y*.55,n=24)
    sweep('Rising back',[(.52,.18,.36),(.44,.1,.8),(.16,.02,1.18),(-.05,-.06,1.32)],[.36,.5,.56,.5],moon,16)
    ball('Moonlit head',(-.06,-.1,1.38),(.66,.55,.55),moon,18)
    ball('Moonlit chin',(-.08,-.3,1.16),(.55,.42,.4),moonlit,15)
    ball('Moonlit bib',(.1,-.3,.72),(.46,.38,.46),moonlit,14)
    for t in sides:
        eye((-.08+t*.26,-.56,1.48),.155,violet)
        nail((-.08+t*.4,-.6,1.27),.055,rose)
        q = V((.06+t*.5,-.34,.86))
        fan = [q]+[q+V((t*(.2+.42*sin(a)),-.06,-.36*cos(a)+.12)) for a in (.1,.5,.9,1.3,1.7)]
        mesh('Pleated fin',fan,[(0,i,i+1) if t>0 else (0,i+1,i) for i in range(1,5)],violet)
        for p in fan[1:]: line('Fin rib',q,p,.02,sea,4)
        braid('Fin hem',fan[1:],.024,sea)
    sweep('Nadia smile',[(-.27,-.74,1.2),(-.08,-.78,1.12),(.12,-.74,1.2)],.018,navy)
    a,b = V((-.12,-.36,1.8)),V((-.62,-.44,2.46))
    line('Helix tusk',a,b,.1,bone,10,.012)
    d = (b-a).normalized()
    s = d.cross(F).normalized()
    pts = []
    for i in range(41):
        k = i/40
        r = .104*(1-k)+.012
        pts.append(a.lerp(b,k)+(s*cos(k*tau*4)+F*sin(k*tau*4))*r)
    sweep('Tusk helix',pts,.018,gold,4)
    nail(b,.05,glint)
    ring(a,.11,.03,gold,12)
    sweep('Tail stock',[(.52,.2,.36),(.92,.12,.6),(1.02,.05,1.0)],[.3,.17,.09],moon,10)
    for t in sides:
        q = V((1.02,.05,1.02))
        mesh('Fluke',[q,q+V((t*.3-.02,-.04,.36)),q+V((t*.12,-.03,.18))],[(0,1,2) if t>0 else (0,2,1)],violet)
        line('Fluke edge',q,q+V((t*.3-.02,-.05,.36)),.026,sea,4)
    for i in range(5): ball('Pearl bubble',(.78+.08*sin(i*2),-.3,1.36+.17*i),.075-.009*i,sea,8)


# ---------------------------------------------------------------- ship
def future():
    """A closed voyage. Furled sails, no gangway, unlit ports, a barred boom."""
    frame('future_ship',(7.18,12.4,-1.2))
    k = .92
    deck = [(-1.72,.52),(-1.3,.34),(.92,.34),(1.5,.56)]
    keel = [(-1.34,-.1),(-1.1,-.1),(1.02,-.1),(1.2,-.1)]
    v = [V((x*k,-.2,z*k)) for x,z in keel+deck]
    mesh('Hull',v,[(0,1,5,4),(1,2,6,5),(2,3,7,6)],hull)
    braid('Ship rail',[p-Y*.03 for p in v[4:]],.036,rail)
    braid('Ship wale',[p.lerp(q,.45)-Y*.03 for p,q in zip(v[4:],v[:4])],.022,rail)
    for i in range(7): disc((-.95*k+.3*k*i,-.23,.17*k),.045,spar,.02,8)
    block('Stern house',(-1.28*k,0,.6*k),(.56*k,.3,.42*k),hull,.02)
    block('Stern lid',(-1.28*k,0,.83*k),(.64*k,.34,.05),rail)
    line('Bowsprit',(1.36*k,-.1,.5*k),(2.06*k,-.1,.86*k),.032,spar,6,.015)
    for x,h in [(-.86,1.5),(.04,1.82),(.86,1.42)]:
        line('Bare mast',(x*k,0,.3*k),(x*k,0,(h+.3)*k),.036,spar,7,.018)
        for j,w in [(.92,.34),(.6,.46)]:
            z = (h*j+.28)*k
            line('Yard',((x-w)*k,-.05,z),((x+w)*k,-.05,z),.022,spar,5)
            sweep('Furled sail',[((x+u*w*.94)*k,-.08,z-.055) for u in (-1,-.5,0,.5,1)],[.03,.06,.07,.06,.03],sail,7)
            for u in (-.6,-.2,.2,.6): arc('Sail tie',((x+u*w)*k,-.08,z-.055),.07,.012,spar,u=Y,v=Z,n=8)
    for a,b in [((-1.5,.86),(-.86,1.74)),((-.86,1.74),(.04,2.06)),((.04,2.06),(.86,1.66)),((.86,1.66),(2.02,.86))]:
        line('Standing rigging',(a[0]*k,.02,a[1]*k),(b[0]*k,.02,b[1]*k),.011,spar,4)
    # The harbor boom is part of the room. It is always shut.
    frame('harbor_boom',(7.3,10.75,-1.2))
    for x in (-1.72,1.78):
        barrel('Boom pile',(x,0,.5),.11,1.0,oak,n=8)
        barrel('Boom band',(x,0,.86),.135,.08,gold,n=8)
        ball('Boom lamp',(x,0,1.1),(.09,.09,.12),red,8)
        barrel('Boom cap',(x,0,1.22),.1,.05,brass,n=8)
    for t in sides:
        pts = [V((-1.72+3.5*i/8,-.03,.5-.12*t*(1-(i/4-1)**2))) for i in range(9)]
        for i,p in enumerate(pts): ball('Boom link',p,(.09,.04,.055),brass if i%2 else iron,7)
        braid('Boom chain',pts,.025,iron)
    p = V((0,-.12,.42))
    plate(p,2.0,.46,gold,.07,.02)
    plate(p+F*.045,1.9,.37,night,.04,.01)
    stamp(p+F*.09,'FUTURE',.25,cream,.92,.085)


def breakwater():
    fit('PROP-backbone-breakwater')
    for i in range(7):
        if i==3: continue
        x = -1.68+i*.56
        block('Slate block',(x,ran(-.03,.03),.26),(.5,.66,.56+.06*(i%3)),pick(blocks),.045)
        block('Block foot',(x,-.05,.03),(.54,.76,.14),blocks[2],.02)
        ring((x,-.36,.32),.085,.024,iron,10)
    for i in (0,1,4,5):
        x = -1.4+i*.56
        line('Iron tie',(x-.18,-.4,.3),(x+.18,-.4,.3),.03,iron,5)
    for t in sides:
        # One unfastened ring on each side of the missing block.
        ring((t*.2,-.42,.13),.07,.02,copper,10)
    fit('PROP-future-cargo-sling')
    line('Sling davit',(.6,.1,-.8),(.6,.1,1.8),.06,brass,7)
    sweep('Davit arm',[(.6,.1,1.76),(.5,.08,1.98),(.2,.02,2.04),(0,0,2.0)],[.06,.06,.05,.04],brass,7)
    line('Sling rope',(0,0,2.0),(0,0,1.66),.026,rope,5)
    ring((0,-.02,1.62),.07,.022,gold,10)
    for t in sides:
        line('Sling leg',(0,0,1.58),(t*.56,-.05,1.24),.026,rope,5)
        line('Sling edge',(t*.6,-.1,1.24),(t*.5,-.1,.14),.03,rope,5)
    for z in (1.24,.14): line('Sling bar',(-.62,-.08,z),(.62,-.08,z),.042,oak,6)
    for i in range(6):
        line('Sling mesh',(-.56+i*.2,-.06,.16),(-.36+i*.2 if i<5 else .56,-.06,1.22),.013,ropeshade,4)
        line('Sling mesh',(.56-i*.2,-.06,.16),(.36-i*.2 if i<5 else -.56,-.06,1.22),.013,ropeshade,4)
    for x,z,m in parcels(): block('Sealed bundle',(x,-.12,z),(.36,.3,.32),m,.04)
    x,z = gap()
    sweep('Empty pocket',[at((x,-.2,z),a*.17,b*.15,.06) for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]],.02,red,5,True)


def parcels():
    # Two rows of pockets. The second pocket is empty in every state.
    return [(-.36,.96,cedarlit),(.36,.96,cedar),(-.19,.42,cedar),(.24,.42,cedarlit)]


def gap():
    return 0,.96


def cargo_numbers():
    frame('cargo_numbers',spot('PROP-future-cargo-sling'),replaceWith='spec007:PROP-future-cargo-sling',
          cue='signed',value='true',effect='reveal')
    for (x,z,_),word in zip(parcels(),'1343'):
        p = V((x,-.29,z))
        plate(p,.29,.27,cream,.03,0)
        stamp(p+F*.03,word,.23,cherry,w=.11)
    x,z = gap()
    stamp((x,-.3,z),'?',.22,glint,w=.09)


# ---------------------------------------------------------------- verdicts
def yard():
    """Every ending flies from the same signal yard over the Quartermaster."""
    frame('signal_yard')
    for x in (1.2,4.2):
        line('Signal mast',(x,5.05,0),(x,5.05,4.98),.055,oak,8,.04)
        for z in (.7,2.6,4.86): barrel('Mast band',(x,5.05,z),.082,.08,gold,n=8)
    line('Signal yard',(1.02,5.05,4.86),(4.38,5.05,4.86),.05,oak,8)
    for x in (1.6,2.05,3.35,3.8):
        barrel('Idle pulley',(x,4.99,4.76),.07,.05,brass,Y,10)
    frame('idle_flags',cue='signed',value='true',effect='retire')
    for x,m in [(1.6,cherry),(2.05,amber),(3.35,teal),(3.8,bone)]:
        line('Rolled signal',(x,4.98,4.7),(x,4.98,4.32),.07,m,7,.045)
        arc('Signal tie',(x,4.98,4.52),.075,.013,rope,u=X,v=Y,n=9)
    # A wax bar crosses the console once the hearing is closed.
    frame('hearing_closed',(-2.36,1.36,.52),cue='signed',value='true',effect='reveal')
    plate(o,1.5,.26,cherry,.06)
    plate(F*.035,1.42,.19,wax,.03)
    for t in sides: line('Closing ribbon',at(o,t*.7,0,.05),at(o,t*.86,-.2,.02),.05,cherry,5,.02)
    disc(F*.07,.17,gold,.07,14)
    star(F*.12,.13,cherry)
    # The Invitation is granted by any signature, including Closure.
    frame('invitation',spot('MODEL-the-quartermaster',.0,-1.28,.86),cue='signed',value='true',effect='reveal')
    plate(o,.72,.46,gold,.05)
    plate(F*.03,.65,.39,cream,.03)
    star(at(o,0,.03,.06),.14,teal)
    for t in sides: line('Invitation rule',at(o,t*.12,-.14,.05),at(o,t*.27,-.14,.05),.013,cherry,4)


EMBLEM = V((2.95,4.75,3.78))


def backing(m,edge=gold):
    for x in (-.62,.62): line('Halyard',at(o,x,.62,-.04),at(o,x,.9,-.1),.018,rope,4)
    plate(-F*.03,2.36,1.38,edge,.08,.05)
    plate(F*.02,2.24,1.26,m,.06,.03)


def long_road():
    frame('verdict_road',EMBLEM,cue='verdict',value='road',effect='reveal',exposure=1.18)
    backing(night)
    # The road book. Initials in the margin stand beside a tended lamp.
    for t in sides:
        plate(at(o,t*.5,-.08,.07),.94,.9,cream,.05)
        line('Book edge',at(o,t*.98,-.53,.08),at(o,t*.98,.37,.08),.025,copper,4)
    line('Book spine',at(o,0,-.53,.1),at(o,0,.37,.1),.034,cherry,6)
    road = [(-.82,-.4),(-.5,-.24),(-.58,0),(-.16,.1),(.14,-.12),(.42,.02),(.38,.22),(.78,.3)]
    pts = [at(o,x,z,.12) for x,z in road]
    braid('Tracked road',pts,.045,copper)
    for i in (0,2,4,7): disc(pts[i]+F*.02,.075,cherry if i<7 else teal,.05,10)
    for i,x in enumerate((-.86,-.72,.6,.74,.88)):
        line('Keeper initial',at(o,x,-.4+(.36 if i<2 else 0),.12),at(o,x+.06,-.28+(.36 if i<2 else 0),.12),.015,ink,4)
    lamp(at(o,0,.58,.12),.52)
    # The night watch. One lamp for each keeper along the seawall.
    frame('night_watch',(0,4.55,0),cue='verdict',value='road',effect='reveal')
    for x in (-9.75,-6.1,-4.0,-1.9,1.35,3.95,5.7,8.0,10.4):
        p = V((x,-.02,.74))
        line('Watch bracket',p,p+Z*.3,.04,brass,5)
        lamp(p+Z*.66,.92,False)
        for i in range(6):
            a = tau*i/6
            line('Watch ray',at(p+Z*.66,.31*cos(a),.34*sin(a),.1),at(p+Z*.66,.45*cos(a),.48*sin(a),.1),.018,glint,4)


def living():
    frame('verdict_living',EMBLEM,cue='verdict',value='living',effect='reveal')
    backing(jade)
    # Three hills, one broken road and the branch that grew around it.
    line('Lost road',at(o,-.86,-.2,.07),at(o,-.26,-.2,.07),.05,brass,5)
    line('Lost road',at(o,.26,-.2,.07),at(o,.86,-.2,.07),.05,brass,5)
    for t in sides: line('Broken end',at(o,t*.2,-.3,.08),at(o,t*.3,-.1,.08),.03,red,4)
    grow = [(-.86,-.2),(-.62,.02),(-.4,.3),(0,.44),(.4,.3),(.62,.02),(.86,-.2)]
    sweep('Living road',[at(o,x,z,.12) for x,z in grow],.055,leaflit,7)
    for i,(x,z) in enumerate(grow):
        for t in sides:
            q = at(o,x,z,.13)
            d = X*(.12*t)+U*(.1+.03*(i%2))
            mesh('Road leaf',[q,q+d*.5+X*.05*t-U*.03,q+d*1.15,q+d*.5-X*.05*t+U*.05],[(0,1,2,3) if t>0 else (3,2,1,0)],leaf)
    for x in (-.86,.86): disc(at(o,x,-.2,.12),.105,glint,.06,12)
    stamp(at(o,0,.02,.1),'2',.01,cream) if False else None
    disc(at(o,0,.44,.17),.09,white,.05,10)
    # The same growth spans the missing breakwater block and Atlas’s antlers.
    frame('living_breakwater',spot('PROP-backbone-breakwater'),cue='verdict',value='living',effect='reveal')
    vine([(-1.8,-.5,.46),(-1.1,-.52,.62),(-.46,-.54,.74),(0,-.56,.96),(.46,-.54,.74),(1.1,-.52,.66),(1.8,-.5,.5)],.085)
    frame('antler_path',spot('MODEL-atlas-the-antlered-moose'),cue='verdict',value='living',effect='reveal')
    vine([(-1.35,-.62,3.2),(-.95,-.66,3.52),(-.4,-.7,3.42),(0,-.72,3.66),(.42,-.7,3.42),(.95,-.66,3.5),(1.35,-.62,3.2)],.06)


def vine(pts,r):
    sweep('Living bridge',pts,r,leaflit,7)
    for i,p in enumerate(pts):
        p = V(p)
        for t in sides:
            d = X*(.25*t)+U*.19
            mesh('Bridge leaf',[p,p+d*.55-U*.06,p+d,p+d*.45+U*.06],[(0,1,2,3) if t>0 else (3,2,1,0)],leaf)
        nail(p+F*.09,.05,white if i%2 else glint)


def worlds():
    frame('verdict_worlds',EMBLEM,cue='globe',value='true',effect='reveal')
    # The binding stays open beneath the globe that rose from it.
    for x in (-.62,.62): line('Halyard',at(o,x,.62,-.04),at(o,x,.9,-.1),.018,rope,4)
    for t in sides:
        plate(at(o,t*.62,-.5,.0),1.18,.42,cherry,.07,.02)
        plate(at(o,t*.6,-.46,.05),1.08,.36,cream,.05,.01)
        for i in range(3): line('Atlas line',at(o,t*.86,-.36-i*.09,.09),at(o,t*1.06,-.36-i*.09,.09),.011,slate,4)
    p = at(o,0,.06,.3)
    ball('Living globe',p,(.62,.5,.62),aqua,24)
    for pts in [[(-.42,.18),(-.2,.36),(.02,.26),(-.06,.04),(-.3,-.02)],[(.12,.02),(.36,.16),(.46,-.06),(.28,-.34),(.08,-.22)],[(-.26,-.26),(-.06,-.3),(-.1,-.48),(-.26,-.42)]]:
        def on(x,z): return p+X*x+U*z+F*(sqrt(max(0,.64**2-x*x-z*z))*.82+.02)
        c = (sum(a for a,_ in pts)/len(pts),sum(b for _,b in pts)/len(pts))
        mesh('Living land',[on(*c)]+[on(*q) for q in pts],[(0,(i+1)%len(pts)+1,i+1) for i in range(len(pts))],leaf)
    # Two address families circle the same world and meet at one last hop.
    for a,m in [(.42,amber),(-.42,ice)]:
        u = X*cos(a)+U*sin(a)
        v = F*.72+(U*cos(a)-X*sin(a))*.22
        arc('Family orbit',p,.86,.036,m,pi*1.0,pi*2.0,u,-v,n=24)
        arc('Family orbit',p-F*.1,.86,.026,m,0,pi,u,-v,n=20)
    disc(at(p,0,-.17,.72),.1,white,.05,12)
    for t,m in [(-1,amber),(1,ice)]:
        q = at(p,t*.92,0,.1)
        disc(q,.17,night,.06,14)
        ring(q+F*.03,.17,.024,m,14)
        stamp(q+F*.06,'4' if t<0 else '6',.2,m,w=.1)
    # The pair’s ribbons finally touch at the last link.
    frame('joined_families',(7.5,.7,1.18),cue='globe',value='true',effect='reveal')
    sweep('IPv4 ribbon',[(-1.0,.1,.24),(-.62,0,.4),(-.3,-.04,.18),(0,-.05,.16)],.05,amber,6)
    sweep('IPv6 ribbon',[(1.0,.1,.24),(.62,0,.4),(.3,-.04,.18),(0,-.05,.16)],.05,ice,6)
    disc((0,-.12,.16),.16,gold,.07,14)
    star((0,-.18,.16),.15,white)


def filed():
    frame('verdict_closure',EMBLEM,cue='filed',value='true',effect='reveal',exposure=1.4)
    backing(cherry)
    # A complete report shows its route, its blank and where to begin again.
    plate(at(o,0,0,.06),1.96,1.02,cream,.05)
    for t in sides: barrel('Scroll roller',at(o,t*1.02,0,.09),.07,1.18,gold,U,9)
    for i in range(2): plate(at(o,-.3+.1*i,.36-i*.1,.1),1.1-.3*i,.035,slate,.02,0)
    row = [(-.76,'M'),(-.26,'G'),(.76,'H')]
    line('Known road',at(o,-.66,-.02,.11),at(o,-.36,-.02,.11),.03,teal,5)
    for x,c in row:
        disc(at(o,x,-.02,.11),.135,teal if c!='H' else slate,.05,14)
        stamp(at(o,x,-.02,.15),c,.15,cream,w=.09)
    # The gap is drawn as a gap. A small watch lamp marks its near edge.
    for i in range(3): line('Unverified road',at(o,.02+i*.2,-.02,.11),at(o,.09+i*.2,-.02,.11),.022,red,4)
    sweep('Blank with a reason',[at(o,x,z,.12) for x,z in [(-.04,-.17),(.56,-.17),(.56,.14),(-.04,.14)]],.02,gold,5,True)
    disc(at(o,.62,-.36,.12),.17,gold,.07,16)
    star(at(o,.62,-.36,.17),.14,wax)
    for i in range(3): plate(at(o,-.42,-.27-i*.075,.1),.8-.16*i,.026,slate,.02,0)
    frame('filing_watch',spot('PROP-harbor-hearing-desk'),cue='filed',value='true',effect='reveal')
    # Seven steady lamps attend the desk, as many as any delivered letter gets.
    for x,y,z in [(-3.1,.55,0),(-1.62,-.58,0),(1.55,-.42,0)]:
        p = V((x,y,z-.14))
        barrel('Filing stand',p+Z*.05,.2,.1,brass,n=10)
        line('Filing pole',p,p+Z*1.18,.035,brass,6)
        lamp(p+Z*1.44,.7,x==-1.62)
    for i,x in enumerate((-1.2,-.62,.06,.62)):
        candle((x,-.44,.98),.66)
    q = V((-.3,-.2,1.1))
    plate(q,.8,.4,cream,.03)
    disc(at(q,.24,-.06,.03),.09,gold,.04,12)
    star(at(q,.24,-.06,.06),.075,wax)


def harbor():
    marks((-.1,-1.3),{
        'router':(-1.42,-1.18,459,507,-1.85,2.1,1.42,3.5,3.7),
        'docket':(-5.55,-1.2,180,507,-6.55,2.9,1.72,6.3,5.3),
        'count':(-4.28,-1.12,440,175,-3.55,6.8,2.42,5.3,3.0),
        'pair':(7.5,-1.24,1044,507,7.45,1.8,1.24,4.9,2.6),
        'quarter':(4.2,-1.16,750,507,2.7,4.0,2.05,5.7,5.2),
        'ship':(9.3,-1.08,1035,62,7.95,9.6,-.05,3.9,2.7),
    },mounts)
    sky(); headlands(); water(); cliffs(); quay(); garland(); footings()
    future(); breakwater(); cargo_numbers()
    replying(); sending(); yard()
    atlas(); desk(); evidence(); closure(); witness()
    router(); salvage(); net(); origin(); funnel()
    count(); sounding(); echo()
    quartermaster(); bench(); hatch(); pair()
    long_road(); living(); worlds(); filed()


strokes['6'] = '24 04 00 20 22 02'
harbor()
assert used == set(mounts), sorted(used ^ set(mounts))
save(samples=4 if '--quick' in args else 20, world=(.42,.36,.42), softboxes=[
    ((-4,-6,9),(-1,3,1),1500,7,(1,.84,.66)),
    ((8,-2,7),(4,2,2),900,6,(.62,.82,1)),
    ((3,13,6),(2,18,1),1500,8,(1,.8,.62)),
    ((-9,-3,4),(-7,2,2),470,3,(.75,.76,1))])
