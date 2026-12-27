# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Zero the White Stag. Ivory, kneeling in profile under a dark moss mantle. Two
smooth moss-bronze antlers close into one empty oval above his brow."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *
from mathutils import Matrix

slug='zero-the-white-stag'
start(slug,3.5,(0,0,1.5))
root=subject(slug,'Raise the open ring',{'W10':['sifted','true']},
             'When the room shows that Area 1 has been sifted, lift out of the bow until the ring of horn stands clear. '
             'It frames nothing. A default or a filtered route is read at the desk, never from him.')
ivory=col('Ivory coat','fff6e2',glow=.06)
cream=col('Warm cream','ecd6b0')
fawn=col('Fawn shadow','b9936a')
moss=col('Moss mantle','3f6b2d')
fern=col('Fern tip','7fa63c')
dark=col('Deep moss','1f3d25')
antler=col('Moss bronze','35502f',.1)
rim=col('Horn sheen','f3e3a2',glow=.22)
hoof=col('Hoof','2b2730')
gold=col('Gilt','ffca57',.55,.12)
brass=col('Brass','c97b2e',.5)
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Moss iris','9ccf57',.1,.3)
ink=col('Lacquer','15171b',.1)
spark=col('Glint','fffbe9',glow=1.2)
nose=col('Nose','3a2b30')
blush=col('Inner ear','e6a08c')

# Folded hind leg and a deep, quiet body.
sweep('Body',[(-1.12,.08,.62),(-.9,.08,.72),(-.55,.08,.74),(-.2,.06,.76),(.06,.04,.84),(.22,.02,.95)],[.22,.41,.44,.42,.36,.24],ivory,22)
ball('Haunch',(-.88,-.12,.6),(.42,.35,.44),ivory,22,(0,-.25,0))
cord('Hind shank',[(-1.1,-.4,.4),(-1.0,-.47,.1),(-.62,-.49,.13)],(.14,.1,.075),ivory,12,11)
cord('Hind foot',[(-.72,-.49,.12),(-.5,-.5,.13),(-.3,-.5,.09)],(.085,.07,.07),cream,8,10)
ball('Hock',(-1.1,-.4,.4),(.15,.13,.14),ivory,12)
ball('Hind joint',(-.66,-.49,.125),(.09,.085,.085),cream,10)
ball('Hind hoof',(-.24,-.5,.075),(.13,.08,.075),hoof,12)
# Near foreleg kneels. The far one reaches ahead.
ball('Shoulder',(.02,-.18,.74),(.27,.25,.34),ivory,18)
cord('Kneeling forearm',[(.05,-.24,.66),(.3,-.33,.52),(.52,-.34,.12)],(.17,.13,.095),ivory,12,11)
ball('Kneecap',(.52,-.34,.125),(.115,.105,.115),cream,12)
cord('Folded cannon',[(.5,-.34,.1),(.28,-.38,.08),(.1,-.38,.09)],(.085,.065,.06),ivory,9,10)
ball('Near hoof',(.02,-.38,.085),(.12,.075,.08),hoof,12)
cord('Reaching foreleg',[(.1,.2,.7),(.55,.2,.62),(.84,.12,.12)],(.16,.12,.07),cream,13,11)
cord('Reaching pastern',[(.8,.12,.16),(.92,.1,.07),(1.04,.08,.08)],(.07,.065,.06),ivory,7,10)
ball('Far hoof',(1.09,.07,.075),(.13,.085,.075),hoof,12)
# Tail and mantle hold the pale body against the pale garden behind him.
plume('Moss tail',[(-1.13,.05,.72),(-1.33,.0,.78),(-1.36,-.05,.52)],[.08,.13,.01],.6,moss,10,8)
plume('White tail',[(-1.14,.03,.66),(-1.27,-.03,.68),(-1.3,-.07,.5)],[.05,.075,.006],.5,ivory,8,7)
for row in (2,1,0):
    for i in range(9-row):
        x=-.93+.125*i+.06*row
        def over(t,r): return V((x-.05*t,.07-r*sin(radians(t*90)),.73+r*cos(radians(t*90))))
        t=.1+.27*row
        l=.36+.05*((i+row)%3)
        c=[moss,dark,fern][(i*2+row)%3]
        bulge=.47+(.1 if x<-.58 and row else 0)
        plume('Mantle leaf',[over(t,bulge),over(t+l*.5,bulge+.09),over(t+l,bulge)],[.07,.13,.01],.3,c,9,7)
for i in range(8):
    x=-1.0+.145*i
    plume('Mantle ridge',[(x-.09,.14,1.16),(x,.05,1.27),(x+.1,.0,1.16)],[.05,.1,.04],.55,moss if i%2 else dark,8,7)
