# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Gary the Gateway. A long neck rises out of a low saddle of mossy stone.
One cuffed foot faces the city, the other carries the counter's stamp."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='gary-the-gateway'
start(slug,3.72,(0,0,1.42))
root=subject(slug,'Stamp the arrival',{'W01':['opened','true']},
             'After the old frame is opened, stamp a local receipt and lift the foot to show it. '
             'The receipt covers this counter. It promises nothing about the rest of the trip.')
stone=col('Saddle stone','8f9d80')
slate=col('Deep slate','586a58')
chalk=col('Worn edge','c9cfae')
moss=col('Moss','7fae34')
lime=col('New moss','b9d150')
skin=col('Tortoise hide','a3b45a')
dark=col('Neck fold','74853f')
sand=col('Throat','dcca86')
beak=col('Horn beak','b98a45')
claw=col('Toe horn','f0dfae')
pearl=col('Porcelain','fff6dd',glow=.36)
iris=col('Hazel','b8701f',.2,.36)
ink=col('Lacquer','1d211d',.1,.36)
spark=col('Glint','fffbe6',glow=1.15)
teal=col('Counter baize','14706f')
navy=col('Cuff lining','123a48')
brass=col('Brass','cc7a2a',.5)
gold=col('Gilt','ffca55',.56,.12)
visor=col('Eyeshade','2f9d74',.12,.12)
wax=col('Sealing wax','c8323a')
fire=col('Impression','d9402f',glow=.36)
paper=col('Receipt','f3dfb4',glow=.36)
petal=col('Daisy','fff7e6',glow=.1)
leather=col('Satchel','8a4a2a')

# Hind feet and a stubby tail stay planted throughout the stamp.
for s in sides:
    x=s*.86-.1
    loft('Hind leg',[(0,x,.42,.27,.29),(.09,x,.41,.3,.32),(.32,x,.42,.27,.28),(.72,x-s*.06,.42,.31,.3)],skin,16)
    for j in (-1,0,1):
        ball('Hind claw',(x+j*.15,.115-.02*(j==0),.075),(.062,.06,.07),claw,9)
plume('Tail',[(-.86,.6,.62),(-1.2,.62,.52),(-1.3,.6,.34)],[.15,.09,.006],.8,skin,9,9)

shell=joint('saddle',(-.1,.25,.62))
action(shell,(5,(2,0,0),(0,0,.02)),(8,(-2.4,0,0),(0,0,-.03)),(11,(1.1,0,0),(0,0,.018)),(19,(-.8,1.2,0),(0,0,.004)))
c=V((-.12,.12,.78))
ball('Under shell',c-Z*.06,(1.22,.66,.32),sand,26)
def dome(a,t):
    """Azimuth and rise. The saddle is high behind the neck and low at the hem."""
    lift=1+.13*max(0,-sin(a))*sin(t)
    return c+V((1.31*cos(a)*cos(t),.67*sin(a)*cos(t),1.12*sin(t)*lift-.03))
rings=9
n=32
rows=[[dome(tau*i/n,pi*.5*j/rings) for i in range(n)] for j in range(rings)]
mesh('Stone saddle',[v for row in rows for v in row]+[c+Z*1.09],
     m.panels(n,rings)+[(n*(rings-1)+i,n*(rings-1)+(i+1)%n,n*rings) for i in range(n)],stone,smooth=True)
sweep('Saddle hem',[c+V((1.36*cos(tau*i/40),.72*sin(tau*i/40),-.03+.05*max(0,-sin(tau*i/40))**3)) for i in range(40)],
      .075,slate,8,True)
