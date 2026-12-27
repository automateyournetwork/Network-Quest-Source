# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Rupert the RP red panda, curled in an even fork. A round cinnamon face, tear
marks, dark paws and one enormous ringed tail built as a chain. The tail wraps
round his own feet. It lies along no path."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='rupert-the-rp-red-panda'
start(slug,3.4,(0,0,1.2))
root=subject(slug,'Uncurl over the meeting place',{'W16':['tree','shared']},
             'While the score reads the shared tree, uncurl the tail straight up over the meeting place, lift the head and open '
             'both paws. When the score reads the source tree he curls up again. The tail marks where he sits, never a branch.')
cinnamon=col('Cinnamon coat','c9502a')
flame=col('Lit coat','ee7b3c')
rust=col('Rust shade','8b2f20')
band=col('Tail band','ffcf8f')
cream=col('Cream mask','fff0d8',glow=.06)
soot=col('Soot paw','35202c')
pad=col('Paw pad','a8616a')
bark=col('Bark','7d4a34')
light=col('Cut wood','e7b67a')
ring=col('Wood ring','a86d42')
moss=col('Moss','4f9a5c')
leaf=col('Leaf','8fcf6a',glow=.05)
scarf=col('Night scarf','3b3f8f')
gold=col('Gilt','ffca57',.55,.12)
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Amber iris','a65a1c',.2,.22)
ink=col('Lacquer','1a1016',.1)
spark=col('Glint','fffbe9',glow=1.2)

# An even fork. Each arm has the same length, height and cut end.
loft('Branch foot',[(.0,0,.14,.34,.3),(.12,0,.14,.27,.25),(.3,0,.14,.25,.24)],bark,18)
for s in sides:
    arm=[(s*.02,.14,.25),(s*.5,.16,.24),(s*.92,.16,.34),(s*1.2,.16,.62)]
    cord('Fork arm',arm,(.23,.2,.17,.14),bark,16,13)
    e=V((s*1.2,.16,.62))
    d=V((s*.28,0,.28)).normalized()
    barrel('Cut end',e+d*.005,.135,.035,light,d,18)
    barrel('Growth ring',e+d*.02,.08,.012,ring,d,16)
    barrel('Growth heart',e+d*.024,.05,.012,light,d,14)
    for k in range(3): cord('Bark line',[(s*(.25+.2*k),-.05,.3+.05*k),(s*(.4+.2*k),-.05,.27+.09*k),(s*(.52+.18*k),.0,.32+.13*k)],(.006,.014,.005),rust,8,5)
    for k,(x,z) in enumerate(((1.0,.62),(1.1,.68),(.92,.56))): plume('Fork leaf',[(s*x,.08,z-.04),(s*(x+.02),.0,z+.07),(s*(x-.03),-.02,z+.17)],[.02,.06,.005],.3,leaf if k%2 else moss,8,7)
    ball('Moss',(s*.6,.03,.35),(.16,.12,.06),moss,12)

# Haunches fill the fork.
ball('Curled body',(0,.14,.78),(.56,.42,.44),cinnamon,28)
ball('Soot belly',(0,-.1,.74),(.38,.27,.34),soot,22)
for s in sides:
    ball('Haunch',(s*.4,-.02,.58),(.27,.32,.27),cinnamon,20)
    cord('Tucked foot',[(s*.36,-.2,.44),(s*.35,-.38,.42),(s*.3,-.5,.44)],(.12,.12,.1),soot,10,12)
    for j in (-1,0,1): ball('Toe pad',(s*.3+j*.055,-.595,.45),(.027,.02,.03),pad,8)

body=joint('body',(0,.1,.85))
action(body,(5,(5,0,0),(0,0,-.04)),(13,(-4,0,0),(0,0,.09)),(19,(-2,0,0),(0,0,.07)))
loft('Chest',[(.8,0,.08,.46,.36),(1.0,0,.04,.41,.34),(1.2,0,.0,.3,.27)],cinnamon,24)
loft('Soot bib',[(.82,0,-.08,.3,.25),(1.02,0,-.1,.26,.24),(1.18,0,-.08,.18,.2)],soot,18)
arc('Night scarf',(0,-.02,1.14),.31,.075,scarf,n=26,h=.27)
arc('Scarf edge',(0,-.03,1.2),.3,.018,gold,n=26,h=.262)

