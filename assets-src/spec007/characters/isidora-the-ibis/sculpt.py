# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Isidora the Ibis steps up onto a broken lintel. Saffron, round and
upright, with overlapping lapis scales and a sickle bill that ends exactly
where the room hangs Reed's letter. No hook, no level spear, no goggles."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='isidora-the-ibis'
start(slug,3.5,(0,0,1.45))
root=subject(slug,'Release the letter',{'W12':['released','true']},
             'When the room releases Reed’s letter, swing the bill up and open and throw one scaled wing after it. '
             'The letter belongs to the room. The gesture reports a posted letter, never its delivery.')
saffron=col('Saffron','ec8f1c')
honey=col('Honey breast','ffb63f')
amber=col('Amber fold','c96f1f')
cream=col('Cream throat','fff0c8',glow=.08)
lapis=col('Lapis scale','2148a0')
blue=col('River scale','2f7fd0')
turq=col('Turquoise scale','2fb3b0')
deep=col('Lapis shade','152a63')
gold=col('Gilt','ffca57',.55,.12)
bill=col('Night bill','27243c',.1)
sheen=col('Bill sheen','6a6796')
rose=col('Mouth','d9605a')
leg=col('Clay leg','b5502f')
scale=col('Leg ring','7c2f24')
stone=col('Sandstone','dda066')
edge=col('Stone edge','f3c48a')
shade=col('Stone shade','a8683f')
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Lapis iris','2a62b8',.2,.16)
ink=col('Lacquer','14131f',.1)
spark=col('Glint','fffbe9',glow=1.2)

# One broken lintel stone. Its cut face is blank.
block('Lintel stone',(.36,.02,.21),(.98,.94,.42),stone,.045)
block('Lintel lip',(.36,.0,.4),(1.06,1.02,.07),edge,.02)
block('Lapis inlay',(.36,-.462,.2),(.74,.02,.075),lapis,.006)
for i,(x,y,r) in enumerate([(-.3,-.36,.07),(-.2,-.5,.045),(.98,-.42,.05)]): ball('Chip',(x,y,r*.6),(r,r*.8,r*.6),shade if i%2 else edge,6)

# Rear leg planted, front knee high on the stone.
def stilt(hip,knee,foot,toes):
    hip,knee,foot=map(V,(hip,knee,foot))
    line('Thigh',hip,knee,.075,saffron,12,.042)
    line('Shank',knee,foot+Z*.03,.038,leg,10,.034)
    ball('Knee',knee,(.062,.06,.062),scale,12)
    for k in range(4): barrel('Leg ring',knee.lerp(foot,.2+.18*k),.043,.018,scale,foot-knee,10)
    for x,y in toes:
        b=foot+V((x,y,-.012))
        cord('Long toe',[foot+Z*.03,(foot+b)/2+Z*.045,b],(.036,.032,.016),leg,8,7)
        cord('Toe nail',[b,b+V((x,y,0)).normalized()*.055-Z*.012],(.014,.003),bill,4,6)
stilt((-.3,.05,1.12),(-.44,.1,.62),(-.4,.0,.032),[(-.2,-.2),(.02,-.27),(.22,-.15),(-.06,.16)])
stilt((.12,-.08,1.1),(.5,-.2,.98),(.36,-.16,.468),[(-.18,-.17),(.02,-.24),(.21,-.13),(.04,.17)])

# A plump upright egg of a body, tail low to the left.
loft('Feather skirt',[(.92,-.1,.02,.18,.16),(1.02,-.1,.02,.34,.28),(1.16,-.12,.03,.44,.35)],honey,20)
ball('Saffron body',(-.14,.04,1.42),(.56,.41,.5),saffron,26,(0,.5,0))
ball('Honey breast',(.13,-.14,1.5),(.34,.3,.4),honey,20,(0,.3,0))
for i in range(6):
    p=V((-.5,.12,1.3-.02*i))
    q=V((-1.12+.035*i,.2-.02*i,1.02-.09*i+.012*i*i))
    plume('Tail scale',[p,(p+q)/2+Z*.06,q],[.07,.12,.03],.3,[lapis,turq,blue][i%3],10,8)
for row in range(4):
    for k in range(3):
        # Follow the breast itself so each scale sits on its surface.
        a=-1.25+.52*k+.26*(row%2)
        e=.55-.36*row
        n=V((cos(e)*cos(a),cos(e)*sin(a),sin(e)))
        o=V((.15+.33*n.x,-.14+.3*n.y,1.5+.4*n.z))
        plume('Breast scale',[o+Z*.07-n*.01,o+n*.012,o-Z*.1-n*.004],[.025,.075,.01],.28,cream if (k+row)%2 else honey,7,7)
# Far wing, folded flat.
for i in range(4): plume('Far quill',[(-.2,.36,1.6),(-.6,.42,1.38-.05*i),(-1.0+.06*i,.36,1.02-.07*i)],[.06,.11,.02],.3,lapis if i%2 else deep,9,7)

