# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Natalie the Newt leans over a pool lip. Wide flat face, vermilion skin, a
long paddle tail with a pale fin and one plain silver cuff on each wrist.
The cuffs match and carry no address."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='natalie-the-newt'
start(slug,3.55,(0,0,.98))
root=subject(slug,'Show both cuffs',{'W15':['bound','true'],'W23':['joined','true']},
             'When the room shows a translation row, rise out of the pool and lift both silver cuffs. In W15 that is the '
             'NAT table after a request. In W23 it is the matched binding. Both cuffs rise together, so neither village is chosen.')
red=col('Vermilion','ef4a2c')
coral=col('Lit vermilion','ff7a4e')
wine=col('Back shade','a92a2a')
peach=col('Belly','ffc98c')
butter=col('Throat','ffe6b4',glow=.06)
spot=col('Spot','ffb23e',glow=.08)
fin=col('Tail fin','ffb7a0',glow=.16)
ray=col('Fin ray','f5785f')
silver=col('Silver','dfe8f2',.6,.16)
steel=col('Silver shade','8d9db5',.5)
stone=col('Pool stone','4c7f92')
cap=col('Pool cap','9fd0cf')
water=col('Water','1c8fa3',.2,.12)
ripple=col('Ripple','8fe6dc',glow=.25)
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('River iris','2166b8',.2,.2)
ink=col('Lacquer','1c1220',.1)
spark=col('Glint','fffbe9',glow=1.2)

# A small basin. The front lip carries her weight.
N=30
def rim(a,k=1,z=0): return V((1.14*k*cos(a),.07+.55*k*sin(a),z))
mesh('Basin wall',[rim(tau*i/N,k,z) for k,z in ((1.0,0),(1.06,.14),(1.02,.35)) for i in range(N)],m.panels(N,3),stone,smooth=True)
mesh('Basin floor',[rim(tau*i/N,1,.0) for i in range(N)],[tuple(reversed(range(N)))],stone)
sweep('Rounded lip',[rim(tau*i/36,1,.37) for i in range(36)],.085,cap,9,True)
mesh('Still water',[rim(tau*i/N,.95,.385) for i in range(N)],[tuple(range(N))],water)
for k in (.62,.8): sweep('Ripple',[rim(tau*i/30,k,.392) for i in range(30)],.011,ripple,5,True)

# The tail leaves the water at the far side and never moves the basin.
tail=joint('tail',(-.45,.28,.36))
action(tail,(5,(0,-5,0)),(13,(0,17,0)),(16,(0,11,0)),(19,(0,13,0)))
path=[(-.3,.26,.3),(-.86,.34,.38),(-1.32,.3,.72),(-1.12,.24,1.3)]
cord('Paddle tail',path,(.23,.17,.12,.03),red,20,13)
sp=list(curve(path,20))
for sgn,mat in ((1,fin),(-1,fin)):
    edge,base=[],[]
    for i in range(5,20):
        d=(sp[min(i+1,19)]-sp[i-1]).normalized()
        n=V((-d.z,0,d.x))*sgn
        t=(i-5)/14
        base.append(sp[i]+n*.05-Y*.02)
        edge.append(sp[i]+n*(.09+.24*sin(pi*min(1,t*.95+.06))**.8)-Y*.02)
    n=len(base)
    vs=[p+Y*d for d in (-.022,.022) for p in base+edge]
    o=2*n
    fs=[]
    for i in range(n-1):
        fs+=[(i,i+1,n+i+1,n+i),(o+i,o+n+i,o+n+i+1,o+i+1),(n+i,n+i+1,o+n+i+1,o+n+i)]
    mesh('Paddle fin',vs,fs,mat,smooth=False)
    for i in range(1,n-1,2): line('Fin ray',base[i]-Y*.03,base[i].lerp(edge[i],.88)-Y*.026,.012,ray,5,.004)
    sweep('Fin edge',[p-Y*.012 for p in edge],.014,ray,5)

