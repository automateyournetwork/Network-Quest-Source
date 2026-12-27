# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Gregory the GRE mole. Charcoal, star-nosed and very sure of himself. He leans
on a giant gold shovel planted grip-down in his own spoil."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='gregory-the-gre-mole'
start(slug,3.9,(0,0,1.65))
root=subject(slug,'Hear the porters join in',{'W17':['song','true']},
             'When the porters repeat the song, stand up off the shovel, throw one mitt high and let the visor and jaw go. '
             'He reacts to being overheard. He does not name a remedy, a size or a protocol.')
fur=col('Charcoal fur','5a5563')
deep=col('Deep fur','35323d')
soft=col('Soft muzzle','9a8a92')
rose=col('Star nose','ff8fa0',glow=.16)
rosy=col('Star root','c9566e')
mitt=col('Digging mitt','f0a98c',glow=.05)
pad=col('Mitt pad','c96f5c')
claw=col('Claw ivory','fff4d8',glow=.18)
scarf=col('Red neckerchief','cf3d35')
knot=col('Scarf fold','8f2429')
vest=col('Teal waistcoat','1f7f7c')
seam=col('Waistcoat edge','115054')
belly=col('Pale belly','c9b3a6')
boot=col('Boot leather','6b3b26')
sole=col('Boot sole','2a2029')
gold=col('Shovel gold','ffc83d',.45,.16)
glint=col('Shovel glint','fff0a6',.2,.3)
bronze=col('Shovel shade','b9781f',.4)
wood=col('Haft','8b4e27')
brass=col('Brass','d08a34',.5,.05)
lamp=col('Lantern glass','fff2b3',glow=1.1)
stone=col('Spoil','58616f')
pebble=col('Pale spoil','8b93a0')
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Amber iris','b9691d',.2,.2)
ink=col('Lacquer','17131b',.1)
spark=col('Glint','fffbe9',glow=1.2)
maw=col('Open mouth','5e1d2c')

# The shovel stands in a heap of spoil and never moves.
for i,(x,y,z,r) in enumerate([(1.3,-.12,.12,.34),(1.05,-.3,.08,.22),(1.56,-.28,.08,.2),(1.32,-.46,.07,.2),(1.5,.1,.1,.22),(1.12,.12,.09,.2)]):
    ball('Spoil',(x,y,r*.5),(r,r*.85,r*.5),pebble if i%2 else stone,8,(0,0,.5*i))
A,B=V((1.24,-.16,.14)),V((1.3,-.06,2.38))
line('Haft',A,B,.075,wood,14,.07)
line('Haft light',A.lerp(B,.15)+F*.065,A.lerp(B,.95)+F*.06,.018,glint,6)
for t in (.12,.8): barrel('Haft ring',A.lerp(B,t),.1,.07,brass,B-A,16)
# Blade up: a broad tapered plate, dished toward the viewer.
sx,sy=1.32,-.06
outline=[(-.36,2.38),(-.46,2.55),(-.48,2.86),(-.38,3.12),(-.2,3.29),(0,3.375),(.2,3.29),(.38,3.12),(.48,2.86),(.46,2.55),(.36,2.38)]
plaque('Shovel blade',[(sx+x,z) for x,z in outline],sy,.1,gold,.03)
plaque('Blade dish',[(sx+x*.74,2.44+(z-2.38)*.8) for x,z in outline],sy-.062,.03,bronze,.008)
plaque('Blade sheen',[(sx+x*.62,2.48+(z-2.38)*.74) for x,z in outline],sy-.085,.03,gold,.008)
cord('Blade light',[(sx-.3,sy-.11,2.56),(sx-.36,sy-.11,2.9),(sx-.12,sy-.11,3.16)],(.012,.03,.008),glint,10,6)
for s in sides: block('Foot step',(sx+s*.27,sy-.01,2.36),(.28,.15,.07),brass,.015)
barrel('Socket',(sx-.01,sy,2.34),.12,.3,brass,B-A,16)

# Planted boots.
for s in sides:
    x=s*.44
    ball('Boot',(x,-.2,.2),(.29,.44,.2),boot,18)
    barrel('Boot sole',(x,-.2,.035),.31,.07,sole,n=20)
    barrel('Boot cuff',(x,-.02,.42),.235,.16,boot,n=16)
    arc('Cuff roll',(x,-.02,.49),.225,.04,brass,n=18)
    cord('Lace',[(x-.13,-.5,.31),(x,-.6,.3),(x+.13,-.5,.31)],(.014,.018,.014),claw,7,5)

