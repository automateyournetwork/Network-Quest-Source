# Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0
"""Prince Ripley II. A tall lemon tree frog folded into a courtly bow, all shin
and fingertips, behind a cut-paper domino mask with one long upright feather.
His amber eyes, coral toe pads and barred brow are his father's."""
import sys
from math import sqrt
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'stage'))
from puppet import *
from mathutils import Matrix

slug='prince-ripley-ii'
start(slug,3.95,(0,0,1.66))
root=subject(slug,'Rise from the bow and lift the mask',{'W08':['phase','proven']},
             'When the room reports both villages reached and home again, rise and lift the paper mask aside. '
             'He bows through the refused invitation and through both walks. The invitation in his hand is blank.')
lemon=col('Lemon skin','f2dc43')
lime=col('Lime shade','bccb3a')
bar=col('Barred brow','6f8a2c')
cream=col('Cream throat','fff3bd',glow=.08)
coral=col('Coral pad','ef7446',glow=.06)
blush=col('Cheek','f09a55')
lip=col('Mouth','4a2c1e')
pearl=col('Porcelain','fffaf0',glow=.2)
iris=col('Amber iris','c9781a',.2,.16)
ink=col('Lacquer','15151b',.1)
spark=col('Glint','fffbe9',glow=1.2)
coat=col('Peacock coat','146a78')
fold=col('Coat shade','0d4356')
lining=col('Rose lining','d44f5c')
gold=col('Gilt','ffca57',.55,.12)
paper=col('Cut paper','fff9ec',glow=.24)
edge=col('Paper shadow','cdb999')
night=col('Domino ink','2a2142')
plumec=col('Feather','ea4f45',glow=.05)
vane=col('Feather light','ff9a6a',glow=.08)
hose=col('Ivory hose','f3e9d6')
wax=col('Invitation seal','b8323f')

def front(c,r,x,z,out=0):
    """The point on an upright ellipsoid nearest the audience at x, z."""
    k=max(0,1-((x-c[0])/r[0])**2-((z-c[2])/r[2])**2)
    return V((x,c[1]-r[1]*sqrt(k)-out,z))

def toes(p,d,spread=.12,reach=.2):
    """Small round sticky pads on very fine toes."""
    p,d=V(p),V(d)
    side=d.cross(Z).normalized()
    for j in (-1,0,1):
        t=p+d*reach+side*(spread*j)
        t.z=.045
        cord('Fine toe',[p,(p+t)/2+Z*.05,t],(.036,.028,.022),lemon,7,7)
        ball('Sticky pad',t,(.058,.062,.042),coral,10)

# One long leg set forward, the other bent behind it, as the dancing master asks.
def leg(hip,knee,ankle,d):
    hip,knee,ankle=map(V,(hip,knee,ankle))
    cord('Breeches',[hip,(hip+knee)/2,knee],(.2,.18,.12),fold,10,12)
    arc('Garter',knee-Z*.0,.118,.032,gold,u=X,v=Y,n=18)
    cord('Long shin',[knee,(knee+ankle)/2+V((0,-.02,0)),ankle],(.1,.085,.05),hose,10,10)
    ball('Garter bow',knee+V((0,-.125,.0)),(.06,.035,.045),coral,9)
    ball('Heel',ankle,(.075,.085,.06),lemon,10)
    toes(ankle,d)
leg((-.17,.2,1.2),(-.34,-.02,.72),(-.36,-.34,.08),V((-.35,-.93,0)))
leg((.18,.24,1.2),(.4,.12,.68),(.36,.24,.08),V((.62,-.78,0)))

hinge=V((0,.22,1.16))
stoop=Matrix.Translation(hinge+V((0,.04,0)))@Matrix.Rotation(radians(12),4,'X')@Matrix.Translation(-hinge)
def bow(part):
    """Fold finished meshes into the bow, leaving the joints unrotated."""
    for o in [o for o in part.children if o.type=='MESH']:
        o.data.transform(stoop@Matrix.LocRotScale(o.location,o.rotation_euler,None))
        o.location=o.rotation_euler=(0,0,0)
at=lambda *p: tuple(stoop@V(p))
torso=joint('torso',tuple(hinge))
action(torso,(5,(3,0,0),(0,0,-.02)),(13,(-28,0,0),(0,-.09,.03)),(19,(-25,0,0),(0,-.09,.02)))
loft('Peacock coat',[(1.04,0,.2,.3,.23),(1.2,0,.17,.33,.26),(1.45,0,.06,.31,.27),(1.7,0,-.05,.36,.26),
     (1.88,0,-.12,.3,.22),(1.98,0,-.16,.18,.15)],coat,22)
