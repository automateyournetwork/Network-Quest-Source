# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Baron von BGP leans his plum coat over a striped awning rail. Ivory tusks,
a moustache split into two great wings, a bicorne and an abacus for a belt.
The invitation under his flipper is closed and carries no number."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *

slug='baron-von-bgp'
start(slug,3.75,(0,0,1.5))
root=subject(slug,'Welcome the trading partner',{'W13':['joined','true']},
             'When the session card shows both sides have received KEEPALIVE, push up from the awning, raise the '
             'invitation and lift both halves of the moustache. A working connection or a rejected OPEN leaves him leaning.')
hide=col('Walrus hide','a5613f')
cheek=col('Warm cheek','c98261')
fold=col('Hide fold','6f3a2c')
plum=col('Plum coat','6d2a63')
velvet=col('Coat shadow','43183f')
satin=col('Lapel','a54b87')
vest=col('Marigold waistcoat','e8a035')
seam=col('Waistcoat seam','a7611f')
ivory=col('Ivory','fff1cf',glow=.1)
bone=col('Tusk root','dcb88a')
hair=col('Moustache','fff3dd',glow=.08)
strand=col('Moustache strand','d8b48e')
gold=col('Gilt','ffca57',.55,.12)
brass=col('Brass','c97b2e',.5)
coral=col('Awning coral','e2604f')
cloth=col('Awning cream','fff0d2')
wood=col('Rail','7a4327')
teal=col('Teal bead','1c8f8a')
jade=col('Jade lining','2aa58f',glow=.06)
paper=col('Invitation','efdcae',glow=.36)
wax=col('Wax seal','c53239')
nosec=col('Nose','35202a')
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Sea iris','2b8894',.2,.16)
ink=col('Lacquer','18131b',.1)
spark=col('Glint','fffbe9',glow=1.2)

# A striped awning rail. He leans on it, so it never moves.
for s in sides:
    line('Awning post',(s*1.42,-.45,0),(s*1.42,-.45,.98),.055,wood,10)
    ball('Post cap',(s*1.42,-.45,1.02),(.085,.085,.075),gold,12)
    barrel('Post foot',(s*1.42,-.45,.05),.12,.1,brass,n=14)
barrel('Awning rail',(0,-.45,.92),.062,2.84,wood,X,12)
n=9
for i in range(n):
    x0,x1=-1.36+2.72*i/n,-1.36+2.72*(i+1)/n
    def drape(x,t): return V((x,-.45-.13*sin(t*pi*.55)-.07*t,.985-.42*t))
    pts=[drape(x0+(x1-x0)*k/6,j/6) for j in range(7) for k in range(7)]
    mat=coral if i%2==0 else cloth
    mesh('Striped awning',pts,[tuple(reversed(f)) for f in m.panels(7,7,False)],mat,smooth=True)
    lip=[drape(x0+(x1-x0)*k/8,1)-Z*(.13*sin(pi*k/8)) for k in range(9)]
    mesh('Awning scallop',lip,[tuple(range(9))],mat)
    cord('Scallop braid',lip,.016,gold,9,5)

# Broad flippers under the cloth, then a barrel of a coat.
for s in sides:
    ball('Hind flipper',(s*.55,-.2,.1),(.4,.32,.1),hide,18)
    for j in (-1,0,1): cord('Flipper crease',[(s*.55+j*.13,-.36,.17),(s*.55+j*.15,-.47,.12),(s*.55+j*.16,-.5,.06)],(.01,.014,.006),fold,6,5)
loft('Barrel coat',[(.12,0,.2,.8,.5),(.35,0,.16,1.02,.56),(.75,0,.13,1.12,.6),(1.1,0,.14,1.08,.6),(1.42,0,.12,.92,.54),(1.7,0,.1,.66,.44)],plum,32)
loft('Marigold front',[(.6,0,-.12,.5,.36),(.95,0,-.15,.56,.38),(1.25,0,-.13,.48,.36),(1.52,0,-.08,.3,.28)],vest,24)
for s in sides:
    cord('Satin lapel',[(s*.18,-.34,1.62),(s*.52,-.42,1.42),(s*.6,-.5,1.2),(s*.4,-.5,1.02)],(.05,.12,.1,.02),satin,16,9)
    for k in range(3): ball('Coat button',(s*(.78-.02*k),-.4+.03*k,1.28-.17*k),(.045,.03,.045),gold,10)
