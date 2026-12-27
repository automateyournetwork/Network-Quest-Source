# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Effie Eighty squats under a cockle-shell parcel far too big for her.
Turquoise glass, gold eyes and splayed webbed feet. The luggage tag on the
string is blank. Every limb turns about Y only, so the hands stay on the rim
while two short bones on each side do the lifting."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *
from math import atan2, sqrt

slug='effie-eighty'
start(slug,3.5,(0,0,1.3))
root=subject(slug,'Hoist the parcel',{'W20':['free','true']},
             'When Effie hears an Echo Reply at a source that Watch can answer, stand up on both legs and '
             'hoist the shell overhead. A drop at the router or a refused source leaves her squatting. '
             'The parcel stays in her hands: the pose claims no delivery.')
glass=col('Turquoise glass','35b9b3',.08,.1)
deep=col('Deep glass','137f8c',.12,.04)
pale=col('Pale belly','c4f4dc',.05,.16)
mint=col('Toe pad','8ff0cf',.05,.26)
vein=col('Glass vein','0f6876')
blush=col('Cheek','f29a9f',glow=.12)
cream=col('Shell cream','fff0d4',.05,.12)
coral=col('Shell coral','ee8571',.05,.05)
rose=col('Shell rose','c9516a',.05)
under=col('Shell lining','8d3c5f')
string=col('Parcel string','c93a3f',.05,.04)
bowm=col('Bow','e44a4c',.08,.08)
paper=col('Blank tag','f7e6bd',glow=.24)
brass=col('Brass','d69a3d',.5,.05)
pearl=col('Porcelain','fffbef',glow=.2)
iris=col('Gold iris','e9a62f',.2,.2)
ink=col('Lacquer','10131c',.1)
spark=col('Glint','fffbe9',glow=1.2)


def ease(keys):
    """Smooth eased track over the frames, from {frame: amount}."""
    out=[]
    ks=sorted(keys.items())
    for f in range(1,20):
        for (a,p),(b,q) in zip(ks,ks[1:]):
            if a<=f<=b:
                t=(f-a)/(b-a)
                out.append(p+(q-p)*t*t*(3-2*t))
                break
    return out

rise=[.3*v for v in ease({1:0,5:-.17,12:1.05,15:.97,19:1})]
heave=[.605*v for v in ease({1:0,6:-.06,14:1.04,17:.985,19:1})]


def bones(a,b,l1,l2,turn):
    """Elbow of two bones from a to b in the XZ plane."""
    dx,dz=b[0]-a[0],b[1]-a[1]
    d=sqrt(dx*dx+dz*dz)
    assert abs(l1-l2)<d<l1+l2, (a,b,d)
    k=(l1*l1-l2*l2+d*d)/(2*d)
    h=sqrt(l1*l1-k*k)*turn
    return a[0]+dx*k/d-dz*h/d, a[1]+dz*k/d+dx*h/d


def angle(a,b): return atan2(b[0]-a[0],b[1]-a[1])*180/pi


def limb(upper,lower,track,l1,l2,turn):
    """Key both bones on every frame so the far end follows its own track."""
    first=None
    keys=([],[])
    for f,(a,b) in enumerate(track,1):
        e=bones(a,b,l1,l2,turn)
        p,q=angle(a,e),angle(e,b)
        first=first or (p,q)
        dp,dq=p-first[0],q-first[1]
        if f>1:
            keys[0].append((f,(0,dp,0)))
            keys[1].append((f,(0,dq-dp,0)))
    action(upper,*keys[0])
    action(lower,*keys[1])

# Planted feet. They never leave the lily pad.
for s in sides:
    ank=V((s*.86,-.2,.1))
    ball('Heel',ank,(.15,.16,.1),glass,16)
    tips=[V((s*(.64+.27*j),-.79+.1*j*j,.045)) for j in range(3)]
    web=[ank+V((0,.02,-.03)),*tips]
    mesh('Foot web',[p+Z*z for z in (.0,.028) for p in web],
         [(0,1,2),(0,2,3),(4,6,5),(4,7,6),(1,5,6,2),(2,6,7,3)] if s<0 else
         [(0,2,1),(0,3,2),(4,5,6),(4,6,7),(1,2,6,5),(2,3,7,6)],deep)
    for t in tips:
        cord('Long toe',[ank,(ank+t)/2+Z*.05,t+Z*.02],(.075,.05,.04),glass,8,8)
        ball('Toe pad',t+Z*.025,(.09,.095,.055),mint,14)

