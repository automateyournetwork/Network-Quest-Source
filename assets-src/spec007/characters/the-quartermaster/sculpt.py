# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""The Quartermaster braces a deck coat against the last wind in the episode.
One wing keeps his cap on, the other grips a ship's wheel cane. He never lets
go of the cane. The cap badge is an anchor and the buttons run in plain pairs."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *
from math import atan2, sqrt

slug='the-quartermaster'
last=21
start(slug,4.0,(-.1,0,1.5),last)
root=subject(slug,'Doff the cap',{'W24':['signed','true']},
             'When any verdict is signed, take off the cap, hold it out at the end of a long wing and lift the head to look '
             'at the player. All four endings use this one take, at one speed, to one final pose. A sent letter, a reply or a '
             'full docket leaves him holding his cap. The courtesy answers the signature and says nothing about delivery.')
salt=col('Salt feather','e3e6e4',glow=.03)
white=col('Breast feather','fffaf0',glow=.1)
bare=col('Bare crown','b4bac2',glow=.36)
mist=col('Feather shade','aab6c4')
slate=col('Wing slate','8b99ae')
slatedk=col('Wing tip','45546f')
smudge=col('Brow smudge','5b6780')
coat=col('Deck coat','1c5c6c',.06)
fold=col('Coat fold','123c4a',.06)
facing=col('Coat facing','2f8f92',.08,.03)
lining=col('Saffron lining','e39a3b',.05,.08)
navy=col('Navy cloth','24406a',.06)
navydk=col('Cap band','121d38',.08)
peakm=col('Cap peak','0f1424',.3)
gold=col('Gilt','eeb64a',.55,.1)
goldlit=col('Gold cord','ffdf90',.45,.16)
billm=col('Bill','f3b69b',.04,.05)
billdk=col('Bill seam','b76a5c')
hook=col('Bill hook','c85550',.06)
web=col('Webbed foot','d98f6b')
webdk=col('Foot shade','a85f4b')
wood=col('Cane wood','8a4f2c',.06)
woodlit=col('Wheel wood','b5733c',.08)
pearl=col('Porcelain','fffcf4',glow=.22)
iris=col('Harbor iris','2f8fa0',.2,.2)
ink=col('Lacquer','11141f',.1)
spark=col('Glint','fffbe9',glow=1.2)

# Webbed feet braced wide on the deck.
for s in sides:
    ank=V((s*.4,-.02,.12))
    line('Shank',(s*.38,.02,.4),ank,.075,web,12,.065)
    tips=[V((s*.44+.23*j,-.6+.07*abs(j),.04)) for j in (-1,0,1)]
    pts=[ank+Z*-.02,*tips]
    mesh('Foot web',[p+Z*z for z in (-.02,.03) for p in pts],[(0,2,1),(0,3,2),(4,5,6),(4,6,7),(1,2,6,5),(2,3,7,6)],webdk)
    for t in tips:
        cord('Toe',[ank,(ank+t)/2+Z*.05,t+Z*.015],(.075,.055,.04),web,8,8)
        ball('Toe claw',t+V((0,-.03,.012)),(.04,.055,.035),webdk,9)


def drape(name,rows,mat,k,amp,phase=0,a0=0,a1=tau,n=66,back=False):
    """Cloth round the body. rows are (z, x, y, rx, ry, fold)."""
    full=a1-a0>=tau-1e-6
    pts=[]
    for z,x,y,rx,ry,w in rows:
        for i in range(n if full else n+1):
            a=a0+(a1-a0)*i/n
            f=1+amp*w*(.6*cos(k*a+phase)+.4*cos((k-3)*a+1.7*phase))
            pts.append((x+rx*f*cos(a),y+ry*f*sin(a),z+.02*w*sin(k*a+phase)))
    c=n if full else n+1
    faces=m.panels(c,len(rows),full)
    if back: faces=[tuple(reversed(f)) for f in faces]
    return mesh(name,pts,faces,mat,smooth=True)

# The coat blows a little to his right, away from open water.
shape=[(.3,-.1,.0,.96,.54,1),(.42,-.08,.0,.98,.55,1),(.7,-.04,.0,.9,.54,.75),(1.0,-.01,.01,.8,.52,.45),
       (1.3,0,.02,.7,.49,.2),(1.55,0,.02,.58,.42,.05),(1.7,0,.02,.44,.34,0),(1.78,0,.02,.3,.26,0)]
