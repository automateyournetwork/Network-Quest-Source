# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Porter the pigeon. A round pearl body on crossed pink feet, a small round
head, a stub of a beak and three bright plume tips. Everything above the
ankles bows as one, because an usher never creases his sash."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from math import sqrt
from puppet import *

slug='porter-the-pigeon'
start(slug,2.6,(0,0,1.1))
root=subject(slug,'Hold the formal bow',{'W13':['reset','true']},
             'When the first trace shows TCP 179 connected and OPEN refused, bow to the Baron and hold it while he '
             'rereads the guest list. Stand straight before the trace and once the session card moves on. '
             'The bow greets a connection. It never announces Established.')
pearl_=col('Pearl feather','e6e4ee')
cream=col('Shirt front','fff8ec',glow=.06)
grey=col('Dove grey','9fa7bf')
slate=col('Wing bar','4a5474')
dusk=col('Flight quill','6c7698')
green=col('Neck green','2c9c86',.3)
violet=col('Neck violet','8a4fa8',.3)
sash=col('Usher sash','dc3a52',glow=.12)
trim=col('Sash trim','ffd06a',.4,.1)
badge=col('Sash badge','1c8f8a')
pink=col('Coral foot','ee7768')
nail=col('Claw','5c3444')
beak=col('Slate beak','4b4658')
cere=col('Cere','fff6ea',glow=.08)
coral=col('Plume coral','ff6a4d',glow=.16)
gold=col('Plume gold','ffc83d',glow=.16)
teal=col('Plume teal','22b8b0',glow=.16)
stem=col('Plume stem','f1e6d6')
white=col('Porcelain','fffaf0',glow=.2)
iris=col('Orange iris','f07a24',.2,.2)
ink=col('Lacquer','17141f',.1)
spark=col('Glint','fffbe9',glow=1.2)

# One foot crosses over the next, mid-dance and perfectly balanced.
def foot(hip,knee,f,lift,turn):
    hip,knee,f=map(V,(hip,knee,f))
    line('Shank',hip,knee,.06,pink,11,.046)
    line('Ankle',knee,f+Z*.04,.046,pink,11,.042)
    for a in (-2.35,-1.57,-.8,1.4):
        a+=turn
        r=.23 if a<.5 else .15
        b=f+V((r*cos(a),r*.9*sin(a),-.0+lift*(a<.5)*.0))
        cord('Toe',[f+Z*.045,(f+b)/2+Z*.05,b],(.044,.042,.028),pink,8,8)
        cord('Claw',[b,b+V((cos(a),sin(a),0))*.05-Z*.018],(.02,.004),nail,4,6)
foot((-.2,.04,.52),(-.08,.05,.27),(.2,.04,.03),0,.2)
foot((.2,-.04,.52),(.06,-.15,.29),(-.24,-.2,.032),0,-.2)

body=joint('bow',(0,.0,.46))
action(body,(5,(0,-5,0),(-.02,0,0)),(13,(5,43,0),(-.17,.03,.03)),(16,(4,36,0),(-.16,.03,.02)),(19,(4,39,0),(-.165,.03,.025)))
for i in range(7):
    a=radians(-62+124*i/6)
    q=V((sin(a)*.5,.4,.62-.0*i))
    plume('Tail fan',[(0,.26,.72),(sin(a)*.3,.37,.6+.03*cos(a)),(sin(a)*.62,.42,.44+.2*(1-cos(a)))],[.05,.13,.15,.01],.3,grey if i%2 else pearl_,11,8)
ball('Round body',(0,.03,.86),(.56,.45,.5),pearl_,30)
ball('Puffed shirt',(.0,-.12,.94),(.46,.36,.42),cream,26)
for row in range(3):
    n=5-row
    for i in range(n):
        x=(i-(n-1)/2)*.17
        z=.78-.12*row
        y=-.12-.36*sqrt(max(.05,1-(x/.46)**2-((z-.94)/.42)**2))
        plume('Shirt feather',[(x,y+.03,z+.08),(x,y-.012,z),(x*.97,y+.02,z-.1)],[.03,.08,.008],.3,pearl_ if (i+row)%2 else cream,7,7)
# Shimmering collar in broken rings, a pigeon's own finery.
for k,(z,r,c) in enumerate([(1.24,.37,violet),(1.32,.335,green),(1.4,.3,violet),(1.47,.27,green)]):
    for i in range(18):
        a=tau*(i+.5*(k%2))/18
        p=V((r*cos(a),-.05+r*.86*sin(a),z))
        plume('Neck scale',[p+Z*.06-V((cos(a),sin(a),0))*.03,p+V((cos(a),sin(a),0))*.02,p+V((cos(a),sin(a),0))*.03-Z*.09],[.035,.07,.012],.35,c,7,7)
loft('Neck',[(1.15,0,-.04,.38,.33),(1.3,0,-.05,.31,.28),(1.5,0,-.06,.25,.23),(1.6,0,-.06,.22,.2)],green,22)