for k in range(3): ball('Vest button',(0,-.52,1.42-.13*k),(.032,.022,.032),brass,9)
cord('Vest seam',[(0,-.44,1.52),(0,-.55,1.25),(0,-.545,.98)],(.008,.01,.008),seam,8,5)
# Abacus belt: two rails, loose beads in no particular count.
for z in (1.03,1.17):
    cord('Belt rail',[(-.95,-.22,z+.05),(-.6,-.62,z),(.6,-.62,z),(.95,-.22,z+.05)],(.026,.026,.026,.026),brass,20,7)
path=list(curve([(-.95,-.24,1.15),(-.6,-.64,1.1),(.6,-.64,1.1),(.95,-.24,1.15)],25))
for i,p in enumerate(path):
    if i in (0,24): continue
    if i%4==0: line('Belt pin',p-Z*.075,p+Z*.075,.014,gold,6)
    else: ball('Abacus bead',p+Z*(.022 if i%4==1 else -.018),(.052,.05,.05),[teal,gold,wax][i%3],9)

# The near flipper stays planted on the rail.
def sleeve(s):
    ball('Puffed shoulder',(s*.86,-.02,1.42),(.32,.34,.34),plum,20,(0,s*.4,0))
def forearm(s,hand):
    hand=V(hand)
    a=V((s*.92,-.08,1.36))
    b=(a+hand)/2+V((s*.12,-.02,-.06))
    cord('Sleeve',[a,b,hand+(a-hand)*.18],(.27,.25,.19),plum,12,14)
    c=hand+(a-hand)*.2
    barrel('Broad cuff',c,.205,.17,velvet,hand-a,18,.225)
    barrel('Cuff braid',c+(hand-a).normalized()*.075,.226,.035,gold,hand-a,18)
    ball('Flipper',hand+(hand-a).normalized()*.1,(.2,.17,.17),hide,18)
sleeve(-1)
forearm(-1,(-1.02,-.58,1.08))
for j in (-1,0,1): ball('Flipper nail',(-1.03+.09*j,-.79,1.06-.02*abs(j)),(.034,.03,.042),bone,8)

reach=joint('arm',(.8,-.08,1.42))
action(reach,(5,(7,0,0),(0,0,-.02)),(13,(-104,0,0),(.13,.0,.2)),(16,(-92,0,0),(.12,.0,.17)),(19,(-96,0,0),(.12,.0,.18)))
sleeve(1)
forearm(1,(.95,-.55,1.06))
hand=V((.965,-.68,1.0))
for j in (-1,0,1): ball('Flipper nail',(.97+.09*j,-.78,1.03-.02*abs(j)),(.034,.03,.042),bone,8)
# The invitation turns against the arm, so it always reads upright.
card=joint('invitation',tuple(hand),reach)
action(card,(5,(-7,0,0)),(13,(104,0,0)),(16,(92,0,0)),(19,(96,0,0)))
c=hand+V((.0,-.13,.13))
block('Invitation back',c+Y*.012,(.56,.022,.4),jade,.01)
block('Invitation face',c-Y*.006,(.52,.016,.36),paper,.006)
for s in sides:
    line('Envelope fold',c+V((s*.25,-.018,.17)),c+V((0,-.022,-.02)),.01,seam,5)
flap=joint('flap',tuple(c+V((0,-.02,.185))),card)
action(flap,(9,zero),(15,(-164,0,0)),(19,(-156,0,0)))
o=c+V((0,-.034,.185))
mesh('Open flap',[o+V((-.27,0,0)),o+V((.27,0,0)),o+V((0,-.004,-.24)),o+V((-.27,.012,0)),o+V((.27,.012,0)),o+V((0,.008,-.24))],
     [(0,2,1),(3,4,5),(0,1,4,3),(1,2,5,4),(2,0,3,5)],paper)
barrel('Wax seal',o+V((0,-.012,-.19)),.055,.024,wax,Y,14)

# Chin low, brow heavy: the opening night that never opened.
select(root)
ball('Neck roll',(0,-.02,1.72),(.62,.46,.24),hide,22)
for i in range(11):
    a=pi*(1.03+.94*i/10)
    ball('Cravat frill',(.5*cos(a),-.08+.44*sin(a),1.63-.05*sin(pi*i/10)),(.1,.075,.085),cloth if i%2 else ivory,10)
