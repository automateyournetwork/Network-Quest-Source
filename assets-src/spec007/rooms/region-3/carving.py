# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Tools for the silver web, cork terraces, alpine trail and lapis courts.
Original Forest artwork CC BY 4.0. No external meshes, fonts or textures.
"""
from math import sin, cos, pi, asin, tau, sqrt
from pathlib import Path
from random import Random
import sys
import json
from model import (begin, col, barrel, ball, arc, line, sweep, save, marks, block,
                   mesh, frame, V, X, Y, Z, F, U, S, C, sides, light, ZERO)

room = sys.argv[sys.argv.index('--')+1]
assert room in ('W09','W10','W11','W12')
mounts = json.loads(Path(__file__).with_name('mounts.json').read_text())[room]
recorded = set()
rng = Random(21600+int(room[1:]))
pick, ran = rng.choice, rng.uniform
scene = begin(room)
tilt = (-asin(S), 0, 0)

def paints(name,codes):
    return [col(name+' '+str(i+1),c) for i,c in enumerate(codes.split())]

night = col('Night sky','122037')
ink = col('Blue ink','122c37')
void = col('Crushed berry','281827')
coal = col('Velvet','100f20')
bark = col('Spalted maple','542e2e')
root = col('Knotted bark','392933')
cedar = col('Cedar','9a4728')
wood = col('Peeled sapwood','d98444')
brass = col('Bronze fittings','bb6b29',.51)
gold = col('Soft gold','ffb548',.44,.08)
gleam = col('Sun tipped','ffe88d',.27,.35)
glow = col('Acorn lantern','ffcf58',.14,1.79)
cream = col('Wicker','ffebba')
pearl = col('Letter paper','fff7df',.04,.21)
white = col('Glint','fffff0',.02,.88)
lilac = col('Thistledown','b598e2')
violet = col('Purple damask','69346d')
wine = col('Throne damask','8e2034')
scarlet = col('Red wax','db3829')
apricot = col('Dried fruit','ff8533')
peach = col('Peach','ffb579')
silver = col('Moon silver','bad7e3',.44)
silk = col('Silver thread','cefcff',.31,.66)
turquoise = col('Glowing resin','65ffe2',.22,.48)
surf = col('Surf','58bfb7')
aqua = col('Deep water','1e828b',.33)
jade = col('Polished jade','0a695f',.12)
pine = col('Under the canopy','133934')
fern = col('Forest fern','427a53')
bud = col('Green gold','b4bb63')
pollen = col('Dry pollen','e6dc9d')
moss = col('Moss','739e46')
leaf = col('Paddle leaf','49964c')
canopy = [pine,fern,moss,bud,leaf]
planks = paints('Heartwood','78352d 8d4732 804035 984f36 a75a36 773739 83483c')
stone = paints('Cold slate','523f50 65566b 665261 594f60 748089 77656c')
dune = paints('Wind-cut sandstone','c8814a e0a05e cf8b50 b66944 e1a65f f3b86f')
slate = col('Deep slate','3b3749')
terra = col('Weathered clay','984128')

def at(x,py,y):
    """Compose in metres across the stage and projected pixels down the plate."""
    return V((x,y,(424.8-24*y-py)/(60*C)))

def front(p,x=0,z=0,d=0):
    return V(p)+X*x+U*z+F*d

def fit(name,model=False,**data):
    key = 'spec007:'+('MODEL-' if model else 'PROP-')+name
    assert key in mounts and key not in recorded, key
    recorded.add(key)
    return frame('study_'+name.replace('-','_'),mounts[key][:3],replaceWith=key,**data)

def near(slug,p,w,h,person=False):
    key = 'spec007:'+('CHAR-' if person else 'PROP-')+slug
    return frame('near_'+slug.replace('-','_'),p,nearby=key,size=[w,h])

def oval(p,rx,ry,h,m,n=16,end=1):
    barrel('Turned wood',p,rx,h,m,n=n,end=rx*end).scale.y = ry/rx

def pad(key,kind):
    x,y,z,w,d,h,_ = mounts[key]
    # All contacts have a fixed structural support. The detachable study can
    # be removed in its entirety without leaving the cast suspended in air.
    if kind=='temple':
        for f,j,m in [(1,1,dune[3]),(.96,.91,dune[1]),(.99,.33,jade),(1,.21,gold),(.97,.132,dune[5])]:
            block('Plinth',(x,y,z-j*z/2),(w*f,d*f,z*j),m,min(.035,.29*z*j))
    elif kind=='slate':
        for i in range(3):
            oval((x,y,(i+.5)*z/3),w*(.56-i*.018),d*(.57-i*.02),z/3+.005,pick(stone),9,.97)
        oval((x,y,z-.03),w*.52,d*.52,.06,wood,11)
    else:
        if z>.65:
            oval((x,y,z*.39),w*.29,d*.31,z*.79,bark,10,1.27)
            for i in sides:
                line('Branched bracket',(x,y,0),(x+i*w*.41,y,z-.21),min(.19,d*.2),cedar,7,.099)
        height = min(z,.62)
        for i,f,j,m in [(0,1,.85,root),(1,.96,.75,cedar),(2,.98,.32,gold),(3,1,.2,wood)]:
            oval((x,y,z-height*j/2-.008*(3-i)),w*.526*f,d*.56*f,height*j,m,18)
    if z>.31 and kind=='wood':
        for i in range(-3,4):
            a=i*.443
            p=V((x+w*.51*sin(a),y-d*.546*cos(a),z-.213))
            block('Lozenge',p,(.083,.054,.083),gold if i%2 else turquoise,0,(0,.785,a))
    oval((x,y,z+.004),w*.414,d*.42,.009,root if kind!='temple' else terra)

def platforms(kind):
    frame('structural_contacts')
    for key in mounts:
        pad(key,kind)

def seal(p,r,m=jade,sides=8):
    p=V(p)
    barrel('Rolled lip',p,r,.048,gold,F,16)
    barrel('Enamel',p+F*.032,r*.86,.04,m,F,16)
    for i in range(sides):
        q=p+F*.058
        a=tau*i/sides
        line('Raised ray',q,q+r*(.72 if i%2==0 else .44)*(X*cos(a)+U*sin(a)),r*.155,gleam,4,.004)
    ball('Rivet',p+F*.082,r*.121,cream,6)

def card(p,w,h,m=ink):
    p=V(p)
    for i,(trim,c) in enumerate([(.10,void),(.057,gold),(0,m)]):
        block('Raised panel',p+F*(.038*i),(w+trim,.065,h+trim),c,.023,tilt)
    return p+F*.122

def needle(p,a,r,m=gleam):
    p=V(p)
    v=X*sin(a)+U*cos(a)
    line('Needle',p-v*r*.32,p+v*r,.063*r,m,5,.013*r)
    ball('Stabiliser',p+F*.025,.086*r,gold,7)

def disk(p,r,m=ink):
    p=V(p)
    for i,(f,c) in enumerate([(1,brass),(.94,gold),(.84,m)]):
        barrel('Inset dial',p+.036*i*F,r*f,.059,c,F,22)
    return p+F*.105

# Cut relief type. Strokes are native geometry, readable from the Hall camera.
alphabet={
    'A':['002440','1131'],
    'B':['0004344332220200','0232413000'],
    'C':['443404003040'],
    'D':['00042443312000'],
    'E':['44040040','0232'],
    'F':['000444','0232'],
    'I':['042444','2420','0040'],
    'L':['040040'],
    'N':['00044044'],
    'Q':['010314344341301001','2140'],
    'R':['00043443423202','2240'],
    'U':['040110304144'],
    # Rounder and wider than the 0, with no corner like the D and no tail like the Q.
    'O':[[(2+2.25*sin(tau*i/12),2+2*cos(tau*i/12)) for i in range(13)]],
    'X':['0044','0440'],
    'Y':['042244','2220'],
    'Z':['04440040'],
    '0':['010314344341301001'],
    '1':['032420','0040'],
    '2':['031434434232010040'],
    '3':['0434432202','22413000'],
    '4':['040242','3430'],
    '5':['44040232413000'],
    '6':['3414011040413202'],
    '7':['044420'],
    '8':['12223243341403120110304132'],
    '9':['42220203143443413000'],
}
def carve(p,text,h,m=white,weight=.064):
    for j,c in enumerate(text):
        q=V(p)+X*(j-(len(text)-1)*.5)*h
        for stroke in alphabet[c]:
            # A stroke is a string of 0–4 grid pairs, or a list of finer points.
            if isinstance(stroke,str):
                stroke=[(int(a),int(b)) for a,b in zip(stroke[::2],stroke[1::2])]
            points=[front(q,(a-2)*h*.176,(b-2)*h*.25) for a,b in stroke]
            for a,b in zip(points,points[1:]):
                if (a-b).length>.0001:
                    line('Incised '+c,a,b,weight*h,m,6)

def packet(p,k=1,skin=jade):
    """A three-section, folded brass envelope with the series NQ motif."""
    p=V(p)
    top=card(p,1.65*k,.84*k,skin)
    for i in sides:
        for z in sides:
            line('Envelope fold',front(top,i*.77*k,z*.36*k),top,.028*k,gleam,5)
        block('Clasp',front(top,i*.70*k,0,.028),(.112*k,.058,.61*k),scarlet if i<0 else turquoise,.015,tilt)
    q=card(top+F*.055,.97*k,.58*k,night)
    carve(q,'NQ',.41*k,white)
    for i in sides:
        for j in sides:
            ball('Rose nail',front(top,.774*k*i,.343*k*j,.066),.033*k,gold,6)

def eyes(p,spacing=.22,r=.19,offset=.022):
    for s in sides:
        q=V(p)+X*spacing*s
        ball('Porcelain eye',q,(r*.94,r*.65,r*1.06),pearl,12,tilt)
        pupil=q+F*r*.51+X*(offset-s*.034*r)
        ball('Chestnut iris',pupil,(r*.67,r*.33,r*.75),bark,10,tilt)
        ball('Pupil',pupil+F*r*.12,(r*.56,r*.32,r*.65),coal,10,tilt)
        ball('Catchlight',front(pupil,-.20*r,.23*r,.45*r),r*.191,white,7)
        ball('Catchlight',front(pupil,.22*r,-.16*r,.45*r),r*.11,silk,6)

def smile(p,w):
    sweep('Little smile',[front(p,w*i/2,.045*i*i*w) for i in range(-2,3)],.024,void,5)

def lantern(p,k=1):
    p=V(p)
    for a,r,h,c in [(-.34,.064,.14,gold),(-.24,.16,.08,brass),(-.16,.24,.08,gold),(.181,.25,.09,gold),(.26,.216,.12,bark),(.35,.09,.1,brass)]:
        barrel('Lamp housing',p+Z*a*k,r*k,h*k,c,n=8)
    ball('Resin flame',p,(.186*k,.186*k,.29*k),glow,8)
    for s in sides:
        line('Lantern strut',p+X*s*.164*k-Z*.155*k,p+X*s*.164*k+Z*.18*k,.018*k,brass)
    light('Amber resin',p-F*.13,k*.45)

def blade(p,v,r,m,vein=False):
    """Folded leaf with a central keel."""
    p,v=V(p),V(v)
    span=F.cross(v).normalized()*r
    q=p+v*.48
    mesh('Veined leaf',[p,q+span,p+v,q-span,q+F*.72*r],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],m)
    if vein: line('Midrib',p,q+F*.75*r,r*.059,pollen,4,.009)

def tuft(p,k=1,colors=canopy):
    for j in range(8):
        a=j*.43-.04
        length=ran(.55,1)*k
        blade(p,(X*cos(a)+U*sin(a)+F*ran(-.4,.3))*length,length*ran(.095,.22),pick(colors),j%4==1)

def vine(a,b,down,m=fern):
    a,b=V(a),V(b)
    pts=[]
    for k in range(17):
        t=k/16
        p=a.lerp(b,t)-U*down*4*t*(1-t)
        pts.append(p)
        if k%2:
            v=U*ran(-.49,-.19)+X*ran(-.34,.34)
            blade(p,v,.117,pick([moss,bud,fern,leaf]))
    sweep('Hanging vine',pts,.033,m,5)

def floor(kind):
    frame('promenade')
    desert=kind=='temple'
    high=kind=='slate'
    block('Continuous footway',(0,.6,-.335),(37,15,.53),root)
    groups=dune if desert else stone if high else planks
    for j in range(15):
        y=5.5-.79*j
        for i in range(-5,5):
            x=(i*3.7+1.85*(j%2))
            block('Flagstone' if high or desert else 'Bow planking',(x,y,-.09),
                  (3.683,.785,.18),pick(groups),.027)
            if abs(x)>12: continue
            for s in sides:
                if not desert:
                    barrel('Stud',(x+1.72*s,y,.003),.039,.014,gold if not high else silver,n=6)
                line('Grain',(x+s*.89,y+.25*s,.003),(x+s*1.54,y+.211*s,.003),
                     .012,terra if desert else slate if high else root,4,.002)
    inlay=jade if desert else ink if high else pine
    for i,(y,w,m) in enumerate([(-2.73,.39,inlay),(-2.53,.047,gold),(-2.95,.054,gold),(-.37,.033,brass),(-4.72,.12,gold),(-4.46,.31,inlay)]):
        block('Inlaid course',(0,y,.014),(32,w,.025),m)
    for i in range(-25,26):
        block('Diamond',(i*.52,-2.737,.031),(.14,.14,.018),gold if i%2 else turquoise,0,(0,0,.785))
    if kind=='wood':
        for i in range(-4,5):
            p=V((3.64*i,-1.363,.012))
            for j in range(14):
                a=tau*j/14
                v=cos(a)*X+sin(a)*Y
                line('Bearing',p+.42*v,p+(1.38 if j%2==0 else .91)*v,.041,brass,4,.002)
            for r,m in [(.33,ink),(.397,gold),(1.01,brass),(1.29,brass)]:
                arc('Survey ring',p,r,.018,m,n=26)
            oval(p+Z*.002,.284,.284,.014,jade,8)
    if not desert:
        for i in sides:
            for j in range(9):
                tuft((i*(9.96+.75*j),ran(-4.42,-3.71),0),ran(.78,1.31))

def tree_edges(wide=False):
    frame('hanging_forest')
    for s in sides:
        def q(x,py,y=5.47):return at(s*x,py,y)
        for j in range(4):
            off=2*j
            pts=[q(x+off,u) for x,u in [(12.57,475),(10.8,342),(10.25,226),(10.87,117),(9.38,-49)]]
            sweep('Overhead giant',pts,[2.01,1.27,1.19,1.36,1.2],root,11)
            for i in range(5):
                sweep('Furrow',[p+F*.967+X*(.31*i-.72)+X*ran(-.17,.17) for p in pts],
                      ran(.044,.14),pick([bark,root,cedar]),5)
        branch=[q(10.71,180),q(9.52,80),q(7.86,24),q(5.47,13),q(2.37,-58)]
        sweep('Canopy arch',branch,[.85,.66,.49,.33,.09],bark,9)
        sweep('Amber grain',[p+F*.44 for p in branch],[.066,.081,.04,.029,.006],wood,5)
        for j in range(27):
            x=ran(3.43 if wide else 4.84,15.96)
            p=q(x,ran(-74.,24.)+max(0,x-7.4)*10,5.0)
            ball('Leaf cluster',p,(1.14,.49,.69),pick([fern,pine,moss]),7)
            for k in range(6):
                blade(p+F*.425,(X*ran(-1,1)-U*ran(.16,.83))*.83,ran(.12,.31),pick(canopy))
        for j in range(3):
            vine(q(10.69,.0,4.54),q(3.44+j*1.66,-18,4.5),.78+j*.41)
        for j in range(5):
            p=q(10.47+j*1.68,275-ran(-55.,57.),3.74)
            for i in range(4):
                arc('Ancient knot',p+F*i*.059,.218+i*.086,.072,cedar if i==1 else bark,
                    u=X,v=U,n=13,h=(.218+i*.086)*1.4)
            blade(p+F*.244,-X*s*.544+U*.47,.218,moss,True)
            for i in range(4):
                v=p-U*(.79+i*.39)+X*s*sin(i*2)*.244
                oval(v,.45,.36,.14,cream,9,.91)
                oval(v+Z*.1,.442,.36,.12,apricot if i%2 else scarlet,9,.68)
            x=9.53+j
            p=q(x,177+ran(-92,71),3.32)
            line('Lamp drop',p,q(x,-14,3.32),.034,brass,5)
            lantern(p,ran(.82,1.39))
        for y in [-2.84,-1.31,.62,1.7]:
            for i in range(3):tuft((s*(10.28+i),y,0),ran(.83,1.57))

def velvet():
    fit('the-black-hole',True)
    for s in sides:
        ball('Pearl toe',(s*.52,-.18,.17),(.36,.36,.17),pearl,10)
    ball('Abyss',(0,0,1.19),(1.16,.78,1.11),coal,16)
    arc('Violet rim',(0,-.14,1.23),1.137,.076,violet,u=X,v=U)
    eyes((0,-.683,1.528),.415,.363)
    sweep('Empty crescent',[(x,-.789,.93+.32*x*x) for x in [-.61,-.42,0,.42,.61]],[.013,.058,.104,.058,.013],violet)
    barrel('Hat brim',(0,-.074,2.21),.66,.11,ink,n=16)
    barrel('Hat',(0,0,2.35),.46,.39,coal,n=16)
    barrel('Hat band',(0,0,2.27),.487,.111,wine,n=16)
