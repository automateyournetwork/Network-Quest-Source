# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Colonel Colon. A lilac stick insect on parade: one straight segmented rod, two
round pearl epaulettes, a tall shako and spare legs folded like a couch frame."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='colonel-colon'
start(slug,3.3,(0,0,1.25))
root=subject(slug,'Faint along the sofa',{'W19':['faint','true']},
             'When the latest inscription read aloud has two double colons, topple stiffly onto the sofa with eyes shut and '
             'both boots up. He faints whether the player caught the flaw or missed it.')
lilac=col('Lilac shell','cba2f7',glow=.26)
pale=col('Pale lilac','f0e2ff',glow=.36)
plum=col('Plum joint','7a4bb0',glow=.14)
dark=col('Deep plum','412566')
coat=col('Regimental indigo','3d3f9e')
night=col('Shako shadow','23235e')
gold=col('Gilt','ffca57',.55,.12)
brass=col('Brass','c97b2e',.5)
pearlw=col('Pearl','fffaf2',.1,.32)
sheen=col('Pearl blush','ffd6ea',.1,.3)
boot=col('Polished boot','1b1930',.15)
glove=col('White glove','fffaf2',glow=.15)
porcelain=col('Porcelain','fffaf0',glow=.2)
iris=col('Violet iris','8a4fd0',.1,.25)
ink=col('Lacquer','14122a',.1)
spark=col('Glint','fffbe9',glow=1.2)
hair=col('Waxed moustache','2a1c44')
red=col('Sash','d63f5e')

H=V((.37,.02,.98))
FALL=87
body=joint('body',tuple(H))
action(body,(4,(0,5,0),(0,0,.03)),(8,(0,-42,0),(0,0,.09)),(12,(0,-FALL-3,0),(0,0,-.34)),(15,(0,-FALL+4,0),(0,0,-.44)),(19,(0,-FALL,0),(0,0,-.485)))
# One straight rod in five segments.
rows=[(.84,.09),(.98,.15),(1.16,.165),(1.34,.16),(1.52,.175),(1.7,.19),(1.84,.15),(1.95,.1)]
loft('Straight body',[(z,H.x,H.y,r,r*.95) for z,r in rows],lilac,18)
for z,r in ((1.07,.168),(1.25,.17),(1.43,.172)): barrel('Segment ring',(H.x,H.y,z),r,.035,plum,n=18)
loft('Short tunic',[(1.42,H.x,H.y,.2,.185),(1.55,H.x,H.y,.235,.205),(1.74,H.x,H.y,.245,.21),(1.86,H.x,H.y,.17,.155)],coat,20)
cord('Red sash',[(H.x+.2,H.y-.1,1.78),(H.x+.02,H.y-.27,1.6),(H.x-.2,H.y-.1,1.44)],(.045,.05,.045),red,11,8)
barrel('High collar',(H.x,H.y,1.89),.14,.08,gold,n=18)
for k in range(3): ball('Tunic button',(H.x+.03,H.y-.215,1.78-.1*k),(.026,.02,.026),gold,9)
for s in sides:
    p=V((H.x+s*.29,H.y-.02,1.78))
    ball('Pearl epaulette',p,.14,pearlw,20)
    ball('Pearl blush',p+F*.075+V((-.03,0,.02)),(.07,.06,.07),sheen,12)
    arc('Epaulette braid',p-Z*.055,.128,.022,gold,n=18)
    for k in range(7):
        a=pi+pi*k/6
        ball('Bullion',p+V((.12*cos(a),.12*sin(a),-.13)),(.02,.02,.045),gold,6)

def limb(name,pts,r,mat=lilac):
    pts=list(map(V,pts))
    for i,(a,b) in enumerate(zip(pts,pts[1:])):
        line(name,a,b,r,mat,9,r*.82)
        if i: ball(name+' joint',a,r*1.45,plum,10)

# West arm holds his baton hard against the seam.
limb('West arm',[(H.x-.24,H.y,1.7),(H.x-.3,H.y-.08,1.4),(H.x-.23,H.y-.14,1.14)],.06)
ball('West glove',(H.x-.23,H.y-.15,1.1),(.07,.065,.08),glove,11)
line('Swagger stick',(H.x-.24,H.y-.19,.92),(H.x-.24,H.y-.17,1.52),.026,dark,8)
for z in (.91,1.53): ball('Stick cap',(H.x-.24,H.y-.18,z),.04,gold,9)
# Salute. In the faint the same hand rests across his brow.
E=V((H.x+.24,H.y,1.7))
arm=joint('salute',tuple(E),body)
action(arm,(5,(0,6,0)),(13,(0,-14,0)),(19,(0,-10,0)))
limb('Salute arm',[E,(H.x+.62,H.y-.06,1.82),(H.x+.4,H.y-.26,2.2)],.062)
plume('Glove',[(H.x+.42,H.y-.25,2.16),(H.x+.34,H.y-.3,2.25),(H.x+.22,H.y-.33,2.29)],[.06,.065,.02],.45,glove,8,9)
# Two spare pairs of legs, folded. They swing out and make the couch frame.
couch=joint('couch_legs',(H.x-.1,H.y+.05,1.3),body)
action(couch,(6,(0,4,0)),(13,(0,92,0)),(19,(0,FALL,0)))
for y in (-.16,.2):
    a=V((H.x-.12,H.y+y*.7,1.3))
    b=V((H.x-.15,H.y+y,.98))
    line('Folded leg',a,b,.04,plum,8,.032)
    line('Folded shin',b-Y*.05,V((H.x-.16,H.y+y-.05,1.24)),.03,lilac,8,.024)
    ball('Folded knee',b,.055,plum,9)