def scute(a,t,r,mat,k=6):
    p=dome(a,t)
    q=(dome(a+.02,t)-dome(a-.02,t)).cross(dome(a,t+.02)-dome(a,t-.02)).normalized()
    if q.dot(p-c)<0: q=-q
    barrel('Scute rim',p-q*.01,r,.075,slate,q,k,r*.93)
    barrel('Scute',p+q*.032,r*.86,.06,mat,q,k,r*.7)
    barrel('Growth ring',p+q*.064,r*.52,.026,chalk,q,k,r*.44)
    barrel('Worn heart',p+q*.076,r*.36,.02,mat,q,k,r*.3)
    return p+q*.07,q
from random import Random
dice=Random(174)
tops=[]
for t,count,r,off in [(.27,10,.33,.0),(.78,7,.345,.35)]:
    for i in range(count):
        a=tau*(i+off)/count
        scute(a,t,r,[stone,chalk,stone,slate][(i*3+count)%4])
        tops.append((a,t))
for i in range(5): scute(tau*(i+.5)/5,1.24,.27,[chalk,stone][i%2])
for a,t in tops:
    # Moss gathers in the seams on the upper edge of each plate.
    for k in range(dice.randint(4,6)):
        p=dome(a+dice.uniform(-.3,.3),t+dice.uniform(.16,.3))
        p+=(p-c).normalized()*.045
        ball('Moss',p,(dice.uniform(.08,.15),dice.uniform(.07,.11),dice.uniform(.045,.08)),
             moss if k%2 else lime,8)
for a,t in [(-1.0,1.0),(-2.25,.95),(-2.5,.5),(-.72,.45)]:
    p=dome(a,t)+F*.085
    for i in range(6):
        ball('Daisy petal',p+X*.045*cos(tau*i/6)+U*.045*sin(tau*i/6),(.03,.014,.03),petal,6)
    ball('Daisy eye',p+F*.018,.024,gold,7)
# The raised front of the saddle clears his neck.
sweep('Saddle arch',[c+V((.14+.56*cos(pi*i/16),-.62-.05*sin(pi*i/16),.16+.62*sin(pi*i/16))) for i in range(17)],.085,slate,9)
sweep('Arch trim',[c+V((.14+.56*cos(pi*i/16),-.695-.05*sin(pi*i/16),.16+.62*sin(pi*i/16))) for i in range(17)],.022,gold,6)
ball('Neck hollow',c+V((.14,-.53,.26)),(.5,.16,.46),navy,18)

# Two nameplates, one for each side of the counter.
def digit(p,ch,h,mat):
    if ch=='0': arc('Numeral',p,h*.3,h*.075,mat,u=X,v=U,n=14,h=h*.46)
    elif ch=='1':
        line('Numeral',p-U*h*.46,p+U*h*.46,h*.085,mat,6)
        line('Numeral',p+U*h*.46,p+U*h*.24-X*h*.2,h*.075,mat,6)
    else: line('Numeral',p-U*h*.46-X*h*.2,p+U*h*.46+X*h*.2,h*.07,mat,6)
for s,text in ((-1,'0/0'),(1,'0/1')):
    p=c+V((s*.86+.02,-.66,.1))
    block('Nameplate back',p,(.5,.07,.27),brass,.02,(-asin(.4),0,0))
    block('Nameplate',p+F*.035,(.43,.04,.2),navy,.012,(-asin(.4),0,0))
    for i,ch in enumerate(text): digit(p+F*.07+X*((i-1)*.115),ch,.13,pearl)
    for j in sides: ball('Plate screw',p+F*.05+X*(j*.225),.018,gold,6)

# Neck, throat and head follow the stamp as one long lever.
neck=joint('neck',(.02,-.3,1.0))
action(neck,(5,(-4,2,0),(0,.01,.03)),(8,(3,-2,0),(0,.01,-.07)),(12,(1,-5,0),(0,0,-.02)),(19,(2,-7,0),(-.01,.0,-.04)))
path=[(.02,-.24,.92),(.02,-.6,1.08),(.03,-.5,1.5),(.03,-.3,1.72),(.05,-.29,2.12)]
cord('Long neck',path,(.27,.24,.2,.205,.225),skin,18,18)
spine=list(curve(path,18))
for i in range(4,16,2):
    a=(spine[i+1]-spine[i-1]).normalized()
    side=X.cross(a).normalized()
    arc('Neck fold',spine[i],.226-.003*abs(i-10),.016,dark,u=X,v=side,n=18)
