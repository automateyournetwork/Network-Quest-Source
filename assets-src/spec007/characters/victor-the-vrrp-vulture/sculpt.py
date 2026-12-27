# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Victor the VRRP vulture. Bone-white, hunched above his own roost with a
dark V of tail quills behind him. A long bare neck loops out to one side."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='victor-the-vrrp-vulture'
start(slug,2.62,(0,0,1.02))
root=subject(slug,'Open the comparison wing',{'W03':['roost','true']},
             'When his desk confirms the VRRP address, unfold one wing as a blank page and peer along it. '
             'A wrong answer leaves it folded. The lining carries no group number, prefix or timer.')
bone=col('Bone feather','efe3cb')
chalk=col('Chalk edge','fff8e6',glow=.1)
ash=col('Ash barring','b9a88f')
coal=col('Coal quill','232836')
slate=col('Slate quill','3b4560')
steel=col('Quill sheen','6d7ea0')
skin=col('Bare neck','d78f83')
fold=col('Neck fold','b25a58')
ruff=col('Down ruff','fff4dc',glow=.14)
horn=col('Horn beak','e2a23c')
tip=col('Beak hook','6a3b22')
claw=col('Claw','2c2430')
foot=col('Scaled foot','d99a4a')
pearl=col('Porcelain','fff8ea',glow=.2)
iris=col('Moss iris','5f8f3a',.2,.16)
ink=col('Lacquer','17151d',.1)
spark=col('Glint','fffbe9',glow=1.2)
lid=col('Eyelid','a4505a')
gold=col('Gilt','ffca57',.55,.12)
brass=col('Brass','c97b2e',.5)
glass=col('Monocle glass','a9e6ea',.1,.1)
velvet=col('Plum velvet','5b2450')
satin=col('Teal satin','17807c')

# The dark V rises behind him, five quills to a side.
for s in sides:
    for i in range(5):
        t=i/4
        end=V((s*(1.05-.085*i),.33-.02*i,1.2+.2*i-.02*i*i))
        pts=[(s*.05,.24,.3),(s*(.5-.05*i),.32,.5+.1*i),end-V((s*.13,0,.3)),end]
        plume('V quill',pts,[.05,.12,.14,.012],.3,coal if i%2==0 else slate,12,8)
        cord('Quill shaft',[V(p)-Y*.045 for p in pts],(.012,.012,.008,.003),steel,10,5)

# Feet grip the edge of the roost. Heavy trousers hide the shanks.
for s in sides:
    x=s*.25
    loft('Feather trouser',[(.12,x,-.03,.1,.1),(.2,x,-.02,.17,.16),(.36,x,.02,.23,.21),(.55,x*.9,.06,.24,.22)],bone,14)
    for k in range(5):
        a=-pi+.45+k*.56
        plume('Trouser tuft',[(x+.15*cos(a),-.02+.15*sin(a),.3),(x+.17*cos(a),-.03+.18*sin(a),.17),(x+.13*cos(a),-.02+.15*sin(a),.08)],
              [.03,.05,.004],.5,chalk if k%2 else bone,7,6)
    for j in (-1,0,1):
        q=V((x+j*.105,-.27-.02*(j==0),.055))
        cord('Scaled toe',[(x,-.05,.1),(x+j*.07,-.17,.12),q],(.05,.05,.034),foot,8,8)
        for k in (.45,.75):
            p=V((x,-.05,.1)).lerp(q,k)
            ball('Toe scale',p+Z*.034,(.03,.022,.014),gold,6)
        cord('Claw',[q,q-Y*.05+Z*.02,q-Y*.085-Z*.045],(.03,.024,.004),claw,7,7)

# Low-slung, bowed body.
loft('Bowed body',[(.3,0,.1,.24,.17),(.42,0,.07,.42,.26),(.66,0,.04,.5,.31),(.93,0,.03,.46,.3),
     (1.14,0,.06,.36,.26),(1.27,0,.1,.22,.18)],bone,24)