for s in sides:
    k='west' if s<0 else 'east'
    h=V((H.x+s*.1,H.y,.94))
    leg=joint('leg_'+k,tuple(h),body)
    kick=38 if s>0 else 20
    action(leg,(4,(0,-5,0)),(8,(0,-26,0)),(12,(0,-kick-14,0)),(15,(0,-kick+6,0)),(19,(0,-kick,0)))
    foot=V((H.x+s*.22,H.y-.06,.0))
    ball('Hip joint',h,.085,plum,11)
    limb('Leg',[h,(H.x+s*.27,H.y-.1,.52),foot+Z*.1],.072)
    barrel('Tall boot',foot+Z*.17,.08,.24,boot,n=14,end=.09)
    ball('Boot toe',foot+V((0,-.07,.06)),(.09,.16,.06),boot,13)
    barrel('Boot top',foot+Z*.29,.095,.03,gold,n=14)

N=V((H.x,H.y,1.93))
head=joint('head',tuple(N),body)
action(head,(4,(0,-4,0)),(12,(0,-12,0)),(16,(0,5,0)),(19,(0,-3,0)))
q=V((H.x,H.y-.05,2.17))
ball('Long head',q,(.29,.25,.29),lilac,24)
ball('Pale face',q+V((0,-.09,-.06)),(.24,.19,.2),pale,20)
for s in sides:
    p=q+V((s*.135,-.2,.06))
    ball('Eye ring',p+Y*.04,(.12,.07,.12),lilac,14)
    eye(p,.105,porcelain,iris,ink,spark,0,18)
    cord('Waxed moustache',[q+V((s*.01,-.29,-.09)),q+V((s*.14,-.34,-.15)),q+V((s*.3,-.27,-.03))],(.035,.045,.006),hair,10,8)
    cord('Feeler',[q+V((s*.2,-.02,.2)),q+V((s*.38,-.06,.34)),q+V((s*.5,-.04,.24))],(.022,.018,.012),plum,10,7)
    ball('Feeler tip',q+V((s*.5,-.04,.24)),.04,gold,9)
ball('Small nose',q+V((0,-.3,-.05)),(.04,.03,.035),plum,9)
cord('Tight mouth',[q+V((-.06,-.27,-.2)),q+V((0,-.29,-.21)),q+V((.06,-.27,-.2))],(.006,.012,.006),dark,7,6)
# Lids wait behind the brow and slide down over both eyes.
lids=joint('lids',tuple(q+V((0,-.12,.06))),head)
action(lids,(7,zero),(12,(0,0,0),(0,-.125,-.02)),(19,(0,0,0),(0,-.125,-.02)))
for s in sides:
    p=q+V((s*.135,-.1,.075))
    ball('Closed lid',p,(.115,.085,.115),lilac,16)
    cord('Lash line',[p+V((-.095,-.05,-.04)),p+V((0,-.08,-.075)),p+V((.095,-.05,-.04))],(.01,.016,.01),dark,8,6)
# Tall shako. It slides back when he goes over.
hat=joint('shako',tuple(q+V((0,.05,.22))),head)
action(hat,(5,(0,3,0)),(13,(0,14,0)),(19,(0,10,0)))
z=q.z+.2
loft('Shako',[(z,H.x,q.y+.03,.255,.235),(z+.1,H.x,q.y+.03,.245,.225),(z+.27,H.x,q.y+.03,.285,.26)],coat,22)
barrel('Shako crown',(H.x,q.y+.03,z+.28),.29,.035,night,n=22)
for h,r,t in ((.02,.262,.24),(.26,.292,.267)): arc('Shako braid',(H.x,q.y+.03,z+h),r,.018,gold,n=22,h=t)
cord('Chin cord',[(H.x-.24,q.y-.02,z+.04),(H.x,q.y-.24,z+.16),(H.x+.24,q.y-.02,z+.04)],(.014,.016,.014),gold,11,6)
vs=[]
for k in range(3):
    t=k/2
    for i in range(11):
        a=pi*(1.1+.8*i/10)
        vs.append(V((H.x+(.25+.02*t)*cos(a),q.y+.03+(.23+.13*t)*sin(a),z+.02-.06*t*t)))
f=m.panels(11,3,False)
mesh('Shako peak',vs+[v-Z*.02 for v in vs],f+[tuple(reversed([j+33 for j in x])) for x in f],ink,smooth=True)
save()
