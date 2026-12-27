# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Pimothy the PIM penguin, caught mid-step. Black tailcoat, white mask, one
raised foot and a long forked baton held upright. Its three tips stand at one
height. The baton points at no path."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='pimothy-the-pim-penguin'
start(slug,3.75,(0,0,1.5))
root=subject(slug,'Bow for the filed score',{'W16':['filed','true']},
             'When the filed score folds the echo away, lower the baton and bow with one flipper thrown wide. The room '
             'announces this bow. Neither tree reading moves him, and the raised baton never marks a direction.')
black=col('Tailcoat','20243c')
sheen=col('Coat sheen','46527e')
lining=col('Tail lining','7a2f6b')
white=col('Shirt front','fff7ea',glow=.08)
pleat=col('Shirt pleat','d5d3de')
orange=col('Saffron bill','f79a2b')
deep=col('Bill shade','c9641e')
cherry=col('Bow tie','e0424f',glow=.06)
wine=col('Bow shade','8f2338')
gold=col('Gilt','ffca57',.55,.12)
reed=col('Reed baton','f3cf86',glow=.1)
bind=col('Baton binding','a85a2c')
glass=col('Baton glass','9ff0ea',glow=.45)
rose=col('Blush','f3a08e')
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Lagoon iris','1c8f96',.2,.2)
ink=col('Lacquer','12101c',.1)
spark=col('Glint','fffbe9',glow=1.2)

# One foot planted, one foot kicked up on its heel.
def foot(x,y,z,lift):
    o=V((x,y,z))
    ball('Heel',o+V((0,.08,.07)),(.17,.17,.07),orange,16)
    for j in (-1,0,1):
        tip=o+V((j*.17,-.36,.05+lift))
        cord('Web toe',[o+V((0,.05,.08)),o.lerp(tip,.6)+Z*.05,tip],(.09,.09,.055),orange,9,10)
        cord('Toe nail',[tip,tip+V((j*.02,-.07,.0)),tip+V((j*.03,-.1,-.03))],(.03,.022,.004),deep,5,7)
    line('Ankle',o+V((0,.08,.08)),V((x*.72,.05,.5)),.1,orange,12,.12)
foot(.3,-.02,.008,0)
foot(-.42,-.12,.12,.13)

body=joint('bow',(0,.05,.42))
action(body,(5,(-3,-5,0),(0,0,.01)),(13,(16,25,0),(-.1,.06,-.05)),(16,(12,20,0),(-.1,.06,-.055)),(19,(13,22,0),(-.1,.06,-.06)))
loft('Round tailcoat',[(.3,0,.04,.26,.24),(.44,0,.03,.5,.42),(.75,0,.02,.63,.5),(1.1,0,.02,.62,.49),(1.45,0,.02,.5,.41),(1.72,0,.02,.36,.31)],black,32)
loft('Shirt front',[(.4,0,-.12,.28,.27),(.75,0,-.17,.42,.35),(1.1,0,-.17,.4,.34),(1.45,0,-.13,.29,.28),(1.68,0,-.09,.2,.2)],white,26)
for s in sides:
    cord('Shirt pleat',[(s*.12,-.36,1.58),(s*.17,-.5,1.2),(s*.14,-.51,.78)],(.006,.012,.006),pleat,12,5)
    cord('Satin lapel',[(s*.17,-.29,1.7),(s*.37,-.36,1.42),(s*.45,-.4,1.1),(s*.3,-.44,.82)],(.05,.1,.08,.015),sheen,16,9)
    # Two long tails flick outward behind the step.
    plume('Coat tail',[(s*.2,.36,1.0),(s*.36,.5,.62),(s*.5,.5,.42),(s*.7,.44,.33)],[.14,.2,.15,.012],.35,black,14,11)
    plume('Tail lining',[(s*.26,.31,.8),(s*.4,.42,.55),(s*.52,.43,.44),(s*.67,.39,.36)],[.04,.11,.08,.008],.3,lining,12,9)
for k in range(3): ball('Shirt stud',(0,-.485-.022*(1-abs(k-1)),1.34-.19*k),(.034,.024,.034),gold,11)
for s in sides:
    ball('Bow tie',(s*.16,-.31,1.67),(.165,.08,.115),cherry,16,(0,-s*.28,0))
    cord('Bow fold',[(s*.05,-.375,1.67),(s*.15,-.392,1.68),(s*.25,-.375,1.7)],(.005,.012,.005),wine,7,5)