head=joint('head',(0,.0,1.78))
action(head,(5,(3,0,0),(0,0,-.02)),(13,(-6,5,0),(.02,-.01,.1)),(16,(-3,3,0),(.02,-.01,.08)),(19,(-4,4,0),(.02,-.01,.085)))
q=V((0,-.12,2.02))
ball('Walrus head',q,(.62,.5,.5),hide,30)
ball('Heavy brow',q+V((0,-.2,.2)),(.5,.33,.24),hide,22)
for s in sides:
    ball('Broad cheek',q+V((s*.24,-.35,-.15)),(.3,.23,.22),cheek,20)
    p=q+V((s*.245,-.445,.16))
    ball('Eye fold',p+Y*.05,(.155,.08,.15),fold,16)
    eye(p,.122,pearl,iris,ink,spark,-s*.1,20)
    for j in range(2): cord('Forehead crease',[q+V((s*.05,-.42+.05*j,.37+.05*j)),q+V((s*.2,-.41+.05*j,.4+.05*j)),q+V((s*.34,-.34+.05*j,.36+.05*j))],(.006,.012,.005),fold,7,5)
    # Long ivory, one tusk honestly chipped.
    tusk=[q+V((s*.2,-.46,-.24)),q+V((s*.25,-.6,-.52)),q+V((s*.21,-.6,-.86 if s<0 else -.78))]
    cord('Ivory tusk',tusk,(.095,.082,.016 if s<0 else .04),ivory,13,12)
    barrel('Tusk ring',tusk[0].lerp(tusk[1],.32),.093,.045,gold,tusk[1]-tusk[0],14)
ball('Broad nose',q+V((0,-.61,.0)),(.15,.09,.095),nosec,16)
ball('Nose shine',q+V((-.045,-.685,.03)),(.034,.014,.02),spark,7)
cord('Under lip',[q+V((-.17,-.5,-.29)),q+V((0,-.55,-.36)),q+V((.17,-.5,-.29))],(.04,.07,.04),cheek,10,9)
# Bicorne, cockade blank.
hat=q+V((0,.02,.4))
vs=[]
rows=[(-.06,.66,.3),(.06,.84,.24),(.2,.74,.2),(.34,.5,.15),(.44,.2,.08)]
loft('Bicorne',[(hat.z+z,hat.x,hat.y-.05,a,b) for z,a,b in rows],plum,30,.9)
for s in sides:
    cord('Hat braid',[hat+V((0,-.3,.0)),hat+V((s*.5,-.32,.0)),hat+V((s*.84,-.08,.06))],(.022,.03,.02),gold,12,7)
    cord('Hat edge',[hat+V((s*.84,-.08,.07)),hat+V((s*.72,-.24,.3)),hat+V((s*.2,-.16,.43)),hat+V((0,-.13,.445))],(.02,.02,.02,.02),gold,14,7)
    ball('Hat tassel',hat+V((s*.85,-.08,.02)),(.05,.05,.08),gold,10)
for i in range(8):
    a=tau*i/8
    ball('Cockade petal',hat+V((.085*cos(a),-.27,.17+.085*sin(a))),(.055,.035,.055),cloth if i%2 else satin,9)
ball('Cockade button',hat+V((0,-.31,.17)),(.045,.03,.045),gold,10)

def moustache(s,owner):
    joint_=joint('moustache_'+('l' if s<0 else 'r'),tuple(q+V((s*.05,-.62,-.1))),head)
    action(joint_,(5,(0,s*7,0)),(13,(0,-s*34,0)),(16,(0,-s*24,0)),(19,(0,-s*28,0)))
    for j in range(4):
        r=q+V((s*.04,-.63-.02*(j<2),-.09-.045*j))
        end=q+V((s*(.88-.1*j),-.42,-.12-.13*j+.04*(3-j)))
        plume('Split moustache',[r,q+V((s*.3,-.72,-.02-.09*j)),q+V((s*(.62-.05*j),-.64,-.25-.1*j)),end],[.05,.12,.105,.004],.6,hair,13,9)
        cord('Moustache strand',[r-Y*.05,q+V((s*.3,-.785,-.02-.09*j)),q+V((s*(.62-.05*j),-.7,-.25-.1*j)),end-Y*.012],(.005,.01,.009,.002),strand,12,5)
moustache(-1,head)
moustache(1,head)
for s in sides:
    key='brow_l' if s<0 else 'brow_r'
    p=q+V((s*.245,-.55,.31))
    j=joint(key,tuple(p),head)
    action(j,(5,(0,-s*6,0)),(13,(0,s*44,0),(0,-.02,.07)),(19,(0,s*38,0),(0,-.02,.06)))
    plume('Bushy brow',[p+V((-s*.17,-.02,-.05)),p+V((s*.0,-.07,.05)),p+V((s*.21,.04,.03))],[.03,.075,.008],.7,hair,10,9)
save()
