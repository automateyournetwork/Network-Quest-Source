# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Dora the DR dragon. Tiny, scarlet and standing on a borrowed chair. Bellows
cheeks, stub wings and one absurdly long tail that ends in a blank pennant."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *
from mathutils import Matrix

slug='dora-the-dr-dragon'
start(slug,3.1,(0,0,1.33))
root=subject(slug,'Strike up the Council',{'W10':['designated','Bruno']},
             'When the room names the last designated router, throw up the baton, both wings and both cheeks. '
             'She conducts the Council. She holds neither seat, and nothing she wears names one.')
scarlet=col('Scarlet hide','e0392f')
flame=col('Lit scale','ff6a3d')
wine=col('Wine shadow','8d1f2c')
apricot=col('Apricot belly','ffc27a')
crease=col('Belly crease','d9823f')
cream=col('Horn cream','fff0c9',glow=.08)
plum=col('Plum crest','5a2050')
mauve=col('Crest edge','9a3f78')
membrane=col('Wing silk','ff9a4a',glow=.06)
rib=col('Wing rib','a3262d')
pearl=col('Porcelain','fff8ea',glow=.2)
iris=col('Sea iris','14838a',.2,.18)
ink=col('Lacquer','1a1018',.1)
spark=col('Glint','fffbe9',glow=1.2)
teal=col('Chair paint','1f8a86')
deep=col('Chair shade','0f5058')
seat=col('Cushion','f0c45c')
gold=col('Gilt','ffca57',.55,.12)
white=col('Baton chalk','fffdf5',glow=.4)
wood=col('Baton grip','6a3323')
cloth=col('Blank pennant','ffd768',glow=.1)

# A small bentwood chair. It is not one of the Council's two seats.
for x in sides:
    for y in sides:
        cord('Chair leg',[(x*.34,y*.24,.5),(x*.37,y*.28,.28),(x*.46,y*.35,.03)],(.05,.042,.036),teal,8,8)
        ball('Leg cap',(x*.46,y*.35,.035),(.055,.055,.035),gold,8)
    line('Side rung',(x*.4,-.29,.22),(x*.4,.29,.22),.024,deep,7)
    cord('Chair back',[(x*.34,.27,.52),(x*.46,.4,.8),(x*.36,.43,1.08)],(.045,.04,.036),teal,10,8)
line('Front rung',(-.4,-.29,.27),(.4,-.29,.27),.024,deep,7)
cord('Back rail',[(-.37,.43,1.04),(0,.47,1.2),(.37,.43,1.04)],(.05,.06,.05),teal,12,8)
loft('Seat frame',[(.48,0,0,.43,.33),(.57,0,0,.45,.35)],deep,22,.8)
loft('Seat cushion',[(.56,0,0,.43,.33),(.62,0,0,.45,.35),(.67,0,0,.39,.3)],seat,22,.8)
for k in range(9):
    a=-pi+pi*k/8
    ball('Seat tack',(.445*cos(a),.345*sin(a),.525),.018,gold,6)

# The tail runs down the chair, then straight up like a flagpole.
tail=joint('tail',(.24,.2,.85))
action(tail,(5,(0,2,0)),(13,(0,-5,0)),(19,(0,-4,0)))
path=[(.12,.16,.84),(.62,.28,.5),(.98,.2,.62),(.93,.16,1.55),(.87,.12,2.52)]
cord('Pennant tail',path,(.2,.15,.1,.066,.03),scarlet,24,10)
spine=list(curve(path,24))
for i in range(4,23,2):
    p=spine[i]
    ball('Tail scute',p+V((.05,-.055+.0008*i,0)),(.035,.03,.045),flame if i%4 else wine,7)
top=spine[-1]
plume('Blank pennant',[top+V((.02,-.03,-.04)),top+V((-.2,-.06,.02)),top+V((-.32,-.03,-.2)),top+V((-.56,-.05,-.16))],[.17,.14,.1,.006],.16,cloth,13,8)
cord('Pennant hem',[top+V((-.0,-.05,-.18)),top+V((-.2,-.085,-.12)),top+V((-.32,-.06,-.3)),top+V((-.54,-.06,-.17))],(.014,.014,.012,.004),wine,12,6)
ball('Pennant knot',top,(.045,.045,.06),gold,9)