drape('Deck coat',shape,coat,13,.075,.6)
drape('Coat lining',[(.3,-.1,.0,.93,.51,1),(.36,-.09,.0,.72,.4,.6),(.42,-.08,.02,.3,.2,0)],lining,13,.075,.6,back=True)
hem=[]
for i in range(66):
    a=tau*i/66
    f=1+.075*(.6*cos(13*a+.6)+.4*cos(10*a+1.02))
    hem.append((-.1+.965*f*cos(a),.545*f*sin(a),.33+.02*sin(13*a+.6)))
sweep('Hem braid',hem,.03,gold,6,True)
# Shirt front and two broad facings.
loft('Shirt front',[(.5,0,-.38,.2,.18),(.6,0,-.39,.3,.245),(.9,0,-.34,.33,.25),(1.2,0,-.27,.34,.25),(1.5,0,-.2,.32,.24),(1.72,0,-.12,.24,.2)],white,24)
for j in range(4): cord('Shirt ruffle',[(-.17+.01*j,-.5,1.5-.19*j),(0,-.585,1.42-.19*j),(.17-.01*j,-.5,1.5-.19*j)],(.012,.03,.012),mist,8,6)
for s in sides:
    plume('Coat facing',[(s*.22,-.36,1.7),(s*.42,-.54,1.4),(s*.44,-.6,1.0),(s*.42,-.62,.44)],[.08,.17,.16,.12],.3,facing,16,10)
    cord('Facing cord',[(s*.14,-.46,1.62),(s*.28,-.6,1.36),(s*.29,-.65,1.0),(s*.3,-.66,.46)],(.014,.018,.018,.014),goldlit,14,6)
    for j in range(3): ball('Coat button',(s*(.46-.0*j),-.585-.03*j,1.36-.25*j),(.05,.03,.05),gold,12)
    # Tall wind collar.
    plume('Wind collar',[(s*.1,.3,1.72),(s*.46,.2,1.78),(s*.5,-.1,1.8),(s*.2,-.42,1.64)],[.1,.17,.17,.08],.3,coat,14,10)
    cord('Collar cord',[(s*.1,.33,1.83),(s*.5,.24,1.96),(s*.56,-.12,1.97),(s*.22,-.47,1.71)],(.014,.018,.014),goldlit,12,6)

def epaulette(p,s):
    p=V(p)
    ball('Epaulette',p,(.25,.24,.1),gold,18,(0,s*.3,0))
    arc('Epaulette cord',p+Z*.035,.2,.024,goldlit,v=Y,n=18)
    for i in range(9):
        a=-pi*.92+pi*.84*i/8 if s>0 else -pi*.08-pi*.84*i/8
        q=p+V((.23*cos(a),.22*sin(a),-.05))
        line('Fringe',q,q+V((.025*cos(a),.02*sin(a),-.13)),.024,goldlit if i%2 else gold,6,.018)

# Cane first: the fixed point of the whole pose.
hub=V((1.24,-.5,1.72))
line('Cane',(1.24,-.5,.02),hub-Z*.1,.045,wood,10)
barrel('Cane foot',(1.24,-.5,.045),.06,.09,gold,n=12)
barrel('Cane collar',(1.24,-.5,1.33),.062,.07,gold,n=12)
arc('Ship wheel',hub,.27,.045,woodlit,u=X,v=U,n=26)
arc('Wheel inlay',hub+F*.04,.27,.014,goldlit,u=X,v=U,n=26)
for i in range(8):
    d=X*cos(i*tau/8+tau/16)+U*sin(i*tau/8+tau/16)
    line('Wheel spoke',hub+d*.05,hub+d*.38,.022,woodlit,7)
    ball('Spoke grip',hub+d*.385,(.036,.036,.036),gold,9)
barrel('Wheel hub',hub,.085,.1,gold,F,16)


def quill(name,a,b,w,mat,tipm=None):
    """A long flight feather with a darker end."""
    a,b=V(a),V(b)
    plume(name,[a,a.lerp(b,.5),b],[w*.6,w*1.15,w*.12],.3,mat,8,8)
    if tipm: plume(name+' tip',[a.lerp(b,.62),a.lerp(b,.84),b+(b-a)*.015],[w*.6,w*.9,w*.1],.36,tipm,6,8)


def glove(p,d,mat=salt):
    """Three finger feathers close round whatever he holds."""
    ball('Wrist',p,(.13,.12,.12),mat,16)