for row in range(3):
    n=4-row%2
    for k in range(n):
        x=(k-(n-1)/2)*.2
        z=.94-row*.19
        y=-.27+.3*x*x-.035*(row in (0,1))
        plume('Breast scale',[(x,y+.02,z+.1),(x,y-.035,z),(x,y-.005,z-.15)],[.04,.115,.005],.35,
              chalk if (k+row)%2 else bone,7,7)
for k in (-1,0,1):
    cord('Ash bar',[(k*.15-.05,-.275,.5-.02*abs(k)),(k*.15,-.315,.475-.02*abs(k)),(k*.15+.05,-.275,.5-.02*abs(k))],(.006,.014,.006),ash,7,5)

def wing(s,owner):
    """Hunched shoulder, two rows of coverts and long dark fingers."""
    ball('Hunched shoulder',(s*.47,.02,1.2),(.245,.23,.24),bone,18,(0,s*.4,0))
    plume('Wing blade',[(s*.42,.03,1.36),(s*.66,.0,1.05),(s*.62,-.02,.62),(s*.42,-.02,.3)],[.12,.27,.24,.03],.42,bone,14,12)
    for i in range(6):
        a=V((s*(.72-.055*i),-.04-.012*i,.72-.02*i))
        b=V((s*(.79-.105*i),-.09-.012*i,.2+.012*i))
        plume('Finger quill',[a,(a+b)/2+X*(s*.05),b],[.05,.07,.006],.34,coal if i%2==0 else slate,9,7)
        cord('Finger shaft',[a-Y*.03,(a+b)/2+X*(s*.05)-Y*.032,b-Y*.012],(.007,.007,.002),steel,8,5)
    for row,(z,n,r,c) in enumerate([(.86,4,.125,ash),(1.08,3,.13,bone)]):
        for i in range(n):
            x=s*(.73-.155*i-.03*row)
            y=-.12-.035*i+.02*row
            plume('Covert',[(x,y+.03,z+.13),(x+s*.01,y-.045,z),(x-s*.015,y-.012,z-.2)],[.03,r,.005],.4,
                  c if i%2 else chalk,8,7)
wing(-1,root)
for i in range(3):
    ball('Waistcoat button',(0,-.335+.018*abs(i-1),.62+i*.13),(.026,.018,.026),gold,8)

flap=joint('wing_east',(.44,.04,1.3))
action(flap,(5,(0,5,0)),(13,(0,-28,-6),(-.17,-.05,.05)),(19,(0,-25,-5),(-.16,-.05,.04)))
wing(1,flap)
# Plain paper lining, seen only once the wing is open.
plume('Blank lining',[(.4,.09,1.25),(.56,.1,1.0),(.52,.09,.6),(.4,.08,.36)],[.06,.17,.15,.02],.12,satin,12,8)

# The collar belongs to the shoulders, so the neck may swing inside it.
select(root)
for i in range(18):
    a=tau*i/18
    p=V((-.03+.33*cos(a),-.02+.235*sin(a),1.27+.03*sin(a*3)))
    q=p+V((.13*cos(a),.09*sin(a),-.03+.05*(i%2)))
    ball('Down',p,(.11,.09,.095),ruff if i%2 else chalk,9)
    plume('Loose down',[p,(p+q)/2+Z*.05,q-Z*.05],[.05,.06,.004],.6,chalk if i%2 else ruff,7,6)
cord('Velvet ribbon',[(-.3,-.17,1.2),(-.14,-.36,1.12),(.1,-.36,1.12),(.26,-.17,1.2)],(.025,.04,.04,.025),velvet,12,7)
barrel('Roost medal',(-.02,-.345,1.09),.075,.03,gold,F,14)
barrel('Medal enamel',V((-.02,-.345,1.09))+F*.014,.055,.014,velvet,F,14)
line('Medal bar',V((-.05,-.345,1.09))+F*.024,V((.01,-.345,1.09))+F*.024,.009,chalk,6)