select(root)
# Pear body, turned-out toes, soft plates down the front.
for s in sides:
    ball('Haunch',(s*.24,.0,.83),(.2,.24,.2),scarlet,16)
    ball('Foot',(s*.24,-.17,.72),(.145,.2,.075),flame,14)
    for j in (-1,0,1): cord('Toe claw',[(s*.24+j*.075,-.32,.71),(s*.24+j*.08,-.38,.72),(s*.24+j*.085,-.41,.68)],(.028,.022,.003),cream,6,6)
loft('Pear body',[(.7,0,.03,.24,.2),(.8,0,.02,.35,.28),(.98,0,.02,.36,.29),(1.18,0,.03,.29,.24),(1.36,0,.03,.2,.18)],scarlet,24)
for k in range(5):
    z=.8+.11*k
    w=(.21,.24,.23,.2,.16)[k]
    y=(-.235,-.262,-.255,-.225,-.185)[k]
    ball('Belly plate',(0,y,z),(w,.055,.066),apricot,16)
    cord('Plate crease',[(-w*.8,y-.012,z-.052),(0,y-.05,z-.062),(w*.8,y-.012,z-.052)],(.005,.012,.005),crease,8,5)

def wing(s,part):
    """Folded down at rest. Two ribs and one scalloped sheet."""
    r=V((s*.17,.2,1.22))
    pts=[(0,0),(.17,.05),(.36,-.12),(.54,-.76),(.38,-.61),(.29,-.72),(.18,-.52),(.08,-.55),(.0,-.25)]
    plaque('Wing sheet',[(r.x+s*x,r.z+z) for x,z in pts],r.y,.035,membrane)
    cord('Wing arm',[r,r+V((s*.22,-.03,.1)),r+V((s*.36,-.03,-.12))],(.05,.045,.035),scarlet,9,8)
    for x,z in ((.54,-.76),(.29,-.72),(.08,-.55)):
        a=r+V((s*.34,-.035,-.1)) if x>.2 else r+V((s*.1,-.035,.02))
        cord('Wing rib',[a,a.lerp(r+V((s*x,-.035,z)),.5)+X*(s*.035),r+V((s*x,-.035,z))],(.026,.02,.006),rib,9,6)
    cord('Wing thumb',[r+V((s*.33,-.03,-.04)),r+V((s*.4,-.05,.02)),r+V((s*.42,-.06,.08))],(.03,.022,.003),cream,6,6)
for s,key in ((-1,'wing_west'),(1,'wing_east')):
    part=joint(key,(s*.17,.2,1.22))
    action(part,(5,(0,s*8,0)),(13,(0,-s*108,0),(0,0,.05)),(19,(0,-s*100,0),(0,0,.04)))
    wing(s,part)

def hand(p,s,down):
    ball('Paw',p,(.085,.08,.08),flame,12)
    for j in (-1,0,1):
        q=p+V((s*.03+j*.045,-.055,-.055*down))
        cord('Finger claw',[q,q+V((0,-.03,-.03*down)),q+V((0,-.03,-.065*down))],(.022,.016,.003),cream,5,6)
arm=joint('baton_arm',(-.25,-.08,1.24))
action(arm,(5,(0,-8,0)),(13,(0,97,0),(.02,-.2,.1)),(19,(0,88,0),(.0,-.19,.08)))
cord('Baton sleeve',[(-.24,-.06,1.24),(-.5,-.16,1.16),(-.56,-.3,.96)],(.12,.1,.075),scarlet,12,11)
h=V((-.57,-.32,.93))
line('Baton',h+V((.08,.0,.015)),h+V((-.41,-.05,-.074)),.03,white,9,.018)
barrel('Baton cork',h+V((.09,0,.017)),.05,.13,wood,V((-.42,-.05,-.08)),10,.035)
ball('Baton tip',h+V((-.41,-.05,-.074)),.053,white,9)
hand(h,-1,1)
arm=joint('free_arm',(.25,-.08,1.24))
action(arm,(5,(0,8,0)),(13,(0,-88,0),(0,0,.04)),(19,(0,-78,0),(0,0,.03)))
cord('Free sleeve',[(.24,-.06,1.24),(.45,-.16,1.15),(.5,-.3,.94)],(.12,.1,.075),scarlet,12,11)
hand(V((.5,-.32,.91)),1,1)