plume('Throat',[V((.02,-.74,1.12)),V((.03,-.72,1.45)),V((.04,-.52,1.72)),V((.05,-.51,1.95))],[.1,.13,.12,.1],.35,sand,12,9)
cord('Neckerchief',[(-.25,-.48,1.28),(-.1,-.81,1.2),(.16,-.81,1.2),(.3,-.48,1.28)],(.05,.075,.075,.05),wax,12,8)
ball('Kerchief knot',(.03,-.81,1.225),(.075,.055,.07),fire,10)
for s in sides:
    plume('Kerchief end',[(.03,-.82,1.2),(.03+s*.09,-.85,1.1),(.03+s*.12,-.83,1.0)],[.03,.07,.01],.35,wax,8,8)

q=V((.05,-.31,2.36))
ball('Head',q,(.47,.38,.36),skin,26)
ball('Brow ridge',q+V((0,-.06,.16)),(.43,.31,.2),skin,20)
ball('Crown spot',q+V((-.12,.08,.335)),(.13,.1,.025),dark,10)
ball('Long muzzle',q+V((0,-.27,-.12)),(.34,.22,.2),sand,20)
ball('Beak',q+V((0,-.4,-.03)),(.2,.115,.115),beak,14,(-.3,0,0))
for s in sides:
    ball('Nostril',q+V((s*.065,-.5,.015)),(.02,.014,.02),ink,7)
    eye(q+V((s*.21,-.285,.12)),.172,pearl,iris,ink,spark,s*.07-.03,20)
    cord('Heavy lid',[q+V((s*.05,-.33,.245)),q+V((s*.22,-.45,.36)),q+V((s*.4,-.27,.14))],(.016,.04,.016),dark,11,9)
    cord('Lower lid',[q+V((s*.07,-.41,.03)),q+V((s*.21,-.46,-.035)),q+V((s*.35,-.33,.045))],(.01,.022,.008),dark,10,7)
    ball('Cheek fold',q+V((s*.33,-.17,-.12)),(.12,.13,.11),skin,12)
    # Half-moon counting spectacles sit low on the beak.
    p=q+V((s*.185,-.505,-.005))
    arc('Half-moon rim',p,.125,.015,gold,pi,tau,X,U,14,h=.105)
    line('Half-moon bar',p-X*.125,p+X*.125,.013,gold,6)
    cord('Temple wire',[p+X*(s*.125),q+V((s*.42,-.32,.05)),q+V((s*.46,-.05,.08))],.011,gold,9,5)
line('Spectacle bridge',q+V((-.06,-.505,-.005)),q+V((.06,-.505,-.005)),.013,gold,6)
cord('Patient smile',[q+V((-.27,-.36,-.13)),q+V((-.12,-.5,-.235)),q+V((.14,-.51,-.235)),q+V((.29,-.34,-.1))],(.01,.018,.018,.01),ink,15,6)
ball('Smile crease',q+V((.29,-.345,-.095)),(.028,.018,.032),dark,8)
# Night clerk's eyeshade. The Ancient Tortoise keeps the postal cap.
sweep('Eyeshade band',[q+V((.455*cos(a),.02+.375*sin(a),.3+.03*sin(a))) for a in [pi+pi*i/20 for i in range(21)]],.034,navy,8)
visorv=[]
for i in range(17):
    a=pi*1.1+pi*.8*i/16
    for rr,dz in ((1,.0),(1.27,-.035)):
        visorv.append(q+V((.44*rr*cos(a),.02+.37*rr*sin(a),.335+dz+.06*sin((a-pi)))))