P=V((0,.02,.36))
LEAN=9
body=joint('body',tuple(P))
action(body,(4,(0,2,0)),(10,(0,-LEAN-3,0),(0,0,.05)),(14,(0,-LEAN+1,0)),(19,(0,-LEAN,0)))
loft('Pear body',[(.26,.0,.05,.46,.4),(.45,.0,.04,.74,.56),(.8,.03,.02,.85,.62),(1.15,.08,.01,.78,.57),(1.45,.14,.0,.62,.48),(1.72,.19,.0,.4,.36)],fur,30)
ball('Pale belly',(.03,-.3,.88),(.52,.36,.5),belly,22)
for s in sides:
    plume('Waistcoat',[(.16+s*.2,-.36,1.62),(.08+s*.52,-.5,1.3),(.04+s*.66,-.46,.88),(.02+s*.42,-.46,.5)],[.09,.2,.19,.1],.42,vest,16,11)
    cord('Waistcoat edge',[(.15+s*.12,-.44,1.6),(.08+s*.3,-.67,1.28),(.04+s*.44,-.68,.88),(.02+s*.26,-.58,.48)],(.015,.026,.026,.014),seam,14,6)
    for k in range(3): ball('Brass button',(.07+s*(.41+.03*(k%2)),-.665+.012*k,1.24-.22*k),(.045,.03,.045),gold,10)
for k in range(5): cord('Belly tuft',[(.02-.1+.05*k,-.655,.98-.07*(k%2)),(.03-.1+.05*k,-.69,.93-.07*(k%2)),(.05-.1+.05*k,-.655,.99-.07*(k%2))],(.003,.011,.003),soft,6,5)
# Neckerchief knotted to one side.
for i in range(12):
    a=pi+pi*i/11
    ball('Kerchief roll',(.19+.47*cos(a),-.02+.42*sin(a),1.64-.06*sin(pi*i/11)),(.14,.12,.12),scarf,12)
plume('Kerchief tail',[(.02,-.46,1.58),(-.06,-.62,1.36),(-.1,-.62,1.12)],[.06,.13,.01],.35,scarf,10,8)
plume('Kerchief tail',[(.06,-.46,1.58),(.16,-.64,1.42),(.18,-.63,1.22)],[.06,.11,.01],.35,knot,10,8)
ball('Knot',(.04,-.48,1.58),(.1,.08,.09),knot,12)

def mitten(o,way,s):
    """A broad flared paddle with five spade claws. `way` is its finger axis in XZ."""
    way=V(way).normalized()
    side=V((way.z,0,-way.x))
    pts=[]
    for i in range(18):
        a=tau*i/18
        r=.33+.05*cos(a)
        pts.append(o+way*(r*cos(a)*.96+.14)+side*(r*1.12*sin(a)))
    vs=[p-Y*.09 for p in pts]+[p+Y*.09 for p in pts]+[o+way*.14-Y*.17,o+way*.14+Y*.16]
    n=18
    fs=[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]+[((i+1)%n,i,2*n) for i in range(n)]+[(n+i,n+(i+1)%n,2*n+1) for i in range(n)]
    mesh('Flared mitt',vs,fs,mitt,smooth=True)
    ball('Mitt pad',o+way*.1-Y*.13,(.2,.08,.18),pad,14)
    for j in range(5):
        t=(j-2)*.42
        d=way*cos(t)+side*sin(t)
        a=o+way*.12+d*.32
        cord('Spade claw',[a-Y*.03,a+d*.17-Y*.09,a+d*.3-Y*.05],(.085,.075,.012),claw,8,8)

# One elbow on the shovel. The arm keeps its hold while the body straightens.
S=V((.72,-.04,1.46))
hold=joint('arm_east',tuple(S),body)
def held(deg,z=0):
    from mathutils import Matrix
    q=Matrix.Rotation(radians(-deg),3,'Y')
    return tuple(q@(S-P-Z*z)-(S-P))
action(hold,(4,(0,-2,0),held(2)),(10,(0,LEAN+3,0),held(-LEAN-3,.05)),(14,(0,LEAN-1,0),held(-LEAN+1)),(19,(0,LEAN,0),held(-LEAN)))
ball('East shoulder',S,(.28,.3,.3),fur,18)
cord('East arm',[S,(1.12,-.2,1.36),(1.2,-.36,1.72)],(.26,.25,.17),fur,13,13)
barrel('Rolled cuff',(1.19,-.33,1.66),.2,.14,vest,(.05,-.2,1),18)
mitten(V((1.22,-.4,1.84)),(.12,0,1),1)

W=V((-.5,-.05,1.46))
wave=joint('arm_west',tuple(W),body)
action(wave,(4,(0,-6,0)),(9,(0,112,0)),(13,(0,98,0)),(16,(0,73,0)),(19,(0,76,0)))
ball('West shoulder',W,(.27,.3,.3),fur,18)
E=V((-.93,-.16,1.22))
cord('West arm',[W,(-.76,-.1,1.4),E],(.26,.25,.21),fur,9,13)
fore=joint('forearm_west',tuple(E),wave)
action(fore,(4,(0,4,0)),(9,(-20,-84,0)),(11,(-50,-14,0)),(14,(0,92,0)),(16,(0,103,0)),(19,(0,98,0)))
ball('Elbow',E,(.21,.22,.21),fur,14)
cord('West forearm',[E,(-.98,-.22,1.08),(-.98,-.3,.9)],(.21,.19,.16),fur,8,13)
barrel('Rolled cuff',(-.98,-.28,.95),.19,.14,vest,(.0,-.3,-1),18)
mitten(V((-1.0,-.36,.79)),(-.14,0,-1),-1)