def wing(s):
    ball('Wing shoulder',(s*.46,-.04,1.08),(.2,.28,.24),grey,18,(0,s*.35,0))
    plume('Wing blade',[(s*.44,-.02,1.2),(s*.62,-.08,.95),(s*.6,-.06,.68),(s*.46,.02,.46)],[.1,.2,.18,.04],.42,grey,13,12)
    for i in range(4):
        a=V((s*(.64-.045*i),-.12-.02*i,.82-.02*i))
        b=V((s*(.64-.08*i),-.1-.02*i,.42+.01*i))
        plume('Flight quill',[a,(a+b)/2+X*s*.05,b],[.04,.062,.015],.35,dusk if i%2 else slate,8,7)
    for row in range(2):
        for i in range(4):
            x=.75-.085*i
            y=-.1-.05*i-.012*row
            z=.96-.17*row-.012*i
            plume('Wing bar feather',[(s*x,y+.03,z+.06),(s*(x+.005),y-.02,z),(s*(x-.01),y,z-.1)],[.03,.075,.012],.34,slate,7,7)
west=joint('wing_l',(-.42,-.03,1.18),body)
action(west,(5,(0,4,0)),(13,(0,92,0),(-.03,0,.0)),(16,(0,78,0),(-.03,0,.0)),(19,(0,83,0),(-.03,0,.0)))
wing(-1)
east=joint('wing_r',(.4,-.05,1.16),body)
action(east,(5,(0,-4,0)),(13,(-8,52,0),(.0,-.14,-.02)),(19,(-7,47,0),(.0,-.13,-.02)))
wing(1)

select(body)
# The sash is starched stiff and lies in one straight diagonal.
def shirt(x,z,k=.0):
    return V((x,-.13-.385*sqrt(max(.02,1-(x/.52)**2-((z-.92)/.5)**2))-k,z))
pts=[shirt(-.36+.72*i/12,1.18-.56*i/12,.012) for i in range(13)]
across=V((.56,0,.72)).normalized()
for w,mat,k in ((.1,sash,0),(.0,None,0)):
    if mat is None: continue
    vs=[p+across*s*w-Y*d for d in (0,.022) for p in pts for s in sides]
    n=len(pts); f=[]
    for d in (0,1):
        o=d*2*n
        for i in range(n-1):
            face=(o+2*i,o+2*i+1,o+2*i+3,o+2*i+2)
            f.append(tuple(reversed(face)) if d else face)
    f+=[(2*i,2*i+2,2*n+2*i+2,2*n+2*i) for i in range(n-1)]+[(2*i+1,2*n+2*i+1,2*n+2*i+3,2*i+3) for i in range(n-1)]
    mesh('Usher sash',vs,f,mat)
for s in sides: sweep('Sash trim',[p+across*s*.1-Y*.022 for p in pts],.013,trim,6)
p=pts[4]-Y*.045
barrel('Sash badge',p,.085,.03,trim,Y,18)
barrel('Badge enamel',p-Y*.012,.062,.022,badge,Y,18)
for j in range(4): line('Badge ray',p-Y*.025-V((.045*cos(j*pi/4),0,.045*sin(j*pi/4))),p-Y*.025+V((.045*cos(j*pi/4),0,.045*sin(j*pi/4))),.009,cream,5)

head=joint('head',(0,-.06,1.52),body)
action(head,(5,(-3,-3,0)),(13,(8,-14,0)),(16,(6,-8,0)),(19,(7,-10,0)))
q=V((0,-.1,1.72))
ball('Small round head',q,(.29,.27,.265),pearl_,26)
for s in sides:
    p=q+V((s*.135,-.205,.045))
    ball('Eye ring',p+Y*.03,(.118,.06,.118),cere,16)
    eye(p,.098,white,iris,ink,spark,-s*.05,18)
    cord('Polite lid',[p+V((-.1,-.03,.04)),p+V((0,-.085,.112)),p+V((.1,-.03,.04))],(.009,.026,.009),grey,10,8)
    ball('Cere',q+V((s*.045,-.29,-.045)),(.052,.045,.04),cere,12)
    ball('Blush',q+V((s*.19,-.19,-.09)),(.05,.035,.035),coral,10)
cord('Stub beak',[q+V((0,-.25,-.065)),q+V((0,-.37,-.085)),q+V((0,-.4,-.15))],(.062,.05,.01),beak,9,11)
cord('Beak line',[q+V((-.06,-.28,-.115)),q+V((0,-.345,-.13)),q+V((.06,-.28,-.115))],(.005,.01,.005),ink,8,5)
# Three plume tips, three colours, one height. None is first.
for i,c in ((-1,coral),(0,gold),(1,teal)):
    a=q+V((i*.07,.02,.23))
    b=q+V((i*.2,.04,.36-.03*abs(i)))
    cord('Plume stem',[a,(a+b)/2+V((-i*.02,0,.02)),b],(.022,.018,.016),stem,7,7)
    loft('Bright plume tip',[(b.z-.04,b.x-i*.005,b.y,.025,.02),(b.z+.015,b.x+i*.005,b.y,.066,.045),(b.z+.07,b.x+i*.02,b.y,.05,.035),(b.z+.125,b.x+i*.04,b.y,.006,.006)],c,12)
save()