neck=joint('neck',(-.03,.02,1.24))
action(neck,(5,(2,-4,0),(0,0,-.012)),(13,(-2,7,8),(.02,0,.012)),(19,(-1,5,6),(.014,0,.008)))
path=[(-.03,.0,1.2),(-.34,-.02,1.32),(-.88,-.08,1.44),(-.52,-.12,1.86),(-.1,-.12,1.74)]
cord('Long bare neck',path,(.15,.135,.115,.115,.13),skin,20,14)
spine=list(curve(path,20))
for i in range(4,16,2):
    a=(spine[i+1]-spine[i-1]).normalized()
    u=Y.cross(a).normalized()
    arc('Neck fold',spine[i],.122,.012,fold,u=u,v=a.cross(u),n=14)
for i in range(5,17,3):
    p=spine[i]
    a=(spine[i+1]-spine[i-1]).normalized()
    u=Y.cross(a).normalized()
    if u.z<0: u=-u
    plume('Neck wisp',[p+u*.1,p+u*.16+X*.02,p+u*.19-X*.03],[.02,.018,.002],.7,chalk,6,5)
body_parts={o.name for o in neck.children}
q=V((.02,-.14,1.76))
ball('Bald crown',q,(.265,.225,.225),skin,22,(0,.16,0))
ball('Pale cheeks',q+V((.0,-.05,-.075)),(.235,.185,.14),bone,16)
for s in sides:
    p=q+V((s*.115+.015,-.165,.045))
    ball('Eye hollow',p+Y*.045,(.125,.075,.125),fold,14)
    eye(p,.103,pearl,iris,ink,spark,.2,18)
    cord('Heavy lid',[p+V((-.105,-.03,.055)),p+V((0,-.1,.118)),p+V((.105,-.03,.055))],(.012,.036,.012),lid,10,8)
    cord('Lower lid',[p+V((-.085,-.05,-.05)),p+V((0,-.09,-.105)),p+V((.085,-.05,-.05))],(.006,.014,.006),lid,9,6)
    plume('White brow',[p+V((-s*.09,-.06,.115)),p+V((s*.02,-.11,.17)),p+V((s*.15,-.05,.17+.02*s))],[.012,.034,.004],.7,ruff,8,7)
# Comparison monocle on a chain, over the eye nearest the wing.
p=q+V((.13,-.255,.05))
arc('Monocle',p,.118,.013,gold,u=X,v=U,n=24)
ball('Monocle knob',p+X*.12,.02,brass,8)
cord('Monocle chain',[p+X*.12,p+V((.2,.02,-.2)),p+V((.05,.02,-.42)),(.05,-.3,1.27)],.0075,gold,14,5)
# The bill starts broad, then hooks straight down.
cord('Hooked bill',[q+V((.03,-.17,-.03)),q+V((.1,-.34,-.01)),q+V((.22,-.4,-.05)),q+V((.2,-.37,-.24))],(.115,.12,.085,.012),horn,14,13)
cord('Dark hook',[q+V((.172,-.375,-.085)),q+V((.21,-.392,-.13)),q+V((.193,-.372,-.245))],(.05,.047,.006),tip,9,10)
cord('Lower bill',[q+V((.02,-.18,-.12)),q+V((.07,-.29,-.145)),q+V((.13,-.325,-.15))],(.075,.065,.02),brass,9,10)
cord('Dry smile',[q+V((-.12,-.2,-.07)),q+V((-.02,-.29,-.12)),q+V((.12,-.37,-.11))],(.006,.012,.006),ink,11,6)
ball('Bill saddle',q+V((.045,-.235,.055)),(.085,.06,.05),fold,12)
for s in sides: ball('Nostril',q+V((.09+s*.045,-.36,.035)),(.016,.012,.012),ink,7)
for i in range(3):
    plume('Last three hairs',[q+V((-.06+i*.05,.0,.2)),q+V((-.1+i*.06,-.02,.27)),q+V((-.17+i*.1,-.02,.275+.02*(i==1)))],[.016,.02,.002],.8,chalk,7,6)
# The face carries from the parapet down to the road.
P=V((-.06,-.12,1.98))
for o in neck.children:
    if o.name not in body_parts and not o.name.startswith('Monocle chain'):
        for v in o.data.vertices: v.co*=1.26
        o.location=P+(o.location-P)*1.26
save()