neck=joint('head',(0,-.02,1.34))
action(neck,(5,(5,0,0),(0,0,-.03)),(13,(-11,-5,0),(0,.02,.07)),(19,(-8,-4,0),(0,.015,.055)))
q=V((0,-.1,1.72))
ball('Broad head',q,(.45,.37,.36),scarlet,26)
ball('Crown bump',q+V((0,.04,.12)),(.36,.32,.28),scarlet,20)
for s in sides:
    cord('Curled horn',[q+V((s*.23,.04,.27)),q+V((s*.37,.08,.47)),q+V((s*.27,.05,.62)),q+V((s*.2,.0,.55))],(.085,.07,.045,.006),cream,13,10)
    for k in (.2,.42): 
        p=list(curve([q+V((s*.23,.04,.27)),q+V((s*.37,.08,.47)),q+V((s*.27,.05,.62)),q+V((s*.2,.0,.55))],20))[int(k*20)]
        ball('Horn ring',p,(.078-.05*k,.078-.05*k,.022),apricot,10)
    for j in range(3):
        a=q+V((s*.4,.04,.1-.1*j))
        plume('Ear frill',[a,a+V((s*.13,.02,.09-.05*j)),a+V((s*(.25-.03*j),.03,.1-.11*j))],[.05,.065,.004],.35,plum if j%2 else mauve,8,7)
    p=q+V((s*.165,-.27,.1))
    ball('Eye socket',p+Y*.05,(.165,.09,.165),wine,14)
    eye(p,.142,pearl,iris,ink,spark,-s*.08,20)
    cord('Cross lid',[p+V((-s*.14,-.07,.105)),p+V((s*.0,-.125,.16)),p+V((s*.15,-.045,.13))],(.016,.045,.014),flame,10,8)
    plume('Stern brow',[p+V((-s*.12,-.07,.185)),p+V((s*.03,-.11,.235)),p+V((s*.19,-.03,.235))],[.02,.04,.004],.7,plum,9,7)
ball('Short muzzle',q+V((0,-.31,-.13)),(.25,.17,.13),flame,20)
ball('Chin',q+V((0,-.27,-.235)),(.18,.13,.065),apricot,16)
for s in sides:
    ball('Nostril hill',q+V((s*.1,-.44,-.07)),(.06,.045,.048),flame,12)
    ball('Nostril',q+V((s*.1,-.48,-.06)),(.026,.016,.022),ink,8)
cord('Set mouth',[q+V((-.2,-.36,-.17)),q+V((-.07,-.47,-.195)),q+V((.07,-.47,-.195)),q+V((.2,-.36,-.17))],(.006,.014,.014,.006),ink,12,6)
cord('Snaggle tooth',[q+V((.1,-.45,-.2)),q+V((.105,-.475,-.16)),q+V((.1,-.47,-.12))],(.026,.02,.004),cream,6,7)
# One loose curl of plum hair. Uneven on purpose, so it never reads as bars.
for a,b,c,r in [((0,.02,.3),(-.14,.0,.5),(-.27,-.03,.38),.075),((.03,.04,.33),(.05,.02,.62),(-.12,-.02,.6),.07),((.06,.08,.3),(.22,.05,.44),(.13,.02,.55),.055)]:
    cord('Crest curl',[q+V(a),q+V(b),q+V(c)],(r,r*.9,.012),plum,11,9)
    ball('Curl end',q+V(c),r*.42,mauve,8)
# Bellows cheeks fill outward.
for s,key in ((-1,'cheek_west'),(1,'cheek_east')):
    c=q+V((s*.27,-.2,-.12))
    puff=joint(key,tuple(c),neck)
    action(puff,(5,(0,0,0),(-s*.02,.02,0)),(13,(0,0,0),(s*.12,-.09,.015)),(19,(0,0,0),(s*.1,-.075,.01)))
    ball('Bellows cheek',c,(.2,.18,.185),scarlet,20)
    ball('Cheek glow',c+V((s*.03,-.1,.0)),(.13,.095,.125),flame,14)
    for j in range(3): arc('Bellows pleat',c+V((s*(.05+.035*j),0,0)),.183-.022*j,.012,wine,u=V((0,-1,0)),v=Z,a=-1.2,end=1.2,n=12)
save()