# Right wing, still on the cane from first frame to last.
a,b,c=V((.62,.0,1.6)),V((1.08,-.1,1.18)),V((1.24,-.47,1.24))
ball('Right shoulder',a,(.28,.28,.25),coat,20)
cord('Right sleeve',[a,(a+b)/2+V((.06,.02,.03)),b],(.25,.23,.18),coat,10,15)
ball('Right elbow',b,(.18,.18,.18),coat,16)
cord('Right cuff arm',[b,(b+c)/2,c+(b-c)*.25],(.18,.17,.15),coat,8,15)
q=c+(b-c)*.3
barrel('Right cuff',q,.17,.13,navy,c-b,18,.19)
barrel('Right cuff braid',q+(c-b).normalized()*.06,.193,.03,gold,c-b,18)
ball('Right wrist',c+V((-.02,.02,0)),(.13,.12,.12),salt,16)
for i in range(4): cord('Grip feather',[c+V((-.1,.0,.09-.06*i)),c+V((-.04,-.13,.08-.06*i)),c+V((.1,-.09,.07-.06*i))],(.035,.042,.02),[salt,mist][i%2],8,8)
for i in range(4): quill('Folded primary',b+V((.02,.06+.03*i,-.02)),b+V((.2+.03*i,.12+.05*i,-.5-.05*i)),.085,slate,slatedk)
epaulette((.64,.0,1.79),1)

# Bare head under the cap: a windblown crest waits there for the salute.
head=joint('head',(0,.02,1.78))
hk=[(5,(3,0,0),(0,0,-.02)),(9,(2,0,1),(0,0,-.01)),(16,(-10,0,7),(0,-.03,.06)),(19,(-7,0,5),(0,-.03,.045)),(last,(-8,0,6),(0,-.03,.05))]
action(head,*hk)
loft('Neck',[(1.62,0,0,.33,.27),(1.76,0,-.02,.31,.27),(1.92,0,-.05,.34,.31),(2.04,0,-.07,.36,.34)],white,24)
for i in range(9):
    a_=pi*(1.02+.96*i/8)
    plume('Neck ruff',[(.27*cos(a_),-.05+.25*sin(a_),1.86),(.36*cos(a_),-.07+.35*sin(a_),1.78),(.4*cos(a_),-.08+.4*sin(a_),1.66)],[.05,.08,.008],.5,salt if i%2 else white,7,8)
q=V((0,-.1,2.18))
ball('Albatross head',q,(.51,.45,.42),white,34)
ball('Crown',q+V((0,.05,.12)),(.455,.4,.32),bare,26)
for s in sides:
    ball('Cheek',q+V((s*.24,-.2,-.15)),(.26,.23,.21),white,20)
    e=q+V((s*.232,-.345,.015))
    # The dark brow that every albatross wears.
    ball('Eye smudge',e+Y*.055+X*s*.02,(.2,.08,.185),smudge,18,(0,s*.2,0))
    eye(e,.155,pearl,iris,ink,spark,-s*.08,22)
bill=[q+V((0,-.36,-.12)),q+V((-.11,-.64,-.07)),q+V((-.29,-.78,-.2)),q+V((-.38,-.83,-.4))]
plume('Upper bill',[*bill[:3],bill[3]+Z*.06],[.13,.125,.09,.06],.95,billm,16,14)
cord('Bill ridge',[p+Z*.085*(1-.22*i)-X*.01*i for i,p in enumerate(bill[:3])],(.03,.036,.028),col('Bill light','ffd9c4',glow=.1),12,8)
plume('Bill hook',[bill[2]+V((-.02,-.02,.0)),bill[3]+V((-.03,-.04,.06)),bill[3]+V((.035,-.01,-.06))],[.07,.082,.008],.95,hook,10,12)
plume('Lower bill',[q+V((0,-.34,-.23)),q+V((-.09,-.6,-.2)),q+V((-.23,-.73,-.29)),q+V((-.28,-.76,-.37))],[.1,.09,.065,.02],.8,billdk,13,12)
for s in sides: cord('Tube nostril',[q+V((-.05+s*.055,-.5,-.0)),q+V((-.11+s*.055,-.62,-.005))],(.024,.028),billm,5,8)
for i in range(6):
    x=-.14+.056*i
    plume('Crest feather',[q+V((x,-.08+.03*i,.36)),q+V((x-.02,-.05+.03*i,.48+.03*(i%2))),q+V((x-.13,.0+.04*i,.55+.05*(i%3)))],[.05,.055,.006],.6,[bare,mist][i%2],8,8)


