# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Deputy DAI the Bloodhound. Rump up, ears dragging, and a diamond nose
pressed to a strip of footprints on the case roll."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='deputy-dai-the-bloodhound'
start(slug,3.1,(0,0,1.08))
root=subject(slug,'Raise the nose',{'W04':['exception','permit']},
             'When the casebook prints a permit for the copied ARP, lift the nose from the last print and point the tail. '
             'The real switch still drops it. The prints name no sender, binding or verdict.')
coat=col('Cream coat','f0d3a4')
pale=col('Pale coat','fff0d0',glow=.05)
liver=col('Liver spot','9c4a2b')
bark=col('Dark liver','6a2c22')
ear=col('Ear velvet','843a27')
silk=col('Ear lining','c97a5c')
nose=col('Diamond nose','201a22',.1,.04)
pearl=col('Porcelain','fff8ea',glow=.16)
iris=col('Amber iris','c27a22',.2,.2)
ink=col('Lacquer','17131a',.1)
spark=col('Glint','fffbe9',glow=1.2)
droop=col('Rosy lid','d2695c')
teal=col('Deputy teal','146e70')
night=col('Hat shade','0f3f4c')
gold=col('Gilt','ffca57',.55,.12)
brass=col('Brass','c97b2e',.5)
paper=col('Case roll','ffeec4',glow=.26)
edge=col('Roll edge','c99a58')
print_=col('Dust print','5e4a58')
wine=col('Neckerchief','b52f3c')
claw=col('Claw','4a3230')

# High hindquarters set back and to the right of the head.
for s in sides:
    x=.62+s*.3
    loft('Hind leg',[(0,x,.36,.13,.17),(.07,x,.33,.16,.21),(.16,x,.36,.12,.14),(.4,x+s*.02,.44,.12,.14),(.62,x,.4,.2,.21),(.95,x-s*.05,.36,.25,.24)],coat,16)
    for j in (-1,0,1):
        ball('Hind toe',(x+j*.085,.14,.06),(.055,.07,.055),pale,9)
        ball('Hind claw',(x+j*.085,.075,.045),(.018,.026,.018),claw,6)
ball('Rump',(.6,.34,1.08),(.46,.36,.42),coat,24)
ball('Long back',(.28,.2,.94),(.56,.34,.4),coat,22,(0,.35,0))
for x,y,z,r,t in [(.78,.03,1.2,.19,.3),(.42,-.03,1.3,.13,-.4),(.98,.18,1.0,.13,.1),(.62,.02,.92,.1,.2)]:
    ball('Liver spot',(x,y+.02,z),(r,r*.45,r*.85),liver,14,(-.35,t,0))
chest=V((-.12,.06,.72))
ball('Deep chest',chest,(.56,.4,.46),coat,22)
for s in sides:
    x=-.12+s*.46
    cord('Foreleg',[(x*.9,.0,.78),(x+s*.05,-.06,.5),(x+s*.02,-.16,.16)],(.17,.145,.12),coat,12,13)
    ball('Forepaw',(x+s*.03,-.28,.09),(.17,.2,.09),pale,16)
    for j in (-1,0,1):
        ball('Toe',(x+s*.03+j*.095,-.43,.075),(.056,.07,.062),pale,10)
        ball('Claw',(x+s*.03+j*.095,-.495,.055),(.017,.026,.018),claw,6)
tail=joint('tail',(.86,.5,1.3))
action(tail,(5,(0,-9,0)),(9,(0,12,0)),(13,(0,-8,0)),(19,(0,4,0)))
cord('Whip tail',[(.8,.46,1.2),(1.1,.5,1.35),(1.2,.46,1.7),(1.0,.4,2.02)],(.11,.09,.062,.012),coat,16,11)
cord('Tail tip',[(1.11,.44,1.72),(1.1,.43,1.86),(1.0,.4,2.03)],(.062,.05,.008),liver,9,10)

# A strip of the dynamic ledger, pinned to a sloping board. No names on it.
select(root)
def sheet(u,v,d=0):
    """Board space: across, up the slope, proud of the paper."""
    a=.62
    return V((-.16+u,-.47+v*cos(a)-d*sin(a),.34+v*sin(a)+d*cos(a)))
slope=(.62,0,0)
block('Case board',sheet(0,.13,-.045),(1.72,.46,.07),bark,.02,slope)
block('Case paper',sheet(0,.13),(1.62,.4,.02),paper,.005,slope)
for s in sides:
    p=sheet(s*.84,.13,.02)
    barrel('Roll end',p,.085,.46,paper,sheet(0,1)-sheet(0,0),16)
    for t in sides: barrel('Roll cap',p+(sheet(0,1)-sheet(0,0))*(.235*t),.1,.035,edge,sheet(0,1)-sheet(0,0),14)
    line('Board leg',(-.16+s*.6,-.4,.008),(-.16+s*.62,-.36,.36),.045,bark,8)
for i in range(6):
    p=(-.66+.2*i,.19 if i%2 else .06)
    if i in (2,3): continue
    ball('Heel print',sheet(p[0]-.02,p[1],.012),(.042,.035,.006),print_,10,slope)
    for k in range(4):
        ball('Toe print',sheet(p[0]+.05-.012*abs(k-1.5),p[1]+(k-1.5)*.032,.012),(.015,.014,.005),print_,7,slope)