mesh('Green eyeshade',visorv,[(i*2,i*2+1,i*2+3,i*2+2) for i in range(16)],visor,smooth=True)
sweep('Shade rim',[visorv[i*2+1] for i in range(17)],.016,gold,6)

# West foot and its plain cuff. It never leaves the counter.
def foot(x,y,stamp):
    loft('Front leg',[(.16,x,y,.3,.29),(.34,x,y+.01,.275,.27),(.58,x*.95,y+.1,.255,.24),(.77,x*.9,y+.3,.21,.19)],skin,18)
    loft('Elephant foot',[(.07 if stamp else 0,x,y-.03,.3,.3),(.09,x,y-.04,.345,.335),(.2,x,y-.02,.325,.31),(.27,x,y,.29,.28)],skin,18)
    for j in range(4):
        a=-pi*.5+(j-1.5)*.5
        ball('Toe horn',(x+.31*cos(a),y-.04+.31*sin(a),.125),(.072,.06,.066),claw,10)
    loft('Cuff',[(.3,x,y+.005,.315,.305),(.33,x,y+.01,.345,.335),(.53,x*.97,y+.035,.33,.32),(.56,x*.965,y+.04,.3,.29)],
         navy if stamp else teal,20)
    for z,k in ((.335,.348),(.525,.333)):
        arc('Cuff braid',(x*.985,y+.02,z),k,.022,gold,n=24)
    for j in (-1,0,1):
        ball('Cuff stud',(x+j*.1,y-.33+abs(j)*.018,.43),.03,brass if j else gold,8)
# Counting eyes and a broad beak carry the expression down the lane.
pivot=V((.05,-.76,2.8))
for o in neck.children:
    if o.type=='MESH' and min((o.location+v.co).z for v in o.data.vertices)>1.93:
        for v in o.data.vertices: v.co*=1.24
        o.location=pivot+(o.location-pivot)*1.24
select(root)
foot(.87,-.42,False)
plume('Knee moss',[(1.04,-.5,.62),(.9,-.64,.66),(.74,-.58,.62)],[.02,.05,.02],.6,moss,7,7)

# Counter pad, slip and the finished impression belong to the floor.
x,y=-.84,-.46
block('Stamp pad',(x,y,.018),(.86,.66,.036),leather,.012)
block('Receipt slip',(x,y,.042),(.76,.56,.014),paper,.004)
barrel('Impression',(x,y-.02,.0515),.2,.007,fire,n=24)
barrel('Impression heart',(x,y-.02,.056),.15,.006,paper,n=24)
for i in range(4):
    a=pi*i/4
    d=V((cos(a),sin(a),0))
    line('Compass mark',V((x,y-.02,.06))-d*(.13 if i%2==0 else .075),V((x,y-.02,.06))+d*(.13 if i%2==0 else .075),.011,fire,5)
for j in (-1,1):
    block('Receipt rule',(x+j*.29,y,.051),(.05,.42,.006),teal)
press=joint('stamp_foot',(-.74,-.2,.86))
action(press,(5,(-13,0,0),(0,.02,.16)),(8,(0,0,0),(0,0,.0)),(10,(0,0,0),(0,0,.0)),
       (15,(-24,6,0),(-.05,.1,.17)),(19,(-21,5,0),(-.04,.09,.135)))
foot(x,y,True)
barrel('Stamp collar',(x,y-.03,.092),.31,.03,brass,n=24)
barrel('Stamp face',(x,y-.03,.072),.27,.024,wax,n=24)
arc('Raised ring',(x,y-.03,.0595),.18,.013,gold,n=24)
for i in range(4):
    a=pi*i/4
    d=V((cos(a),sin(a),0))
    k=.13 if i%2==0 else .075
    line('Raised compass',V((x,y-.03,.0605))-d*k,V((x,y-.03,.0605))+d*k,.011,gold,5)
save()