loft('Cream shirt',[(1.12,0,.03,.13,.1),(1.42,0,-.1,.18,.13),(1.68,0,-.2,.2,.13),(1.9,0,-.24,.14,.11)],cream,14)
for s in sides:
    plume('Lapel',[(s*.1,-.34,1.93),(s*.27,-.27,1.68),(s*.14,-.2,1.32)],[.05,.11,.01],.25,lining,10,8)
    cord('Gilt edge',[(s*.17,-.36,1.92),(s*.38,-.27,1.66),(s*.2,-.2,1.26)],(.012,.017,.012),gold,11,6)
    # Swallow tails swing out behind his knees.
    pts=[(s*.16,.3,1.3),(s*.42,.52,1.02),(s*.5,.56,.6),(s*.36,.5,.34)]
    plume('Coat tail',pts,[.12,.22,.2,.02],.22,coat,13,8)
    plume('Tail lining',[V(p)+V((s*.02,-.05,0)) for p in pts],[.08,.16,.15,.01],.12,lining,13,8)
    ball('Epaulette',(s*.4,-.06,1.83),(.15,.14,.09),gold,14)
    for k in range(4):
        a=.5+k*.7
        cord('Fringe',[(s*(.4+.1*sin(a)),-.06-.12*cos(a),1.8),(s*(.42+.12*sin(a)),-.07-.14*cos(a),1.7)],(.022,.012),gold,4,6)
for i in range(3): ball('Shirt stud',(0,-.36+.075*(2-i)*.75,1.72-.15*i),(.03,.022,.03),gold,8)
# Cut-paper ruff, folded rather than starched.
for i in range(16):
    a=tau*i/16
    p=V((.17*cos(a),-.19+.14*sin(a),1.98))
    q=V((.37*cos(a),-.2+.3*sin(a),1.96+.045*(i%2)))
    plume('Paper pleat',[p,(p+q)/2+Z*.03,q],[.04,.075,.07],.18,paper if i%2 else edge,6,6)

east=joint('invitation_arm',at(.42,-.08,1.78),torso)
action(east,(5,(0,6,0)),(13,(0,-30,-6)),(19,(0,-24,-5)))
cord('Coat sleeve',[(.4,-.08,1.8),(.72,-.1,1.62),(.92,-.22,1.5)],(.14,.12,.1),coat,10,12)
arc('Gilt cuff',(.92,-.22,1.5),.11,.03,gold,u=Y,v=V((.35,0,1)).normalized(),n=16)
cord('Fine wrist',[(.9,-.21,1.5),(1.02,-.28,1.5),(1.08,-.34,1.6)],(.06,.05,.05),lemon,7,8)
p=V((1.09,-.35,1.62))
ball('Palm',p,(.075,.065,.07),lemon,10)
for x,z in ((-.1,.1),(.02,.15),(.12,.08)):
    e=p+V((x,-.05,z))
    cord('Fine finger',[p,(p+e)/2,e],(.03,.026,.022),lemon,5,7)
    ball('Sticky fingertip',e,.042,coral,9)
c=p+V((.02,-.005,.26))
block('Blank invitation',c,(.33,.02,.25),paper,.006,(0,-.18,0))
line('Envelope fold',c+V((-.15,-.014,.09)),c+V((.0,-.014,-.03)),.008,edge,5)
line('Envelope fold',c+V((.17,-.014,.14)),c+V((.0,-.014,-.03)),.008,edge,5)
barrel('Invitation seal',c+V((0,-.018,-.02)),.042,.018,wax,Y,12)

# The bow keeps his chin tucked. The brow and the feather stay in view.
head=joint('head',at(0,-.18,1.98),torso)
action(head,(5,(3,0,0)),(13,(12,5,0),(0,0,.02)),(19,(10,4,0),(0,0,.015)))
h,r=(0,-.27,2.3),(.55,.4,.31)
ball('Narrow head',h,r,lemon,26)
j,t=(0,-.33,2.2),(.47,.37,.24)
ball('Cream throat',j,t,cream,22)
path=[]
for x,z in ((-.44,2.335),(-.37,2.25),(-.22,2.18),(0,2.15),(.22,2.18),(.37,2.25),(.46,2.345)):
    path.append(V((x,min(front(h,r,x,z).y,front(j,t,x,z).y)-.01,z)))
