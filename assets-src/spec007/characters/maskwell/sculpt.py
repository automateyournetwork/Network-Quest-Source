# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Maskwell, surveyor of the valley. His back is a curled measuring arc of
six overlapping hoops with a plain ruled strip along it. The rule has even
ticks and no numerals, so it can never suggest a plot or a boundary."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='maskwell'
start(slug,3.5,(0,0,1.4))
root=subject(slug,'Unroll the arc',{'W02':['phase','settled']},
             'Once the survey is settled, unroll the hoops one after another and raise the chalk. '
             'The rule carries even ticks and no numbers. A straight back proves nothing about an address.')
dun=col('Dun plate','b58a58')
umber=col('Umber plate','8d6239')
edge=col('Worn plate','dcb983')
hide=col('Soft hide','c99a77')
belly=col('Belly','e6c39c')
rose=col('Ear lining','e08a74')
chalk=col('Chalk claw','fff8e6',glow=.18)
pearl=col('Porcelain','fff8e6',glow=.3)
iris=col('Moss iris','4f8f3a',.2,.24)
ink=col('Lacquer','20160f',.1)
spark=col('Glint','fffbe9',glow=1.2)
paper=col('Boxwood rule','f6e3ae',glow=.18)
mark=col('Rule ticks','5a2f1c')
brass=col('Brass','cd7a2c',.5)
gold=col('Gilt','ffca57',.55,.12)
teal=col('Survey cloth','14706f')
navy=col('Cloth fold','123f4c')
ruby=col('Chalk line','c5303c')
nose=col('Nose','a8514b')

# One centre line runs from the haunches (205 degrees) over to the neck (40).
O=V((-.2,.16,.95))
R=.71
shape=[(212,.25,.33),(185,.4,.47),(150,.49,.57),(110,.49,.58),(75,.42,.52),(40,.3,.38)]
def size(t):
    for (a,p,q),(b,u,v) in zip(shape,shape[1:]):
        if t>=b:
            k=(t-b)/(a-b)
            return u+(p-u)*k, v+(q-v)*k
    return shape[-1][1:]
def skin(t,phi,k=1):
    """t runs along the back, phi around it from the outside of the curl."""
    a,b=size(t)
    d=V((cos(radians(t)),0,sin(radians(t))))
    return O+d*(R+k*a*cos(phi))+Y*(k*b*sin(phi))