ball('Bow knot',(0,-.36,1.67),(.065,.055,.075),wine,14)

def flipper(s,A,E,T):
    A,E,T=map(V,(A,E,T))
    ball('Flipper shoulder',A,(.19,.18,.19),black,16)
    plume('Flipper',[A,A.lerp(E,.6)+Z*.06,E,T],[.16,.2,.18,.045],.42,black,16,13)
    plume('Flipper face',[A.lerp(E,.3)-Y*.075,A.lerp(E,.7)+V((0,-.08,.04)),E-Y*.075,E.lerp(T,.85)-Y*.045],[.05,.12,.1,.015],.25,sheen,13,10)
free=joint('flipper_r',(.46,-.0,1.48),body)
action(free,(5,(0,8,0)),(13,(0,-40,0)),(16,(0,-26,0)),(19,(0,-31,0)))
flipper(1,(.46,0,1.48),(.98,-.08,1.36),(1.33,-.12,1.52))

lead=joint('flipper_l',(-.46,-.0,1.48),body)
action(lead,(5,(0,7,0)),(13,(0,-60,0)),(16,(0,-49,0)),(19,(0,-53,0)))
flipper(-1,(-.46,0,1.48),(-.92,-.1,1.5),(-1.22,-.14,1.72))
# The baton turns in the flipper. Its three tips share one height.
G=V((-1.06,-.26,1.6))
baton=joint('baton',tuple(G),lead)
action(baton,(5,(0,-5,0)),(9,(0,62,0),(0,-.3,0)),(13,(0,205,0),(0,-.08,0)),(16,(0,217,0)),(19,(0,212,0)))
line('Baton cork',G-Z*.3,G+Z*.06,.055,bind,12,.045)
ball('Baton pommel',G-Z*.32,(.065,.065,.055),gold,12)
line('Long baton',G,G+Z*.76,.034,reed,10,.028)
for z in (.12,.45,.72): barrel('Baton band',G+Z*z,.043,.045,bind,Z,12)
for j in (-1,0,1):
    b=[G+Z*.74,G+V((j*.2,0,.82)),G+V((j*.24,0,1.08))]
    cord('Baton branch',b,(.028,.026,.02),reed,10,8)
    ball('Baton tip',G+V((j*.24,0,1.11)),(.052,.052,.058),glass,12)

head=joint('head',(0,.0,1.74),body)
action(head,(5,(-3,4,0),(0,0,.01)),(13,(9,-10,0),(0,-.01,-.03)),(16,(7,-5,0),(0,-.01,-.02)),(19,(8,-7,0),(0,-.01,-.02)))
q=V((0,-.03,2.12))
ball('Night head',q,(.53,.46,.47),black,32)
for s in sides:
    ball('White mask',q+V((s*.18,-.2,-.0)),(.29,.275,.35),white,24,(0,s*.2,0))
    p=q+V((s*.19,-.4,.09))
    eye(p,.145,pearl,iris,ink,spark,-s*.08,22)
    cord('Upper lid',[p+V((-.13,-.02,.1)),p+V((0,-.095,.185)),p+V((.13,-.02,.1))],(.01,.026,.01),black,10,8)
    plume('Grand brow',[p+V((-s*.11,-.02,.27)),p+V((s*.04,-.06,.32)),p+V((s*.2,.05,.2))],[.014,.04,.005],.6,black,9,7)
    ball('Blush',q+V((s*.31,-.34,-.13)),(.075,.03,.045),rose,11)
cord('Bill',[q+V((0,-.4,-.05)),q+V((0,-.57,-.075)),q+V((0,-.69,-.14))],(.12,.09,.018),orange,11,13)
cord('Lower bill',[q+V((0,-.4,-.13)),q+V((0,-.53,-.16)),q+V((0,-.61,-.18))],(.085,.06,.012),deep,9,11)
for k in range(5): plume('Swept crest',[q+V((-.06+.03*k,.02,.42)),q+V((-.15+.06*k,.02,.56)),q+V((-.3+.09*k,.05,.63-.02*k))],[.05,.055,.004],.7,black if k%2 else sheen,9,7)
save()