body=joint('body',(0,.12,.42))
action(body,(5,(4,0,0),(0,0,-.03)),(13,(-9,0,0),(0,.02,.265)),(16,(-6,0,0),(0,.02,.235)),(19,(-7,0,0),(0,.02,.25)))
loft('Long body',[(.07,0,.14,.36,.29),(.2,0,.14,.4,.32),(.46,0,.1,.47,.35),(.7,0,.02,.44,.33),(.88,0,-.04,.3,.24)],red,26)
loft('Peach belly',[(.075,0,-.01,.24,.2),(.2,0,-.03,.28,.22),(.46,0,-.09,.33,.24),(.7,0,-.15,.28,.22),(.84,0,-.16,.18,.15)],peach,20)
for k in range(4): cord('Belly crease',[(-.2,-.24-.02*k,.2+.14*k),(0,-.285-.025*k,.18+.14*k),(.2,-.24-.02*k,.2+.14*k)],(.005,.012,.005),coral,9,5)

for s in sides:
    A=V((s*.4,-.1,.68))
    arm=joint('arm_'+('l' if s<0 else 'r'),tuple(A),body)
    action(arm,(5,(0,s*2,0)),(13,(0,-s*80,0)),(16,(0,-s*64,0)),(19,(0,-s*69,0)))
    E=V((s*.82,-.34,.62))
    W=V((s*.98,-.52,.45))
    H=V((s*1.06,-.58,.36))
    ball('Shoulder',A,(.18,.17,.17),red,16)
    cord('Arm',[A,A.lerp(E,.7)+Z*.1,E+Z*.02,W],(.15,.13,.11,.1),red,15,13)
    axis=(H-A.lerp(E,.8)).normalized()
    barrel('Silver cuff',W,.15,.17,silver,axis,22,.16)
    for k in (-1,1): barrel('Cuff rim',W+axis*.085*k,.17,.035,steel,axis,22)
    ball('Cuff boss',W+V((0,-.15,.05)),(.045,.03,.045),steel,12)
    ball('Broad hand',H,(.14,.12,.1),coral,16)
    for j in range(4):
        a=V((s*(.12-.075*j),-.1-.02*(1.5-abs(j-1.5)),-.07))
        cord('Toe',[H+a*.35,H+a+Z*.02,H+a*1.65-Z*.02],(.045,.038,.032),coral,8,8)
        ball('Toe pad',H+a*1.68-Z*.02,(.046,.044,.038),peach,10)

head=joint('head',(0,-.02,.86),body)
action(head,(5,(6,0,0),(0,0,-.02)),(13,(5,-5,0)),(16,(4,-3,0)),(19,(4,-4,0)))
q=V((0,-.16,1.0))
loft('Broad flat head',[(q.z-.24,0,q.y-.02,.3,.25),(q.z-.16,0,q.y-.04,.53,.37),(q.z-.02,0,q.y-.04,.64,.42),(q.z+.12,0,q.y-.0,.58,.38),(q.z+.24,0,q.y+.05,.38,.28),(q.z+.29,0,q.y+.07,.16,.14)],red,30)
loft('Butter jaw',[(q.z-.27,0,q.y-.05,.26,.24),(q.z-.2,0,q.y-.08,.47,.36),(q.z-.1,0,q.y-.075,.585,.4),(q.z-.055,0,q.y-.06,.6,.395)],butter,28)
cord('Wide smile',[q+V((-.6,-.15,-.0)),q+V((-.36,-.56,-.13)),q+V((.36,-.56,-.13)),q+V((.6,-.15,-.0))],(.012,.022,.022,.012),ink,22,7)
for s in sides:
    ball('Smile corner',q+V((s*.55,-.23,-.02)),(.045,.04,.04),wine,10)
    p=q+V((s*.33,-.24,.26))
    ball('Eye mound',p+V((0,.07,-.02)),(.24,.21,.235),coral,20)
    eye(p,.19,pearl,iris,ink,spark,-s*.08,22)
    cord('Upper lid',[p+V((-s*.16,-.03,.2)),p+V((s*.01,-.11,.26)),p+V((s*.18,-.01,.07))],(.016,.04,.016),wine,11,9)
    ball('Nostril',q+V((s*.09,-.45,.045)),(.022,.014,.016),wine,8)
    for x,y,z,r in ((.5,-.27,.09,.045),(.56,-.17,.16,.03),(.42,-.36,.045,.03)): ball('Gold spot',q+V((s*x,y,z)),(r,r*.5,r),spot,10)
    ball('Blush',q+V((s*.43,-.37,-.055)),(.07,.03,.04),coral,10)
save()