body=joint('body',(0,0,.5))
action(body,*[(f,zero,(0,0,v)) for f,v in enumerate(rise,1) if f>1])
ball('Glass body',(0,.0,.6),(.62,.48,.47),glass,30)
ball('Pale belly',(0,-.2,.57),(.47,.36,.39),pale,34)
for s in sides:
    cord('Flank vein',[(s*.42,-.3,.86),(s*.6,-.24,.68),(s*.52,-.26,.42)],(.012,.018,.006),vein,8,5)
    for j in range(3): ball('Back spot',(s*(.5+.04*j),.05-.02*j,.92-.12*j),(.05,.06,.05),deep,9)

for s in sides:
    key='l' if s<0 else 'r'
    hip,foot,L=(s*.4,.42),(s*.86,.12),.45
    knee=bones(hip,foot,L,L,s)
    thigh=joint('thigh_'+key,(hip[0],-.02,hip[1]),body)
    a,b,c=V((hip[0],-.02,hip[1])),V((knee[0],-.1,knee[1])),V((foot[0],-.18,foot[1]))
    cord('Thigh',[a,(a+b)/2,b],(.24,.22,.13),glass,9,16)
    cord('Thigh stripe',[a+V((0,-.2,.08)),(a+b)/2+V((0,-.23,.05)),b+V((0,-.13,.02))],(.01,.03,.008),deep,7,6)
    ball('Knee',b,(.145,.145,.145),glass,16)
    shin=joint('shin_'+key,tuple(b),thigh)
    cord('Shin',[b,(b+c)/2,c],(.125,.105,.085),glass,8,14)
    ball('Ankle',c,(.1,.1,.09),glass,14)
    limb(thigh,shin,[((hip[0],hip[1]+v),foot) for v in rise],L,L,s)

# The head sits low under the rim, then comes up with the body.
head=joint('head',(0,.05,.9),body)
action(head,(5,(3,0,0),(0,0,-.02)),(12,(-9,0,0),(0,-.02,.05)),(15,(-5,0,0),(0,-.02,.03)),(19,(-6,0,0),(0,-.02,.035)))
ball('Broad head',(0,-.2,1.03),(.72,.46,.35),glass,34)
ball('Pale jaw',(0,-.29,.94),(.63,.4,.25),pale,30)
for s in sides:
    ball('Eye mound',(s*.36,-.3,1.27),(.275,.26,.25),glass,22)
    ball('Cheek',(s*.52,-.51,1.06),(.105,.06,.065),blush,14)
    ball('Nostril',(s*.075,-.655,1.13),(.022,.014,.018),vein,8)
    for j in range(2): ball('Crown spot',(s*(.13+.05*j),-.4+.13*j,1.355-.012*j),(.04,.05,.02),deep,9)
cord('Mouth',[(-.45,-.52,1.0),(-.24,-.72,.945),(0,-.735,.975),(.24,-.72,.945),(.45,-.52,1.0)],(.01,.02,.02,.02,.01),vein,18,7)
for s in sides:
    ball('Mouth corner',(s*.44,-.535,1.0),(.03,.022,.03),vein,8)