sweep('Small smile',path,[.006,.013,.017,.018,.017,.013,.006],lip,7)
for s in sides:
    ball('Cheek',front(h,r,s*.44,2.25,-.01),(.065,.035,.05),blush,10)
    ball('Nostril',front(h,r,s*.05,2.33,0),(.016,.01,.012),lip,7)
    p=V((s*.31,-.36,2.52))
    ball('Tall eye hood',p+V((0,.1,0)),(.225,.2,.235),lemon,18)
    eye(p-Y*.03,.18,pearl,iris,ink,spark,-s*.08,20)
    cord('Fine lid',[p+V((-.195,-.05,.1)),p+V((0,-.09,.34)),p+V((.195,-.05,.1))],(.01,.022,.01),lime,10,7)
    for k in range(2):
        ball('Barred brow',front(h,r,s*(.13+.1*k),2.47-.04*k,-.008),(.055,.024,.03),bar,9,(0,s*.4,0))
# A gilt circlet carries the long feather above every other head in the room.
arc('Circlet',(0,-.1,2.62),.2,.032,gold,u=X,v=(Y+Z*.2).normalized(),n=22,h=.16)
ball('Circlet pearl',(.06,-.27,2.61),.05,coral,10)
o=V((.09,-.08,2.62))
way=[o,o+V((.2,.05,.34)),o+V((.02,.08,.6)),o+V((.3,.05,.82))]
plume('Upright feather',way,[.03,.14,.16,.006],.18,plumec,18,8)
plume('Feather light',[p-Y*.035+X*.015 for p in way],[.01,.07,.08,.004],.2,vane,18,7)
cord('Feather quill',[p-Y*.055 for p in way],(.014,.014,.01,.003),gold,18,6)

# Cut-paper domino on a stick. He looks through it until the dance can start.
west=joint('mask_arm',at(-.42,-.1,1.78),torso)
action(west,(5,(0,0,0),(0,-.01,-.02)),(13,(6,-20,0),(-.2,-.05,.28)),(19,(6,-17,0),(-.18,-.05,.25)))
cord('Coat sleeve',[(-.4,-.08,1.8),(-.78,-.2,1.62),(-.88,-.46,1.66)],(.14,.12,.1),coat,10,12)
line('Sleeve root',(-.4,-.08,1.8),(-.12,.0,1.5),.137,coat,12,.12)
arc('Gilt cuff',(-.88,-.44,1.66),.11,.03,gold,u=X,v=Z,n=16)
cord('Fine wrist',[(-.88,-.42,1.66),(-.86,-.58,1.72),(-.76,-.68,1.85)],(.06,.05,.05),lemon,7,8)
p=V((-.75,-.69,1.87))
ball('Palm',p,(.075,.065,.075),lemon,10)
line('Mask stick',p+V((-.03,-.05,-.17)),V((-.52,-.71,2.54)),.019,gold,8)
for z in (-.05,.03,.1):
    cord('Fine finger',[p+V((-.05,0,z)),p+V((-.03,-.085,z)),p+V((.07,-.08,z+.02))],(.028,.026,.022),lemon,6,7)
    ball('Sticky fingertip',p+V((.075,-.075,z+.02)),.04,coral,9)
def domino(name,scale,y,material,depth):
    """Two pointed ovals joined at the nose, cut right through at the eyes."""
    rings=[]
    n=28
    for s in sides:
        cx=s*.31
        outer,inner=[],[]
        for i in range(n):
            a=tau*i/n
            u,v=cos(a),sin(a)
            point=1+.42*max(0,s*u)**5+.12*max(0,v*s*u)
            outer.append((cx+.318*scale*u*point,2.615+.275*scale*v*(1+.1*max(0,s*u))+.09*max(0,s*u)**3))
            inner.append((cx+.186*u,2.615+.17*v))
        v=[(x,y+k*depth/2,z) for k in sides for ring in (outer,inner) for x,z in ring]
        f=[]
        for i in range(n):
            j=(i+1)%n
            f+=[(i,j,n+j,n+i),(2*n+j,2*n+i,3*n+i,3*n+j),(j,i,2*n+i,2*n+j),(n+i,n+j,3*n+j,3*n+i)]
        mesh(name,v,f,material)
domino('Paper border',1.12,-.655,paper,.022)
domino('Domino face',.98,-.675,night,.022)
for s in sides:
    for k in range(3):
        a=(.55+.42*k)
        x=s*(.31+.25*cos(a))
        z=2.62+.225*sin(a)
        ball('Paper star',(x,-.69,z),(.021,.008,.021),paper,6)
for part in (torso,east,head,west): bow(part)
save()
