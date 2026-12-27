# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Henry and Harriet share one file and one skeleton builder, never a body.
Henry lies broad and low behind a square jaw. Harriet stands tall and narrow
inside a swept mantle. The stage owns the crown and moves it between them.
At rest both have open eyes, level feet and no number, title or gate key."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

start('henry',3.6,(0,0,1.32))
cream=col('Ivory tusk','fff0cc',glow=.12)
pearl=col('Porcelain','fff8e8',glow=.3)
ink=col('Lacquer','1c141c',.1)
spark=col('Glint','fffbea',glow=1.2)
brass=col('Brass','cd7a2c',.5)
gold=col('Gilt','ffca57',.55,.12)
mouth=col('Mouth','c9505a')
throat=col('Throat','6d2036')
ermine=col('Ermine','fff3dc',glow=.1)

parts=('head','jaw','ear_l','ear_r','lid_l','lid_r','foot')
def skeleton(slug,clip,note,at):
    """The same seven named hinges on every hippo. Positions differ."""
    base=subject(slug,clip,{'W03':['active','Harriet']},note)
    j=dict(root=base)
    for key in parts:
        j[key]=joint(key,at[key],j['head'] if key not in ('head','foot') else base)
    return j

def lid(e,r,open_,mat,rim):
    """A hollow cap around the eye. It turns about the eye's own centre.
    open_ is the height of its front edge in degrees above the sight line."""
    e=V(e)
    n=16
    rows=[]
    for i in range(8):
        a=radians(open_)+(pi*.94)*i/7
        for k in range(n+1):
            b=pi*(k/n-.5)
            # The hinge axis is X. b runs across the lid, a from front to back.
            q=V((sin(b)*1.17,-cos(b)*cos(a)*1.06,cos(b)*sin(a)*1.22))*r
            rows.append(e+X*q.x+F*(-q.y)+U*q.z)
    faces=m.panels(n+1,8,False)
    a,b,c=(rows[i] for i in faces[len(faces)//2][:3])
    if (b-a).cross(c-a).dot(a-e)<0:
        faces=[tuple(reversed(f)) for f in faces]
    mesh('Eyelid',rows,faces,mat,smooth=True)
    sweep('Lash line',rows[:n+1],.017,rim,6)

def bigfoot(p,r,mat,nail,turn=0,n=4):
    p=V(p)
    loft('Broad foot',[(p.z,p.x,p.y,r*.94,r*.98),(p.z+.07,p.x,p.y,r*1.06,r*1.08),
         (p.z+.2,p.x,p.y+.01,r,r),(p.z+.3,p.x,p.y+.03,r*.84,r*.84)],mat,18)
    for j in range(n):
        a=-pi/2+turn+(j-(n-1)/2)*.48
        ball('Toenail',p+V((r*.99*cos(a),r*1.01*sin(a),.1)),(.078,.066,.082),nail,10)

# --- Henry: a wide loaf of a king on a bolster --------------------------------
ochre=col('Ochre hide','d99a4c')
honey=col('Honey belly','f3c987')
sienna=col('Sienna fold','a8652c')
blush=col('Warm ear','d8705a')
hazel=col('Hazel','8a5a1c',.2,.3)
ruby=col('Ruby robe','a51f3f')
wine=col('Robe shadow','6e1430')
plush=col('Bolster','7c2a56')
stripe=col('Bolster welt','c65a6c')
nailH=col('Horn nail','f4deb0')

H=skeleton('henry','Rest the chin',
     'When Harriet is Active, open one broad yawn and settle on the forefeet with both lids low. '
     'He is off the gate. The pose says nothing about hellos or about a later return.',
     dict(head=(.02,.28,1.12),jaw=(.02,.24,1.06),ear_l=(-.62,.02,2.02),ear_r=(.72,.04,1.98),
          lid_l=(-.31,-.6,1.77),lid_r=(.42,-.6,1.77),foot=(.55,-.2,.62)))
select(H['root'])
loft('Bolster',[(0,0,-.08,1.36,.72),(.06,0,-.08,1.46,.8),(.2,0,-.08,1.5,.82),(.33,0,-.08,1.44,.78),(.4,0,-.08,1.28,.66)],plush,34,.55)
for z,k in ((.07,1.0),(.335,.985)):
    def rim(a,k=k): 
        soft=lambda t:(abs(t)**.55)*(1 if t>0 else -1)
        return (1.465*k*soft(cos(a)),-.08+.8*k*soft(sin(a)),z)
    sweep('Bolster cord',[rim(tau*(i+.5)/44) for i in range(44)],.03,gold,6,True)
for s in sides:
    for j in (0,1):
        x=s*(.55+.5*j)
        block('Bolster stripe',(x,-.885+.02*j,.2),(.1,.03,.2),stripe,.01)
    p=V((s*1.4,-.72,.3))
    ball('Tassel knot',p,.07,gold,9)
    loft('Tassel',[(p.z-.27,p.x,p.y,.075,.06),(p.z-.1,p.x,p.y,.05,.045),(p.z-.03,p.x,p.y,.03,.03)],stripe,10)
# Broad barrel, heavy hip to the player's right and one lazy hind foot.
ball('Barrel',(.18,.32,.98),(1.27,.52,.8),ochre,30)
ball('Hip',(.98,.18,.8),(.52,.5,.56),ochre,22)
ball('Shoulder left',(-.82,.02,.88),(.5,.46,.55),ochre,20)
for i in range(3):
    cord('Belly fold',[(.72+.13*i,-.33+.03*i,1.25-.08*i),(.93+.12*i,-.41+.03*i,.93),(.86+.12*i,-.35,.62)],(.012,.026,.012),sienna,11,6)
p=V((1.18,-.36,.66))
ball('Hind ankle',p+V((-.1,.26,0)),(.27,.3,.27),ochre,14)
barrel('Resting sole',p,.27,.17,ochre,F,20,.25)
barrel('Sole pad',p+F*.09,.17,.03,honey,F,18)
for j in range(4):
    a=pi*(.12+.25*j)
    ball('Hind toe',p+X*.25*cos(a)+U*.25*sin(a)+F*.05,(.075,.07,.075),nailH,10)
# Robe thrown over the back, open at the front, edged in plain ermine.
loft('Robe',[(.42,-.28,.44,1.18,.44),(.75,-.3,.42,1.24,.48),(1.15,-.24,.4,1.14,.49),(1.5,-.14,.38,.9,.45),(1.8,-.04,.36,.6,.38)],ruby,28)
hem=[(.92,-.08,1.52),(.62,-.32,1.22),(.52,-.36,.88),(.62,-.3,.5)]
cord('Robe edge',hem,(.07,.1,.1,.08),ermine,14,9)
hem2=[(-1.0,-.05,1.36),(-1.28,-.14,1.08),(-1.36,-.12,.75),(-1.25,-.2,.45)]
cord('Robe edge',hem2,(.07,.1,.1,.08),ermine,14,9)
for path in (hem,hem2):
    for i,q in enumerate(curve(path,8)):
        if 0<i<7: ball('Ermine tail',q+F*.085,(.02,.014,.036),ink,6)
for i in range(3):
    cord('Robe fold',[(-1.15+.13*i,-.04-.03*i,1.3-.02*i),(-1.2+.13*i,-.1-.02*i,.95),(-1.12+.13*i,-.06,.52)],(.012,.03,.018),wine,10,6)

# The folded far forefoot stays on the bolster. The near one follows the hinge.
def forearm(s):
    cord('Folded forearm',[(s*.8,-.05,.78),(s*1.0,-.45,.56),(s*.62,-.72,.56),(s*.3,-.72,.56)],(.27,.25,.23,.2),ochre,14,16)
    q=V((s*.68,-.61,.56))
    barrel('Robe cuff',q,.265,.17,ruby,(s*.9,.42,0),18)
    for j in sides: barrel('Cuff braid',q+V((s*.9,.42,0)).normalized()*j*.085,.272,.035,gold,(s*.9,.42,0),18)
    p=V((s*.3,-.72,.55))
    ball('Forefoot',p,(.27,.21,.19),ochre,18)
    for j in range(4):
        ball('Toenail',p+V((-s*(.02+.075*j)+s*.12,-.175+.018*abs(j-1.5),-.055)),(.055,.05,.062),nailH,9)
forearm(-1)
select(H['foot'])
forearm(1)

# Jaw first: a square shelf with one long tusk and one short capped tusk.
select(H['jaw'])
def slab(name,z0,z1,x,y,w,d,mat,n=28,p=.6,lip=.05):
    loft(name,[(z0,x,y,w*.86,d*.84),(z0+lip,x,y,w*.98,d*.97),((z0+z1)/2,x,y,w,d),(z1-lip,x,y,w*.98,d*.97),(z1,x,y,w*.88,d*.87)],mat,n,p)
slab('Square jaw',.72,1.08,.02,-.42,.8,.47,honey)
loft('Tongue',[(1.03,.02,-.4,.6,.34),(1.09,.02,-.4,.58,.33),(1.115,.02,-.42,.4,.22)],mouth,20,.7)
for x,h,r in ((-.6,.48,.088),(.63,.27,.092)):
    cord('Lower tusk',[(x,-.74,.98),(x*1.09,-.93,1.06+h*.4),(x*1.03,-.92,1.02+h)],(r,r*.95,.022 if h>.4 else .055),cream,11,10)
    ball('Gum',(x,-.77,1.03),(.12,.1,.06),mouth,10)
barrel('Tusk cap',(.655,-.92,1.265),.066,.075,gold,(.03,.0,1),10,.05)
for j in range(5):
    x=-.3+.16*j
    ball('Peg tooth',(x,-.8,1.09),(.045,.035,.05),cream,8)
for s in sides:
    for j in range(3):
        a=V((.02+s*(.2+.14*j),-.865,.87+.03*(j%2)))
        ball('Whisker pit',a,.017,sienna,6)

select(H['head'])
slab('Broad muzzle',1.07,1.5,.02,-.42,.88,.5,ochre,30,.66,.07)
slab('Palate',1.045,1.1,.02,-.42,.76,.41,throat,24,.66,.015)
ball('Skull',(.04,-.08,1.76),(.72,.52,.56),ochre,28)
ball('Muzzle rise',(.02,-.45,1.47),(.66,.4,.2),ochre,22)
for s in sides:
    x=.02+s*.36
    ball('Nostril mound',(x,-.72,1.5),(.17,.15,.11),ochre,14)
    ball('Nostril',(x+s*.015,-.83,1.545),(.072,.045,.05),throat,12,(-.35,0,0))
    ball('Cheek',(.03+s*.68,-.2,1.42),(.27,.34,.3),ochre,16)
    for j in range(3):
        ball('Freckle',(x+s*(.13+.08*j),-.86+.02*j,1.31-.05*(j%2)),(.022,.014,.022),sienna,6)
cord('Lip line',[(-.84,-.5,1.12),(-.7,-.93,1.07),(.02,-.96,1.1),(.74,-.93,1.07),(.88,-.5,1.12)],(.01,.024,.022,.024,.01),sienna,22,6)
for i in range(2):
    arc('Snout crease',(.02,-.52,1.605+.055*i),.3-.05*i,.013,sienna,1.15*pi,1.85*pi,X,Y,12,.22)
eyesH=((-.31,-.6,1.77),(.42,-.6,1.77))
for s,e in zip(sides,eyesH):
    ball('Eye mound',V(e)+V((0,.14,.01)),(.29,.25,.29),ochre,16)
    eye(e,.2,pearl,hazel,ink,spark,.02,20)
    cord('Eye bag',[V(e)+V((-.2,-.08,-.12)),V(e)+V((0,-.17,-.25)),V(e)+V((.2,-.08,-.12))],(.012,.028,.012),sienna,11,7)
# A short bristle tuft sits under the crown.
for j,(x,h) in enumerate(((-.12,.17),(.0,.22),(.13,.18),(.24,.12))):
    plume('Top tuft',[(x,-.12,2.24),(x-.02,-.17,2.24+h*.7),(x+.05,-.2,2.22+h)],[.05,.07,.006],.5,sienna,7,7)
def ear(key,s,p,r,mat,inner):
    select(key)
    p=V(p)
    ball('Round ear',p+V((s*.1,0,.07)),(r,.11,r*1.08),mat,16,(0,s*.5,0))
    ball('Ear lining',p+V((s*.105,-.075,.075)),(r*.68,.06,r*.74),inner,14,(0,s*.5,0))
ear(H['ear_l'],-1,(-.62,.02,2.02),.2,ochre,blush)
ear(H['ear_r'],1,(.72,.04,1.98),.2,ochre,blush)
select(H['ear_r'])
arc('Ear ring',(.93,-.06,2.0),.07,.018,gold,0,tau,X,Z,16)
# One lid already hangs lower. It is his face, not a reading.
select(H['lid_l']); lid(eyesH[0],.2,24,ochre,sienna)
select(H['lid_r']); lid(eyesH[1],.2,44,ochre,sienna)
action(H['head'],(4,(-3,0,0)),(9,(-19,0,0),(0,.03,.05)),(12,(-15,1,0),(0,.02,.03)),(16,(3,-5,0),(0,0,-.03)),(19,(2,-4,0),(0,0,-.02)))
action(H['jaw'],(4,(3,0,0)),(9,(23,0,0),(0,0,-.015)),(12,(18,0,0)),(16,(-1,0,0)),(19,zero))
action(H['ear_l'],(5,(0,8,0)),(9,(0,-14,0)),(19,(0,-26,0)))
action(H['ear_r'],(5,(0,-8,0)),(9,(0,14,0)),(19,(0,24,0)))
action(H['lid_l'],(5,(18,0,0)),(9,(34,0,0)),(13,(22,0,0)),(19,(30,0,0)))
action(H['lid_r'],(5,(14,0,0)),(9,(50,0,0)),(13,(34,0,0)),(19,(44,0,0)))
action(H['foot'],(6,(0,0,0),(-.01,-.01,.02)),(12,(0,0,0),(-.03,-.02,.03)),(16,(0,0,0),(-.05,-.02,.0)),(19,(0,0,0),(-.045,-.02,.005)))

# --- Harriet: long legs, arched nose, a mantle that sweeps above her ears -----
slate=col('Slate hide','5d6f8d')
mist=col('Mist muzzle','9db0c6')
night=col('Slate fold','33415c')
lilac=col('Folded ear','b48aa6')
sea=col('Sea-green iris','2f9d86',.2,.32)
jade=col('Jade mantle','0f7560')
deep=col('Mantle fold','0a4a44')
mint=col('Mantle lining','bfe6c6',glow=.1)
nailA=col('Pale nail','dfe6ea')
W=skeleton('harriet','Answer for the gate',
     'When Harriet is Active, lift one ear, plant the near forefoot and call the shared address once. '
     'Her call keeps the virtual MAC. It promises nothing about any host cache or a later return.',
     dict(head=(0,.12,1.62),jaw=(0,-.3,1.5),ear_l=(-.36,-.02,2.2),ear_r=(.36,-.02,2.2),
          lid_l=(-.3,-.46,2.02),lid_r=(.3,-.46,2.02),foot=(.42,-.2,1.3)))
select(W['root'])
for s in sides:
    loft('Hind leg',[(.2,s*.66,.33,.23,.24),(.55,s*.62,.36,.22,.24),(.95,s*.5,.38,.3,.3)],slate,16)
    bigfoot((s*.68,.28,0),.27,slate,nailA,s*.2)
ball('Chest',(0,.1,1.28),(.56,.44,.56),slate,24)
ball('Pale chest',(0,-.1,1.22),(.4,.29,.46),mist,20)
ball('Quarters',(0,.42,.98),(.66,.38,.56),slate,22)
def foreleg(s):
    cord('Long foreleg',[(s*.4,-.14,1.42),(s*.5,-.3,1.0),(s*.41,-.38,.7),(s*.41,-.4,.2)],(.22,.2,.16,.18),slate,14,16)
    ball('Shoulder',(s*.4,-.13,1.35),(.235,.24,.22),slate,16)
    ball('Knee',(s*.435,-.46,.72),(.14,.09,.13),mist,12)
    loft('Jade cuff',[(.3,s*.41,-.4,.22,.22),(.33,s*.41,-.4,.24,.24),(.47,s*.41,-.4,.225,.225),(.5,s*.41,-.4,.19,.19)],jade,18)
    for z in (.325,.475): arc('Cuff braid',(s*.41,-.4,z),.24 if z<.4 else .23,.022,gold,n=22)
    bigfoot((s*.41,-.44,0),.25,slate,nailA)
foreleg(-1)
select(W['foot'])
foreleg(1)
select(W['root'])
# The mantle stands off the shoulders in two long blades and falls to the floor.
for s in sides:
    fall=[(s*.42,.3,1.55),(s*.95,.4,1.2),(s*1.02,.42,.6),(s*1.06,.42,.05)]
    plume('Mantle fall',fall,[.2,.34,.28,.3],.34,jade,14,12)
    for i in range(3):
        cord('Mantle pleat',[(s*(.72+.13*i),.2-.0*i,1.35-.12*i),(s*(.85+.12*i),.2+.03*i,.8),(s*(.84+.14*i),.24+.05*i,.1)],(.012,.03,.022),deep,10,6)
    blade=[(s*.12,-.02,1.42),(s*.72,.1,1.42),(s*1.06,.22,1.95),(s*1.2,.3,2.86)]
    plume('Swept shoulder',blade,[.16,.46,.4,.012],.3,jade,18,14)
    inner=[(s*.2,-.13,1.46),(s*.68,-.03,1.5),(s*.96,.08,1.98),(s*1.13,.2,2.66)]
    plume('Swept lining',inner,[.05,.3,.27,.008],.22,mint,16,12)
    # Gilt binding follows the outside of the blade.
    cord('Mantle binding',[(s*.36,-.13,1.12),(s*1.18,.0,1.12),(s*1.38,.2,1.95),(s*1.2,.29,2.88)],(.03,.036,.034,.012),gold,20,7)
loft('Collar yoke',[(1.38,0,.08,.52,.4),(1.46,0,.06,.58,.45),(1.58,0,.06,.5,.42),(1.64,0,.06,.38,.34)],jade,26)
cord('Yoke chain',[(-.44,-.3,1.5),(-.2,-.52,1.24),(.2,-.52,1.24),(.44,-.3,1.5)],.022,gold,14,7)
barrel('Mantle clasp',(0,-.45,1.27),.125,.05,gold,F,20)
barrel('Clasp enamel',V((0,-.45,1.27))+F*.03,.095,.03,deep,F,20)
for i in range(8):
    a=tau*i/8
    c=V((0,-.45,1.27))+F*.05
    line('Clasp ray',c,c+X*.075*cos(a)+U*.075*sin(a),.013,gold,5,.004)

select(W['jaw'])
ball('Narrow jaw',(0,-.62,1.395),(.35,.28,.12),mist,20)
ball('Tongue',(0,-.62,1.44),(.21,.2,.07),mouth,14)
for s in sides:
    cord('Even tusk',[(s*.27,-.74,1.4),(s*.345,-.86,1.46),(s*.33,-.875,1.63)],(.05,.046,.012),cream,9,9)
select(W['head'])
cord('Tall neck',[(0,.16,1.45),(0,.14,1.75),(0,-.02,1.95)],(.37,.33,.33),slate,10,18)
ball('Narrow skull',(0,-.12,2.03),(.46,.42,.42),slate,26)
# The nose rises from the brow, arches forward and drops to a slim muzzle.
plume('Arched nose',[(0,-.26,2.06),(0,-.62,2.14),(0,-.76,1.88),(0,-.68,1.66)],[.15,.19,.24,.36],.6,slate,16,16)
ball('Slim muzzle',(0,-.655,1.62),(.425,.275,.2),slate,24)
ball('Pale lip',(0,-.665,1.535),(.4,.275,.13),mist,22)
ball('Palate',(0,-.63,1.45),(.27,.2,.05),throat,16)
for s in sides:
    ball('Nostril mound',(s*.21,-.79,1.745),(.125,.12,.085),slate,14)
    ball('Slit nostril',(s*.22,-.885,1.765),(.058,.03,.036),night,10,(-.3,s*.3,0))
    ball('High cheek',(s*.3,-.32,1.72),(.17,.22,.2),slate,14)
cord('Firm lip',[(-.39,-.58,1.47),(-.25,-.945,1.485),(.25,-.945,1.485),(.39,-.58,1.47)],(.009,.018,.018,.009),night,14,6)
eyesW=((-.3,-.46,2.02),(.3,-.46,2.02))
for s,e in zip(sides,eyesW):
    ball('Eye mound',V(e)+V((s*.02,.13,.01)),(.225,.2,.235),slate,14)
    eye(e,.165,pearl,sea,ink,spark,-s*.05,20)
    cord('Lower lid',[V(e)+V((-.15,-.07,-.09)),V(e)+V((0,-.13,-.2)),V(e)+V((.15,-.07,-.09))],(.009,.02,.009),night,10,7)
    cord('Straight brow',[V(e)+V((-s*.1,-.06,.27)),V(e)+V((s*.04,-.07,.325)),V(e)+V((s*.18,0,.26))],(.014,.024,.01),night,9,7)
for s,key in ((-1,'ear_l'),(1,'ear_r')):
    select(W[key])
    a=V((s*.36,-.02,2.2))
    fold=[a,a+V((s*.2,0,.13)),a+V((s*.31,-.03,.0)),a+V((s*.27,-.08,-.19))]
    plume('Folded ear',fold,[.07,.12,.12,.02],.45,slate,12,10)
    plume('Folded lining',[v+F*.05 for v in fold[1:]],[.04,.075,.012],.35,lilac,9,8)
for key,e in (('lid_l',eyesW[0]),('lid_r',eyesW[1])):
    select(W[key]); lid(e,.165,42,slate,night)
action(W['head'],(4,(4,0,0),(0,0,-.015)),(9,(-8,0,0),(0,-.01,.03)),(13,(-6,0,0),(0,-.01,.03)),(19,(-3,2,0),(0,-.005,.015)))
action(W['jaw'],(4,zero),(8,(17,0,0),(0,0,-.02)),(13,(14,0,0),(0,0,-.018)),(19,(4,0,0)))
action(W['ear_l'],(5,(0,6,0)),(10,(0,16,0)),(19,(0,9,0)))
action(W['ear_r'],(5,(0,8,0)),(10,(0,-96,0),(0,0,.03)),(14,(0,-80,0),(0,0,.03)),(19,(0,-88,0),(0,0,.03)))
action(W['lid_l'],(5,(16,0,0)),(9,(-14,0,0)),(19,(-10,0,0)))
action(W['lid_r'],(5,(16,0,0)),(9,(-14,0,0)),(19,(-10,0,0)))
action(W['foot'],(5,(0,0,0),(0,-.02,.13)),(9,(0,0,0),(.03,-.14,.19)),(12,(0,0,0),(.03,-.19,0)),(14,(0,0,0),(.03,-.19,.012)),(19,(0,0,0),(.03,-.19,0)))
save()
