# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The crystalline set of the Hexadecimal Dominion, shared by the W19, W20, W22
and W23 benches. The glass is opaque. Each stone has a light, a middle and a
dark finish, chosen facet by facet, with slanted glints on flat panes. The
colours follow the W21 lagoon and the T172 rooms.
"""
from pathlib import Path
import sys
sys.path[:0]=[str(Path(__file__).resolve().parents[1]/'W13')]
from atelier import *


def glass(name,light,middle,dark,glow=.2):
    return [col(f'Dominion {name} · {k}',code,.12,glow*q) for k,code,q in
            (('light',light,1.5),('middle',middle,1),('dark',dark,.6))]


tide=glass('tide glass','a9fbf3','41c4d0','1b7f9d')
amethyst=glass('amethyst','bda4ff','7a5ad6','443592')
orchid=glass('orchid glass','f6d3ff','cb8bf0','8b56c6')
moon=glass('moon opal','f7fff9','bdebdd','78bfc2')
quartz=glass('rose quartz','ffd0e4','e683b8','a8498c')
sapphire=glass('sapphire','8fc0ff','3f74cf','234589')
amberglass=glass('amber glass','fff0ae','ffb84e','cd6f2d')
lilyglass=glass('lily glass','b9f3a6','4fb27a','237257')
deep=glass('night glass','2c4c8c','1a2d60','0f1a40',.1)
midnight=col('Dominion midnight','0b1436')
velvet=col('Dominion indigo velvet','35307f')
enamel=col('Dominion lapis enamel','15375b',.3)
verdigris=col('Dominion verdigris','1b6a74',.35)
bronze=col('Dominion bronze','a4603a',.45)
quay=col('Dominion quay brass','dc8d48',.5)
gleam=col('Dominion gleam','f3ffff',.02,.75)
firefly=col('Dominion firefly','ffdf7c',.02,1.15)
tideglow=col('Dominion tide light','62fff0',.02,.8)
milk=col('Dominion ivory','fff4dc',.05,.2)
coralsilk=col('Dominion coral silk','ee566b',.05,.18)
cord=col('Dominion cord','ffe6b4',.05,.3)

alphabet.update({
 'a':['0.12.4 0.62.8 1.42.8 22.2 20','21.7 0.61.7 01.1 00.6 0.60 1.40 20.6'],
 'b':['04 00','02.1 0.52.6 1.52.6 22 20.6 1.50 0.50 00.6'],
 'd':['24 20','22.1 1.52.6 0.52.6 02 00.6 0.50 1.50 20.6'],
 'f':['23.5 1.64 1.24 0.83.5 0.80','02.5 1.82.5'],
 'h':['04 00','02 0.52.6 1.52.6 22 20'],
 't':['0.84 0.80.6 1.20 1.80.2','0.12.9 1.72.9'],
 'G':['23.3 1.54 0.54 03.3 00.7 0.50 1.50 20.7 21.8 1.21.8'],
 'V':['04 10 24'], '9':['0.20 1.40 21 23.3 1.54 0.54 03.3 02.2 0.51.6 1.51.6 22.2'],
 ':':['12.8 12.5','10.9 10.6'], '/':['00 24'],
})
carve=word


def word(text,*args):
    """Refuse a mark that has no letter instead of leaving a space."""
    assert set(text)<=set(alphabet),text
    return carve(text,*args)


# The plain digits of the accepted rune key: A b C d E F beside 0 to 9.
segments=dict(zip('abcdefg',('02','25','58','68','36','03','35')))
sevens=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg',
        'abcefg','cdefg','adef','bcdeg','adefg','aefg']


def plain(value,x,y,z,h,m,t=.05):
    """One hexadecimal digit, cut like the digits on the rune key."""
    def q(k):
        k=int(k)
        return (x+(k%3-1)*h*.24,y,z+(1-k//3)*h*.5)
    for k in sevens[value]:
        a,b=segments[k]
        line('Plain digit '+format(value,'x'),q(a),q(b),t*h*1.25,m,5)


KEY=V((-.52,-.62,.6)).normalized()


def facets(name,groups):
    """groups pairs a finish with faces given as lists of points."""
    for m,faces in groups:
        if not faces: continue
        index,vs,fs={},[],[]
        for f in faces:
            row=[]
            for p in f:
                k=tuple(round(c,6) for c in p)
                if k not in index:
                    index[k]=len(vs)
                    vs.append(tuple(p))
                row.append(index[k])
            fs.append(row)
        mesh(name,vs,fs,m)


def cut(name,vs,fs,tones,bias=0):
    """Give each facet of a convex stone one of three finishes by its slope."""
    vs=[V(v) for v in vs]
    mid=sum(vs,V((0,0,0)))/len(vs)
    out=[[],[],[]]
    for f in fs:
        pts=[vs[i] for i in f]
        c=sum(pts,V((0,0,0)))/len(pts)
        n=V((0,0,0))
        for a,b in zip(pts,pts[1:]+pts[:1]): n+=(a-c).cross(b-c)
        if n.length<1e-9: continue
        if n.dot(c-mid)<0:
            pts.reverse()
            n=-n
        d=n.normalized().dot(KEY)+bias
        out[0 if d>.58 else 1 if d>.02 else 2].append(pts)
    facets(name,zip(tones,out))


def around(axis):
    d=V(axis).normalized()
    s=(d.cross(Y) if abs(d.y)<.93 else d.cross(X)).normalized()
    return d,s,d.cross(s)


def shard(name,a,b,r,tones,t=6,shoulder=.7,hip=.24,flat=1):
    """A double point from a to b. Its girdle lies between hip and shoulder."""
    a,b=V(a),V(b)
    d,s,q=around(b-a)
    n=(b-a).length
    vs=[b,a]
    for k,w in ((shoulder,1),(hip,.86)):
        vs+=[a+d*n*k+r*w*(s*cos((i+.5)*tau/t)+flat*q*sin((i+.5)*tau/t)) for i in range(t)]
    fs=[]
    for i in range(t):
        j=(i+1)%t
        fs+=[(0,2+i,2+j),(1,2+t+j,2+t+i),(2+j,2+i,2+t+i,2+t+j)]
    cut(name,vs,fs,tones)


def point(name,a,b,r,tones,t=6,shoulder=.74,foot=.8):
    """A quartz point with a flat foot at a and one tip at b."""
    a,b=V(a),V(b)
    d,s,q=around(b-a)
    n=(b-a).length
    vs=[b]
    for k,w in ((shoulder,1),(0,foot)):
        vs+=[a+d*n*k+r*w*(s*cos((i+.5)*tau/t)+q*sin((i+.5)*tau/t)) for i in range(t)]
    fs=[tuple(range(1+t,1+2*t))]
    for i in range(t):
        j=(i+1)%t
        fs+=[(0,1+i,1+j),(1+j,1+i,1+t+i,1+t+j)]
    cut(name,vs,fs,tones)


def rough(name,x,y,r,h,tones,t=6,lean=(0,0)):
    """A point standing on the floor, cut level with it."""
    vs=[(x+lean[0],y+lean[1],h)]
    for k,w in ((.68,1),(0,.84)):
        vs+=[(x+lean[0]*k+r*w*cos((i+.5)*tau/t),y+lean[1]*k+r*w*sin((i+.5)*tau/t),h*k) for i in range(t)]
    fs=[tuple(range(1+t,1+2*t))]
    for i in range(t):
        j=(i+1)%t
        fs+=[(0,1+i,1+j),(1+j,1+i,1+t+i,1+t+j)]
    cut(name,vs,fs,tones)


def glint(x,y,z,w,h,m=gleam):
    """Two slanted strokes. They mark a flat face as glass."""
    for a,b in ((-.30,.10),(-.09,.045)):
        lo,hi=z-h*.3,z+h*.3
        k=x+w*a
        board('Glint',[(k,lo),(k+w*b,lo),(k+w*b+w*.28,hi),(k+w*.28,hi)],y,.004,m)


def pane(name,x,y,z,w,h,tones,d=.1,b=.05,shine=True):
    """Bevelled plate that faces the viewer. Returns the y of its table."""
    f=y-d/2
    o=[(x+i*w/2,f+b*.55,z+k*h/2) for i,k in ((-1,-1),(1,-1),(1,1),(-1,1))]
    n=[(x+i*(w/2-b),f,z+k*(h/2-b)) for i,k in ((-1,-1),(1,-1),(1,1),(-1,1))]
    r=[(p[0],y+d/2,p[2]) for p in o]
    light=[[o[3],n[3],n[2],o[2]],[o[0],n[0],n[3],o[3]],[r[3],o[3],o[2],r[2]]]
    dark=[[o[0],o[1],n[1],n[0]],[o[1],o[2],n[2],n[1]],[r[0],r[1],o[1],o[0]],[r[1],r[2],o[2],o[1]],
          [r[3],r[0],o[0],o[3]],[r[3],r[2],r[1],r[0]]]
    facets(name,zip(tones,(light,[n],dark)))
    if shine: glint(x,f-.004,z,w-2*b,h-2*b,tones[0])
    return f


def brilliant(name,x,y,z,r,tones,n=8,d=.07,table=.52):
    """Round stone set in a vertical face. Returns the y of its table."""
    turn=pi/n
    a=[(x+r*cos(turn+i*tau/n),y,z+r*sin(turn+i*tau/n)) for i in range(n)]
    b=[(x+r*table*cos(i*tau/n),y-d,z+r*table*sin(i*tau/n)) for i in range(n)]
    fs=[tuple(range(n)),tuple(range(n,2*n))]
    for i in range(n):
        fs+=[(i,(i+1)%n,n+(i+1)%n),(i,n+(i+1)%n,n+i)]
    cut(name,a+b,fs,tones)
    return y-d


def medal(x,y,z,r,face=midnight,rim=gold,n=18):
    """Dark round tag with a metal rim. Returns the y of its face."""
    disk('Medal rim',(x,y,z),r,rim,.05,n)
    disk('Medal face',(x,y-.03,z),r*.83,face,.02,n)
    return y-.045


def tag(text,x,y,z,h,face=midnight,rim=gold,m=milk,pad=.09,t=.075):
    """Tablet cut to the length of its text."""
    w=h*(.74*(len(text)-1)+.56)+pad
    q=plaque(x,y,z,w,h+pad,face,rim,.05)
    word(text,x,q,z,h,m,t)
    return w+.07


def bead(p,r,m=None):
    """Pearl with a small catchlight."""
    p=V(p)
    ball('Pearl bead',p,r,m or moon[1],9)
    ball('Pearl light',p+V((-.36*r,-.72*r,.5*r)),r*.24,gleam,5)


def dais(rx,ry,h,tones,trim=gold,top=midnight,n=12,k=.86):
    """Cut foot standing on the floor, with a metal lip and a dark bed."""
    vs=[(rx*k*cos((i+.5)*tau/n),ry*k*sin((i+.5)*tau/n),0) for i in range(n)]
    vs+=[(rx*cos((i+.5)*tau/n),ry*sin((i+.5)*tau/n),h) for i in range(n)]
    fs=[tuple(range(n)),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    cut('Cut foot',vs,fs,tones)
    sweep('Foot lip',[(rx*.97*cos((i+.5)*tau/n),ry*.97*sin((i+.5)*tau/n),h) for i in range(n)],.026,trim,5,True)
    oval('Foot bed',0,0,h+.012,rx*.9,ry*.9,.024,top,n)


def fan(c,r,tones,n=7,spread=2.3,t=.05,back=.0):
    """Ribbed shell in cut glass, opening upward from its hinge at c."""
    c=V(c)
    up=(Z+Y*back).normalized()
    out=X.cross(up).normalized()
    if out.y>0: out=-out
    groups=[[],[],[]]
    for j in range(n):
        a=(j-(n-1)/2)*(spread/n)
        b,e=a-spread/2/n,a+spread/2/n
        q=lambda w,k:c+(X*sin(w)+up*cos(w))*k
        ridge=q(a,r*.55)+out*t
        tip=q(a,r)+out*t*.4
        groups[0]+=[[c,ridge,q(b,r*.92)],[q(b,r*.92),ridge,tip]]
        groups[1 if j%2 else 2]+=[[c,q(e,r*.92),ridge],[tip,ridge,q(e,r*.92)]]
    facets('Glass fan',zip(tones,groups))
    ball('Fan hinge',c+out*.03,(r*.2,.06,r*.13),gold,8)


def eye(p,r,iris):
    """Camera-facing eye with two catchlights, as on the region's cast."""
    p=V(p)
    for q,k,m in ((0,1.13,ink),(.16,1,milk),(.33,.82,iris),(.49,.66,ink)):
        ball('Eye',p+F*r*q,(r*k,r*.57*k,r*k*1.07),m,12,tilt)
    for h,x,a in ((.31,-.22,.2),(-.19,.29,.095)):
        ball('Catchlight',front(p,r*x,r*h,r*.89),a*r,gleam,6)


def smile(p,w,m=ink):
    sweep('Smile',[front(p,w*x,w*.32*x*x,-w*.14*x*x) for x in (-1,-.7,-.33,0,.33,.7,1)],w*.08,m,5)


# The W09 web, as the room modelled it. No link or node is picked out.
sockets={'A':(-1.01,.071),'B':(-.205,.827),'C':(-.249,-.301),'D':(.89,.249),'E':(.499,-.797)}
links=['AB','AC','CB','BD','CD','DE','CE']


def web(where,rod,tones,r,face=midnight,letter=.2,label=True):
    """Seven equal rods between five equal sockets."""
    for a,b in links:
        a,b=where(a),where(b)
        d=(b-a).normalized()
        shard('Prism rod',a+d*r*.6,b-d*r*.6,rod,tones,5,.93,.07)
    for k in sockets:
        p=where(k)
        if label:
            barrel('Socket rim',p,r,.09,gold,F,16)
            barrel('Socket face',p+F*.05,r*.84,.02,face,F,16)
            word(k,p.x,(p+F*.1).y,(p+F*.1).z,letter,milk,.085)
        else: barrel('Etched socket',p,r,.03,gold,F,8)
