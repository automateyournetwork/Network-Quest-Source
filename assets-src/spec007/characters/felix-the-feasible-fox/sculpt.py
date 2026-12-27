# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Felix the Feasible Fox. Deep blue, white-socked and curled up under a snowy notch.
His brush wraps his paws. Upright, it stands at one strict right angle."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *
from mathutils import Matrix

slug='felix-the-feasible-fox'
start(slug,3.3,(0,0,1.15))
root=subject(slug,'Stand the brush upright',{'W11':['traily','true']},
             'When the room lights trail Y, sit up, prick the ears and swing the brush from his paws to a right angle. '
             'The curled pose judges no report. The brush is not a scale and marks no distance.')
blue=col('Deep blue coat','2458a6')
sky=col('Lit guard hair','4f8fdc')
night=col('Night shade','152f66')
white=col('Snow fur','fffaf0',glow=.12)
frost=col('Frost shade','bcd4ea')
rose=col('Ear silk','f2a79a')
pearl=col('Porcelain','fff8ea',glow=.2)
iris=col('Amber iris','f0a020',.2,.3)
ink=col('Lacquer','11131f',.1)
spark=col('Glint','fffbe9',glow=1.2)
slate=col('Notch slate','6d6a86')
rock=col('Notch shade','46425f')
snow=col('Lying snow','eaf4fb',glow=.05)
scarf=col('Rust neckerchief','d9542b')
knot=col('Kerchief fold','9d3420')
gold=col('Gilt','ffca57',.55,.12)

# Two unequal stones and a drift behind him. Nothing here is at a height that matters.
def crag(points,y,d,m):
    plaque('Notch stone',points,y,d,m,.045)
crag([(-.98,0),(-.93,.62),(-.66,1.16),(-.46,1.02),(-.28,.5),(-.2,0)],.4,.3,slate)
crag([(.62,0),(.66,.6),(.86,1.02),(1.08,1.27),(1.3,.72),(1.38,0)],.4,.3,rock)
crag([(-.3,0),(-.26,.4),(.1,.52),(.5,.42),(.7,0)],.42,.24,rock)
for x,z,w in ((-.6,1.08,.15),(1.06,1.2,.13)): ball('Snow cap',(x,.38,z),(w,.18,.085),snow,14,(0,-.35 if x<0 else .4,0))
for x,y,w,h in ((-1.05,.26,.38,.2),(1.12,.22,.31,.18),(.1,.3,.7,.24)): ball('Snow drift',(x,y,h),(w,.24,h),snow,16)

# Curled hindquarters stay down.
ball('Rump',(-.52,.02,.46),(.52,.4,.44),blue,24)
ball('Haunch',(-.42,-.2,.38),(.36,.28,.36),blue,20)
cord('Haunch line',[(-.18,-.42,.2),(-.08,-.43,.48),(-.34,-.4,.7)],(.006,.02,.006),night,11,6)
cord('Hind sock',[(-.35,-.42,.13),(-.12,-.5,.12),(.08,-.52,.09)],(.1,.095,.075),white,9,11)
ball('Hind paw',(.09,-.52,.1),(.12,.09,.085),white,12)
for i in range(6):
    a=V((-.86+.14*i,-.02,.8+.035*sin(i*1.1)))
    plume('Back lock',[a+Z*.06,a+V((-.09,-.1,.02)),a+V((-.17,-.12,-.13))],[.05,.075,.005],.5,sky if i%2 else blue,8,7)

# Chest and head rise together from the hips.
P=V((-.25,.03,.42))
chest=joint('chest',tuple(P))
action(chest,(5,(0,3,0)),(13,(0,-23,0),(-.03,0,.03)),(19,(0,-19,0),(-.025,0,.025)))
sweep('Long chest',[(-.42,.04,.48),(-.12,.02,.55),(.2,0,.6),(.46,-.03,.62),(.62,-.05,.62)],[.38,.4,.37,.32,.2],blue,20)
ball('White bib',(.5,-.2,.56),(.26,.2,.27),white,18)
for i in range(5): plume('Bib lock',[(.33+.08*i,-.35,.66),(.34+.085*i,-.43,.52),(.38+.07*i,-.38,.36+.03*(i%2))],[.03,.06,.004],.5,white if i%2 else frost,8,7)
for i in range(5):
    a=V((-.24+.14*i,-.1,.92-.012*i))
    plume('Withers lock',[a+Z*.04,a+V((-.09,-.09,.0)),a+V((-.18,-.12,-.14))],[.04,.07,.005],.5,sky if i%2 else blue,8,7)
arc('Neckerchief',(.5,-.06,.8),.27,.075,scarf,n=22,h=.24)
plume('Kerchief front',[(.52,-.3,.8),(.54,-.42,.7),(.55,-.4,.5)],[.16,.13,.01],.25,scarf,9,8)
cord('Kerchief fold',[(.4,-.35,.8),(.54,-.44,.72),(.68,-.33,.8)],(.014,.022,.014),knot,9,6)
barrel('Kerchief pin',(.53,-.42,.75),.045,.03,gold,F,12)

