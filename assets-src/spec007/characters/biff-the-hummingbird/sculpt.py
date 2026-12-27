# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Biff the hummingbird. Upright on the air in a brass hourglass harness, with
two raised fans whose tips fade to pale streaks. A copper needle of a bill."""
import sys
from math import sqrt
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='biff-the-hummingbird'
start(slug,2.4,(0,0,.98))
root=subject(slug,'Beat once and listen',{'W06':['heartbeat','true']},
             'When the player completes his side quest, sweep both fans down, lift the mallet and listen to the peer '
             'next door. The far bridge and the primary probe leave him at rest, because his single-hop session cannot '
             'see them. The glass shows no interval.')
jade=col('Emerald','15945f')
leaf=col('Bright emerald','35c983',.15,.03)
deep=col('Deep bottle','0c4f4a')
sea=col('Wing teal','1f7f8c')
mist=col('Fading vane','8fe0d2',glow=.12)
haze=col('Blurred tip','e9fff6',glow=.34)
ruby=col('Ruby gorget','d92f4b',.2,.06)
flame=col('Gorget light','ff8a5e',.1,.12)
down=col('Ivory down','fbf1da',glow=.08)
bill=col('Copper needle','d27a2c',.3)
keel=col('Bill keel','6d3520')
strap=col('Harness strap','6a3323')
gold=col('Gilt','ffca57',.55,.12)
brass=col('Brass','c97b2e',.5)
glass=col('Hourglass','c9f3ee',.1,.16)
sand=col('Coral sand','f2694a',glow=.1)
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Bark iris','8a4a1d',.2,.12)
ink=col('Lacquer','14161c',.1)
spark=col('Glint','fffbe9',glow=1.2)
foot=col('Slate foot','4a4258')

def front(c,r,x,z,out=0):
    """The point on an upright ellipsoid nearest the audience at x, z."""
    k=max(0,1-((x-c[0])/r[0])**2-((z-c[2])/r[2])**2)
    return V((x,c[1]-r[1]*sqrt(k)-out,z))

# Forked tail. Its longest quill marks the resting height.
for i in range(7):
    k=i-3
    e=V((.13*k+.02,.12-.015*abs(k),.0+.075*(3-abs(k))*.9+.004))
    o=V((.045*k,.1,.52))
    plume('Tail quill',[o,(o+e)/2+V((.03*k,.02,0)),e],[.05,.085,.02],.3,deep if i%2 else jade,10,7)
    cord('Tail shaft',[o-Y*.02,(o+e)/2+V((.03*k,-.01,0)),e-Y*.01],(.008,.008,.003),mist,8,5)
c,r=(0,0,.83),(.31,.27,.44)
ball('Upright body',c,r,jade,24)
ball('Ivory breast',(0,-.075,.86),(.235,.22,.35),down,20)
for row in range(4):
    n=5-row%2
    for k in range(n):
        x=(k-(n-1)/2)*.125
        z=.7-.09*row
        p=front(c,r,x,z,.0)
        plume('Belly scale',[p+Z*.06,p-Y*.022,p-Z*.075+Y*.02],[.03,.062,.004],.35,leaf if (k+row)%2 else jade,6,6)
# Hourglass harness: two straps, one belt, a small glass on the breastbone.
for s in sides:
    cord('Harness strap',[(s*.24,.08,1.14),(s*.27,-.24,1.04),(s*.12,-.34,.9),(s*.02,-.33,.78)],(.028,.028,.028,.028),strap,13,7)
    ball('Strap stud',(s*.205,-.235,1.0),.026,gold,8)
arc('Harness belt',(0,.0,.66),.293,.032,strap,u=X,v=Y,n=28,h=.256)
g=V((0,-.37,.79))
loft('Glass',[(g.z-.125,g.x,g.y,.092,.075),(g.z-.07,g.x,g.y,.088,.072),(g.z,g.x,g.y,.018,.018),
     (g.z+.07,g.x,g.y,.088,.072),(g.z+.125,g.x,g.y,.092,.075)],glass,14)
for s in sides:
    barrel('Hourglass plate',g+Z*(s*.14),.118,.028,gold,Z,14)
    ball('Sand',g+V((0,-.045,s*.082)),(.062,.043,.036),sand,10)
    line('Hourglass post',g+V((s*.1,-.015,-.13)),g+V((s*.1,-.015,.13)),.013,brass,7)

# Two feet: one tucked, one with a felt mallet for beating the check.
cord('Tucked foot',[(-.09,-.2,.47),(-.12,-.29,.4),(-.08,-.34,.41)],(.026,.022,.018),foot,7,7)
for j in (-1,0,1): cord('Tucked toe',[(-.08,-.34,.41),(-.08+.04*j,-.39,.4),(-.08+.05*j,-.39,.35)],(.016,.013,.004),foot,6,6)
mallet=joint('mallet',(.1,-.2,.48))
action(mallet,(5,(0,14,0)),(13,(-12,-62,0),(.0,-.02,.02)),(19,(-10,-52,0),(.0,-.02,.015)))
cord('Beating foot',[(.1,-.2,.48),(.16,-.29,.42),(.2,-.33,.4)],(.026,.022,.02),foot,7,7)
line('Mallet stick',(.13,-.34,.45),(.44,-.36,.27),.015,brass,7)
ball('Felt mallet',(.46,-.36,.26),(.075,.07,.07),ruby,12)
arc('Mallet band',(.41,-.36,.29),.05,.012,gold,u=Y,v=V((.5,0,.86)),n=12)
for j in range(3): cord('Beating toe',[(.2,-.32,.42),(.2+.03*j,-.375,.415-.02*j),(.21+.03*j,-.375,.375-.02*j)],(.018,.016,.01),foot,6,6)

def fan(s,owner):
    """A silent fan. Each vane fades into a pale tip and two loose streaks."""
    o=V((s*.2,.07,1.08))
    ball('Wing shoulder',o+V((s*.03,.0,.0)),(.12,.1,.13),leaf,14)
    for i in range(8):
        a=.2+.142*i
        n=.88-.022*(i-3)**2*.55
        d=V((s*cos(a),0,sin(a)))
        side=V((-s*sin(a),0,cos(a)))
        y=.09-.012*i
        b=o+Y*(y-.07)
        mid=b+d*(n*.45)-side*.03
        e=b+d*n
        plume('Vane',[b+d*.03,mid,b+d*(n*.76)],[.03,.078,.05],.2,sea if i%2 else deep,9,6)
        plume('Fading vane',[b+d*(n*.55),b+d*(n*.78)-side*.005,e-d*.02],[.056,.062,.035],.18,mist,7,6)
        plume('Blurred tip',[b+d*(n*.82),b+d*(n*.93),e],[.045,.05,.006],.16,haze,6,6)
        cord('Vane shaft',[b-Y*.02,mid-Y*.025,b+d*(n*.72)-Y*.018],(.009,.008,.003),leaf,8,5)
    for k,rad in enumerate((.7,.83)):
        pts=[o+V((s*rad*cos(t),-.05,rad*sin(t))) for t in [.27+.16*j+.05*k for j in range(6)]]
        sweep('Air streak',pts,[.002,.007,.009,.009,.007,.002],haze,5)
    for i in range(5):
        a=.25+.23*i
        d=V((s*cos(a),0,sin(a)))
        plume('Covert',[o-Y*.05,o-Y*.075+d*.16,o-Y*.03+d*.33],[.04,.065,.006],.35,leaf if i%2 else jade,7,6)
for s,key,turn in ((-1,'wing_west',-1),(1,'wing_east',1)):
    w=joint(key,(s*.2,.07,1.08),root)
    action(w,(4,(0,-6*s,0)),(11,(8,84*s,0)),(15,(3,62*s,0)),(19,(5,68*s,0)))
    fan(s,w)

head=joint('head',(0,-.02,1.18),root)
action(head,(5,(3,-3,0)),(13,(-3,11,-9)),(19,(-2,8,-7)))
h,q=(0,-.07,1.4),(.315,.285,.275)
ball('Round head',h,q,leaf,24)
ball('Dark nape',(0,.02,1.46),(.31,.27,.26),jade,20)
# Ruby gorget in three shining rows.
for row in range(3):
    n=6-row
    for k in range(n):
        x=(k-(n-1)/2)*.098
        p=V((x,-.29+.55*x*x+.012*row,1.235-.075*row))
        plume('Gorget scale',[p+V((0,.02,.045)),p-Y*.02,p+V((0,.0,-.06))],[.03,.055,.004],.4,flame if (k+row)%3==0 else ruby,6,6)
for s in sides:
    p=V((s*.135,-.3,1.455))
    ball('Pale eye ring',p+Y*.05,(.142,.07,.145),down,16)
    eye(p,.112,pearl,iris,ink,spark,.14,18)
    cord('Eye lid',[p+V((-.125,-.02,.06)),p+V((0,-.055,.21)),p+V((.125,-.02,.06))],(.006,.017,.006),deep,9,7)
for i in range(3):
    plume('Crest wisp',[(.0-.03*i,-.02,1.64),(-.04-.05*i,.02,1.73),(-.12-.075*i,.03,1.735-.03*i)],[.025,.034,.003],.5,leaf if i%2 else jade,8,6)
# The needle points to his neighbour, across the picture and slightly down.
o=V((.05,-.33,1.36))
cord('Copper needle',[o,o+V((.3,-.07,-.03)),o+V((.86,-.1,-.14))],(.056,.03,.006),bill,14,9)
cord('Bill seam',[o+V((.03,-.045,-.018)),o+V((.32,-.1,-.045)),o+V((.8,-.112,-.138))],(.008,.007,.002),keel,12,5)
ball('Bill root',o+V((-.01,.02,.0)),(.075,.06,.06),jade,12)
save()