# The near wing: three courses of broad round scales over long primaries.
wing=joint('wing',(-.02,-.3,1.66))
action(wing,(5,(0,-7,0)),(13,(0,78,0),(-.1,-.02,.1)),(16,(0,66,0),(-.09,-.02,.08)),(19,(0,70,0),(-.09,-.02,.085)))
ball('Wing shoulder',(-.1,-.33,1.6),(.27,.13,.22),lapis,18,(0,-.5,0))
ball('Wing web',(-.42,-.31,1.4),(.44,.08,.2),deep,18,(0,-.55,0))
for i in range(7):
    a=V((-.4,-.33+.006*i,1.47-.045*i))
    b=V((-.98+.05*i,-.33+.01*i,1.16-.055*i+.008*i*i))
    plume('Primary',[a,(a+b)/2+Z*.05,b],[.05,.095,.035],.3,[deep,lapis][i%2],10,8)
    cord('Gilt shaft',[a-Y*.035,(a+b)/2+Z*.05-Y*.04,b-Y*.012],(.007,.009,.003),gold,8,5)
for row,(n,mat) in enumerate([(5,blue),(4,turq),(3,lapis)]):
    for i in range(n):
        p=V((-.12-.135*i-.035*row*0,-.42-.03*row,1.37+.1*row-.075*i+.015*row*i))
        plume('Lapis scale',[p+V((.1,.05,.06)),p,p+V((-.13,.0,-.09))],[.04,.115,.045],.34,mat,8,9)
        cord('Scale rim',[p+V((-.07,-.022,.045)),p+V((-.135,-.028,-.095)),p+V((-.02,-.03,-.115))],(.005,.01,.005),gold,7,5)

select(root)
cord('S neck',[(.14,.0,1.62),(.52,-.06,1.82),(.3,-.08,2.12),(-.12,-.1,2.2),(.1,-.12,2.52)],(.27,.2,.13,.12,.15),saffron,24,16)
spine=list(curve([(.14,.0,1.62),(.52,-.06,1.82),(.3,-.08,2.12),(-.12,-.1,2.2),(.1,-.12,2.52)],24))
for k,c in ((6,gold),(7,lapis),(8,turq),(9,gold)):
    p,a=spine[k],(spine[k+1]-spine[k-1]).normalized()
    u=Y.cross(a).normalized()
    arc('Broad collar',p,.238-.01*(k-6),.036,c,u=u,v=a.cross(u),n=24)
p=spine[7]
for i in range(5): ball('Collar drop',p+V((-.16+.075*i,-.235-.012*(2-abs(i-2)),-.09-.02*(2-abs(i-2)))),(.026,.02,.04),gold if i%2 else turq,8)

head=joint('head',(.1,-.12,2.5))
action(head,(5,(0,6,0),(0,0,-.012)),(13,(0,-46,0),(-.03,0,.01)),(16,(0,-38,0),(-.03,0,.005)),(19,(0,-41,0),(-.03,0,.008)))
q=V((.13,-.16,2.6))
ball('Round head',q,(.31,.27,.29),saffron,24)
ball('Cream cheek',q+V((.05,-.09,-.08)),(.22,.18,.17),cream,18)
top=[q+V((.2,-.12,.02)),q+V((.66,-.2,.06)),q+V((.92,-.22,-.35)),q+V((.79,-.19,-1.07))]
cord('Sickle bill',top,(.125,.1,.07,.016),bill,20,12)
cord('Bill light',[v+V((.0,-.085,.045)) for v in top[:3]]+[top[3]+V((.02,-.03,.12))],(.012,.022,.014,.003),sheen,16,6)
ball('Bill saddle',q+V((.22,-.13,.02)),(.13,.13,.125),deep,14)
ball('Nostril',q+V((.37,-.255,.05)),(.03,.012,.014),ink,7)
for s in sides:
    p=q+V((s*.13+.005,-.215,.075))
    ball('Eye ring',p+Y*.035,(.125,.07,.13),lapis,16)
    eye(p,.107,pearl,iris,ink,spark,.12,18)
    cord('Lined lid',[p+V((-.115,-.03,.03)),p+V((-.02,-.095,.115)),p+V((.115,-.035,.05))],(.01,.03,.01),deep,10,8)
    cord('Painted corner',[p+V((s*.09,-.04,.0)),p+V((s*.16,.0,-.02)),p+V((s*.2,.05,.02))],(.018,.016,.004),deep,7,6)
# Her finest pen rides behind the crown with two short crest scales.
pen=[q+V((-.1,-.05,.2)),q+V((-.3,-.04,.36)),q+V((-.62,-.02,.33)),q+V((-.86,.0,.12))]
plume('Blue feather pen',pen,[.03,.1,.13,.01],.26,blue,14,9)
cord('Pen shaft',[v-Y*.03 for v in pen],(.012,.012,.01,.003),cream,12,6)
for i in range(3): plume('Crest scale',[q+V((-.02+.07*i,-.05,.22)),q+V((-.09+.07*i,-.05,.32)),q+V((-.2+.09*i,-.04,.37-.02*i))],[.05,.06,.012],.4,[turq,lapis,turq][i],8,8)
lower=joint('lower_bill',tuple(q+V((.2,-.12,-.04))),head)
action(lower,(5,(0,2,0)),(13,(0,24,0)),(16,(0,14,0)),(19,(0,18,0)))
low=[q+V((.17,-.13,-.06)),q+V((.6,-.18,-.02)),q+V((.84,-.2,-.38)),q+V((.755,-.19,-1.0))]
cord('Lower bill',low,(.085,.075,.05,.01),bill,18,10)
cord('Mouth line',[v+V((.005,-.02,.035)) for v in low[:3]]+[low[3]],(.05,.045,.03,.004),rose,16,8)
save()