def lid(e,r,low,mat,rim):
    """Hollow cap about the eye. low is its front edge above the sight line."""
    n=16
    rows=[]
    for i in range(8):
        a=radians(low)+radians(190-low)*i/7
        for k in range(n+1):
            b=pi*(k/n-.5)
            q=V((sin(b)*1.12,-cos(b)*cos(a)*1.0,cos(b)*sin(a)*1.17))*r
            rows.append(e+X*q.x+F*(-q.y)+U*q.z)
    faces=m.panels(n+1,8,False)
    a,b,c=(rows[i] for i in faces[len(faces)//2][:3])
    if (b-a).cross(c-a).dot(a-e)<0: faces=[tuple(reversed(f)) for f in faces]
    mesh('Eyelid',rows,faces,mat,smooth=True)
    sweep('Lash line',rows[:n+1],.015,rim,6)

for s in sides:
    e=V((s*.36,-.47,1.29))
    select(head)
    eye(e,.215,pearl,iris,ink,spark,-s*.06,24)
    j=joint('lid_'+('l' if s<0 else 'r'),tuple(e),head)
    action(j,(5,(10,0,0)),(12,(-46,0,0)),(15,(-36,0,0)),(19,(-40,0,0)))
    lid(e,.215,20,deep,vein)

# The parcel. A fluted cockle, tied twice, tipped back so she can see out.
shell=joint('parcel',(0,.05,1.2))
action(shell,*[(f,(t,0,0),(0,0,v)) for f,(v,t) in enumerate(zip(heave,[-11*v for v in ease({1:0,6:.1,14:1.15,19:1})]),1) if f>1])
ribs,rings=15,12
seg=ribs*8
tip=radians(-19)
def shellpoint(a,t,out=0):
    """a runs around the rim, t from rim 0 to crown 1."""
    flute=.5+.5*cos(a*ribs)
    r=cos(t*pi/2)**.95*(1+.1*(flute-.6)*(1-t*.7))
    z=.65*sin(t*pi/2)+.075*flute*(1-t)**.7
    x,y=1.27*r*cos(a),.74*r*sin(a)
    y+=.1*t*t
    p=V((x,y,z))
    p+=V((x*.6,y*1.1,z*1.4+.2)).normalized()*out
    return V((p.x,.11+p.y*cos(tip)-p.z*sin(tip)*.35,1.2+p.z*cos(tip)+p.y*sin(tip)))
bands=[(0,2,rose),(2,3,coral),(3,7,cream),(7,8,coral),(8,12,cream)]
for lo,hi,mat in bands:
    pts=[shellpoint(tau*k/seg,i/rings) for i in range(lo,hi+1) for k in range(seg)]
    mesh('Fluted shell',pts,m.panels(seg,hi-lo+1),mat,smooth=True)
for k in range(ribs): sweep('Rib valley',[shellpoint(tau*(k+.5)/ribs,.03+.09*t,.004) for t in range(10)],.013,rose,4)
mesh('Shell lining',[shellpoint(tau*k/40,0,-.03) for k in range(40)]+[shellpoint(tau*k/40,.45,-.09) for k in range(40)]+[V((0,.1,1.45))],
     [tuple(reversed(f)) for f in m.panels(40,2)]+[(80,40+(k+1)%40,40+k) for k in range(40)],under,smooth=True)
sweep('Rolled rim',[shellpoint(tau*k/120,0,.005) for k in range(120)],.026,coral,6,True)
crown=shellpoint(0,1,.02)
ball('Umbo',crown,(.13,.11,.07),coral,16)
for a in (radians(-62),radians(-118),radians(62),radians(118)):
    sweep('Parcel string',[shellpoint(a,t/10,.035) for t in range(11)],.026,string,7)
knot=shellpoint(radians(-90),.78,.09)
ball('Bow knot',knot,(.09,.08,.08),string,14)
for s in sides:
    plume('Bow loop',[knot,knot+V((s*.2,-.03,.2)),knot+V((s*.44,-.02,.1)),knot+V((s*.34,-.04,-.08)),knot],[.03,.1,.15,.1,.03],.45,bowm,15,10)
    plume('Bow tail',[knot,knot+V((s*.12,-.08,-.1)),knot+V((s*.2,-.16,-.24))],[.03,.06,.075],.3,bowm,8,8)
tag=shellpoint(radians(-52),.33,.07)
sweep('Tag cord',[shellpoint(radians(-62),.55,.05),tag+V((-.03,-.01,.09))],.01,string,5)
for d,mat,w in ((0,brass,1.12),(.014,paper,1)):
    q=tag+F*d
    rim_=[(-.13,-.1),(.13,-.1),(.13,.04),(.06,.1),(-.06,.1),(-.13,.04)]
    mesh('Blank tag',[q+X*x*w+U*z*w for x,z in rim_],[(0,1,2,3,4,5)],mat)
ball('Tag eyelet',tag+F*.02+U*.06,.02,brass,8)

# Hands under the rim. The far ends follow the shell, never the room.
for s in sides:
    key='l' if s<0 else 'r'
    sh,hand,L=(s*.47,.82),(s*1.02,1.15),.49
    el=bones(sh,hand,L,L,-s)
    up=joint('arm_'+key,(sh[0],-.16,sh[1]),body)
    a,b,c=V((sh[0],-.16,sh[1])),V((el[0],-.32,el[1])),V((hand[0],-.42,hand[1]))
    ball('Shoulder',a,(.17,.17,.17),glass,16)
    cord('Upper arm',[a,(a+b)/2,b],(.13,.11,.095),glass,8,13)
    ball('Elbow',b,(.1,.1,.1),glass,14)
    low=joint('hand_'+key,tuple(b),up)
    cord('Forearm',[b,(b+c)/2,c],(.095,.09,.08),glass,8,13)
    ball('Palm',c,(.13,.1,.11),glass,16)
    for j in range(4):
        g=c+V((s*(-.17+.115*j),-.07,.1-.03*abs(j-1.5)))
        cord('Finger',[c,(c+g)/2+V((0,-.05,0)),g],(.05,.036,.03),glass,6,8)
        ball('Finger pad',g,(.055,.05,.055),mint,12)
    limb(up,low,[((sh[0],sh[1]+v),(hand[0],hand[1]+w)) for v,w in zip(rise,heave)],L,L,-s)
save()