def sheet(name,ts,phis,k,mat):
    rows=[skin(t,p,g) for t,g in zip(ts,k) for p in phis]
    n=len(phis)
    faces=m.panels(n,len(ts),False)
    # The baked light reads each normal, so an open sheet must face outward.
    a,b,c=(rows[i] for i in faces[len(faces)//2][:3])
    if (b-a).cross(c-a).dot(a-skin((ts[0]+ts[-1])/2,0,0))<0:
        faces=[tuple(reversed(f)) for f in faces]
    return mesh(name,rows,faces,mat,smooth=True)

def hoop(t0,t1,i):
    """One plate. Its leading lip rides over the next, like roof tiles."""
    span=t0-t1
    phis=[-2.35+4.7*j/24 for j in range(25)]
    ts=[t0+5,t0-span*.3,t0-span*.72,t1-3]
    sheet('Back plate',ts,phis,[1.0,1.04,1.075,1.1],umber if i%2 else dun)
    sheet('Plate return',[t1-3,t1-1.5],phis,[1.1,1.0],umber)
    sweep('Worn lip',[skin(t1-3,p,1.1) for p in phis],.02,edge,6)
    # Two rows of small scutes give each hoop its grain.
    for row,(t,g) in enumerate(((t0-span*.28,1.05),(t0-span*.62,1.075))):
        for j in range(11):
            p=-2.0+.4*j+.2*(row%2)
            if -1.24<p<-.5 or p>1.9: continue
            q=skin(t,p,g)
            d=(q-(O+V((cos(radians(t)),0,sin(radians(t))))*R)).normalized()
            barrel('Scute',q,.052,.026,edge if (i+j)%3 else dun,d,6,.036)
    # The boxwood rule crosses every hoop on the side the player sees.
    rule=[-1.13+.42*j/5 for j in range(6)]
    sheet('Boxwood rule',[t0-1,t0-span*.35,t0-span*.7,t1-2],rule,[1.07,1.088,1.108,1.122],paper)
    for p in (rule[0],rule[-1]):
        sweep('Rule edge',[skin(t0-1-(span+1)*j/4,p,1.075+.052*j/4) for j in range(5)],.015,brass,5)
    for j in range(5):
        t=t0-1-(span)*(j+.5)/5
        k=1.09+.045*(j+.5)/5
        sweep('Rule tick',[skin(t,rule[0]+u,k) for u in ((.05,.16,.29) if j==2 else (.05,.11,.17))],
              .013 if j==2 else .009,mark,5)

def core(t0,t1):
    ts=[t0+7,(t0+t1)/2,t1-7]
    n=18
    rows=[skin(t,tau*j/n,.93) for t in ts for j in range(n)]
    return mesh('Soft underside',rows,m.panels(n,3)+[tuple(range(n)),tuple(range(2*n,3*n))],belly,smooth=True)

# Haunches, broad digging feet and the ringed tail stay planted.
def digger(p,turn,big=1):
    p=V(p)
    ball('Foot pad',p+Z*.1*big,(.2*big,.27*big,.1*big),hide,14,(0,0,turn))
    f=V((sin(turn),-cos(turn),0))
    side=V((cos(turn),sin(turn),0))
    for j in (-1.5,-.5,.5,1.5):
        a=p+f*.2*big+side*(j*.093*big)+Z*.1*big
        cord('Chalk toe',[a,a+f*.13*big+Z*.045*big,a+f*.22*big-Z*.027*big],(.045*big,.042*big,.008),chalk,7,7)
for x,y,turn in ((-.84,-.16,-.3),(-.14,-.24,.16)):
    ball('Thigh',(x,y+.19,.45),(.34,.32,.37),hide,18)
    cord('Shin',[(x,y+.1,.42),(x,y-.12,.3),(x,y-.1,.12)],(.25,.2,.17),hide,8,14)
    digger((x,y-.16,0),turn,1.08)
ball('Pelvis',(-.48,.2,.6),(.56,.4,.42),belly,20)
ball('Haunch',skin(205,0,0)+V((.08,0,-.05)),(.42,.45,.4),belly,16)
tail=[(-.72,.42,.38),(-1.42,.5,.17),(-1.5,-.62,.13),(-.72,-.78,.1)]
cord('Tail',tail,(.21,.17,.12,.03),umber,20,12)
track=list(curve(tail,20))
for i in range(4,18):
    a=(track[i+1]-track[i-1]).normalized()
    r=[p.x for p in curve([(v,0,0) for v in (.21,.17,.12,.03)],20)][i]
    barrel('Tail ring',track[i],r*1.12,.052,edge if i%2 else dun,a,12,r*1.0)

hoops=[(206,180),(180,154),(154,128),(128,102),(102,76),(76,50)]
hoop(*hoops[0],0)
core(*hoops[0])
# Each hinge sits on the soft inner side, so the plates close like tiles.
parent=root
chain=[]
for i,(t0,t1) in enumerate(hoops[1:],1):
    parent=joint('hoop_%d'%i,skin(t0,pi,.8),parent)
    chain.append(parent)
    core(t0,t1)
    hoop(t0,t1,i)
turns=[(-1.0,-4.6,-3.6),(-.6,-4.7,-3.7),(1.2,-5.0,-3.9),(2.2,-5.0,-3.9),(2.6,-5.0,-3.9)]
for i,(o,(wind,over,rest)) in enumerate(zip(chain,turns)):
    action(o,(4,(0,wind,0)),(10+i//2,(0,over,0)),(14+i//2,(0,rest*.92,0)),(19,(0,rest,0)))
shoulder=parent

# Survey cloth, a knotted chalk line and a satchel buckle cover the seam.
select(shoulder)
neck0=skin(47,0,0)
ball('Shoulder',skin(60,0,0)+V((.02,-.05,-.05)),(.38,.42,.36),hide,16)
ball('Waistcoat',skin(63,0,0)+V((.02,-.14,-.17)),(.37,.38,.33),teal,16)
for j in range(3):
    ball('Waistcoat stud',skin(63,0,0)+V((.13-.03*j,-.512+.012*j,-.03-.1*j)),.026,gold,8)
cord('Neck',[neck0+V((-.05,.02,-.1)),(.47,.02,1.5),(.6,-.1,1.7)],(.29,.25,.23),hide,9,14)
cord('Kerchief',[(.2,-.32,1.42),(.42,-.56,1.24),(.78,-.44,1.3),(.86,-.12,1.46)],(.05,.08,.08,.05),navy,12,8)
ball('Kerchief knot',(.56,-.52,1.27),(.075,.055,.07),teal,10)

def claw(p,aim,mat=chalk,n=4,reach=.27,wide=.075):
    """Digging claws fan from a palm. aim is the direction of the middle claw."""
    p,aim=V(p),V(aim).normalized()
    side=aim.cross(F).normalized()
    ball('Palm',p,(.125,.115,.125),hide,12)
    for j in range(n):
        u=j-(n-1)/2
        a=p+aim*.07+side*(u*wide)
        cord('Chalk claw',[a,a+aim*reach*.6+side*(u*.05)+F*.05,a+aim*reach+side*(u*.075)-F*.015],
             (.042,.038,.007),mat,8,7)

# Left hand holds a brass chalk-line reel against his waistcoat.
reel=joint('reel_arm',(.12,-.36,1.2),shoulder)
action(reel,(5,(0,3,0)),(12,(0,-5,3)),(19,(0,-3,2)))
cord('Reel arm',[(.12,-.34,1.2),(-.14,-.62,1.06),(-.08,-.78,.86)],(.14,.13,.1),hide,9,10)
barrel('Sleeve',(-.03,-.6,1.04),.155,.13,teal,(-.45,-.6,-.5),12)
p=V((.03,-.72,.78))
barrel('Reel drum',p,.2,.13,brass,F,20)
barrel('Reel face',p+F*.075,.17,.03,navy,F,20)
barrel('Wound line',p+F*.092,.12,.02,ruby,F,16)
ball('Reel pin',p+F*.11,.038,gold,9)
for j in range(6):
    a=tau*j/6
    ball('Reel stud',p+F*.085+X*.165*cos(a)+U*.165*sin(a),.017,gold,6)
line('Reel crank',p+F*.12,p+F*.13+X*.12+U*.05,.015,gold,6)
ball('Crank knob',p+F*.15+X*.12+U*.05,.032,ruby,8)
claw(p+V((-.17,-.03,.06)),(.8,-.2,-.25),n=3,reach=.2,wide=.07)

# Right arm reaches out with every claw showing, and a stick of chalk.
arm=joint('chalk_arm',(.52,-.3,1.27),shoulder)
action(arm,(5,(0,9,0)),(11,(0,-36,0),(0,0,.02)),(15,(0,-27,0)),(19,(0,-30,0)))
cord('Chalk arm',[(.5,-.28,1.27),(.86,-.42,1.02),(1.13,-.5,1.12)],(.15,.13,.1),hide,9,10)
barrel('Sleeve',(.77,-.39,1.13),.158,.14,teal,(.75,-.28,-.35),12)
barrel('Sleeve braid',(.84,-.415,1.1),.162,.035,gold,(.75,-.28,-.35),12)
claw((1.17,-.52,1.17),(.32,-.1,.9),reach=.25)
line('Chalk stick',(1.0,-.67,1.2),(1.36,-.69,1.42),.043,ruby,10)
barrel('Chalk tip',(1.375,-.691,1.429),.043,.035,paper,(.36,-.02,.22),10,.022)

# A plated brow, mule ears and a long inquisitive snout.
head=joint('head',(.62,-.1,1.74),shoulder)
action(head,(5,(3,5,0)),(12,(-4,24,0)),(19,(-2,19,0)))
q=V((.7,-.24,1.86))
ball('Head',q,(.4,.36,.37),hide,24)
for s in sides:
    ball('Cheek',q+V((s*.2,-.18,-.13)),(.19,.17,.16),hide,14)
cord('Snout',[q+V((0,-.2,-.09)),q+V((.03,-.42,-.17)),q+V((.05,-.56,-.25))],(.25,.17,.1),belly,12,14)
for j in range(3):
    c=q+V((.02+.01*j,-.33-.075*j,-.03-.045*j))
    arc('Snout fold',c,.17-.03*j,.011,hide,.25,pi-.25,X,U,10,.1-.012*j)
ball('Nose',q+V((.055,-.62,-.235)),(.085,.06,.066),nose,12)
ball('Nose shine',q+V((.035,-.668,-.205)),.016,spark,6)
cord('Dry smile',[q+V((-.16,-.33,-.25)),q+V((-.02,-.46,-.34)),q+V((.13,-.47,-.34)),q+V((.25,-.3,-.23))],(.009,.016,.016,.009),ink,12,6)
for s in sides:
    e=q+V((s*.185,-.285,.075))
    eye(e,.143,pearl,iris,ink,spark,s*-.02+.04,18)
    cord('Upper lid',[e+V((-.14,-.03,.05)),e+V((-.02,-.12,.21)),e+V((.14,-.03,.05))],(.012,.03,.012),umber,10,8)
    cord('Lower lid',[e+V((-.12,-.07,-.07)),e+V((0,-.1,-.17)),e+V((.12,-.07,-.07))],(.008,.018,.008),umber,9,6)
# Brow shield: three rows of scutes, widest above the eyes.
def brow(a,t,k=1.06):
    return q+V((.4*k*sin(a)*cos(t),-.36*k*cos(a)*cos(t),.37*k*sin(t)))
for t,n,w,mat in ((.62,5,.9,umber),(.95,4,.8,dun),(1.27,3,.75,umber)):
    for j in range(n):
        a=w*(j-(n-1)/2)*.46/(cos(t)+.32)
        p=brow(a,t)
        d=(p-q).normalized()
        barrel('Brow plate',p,.108,.05,mat,d,6,.09)
        barrel('Brow plate heart',p+d*.03,.066,.018,edge,d,6,.052)
cord('Brow hem',[brow(-1.15,.32,1.05),brow(-.55,.62,1.08),brow(.55,.62,1.08),brow(1.15,.32,1.05)],(.018,.034,.034,.018),edge,14,7)
for s in sides:
    key='ear_'+('l' if s<0 else 'r')
    a=q+V((s*.25,.07,.24))
    ear=joint(key,a,head)
    action(ear,(5,(0,-s*8,0)),(13,(0,s*13,0)),(19,(0,s*8,0)))
    pts=[a,a+V((s*.13,.02,.15)),a+V((s*.26,.03,.31)),a+V((s*.27,.02,.44))]
    plume('Mule ear',pts,[.05,.19,.15,.008],.42,hide,12,10)
    plume('Ear lining',[v-Y*.05 for v in pts],[.015,.13,.1,.004],.34,rose,11,9)
select(head)
# Surveyor's pencil behind the near ear.
line('Pencil',q+V((-.41,-.2,.16)),q+V((-.2,.0,.44)),.026,gold,7)
line('Pencil point',q+V((-.41,-.2,.16)),q+V((-.448,-.236,.11)),.026,mark,7,.004)
save()