# Forelegs lie out in front and never lift, so the chest pivots above them.
select(root)
for s,y in ((-1,-.42),(1,-.12)):
    cord('Foreleg',[(.4,y+.12,.42),(.62,y,.16),(.9,y-.06,.1)],(.16,.125,.095),blue,11,12)
    cord('White sock',[(.8,y-.045,.115),(1.0,y-.07,.12),(1.18,y-.08,.105)],(.105,.115,.1),white,9,12)
    ball('Shoulder',(.36,y+.14,.44),(.2,.17,.22),blue,14)
    ball('White paw',(1.18,y-.08,.11),(.14,.11,.1),white,14)
    for j in (-1,0,1): cord('Toe line',[(1.25,y-.1+j*.045,.17),(1.315,y-.1+j*.05,.1)],(.012,.006),frost,4,5)

K=V((.55,-.08,.86))
head=joint('head',tuple(K),chest)
action(head,(5,(4,3,0),(0,0,-.02)),(13,(-2,17,0),(.0,-.02,.13)),(19,(-2,14,0),(0,-.02,.1)))
q=V((.55,-.25,1.02))
ball('Wedge skull',q,(.41,.32,.3),blue,24)
for s in sides:
    ball('White cheek',q+V((s*.24,-.12,-.11)),(.24,.2,.16),white,16)
    for j in range(3):
        a=q+V((s*.36,-.1,-.02-.085*j))
        plume('Cheek point',[a,a+V((s*.13,-.02,-.03)),a+V((s*(.25-.04*j),.0,-.09-.03*j))],[.06,.065,.004],.5,white if j else frost,8,7)
cord('Pointed muzzle',[q+V((0,-.16,-.07)),q+V((0,-.4,-.09)),q+V((0,-.55,-.13))],(.2,.135,.06),white,12,14)
cord('Blue bridge',[q+V((0,-.2,.12)),q+V((0,-.4,.03)),q+V((0,-.52,-.06))],(.12,.075,.03),blue,10,10)
ball('Nose',q+V((0,-.565,-.09)),(.065,.05,.05),ink,12)
ball('Nose shine',q+V((-.02,-.605,-.07)),(.018,.01,.01),spark,6)
cord('Dry smile',[q+V((-.17,-.32,-.16)),q+V((0,-.55,-.205)),q+V((.17,-.32,-.16))],(.005,.012,.005),ink,11,6)
for s in sides:
    p=q+V((s*.18,-.235,.07))
    ball('Eye mask',p+Y*.045,(.145,.075,.13),night,14)
    eye(p,.115,pearl,iris,ink,spark,-s*.06,20)
    cord('Sly lid',[p+V((-s*.115,-.05,.045)),p+V((0,-.105,.115)),p+V((s*.125,-.04,.105))],(.012,.034,.012),blue,10,8)
    plume('Pale brow',[p+V((-s*.09,-.06,.155)),p+V((s*.01,-.08,.2)),p+V((s*.11,-.03,.21))],[.014,.03,.004],.6,frost,8,7)
def lay(part,angle,pivot):
    t=Matrix.Translation(V(pivot))@Matrix.Rotation(radians(angle),4,'Y')@Matrix.Translation(-V(pivot))
    for o in [o for o in part.children if o.type=='MESH']:
        o.data.transform(t@Matrix.LocRotScale(o.location,o.rotation_euler,None))
        o.location=(0,0,0)
        o.rotation_euler=(0,0,0)
for s,key in ((-1,'ear_west'),(1,'ear_east')):
    E=q+V((s*.25,.02,.2))
    ear=joint(key,tuple(E),head)
    action(ear,(5,(0,s*5,0)),(12,(0,-s*43,0)),(19,(0,-s*38,0)))
    pts=[E-Z*.06,E+V((s*.05,-.01,.24)),E+V((s*.07,-.0,.5))]
    plume('Tall ear',pts,[.13,.15,.006],.4,blue,11,8)
    plume('Ear silk',[a-Y*.05 for a in map(V,pts)],[.06,.085,.004],.25,rose,10,7)
    plume('Ear tip',[E+V((s*.058,-.012,.33)),E+V((s*.065,-.01,.43)),E+V((s*.07,0,.51))],[.082,.05,.006],.45,night,7,8)
    lay(ear,s*38,E)

# The brush turns on one square corner beside his hip.
C=V((-1.12,-.36,.285))
select(root)
cord('Brush root',[(-.8,.0,.42),(-1.12,.0,.44),(-1.13,-.36,.285)],(.15,.17,.19),blue,12,14)
brush=joint('brush',tuple(C))
action(brush,(4,(0,-3,0)),(12,(0,-96,0)),(15,(0,-86,0)),(19,(0,-90,0)))
ball('Square corner',C,(.225,.215,.225),blue,16)
axis=[C,C+V((.35,-.05,.07)),C+V((.75,-.06,-.05)),C+V((1.02,-.05,-.03))]
cord('Full brush',axis,(.17,.2,.34,.19),blue,16,16)
tip=[C+V((.72,-.06,-.012)),C+V((1.06,-.06,-.05)),C+V((1.42,-.06,.06))]
cord('White brush tip',tip,(.24,.21,.008),white,14,16)
for i in range(7):
    a=tau*i/7
    p=C+V((.8,-.055,-.01))+V((0,.19*cos(a),.19*sin(a)))
    plume('Tip lock',[p-X*.12,p+X*.02+V((0,.03*cos(a),.03*sin(a))),p+X*.17],[.03,.06,.004],.6,white if i%2 else frost,7,6)
for i in range(6):
    p=C+V((.12+.11*i,-.2,.05*(-1)**i))
    cord('Brush stroke',[p,p+V((.09,-.035,.015)),p+V((.19,-.01,.0))],(.006,.018,.004),sky,7,6)
save()
