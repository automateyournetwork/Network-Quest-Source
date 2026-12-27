# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Veronica the VRF rabbit stands behind a travelling bureau that splits down
the middle. One lop ear hangs over each half. Round, cream and upright, with
spectacles, a pillbox cap and two flared coat tails. Both halves match."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='veronica-the-vrf-rabbit'
start(slug,3.75,(0,0,1.45))
root=subject(slug,'Open both halves',{'W15':['tables','true'],'W18':['ticket','true']},
             'Part the bureau and lift both ears together. In W15 this follows a request entering its own table. A merged '
             'table jams and leaves the bureau shut. In W18 it follows a filed X4 reply. Neither half opens first or further.')
fur=col('Cream fur','fff0d6',glow=.05)
warm=col('Warm fur','ecd0a8')
silk=col('Ear silk','eba79a')
cocoa=col('Cocoa line','7b4a3c')
green=col('Bottle coat','1d7a5c')
dark=col('Coat shade','0f473c')
mint=col('Coat lining','8fdcb4',glow=.06)
vest=col('Marigold vest','f0a53a')
bow=col('Plum bow','8d2f69')
cherry=col('Pillbox','d8404a')
gold=col('Gilt','ffca57',.55,.12)
brass=col('Brass','c97b2e',.5)
wood=col('Walnut','9a5430')
panel=col('Drawer front','d58d4d')
strap=col('Strap','4a2430')
inside=col('Drawer shade','3a1f28')
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Hazel iris','9a5a22',.2,.2)
ink=col('Lacquer','1a1218',.1)
spark=col('Glint','fffbe9',glow=1.2)

for s in sides:
    cord('Long foot',[(s*.24,.22,.105),(s*.27,-.1,.13),(s*.31,-.4,.095)],(.1,.13,.085),fur,12,12)
    for j in (-1,0,1): cord('Toe line',[(s*.31+j*.045,-.4,.14),(s*.31+j*.05,-.475,.11),(s*.31+j*.05,-.485,.06)],(.005,.009,.004),cocoa,6,5)
    # Two flared tails sweep out behind the bureau.
    plume('Coat tail',[(s*.2,.18,.98),(s*.62,.32,.86),(s*.74,.38,.5),(s*1.02,.36,.2)],[.14,.24,.27,.1],.3,green,15,12)
    plume('Tail lining',[(s*.3,.1,.86),(s*.62,.235,.78),(s*.74,.29,.48),(s*.98,.29,.24)],[.05,.15,.18,.05],.25,mint,13,10)
    cord('Tail braid',[(s*.44,.2,1.0),(s*.88,.3,.86),(s*.98,.33,.5),(s*1.1,.33,.2)],(.014,.018,.018,.012),gold,14,6)

body=joint('body',(0,.08,.3))
action(body,(5,(3,0,0),(0,0,-.04)),(13,(-3,0,0),(0,0,.05)),(16,(0,0,0),(0,0,.02)),(19,(-1,0,0),(0,0,.03)))
loft('Bottle coat',[(.2,0,.08,.33,.28),(.42,0,.07,.42,.33),(.72,0,.05,.42,.33),(.98,0,.03,.36,.29),(1.17,0,.0,.25,.22)],green,26)
loft('Marigold vest',[(.3,0,-.08,.2,.21),(.52,0,-.12,.27,.23),(.8,0,-.12,.25,.22),(1.05,0,-.1,.17,.17)],vest,20)
for s in sides: cord('Coat lapel',[(s*.13,-.23,1.12),(s*.29,-.3,.95),(s*.27,-.35,.7),(s*.18,-.33,.5)],(.04,.08,.055,.02),dark,14,9)
for k in range(3): ball('Vest button',(0,-.345+.006*abs(k-1),.9-.15*k),(.03,.02,.03),gold,10)

head=joint('head',(0,.0,1.18),body)
action(head,(5,(5,0,0),(0,0,-.025)),(13,(-5,0,0),(0,0,.04)),(19,(-2,0,0),(0,0,.02)))
q=V((0,-.06,1.58))
ball('Round head',q,(.47,.41,.42),fur,30)
for s in sides:
    ball('Cheek',q+V((s*.23,-.2,-.16)),(.24,.21,.2),fur,20)
    ball('Muzzle',q+V((s*.085,-.375,-.13)),(.125,.095,.1),warm,16)
    ball('Blush',q+V((s*.31,-.33,-.12)),(.065,.03,.04),silk,10)
    p=q+V((s*.175,-.33,.07))
    eye(p,.135,pearl,iris,ink,spark,-s*.07,22)
    arc('Spectacle rim',p-Y*.105+Z*.03,.165,.02,gold,u=X,v=V((0,.4,.917)),n=30)
    cord('Spectacle arm',[p+V((s*.16,-.1,.05)),p+V((s*.23,.05,.07)),p+V((s*.27,.2,.08))],(.014,.014,.012),gold,7,6)
    plume('Brow',[p+V((-s*.09,-.04,.245)),p+V((s*.03,-.05,.265)),p+V((s*.14,.02,.19))],[.012,.026,.004],.6,cocoa,8,7)
    for j in (-1,0,1): cord('Whisker',[q+V((s*.17,-.43,-.13+.025*j)),q+V((s*.36,-.42,-.12+.055*j)),q+V((s*.53,-.33,-.14+.085*j))],(.008,.007,.002),cocoa,7,5)
    block('Front tooth',q+V((s*.031,-.43,-.245)),(.056,.035,.085),pearl,.008)
