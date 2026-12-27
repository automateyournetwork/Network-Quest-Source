# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Shared castings, open glass, faces and extra letters for the two Hidden
Highways benches. Imported by the W17 and W18 recipes after the atelier.
"""
from atelier import *

soot=col('Tunnel soot','1a2536')
rail=col('Blued rail','3b5668',.4)
pewter=col('Bright pewter','9fbccb',.5,.05)
crimson=col('Express crimson','a62f3d',.12)
cobalt=col('Express cobalt','3a57b0',.1)
navy=col('Conductor navy','1c3050',.1)
glass=col('Pale tube glass','a9ece0',.12,.24)
depth=col('Glass shadow','1f6a70',.1,.05)
stamped=col('Stamping card','fff0cf',0,.22)
amberglow=col('Amber enamel','ffb74a',.12,.3)
ice=col('Northern blue','7fd8ff',.05,.75)
granite=col('Sign granite','a9a08c')
granite2=col('Sign granite shade','7c7567')
alphabet.update({'F':['00 04 24','02 1.52'],'K':['00 04','24 02 20']})


def bed(w,d,h=.1,m=soot,trim=gold):
    """Cast base with a bright front lip. Its underside is the contact."""
    block('Cast bed',(0,0,h/2),(w,d,h),m,.018)
    line('Bed lip',(-w/2+.03,-d/2+.015,h-.02),(w/2-.03,-d/2+.015,h-.02),.015,trim,5)


def tube(name,a,b,r,m=glass,back=depth,hoops=5,trim=gold):
    """Open glass cylinder drawn as a rear shell, bright edges and hoops, so
    the contents stay visible without transparency."""
    a,b=V(a),V(b)
    along=(b-a).normalized()
    up=(Z-along*along.z).normalized()
    out=along.cross(up).normalized()
    if out.y<0: out=-out
    pts=[p+r*(up*sin(t)+out*cos(t)) for p in (a,b) for t in [-pi*.5+pi*i/10 for i in range(11)]]
    mesh(name+' rear',pts,[(i,i+1,i+12,i+11) for i in range(10)],back,smooth=True)
    for t in (-.5,.5,.82,-.8): line(name+' edge',a+r*(up*sin(pi*t)+out*cos(pi*t)),b+r*(up*sin(pi*t)+out*cos(pi*t)),.018,m,5)
    for i in range(hoops):
        c=a.lerp(b,i/(hoops-1))
        end=i in (0,hoops-1)
        sweep(name+' hoop',[c+r*(up*sin(t)+out*cos(t)) for t in [tau*j/20 for j in range(20)]],
              .034 if end else .017,trim if end else m,5,True)


def eye(p,r,iris,dx=0,lid=ink):
    p=V(p)
    ball('Eye rim',p,(r*1.17,r*.8,r*1.2),lid,11)
    ball('Eye',p+F*.14*r,(r*1.02,r*.86,r*1.06),pearl,12)
    q=p+F*r*.9+X*dx*r
    barrel('Iris',q,r*.68,r*.22,iris,F,14)
    barrel('Pupil',q+F*r*.13,r*.42,r*.1,ink,F,12)
    ball('Eye light',q+F*r*.22+U*.27*r-X*.22*r,r*.17,pearl,6)


def rivets(points,r=.028,m=gold):
    for p in points: ball('Cap rivet',p,r,m,6)


def ticks(p,w,n,h,m=glint,long=5):
    """Unnumbered scale. No tick is singled out."""
    for i in range(n+1):
        k=h if i%long==0 else h*.55
        x=p[0]-w/2+w*i/n
        line('Scale tick',(x,p[1],p[2]),(x,p[1],p[2]+k),.011,m,4)


def chevron(name,x,y,z,k,m,s=1,t=.022):
    sweep(name,[(x-s*k*.5,y,z+k),(x+s*k*.5,y,z),(x-s*k*.5,y,z-k)],t,m,5)


def coil(name,p,axis,r,length,turns,t,m,n=9):
    """Spring or screw along a unit axis."""
    axis=V(axis).normalized()
    u=axis.cross(Y if abs(axis.y)<.8 else X).normalized()
    v=axis.cross(u)
    count=int(turns*n)
    return sweep(name,[V(p)+axis*(length*(i/count-.5))+r*(u*cos(tau*i/n)+v*sin(tau*i/n)) for i in range(count+1)],t,m,5)