head=joint('head',(0,-.02,1.2),body)
action(head,(5,(6,0,0),(0,0,-.03)),(13,(-6,-8,0),(0,0,.08)),(16,(-3,-5,0),(0,0,.06)),(19,(-4,-6,0),(0,0,.065)))
q=V((0,-.14,1.46))
ball('Round face',q,(.56,.42,.43),cinnamon,32)
ball('Lit forehead',q+V((0,-.09,.18)),(.36,.32,.25),flame,22)
for s in sides:
    ball('Cheek ruff',q+V((s*.38,-.12,-.13)),(.25,.23,.2),cream,20)
    for k in range(4): plume('Ruff point',[q+V((s*.42,-.17,-.06-.07*k)),q+V((s*.58,-.17,-.07-.09*k)),q+V((s*(.7-.04*k),-.12,-.06-.115*k))],[.05,.065,.006],.5,cream,8,8)
    E=q+V((s*.42,.02,.33))
    plume('Ear back',[E-V((s*.08,0,.1)),E+V((s*.05,0,.12)),E+V((s*.13,0,.32))],[.17,.17,.02],.5,cream,12,11)
    plume('Ear inner',[E+V((-s*.03,-.085,0)),E+V((s*.05,-.09,.11)),E+V((s*.1,-.055,.23))],[.08,.095,.01],.3,rust,10,9)
    p=q+V((s*.2,-.33,.06))
    plume('Cream brow',[p+V((-s*.09,-.02,.15)),p+V((s*.02,-.045,.235)),p+V((s*.14,.0,.17))],[.05,.085,.02],.5,cream,9,9)
    cord('Tear mark',[p+V((s*.02,-.02,-.08)),p+V((s*.09,.0,-.21)),p+V((s*.13,.05,-.31))],(.09,.07,.02),rust,10,9)
    eye(p,.14,pearl,iris,ink,spark,-s*.07,22)
    cord('Sleepy lid',[p+V((-.12,-.03,.07)),p+V((0,-.115,.14)),p+V((.12,-.03,.07))],(.012,.034,.012),rust,10,8)
    ball('Muzzle',q+V((s*.085,-.41,-.14)),(.125,.09,.095),cream,16)
    for j in (0,1): cord('Whisker',[q+V((s*.17,-.46,-.14-.03*j)),q+V((s*.32,-.46,-.15-.06*j)),q+V((s*.46,-.38,-.15-.1*j))],(.007,.006,.002),soot,7,5)
ball('Nose',q+V((0,-.5,-.075)),(.075,.05,.05),soot,14)
ball('Nose shine',q+V((-.022,-.54,-.055)),(.02,.01,.01),spark,7)
cord('Soft smile',[q+V((-.1,-.475,-.18)),q+V((0,-.51,-.205)),q+V((.1,-.475,-.18))],(.005,.012,.005),soot,9,5)

# Short arms fold over the tail and open together.
for s in sides:
    A=V((s*.33,-.08,1.04))
    arm=joint('arm_'+('l' if s<0 else 'r'),tuple(A),body)
    action(arm,(5,(0,s*5,0)),(13,(0,-s*82,0)),(16,(0,-s*68,0)),(19,(0,-s*73,0)))
    H=V((s*.24,-.52,.76))
    ball('Soot shoulder',A,(.15,.15,.15),cinnamon,14)
    cord('Soot arm',[A,(s*.52,-.26,.86),H],(.14,.12,.1),soot,13,12)
    ball('Soot paw',H,(.115,.1,.105),soot,14)
    ball('Paw pad',H+V((0,-.085,.0)),(.055,.025,.045),pad,10)

# The ringed tail. Six rigid links lie round the feet, then stand in a slow S.
L=.335
rest=[196,186,180,172,150,112]
high=[18,54,86,106,96,62]
wide=[.165,.2,.215,.21,.185,.145]
p=V((.72,-.5,.5))
owner=None
turn=0
for i,(a,b,r) in enumerate(zip(rest,high,wide)):
    link=joint('tail_'+str(i+1),tuple(p),owner)
    want=a-b
    step=want-turn
    turn=want
    # Later links start later, so the curl opens from the base.
    action(link,(4+i//2,(0,-3,0)),(14+i//2,(0,step*1.03,0)),(19,(0,step,0)))
    d=V((cos(radians(a)),0,sin(radians(a))))
    e=p+d*L
    after=wide[i+1] if i<5 else .03
    ball('Tail joint',p,(r,r*.86,r),cinnamon,18)
    cord('Tail link',[p,p.lerp(e,.5),e],(r,(r+after)/2+.03,after),cinnamon if i<5 else soot,9,16)
    c=p+d*L*.52
    barrel('Cream ring',c,(r+after)/2+.028,.12,band,d,20)
    for k in (-1,1): barrel('Ring edge',c+d*.066*k,(r+after)/2+.024,.02,rust,d,20)
    if i==5: ball('Soot tip',e-d*.03,(.075,.07,.08),soot,14)
    owner,p=link,e
save()