head=joint('head',(-.12,.0,1.12))
action(head,(5,(3,0,0),(0,0,-.008)),(12,(-13,-5,6),(0,.03,.06)),(19,(-10,-4,5),(0,.025,.045)))
q=V((-.16,-.16,1.32))
ball('Domed head',q,(.44,.4,.4),coat,26)
ball('Saddle patch',q+V((.19,-.1,.16)),(.28,.27,.25),liver,18,(0,.3,0))
ball('Neck',(-.1,.06,1.06),(.36,.32,.34),coat,18)
for s in sides:
    # Heavy folds pull the brow toward the nose.
    for k in range(3):
        cord('Brow fold',[q+V((s*.03,-.4+.02*k,.17+.065*k)),q+V((s*.17,-.385+.04*k,.235+.06*k)),q+V((s*.32,-.24+.05*k,.17+.05*k))],
             (.012,.026,.01),pale if s<0 else bark,10,7)
    p=q+V((s*.185,-.325,.045))
    ball('Eye fold',p+Y*.055,(.155,.09,.15),bark if s>0 else liver,14)
    eye(p,.13,pearl,iris,ink,spark,-s*.12,20)
    cord('Upper lid',[p+V((-.125,-.05,.055)),p+V((0,-.115,.13)),p+V((.125,-.05,.055))],(.012,.04,.012),coat if s<0 else liver,10,8)
    cord('Drooping lid',[p+V((-.11,-.06,-.07)),p+V((s*.02,-.115,-.165)),p+V((.11,-.06,-.07))],(.008,.024,.008),droop,10,7)
    # Jowls hang beside the nose and almost touch the paper.
    loft('Jowl',[(.62,q.x+s*.21,-.6,.05,.05),(.69,q.x+s*.21,-.6,.125,.115),(.85,q.x+s*.18,-.57,.165,.155),(1.03,q.x+s*.13,-.5,.15,.16),(1.17,q.x+s*.09,-.42,.09,.1)],pale,16)
    for k in range(4): ball('Whisker dot',(q.x+s*(.2+.035*(k%2)),-.735+.006*k,.78+.055*k),.012,bark,6)
    # Ears reach the floor and drag forward.
    path=[q+V((s*.33,.05,.23)),q+V((s*.72,-.02,.18)),q+V((s*.75,-.06,-.45)),q+V((s*.6,-.18,-.98)),(q.x+s*.84,-.44,.1)]
    plume('Dragging ear',path,[.1,.2,.21,.27,.05],.34,ear,18,11)
    plume('Ear lining',[V(p)-Y*.075+X*(-s*.03) for p in path],[.04,.1,.12,.17,.02],.24,silk,16,9)
    cord('Ear crease',[V(p)-Y*.11 for p in path[2:]],(.004,.014,.004),bark,14,5)
loft('Long muzzle',[(.75,q.x,-.55,.1,.1),(.84,q.x,-.56,.16,.13),(1.02,q.x,-.5,.17,.16),(1.22,q.x,-.36,.17,.17)],coat,18)
# Diamond nose, four hard facets, right at the prints.
p=V((q.x,-.68,.79))
mesh('Diamond nose',[p+V((-.155,.03,.01)),p+V((0,-.02,-.125)),p+V((.155,.03,.01)),p+V((0,.05,.15)),p+V((0,-.1,.02)),p+V((0,.12,.0))],
     [(0,1,4),(1,2,4),(2,3,4),(3,0,4),(1,0,5),(2,1,5),(3,2,5),(0,3,5)],nose)
for s in sides: ball('Nostril',p+V((s*.06,-.065,-.01)),(.022,.014,.018),ink,7)
ball('Nose shine',p+V((-.03,-.078,.065)),(.026,.012,.014),spark,7)
# Broad deputy's hat, tipped back so the eyes stay clear.
h=q+V((0,.07,.33))
hat=V((0,.2,1)).normalized()
barrel('Hat brim',h,.6,.045,teal,hat,32)
arc('Brim braid',h+Z*.008,.6,.021,gold,u=X,v=hat.cross(X).normalized(),n=36)
loft('Pinched crown',[(h.z,h.x,h.y,.37,.33),(h.z+.12,h.x,h.y+.03,.36,.32),(h.z+.27,h.x,h.y+.06,.29,.27),(h.z+.335,h.x,h.y+.07,.2,.19),(h.z+.35,h.x,h.y+.07,.08,.08)],teal,24)
loft('Hat band',[(h.z+.01,h.x,h.y,.385,.345),(h.z+.1,h.x,h.y+.02,.375,.335)],night,24)
cord('Crown pinch',[h+V((0,-.23,.25)),h+V((0,-.12,.34)),h+V((0,.12,.35))],(.012,.03,.012),night,10,7)
p=h+V((0,-.335,.1))
barrel('Hat shield',p,.105,.035,brass,F,6)
barrel('Shield face',p+F*.02,.078,.02,gold,F,6)
line('Shield bar',p+F*.034-X*.045,p+F*.034+X*.045,.012,night,6)
select(root)
cord('Neckerchief',[(-.52,-.03,.86),(-.4,-.36,.72),(.16,-.36,.72),(.3,-.03,.86)],(.05,.08,.08,.05),wine,14,8)
save()