def lid(e,r,low,mat,rim):
    n,rows=16,[]
    for i in range(8):
        a=radians(low)+radians(188-low)*i/7
        for k in range(n+1):
            b=pi*(k/n-.5)
            v=V((sin(b)*1.12,-cos(b)*cos(a)*.98,cos(b)*sin(a)*1.17))*r
            rows.append(e+X*v.x-F*v.y+U*v.z)
    faces=m.panels(n+1,8,False)
    a,b,c=(rows[i] for i in faces[len(faces)//2][:3])
    if (b-a).cross(c-a).dot(a-e)<0: faces=[tuple(reversed(f)) for f in faces]
    mesh('Eyelid',rows,faces,mat,smooth=True)
    sweep('Lash line',rows[:n+1],.013,rim,6)
for s in sides:
    key='l' if s<0 else 'r'
    e=q+V((s*.232,-.345,.015))
    j=joint('lid_'+key,tuple(e),head)
    action(j,(5,(10,0,0)),(9,(4,0,0)),(16,(-34,0,0)),(19,(-27,0,0)),(last,(-30,0,0)))
    lid(e,.155,34,mist,smudge)
    p=q+V((s*.24,-.44,.21))
    j=joint('brow_'+key,tuple(p),head)
    action(j,(5,(0,0,0),(0,0,-.015)),(16,(0,-s*3,0),(0,0,.075)),(19,(0,-s*1,0),(0,0,.055)),(last,(0,-s*2,0),(0,0,.06)))
    plume('Heavy brow',[p+V((-s*.13,-.02,.025)),p+V((s*.02,-.05,.045)),p+V((s*.19,.05,-.05))],[.028,.058,.01],.75,smudge,10,9)

# Left wing: two bones reach the brim, then carry the cap out.
sh,brim,out=(-.6,1.58),(-.54,2.52),(-1.34,1.97)
L1,L2=.58,.6
def elbow(b):
    dx,dz=b[0]-sh[0],b[1]-sh[1]
    d=sqrt(dx*dx+dz*dz)
    assert abs(L1-L2)<d<L1+L2,(b,d)
    k=(L1*L1-L2*L2+d*d)/(2*d)
    h=sqrt(L1*L1-k*k)
    return sh[0]+dx*k/d-dz*h/d, sh[1]+dz*k/d+dx*h/d
def turn(a,b): return atan2(b[0]-a[0],b[1]-a[1])*180/pi


def smooth(keys):
    ks,out_=sorted(keys.items()),[]
    for f in range(1,last+1):
        for (a,p),(b,r) in zip(ks,ks[1:]):
            if a<=f<=b:
                t=(f-a)/(b-a)
                out_.append(p+(r-p)*t*t*(3-2*t))
                break
    return out_
# Up off the head first, then across, then down to rest at arm's length.
across=smooth({1:0,7:0,16:1.05,19:.985,last:1})
lift=smooth({1:0,4:-.012,9:.09,16:-.02,19:0,last:0})
hand=[(brim[0]+(out[0]-brim[0])*t,brim[1]+(out[1]-brim[1])*t+z) for t,z in zip(across,lift)]
el0=elbow(brim)
arm=joint('wing',(sh[0],.02,sh[1]))
A,B,C_=V((sh[0],.02,sh[1])),V((el0[0],-.1,el0[1])),V((brim[0],-.3,brim[1]))
ball('Left shoulder',A,(.28,.27,.25),coat,20)
cord('Left sleeve',[A,(A+B)/2,B],(.25,.22,.17),coat,10,15)
ball('Left elbow',B,(.17,.17,.17),coat,16)
fore=joint('forewing',tuple(B),arm)
p0,q0=turn(sh,el0),turn(el0,brim)
u_,f_=[],[]
for f,h in enumerate(hand,1):
    if f==1: continue
    e=elbow(h)
    dp,dq=turn(sh,e)-p0,turn(e,h)-q0
    u_.append((f,(0,dp,0)))
    f_.append((f,(0,dq-dp,0)))
    turned=dq,dp
action(arm,*u_)
action(fore,*f_)
cord('Left cuff arm',[B,(B+C_)/2,C_+(B-C_)*.3],(.17,.16,.145),coat,8,15)
g=C_+(B-C_)*.34
barrel('Left cuff',g,.165,.13,navy,C_-B,18,.185)
barrel('Left cuff braid',g+(C_-B).normalized()*.06,.188,.03,gold,C_-B,18)
ball('Left wrist',C_+(B-C_)*.05,(.13,.11,.12),salt,16)
for i in range(4): cord('Finger feather',[C_+(B-C_)*.1+V((.02*i,.0,.0)),C_+V((.0+.07*i,-.12,.03)),C_+V((.05+.08*i,-.14,.1))],(.04,.045,.02),[salt,mist][i%2],8,8)


def hang(owner,pivot,back,at,drop,w,i):
    """Place a flight feather where it hangs in the final pose."""
    c,s_=cos(radians(-back)),sin(radians(-back))
    def undo(v):
        d=V(v)-pivot
        return pivot+V((d.x*c+d.z*s_,d.y,-d.x*s_+d.z*c))
    a=V(at)
    quill('Flight feather',undo(a),undo(a+V(drop)),w,[slate,mist][i%2],slatedk)
# Final elbow and hand fix where the feathers fall.
ef=elbow(hand[-1])
E1=V((ef[0],-.1,ef[1]))
select(fore)
# In the final pose the elbow has moved with the upper arm. Work about B.
for i in range(6):
    t=i/5
    at=B+(V((hand[-1][0]-ef[0],-.2,hand[-1][1]-ef[1])))*(.08+.66*t)+V((0,.09,0))
    hang(fore,B,turned[0],at,(-.05-.045*i,.05,-.6+.05*i),.115,i)
select(arm)
for i in range(4):
    t=i/3
    at=A+(V((ef[0]-sh[0],-.12,ef[1]-sh[1])))*(.42+.55*t)+V((0,.12,0))
    hang(arm,A,turned[1],at,(-.05-.03*i,.04,-.6-.01*i),.115,i)
select(root)
epaulette((-.64,.0,1.79),-1)

# The cap follows the wing tip once the wing has it.
crown=V((0,-.05,2.6))
cap=joint('cap',tuple(crown))
track=[]
tilt=smooth({1:0,7:0,16:-56,19:-51,last:-52})
base0=V((crown.x-brim[0],0,crown.z-brim[1]))
for f in range(2,last+1):
    r=radians(tilt[f-1])
    d=V((base0.x*cos(r)+base0.z*sin(r),0,-base0.x*sin(r)+base0.z*cos(r)))
    h=hand[f-1]
    p=V((h[0]+d.x,crown.y,h[1]+d.z))
    track.append((f,(0,tilt[f-1],0),tuple(p-crown)))
action(cap,*track)
loft('Cap band',[(2.46,0,-.05,.475,.44),(2.53,0,-.05,.485,.45),(2.6,0,-.045,.5,.465)],navydk,32)
loft('Cap crown',[(2.59,0,-.04,.505,.47),(2.68,0,-.02,.62,.55),(2.77,0,-.0,.63,.555),(2.84,0,.01,.5,.44),(2.87,0,.02,.2,.18)],navy,36)
sweep('Cap piping',[(.632*cos(tau*i/40),-.01+.553*sin(tau*i/40),2.725) for i in range(40)],.018,gold,6,True)
for z in (2.49,2.57): sweep('Cap cord',[(.497*cos(pi+pi*i/20),-.05+.467*sin(pi+pi*i/20),z) for i in range(21)],.02,goldlit,6)
pk=[]
for r_ in (0,1):
    for z in (0,-.03):
        for i in range(17):
            a_=pi*(1.1+.8*i/16)
            pk.append(((.45+.1*r_)*cos(a_),-.05+(.44+.2*r_*sin(pi*i/16)**.6)*sin(a_),2.47+z-.02*r_*sin(pi*i/16)))
n=17
faces=[(i,i+1,2*n+i+1,2*n+i) for i in range(n-1)]+[(n+i,3*n+i,3*n+i+1,n+i+1) for i in range(n-1)]+[(2*n+i,2*n+i+1,3*n+i+1,3*n+i) for i in range(n-1)]
mesh('Cap peak',pk,faces,peakm)
sweep('Peak edge',[V(pk[2*n+i])+Z*-.012 for i in range(n)],.018,gold,6)
# An anchor in a plain wreath.
o=V((0,-.6,2.7))
barrel('Badge',o,.135,.05,navydk,F,20)
arc('Badge wreath',o+F*.03,.13,.02,gold,u=X,v=U,n=20)
line('Anchor shank',o+F*.045+U*.065,o+F*.045-U*.07,.014,goldlit,7)
arc('Anchor ring',o+F*.045+U*.078,.02,.008,goldlit,u=X,v=U,n=9)
line('Anchor stock',o+F*.045+U*.035-X*.045,o+F*.045+U*.035+X*.045,.011,goldlit,6)
arc('Anchor arms',o+F*.045-U*.01,.062,.013,goldlit,pi*1.08,pi*1.92,X,U,10)
save()