line('Spectacle bridge',q+V((-.03,-.445,.12)),q+V((.03,-.445,.12)),.016,gold,7)
ball('Nose',q+V((0,-.475,-.065)),(.06,.04,.045),silk,14)
cord('Lip line',[q+V((-.11,-.44,-.175)),q+V((0,-.5,-.2)),q+V((.11,-.44,-.175))],(.004,.01,.004),cocoa,9,5)
for s in sides: ball('Plum bow',(s*.15,-.3,1.14),(.14,.07,.095),bow,14,(0,-s*.25,0))
ball('Bow knot',(0,-.345,1.14),(.055,.05,.06),gold,12)
barrel('Pillbox',q+V((0,-.0,.46)),.235,.15,cherry,(0,-.08,1),26,.225)
barrel('Pillbox braid',q+V((0,-.0,.405)),.248,.04,gold,(0,-.08,1),26)
ball('Pillbox button',q+V((0,-.02,.55)),(.045,.045,.03),gold,12)
for k in range(3): plume('Forelock',[q+V((-.04+.04*k,-.2,.34)),q+V((-.07+.07*k,-.33,.34)),q+V((-.1+.1*k,-.39,.26))],[.03,.04,.004],.7,warm if k==1 else fur,7,7)

# A short rise, a knuckle and the long lop. Both ears share every key.
for s in sides:
    side='l' if s<0 else 'r'
    R=q+V((s*.27,.05,.24))
    K=q+V((s*.55,.02,.33))
    base=joint('ear_'+side,tuple(R),head)
    action(base,(5,(0,s*6,0)),(13,(0,-s*30,0)),(16,(0,-s*20,0)),(19,(0,-s*24,0)))
    cord('Ear root',[R-V((s*.05,0,.06)),R.lerp(K,.5)+Z*.04,K],(.13,.14,.15),fur,10,14)
    ball('Ear knuckle',K,(.155,.115,.155),fur,18)
    lop=joint('lop_'+side,tuple(K),base)
    action(lop,(5,(0,s*9,0)),(13,(0,-s*142,0)),(16,(0,-s*122,0)),(19,(0,-s*129,0)))
    T=[K,K+V((s*.17,-.05,-.22)),K+V((s*.14,-.12,-.58)),K+V((s*.03,-.16,-.8))]
    plume('Lop ear',T,[.13,.23,.24,.05],.42,fur,17,13)
    plume('Ear silk',[v+V((0,-.075,0)) for v in map(V,[T[0]+V((s*.03,0,-.08)),T[1],T[2],T[3]+Z*.1])],[.05,.14,.15,.02],.25,silk,15,10)

# Coat arms rest on the bureau, then open to both sides.
for s in sides:
    A=V((s*.32,-.02,1.02))
    arm=joint('arm_'+('l' if s<0 else 'r'),tuple(A),body)
    action(arm,(5,(0,s*4,0)),(13,(0,-s*64,s*30)),(16,(0,-s*50,s*24)),(19,(0,-s*55,s*26)))
    P=V((s*.4,-.52,1.05))
    ball('Coat shoulder',A,(.16,.16,.16),green,16)
    cord('Coat sleeve',[A,(s*.52,-.18,.86),(s*.45,-.42,.99)],(.14,.13,.11),green,13,13)
    barrel('Sleeve cuff',P+V((s*.02,.1,-.03)),.12,.07,gold,V((-s*.05,-.2,.09)),18)
    ball('Paw',P,(.115,.12,.1),fur,16)
    for j in (-1,0,1): cord('Paw line',[P+V((j*.045,-.1,.04)),P+V((j*.05,-.125,-.01)),P+V((j*.05,-.11,-.05))],(.005,.009,.004),cocoa,6,5)

# The bureau. Same drawers, same knobs, same straps on each half.
for s in sides:
    A=V((s*.31,-.5,.06))
    half=joint('half_'+('l' if s<0 else 'r'),tuple(A))
    action(half,(5,zero,(-s*.0,0,0)),(13,(0,0,-s*19),(s*.6,.03,0)),(16,(0,0,-s*13),(s*.54,.03,0)),(19,(0,0,-s*15),(s*.565,.03,0)))
    block('Bureau half',(s*.305,-.5,.51),(.58,.4,.92),wood,.03)
    block('Bureau lid',(s*.305,-.5,.985),(.6,.44,.06),strap,.015)
    for z in (.27,.53,.79):
        block('Drawer shade',(s*.305,-.703,z),(.47,.02,.225),inside,.006)
        block('Drawer front',(s*.305,-.716,z),(.43,.03,.185),panel,.014)
        ball('Drawer knob',(s*.305,-.745,z),(.034,.03,.034),gold,12)
    for x in (.045,.565):
        block('Brass edge',(s*x,-.705,.51),(.05,.035,.93),brass,.01)
        for z in (.09,.93): ball('Edge stud',(s*x,-.73,z),(.02,.014,.02),gold,8)
    for x in (.1,.51): ball('Bureau foot',(s*x,-.55,.032),(.055,.055,.03),brass,10)
    arc('Carry handle',(s*.6,-.5,.62),.09,.018,brass,u=Y,v=Z,n=16)
save()