cord('Mantle cord',[(.0,-.36,1.12),(.12,-.42,.86),(-.02,-.42,.62)],(.022,.024,.02),gold,11,7)
barrel('Mantle clasp',(.05,-.4,1.02),.085,.04,brass,F,18)
ball('Clasp moss',V((.05,-.4,1.02))+F*.028,(.055,.03,.055),fern,12)

def lay(part,angle,pivot):
    t=Matrix.Translation(V(pivot))@Matrix.Rotation(radians(angle),4,'Y')@Matrix.Translation(-V(pivot))
    for o in [o for o in part.children if o.type=='MESH']:
        o.data.transform(t@Matrix.LocRotScale(o.location,o.rotation_euler,None))
        o.location=(0,0,0)
        o.rotation_euler=(0,0,0)
    return t
# Built standing tall, then laid down into the bow.
BOW,NOD=20,11
N=V((.02,.02,.98))
neck=joint('neck',tuple(N))
action(neck,(5,(0,.3,0)),(13,(0,-BOW-1.5,0)),(19,(0,-BOW,0)))
cord('Long neck',[(-.06,.03,.86),(.26,.0,1.22),(.2,-.02,1.86)],(.36,.27,.185),ivory,16,16)
for i in range(6):
    z=1.0+.13*i
    x=.3+.02*sin(i*2)-.012*i*i*.3
    plume('Throat moss',[(x-.04,-.13,z+.1),(x+.1,-.2,z),(x+.06,-.17,z-.2)],[.03,.075,.005],.45,[moss,fern,dark][i%3],8,7)
for i in range(6):
    z=1.08+.13*i
    plume('Nape lock',[(-.05+.03*i,.02,z+.1),(-.17+.045*i,-.03,z),(-.17+.04*i,-.04,z-.16)],[.03,.07,.005],.5,cream if i%2 else ivory,8,7)
H=V((.24,-.03,1.86))
head=joint('head',tuple(lay(neck,BOW,N)@H),neck)
action(head,(5,(0,.3,0)),(13,(0,-NOD-3,0)),(19,(0,-NOD,0)))
q=H+V((.12,-.02,.13))
ball('Fine skull',q,(.29,.23,.25),ivory,22,(0,.1,0))
cord('Slender muzzle',[q+V((.06,-.03,-.03)),q+V((.36,-.06,-.08)),q+V((.56,-.07,-.15))],(.2,.145,.1),ivory,12,14)
ball('Muzzle tip',q+V((.53,-.075,-.145)),(.12,.105,.1),cream,14)
ball('Nose',q+V((.62,-.1,-.115)),(.065,.075,.06),nose,12)
cord('Calm mouth',[q+V((.62,-.15,-.19)),q+V((.47,-.19,-.205)),q+V((.33,-.17,-.15))],(.008,.012,.005),nose,9,6)
for dx,dy,r in ((-.01,-.215,.135),(.245,-.155,.11)):
    p=q+V((dx,dy,.055))
    ball('Eye shade',p+Y*.04,(r*1.18,r*.6,r*1.2),cream,14)
    eye(p,r,pearl,iris,ink,spark,.14,18)
    cord('Soft lid',[p+V((-r,-.04,.05)),p+V((0,-r*.95,r*1.08)),p+V((r,-.04,.05))],(.01,.026,.01),fawn,10,8)
plume('Near ear',[q+V((-.16,-.12,.12)),q+V((-.36,-.18,.22)),q+V((-.55,-.17,.12))],[.05,.105,.006],.5,ivory,11,8)
plume('Ear silk',[q+V((-.2,-.17,.13)),q+V((-.36,-.235,.21)),q+V((-.5,-.2,.13))],[.02,.055,.004],.3,blush,9,7)
for i in range(4):
    plume('Moss forelock',[q+V((-.14+.07*i,-.05,.2)),q+V((-.08+.09*i,-.15,.3)),q+V((.0+.09*i,-.2,.17))],[.03,.05,.004],.6,[dark,moss,fern,moss][i],8,7)
# Two antlers, one on each side of the brow, close at the top without touching.
o=q+V((-.1,.03,.6))
for s in sides:
    pts=[]
    for k in range(22):
        a=-pi/2+s*(.16+k/21*(pi-.36))
        pts.append(o+X*(.4*cos(a))+U*(.44*sin(a))-Y*(.0))
    pts=[q+V((s*.075,.03,.17))]+pts
    r=[.08]+[.088-.0014*k for k in range(22)]
    sweep('Smooth antler',pts,r,antler,12)
    sweep('Antler light',[p+F*.05 for p in pts[1:-1]],[.052]*21,rim,6)
    ball('Antler burr',pts[0],(.095,.095,.05),brass,12)
    ball('Antler tip',pts[-1],.065,gold,9)
lay(head,NOD,H)
lay(head,BOW,N)
save()