H=V((.2,-.04,1.72))
head=joint('head',tuple(H),body)
action(head,(4,(3,3,0)),(10,(-13,-4,0),(0,.02,.1)),(14,(-8,2,0),(0,.02,.07)),(19,(-9,0,0),(0,.02,.08)))
q=V((.24,-.14,2.12))
ball('Mole head',q,(.68,.52,.55),fur,30)
ball('Crown fur',q+V((0,.06,.1)),(.64,.5,.52),deep,26)
for s in sides:
    ball('Cheek',q+V((s*.33,-.28,-.16)),(.3,.26,.25),fur,18)
    ball('Ear nub',q+V((s*.63,.06,.16)),(.13,.1,.15),deep,12)
    p=q+V((s*.265,-.4,.12))
    ball('Eye mask',p+Y*.07,(.21,.11,.2),deep,16)
    eye(p,.165,pearl,iris,ink,spark,-s*.12,20)
    for j in range(3): plume('Cheek tuft',[q+V((s*.55,-.22,-.08-.12*j)),q+V((s*.7,-.24,-.12-.13*j)),q+V((s*.74,-.2,-.22-.13*j))],[.05,.055,.004],.6,deep if j%2 else fur,7,6)
    for j in range(2): cord('Whisker',[q+V((s*.3,-.62,-.12-.05*j)),q+V((s*.55,-.68,-.1-.08*j)),q+V((s*.78,-.58,-.14-.11*j))],(.008,.007,.002),claw,8,5)
cord('Snout',[q+V((0,-.3,-.06)),q+V((0,-.55,-.08)),q+V((0,-.72,-.07))],(.29,.24,.15),soft,10,16)
n=q+V((0,-.76,-.06))
# Twenty-two rays, as on the real animal.
for i in range(22):
    a=tau*(i+.5)/22
    long=.25+.035*(i%2)
    d=X*cos(a)+U*sin(a)
    cord('Nose ray',[n+d*.05,n+d*long*.6+F*.045,n+d*long+F*(.0 if i%2 else .03)],(.026,.036,.014),rose,7,6)
ball('Star heart',n+F*.03,(.1,.06,.1),rosy,14)
for s in sides: ball('Nostril',n+X*(s*.035)+F*.085,(.02,.012,.026),ink,7)
for s in sides:
    p=q+V((s*.265,-.5,.31))
    cord('Trusting brow',[p+V((-s*.15,-.03,.05)),p+V((0,-.08,.045)),p+V((s*.17,.0,-.05))],(.018,.034,.01),deep,9,7)
jaw=joint('jaw',tuple(q+V((0,-.34,-.3))),head)
action(jaw,(5,zero),(11,(30,0,0)),(19,(24,0,0)))
ball('Mouth',q+V((0,-.44,-.325)),(.2,.17,.06),maw,14)
ball('Lower jaw',q+V((0,-.44,-.39)),(.23,.2,.085),soft,16)
for s in sides: block('Lower tooth',q+V((s*.05,-.6,-.33)),(.07,.04,.08),claw,.01)
# Leather band, brass peak and one lantern. The peak sits low until he is startled.
select(head)
for i in range(16):
    a=pi*(1+i/15)
    ball('Hat band',q+V((.61*cos(a),.0+.48*sin(a),.36)),(.09,.07,.07),boot,9)
loft('Miner cap',[(q.z+.33,q.x,q.y+.03,.6,.47),(q.z+.5,q.x,q.y+.05,.55,.43),(q.z+.64,q.x,q.y+.07,.4,.32),(q.z+.72,q.x,q.y+.08,.16,.14)],boot,26)
cord('Cap seam',[q+V((0,-.42,.42)),q+V((0,-.28,.74)),q+V((0,.12,.78))],(.016,.022,.014),brass,11,6)
visor=joint('visor',tuple(q+V((0,-.34,.46))),head)
action(visor,(5,(4,0,0)),(11,(-62,0,0)),(15,(-48,0,0)),(19,(-53,0,0)))
o=q+V((0,-.36,.455))
vs=[]
for k in range(5):
    t=k/4
    for i in range(15):
        a=pi*(1+i/14)
        vs.append(o+V(((.55+.1*t)*cos(a),.12+(.2+.33*t)*sin(a),.03-.1*t*t+.045*sin(a)*-1*(1-t))))
f=m.panels(15,5,False)
mesh('Brass peak',vs+[v-Z*.035 for v in vs],f+[tuple(reversed([j+75 for j in x])) for x in f],brass,smooth=True)
sweep('Peak lip',[vs[60+i]-Z*.015 for i in range(15)],.028,gold,7)
barrel('Lantern case',o+V((0,-.2,.12)),.17,.16,brass,F,20)
barrel('Lantern ring',o+V((0,-.27,.15)),.185,.04,gold,F,20)
barrel('Lantern glass',o+V((0,-.29,.16)),.135,.04,lamp,F,18)
save()
